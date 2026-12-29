// ADD COMICS (store, 2026-12-26): "easy to find and add books ... easy to find
// and connect to PriceCharting, especially for non new release books", from
// one book up to a whole collection, cost left blank.
// The pure parts: what to search, how PriceCharting names a comic, the volumes
// a search finds, the stack being added, which inventory item a book joins,
// and the connect queue's suggestions. scripts/comic-add.js draws the screen.
(function(root, factory){
  const api = factory();
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.ArsCaComicAdd = api;
})(typeof self !== 'undefined' ? self : this, function(){
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const norm = s => clean(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[’'`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'vol', 'volume', 'comic', 'comics', 'book', 'books']);
  const words = s => norm(s).split(' ').filter(w => w && !STOP.has(w));

  // "batman 25", "Batman #25 1987", "amazing spider-man 300", "x-men 1 2024".
  // The issue is the last number that isn't a year; a year (1930-2039) as
  // well as an issue picks the volume.
  function parseSearch(raw){
    const text = clean(raw).replace(/[#№]/g, ' # ');
    const tokens = text.split(' ').filter(Boolean);
    let issue = '', year = '';
    const isYear = t => /^(19[3-9]\d|20[0-3]\d)$/.test(t);
    const isIssue = t => /^\d{1,4}(\.\d+)?[a-z]?$/i.test(t);
    for(let i = tokens.length - 1; i >= 0; i--){
      const t = tokens[i].replace(/^\(|\)$/g, '');
      if(!year && isYear(t) && tokens.slice(0, i).some(x => isIssue(x.replace(/^#/, '')) && !isYear(x))){ year = t; tokens.splice(i, 1); continue; }
      if(!issue && isIssue(t) && (!isYear(t) || tokens[i - 1] === '#')){ issue = t.replace(/^0+(?=\d)/, ''); tokens.splice(i, 1); if(tokens[i - 1] === '#') tokens.splice(i - 1, 1); break; }
    }
    const series = clean(tokens.filter(t => t !== '#').join(' ')).replace(/[,\-–:]+$/, '').trim();
    return { series, issue, year, raw:clean(raw) };
  }
  // What to ask PriceCharting: a few wordings, so a back issue whose volume
  // isn't PriceCharting's top answer still comes back.
  function searchQueries(parsed){
    const { series, issue, year } = parsed || {};
    if(!series) return [];
    if(!issue) return [series, series + ' #1'];
    const q = [series + ' #' + issue, series + ' ' + issue];
    if(year) q.unshift(series + ' #' + issue + ' (' + year + ')');
    return [...new Set(q)];
  }
  const isBarcode = raw => /^\d{12,17}$/.test(String(raw || '').replace(/[\s-]/g, ''));

  // PriceCharting names a comic "Series [Cover] #Issue (Year)" on a "Comic
  // Books Series" page; the year tells volumes apart (Batman 1940 / 2016).
  function parsePcName(name, consoleName){
    const n = clean(name);
    const m = n.match(/^(.*?)\s*(?:\[([^\]]*)\])?\s*#\s*([^\s(]+)\s*(?:\((\d{4})\))?\s*(.*)$/);
    const fromConsole = clean(String(consoleName || '').replace(/^comic books\s*/i, ''));
    if(!m) return { series:fromConsole || n.replace(/\s*\(\d{4}\)\s*$/, ''), cover:'', issue:'', year:(n.match(/\((\d{4})\)/) || [])[1] || '', extra:'' };
    return { series:clean(m[1]) || fromConsole, cover:clean(m[2]), issue:clean(m[3]), year:m[4] || '', extra:clean(m[5]) };
  }
  const isComicProduct = p => /^comic books\b/i.test(String(p?.consoleName || ''));
  const productPrice = p => { const v = Number(p?.comicPrices?.ungraded ?? p?.prices?.ungraded ?? 0); return v > 0 ? Math.round(v * 100) / 100 : 0; };

  // Search results as volumes: the asked-for issue first, the plain cover
  // first in each, then the variants. Not comics, and other issues when one
  // was asked for, are left out.
  function groupProducts(products, parsed = {}){
    const wantIssue = String(parsed.issue || '').toLowerCase();
    const wantYear = String(parsed.year || '');
    const want = words(parsed.series);
    const seen = new Set(), groups = new Map();
    for(const p of products || []){
      const id = String(p?.productId || '');
      if(!id || seen.has(id) || !isComicProduct(p)) continue;
      seen.add(id);
      const info = parsePcName(p.productName, p.consoleName);
      if(wantIssue && String(info.issue).toLowerCase() !== wantIssue) continue;
      const have = new Set(words(info.series));
      const seriesHits = want.filter(w => have.has(w)).length;
      if(want.length && !seriesHits) continue;
      const key = norm(info.series) + '|' + info.year;
      if(!groups.has(key)) groups.set(key, { key, series:info.series, year:info.year, label:info.series + (info.year ? ' (' + info.year + ')' : ''), items:[],
        fit:(want.length ? seriesHits / Math.max(want.length, have.size) : 0) + (wantYear && info.year === wantYear ? 1 : 0) });
      groups.get(key).items.push({ ...p, info, price:productPrice(p) });
    }
    const list = [...groups.values()];
    for(const g of list) g.items.sort((a, b) => (a.info.cover ? 1 : 0) - (b.info.cover ? 1 : 0) || a.info.cover.localeCompare(b.info.cover) || String(a.info.issue).localeCompare(String(b.info.issue), undefined, { numeric:true }));
    return list.sort((a, b) => b.fit - a.fit || (Number(b.year) || 0) - (Number(a.year) || 0) || a.label.localeCompare(b.label));
  }

  // ── The stack ──
  const CONDITIONS = ['NM', 'VF', 'FN', 'VG', 'G', 'FR', 'PR'];
  const lineKey = (productId, condition) => String(productId) + '|' + String(condition || 'NM');
  function addToStack(stack, product, opts = {}){
    const condition = opts.condition || 'NM';
    const key = lineKey(product.productId, condition);
    const lines = stack.slice();
    const at = lines.findIndex(l => l.key === key);
    if(at >= 0){
      const l = { ...lines[at], qty:lines[at].qty + 1 };
      if(opts.barcode && !l.barcode) l.barcode = opts.barcode;
      lines[at] = l;
      return { stack:lines, line:l, added:false };
    }
    const info = product.info || parsePcName(product.productName, product.consoleName);
    const line = { key, productId:String(product.productId), productName:product.productName || '', consoleName:product.consoleName || '', url:product.url || '',
      imageUrl:product.imageUrl || '', comicPrices:product.comicPrices || {}, info, qty:1, condition, cost:'', price:productPrice(product), market:productPrice(product),
      barcode:opts.barcode || '' };
    lines.unshift(line);
    return { stack:lines, line, added:true };
  }
  function updateLine(stack, key, patch){
    return stack.map(l => {
      if(l.key !== key) return l;
      const next = { ...l, ...patch };
      if('qty' in patch) next.qty = Math.max(1, Math.min(999, Math.floor(Number(patch.qty) || 1)));
      if('cost' in patch) next.cost = patch.cost === '' || patch.cost == null ? '' : Math.max(0, Math.round(Number(patch.cost) * 100) / 100) || 0;
      if('price' in patch) next.price = Math.max(0, Math.round(Number(patch.price) * 100) / 100) || 0;
      if('condition' in patch){ next.condition = CONDITIONS.includes(patch.condition) ? patch.condition : 'NM'; next.key = lineKey(next.productId, next.condition); }
      return next;
    }).reduce((out, l) => { const dup = out.find(o => o.key === l.key); if(dup){ dup.qty += l.qty; return out; } out.push({ ...l }); return out; }, []);
  }
  const removeLine = (stack, key) => stack.filter(l => l.key !== key);
  function stackTotals(stack){
    const books = stack.reduce((n, l) => n + l.qty, 0);
    const value = stack.reduce((n, l) => n + l.qty * (Number(l.price) || 0), 0);
    return { lines:stack.length, books, value:Math.round(value * 100) / 100 };
  }

  // ── Which inventory item a book joins ──
  // The same PriceCharting product (so the same cover), raw, in the same
  // condition. In stock first; else a sold-out one comes back (its sales and
  // history stay together) rather than a second row. Graded copies, presale
  // placeholders and archived items never take a copy.
  const pcIdOf = i => String(i?.pricechartingProductId || i?.providerProductId || i?.comicMetadata?.pricechartingProductId || i?.externalRefs?.pricechartingProductId || '').trim();
  const isGraded = i => !!(i?.isSlabbed || i?.is_slabbed || i?.grader || i?.cert_number || i?.certNumber || i?.comicMetadata?.isSlabbed);
  const statusOf = i => String(i?.lifecycle || i?.status || 'in_stock').toLowerCase();
  function findInventoryMatch(line, items){
    const mine = (items || []).filter(i => pcIdOf(i) === String(line.productId) && !isGraded(i) && String(i.condition || 'NM') === String(line.condition || 'NM')
      && !/^foc_presale/.test(String(i.source || i.raw?.source || '')) && !['presale', 'archived', 'deleted', 'returned'].includes(statusOf(i)));
    const stocked = mine.find(i => statusOf(i) === 'in_stock');
    if(stocked) return { item:stocked, revive:false };
    const sold = mine.filter(i => statusOf(i) === 'sold').sort((a, b) => String(b.soldAt || b.updatedAt || '').localeCompare(String(a.soldAt || a.updatedAt || '')))[0];
    return sold ? { item:sold, revive:true } : null;
  }
  // A new inventory item for a line. No cost unless one was typed; the price
  // follows the PriceCharting guide unless it was changed here (then locked).
  function newItemFromLine(line, now = new Date().toISOString()){
    const info = line.info || parsePcName(line.productName, line.consoleName);
    // The year tells volumes apart: "Batman (1987) #25", not two "Batman #25".
    const name = clean(info.series + (info.year ? ' (' + info.year + ')' : '') + ' #' + info.issue + (info.cover ? ' -- ' + info.cover : '')) || line.productName;
    const locked = Number(line.price) > 0 && Math.abs(Number(line.price) - Number(line.market || 0)) >= 0.01;
    const item = {
      name, title:name, category:'Comic', condition:line.condition || 'NM', qty:line.qty,
      series:info.series, issue:info.issue, issueNumber:info.issue, year:info.year || '', variant:info.cover || '',
      comicMetadata:{ series:info.series + (info.year ? ' (' + info.year + ')' : ''), seriesName:info.series, year:info.year || '', number:info.issue, coverName:info.cover || '', pricechartingProductId:line.productId },
      pricechartingProductId:line.productId, pricechartingProductName:line.productName, providerUrl:line.url || '',
      pricechartingComicPrices:line.comicPrices || {}, market:Number(line.market) || 0, marketPrice:Number(line.market) || 0,
      priceSource:'PriceCharting', marketPriceSource:'PriceCharting raw guide', lastPriceUpdate:now, priceUpdatedAt:now,
      ...(line.imageUrl ? { imageUrl:line.imageUrl, thumbnail:line.imageUrl, coverImageUrl:line.imageUrl, imageSource:'PriceCharting' } : {}),
      ...(line.barcode ? { upc:line.barcode, barcode:line.barcode } : {}),
      ...(line.cost !== '' && line.cost != null ? { cost:Number(line.cost) || 0 } : {}),
      ...(locked ? { priceOverride:Number(line.price), listPrice:Number(line.price), salePrice:Number(line.price) } : {}),
      addedVia:'add_comics',
    };
    return item;
  }
  // The change for an item a line joins: more copies (back in stock if it had
  // sold out), the barcode and picture if it had none, the guide price.
  function joinPatch(match, line, now = new Date().toISOString()){
    const i = match.item;
    const have = match.revive ? 0 : Math.max(0, Number(i.qty ?? i.quantity ?? 0) || 0);
    const patch = { qty:have + line.qty, market:Number(line.market) || Number(i.market) || 0, lastPriceUpdate:now,
      notes:[i.notes, 'Restocked +' + line.qty + ' (' + now.slice(0, 10) + ', ADD COMICS)'].filter(Boolean).join('\n') };
    if(match.revive) Object.assign(patch, { status:'in_stock', lifecycle:'in_stock' });
    if(line.barcode && !String(i.upc || i.barcode || '').replace(/\D/g, '')) Object.assign(patch, { upc:line.barcode, barcode:line.barcode });
    if(line.imageUrl && !(i.imageUrl || i.thumbnail || i.coverImageUrl)) Object.assign(patch, { imageUrl:line.imageUrl, thumbnail:line.imageUrl, coverImageUrl:line.imageUrl });
    if(line.cost !== '' && line.cost != null && Number(line.cost) > 0){
      const oldCost = Number(i.cost) || 0;
      patch.cost = have > 0 && oldCost > 0 ? Math.round(((have * oldCost) + line.qty * Number(line.cost)) / (have + line.qty) * 100) / 100 : Number(line.cost);
    }
    return patch;
  }

  // ── Connect queue ──
  // In-stock comics with no PriceCharting link (not presale placeholders, not graded).
  function unlinkedComics(items){
    return (items || []).filter(i => String(i.category || '') === 'Comic' && statusOf(i) === 'in_stock' && !pcIdOf(i)
      && !/^foc_presale/.test(String(i.source || i.raw?.source || '')) && !isGraded(i))
      .sort((a, b) => (Number(b.price ?? b.market ?? 0) || 0) - (Number(a.price ?? a.market ?? 0) || 0) || String(a.name || '').localeCompare(String(b.name || '')));
  }
  // What an inventory comic is: series, issue, year and cover words, from
  // its fields or its name ("BATMAN #16 CVR F DAN MORA ... -- Cvr F Dan Mora").
  function comicIdentity(item){
    const name = clean(item?.name || item?.title || '');
    const head = name.split(' -- ')[0];
    const m = head.match(/^(.*?)\s*#\s*(\d+(?:\.\d+)?[a-z]?)\b(.*)$/i);
    const meta = item?.comicMetadata || {};
    const series = clean(item?.series || meta.seriesName || meta.series || (m ? m[1] : head)).replace(/\s*\((19|20)\d\d\)\s*$/, '').replace(/^the\s+/i, '');
    const issue = clean(item?.issue || item?.issueNumber || meta.number || (m ? m[2] : '')).replace(/^#/, '') || (m ? '' : '1');
    const yearFromName = (name.match(/\((19[3-9]\d|20[0-3]\d)\)/) || [])[1] || '';
    const year = String(item?.year || '').match(/^(19|20)\d\d$/) ? String(item.year) : yearFromName;
    const cover = clean([m ? m[3] : '', name.split(' -- ')[1] || '', item?.variant || ''].join(' '));
    return { series, issue, year, cover };
  }
  // How well a PriceCharting product fits an inventory comic: the issue must
  // agree; then the series words, the year, and the cover words.
  const COVER_NOISE = new Set(['cvr', 'cover', 'var', 'variant', 'card', 'stock', 'cs', 'edition', 'ed', 'inc', 'ratio', 'copy', 'copies', 'regular', 'main', 'connecting', 'homage']);
  function scoreCandidate(identity, product){
    const info = parsePcName(product.productName, product.consoleName);
    if(!isComicProduct(product) || String(info.issue).toLowerCase() !== String(identity.issue).toLowerCase()) return 0;
    const want = new Set(words(identity.series)), have = new Set(words(info.series));
    if(!want.size || !have.size) return 0;
    let both = 0; for(const w of want) if(have.has(w)) both++;
    const seriesFit = 2 * both / (want.size + have.size);
    if(seriesFit < 0.5) return 0;
    let score = seriesFit * 60;
    if(identity.year && info.year) score += identity.year === info.year ? 20 : -15;
    const cw = new Set(words(identity.cover).filter(w => !COVER_NOISE.has(w) && !/^[a-z]$/.test(w))), pw = new Set(words(info.cover).filter(w => !COVER_NOISE.has(w)));
    const theirsVariant = !!info.cover;
    if(!theirsVariant && !cw.size) score += 20; // both the plain cover
    else if(theirsVariant && !cw.size) score -= 10; // a variant for a plain copy
    else if(!theirsVariant) score += 5; // ours has cover words PriceCharting's plain cover lacks
    else if(!pw.size) score -= 5; // theirs is only "[Variant]": can't tell which
    else { let hit = 0; for(const w of pw) if(cw.has(w)) hit++; score += hit ? 20 * hit / pw.size : -10; }
    return Math.max(0, Math.min(100, Math.round(score)));
  }
  function rankCandidates(identity, products, limit = 6){
    const seen = new Set();
    return (products || []).filter(p => p?.productId && !seen.has(String(p.productId)) && seen.add(String(p.productId)))
      .map(p => ({ product:p, score:scoreCandidate(identity, p) })).filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score).slice(0, limit);
  }
  // Clear-cut: a strong fit, and well ahead of the next one.
  const clearCut = ranked => !!(ranked[0] && ranked[0].score >= 75 && !(ranked[1] && ranked[1].score >= ranked[0].score - 10));
  // The change that connects an item to a PriceCharting product.
  function linkPatch(product, now = new Date().toISOString()){
    const price = productPrice(product);
    return { pricechartingProductId:String(product.productId), pricechartingProductName:product.productName || '', providerUrl:product.url || '',
      pricechartingComicPrices:product.comicPrices || {}, ...(price > 0 ? { market:price, marketPrice:price, lastPriceUpdate:now, marketPriceSource:'PriceCharting raw guide' } : {}) };
  }

  // What the photo reader saw -> the search box text, and which cover to point at.
  function photoSearchText(c){
    const year = /^\d{4}$/.test(String(c?.year || '')) ? c.year : '';
    return [String(c?.series || '').trim(), String(c?.issue || '').trim(), year].filter(Boolean).join(' ');
  }
  function photoCoverHint(c){
    const t = String(c?.cover || '');
    const letter = t.match(/\bcover\s+([a-z]{1,2})\b/i)?.[1] || (/^[a-z]$/i.test(t.trim()) ? t.trim() : '');
    return { letter:letter.toUpperCase(), ratio:t.match(/\b1\s*:\s*\d+\b/)?.[0].replace(/\s/g, '') || '', words:t.toLowerCase().replace(/\bcover\b|\bvariant\b|\bvar\b/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2) };
  }
  function coverMatchesHint(cover, hint){
    const c = String(cover || '');
    if(hint.letter) return new RegExp('\\b(?:cover\\s+)?' + hint.letter + '\\b', 'i').test(c) && (/cover/i.test(c) || c.trim().toUpperCase() === hint.letter);
    if(hint.ratio) return c.replace(/\s/g, '').includes(hint.ratio);
    return !!hint.words.length && hint.words.every(w => c.toLowerCase().includes(w));
  }
  // Photo barcode: the phone's reader decodes the bars (12-digit UPC, very
  // reliable; it usually skips the small add-on), Claude reads the printed
  // digits (gets the 5-digit add-on). Bars win for the first 12. Returns the
  // full 17-digit comic code, or '' when the add-on is unknown.
  function combinePhotoBarcode(detected, read){
    const bars = String(detected || '').replace(/\D/g, '').replace(/^0(?=\d{12}$)/, '').replace(/^0(?=\d{17}$)/, '');
    const text = String(read || '').replace(/\D/g, '');
    if(bars.length === 17) return bars;
    const addOn = text.length === 5 ? text : text.length >= 17 ? text.slice(-5) : '';
    if(bars.length === 12) return addOn ? bars + addOn : '';
    return text.length === 17 ? text : '';
  }
  // A pasted PriceCharting product page (https://www.pricecharting.com/game/...).
  function pricechartingPageUrl(text){ const t = String(text || '').trim(); return /^https?:\/\/(?:www\.)?pricecharting\.com\/game\/\S+$/i.test(t) ? t : ''; }
  // PriceCharting's own search page, for finding a book by eye.
  function pricechartingSearchUrl(q){ return 'https://www.pricecharting.com/search-products?type=prices&q=' + encodeURIComponent(String(q || '').replace(/\s+/g, ' ').trim()); }
  return { parseSearch, searchQueries, isBarcode, parsePcName, isComicProduct, productPrice, groupProducts, CONDITIONS, addToStack, updateLine, removeLine, stackTotals,
    pcIdOf, findInventoryMatch, newItemFromLine, joinPatch, unlinkedComics, comicIdentity, scoreCandidate, rankCandidates, clearCut, linkPatch, pricechartingPageUrl, pricechartingSearchUrl, photoSearchText, photoCoverHint, coverMatchesHint, combinePhotoBarcode };
});
