// DRAFT HELPER (2026-12-28: "Can we make a draft deck helper for different sets?" / "Build it"): pick a set, draft
// three packs against seven bot drafters, and see a grade and a short reason on every card in the pack, with our
// pick marked. When the draft ends it builds a 40-card deck from your picks (two colors, 17 lands) and loads it into
// Deck Lab against the best bot deck, so you can play it right away.
//
// Grades come from the card itself: what job it does (removal, card draw, a big threat), how big it is for its cost,
// its keywords, and its rarity. They are our own estimate, not win rates from other sites. Packs and bot picks come
// from a seeded generator: Draft #7 of a set always deals the same packs, with no random calls anywhere.
import { cardRoles } from './deck-lab-needs.mjs';

const COLORS = ['W', 'U', 'B', 'R', 'G'];
const BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };

// mulberry32: a small seeded generator, so the same draft number always deals the same packs.
export function draftRng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const front = c => c.card_faces?.length ? c.card_faces[0] : c;
const typeOf = c => String(c.type_line || front(c).type_line || '');
const isLand = c => /\bLand\b/.test(typeOf(c).split(' // ')[0]);
const isBasic = c => /\bBasic\b/.test(typeOf(c)) && isLand(c);
const isCreature = c => /\bCreature\b/.test(typeOf(c).split(' // ')[0]);
const colorsOf = c => (c.colors || front(c).colors || c.color_identity || []).filter(x => COLORS.includes(x));
const cmcOf = c => Number(c.cmc ?? 0) || 0;
const textOf = c => (c.card_faces?.length ? c.card_faces.map(f => f.oracle_text || '').join('\n') : c.oracle_text || '').toLowerCase();
const kwOf = c => new Set([...(c.keywords || [])].map(k => String(k).toLowerCase()));
// Colors a land can make (for fixing).
const landColors = c => [...new Set((textOf(c).match(/\{[wubrg]\}/g) || []).map(s => s[1].toUpperCase()).concat(c.produced_mana || []).filter(x => COLORS.includes(x)))];

