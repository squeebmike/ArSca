// ADD COMICS + CONNECT TO PRICECHARTING (store, 2026-12-26). Inventory tab:
//   ADD COMICS -- scan (camera or USB gun) or type "batman 25"; PriceCharting's
//     comics come back as volumes (Batman (1940), Batman (2016)...) with each
//     cover's picture, raw guide price and how many are in stock. Tapping the
//     cover in hand puts it on the stack AND connects it to PriceCharting. The
//     stack (1 book or a whole collection, kept on this device until added)
//     goes in with ADD ALL: copies join the item they belong to (a sold-out
//     one comes back), the barcode and picture are saved, no cost unless
//     typed.
//   CONNECT -- the in-stock comics with no PriceCharting link, with the best
//     matches found for each; one tap connects one, or every clear-cut one.
// Pure rules: scripts/comic-add-core.js (window.ArsCaComicAdd).
(function(){
  'use strict';
  const C = window.ArsCaComicAdd;
  if(!C) return;
  const STACK_KEY = 'mana_comic_add_stack_v1', MEMO_KEY = 'mana_comic_barcode_pc_v1', PREF_KEY = 'mana_comic_volume_pref_v1';
  const esc = s => (typeof escHtml === 'function' ? escHtml(s) : String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])));
  const money = n => '$' + (Number(n) || 0).toFixed(2);
  const toast = m => (typeof toast_dash === 'function' ? toast_dash(m) : console.log(m));
  const inv = () => { try { return Array.isArray(all) ? all : []; } catch(_) { return []; } };
  const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch(_) { return d; } };
  const writeJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(_) {} };
  const wfetch = (path, init) => storeWorkerFetch(path, init);
  const post = async (path, body) => { const r = await wfetch(path, { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if(!r.ok || d.ok === false) throw new Error(d.error || ('HTTP ' + r.status)); return d; };

  const S = { view:'add', stack:readJson(STACK_KEY, []), groups:[], parsed:null, pendingBarcode:'', busy:false, images:new Map(), connect:{ page:0, rows:new Map() } };
  const saveStack = () => writeJson(STACK_KEY, S.stack);

  // ── Shell ──
  function ensureModal(){
    let m = document.getElementById('comic-add-modal');
    if(m) return m;
    m = document.createElement('div');
    m.id = 'comic-add-modal';
    m.className = 'modal-bg';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-label', 'Add comics');
    m.innerHTML = `<div class="modal" style="max-width:1100px;width:100%;max-height:94vh;overflow:auto;padding:14px">
      <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:10px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="hbtn" id="ca-tab-add" onclick="comicAdd.show('add')">📚 ADD COMICS</button>
          <button class="hbtn" id="ca-tab-connect" onclick="comicAdd.show('connect')">🔗 CONNECT TO PRICECHARTING <span id="ca-unlinked-count"></span></button>
        </div>
        <button class="hbtn" onclick="comicAdd.close()">CLOSE</button>
      </div>
      <div id="ca-add"></div><div id="ca-connect" hidden></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if(e.target === m) close(); });
    return m;
  }
  function open(view = 'add'){
    ensureModal().classList.add('on');
    show(view);
  }
  function close(){ stopCamera(); document.getElementById('comic-add-modal')?.classList.remove('on'); }
  function show(view){
    S.view = view;
    const add = document.getElementById('ca-add'), con = document.getElementById('ca-connect');
    add.hidden = view !== 'add'; con.hidden = view !== 'connect';
    document.getElementById('ca-tab-add').classList.toggle('primary', view === 'add');
    document.getElementById('ca-tab-connect').classList.toggle('primary', view === 'connect');
    paintUnlinkedCount();
    if(view === 'add'){ if(!add.dataset.ready) paintAddShell(); paintStack(); setTimeout(() => document.getElementById('ca-q')?.focus(), 30); }
    else { stopCamera(); paintConnect(); }
  }
  function paintUnlinkedCount(){ const el = document.getElementById('ca-unlinked-count'); if(el){ const n = C.unlinkedComics(inv()).length; el.textContent = n ? '(' + n + ')' : ''; } }

  // ── ADD ──
  function paintAddShell(){
    const host = document.getElementById('ca-add');
    host.dataset.ready = '1';
    host.innerHTML = `
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <input id="ca-q" class="tsi" autocomplete="off" placeholder="Scan, type a book (batman 25), or paste a PriceCharting link" style="flex:1;min-width:220px;font-size:14px;padding:10px"
          onkeydown="if(event.key==='Enter'){event.preventDefault();comicAdd.search(this.value)}">
        <button class="hbtn primary" onclick="comicAdd.search(document.getElementById('ca-q').value)">FIND</button>
        <button class="hbtn" id="ca-cam-btn" onclick="comicAdd.toggleCamera()">📷 CAMERA</button>
        <label class="hbtn" style="margin:0;cursor:pointer">📸 PHOTO<input type="file" accept="image/*" capture="environment" hidden onchange="comicAdd.photo(this.files[0]);this.value=''"></label>
        <a class="hbtn" href="https://www.pricecharting.com/category/comic-books" target="_blank" rel="noopener" onclick="this.href=comicAdd.pcSearchUrl(document.getElementById('ca-q').value)">PRICECHARTING ↗</a>
      </div>
      <div style="font:9px var(--font-mono);color:var(--dim);margin-top:4px">Can't find it? Tap PRICECHARTING ↗, find the book there, copy the page link, paste it in the box above and press FIND.</div>
      <video id="ca-video" playsinline muted hidden style="width:100%;max-height:240px;margin-top:8px;border-radius:8px;background:#000;object-fit:cover"></video>
      <div id="ca-photo" hidden style="display:flex;gap:8px;align-items:center;margin-top:8px"></div>
      <div id="ca-status" style="font:700 10px var(--font-mono);color:var(--dim);margin:8px 0;min-height:14px">Tap the cover in your hand to put it on the stack. Scan or tap again for another copy.</div>
      <div id="ca-nav"></div>
      <div id="ca-results"></div>
      <div id="ca-stack" style="margin-top:14px;border-top:1px solid var(--border);padding-top:10px"></div>
      <div id="ca-bar" hidden style="position:sticky;bottom:-14px;margin:10px -14px -14px;padding:8px 14px;background:var(--surf);border-top:1px solid var(--gold);display:flex;gap:8px;align-items:center;justify-content:space-between"></div>`;
  }
  const status = (msg, color = 'var(--dim)') => { const el = document.getElementById('ca-status'); if(el){ el.textContent = msg; el.style.color = color; } };

  // How many of this PriceCharting product we have: in stock, sold out, or none.
  function stockOf(productId){
    const mine = inv().filter(i => C.pcIdOf(i) === String(productId));
    const qty = mine.filter(i => String(i.status || 'in_stock') === 'in_stock').reduce((n, i) => n + (Number(typeof inventoryAvailableQuantity === 'function' ? inventoryAvailableQuantity(i) : i.qty) || 0), 0);
    return { qty, soldOut:!qty && mine.some(i => String(i.status) === 'sold') };
  }

  async function search(raw){
    const text = String(raw || '').trim();
    if(!text || S.busy) return;
    if(C.isBarcode(text)) return scanned(text.replace(/[\s-]/g, ''));
    if(C.pricechartingPageUrl(text)) return fromLink(text);
    S.pendingBarcode = S.pendingBarcode && document.getElementById('ca-q')?.dataset.barcodeSearch === text ? S.pendingBarcode : '';
    const parsed = C.parseSearch(text);
    if(!parsed.series) return status('Type the series and issue, e.g. batman 25', 'var(--gold)');
    const prefs = readJson(PREF_KEY, {});
    S.parsed = parsed;
    S.busy = true;
    status('Looking on PriceCharting for ' + parsed.series + (parsed.issue ? ' #' + parsed.issue : '') + (parsed.year ? ' (' + parsed.year + ')' : '') + '…', 'var(--gold)');
    try {
      const d = await post('/pricing/pricecharting/comic-sweep', { queries:C.searchQueries(parsed) });
      S.groups = C.groupProducts(d.products || [], { ...parsed, year:parsed.year || prefs[parsed.series.toLowerCase()] || '' });
      const n = S.groups.reduce((k, g) => k + g.items.length, 0);
      status(n ? n + ' cover' + (n === 1 ? '' : 's') + ' in ' + S.groups.length + ' volume' + (S.groups.length === 1 ? '' : 's') + (S.pendingBarcode ? ' -- tap the one you scanned and its barcode is remembered' : '') + '.'
        : 'Nothing on PriceCharting for that. Try fewer words, the series as printed on the cover, or add the year (e.g. batman 25 1987).', n ? 'var(--g)' : 'var(--gold)');
    } catch(e){ S.groups = []; status('PriceCharting search failed: ' + e.message, 'var(--red)'); }
    S.busy = false;
    paintResults();
    paintNav();
    markPhotoHint();
  }
  // ── PHOTO ── a picture of the cover: Claude reads what's printed (title,
  // issue, cover wording, barcode); PriceCharting is searched with it and the
  // matching cover is outlined. The store still taps the right one.
  function shrink(file){
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', .85)); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not open that picture')); };
      img.src = url;
    });
  }
  // The phone's own barcode reader on the photo (same as the live CAMERA).
  async function barsInPhoto(file){
    if(!('BarcodeDetector' in window)) return '';
    try {
      const bitmap = await createImageBitmap(file);
      const codes = await new BarcodeDetector({ formats:['upc_a', 'upc_e', 'ean_13'] }).detect(bitmap);
      bitmap.close?.();
      const main = codes.find(c => /^\d{12,13}$/.test(c.rawValue)), sup = codes.find(c => /^\d{5}$/.test(c.rawValue));
      return main ? main.rawValue.replace(/^0(?=\d{12}$)/, '') + (sup ? sup.rawValue : '') : (codes.find(c => /^\d{12,18}$/.test(c.rawValue))?.rawValue || '');
    } catch(_) { return ''; }
  }
  async function photo(file){
    if(!file || S.busy) return;
    const box = document.getElementById('ca-photo');
    try {
      status('Reading the cover…', 'var(--gold)');
      const [image, bars] = await Promise.all([shrink(file), barsInPhoto(file)]);
      if(box){ box.hidden = false; box.innerHTML = `<img src="${image}" alt="Your photo" style="width:72px;height:108px;object-fit:cover;border-radius:4px;border:2px solid var(--gold)"><span id="ca-photo-read" style="font:700 10px var(--font-mono);color:var(--dim)">Your photo</span>`; }
      const d = await post('/identify/comic', { image });
      const c = (d.comics || [])[0];
      const code = C.combinePhotoBarcode(bars, c?.barcode);
      if(code){ const label = document.getElementById('ca-photo-read'); if(label) label.textContent = 'Barcode: ' + code.slice(0, 12) + ' ' + code.slice(12); return scanned(code); }
      // Bars but no readable add-on and no title: the 12 digits still find
      // a book this store already has.
      if(!c && bars) return scanned(bars);
      if(!c){ status('Could not read a comic title on that photo. Try closer, straight on, with the logo and issue number showing.', 'var(--gold)'); return; }
      const read = c.series + (c.issue ? ' #' + c.issue : '') + (c.cover ? ' · ' + c.cover : '') + (c.publisher ? ' · ' + c.publisher : '') + (c.year ? ' · ' + c.year : '');
      const label = document.getElementById('ca-photo-read'); if(label) label.textContent = 'Read: ' + read;
      S.photoHint = C.photoCoverHint(c);
      const q = C.photoSearchText(c), input = document.getElementById('ca-q');
      if(input) input.value = q;
      await search(q);
    } catch(e){ status('Photo lookup failed: ' + e.message, 'var(--red)'); }
  }
  // Outline the cover(s) matching what the photo said (e.g. Cover K).
  function markPhotoHint(){
    const hint = S.photoHint; S.photoHint = null;
    if(!hint) return;
    let n = 0;
    S.groups.flatMap(g => g.items).forEach(p => {
      if(!C.coverMatchesHint(p.info.cover, hint)) return;
      n++;
      document.querySelectorAll(`#ca-results [data-pc="${CSS.escape(String(p.productId))}"]`).forEach(el => { el.style.borderColor = 'var(--gold)'; el.style.boxShadow = '0 0 0 3px var(--gold) inset'; });
    });
    if(n) status('Outlined in gold: the cover your photo matches. Compare and tap the right one.', 'var(--g)');
  }
  // A PriceCharting page link pasted in the box: that exact comic, ready to tap.
  async function resolvePc(link){
    const r = await wfetch('/pricing/pricecharting/resolve-url?url=' + encodeURIComponent(link));
    const d = await r.json().catch(() => ({}));
    if(!r.ok || d.ok === false || !d.product?.productId) throw new Error(d.error || 'HTTP ' + r.status);
    return { ...d.product, url:d.product.url || link };
  }
  async function fromLink(link){
    S.busy = true; S.parsed = null;
    status('Opening that PriceCharting page…', 'var(--gold)');
    try {
      S.groups = C.groupProducts([await resolvePc(link)], {});
      status(S.groups.length ? 'Found it on PriceCharting -- tap the cover to put it on the stack.' : 'That PriceCharting page is not a comic book.', S.groups.length ? 'var(--g)' : 'var(--gold)');
    } catch(e){ S.groups = []; status('Could not use that link: ' + e.message, 'var(--red)'); }
    S.busy = false;
    paintResults(); paintNav();
  }
  function paintNav(){
    const p = S.parsed, host = document.getElementById('ca-nav');
    if(!host) return;
    if(!p || !/^\d+$/.test(p.issue)){ host.innerHTML = ''; return; }
    const go = n => esc(JSON.stringify(p.series + ' ' + n + (p.year ? ' ' + p.year : '')));
    const prev = Number(p.issue) - 1, next = Number(p.issue) + 1;
    host.innerHTML = `<div style="display:flex;gap:6px;margin-bottom:8px">${prev >= 0 ? `<button class="hbtn" onclick='comicAdd.go(${go(prev)})'>◀ #${prev}</button>` : ''}<button class="hbtn" onclick='comicAdd.go(${go(next)})'>#${next} ▶</button><span style="font:9px var(--font-mono);color:var(--dim);align-self:center">same run, next issue -- for going through a stack in order</span></div>`;
  }
  function go(q){ const el = document.getElementById('ca-q'); if(el) el.value = q; search(q); }

  function tile(p){
    const s = stockOf(p.productId), img = p.imageUrl || S.images.get(String(p.productId)) || '';
    const badge = s.qty ? `<span style="color:var(--g)">${s.qty} in stock</span>` : s.soldOut ? '<span style="color:var(--red)">sold out</span>' : '<span style="color:var(--dim)">new to us</span>';
    return `<div style="display:grid;gap:3px;align-content:start"><button type="button" class="hbtn" data-pc="${esc(p.productId)}" onclick="comicAdd.pick('${esc(p.productId)}')" style="display:grid;gap:3px;padding:6px;margin:0;text-align:left;align-content:start;min-height:44px;${s.soldOut ? 'opacity:.6;' : ''}">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy" style="width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:4px;background:#050507">` : `<div class="ca-noimg" style="aspect-ratio:2/3;display:grid;place-items:center;border-radius:4px;background:var(--surf2);color:var(--dim);font-size:9px;padding:4px;text-align:center">${esc(p.info.cover || 'Regular cover')}</div>`}
      <span style="font-size:9px;line-height:1.3;color:var(--text);white-space:normal"><b>#${esc(p.info.issue)}</b> ${esc(p.info.cover || 'Regular cover')}</span>
      <span style="display:flex;justify-content:space-between;gap:4px;font:700 9px var(--font-mono)"><span style="color:var(--gold)">${p.price ? money(p.price) : 'no price'}</span>${badge}</span></button>${pcLinkHtml(p)}</div>`;
  }
  const pcLinkHtml = p => p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener" style="font:700 9px var(--font-mono);color:var(--purple);text-align:center;padding:4px">PriceCharting ↗</a>` : '';
  const coverHtml = (p, style) => {
    const img = p.imageUrl || S.images.get(String(p.productId)) || '';
    return img ? `<img src="${esc(img)}" alt="" loading="lazy" style="${style};object-fit:cover;border-radius:4px;background:#050507">` : `<div class="ca-noimg" style="${style};display:grid;place-items:center;border-radius:4px;background:var(--surf2);color:var(--dim);font-size:8px;text-align:center">no photo yet</div>`;
  };
  function paintResults(){
    const host = document.getElementById('ca-results');
    if(!host) return;
    host.innerHTML = S.groups.map(g => `<div style="margin-bottom:12px"><div style="font:900 10px var(--font-mono);color:var(--purple);letter-spacing:.5px;margin-bottom:6px">${esc(g.label.toUpperCase())} <span style="color:var(--dim)">· ${g.items.length}</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px">${g.items.map(tile).join('')}</div></div>`).join('');
    loadImages();
  }
  // PriceCharting's search has no pictures; the first covers get theirs one
  // at a time (each is a page fetch on PriceCharting's side).
  const imgRuns = { add:0, connect:0 };
  function loadImages(){ return loadCovers(S.groups.flatMap(g => g.items), 'add', '#ca-results', 'width:100%;aspect-ratio:2/3'); }
  async function loadCovers(products, view, root, style){
    const run = ++imgRuns[view];
    const want = products.filter(p => !p.imageUrl && !S.images.has(String(p.productId))).slice(0, 12);
    for(const p of want){
      if(run !== imgRuns[view] || S.view !== view) return;
      try {
        const r = await wfetch('/pricing/pricecharting/product/' + encodeURIComponent(p.productId), { cache:'force-cache' });
        const d = await r.json().catch(() => ({}));
        const url = d.product?.imageUrl || d.imageUrl || '';
        S.images.set(String(p.productId), url);
        if(url) document.querySelectorAll(`${root} [data-pc="${CSS.escape(String(p.productId))}"] .ca-noimg`).forEach(el => { el.outerHTML = `<img src="${esc(url)}" alt="" loading="lazy" style="${style};object-fit:cover;border-radius:4px;background:#050507">`; });
      } catch(_) { S.images.set(String(p.productId), ''); }
    }
  }
  function productById(id){ return S.groups.flatMap(g => g.items).find(p => String(p.productId) === String(id)); }
  function pick(id){
    const p = productById(id);
    if(!p) return;
    const r = C.addToStack(S.stack, { ...p, imageUrl:p.imageUrl || S.images.get(String(p.productId)) || '' }, { barcode:S.pendingBarcode });
    S.stack = r.stack; saveStack();
    if(S.pendingBarcode) rememberBarcode(S.pendingBarcode, r.line);
    S.pendingBarcode = '';
    if(S.parsed?.series && p.info.year){ const prefs = readJson(PREF_KEY, {}); prefs[S.parsed.series.toLowerCase()] = p.info.year; writeJson(PREF_KEY, prefs); }
    status('✓ ' + (p.info.series + ' #' + p.info.issue + (p.info.cover ? ' ' + p.info.cover : '')) + (r.added ? ' on the stack.' : ' -- now ' + r.line.qty + ' on the stack.'), 'var(--g)');
    paintStack();
    const q = document.getElementById('ca-q'); if(q){ q.select(); q.focus(); }
  }

  // ── Barcodes ──
  // A barcode this store already tied to a PriceCharting comic (an item, or
  // an earlier pick here) goes straight on the stack; else PriceCharting's
  // own barcode; else the series is found from our shelf and the issue from
  // the 5-digit add-on, and the pick is remembered for next time.
  function rememberBarcode(code, line){
    const memo = readJson(MEMO_KEY, {});
    memo[code] = { productId:line.productId, productName:line.productName, consoleName:line.consoleName, url:line.url, imageUrl:line.imageUrl, comicPrices:line.comicPrices };
    writeJson(MEMO_KEY, memo);
  }
  function productFromItem(i){
    const id = C.pcIdOf(i);
    return id ? { productId:id, productName:i.pricechartingProductName || i.name, consoleName:'Comic Books', url:i.providerUrl || '', imageUrl:typeof inventoryImageUrl === 'function' ? inventoryImageUrl(i) : (i.imageUrl || ''),
      comicPrices:i.pricechartingComicPrices || { ungraded:Number(i.market) || 0 } } : null;
  }
  function stackDirect(product, code, how){
    const r = C.addToStack(S.stack, product, { barcode:code });
    S.stack = r.stack; saveStack(); paintStack();
    const info = r.line.info;
    status('✓ ' + info.series + ' #' + info.issue + (info.cover ? ' ' + info.cover : '') + ' (' + how + ')' + (r.added ? '' : ' -- now ' + r.line.qty + ' on the stack'), 'var(--g)');
    const q = document.getElementById('ca-q'); if(q){ q.value = ''; q.focus(); }
  }
  async function scanned(code){
    const n = window.ArsCaBarcode?.normalizeBarcode?.(code) || null;
    const full = String(code).replace(/\D/g, '');
    const memo = readJson(MEMO_KEY, {})[full];
    if(memo) return stackDirect(memo, full, 'barcode you matched before');
    const known = full.length >= 12 ? inv().find(i => String(i.upc || i.barcode || '').replace(/\D/g, '') === full && C.pcIdOf(i)) : null;
    if(known && full.length === 17) return stackDirect(productFromItem(known), full, 'barcode on your shelf');
    if(full.length === 17){
      status('Checking PriceCharting for that barcode…', 'var(--gold)');
      try {
        const d = await post('/pricing/pricecharting/comics/by-upc', { items:[{ key:'scan', upc:full }] });
        const hit = d.products?.scan;
        if(hit?.ok && hit.product?.productId) return stackDirect(hit.product, full, 'PriceCharting barcode');
      } catch(_) {}
    }
    // Not known: the series from a book of ours with the same 12 digits, the issue from the add-on.
    const base = (n?.upcA || full.slice(0, 12));
    const cousin = inv().find(i => String(i.upc || i.barcode || '').replace(/\D/g, '').startsWith(base) && C.comicIdentity(i).series);
    const issue = full.length === 17 ? String(Number(full.slice(12, 15))) : '';
    S.pendingBarcode = full;
    if(cousin){
      const q = C.comicIdentity(cousin).series + (issue ? ' ' + issue : '');
      const el = document.getElementById('ca-q'); if(el){ el.value = q; el.dataset.barcodeSearch = q; }
      status('New barcode -- looks like ' + q + '. Pick the cover and the barcode is remembered.', 'var(--gold)');
      S.pendingBarcode = full;
      return search(q).then(() => { S.pendingBarcode = full; });
    }
    const el = document.getElementById('ca-q'); if(el){ el.value = ''; el.focus(); }
    status('New barcode' + (issue ? ' (issue #' + issue + ')' : '') + ' -- type the series and issue, pick the cover, and the barcode is remembered for next time.', 'var(--gold)');
  }

  // Camera (BarcodeDetector, where the browser has it). A USB gun just types
  // into the box and presses Enter.
  let cam = null;
  async function toggleCamera(){
    if(cam) return stopCamera();
    if(!navigator.mediaDevices?.getUserMedia || !('BarcodeDetector' in window)) return status('This browser has no camera barcode reader -- use a scanner gun or type the book.', 'var(--gold)');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1280 }, height:{ ideal:720 } }, audio:false });
      const video = document.getElementById('ca-video');
      video.srcObject = stream; video.hidden = false; await video.play();
      const supported = typeof BarcodeDetector.getSupportedFormats === 'function' ? await BarcodeDetector.getSupportedFormats().catch(() => []) : [];
      const formats = ['upc_a', 'upc_e', 'ean_13', 'ean_8'].filter(f => !supported.length || supported.includes(f));
      cam = { stream, detector:new BarcodeDetector(formats.length ? { formats } : undefined), last:'', lastAt:0 };
      document.getElementById('ca-cam-btn').textContent = '■ STOP CAMERA';
      status('Point the camera at the barcode. Comics: get the small 5-digit part too.', 'var(--g)');
      frame();
    } catch(e){ status(/denied|notallowed|permission/i.test(String(e?.name || e?.message)) ? 'Camera permission denied.' : 'Camera not available.', 'var(--gold)'); stopCamera(); }
  }
  async function frame(){
    if(!cam) return;
    const video = document.getElementById('ca-video');
    try {
      if(video.readyState >= 2){
        const codes = await cam.detector.detect(video);
        // A comic's add-on is read as a separate code by some cameras: join them.
        const main = codes.find(c => /^\d{12,13}$/.test(c.rawValue)), sup = codes.find(c => /^\d{5}$/.test(c.rawValue));
        const value = main ? main.rawValue.replace(/^0(?=\d{12}$)/, '') + (sup ? sup.rawValue : '') : (codes.find(c => /^\d{12,17}$/.test(c.rawValue))?.rawValue || '');
        const now = Date.now();
        if(value && !S.busy && (value !== cam.last || now - cam.lastAt > 2500)){ cam.last = value; cam.lastAt = now; await scanned(value); }
      }
    } catch(_) {}
    if(cam) requestAnimationFrame(frame);
  }
  function stopCamera(){
    if(!cam) return;
    cam.stream.getTracks().forEach(t => t.stop());
    cam = null;
    const video = document.getElementById('ca-video'); if(video){ video.pause(); video.srcObject = null; video.hidden = true; }
    const b = document.getElementById('ca-cam-btn'); if(b) b.textContent = '📷 CAMERA';
  }

  // ── The stack ──
  function paintStack(){
    const host = document.getElementById('ca-stack');
    if(!host) return;
    const t = C.stackTotals(S.stack);
    // Always in reach on a phone, however long the results are.
    const bar = document.getElementById('ca-bar');
    if(bar){ bar.hidden = !S.stack.length; bar.style.display = S.stack.length ? 'flex' : 'none';
      bar.innerHTML = `<b style="font:900 10px var(--font-mono);color:var(--gold)">STACK: ${t.books} book${t.books === 1 ? '' : 's'} · ${money(t.value)}</b><span style="display:flex;gap:6px"><button class="hbtn" style="margin:0" onclick="document.getElementById('ca-stack').scrollIntoView({behavior:'smooth'})">VIEW</button><button class="hbtn primary" style="margin:0" onclick="comicAdd.addAll()">ADD ALL</button></span>`; }
    if(!S.stack.length){ host.innerHTML = '<div style="font:9px var(--font-mono);color:var(--dim)">THIS STACK is empty. Books you tap or scan show up here; nothing goes into inventory until ADD ALL.</div>'; return; }
    const opts = sel => C.CONDITIONS.map(c => `<option${c === sel ? ' selected' : ''}>${c}</option>`).join('');
    host.innerHTML = `<div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
        <b style="font:900 11px var(--font-mono);color:var(--gold)">THIS STACK · ${t.books} book${t.books === 1 ? '' : 's'} · ${t.lines} cover${t.lines === 1 ? '' : 's'} · ${money(t.value)}</b>
        <span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font:9px var(--font-mono);color:var(--dim)">ALL:
          <select class="tsi" style="padding:4px;width:auto;margin:0" onchange="comicAdd.setAll('condition',this.value)"><option value="">condition…</option>${opts('')}</select>
          <input class="tsi" type="number" min="0" step="0.01" placeholder="cost each" style="width:90px;padding:4px;margin:0" onchange="comicAdd.setAll('cost',this.value)">
          <button class="hbtn" onclick="comicAdd.clear()">CLEAR</button>
          <button class="hbtn primary" id="ca-add-all" onclick="comicAdd.addAll()">ADD ALL ${t.books} TO INVENTORY</button></span></div>
      <div style="display:grid;gap:4px">${S.stack.map(l => {
        const k = esc(JSON.stringify(l.key)), info = l.info || {};
        return `<div style="display:grid;grid-template-columns:36px 1fr auto;gap:8px;align-items:center;border:1px solid var(--border);border-radius:6px;padding:4px 6px${l.error ? ';border-color:var(--red)' : ''}">
          ${l.imageUrl ? `<img src="${esc(l.imageUrl)}" alt="" style="width:36px;height:54px;object-fit:cover;border-radius:3px">` : '<div style="width:36px;height:54px;border-radius:3px;background:var(--surf2)"></div>'}
          <div style="min-width:0;font-size:10px;line-height:1.35"><b>${esc(info.series)} #${esc(info.issue)}</b>${info.year ? ` <span style="color:var(--dim)">(${esc(info.year)})</span>` : ''}<div style="color:var(--dim);font-size:9px">${esc(info.cover || 'Regular cover')}${l.barcode ? ' · barcode ' + esc(l.barcode) : ''}${l.error ? `<div style="color:var(--red)">${esc(l.error)}</div>` : ''}</div></div>
          <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
            <button class="hbtn" style="padding:3px 8px;margin:0" onclick='comicAdd.line(${k},{qty:${l.qty - 1}})' ${l.qty <= 1 ? 'disabled' : ''}>−</button>
            <input class="tsi" type="number" min="1" value="${l.qty}" style="width:52px;padding:4px;text-align:center;margin:0" onchange='comicAdd.line(${k},{qty:this.value})' aria-label="Copies">
            <button class="hbtn" style="padding:3px 8px;margin:0" onclick='comicAdd.line(${k},{qty:${l.qty + 1}})'>+</button>
            <select class="tsi" style="padding:4px;width:64px;margin:0" onchange='comicAdd.line(${k},{condition:this.value})' aria-label="Condition">${opts(l.condition)}</select>
            <input class="tsi" type="number" min="0" step="0.01" value="${l.cost === '' ? '' : l.cost}" placeholder="cost" style="width:72px;padding:4px;margin:0" onchange='comicAdd.line(${k},{cost:this.value})' aria-label="Cost each">
            <input class="tsi" type="number" min="0" step="0.01" value="${l.price || ''}" placeholder="price" title="Guide ${money(l.market)}; change it to lock this price" style="width:76px;padding:4px;margin:0" onchange='comicAdd.line(${k},{price:this.value})' aria-label="Price">
            <button class="hbtn" style="padding:3px 8px;margin:0;color:var(--red)" onclick='comicAdd.remove(${k})' aria-label="Remove">✕</button></div></div>`;
      }).join('')}</div>`;
  }
  function line(key, patch){ S.stack = C.updateLine(S.stack, key, patch); saveStack(); paintStack(); }
  function remove(key){ S.stack = C.removeLine(S.stack, key); saveStack(); paintStack(); }
  function setAll(field, value){ if(value === '' && field === 'condition') return; S.stack.slice().forEach(l => { S.stack = C.updateLine(S.stack, l.key, { [field]:value }); }); saveStack(); paintStack(); }
  function clear(){ if(S.stack.length && !confirm('Take all ' + C.stackTotals(S.stack).books + ' books off the stack? Nothing was added to inventory yet.')) return; S.stack = []; saveStack(); paintStack(); }

  async function addAll(){
    if(S.busy || !S.stack.length) return;
    S.busy = true;
    const btn = document.getElementById('ca-add-all'); if(btn) btn.disabled = true;
    const lines = S.stack.slice(), left = [];
    let joined = 0, created = 0, revived = 0, books = 0;
    for(let n = 0; n < lines.length; n++){
      const l = { ...lines[n], error:'' };
      status('Adding ' + (n + 1) + ' of ' + lines.length + '…', 'var(--gold)');
      try {
        const match = C.findInventoryMatch(l, inv());
        if(match){ await saveInventoryEdit(match.item, C.joinPatch(match, l)); joined++; if(match.revive) revived++; }
        else { await createInventoryRecord(C.newItemFromLine(l), {}); created++; }
        books += l.qty;
        if(l.barcode) shareBarcode(l);
      } catch(e){ l.error = 'Not added: ' + (e.message || e); left.push(l); }
    }
    S.stack = left; saveStack();
    try { if(typeof loadInventory === 'function') await loadInventory(); } catch(_) {}
    S.busy = false;
    status(books + ' book' + (books === 1 ? '' : 's') + ' added: ' + created + ' new, ' + joined + ' added to items you had' + (revived ? ' (' + revived + ' back from sold out)' : '') + '.' + (left.length ? ' ' + left.length + ' could not be added -- still on the stack.' : ''), left.length ? 'var(--gold)' : 'var(--g)');
    toast(books + ' comics added to inventory');
    paintStack(); paintResults(); paintUnlinkedCount();
  }
  // The Research scanner reads the same saved barcode matches (every device of the store).
  function shareBarcode(l){
    try {
      const n = window.ArsCaBarcode?.normalizeBarcode?.(l.barcode);
      if(!n || typeof barcodeLinkPutShared !== 'function' || typeof barcodeLinkId !== 'function') return;
      const now = new Date().toISOString();
      barcodeLinkPutShared({ id:barcodeLinkId(n), barcodePrimary:n.primary, barcodeSupplement:n.supplement || '', normalizedBarcode:n.cleaned, category:'comics', provider:'pricecharting',
        providerProductId:l.productId, title:l.productName, consoleName:l.consoleName, imageUrl:l.imageUrl || '', confirmed:true, confirmedAt:now, coverConfirmed:true, savedFrom:'add_comics' }).catch(() => {});
    } catch(_) {}
  }

  // ── CONNECT ──
  const PAGE = 12;
  function paintConnect(){
    const host = document.getElementById('ca-connect');
    const list = C.unlinkedComics(inv());
    const pages = Math.max(1, Math.ceil(list.length / PAGE));
    S.connect.page = Math.min(S.connect.page, pages - 1);
    const rows = list.slice(S.connect.page * PAGE, (S.connect.page + 1) * PAGE);
    const ready = rows.filter(i => S.connect.rows.get(i.id)?.best).length;
    host.innerHTML = `<div style="font:9px var(--font-mono);color:var(--dim);line-height:1.5;margin-bottom:8px">${list.length} comic${list.length === 1 ? '' : 's'} in stock with no PriceCharting link (presales and graded books are left out). Connected books get the daily price update. Nothing connects until you tap it.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
        <button class="hbtn primary" id="ca-find-page" onclick="comicAdd.findPage()">🔎 FIND MATCHES FOR THESE ${rows.length}</button>
        <button class="hbtn" onclick="comicAdd.connectBest()" ${ready ? '' : 'disabled'}>✓ CONNECT ${ready} BEST MATCH${ready === 1 ? '' : 'ES'}</button>
        <span style="flex:1"></span>
        <button class="hbtn" onclick="comicAdd.page(-1)" ${S.connect.page ? '' : 'disabled'}>◀</button>
        <span style="font:9px var(--font-mono);color:var(--dim)">page ${S.connect.page + 1} of ${pages}</span>
        <button class="hbtn" onclick="comicAdd.page(1)" ${S.connect.page < pages - 1 ? '' : 'disabled'}>▶</button></div>
      <div style="display:grid;gap:8px">${rows.map(connectRow).join('') || '<div style="color:var(--g);font:10px var(--font-mono)">Every comic in stock is connected. 🎉</div>'}</div>`;
    loadCovers(rows.flatMap(i => (S.connect.rows.get(i.id)?.ranked || []).map(r => r.product)), 'connect', '#ca-connect', 'width:64px;height:96px');
  }
  function connectRow(item){
    const st = S.connect.rows.get(item.id) || {};
    const img = typeof inventoryImageUrl === 'function' ? inventoryImageUrl(item) : '';
    const id = esc(JSON.stringify(String(item.id)));
    const cands = (st.ranked || []).map(({ product, score }, n) => {
      const info = C.parsePcName(product.productName, product.consoleName), best = st.best && n === 0;
      return `<div data-pc="${esc(product.productId)}" style="display:grid;grid-template-columns:64px 1fr;gap:6px;align-items:start">${coverHtml(product, 'width:64px;height:96px')}<div style="display:grid;gap:2px;min-width:0"><button type="button" class="hbtn" onclick='comicAdd.link(${id},${esc(JSON.stringify(String(product.productId)))})' style="display:grid;gap:2px;text-align:left;padding:6px;margin:0;${best ? 'border-color:var(--g);box-shadow:0 0 0 2px var(--g) inset' : ''}">
        <span style="font-size:10px"><b>${esc(info.series)} #${esc(info.issue)}</b> ${info.year ? '(' + esc(info.year) + ')' : ''}</span>
        <span style="font-size:9px;color:var(--dim)">${esc(info.cover || 'Regular cover')}</span>
        <span style="font:700 9px var(--font-mono)"><span style="color:var(--gold)">${C.productPrice(product) ? money(C.productPrice(product)) : 'no price'}</span> · ${st.exact && n === 0 ? '<span style="color:var(--g)">EXACT</span>' : st.pasted && n === 0 ? '<span style="color:var(--g)">YOUR LINK</span>' : best ? '<span style="color:var(--g)">BEST MATCH</span>' : score + '% fit'}</span><span style="font:900 9px var(--font-mono);color:var(--g)">TAP TO CONNECT</span></button>${pcLinkHtml(product)}</div></div>`;
    }).join('');
    const ident = C.comicIdentity(item);
    return `<div style="border:1px solid var(--border);border-radius:8px;padding:8px;display:grid;grid-template-columns:72px 1fr;gap:8px">
      ${img ? `<a href="${esc(img)}" target="_blank" rel="noopener" title="Our photo, full size"><img src="${esc(img)}" alt="Our copy" style="width:72px;height:108px;object-fit:cover;border-radius:4px"></a>` : '<div style="width:72px;height:108px;border-radius:4px;background:var(--surf2)"></div>'}
      <div style="min-width:0"><div style="font-size:10px;line-height:1.35"><b>${esc(item.name || 'Comic')}</b> <span style="color:var(--dim)">· ${Number(item.qty || 0)} in stock · ${typeof inventoryListPrice === 'function' ? money(inventoryListPrice(item)) : ''}</span></div>
        <div style="display:flex;gap:6px;margin:6px 0;flex-wrap:wrap"><input class="tsi" id="ca-cq-${esc(item.id)}" value="${esc(st.query || (ident.series + (ident.issue ? ' ' + ident.issue : '') + (ident.year ? ' ' + ident.year : '')))}" style="flex:1;min-width:160px;padding:5px;font-size:11px" onkeydown='if(event.key==="Enter")comicAdd.findOne(${id},this.value)'>
          <button class="hbtn" style="margin:0" onclick='comicAdd.findOne(${id},document.getElementById("ca-cq-"+${id}).value)'>${st.loading ? '…' : 'FIND'}</button></div>
        <div style="display:flex;gap:6px;margin:0 0 6px;flex-wrap:wrap;align-items:center"><a class="hbtn" style="margin:0" href="${esc(C.pricechartingSearchUrl(st.query || (ident.series + (ident.issue ? ' ' + ident.issue : ''))))}" target="_blank" rel="noopener">PRICECHARTING ↗</a>
          <input class="tsi" id="ca-cl-${esc(item.id)}" placeholder="or paste the PriceCharting page link" style="flex:1;min-width:160px;padding:5px;font-size:11px" onkeydown='if(event.key==="Enter")comicAdd.pasteOne(${id},this.value)' onpaste='setTimeout(()=>comicAdd.pasteOne(${id},this.value),0)'></div>
        ${st.error ? `<div style="font:9px var(--font-mono);color:var(--gold)">${esc(st.error)}</div>` : ''}
        ${cands ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px">${cands}</div>` : ''}</div></div>`;
  }
  const itemById = id => inv().find(i => String(i.id) === String(id));
  // The careful barcode / series+issue+cover check the price sync uses
  // first; then a PriceCharting search, ranked.
  async function exactFor(items){
    const out = new Map();
    for(let i = 0; i < items.length; i += 15){
      const batch = items.slice(i, i + 15);
      try {
        const d = await post('/pricing/pricecharting/comics/by-upc', { items:batch.map(it => {
          const id = C.comicIdentity(it), upc = String(it.upc || it.barcode || '').replace(/\D/g, '');
          return { key:String(it.id), upc:upc.length === 17 ? upc : '', series:id.series, issue:id.issue || '1', cover:id.cover };
        }) });
        Object.entries(d.products || {}).forEach(([k, v]) => { if(v?.ok && v.product?.productId) out.set(k, v.product); });
      } catch(_) {}
    }
    return out;
  }
  async function findOne(itemId, query, exact){
    const item = itemById(itemId);
    if(!item) return;
    const st = { ...(S.connect.rows.get(item.id) || {}), loading:true, error:'' };
    if(query != null) st.query = query;
    S.connect.rows.set(item.id, st); paintConnect();
    try {
      const ident = C.comicIdentity(item);
      const parsed = st.query ? C.parseSearch(st.query) : { series:ident.series, issue:ident.issue, year:ident.year };
      const want = { ...ident, series:parsed.series || ident.series, issue:parsed.issue || ident.issue, year:parsed.year || ident.year };
      const d = await post('/pricing/pricecharting/comic-sweep', { queries:C.searchQueries(want) });
      let ranked = C.rankCandidates(want, d.products || []);
      if(exact){ ranked = [{ product:exact, score:100 }, ...ranked.filter(r => String(r.product.productId) !== String(exact.productId))].slice(0, 6); }
      st.ranked = ranked; st.pasted = false; st.exact = !!exact; st.best = !!exact || C.clearCut(ranked);
      if(!ranked.length) st.error = 'No match on PriceCharting -- edit the words (series as on the cover, the issue, a year) and FIND again.';
    } catch(e){ st.error = 'Search failed: ' + e.message; }
    st.loading = false;
    S.connect.rows.set(item.id, st); paintConnect();
  }
  // A PriceCharting page the store found by eye becomes the top match; still
  // one tap to connect.
  async function pasteOne(itemId, text){
    const item = itemById(itemId), link = C.pricechartingPageUrl(text);
    if(!item) return;
    const st = { ...(S.connect.rows.get(item.id) || {}), error:'' };
    if(!link){ st.error = 'Paste a pricecharting.com/game/... page link.'; S.connect.rows.set(item.id, st); return paintConnect(); }
    st.loading = true; S.connect.rows.set(item.id, st); paintConnect();
    try {
      const product = await resolvePc(link);
      st.ranked = [{ product, score:100 }, ...(st.ranked || []).filter(r => String(r.product.productId) !== String(product.productId))].slice(0, 6);
      st.pasted = true; st.exact = false; st.best = true;
    } catch(e){ st.error = 'Could not use that link: ' + e.message; }
    st.loading = false; S.connect.rows.set(item.id, st); paintConnect();
  }
  async function findPage(){
    if(S.busy) return;
    S.busy = true;
    const list = C.unlinkedComics(inv()).slice(S.connect.page * PAGE, (S.connect.page + 1) * PAGE).filter(i => !S.connect.rows.get(i.id)?.ranked);
    const btn = document.getElementById('ca-find-page'); if(btn){ btn.disabled = true; btn.textContent = 'Checking barcodes…'; }
    const exact = await exactFor(list);
    for(const item of list) await findOne(item.id, null, exact.get(String(item.id)) || null);
    S.busy = false; paintConnect();
  }
  async function link(itemId, productId){
    const item = itemById(itemId), st = S.connect.rows.get(itemId) || {};
    const product = (st.ranked || []).find(r => String(r.product.productId) === String(productId))?.product;
    if(!item || !product) return;
    try {
      await saveInventoryEdit(item, C.linkPatch(product));
      S.connect.rows.delete(itemId);
      toast('Connected: ' + (item.name || 'comic') + ' → ' + product.productName);
      try { if(typeof loadInventory === 'function') await loadInventory(); } catch(_) {}
    } catch(e){ st.error = 'Could not save: ' + e.message; S.connect.rows.set(itemId, st); }
    paintConnect(); paintUnlinkedCount();
  }
  async function connectBest(){
    const list = C.unlinkedComics(inv()).slice(S.connect.page * PAGE, (S.connect.page + 1) * PAGE).filter(i => S.connect.rows.get(i.id)?.best);
    if(!list.length || !confirm('Connect ' + list.length + ' comic' + (list.length === 1 ? '' : 's') + ' to their best PriceCharting match (the green ones)?')) return;
    let ok = 0;
    for(const item of list){
      const top = S.connect.rows.get(item.id).ranked[0].product;
      try { await saveInventoryEdit(item, C.linkPatch(top)); S.connect.rows.delete(item.id); ok++; } catch(_) {}
    }
    try { if(typeof loadInventory === 'function') await loadInventory(); } catch(_) {}
    toast(ok + ' comics connected to PriceCharting');
    paintConnect(); paintUnlinkedCount();
  }
  function page(d){ S.connect.page = Math.max(0, S.connect.page + d); paintConnect(); }

  window.comicAdd = { open, close, show, search, go, pick, toggleCamera, line, remove, setAll, clear, addAll, findOne, findPage, pasteOne, photo, link, connectBest, page, pcSearchUrl:C.pricechartingSearchUrl, _state:S };
  window.openComicAdd = open;
})();
