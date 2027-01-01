// SET HELPER (2026-12-28). First a draft against bots ("Can we make a draft deck helper for different sets?"), then
// reworked the same day: "Draft doesn't work that way anymore. You get one box ... and then there's so many packs in
// that box" -- the store picked sealed: open a set number of packs yourself and build from what you open. Plus: "help
// you build decks from the full playlist of cards from that set ... the best decks, the best cards to replace, the
// best things to look out for" and "give it your draft box list, and it'll actually give you the decks you can build".
//
// So, for any recent set:
//   Open packs   -- open N packs (seeded: Box #7 always opens the same packs), see every card graded, and get the
//                   best decks you can build from them, ready to play in Deck Lab.
//   Set guide    -- the set's strongest color pairs, best commons per color, bombs, and instant-speed cards to
//                   play around.
//   Paste cards  -- paste the cards you opened and get the best decks you can build, with swaps and notes.
//
// Grades come from the card itself: what job it does (removal, card draw, a big threat), how big it is for its cost,
// its keywords, and its rarity. They are our own estimate, not win rates from other sites.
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

const NAME = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const colorName = cols => cols.length ? cols.map(x => NAME[x]).join('-') : 'Colorless';

// Open packs yourself (sealed): N packs from the set, seeded by box number.
export function sealedOpen(cards, seed, count = 6) {
  const sheets = draftSheets(cards);
  if (!sheets.common.length || !sheets.uncommon.length) throw Error('This set has no booster cards to open.');
  const rng = draftRng((Number(seed) || 1) * 1009 + 7), packs = [];
  for (let i = 0; i < Math.max(1, Math.min(24, Number(count) || 6)); i++) packs.push(draftPack(sheets, rng));
  return { packs, pool: packs.flat() };
}

// A 40-card deck in the given colors: 23 spells (at least 13 creatures when the colors have them, at most 3 at
// 6+ mana), 17 lands with basics split by the color symbols in the spells.
export function buildForColors(pool, cols, { playable = () => true } = {}) {
  const spells = pool.filter(c => !isLand(c) && playable(c));
  const rated = c => draftRating(c).score;
  const ok = spells.filter(c => colorsOf(c).every(x => cols.includes(x))).sort((a, b) => rated(b) - rated(a));
  let main = ok.slice(0, 23);
  const heavy = main.filter(c => cmcOf(c) >= 6).sort((a, b) => rated(a) - rated(b));
  const spare = ok.filter(c => cmcOf(c) < 6 && !main.includes(c));
  while (heavy.length > 3 && spare.length) { const out = heavy.shift(), k = spare.findIndex(c => isCreature(c) === isCreature(out)); main[main.indexOf(out)] = spare.splice(k >= 0 ? k : 0, 1)[0]; }
  const bench = ok.filter(c => isCreature(c) && !main.includes(c));
  while (main.filter(isCreature).length < 13 && bench.length) {
    const weak = main.filter(c => !isCreature(c)).sort((a, b) => rated(a) - rated(b))[0]; if (!weak) break;
    main[main.indexOf(weak)] = bench.shift();
  }
  const short = Math.max(0, 23 - main.length);
  if (short) main = main.concat(spells.filter(c => !main.includes(c)).sort((a, b) => rated(b) - rated(a)).slice(0, short));
  const fixers = pool.filter(c => isLand(c) && !isBasic(c) && landColors(c).length >= 2 && landColors(c).every(x => cols.includes(x))).slice(0, 3);
  const pips = Object.fromEntries(cols.map(x => [x, 0]));
  for (const c of main) for (const m of String(c.mana_cost || front(c).mana_cost || '').match(/\{[^}]+\}/g) || []) for (const x of cols) if (m.includes(x)) pips[x]++;
  const basicsNeeded = 17 - fixers.length, total = Object.values(pips).reduce((a, b) => a + b, 0) || 1;
  const basics = {}; let left = basicsNeeded;
  cols.forEach((x, i) => { const n = i === cols.length - 1 ? left : Math.round(basicsNeeded * pips[x] / total); basics[x] = Math.max(0, n); left -= basics[x]; });
  const creatures = main.filter(isCreature).length;
  const score = main.reduce((n, c) => n + rated(c), 0) - short * 1.5 - Math.max(0, 13 - creatures) * 0.4 - (cols.length === 1 ? 2 : 0);
  return { colors: cols, score: Math.round(score * 10) / 10, spells: main, lands: fixers, short,
    basics: Object.fromEntries(Object.entries(basics).map(([x, n]) => [BASIC[x], n])),
    sideboard: pool.filter(c => !main.includes(c) && !fixers.includes(c)), bench: ok.filter(c => !main.includes(c)) };
}

