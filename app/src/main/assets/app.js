'use strict';
(() => {
  const E = GameEngine, $ = s => document.querySelector(s);
  const native = typeof Android !== 'undefined';
  const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = () => { try { return native ? Android.loadState() : localStorage.getItem('gamefun-v1'); } catch { return ''; } };
  let state = E.load(read()), page = ['pet', 'arcade', 'tasks', 'music', 'shop', 'snake', 'guess', 'rps', 'afk', 'casino', 'quickdraw'].includes(state.page) ? state.page : 'pet';
  let visible = !document.hidden, snake = new E.Snake(state.snake), running = false, modal = '', lastSave = 0, lastStep = 0;
  let toastTimeout, casinoResult = '', music = { tracks: [], playing: false, index: 0, volume: 70, revision: -1 };
  let musicQuery = '', musicScroll = 0, filteredTracks = [];
  let musicNeedsRender = false;
  let musicShowHidden = false;
  const quickDraw = new E.QuickDraw();
  let tutorialStep = 0;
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
    return visible && !state.afk && !state.sleeping && (['shop', 'arcade', 'snake', 'guess', 'rps', 'casino', 'music', 'quickdraw'].includes(page) || ['feed', 'tutorial'].includes(modal));
  }
  function advance(freeze = frozen()) {
    const before = state.dead;
    const result = E.advance(state, Date.now(), freeze);
    if (!before && state.dead) { running = false; toast('Shadow needs a fresh start. Your items and tasks are safe.'); }
    return result;
  }
  function go(next) {
    if (state.afk && next !== 'afk') { toast('End AFK session before switching screens.'); return; }
    advance(); running = false; quickDraw.cancel(); page = next;
    if (next === 'guess' && !state.guess) E.startGuess(state);
    if (next === 'rps' && !state.rps) E.startRps(state);
    if (next === 'music') refreshMusic();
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
      <section class="pet-room ${state.sleeping ? 'sleeping' : ''} ${state.dead ? 'dead' : ''}"><div class="pet-meta"><h1>Shadow <span class="small">the cat</span></h1><span id="mood" class="tag">${mood()}</span></div><div class="pet-portrait">${catScene()}</div><p id="quote" class="quote">${quote()}</p></section>
      <dl class="status-grid${state.tasks.length ? ' has-task' : ''}">
        <div><dt>Clock time</dt><dd id="system-clock"></dd></div>
        <div><dt>Tax in</dt><dd id="tax-clock" class="accent"></dd></div>
        <div><dt>Hunger</dt><dd id="hunger-number">${state.hunger} / 150</dd><div class="meter" role="meter" aria-label="Hunger" aria-valuemin="0" aria-valuemax="150" aria-valuenow="${state.hunger}"><div id="hunger-meter" style="width:${state.hunger / 1.5}%"></div></div></div>
        <div><dt id="hunger-caption">${state.deadline ? 'Sleep grace left' : 'Next hunger'}</dt><dd id="hunger-clock"></dd></div>
        ${state.tasks.length ? `<div class="status-wide"><dt>Task</dt><dd class="task-preview">${escape(state.tasks[0].text)}</dd></div>` : ''}
      </dl>
      <section class="stock-strip" aria-label="Food inventory">${E.foods.map((f,i) => `<div><span>${i === 2 ? 'Fancy feast' : f.name} <b>×${state.stock[i]}</b></span><small id="food-ready-${i}"></small></div>`).join('')}</section>
      <nav class="home-menu" aria-label="Pet actions and main menu">
        ${state.dead ? '<button class="menu-button primary" data-action="revive" aria-label="Give Shadow a fresh start">↺<span>New life</span></button>' : `<button class="menu-button primary" data-action="feed" ${state.sleeping ? 'disabled' : ''} aria-label="Feed Shadow">${icon('food')}<span>Feed</span></button>`}
        <button class="menu-button" data-action="sleep" ${state.dead ? 'disabled' : ''} aria-label="${state.sleeping ? 'Wake up' : 'Sleep time'}">${icon('moon')}<span>${state.sleeping ? 'Wake' : 'Sleep'}</span></button>
        <button class="menu-button" data-page="shop" aria-label="Open food shop">${icon('bag')}<span>Shop</span></button>
        <button class="menu-button" data-page="arcade">${icon('game')}<span>Arcade</span></button>
        <button class="menu-button" data-page="tasks">${icon('check')}<span>Tasks</span></button>
        <button class="menu-button" data-page="music">${icon('music')}<span>Music</span></button>
      </nav>
    </section>`;
  }
  function heading(title, detail = '') { return `<div class="page-heading"><h1>${title}</h1>${detail ? `<span class="small">${detail}</span>` : ''}</div>`; }
  function arcade() {
    const games = [['snake','Snake','10 points / apple','↗'],['afk','AFK lounge','10 points / minute','z'],['guess','Guess the Number','3 tries · up to 20 points','?'],['rps','Rock Paper Scissors','First to 5 · win 50 points','✊'],['casino','Roulette','Match 3 · win 2× your bet','777'],['quickdraw','Quick Draw','Beat Shadow · win 10–100 points','⚡']];
    return `${heading('Arcade','6 games')}<div class="game-grid">${games.map(([id,title,detail,art]) => `<button class="game-card" data-page="${id}"><span class="game-art">${art}</span><span class="game-copy"><h2>${title}</h2><p>${detail}</p></span>${icon('arrow')}</button>`).join('')}</div><div class="note">Hunger pauses here unless AFK is on.<br><span id="tax-clock"></span> · Food survives tax.</div>`;
  }
  const back = () => '<button class="back" data-page="arcade">← Back to arcade</button>';
  function quickDrawPage() {
    const q = quickDraw, r = q.result, active = ['waiting', 'fire'].includes(q.phase);
    const signal = q.phase === 'fire' ? 'FIRE!' : q.phase === 'waiting' ? 'WAIT…' : r?.kind === 'win' ? `${r.ms} ms` : r?.kind === 'early' ? 'TOO EARLY' : r?.kind === 'slow' ? 'TOO SLOW' : 'READY?';
    const message = r ? r.kind === 'win' ? `You beat Shadow! +${r.reward} points.` : r.kind === 'early' ? 'You fired before the signal. No points.' : r.kind === 'slow' ? 'Shadow won this duel. No points.' : 'Round cancelled. Start a new duel when ready.' : 'Wait for FIRE!, then tap Draw before Shadow.';
    return `${back()}${heading('Quick Draw','Reaction duel')}<div class="quick-stats"><span>SHADOW <b>${q.limit ? `${q.limit} ms` : '350–3000 ms'}</b></span><span>BEST <b>${state.quickDrawBest ? `${state.quickDrawBest} ms` : '—'}</b></span></div><button class="quick-pad ${q.phase}" data-action="quick-shoot" aria-label="Draw" ${active ? '' : 'disabled'}><span class="quick-cat" aria-hidden="true">/\u005c_/\u005c<br>( •.• )</span><strong id="quick-signal">${signal}</strong><span>${q.phase === 'waiting' ? 'Don’t tap yet.' : q.phase === 'fire' ? 'Tap now!' : 'Shadow is ready for a duel.'}</span></button><p class="game-message" role="status">${message}</p><button class="btn primary" data-action="quick-start" ${active ? 'disabled' : ''}>${r ? 'Try another duel' : 'Start duel'}</button><div class="note">Win before Shadow: ≤1s +100 · ≤1.5s +50 · ≤2s +25 · slower +10.<br>Early taps lose. Leaving cancels the duel.</div>`;
  }
  function quickShot() {
    if (page !== 'quickdraw' || modal || !visible) return;
    advance();
    if (!quickDraw.shoot(state, performance.now())) return;
    render(); save();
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
  function musicPage() {
    const selected = music.tracks[music.index];
    const title = selected && !selected.hidden ? selected.title : 'Choose your music';
    return `${heading('Music',musicLibraryControls())}<div class="now-playing"><div class="record ${music.playing ? 'playing' : ''}">${icon('music')}</div><div class="music-title"><h2 id="music-title">${escape(title)}</h2><p id="music-sub" class="small">${music.playing ? 'Playing · current track loops' : 'Local music · background playback'}</p></div></div><div class="music-controls"><button data-music="previous" aria-label="Previous track">‹</button><button class="play" id="music-toggle" data-music="toggle" aria-label="Play or pause">${icon(music.playing ? 'pause' : 'play')}</button><button data-music="next" aria-label="Next track">›</button><button data-music="stop" aria-label="Stop playback">□</button></div><label class="volume">VOL <input id="volume" type="range" min="0" max="100" value="${music.volume}" aria-label="Music volume"><span id="volume-number">${music.volume}%</span></label><div class="scan-actions"><button class="btn compact primary" data-action="scan-music" aria-label="Scan device for MP3s" ${music.scanning ? 'disabled' : ''}>${music.scanning ? 'Scanning…' : 'Scan device'}</button><button class="btn compact" data-action="pick-folder" aria-label="Scan a folder" ${music.scanning ? 'disabled' : ''}>Folder</button><button class="btn compact" data-action="pick-music" aria-label="Add music files" ${music.scanning ? 'disabled' : ''}>＋ Files</button></div><input id="music-search" type="search" placeholder="Search every track…" value="${escape(musicQuery)}" aria-label="Search all music tracks" autocomplete="off"><p id="music-found" class="small"></p><div id="music-tracks" role="list" tabindex="0" aria-label="Music library"><div id="track-spacer"></div></div><div class="note music-note" id="music-note" role="status">${escape(music.error || music.notice || (native ? 'Device scan finds shared MP3s. Use Folder for missing files and subfolders.' : 'Music scanning and playback are available in the Android app.'))}</div>`;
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
    filterMusic();
    const list = $('#music-tracks');
    $('#track-spacer').style.height = `${filteredTracks.length * 56}px`;
    list.scrollTop = musicScroll;
    list.addEventListener('scroll', () => { musicScroll = list.scrollTop; drawTracks(); });
    drawTracks();
  }
  function render() {
    if (state.afk) page = 'afk';
    const pages = { pet, arcade, snake: snakePage, guess: guessPage, rps: rpsPage, afk: afkPage, casino: casinoPage, quickdraw: quickDrawPage, tasks: tasksPage, shop: shopPage, music: musicPage };
    $('.shell').dataset.page = page;
    $('#main').className = `screen screen-${page}`;
    $('#main').innerHTML = pages[page]();
    const nav = ['snake', 'guess', 'rps', 'afk', 'casino'].includes(page) ? 'arcade' : page === 'shop' ? 'pet' : page;
    document.querySelectorAll('.bottom-nav button').forEach(b => { b.disabled = state.afk; b.classList.toggle('active', b.dataset.page === nav); if (b.dataset.page === nav) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (page === 'afk') { const leave = $('[data-page="arcade"].back'); if (leave) { leave.disabled = state.afk; leave.textContent = state.afk ? 'End session to return to arcade' : '← Back to arcade'; } }
    if (page === 'snake') { drawSnake(); setupSwipe(); }
    if (page === 'music') setupMusic();
    updateLabels();
  }
  function updateLabels() {
    $('#balance').textContent = count(state.points);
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
      $('#quote').textContent = quote(); $('#mood').textContent = mood();
      $('#system-clock').textContent = clockTime();
      $('#shadow-terminal').textContent = catFrame();
      $('#shadow-terminal').setAttribute('aria-label', `Shadow the cat, ${mood()}`);
      $('#hunger-number').textContent = `${state.hunger} / 150`;
      $('#hunger-meter').style.width = `${state.hunger / 1.5}%`;
      $('.meter').setAttribute('aria-valuenow', state.hunger);
      $('#hunger-meter').style.background = state.hunger >= 100 ? 'var(--orange)' : 'var(--lime)';
      $('#hunger-clock').textContent = state.dead ? '—' : format((state.deadline || state.nextHunger) - Date.now());
      $('#hunger-caption').textContent = state.deadline ? 'Sleep grace left' : 'Next hunger';
      state.ready.forEach((at,i) => { $(`#food-ready-${i}`).textContent = at > Date.now() ? format(at-Date.now()) : 'Ready'; });
    }
  }
  function dialog(title, content, name) {
    quickDraw.cancel();
    advance(); modal = name;
    $('#dialog-content').innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button data-action="close" aria-label="Close dialog">×</button></div>${content}`;
    if (!$('#dialog').open) $('#dialog').showModal();
  }
  function closeDialog() { advance(); if (modal === 'tutorial') state.tutorialDone = true; modal = ''; $('#dialog').close(); if (page === 'quickdraw') render(); save(); }
  function feedDialog() {
    if (state.dead || state.sleeping) { toast('Wake Shadow up first.'); return; }
    dialog('A little something tasty.', `<p>Hunger: ${state.hunger} / 150${state.hunger === 0 ? ' · Shadow is full right now.' : ''}</p>${foodRows()}<button class="btn full" data-action="shop-from-feed">${icon('bag')} Visit the pantry</button>`, 'feed');
  }
  function about() {
    dialog('About Shadow the Cat', `<p>Shadow the Cat <strong class="accent">4.0.2</strong><br>Previously GameFun. Inspired by Shadow the Cat Termigotchi.</p><button class="btn full" data-action="tutorial">${icon('play')} Replay tutorial</button><div class="about-divider"></div><label class="switch-row"><span>Care reminders<br><small class="muted">An occasional nudge to check Shadow’s bowl</small></span><span class="reminder-control"><span class="reminder-arrow" aria-hidden="true">→</span><input id="reminders" type="checkbox" aria-label="Care reminders" ${state.reminders ? 'checked' : ''}></span></label><p>Progress saves automatically on this device. Hunger, food cooldowns, tax and AFK sessions continue while you’re away. Active games pause when you leave; a Quick Draw duel is cancelled.</p><p>Shadow gets 50 hungrier each hour. At 150 hunger while awake, Shadow passes away. Ordinary sleep/wake keeps your hunger timer and food bonuses. Sleep gives a 24-hour grace period after hunger reaches 150; waking from that grace gives one feeding hour. A fresh start keeps your food, tasks and records.</p><p>Every 2 hours, your points reset to zero — just like the original. Spend them in the pantry before tax time!</p><p>Hunger pauses in visible arcade, shop, feeding and music screens unless AFK is on. It resumes in the background. Reminders are approximate and Android may delay them. Force-stopping the app also stops reminders and music until you open it again.</p><p>Your data stays on your device. No account. No ads. No network access. Uninstalling removes your saved progress.</p>`, 'about');
  }
  function tutorial() {
    const steps = [
      ['Meet Shadow', 'Your little terminal companion', 'Home shows Shadow’s mood, hunger, food, and your next task. Use the six menu buttons to care for Shadow or explore.', 'Your progress saves automatically. You can skip this guide and replay it from App info and settings.'],
      ['Care and the clock', 'Feed before hunger reaches 150', 'Hunger rises by 50 each hour. Feed with food from your pantry; earn points in the arcade to buy more. The Home clock shows your device’s local time.', 'Tax resets points every 2 hours. Ordinary sleep preserves the hunger timer. At 150 hunger, sleep gives 24 hours of grace; wake up in time and feed.'],
      ['A pocket arcade', 'Six ways to play', 'Try Snake, Guess the Number, Rock Paper Scissors, Roulette, or Quick Draw. In Quick Draw, wait for FIRE!, then tap Draw. Tapping early loses.', 'Visible arcade screens pause hunger. AFK is the exception: it earns 10 points per minute while hunger continues. Press End AFK session to leave AFK.'],
      ['Make yourself at home', 'Tasks, music, and a little nudge', 'Add tasks to keep your next goal on Home. In Music, scan your device, choose a folder, or add files. Hide tracks to remove them from the player without deleting them.', 'Open App info and settings for Care reminders. The arrow points to the switch. Android asks for notification permission when needed. Background time still counts, so check Shadow’s bowl.']
    ];
    const [title, subtitle, body, tip] = steps[tutorialStep];
    dialog(title, `<div class="tutorial-progress" aria-label="Step ${tutorialStep + 1} of ${steps.length}">${steps.map((_, i) => `<span class="${i <= tutorialStep ? 'active' : ''}"></span>`).join('')}</div><div class="tutorial-mark" aria-hidden="true">${icon(['paw', 'food', 'game', 'music'][tutorialStep])}</div><h3 class="tutorial-subtitle">${subtitle}</h3><p>${body}</p><p class="note">${tip}</p><div class="tutorial-actions"><button class="btn" data-action="tutorial-back" ${tutorialStep === 0 ? 'disabled' : ''}>Back</button><button class="btn primary" data-action="tutorial-next">${tutorialStep === steps.length - 1 ? 'Meet Shadow' : 'Next'}</button></div><button class="tutorial-skip" data-action="close">Skip tutorial</button>`, 'tutorial');
  }
  function drawSnake() {
    const canvas = $('#snake-board'); if (!canvas) return;
    const ctx = canvas.getContext('2d'), tile = 32;
    ctx.fillStyle = '#161c23'; ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#252c34';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { ctx.beginPath(); ctx.arc(x * tile + 16, y * tile + 16, 1.5, 0, Math.PI * 2); ctx.fill(); }
    snake.body.forEach((p, i) => { ctx.fillStyle = i ? '#99bb6c' : '#d3f988'; ctx.beginPath(); ctx.roundRect(p.x * tile + 2, p.y * tile + 2, 28, 28, i ? 7 : 9); ctx.fill(); });
    const head = snake.body[0]; ctx.fillStyle = '#263321';
    if (snake.dir.x) { const x = head.x * tile + (snake.dir.x > 0 ? 23 : 9); ctx.fillRect(x, head.y * tile + 8, 4, 4); ctx.fillRect(x, head.y * tile + 21, 4, 4); }
    else { const y = head.y * tile + (snake.dir.y > 0 ? 23 : 9); ctx.fillRect(head.x * tile + 8, y, 4, 4); ctx.fillRect(head.x * tile + 21, y, 4, 4); }
    if (snake.apple) { ctx.fillStyle = '#ffac85'; ctx.beginPath(); ctx.arc(snake.apple.x * tile + 16, snake.apple.y * tile + 17, 10, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#d3f988'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(snake.apple.x * tile + 16, snake.apple.y * tile + 9); ctx.lineTo(snake.apple.x * tile + 20, snake.apple.y * tile + 5); ctx.stroke(); }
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
    if (ev.button !== 0 || !ev.isPrimary || !ev.target.closest('[data-action="quick-shoot"]')) return;
    ev.preventDefault(); quickShot();
  });
  document.addEventListener('click', ev => {
    const el = ev.target.closest('button, a'); if (!el) return;
    advance();
    if (el.dataset.page) { go(el.dataset.page); return; }
    if (el.classList.contains('brand')) { ev.preventDefault(); go('pet'); return; }
    if (el.dataset.dir) { const [x, y] = el.dataset.dir.split(',').map(Number); snake.steer(x, y); return; }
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
      case 'feed': feedDialog(); break;
      case 'close': closeDialog(); break;
      case 'about': about(); break;
      case 'tutorial': tutorialStep = 0; tutorial(); break;
      case 'tutorial-back': tutorialStep = Math.max(0, tutorialStep - 1); tutorial(); break;
      case 'tutorial-next': if (tutorialStep === 3) closeDialog(); else { tutorialStep++; tutorial(); } break;
      case 'quick-start': quickDraw.start(performance.now()); render(); break;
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
    if (ev.target.id !== 'task-form') return;
    ev.preventDefault(); advance(); const input = $('#task-input'), text = input.value.trim();
    if (!text) return;
    if (state.tasks.length >= 10) { toast('10 little things is plenty. Finish one first.'); return; }
    state.tasks.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, text: text.slice(0, 120) });
    render(); save(); $('#task-input').focus();
  });
  document.addEventListener('input', ev => {
    if (ev.target.id === 'volume') { music.volume = +ev.target.value; $('#volume-number').textContent = `${music.volume}%`; if (native) Android.music('volume', music.volume); }
    if (ev.target.id === 'music-search') { musicQuery = ev.target.value; musicScroll = 0; filterMusic(); $('#music-tracks').scrollTop = 0; drawTracks(); }
  });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'reminders') { state.reminders = ev.target.checked; save(); if (state.reminders) { if (native) Android.requestNotifications(); else toast('Reminders are available in the Android app.'); } }
  });
  $('#dialog').addEventListener('cancel', ev => { ev.preventDefault(); closeDialog(); });
  document.addEventListener('keydown', ev => {
    if (page === 'quickdraw' && !modal && visible && ev.code === 'Space') { ev.preventDefault(); if (!ev.repeat) quickShot(); return; }
    if (page !== 'snake' || modal) return;
    const dirs = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
    if (dirs[ev.key]) { ev.preventDefault(); snake.steer(...dirs[ev.key]); }
    if (ev.code === 'Space') { ev.preventDefault(); if (running) { running = false; render(); save(); } else $('[data-action="snake-start"]')?.click(); }
  });
  window.GameFunLifecycle = active => {
    if (!active) { advance(); visible = false; running = false; quickDraw.cancel(); save(); }
    else { advance(false); visible = true; refreshMusic(); render(); if (modal === 'feed') feedDialog(); save(); }
  };
  window.GameFunBack = () => { if (modal) { closeDialog(); return true; } if (state.afk) { toast('End AFK session before switching screens.'); return true; } if (page !== 'pet') { go(['snake', 'guess', 'rps', 'afk', 'casino', 'quickdraw'].includes(page) ? 'arcade' : 'pet'); return true; } save(); return false; };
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
    if (!visible || page !== 'music' || !native) return;
    const before = [music.playing, music.index, music.revision, music.scanning, music.notice, music.error].join('|'); refreshMusic();
    if (before !== [music.playing, music.index, music.revision, music.scanning, music.notice, music.error].join('|')) musicNeedsRender = true;
    if (musicNeedsRender && !['volume', 'music-search'].includes(document.activeElement?.id)) { render(); musicNeedsRender = false; }
  }, 1000);
  function animate(time) {
    if (visible && page === 'quickdraw' && !modal) {
      const phase = quickDraw.phase;
      quickDraw.tick(time);
      if (phase !== quickDraw.phase) { render(); if (quickDraw.phase === 'over') save(); }
    }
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
