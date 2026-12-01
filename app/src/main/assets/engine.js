(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GameEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HOUR = 3600000, MINUTE = 60000, LIMIT = 2147483647;
  const foods = [
    { name: 'Kibble', price: 50, power: 50, bonus: 0, cooldown: 0 },
    { name: 'Tuna', price: 200, power: 50, bonus: HOUR, cooldown: 2 * HOUR },
    { name: 'Fancy feast', price: 300, power: 100, bonus: 2 * HOUR, cooldown: 3 * HOUR }
  ];
  function create(now = Date.now()) {
    return { schema: 1, points: 0, hunger: 0, stock: [2, 0, 0], ready: [0, 0, 0],
      nextHunger: now + HOUR, nextTax: now + 2 * HOUR, lastSeen: now,
      sleeping: false, deadline: 0, dead: false, afk: false, afkAt: now,
      tasks: [], completed: 0, best: 0, snake: null, guess: null, rps: null, reminders: false,
      tutorialDone: false, quickDrawBest: 0 };
  }
  function load(raw, now = Date.now()) {
    try {
      const s = JSON.parse(raw);
      if (s.schema !== 1 || !Number.isFinite(s.nextHunger) || !Number.isFinite(s.nextTax)) return create(now);
      const result = { ...create(now), ...s };
      for (const key of ['points', 'hunger', 'lastSeen', 'nextHunger', 'nextTax', 'afkAt', 'deadline']) {
        if (!Number.isFinite(result[key]) || result[key] < 0) return create(now);
      }
      if (!Array.isArray(s.stock) || s.stock.length !== 3 || !s.stock.every(Number.isInteger) || s.stock.some(n => n < 0)) return create(now);
      if (!Array.isArray(s.ready) || s.ready.length !== 3 || !s.ready.every(Number.isFinite)) return create(now);
      result.tasks = Array.isArray(s.tasks) ? s.tasks.filter(t => typeof t.id === 'string' && typeof t.text === 'string').slice(0, 10) : [];
      result.completed = Number.isInteger(s.completed) && s.completed >= 0 ? s.completed : 0;
      result.best = Number.isInteger(s.best) && s.best >= 0 ? s.best : 0;
      result.tutorialDone = s.tutorialDone === true;
      result.quickDrawBest = Number.isInteger(s.quickDrawBest) && s.quickDrawBest >= 0 ? s.quickDrawBest : 0;
      const cell = p => p && Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.x < 16 && p.y >= 0 && p.y < 16;
      const direction = p => p && Number.isInteger(p.x) && Number.isInteger(p.y) && Math.abs(p.x) + Math.abs(p.y) === 1;
      if (s.snake && (!Array.isArray(s.snake.body) || s.snake.body.length < 1 || s.snake.body.length > 256 || !s.snake.body.every(cell) || !direction(s.snake.dir) || (s.snake.apple !== null && !cell(s.snake.apple)))) result.snake = null;
      // Keep the v1 save format so installed users retain their pet and inventory.
      delete result.memory;
      if (result.page === 'memory') result.page = 'arcade';
      const g = s.guess;
      if (g && (!Number.isInteger(g.secret) || g.secret < 1 || g.secret > 5 || !Array.isArray(g.attempts) || g.attempts.length > 3 || !g.attempts.every(n => Number.isInteger(n) && n >= 1 && n <= 5))) result.guess = null;
      const r = s.rps;
      if (r && (!Number.isInteger(r.playerScore) || !Number.isInteger(r.shadowScore) || r.playerScore < 0 || r.playerScore > 5 || r.shadowScore < 0 || r.shadowScore > 5 || (r.last && ![r.last.player, r.last.shadow].every(n => Number.isInteger(n) && n >= 1 && n <= 3)))) result.rps = null;
      result.hunger = Math.min(150, result.hunger);
      result.points = Math.min(LIMIT, Math.floor(result.points));
      return result;
    } catch { return create(now); }
  }
  function addPoints(s, amount) { s.points = Math.min(LIMIT, s.points + amount); }
  function advance(s, now = Date.now(), freeze = false) {
    // Only visible, interactive menus pause hunger. Offline time always counts.
    const elapsed = Math.max(0, now - s.lastSeen);
    if (now < s.lastSeen) {
      // Preserve time remaining if the device clock moves backwards.
      const shift = now - s.lastSeen;
      s.nextHunger += shift; s.nextTax += shift; s.afkAt += shift;
      if (s.deadline) s.deadline += shift;
      s.ready = s.ready.map(t => t ? Math.max(0, t + shift) : 0);
    }
    if (freeze && !s.dead) {
      s.nextHunger += elapsed;
      if (s.deadline) s.deadline += elapsed;
    }
    let diedAt = s.dead ? s.lastSeen : Infinity;
    if (!s.dead) {
      while (!s.deadline && now >= s.nextHunger) {
        const at = s.nextHunger;
        s.hunger = Math.min(150, s.hunger + 50);
        s.nextHunger += HOUR;
        if (s.hunger === 150) {
          if (s.sleeping) s.deadline = at + 24 * HOUR;
          else { s.dead = true; diedAt = at; break; }
        }
      }
      if (s.deadline && now >= s.deadline) { s.dead = true; diedAt = s.deadline; }
    }
    let lastTax = 0;
    if (now >= s.nextTax) {
      const periods = Math.floor((now - s.nextTax) / (2 * HOUR));
      lastTax = s.nextTax + periods * 2 * HOUR;
      s.nextTax = lastTax + 2 * HOUR;
      s.points = 0;
    }
    let reward = 0;
    if (s.afk) {
      s.afkAt = Math.max(s.afkAt, lastTax);
      const until = Math.min(now, diedAt);
      const intervals = Math.max(0, Math.floor((until - s.afkAt) / MINUTE));
      reward = intervals * 10;
      addPoints(s, reward);
      s.afkAt += intervals * MINUTE;
      if (s.dead) s.afk = false;
    }
    s.lastSeen = now;
    return { reward, taxed: !!lastTax, died: Number.isFinite(diedAt) };
  }
  function canCare(s) { return !s.dead && !s.sleeping; }
  function feed(s, item, now = Date.now()) {
    if (!canCare(s)) return 'Wake Shadow first.';
    if (!foods[item]) return 'Choose a food.';
    if (s.stock[item] < 1) return 'Pick up more in the shop.';
    if (s.ready[item] > now) return 'This food is still cooling down.';
    if (s.hunger === 0) return 'Shadow is full. Save that snack!';
    s.stock[item]--; s.hunger = Math.max(0, s.hunger - foods[item].power);
    s.nextHunger += foods[item].bonus;
    s.ready[item] = now + foods[item].cooldown;
    return null;
  }
  function buy(s, item) {
    if (!foods[item]) return 'Choose a food.';
    if (s.points < foods[item].price) return 'Earn more points in the arcade.';
    s.points -= foods[item].price; s.stock[item]++; return null;
  }
  function sleep(s, now = Date.now()) {
    if (s.dead) return;
    const wakingFromGrace = s.sleeping && s.hunger >= 150 && s.deadline > 0;
    s.sleeping = !s.sleeping; s.deadline = 0;
    // Normal sleep/wake must preserve the running timer and premium-food bonus.
    if (!s.sleeping) { if (wakingFromGrace) s.nextHunger = now + HOUR; }
    else if (s.hunger >= 150) s.deadline = now + 24 * HOUR;
  }
  function revive(s, now = Date.now()) {
    s.hunger = 0; s.sleeping = false; s.dead = false;
    s.deadline = 0; s.nextHunger = now + HOUR; s.lastSeen = now;
  }
  function afk(s, enabled, now = Date.now()) {
    if (s.dead && enabled) return;
    if (s.afk !== enabled) { s.afk = enabled; s.afkAt = now; }
  }
  function maximumCasinoBet(s) { return Math.max(0, Math.min(s.points, Math.floor((LIMIT - s.points) / 2))); }
  function casino(s, bet, reels) {
    if (!Number.isInteger(bet) || bet < 1 || bet > maximumCasinoBet(s) || !Array.isArray(reels) || reels.length !== 3 || !reels.every(n => Number.isInteger(n) && n >= 1 && n <= 3)) return null;
    const win = reels[0] === reels[1] && reels[1] === reels[2];
    if (win) s.points += bet * 2; else s.points -= bet;
    return win;
  }
  function startGuess(s, random = Math.random) {
    s.guess = { secret: Math.floor(random() * 5) + 1, attempts: [] };
  }
  function guessNumber(s, value) {
    const g = s.guess;
    if (!g || !Number.isInteger(value) || value < 1 || value > 5 || g.attempts.includes(g.secret) || g.attempts.length >= 3 || g.attempts.includes(value)) return null;
    g.attempts.push(value);
    const won = value === g.secret;
    const reward = won ? [20, 10, 5][g.attempts.length - 1] : 0;
    if (reward) addPoints(s, reward);
    return { won, reward, over: won || g.attempts.length === 3, hint: value < g.secret ? 'Too low' : 'Too high' };
  }
  // Match the C++ controls: 1 = scissors, 2 = paper, 3 = rock.
  function rpsResult(player, shadow) {
    if (![player, shadow].every(n => Number.isInteger(n) && n >= 1 && n <= 3)) return null;
    if (player === shadow) return 0;
    return (player === 1 && shadow === 2) || (player === 2 && shadow === 3) || (player === 3 && shadow === 1) ? 1 : -1;
  }
  function startRps(s) { s.rps = { playerScore: 0, shadowScore: 0, last: null }; }
  function playRps(s, player, shadow = Math.floor(Math.random() * 3) + 1) {
    const r = s.rps, result = rpsResult(player, shadow);
    if (!r || result === null || r.playerScore >= 5 || r.shadowScore >= 5) return null;
    r.last = { player, shadow, result };
    if (result === 1) r.playerScore++;
    else if (result === -1) r.shadowScore++;
    const reward = r.playerScore === 5 ? 50 : 0;
    if (reward) addPoints(s, reward);
    return { result, reward, over: r.playerScore === 5 || r.shadowScore === 5 };
  }
  function quickDrawReward(ms) { return ms <= 1000 ? 100 : ms <= 1500 ? 50 : ms <= 2000 ? 25 : 10; }
  class QuickDraw {
    constructor() { this.phase = 'ready'; this.result = null; }
    start(now, random = Math.random) {
      if (this.phase === 'waiting' || this.phase === 'fire') return false;
      this.limit = 350 + Math.floor(random() * 54) * 50;
      this.waitUntil = now + 2000 + Math.floor(random() * 3001);
      this.phase = 'waiting'; this.result = null;
      return true;
    }
    tick(now) {
      if (this.phase === 'waiting' && now >= this.waitUntil) {
        // Start the reaction window when the UI can display the cue, not while hidden.
        this.phase = 'fire'; this.fireAt = now;
      } else if (this.phase === 'fire' && now - this.fireAt >= this.limit) {
        this.phase = 'over'; this.result = { kind: 'slow', reward: 0 };
      }
    }
    shoot(state, now) {
      if (this.phase !== 'waiting' && this.phase !== 'fire') return null;
      const elapsed = this.phase === 'fire' ? Math.max(0, now - this.fireAt) : null;
      const won = elapsed !== null && elapsed < this.limit;
      const ms = elapsed === null ? null : Math.floor(elapsed);
      const reward = won ? quickDrawReward(ms) : 0;
      this.result = { kind: elapsed === null ? 'early' : won ? 'win' : 'slow', ms, reward };
      this.phase = 'over';
      if (won) {
        addPoints(state, reward);
        // Zero is the unset sentinel; retain at least 1 ms for very fast input.
        state.quickDrawBest = state.quickDrawBest ? Math.min(state.quickDrawBest, Math.max(1, ms)) : Math.max(1, ms);
      }
      return this.result;
    }
    cancel() {
      if (this.phase !== 'waiting' && this.phase !== 'fire') return;
      this.phase = 'over'; this.result = { kind: 'cancelled', reward: 0 };
    }
  }
  class Snake {
    constructor(saved, random = Math.random) {
      this.random = random;
      this.body = saved?.body || [{ x: 8, y: 6 }, { x: 7, y: 6 }, { x: 6, y: 6 }];
      this.dir = saved?.dir || { x: 1, y: 0 }; this.next = { ...this.dir };
      this.score = saved?.score || 0; this.over = saved?.over || false;
      this.apple = saved?.apple || this.place();
    }
    place() {
      const free = [];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++)
        if (!this.body.some(p => p.x === x && p.y === y)) free.push({ x, y });
      return free.length ? free[Math.floor(this.random() * free.length)] : null;
    }
    steer(x, y) { if (Math.abs(x) + Math.abs(y) === 1 && (x !== -this.dir.x || y !== -this.dir.y)) this.next = { x, y }; }
    step() {
      if (this.over) return 0;
      this.dir = { ...this.next };
      const head = { x: this.body[0].x + this.dir.x, y: this.body[0].y + this.dir.y };
      const ate = this.apple && head.x === this.apple.x && head.y === this.apple.y;
      if (head.x < 0 || head.x >= 16 || head.y < 0 || head.y >= 16 ||
          this.body.slice(0, ate ? this.body.length : -1).some(p => p.x === head.x && p.y === head.y)) {
        this.over = true; return 0;
      }
      this.body.unshift(head);
      if (ate) { this.score++; this.apple = this.place(); if (!this.apple) this.over = true; return 10; }
      this.body.pop(); return 0;
    }
    save() { return { body: this.body, dir: this.dir, apple: this.apple, score: this.score, over: this.over }; }
  }
  return { HOUR, MINUTE, foods, create, load, advance, addPoints, feed, buy, sleep, revive, afk, maximumCasinoBet, casino, startGuess, guessNumber, startRps, rpsResult, playRps, quickDrawReward, QuickDraw, Snake };
});