// What to know about a deck: the curve, creature count, removal, and the next-best cards to swap in.
export function deckNotes(deck) {
  const rated = c => draftRating(c).score, notes = [];
  const creatures = deck.spells.filter(isCreature), early = deck.spells.filter(c => cmcOf(c) <= 2).length;
  const removal = deck.spells.filter(c => cardRoles(c).some(r => r === 'removal' || r === 'wipe'));
  const fliers = creatures.filter(c => kwOf(c).has('flying')).length;
  if (deck.short) notes.push('Only ' + (23 - deck.short) + ' playable cards in these colors: ' + deck.short + ' off-color or weak fillers.');
  if (creatures.length < 13) notes.push('Only ' + creatures.length + ' creatures: block carefully and use removal on their best attacker.');
  if (early < 4) notes.push('Few cards at 2 mana or less (' + early + '): you may fall behind early, so trade off early attackers.');
  notes.push(removal.length ? removal.length + ' removal spell' + (removal.length === 1 ? '' : 's') + ': save ' + (removal.length === 1 ? 'it' : 'them') + ' for fliers and bombs.' : 'No removal: race them and keep blockers back for their fliers.');
  if (fliers >= 4) notes.push(fliers + ' fliers: attack in the air and hold ground creatures back to block.');
  const curve = [0, 0, 0, 0, 0, 0]; for (const c of deck.spells) curve[Math.min(5, Math.max(0, Math.round(cmcOf(c)) - 1))]++;
  const weakest = deck.spells.slice().sort((a, b) => rated(a) - rated(b)), used = new Set(), swaps = [];
  for (const c of deck.bench.slice(0, 4)) {
    const out = weakest.find(w => !used.has(w) && isCreature(w) === isCreature(c)) || weakest.find(w => !used.has(w)); if (!out) break; used.add(out);
    const role = cardRoles(c).includes('removal') ? 'more removal' : isCreature(c) ? 'another creature' : 'a different spell';
    swaps.push({ in: c, out, note: cmcOf(c) >= 6 ? 'Strong but costs ' + cmcOf(c) + ': swap in if you have few expensive cards' : rated(c) >= rated(out) ? 'Better: swap it in' : 'If you want ' + role });
  }
  return { notes, curve, swaps, grade: draftGrade(deck.spells.reduce((n, c) => n + rated(c), 0) / (deck.spells.length || 1)) };
}

// The best decks a pool can make: every one- and two-color build, best first.
export function deckOptions(pool, { playable = () => true, count = 3 } = {}) {
  const builds = [];
  for (let i = 0; i < 5; i++) for (let j = i; j < 5; j++) builds.push(buildForColors(pool, [...new Set([COLORS[i], COLORS[j]])], { playable }));
  return builds.sort((a, b) => b.score - a.score).slice(0, count).map(d => ({ ...d, ...deckNotes(d), name: colorName(d.colors) }));
}
export function draftBuild(pool, opts = {}) { return deckOptions(pool, { ...opts, count: 1 })[0]; }

