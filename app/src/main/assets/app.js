'use strict';
(() => {
  const E = GameEngine, $ = s => document.querySelector(s);
  const native = typeof Android !== 'undefined';
  const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = () => { try { return native ? Android.loadState() : localStorage.getItem('gamefun-v1'); } catch { return ''; } };
  let state = E.load(read()), page = ['pet', 'arcade', 'tasks', 'music', 'shop', 'snake', 'guess', 'rps', 'afk', 'casino'].includes(state.page) ? state.page : 'pet';
  let visible = !document.hidden, snake = new E.Snake(state.snake), running = false, modal = '', lastSave = 0, lastStep = 0;
  let toastTimeout, casinoResult = '', music = { tracks: [], playing: false, index: 0, volume: 70, revision: -1 };
  let musicQuery = '', musicScroll = 0, filteredTracks = [];
  let musicNeedsRender = false;
  E.advance(state);
  const format = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${String(s % 60).padStart(2, '0')}`;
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
    return visible && !state.afk && !state.sleeping && (['shop', 'arcade', 'snake', 'guess', 'rps', 'casino', 'music'].includes(page) || modal === 'feed');
  }
  function advance(freeze = frozen()) {
    const before = state.dead;
    const result = E.advance(state, Date.now(), freeze);
    if (!before && state.dead) { running = false; toast('Shadow needs a fresh start. Your items and tasks are safe.'); }
    return result;
  }
  function go(next) {
    advance(); running = false; page = next;
    if (next === 'guess' && !state.guess) E.startGuess(state);
    if (next === 'rps' && !state.rps) E.startRps(state);
    if (next === 'music') refreshMusic();
    render(); save(); window.scrollTo(0, 0);
  }
  function catScene() {
    return `<svg class="cat-scene" viewBox="0 0 360 240" aria-label="Shadow, a little black cat in a lavender room" role="img">
      <circle cx="180" cy="114" r="87" fill="#dacff6"/><circle cx="270" cy="66" r="22" fill="#f3eec9"/>
      <path d="M36 183h288" stroke="#a99bc9" stroke-width="1"/><ellipse cx="183" cy="188" rx="71" ry="10" fill="#a695c5" opacity=".45"/>
      <path d="M49 178v-54m0 26c-17 0-22-9-17-24 16 0 21 9 17 24m1 15c17-2 24-13 19-24-17 1-24 11-19 24" fill="#7a8891"/>
      <path d="M32 170h37l-7 24H39Z" fill="#ebe3f2"/>
      <rect x="285" y="111" width="5" height="71" rx="2" fill="#9888b8"/><path d="M265 112h45l-8-28h-29Z" fill="#ece5f3"/>
      <path class="cat-tail" d="M213 176c37 16 50-11 37-23-8-8-16 3-6 9 8 11-14 14-25 5" fill="#292b37"/>
      <g class="cat-body"><path d="M142 135c-10 19-13 41-8 47 4 7 88 7 93 0 4-7-1-30-12-47Z" fill="#30313e"/>
      <path d="M132 101 128 53q2-6 7-2l29 26q17-4 33 0l28-26q6-4 6 3l-4 49c15 47-108 49-95-2" fill="#292b37"/>
      <path d="m137 65 16 15-15 9Zm84 0-16 15 15 9Z" fill="#797087"/>
      <g class="cat-eyes"><path d="M146 105q12-11 23 0-11 15-23 0Zm46 0q12-11 23 0-11 15-23 0Z" fill="${state.hunger >= 100 ? '#ffbb85' : '#d3f988'}"/><path d="M158 100v10m45-10v10" stroke="#292b37" stroke-width="4"/></g>
      <path d="m177 120 8 0-4 5Z" fill="#c6b6f4"/><path d="M181 125q-6 7-11 1m11-1q6 7 11 1" stroke="#a098b3" stroke-width="1.5"/>
      <path d="m140 119-18-4m19 10-18 3m98-9 18-4m-19 10 18 3" stroke="#77738a" stroke-width="1.5"/>
      <path d="M156 164v19m48-19v19" stroke="#222430" stroke-width="2"/><ellipse cx="148" cy="183" rx="15" ry="6" fill="#292b37"/><ellipse cx="213" cy="183" rx="15" ry="6" fill="#292b37"/>
      <path d="M175 151q6 6 12 0" stroke="#515062" stroke-width="2"/></g>
      ${state.sleeping ? '<text x="240" y="92" fill="#6c5c8b" font-size="21" font-weight="700">z Z</text>' : ''}
      <ellipse cx="104" cy="189" rx="18" ry="4" fill="#bda2bd"/><path d="M87 183h34q-2 12-17 12t-17-12" fill="#f4dbba"/>
    </svg>`;
  }
  function mood() { return state.dead ? 'Resting forever' : state.sleeping ? 'Dreaming' : state.hunger >= 100 ? 'Very hungry' : state.hunger > 20 ? 'Peckish' : 'Feeling good'; }
  function quote() {
    if (state.dead) return 'A little life, a lot of love. Shall we try again?';
    if (state.sleeping) return 'Zzz… dreaming of an extremely large tuna.';
    const quotes = state.hunger >= 100 ? ['My bowl is still empty, owner…', 'Please… just a little food?'] : state.hunger > 20 ? ['Perhaps one small snack?', 'My bowl is looking suspiciously empty.'] : ['Productivity is temporary. Cat is forever.', 'Do your tasks. I’ll be right here.', 'I believe in you, owner.', 'Life is pretty good with you.'];
    return quotes[Math.floor(Date.now() / 12000) % quotes.length];
  }
  function pet() {
    const hour = new Date().getHours(), greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return `<p class="eyebrow">YOUR LITTLE EVERYDAY COMPANION</p><div class="page-heading"><h1>${greeting}<span> ☀</span></h1><button class="icon-button" data-page="shop" aria-label="Open food shop">${icon('bag')}</button></div>
      <section class="pet-room ${state.sleeping ? 'sleeping' : ''} ${state.dead ? 'dead' : ''}"><div class="room-top"><span>${icon('paw')} SHADOW’S LITTLE WORLD</span><span>HOME, SWEET HOME</span></div>${catScene()}<div class="quote" id="quote">${quote()}</div></section>
      <div class="pet-meta"><h2>Shadow <span class="mood" id="mood">${mood()}</span></h2><span class="small">Your purr-sonal cheerleader</span></div>
      <div class="hunger-card"><div class="hunger-label"><span>${icon('food')} Food bowl</span><b id="hunger-number">${150 - state.hunger} / 150 full</b></div><div class="meter"><div id="hunger-meter" style="width:${(150 - state.hunger) / 1.5}%"></div></div><div class="hunger-footer"><span id="hunger-hint">${state.hunger >= 100 ? 'A snack would help. A lot.' : 'A little care goes a long way.'}</span><span id="hunger-clock"></span></div></div>
      ${state.dead ? '<button class="btn primary full" data-action="revive">Give Shadow a fresh start ♡</button>' : `<div class="actions"><button class="btn primary" data-action="feed" ${state.sleeping ? 'disabled' : ''}>${icon('food')} Feed Shadow</button><button class="btn" data-action="sleep">${icon('moon')} ${state.sleeping ? 'Wake up' : 'Sleep time'}</button></div>`}
      <div class="section-head"><h2>A little play, a little progress</h2><button data-page="arcade">Let’s go ${icon('arrow')}</button></div>
      <button class="quick-card" data-page="tasks"><span class="square">${icon('check')}</span><div class="copy"><b>${state.tasks.length ? `${state.tasks.length} little thing${state.tasks.length === 1 ? '' : 's'} to do` : 'Small steps. Big things.'}</b><p>${state.tasks.length ? 'Shadow is rooting for you. You’ve got this.' : 'Make room for what matters. Add your first task.'}</p></div>${icon('arrow')}</button>
      <button class="quick-card" data-page="afk"><span class="square green">✦</span><div class="copy"><b>${state.afk ? 'AFK rewards are on' : 'Taking a little break?'}</b><p>Earn 10 points a minute with AFK mode.</p></div>${icon('arrow')}</button>`;
  }
  function arcade() {
    return `<p class="eyebrow">TAKE A WELL-EARNED BREAK</p><div class="page-heading"><div><h1>Little games.<br><span>Big cat energy.</span></h1><p class="sub">Play a little. Fill Shadow’s bowl.</p></div></div>
      <div class="game-grid">
      <button class="game-card lime" data-page="snake"><span class="number">01 / CLASSIC</span><div class="game-art"><div class="pixel-snake"></div></div><h2>Snake</h2><p>10 points / apple</p><span class="round-arrow">${icon('arrow')}</span></button>
      <button class="game-card peach" data-page="afk"><span class="number">02 / SLOW DOWN</span><div class="game-art">z<span style="font-size:30px">z</span></div><h2>AFK lounge</h2><p>10 points / minute</p><span class="round-arrow">${icon('arrow')}</span></button>
      <button class="game-card lilac" data-page="guess"><span class="number">03 / A LITTLE HUNCH</span><div class="game-art">1…5</div><h2>Guess the Number</h2><p>3 tries. Up to 20 points.</p><span class="round-arrow">${icon('arrow')}</span></button>
      <button class="game-card blue" data-page="rps"><span class="number">04 / YOU VS SHADOW</span><div class="game-art">✊ ✌</div><h2>Rock Paper Scissors</h2><p>First to 5. Win 50 points.</p><span class="round-arrow">${icon('arrow')}</span></button>
      <button class="game-card wide" data-page="casino"><span class="number">05 / FEELING LUCKY</span><div class="game-art" style="font-size:36px">7 7 7</div><h2>Lucky slots</h2><p>Just points. Just for fun.</p><span class="round-arrow">${icon('arrow')}</span></button></div>
      <div class="note"><strong>Shadow’s house rules</strong><br>Hunger pauses in the arcade while this screen is open, unless AFK is on. Every 2 hours, tax resets your points to zero. Food, tasks and records stay safe.<br><span id="tax-clock"></span></div>`;
  }
  const back = () => '<button class="back" data-page="arcade">← Back to arcade</button>';
  function snakePage() {
    return `${back()}<div class="page-heading"><div><p class="eyebrow">SHADOW’S APPLE HUNT</p><h1>Snake<span>.</span></h1></div><span class="tag">10 / apple</span></div>
      <div class="game-toolbar"><span class="small">APPLES <b class="accent" id="snake-score">${snake.score}</b> <span style="margin-left:12px">BEST <b>${state.best}</b></span></span><button class="btn compact" data-action="snake-pause">${icon('pause')} Pause</button></div>
      <div class="board-wrap"><canvas id="snake-board" width="512" height="512" role="img" aria-label="Snake game board. Use swipe gestures, arrow keys, or the direction buttons below."></canvas><div class="board-overlay" id="snake-overlay"><h2>${snake.over ? 'Nice little run.' : snake.score ? 'Ready to resume?' : 'Follow the apples.'}</h2><p class="small">${snake.over ? `${snake.score} apples · ${snake.score * 10} points earned` : 'Swipe or use the controls below.'}</p><button class="btn primary" data-action="snake-start">${icon('play')}${snake.over ? 'Play again' : 'Let’s play'}</button></div></div>
      <div class="dpad" aria-label="Snake direction controls"><button data-dir="0,-1" aria-label="Up">↑</button><button data-dir="-1,0" aria-label="Left">←</button><button data-dir="0,1" aria-label="Down">↓</button><button data-dir="1,0" aria-label="Right">→</button></div>
      <p class="small" style="text-align:center">Avoid the walls and your tail. Apples bank points instantly.<br>Leaving the app pauses your game.</p>`;
  }
  function guessPage() {
    if (!state.guess) E.startGuess(state);
    const g = state.guess, won = g.attempts.includes(g.secret), over = won || g.attempts.length === 3, last = g.attempts.at(-1);
    const message = won ? `You found it! +${[20, 10, 5][g.attempts.length - 1]} points.` : over ? `Shadow’s number was ${g.secret}. Another little try?` : last ? `${last < g.secret ? 'Too low' : 'Too high'}! ${3 - g.attempts.length} ${g.attempts.length === 2 ? 'try' : 'tries'} left.` : 'Shadow picked a number from 1 to 5.';
    return `${back()}<p class="eyebrow">TRUST YOUR LITTLE HUNCH</p><div class="page-heading"><h1>Guess the<br>Number<span>.</span></h1><span class="tag">Up to 20 points</span></div><div class="guess-orb">${over ? g.secret : '?'}</div><h2 class="game-message" role="status">${message}</h2><p class="small" style="text-align:center">${g.attempts.length} / 3 guesses used</p><div class="number-choices">${[1,2,3,4,5].map(n => `<button data-guess="${n}" class="${g.attempts.includes(n) ? 'used' : ''}" ${over || g.attempts.includes(n) ? 'disabled' : ''} aria-label="Guess ${n}">${n}</button>`).join('')}</div><button class="btn full ${over ? 'primary' : ''}" data-action="guess-reset">${over ? 'Play again' : 'New number'}</button><div class="note">Three guesses, one secret number. Win on your first guess for <strong>20 points</strong>, second for <strong>10</strong>, or third for <strong>5</strong>. Shadow gives a higher/lower hint after each miss. Your round saves when you leave.</div>`;
  }
  function rpsPage() {
    if (!state.rps) E.startRps(state);
    const r = state.rps, over = r.playerScore === 5 || r.shadowScore === 5;
    const symbols = ['', '✌️', '✋', '✊'], names = ['', 'Scissors', 'Paper', 'Rock'];
    const message = over ? r.playerScore === 5 ? 'You won the match! +50 points.' : 'Shadow takes the match. A rematch?' : r.last ? r.last.result === 1 ? 'You win this round!' : r.last.result === -1 ? 'Shadow wins this round.' : 'A draw. Great minds think alike.' : 'Your move. Shadow is ready.';
    return `${back()}<p class="eyebrow">A FRIENDLY LITTLE RIVALRY</p><div class="page-heading"><h1>Rock Paper<br>Scissors<span>.</span></h1><span class="tag">Win 50 points</span></div><div class="rps-score"><div><span>YOU</span><b id="rps-player">${r.playerScore}</b></div><small>FIRST TO 5</small><div><span>SHADOW</span><b id="rps-shadow">${r.shadowScore}</b></div></div><div class="rps-hands"><div><b>${r.last ? symbols[r.last.player] : '✦'}</b><span>${r.last ? names[r.last.player] : 'Your choice'}</span></div><small>vs</small><div><b>${r.last ? symbols[r.last.shadow] : '🐈'}</b><span>${r.last ? names[r.last.shadow] : 'Shadow’s choice'}</span></div></div><h2 class="game-message" role="status">${message}</h2><div class="rps-choices">${[3,2,1].map(n => `<button data-rps="${n}" ${over ? 'disabled' : ''} aria-label="Choose ${names[n]}"><b>${symbols[n]}</b><span>${names[n]}</span></button>`).join('')}</div><button class="btn full ${over ? 'primary' : ''}" data-action="rps-reset">${over ? 'Play a rematch' : 'Start a new match'}</button><div class="note">First to five round wins takes the match. Draws do not change the score. Win the match for <strong>50 points</strong>; individual rounds and unfinished matches pay nothing. Your match saves when you leave.</div>`;
  }
  function afkPage() {
    return `${back()}<p class="eyebrow">SLOW DOWN. YOU’VE EARNED IT.</p><div class="page-heading"><h1>The AFK lounge<span>.</span></h1><span class="tag">${state.afk ? 'Earning' : 'Off'}</span></div><p class="sub">Some things get better when you take a break.</p><div class="timer-orbit"><span>NEXT 10 POINTS IN</span><b id="afk-clock">${state.afk ? format(E.MINUTE - (Date.now() - state.afkAt)) : '1:00'}</b><span>${state.afk ? 'Go do your thing. We’ll keep count.' : 'Start a session to earn points.'}</span></div><button class="btn primary full" data-action="afk-toggle" ${state.dead ? 'disabled' : ''}>${icon(state.afk ? 'pause' : 'play')} ${state.afk ? 'End AFK session' : 'Start AFK session'}</button>
      <div class="stat-row"><div class="stat"><span>YOUR POINTS</span><b id="afk-points">${count(state.points)}</b></div><div class="stat"><span>REWARD RATE</span><b>10 <small style="font-size:12px">/ min</small></b></div></div><div class="note"><strong>Works while you’re away.</strong><br>Rewards and hunger continue when the app is closed, calculated from saved time. Tax clears points every 2 hours. AFK stops if Shadow passes away. Remember to check the bowl.<br><span id="tax-clock"></span></div>`;
  }
  function casinoPage() {
    return `${back()}<p class="eyebrow">A LITTLE LUCK GOES A LONG WAY</p><div class="page-heading"><h1>Lucky slots<span>.</span></h1><span class="tag">Points only</span></div><p class="sub">Three of a kind. One very happy cat.</p><div class="slots"><div class="slot" id="slot0">?</div><div class="slot" id="slot1">?</div><div class="slot" id="slot2">?</div></div><label class="small" for="bet">YOUR BET · WHOLE POINTS</label><div class="form-row"><input id="bet" type="number" inputmode="numeric" min="1" max="${state.points}" step="1" value="10" aria-label="Bet in points"><button class="btn primary" data-action="spin">Spin ✦</button></div><p class="small" id="casino-result" role="status">${escape(casinoResult || 'Feeling lucky?')}</p><div class="note"><strong>The original jackpot.</strong><br>Three matching numbers double your entire balance (1 in 9 chance). Otherwise, you lose your bet. Your points reset at tax time. No real money, purchases or prizes.<br><span id="tax-clock"></span></div>`;
  }
  function tasksPage() {
    return `<p class="eyebrow">ONE LITTLE THING AT A TIME</p><div class="page-heading"><div><h1>You’ve got this<span>.</span></h1><p class="sub">Shadow believes in you. So do we.</p></div><span class="tag">${state.tasks.length} / 10</span></div><form id="task-form" class="form-row"><input id="task-input" type="text" maxlength="120" placeholder="What’s on your mind?" aria-label="New task" autocomplete="off" required><button class="btn primary" type="submit" aria-label="Add task">＋ Add</button></form>
      ${state.tasks.length ? state.tasks.map(t => `<div class="task"><button class="task-check" data-complete="${escape(t.id)}" aria-label="Complete ${escape(t.text)}">✓</button><p>${escape(t.text)}</p><button class="delete" data-delete="${escape(t.id)}" aria-label="Delete ${escape(t.text)}">×</button></div>`).join('') : `<div class="empty"><div class="empty-icon">${icon('check')}</div><h2>A little breathing room.</h2><p>Add up to 10 tasks, then take them one at a time.<br>A small step is still a step.</p></div>`}<div class="note"><strong>${state.completed} task${state.completed === 1 ? '' : 's'} completed.</strong> Every little win counts. Tasks save automatically on this device.</div>`;
  }
  function foodRows(shop = false) {
    return E.foods.map((f, i) => `<div class="food-row"><span class="food-emoji">${['🥣', '🐟', '🍱'][i]}</span><div class="food-copy"><h3>${f.name} <span class="muted">×${state.stock[i]}</span></h3><p>−${f.power} hunger${f.bonus ? ` · +${f.bonus / E.HOUR}h to next hunger` : ' · Everyday goodness'}</p><b>${shop ? `${f.price} points` : state.ready[i] > Date.now() ? `Ready in ${format(state.ready[i] - Date.now())}` : i ? `${f.cooldown / E.HOUR}h cooldown after use` : 'Always ready'}</b></div><button class="btn compact ${shop ? '' : 'primary'}" data-${shop ? 'buy' : 'feed'}="${i}" ${shop ? state.points < f.price ? 'disabled' : '' : state.stock[i] < 1 || state.ready[i] > Date.now() || state.hunger === 0 || state.sleeping || state.dead ? 'disabled' : ''}>${shop ? 'Buy +' : 'Feed'}</button></div>`).join('');
  }
  function shopPage() {
    return `<button class="back" data-page="pet">← Back to Shadow</button><p class="eyebrow">GOOD FOOD. HAPPY CAT.</p><div class="page-heading"><h1>The pantry<span>.</span></h1>${icon('bag')}</div><div class="shop-intro"><h2>Something for every meow.</h2><p>Spend your arcade points on a little love.</p></div>${foodRows(true)}<div class="note">Bought food goes into your pantry. Feed it to Shadow from the home screen. Tuna and Fancy feast add time to the next hunger increase and have separate cooldowns. Inventory survives tax and a pet reset.</div>`;
  }
  function refreshMusic() {
    if (!native) return;
    try {
      const status = JSON.parse(Android.musicStatus());
      const tracks = status.revision !== music.revision ? JSON.parse(Android.musicLibrary()) : music.tracks;
      music = { ...music, ...status, tracks };
    } catch { }
  }
  function musicPage() {
    const title = music.tracks[music.index]?.title || 'A soundtrack for your day';
    return `<p class="eyebrow">MAKE YOURSELF AT HOME</p><div class="page-heading"><h1>A little background<br><span>happiness.</span></h1></div><div class="album ${music.playing ? 'playing' : ''}" id="album"><div class="record"></div></div><div class="music-title"><h2 id="music-title">${escape(title)}</h2><p class="sub" id="music-sub">${music.playing ? 'Playing · current track loops' : music.tracks.length ? 'Your music, your little world.' : 'Bring your own favorite tunes.'}</p></div><div class="music-controls"><button data-music="previous" aria-label="Previous track">‹</button><button class="play" id="music-toggle" data-music="toggle" aria-label="Play or pause">${icon(music.playing ? 'pause' : 'play')}</button><button data-music="next" aria-label="Next track">›</button><button data-music="stop" aria-label="Stop playback">□</button></div><label class="volume">VOL <input id="volume" type="range" min="0" max="100" value="${music.volume}" aria-label="Music volume"><span id="volume-number">${music.volume}%</span></label>
      <button class="btn primary full" data-action="scan-music" ${music.scanning ? 'disabled' : ''}>${icon('music')} ${music.scanning ? 'Scanning your music…' : 'Scan device for MP3s'}</button><div class="actions"><button class="btn" data-action="pick-folder" ${music.scanning ? 'disabled' : ''}>Scan a folder</button><button class="btn" data-action="pick-music" ${music.scanning ? 'disabled' : ''}>＋ Add files</button></div>
      <div class="section-head library-heading"><h2>Your whole collection</h2><span class="small" id="track-count">${count(music.tracks.length)} tracks · no limit</span></div><input id="music-search" type="search" placeholder="Find any track…" value="${escape(musicQuery)}" aria-label="Search all music tracks" autocomplete="off"><p class="small" id="music-found"></p><div id="music-tracks" role="list" tabindex="0" aria-label="Music library"><div id="track-spacer"></div></div>
      <div class="note" id="music-note" role="status">${escape(music.error || music.notice || (native ? 'Scan the MP3s Android can share from your phone and SD card. For missing or unindexed files, choose a folder: its subfolders are scanned too. No 50-track cap. Playback continues with the screen off.' : 'Music scanning and playback are available in the Android app. This preview does not access your files.'))}</div>`;
  }
  function filterMusic() {
    const query = musicQuery.toLocaleLowerCase();
    filteredTracks = [];
    music.tracks.forEach((track, index) => { if (track.title.toLocaleLowerCase().includes(query)) filteredTracks.push(index); });
    $('#music-found').textContent = musicQuery ? `${count(filteredTracks.length)} matching ${filteredTracks.length === 1 ? 'track' : 'tracks'}` : 'Scroll through every track, or search your whole library.';
  }
  function drawTracks() {
    const list = $('#music-tracks'), spacer = $('#track-spacer'); if (!list || !spacer) return;
    const height = 56, start = Math.max(0, Math.floor(list.scrollTop / height) - 5), end = Math.min(filteredTracks.length, start + 24);
    spacer.style.height = `${filteredTracks.length * height}px`;
    spacer.innerHTML = filteredTracks.slice(start, end).map((index, offset) => `<div role="listitem" aria-posinset="${start + offset + 1}" aria-setsize="${filteredTracks.length}" style="position:absolute;top:${(start + offset) * height}px;left:0;right:0;height:${height}px"><button class="track ${index === music.index ? 'selected' : ''}" data-track="${index}" aria-label="Play ${escape(music.tracks[index].title)}"><span>${index + 1}</span><b>${escape(music.tracks[index].title)}</b>${index === music.index && music.playing ? '♫' : '›'}</button></div>`).join('');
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
    const pages = { pet, arcade, snake: snakePage, guess: guessPage, rps: rpsPage, afk: afkPage, casino: casinoPage, tasks: tasksPage, shop: shopPage, music: musicPage };
    $('#main').innerHTML = pages[page]();
    const nav = ['snake', 'guess', 'rps', 'afk', 'casino'].includes(page) ? 'arcade' : page === 'shop' ? 'pet' : page;
    document.querySelectorAll('.bottom-nav button').forEach(b => { b.classList.toggle('active', b.dataset.page === nav); if (b.dataset.page === nav) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (page === 'snake') { drawSnake(); setupSwipe(); }
    if (page === 'music') setupMusic();
    updateLabels();
  }
  function updateLabels() {
    $('#balance').textContent = count(state.points);
    if ($('#tax-clock')) $('#tax-clock').textContent = `Next tax in ${format(state.nextTax - Date.now())}.`;
    if ($('#afk-clock')) $('#afk-clock').textContent = state.afk ? format(E.MINUTE - (Date.now() - state.afkAt)) : '1:00';
    if ($('#afk-points')) $('#afk-points').textContent = count(state.points);
    if (page === 'pet') {
      $('#quote').textContent = quote(); $('#mood').textContent = mood();
      $('#hunger-number').textContent = `${150 - state.hunger} / 150 full`;
      $('#hunger-meter').style.width = `${(150 - state.hunger) / 1.5}%`;
      $('#hunger-meter').style.background = state.hunger >= 100 ? 'var(--orange)' : 'var(--lime)';
      $('#hunger-clock').textContent = state.dead ? 'Time for a fresh start' : `${state.deadline ? 'Wake before' : 'Next hunger'} ${format((state.deadline || state.nextHunger) - Date.now())}`;
    }
  }
  function dialog(title, content, name) {
    advance(); modal = name;
    $('#dialog-content').innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><button data-action="close" aria-label="Close dialog">×</button></div>${content}`;
    if (!$('#dialog').open) $('#dialog').showModal();
  }
  function closeDialog() { advance(); modal = ''; $('#dialog').close(); save(); }
  function feedDialog() {
    if (state.dead || state.sleeping) { toast('Wake Shadow up first.'); return; }
    dialog('A little something tasty.', `<p>Hunger: ${state.hunger} / 150${state.hunger === 0 ? ' · Shadow is full right now.' : ''}</p>${foodRows()}<button class="btn full" data-action="shop-from-feed">${icon('bag')} Visit the pantry</button>`, 'feed');
  }
  function about() {
    dialog('A small app. A little joy.', `<p>GameFun <strong class="accent">2.0.0</strong><br>Inspired by Shadow the Cat Termigotchi.</p><div class="about-divider"></div><label class="switch-row"><span>Care reminders<br><small class="muted">An occasional nudge to check Shadow’s bowl</small></span><input id="reminders" type="checkbox" ${state.reminders ? 'checked' : ''}></label><p>Progress saves automatically on this device. Hunger, food cooldowns, tax and AFK sessions continue while you’re away. Active games pause when you leave.</p><p>Shadow gets 50 hungrier each hour. At 150 hunger while awake, Shadow passes away. Sleep gives a 24-hour grace period after hunger reaches 150. A fresh start keeps your food, tasks and records.</p><p>Every 2 hours, your points reset to zero — just like the original. Spend them in the pantry before tax time!</p><p>Hunger pauses in visible arcade, shop, feeding and music screens unless AFK is on. It resumes in the background. Reminders are approximate and Android may delay them. Force-stopping the app also stops reminders and music until you open it again.</p><p>Your data stays on your device. No account. No ads. No network access. Uninstalling removes your saved progress.</p>`, 'about');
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
    if (el.dataset.track !== undefined) { if (native) Android.music('select', +el.dataset.track); setTimeout(() => { refreshMusic(); render(); }, 400); return; }
    if (el.dataset.music) {
      if (!native) { toast('Music playback is available in the Android app.'); return; }
      if (!music.tracks.length) { toast('Add a little music first.'); return; }
      Android.music(el.dataset.music, 0); setTimeout(() => { refreshMusic(); render(); }, 400); return;
    }
    switch (el.dataset.action) {
      case 'feed': feedDialog(); break;
      case 'close': closeDialog(); break;
      case 'about': about(); break;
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
        casinoResult = result ? 'Three of a kind! Your entire balance doubled. ✦' : `Not this time. ${bet} points spent on a little luck.`;
        $('#casino-result').textContent = casinoResult; updateLabels(); save(); break;
      }
      case 'pick-music': if (native) Android.pickMusic(); else toast('Install the Android APK to add local music.'); break;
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
    if (page !== 'snake' || modal) return;
    const dirs = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
    if (dirs[ev.key]) { ev.preventDefault(); snake.steer(...dirs[ev.key]); }
    if (ev.code === 'Space') { ev.preventDefault(); if (running) { running = false; render(); save(); } else $('[data-action="snake-start"]')?.click(); }
  });
  window.GameFunLifecycle = active => {
    if (!active) { advance(); visible = false; running = false; save(); }
    else { advance(false); visible = true; refreshMusic(); render(); if (modal === 'feed') feedDialog(); save(); }
  };
  window.GameFunBack = () => { if (modal) { closeDialog(); return true; } if (page !== 'pet') { go(['snake', 'guess', 'rps', 'afk', 'casino'].includes(page) ? 'arcade' : 'pet'); return true; } save(); return false; };
  window.NativeMessage = text => { toast(text); refreshMusic(); if (page === 'music') render(); };
  document.addEventListener('visibilitychange', () => window.GameFunLifecycle(!document.hidden));
  window.addEventListener('pagehide', () => window.GameFunLifecycle(false));
  setInterval(() => {
    if (!visible) return;
    const wasDead = state.dead, hunger = state.hunger, result = advance();
    if (wasDead !== state.dead || hunger !== state.hunger || (page === 'afk' && state.dead)) render();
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
    if (visible && page === 'snake' && running && time - lastStep > Math.max(95, 210 - snake.score * 4)) {
      lastStep = time;
      E.addPoints(state, snake.step()); state.best = Math.max(state.best, snake.score);
      $('#snake-score').textContent = snake.score; drawSnake();
      if (snake.over) { running = false; render(); }
      updateLabels(); save();
    }
    requestAnimationFrame(animate);
  }
  refreshMusic(); render(); save(); requestAnimationFrame(animate);
})();