// A card's grade (0-5) and the reasons behind it. Limited, not Constructed: removal and evasive bodies matter most.
export function draftRating(c) {
  const why = [];
  if (isBasic(c)) return { score: 0, why: ['Basic land'] };
  if (isLand(c)) {
    const n = landColors(c).length;
    return n >= 2 ? { score: 2.4, why: ['Fixes your mana'] } : { score: 1.2, why: ['Utility land'] };
  }
  const rarity = { common: 2.0, uncommon: 2.3, rare: 2.7, mythic: 2.9 }[c.rarity] ?? 2.0;
  let s = rarity;
  const roles = cardRoles(c), text = textOf(c), kw = kwOf(c), cmc = cmcOf(c);
  if (roles.includes('wipe')) { s += 0.9; why.push('Board wipe'); }
  if (roles.includes('removal')) { s += 1.2; why.push('Removal'); }
  // Draw from a slow activated ability ({4} or more and tap) is worth much less than a spell that draws.
  const slowDraw = /\{([4-9])\}[^:]*\{t\}[^:]*: draw/.test(text) && !/\bwhen(ever)?\b[^.]*\bdraw/.test(text);
  if (roles.includes('draw')) { s += slowDraw ? 0.05 : 0.35; why.push(slowDraw ? 'Slow card draw' : 'Card advantage'); }
  if (roles.includes('counter')) { s += 0.15; why.push('Counterspell'); }
  if (isCreature(c)) {
    const f = front(c), p = Number(f.power ?? c.power), t = Number(f.toughness ?? c.toughness);
    if (Number.isFinite(p) && Number.isFinite(t)) {
      const eff = Math.max(-0.6, Math.min(0.6, ((p + t) - (2 * cmc + 1)) * 0.15));
      s += eff; if (eff >= 0.3) why.push('Big for its cost'); else if (eff <= -0.45) why.push('Small for its cost');
    }
    const bonus = [['flying', 0.45, 'Flying'], ['double strike', 0.4, 'Double strike'], ['deathtouch', 0.25, 'Deathtouch'], ['first strike', 0.15, null], ['trample', 0.15, null], ['menace', 0.15, null], ['lifelink', 0.15, null], ['haste', 0.1, null], ['vigilance', 0.05, null], ['ward', 0.15, null], ['hexproof', 0.15, null]];
    for (const [k, v, label] of bonus) if (kw.has(k)) { s += v; if (label) why.push(label); }
    if (/\bwhen(ever)? [^.]{0,60}\benters\b/.test(text) && !roles.includes('removal') && !roles.includes('draw')) { s += 0.2; why.push('Value when it enters'); }
    if (roles.includes('threat')) { s += 0.4; if (!why.includes('Flying')) why.push('Finisher'); }
  } else if (!roles.some(r => ['removal', 'wipe', 'draw', 'counter'].includes(r))) {
    if (/\bAura\b/.test(typeOf(c))) { s -= 0.35; why.push('Aura (risky)'); }
    else if (/\bPlaneswalker\b/.test(typeOf(c))) { s += 0.9; why.push('Planeswalker'); }
    else if (/\bcreate[^.]*\bcreature tokens?\b/.test(text)) { s += 0.1; why.push('Makes creatures'); }
    else if (/\+\d+\/\+\d+ until end of turn/.test(text)) { s -= 0.2; why.push('Combat trick'); }
    else { s -= 0.3; why.push('Situational'); }
  }
  if (cmc >= 7) { s -= 0.5; why.push('Very expensive'); } else if (cmc === 6 && !roles.includes('threat')) s -= 0.2;
  if (colorsOf(c).length >= 2) { s -= 0.15; why.push(colorsOf(c).length + ' colors'); }
  if (c.rarity === 'mythic' || c.rarity === 'rare') { if (s >= 3.9) why.unshift('Bomb'); }
  return { score: Math.round(Math.max(0, Math.min(5, s)) * 10) / 10, why: why.slice(0, 3) };
}
export function draftGrade(score) {
  // An average playable common lands at C; removal and strong rares climb to B and A.
  return score >= 4.0 ? 'A' : score >= 3.6 ? 'A-' : score >= 3.2 ? 'B+' : score >= 2.8 ? 'B' : score >= 2.4 ? 'C+' : score >= 1.9 ? 'C' : score >= 1.4 ? 'D' : 'F';
}

// Your two main colors so far, weighted by how good the cards are. commit: 0 (open) to 1 (settled).
export function draftColors(pool) {
  const w = Object.fromEntries(COLORS.map(x => [x, 0]));
  for (const c of pool) { if (isLand(c)) continue; const cs = colorsOf(c), r = draftRating(c).score; for (const x of cs) w[x] += Math.max(0, r - 1.5) / cs.length; }
  const top = COLORS.slice().sort((a, b) => w[b] - w[a] || COLORS.indexOf(a) - COLORS.indexOf(b));
  return { weights: w, top: top.slice(0, 2), commit: Math.min(1, pool.filter(c => !isLand(c)).length / 12) };
}
// How much a drafter with this pool wants a card: its grade, plus or minus how well it fits their colors.
export function draftPickScore(c, pool) {
  const r = draftRating(c), { top, commit } = draftColors(pool), cs = colorsOf(c);
  let fit = 0, note = '';
  if (isLand(c)) { const lc = landColors(c); fit = lc.length >= 2 && lc.filter(x => top.includes(x)).length >= 2 ? 0.4 * commit : -0.3 * commit; if (fit > 0) note = 'Fixes your colors'; }
  else if (!cs.length) { fit = 0.15 * commit; note = commit > 0.3 ? 'Colorless: fits any deck' : ''; }
  else if (cs.every(x => top.includes(x))) { fit = 0.55 * commit; if (commit > 0.3) note = 'In your colors'; }
  else if (cs.some(x => top.includes(x))) { fit = -0.1 * commit; if (commit > 0.3) note = 'Half in your colors'; }
  else { fit = -0.9 * commit; if (commit > 0.3) note = 'Off your colors'; }
  return { score: Math.round((r.score + fit) * 100) / 100, grade: draftGrade(r.score), rating: r.score, why: r.why, fit: note };
}