// The whole set at a glance. How often you see a card in packs matters: a strong common shows up far more than a rare.
export function setGuide(cards) {
  const sheets = draftSheets(cards), rated = c => draftRating(c).score;
  const freq = c => ({ common: 8 / (sheets.common.length || 1), uncommon: 3.3 / (sheets.uncommon.length || 1), rare: (6 / 7) / (sheets.rare.length || 1), mythic: (1 / 7) / (sheets.mythic.length || 1) })[c.rarity] || 0;
  const spells = [...sheets.common, ...sheets.uncommon, ...sheets.rare, ...sheets.mythic].filter(c => !isLand(c));
  const pairs = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) {
    const cols = [COLORS[i], COLORS[j]], fit = spells.filter(c => colorsOf(c).length && colorsOf(c).every(x => cols.includes(x)));
    const gold = fit.filter(c => colorsOf(c).length === 2);
    const score = fit.reduce((n, c) => n + freq(c) * Math.max(0, rated(c) - 1.8), 0) + gold.reduce((n, c) => n + 0.3 * freq(c) * rated(c), 0);
    const kws = {}; for (const c of fit.filter(isCreature)) for (const k of kwOf(c)) kws[k] = (kws[k] || 0) + freq(c);
    const theme = Object.entries(kws).filter(([k]) => !/^(ward|vigilance|reach|haste)$/.test(k)).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    // Key cards: the pair's own two-color cards first, then the best two of each color.
    const cu = fit.filter(c => c.rarity === 'common' || c.rarity === 'uncommon').sort((a, b) => rated(b) - rated(a));
    const key = [...cu.filter(c => colorsOf(c).length === 2).slice(0, 2), ...cols.flatMap(x => cu.filter(c => colorsOf(c).length === 1 && colorsOf(c)[0] === x).slice(0, 2))].slice(0, 6);
    pairs.push({ colors: cols, name: colorName(cols), theme, score: Math.round(score * 100) / 100, key, signpost: gold.filter(c => c.rarity === 'uncommon').sort((a, b) => rated(b) - rated(a))[0] || null });
  }
  pairs.sort((a, b) => b.score - a.score);
  const commons = Object.fromEntries(COLORS.map(x => [x, sheets.common.filter(c => !isLand(c) && colorsOf(c).length === 1 && colorsOf(c)[0] === x).sort((a, b) => rated(b) - rated(a)).slice(0, 5)]));
  const bombs = [...sheets.rare, ...sheets.mythic].filter(c => !isLand(c)).sort((a, b) => rated(b) - rated(a)).slice(0, 10);
  const instant = c => /\bInstant\b/.test(typeOf(c)) || kwOf(c).has('flash');
  const kind = c => cardRoles(c).includes('counter') ? 'Counterspell' : cardRoles(c).includes('removal') ? 'Instant removal' : /\+\d+\/\+\d+ until end of turn/.test(textOf(c)) ? 'Combat trick' : kwOf(c).has('flash') && isCreature(c) ? 'Flash creature' : '';
  const watch = [...sheets.common, ...sheets.uncommon].filter(c => instant(c) && kind(c)).sort((a, b) => freq(b) * rated(b) - freq(a) * rated(a)).slice(0, 12).map(c => ({ card: c, kind: kind(c) }));
  return { pairs, commons, bombs, watch };
}

// Your cards, pasted: "3 Name", "Name x3", "1 Name (SET) 123" or just "Name", one per line.
export function parsePool(text, cards) {
  const byName = new Map();
  for (const c of cards) { byName.set(c.name.toLowerCase(), c); byName.set(front(c).name?.toLowerCase(), c); }
  const pool = [], missing = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    let line = raw.replace(/\s+/g, ' ').trim(); if (!line || /^(deck|sideboard|commander|maybeboard)$/i.test(line) || /^\/\//.test(line)) continue;
    let n = 1, m = /^(\d+)\s*x?\s+(.+)$/i.exec(line);
    if (m) { n = Number(m[1]); line = m[2]; } else if ((m = /^(.+?)\s+x\s*(\d+)$/i.exec(line))) { n = Number(m[2]); line = m[1]; }
    const name = line.replace(/\s+\([A-Za-z0-9]{2,6}\)\s*[\w★-]*\s*$/, '').replace(/\s+\*[FE]\*$/, '').trim();
    const c = byName.get(name.toLowerCase()) || byName.get(name.split(' // ')[0].toLowerCase());
    if (!c) { missing.push({ name, n: Math.min(n, 60) }); continue; }
    for (let i = 0; i < Math.min(n, 60); i++) pool.push({ ...c, draftId: c.id + ':p' + pool.length });
  }
  return { pool, missing };
}

