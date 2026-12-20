'use strict';
(() => {
  const E = GameEngine, $ = s => document.querySelector(s);
  const native = typeof Android !== 'undefined';
  const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = () => { try { return native ? Android.loadState() : localStorage.getItem('gamefun-v1'); } catch { return ''; } };
  let state = E.load(read()), page = ['pet', 'arcade', 'tasks', 'music', 'shop', 'snake', 'guess', 'rps', 'afk', 'casino', 'quickdraw', 'fishing', 'cylinder', 'coin', 'word', 'tarot', 'chat', 'budget', 'utilities', 'calculator', 'launcher', 'reader'].includes(state.page) ? state.page : 'pet';
  let visible = !document.hidden, snake = new E.Snake(state.snake), running = false, modal = '', lastSave = 0, lastStep = 0;
  let toastTimeout, casinoResult = '', music = { tracks: [], playing: false, index: 0, volume: 70, revision: -1 };
  let musicQuery = '', musicScroll = 0, filteredTracks = [];
  let musicNeedsRender = false;
  let musicShowHidden = false;
  const quickDraw = new E.QuickDraw();
  let tutorialStep = 0, arcadeTab = 0, coin = 0, coinBusy = false, coinTimer, tarot = null, tarotBusy = false, tarotTimer, aiSequence = 0;
  const fishing = new E.Fishing();
  const chat = { models: [], messages: [], busy: false, request: '', kind: '', error: '', draft: '', endpoint: state.ollamaEndpoint, model: state.ollamaModel };
  E.advance(state);
  const format = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return `${h ? String(h).padStart(2,'0') + ':' : ''}${String(m).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`;
  };
  const count = n => n.toLocaleString();
  function toast(text) {
    $('#toast').textContent = text; $('#toast').classList.add('show');
    clearTimeout(toastTimeout); toastTimeout = setTimeout(() => $('#toast').classList.remove('show'), 3300);
  }
  function save() {
    state.snake = snake.save(); state.page = page;
    try {
      const raw = JSON.stringify(state);
      if (native) { if (!Android.saveState(raw)) throw new Error('Save failed'); }
      else localStorage.setItem('gamefun-v1', raw);
      lastSave = Date.now();
    } catch { toast('Progress could not be saved. Free up some device storage.'); }
  }
  function frozen() {
    if (visible && page === 'chat' && !state.afk) return true;
    return visible && !state.afk && !state.sleeping && (['shop', 'arcade', 'snake', 'guess', 'rps', 'casino', 'music', 'quickdraw', 'fishing', 'cylinder', 'coin', 'word', 'tarot', 'chat', 'budget', 'utilities', 'calculator', 'launcher', 'reader'].includes(page) || ['feed', 'tutorial'].includes(modal));
  }
  function advance(freeze = frozen()) {
    const before = state.dead;
    const result = E.advance(state, Date.now(), freeze, visible && page === 'chat' && !state.afk);
    if (!before && state.dead) { running = false; toast('Shadow needs a fresh start. Your items and tasks are safe.'); }
    return result;
  }
  let editShortcuts = false;
  function go(next) {
    if (state.afk && next !== 'afk') { toast('End AFK session before switching screens.'); return; }
    advance(); running = false; cancelRounds(); if (page === 'cylinder' && next !== page) E.quitCylinder(state); if (page === 'chat' && next !== page) cancelChat(true); page = next;
    if (next === 'guess' && !state.guess) E.startGuess(state);
    if (next === 'rps' && !state.rps) E.startRps(state);
    if (next === 'music' || next === 'pet') refreshMusic();
    render(); save(); window.scrollTo(0, 0);
  }
  function catScene() {
    return `<pre class="terminal-cat" id="shadow-terminal" role="img" aria-label="Shadow the cat, ${escape(mood())}">${escape(catFrame())}</pre>`;
  }
  function catFrame() {
    const frame = Math.floor(Date.now()/1000) % 6, blink = frame === 2;
    const ears = frame === 4 ? '       /\\_/|' : '       /\\_/\\';
    const tail = frame < 3 ? '  ~' : ' ~ ';
    if (state.dead) return [ears,'      ( x.x )','       > ^ <','       |___|','       RESTING'].join('\n');
    if (state.sleeping) return [ears, (frame%2 ? '      ( -.- )  ' : '      ( u.u )  ')+['z','zz','Zzz','zz','z','...'][frame], '       > ^ <', frame%2 ? '      (_____)~' : '      (_____) ~', '       SLEEPING'].join('\n');
    if (state.hunger <= 20) return [ears,blink ? '      ( -.- )' : frame===4 ? '      ( ^o^ )' : '      ( ^.^ )',frame===3 ? '       > w <' : '       > ^ <',(frame===4 ? '      /|   |' : '       |   |')+tail,'       HAPPY!'].join('\n');
    if (state.hunger <= 50) return [ears,blink ? '      ( -.- )' : frame===3 ? '      ( O.o )' : '      ( o.o )','       > ^ <','       |   |'+tail,'       NORMAL'].join('\n');
    return [ears,blink ? '      ( ;.; )' : frame===4 ? '      ( T_T )' : '      ( T.T )',frame===3 ? '       > o <' : '       > ^ <','       |___|'+tail,'       HUNGRY!'].join('\n');
  }
  function clockTime() {
    if (native && typeof Android.clockTime === 'function') {
      try { return Android.clockTime(); } catch { }
    }
    return new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
  }
  function mood() { return state.dead ? 'Needs a fresh start' : state.sleeping ? 'Sleeping' : state.hunger >= 100 ? 'Very hungry' : state.hunger > 20 ? 'Peckish' : 'Happy'; }
  function quote() {
    if (state.dead) return 'Shall we try again? Your items are safe.';
    if (state.sleeping) return 'Zzz…';
    const quotes = state.hunger >= 100 ? ['Please feed me, owner.', 'My bowl is empty…'] : state.hunger > 20 ? ['Perhaps one small snack?', 'Meow… food?'] : ['I believe in you, owner.', 'Do your tasks. I’ll watch.', 'Life is good.'];
    return quotes[Math.floor(Date.now() / 12000) % quotes.length];
  }
  function pet() {
    return `<section class="home-dashboard" aria-label="Shadow status and main menu">
      <section class="pet-room ${state.sleeping ? 'sleeping' : ''} ${state.dead ? 'dead' : ''}"><div class="pet-meta"><h1>${icon('terminal')}shadow</h1><span id="mood" class="tag">${mood()}</span></div><div class="pet-portrait">${catScene()}</div><p id="quote" class="quote">${quote()}</p><button id="home-song" class="home-song" data-page="music" hidden></button></section>
      <dl class="status-grid${state.tasks.length ? ' has-task' : ''}">
        <div><dt>${icon('clock')}Clock time</dt><dd id="system-clock"></dd></div>
        <div><dt>${icon('tax')}Tax in</dt><dd id="tax-clock" class="accent"></dd></div>
        <div><dt>${icon('food')}Hunger</dt><dd id="hunger-number">${state.hunger} / 150</dd><div class="meter" role="meter" aria-label="Hunger" aria-valuemin="0" aria-valuemax="150" aria-valuenow="${state.hunger}"><div id="hunger-meter" style="width:${state.hunger / 1.5}%"></div></div></div>
        <div><dt>${icon('timer')}<span id="hunger-caption">${state.deadline ? 'Sleep grace left' : 'Next hunger'}</span></dt><dd id="hunger-clock"></dd></div>
        ${state.tasks.length ? `<div class="status-wide"><dt>${icon('check')}Task</dt><dd class="task-preview">${escape(state.tasks[0].text)}</dd></div>` : ''}
      </dl>
      <section class="stock-strip" aria-label="Food inventory">${E.foods.map((f,i) => `<div><span>${i === 2 ? 'Fancy feast' : f.name} <b>×${state.stock[i]}</b></span><small id="food-ready-${i}"></small></div>`).join('')}</section>
      <nav class="home-menu" aria-label="Pet actions and main menu">
        ${state.dead ? '<button class="menu-button primary" data-action="revive" aria-label="Give Shadow a fresh start">↺<span>New life</span></button>' : `<button class="menu-button primary" data-action="feed" ${state.sleeping ? 'disabled' : ''} aria-label="Feed Shadow">${icon('food')}<span>Feed</span></button>`}
        <button class="menu-button" data-action="sleep" ${state.dead ? 'disabled' : ''} aria-label="${state.sleeping ? 'Wake up' : 'Sleep time'}">${icon('moon')}<span>${state.sleeping ? 'Wake' : 'Sleep'}</span></button>
        <button class="menu-button" data-page="shop" aria-label="Open food shop">${icon('bag')}<span>Shop</span></button>
        <button class="menu-button" data-page="arcade">${icon('game')}<span>Arcade</span></button>
        <button class="menu-button" data-page="tasks">${icon('check')}<span>Tasks</span></button>
        <button class="menu-button" data-page="music">${icon('music')}<span>Music</span></button>
        <button class="menu-button chat-entry" data-page="chat" aria-label="Chat with Shadow">${icon('chat')}<span>Chat</span></button>
        <button class="menu-button budget-entry" data-page="utilities" aria-label="Utilities">${icon('grid')}<span>Utilities</span></button>
        <button class="menu-button reader-entry" data-page="reader" aria-label="PDF reader">${icon('book')}<span>PDF</span></button>
      </nav>
    </section>`;
  }
  function heading(title, detail = '') { return `<div class="page-heading"><h1>${title}</h1>${detail ? `<span class="small">${detail}</span>` : ''}</div>`; }
  function arcade() {
    const games = [['snake','Snake','10 points / apple','↗'],['afk','AFK lounge','10 points / minute','z'],['guess','Guess the Number','3 tries · up to 20 points','?'],['rps','Rock Paper Scissors','First to 5 · win 50 points','✊'],['casino','Roulette','Match 3 · win 2× your bet','777'],['quickdraw','Quick Draw','10–100 points · 1h cooldown','⚡'],['coin','Coin Flip','Ask a yes-or-no question','◐'],['cylinder','Cylinder Roulette','One look · quit & collect','◉'],['fishing','Fishing','Catch fish for 10–50 points','♧'],['word','Word of the Day','A new word each local day','Aa'],['tarot','Tarot Reading','22 cards · a moment to reflect','✧']];
    return `${heading('Arcade','11 activities')}<div class="game-grid">${games.slice(arcadeTab*6,arcadeTab*6+6).map(([id,title,detail,art]) => `<button class="game-card" data-page="${id}"><span class="game-art">${art}</span><span class="game-copy"><h2>${title}</h2><p>${detail}</p></span>${icon('arrow')}</button>`).join('')}</div><div class="arcade-pager"><button data-action="arcade-prev" ${arcadeTab === 0 ? 'disabled' : ''}>← Previous</button><span>${arcadeTab+1} / 2</span><button data-action="arcade-next" ${arcadeTab === 1 ? 'disabled' : ''}>More →</button></div><div class="note">Hunger pauses here unless AFK is on.<br><span id="tax-clock"></span> · Food survives tax.</div>`;
  }
  const back = () => '<button class="back" data-page="arcade">← Back to arcade</button>';
  function cancelRounds() {
    quickDraw.cancel(); E.finishQuickDraw(state, quickDraw); fishing.cancel();
    clearTimeout(coinTimer); clearTimeout(tarotTimer); coinBusy = false; tarotBusy = false;
  }
  function updateHomeSong() {
    const el = $('#home-song'); if (!el) return;
    const track = music.tracks[music.index], show = track && !track.hidden && (music.playing || music.paused);
    el.hidden = !show;
    el.textContent = show ? `♫ ${track.title.replace(/\.[^.]+$/, '')}${music.playing ? '' : ' · Paused'}` : '';
    el.title = show ? track.title : '';
  }
  function fishingPage() {
    const active = ['waiting','bite'].includes(fishing.phase);
    return `${back()}${heading('Fishing','10–50 points')}<div class="fishing-pond" aria-hidden="true"><pre> /\_/\       |\n( o.o )------|\n > ^ &lt;      |\n~~~~~~~~~~~~o~~~~</pre><span>${fishing.phase === 'waiting' ? '≈  ≈  ≈  ≈' : '≈  ≈  ≈'}</span></div><button class="btn ${fishing.phase === 'bite' ? 'primary' : ''}" data-action="fish-reel" ${active ? '' : 'disabled'} aria-label="Reel in"><strong id="fish-signal">${fishing.phase === 'bite' ? 'BITE! Reel now!' : fishing.phase === 'waiting' ? 'Wait for a bite…' : 'Reel in'}</strong></button><p class="game-message" role="status">${escape(fishing.result || 'Cast, wait for BITE!, then reel within 1.5 seconds.')}</p><button class="btn primary" data-action="fish-cast" ${active ? 'disabled' : ''}>Cast your line</button><div class="note">Reeling early scares fish away. Small +10 · Big +25 · Golden +50. Leaving cancels the cast.</div>`;
  }
  function fishReel() {
    if (page !== 'fishing' || modal || !visible) return;
    advance(); if (fishing.reel(state, performance.now()) === null) return;
    render(); save();
  }
  function cylinderPage() {
    const c = state.cylinder, active = c && c.phase !== 'over';
    const diagram = Array.from({length:6},(_,i)=>`<span class="chamber ${c && i+1 === c.current ? 'current' : ''}">${i+1}</span>`).join('');
    const reveal = c?.reveal ? `Look: chamber ${c.reveal} is ${c.reveal === c.loaded ? 'loaded' : 'empty'}.` : 'One look at the next chamber per round.';
    return `${back()}${heading('Cylinder Roulette','Points only')}<div class="cylinder-art" aria-label="Six chambers">${diagram}<span class="cylinder-center">${active ? c.current : '✦'}</span></div><p class="game-message" role="status">${escape(c?.result || 'One loaded chamber. Choose when to quit and collect.')}</p><p class="small centered">${escape(reveal)}</p><button class="btn" data-action="cylinder-inspect" ${!active || c.lookUsed || (c.phase === 'active' && c.current === 6) ? 'disabled' : ''}>Inspect next chamber${c?.lookUsed ? ' · Used' : ''}</button><div class="cylinder-actions">${active ? `<button class="btn primary" data-action="cylinder-pull">Pull chamber ${c.current}</button><button class="btn" data-action="cylinder-collect">Quit &amp; collect</button>` : '<button class="btn primary" data-action="cylinder-start">New round</button>'}</div><div class="note">Quit with the loaded chamber next: +100. Two pulls away: +50. Farther: 0. Hitting it ends the round with no points.</div>`;
  }
  function coinPage() {
    return `${back()}${heading('Coin Flip','Yes / No')}<div class="coin-stage"><div class="coin ${coinBusy ? 'flipping' : ''}" aria-live="polite">${coinBusy ? '?' : coin ? coin === 1 ? 'YES' : 'NO' : '?'}</div></div><p class="game-message" role="status">${coinBusy ? 'Flipping…' : coin ? `${coin} = ${coin === 1 ? 'YES!' : 'NO!'}` : 'Ask a yes-or-no question.'}</p><button class="btn primary" data-action="coin-flip" ${coinBusy ? 'disabled' : ''}>Flip coin</button><div class="note">A simple random answer. Coin Flip does not award or spend points.</div>`;
  }
  function wordPage() {
    const w = E.dailyWord();
    return `${back()}${heading('Word of the Day')}<p class="small" id="word-date">${escape(new Date().toLocaleDateString([], {year:'numeric',month:'long',day:'numeric'}))}</p><section class="reading-card"><span class="small">TODAY’S WORD</span><h2 id="daily-word">${w.word}</h2><p id="word-meaning">${escape(w.meaning)}</p><blockquote id="word-example">${escape(w.example)}</blockquote></section><div class="note">A new word each local calendar day, from the original 31-word collection. No points required.</div>`;
  }
  function tarotPage() {
    return `${back()}${heading('Shadow’s Tarot','22 cards')}<section class="reading-card tarot-card ${tarotBusy ? 'shuffling' : ''}"><span class="tarot-symbol" aria-hidden="true">✧</span><h2>${tarotBusy ? 'Shuffling…' : tarot ? escape(tarot.name) : 'A moment to reflect'}</h2><span class="small">${tarot && !tarotBusy ? tarot.reversed ? 'REVERSED' : 'UPRIGHT' : 'SHADOW’S DECK'}</span><p role="status">${tarotBusy ? 'Shadow is picking a card.' : tarot ? escape(tarot.prompt) : 'Draw a card for a small reflection prompt.'}</p></section><button class="btn primary" data-action="tarot-draw" ${tarotBusy ? 'disabled' : ''}>Draw a card</button><div class="note">A playful reflection prompt, not a prediction. Drawing cards does not change your points.</div>`;
  }
  function cancelChat(clear = false) {
    if (chat.busy && chat.kind === 'reply') { chat.messages.pop(); chat.draft = chat.pendingPrompt || ''; }
    chat.request = ''; chat.busy = false;
    if (native && typeof Android.cancelOllama === 'function') Android.cancelOllama();
    if (clear) { chat.messages = []; chat.draft = ''; chat.error = ''; }
  }
  function chatPage() {
    const connected = chat.models.includes(chat.model);
    return `<button class="back" data-page="pet">← Back to Shadow</button>${heading('Chat with Shadow')}<div class="chat-setup"><label class="small" for="ai-endpoint">LOCAL SERVER ADDRESS</label><div class="form-row"><input type="text" id="ai-endpoint" placeholder="Enter your local server address" value="${escape(chat.endpoint)}" maxlength="200" aria-label="Ollama server address" autocapitalize="none" spellcheck="false" ${chat.busy ? 'disabled' : ''}><button class="btn compact primary" data-action="ai-connect" ${chat.busy ? 'disabled' : ''}>Connect</button></div></div><div class="chat-model"><label class="small" for="ai-model">MODEL</label><select id="ai-model" aria-label="Ollama model" ${chat.busy || !chat.models.length ? 'disabled' : ''}><option value="">Select a model</option>${chat.models.map(m=>`<option value="${escape(m)}" ${m === chat.model ? 'selected' : ''}>${escape(m)}</option>`).join('')}</select></div><div class="chat-log" role="log" aria-label="Conversation with Shadow" aria-live="polite">${chat.messages.length ? chat.messages.map(m=>`<div class="chat-bubble ${m.role}"><b>${m.role === 'user' ? 'YOU' : 'SHADOW'}</b><p>${escape(m.content)}</p></div>`).join('') : '<div class="chat-empty"><pre aria-hidden="true"> /\\_/\\<br>( ^.^ )<br> &gt; ^ &lt;</pre>Say hello to Shadow</div>'}</div><div class="chat-status"><span id="ai-status" role="status">${escape(chat.error || (chat.busy ? chat.kind === 'models' ? 'Looking for models…' : 'Shadow is thinking…' : ''))}</span>${chat.busy ? '<button data-action="ai-cancel">Cancel</button>' : ''}</div><form id="chat-form" class="form-row"><input type="text" id="chat-input" aria-label="Message to Shadow" placeholder="Say something to Shadow…" maxlength="2000" value="${escape(chat.draft)}" autocomplete="off" ${chat.busy ? 'disabled' : ''}><button class="btn primary" type="submit" ${chat.busy || !connected ? 'disabled' : ''}>Send</button></form>`;
  }
  function connectChat() {
    const endpoint = $('#ai-endpoint').value.trim(); cancelChat(true);
    chat.endpoint = endpoint; state.ollamaEndpoint = endpoint; state.ollamaEndpointSet = true; chat.models = []; chat.error = '';
    if (!endpoint) { chat.error = 'Enter your local server address first.'; render(); save(); $('#ai-endpoint').focus(); return; }
    if (!native || typeof Android.ollamaModels !== 'function') { chat.error = 'Install the Android APK to connect to local Ollama.'; render(); save(); return; }
    chat.busy = true; chat.kind = 'models'; chat.request = `ai-${Date.now()}-${++aiSequence}`;
    render(); save(); Android.ollamaModels(endpoint,chat.request);
  }
  function sendChat() {
    const prompt = $('#chat-input').value.trim();
    if (!prompt || chat.busy || !chat.models.includes(chat.model)) return;
    chat.draft = ''; chat.pendingPrompt = prompt; chat.messages = chat.messages.slice(-12);
    chat.messages.push({role:'user',content:prompt}); chat.busy = true; chat.kind = 'reply'; chat.error = '';
    chat.request = `ai-${Date.now()}-${++aiSequence}`;
    const messages = JSON.stringify(chat.messages);
    render(); Android.ollamaChat(chat.endpoint,chat.model,messages,chat.request);
  }
  window.NativeAIReply = (id, raw) => {
    if (id.startsWith('pdf-')) { PdfAssistant.receive(id,raw); return; }
    if (page !== 'chat' || id !== chat.request || !chat.busy) return;
    advance();
    try {
      const result = JSON.parse(raw);
      if (typeof result.error === 'string') throw new Error(result.error);
      if (chat.kind === 'models') {
        if (!Array.isArray(result.models)) throw new Error('Ollama did not return a model list.');
        chat.models = result.models.filter(m=>typeof m === 'string' && m.length > 0 && m.length <= 200).slice(0,500);
        chat.model = chat.models.includes(state.ollamaModel) ? state.ollamaModel : chat.models[0] || '';
        state.ollamaModel = chat.model;
        if (!chat.models.length) chat.error = 'No models found. Download a chat model in Ollama, then refresh.';
      } else {
        if (typeof result.content !== 'string' || !result.content.trim()) throw new Error('No text reply. Try a chat-capable model.');
        chat.messages.push({role:'assistant',content:result.content.slice(0,8000)}); chat.messages = chat.messages.slice(-12);
      }
      chat.busy = false; chat.request = '';
    } catch (error) { cancelChat(); chat.error = error.message; }
    render(); save();
  };

  function quickDrawPage() {
    const q = quickDraw, r = q.result, active = ['waiting', 'fire'].includes(q.phase);
    const signal = q.phase === 'fire' ? 'FIRE!' : q.phase === 'waiting' ? 'WAIT…' : r?.kind === 'win' ? `${r.ms} ms` : r?.kind === 'early' ? 'TOO EARLY' : r?.kind === 'slow' ? 'TOO SLOW' : 'READY?';
    const message = r ? r.kind === 'win' ? `You beat Shadow! +${r.reward} points.` : r.kind === 'early' ? 'You fired before the signal. No points.' : r.kind === 'slow' ? 'Shadow won this duel. No points.' : 'Round cancelled. Start a new duel when ready.' : 'Wait for FIRE!, then tap Draw before Shadow.';
    return `${back()}${heading('Quick Draw','Reaction duel')}<div class="quick-stats"><span>SHADOW <b>${q.limit ? `${q.limit} ms` : '350–3000 ms'}</b></span><span>BEST <b>${state.quickDrawBest ? `${state.quickDrawBest} ms` : '—'}</b></span></div><button class="quick-pad ${q.phase}" data-action="quick-shoot" aria-label="Draw" ${active ? '' : 'disabled'}><span class="quick-cat" aria-hidden="true">/\u005c_/\u005c<br>( •.• )</span><strong id="quick-signal">${signal}</strong><span>${q.phase === 'waiting' ? 'Don’t tap yet.' : q.phase === 'fire' ? 'Tap now!' : 'Shadow is ready for a duel.'}</span></button><p class="game-message" role="status">${message}</p><button class="btn primary" data-action="quick-start" ${active || state.quickDrawReadyAt > Date.now() ? 'disabled' : ''}>${r ? 'Try another duel' : 'Start duel'}</button><div class="note">Win before Shadow: ≤1s +100 · ≤1.5s +50 · ≤2s +25 · slower +10.<br>Early taps lose. Leaving cancels the duel.<br><span id="quick-cooldown"></span></div>`;
  }
  function quickShot() {
    if (page !== 'quickdraw' || modal || !visible) return;
    advance();
    if (!quickDraw.shoot(state, performance.now())) return;
    E.finishQuickDraw(state,quickDraw); render(); save();
  }
  function snakePage() {
    return `${back()}${heading('Snake','10 points / apple')}<div class="game-toolbar"><span class="small">APPLES <b id="snake-score" class="accent">${snake.score}</b> · BEST ${state.best}</span><button class="btn compact" data-action="snake-pause">${icon('pause')} Pause</button></div>
      <div class="board-wrap"><canvas id="snake-board" width="512" height="512" role="img" aria-label="Snake board. Swipe or use the direction buttons."></canvas><div class="board-overlay" id="snake-overlay"><h2>${snake.over ? 'Game over' : snake.score ? 'Ready to resume?' : 'Follow the apples'}</h2><p class="small">${snake.score} apples · ${snake.score * 10} points</p><button class="btn primary" data-action="snake-start">${icon('play')}${snake.over ? 'Play again' : 'Let’s play'}</button></div></div>
      <div class="dpad" aria-label="Snake direction controls"><button data-dir="0,-1" aria-label="Up">↑</button><button data-dir="-1,0" aria-label="Left">←</button><button data-dir="0,1" aria-label="Down">↓</button><button data-dir="1,0" aria-label="Right">→</button></div><p class="small centered">Avoid walls and your tail. Progress saves automatically.</p>`;
  }
  function guessPage() {
    if (!state.guess) E.startGuess(state);
    const g = state.guess, won = g.attempts.includes(g.secret), over = won || g.attempts.length === 3, last = g.attempts.at(-1);
    const message = won ? `Correct! +${[20,10,5][g.attempts.length-1]} points.` : over ? `The number was ${g.secret}. Try again?` : last ? `${last < g.secret ? 'Too low' : 'Too high'}! ${3-g.attempts.length} ${g.attempts.length === 2 ? 'try' : 'tries'} left.` : 'Shadow chose a number from 1 to 5.';
    return `${back()}${heading('Guess the Number')}<div class="guess-orb">${over ? g.secret : '?'}</div><h2 class="game-message" role="status">${message}</h2><p class="small centered">${g.attempts.length} / 3 guesses used</p><div class="number-choices">${[1,2,3,4,5].map(n => `<button data-guess="${n}" ${over || g.attempts.includes(n) ? 'disabled' : ''} aria-label="Guess ${n}">${n}</button>`).join('')}</div><button class="btn ${over ? 'primary' : ''}" data-action="guess-reset">${over ? 'Play again' : 'New number'}</button><div class="note">Correct on guess 1 / 2 / 3: earn 20 / 10 / 5 points.</div>`;
  }
  function rpsPage() {
    if (!state.rps) E.startRps(state);
    const r = state.rps, over = r.playerScore === 5 || r.shadowScore === 5, symbols = ['', '✌️', '✋', '✊'], names = ['', 'Scissors', 'Paper', 'Rock'];
    const message = over ? r.playerScore === 5 ? 'Match won! +50 points.' : 'Shadow wins. A rematch?' : r.last ? r.last.result === 1 ? 'You win the round.' : r.last.result === -1 ? 'Shadow wins the round.' : 'Draw. No score change.' : 'Your move.';
    return `${back()}${heading('Rock Paper Scissors')}<div class="rps-score"><div><span>YOU</span><b id="rps-player">${r.playerScore}</b></div><small>FIRST TO 5</small><div><span>SHADOW</span><b id="rps-shadow">${r.shadowScore}</b></div></div><div class="rps-hands"><div><b>${r.last ? symbols[r.last.player] : '✦'}</b><span>${r.last ? names[r.last.player] : 'You'}</span></div><small>vs</small><div><b>${r.last ? symbols[r.last.shadow] : '🐈'}</b><span>${r.last ? names[r.last.shadow] : 'Shadow'}</span></div></div><h2 class="game-message" role="status">${message}</h2><div class="rps-choices">${[3,2,1].map(n => `<button data-rps="${n}" ${over ? 'disabled' : ''} aria-label="Choose ${names[n]}"><b>${symbols[n]}</b><span>${names[n]}</span></button>`).join('')}</div><button class="btn ${over ? 'primary' : ''}" data-action="rps-reset">${over ? 'Play a rematch' : 'Start a new match'}</button><div class="note">Win the match for 50 points. Draws and unfinished matches pay nothing.</div>`;
  }
  function afkPage() {
    return `${back()}${heading('AFK lounge',state.afk ? 'Earning' : 'Off')}<div class="timer-orbit"><span>NEXT 10 POINTS IN</span><b id="afk-clock">${state.afk ? format(E.MINUTE-(Date.now()-state.afkAt)) : '01:00'}</b><span>Hunger continues while you earn.</span></div><button class="btn primary" data-action="afk-toggle" ${state.dead ? 'disabled' : ''}>${icon(state.afk ? 'pause' : 'play')} ${state.afk ? 'End AFK session' : 'Start AFK session'}</button><div class="stat-row"><div class="stat"><span>POINTS</span><b id="afk-points">${count(state.points)}</b></div><div class="stat"><span>PER MINUTE</span><b>+10</b></div></div><div class="note">Earnings catch up when you return. Tax resets points every 2 hours.<br><span id="tax-clock"></span></div>`;
  }
  function casinoPage() {
    const maximum = E.maximumCasinoBet(state);
    return `${back()}${heading('Roulette','Points only')}<div class="slots" aria-label="Roulette result"><div class="slot" id="slot0">?</div><div class="slot" id="slot1">?</div><div class="slot" id="slot2">?</div></div><label class="small" for="bet">BET · MAX <b id="bet-limit">${count(maximum)}</b></label><div class="form-row"><input id="bet" type="number" inputmode="numeric" min="1" max="${maximum}" step="1" value="${Math.min(10, maximum) || 1}" aria-label="Bet in points"><button class="btn primary" data-action="spin" ${maximum < 1 ? 'disabled' : ''}>Spin ✦</button></div><p class="game-message small" id="casino-result" role="status">${escape(casinoResult || 'Choose a bet and spin.')}</p><div class="note">Three matches: add <strong>2× your bet</strong>. Otherwise lose your bet. Your other points are untouched.<br><span id="tax-clock"></span></div>`;
  }
  const amount = cents => (cents / 100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
  const money = cents => `PHP ${amount(cents)}`;
  let editingId = null;
  function itemMenu(id) {
    const item = state.budget.items.find(i=>i.id===id);
    if (!item) return;
    editingId = id;
    dialog('Edit item',`<h3 class="item-name">${escape(item.name)}</h3>
      <p class="item-cost">${money(item.price)}</p>
      <button class="btn full" data-action="budget-price">Edit value</button>
      <button class="btn full primary" data-action="budget-done">Mark as done</button>
      <p class="small">Mark as done deducts ${money(item.price)} from savings.</p>
      <p id="budget-error" class="budget-error" role="alert"></p>
      <button class="btn full" data-action="budget-remove">Remove</button>
      <p class="small">Remove leaves savings unchanged.</p>`,'budget-edit');
  }
  function budgetHistory() {
    const rows = state.budget.history;
    const date = new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
    dialog('Budget history',`<div class="transactions">${rows.length ? rows.map(t=>
      `<div class="transaction"><div><b>${t.kind==='purchase' ? 'Purchase · '+escape(t.name) : t.kind==='deposit' ? 'Deposit' : 'Withdrawal'}</b>
        <strong class="${t.kind==='deposit'?'credit':'debit'}">${t.kind==='deposit'?'+':'−'}${money(t.cents)}</strong></div>
        <div><time>${date.format(t.at)}</time><span>Balance ${money(t.balance)}</span></div></div>`).join('') :
      '<p>Deposits, withdrawals and completed purchases will appear here.</p>'}</div>
      <p class="small">Latest 1,000 transactions on this device.</p>`,'budget-history');
    $('#dialog').scrollTop = 0;
  }
  const sizeAmount = n=>amount(n).length>12?'long-amount':amount(n).length>9?'medium-amount':'';
  function budgetPage() {
    const b = state.budget;
    return `<button class="back" data-page="utilities">← Back to Utilities</button>${heading('Budget','<button class="btn compact" data-action="budget-history">History</button>')}<section class="budget-summary" aria-label="Savings summary"><div><span>GOAL · PHP</span><b id="budget-goal" class="${sizeAmount(b.goal)}">${amount(b.goal)}</b></div><div><span>SAVINGS · PHP</span><b id="budget-balance" class="${sizeAmount(b.balance)}">${amount(b.balance)}</b></div><p>Missing <strong id="budget-missing">${money(Math.max(0,b.goal-b.balance))}</strong></p></section><nav class="budget-actions" aria-label="Budget actions"><button class="btn compact" data-action="budget-goal" aria-label="Set savings goal">Set goal</button><button class="btn compact" data-action="budget-add" aria-label="Add savings">+ Savings</button><button class="btn compact" data-action="budget-subtract" aria-label="Subtract savings">− Savings</button><button class="btn compact primary" data-action="budget-item" aria-label="Add budget item">+ Item</button></nav><div class="budget-list-head"><h2>To buy <span class="small">${b.items.length} / ${E.BUDGET_ITEMS}</span></h2><span>Total <b id="budget-total">${money(E.budgetTotal(state))}</b></span></div><div class="budget-items scroll-panel" aria-label="To-buy list">${b.items.length ? b.items.map(item=>`<div class="budget-item"><p title="${escape(item.name)}">${escape(item.name)}</p><span>${money(item.price)}</span><button class="edit-item" data-budget-edit="${escape(item.id)}" aria-label="Edit budget item ${escape(item.name)}">Edit</button></div>`).join('') : `<div class="empty">${icon('wallet')}<h2>Your list is empty</h2><p>Add something you’re saving for.</p></div>`}</div><div class="note budget-note">Savings are separate from shop points. <span id="tax-clock"></span>.</div>`;
  }
  function budgetDialog(mode) {
    const config = {
      'budget-goal':['Set savings goal','Goal balance (PHP)','Save goal'],
      'budget-add':['Add savings','Amount to add (PHP)','Add savings'],
      'budget-subtract':['Subtract savings','Amount to subtract (PHP)','Subtract savings'],
      'budget-price':['Edit value','New price (PHP)','Save price'],
      'budget-item':['Add to your list','Item price (PHP)','Add item']
    }[mode];
    if (!config) return;
    const editing = state.budget.items.find(i=>i.id===editingId);
    if (mode==='budget-price' && !editing) return;
    dialog(config[0],`<form id="budget-form">${mode === 'budget-item' ? '<label for="budget-name">Item name</label><input id="budget-name" type="text" maxlength="120" autocomplete="off" aria-label="Budget item name">' : ''}<label for="budget-amount">${config[1]}</label><input id="budget-amount" type="text" inputmode="decimal" maxlength="16" autocomplete="off" placeholder="0.00" value="${mode==='budget-price' ? (editing.price/100).toFixed(2) : mode === 'budget-goal' ? (state.budget.goal/100).toFixed(2) : ''}" aria-label="${config[1]}"><p class="small">Use numbers without commas, with up to 2 decimal places.</p><p id="budget-error" class="budget-error" role="alert"></p><button class="btn primary full" type="submit">${config[2]}</button></form>`,mode);
    $(mode === 'budget-item' ? '#budget-name' : '#budget-amount').focus();
  }
  function submitBudget() {
    if (!$('#dialog').open || !['budget-goal','budget-add','budget-subtract','budget-item','budget-price'].includes(modal)) return;
    const value = $('#budget-amount').value;
    advance();
    const error = modal==='budget-price' ? E.editBudgetItem(state,editingId,value) : modal === 'budget-goal' ? E.setBudgetGoal(state,value) : modal === 'budget-item' ? E.addBudgetItem(state,$('#budget-name').value,value) : E.changeSavings(state,value,modal === 'budget-subtract');
    if (error) { $('#budget-error').textContent = error; return; }
    closeDialog(); render(); save(); toast('Budget saved on this device.');
  }

  function tasksPage() {
    return `${heading('Tasks',`${state.tasks.length} / 10`)}<form id="task-form" class="form-row"><input id="task-input" type="text" maxlength="120" placeholder="Add a task…" aria-label="New task" autocomplete="off" required><button class="btn primary" type="submit" aria-label="Add task">＋ Add</button></form><div class="task-list scroll-panel" aria-label="Your tasks">${state.tasks.length ? state.tasks.map(t => `<div class="task"><button class="task-check" data-complete="${escape(t.id)}" aria-label="Complete ${escape(t.text)}">✓</button><p>${escape(t.text)}</p><button class="delete" data-delete="${escape(t.id)}" aria-label="Delete ${escape(t.text)}">×</button></div>`).join('') : `<div class="empty">${icon('check')}<h2>No tasks yet</h2><p>One thing at a time. Shadow is here.</p></div>`}</div><div class="note"><strong>${state.completed} task${state.completed === 1 ? '' : 's'} completed.</strong> Saved on this device.</div>`;
  }
  function foodRows(shop = false) {
    return E.foods.map((f,i) => `<div class="food-row"><span class="food-emoji">${['🥣','🐟','🍱'][i]}</span><div class="food-copy"><h3>${f.name} <span class="muted">×${state.stock[i]}</span></h3><p>−${f.power} hunger${f.bonus ? ` · +${f.bonus/E.HOUR}h` : ''}</p><b>${shop ? `${f.price} points` : state.ready[i] > Date.now() ? `Ready in ${format(state.ready[i]-Date.now())}` : i ? `${f.cooldown/E.HOUR}h cooldown` : 'Ready'}</b></div><button class="btn compact ${shop ? '' : 'primary'}" data-${shop ? 'buy' : 'feed'}="${i}" ${shop ? state.points < f.price ? 'disabled' : '' : state.stock[i] < 1 || state.ready[i] > Date.now() || state.hunger === 0 || state.sleeping || state.dead ? 'disabled' : ''}>${shop ? 'Buy +' : 'Feed'}</button></div>`).join('');
  }
  function shopPage() {
    return `<button class="back" data-page="pet">← Back to Shadow</button>${heading('Food shop',`${count(state.points)} points`)}<section class="food-list">${foodRows(true)}</section><div class="note">Food stays in your pantry after tax. Feed Shadow from Home. Premium food adds time to the next hunger increase only.</div>`;
  }
  function refreshMusic() {
    if (!native) return;
    try {
      const status = JSON.parse(Android.musicStatus());
      const tracks = status.revision !== music.revision ? JSON.parse(Android.musicLibrary()) : music.tracks;
      music = { ...music, ...status, tracks };
    } catch { }
  }
  function musicLibraryControls() {
    const hidden = music.tracks.filter(t => t.hidden).length;
    const total = musicShowHidden ? hidden : music.tracks.length-hidden;
    return `<span id="track-count">${count(total)} ${musicShowHidden ? 'hidden' : 'tracks · no limit'}</span><button class="hidden-toggle" data-action="toggle-hidden" aria-pressed="${musicShowHidden}" aria-label="${musicShowHidden ? 'Show visible music files' : 'Show hidden music files'}">${musicShowHidden ? 'All tracks' : `Hidden (${hidden})`}</button>`;
  }
  function songTime(ms) {
    const s=Math.floor(ms/1000);
    return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  }
  let scrubbing = false, songClock, holdUntil = 0;
  function drawSeek() {
    const slider = $('#music-seek');
    if (!slider || scrubbing) return;
    const current = music.tracks[music.index];
    const valid = songClock && current && !current.hidden && current.uri===songClock.uri;
    const duration = valid ? songClock.duration : 0;
    const time = valid ? songClock.position+(songClock.playing ? performance.now()-songClock.at : 0) : 0;
    const position = duration ? Math.min(duration,Math.max(0,time)) : 0;
    slider.disabled = !duration;
    slider.max = duration || 1;
    slider.value = Math.floor(position);
    $('#song-position').textContent = songTime(position);
    $('#song-length').textContent = songTime(duration);
    slider.setAttribute('aria-valuetext',songTime(position)+' of '+songTime(duration));
  }
  window.NativeSongTime = (uri,position,duration,playing)=>{
    if (page!=='music' || scrubbing || (songClock?.uri===uri && performance.now()<holdUntil)) return;
    songClock = {uri,position,duration,playing,at:performance.now()};
    drawSeek();
  };
  function setupSeek() {
    const slider = $('#music-seek');
    scrubbing = false;
    drawSeek();
    if (native) Android.musicTime?.();
    slider.oninput = ()=>{
      scrubbing=true;
      $('#song-position').textContent=songTime(+slider.value);
      slider.setAttribute('aria-valuetext',songTime(+slider.value)+' of '+songTime(+slider.max));
    };
    slider.onchange = ()=>{
      scrubbing=false;
      if (!songClock || songClock.uri!==music.tracks[music.index]?.uri) return;
      songClock.position=+slider.value;
      songClock.at=performance.now();
      holdUntil=songClock.at+450;
      if (native) Android.seekMusic?.(songClock.uri,songClock.position);
    };
    slider.onpointercancel=()=>{scrubbing=false;};
  }
  setInterval(()=>{ if (visible && page==='music' && songClock?.playing) drawSeek(); },100);
  function musicPage() {
    const selected = music.tracks[music.index];
    const title = selected && !selected.hidden ? selected.title : 'Choose your music';
    return `${heading('Music',musicLibraryControls())}<div class="now-playing"><div class="record ${music.playing ? 'playing' : ''}">${icon('music')}</div><div class="music-title"><h2 id="music-title">${escape(title)}</h2><p id="music-sub" class="small">${music.playing ? 'Playing · current track loops' : 'Local music · background playback'}</p></div></div><div class="song-timeline"><span id="song-position">0:00</span><input id="music-seek" aria-label="Song position" type="range" min="0" max="1" step="1" value="0" disabled><span id="song-length">0:00</span></div><div class="music-controls"><button data-music="previous" aria-label="Previous track">‹</button><button class="play" id="music-toggle" data-music="toggle" aria-label="Play or pause">${icon(music.playing ? 'pause' : 'play')}</button><button data-music="next" aria-label="Next track">›</button><button data-music="stop" aria-label="Stop playback">□</button></div><label class="volume">VOL <input id="volume" type="range" min="0" max="100" value="${music.volume}" aria-label="Music volume"><span id="volume-number">${music.volume}%</span></label><div class="scan-actions"><button class="btn compact primary" data-action="scan-music" aria-label="Scan device for MP3s" ${music.scanning ? 'disabled' : ''}>${music.scanning ? 'Scanning…' : 'Scan device'}</button><button class="btn compact" data-action="pick-folder" aria-label="Scan a folder" ${music.scanning ? 'disabled' : ''}>Folder</button><button class="btn compact" data-action="pick-music" aria-label="Add music files" ${music.scanning ? 'disabled' : ''}>＋ Files</button></div><input id="music-search" type="search" placeholder="Search every track…" value="${escape(musicQuery)}" aria-label="Search all music tracks" autocomplete="off"><p id="music-found" class="small"></p><div id="music-tracks" role="list" tabindex="0" aria-label="Music library"><div id="track-spacer"></div></div><div class="note music-note" id="music-note" role="status">${escape(music.error || music.notice || (native ? 'Device scan finds shared MP3s. Use Folder for missing files and subfolders.' : 'Music scanning and playback are available in the Android app.'))}</div>`;
  }
  function filterMusic() {
    const query = musicQuery.toLocaleLowerCase();
    filteredTracks = [];
    music.tracks.forEach((track, index) => { if (!!track.hidden === musicShowHidden && track.title.toLocaleLowerCase().includes(query)) filteredTracks.push(index); });
    $('#music-found').textContent = musicQuery ? `${count(filteredTracks.length)} matching ${filteredTracks.length === 1 ? 'track' : 'tracks'}` : musicShowHidden ? 'Hidden files stay on your device. Unhide to play.' : 'All tracks · search or browse the list';
  }
  function drawTracks() {
    const list = $('#music-tracks'), spacer = $('#track-spacer'); if (!list || !spacer) return;
    const height = 56, start = Math.max(0, Math.floor(list.scrollTop / height) - 5), end = Math.min(filteredTracks.length, start + 24);
    spacer.style.height = `${filteredTracks.length * height}px`;
    spacer.innerHTML = filteredTracks.slice(start, end).map((index, offset) => {
      const track = music.tracks[index];
      return `<div class="music-row" role="listitem" aria-posinset="${start + offset + 1}" aria-setsize="${filteredTracks.length}" style="position:absolute;top:${(start + offset) * height}px;left:0;right:0;height:${height}px"><button class="track ${index === music.index ? 'selected' : ''}" data-track="${index}" ${track.hidden ? 'disabled' : ''} aria-label="${track.hidden ? 'Hidden' : 'Play'} ${escape(track.title)}"><span>${index + 1}</span><b>${escape(track.title)}</b>${index === music.index && music.playing ? '♫' : ''}</button><button class="hide-track" data-hide-uri="${escape(track.uri)}" data-hide-value="${track.hidden ? '0' : '1'}" aria-label="${track.hidden ? 'Unhide' : 'Hide'} ${escape(track.title)}">${track.hidden ? 'Unhide' : 'Hide'}</button></div>`;
    }).join('');
  }
  function setupMusic() {
    setupSeek();
    filterMusic();
    const list = $('#music-tracks');
    $('#track-spacer').style.height = `${filteredTracks.length * 56}px`;
    list.scrollTop = musicScroll;
    list.addEventListener('scroll', () => { musicScroll = list.scrollTop; drawTracks(); });
    drawTracks();
  }
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function reveal(container) {
    if (reduceMotion.matches || !container.animate) return;
    const timing = {duration: 190, easing: 'cubic-bezier(.2,.75,.24,1)'};
    container.animate([{opacity:.35}, {opacity:1}], timing);
    // Limit the stagger to the visible controls, even in large music libraries.
    const controls = container.querySelectorAll('button:not(:disabled):not([hidden]):not(.track):not(.hide-track):not([data-budget-edit])');
    Array.from(controls).slice(0,12).forEach((button,i) => {
      // Directional controls must keep their full hit area throughout the transition.
      const frames = button.hasAttribute('data-dir') ? [{opacity:.25},{opacity:1}]
        : [{opacity:.25, transform:'scale(.93)'}, {opacity:1, transform:'none'}];
      button.animate(frames,
        {...timing, delay: Math.min(i,6)*18, fill:'backwards'});
    });
  }
  function press(control, x, y) {
    if (!control || reduceMotion.matches || !control.animate) return;
    // Keep feedback visible even when an action immediately rebuilds its button.
    const box = control.getBoundingClientRect();
    const pulse = document.createElement('span');
    pulse.className = 'tap-pulse';
    pulse.setAttribute('aria-hidden','true');
    const dialog = control.closest('dialog');
    const origin = dialog?.getBoundingClientRect();
    pulse.style.left = (x - (origin?.left || 0) + (dialog?.scrollLeft || 0)) + 'px';
    pulse.style.top = (y - (origin?.top || 0) + (dialog?.scrollTop || 0)) + 'px';
    pulse.style.width = Math.min(box.height,box.width,54) + 'px';
    (dialog || document.body).append(pulse);
    const animation = pulse.animate([{opacity:.45, transform:'translate(-50%,-50%) scale(.25)'},
      {opacity:0, transform:'translate(-50%,-50%) scale(1.3)'}], {duration:260, easing:'ease-out'});
    animation.onfinish = animation.oncancel = () => pulse.remove();
  }
  const pressTarget = 'button:enabled, a.brand, summary, #reminders';
  function render() {
    if (state.afk) page = 'afk';
    const pages = { pet, arcade, snake: snakePage, guess: guessPage, rps: rpsPage, afk: afkPage, casino: casinoPage, quickdraw: quickDrawPage, fishing: fishingPage, cylinder: cylinderPage, coin: coinPage, word: wordPage, tarot: tarotPage, chat: chatPage, reader: PdfReader.screen, budget: budgetPage,
      utilities:()=>ShadowTools.menu(icon,heading), calculator:()=>ShadowTools.calculator(heading),
      launcher:()=>ShadowTools.launcher(heading), tasks: tasksPage, shop: shopPage, music: musicPage };
    const opening = $('.shell').dataset.page !== page;
    if (opening && $('.shell').dataset.page === 'launcher') ShadowTools.close();
    if (!opening && ['reader','calculator','launcher'].includes(page)) { updateLabels(); return; }
    if (opening && $('.shell').dataset.page === 'reader') PdfReader.close();
    $('.shell').dataset.page = page;
    $('#main').className = `screen screen-${page}`;
    $('#main').innerHTML = pages[page]();
    const nav = ['snake', 'guess', 'rps', 'afk', 'casino', 'quickdraw', 'fishing', 'cylinder', 'coin', 'word', 'tarot'].includes(page) ? 'arcade' : ['shop','chat','budget','utilities','calculator','launcher','reader'].includes(page) ? 'pet' : page;
    document.querySelectorAll('.bottom-nav button').forEach(b => { b.disabled = state.afk; b.classList.toggle('active', b.dataset.page === nav); if (b.dataset.page === nav) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (page === 'afk') { const leave = $('[data-page="arcade"].back'); if (leave) { leave.disabled = state.afk; leave.textContent = state.afk ? 'End session to return to arcade' : '← Back to arcade'; } }
    if (page === 'snake') { drawSnake(); setupSwipe(); }
    if (page === 'music') setupMusic();
    if (page === 'calculator') ShadowTools.mountCalculator();
    if (page === 'launcher') {
      ShadowTools.mountLauncher({edit:editShortcuts,save,toast,escape,icon});
      editShortcuts=false;
    }
    if (page === 'reader') PdfReader.mount($('#main'),config=>{
      if (config) { state.pdfOllama={...config}; save(); }
      const stored=state.pdfOllama;
      return typeof stored?.endpoint==='string' && typeof stored.model==='string'
        ? {...stored} : {endpoint:state.ollamaEndpoint,model:state.ollamaModel};
    });
    updateLabels();
    if (opening) reveal($('#main'));
    if (page === 'chat') { const log = $('.chat-log'); log.scrollTop = log.scrollHeight; }
  }
  function updateLabels() {
    $('#balance').textContent = count(state.points);
    if (page==='utilities') $('#utility-cat').textContent=catFrame().split('\n').slice(0,4).join('\n');

    if (page === 'quickdraw') { $('#quick-cooldown').textContent = state.quickDrawReadyAt > Date.now() ? 'Next duel in ' + format(state.quickDrawReadyAt - Date.now()) : 'Duel ready · 1-hour cooldown after each round.'; $('[data-action="quick-start"]').disabled = ['waiting','fire'].includes(quickDraw.phase) || state.quickDrawReadyAt > Date.now(); }
    if (page === 'word') { const w = E.dailyWord(); $('#daily-word').textContent = w.word; $('#word-meaning').textContent = w.meaning; $('#word-example').textContent = w.example; $('#word-date').textContent = new Date().toLocaleDateString([], {year:'numeric',month:'long',day:'numeric'}); }
    if ($('#tax-clock')) $('#tax-clock').textContent = `${page === 'pet' ? '' : 'Tax in '}${format(state.nextTax - Date.now())}`;
    if ($('#afk-clock')) $('#afk-clock').textContent = state.afk ? format(E.MINUTE - (Date.now() - state.afkAt)) : '1:00';
    if ($('#afk-points')) $('#afk-points').textContent = count(state.points);
    if (page === 'casino') {
      const maximum = E.maximumCasinoBet(state);
      $('#bet').max = maximum;
      $('#bet-limit').textContent = count(maximum);
      $('[data-action="spin"]').disabled = maximum < 1;
    }
    if (page === 'pet') {
      updateHomeSong(); $('#quote').textContent = quote(); $('#mood').textContent = mood();
      $('#system-clock').textContent = clockTime();
      $('#shadow-terminal').textContent = catFrame();
      $('#shadow-terminal').setAttribute('aria-label', `Shadow the cat, ${mood()}`);
      $('#hunger-number').textContent = `${state.hunger} / 150`;
      $('#hunger-meter').style.width = `${state.hunger / 1.5}%`;
      $('.meter').setAttribute('aria-valuenow', state.hunger);
      $('#hunger-meter').style.background = state.hunger >= 100 ? 'var(--orange)' : 'var(--accent)';
      $('#hunger-clock').textContent = state.dead ? '—' : format((state.deadline || state.nextHunger) - Date.now());
      $('#hunger-caption').textContent = state.deadline ? 'Sleep grace left' : 'Next hunger';
      state.ready.forEach((at,i) => { $(`#food-ready-${i}`).textContent = at > Date.now() ? format(at-Date.now()) : 'Ready'; });
    }
  }
  function dialog(title, content, name) {
    cancelRounds();
    advance(); modal = name;
    $('#dialog-content').innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button data-action="close" aria-label="Close dialog">×</button></div>${content}`;
    if (!$('#dialog').open) $('#dialog').showModal();
    reveal($('#dialog-content'));
  }
  function closeDialog() { advance(); if (modal === 'tutorial') state.tutorialDone = true; modal = ''; $('#dialog').close(); if (['quickdraw','fishing'].includes(page)) render(); save(); }
  function feedDialog() {
    if (state.dead || state.sleeping) { toast('Wake Shadow up first.'); return; }
    dialog('A little something tasty.', `<p>Hunger: ${state.hunger} / 150${state.hunger === 0 ? ' · Shadow is full right now.' : ''}</p>${foodRows()}<button class="btn full" data-action="shop-from-feed">${icon('bag')} Visit the pantry</button>`, 'feed');
  }
  function about() {
    dialog('About Shadow the Cat', `<p>Shadow the Cat <strong class="accent">4.0.8</strong><br>Previously GameFun. Inspired by Shadow the Cat Termigotchi.</p><button class="btn full" data-action="tutorial">${icon('play')} Replay tutorial</button><div class="about-divider"></div><label class="switch-row"><span>Care reminders<br><small class="muted">An occasional nudge to check Shadow’s bowl</small></span><span class="reminder-control"><span class="reminder-arrow" aria-hidden="true">→</span><input id="reminders" type="checkbox" aria-label="Care reminders" ${state.reminders ? 'checked' : ''}></span></label><p>Progress saves automatically on this device. Hunger, food cooldowns, tax and AFK sessions continue while you’re away. Active games pause when you leave; Quick Draw duels and fishing casts are cancelled. Quick Draw has a one-hour cooldown after each played or abandoned duel.</p><p>Shadow gets 50 hungrier every 8 hours. At 150 hunger while awake, Shadow passes away. Ordinary sleep/wake keeps your hunger timer and food bonuses. Sleep gives a 24-hour grace period after hunger reaches 150; waking from that grace gives one feeding hour. A fresh start keeps your food, tasks and records.</p><p>When the two-hour tax countdown runs out, shop points reset to zero. Spend them in the pantry before tax time!</p><p>Hunger pauses in visible arcade, shop, feeding, music and Budget screens unless AFK is on. Chat pauses both hunger and tax while the app is visible. It resumes in the background. Reminders are approximate and Android may delay them. Force-stopping the app also stops reminders and music until you open it again.</p><p>Pet progress and budget data stay on this device. Chat messages go to the local Ollama server you choose. No account. No ads. Uninstalling removes your saved progress.</p>`, 'about');
  }
  function tutorial() {
    const steps = [
      ['Meet Shadow', 'Your little terminal companion', 'Home shows Shadow’s mood, hunger, food, and your next task. Use the six menu buttons to care for Shadow or explore.', 'Your progress saves automatically. You can skip this guide and replay it from App info and settings.'],
      ['Care and the clock', 'Feed before hunger reaches 150', 'Hunger rises by 50 every 8 hours. Feed with food from your pantry; earn points in the arcade to buy more. The Home clock shows your device’s local time.', 'Tax resets points every 2 hours. Ordinary sleep preserves the hunger timer. At 150 hunger, sleep gives 24 hours of grace; wake up in time and feed.'],
      ['A pocket arcade', 'Eleven arcade activities', 'Try Snake, Guess the Number, Rock Paper Scissors, Roulette, Quick Draw, Coin Flip, Cylinder Roulette, Fishing, Word of the Day, and Tarot. In Quick Draw, wait for FIRE!, then tap Draw. Tapping early loses. Played or abandoned duels have a one-hour cooldown.', 'Visible arcade screens pause hunger. AFK is the exception: it earns 10 points per minute while hunger continues. Press End AFK session to leave AFK.'],
      ['Make yourself at home', 'Tasks, music, and a little nudge', 'Keep your next task on Home. Music scans your files and lets you hide tracks without deleting them. Budget tracks a PHP savings goal, balance, and to-buy list.', 'Open App info and settings for Care reminders. The arrow points to the switch. Android asks for notification permission when needed. Chat with Shadow uses your local Ollama server and pauses hunger and tax while open. Background time still counts, so check Shadow’s bowl.']
    ];
    const [title, subtitle, body, tip] = steps[tutorialStep];
    dialog(title, `<div class="tutorial-progress" aria-label="Step ${tutorialStep + 1} of ${steps.length}">${steps.map((_, i) => `<span class="${i <= tutorialStep ? 'active' : ''}"></span>`).join('')}</div><div class="tutorial-mark" aria-hidden="true">${icon(['paw', 'food', 'game', 'music'][tutorialStep])}</div><h3 class="tutorial-subtitle">${subtitle}</h3><p>${body}</p><p class="note">${tip}</p><div class="tutorial-actions"><button class="btn" data-action="tutorial-back" ${tutorialStep === 0 ? 'disabled' : ''}>Back</button><button class="btn primary" data-action="tutorial-next">${tutorialStep === steps.length - 1 ? 'Meet Shadow' : 'Next'}</button></div><button class="tutorial-skip" data-action="close">Skip tutorial</button>`, 'tutorial');
  }
  function drawSnake() {
    const canvas = $('#snake-board'); if (!canvas) return;
    const ctx = canvas.getContext('2d'), tile = 32;
    ctx.fillStyle = '#161321'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#2b243f';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { ctx.beginPath(); ctx.arc(x * tile + 16, y * tile + 16, 1.5, 0, Math.PI * 2); ctx.fill(); }
    snake.body.forEach((p, i) => { ctx.fillStyle = i ? '#9570e4' : '#ddc6ff'; ctx.beginPath(); ctx.roundRect(p.x * tile + 2, p.y * tile + 2, 28, 28, i ? 7 : 9); ctx.fill(); });
    const head = snake.body[0]; ctx.fillStyle = '#241336';
    if (snake.dir.x) { const x = head.x * tile + (snake.dir.x > 0 ? 23 : 9); ctx.fillRect(x, head.y * tile + 8, 4, 4); ctx.fillRect(x, head.y * tile + 21, 4, 4); }
    else { const y = head.y * tile + (snake.dir.y > 0 ? 23 : 9); ctx.fillRect(head.x * tile + 8, y, 4, 4); ctx.fillRect(head.x * tile + 21, y, 4, 4); }
    if (snake.apple) { ctx.fillStyle = '#ffac85'; ctx.beginPath(); ctx.arc(snake.apple.x * tile + 16, snake.apple.y * tile + 17, 10, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#ddc6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(snake.apple.x * tile + 16, snake.apple.y * tile + 9); ctx.lineTo(snake.apple.x * tile + 20, snake.apple.y * tile + 5); ctx.stroke(); }
  }
  function setupSwipe() {
    const board = $('#snake-board'); let from = null;
    board.addEventListener('pointerdown', ev => { from = [ev.clientX, ev.clientY]; board.setPointerCapture(ev.pointerId); });
    board.addEventListener('pointerup', ev => {
      if (!from) return; const dx = ev.clientX - from[0], dy = ev.clientY - from[1]; from = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      if (Math.abs(dx) > Math.abs(dy)) snake.steer(Math.sign(dx), 0); else snake.steer(0, Math.sign(dy));
    });
  }
  document.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || !ev.isPrimary) return;
    press(ev.target.closest(pressTarget),ev.clientX,ev.clientY);
    if (ev.target.closest('[data-action="quick-shoot"]')) { ev.preventDefault(); quickShot(); }
    if (ev.target.closest('[data-action="fish-reel"]')) { ev.preventDefault(); fishReel(); }
  });
  document.addEventListener('click', ev => {
    const el = ev.target.closest('button, a'); if (!el) return;
    if (ev.detail === 0 && el.matches(pressTarget)) {
      const box = el.getBoundingClientRect();
      press(el,box.left+box.width/2,box.top+box.height/2);
    }
    advance();
    if (el.id==='tool-edit') { editShortcuts=true;go('launcher');return; }
    if (el.dataset.page) { go(el.dataset.page); return; }
    if (el.classList.contains('brand')) { ev.preventDefault(); go('pet'); return; }
    if (el.dataset.dir) { const [x, y] = el.dataset.dir.split(',').map(Number); snake.steer(x, y); return; }
    if (el.dataset.budgetEdit !== undefined) { itemMenu(el.dataset.budgetEdit); return; }
    if (el.dataset.buy !== undefined) { const error = E.buy(state, +el.dataset.buy); toast(error || 'Added to your pantry. Shadow approves.'); render(); save(); return; }
    if (el.dataset.feed !== undefined) { const error = E.feed(state, +el.dataset.feed); if (error) toast(error); else { closeDialog(); toast('Nom nom nom. A very happy cat.'); render(); } save(); return; }
    if (el.dataset.complete || el.dataset.delete) {
      const id = el.dataset.complete || el.dataset.delete;
      state.tasks = state.tasks.filter(t => t.id !== id);
      if (el.dataset.complete) { state.completed++; toast('One little win. Shadow is proud of you.'); }
      render(); save(); return;
    }
    if (el.dataset.guess !== undefined) { const result = E.guessNumber(state, +el.dataset.guess); if (result?.reward) toast(`You found it! +${result.reward} points`); render(); save(); return; }
    if (el.dataset.rps !== undefined) { const result = E.playRps(state, +el.dataset.rps); if (result?.reward) toast('Match won! +50 points'); render(); save(); return; }
    if (el.dataset.hideUri) {
      if (!native || typeof Android.hideMusic !== 'function') { toast('Music hiding is available in the Android app.'); return; }
      const hidden = el.dataset.hideValue === '1';
      try {
        if (!Android.hideMusic(el.dataset.hideUri, hidden)) { toast('Could not save this change. Scan again and retry.'); return; }
        refreshMusic(); render(); toast(hidden ? 'Hidden from your library. The file stays on your device.' : 'Track restored.');
      } catch { toast('Could not update the music library.'); }
      return;
    }
    if (el.dataset.track !== undefined) { if (music.tracks[+el.dataset.track]?.hidden) return; if (native) Android.music('select', +el.dataset.track); setTimeout(() => { refreshMusic(); if (page === 'music') render(); }, 400); return; }
    if (el.dataset.music) {
      if (!native) { toast('Music playback is available in the Android app.'); return; }
      if (!music.tracks.some(t => !t.hidden)) { toast(music.tracks.length ? 'Unhide a track to play.' : 'Add a little music first.'); return; }
      Android.music(el.dataset.music, 0); setTimeout(() => { refreshMusic(); render(); }, 400); return;
    }
    switch (el.dataset.action) {
      case 'budget-history': budgetHistory(); break;
      case 'budget-price': if (modal==='budget-edit') budgetDialog('budget-price'); break;
      case 'budget-remove': case 'budget-done': {
        if (modal!=='budget-edit' || !$('#dialog').open) return;
        if (el.dataset.action==='budget-done') {
          const error = E.purchase(state,editingId);
          if (error) { $('#budget-error').textContent = error; return; }
        } else E.removeBudgetItem(state,editingId);
        editingId=null;
        closeDialog(); render(); save(); break;
      }
      case 'budget-goal': case 'budget-add': case 'budget-subtract': case 'budget-item': budgetDialog(el.dataset.action); break;
      case 'arcade-prev': arcadeTab = 0; render(); reveal($('.game-grid')); break;
      case 'arcade-next': arcadeTab = 1; render(); reveal($('.game-grid')); break;
      case 'fish-cast': fishing.start(performance.now()); render(); break;
      case 'fish-reel': if (ev.detail === 0) fishReel(); break;
      case 'cylinder-start': E.startCylinder(state); render(); save(); break;
      case 'cylinder-pull': E.pullCylinder(state); render(); save(); break;
      case 'cylinder-collect': E.quitCylinder(state); render(); save(); break;
      case 'cylinder-inspect': E.inspectCylinder(state); render(); save(); break;
      case 'coin-flip':
        if (coinBusy) break; coinBusy = true; render();
        coinTimer = setTimeout(() => { coin = E.coinFlip(); coinBusy = false; if (page === 'coin') render(); },900); break;
      case 'tarot-draw':
        if (tarotBusy) break; tarotBusy = true; render();
        tarotTimer = setTimeout(() => { tarot = E.drawTarot(); tarotBusy = false; if (page === 'tarot') render(); },700); break;
      case 'ai-connect': connectChat(); break;

      case 'ai-cancel': cancelChat(); chat.error = 'Request cancelled.'; render(); break;
      case 'feed': feedDialog(); break;
      case 'close': closeDialog(); break;
      case 'about': about(); break;
      case 'tutorial': tutorialStep = 0; tutorial(); break;
      case 'tutorial-back': tutorialStep = Math.max(0, tutorialStep - 1); tutorial(); break;
      case 'tutorial-next': if (tutorialStep === 3) closeDialog(); else { tutorialStep++; tutorial(); } break;
      case 'quick-start': E.startQuickDraw(state,quickDraw,performance.now()); render(); save(); break;
      case 'quick-shoot': if (ev.detail === 0) quickShot(); break;
      case 'shop-from-feed': closeDialog(); go('shop'); break;
      case 'sleep': E.sleep(state); render(); save(); break;
      case 'revive': E.revive(state); render(); save(); toast('Welcome back, little friend.'); break;
      case 'afk-toggle': E.afk(state, !state.afk); render(); save(); break;
      case 'snake-start':
        if (snake.over) snake = new E.Snake();
        running = true; lastStep = performance.now(); $('#snake-overlay').style.display = 'none'; drawSnake(); save(); break;
      case 'snake-pause': running = false; render(); save(); break;
      case 'guess-reset': E.startGuess(state); render(); save(); break;
      case 'rps-reset': E.startRps(state); render(); save(); break;
      case 'spin': {
        const bet = Number($('#bet').value), reels = Array.from({length:3}, () => Math.floor(Math.random() * 3) + 1);
        const result = E.casino(state, bet, reels);
        if (result === null) { toast('Choose a valid whole-point bet within your balance.'); return; }
        for (let i = 0; i < 3; i++) $(`#slot${i}`).textContent = reels[i];
        casinoResult = result ? `Three of a kind! +${bet * 2} points (2× your bet).` : `No match. −${bet} points.`;
        $('#casino-result').textContent = casinoResult; updateLabels(); save(); break;
      }
      case 'pick-music': if (native) Android.pickMusic(); else toast('Install the Android APK to add local music.'); break;
      case 'toggle-hidden': musicShowHidden = !musicShowHidden; musicScroll = 0; render(); break;
      case 'scan-music': if (native) { Android.scanMusic(); setTimeout(() => { refreshMusic(); if (page === 'music') render(); }, 250); } else toast('Device scanning is available in the Android app.'); break;
      case 'pick-folder': if (native) Android.pickMusicFolder(); else toast('Folder scanning is available in the Android app.'); break;
    }
  });
  document.addEventListener('submit', ev => {
    if (ev.target.id === 'budget-form') { ev.preventDefault(); submitBudget(); return; }
    if (ev.target.id === 'chat-form') { ev.preventDefault(); sendChat(); return; }
    if (ev.target.id !== 'task-form') return;
    ev.preventDefault(); advance(); const input = $('#task-input'), text = input.value.trim();
    if (!text) return;
    if (state.tasks.length >= 10) { toast('10 little things is plenty. Finish one first.'); return; }
    state.tasks.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, text: text.slice(0, 120) });
    render(); save(); $('#task-input').focus();
  });
  document.addEventListener('input', ev => {
    if (ev.target.id === 'chat-input') chat.draft = ev.target.value;
    if (ev.target.id === 'ai-endpoint') { cancelChat(true); chat.endpoint = ev.target.value; state.ollamaEndpoint = ev.target.value; state.ollamaEndpointSet = true; chat.models = []; const send = $('#chat-form button'); if (send) send.disabled = true; }
    if (ev.target.id === 'volume') { music.volume = +ev.target.value; $('#volume-number').textContent = `${music.volume}%`; if (native) Android.music('volume', music.volume); }
    if (ev.target.id === 'music-search') { musicQuery = ev.target.value; musicScroll = 0; filterMusic(); $('#music-tracks').scrollTop = 0; drawTracks(); }
  });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'ai-model') { cancelChat(true); chat.model = ev.target.value; state.ollamaModel = chat.model; save(); render(); }
    if (ev.target.id === 'reminders') { state.reminders = ev.target.checked; save(); if (state.reminders) { if (native) Android.requestNotifications(); else toast('Reminders are available in the Android app.'); } }
  });
  $('#dialog').addEventListener('cancel', ev => { ev.preventDefault(); closeDialog(); });
  document.addEventListener('keydown', ev => {
    if (page === 'fishing' && !modal && visible && ev.code === 'Space') { ev.preventDefault(); if (!ev.repeat) fishReel(); return; }
    if (page === 'quickdraw' && !modal && visible && ev.code === 'Space') { ev.preventDefault(); if (!ev.repeat) quickShot(); return; }
    if (page !== 'snake' || modal) return;
    const dirs = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
    if (dirs[ev.key]) { ev.preventDefault(); snake.steer(...dirs[ev.key]); }
    if (ev.code === 'Space') { ev.preventDefault(); if (running) { running = false; render(); save(); } else $('[data-action="snake-start"]')?.click(); }
  });
  window.GameFunLifecycle = active => {
    if (!active) { PdfReader.pause(); advance(); visible = false; running = false; cancelRounds(); if (page === 'chat') { cancelChat(); chat.error = 'Request cancelled while the app was away.'; } save(); }
    else { advance(false); visible = true; refreshMusic(); render(); if(page==='launcher') ShadowTools.refresh(); if (modal === 'feed') feedDialog(); save(); }
  };
  window.GameFunBack = () => { if (modal) { closeDialog(); return true; } if (state.afk) { toast('End AFK session before switching screens.'); return true; } if (page === 'reader' && PdfReader.back()) return true;
    if (page==='launcher' && ShadowTools.back()) return true;
    if (['budget','launcher','calculator'].includes(page)) { go('utilities');return true; } if (page !== 'pet') { go(['snake', 'guess', 'rps', 'afk', 'casino', 'quickdraw', 'fishing', 'cylinder', 'coin', 'word', 'tarot'].includes(page) ? 'arcade' : 'pet'); return true; } save(); return false; };
  window.NativeMessage = text => { toast(text); refreshMusic(); if (page === 'music') render(); };
  document.addEventListener('visibilitychange', () => window.GameFunLifecycle(!document.hidden));
  window.addEventListener('pagehide', () => window.GameFunLifecycle(false));
  setInterval(() => {
    if (!visible) return;
    const wasDead = state.dead, wasAfk = state.afk, hunger = state.hunger, result = advance();
    if (wasDead !== state.dead || wasAfk !== state.afk || hunger !== state.hunger) render();
    if (result.taxed) { toast('Tax time. Your pantry and tasks are safe.'); if (page === 'shop') render(); }
    updateLabels();
    if (Date.now() - lastSave >= 5000) save();
  }, 500);
  setInterval(() => {
    if (!visible || !['music','pet'].includes(page) || !native) return;
    const before = [music.playing, music.index, music.revision, music.scanning, music.notice, music.error].join('|'); refreshMusic();
    if (page === 'pet') { updateHomeSong(); return; }
    if (before !== [music.playing, music.index, music.revision, music.scanning, music.notice, music.error].join('|')) musicNeedsRender = true;
    Android.musicTime?.();
    if (musicNeedsRender && !scrubbing && !['volume', 'music-search'].includes(document.activeElement?.id)) { render(); musicNeedsRender = false; }
  }, 1000);
  function animate(time) {
    if (visible && page === 'quickdraw' && !modal) {
      const phase = quickDraw.phase;
      quickDraw.tick(time);
      if (phase !== quickDraw.phase) { E.finishQuickDraw(state,quickDraw); render(); if (quickDraw.phase === 'over') save(); }
    }
    if (visible && page === 'fishing' && !modal) { const phase = fishing.phase; fishing.tick(time); if (phase !== fishing.phase) { render(); if (fishing.phase === 'over') save(); } }
    if (visible && page === 'snake' && running && time - lastStep > Math.max(95, 210 - snake.score * 4)) {
      lastStep = time;
      E.addPoints(state, snake.step()); state.best = Math.max(state.best, snake.score);
      $('#snake-score').textContent = snake.score; drawSnake();
      if (snake.over) { running = false; render(); }
      updateLabels(); save();
    }
    requestAnimationFrame(animate);
  }
  refreshMusic(); render(); if (!state.tutorialDone) tutorial(); save(); requestAnimationFrame(animate);
})();