// A set's booster cards, split by rarity. cards: Scryfall card objects from "set:xxx is:booster".
export function draftSheets(cards) {
  const ok = cards.filter(c => !/^(token|emblem|art_series|double_faced_token)$/.test(c.layout || '') && c.booster !== false);
  const by = r => ok.filter(c => c.rarity === r && !isBasic(c));
  const commons = by('common').filter(c => !isLand(c)), lands = ok.filter(c => isLand(c) && (c.rarity === 'common' || isBasic(c)));
  return { common: commons, uncommon: by('uncommon'), rare: by('rare'), mythic: by('mythic'), land: lands.length ? lands : ok.filter(isBasic) };
}
function takeDistinct(rng, list, n, avoid) {
  const out = [], seen = new Set(avoid);
  for (let tries = 0; out.length < n && list.length && tries < n * 30; tries++) {
    const c = list[Math.floor(rng() * list.length)]; const k = c.oracle_id || c.name;
    if (seen.has(k) && seen.size < list.length) continue; seen.add(k); out.push(c);
  }
  return out;
}
// One 14-card pack: a rare or mythic (1 in 7 is mythic), 3 uncommons, a wildcard, a land, 8 commons.
export function draftPack(sheets, rng) {
  const pack = [];
  const rareSlot = sheets.mythic.length && rng() < 1 / 7 ? sheets.mythic : sheets.rare.length ? sheets.rare : sheets.uncommon;
  pack.push(...takeDistinct(rng, rareSlot, 1, []));
  pack.push(...takeDistinct(rng, sheets.uncommon, 3, pack.map(c => c.oracle_id || c.name)));
  const w = rng(), wild = w < 0.04 && sheets.rare.length ? sheets.rare : w < 0.3 ? sheets.uncommon : sheets.common;
  pack.push(...takeDistinct(rng, wild, 1, pack.map(c => c.oracle_id || c.name)));
  pack.push(...takeDistinct(rng, sheets.common, 8, pack.map(c => c.oracle_id || c.name)));
  if (sheets.land.length) pack.push(...takeDistinct(rng, sheets.land, 1, []));
  return pack.map((c, i) => ({ ...c, draftId: c.id + ':' + i + ':' + Math.floor(rng() * 1e9) }));
}

// A whole draft table: 8 seats, 3 packs, passing left, right, left. Seat 0 is you; the rest are bots.
export function draftNew(cards, seed, seats = 8) {
  const sheets = draftSheets(cards);
  if (!sheets.common.length || !sheets.uncommon.length) throw Error('This set has no booster cards to draft.');
  return { seed: Number(seed) || 1, seats, sheets, round: 0, pick: 0, pools: Array.from({ length: seats }, () => []), packs: null, log: [] };
}
export function draftOpenRound(d) {
  const rng = draftRng(d.seed * 1009 + d.round * 97 + 7);
  d.packs = Array.from({ length: d.seats }, () => draftPack(d.sheets, rng));
  d.pick = 0;
  return d;
}
// The bots' picks: the best pick score, ties broken by the seeded generator.
function botChoose(pack, pool, rng) {
  let best = null, bestScore = -1e9;
  for (const c of pack) { const sc = draftPickScore(c, pool).score + rng() * 0.05; if (sc > bestScore) { bestScore = sc; best = c; } }
  return best;
}
// You take a card (by draftId); every bot takes one; packs pass. Returns false when the draft is over.
export function draftTake(d, draftId) {
  if (!d.packs) draftOpenRound(d);
  const mine = d.packs[0].find(c => c.draftId === draftId);
  if (!mine) throw Error('That card is not in your pack.');
  const rng = draftRng(d.seed * 7919 + d.round * 131 + d.pick * 17 + 3);
  const taken = [mine];
  for (let s = 1; s < d.seats; s++) taken.push(botChoose(d.packs[s], d.pools[s], rng));
  taken.forEach((c, s) => { d.pools[s].push(c); d.packs[s] = d.packs[s].filter(x => x.draftId !== c.draftId); });
  d.log.push(mine.name);
  const dir = d.round === 1 ? -1 : 1;
  d.packs = d.packs.map((_, s) => d.packs[(s - dir + d.seats) % d.seats]);
  d.pick++;
  if (!d.packs[0].length) { d.round++; if (d.round >= 3) { d.packs = null; return false; } draftOpenRound(d); }
  return true;
}
export function draftDone(d) { return d.round >= 3; }

