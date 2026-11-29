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
test('roulette jackpot adds twice the bet and leaves the remaining balance alone', () => {
  const s = E.create(start); s.points = 100;
  assert.equal(E.casino(s, -1, [1, 1, 1]), null);
  assert.equal(E.casino(s, 10, [2, 2, 2]), true); assert.equal(s.points, 120);
  assert.equal(E.casino(s, 10, [1, 2, 3]), false); assert.equal(s.points, 110);
});
test('repeated small roulette jackpots cannot multiply the whole point balance', () => {
  const s = E.create(start); s.points = 1000000;
  for (let i = 0; i < 100; i++) E.casino(s, 1, [1,1,1]);
  assert.equal(s.points, 1000200);
});
test('roulette bounds bets to prevent overflow and rejects malformed inputs', () => {
  const s = E.create(start); s.points = 2147483645;
  assert.equal(E.maximumCasinoBet(s), 1);
  assert.equal(E.casino(s, 2, [1,1,1]), null);
  assert.equal(E.casino(s, 1, [1,1,1]), true); assert.equal(s.points, 2147483647);
  assert.equal(E.maximumCasinoBet(s), 0); assert.equal(E.casino(s, 1, [1,1,1]), null);
  s.points = 100;
  for (const bet of [NaN,Infinity,0,-1,1.5,101]) assert.equal(E.casino(s, bet, [1,1,1]), null);
  for (const reels of [null,[],[1],[1,1,1,1],[4,4,4],[NaN,NaN,NaN]]) assert.equal(E.casino(s, 1, reels), null);
  assert.equal(s.points, 100);
});
test('roulette uses the post-tax balance instead of awarding a stale bet', () => {
  const s = E.create(start); s.points = 500;
  E.advance(s, start + 2*H, true);
  assert.equal(E.casino(s, 10, [1,1,1]), null); assert.equal(s.points,0);
});
test('normal sleep preserves the hunger deadline, premium bonus, and tax deadline', () => {
  const s = E.create(start); s.hunger = 50; s.stock[1] = 1;
  E.feed(s,1,start);
  const hungerAt = s.nextHunger, taxAt = s.nextTax;
  E.advance(s,start + 20*M); E.sleep(s,start + 20*M);
  E.advance(s,start + 30*M); E.sleep(s,start + 30*M);
  assert.equal(s.nextHunger,hungerAt); assert.equal(s.nextTax,taxAt);
  for (let i = 0; i < 20; i++) { E.sleep(s,start + 30*M); E.sleep(s,start + 30*M); }
  assert.equal(s.nextHunger,hungerAt); assert.equal(s.nextTax,taxAt);
});
test('sleep does not pause hunger; only waking from active grace gives a feeding hour', () => {
  const s = E.create(start); E.sleep(s,start);
  E.advance(s,start+3*H); assert.equal(s.hunger,150); assert.equal(s.dead,false);
  E.sleep(s,start+4*H);
  assert.equal(s.nextHunger,start+5*H); assert.equal(s.deadline,0); assert.equal(s.sleeping,false);
  E.advance(s,start+5*H); assert.equal(s.dead,true);
});
test('an expired sleeping grace period cannot be bypassed by waking', () => {
  const s = E.create(start); E.sleep(s,start);
  E.advance(s,start+27*H); E.sleep(s,start+27*H);
  assert.equal(s.dead,true); assert.equal(s.sleeping,true);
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
  const s = E.create(start); s.snake = {body:[]}; s.memory = {deck:[]}; s.guess = {secret:8}; s.rps = {playerScore:100};
  const restored = E.load(JSON.stringify(s), start);
  assert.equal(restored.snake, null); assert.equal(restored.memory, undefined);
  assert.equal(restored.guess, null); assert.equal(restored.rps, null);
});
test('v1 upgrade removes Memory and preserves all other progress', () => {
  const old = {...E.create(start), points:450, hunger:50, stock:[8,2,1], memory:{deck:[1]}, page:'memory', tasks:[{id:'1',text:'Keep me'}]};
  const restored = E.load(JSON.stringify(old), start);
  assert.equal(restored.page, 'arcade'); assert.equal('memory' in restored, false);
  assert.equal(restored.points, 450); assert.deepEqual(restored.stock, [8,2,1]); assert.equal(restored.tasks[0].text, 'Keep me');
});
test('Guess the Number pays exactly 20/10/5 for the first/second/third try', () => {
  for (const [misses, expected] of [[[],20],[[1],10],[[1,2],5]]) {
    const s = E.create(start); E.startGuess(s, () => .99);
    for (const miss of misses) assert.equal(E.guessNumber(s, miss).reward, 0);
    assert.equal(E.guessNumber(s, 5).reward, expected); assert.equal(s.points, expected);
    assert.equal(E.guessNumber(s, 5), null); assert.equal(s.points, expected);
  }
});
test('guess hints, invalid inputs, repeated guesses, and three misses', () => {
  const s = E.create(start); E.startGuess(s, () => .5);
  assert.equal(s.guess.secret, 3); assert.equal(E.guessNumber(s, 0), null);
  assert.equal(E.guessNumber(s, 1).hint, 'Too low'); assert.equal(E.guessNumber(s, 1), null);
  assert.equal(E.guessNumber(s, 5).hint, 'Too high'); assert.equal(E.guessNumber(s, 4).over, true);
  assert.equal(E.guessNumber(s, 3), null); assert.equal(s.points, 0);
});
test('new game progress restores and cannot repay a finished game', () => {
  const s = E.create(start); E.startGuess(s, () => .99); E.guessNumber(s, 1); E.startRps(s);
  for (let i = 0; i < 4; i++) E.playRps(s, 3, 1);
  const restored = E.load(JSON.stringify(s), start);
  assert.equal(E.guessNumber(restored, 5).reward, 10);
  assert.equal(E.playRps(restored, 3, 1).reward, 50);
  const complete = E.load(JSON.stringify(restored), start);
  assert.equal(E.playRps(complete, 3, 1), null); assert.equal(E.guessNumber(complete, 5), null); assert.equal(complete.points, 60);
});
test('RPS implements every pair according to the source controls', () => {
  const results = [[0,1,-1],[-1,0,1],[1,-1,0]];
  for (let p = 1; p <= 3; p++) for (let shadow = 1; shadow <= 3; shadow++) assert.equal(E.rpsResult(p, shadow), results[p-1][shadow-1]);
  assert.equal(E.rpsResult(4,1), null);
});
test('RPS draws do not advance scores and losing a match awards nothing', () => {
  const s = E.create(start); E.startRps(s);
  for (let i = 0; i < 9; i++) E.playRps(s, 1, 1);
  assert.equal(s.rps.playerScore, 0); assert.equal(s.rps.shadowScore, 0);
  for (let i = 0; i < 5; i++) E.playRps(s, 1, 3);
  assert.equal(s.rps.shadowScore, 5); assert.equal(s.points, 0); assert.equal(E.playRps(s, 3, 1), null);
});
