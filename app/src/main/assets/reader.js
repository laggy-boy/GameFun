'use strict';
window.PdfReader = (() => {
  let moduleReady, active, serial = 0;
  function screen() {
    return `<div class="reader-head"><button class="back" data-page="pet">← Back to Shadow</button>
      <span class="reader-links"><button class="btn compact" id="pdf-library" hidden>PDF history</button><button class="btn compact" id="pdf-ask" hidden>Ask Shadow</button></span>
      <input id="pdf-file" type="file" accept="application/pdf,.pdf" hidden></div>
      <div class="reader-title"><h1>PDF reader</h1><span id="pdf-name"></span></div>
      <section id="reader-intro">
        <div class="pdf-banner">
          <svg aria-hidden="true"><use href="#i-book"/></svg>
          <div><h2>Read with Shadow</h2><p>View pages, read text or listen aloud.</p></div>
          <button class="btn primary" id="pdf-open">Open PDF</button>
        </div>
        <div class="history-title"><h2>PDF history</h2><span class="small" id="pdf-total"></span></div>
        <div id="pdf-history" class="scroll-panel"></div>
        <p class="small pdf-info">Opening a PDF saves a copy here. Removing it keeps your original file.</p>
      </section>
      <div id="reader-tools" hidden>
        <button id="pdf-view" aria-pressed="true">Page</button><button id="text-view" aria-pressed="false">Text</button>
        <span class="spacer"></span><button id="zoom-out" aria-label="Zoom out">−</button>
        <button id="zoom-fit" aria-label="Reset zoom">100%</button><button id="zoom-in" aria-label="Zoom in">+</button>
      </div>
      <div id="pdf-panel" tabindex="0" hidden><div id="pdf-sheet"><canvas id="pdf-page"></canvas><div aria-hidden="true" id="pdf-overlay"></div></div><article id="pdf-text" dir="auto" hidden></article></div>
      <div id="reader-paging" hidden><button aria-label="Previous page" id="pdf-prev">←</button>
        <span id="pdf-count"></span><button aria-label="Next page" id="pdf-next">→</button></div>
      <div id="reader-audio" hidden>
        <button class="btn primary" id="pdf-speak">▶ Read aloud</button>
        <button class="btn" id="pdf-stop">Stop</button>
        <select aria-label="Reading speed" id="pdf-rate">${[0.5,0.75,1,1.25,1.5,1.75,2].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select>
      </div>
      <div id="pdf-status" role="status" hidden></div>`;
  }

  // Load both modules locally. The in-page worker also works in offline Android WebViews.
  async function library() {
    const [pdf,worker] = await Promise.all([import('./pdfjs/pdf.min.mjs'),import('./pdfjs/pdf.worker.min.mjs')]);
    globalThis.pdfjsWorker = worker;
    return pdf;
  }
  function pageText(items, mapping) {
    let runIndex = -1;
    let out = '', last, newline = false;
    for (const item of items) {
      if (typeof item.str !== 'string') continue;
      runIndex++;
      if (!item.str) { newline ||= item.hasEOL; continue; }
      if (last) {
        const dy = Math.abs(last.transform[5] - item.transform[5]);
        const height = Math.max(1,last.height,item.height);
        if (newline || dy > height*.65) {
          // Reflow the lines of a paragraph but retain headings and paragraph breaks.
          const boundary = dy > height*1.85 || Math.abs(item.height-last.height)>height*.2;
          out = out.trimEnd() + (boundary ? '\n\n' : ' ');
        } else if (!/\s$/.test(out) && item.transform[4]-last.transform[4]-last.width > height*.14) {
          out += ' ';
        }
      }
      mapping?.push({i:runIndex,start:out.length,end:out.length+item.str.length});
      out += item.str;
      newline = item.hasEOL;
      last = item;
    }
    if (mapping) {
      const trim = out.length-out.trimStart().length;
      for (const r of mapping) {r.start-=trim;r.end-=trim;}
    }
    return out.trim();
  }
  // Keep the list lightweight. Only read the selected PDF's bytes from the second store.
  async function historyStore(mode, action) {
    const db = await new Promise((resolve,reject)=>{
      const request = indexedDB.open('shadow-pdf-library',2);
      request.onupgradeneeded = () => {
        const db=request.result;
        if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries',{keyPath:'id'});
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
        db.createObjectStore('conversations');
      };
      request.onsuccess = ()=>resolve(request.result);
      request.onerror = ()=>reject(request.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx = db.transaction(['entries','files','conversations'],mode);
        tx.onabort = ()=>reject(tx.error);
        const result = action(tx.objectStore('entries'),tx.objectStore('files'),tx.objectStore('conversations'));
        tx.oncomplete = ()=>resolve(result?.result);
      });
    } finally { db.close(); }
  }
  function mount(root,settings) {
    const $ = id => root.querySelector('#'+id);
    const view = $('pdf-panel'), article = $('pdf-text'), canvas = $('pdf-page');
    const native = window.ReaderVoice;
    let doc, loadTask, page, painting, generation = 0, revision = 0;
    let index = 1, textMode = false, zoom = 1, fontScale = 1, loading = false;
    let text = '', offset = 0, started = 0, speaking = false, paused = false, ticket = '', utterance;
    function status(s='') {
      $('pdf-status').textContent = s;
      $('pdf-status').hidden = !s;
    }
    function update() {
      $('pdf-ask').disabled=loading || !doc || !page;
      const scale = textMode ? fontScale : zoom;
      $('pdf-view').setAttribute('aria-pressed',!textMode);
      $('text-view').setAttribute('aria-pressed',textMode);
      $('zoom-fit').textContent = Math.round(scale*100)+'%';
      $('zoom-out').disabled = scale <= (textMode ? .75 : 1);
      $('zoom-in').disabled = scale >= (textMode ? 2 : 3);
      $('pdf-count').textContent = 'Page '+index+' of '+(doc?.numPages || 0);
      $('pdf-prev').disabled = loading || index<=1;
      $('pdf-next').disabled = loading || !doc || index>=doc.numPages;
      $('pdf-speak').disabled = loading || !text;
      $('pdf-speak').textContent = speaking ? 'Ⅱ Pause' : paused ? '▶ Resume' : '▶ Read aloud';
      $('pdf-stop').disabled = !speaking && !paused && !turning;
    }
    let turning = false;
    let content, layer, spoken, ranges = [], colored = [];
    const sheet = $('pdf-sheet'), overlay = $('pdf-overlay');
    function clearPageMark() {
      for (const node of colored) node.textContent = node.textContent;
      colored = [];
    }
    function resetOverlay() {
      clearPageMark();
      layer?.cancel();
      layer = null;
      overlay.replaceChildren();
    }
    // PDF.js positions transparent text runs over the canvas. Use the same character
    // offsets as speech, including whitespace added during paragraph reflow.
    async function layoutOverlay(width,height) {
      if (!content?.items.length) return;
      const viewport = page.getViewport({scale:width/page.getViewport({scale:1}).width});
      const sideways = viewport.rotation % 180 !== 0;
      overlay.style.width = (sideways ? height : width)+'px';
      overlay.style.height = (sideways ? width : height)+'px';
      overlay.dataset.rotation = viewport.rotation;
      overlay.style.setProperty('--pdf-scale',viewport.scale);
      if (layer) { follow(); return; }
      const docPage = page;
      const {TextLayer} = await moduleReady;
      if (docPage!==page || layer) return;
      const box = document.createElement('div');
      overlay.replaceChildren(box);
      const job = layer = new TextLayer({textContentSource:content,container:box,viewport});
      try {
        await job.render();
        if (layer===job) follow();
      } catch { if (layer===job) resetOverlay(); }
    }
    function showPageMark() {
      clearPageMark();
      if (!layer || !spoken) return;
      const [start,end] = spoken;
      for (const run of ranges) {
        if (run.start>=end) break;
        if (run.end<=start) continue;
        const node=layer.textDivs[run.i];
        if (!node) continue;
        const str=node.textContent, a=Math.max(0,start-run.start), b=Math.min(str.length,end-run.start);
        if (!str.slice(a,b).trim()) continue;
        const ink=document.createElement('i');
        ink.textContent=str.slice(a,b);
        node.replaceChildren(str.slice(0,a),ink,str.slice(b));
        colored.push(node);
      }
      return overlay.querySelector('i');
    }
    function follow() {
      const mark = textMode ? article.querySelector('mark') : showPageMark();
      if (!mark) return;
      const box = mark.getBoundingClientRect(), panel = view.getBoundingClientRect();
      if (box.left < panel.left || box.right>panel.right)
        view.scrollLeft += box.left-panel.left-panel.width*.25;
      if (box.top < panel.top+4 || box.bottom > panel.bottom-4)
        view.scrollTop += box.top - panel.top - panel.height*.28;
    }
    function highlight(start,end) {
      spoken = [start,end];
      const mark = document.createElement('mark');
      mark.textContent = text.slice(start,end);
      article.replaceChildren(text.slice(0,start),mark,text.slice(end));
      follow();
    }
    function remember(n) {
      if (!entry || entry.page===n) return;
      entry.page = n;
      const record = {...entry};
      historyStore('readwrite',entries=>entries.put(record)).catch(()=>{
        if (entry?.id===record.id) status('Could not save your page.');
      });
    }
    function silence(keepPlace=false) {
      turning = false;
      if (ticket) {
        ticket = '';
        if (native) native.cancel();
        else window.speechSynthesis?.cancel();
      }
      utterance = null;
      paused = keepPlace && (speaking || paused);
      speaking = false;
      if (!paused) {
        offset = 0;
        spoken = null;
        clearPageMark();
        if (article.querySelector('mark')) article.textContent = text;
      }
      update();
    }
    function speak() {
      if (!text || loading) return;
      status();
      speaking = true;
      paused = false;
      update();
      // Keep segments short so voices without word callbacks can resume nearby.
      const part = text.slice(offset,offset+190).replace(/[\uD800-\uDBFF]$/, '');
      let end = part.search(/[.!?。！？](?:\s|$)|\n/)+1;
      if (!end) end = offset+part.length<text.length && part.lastIndexOf(' ')>0 ? part.lastIndexOf(' ')+1 : part.length;
      const words = part.slice(0,end || 1);
      started = offset;
      const id = ticket = String(++serial);
      const rate = Number($('pdf-rate').value);
      highlight(started,started+words.length);
      function event(key,type,pos,until) {
        if (key !== ticket || key !== id || !speaking) return;
        if (type==='range') {
          if (!Number.isInteger(pos) || pos<0 || pos>=words.length) return;
          const length = words.slice(pos).match(/^\S+/u)?.[0].length || 1;
          const end = until>pos ? Math.min(until,words.length) : pos+length;
          offset = started + pos;
          highlight(offset,started+end);
          return;
        }
        ticket = '';
        if (type==='error') {
          silence(true);
          status('Speech unavailable. Check your installed voice and language settings.');
          return;
        }
        offset = started+words.length;
        while (offset<text.length && /\s/.test(text[offset])) offset++;
        if (offset<text.length) speak();
        else if (index<doc.numPages) turn(index+1,true);
        else silence();
      }
      if (native) {
        window.readerSpeech = event;
        native.speak(id,words,rate);
      } else if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
        utterance = new SpeechSynthesisUtterance(words);
        utterance.rate = rate;
        utterance.onboundary = e=>{if (e.name!=='sentence') event(id,'range',e.charIndex,e.charIndex+e.charLength);};
        utterance.onend = ()=>event(id,'done');
        utterance.onerror = ()=>event(id,'error');
        speechSynthesis.speak(utterance);
      } else event(id,'error');
    }
    function cancelPaint() {
      revision++;
      if (painting) painting.cancel();
      painting = null;
    }
    async function paint() {
      cancelPaint();
      if (!page) return;
      const current = revision;
      sheet.hidden = textMode;
      article.hidden = !textMode;
      update();
      if (textMode) {
        article.style.fontSize = 17*fontScale+'px';
        follow();
        return;
      }
      const base = page.getViewport({scale:1});
      const width = Math.floor(view.clientWidth * zoom);
      const height = width * base.height / base.width;
      if (!width || !Number.isFinite(height) || height<=0) return;
      const ratio = Math.min(devicePixelRatio||1,2,Math.sqrt(5000000/(width*height)),6500/height,6500/width);
      canvas.width = Math.max(1,Math.round(width*ratio));
      canvas.height = Math.max(1,Math.round(height*ratio));
      canvas.style.width = width+'px';
      sheet.style.width = width+'px';
      layoutOverlay(width,height);
      canvas.setAttribute('aria-label','PDF page '+index);
      try {
        const viewport = page.getViewport({scale:canvas.width/base.width});
        painting = page.render({canvasContext:canvas.getContext('2d'),viewport});
        await painting.promise;
      } catch (e) {
        if (current===revision) status('Could not draw this page. Try Text view.');
      }
    }
    async function turn(n, auto=false) {
      silence();
      turning = auto;
      const request = ++generation;
      cancelPaint();
      resetOverlay();
      ranges = [];
      content = null;
      page?.cleanup();
      page = null;
      loading = true;
      index = n;
      text = '';
      article.textContent = '';
      canvas.width = 1;
      view.scrollTo(0,0);
      status('Loading page…');
      update();
      try {
        const next = await doc.getPage(n);
        if (generation !== request) return;
        page = next;
        const extracted = await next.getTextContent().catch(()=>({items:[]}));
        if (generation !== request) return;
        remember(n);
        content = extracted;
        text = pageText(content.items,ranges);
        article.textContent = text || 'This page has no selectable text. Switch to Page to see the original.';
        loading = false;
        status(text ? '' : 'No text to read on this page.');
        const proceed = turning && text && !document.hidden && !interrupted;
        turning = false;
        paint();
        if (proceed) speak();
      } catch {
        if (generation !== request) return;
        turning = false;
        status('This page could not be opened. Try another page.');
        loading = false;
        update();
      }
    }
    let interrupted = false;
    function release() {
      generation++;
      assistant.reset();
      entry = null;
      opening = false;
      $('reader-intro').inert = false;
      silence();
      cancelPaint();
      resetOverlay();
      content = null;
      ranges = [];
      loadTask?.destroy().catch(()=>{});
      loadTask = doc = page = null;
      canvas.width = 1;
    }
    let entry, listVersion = 0;
    function displayMenu(show) {
      $('reader-intro').hidden = !show;
      for (const id of ['pdf-library','pdf-ask','reader-tools','pdf-panel','reader-paging','reader-audio']) $(id).hidden = show;
      if (show) $('pdf-name').textContent = '';
    }
    async function listFiles() {
      const list = $('pdf-history'), version = ++listVersion;
      try {
        const rows = await historyStore('readonly',entries=>entries.getAll());
        if (version!==listVersion || !list.isConnected) return;
        list.replaceChildren();
        $('pdf-total').textContent = rows.length ? String(rows.length) : '';
        if (!rows.length) {
          list.innerHTML = '<div class="empty"><svg aria-hidden="true"><use href="#i-book"/></svg><h2>No PDFs yet</h2><p>Open a PDF to start your history.</p></div>';
        }
        for (const item of rows.sort((a,b)=>b.time-a.time)) {
          const row = document.createElement('div');
          row.className = 'pdf-item';
          row.innerHTML = '<button class="pdf-reopen"><svg aria-hidden="true"><use href="#i-book"/></svg><span><b></b><small></small></span></button><button class="pdf-remove">Remove</button>';
          row.querySelector('b').textContent = item.name;
          row.querySelector('small').textContent = 'Page '+item.page+' of '+item.pages;
          row.firstElementChild.onclick = ()=>open(null,item);
          const remove = row.lastElementChild;
          remove.setAttribute('aria-label','Remove '+item.name+' from history');
          remove.onclick = async ()=>{
            if (remove.textContent==='Remove') {
              remove.textContent = 'Confirm';
              remove.setAttribute('aria-label','Confirm removal of '+item.name);
              setTimeout(()=>{
                remove.textContent='Remove';
                remove.setAttribute('aria-label','Remove '+item.name+' from history');
              },4000);
              return;
            }
            row.firstElementChild.disabled = remove.disabled = true;
            try {
              await historyStore('readwrite',(entries,files,conversations)=>{
                conversations.delete(item.id);
                entries.delete(item.id);
                files.delete(item.id);
              });
              if (!root.contains(row)) return;
              status();
              listFiles();
            } catch {
              row.firstElementChild.disabled = remove.disabled = false;
              status('Could not remove this entry. Try again.');
            }
          };
          list.append(row);
        }
      } catch {
        if (list.isConnected) list.textContent = 'History unavailable. You can still open a PDF.';
      }
    }
    function menu() {
      if (!doc && !loadTask && !opening) return false;
      release();
      displayMenu(true);
      status();
      listFiles();
      return true;
    }
    let opening = false;
    async function open(file, saved) {
      if (opening) return;
      if (file && file.size>64*1024*1024) {status('Choose a PDF up to 64 MB.');return;}
      release();
      opening = true;
      $('reader-intro').inert = true;
      const request = generation;
      status('Opening PDF…');
      try {
        const pdf = await (moduleReady ||= library());
        if (request!==generation) return;
        const source = file || await historyStore('readonly',(_,files)=>files.get(saved.id));
        if (!source) throw new Error('Missing copy');
        const data = new Uint8Array(await source.arrayBuffer());
        if (request!==generation) return;
        // Hash the contents before PDF.js takes ownership of its input buffer.
        let id = saved?.id;
        if (!id && window.crypto?.subtle) {
          const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',data));
          id = Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
        }
        const copy = file && id ? new Blob([data],{type:'application/pdf'}) : null;
        if (request!==generation) return;
        loadTask = pdf.getDocument({data,isEvalSupported:false,useWasm:false,useSystemFonts:true,
          maxImageSize:24000000,enableXfa:false});
        const opened = await loadTask.promise;
        if (request!==generation) return;
        const name = file?.name || saved.name;
        let previous = saved;
        if (id) {
          try {
            previous ||= await historyStore('readonly',entries=>entries.get(id));
            if (request!==generation) return;
            const record = {id,name,time:Date.now(),page:previous?.page || 1,pages:opened.numPages};
            await historyStore('readwrite',(entries,files)=>{
              if (copy) files.put(copy,id);
              entries.put(record);
            });
            if (request!==generation) return;
            entry = record;
          } catch { /* Reading is still possible when local storage is full. */ }
        }
        if (request!==generation) return;
        doc = opened;
        opening = false;
        $('reader-intro').inert = false;
        textMode = false;
        fontScale = zoom = 1;
        $('pdf-name').textContent = name;
        displayMenu(false);
        await turn(Math.min(doc.numPages,previous?.page || 1));
        if (!entry && doc) status('Opened without saving to history. Check available device storage.');
      } catch (e) {
        if (generation!==request) return;
        release();
        displayMenu(true);
        status(e.name==='PasswordException' ? 'Choose a PDF without password protection.' :
          saved ? 'Saved copy unavailable. Open the original PDF again.' : 'Could not open this PDF. Choose another file.');
      }
    }
    const assistant = PdfAssistant.mount({
      settings,
      pause(){interrupted=true;silence(true);},
      documentInfo:()=>({name:$('pdf-name').textContent,id:entry?.id,index,total:doc.numPages}),
      async pageContent(n) {
        if (n===index) return text;
        const other=await doc.getPage(n);
        try {return pageText((await other.getTextContent()).items);}
        finally {if (other!==page) other.cleanup();}
      },
      loadHistory:id=>historyStore('readonly',(_,__,store)=>store.get(id)),
      saveHistory:(id,rows)=>historyStore('readwrite',(_,__,store)=>store.put(rows,id))
    });
    $('pdf-ask').onclick=assistant.open;
    $('pdf-library').onclick = menu;
    $('pdf-open').onclick = ()=>$('pdf-file').click();
    $('pdf-file').onchange = e=>{
      const file = e.target.files[0];
      e.target.value='';
      if (file) open(file);
    };
    listFiles();
    $('pdf-prev').onclick = ()=>turn(index-1);
    $('pdf-next').onclick = ()=>turn(index+1);
    $('pdf-view').onclick = ()=>{textMode=false;view.scrollTo(0,0);paint();};
    $('text-view').onclick = ()=>{textMode=true;view.scrollTo(0,0);paint();};
    for (const [key,delta] of [['in',.25],['out',-.25],['fit',0]]) {
      $('zoom-'+key).onclick = ()=>{
        if (textMode) fontScale = delta ? fontScale+delta : 1;
        else zoom = delta ? zoom+delta : 1;
        paint();
      };
    }
    $('pdf-speak').onclick = ()=>{interrupted=false; if (speaking) silence(true); else speak();};
    $('pdf-stop').onclick = ()=>silence();
    $('pdf-rate').onchange = ()=>{if (speaking) {silence(true);speak();}};
    const observer = new ResizeObserver(()=>{if (page && !loading && !textMode) paint();});
    observer.observe(view);
    active = {
      back:()=>assistant.close() || menu(),
      pause(){ assistant.cancel(); interrupted=true; silence(true); },
      close(){ observer.disconnect(); release(); delete window.readerSpeech; }
    };
  }
  return {screen,mount,back:()=>active?.back(),pause:()=>active?.pause(),close(){active?.close();active=null;}};
})();
