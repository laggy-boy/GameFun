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
test('memory earns rewards, board persists, and win bonus is awarded once', async ({ page }) => {
  await page.getByRole('button', {name:'Arcade', exact:true}).click();
  await page.locator('[data-page="memory"]').click();
  let saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gamefun-v1')));
  for (let value = 0; value < 6; value++) {
    const indices = saved.memory.deck.flatMap((n,i) => n === value ? [i] : []);
    await page.locator(`[data-card="${indices[0]}"]`).click();
    await page.locator(`[data-card="${indices[1]}"]`).click();
    if (!value) { await page.reload(); await expect(page.locator('.matched')).toHaveCount(2); }
  }
  await expect(page.locator('#balance')).toHaveText('100');
  await page.reload();
  await expect(page.locator('#balance')).toHaveText('100');
  await expect(page.locator('.matched')).toHaveCount(12);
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
