const { test, expect } = require('@playwright/test');
const E = require('../../app/src/main/assets/engine.js');
const fs = require('node:fs');
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.pet-room')).toBeVisible();
  await page.getByRole('button', {name:'Skip tutorial', exact:true}).click();
});
async function seed(page, patch, tutorialDone = true) {
  const state = { ...E.create(), ...patch, tutorialDone };
  // Seed at document creation, after the previous page's lifecycle save has run.
  await page.evaluate(s => sessionStorage.setItem('gamefun-qa-seed', JSON.stringify(s)), state);
  await page.addInitScript(() => {
    const seed = sessionStorage.getItem('gamefun-qa-seed');
    if (seed) { localStorage.setItem('gamefun-v1', seed); sessionStorage.removeItem('gamefun-qa-seed'); }
  });
  await page.reload();
}
test('all screens fit mobile widths and render without JavaScript errors', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  for (const width of [320, 390, 600]) {
    await page.setViewportSize({width, height:844});
    for (const name of ['Pet', 'Arcade', 'Tasks', 'Music']) {
      const target = name === 'Pet' ? 'pet' : name.toLowerCase();
      if (name !== 'Pet' || await page.locator('.bottom-nav').isVisible()) await page.locator(`button[data-page="${target}"]:visible`).first().click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
test('tasks persist, safely display text, complete, and delete', async ({ page }) => {
  await page.getByRole('button', {name:'Tasks', exact:true}).click();
  const task = '<img src=x onerror=alert(1)> Finish something small';
  await page.getByLabel('New task').fill(task);
  await page.getByRole('button', {name:'Add task', exact:true}).click();
  await expect(page.locator('.task p')).toHaveText(task);
  await expect(page.locator('.task img')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.task p')).toHaveText(task);
  await page.locator('[data-complete]').click();
  await expect(page.locator('.note')).toContainText('1 task completed');
  await page.getByLabel('New task').fill('Second task');
  await page.getByRole('button', {name:'Add task', exact:true}).click();
  await page.locator('[data-delete]').click();
  await expect(page.locator('.task')).toHaveCount(0);
});
test('food shop deducts points, stores food, and feeding enforces cooldown', async ({ page }) => {
  await seed(page, {points:500, hunger:100});
  await page.getByRole('button', {name:'Open food shop'}).click();
  await page.locator('[data-buy="1"]').click();
  await expect(page.locator('#balance')).toHaveText('300');
  await page.getByRole('button', {name:'Back to Shadow'}).click();
  await page.getByRole('button', {name:'Feed Shadow'}).click();
  await page.locator('[data-feed="1"]').click();
  await expect(page.locator('#hunger-number')).toHaveText('50 / 150');
  await page.getByRole('button', {name:'Feed Shadow'}).click();
  await expect(page.locator('[data-feed="1"]')).toBeDisabled();
  await page.getByRole('button', {name:'Close dialog'}).click();
  await page.reload();
  await expect(page.locator('#hunger-number')).toHaveText('50 / 150');
});
test('Guess the Number restores guesses, gives hints, and rewards once', async ({ page }) => {
  await seed(page, {page:'guess', guess:{secret:5,attempts:[]}});
  await page.getByRole('button', {name:'Guess 1',exact:true}).click();
  await expect(page.locator('.game-message')).toContainText('Too low');
  await page.reload();
  await expect(page.getByRole('button', {name:'Guess 1',exact:true})).toBeDisabled();
  await page.getByRole('button', {name:'Guess 5',exact:true}).click();
  await expect(page.locator('#balance')).toHaveText('10');
  await page.reload();
  await expect(page.locator('#balance')).toHaveText('10');
  await expect(page.getByRole('button', {name:'Guess 5',exact:true})).toBeDisabled();
});
test('RPS awards 50 only after five wins and preserves match progress', async ({ page }) => {
  await seed(page, {page:'rps'});
  await page.evaluate(() => { Math.random = () => 0; });
  for (let i = 0; i < 4; i++) await page.getByRole('button', {name:'Choose Rock',exact:true}).click();
  await expect(page.locator('#balance')).toHaveText('0');
  await page.reload();
  await expect(page.locator('#rps-player')).toHaveText('4');
  await page.evaluate(() => { Math.random = () => 0; });
  await page.getByRole('button', {name:'Choose Rock',exact:true}).click();
  await expect(page.locator('#balance')).toHaveText('50');
  await expect(page.getByRole('button', {name:'Choose Rock',exact:true})).toBeDisabled();
  await page.reload();
  await expect(page.locator('#balance')).toHaveText('50');
});
test('upgrading a Memory save opens arcade without erasing pet possessions', async ({ page }) => {
  await seed(page, {page:'memory', memory:{deck:[1]}, points:123, stock:[4,2,1]});
  await expect(page.getByRole('heading', {name:'Guess the Number',exact:true})).toBeVisible();
  await expect(page.getByRole('heading', {name:'Rock Paper Scissors',exact:true})).toBeVisible();
  await expect(page.locator('[data-page="memory"]')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')));
  expect(saved.points).toBe(123); expect(saved.stock).toEqual([4,2,1]); expect(saved.memory).toBeUndefined();
});
test('snake banks apple points and returns paused after backgrounding', async ({ page }) => {
  const snake = new E.Snake(); snake.apple = {x:9,y:6};
  await seed(page, {page:'snake', snake:snake.save()});
  await page.getByRole('button', {name:'Let’s play'}).click();
  await expect(page.locator('#balance')).toHaveText('10');
  await page.evaluate(() => window.GameFunLifecycle(false));
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')).snake.body);
  await page.waitForTimeout(450);
  await page.evaluate(() => window.GameFunLifecycle(true));
  await expect(page.locator('#snake-overlay')).toBeVisible();
  await page.reload();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')).snake.body);
  expect(after).toEqual(before);
  await expect(page.locator('#balance')).toHaveText('10');
});
test('saved AFK sessions catch up on reopening and survive tax', async ({ page }) => {
  const now = Date.now(), s = E.create(now - 127 * E.MINUTE);
  E.afk(s, true, now - 127 * E.MINUTE);
  await seed(page, {...s, page:'afk'});
  await expect(page.locator('#balance')).toHaveText('70');
  await expect(page.getByRole('button', {name:'End AFK session'})).toBeVisible();
  await page.getByRole('button', {name:'End AFK session'}).click();
  await page.reload();
  await expect(page.getByRole('button', {name:'Start AFK session'})).toBeVisible();
});
test('sleep, pet reset, and Android back contract preserve possessions', async ({ page }) => {
  await page.getByRole('button', {name:'Sleep time'}).click();
  await expect(page.getByRole('button', {name:'Feed Shadow'})).toBeDisabled();
  await page.getByRole('button', {name:'Wake up'}).click();
  await expect(page.getByRole('button', {name:'Feed Shadow'})).toBeEnabled();
  await page.getByRole('button', {name:'App info and settings'}).click();
  expect(await page.evaluate(() => window.GameFunBack())).toBe(true);
  await expect(page.locator('#dialog')).not.toBeVisible();
  const now = Date.now();
  await seed(page, {points:12, stock:[5,2,1], nextHunger:now-E.HOUR*24});
  await page.getByRole('button', {name:'Give Shadow a fresh start'}).click();
  await expect(page.locator('#hunger-number')).toHaveText('0 / 150');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')));
  expect(saved.stock).toEqual([5,2,1]);
});
test('capture modern mobile screens', async ({ page }) => {
  fs.mkdirSync('.qa/screenshots', {recursive:true});
  await page.screenshot({path:'.qa/screenshots/home.png', fullPage:true});
  await page.getByRole('button', {name:'Arcade', exact:true}).click();
  await page.screenshot({path:'.qa/screenshots/arcade.png', fullPage:true});
  await page.locator('[data-page="guess"]').click();
  await page.screenshot({path:'.qa/screenshots/guess.png', fullPage:true});
  await page.getByRole('button', {name:'Back to arcade'}).click();
  await page.locator('[data-page="rps"]').click();
  await page.screenshot({path:'.qa/screenshots/rps.png', fullPage:true});
});
test('roulette rejects invalid bets and rewards exactly twice the bet', async ({ page }) => {
  await seed(page, {points:100, page:'casino'});
  await page.locator('#bet').fill('-10');
  await page.getByRole('button', {name:'Spin'}).click();
  await expect(page.locator('#balance')).toHaveText('100');
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#bet').fill('10');
  await page.getByRole('button', {name:'Spin'}).click();
  await expect(page.locator('#balance')).toHaveText('120');
  await expect(page.locator('#casino-result')).toContainText('+20 points');
  await page.getByRole('button', {name:'Spin'}).click();
  await expect(page.locator('#balance')).toHaveText('140');
  await page.reload();
  await expect(page.locator('#balance')).toHaveText('140');
});
test('music shows and selects tracks far beyond 50 with full-library search', async ({ page }) => {
  await page.addInitScript(() => {
    const tracks = Array.from({length:6000}, (_,i) => ({uri:`content://media/${i}`,title:`Song ${String(i).padStart(5,'0')}.mp3`}));
    window.fixture = {index:0,playing:false,revision:1,scanCalls:0};
    window.Android = {
      loadState:() => localStorage.getItem('gamefun-v1') || '',
      saveState:s => { localStorage.setItem('gamefun-v1',s); return true; },
      musicStatus:() => JSON.stringify({...window.fixture,volume:70,total:tracks.length}),
      musicLibrary:() => JSON.stringify(tracks),
      music:(action,index) => { if(action === 'select') { window.fixture.index=index; window.fixture.playing=true; } },
      scanMusic:() => { window.fixture.scanCalls++; },
      pickMusic:() => {}, pickMusicFolder:() => {}
    };
  });
  await page.reload();
  await page.getByRole('button', {name:'Music',exact:true}).click();
  await expect(page.locator('#track-count')).toHaveText('6,000 tracks · no limit');
  await page.locator('#music-tracks').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(page.getByRole('button', {name:'Play Song 05999.mp3',exact:true})).toBeVisible();
  await page.getByLabel('Search all music tracks').fill('05999');
  await expect(page.locator('#music-found')).toHaveText('1 matching track');
  await page.getByRole('button', {name:'Play Song 05999.mp3',exact:true}).click();
  await expect(page.locator('#music-title')).toHaveText('Song 05999.mp3');
  await page.screenshot({path:'.qa/screenshots/music.png', fullPage:true});
  expect(await page.evaluate(() => window.fixture.index)).toBe(5999);
  await page.getByRole('button', {name:'Scan device for MP3s'}).click();
  expect(await page.evaluate(() => window.fixture.scanCalls)).toBe(1);
});
test('new games fit the smallest mobile screen', async ({ page }) => {
  await page.setViewportSize({width:320,height:700});
  for (const game of ['guess','rps']) {
    await page.getByRole('button', {name:'Arcade',exact:true}).click();
    await page.locator(`[data-page="${game}"]`).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
test('home status and centered menu fit on one screen at phone and landscape sizes', async ({ page }) => {
  for (const [width,height] of [[320,480],[320,568],[360,592],[390,760],[640,360]]) {
    await page.setViewportSize({width,height});
    const bounds = await page.evaluate(() => {
      const main = document.querySelector('#main'), menu = document.querySelector('.home-menu').getBoundingClientRect();
      return {overflow:main.scrollHeight > main.clientHeight + 1, horizontal:document.documentElement.scrollWidth > innerWidth, bottom:menu.bottom, viewport:innerHeight};
    });
    expect(bounds.overflow, `${width}×${height} home content fits`).toBe(false);
    expect(bounds.horizontal).toBe(false); expect(bounds.bottom).toBeLessThanOrEqual(bounds.viewport);
    await expect(page.locator('#system-clock')).toHaveText(/\d{2}:\d{2}:\d{2}/);
    await expect(page.locator('#tax-clock')).toHaveText(/\d{2}:\d{2}:\d{2}/);
    await expect(page.locator('.home-menu button')).toHaveCount(9);
    await expect(page.getByText('A little play, a little progress')).toHaveCount(0);
  }
});
test('all app controls fit on a small screen while long lists scroll inside their panels', async ({ page }) => {
  await page.setViewportSize({width:320,height:480});
  for (const screen of ['arcade','shop','tasks','music','snake','guess','rps','afk','casino','quickdraw','coin','cylinder','fishing','word','tarot','chat','budget','utilities','calculator','launcher','reader']) {
    await seed(page,{page:screen,points:100, tasks:Array.from({length:10},(_,i)=>({id:String(i),text:`Task ${i+1}`}))});
    const size = await page.locator('#main').evaluate(el => ({height:el.clientHeight,content:el.scrollHeight}));
    expect(size.content, `${screen} fits without scrolling the page`).toBeLessThanOrEqual(size.height + 1);
    const nav = await page.locator('.bottom-nav').boundingBox();
    for (const button of await page.locator('#main > button, #main > .form-row button, #main > .scan-actions button').all()) {
      const rect = await button.boundingBox();
      if (rect) expect(rect.y + rect.height, `${screen} control stays above navigation`).toBeLessThanOrEqual(nav.y + 1);
    }
  }
});
test('sleep and wake keep the existing hunger and tax deadlines visible on Home', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  const now = await page.evaluate(() => Date.now());
  await seed(page,{...E.create(now),hunger:50,nextHunger:now+3*E.HOUR,nextTax:now+83*E.MINUTE});
  await page.getByRole('button',{name:'Sleep time'}).click();
  await page.clock.setFixedTime(new Date(now+30000));
  await page.getByRole('button',{name:'Wake up'}).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')));
  expect(saved.nextHunger).toBe(now+3*E.HOUR); expect(saved.nextTax).toBe(now+83*E.MINUTE);
  await expect(page.locator('#hunger-clock')).toHaveText('02:59:30');
  await expect(page.locator('#tax-clock')).toHaveText('01:22:30');
});
test('Home updates tax, balance, and system clock as the deadline passes', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  const now = await page.evaluate(() => Date.now());
  await seed(page,{...E.create(now),points:500,nextTax:now+5000});
  const before = await page.locator('#system-clock').textContent();
  await page.clock.setFixedTime(new Date(now+6000));
  await expect(page.locator('#balance')).toHaveText('0');
  await expect(page.locator('#tax-clock')).toHaveText('01:59:59');
  expect(await page.locator('#system-clock').textContent()).not.toBe(before);
});
test('original terminal Shadow animates while Home omits AFK rewards', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  await page.reload();
  const now = await page.evaluate(()=>Date.now());
  await expect(page.locator('#shadow-terminal')).toContainText('HAPPY!');
  await expect(page.locator('.pet-portrait svg')).toHaveCount(0);
  await expect(page.locator('#home-afk')).toHaveCount(0);
  await expect(page.getByText('AFK rewards',{exact:true})).toHaveCount(0);
  const before = await page.locator('#shadow-terminal').textContent();
  expect(before.split('\n')).toHaveLength(5);
  await page.clock.setFixedTime(new Date(now+2000));
  // Spaces are part of the ASCII tail animation; toHaveText normalizes them.
  await expect.poll(() => page.locator('#shadow-terminal').textContent()).not.toBe(before);
  await page.getByRole('button',{name:'Sleep time'}).click();
  await expect(page.locator('#shadow-terminal')).toContainText('SLEEPING');
  await page.getByRole('button',{name:'Wake up'}).click();
  await expect(page.locator('#shadow-terminal')).toContainText('HAPPY!');
});
test('AFK stays on its dedicated screen until End session, including after reopening', async ({ page }) => {
  await page.clock.setFixedTime(new Date());
  const now = await page.evaluate(()=>Date.now());
  await seed(page,E.create(now));
  await page.getByRole('button',{name:'Arcade',exact:true}).click();
  await page.locator('[data-page="afk"]').click();
  await page.getByRole('button',{name:'Start AFK session'}).click();
  for (const button of await page.locator('.bottom-nav button').all()) await expect(button).toBeDisabled();
  expect(await page.evaluate(() => window.GameFunBack())).toBe(true);
  await page.getByRole('link',{name:'Shadow the Cat home'}).click();
  await expect(page.locator('.screen-afk')).toBeVisible();
  await page.clock.setFixedTime(new Date(now+65000));
  await expect(page.locator('#afk-points')).toHaveText('10');
  await page.evaluate(() => { window.GameFunLifecycle(false); window.GameFunLifecycle(true); });
  await page.reload();
  await expect(page.getByRole('button',{name:'End AFK session'})).toBeEnabled();
  await expect(page.locator('.screen-afk')).toBeVisible();
  await page.getByRole('button',{name:'End AFK session'}).click();
  await expect(page.locator('.bottom-nav button[data-page="music"]')).toBeEnabled();
  await page.getByRole('button',{name:'Music',exact:true}).click();
  await expect(page.locator('.screen-music')).toBeVisible();
});
test('restored active AFK sessions open in AFK and pet death releases the screen lock', async ({ page }) => {
  await seed(page,{page:'music',afk:true});
  await expect(page.locator('.screen-afk')).toBeVisible();
  await page.getByRole('button',{name:'End AFK session'}).click();
  await seed(page,{page:'afk',afk:true,dead:true,hunger:150});
  await expect(page.locator('.back')).toBeEnabled();
  await page.evaluate(() => { window.afkBackElement=document.querySelector('.back'); });
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => window.afkBackElement===document.querySelector('.back'))).toBe(true);
  await page.getByRole('button',{name:'Back to arcade'}).click();
  await expect(page.locator('.screen-arcade')).toBeVisible();
});
test('Home uses the device clock formatter including its 12 or 24 hour setting', async ({ page }) => {
  await page.addInitScript(() => {
    window.deviceClock='09:41:25 PM';
    window.Android={
      loadState:()=>localStorage.getItem('gamefun-v1')||'',
      saveState:s=>{localStorage.setItem('gamefun-v1',s);return true;},
      musicStatus:()=>JSON.stringify({revision:0}),musicLibrary:()=> '[]',
      clockTime:()=>window.deviceClock
    };
  });
  await page.reload();
  await expect(page.locator('#system-clock')).toHaveText('09:41:25 PM');
  await page.evaluate(() => { window.deviceClock='21:41:26'; });
  await expect(page.locator('#system-clock')).toHaveText('21:41:26');
});
async function installMusicFixture(page) {
  await page.addInitScript(() => {
    const tracks=[{uri:'content://one',title:'Keep.mp3'},{uri:'content://two',title:'Hide me.mp3'},{uri:'content://three',title:'Last.mp3'}];
    const hidden=new Set(JSON.parse(localStorage.getItem('music-fixture-hidden')||'[]'));
    window.musicFixture={tracks,hidden,index:hidden.has(tracks[1].uri)?Math.max(0,tracks.findIndex(t=>!hidden.has(t.uri))):1,playing:hidden.size===0,revision:1,scanCalls:0};
    const f=window.musicFixture;
    window.Android={
      loadState:()=>localStorage.getItem('gamefun-v1')||'',
      saveState:s=>{localStorage.setItem('gamefun-v1',s);return true;},
      musicStatus:()=>JSON.stringify({index:f.index,playing:f.playing,revision:f.revision,volume:70}),
      musicLibrary:()=>JSON.stringify(tracks.map(t=>({...t,hidden:hidden.has(t.uri)}))),
      hideMusic:(uri,value)=>{
        if(value)hidden.add(uri);else hidden.delete(uri);
        localStorage.setItem('music-fixture-hidden',JSON.stringify([...hidden]));
        if(value&&tracks[f.index]?.uri===uri){f.playing=false;f.index=tracks.findIndex(t=>!hidden.has(t.uri));}
        f.revision++;return true;
      },
      music:(action,index)=>{if(action==='select'&&!hidden.has(tracks[index]?.uri)){f.index=index;f.playing=true;}},
      scanMusic:()=>{f.scanCalls++;f.revision++;},pickMusic:()=>{},pickMusicFolder:()=>{}
    };
  });
  await page.reload();
  await page.getByRole('button',{name:'Music',exact:true}).click();
}
test('music hiding preserves files, stops a hidden playing track, survives rescan and reopening, and can be undone', async ({ page }) => {
  await installMusicFixture(page);
  await page.getByRole('button',{name:'Hide Hide me.mp3',exact:true}).click();
  await expect(page.getByRole('button',{name:'Play Hide me.mp3',exact:true})).toHaveCount(0);
  await expect(page.locator('#track-count')).toHaveText('2 tracks · no limit');
  expect(await page.evaluate(()=>window.musicFixture.tracks.length)).toBe(3);
  expect(await page.evaluate(()=>window.musicFixture.playing)).toBe(false);
  await page.getByRole('button',{name:'Scan device for MP3s'}).click();
  await page.reload();
  await expect(page.getByRole('button',{name:'Play Hide me.mp3',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Show hidden music files'}).click();
  await expect(page.locator('#track-count')).toHaveText('1 hidden');
  await page.screenshot({path:'.qa/screenshots/hidden-music.png',fullPage:true});
  await expect(page.getByRole('button',{name:'Hidden Hide me.mp3',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Unhide Hide me.mp3',exact:true}).click();
  await page.getByRole('button',{name:'Show visible music files'}).click();
  await expect(page.getByRole('button',{name:'Play Hide me.mp3',exact:true})).toBeVisible();
  await expect(page.locator('#track-count')).toHaveText('3 tracks · no limit');
});
test('all-hidden music library can recover a track without an invisible playback selection', async ({ page }) => {
  await installMusicFixture(page);
  for(const title of ['Keep.mp3','Hide me.mp3','Last.mp3'])await page.getByRole('button',{name:`Hide ${title}`,exact:true}).click();
  await expect(page.locator('#track-count')).toHaveText('0 tracks · no limit');
  await page.getByRole('button',{name:'Play or pause'}).click();
  await expect(page.locator('#toast')).toContainText('Unhide a track');
  await page.getByRole('button',{name:'Show hidden music files'}).click();
  await page.getByRole('button',{name:'Unhide Keep.mp3',exact:true}).click();
  await page.getByRole('button',{name:'Show visible music files'}).click();
  await page.getByRole('button',{name:'Play Keep.mp3',exact:true}).click();
  expect(await page.evaluate(()=>window.musicFixture.index)).toBe(0);
});
test('Home shows only an active task and removes the task row when the list is empty', async ({ page }) => {
  await seed(page,{completed:12,tasks:[]});
  await expect(page.locator('.status-wide')).toHaveCount(0);
  await expect(page.locator('.home-dashboard')).not.toContainText('done');
  await expect(page.locator('.home-dashboard')).not.toContainText('No tasks yet');
  await seed(page,{completed:12,tasks:[{id:'one',text:'Read <one> chapter'}]});
  await expect(page.locator('.status-wide dt')).toHaveText('Task');
  await expect(page.locator('.task-preview')).toHaveText('Read <one> chapter');
  await expect(page.locator('.task-preview img')).toHaveCount(0);
  await page.getByRole('button',{name:'Tasks',exact:true}).click();
  await page.getByRole('button',{name:'Complete Read <one> chapter',exact:true}).click();
  await page.getByRole('button',{name:'My pet',exact:true}).click();
  await expect(page.locator('.status-wide')).toHaveCount(0);
});
test('Snake arrows match the reference layout with square buttons', async ({ page }) => {
  await seed(page,{page:'snake'});
  for(const [width,height]of [[320,480],[390,844]]) {
    await page.setViewportSize({width,height});
    const positions={};
    for(const name of ['Up','Left','Down','Right'])positions[name]=await page.getByRole('button',{name,exact:true}).boundingBox();
    const center=rect=>rect.x+rect.width/2;
    expect(Math.abs(center(positions.Up)-center(positions.Down))).toBeLessThan(1);
    expect(positions.Up.y+positions.Up.height).toBeLessThan(positions.Down.y);
    expect(positions.Left.y).toBe(positions.Down.y);expect(positions.Right.y).toBe(positions.Down.y);
    expect(positions.Left.x).toBeLessThan(positions.Down.x);expect(positions.Down.x).toBeLessThan(positions.Right.x);
    for(const rect of Object.values(positions))expect(Math.abs(rect.width-rect.height)).toBeLessThan(1);
  }
  await page.screenshot({path:'.qa/screenshots/snake-controls.png',fullPage:true});
});
test('tapping every Snake arrow moves the head in its displayed direction', async ({ page }) => {
  const game=new E.Snake();game.apple={x:0,y:0};
  await seed(page,{page:'snake',snake:game.save()});
  for(const [name,x,y]of [['Up',0,-1],['Left',-1,0],['Down',0,1],['Right',1,0]]) {
    await page.getByRole('button',{name,exact:true}).tap();
    await page.getByRole('button',{name:'Let’s play',exact:true}).click();
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')).snake.dir)).toEqual({x,y});
    await page.getByRole('button',{name:'Pause',exact:true}).click();
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')).snake);
    expect(saved.over).toBe(false);
    expect({x:saved.body[0].x-saved.body[1].x,y:saved.body[0].y-saved.body[1].y}).toEqual({x,y});
  }
});

test('first-run tutorial completes once, replays, and preserves existing progress', async ({ page }) => {
  await seed(page, {points:77,stock:[4,2,1],tasks:[{id:'keep',text:'Keep this task'}]}, false);
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Meet Shadow',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Care and the clock',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Meet Shadow',exact:true})).toBeVisible();
  for(let i=0;i<3;i++) await page.getByRole('button',{name:'Next',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Make yourself at home',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Meet Shadow',exact:true}).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.reload(); await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.locator('#balance')).toHaveText('77');
  await expect(page.locator('.task-preview')).toHaveText('Keep this task');
  await page.getByRole('button',{name:'App info and settings'}).click();
  await page.getByRole('button',{name:'Replay tutorial'}).click();
  await expect(page.getByRole('heading',{name:'Meet Shadow',exact:true})).toBeVisible();
  expect(await page.evaluate(() => window.GameFunBack())).toBe(true);
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')));
  expect(saved.tutorialDone).toBe(true); expect(saved.stock).toEqual([4,2,1]);
});

test('tutorial and reminder arrow fit a small screen and reminders retain their setting', async ({ page }) => {
  await page.setViewportSize({width:320,height:480});
  await seed(page,{},false);
  for(let i=0;i<4;i++) {
    const next=page.getByRole('button',{name:i===3?'Meet Shadow':'Next',exact:true});
    await expect(next).toBeInViewport();
    await expect(page.getByRole('button',{name:'Skip tutorial'})).toBeInViewport();
    if(i===0) await page.screenshot({path:'.qa/screenshots/tutorial.png'});
    await next.click();
  }
  await page.getByRole('button',{name:'App info and settings'}).click();
  await expect(page.locator('.reminder-arrow')).toHaveText('→');
  const arrow=await page.locator('.reminder-arrow').boundingBox(), toggle=await page.getByRole('checkbox',{name:'Care reminders',exact:true}).boundingBox();
  expect(arrow.x+arrow.width).toBeLessThan(toggle.x);
  await page.getByRole('checkbox',{name:'Care reminders',exact:true}).check();
  await page.getByRole('button',{name:'Close dialog'}).click(); await page.reload();
  await page.getByRole('button',{name:'App info and settings'}).click();
  await expect(page.getByRole('checkbox',{name:'Care reminders',exact:true})).toBeChecked();
  await page.getByRole('checkbox',{name:'Care reminders',exact:true}).uncheck();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1'))); expect(saved.reminders).toBe(false);
});

test('Quick Draw touch fires early on press even when the finger is held past the cue', async ({ page }) => {
  await seed(page,{page:'quickdraw'}); await page.clock.install();
  await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'Start duel',exact:true}).click();
  await expect(page.locator('#quick-signal')).toHaveText('WAIT…');
  await page.getByRole('button',{name:'Draw',exact:true}).dispatchEvent('pointerdown',{button:0,isPrimary:true,pointerType:'touch'});
  await expect(page.locator('#quick-signal')).toHaveText('TOO EARLY');
  await page.clock.runFor(2500);
  await page.getByRole('button',{name:'Draw',exact:true}).dispatchEvent('pointerup',{button:0,isPrimary:true,pointerType:'touch'});
  await expect(page.locator('#balance')).toHaveText('0');
});

test('Quick Draw wins once by touch, saves its best, times out, and cancels in background', async ({ page }) => {
  await seed(page,{page:'quickdraw',nextTax:Date.now()+10*E.HOUR}); await page.clock.install();
  await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'Start duel',exact:true}).click();
  await page.clock.runFor(2050); await expect(page.locator('#quick-signal')).toHaveText('FIRE!');
  await page.getByRole('button',{name:'Draw',exact:true}).tap();
  await expect(page.locator('.game-message')).toContainText('You beat Shadow! +100 points.');
  await expect(page.locator('#balance')).toHaveText('100');
  await page.reload();
  await expect(page.locator('#balance')).toHaveText('100');
  await expect(page.locator('.quick-stats')).toContainText(/BEST\s*\d+ ms/);
  await expect(page.locator('#quick-signal')).toHaveText('READY?');
  await expect(page.getByRole('button',{name:'Start duel',exact:true})).toBeDisabled();
  await expect(page.locator('#quick-cooldown')).toContainText('Next duel in');
  await page.clock.fastForward(E.HOUR+1000);
  await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'Start duel',exact:true}).click();
  await page.clock.runFor(2450); await expect(page.locator('#quick-signal')).toHaveText('TOO SLOW');
  await expect(page.getByRole('button',{name:'Try another duel',exact:true})).toBeDisabled();
  await page.clock.fastForward(E.HOUR+1000);
  await page.getByRole('button',{name:'Try another duel',exact:true}).click();
  await page.evaluate(()=>window.GameFunLifecycle(false));
  await page.clock.runFor(5000); await page.evaluate(()=>window.GameFunLifecycle(true));
  await expect(page.locator('.game-message')).toContainText('Round cancelled');
  await expect(page.locator('#balance')).toHaveText('100');
  expect(await page.evaluate(()=>window.GameFunBack())).toBe(true);
  await expect(page.locator('.screen-arcade')).toBeVisible();
});

test('Shadow the Cat branding and Quick Draw controls fit small phones with large balances', async ({ page }) => {
  await page.setViewportSize({width:320,height:480});
  await seed(page,{page:'quickdraw',points:2147483647});
  await expect(page).toHaveTitle('Shadow the Cat');
  await expect(page.getByRole('link',{name:'Shadow the Cat home',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Start duel',exact:true})).toBeInViewport();
  const overflow=await page.evaluate(()=>({horizontal:document.documentElement.scrollWidth>innerWidth,vertical:document.querySelector('#main').scrollHeight>document.querySelector('#main').clientHeight+1}));
  expect(overflow).toEqual({horizontal:false,vertical:false});
  await page.screenshot({path:'.qa/screenshots/quickdraw.png'});
});

test('all eleven arcade activities are reachable through compact pages', async ({page})=>{
  await page.setViewportSize({width:320,height:480});
  await page.getByRole('button',{name:'Arcade',exact:true}).click();
  await expect(page.locator('.game-card')).toHaveCount(6);
  await page.getByRole('button',{name:'More →',exact:true}).click();
  await expect(page.locator('.game-card')).toHaveCount(5);
  for(const id of ['coin','cylinder','fishing','word','tarot'])await expect(page.locator(`.game-card[data-page="${id}"]`)).toBeInViewport();
  await page.screenshot({path:'.qa/screenshots/arcade-more.png'});
  await page.getByRole('button',{name:'Previous',exact:false}).click();
  await expect(page.locator('.game-card[data-page="snake"]')).toBeVisible();
});

test('Coin Flip animates both yes/no outcomes without awarding points',async({page})=>{
  await seed(page,{page:'coin',points:42});await page.clock.install();
  await page.evaluate(()=>{Math.random=()=>0;});await page.getByRole('button',{name:'Flip coin',exact:true}).click();
  await expect(page.locator('.coin')).toHaveClass(/flipping/);await page.clock.fastForward(1000);
  await expect(page.locator('.coin')).toHaveText('YES');await expect(page.locator('#balance')).toHaveText('42');
  await page.evaluate(()=>{Math.random=()=>.99;});await page.getByRole('button',{name:'Flip coin',exact:true}).click();await page.clock.fastForward(1000);
  await expect(page.locator('.coin')).toHaveText('NO');await expect(page.locator('#balance')).toHaveText('42');
});

test('Cylinder keeps its roll and one inspect across reopening, and collection pays once',async({page})=>{
  await seed(page,{page:'cylinder',cylinder:{loaded:3,current:1,phase:'active',lookUsed:false,reveal:null,result:''}});
  await page.getByRole('button',{name:'Inspect next chamber',exact:true}).click();
  await expect(page.locator('.screen-cylinder')).toContainText('chamber 2 is empty');
  await page.getByRole('button',{name:'Pull chamber 1',exact:true}).click();await page.reload();
  await expect(page.getByRole('button',{name:'Inspect next chamber · Used',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Pull chamber 2',exact:true}).click();
  await page.getByRole('button',{name:'Quit & collect',exact:true}).click();await expect(page.locator('#balance')).toHaveText('100');
  await page.reload();await expect(page.locator('#balance')).toHaveText('100');
  await expect(page.getByRole('button',{name:'New round',exact:true})).toBeVisible();
  await seed(page,{page:'cylinder',cylinder:{loaded:1,current:1,phase:'active',lookUsed:false,reveal:null,result:''}});
  await page.getByRole('button',{name:'Pull chamber 1',exact:true}).click();await expect(page.locator('#balance')).toHaveText('0');
  await expect(page.locator('.game-message')).toContainText('no points');
});

test('Fishing wins by touch only after BITE, blocks repeated rewards, and cancels away',async({page})=>{
  await seed(page,{page:'fishing'});await page.clock.install();await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'Cast your line',exact:true}).click();await page.clock.runFor(2550);
  await expect(page.locator('#fish-signal')).toHaveText('BITE! Reel now!');
  await page.evaluate(()=>{Math.random=()=>.95;});await page.getByRole('button',{name:'Reel in',exact:true}).tap();
  await expect(page.locator('.game-message')).toContainText('golden fish');await expect(page.locator('#balance')).toHaveText('50');
  await page.getByRole('button',{name:'Reel in',exact:true}).dispatchEvent('pointerdown',{button:0,isPrimary:true});await expect(page.locator('#balance')).toHaveText('50');
  await page.getByRole('button',{name:'Cast your line',exact:true}).click();await page.evaluate(()=>window.GameFunLifecycle(false));
  await page.clock.fastForward(7000);await page.evaluate(()=>window.GameFunLifecycle(true));
  await expect(page.locator('.game-message')).toContainText('Cast cancelled');await expect(page.locator('#balance')).toHaveText('50');
});

test('Fishing early held touch loses and Word of the Day changes at local midnight',async({page})=>{
  await seed(page,{page:'fishing'});await page.clock.install();await page.evaluate(()=>{Math.random=()=>0;});
  await page.getByRole('button',{name:'Cast your line',exact:true}).click();
  await page.getByRole('button',{name:'Reel in',exact:true}).dispatchEvent('pointerdown',{button:0,isPrimary:true,pointerType:'touch'});
  await page.clock.runFor(3000);await expect(page.locator('.game-message')).toContainText('Too early');await expect(page.locator('#balance')).toHaveText('0');
  await seed(page,{page:'word'});const midnight=await page.evaluate(()=>new Date(2026,11,16,23,59).getTime());
  await page.clock.setFixedTime(midnight);await page.clock.runFor(600);const word=await page.locator('#daily-word').textContent();
  await page.clock.setFixedTime(midnight+120000);await page.clock.runFor(600);await expect(page.locator('#daily-word')).not.toHaveText(word);
  await page.screenshot({path:'.qa/screenshots/word.png'});
});

test('Tarot shows source text and orientation without changing the balance',async({page})=>{
  await seed(page,{page:'tarot',points:55});await page.clock.install();await page.evaluate(()=>{Math.random=()=>.99;});
  await page.getByRole('button',{name:'Draw a card',exact:true}).click();await page.clock.fastForward(800);
  await expect(page.locator('.tarot-card h2')).toHaveText('The World');await expect(page.locator('.tarot-card')).toContainText('REVERSED');
  await expect(page.locator('.tarot-card p')).toContainText('Finish one loose end');await expect(page.locator('#balance')).toHaveText('55');
  await page.screenshot({path:'.qa/screenshots/tarot.png'});
});

async function installAiFixture(page){
  await page.addInitScript(()=>{
    window.aiFixture={requests:[],cancels:0};const f=window.aiFixture;
    window.Android={loadState:()=>localStorage.getItem('gamefun-v1')||'',saveState:s=>{localStorage.setItem('gamefun-v1',s);return true;},musicStatus:()=>JSON.stringify({revision:0}),musicLibrary:()=> '[]',
      ollamaModels:(endpoint,id)=>{f.requests.push({type:'models',endpoint,id});},
      ollamaChat:(endpoint,model,messages,id)=>{f.requests.push({type:'reply',endpoint,model,messages:JSON.parse(messages),id});},
      cancelOllama:()=>{f.cancels++;}
    };
  });await page.reload();
}

test('Local chat selects installed models, escapes replies, handles errors and ignores cancelled responses',async({page})=>{
  await installAiFixture(page);await page.getByRole('button',{name:'Chat with Shadow',exact:true}).click();
  await page.getByLabel('Ollama server address').fill('http://192.168.1.10:11434');await page.getByRole('button',{name:'Connect',exact:true}).click();
  await page.evaluate(()=>{const r=window.aiFixture.requests.at(-1);window.NativeAIReply(r.id,JSON.stringify({models:['shadow:latest','<img src=x onerror=alert(1)>']}));});
  await expect(page.getByLabel('Ollama model')).toHaveValue('shadow:latest');await expect(page.locator('.screen-chat img')).toHaveCount(0);
  await page.getByLabel('Message to Shadow').fill('hello "Shadow"');await page.getByRole('button',{name:'Send',exact:true}).click();
  expect(await page.evaluate(()=>window.aiFixture.requests.at(-1).messages.at(-1).content)).toBe('hello "Shadow"');
  await page.evaluate(()=>{const r=window.aiFixture.requests.at(-1);window.NativeAIReply(r.id,JSON.stringify({content:'Meow <script>window.pwned=true</script>'}));});
  await expect(page.locator('.chat-bubble.assistant p')).toHaveText('Meow <script>window.pwned=true</script>');expect(await page.evaluate(()=>window.pwned)).toBeUndefined();
  await page.screenshot({path:'.qa/screenshots/chat.png'});
  await page.getByLabel('Message to Shadow').fill('retry me');await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.evaluate(()=>{const r=window.aiFixture.requests.at(-1);window.NativeAIReply(r.id,JSON.stringify({error:'Server offline'}));});
  await expect(page.locator('#ai-status')).toHaveText('Server offline');await expect(page.getByLabel('Message to Shadow')).toHaveValue('retry me');
  await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.evaluate(()=>{const r=window.aiFixture.requests.at(-1);window.NativeAIReply(r.id,JSON.stringify({content:'late reply'}));});
  await expect(page.locator('.chat-log')).not.toContainText('late reply');
  await page.getByRole('button',{name:'Back to Shadow',exact:false}).click();await page.getByRole('button',{name:'Chat with Shadow',exact:true}).click();
  await expect(page.locator('.chat-bubble')).toHaveCount(0);await page.reload();
  await expect(page.getByLabel('Ollama server address')).toHaveValue('http://192.168.1.10:11434');
});

test('Chat errors and empty model lists stay usable on small screens without changing game points',async({page})=>{
  await page.setViewportSize({width:320,height:480});await installAiFixture(page);await seed(page,{page:'chat',points:89});
  await page.getByLabel('Ollama server address').fill('http://192.168.1.10:11434');
  for(const result of [{error:'Cannot reach local Ollama'},{models:[]}]){
    await page.getByRole('button',{name:'Connect',exact:true}).click();
    await page.evaluate(result=>{const r=window.aiFixture.requests.at(-1);window.NativeAIReply(r.id,JSON.stringify(result));},result);
    await expect(page.getByRole('button',{name:'Send',exact:true})).toBeDisabled();await expect(page.locator('#balance')).toHaveText('89');
  }
  await expect(page.locator('#ai-status')).toContainText('No models');
});

test('Home music label reflects playing and paused tracks and hides after stopping',async({page})=>{
  await installMusicFixture(page);await page.getByRole('button',{name:'My pet',exact:true}).click();
  await expect(page.locator('#home-song')).toHaveText('♫ Hide me');
  await page.evaluate(()=>{const previous=Android.musicStatus;Android.musicStatus=()=>JSON.stringify({...JSON.parse(previous()),playing:false,paused:true});});
  await expect(page.locator('#home-song')).toContainText('Paused');await page.locator('#home-song').click();await expect(page.locator('.screen-music')).toBeVisible();
  await page.getByRole('button',{name:'My pet',exact:true}).click();
  await page.evaluate(()=>{const previous=Android.musicStatus;Android.musicStatus=()=>JSON.stringify({...JSON.parse(previous()),playing:false,paused:false});});
  await expect(page.locator('#home-song')).not.toBeVisible();
});

test('server field opens blank, avoids empty requests, and remembers only the owner-entered address',async({page})=>{
  await installAiFixture(page);
  await seed(page,{page:'chat',ollamaEndpoint:'http://127.0.0.1:11434',points:77});
  await expect(page.getByLabel('Ollama server address')).toHaveValue('');
  await expect(page.getByLabel('Ollama server address')).toHaveAttribute('placeholder','Enter your local server address');
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  await expect(page.locator('#ai-status')).toHaveText('Enter your local server address first.');
  expect(await page.evaluate(()=>window.aiFixture.requests.length)).toBe(0);
  await page.getByLabel('Ollama server address').fill('http://127.0.0.1:11434');
  await page.getByRole('button',{name:'Connect',exact:true}).click();
  expect(await page.evaluate(()=>window.aiFixture.requests.at(-1).endpoint)).toBe('http://127.0.0.1:11434');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.reload();
  await expect(page.getByLabel('Ollama server address')).toHaveValue('http://127.0.0.1:11434');
  await expect(page.locator('#balance')).toHaveText('77');
  await page.getByLabel('Ollama server address').fill('');
  await page.getByRole('button',{name:'Back to Shadow',exact:false}).click();
  await page.getByRole('button',{name:'Chat with Shadow',exact:true}).click();await page.reload();
  await expect(page.getByLabel('Ollama server address')).toHaveValue('');
  await page.screenshot({path:'.qa/screenshots/chat-empty-address.png'});
});

async function budgetValue(page,action,label,value){
  await page.getByRole('button',{name:action,exact:true}).click();
  await page.getByLabel(label,{exact:true}).fill(value);
  await page.evaluate(()=>{window.previousBudgetForm=document.querySelector('#budget-form');});
  await page.locator('#budget-form button[type="submit"]').click();
}

test('Budget saves PHP goals, exact savings changes, and to-buy totals independently of shop points',async({page})=>{
  await seed(page,{points:150});await page.getByRole('button',{name:'Utilities',exact:true}).click();await page.getByRole('button',{name:'Budget',exact:true}).click();
  await budgetValue(page,'Set savings goal','Goal balance (PHP)','1000.50');
  await page.evaluate(()=>window.previousBudgetForm.requestSubmit());await expect(page.locator('#budget-balance')).toHaveText('0.00');
  await budgetValue(page,'Add savings','Amount to add (PHP)','100.10');
  await budgetValue(page,'Add savings','Amount to add (PHP)','0.20');
  await budgetValue(page,'Subtract savings','Amount to subtract (PHP)','25.05');
  await expect(page.locator('#budget-balance')).toHaveText('75.25');await expect(page.locator('#budget-missing')).toHaveText('PHP 925.25');
  for(const[name,price]of [['Headphones','250.25'],['Coffee','10.10']]){
    await page.getByRole('button',{name:'Add budget item',exact:true}).click();await page.getByLabel('Budget item name',{exact:true}).fill(name);await page.getByLabel('Item price (PHP)',{exact:true}).fill(price);await page.locator('#budget-form button[type="submit"]').click();
  }
  await expect(page.locator('#budget-total')).toHaveText('PHP 260.35');await page.reload();
  await expect(page.locator('#budget-goal')).toHaveText('1,000.50');await expect(page.locator('#budget-balance')).toHaveText('75.25');await expect(page.locator('.budget-item')).toHaveCount(2);await expect(page.locator('#balance')).toHaveText('150');
  await page.getByRole('button',{name:'Edit budget item Headphones',exact:true}).click();await page.getByRole('button',{name:'Remove',exact:true}).click();await expect(page.locator('#budget-total')).toHaveText('PHP 10.10');await expect(page.locator('#budget-balance')).toHaveText('75.25');
  await page.screenshot({path:'.qa/screenshots/budget.png'});
  expect(await page.evaluate(()=>window.GameFunBack())).toBe(true);
  await expect(page.locator('.screen-utilities')).toBeVisible();
  expect(await page.evaluate(()=>window.GameFunBack())).toBe(true);await expect(page.locator('.pet-room')).toBeVisible();
});

test('Budget rejects overdrafts and fractional centavos and safely displays item names',async({page})=>{
  await seed(page,{page:'budget',budget:{goal:10000,balance:1000,items:[]}});
  await budgetValue(page,'Subtract savings','Amount to subtract (PHP)','11');await expect(page.locator('#budget-error')).toContainText('Savings must stay');await page.getByRole('button',{name:'Close dialog'}).click();
  await expect(page.locator('#budget-balance')).toHaveText('10.00');
  await page.getByRole('button',{name:'Add budget item',exact:true}).click();
  const name='<img src=x onerror=window.budgetXss=true>';
  await page.getByLabel('Budget item name',{exact:true}).fill(name);await page.getByLabel('Item price (PHP)',{exact:true}).fill('1.001');await page.locator('#budget-form button[type="submit"]').click();
  await expect(page.locator('#budget-error')).toContainText('2 decimal places');await page.getByLabel('Item price (PHP)',{exact:true}).fill('1.01');await page.locator('#budget-form button[type="submit"]').click();
  await expect(page.locator('.budget-item>p')).toHaveText(name);await expect(page.locator('.budget-item img')).toHaveCount(0);expect(await page.evaluate(()=>window.budgetXss)).toBeUndefined();
  await expect(page.locator('#budget-total')).toHaveText('PHP 1.01');await expect(page.locator('#budget-balance')).toHaveText('10.00');
});

test('Budget maximum amounts and a full shopping list fit a small phone with internal scrolling',async({page})=>{
  await page.setViewportSize({width:320,height:480});
  await seed(page,{page:'budget',budget:{goal:E.BUDGET_LIMIT,balance:E.BUDGET_LIMIT,items:Array.from({length:100},(_,i)=>({id:String(i),name:'A long item name '+i,price:E.BUDGET_LIMIT}))}});
  await expect(page.locator('#budget-total')).toHaveText('PHP 100,000,000,000.00');
  const sizes=await page.evaluate(()=>{const main=document.querySelector('#main'),list=document.querySelector('.budget-items');return{page:main.scrollHeight<=main.clientHeight+1,horizontal:document.documentElement.scrollWidth<=innerWidth,scrolls:list.scrollHeight>list.clientHeight};});
  expect(sizes).toEqual({page:true,horizontal:true,scrolls:true});
  for(const button of await page.locator('.budget-actions button').all())await expect(button).toBeInViewport();
  await page.locator('.budget-items').evaluate(el=>{el.scrollTop=el.scrollHeight;});await expect(page.getByRole('button',{name:'Edit budget item A long item name 99',exact:true})).toBeInViewport();
  await page.screenshot({path:'.qa/screenshots/budget-small.png'});
});

test('Chat pauses hunger and tax even while waiting for models, then timers resume on leaving',async({page})=>{
  await installAiFixture(page);
  // Move only wall time. Leave the WebView's periodic refresh and animation frames running.
  const now = Date.now();
  await page.clock.setFixedTime(new Date(now));
  await seed(page,{...E.create(now),page:'chat',points:77});
  await page.getByLabel('Ollama server address').fill('http://192.168.1.10:11434');await page.getByRole('button',{name:'Connect',exact:true}).click();
  const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')));
  await expect(page.locator('.chat-timers')).toHaveCount(0);const exitTime = now + 3*E.HOUR;
  await page.clock.setFixedTime(new Date(exitTime));
  const saved = () => page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')));
  await expect.poll(async () => (await saved()).lastSeen).toBe(exitTime);
  const after = await saved();
  expect(after.nextTax-after.lastSeen).toBeCloseTo(before.nextTax-before.lastSeen,-3);expect(after.nextHunger-after.lastSeen).toBeCloseTo(before.nextHunger-before.lastSeen,-3);
  await expect(page.locator('#balance')).toHaveText('77');expect(after.hunger).toBe(0);
  await page.screenshot({path:'.qa/screenshots/chat-paused.png'});
  await page.getByRole('button',{name:'Back to Shadow',exact:false}).click();
  await expect(page.locator('#shadow-terminal')).toBeVisible();
  await page.clock.setFixedTime(new Date(exitTime + 2*E.HOUR - 1000));
  await expect(page.locator('#tax-clock')).toHaveText('00:01');
  await expect(page.locator('#balance')).toHaveText('77');
  await page.clock.setFixedTime(new Date(exitTime + 2*E.HOUR));
  await expect(page.locator('#balance')).toHaveText('0');
  await expect(page.locator('#tax-clock')).toHaveText('02:00:00');
});

test('Background time resumes both chat timers and cancels the pending AI request',async({page})=>{
  await installAiFixture(page);
  const now = Date.now();
  await page.clock.setFixedTime(new Date(now));
  await seed(page,{...E.create(now),page:'chat',points:25,nextTax:now+10000,nextHunger:now+10000});
  await page.getByLabel('Ollama server address').fill('http://192.168.1.10:11434');await page.getByRole('button',{name:'Connect',exact:true}).click();
  await page.clock.setFixedTime(new Date(now+30000));
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')).lastSeen)).toBe(now+30000);
  await expect(page.locator('#balance')).toHaveText('25');
  expect(await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('gamefun-v1'));return s.nextTax-s.lastSeen;})).toBe(10000);
  await page.evaluate(()=>window.GameFunLifecycle(false));
  await page.clock.setFixedTime(new Date(now+45000));
  await page.evaluate(()=>window.GameFunLifecycle(true));
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('gamefun-v1')));expect(saved.points).toBe(0);expect(saved.hunger).toBe(50);await expect(page.locator('#ai-status')).toContainText('cancelled');
});

test('Home landscape loads and button feedback follows reduced motion on pages and dialogs', async ({ page }) => {
  const sky = await page.locator('.pet-room').evaluate(async room => {
    const img = new Image();
    img.src = getComputedStyle(room).backgroundImage.match(/url\("([^"]+)"\)/)[1];
    await img.decode();
    return img.naturalWidth;
  });
  expect(sky).toBeGreaterThan(0);
  for (const reduced of [false, true]) {
    await page.emulateMedia({reducedMotion: reduced ? 'reduce' : 'no-preference'});
    await page.reload();
    const feedback = await page.evaluate(() => {
      const button = document.querySelector('[data-action="feed"]');
      button.click();
      const pulse = !!document.querySelector('.tap-pulse');
      const dialog = document.querySelector('dialog');
      const pop = dialog.getAnimations({subtree:true}).length > 0;
      dialog.querySelector('[data-action="close"]').click();
      document.querySelector('.home-menu [data-page="arcade"]').click();
      const cards = [...document.querySelectorAll('.game-card')];
      return {pulse, pop, movingCards:cards.filter(b=>b.getAnimations().length>0).length};
    });
    expect(feedback).toEqual({pulse:!reduced, pop:!reduced, movingCards:reduced ? 0 : 6});
    await expect(page.locator('.tap-pulse')).toHaveCount(0);
    await expect(page.locator('.game-card')).toHaveCount(6);
    await page.getByRole('button',{name:'My pet'}).click();
  }
});

test('Budget records the edited price once and keeps history after restarting',async({page})=>{
  await seed(page,{page:'budget',budget:{goal:50000,balance:0,items:[{id:'bread',name:'Bread',price:20000}]}});
  await budgetValue(page,'Add savings','Amount to add (PHP)','300');
  await budgetValue(page,'Subtract savings','Amount to subtract (PHP)','10');
  const edit=page.getByRole('button',{name:'Edit budget item Bread'});
  await edit.click();
  await budgetValue(page,'Edit value','New price (PHP)','125.25');
  await expect(page.locator('#budget-total')).toHaveText('PHP 125.25');
  await edit.click();
  await page.getByRole('button',{name:'Mark as done'}).click();
  await expect(page.locator('#budget-balance')).toHaveText('164.75');
  await expect(edit).toHaveCount(0);
  await page.reload();
  await page.locator('[data-action="budget-history"]').click();
  await expect(page.locator('.transaction')).toHaveCount(3);
  await expect(page.locator('.transaction').first()).toContainText('Purchase · Bread');
  await expect(page.locator('.transaction').first()).toContainText('164.75');
  await page.screenshot({path:'.qa/screenshots/budget-history.png'});
});

test('Music timeline shows time and seeks while playing and paused',async({page})=>{
  await installMusicFixture(page);
  await page.evaluate(()=>{
    window.seeks=[];
    Android.musicTime=()=>NativeSongTime('content://two',musicFixture.position||30000,180000,musicFixture.playing);
    Android.seekMusic=(uri,pos)=>{seeks.push([uri,pos]);musicFixture.position=pos;};
    Android.musicTime();
  });
  await expect(page.locator('#song-length')).toHaveText('3:00');
  const slider=page.locator('#music-seek');
  await slider.fill('90000');
  await expect(page.locator('#song-position')).toHaveText('1:30');
  await page.evaluate(()=>{musicFixture.playing=false;});
  await expect.poll(()=>page.evaluate(()=>{Android.musicTime();return document.querySelector('#music-seek').value;})).toBe('90000');
  await slider.fill('61000');
  await expect(page.locator('#song-position')).toHaveText('1:01');
  expect(await page.evaluate(()=>seeks)).toEqual([['content://two',90000],['content://two',61000]]);
  await page.screenshot({path:'.qa/screenshots/music-seek.png'});
});