// Build a 40-card deck from a pool: the best two colors, 23 spells (at least 13 creatures when the pool has them),
// 17 lands with basics split by the color symbols in the spells.
export function draftBuild(pool, { playable = () => true } = {}) {
  const spells = pool.filter(c => !isLand(c) && playable(c));
  const pairs = [];
  for (let i = 0; i < 5; i++) for (let j = i; j < 5; j++) pairs.push([...new Set([COLORS[i], COLORS[j]])]);
  const fits = (c, cols) => colorsOf(c).every(x => cols.includes(x));
  const rated = c => draftRating(c).score;
  let best = null;
  for (const cols of pairs) {
    const ok = spells.filter(c => fits(c, cols)).sort((a, b) => rated(b) - rated(a));
    const score = ok.slice(0, 23).reduce((n, c) => n + rated(c), 0) - (ok.length < 23 ? (23 - ok.length) * 1.5 : 0) - (cols.length === 1 ? 2 : 0);
    if (!best || score > best.score) best = { cols, ok, score };
  }
  const ok = best.ok;
  let main = ok.slice(0, 23);
  // Very expensive cards: at most 3 at 6 or more.
  const heavy = main.filter(c => cmcOf(c) >= 6).sort((a, b) => rated(a) - rated(b));
  const spare = ok.filter(c => cmcOf(c) < 6 && !main.includes(c));
  while (heavy.length > 3 && spare.length) { const out = heavy.shift(), k = spare.findIndex(c => isCreature(c) === isCreature(out)); main[main.indexOf(out)] = spare.splice(k >= 0 ? k : 0, 1)[0]; }
  // Enough creatures: swap the weakest noncreatures for the best creatures left, up to 13.
  const bench = ok.filter(c => isCreature(c) && !main.includes(c));
  while (main.filter(isCreature).length < 13 && bench.length) {
    const weak = main.filter(c => !isCreature(c)).sort((a, b) => rated(a) - rated(b))[0]; if (!weak) break;
    main[main.indexOf(weak)] = bench.shift();
  }
  if (main.length < 23) main = main.concat(spells.filter(c => !main.includes(c)).sort((a, b) => rated(b) - rated(a)).slice(0, 23 - main.length));
  const fixers = pool.filter(c => isLand(c) && !isBasic(c) && landColors(c).length >= 2 && landColors(c).every(x => best.cols.includes(x))).slice(0, 3);
  const pips = Object.fromEntries(best.cols.map(x => [x, 0]));
  for (const c of main) for (const m of String(c.mana_cost || front(c).mana_cost || '').match(/\{[^}]+\}/g) || []) for (const x of best.cols) if (m.includes(x)) pips[x]++;
  const basicsNeeded = 17 - fixers.length, total = Object.values(pips).reduce((a, b) => a + b, 0) || 1;
  const basics = {}; let left = basicsNeeded;
  best.cols.forEach((x, i) => { const n = i === best.cols.length - 1 ? left : Math.round(basicsNeeded * pips[x] / total); basics[x] = Math.max(0, n); left -= basics[x]; });
  return { colors: best.cols, spells: main, lands: fixers, basics: Object.fromEntries(Object.entries(basics).map(([x, n]) => [BASIC[x], n])), sideboard: pool.filter(c => !main.includes(c) && !fixers.includes(c)) };
}
// Decklist text with exact printings, for the Deck Lab loader.
export function draftDeckText(deck) {
  const line = c => '1 ' + (c.layout === 'split' ? c.name : c.name.split(' // ')[0]) + (c.set && c.collector_number ? ' (' + String(c.set).toUpperCase() + ') ' + c.collector_number : '');
  return [...deck.spells.map(line), ...deck.lands.map(line), ...Object.entries(deck.basics).filter(([, n]) => n > 0).map(([name, n]) => n + ' ' + name)].join('\n');
}

