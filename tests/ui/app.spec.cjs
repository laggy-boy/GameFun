const { test, expect } = require('@playwright/test');
const E = require('../../app/src/main/assets/engine.js');
const fs = require('node:fs');
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.pet-room')).toBeVisible();
});
async function seed(page, patch) {
  const state = { ...E.create(), ...patch };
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
      await page.locator(`.bottom-nav button[data-page="${name === 'Pet' ? 'pet' : name.toLowerCase()}"]`).click();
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
  await expect(page.locator('#hunger-number')).toHaveText('100 / 150 full');
  await page.getByRole('button', {name:'Feed Shadow'}).click();
  await expect(page.locator('[data-feed="1"]')).toBeDisabled();
  await page.getByRole('button', {name:'Close dialog'}).click();
  await page.reload();
  await expect(page.locator('#hunger-number')).toHaveText('100 / 150 full');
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
  await seed(page, {points:12, stock:[5,2,1], nextHunger:now-E.HOUR*4});
  await page.getByRole('button', {name:'Give Shadow a fresh start'}).click();
  await expect(page.locator('#hunger-number')).toHaveText('150 / 150 full');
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
test('slots reject invalid bets and preserve the original whole-balance jackpot', async ({ page }) => {
  await seed(page, {points:100, page:'casino'});
  await page.locator('#bet').fill('-10');
  await page.getByRole('button', {name:'Spin'}).click();
  await expect(page.locator('#balance')).toHaveText('100');
  await page.evaluate(() => { Math.random = () => 0; });
  await page.locator('#bet').fill('10');
  await page.getByRole('button', {name:'Spin'}).click();
  await expect(page.locator('#balance')).toHaveText('200');
  await expect(page.locator('#casino-result')).toContainText('entire balance doubled');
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
