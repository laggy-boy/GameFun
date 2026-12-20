'use strict';
window.ShadowTools = (() => {
  const back = '<button class="back" data-page="utilities">← Back to Utilities</button>';
  const key = 'shadow-shortcuts-v1';
  let request = 0, active = null;
  const byId = id => document.getElementById(id);
  function menu(icon,heading) {
    const cards = [
      ['budget','wallet','Budget','Track savings and expenses'],
      ['calculator','calc','Calculator','Quick calculations'],
      ['launcher','grid','App Launcher','Open your favorite apps']
    ];
    return '<button class="back" data-page="pet">← Back to Shadow</button>'+heading('Utilities','3 tools')+
      '<section class="tools-list">'+cards.map(([page,symbol,title,subtitle])=>
        `<div class="tool-card"><button class="tool-open" data-page="${page}" aria-label="${title}">
          <span class="tool-icon">${icon(symbol)}</span><span><b>${title}</b><small>${subtitle}</small></span>
          ${icon('chevron','tool-next')}</button>${page==='launcher'?'<button id="tool-edit" aria-label="Edit app shortcuts">'+icon('edit')+'</button>':''}</div>`
      ).join('')+'</section><div class="tools-valley" aria-hidden="true"><pre class="terminal-cat" id="utility-cat"></pre></div>';
  }
  function calculator(heading) {
    const keys=['AC','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='];
    return back+heading('Calculator')+
      '<section class="calc-display"><span id="calc-pending"></span><output id="calc-result" aria-live="polite">0</output></section>'+
      '<section class="calc-keys">'+keys.map(k=>`<button data-key="${k}" class="${k==='='?'primary':'+−×÷'.includes(k)?'operator':/\d|\./.test(k)?'number':'other'}"
      aria-label="${({'⌫':'Backspace','±':'Change sign',AC:'Clear'})[k]||k}">${k}</button>`).join('')+'</section>';
  }
  function mountCalculator() {
    // A four-function pocket calculator. No tape, saved expression or history.
    let value='0', left=null, op='', fresh=false, failed=false;
    const format=n=>Number(n.toPrecision(12)).toString();
    function reset() { value='0'; left=null; op=''; fresh=failed=false; }
    function calculate() {
      const n=Number(value);
      if (op==='÷' && n===0) { failed=true; value='Cannot divide by zero'; return; }
      const result = op==='+'?left+n:op==='−'?left-n:op==='×'?left*n:op==='÷'?left/n:n;
      if (!Number.isFinite(result)) { failed=true; value='Out of range'; return; }
      value=format(result);
      op=''; left=null; fresh=true;
    }
    function press(k) {
      if (failed || k==='AC') reset();
      if (/^[0-9.]$/.test(k)) {
        if (fresh) value='0';
        fresh=false;
        if (k==='.') { if (!/[.e]/.test(value)) value+='.'; }
        else if (value==='0' || value==='-0') value=value.replace('0',k);
        else if (!value.includes('e') && value.replace(/[-.]/g,'').length<12) value+=k;
      } else if (k==='⌫') {
        if (!fresh) value=value.includes('e')?'0':value.slice(0,-1).replace(/^-?$/,'0');
      } else if (k==='±') {
        if (fresh && op) value='0';
        fresh=false; value=value.startsWith('-')?value.slice(1):'-'+value;
      } else if (k==='%') {
        if (!fresh || !op) {
          const n=Number(value)/100;
          const percent=op==='+'||op==='−'?left*n:n;
          if (!Number.isFinite(percent)) { failed=true; value='Out of range'; }
          else value=format(percent);
          fresh=!op;
        }
      } else if (k==='=') {
        if (op && !fresh) calculate();
      } else if ('+−×÷'.includes(k)) {
        if (op && !fresh) calculate();
        if (!failed) { left=Number(value); op=k; fresh=true; }
      }
      byId('calc-pending').textContent=op && !failed ? left+' '+op : '';
      const display=byId('calc-result');
      display.textContent=value;
      display.style.fontSize='min('+Math.min(48, Math.floor(134/value.length))+'cqw, 12dvh, 60px)';
    }
    byId('main').querySelectorAll('[data-key]').forEach(button=>button.onclick=()=>press(button.dataset.key));
  }
  function launcher(heading) {
    return back+heading('App Launcher','<button class="btn compact" id="launcher-edit">Edit</button>')+
      '<div class="app-toolbar"><input type="text" id="find-app" placeholder="Search installed apps…" aria-label="Search installed apps" hidden>'+
      '<button class="btn primary" id="add-app">＋ Add app</button></div>'+
      '<p id="shortcut-note" role="status" class="small"></p><section id="shortcuts" aria-label="App shortcuts"></section>';
  }
  function mountLauncher({edit,save,toast,escape,icon}) {
    let mode=edit?'edit':'home', favorites=[], available=null, error='', drag;
    const list=byId('shortcuts'), search=byId('find-app'), add=byId('add-app'), change=byId('launcher-edit');
    try {
      const stored=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(stored)) favorites=[...new Set(stored.filter(id=>typeof id==='string' && id.length))];
    } catch { toast('Could not read your shortcuts.'); }
    const persist=()=>{
      try {localStorage.setItem(key,JSON.stringify(favorites));}
      catch {toast('Could not save your shortcuts.');}
      draw();
    };
    function reorder(from,to) {
      if(from===to || to<0 || to>=favorites.length)return;
      favorites.splice(to,0,favorites.splice(from,1)[0]);
      persist();
    }
    function draw() {
      const picking=mode==='pick', editing=mode==='edit';
      change.textContent=mode==='home'?'Edit':'Done';
      change.hidden=mode==='home' && !favorites.length;
      add.hidden=picking;
      search.hidden=!picking;
      const q=search.value.toLowerCase().trim();
      const rows=picking ? Array.from(available?.values()||[]).filter(a=>a.name.toLowerCase().includes(q)) :
        favorites.map(id=>available?.get(id) || {id,name:id.split('/')[0],missing:true});
      list.className=mode;
      byId('shortcut-note').textContent=error || (!available?'Finding apps…':picking?'Tap to add or remove a shortcut.':editing?
        'Drag the handle to reorder. Removing a shortcut keeps the app installed.':favorites.length?'Your shortcuts':'');
      if (!available) { list.replaceChildren(); return; }
      if(!rows.length) {
        list.innerHTML='<div class="empty">'+icon('grid')+'<h2>'+(picking?'No matching apps':'No shortcuts yet')+'</h2>'+
          (picking?'':'<p>Tap Add app to choose your favorites.</p>')+'</div>';
        return;
      }
      list.innerHTML=rows.map(({id,name,missing},i)=>{
        const title=escape(name);
        const image=missing?icon('grid'):`<img loading="lazy" alt="" src="/app-icon?id=${encodeURIComponent(id)}" draggable="false">`;
        const label=`<span class="app-name">${title}${missing?'<small>Unavailable</small>':''}</span>`;
        if(editing) return `<div class="edit-row" data-row="${i}"><span class="grip" aria-hidden="true">⠿</span>${image}${label}
          <button data-move="-1" aria-label="Move ${title} up" ${i?'':'disabled'}>↑</button>
          <button data-move="1" aria-label="Move ${title} down" ${i===rows.length-1?'disabled':''}>↓</button>
          <button data-remove aria-label="Remove ${title}">×</button></div>`;
        const selected=favorites.includes(id);
        if (picking) return `<button data-row="${i}" aria-pressed="${selected}">${image}${label}<b>${selected?'✓':'＋'}</b></button>`;
        return `<button data-row="${i}" ${missing?'disabled':''}>${image}${label}</button>`;
      }).join('');
      list.onclick=e=>{
        const row=e.target.closest('[data-row]');
        if (!row || !list.contains(row)) return;
        const i=Number(row.dataset.row), app=rows[i];
        if (editing) {
          const btn=e.target.closest('button');
          if (!btn) return;
          if (btn.hasAttribute('data-remove')) {favorites.splice(i,1);persist();}
          else if (btn.dataset.move) reorder(i,i+Number(btn.dataset.move));
        } else if(picking) {
          if(favorites.includes(app.id)) favorites=favorites.filter(id=>id!==app.id);
          else favorites.push(app.id);
          persist();
        } else if(!app.missing) {
          save();
          try {Android.launchApp(app.id);} catch {toast('Unable to open this app.');}
        }
      };
    }
    function endDrag() {
      if (!drag) return;
      drag.row.classList.remove('moving');
      list.querySelector('.drop')?.classList.remove('drop');
      drag=null;
    }
    list.onpointerdown=e=>{
      if (!e.isPrimary || !e.target.closest('.grip')) return;
      const row=e.target.closest('[data-row]');
      drag={row,from:+row.dataset.row,to:+row.dataset.row};
      row.classList.add('moving');
      list.setPointerCapture(e.pointerId);
    };
    list.onpointermove=e=>{
      if (!drag || !e.isPrimary) return;
      const area=list.getBoundingClientRect();
      if (e.clientY<area.top+24) list.scrollTop-=10;
      if (e.clientY>area.bottom-24) list.scrollTop+=10;
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.edit-row');
      if (!target) return;
      list.querySelector('.drop')?.classList.remove('drop');
      target.classList.add('drop');
      drag.to=+target.dataset.row;
    };
    list.onpointerup=()=>{
      if (!drag) return;
      const {from,to}=drag;
      endDrag();reorder(from,to);
    };
    list.onlostpointercapture=list.onpointercancel=endDrag;
    function switchTo(next) {
      mode=next;
      search.value='';
      draw();
      list.scrollTop=0;
    }
    function refresh(){
      if (!window.Android?.listApps) { error='Open Shadow Demo on Android to choose installed apps.'; draw(); return; }
      Android.listApps(++request);
    }
    change.onclick=()=>switchTo(mode==='home'?'edit':'home');
    search.oninput=draw;
    add.onclick=()=>switchTo('pick');
    active={
      receive(data){
        if (!Array.isArray(data)) {error='Could not load apps. Reopen App Launcher to try again.';draw();return;}
        error='';
        available=new Map(data.sort((a,b)=>a.name.localeCompare(b.name)).map(a=>[a.id,a]));
        endDrag();draw();
      },
      refresh,
      back(){if(mode==='home')return false;switchTo('home');return true;}
    };
    draw();refresh();
  }
  return {menu,calculator,launcher,mountCalculator,mountLauncher,
    apps(id,raw){if(active && id===request) active.receive(JSON.parse(raw));},
    back:()=>active?.back(),refresh:()=>active?.refresh(),close(){active=null;request++;}};
})();
