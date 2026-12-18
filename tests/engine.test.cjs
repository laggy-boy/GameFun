const { test } = require('node:test');
const assert = require('node:assert/strict');
const E = require('../app/src/main/assets/engine.js');
const start = 1_800_000_000_000, H = E.HOUR, M = E.MINUTE;
test('offline hunger catches up and death cannot be bypassed by feeding', () => {
  const s = E.create(start); E.advance(s, start + 24 * H);
  assert.equal(s.dead, true); assert.equal(s.hunger, 150);
  assert.ok(E.feed(s, 0, start + 24 * H));
  E.revive(s, start + 24 * H); assert.equal(s.stock[0], 2);
});
test('sleep gives 24 hours grace after reaching hunger 150', () => {
  const s = E.create(start); E.sleep(s, start);
  E.advance(s, start + 47 * H); assert.equal(s.dead, false);
  E.advance(s, start + 48 * H); assert.equal(s.dead, true);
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
  assert.equal(E.feed(s, 1, start), null); assert.equal(s.nextHunger, start + 9 * H);
  assert.ok(E.feed(s, 1, start)); E.advance(s, start + 9 * H);
  assert.equal(s.hunger, 100); assert.equal(s.nextHunger, start + 17 * H);
});
test('only visible menu time freezes hunger; tax still runs', () => {
  const s = E.create(start); s.points = 100;
  E.advance(s, start + 2 * H, true); assert.equal(s.hunger, 0); assert.equal(s.points, 0);
  E.advance(s, start + 10 * H, false); assert.equal(s.hunger, 50);
});
test('clock rollback retains remaining deadlines', () => {
  const s = E.create(start); E.advance(s, start - H);
  assert.equal(s.nextHunger - s.lastSeen, 8 * H); assert.equal(s.nextTax - s.lastSeen, 2 * H);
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
  E.advance(s,start+24*H); assert.equal(s.hunger,150); assert.equal(s.dead,false);
  E.sleep(s,start+25*H);
  assert.equal(s.nextHunger,start+26*H); assert.equal(s.deadline,0); assert.equal(s.sleeping,false);
  E.advance(s,start+26*H); assert.equal(s.dead,true);
});
test('an expired sleeping grace period cannot be bypassed by waking', () => {
  const s = E.create(start); E.sleep(s,start);
  E.advance(s,start+48*H); E.sleep(s,start+27*H);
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

test('Quick Draw follows the reference reward tiers and random window bounds', () => {
  for (const [ms, expected] of [[0,100],[1000,100],[1001,50],[1500,50],[1501,25],[2000,25],[2001,10]]) assert.equal(E.quickDrawReward(ms), expected);
  const q = new E.QuickDraw();
  q.start(100, () => 0); assert.equal(q.limit, 350); assert.equal(q.waitUntil, 2100);
  assert.equal(q.start(200, () => .999999), false);
  q.cancel(); q.start(100, () => .999999); assert.equal(q.limit, 3000); assert.equal(q.waitUntil, 5100);
});
test('Quick Draw early inputs lose even if the cue has not yet rendered after a delay', () => {
  const s = E.create(start), q = new E.QuickDraw(); q.start(0, () => 0);
  assert.equal(q.shoot(s, 2500).kind, 'early'); assert.equal(s.points, 0);
  assert.equal(q.shoot(s, 2501), null); q.tick(2600); assert.equal(q.phase, 'over');
});
test('Quick Draw starts its window at the visible cue and rewards a winning shot once', () => {
  for (const [elapsed,reward] of [[200,100],[1000,100],[1250,50],[1500,50],[1750,25],[2000,25],[2500,10]]) {
    const s = E.create(start), q = new E.QuickDraw(); q.start(0, () => .999999);
    q.tick(8000); assert.equal(q.fireAt, 8000);
    assert.equal(q.shoot(s, 8000 + elapsed).reward, reward);
    assert.equal(s.points, reward); assert.equal(s.quickDrawBest, elapsed);
    assert.equal(q.shoot(s, 8001 + elapsed), null); assert.equal(s.points, reward);
  }
});
test('Quick Draw ties, expired windows, and cancelled rounds cannot pay points', () => {
  for (const elapsed of [350,351,5000]) {
    const s = E.create(start), q = new E.QuickDraw(); q.start(0, () => 0); q.tick(2000);
    assert.equal(q.shoot(s, 2000 + elapsed).kind, 'slow'); assert.equal(s.points, 0);
  }
  const s = E.create(start), q = new E.QuickDraw(); q.start(0, () => 0); q.tick(2000); q.tick(2350);
  assert.equal(q.result.kind, 'slow'); assert.equal(q.shoot(s, 2351), null);
  q.start(3000, () => 0); q.cancel(); assert.equal(q.shoot(s, 3010), null); assert.equal(s.points, 0);
});
test('Quick Draw records the fastest win, caps points, and retains results across upgrades', () => {
  const s = E.create(start), q = new E.QuickDraw(); s.points = 2147483640;
  for (const elapsed of [220,110,200]) { q.start(0, () => 0); q.tick(2000); q.shoot(s, 2000 + elapsed); }
  assert.equal(s.quickDrawBest,110); assert.equal(s.points,2147483647); s.tutorialDone=true;
  const restored = E.load(JSON.stringify(s),start); assert.equal(restored.quickDrawBest,110); assert.equal(restored.tutorialDone,true);
  const old = {...s}; delete old.quickDrawBest; delete old.tutorialDone;
  const upgraded=E.load(JSON.stringify(old),start); assert.equal(upgraded.quickDrawBest,0); assert.equal(upgraded.tutorialDone,false); assert.deepEqual(upgraded.stock,s.stock);
  const malformed=E.load(JSON.stringify({...s,tutorialDone:'yes',quickDrawBest:-1}),start);
  assert.equal(malformed.tutorialDone,false); assert.equal(malformed.quickDrawBest,0);
});

test('v4.0.3 keeps the legacy countdown once, then uses eight hours, including new lives', () => {
  const old={...E.create(start),nextHunger:start+H,points:123,tasks:[{id:'1',text:'Keep me'}]};
  delete old.quickDrawReadyAt; delete old.quickDrawActive;
  const upgraded=E.load(JSON.stringify(old),start); assert.equal(upgraded.nextHunger,start+H);
  E.advance(upgraded,start+H); assert.equal(upgraded.hunger,50); assert.equal(upgraded.nextHunger,start+9*H);
  assert.equal(upgraded.tasks[0].text,'Keep me'); assert.equal(upgraded.points,123);
  E.revive(upgraded,start+10*H); assert.equal(upgraded.nextHunger,start+18*H);
});

test('Quick Draw cooldown starts after every completed or abandoned duel and survives process loss', () => {
  for(const mode of ['early','win','slow','cancel']) {
    const s=E.create(start),q=new E.QuickDraw();
    assert.equal(E.startQuickDraw(s,q,0,start,()=>0),true);
    if(mode==='cancel')q.cancel();
    else if(mode==='early')q.shoot(s,100);
    else {q.tick(2000); if(mode==='win')q.shoot(s,2100);else q.tick(2350);}
    E.finishQuickDraw(s,q,start+10000); assert.equal(s.quickDrawReadyAt,start+10000+H);
    const restored=E.load(JSON.stringify(s),start+20000);
    assert.equal(E.startQuickDraw(restored,new E.QuickDraw(),0,start+H),false);
    assert.equal(E.startQuickDraw(restored,new E.QuickDraw(),0,start+H+10000,()=>0),true);
  }
  const s=E.create(start),q=new E.QuickDraw();
  assert.equal(s.quickDrawReadyAt,0); q.cancel(); E.finishQuickDraw(s,q,start); assert.equal(s.quickDrawReadyAt,0);
  E.startQuickDraw(s,q,0,start,()=>0);
  const restored=E.load(JSON.stringify(s),start+30000); assert.equal(restored.quickDrawActive,false);
  assert.equal(restored.quickDrawReadyAt,start+30000+H);
  E.advance(restored,start+30000); E.advance(restored,start-M); assert.equal(restored.quickDrawReadyAt-(start-M),H);
});

test('Cylinder preserves its loaded chamber and inspect use, and settles rewards only once', () => {
  for(let loaded=1;loaded<=6;loaded++) {
    const s=E.create(start); E.startCylinder(s,()=>(loaded-1)/6);
    E.startCylinder(s,()=>.99); assert.equal(s.cylinder.loaded,loaded);
    const look=E.inspectCylinder(s); assert.deepEqual(look,{chamber:2,loaded:loaded===2});
    assert.equal(E.inspectCylinder(s),null);
    const restored=E.load(JSON.stringify(s),start); assert.equal(restored.cylinder.loaded,loaded); assert.equal(restored.cylinder.lookUsed,true);
    while(restored.cylinder.current<loaded)assert.equal(E.pullCylinder(restored),true);
    assert.equal(E.quitCylinder(restored),100); assert.equal(E.quitCylinder(restored),null); assert.equal(E.pullCylinder(restored),null); assert.equal(restored.points,100);
  }
});

test('Cylinder collection matches distance and loaded pulls cannot award a reward', () => {
  for(const [loaded,reward]of [[1,100],[2,50],[3,0],[6,0]]) {
    const s=E.create(start); E.startCylinder(s,()=>(loaded-1)/6); assert.equal(E.quitCylinder(s),reward); assert.equal(s.points,reward);
  }
  const s=E.create(start); E.startCylinder(s,()=>0); assert.equal(E.pullCylinder(s),false); assert.equal(E.quitCylinder(s),null); assert.equal(s.points,0);
  E.startCylinder(s,()=>.99); for(let i=0;i<5;i++)E.pullCylinder(s);
  assert.deepEqual(E.inspectCylinder(s),{chamber:6,loaded:true});
  const bad={...s,cylinder:{...s.cylinder,loaded:99}}; assert.equal(E.load(JSON.stringify(bad),start).cylinder,null);
});

test('Fishing reward boundaries, early reels, timeout, repeat input, and cancellation', () => {
  for(const[roll,reward]of [[1,10],[65,10],[66,25],[90,25],[91,50],[100,50]])assert.equal(E.fishingReward(roll),reward);
  for(const[roll,reward]of [[0,10],[.65,25],[.9,50]]) {
    const s=E.create(start),f=new E.Fishing(); f.start(0,()=>0); assert.equal(f.waitUntil,2500);
    f.tick(4000); assert.equal(f.reel(s,5499,()=>roll),reward); assert.equal(f.reel(s,5500),null); assert.equal(s.points,reward);
  }
  const s=E.create(start),f=new E.Fishing(); f.start(0,()=>.999999);assert.equal(f.waitUntil,6000);
  assert.equal(f.reel(s,7000),0); assert.match(f.result,/early/);
  f.start(0,()=>0);f.tick(2500);assert.equal(f.reel(s,4000),0);
  f.start(0,()=>0);f.tick(2500);f.tick(4000);assert.equal(f.reel(s,4001),null);
  f.start(0,()=>0);f.cancel();assert.equal(f.reel(s,100),null);assert.equal(s.points,0);
});

test('Coin Flip and Tarot stay within the source outcomes without changing points', () => {
  assert.equal(E.coinFlip(()=>0),1);assert.equal(E.coinFlip(()=>.999999),2);
  let i=0;const sequence=[0,0,.999999,.999999],rng=()=>sequence[i++];
  assert.deepEqual(E.drawTarot(rng),{name:'The Fool',reversed:false,prompt:'A fresh start. What small adventure could you try?'});
  assert.equal(E.drawTarot(rng).name,'The World');
});

test('Word of the Day uses local calendar dates with leap-year and 31-day wrap behavior', () => {
  const names=[];for(let d=1;d<=31;d++)names.push(E.dailyWord(new Date(2026,0,d)).word);
  assert.equal(new Set(names).size,31);
  assert.deepEqual(E.dailyWord(new Date(2024,1,29)),E.dailyWord(new Date(2024,2,31)));
  assert.notEqual(E.dailyWord(new Date(2024,1,28)).word,E.dailyWord(new Date(2024,2,1)).word);
  assert.deepEqual(E.dailyWord(new Date(2026,11,16,0,0)),E.dailyWord(new Date(2026,11,16,23,59)));
  assert.notEqual(E.dailyWord(new Date(2026,11,16,23,59)).word,E.dailyWord(new Date(2026,11,17,0,0)).word);
});

test('server address starts blank, clears the old automatic default, and retains owner input',()=>{
  assert.equal(E.create(start).ollamaEndpoint,'');
  for(const raw of ['',null,42,'http://127.0.0.1:11434']) {
    const old={...E.create(start),ollamaEndpoint:raw,points:77};delete old.ollamaEndpointSet;
    const migrated=E.load(JSON.stringify(old),start);assert.equal(migrated.ollamaEndpoint,'');assert.equal(migrated.points,77);
  }
  for(const address of ['http://192.168.1.10:11434','http://127.0.0.1:11434','']) {
    const typed={...E.create(start),ollamaEndpoint:address,ollamaEndpointSet:true};
    assert.equal(E.load(JSON.stringify(typed),start).ollamaEndpoint,address);
  }
  const custom={...E.create(start),ollamaEndpoint:'http://10.0.0.2:11434'};delete custom.ollamaEndpointSet;
  assert.equal(E.load(JSON.stringify(custom),start).ollamaEndpoint,'http://10.0.0.2:11434');
});

test('budget amounts parse to exact centavos and reject malformed or out-of-range values',()=>{
  for(const [text,cents]of [['0',0],['.5',50],['0.10',10],['+12.30',1230],['1.',100],[' 45.67 ',4567],['1000000000.00',100000000000]])assert.equal(E.parseBudgetAmount(text),cents);
  assert.equal(E.parseBudgetAmount('-1.25',true),-125);
  for(const text of ['', ' ', '.', '+', '-1','1.234','1,000','1e3','NaN','Infinity','1x','1000000000.01'])assert.equal(E.parseBudgetAmount(text),null,text);
  for(const value of [NaN,Infinity,null,12,{}])assert.equal(E.parseBudgetAmount(value),null);
});

test('budget goals and savings use exact decimals, enforce bounds, and never change shop points',()=>{
  const s=E.create(start);s.points=55;
  assert.equal(E.setBudgetGoal(s,'500.50'),null);assert.equal(s.budget.goal,50050);
  assert.equal(E.changeSavings(s,'0.10'),null);assert.equal(E.changeSavings(s,'0.20'),null);assert.equal(s.budget.balance,30);
  assert.equal(E.changeSavings(s,'0.10',true),null);assert.equal(s.budget.balance,20);
  assert.ok(E.changeSavings(s,'0.21',true));assert.equal(s.budget.balance,20);
  assert.ok(E.setBudgetGoal(s,'-1'));assert.equal(s.budget.goal,50050);
  s.budget.balance=E.BUDGET_LIMIT;assert.ok(E.changeSavings(s,'0.01'));assert.equal(s.budget.balance,E.BUDGET_LIMIT);
  assert.equal(s.points,55);
});

test('budget to-buy items total exactly and deletion never deducts savings',()=>{
  const s=E.create(start);s.budget.balance=20000;
  assert.equal(E.addBudgetItem(s,'  Book  ','10.10','a'),null);assert.equal(E.addBudgetItem(s,'Pen','0.20','b'),null);
  assert.equal(E.budgetTotal(s),1030);assert.equal(s.budget.items[0].name,'Book');
  assert.ok(E.addBudgetItem(s,'Duplicate','1','a'));assert.ok(E.addBudgetItem(s,'   ','1','c'));assert.ok(E.addBudgetItem(s,'Wrong','-1','c'));
  assert.equal(E.removeBudgetItem(s,'a'),true);assert.equal(E.removeBudgetItem(s,'a'),false);assert.equal(E.budgetTotal(s),20);assert.equal(s.budget.balance,20000);
  assert.equal(E.addBudgetItem(s,'Free','0','c'),null);
});

test('budget migrates old saves, restores valid data, and survives tax and pet revival',()=>{
  const s=E.create(start);s.points=80;E.setBudgetGoal(s,'100');E.changeSavings(s,'25');E.addBudgetItem(s,'Lunch','12.50','keep');
  const restored=E.load(JSON.stringify(s),start);assert.deepEqual(restored.budget,s.budget);
  E.advance(restored,start+24*H);E.revive(restored,start+24*H);assert.equal(restored.points,0);assert.deepEqual(restored.budget,s.budget);
  const old={...s};delete old.budget;const migrated=E.load(JSON.stringify(old),start);assert.deepEqual(migrated.budget,{goal:0,balance:0,items:[],history:[]});assert.equal(migrated.points,80);
  const corrupt={...s,budget:{goal:Infinity,balance:-1,items:[{id:'ok',name:'A',price:20},{id:'ok',name:'Duplicate',price:10},{id:'bad',name:'B',price:1.5},null]}};
  const fixed=E.load(JSON.stringify(corrupt),start);assert.equal(fixed.budget.goal,0);assert.equal(fixed.budget.balance,0);assert.deepEqual(fixed.budget.items,[{id:'ok',name:'A',price:20}]);
  const full=E.create(start);for(let i=0;i<E.BUDGET_ITEMS;i++)assert.equal(E.addBudgetItem(full,'Item '+i,'1',String(i)),null);assert.ok(E.addBudgetItem(full,'Too many','1','extra'));
});

test('active AI time pauses hunger and tax while cooldowns and background time keep running',()=>{
  const s=E.create(start);s.points=91;s.quickDrawReadyAt=start+5*M;s.ready[1]=start+5*M;
  E.advance(s,start+3*H,true,true);
  assert.equal(s.points,91);assert.equal(s.hunger,0);assert.equal(s.nextTax,start+5*H);assert.equal(s.nextHunger,start+11*H);
  assert.equal(s.quickDrawReadyAt,start+5*M);assert.equal(s.ready[1],start+5*M);
  const restored=E.load(JSON.stringify(s),start+5*H);
  E.advance(restored,start+5*H,false,false);assert.equal(restored.points,0);assert.equal(restored.hunger,0);
  E.advance(restored,start+11*H);assert.equal(restored.hunger,50);
});

test('AI pause collects already-due tax, preserves sleep grace, and handles clock rollback',()=>{
  const overdue=E.create(start);overdue.points=50;overdue.nextTax=start;
  assert.equal(E.advance(overdue,start+10*M,true,true).taxed,true);assert.equal(overdue.points,0);assert.equal(overdue.nextTax,start+2*H+10*M);
  const sleeping=E.create(start);sleeping.sleeping=true;sleeping.hunger=150;sleeping.deadline=start+24*H;
  E.advance(sleeping,start+2*H,true,true);assert.equal(sleeping.deadline,start+26*H);assert.equal(sleeping.dead,false);assert.equal(sleeping.nextTax,start+4*H);
  E.advance(sleeping,start+H,true,true);assert.equal(sleeping.deadline,start+25*H);assert.equal(sleeping.nextTax,start+3*H);
});

test('edited purchases require funds, cannot be charged twice and survive reload',()=>{
  const s=E.create(start);
  E.changeSavings(s,'100');
  E.addBudgetItem(s,'Bread','200','bread');
  assert.ok(E.purchase(s,'bread'));
  assert.ok(E.editBudgetItem(s,'bread','-2'));
  assert.equal(s.budget.items[0].price,20000);
  assert.equal(E.editBudgetItem(s,'bread','59.99'),null);
  assert.equal(E.purchase(s,'bread'),null);
  assert.ok(E.purchase(s,'bread'));
  const {budget}=E.load(JSON.stringify(s),start);
  assert.equal(budget.balance,4001);
  assert.deepEqual(budget.items,[]);
  assert.deepEqual(budget.history.map(t=>[t.kind,t.cents,t.balance]),[['purchase',5999,4001],['deposit',10000,10000]]);
  assert.equal(budget.history[0].name,'Bread');
});

test('budget history retains the newest 1000 entries and ignores unpurchased removals',()=>{
  const s=E.create(start);
  for(let i=0;i<1002;i++) E.changeSavings(s,'0.01');
  E.addBudgetItem(s,'Bread','1','bread');
  E.removeBudgetItem(s,'bread');
  const {history}=E.load(JSON.stringify(s),start).budget;
  assert.equal(history.length,1000);
  assert.equal(history.at(-1).balance,3);
  assert.equal(history[0].balance,1002);
});
