const {test,expect} = require('@playwright/test');
const fs = require('node:fs');

// Generate a small two-page document for tests only. No PDFs ship with the app.
function pdf(name='Field notes.pdf', first='A quiet morning.', second='The last word.') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [4 0 R 6 0 R] /Count 2 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  for (const line of [first,second]) {
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 480] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>');
    const stream = '0.4 0.2 0.8 rg 0 0 360 480 re f 1 g BT /F1 14 Tf 20 400 Td 18 TL ('+line.split('|').join(') Tj T* (')+') Tj ET';
    objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
  }
  let body='%PDF-1.4\n', offsets='0000000000 65535 f \n';
  objects.forEach((object,i)=>{
    offsets+=String(body.length).padStart(10,'0')+' 00000 n \n';
    body+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
  });
  const xref=body.length;
  body+='xref\n0 8\n'+offsets+'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return {name,mimeType:'application/pdf',buffer:Buffer.from(body)};
}
const shot=async(page,name)=>{
  fs.mkdirSync('.qa/screenshots',{recursive:true});
  await page.screenshot({path:'.qa/screenshots/reader-'+name+'.png',animations:'disabled'});
};
const open=async(page,file=pdf())=>{
  await page.locator('#pdf-file').setInputFiles(file);
  await expect(page.locator('#pdf-speak')).toBeEnabled();
};
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    window.spoken=[];
    window.ReaderVoice={speak(id,text,rate){window.spoken.push({id,text,rate});},cancel(){}};
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Skip tutorial'}).click();
  await page.getByRole('button',{name:'PDF reader'}).click();
});

test('PDF history survives a restart, remembers pages and removes only the selected copy',async({page})=>{
  await expect(page.getByRole('button',{name:'Open PDF',exact:true})).toHaveCount(1);
  await expect(page.locator('#pdf-history')).toContainText('No PDFs yet');
  await shot(page,'empty');
  const picker = page.waitForEvent('filechooser');
  await page.locator('#pdf-open').click();
  await (await picker).setFiles(pdf());
  await expect(page.locator('#pdf-count')).toHaveText('Page 1 of 2');
  await expect.poll(()=>page.locator('canvas').evaluate(el=>el.getContext('2d').getImageData(10,10,1,1).data[3])).toBe(255);
  await page.locator('#zoom-in').click();
  await expect(page.locator('#zoom-fit')).toHaveText('125%');
  await page.locator('#pdf-next').click();
  await expect(page.locator('#pdf-text')).toHaveText('The last word.');
  await page.evaluate(()=>window.GameFunBack());
  await expect(page.locator('.pdf-reopen')).toContainText('Page 2 of 2');
  await page.reload();
  await page.locator('.pdf-reopen').click();
  await expect(page.locator('#pdf-text')).toHaveText('The last word.');
  await page.locator('#pdf-library').click();
  await open(page);
  await page.locator('#pdf-library').click();
  await expect(page.locator('.pdf-item')).toHaveCount(1);
  await open(page,pdf('Night sky.pdf','A second file.'));
  await page.locator('#pdf-library').click();
  await expect(page.locator('.pdf-item')).toHaveCount(2);
  await shot(page,'history');
  await page.setViewportSize({width:320,height:480});
  await page.getByRole('button',{name:'Remove Field notes.pdf from history'}).click();
  await page.getByRole('button',{name:'Confirm removal of Field notes.pdf'}).click();
  await expect(page.locator('.pdf-item')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.pdf-reopen')).toHaveCount(1);
  await expect(page.locator('.pdf-reopen')).toContainText('Night sky.pdf');
  await page.locator('#pdf-file').setInputFiles({...pdf(),buffer:Buffer.from('not a document')});
  await expect(page.locator('#pdf-status')).toContainText('Could not open');
  await expect(page.locator('.pdf-item')).toHaveCount(1);
});

for (const mode of ['Page','Text']) test(mode+' continues aloud across pages, ignores old callbacks and stops at the end', async({page})=>{
  await open(page);
  if (mode==='Text') await page.locator('#text-view').click();
  await page.locator('#pdf-rate').selectOption('1.5');
  await page.locator('#pdf-speak').click();
  const first = await page.evaluate(()=>spoken[0]);
  expect(first.text).toBe('A quiet morning.');
  const mark = page.locator('#pdf-text mark');
  if (mode==='Text') {
    await expect(mark).toHaveText(first.text);
    await page.evaluate(id=>readerSpeech(id,'range',2,7),first.id);
    await expect(mark).toHaveText('quiet');
    await shot(page,'highlight');
    await page.locator('#pdf-speak').click();
    await expect(page.locator('#pdf-speak')).toContainText('Resume');
    await expect(mark).toHaveText('quiet');
    await page.locator('#pdf-speak').click();
    expect(await page.evaluate(()=>spoken.at(-1).text)).toBe('quiet morning.');
    await page.evaluate(id=>readerSpeech(id,'done',0),first.id);
    await expect(page.locator('#pdf-count')).toHaveText('Page 1 of 2');
  }
  await page.evaluate(()=>readerSpeech(spoken.at(-1).id,'done',0));
  await expect(page.locator('#pdf-count')).toHaveText('Page 2 of 2');
  await expect.poll(()=>page.evaluate(()=>spoken.at(-1).text)).toBe('The last word.');
  expect(await page.evaluate(()=>spoken.at(-1).rate)).toBe(1.5);
  if (mode==='Text') await expect(mark).toHaveText('The last word.');
  await page.evaluate(()=>readerSpeech(spoken.at(-1).id,'done',0));
  await expect(mark).toHaveCount(0);
  await expect(page.locator('#pdf-speak')).toContainText('Read aloud');
  await expect(page.locator('#pdf-count')).toHaveText('Page 2 of 2');
});

test('Read aloud follows visible words, pauses away and cancels on Stop',async({page})=>{
  await page.setViewportSize({width:320,height:480});
  await open(page,pdf('History.pdf','reading reading reading reading|'.repeat(5)+'here.'));
  await page.locator('#text-view').click();
  await page.locator('#pdf-speak').click();
  await expect(page.locator('#pdf-text')).toHaveText('reading '.repeat(20)+'here.');
  await page.locator('#zoom-in').click();
  await page.locator('#zoom-in').click();
  await page.evaluate(()=>readerSpeech(spoken.at(-1).id,'range',160,164));
  expect(await page.locator('#pdf-panel').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator('mark')).toHaveText('here');
  await expect(page.locator('mark')).toBeInViewport();
  await page.locator('#pdf-rate').selectOption('0.75');
  expect(await page.evaluate(()=>spoken.at(-1).text)).toBe('here.');
  await page.evaluate(()=>{GameFunLifecycle(false);GameFunLifecycle(true);});
  await expect(page.locator('#pdf-speak')).toContainText('Resume');
  await page.locator('#pdf-speak').click();
  await page.locator('#pdf-stop').click();
  await page.evaluate(()=>readerSpeech(spoken.at(-1).id,'done',0));
  await expect(page.locator('mark')).toHaveCount(0);
  await expect(page.locator('#pdf-count')).toHaveText('Page 1 of 2');
});
