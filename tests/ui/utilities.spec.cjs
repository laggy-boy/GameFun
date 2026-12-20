const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const capture=async(page,name)=>{
  fs.mkdirSync('.qa/screenshots',{recursive:true});
  await page.waitForTimeout(500);
  await page.screenshot({path:'.qa/screenshots/demo408-'+name+'.png'});
};
test.beforeEach(async({page})=>{
  await page.goto('/');
  await button(page,'Skip tutorial').click();
  await button(page,'Utilities').click();
});
test('Utilities menu, calculator and Android back navigation',async({page})=>{
  await expect(page.locator('.tool-card')).toHaveCount(3);
  await capture(page,'utilities');
  await button(page,'Calculator').click();
  const type=async(keys,answer)=>{
    for (const k of keys) await page.locator('[data-key="'+k+'"]').click();
    await expect(page.locator('#calc-result')).toHaveText(answer);
  };
  await type('200−15%=','170');
  await capture(page,'calculator');
  await type('0.1+0.2=','0.3');
  await type('12⌫×5=','5');
  await type('÷0=','Cannot divide by zero');
  await type('9±÷3=','-3');
  await page.evaluate(()=>GameFunBack());
  await expect(button(page,'Budget')).toBeVisible();
  await page.setViewportSize({width:320,height:480});
  await capture(page,'small');
  await button(page,'Calculator').click();
  await expect(page.locator('#calc-result')).toHaveText('0');
  await type('999999999999','999999999999');
  await page.reload();
  await expect(page.locator('#calc-result')).toHaveText('0');
  await button(page,'← Back to Utilities').click();
  await button(page,'Budget').click();
  await page.evaluate(()=>GameFunBack());
  await expect(button(page,'App Launcher')).toBeVisible();
});

test('App Launcher shows only chosen apps, reorders by button and drag, removes shortcuts, and persists',async({page})=>{
  await page.addInitScript(()=>{
    window.launched=[];
    window.Android={
      loadState:()=>localStorage.getItem('gamefun-v1'),
      saveState:s=>{localStorage.setItem('gamefun-v1',s);return true;},
      musicStatus:()=>JSON.stringify({revision:0}),musicLibrary:()=>'[]',
      listApps:id=>setTimeout(()=>ShadowTools.apps(id,JSON.stringify([
        {name:'YouTube',id:'video/Main'},{name:'Music Player',id:'audio/Main'},
        {name:'<img onerror=alert(1)>',id:'test/Main'},{name:'Notes',id:'notes/Main'}
      ])),5),launchApp:id=>launched.push(id)
    };
  });
  await page.reload();
  await button(page,'App Launcher').click();
  await expect(page.locator('#shortcuts')).toContainText('No shortcuts yet');
  await page.locator('#add-app').click();
  await page.locator('#find-app').fill('tub');
  await expect(page.locator('#shortcuts button')).toHaveCount(1);
  await page.locator('#shortcuts button').click();
  await page.locator('#find-app').fill('');
  await expect(page.locator('#shortcuts [onerror]')).toHaveCount(0);
  await page.locator('#shortcuts button').filter({hasText:'Music Player'}).click();
  await button(page,'Done').click();
  const labels=page.locator('#shortcuts .app-name');
  await expect(labels).toHaveText(['YouTube','Music Player']);
  await button(page,'YouTube').click();
  expect(await page.evaluate(()=>launched)).toEqual(['video/Main']);
  await button(page,'Edit').click();
  await button(page,'Move YouTube down').click();
  await expect(labels).toHaveText(['Music Player','YouTube']);
  const a=await page.locator('.grip').first().boundingBox(),b=await page.locator('.grip').last().boundingBox();
  await page.mouse.move(a.x+10,a.y+10);await page.mouse.down();
  await page.mouse.move(b.x+10,b.y+10,{steps:8});await page.mouse.up();
  await expect(labels).toHaveText(['YouTube','Music Player']);
  await button(page,'Remove Music Player').click();
  await page.reload();
  await expect(labels).toHaveText(['YouTube']);
  await page.evaluate(()=>GameFunBack());
  await button(page,'Edit app shortcuts').click();
  await expect(button(page,'Remove YouTube')).toBeVisible();
  await page.evaluate(()=>GameFunBack());
  await expect(button(page,'YouTube')).toBeVisible();
});