// Decklist text with exact printings, for the Deck Lab loader.
// Decklist text with exact printings, for the Deck Lab loader.
export function draftDeckText(deck) {
  const line = c => '1 ' + (c.layout === 'split' ? c.name : c.name.split(' // ')[0]) + (c.set && c.collector_number ? ' (' + String(c.set).toUpperCase() + ') ' + c.collector_number : '');
  return [...deck.spells.map(line), ...deck.lands.map(line), ...Object.entries(deck.basics).filter(([, n]) => n > 0).map(([name, n]) => n + ' ' + name)].join('\n');
}

export const draftStyles = String.raw`
.dl-draft{margin-top:16px}.dl-draft-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:end}
.dl-draft-bar label{display:grid;gap:4px;font-size:13px;color:var(--wo-text-sub,#9fb0b8)}.dl-draft-bar select{max-width:min(100%,420px)}.dl-draft-bar label:first-child{min-width:0;max-width:100%}
.dl-draft-status{margin:10px 0;font-size:15px}.dl-draft-status b{color:var(--wo-button,#efc379)}
.dl-draft-pack{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}
@media (max-width:560px){.dl-draft-pack{grid-template-columns:repeat(2,1fr);gap:8px}}
.dl-draft-card{position:relative;padding:0;border:2px solid transparent;border-radius:12px;background:#0f1b23;cursor:pointer;text-align:left;color:inherit;font:inherit;overflow:hidden;transition:transform .12s ease,border-color .12s ease}
.dl-draft-card:hover,.dl-draft-card:focus-visible{transform:translateY(-3px);border-color:var(--wo-accent,#6fc3ba)}
#deck-lab .dl-draft-card{padding:0!important;min-height:0}.dl-draft-card.sel{border-color:var(--wo-accent,#6fc3ba);transform:translateY(-3px)}
.dl-draft-card img{display:block;width:100%!important;max-width:none!important;height:auto;aspect-ratio:488/680;object-fit:cover;border-radius:10px 10px 0 0}
.dl-draft-card .dl-draft-noimg{display:grid;place-items:center;aspect-ratio:488/680;padding:8px;text-align:center;font-weight:700;background:radial-gradient(#536d60,#172d35)}
.dl-draft-card.best{border-color:var(--wo-button,#efc379);box-shadow:0 0 0 2px #efc37955,0 6px 18px #0008}
.dl-draft-card.best::before{content:"Our pick";position:absolute;top:6px;left:6px;z-index:2;background:var(--wo-button,#efc379);color:#1a1408;font-weight:800;font-size:11px;padding:2px 8px;border-radius:999px}
.dl-draft-grade{position:absolute;top:6px;right:6px;z-index:2;min-width:30px;text-align:center;font-weight:800;font-size:13px;padding:2px 6px;border-radius:8px;background:#0b141aee;border:1px solid var(--wo-accent,#6fc3ba);color:#bff0ea}
.dl-draft-grade.g-A{border-color:var(--wo-button,#efc379);color:#ffe3a3}.dl-draft-grade.g-D,.dl-draft-grade.g-F{border-color:#5a6b74;color:var(--wo-text-sub,#9fb0b8)}
.dl-draft-why{display:block;padding:5px 7px 7px;font-size:12px;line-height:1.25;color:#c9d6dc;min-height:2.5em}
.dl-draft-why em{font-style:normal;color:#9fd8a8}.dl-draft-why em.off{color:#f1a3ad}
.dl-draft-pool{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.dl-draft-pool span{font-size:12px;padding:2px 8px;border-radius:999px;background:#13232d;border:1px solid var(--wo-border,#2c3f4a)}
.dl-draft-pips{display:flex;gap:6px;margin:6px 0}.dl-draft-pips i{font-style:normal;font-size:12px;padding:2px 8px;border-radius:999px;border:1px solid var(--wo-border,#33454f)}
.dl-draft-pips i.on{border-color:var(--wo-button,#efc379);color:#ffe3a3}
.dl-draft-look{display:grid;grid-template-columns:minmax(0,300px) 1fr;gap:14px;align-items:start;margin:10px 0;padding:12px;border-radius:14px;background:var(--wo-surface,#101d26);border:1px solid var(--wo-accent,#6fc3ba)}
.dl-draft-look img{width:100%;border-radius:12px}.dl-draft-look h3{margin:0 0 6px;font-size:18px}.dl-draft-look p{margin:4px 0;color:#c9d6dc}
@media (max-width:560px){.dl-draft-look{grid-template-columns:1fr}.dl-draft-look img{max-width:300px;justify-self:center}}
.dl-draft-deck{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 16px;margin-top:10px;font-size:14px}
.dl-draft-deck h4{grid-column:1/-1;margin:10px 0 2px;font-size:14px;color:var(--wo-text-sub,#9fb0b8)}
.dl-draft-option{margin:12px 0;padding:12px;border-radius:14px;background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#2c3f4a)}.dl-draft-option.best{border-color:var(--wo-button,#efc379)}
.dl-draft-option h3{display:flex;gap:8px;align-items:center;margin:0 0 4px;font-size:18px}.dl-draft-option h3 .dl-draft-grade{position:static}
.dl-draft-notes{margin:6px 0 8px 18px;padding:0;color:#c9d6dc;font-size:14px;line-height:1.4}.dl-draft-option h4{margin:8px 0 2px;font-size:14px;color:var(--wo-text-sub,#9fb0b8)}
.dl-draft-sub{margin:16px 0 4px;font-size:17px}.dl-draft-row{cursor:pointer}.dl-draft-row:hover{color:#bff0ea}
.dl-draft-pairs{margin:0;padding-left:20px}.dl-draft-pairs li{margin:6px 0}
.dl-draft-cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:4px 16px;font-size:14px}.dl-draft-cols h4{margin:6px 0 2px;color:var(--wo-text-sub,#9fb0b8)}
.dl-draft-pastebox{margin:10px 0}.dl-draft-pastebox textarea{display:block;width:100%;margin:6px 0;font:inherit}
`;

