// COMIC PROFIT BY ISSUE (Reports tab). Store, 2027-01-02: "build the profit page.. plus what ratio are still available
// per each issue so we know". Reads Worker /reports/comic-profit (scripts/comic-profit.mjs) when the button is pressed,
// then filters on the phone: paid off, paid by ratios, behind, no sales, upcoming, ratio covers still here.
(function(){
  'use strict';
  var esc = function(v){ return typeof escHtml === 'function' ? escHtml(v) : String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var state = { data: null, error: '', loading: false, filter: 'all', q: '', open: {} };
  var VERDICT = {
    'paid': ['PAID OFF', 'var(--g)'],
    'ratio-paid': ['PAID BY RATIOS', '#ffc800'],
    'behind': ['BEHIND', '#ff6b6b'],
    'no-sales': ['NO SALES YET', '#ff6b6b'],
    'upcoming': ['NOT OUT YET', 'var(--dim)']
  };
  var FILTERS = [['all','ALL'],['ratio-left','RATIOS STILL HERE'],['paid','PAID OFF'],['ratio-paid','PAID BY RATIOS'],['behind','BEHIND'],['no-sales','NO SALES'],['upcoming','NOT OUT YET'],['sold-out','SOLD OUT']];

  function $(n){ var v = Number(n || 0); return (v < 0 ? '-' : '') + '$' + Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function signed(n){ return (Number(n) > 0 ? '+' : '') + $(n); }
  function host(){ return document.getElementById('comic-profit-panel'); }
  function fmtDate(d){ if(!d) return '—'; var x = new Date(String(d).slice(0,10) + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' }); }

  async function load(){
    state.loading = true; state.error = ''; render();
    try {
      var res = await storeWorkerFetch('/reports/comic-profit?store_id=' + encodeURIComponent(getActiveStoreId()), { cache:'no-store' });
      var data = await res.json();
      if(!res.ok || !data.ok) throw new Error(data.error || ('HTTP ' + res.status));
      state.data = data;
    } catch(e) { state.error = e.message || String(e); }
    state.loading = false; render();
  }

  function visible(){
    var rows = (state.data && state.data.issues) || [];
    var q = state.q.trim().toLowerCase();
    return rows.filter(function(r){
      if(q && String(r.issue || '').toLowerCase().indexOf(q) < 0 && String(r.publisher || '').toLowerCase().indexOf(q) < 0) return false;
      if(state.filter === 'all') return true;
      if(state.filter === 'ratio-left') return r.ratioLeft > 0;
      if(state.filter === 'sold-out') return soldOut(r);
      return r.verdict === state.filter;
    });
  }

  function soldOut(r){ return r.verdict !== 'upcoming' && !(r.onHand > 0) && r.sold > 0; }
  function ratiosHtml(r){
    var here = r.verdict === 'upcoming' ? ' COMING' : ' HERE';
    if(!r.ratios || !r.ratios.length) return '<div style="font-size:10px;color:var(--dim)">No ratio covers ordered on this issue.</div>';
    return r.ratios.map(function(x){
      var tag = x.left > 0 ? '<b style="color:var(--g)">' + x.left + here + '</b>' + (x.price ? ' · ' + $(x.price) + ' each' : '') : '<span style="color:var(--dim)">none left</span>';
      return '<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-top:1px dashed var(--border);font-size:10px"><span><b>' + esc(x.ratio) + '</b> ' + esc(x.cover) + '</span><span style="white-space:nowrap">ordered ' + x.ordered + ' · sold ' + x.sold + ' · ' + tag + '</span></div>';
    }).join('');
  }

  function rowHtml(r){
    var v = VERDICT[r.verdict] || ['', 'var(--dim)'];
    var open = !!state.open[r.id];
    var upcoming = r.verdict === 'upcoming';
    var netColor = upcoming ? 'var(--dim)' : (r.net >= 0 ? 'var(--g)' : '#ff6b6b');
    var ratioNote = r.ratioLeft > 0 ? ' · <b style="color:#ffc800">' + r.ratioLeft + ' ratio cover' + (r.ratioLeft === 1 ? '' : 's') + (upcoming ? ' coming' : ' here') + '</b>' : '';
    return '<div style="border:1px solid var(--border);border-radius:8px;padding:9px 10px;margin-bottom:7px">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;cursor:pointer" onclick="comicProfitToggle(' + esc(JSON.stringify(String(r.id))) + ')">'
      + '<div><div style="font-size:12px;color:var(--text);font-weight:700">' + esc(r.issue || 'Untitled') + '</div>'
      + '<div style="font-size:9px;color:var(--dim)">' + esc(r.publisher || '') + ' · on sale ' + esc(fmtDate(r.onSale)) + ratioNote + '</div></div>'
      + '<div style="text-align:right;white-space:nowrap"><div style="font-size:9px;font-weight:700;color:' + v[1] + '">' + v[0] + '</div><div style="font-size:13px;font-weight:700;color:' + netColor + '">' + (upcoming ? 'paid ' + $(r.spent) : signed(r.net)) + '</div>'
      + (soldOut(r) ? '<div style="font-size:9px;font-weight:700;color:var(--g)">SOLD OUT</div>' : '<div style="font-size:10px;color:var(--dim)">' + r.onHand + ' left · <b style="color:var(--text)">' + $(r.onHandValue) + '</b></div>') + '</div></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:4px;margin-top:6px;font-size:10px;color:var(--dim)">'
      + '<span>Cost <b style="color:var(--text)">' + $(r.spent) + '</b>' + (r.costEstimated ? '*' : '') + '</span>'
      + '<span>Ordered <b style="color:var(--text)">' + r.ordered + '</b></span>'
      + '<span>Sold <b style="color:var(--text)">' + r.sold + '</b> for <b style="color:var(--text)">' + $(r.revenue) + '</b></span>'
      + '<span>Ratios sold <b style="color:var(--text)">' + $(r.ratioRevenue) + '</b></span>'
      + (r.soldNoPrice ? '<span>Sold, no price <b style="color:var(--text)">' + r.soldNoPrice + '</b></span>' : '')
      + '</div>'
      + (open ? '<div style="margin-top:7px">' + ratiosHtml(r) + '</div>' : (r.ratios && r.ratios.length ? '<div style="font-size:9px;color:var(--dim);margin-top:4px">Tap to see ratio covers</div>' : ''))
      + '</div>';
  }

  function render(){
    var el = host(); if(!el) return;
    var head = '<div class="ph">COMIC PROFIT BY ISSUE</div>';
    if(!state.data){
      el.innerHTML = head + '<div style="font:10px var(--font-mono);color:var(--dim);line-height:1.6;margin-bottom:8px">Each comic you ordered: what it cost, what sold, how much the ratio covers brought in, what’s left, and which ratio covers are still here to sell.</div>'
        + (state.error ? '<div style="color:#ff6b6b;font-size:11px;margin-bottom:8px">Could not load: ' + esc(state.error) + '</div>' : '')
        + '<button class="hbtn" onclick="comicProfitLoad()"' + (state.loading ? ' disabled' : '') + '>' + (state.loading ? 'LOADING…' : 'LOAD COMIC PROFIT') + '</button>';
      return;
    }
    var t = state.data.totals || {};
    var rows = visible();
    var tile = function(label, val, color){ return '<div style="border:1px solid var(--border);border-radius:8px;padding:8px"><div style="font-size:9px;color:var(--dim)">' + label + '</div><div style="font-size:14px;font-weight:700;color:' + (color || 'var(--text)') + '">' + val + '</div></div>'; };
    el.innerHTML = head
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px;margin-bottom:8px">'
      + tile('SPENT (issues out)', $(t.spent)) + tile('SOLD', $(t.revenue)) + tile('FROM RATIOS', $(t.ratioRevenue), '#ffc800')
      + tile('NET SO FAR', signed(t.net), t.net >= 0 ? 'var(--g)' : '#ff6b6b') + tile('STILL ON HAND', $(t.onHandValue))
      + tile('RATIO COVERS (HERE + COMING)', String(t.ratioLeft || 0), '#ffc800') + '</div>'
      + '<div style="font:10px var(--font-mono);color:var(--dim);margin-bottom:8px">' + (t.paid || 0) + ' paid off · ' + (t.ratioPaid || 0) + ' paid by ratios · ' + (t.behind || 0) + ' behind · ' + (t.noSales || 0) + ' no sales · ' + (t.upcoming || 0) + ' not out yet</div>'
      + '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px">' + FILTERS.map(function(f){ return '<button class="hbtn" style="' + (state.filter === f[0] ? 'color:var(--g);border-color:var(--g)' : '') + '" onclick="comicProfitFilter(\'' + f[0] + '\')">' + f[1] + '</button>'; }).join('') + '</div>'
      + '<div style="display:flex;gap:6px;margin-bottom:8px"><input class="tsi" id="comic-profit-q" placeholder="Search an issue or publisher" value="' + esc(state.q) + '" oninput="comicProfitSearch(this.value)" style="margin:0;flex:1"><button class="hbtn" onclick="comicProfitLoad()">REFRESH</button></div>'
      + '<div id="comic-profit-rows">' + rowsHtml(rows) + '</div>'
      + '<div style="font:9px var(--font-mono);color:var(--dim);line-height:1.6;margin-top:8px">Sales are register, eBay and website sales. Whatnot sales that weren’t rung up have no price, so they show as “sold, no price” and the issue looks worse than it is. Fees aren’t taken out. * no cost recorded, so half the cover price is used.</div>';
  }
  function rowsHtml(rows){
    if(!rows.length) return '<div style="font-size:11px;color:var(--dim)">Nothing matches.</div>';
    var shown = rows.slice(0, 150);
    return shown.map(rowHtml).join('') + (rows.length > shown.length ? '<div style="font-size:10px;color:var(--dim)">Showing 150 of ' + rows.length + '. Search to narrow it down.</div>' : '');
  }

  window.renderComicProfit = function(){ if(!host()) return; render(); };
  window.comicProfitLoad = load;
  window.comicProfitFilter = function(f){ state.filter = f; render(); };
  window.comicProfitSearch = function(v){ state.q = String(v || ''); var box = document.getElementById('comic-profit-rows'); if(box) box.innerHTML = rowsHtml(visible()); };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ if(host() && !state.data) render(); }, { once:true }); else if(host()) render();
  window.comicProfitToggle = function(id){ state.open[id] = !state.open[id]; var box = document.getElementById('comic-profit-rows'); if(box) box.innerHTML = rowsHtml(visible()); };
})();