export const draftStyles = String.raw`
.dl-draft{margin-top:16px}.dl-draft-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:end}
.dl-draft-bar label{display:grid;gap:4px;font-size:13px;color:#9fb0b8}.dl-draft-bar select{max-width:min(100%,420px)}.dl-draft-bar label:first-child{min-width:0;max-width:100%}
.dl-draft-status{margin:10px 0;font-size:15px}.dl-draft-status b{color:#efc379}
.dl-draft-pack{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}
@media (max-width:560px){.dl-draft-pack{grid-template-columns:repeat(2,1fr);gap:8px}}
.dl-draft-card{position:relative;padding:0;border:2px solid transparent;border-radius:12px;background:#0f1b23;cursor:pointer;text-align:left;color:inherit;font:inherit;overflow:hidden;transition:transform .12s ease,border-color .12s ease}
.dl-draft-card:hover,.dl-draft-card:focus-visible{transform:translateY(-3px);border-color:#6fc3ba}
#deck-lab .dl-draft-card{padding:0!important;min-height:0}.dl-draft-card.sel{border-color:#6fc3ba;transform:translateY(-3px)}
.dl-draft-card img{display:block;width:100%!important;max-width:none!important;height:auto;aspect-ratio:488/680;object-fit:cover;border-radius:10px 10px 0 0}
.dl-draft-card .dl-draft-noimg{display:grid;place-items:center;aspect-ratio:488/680;padding:8px;text-align:center;font-weight:700;background:radial-gradient(#536d60,#172d35)}
.dl-draft-card.best{border-color:#efc379;box-shadow:0 0 0 2px #efc37955,0 6px 18px #0008}
.dl-draft-card.best::before{content:"Our pick";position:absolute;top:6px;left:6px;z-index:2;background:#efc379;color:#1a1408;font-weight:800;font-size:11px;padding:2px 8px;border-radius:999px}
.dl-draft-grade{position:absolute;top:6px;right:6px;z-index:2;min-width:30px;text-align:center;font-weight:800;font-size:13px;padding:2px 6px;border-radius:8px;background:#0b141aee;border:1px solid #6fc3ba;color:#bff0ea}
.dl-draft-grade.g-A{border-color:#efc379;color:#ffe3a3}.dl-draft-grade.g-D,.dl-draft-grade.g-F{border-color:#5a6b74;color:#9fb0b8}
.dl-draft-why{display:block;padding:5px 7px 7px;font-size:12px;line-height:1.25;color:#c9d6dc;min-height:2.5em}
.dl-draft-why em{font-style:normal;color:#9fd8a8}.dl-draft-why em.off{color:#f1a3ad}
.dl-draft-pool{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.dl-draft-pool span{font-size:12px;padding:2px 8px;border-radius:999px;background:#13232d;border:1px solid #2c3f4a}
.dl-draft-pips{display:flex;gap:6px;margin:6px 0}.dl-draft-pips i{font-style:normal;font-size:12px;padding:2px 8px;border-radius:999px;border:1px solid #33454f}
.dl-draft-pips i.on{border-color:#efc379;color:#ffe3a3}
.dl-draft-look{display:grid;grid-template-columns:minmax(0,300px) 1fr;gap:14px;align-items:start;margin:10px 0;padding:12px;border-radius:14px;background:#101d26;border:1px solid #6fc3ba}
.dl-draft-look img{width:100%;border-radius:12px}.dl-draft-look h3{margin:0 0 6px;font-size:18px}.dl-draft-look p{margin:4px 0;color:#c9d6dc}
@media (max-width:560px){.dl-draft-look{grid-template-columns:1fr}.dl-draft-look img{max-width:300px;justify-self:center}}
.dl-draft-deck{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 16px;margin-top:10px;font-size:14px}
.dl-draft-deck h4{grid-column:1/-1;margin:10px 0 2px;font-size:14px;color:#9fb0b8}
`;

