const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/src/main/assets/engine.js');
const start = 1_800_000_000_000, H = E.HOUR, M = E.MINUTE;
test('offline hunger catches up and death cannot be bypassed by feeding', () => {
  const s = E.create(start); E.advance(s, start + 3 * H);
  assert.equal(s.dead, true); assert.equal(s.hunger, 150);
  assert.ok(E.feed(s, 0, start + 3 * H));
  E.revive(s, start + 3 * H); assert.equal(s.stock[0], 2);
});
test('sleep gives 24 hours grace after reaching hunger 150', () => {
  const s = E.create(start); E.sleep(s, start);
  E.advance(s, start + 26 * H); assert.equal(s.dead, false);
  E.advance(s, start + 27 * H); assert.equal(s.dead, true);
});
test('AFK is identical across many ticks and one process death', () => {
  const a = E.create(start), b = E.create(start);
  E.afk(a, true, start); E.afk(b, true, start);
  for (let t = 1; t <= 127; t++) E.advance(a, start + t * M);
  const restored = E.load(JSON.stringify(b), start + 127 * M);
  E.advance(restored, start + 127 * M);
  assert.equal(a.points, 70); assert.equal(restored.points, a.points);
  assert.equal(restored.hunger, a.hunger);
});
test('tax discards pre-tax partial AFK minutes and retains later partial minute', () => {
  const s = E.create(start); E.afk(s, true, start + 30_000);
  E.advance(s, start + 2 * H + 90_000);
  assert.equal(s.points, 10); assert.equal(s.afkAt, start + 2 * H + M);
});
test('AFK cannot accumulate after pet death even if not reopened for days', () => {
  const s = E.create(start); E.afk(s, true, start);
  E.advance(s, start + 7 * 24 * H); assert.equal(s.afk, false); assert.equal(s.points, 0);
});
test('food bonuses only extend next hunger and enforce inventory and cooldown', () => {
  const s = E.create(start); s.hunger = 100; s.stock[1] = 2;
  assert.equal(E.feed(s, 1, start), null); assert.equal(s.nextHunger, start + 2 * H);
  assert.ok(E.feed(s, 1, start)); E.advance(s, start + 2 * H);
  assert.equal(s.hunger, 100); assert.equal(s.nextHunger, start + 3 * H);
});
test('only visible menu time freezes hunger; tax still runs', () => {
  const s = E.create(start); s.points = 100;
  E.advance(s, start + 2 * H, true); assert.equal(s.hunger, 0); assert.equal(s.points, 0);
  E.advance(s, start + 3 * H, false); assert.equal(s.hunger, 50);
});
test('clock rollback retains remaining deadlines', () => {
  const s = E.create(start); E.advance(s, start - H);
  assert.equal(s.nextHunger - s.lastSeen, H); assert.equal(s.nextTax - s.lastSeen, 2 * H);
});
test('casino rejects bad bets and matches original whole-balance jackpot', () => {
  const s = E.create(start); s.points = 100;
  assert.equal(E.casino(s, -1, [1, 1, 1]), null);
  assert.equal(E.casino(s, 10, [2, 2, 2]), true); assert.equal(s.points, 200);
  assert.equal(E.casino(s, 10, [1, 2, 3]), false); assert.equal(s.points, 190);
});
test('snake allows departing tail and prevents rapid direction reversal', () => {
  const snake = new E.Snake({ body: [{x:1,y:1},{x:1,y:2},{x:0,y:2},{x:0,y:1}], dir:{x:0,y:-1}, apple:{x:5,y:5} });
  snake.steer(-1, 0); assert.equal(snake.step(), 0); assert.equal(snake.over, false);
  const normal = new E.Snake(); normal.steer(0, -1); normal.steer(-1, 0);
  assert.deepEqual(normal.next, {x:0,y:-1});
});
test('snake rewards exactly once and restores paused board state', () => {
  const snake = new E.Snake(); snake.apple = {x:9,y:6};
  assert.equal(snake.step(), 10); assert.equal(snake.score, 1);
  const restored = new E.Snake(JSON.parse(JSON.stringify(snake.save())));
  assert.deepEqual(restored.body, snake.body); assert.equal(restored.score, 1);
});
test('corrupt saves safely start a fresh pet', () => {
  assert.equal(E.load('{bad', start).stock[0], 2);
  assert.equal(E.load('{"schema":1,"nextHunger":1,"nextTax":2,"stock":[]}', start).hunger, 0);
  const s = E.create(start); s.snake = {body:[]}; s.memory = {deck:[]};
  const restored = E.load(JSON.stringify(s), start);
  assert.equal(restored.snake, null); assert.equal(restored.memory, null);
});
