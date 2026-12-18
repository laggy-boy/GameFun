(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GameEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const HOUR = 3600000, MINUTE = 60000, LIMIT = 2147483647, HUNGER_INTERVAL = 8 * HOUR;
  const foods = [
    { name: 'Kibble', price: 50, power: 50, bonus: 0, cooldown: 0 },
    { name: 'Tuna', price: 200, power: 50, bonus: HOUR, cooldown: 2 * HOUR },
    { name: 'Fancy feast', price: 300, power: 100, bonus: 2 * HOUR, cooldown: 3 * HOUR }
  ];
  const BUDGET_LIMIT = 100000000000, BUDGET_ITEMS = 100;
  const validMoney = n => Number.isSafeInteger(n) && n >= 0 && n <= BUDGET_LIMIT;
  const emptyBudget = () => ({goal:0,balance:0,items:[],history:[]});
  function create(now = Date.now()) {
    return { schema: 1, points: 0, hunger: 0, stock: [2, 0, 0], ready: [0, 0, 0],
      nextHunger: now + HUNGER_INTERVAL, nextTax: now + 2 * HOUR, lastSeen: now,
      sleeping: false, deadline: 0, dead: false, afk: false, afkAt: now,
      tasks: [], completed: 0, best: 0, snake: null, guess: null, rps: null, reminders: false,
      tutorialDone: false, quickDrawBest: 0, quickDrawReadyAt: 0, quickDrawActive: false, cylinder: null, ollamaEndpoint: '', ollamaEndpointSet: false, ollamaModel: '', budget: emptyBudget() };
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
      result.quickDrawReadyAt = Number.isFinite(s.quickDrawReadyAt) && s.quickDrawReadyAt >= 0 ? s.quickDrawReadyAt : 0;
      result.quickDrawActive = false;
      if (s.quickDrawActive === true) result.quickDrawReadyAt = Math.max(result.quickDrawReadyAt, now + HOUR);
      const savedEndpoint = typeof s.ollamaEndpoint === 'string' && s.ollamaEndpoint.length <= 200 ? s.ollamaEndpoint : '';
      // Clear the old automatic localhost value once, while retaining addresses entered by the owner.
      result.ollamaEndpointSet = s.ollamaEndpointSet === true || (savedEndpoint !== '' && savedEndpoint !== 'http://127.0.0.1:11434');
      result.ollamaEndpoint = result.ollamaEndpointSet ? savedEndpoint : '';
      result.ollamaModel = typeof s.ollamaModel === 'string' && s.ollamaModel.length <= 200 ? s.ollamaModel : '';
      const b = s.budget, ids = new Set();
      result.budget = emptyBudget();
      if (b && typeof b === 'object') {
        result.budget.goal = validMoney(b.goal) ? b.goal : 0;
        result.budget.balance = validMoney(b.balance) ? b.balance : 0;
        result.budget.history = (Array.isArray(b.history) ? b.history : []).filter(t=>
          t && ['deposit','withdrawal','purchase'].includes(t.kind) && validMoney(t.cents) &&
          validMoney(t.balance) && typeof t.name==='string' && t.name.length<=120 &&
          Number.isSafeInteger(t.at) && t.at>0 && t.at<=8640000000000000
        ).slice(0,1000).map(({kind,cents,name,balance,at})=>({kind,cents,name,balance,at}));
        result.budget.items = (Array.isArray(b.items) ? b.items : []).filter(item => {
          if (!item || typeof item.id !== 'string' || !item.id || item.id.length > 80 || ids.has(item.id) || typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120 || !validMoney(item.price)) return false;
          ids.add(item.id); return true;
        }).slice(0,BUDGET_ITEMS).map(item => ({id:item.id,name:item.name.trim(),price:item.price}));
      }
      const c = s.cylinder;
      if (c && (!['active','safe','over'].includes(c.phase) || !Number.isInteger(c.current) || c.current < 1 || c.current > 6 || !Number.isInteger(c.loaded) || c.loaded < c.current || c.loaded > 6 || typeof c.lookUsed !== 'boolean' || (c.reveal !== null && (!Number.isInteger(c.reveal) || c.reveal < 1 || c.reveal > 6)))) result.cylinder = null;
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
  function advance(s, now = Date.now(), freeze = false, freezeTax = false) {
    // Only visible, interactive menus pause hunger. Offline time always counts.
    const elapsed = Math.max(0, now - s.lastSeen);
    if (now < s.lastSeen) {
      // Preserve time remaining if the device clock moves backwards.
      const shift = now - s.lastSeen;
      s.nextHunger += shift; s.nextTax += shift; s.afkAt += shift;
      if (s.deadline) s.deadline += shift;
      if (s.quickDrawReadyAt) s.quickDrawReadyAt = Math.max(0, s.quickDrawReadyAt + shift);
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
        s.nextHunger += HUNGER_INTERVAL;
        if (s.hunger === 150) {
          if (s.sleeping) s.deadline = at + 24 * HOUR;
          else { s.dead = true; diedAt = at; break; }
        }
      }
      if (s.deadline && now >= s.deadline) { s.dead = true; diedAt = s.deadline; }
    }
    let lastTax = 0;
    // Pausing starts at lastSeen; tax already due at entry must still be collected.
    const taxNow = freezeTax ? Math.min(now, s.lastSeen) : now;
    if (taxNow >= s.nextTax) {
      const periods = Math.floor((taxNow - s.nextTax) / (2 * HOUR));
      lastTax = s.nextTax + periods * 2 * HOUR;
      s.nextTax = lastTax + 2 * HOUR;
      s.points = 0;
    }
    if (freezeTax) s.nextTax += elapsed;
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
    s.deadline = 0; s.nextHunger = now + HUNGER_INTERVAL; s.lastSeen = now;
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

  function parseBudgetAmount(value, allowNegative = false) {
    if (typeof value !== 'string' || value.length > 40) return null;
    const match = /^([+-]?)(\d*)(?:\.(\d{0,2}))?$/.exec(value.trim());
    if (!match || (!match[2] && !match[3]) || (!allowNegative && match[1] === '-')) return null;
    const whole = Number(match[2] || '0'), cents = whole * 100 + Number((match[3] || '').padEnd(2,'0'));
    if (!validMoney(cents)) return null;
    return match[1] === '-' ? -cents : cents;
  }
  function setBudgetGoal(s, value) {
    const cents = parseBudgetAmount(value);
    if (cents === null) return 'Enter PHP 0 to 1,000,000,000 with up to 2 decimal places.';
    s.budget.goal = cents; return null;
  }
  function record(budget,kind,cents,name='') {
    budget.history.unshift({kind,cents,name,balance:budget.balance,at:Date.now()});
    budget.history.length = Math.min(budget.history.length,1000);
  }
  function editBudgetItem(s,id,value) {
    const item = s.budget.items.find(i=>i.id===id);
    if (!item) return 'This item is no longer on your list.';
    const price = parseBudgetAmount(value);
    if (price===null) return 'Enter a price with up to 2 decimal places.';
    item.price = price;
    return null;
  }
  function purchase(s,id) {
    const b = s.budget;
    const item = b.items.find(i=>i.id===id);
    if (!item) return 'This item is no longer on your list.';
    if (item.price>b.balance) return 'Not enough savings. Add savings or edit the price.';
    b.balance -= item.price;
    removeBudgetItem(s,id);
    record(b,'purchase',item.price,item.name);
    return null;
  }
  function changeSavings(s, value, subtract = false) {
    const cents = parseBudgetAmount(value);
    if (cents === null) return 'Enter a positive amount with up to 2 decimal places.';
    const balance = s.budget.balance + (subtract ? -cents : cents);
    if (!validMoney(balance)) return 'Savings must stay between PHP 0 and PHP 1,000,000,000.';
    s.budget.balance = balance;
    if (cents) record(s.budget,subtract?'withdrawal':'deposit',cents);
    return null;
  }
  function addBudgetItem(s, name, value, id = Date.now() + '-' + Math.random().toString(36).slice(2)) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) return 'Enter an item name of 1 to 120 characters.';
    const price = parseBudgetAmount(value);
    if (price === null) return 'Enter a price from PHP 0 to 1,000,000,000 with up to 2 decimal places.';
    if (s.budget.items.length >= BUDGET_ITEMS) return 'Your to-buy list has 100 items. Remove one before adding another.';
    if (typeof id !== 'string' || !id || id.length > 80 || s.budget.items.some(item => item.id === id)) return 'Could not add this item. Please try again.';
    s.budget.items.push({id,name:name.trim(),price}); return null;
  }
  function removeBudgetItem(s, id) {
    const index = s.budget.items.findIndex(item => item.id === id);
    if (index < 0) return false;
    s.budget.items.splice(index,1); return true;
  }
  const budgetTotal = s => s.budget.items.reduce((sum,item) => sum + item.price,0);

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
  const dailyWords = [
  [
    "Serendipity",
    "Finding something good by chance.",
    "Finding my favorite song in an old playlist was serendipity."
  ],
  [
    "Resilient",
    "Able to recover after difficulty.",
    "The resilient seedling grew after the storm."
  ],
  [
    "Curious",
    "Eager to learn or discover.",
    "Shadow was curious about the moving coin."
  ],
  [
    "Tranquil",
    "Calm and peaceful.",
    "The lake was tranquil at sunrise."
  ],
  [
    "Persevere",
    "Keep trying despite difficulty.",
    "I will persevere until my program works."
  ],
  [
    "Vivid",
    "Bright, clear, or easy to imagine.",
    "I have a vivid memory of that childhood game."
  ],
  [
    "Empathy",
    "Understanding another person's feelings.",
    "She listened with empathy when her friend felt sad."
  ],
  [
    "Whimsical",
    "Playful and unusual in an imaginative way.",
    "A cat running an arcade is a whimsical idea."
  ],
  [
    "Diligent",
    "Working carefully and steadily.",
    "The diligent student checked each calculation."
  ],
  [
    "Solace",
    "Comfort during sadness or difficulty.",
    "He found solace in quiet music."
  ],
  [
    "Adapt",
    "Change to suit a new situation.",
    "We adapt the menu to fit the screen."
  ],
  [
    "Glimmer",
    "A faint or unsteady light.",
    "A glimmer appeared across the water."
  ],
  [
    "Candid",
    "Honest and direct.",
    "She gave a candid answer about her progress."
  ],
  [
    "Ingenious",
    "Clever and inventive.",
    "His ingenious solution used only three buttons."
  ],
  [
    "Nostalgia",
    "Affectionate longing for the past.",
    "The old game filled me with nostalgia."
  ],
  [
    "Tenacious",
    "Determined and unwilling to give up.",
    "The tenacious player tried the level again."
  ],
  [
    "Nuance",
    "A small but meaningful difference.",
    "The melody changed with a subtle nuance."
  ],
  [
    "Gratitude",
    "A feeling of thankfulness.",
    "I expressed gratitude for my friend's help."
  ],
  [
    "Lucid",
    "Clear and easy to understand.",
    "The teacher gave a lucid explanation."
  ],
  [
    "Ponder",
    "Think carefully about something.",
    "I paused to ponder the next move."
  ],
  [
    "Radiant",
    "Shining brightly or showing happiness.",
    "Her radiant smile lit up the room."
  ],
  [
    "Humble",
    "Modest about your importance or achievements.",
    "He stayed humble after winning the tournament."
  ],
  [
    "Intrepid",
    "Brave when facing something difficult.",
    "The intrepid explorer entered the cave."
  ],
  [
    "Savor",
    "Enjoy something slowly and fully.",
    "I took a moment to savor my tea."
  ],
  [
    "Coherent",
    "Clear, logical, and connected.",
    "We arranged the ideas into a coherent story."
  ],
  [
    "Ethereal",
    "Delicate and seeming almost otherworldly.",
    "The piano had an ethereal sound."
  ],
  [
    "Resourceful",
    "Good at finding ways to solve problems.",
    "The resourceful builder reused spare parts."
  ],
  [
    "Kindle",
    "Start a fire or awaken a feeling.",
    "The project helped kindle my interest in coding."
  ],
  [
    "Linger",
    "Stay longer than expected.",
    "The last guitar note seemed to linger."
  ],
  [
    "Meticulous",
    "Very careful about small details.",
    "She was meticulous when editing the photograph."
  ],
  [
    "Aspire",
    "Hope and work toward achieving something.",
    "I aspire to create my own game."
  ]
];
  const tarotCards = [
  [
    "The Fool",
    "A fresh start. What small adventure could you try?",
    "Pause before a leap. What detail needs checking?"
  ],
  [
    "The Magician",
    "Use your skills. What can you make with what you have?",
    "Refocus your effort. Which tool are you overlooking?"
  ],
  [
    "The High Priestess",
    "Listen quietly. What feeling deserves your attention?",
    "Seek clarity. Which assumption could you question?"
  ],
  [
    "The Empress",
    "Nurture something. What could grow with a little care?",
    "Make room for rest. Where have you been overextending?"
  ],
  [
    "The Emperor",
    "Create structure. What simple routine would help?",
    "Loosen a rigid rule. Where would flexibility help?"
  ],
  [
    "The Hierophant",
    "Learn from experience. Whose guidance could help?",
    "Think independently. Which tradition could you reconsider?"
  ],
  [
    "The Lovers",
    "Choose by your values. What matters most to you?",
    "Check alignment. Are your choices matching your values?"
  ],
  [
    "The Chariot",
    "Move with purpose. What is your next clear step?",
    "Slow down and steer. Are you pulling in two directions?"
  ],
  [
    "Strength",
    "Try gentle courage. Where can patience beat force?",
    "Be kind to yourself. What would rebuild your confidence?"
  ],
  [
    "The Hermit",
    "Take quiet time. What becomes clear when you pause?",
    "Reconnect. Who could you reach out to today?"
  ],
  [
    "Wheel of Fortune",
    "Change is part of life. What can you adapt to?",
    "Focus on your choices. What is within your control?"
  ],
  [
    "Justice",
    "Look fairly at the facts. What would be an honest choice?",
    "Check for bias. Whose perspective have you missed?"
  ],
  [
    "The Hanged Man",
    "Try another viewpoint. What could waiting teach you?",
    "Notice what is stuck. Is there one step you can take?"
  ],
  [
    "Death",
    "An ending can mean transition. What are you ready to let go?",
    "Change can be uncomfortable. What small shift feels possible?"
  ],
  [
    "Temperance",
    "Find a balanced pace. What needs a little moderation?",
    "Rebalance your day. Where are you doing too much?"
  ],
  [
    "The Devil",
    "Notice a limiting habit. What choice could give you freedom?",
    "Practice letting go. What unhelpful pattern can you interrupt?"
  ],
  [
    "The Tower",
    "Question shaky foundations. What needs honest rebuilding?",
    "Address a small issue. What change have you been postponing?"
  ],
  [
    "The Star",
    "Make room for hope. What small thing inspires you?",
    "Renew your energy. What helps you feel encouraged?"
  ],
  [
    "The Moon",
    "Things may be unclear. What needs more information?",
    "Sort feelings from facts. What can you verify?"
  ],
  [
    "The Sun",
    "Enjoy a bright moment. What can you appreciate today?",
    "Look for small joys. What good thing have you overlooked?"
  ],
  [
    "Judgement",
    "Reflect and begin again. What lesson will you carry forward?",
    "Release harsh self-criticism. What would a fair review say?"
  ],
  [
    "The World",
    "Acknowledge progress. What have you brought together?",
    "Finish one loose end. What would help you feel complete?"
  ]
];

  function startQuickDraw(s, round, time, now = Date.now(), random = Math.random) {
    if (s.quickDrawReadyAt > now || !round.start(time, random)) return false;
    s.quickDrawActive = true; s.quickDrawReadyAt = now + HOUR;
    return true;
  }
  function finishQuickDraw(s, round, now = Date.now()) {
    if (!s.quickDrawActive || round.phase !== 'over') return;
    s.quickDrawActive = false; s.quickDrawReadyAt = now + HOUR;
  }
  function startCylinder(s, random = Math.random) {
    if (s.cylinder && s.cylinder.phase !== 'over') return;
    s.cylinder = { loaded: Math.floor(random() * 6) + 1, current: 1, phase: 'active', lookUsed: false, reveal: null, result: '' };
  }
  function inspectCylinder(s) {
    const c = s.cylinder;
    if (!c || c.phase === 'over' || c.lookUsed) return null;
    const next = c.phase === 'safe' ? c.current : c.current + 1;
    if (next > 6) return null;
    c.lookUsed = true; c.reveal = next;
    return { chamber: next, loaded: next === c.loaded };
  }
  function pullCylinder(s) {
    const c = s.cylinder;
    if (!c || c.phase === 'over') return null;
    if (c.current === c.loaded) { c.phase = 'over'; c.result = 'Loaded chamber. Round over — no points.'; return false; }
    c.current++; c.phase = 'safe'; c.result = 'Empty chamber. Continue or quit and collect.'; return true;
  }
  function quitCylinder(s) {
    const c = s.cylinder;
    if (!c || c.phase === 'over') return null;
    const distance = c.loaded - c.current, reward = distance === 0 ? 100 : distance === 1 ? 50 : 0;
    c.phase = 'over'; c.result = 'Collected ' + reward + ' points. The loaded chamber was ' + c.loaded + '.';
    addPoints(s, reward); return reward;
  }
  const fishingReward = roll => roll <= 65 ? 10 : roll <= 90 ? 25 : 50;
  class Fishing {
    constructor() { this.phase = 'ready'; this.result = ''; }
    start(now, random = Math.random) {
      if (['waiting','bite'].includes(this.phase)) return false;
      this.phase = 'waiting'; this.result = ''; this.waitUntil = now + 2500 + Math.floor(random() * 3501); return true;
    }
    tick(now) {
      if (this.phase === 'waiting' && now >= this.waitUntil) { this.phase = 'bite'; this.biteAt = now; }
      else if (this.phase === 'bite' && now - this.biteAt >= 1500) { this.phase = 'over'; this.result = 'Too slow! The fish got away.'; }
    }
    reel(s, now, random = Math.random) {
      if (!['waiting','bite'].includes(this.phase)) return null;
      const won = this.phase === 'bite' && now - this.biteAt >= 0 && now - this.biteAt < 1500;
      const reward = won ? fishingReward(Math.floor(random() * 100) + 1) : 0;
      this.result = this.phase === 'waiting' ? 'Too early! You scared the fish away.' : won ? 'Caught a ' + (reward === 50 ? 'golden fish' : reward === 25 ? 'big fish' : 'small fish') + '! +' + reward + ' points.' : 'Too slow! The fish got away.';
      this.phase = 'over'; if (reward) addPoints(s, reward); return reward;
    }
    cancel() { if (['waiting','bite'].includes(this.phase)) { this.phase = 'over'; this.result = 'Cast cancelled. Try again when ready.'; } }
  }
  const coinFlip = (random = Math.random) => Math.floor(random() * 2) + 1;
  function dailyWord(date = new Date()) {
    const year = date.getFullYear(), month = date.getMonth(), day = date.getDate(), y = year - 1;
    const before = [0,31,59,90,120,151,181,212,243,273,304,334];
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const ordinal = 365*y + Math.floor(y/4) - Math.floor(y/100) + Math.floor(y/400) + before[month] + day + (leap && month > 1 ? 1 : 0);
    const [word, meaning, example] = dailyWords[ordinal % dailyWords.length]; return {word,meaning,example};
  }
  function drawTarot(random = Math.random) {
    const [name,upright,reversed] = tarotCards[Math.floor(random() * tarotCards.length)], flipped = random() >= .5;
    return {name,reversed:flipped,prompt:flipped ? reversed : upright};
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
  return { HOUR, MINUTE, HUNGER_INTERVAL, BUDGET_LIMIT, BUDGET_ITEMS, parseBudgetAmount, setBudgetGoal, changeSavings, addBudgetItem, editBudgetItem, purchase, removeBudgetItem, budgetTotal, startQuickDraw, finishQuickDraw, startCylinder, inspectCylinder, pullCylinder, quitCylinder, Fishing, fishingReward, coinFlip, dailyWord, drawTarot, foods, create, load, advance, addPoints, feed, buy, sleep, revive, afk, maximumCasinoBet, casino, startGuess, guessNumber, startRps, rpsResult, playRps, quickDrawReward, QuickDraw, Snake };
});