export const draftHtml = `<section id="dl-draft" class="dl-panel dl-draft" aria-labelledby="dl-draft-title"><h2 id="dl-draft-title">Draft helper</h2><p class="dl-note">Pick a set and draft three packs against seven bots. Every card shows a grade and why; the gold card is our pick. When you finish, we build a 40-card deck from your picks and load it here to play against the best bot deck. Grades are our own estimate from each card’s job, size and keywords. Draft numbers are seeded: the same number deals the same packs.</p><div class="dl-draft-bar"><label>Set<select id="dl-draft-set"><option value="">Loading sets…</option></select></label><label>Draft #<input id="dl-draft-seed" type="number" min="1" max="99999" value="1" style="width:90px"></label><button type="button" id="dl-draft-go">Start draft</button><button type="button" id="dl-draft-auto" hidden>Take our pick</button></div><div id="dl-draft-out" aria-live="polite"></div></section>`;

// Runs in the page script: uses Engine, esc, message, load, cache, cacheSave, $.
export const draftClient = '(()=>{\n' + [draftRng, draftRating, draftGrade, draftColors, draftPickScore, draftSheets, takeDistinct, draftPack, draftNew, draftOpenRound, botChoose, draftTake, draftDone, draftBuild, draftDeckText, cardRoles].map(f => f.toString()).join('\n') + `
const COLORS=${JSON.stringify(COLORS)},BASIC=${JSON.stringify(BASIC)};
` + [front, typeOf, isLand, isBasic, isCreature, colorsOf, cmcOf, textOf, kwOf, landColors].map((f, i) => 'const ' + ['front', 'typeOf', 'isLand', 'isBasic', 'isCreature', 'colorsOf', 'cmcOf', 'textOf', 'kwOf', 'landColors'][i] + '=' + f.toString() + ';').join('\n') + String.raw`
(()=>{
 const sel=$('dl-draft-set'),go=$('dl-draft-go'),auto=$('dl-draft-auto'),out=$('dl-draft-out'),seedIn=$('dl-draft-seed');if(!sel||!go)return;
 let D=null,setName='';
 const img=c=>{const u=c.card_faces?.[0]?.image_uris?.normal||c.image_uris?.normal||'';return /^https:\/\/cards\.scryfall\.io\//.test(u)?u:'';};
 const playable=c=>{try{return Engine.support(c).kind!=='manual';}catch{return true;}};
 // Draftable sets: expansions and core sets that are out, newest first.
 (async()=>{try{const r=await fetch('https://api.scryfall.com/sets',{headers:{Accept:'application/json'}});const j=await r.json();const today=new Date().toISOString().slice(0,10);
  const sets=(j.data||[]).filter(s=>['expansion','core','draft_innovation'].includes(s.set_type)&&s.released_at<=today&&!s.digital&&s.card_count>=100).slice(0,40);
  sel.innerHTML=sets.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name)+' ('+esc(s.code.toUpperCase())+')</option>').join('');}
  catch(e){sel.innerHTML='<option value="">Sets unavailable</option>';}})();
 async function setCards(code){
  const all=[];let url='https://api.scryfall.com/cards/search?order=set&unique=prints&q='+encodeURIComponent('set:'+code+' is:booster');
  for(let i=0;url&&i<12;i++){if(i)await new Promise(r=>setTimeout(r,120));const r=await fetch(url,{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Card provider returned '+r.status);const j=await r.json();all.push(...(j.data||[]));url=j.has_more?j.next_page:null;}
  const seen=new Set();return all.filter(c=>{if(seen.has(c.oracle_id||c.name))return false;seen.add(c.oracle_id||c.name);return true;});
 }
 function colorPips(pool){const {weights,top}=draftColors(pool);return '<div class="dl-draft-pips">'+COLORS.map(x=>'<i class="'+(top.includes(x)&&weights[x]>0?'on':'')+'">'+({W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'})[x]+' '+weights[x].toFixed(1)+'</i>').join('')+'</div>';}
 function showPack(){
  const pack=D.packs[0],pool=D.pools[0],scored=pack.map(c=>({c,s:draftPickScore(c,pool)})),best=scored.reduce((a,b)=>b.s.score>a.s.score?b:a,scored[0]);
  const pickedC=chosen&&scored.find(x=>x.c.draftId===chosen);
  const look=pickedC?'<div id="dl-draft-look" class="dl-draft-look">'+(img(pickedC.c)?'<img src="'+esc(img(pickedC.c))+'" alt="'+esc(pickedC.c.name)+'">':'')+'<div><h3>'+esc(pickedC.c.name)+' · '+pickedC.s.grade+'</h3><p>'+esc(pickedC.s.why.join(' · ')||'Filler')+'</p>'+(pickedC.s.fit?'<p>'+esc(pickedC.s.fit)+'</p>':'')+'<p class="dl-note">'+esc(pickedC.c.mana_cost||'')+' '+esc(pickedC.c.type_line||'')+'</p><p style="white-space:pre-line">'+esc(pickedC.c.oracle_text||pickedC.c.card_faces?.map(f=>f.name+': '+(f.oracle_text||'')).join('\n\n')||'')+'</p><button type="button" data-draft-take="'+esc(pickedC.c.draftId)+'">Take '+esc(pickedC.c.name.split(' // ')[0])+'</button></div></div>':'';
  out.innerHTML='<p class="dl-draft-status">'+esc(setName)+' · <b>Pack '+(D.round+1)+', pick '+(D.pick+1)+'</b> · passing '+(D.round===1?'right':'left')+' · you have '+pool.length+' cards</p>'+colorPips(pool)+look+
   '<p class="dl-note">Tap a card to read it; tap it again (or Take) to pick it.</p><div class="dl-draft-pack">'+scored.map(({c,s})=>'<button type="button" class="dl-draft-card'+(c===best.c?' best':'')+(c.draftId===chosen?' sel':'')+'" data-draft-pick="'+esc(c.draftId)+'" data-draft-peek="'+esc(c.draftId)+'" aria-label="'+esc(c.name)+', grade '+s.grade+'">'+(img(c)?'<img loading="lazy" src="'+esc(img(c))+'" alt="">':'<span class="dl-draft-noimg">'+esc(c.name)+'</span>')+'<span class="dl-draft-grade g-'+s.grade[0]+'">'+s.grade+'</span><span class="dl-draft-why">'+esc(s.why.join(' · ')||'Filler')+(s.fit?'<br><em class="'+(/Off|Half/.test(s.fit)?'off':'')+'">'+esc(s.fit)+'</em>':'')+(playable(c)?'':'<br><em class="off">Plays by hand in Deck Lab</em>')+'</span></button>').join('')+'</div>'+
   (pool.length?'<div class="dl-draft-pool">'+pool.map(c=>'<span>'+esc(c.name.split(' // ')[0])+'</span>').join('')+'</div>':'');
  auto.hidden=false;auto.onclick=()=>take(best.c.draftId);
 }
 function take(id){chosen=null;try{const more=draftTake(D,id);if(more)showPack();else finish();}catch(e){message(e.message);}}
 function finish(){
  auto.hidden=true;
  const mine=draftBuild(D.pools[0],{playable});
  const bots=D.pools.slice(1).map((p,i)=>{const d=draftBuild(p,{playable});return {seat:i+1,d,score:d.spells.reduce((n,c)=>n+draftRating(c).score,0)};}).sort((a,b)=>b.score-a.score);
  const rival=bots[0];
  const row=c=>'<div>'+esc(c.name.split(' // ')[0])+' <small class="dl-note">'+draftGrade(draftRating(c).score)+'</small></div>';
  const byCurve=mine.spells.slice().sort((a,b)=>cmcOf(a)-cmcOf(b)||a.name.localeCompare(b.name));
  out.innerHTML='<p class="dl-draft-status">Draft done · your deck: <b>'+mine.colors.map(x=>({W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'})[x]).join('-')+'</b> · '+mine.spells.filter(isCreature).length+' creatures · '+(17)+' lands</p>'+
   '<div class="dl-draft-bar"><button type="button" id="dl-draft-play">Play it vs the best bot deck</button><button type="button" id="dl-draft-copy">Copy list</button></div>'+
   '<div class="dl-draft-deck"><h4>Spells (23)</h4>'+byCurve.map(row).join('')+'<h4>Lands (17)</h4>'+mine.lands.map(row).join('')+Object.entries(mine.basics).filter(([,n])=>n).map(([n,k])=>'<div>'+k+' '+esc(n)+'</div>').join('')+'<h4>Sideboard ('+mine.sideboard.length+')</h4>'+mine.sideboard.map(row).join('')+'</div>';
  const prime=deck=>{for(const c of [...deck.spells,...deck.lands])if(c.set&&c.collector_number)cache[c.set+'/'+c.collector_number]={at:Date.now(),card:c};cacheSave();};
  $('dl-draft-play').onclick=async()=>{const adv=$('dl-advanced');if(adv)adv.open=true;prime(mine);prime(rival.d);$('dl-format').value='casual';$('dl-format').dispatchEvent(new Event('change'));
   $('dl-list-0').value=draftDeckText(mine);$('dl-list-1').value=draftDeckText(rival.d);const nm=(k,v)=>{const el=$('dl-name-'+k);if(el){el.value=v;el.dispatchEvent(new Event('input'));}};nm(0,'Your draft deck');nm(1,'Bot draft deck');
   await load(0);await load(1);message('Your draft deck is deck 1; the best bot deck ('+rival.d.colors.join('')+') is deck 2. Press Start to play.');($('dl-start')||$('dl-list-0')).scrollIntoView({behavior:'smooth',block:'center'});};
  $('dl-draft-copy').onclick=()=>{navigator.clipboard?.writeText(draftDeckText(mine));message('Deck list copied.');};
 }
 // First tap shows the card big with a Take button; a second tap on the same card (or Take) picks it.
 let chosen=null;
 out.addEventListener('click',e=>{const t2=e.target.closest('[data-draft-take]');if(t2&&D&&D.packs){take(t2.dataset.draftTake);return;}const b=e.target.closest('[data-draft-pick]');if(!b||!D||!D.packs)return;if(chosen===b.dataset.draftPick){take(chosen);return;}chosen=b.dataset.draftPick;showPack();const look=$('dl-draft-look');if(look)look.scrollIntoView({behavior:'smooth',block:'nearest'});});
 go.onclick=async()=>{
  const code=sel.value;if(!code){message('Pick a set first.');return;}
  go.disabled=true;out.textContent='Getting the set’s cards from Scryfall…';
  try{const cards=await setCards(code);setName=sel.selectedOptions[0]?.textContent||code.toUpperCase();D=draftNew(cards,Number(seedIn.value)||1);draftOpenRound(D);showPack();}
  catch(e){out.textContent='Could not start the draft: '+e.message;}
  finally{go.disabled=false;}
 };
})();
})();
`;