export const draftHtml = `<section id="dl-draft" class="dl-panel dl-draft" aria-labelledby="dl-draft-title"><h2 id="dl-draft-title">Set helper</h2><p class="dl-note">Pick a set. Open packs to build a sealed deck, read the set guide (best color pairs, best commons, bombs, tricks to watch for), or paste the cards you opened to get the best decks you can build. Grades are our own estimate from each card’s job, size and keywords. Box numbers are seeded: the same number opens the same packs.</p><div class="dl-draft-bar"><label>Set<select id="dl-draft-set"><option value="">Loading sets…</option></select></label><label>Packs<select id="dl-draft-count"><option>3</option><option>4</option><option selected>6</option><option>8</option><option>12</option></select></label><label>Box #<input id="dl-draft-seed" type="number" min="1" max="99999" value="1" style="width:90px"></label><button type="button" id="dl-draft-go">Open packs</button><button type="button" id="dl-draft-guide">Set guide</button></div><details class="dl-draft-pastebox"><summary>Paste the cards you opened</summary><textarea id="dl-draft-paste" rows="8" placeholder="2 Mongoose Lizard&#10;1 Firebending Lesson&#10;Sokka's Haiku"></textarea><button type="button" id="dl-draft-find">Find my best decks</button></details><div id="dl-draft-out" aria-live="polite"></div></section>`;

