// NEEDS ORDERING + SUPPLIER WARNINGS + PAST-DUE PRESALES (Orders tab). Store, 2026-12-29: "if people are going to
// start buying those things, I need to make sure I can fulfill them."
// - Needs ordering: sold BCW dropship lines and paid Penguin backlist lines not yet ordered (Worker /supplier/*).
// - Warnings: BCW scan / backlist file too old, so those items are request-only on the site.
// - Past-due presales (Got it / Didn't come / Still coming): taken off the Orders tab 2027-01-01 -- the store only
//   wants website orders there; Whatnot and eBay orders are checked on those sites.
(function(){
  'use strict';
  var esc = function(v){ return typeof escHtml === 'function' ? escHtml(v) : String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var GRACE_DAYS = 14, DAY = 86400000;
  var state = { lines: [], status: null, error: '', showOrdered: false };

  function fmtDate(iso){ if(!iso) return '—'; var d = new Date(iso); return isNaN(d) ? String(iso).slice(0, 10) : d.toLocaleDateString(); }
  function host(){ return document.getElementById('supplier-orders-panel'); }

  async function load(){
    var el = host(); if(!el) return;
    el.innerHTML = '<div class="ph">NEEDS ORDERING</div><div style="font:10px var(--font-mono);color:var(--dim)">Loading…</div>';
    try {
      var res = await storeWorkerFetch('/supplier/needs-ordering?store_id=' + encodeURIComponent(getActiveStoreId()));
      var data = await res.json();
      if(!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
      state.lines = data.lines || []; state.status = data.status || null; state.error = '';
    } catch(e) { state.error = e.message || String(e); }
    render();
  }

  function warningsHtml(st){
    if(!st) return '';
    var out = [];
    var b = st.bcw || {}, bl = st.backlist || {};
    if(b.listed && (b.ageDays == null || b.ageDays > b.freshDays)) out.push('<b>BCW supplies are request-only on the site.</b> Last BCW stock check: ' + (b.ageDays == null ? 'never' : b.ageDays + ' days ago') + ' (needs to be within ' + b.freshDays + '). ' + Number(b.buyable || 0) + ' of ' + Number(b.listed || 0) + ' are buyable.<br>Fix: on your computer, in Chrome signed into BCW, open the BCW Catalog collector &rarr; <b>Refresh collected products</b> &rarr; download the import CSV &rarr; dashboard <b>Supplies Import</b> &rarr; Preview &rarr; Import.');
    if(bl.ageDays == null || bl.ageDays > bl.freshDays) out.push('<b>The Penguin backlist is request-only on the site.</b> Last finished backlist file: ' + (bl.lastImportAt ? fmtDate(bl.lastImportAt) + ' (' + bl.ageDays + ' days ago)' : 'never') + ' (needs to be within ' + bl.freshDays + ' days).' + (bl.unfinishedImports ? ' ' + bl.unfinishedImports + ' import(s) started but never finished.' : '') + '<br>Fix: export the backlist metadata file from the PRH seller portal &rarr; <b>PRH BACKLIST CATALOG</b> &rarr; <b>IMPORT BACKLIST FILE</b>. Ratio / incentive covers stay request-only.');
    if(!out.length) return '<div style="font:10px/1.6 var(--font-mono);color:var(--g);margin-bottom:8px">BCW and Penguin backlist data are fresh: both are buyable on the site.</div>';
    return out.map(function(t){ return '<div style="font:11px/1.6 var(--font-mono);color:var(--gold);border:1px solid rgba(255,200,0,.35);border-radius:8px;padding:8px 10px;margin-bottom:8px">⚠ ' + t + '</div>'; }).join('');
  }

  function lineHtml(l){
    var ordered = !!l.orderedAt;
    return '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px;border:1px solid var(--border);border-radius:8px;opacity:' + (ordered ? .55 : 1) + '">' +
      '<input type="checkbox" class="so-pick" value="' + esc(l.key) + '" style="margin-top:3px">' +
      '<div style="flex:1;min-width:0;font:11px/1.5 var(--font-mono)">' +
      '<div style="color:var(--text);font-weight:800">' + esc(l.quantity) + ' × ' + esc(l.title || 'Item') + '</div>' +
      '<div style="color:var(--dim)">' + esc(l.supplier) + ' · ' + esc(l.codeLabel) + ' ' + (l.url ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.code || '?') + '</a>' : esc(l.code || '?')) + '</div>' +
      '<div style="color:var(--dim)">Order ' + esc(l.order || '—') + (l.customer ? ' · ' + esc(l.customer) : '') + ' · sold ' + esc(fmtDate(l.soldAt)) + '</div>' +
      (ordered ? '<div style="color:var(--g)">✓ Ordered ' + esc(fmtDate(l.orderedAt)) + '</div>' : '<div style="color:var(--red)">Not ordered yet</div>') +
      '</div></label>';
  }

  function pastDuePresales(){
    var now = Date.now();
    return (typeof all !== 'undefined' ? all : []).filter(function(i){
      var r = i.raw || {};
      if(!/^foc_presale/.test(String(r.source || i.source || ''))) return false;
      if(i.status !== 'presale' && r.status !== 'presale') return false;
      if(r.focReceivedAt || i.focReceivedAt) return false;
      var still = i.focStillComingUntil || r.focStillComingUntil;
      if(still && Date.parse(still) > now) return false;
      var on = String(r.onSaleDate || i.onSaleDate || '').slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(on) && now - Date.parse(on + 'T12:00:00Z') > GRACE_DAYS * DAY;
    }).map(function(i){
      var r = i.raw || {};
      var left = Number(i.qty ?? r.qty ?? 0) || 0, orig = Number(r.focPresaleOriginalQty || 0) || 0;
      return { item: i, left: left, sold: Math.max(0, orig - left), on: String(r.onSaleDate || '').slice(0, 10) };
    }).sort(function(a, b){ return (b.sold - a.sold) || (b.left - a.left) || a.on.localeCompare(b.on); });
  }

  function presaleHtml(rows){
    if(!rows.length) return '<div style="font:10px var(--font-mono);color:var(--g)">No past-due presales. Everything two weeks past its date has been sorted.</div>';
    var empty = rows.filter(function(r){ return r.left <= 0 && r.sold <= 0; }).length;
    return '<div style="font:10px/1.6 var(--font-mono);color:var(--dim);margin-bottom:8px">' + rows.length + ' presale record(s) are 2+ weeks past their date and never marked received. They no longer take new orders on the site. <b>Got it</b> = it came in (moves to stock). <b>Didn\'t come</b> = archive it (refund anyone who bought one in Orders). <b>Still coming</b> = keep selling 2 more weeks.</div>' +
      (empty ? '<button class="hbtn" style="margin-bottom:8px" onclick="supplierPresaleClearEmpty()">ARCHIVE ' + empty + ' WITH NONE LEFT AND NONE SOLD</button>' : '') +
      '<div style="display:grid;gap:6px">' + rows.slice(0, 150).map(function(r){
        var i = r.item;
        return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:7px;border:1px solid var(--border);border-radius:8px;font:11px/1.4 var(--font-mono)">' +
          '<div style="flex:1;min-width:200px"><div style="color:var(--text)">' + esc(i.name) + '</div><div style="color:var(--dim)">On sale ' + esc(r.on) + ' · ' + r.left + ' left' + (r.sold ? ' · <span style="color:var(--red)">' + r.sold + ' sold: buyers waiting</span>' : '') + '</div></div>' +
          '<button class="fb" style="color:var(--g)" onclick="supplierPresaleAction(\'' + esc(i.id) + '\',\'got\')">GOT IT</button>' +
          '<button class="fb" style="color:var(--red)" onclick="supplierPresaleAction(\'' + esc(i.id) + '\',\'none\')">DIDN\'T COME</button>' +
          '<button class="fb" onclick="supplierPresaleAction(\'' + esc(i.id) + '\',\'still\')">STILL COMING</button></div>';
      }).join('') + '</div>' + (rows.length > 150 ? '<div style="font:10px var(--font-mono);color:var(--dim);margin-top:6px">Showing 150 of ' + rows.length + '.</div>' : '');
  }

  function render(){
    var el = host(); if(!el) return;
    var open = state.lines.filter(function(l){ return !l.orderedAt; });
    var shown = state.showOrdered ? state.lines : open;
    el.innerHTML = '<div class="ph">NEEDS ORDERING <span style="font-size:9px;color:' + (open.length ? 'var(--red)' : 'var(--dim)') + '">' + open.length + ' to order</span></div>' +
      '<div style="font:10px/1.6 var(--font-mono);color:var(--dim);margin-bottom:8px">Sold BCW supplies and paid Penguin backlist books are not on your shelf: order them from the supplier, then mark them ordered. Penguin lines also ride the weekly PRH order file and get marked when you submit it.</div>' +
      warningsHtml(state.status) +
      (state.error ? '<div style="color:var(--red);font:10px var(--font-mono)">' + esc(state.error) + '</div>' : '') +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
      '<button class="hbtn" onclick="supplierOrdersMark(true)">MARK SELECTED ORDERED</button>' +
      '<button class="hbtn" onclick="supplierOrdersMark(false)">NOT ORDERED</button>' +
      '<button class="hbtn" onclick="supplierOrdersCopy()">COPY ORDER LIST</button>' +
      '<button class="hbtn" onclick="supplierOrdersToggle()">' + (state.showOrdered ? 'HIDE ORDERED' : 'SHOW ORDERED TOO') + '</button>' +
      '<button class="hbtn" onclick="renderSupplierOrders()">REFRESH</button></div>' +
      '<div style="display:grid;gap:6px">' + (shown.length ? shown.map(lineHtml).join('') : '<div style="font:10px var(--font-mono);color:var(--g)">Nothing to order right now.</div>') + '</div>';
    // Store, 2027-01-01: "I only want website orders there. I check whatnot ebay for those orders." The past-due
    // presale list (Got it / Didn't come / Still coming) is no longer shown on the Orders tab.
  }

  window.renderSupplierOrders = load;
  window.supplierOrdersToggle = function(){ state.showOrdered = !state.showOrdered; render(); };
  window.supplierOrdersMark = async function(ordered){
    var keys = Array.prototype.map.call(document.querySelectorAll('.so-pick:checked'), function(c){ return c.value; });
    if(!keys.length){ toast_dash('Tick the lines first'); return; }
    try {
      var res = await storeWorkerFetch('/supplier/needs-ordering/mark', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ storeId: getActiveStoreId(), keys: keys, ordered: ordered }) });
      var data = await res.json(); if(!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
      toast_dash((ordered ? 'Marked ordered: ' : 'Back on the list: ') + data.updated);
      load();
    } catch(e) { toast_dash('Could not save: ' + (e.message || e)); }
  };
  window.supplierOrdersCopy = function(){
    var open = state.lines.filter(function(l){ return !l.orderedAt; });
    var bySupplier = {};
    open.forEach(function(l){ (bySupplier[l.supplier] = bySupplier[l.supplier] || []).push(l.quantity + ' x ' + (l.code || '?') + '  ' + l.title + '  (order ' + (l.order || '-') + ')'); });
    var text = Object.keys(bySupplier).map(function(s){ return s + ':\n' + bySupplier[s].join('\n'); }).join('\n\n') || 'Nothing to order.';
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function(){ toast_dash('Order list copied'); }).catch(function(){ window.prompt('Copy this:', text); });
  };
  window.supplierPresaleAction = async function(id, action){
    var item = (typeof all !== 'undefined' ? all : []).find(function(i){ return i.id === id; });
    if(!item) return;
    var now = new Date(), patch;
    if(action === 'got') patch = { status:'in_stock', lifecycle:'in_stock', focReceivedAt: now.toISOString() };
    else if(action === 'still') patch = { focStillComingUntil: new Date(now.getTime() + GRACE_DAYS * DAY).toISOString() };
    else {
      var r = item.raw || {}, sold = Math.max(0, (Number(r.focPresaleOriginalQty || 0) || 0) - (Number(item.qty || 0) || 0));
      if(sold && !confirm(sold + ' copy/copies of this sold. Archive it? Refund those buyers from Orders.')) return;
      patch = { status:'archived', lifecycle:'archived', archivedAt: now.toISOString(), archiveReason:'Presale never arrived' };
    }
    try {
      await saveInventoryEdit(item, patch);
      Object.assign(item, patch); if(item.raw) Object.assign(item.raw, patch);
      toast_dash(action === 'got' ? 'Moved to stock' : action === 'still' ? 'Selling 2 more weeks' : 'Archived');
      render();
    } catch(e) { toast_dash('Could not save: ' + (e.message || e)); }
  };
  window.supplierPresaleClearEmpty = async function(){
    var rows = pastDuePresales().filter(function(r){ return r.left <= 0 && r.sold <= 0; });
    if(!rows.length || !confirm('Archive ' + rows.length + ' past-due presale record(s) with none left and none sold?')) return;
    var done = 0, now = new Date().toISOString();
    for(var k = 0; k < rows.length; k++){
      var patch = { status:'archived', lifecycle:'archived', archivedAt: now, archiveReason:'Presale never arrived (none left, none sold)' };
      try { await saveInventoryEdit(rows[k].item, patch); Object.assign(rows[k].item, patch); if(rows[k].item.raw) Object.assign(rows[k].item.raw, patch); done++; } catch(e) {}
    }
    toast_dash('Archived ' + done);
    render();
  };
})();