// Runs in the page script: uses Engine, esc, message, load, cache, cacheSave, $.
export const draftClient = '(()=>{\n' + [draftRng, draftRating, draftGrade, draftSheets, takeDistinct, draftPack, sealedOpen, buildForColors, deckNotes, deckOptions, setGuide, parsePool, draftDeckText, cardRoles].map(f => f.toString()).join('\n') + `
const COLORS=${JSON.stringify(COLORS)},BASIC=${JSON.stringify(BASIC)},NAME=${JSON.stringify(NAME)};
` + [front, typeOf, isLand, isBasic, isCreature, colorsOf, cmcOf, textOf, kwOf, landColors, colorName].map((f, i) => 'const ' + ['front', 'typeOf', 'isLand', 'isBasic', 'isCreature', 'colorsOf', 'cmcOf', 'textOf', 'kwOf', 'landColors', 'colorName'][i] + '=' + f.toString() + ';').join('\n') + String.raw`
(()=>{
 const sel=$('dl-draft-set'),out=$('dl-draft-out'),seedIn=$('dl-draft-seed'),countIn=$('dl-draft-count'),paste=$('dl-draft-paste');if(!sel||!out)return;
 const sets=new Map();let shown=[],looking=null;
 const img=c=>{const u=c.card_faces?.[0]?.image_uris?.normal||c.image_uris?.normal||'';return /^https:\/\/cards\.scryfall\.io\//.test(u)?u:'';};
 const playable=c=>{try{return Engine.support(c).kind!=='manual';}catch{return true;}};
 const short=c=>c.name.split(' // ')[0];
 // Sets you can open: expansions and core sets that are out, newest first.
 (async()=>{try{const r=await fetch('https://api.scryfall.com/sets',{headers:{Accept:'application/json'}});const j=await r.json();const today=new Date().toISOString().slice(0,10);
  const list=(j.data||[]).filter(s=>['expansion','core','draft_innovation'].includes(s.set_type)&&s.released_at<=today&&!s.digital&&s.card_count>=100).slice(0,40);
  sel.innerHTML=list.map(s=>'<option value="'+esc(s.code)+'">'+esc(s.name)+' ('+esc(s.code.toUpperCase())+')</option>').join('');}
  catch(e){sel.innerHTML='<option value="">Sets unavailable</option>';}})();
 async function setCards(code){
  if(sets.has(code))return sets.get(code);
  const all=[];let url='https://api.scryfall.com/cards/search?order=set&unique=prints&q='+encodeURIComponent('set:'+code+' is:booster');
  for(let i=0;url&&i<12;i++){if(i)await new Promise(r=>setTimeout(r,120));const r=await fetch(url,{headers:{Accept:'application/json'}});if(!r.ok)throw Error('Card provider returned '+r.status);const j=await r.json();all.push(...(j.data||[]));url=j.has_more?j.next_page:null;}
  const seen=new Set(),cards=all.filter(c=>{if(seen.has(c.oracle_id||c.name))return false;seen.add(c.oracle_id||c.name);return true;});sets.set(code,cards);return cards;
 }
 // Cards not in the chosen set (a pasted list can mix sets): look them up by name.
 async function byNames(names){const found=[];for(let i=0;i<names.length;i+=75){const r=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({identifiers:names.slice(i,i+75).map(name=>({name}))})});if(!r.ok)break;const j=await r.json();found.push(...(j.data||[]));}return found;}
 const setLabel=()=>sel.selectedOptions[0]?.textContent||sel.value.toUpperCase();
 async function withSet(fn){const code=sel.value;if(!code){message('Pick a set first.');return;}out.textContent='Getting the set’s cards from Scryfall…';try{await fn(await setCards(code));}catch(e){out.textContent='Could not do that: '+e.message;}}
 const gradeOf=c=>draftGrade(draftRating(c).score);
 const tile=c=>{const r=draftRating(c),g=draftGrade(r.score);return '<button type="button" class="dl-draft-card'+(looking===c.draftId?' sel':'')+'" data-draft-peek="'+esc(c.draftId||c.id)+'" aria-label="'+esc(c.name)+', grade '+g+'">'+(img(c)?'<img loading="lazy" src="'+esc(img(c))+'" alt="">':'<span class="dl-draft-noimg">'+esc(c.name)+'</span>')+'<span class="dl-draft-grade g-'+g[0]+'">'+g+'</span><span class="dl-draft-why">'+esc(r.why.join(' · ')||'Filler')+(playable(c)?'':'<br><em class="off">Plays by hand in Deck Lab</em>')+'</span></button>';};
 const look=c=>{const r=draftRating(c);return '<div id="dl-draft-look" class="dl-draft-look">'+(img(c)?'<img src="'+esc(img(c))+'" alt="'+esc(c.name)+'">':'')+'<div><h3>'+esc(c.name)+' · '+draftGrade(r.score)+'</h3><p>'+esc(r.why.join(' · ')||'Filler')+'</p><p class="dl-note">'+esc(c.mana_cost||c.card_faces?.[0]?.mana_cost||'')+' '+esc(c.type_line||'')+'</p><p style="white-space:pre-line">'+esc(c.oracle_text||c.card_faces?.map(f=>f.name+': '+(f.oracle_text||'')).join('\n\n')||'')+'</p><button type="button" data-draft-close>Close</button></div></div>';};
 const row=c=>'<div data-draft-peek="'+esc(c.draftId||c.id)+'" class="dl-draft-row">'+esc(short(c))+' <small class="dl-note">'+gradeOf(c)+'</small></div>';
 function deckHtml(d,i){
  const byCurve=d.spells.slice().sort((a,b)=>cmcOf(a)-cmcOf(b)||a.name.localeCompare(b.name));
  return '<article class="dl-draft-option'+(i===0?' best':'')+'"><h3>'+(i===0?'Best deck: ':'Option '+(i+1)+': ')+esc(d.name)+' <span class="dl-draft-grade g-'+d.grade[0]+'">'+d.grade+'</span></h3>'+
   '<p class="dl-note">'+d.spells.filter(isCreature).length+' creatures · '+(23-d.spells.filter(isCreature).length)+' other spells · 17 lands · curve '+d.curve.map((n,k)=>(k===5?'6+':k+1)+':'+n).join(' ')+'</p>'+
   '<ul class="dl-draft-notes">'+d.notes.map(n=>'<li>'+esc(n)+'</li>').join('')+'</ul>'+
   (d.swaps.length?'<h4>Cards to swap</h4><ul class="dl-draft-notes">'+d.swaps.map(s=>'<li><b>'+esc(short(s.in))+'</b> ('+gradeOf(s.in)+') for '+esc(short(s.out))+' ('+gradeOf(s.out)+') · '+esc(s.note)+'</li>').join('')+'</ul>':'')+
   '<div class="dl-draft-bar"><button type="button" data-draft-play="'+i+'">Play it</button><button type="button" data-draft-copy="'+i+'">Copy list</button></div>'+
   '<details><summary>Deck list</summary><div class="dl-draft-deck"><h4>Spells (23)</h4>'+byCurve.map(row).join('')+'<h4>Lands (17)</h4>'+d.lands.map(row).join('')+Object.entries(d.basics).filter(([,n])=>n).map(([n,k])=>'<div>'+k+' '+esc(n)+'</div>').join('')+'</div></details></article>';
 }
 let decks=[],rivalFor=null;
 function showPool(title,pool,rival){
  shown=pool;decks=deckOptions(pool,{playable,count:3});rivalFor=rival;
  const sorted=pool.slice().sort((a,b)=>draftRating(b).score-draftRating(a).score);
  out.innerHTML='<p class="dl-draft-status">'+title+'</p>'+decks.map(deckHtml).join('')+
   '<h3 class="dl-draft-sub">Your '+pool.length+' cards, best first</h3><p class="dl-note">Tap a card to read it.</p><div id="dl-draft-lookbox"></div><div class="dl-draft-pack">'+sorted.map(tile).join('')+'</div>';
 }
 const prime=deck=>{for(const c of [...deck.spells,...deck.lands])if(c.set&&c.collector_number)cache[c.set+'/'+c.collector_number]={at:Date.now(),card:c};cacheSave();};
 async function play(i){
  const mine=decks[i];if(!mine)return;const rival=rivalFor?rivalFor():null;if(!rival){message('Could not build an opponent deck.');return;}
  const adv=$('dl-advanced');if(adv)adv.open=true;prime(mine);prime(rival);$('dl-format').value='casual';$('dl-format').dispatchEvent(new Event('change'));
  $('dl-list-0').value=draftDeckText(mine);$('dl-list-1').value=draftDeckText(rival);const nm=(k,v)=>{const el=$('dl-name-'+k);if(el){el.value=v;el.dispatchEvent(new Event('input'));}};nm(0,'Your sealed deck');nm(1,'Bot sealed deck');
  await load(0);await load(1);message('Your deck is deck 1; a bot’s best deck from its own packs ('+colorName(rival.colors)+') is deck 2. Press Start to play.');($('dl-start')||$('dl-list-0')).scrollIntoView({behavior:'smooth',block:'center'});
 }
 out.addEventListener('click',e=>{
  const p=e.target.closest('[data-draft-play]');if(p){play(Number(p.dataset.draftPlay));return;}
  const cp=e.target.closest('[data-draft-copy]');if(cp){navigator.clipboard?.writeText(draftDeckText(decks[Number(cp.dataset.draftCopy)]));message('Deck list copied.');return;}
  if(e.target.closest('[data-draft-close]')){looking=null;const lb=$('dl-draft-lookbox');if(lb)lb.innerHTML='';return;}
  const pk=e.target.closest('[data-draft-peek]');if(!pk)return;const id=pk.dataset.draftPeek;const c=shown.find(x=>(x.draftId||x.id)===id);if(!c)return;
  looking=id;let lb=$('dl-draft-lookbox');if(!lb){lb=document.createElement('div');lb.id='dl-draft-lookbox';out.prepend(lb);}lb.innerHTML=look(c);lb.scrollIntoView({behavior:'smooth',block:'nearest'});
 });
 $('dl-draft-go').onclick=()=>withSet(cards=>{
  const seed=Number(seedIn.value)||1,count=Number(countIn.value)||6,{pool}=sealedOpen(cards,seed,count);
  showPool(esc(setLabel())+' · <b>Box #'+seed+'</b> · '+count+' packs opened',pool,()=>deckOptions(sealedOpen(cards,seed+7919,count).pool,{playable,count:1})[0]);
 });
 $('dl-draft-guide').onclick=()=>withSet(cards=>{
  const g=setGuide(cards);shown=cards.map(c=>({...c,draftId:c.id}));
  const list=cs=>cs.map(c=>row({...c,draftId:c.id})).join('');
  out.innerHTML='<p class="dl-draft-status">'+esc(setLabel())+' · <b>Set guide</b> · '+cards.length+' cards</p><div id="dl-draft-lookbox"></div>'+
   '<h3 class="dl-draft-sub">Best color pairs</h3><ol class="dl-draft-pairs">'+g.pairs.slice(0,5).map(p=>'<li><b>'+esc(p.name)+'</b>'+(p.theme?' · '+esc(p.theme):'')+(p.signpost?' · signpost: '+esc(short(p.signpost)):'')+'<div class="dl-draft-deck">'+list(p.key)+'</div></li>').join('')+'</ol>'+
   '<h3 class="dl-draft-sub">Best commons by color</h3><div class="dl-draft-cols">'+COLORS.map(x=>'<div><h4>'+NAME[x]+'</h4>'+list(g.commons[x])+'</div>').join('')+'</div>'+
   '<h3 class="dl-draft-sub">Bombs: take and play these</h3><div class="dl-draft-deck">'+list(g.bombs)+'</div>'+
   '<h3 class="dl-draft-sub">Watch out for</h3><p class="dl-note">Common instant-speed cards. When they leave this color’s mana open, expect one of these.</p><div class="dl-draft-deck">'+g.watch.map(w=>'<div data-draft-peek="'+esc(w.card.id)+'" class="dl-draft-row">'+esc(short(w.card))+' <small class="dl-note">'+esc(w.kind)+' · '+esc(colorName(colorsOf(w.card)))+'</small></div>').join('')+'</div>';
 });
 $('dl-draft-find').onclick=()=>withSet(async cards=>{
  const r=parsePool(paste.value,cards);let pool=r.pool,missing=r.missing;
  if(missing.length){const extra=await byNames(missing.map(m=>m.name));const more=parsePool(missing.map(m=>m.n+' '+m.name).join('\n'),extra);pool=pool.concat(more.pool.map((c,k)=>({...c,draftId:c.id+':x'+k})));missing=more.missing;}
  if(pool.length<20){out.innerHTML='<p class="dl-draft-status">Paste at least 20 cards, one per line (like “2 Mongoose Lizard”).'+(missing.length?' Not found: '+esc(missing.map(m=>m.name).join(', ')):'')+'</p>';return;}
  const seed=Number(seedIn.value)||1;
  showPool('Your pasted cards · <b>'+pool.length+' cards</b>'+(missing.length?' · not found: '+esc(missing.map(m=>m.name).join(', ')):''),pool,()=>deckOptions(sealedOpen(cards,seed+7919,6).pool,{playable,count:1})[0]);
 });
})();
})();
`;
