import { cardRoles, needsStyles, needsThemeHtml, needsPanelHtml, needsClient } from './deck-lab-needs.mjs';
import { ladderWeek, checkLadderRun, pickLadderBoard } from './deck-lab-ghosts.mjs';
import { houseDecks } from './deck-lab-house-decks.mjs';
// DECK BUILDER (2026-12-04: "Do items 1 2 3 4"): the public Deck Lab gets
//  1. a card-search deck builder (Scryfall search, tap to add, mana curve and counts as you go),
//  2. "buy this deck from us": which cards the store has in stock, one tap puts them all in the cart,
//  3. decks saved to the customer's themanapocket.com account (any device),
//  4. import from a Moxfield or Archidekt link.
// Everything lives under /deck-lab/* because only that path reaches this Worker on www.themanapocket.com.

// ── Pure helpers (also sent to the browser via toString, so keep them self-contained) ──

// "Fated Firepower (Showcase)", "The Banyan Tree - The Great Henge (Borderless)" and "Demonic Tutor (J20)" are how
// store inventory names singles: the printed name, a " - " Universes Beyond alias, and a parenthetical treatment.
export function cardKey(name) {
  return String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function inventoryCardKeys(name) {
  let base = String(name || '').trim();
  for (let i = 0; i < 4; i++) base = base.replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').trim();
  const keys = new Set([cardKey(base)]);
  for (const part of base.split(/\s+-\s+|\s*\/\/\s*/)) keys.add(cardKey(part));
  keys.delete('');
  return [...keys];
}

export function deckCardKeys(name) {
  const keys = new Set([cardKey(name)]);
  const front = String(name || '').split(/\s*\/\/\s*/)[0];
  keys.add(cardKey(front));
  keys.delete('');
  return [...keys];
}

export function parseDeckText(text) {
  const rows = [];
  let section = 'main';
  for (const raw of String(text || '').slice(0, 60000).split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const head = /^(deck|mainboard|main|commanders?|sideboard|maybeboard|companion):?$/i.exec(line);
    if (head) { const h = head[1].toLowerCase(); section = /^commander/.test(h) ? 'commander' : h === 'sideboard' || h === 'companion' ? 'sideboard' : h === 'maybeboard' ? 'maybe' : 'main'; continue; }
    if (/^SB:/i.test(line)) { line = line.slice(3).trim(); }
    const m = /^(\d+)\s*x?\s+(.+?)\s*$/i.exec(line);
    if (!m) continue;
    const name = m[2].replace(/\s+\*[A-Z]\*$/, '').replace(/\s+\([a-z0-9]{2,8}\)(\s+[a-z0-9-]+)?$/i, '').trim();
    const qty = Math.min(250, Number(m[1]) || 0);
    if (!qty || !name || name.length > 150 || section === 'maybe') continue;
    const sec = /^SB:/i.test(raw.trim()) ? 'sideboard' : section;
    const same = rows.find(r => r.section === sec && r.name.toLowerCase() === name.toLowerCase());
    if (same) same.qty += qty; else rows.push({ name, qty, section: sec });
  }
  return rows;
}

export function deckRowsToText(rows) {
  const part = (sec, title) => {
    const list = rows.filter(r => r.section === sec && r.qty > 0);
    return list.length ? title + '\n' + list.map(r => r.qty + ' ' + r.name).join('\n') : '';
  };
  return [part('commander', 'Commander'), part('main', 'Deck'), part('sideboard', 'Sideboard')].filter(Boolean).join('\n\n');
}

export function parseDeckUrl(input) {
  let u;
  try { u = new URL(String(input || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'archidekt.com') { const m = /^\/(?:api\/)?decks\/(\d{1,12})(?:\/|$)/.exec(u.pathname); return m ? { site: 'archidekt', id: m[1] } : null; }
  if (host === 'moxfield.com') { const m = /^\/decks\/([A-Za-z0-9_-]{4,40})(?:\/|$)/.exec(u.pathname); return m ? { site: 'moxfield', id: m[1] } : null; }
  return null;
}

const ARCHIDEKT_FORMATS = { 1: 'standard', 2: 'modern', 3: 'commander', 4: 'legacy', 5: 'vintage', 6: 'pauper', 15: 'pioneer' };
// Moxfield's format names, to Deck Lab's (the card provider's legality keys).
const MOXFIELD_FORMATS = { standard: 'standard', pioneer: 'pioneer', modern: 'modern', legacy: 'legacy', vintage: 'vintage', pauper: 'pauper', historic: 'historic', timeless: 'timeless', premodern: 'premodern', commander: 'commander', duelcommander: 'duel', historicbrawl: 'brawl', brawl: 'standardbrawl', standardbrawl: 'standardbrawl', paupercommander: 'paupercommander', pauperedh: 'paupercommander' };

export function archidektToDeck(j) {
  const excluded = new Set((j?.categories || []).filter(c => c && c.includedInDeck === false).map(c => String(c.name || '').toLowerCase()));
  const rows = [];
  for (const c of j?.cards || []) {
    const cats = (c.categories || []).map(x => String(x || '').toLowerCase());
    const name = String(c.card?.oracleCard?.name || c.card?.name || '').trim();
    const qty = Number(c.quantity) || 0;
    if (!name || qty <= 0) continue;
    let section = 'main';
    if (cats.includes('commander')) section = 'commander';
    else if (cats.includes('sideboard')) section = 'sideboard';
    else if (cats.includes('maybeboard') || cats.some(x => excluded.has(x))) continue;
    rows.push({ name, qty, section });
  }
  return { name: String(j?.name || 'Imported deck').slice(0, 80), format: ARCHIDEKT_FORMATS[j?.deckFormat] || 'casual', rows };
}

export function moxfieldToDeck(j) {
  const boards = j?.boards
    ? Object.fromEntries(Object.entries(j.boards).map(([k, v]) => [k, v?.cards || {}]))
    : { mainboard: j?.mainboard, sideboard: j?.sideboard, commanders: j?.commanders, companions: j?.companions };
  const where = { commanders: 'commander', mainboard: 'main', sideboard: 'sideboard', companions: 'sideboard' };
  const rows = [];
  for (const [board, section] of Object.entries(where)) {
    for (const v of Object.values(boards[board] || {})) {
      const name = String(v?.card?.name || '').trim(), qty = Number(v?.quantity) || 0;
      if (name && qty > 0) rows.push({ name, qty, section });
    }
  }
  const f = String(j?.format || '').toLowerCase();
  return { name: String(j?.name || 'Imported deck').slice(0, 80), format: MOXFIELD_FORMATS[f.replace(/[^a-z]/g, '')] || 'casual', rows };
}

const isMagicItem = i => /magic|mtg/i.test([i?.category, i?.categorySlug, i?.game].filter(Boolean).join(' '));

// For each card name the deck asks for: the store's copies that are actually for sale, cheapest first.
export function matchStock(names, items, itemUrl = i => '/item/' + encodeURIComponent(i.id)) {
  const byKey = new Map();
  for (const i of items || []) {
    if (!isMagicItem(i) || !(Number(i.quantity ?? 1) > 0) || !(Number(i.price) > 0)) continue;
    for (const k of inventoryCardKeys(i.name)) { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(i); }
  }
  const out = {};
  for (const name of names) {
    const seen = new Set(), hits = [];
    for (const k of deckCardKeys(name)) for (const i of byKey.get(k) || []) if (!seen.has(i.id)) { seen.add(i.id); hits.push(i); }
    if (!hits.length) continue;
    out[name] = hits.sort((a, b) => a.price - b.price).slice(0, 5).map(i => ({
      id: i.id, name: i.name, set: i.set || '', finish: i.finish || i.variant || '', condition: i.condition || '',
      price: Math.round(Number(i.price) * 100) / 100, image: i.image || '', available: Math.max(1, Math.floor(Number(i.quantity ?? 1)) || 1), url: itemUrl(i),
    }));
  }
  return out;
}

// ── Worker API: /deck-lab/api/{stock,import,decks} ──

export const DECK_FORMATS = { casual: {}, standard: {}, pioneer: {}, modern: {}, legacy: {}, vintage: {}, pauper: {}, historic: {}, timeless: {}, premodern: {},
  commander: { cmd: true, size: 100 }, duel: { cmd: true, size: 100 }, brawl: { cmd: true, size: 100 }, standardbrawl: { cmd: true, size: 60 }, paupercommander: { cmd: true, size: 100 } };
const FORMATS = Object.keys(DECK_FORMATS);
const MAX_DECKS = 50;

function jsonResponse(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
}

async function readBody(request, max) {
  const raw = await request.text();
  if (raw.length > max) return { error: jsonResponse({ ok: false, error: 'That deck is too large.' }, 413) };
  try { return { data: raw ? JSON.parse(raw) : {} }; } catch { return { error: jsonResponse({ ok: false, error: 'Invalid request.' }, 400) }; }
}

async function fetchDeckJson(target, fetchImpl) {
  const api = target.site === 'archidekt'
    ? 'https://archidekt.com/api/decks/' + target.id + '/'
    : 'https://api2.moxfield.com/v3/decks/all/' + target.id;
  const r = await fetchImpl(api, { headers: { Accept: 'application/json', 'User-Agent': 'ManaPocketDeckLab/1.0 (+https://www.themanapocket.com/deck-lab)' }, signal: AbortSignal.timeout(12000) });
  if (r.status === 404) throw Object.assign(Error('That deck was not found. Check the link, and make sure the deck is public.'), { status: 404 });
  if (!r.ok) throw Object.assign(Error((target.site === 'moxfield' ? 'Moxfield' : 'Archidekt') + ' did not answer (' + r.status + '). Use the site’s Export → copy as text, then paste it.'), { status: 502 });
  const j = await r.json();
  return target.site === 'archidekt' ? archidektToDeck(j) : moxfieldToDeck(j);
}

export async function handleDeckLabApi(request, env, deps) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/deck-lab/api/')) return null;
  const route = url.pathname.slice('/deck-lab/api/'.length).replace(/\/$/, '');
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const limited = async (key, n, sec) => deps.limit ? deps.limit(env, 'decklab-' + key + ':' + ip, n, sec) : null;

  if (route === 'stock' && request.method === 'POST') {
    const stop = await limited('stock', 30, 60); if (stop) return stop;
    const body = await readBody(request, 30000); if (body.error) return body.error;
    const names = [...new Set((Array.isArray(body.data?.names) ? body.data.names : []).map(n => String(n || '').trim().slice(0, 150)).filter(Boolean))].slice(0, 250);
    if (!names.length) return jsonResponse({ ok: true, stock: {} });
    const items = await deps.catalog();
    return jsonResponse({ ok: true, stock: matchStock(names, items, deps.itemUrl) });
  }

  if (route === 'import' && request.method === 'GET') {
    const target = parseDeckUrl(url.searchParams.get('url'));
    if (!target) return jsonResponse({ ok: false, error: 'Paste a public Moxfield or Archidekt deck link.' }, 400);
    const cacheKey = new Request('https://deck-lab.cache/import/' + target.site + '/' + target.id);
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    const hit = cache && await cache.match(cacheKey).catch(() => null);
    if (hit) return jsonResponse(await hit.json());
    const stop = await limited('import', 10, 60); if (stop) return stop;
    try {
      const deck = await fetchDeckJson(target, deps.fetch || fetch);
      if (!deck.rows.length) return jsonResponse({ ok: false, error: 'That deck has no cards, or it is private.' }, 404);
      const out = { ok: true, site: target.site, name: deck.name, format: deck.format, rows: deck.rows, text: deckRowsToText(deck.rows) };
      if (cache) deps.ctx?.waitUntil?.(cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'max-age=600' } })));
      return jsonResponse(out);
    } catch (e) {
      return jsonResponse({ ok: false, error: e.status ? e.message : 'Could not read that deck right now. Use the site’s Export → copy as text, then paste it.' }, e.status || 502);
    }
  }

  if (route === 'decks') {
    const stop = await limited('decks', 60, 60); if (stop) return stop;
    const auth = await deps.auth(request, env);
    if (auth.error) return jsonResponse({ ok: false, error: 'Log in to save decks to your account.' }, 401);
    const uid = encodeURIComponent(auth.user.id);
    const id = String(url.searchParams.get('id') || '');
    if (id && !/^[0-9a-f-]{36}$/i.test(id)) return jsonResponse({ ok: false, error: 'Unknown deck.' }, 400);
    if (request.method === 'GET') {
      if (id) {
        const { data } = await deps.db(`deck_lab_decks?user_id=eq.${uid}&id=eq.${id}&select=id,name,format,list,source_url,updated_at&limit=1`);
        return data?.[0] ? jsonResponse({ ok: true, deck: data[0] }) : jsonResponse({ ok: false, error: 'Deck not found.' }, 404);
      }
      const { data } = await deps.db(`deck_lab_decks?user_id=eq.${uid}&select=id,name,format,card_count,updated_at&order=updated_at.desc&limit=${MAX_DECKS}`);
      return jsonResponse({ ok: true, decks: data || [] });
    }
    if (request.method === 'POST') {
      const body = await readBody(request, 40000); if (body.error) return body.error;
      const name = String(body.data?.name || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 80);
      const list = String(body.data?.list || '').slice(0, 20000);
      const format = FORMATS.includes(body.data?.format) ? body.data.format : 'casual';
      const source = parseDeckUrl(body.data?.sourceUrl) ? String(body.data.sourceUrl).slice(0, 300) : null;
      const rows = parseDeckText(list);
      if (!name) return jsonResponse({ ok: false, error: 'Give the deck a name.' }, 400);
      if (!rows.length) return jsonResponse({ ok: false, error: 'Add some cards first.' }, 400);
      const { data: mine } = await deps.db(`deck_lab_decks?user_id=eq.${uid}&select=name&limit=${MAX_DECKS + 1}`);
      if ((mine || []).length >= MAX_DECKS && !(mine || []).some(d => d.name === name)) return jsonResponse({ ok: false, error: 'You have ' + MAX_DECKS + ' saved decks. Delete one first.' }, 400);
      const record = { user_id: auth.user.id, name, format, list: deckRowsToText(rows), card_count: rows.reduce((s, r) => s + r.qty, 0), source_url: source, updated_at: new Date().toISOString() };
      const { response, data } = await deps.db('deck_lab_decks?on_conflict=user_id,name&select=id,name,format,card_count,updated_at', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(record) });
      if (!response?.ok) return jsonResponse({ ok: false, error: 'Could not save the deck. Try again.' }, 502);
      return jsonResponse({ ok: true, deck: data?.[0] || null });
    }
    if (request.method === 'DELETE' && id) {
      const { response } = await deps.db(`deck_lab_decks?user_id=eq.${uid}&id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return response?.ok ? jsonResponse({ ok: true }) : jsonResponse({ ok: false, error: 'Could not delete the deck.' }, 502);
    }
  }
  // GHOST DECKS (2026-12-27: "byild decks people can upload to play against"): a deck shared under a league name.
  // Anyone can list them (cached a minute; the list is small); a logged-in player shares up to MAX_GHOSTS and can
  // take their own down.
  if (route === 'ghosts') {
    if (request.method === 'GET' && !url.searchParams.get('mine')) {
      const family = url.searchParams.get('family') === 'commander' ? 'commander' : 'standard';
      const cacheKey = new Request('https://deck-lab.cache/ghosts/' + family);
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const hit = cache && await cache.match(cacheKey).catch(() => null);
      if (hit) return jsonResponse(await hit.json());
      const stop = await limited('ghosts', 60, 60); if (stop) return stop;
      const { data } = await deps.db(`deck_lab_ghosts?family=eq.${family}&select=id,owner,name,family,format,list,card_count,updated_at&order=updated_at.desc&limit=${MAX_GHOST_LIST}`);
      const out = { ok: true, ghosts: data || [] };
      if (cache) deps.ctx?.waitUntil?.(cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'max-age=60' } })));
      return jsonResponse(out);
    }
    const stop = await limited('ghosts-mine', 30, 60); if (stop) return stop;
    const auth = await deps.auth(request, env);
    if (auth.error) return jsonResponse({ ok: false, error: 'Log in to share a ghost deck.' }, 401);
    const uid = encodeURIComponent(auth.user.id);
    if (request.method === 'GET') {
      const { data } = await deps.db(`deck_lab_ghosts?user_id=eq.${uid}&select=id,owner,name,family,format,card_count,updated_at&order=updated_at.desc&limit=${MAX_GHOSTS}`);
      return jsonResponse({ ok: true, ghosts: data || [] });
    }
    if (request.method === 'POST') {
      const body = await readBody(request, 40000); if (body.error) return body.error;
      const owner = cleanGhostText(body.data?.owner, 24), name = cleanGhostText(body.data?.name, 60);
      const format = FORMATS.includes(body.data?.format) ? body.data.format : 'standard';
      const family = DECK_FORMATS[format]?.cmd ? 'commander' : 'standard';
      const rows = parseDeckText(String(body.data?.list || '').slice(0, 20000));
      if (!owner) return jsonResponse({ ok: false, error: 'Pick a league name (letters and numbers).' }, 400);
      if (!name) return jsonResponse({ ok: false, error: 'Give the deck a name.' }, 400);
      const main = rows.filter(r => r.section !== 'sideboard').reduce((t, r) => t + r.qty, 0);
      const need = family === 'commander' ? DECK_FORMATS[format].size || 100 : 60;
      if (family === 'commander' ? main !== need || !rows.some(r => r.section === 'commander') : main < need) return jsonResponse({ ok: false, error: family === 'commander' ? 'A Commander ghost needs exactly ' + need + ' cards with a commander.' : 'A ghost deck needs at least 60 main-deck cards.' }, 400);
      const { data: mine } = await deps.db(`deck_lab_ghosts?user_id=eq.${uid}&select=name&limit=${MAX_GHOSTS + 1}`);
      if ((mine || []).length >= MAX_GHOSTS && !(mine || []).some(d => d.name === name)) return jsonResponse({ ok: false, error: 'You have ' + MAX_GHOSTS + ' ghost decks. Take one down first.' }, 400);
      const record = { user_id: auth.user.id, owner, name, family, format, list: deckRowsToText(rows), card_count: main, updated_at: new Date().toISOString() };
      const { response, data } = await deps.db('deck_lab_ghosts?on_conflict=user_id,name&select=id,owner,name,family,format,card_count,updated_at', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(record) });
      if (!response?.ok) return jsonResponse({ ok: false, error: 'Could not share the deck. Try again.' }, 502);
      return jsonResponse({ ok: true, ghost: data?.[0] || null });
    }
    const id = String(url.searchParams.get('id') || '');
    if (request.method === 'DELETE' && /^[0-9a-f-]{36}$/i.test(id)) {
      const { response } = await deps.db(`deck_lab_ghosts?user_id=eq.${uid}&id=eq.${id}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      return response?.ok ? jsonResponse({ ok: true }) : jsonResponse({ ok: false, error: 'Could not take the deck down.' }, 502);
    }
  }
  // WEEKLY LEADERBOARD (2026-12-27: "Make the ladder save a weekly leaderboard."): a logged-in player's finished
  // ladder run is saved for the week; the board is the result the most players got (seeded, so honest runs match).
  if (route === 'ladder') {
    const family = (request.method === 'GET' ? url.searchParams.get('family') : null) === 'commander' ? 'commander' : 'standard';
    if (request.method === 'GET') {
      const cacheKey = new Request('https://deck-lab.cache/ladder/' + family);
      const cache = typeof caches !== 'undefined' ? caches.default : null;
      const hit = cache && await cache.match(cacheKey).catch(() => null);
      if (hit) return jsonResponse(await hit.json());
      const stop = await limited('ladder', 60, 60); if (stop) return stop;
      const out = await ladderBoard(deps, family);
      if (cache) deps.ctx?.waitUntil?.(cache.put(cacheKey, new Response(JSON.stringify(out), { headers: { 'Cache-Control': 'max-age=60' } })));
      return jsonResponse(out);
    }
    if (request.method === 'POST') {
      const stop = await limited('ladder-save', 10, 600); if (stop) return stop;
      const auth = await deps.auth(request, env);
      if (auth.error) return jsonResponse({ ok: false, error: 'Log in to post to the weekly leaderboard.' }, 401);
      const body = await readBody(request, 60000); if (body.error) return body.error;
      const fam = body.data?.family === 'commander' ? 'commander' : 'standard';
      const house = houseDecks.filter(d => d.format === fam);
      const { data: ghostRows } = await deps.db(`deck_lab_ghosts?family=eq.${fam}&select=id,name,owner&limit=500`);
      const decks = Object.fromEntries([...house.map(d => ['house:' + d.id, { name: d.name, kind: 'house' }]), ...(ghostRows || []).map(g => ['ghost:' + g.id, { name: g.name, owner: g.owner, kind: 'ghost' }])]);
      const run = checkLadderRun(body.data, decks, house.map(d => 'house:' + d.id));
      if (run.error) return jsonResponse({ ok: false, error: run.error }, 400);
      const week = ladderWeek(), champ = run.standings[0];
      const record = { user_id: auth.user.id, week, family: fam, games_per_pair: run.n, deckset_hash: await sha256Hex(run.deckset), result_hash: await sha256Hex(run.result), deck_count: run.standings.length, standings: run.standings, champ_name: champ.name, champ_owner: champ.owner || '' };
      const { response } = await deps.db('deck_lab_ladder_runs?on_conflict=user_id,week,family,deckset_hash,games_per_pair', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(record) });
      if (!response?.ok) return jsonResponse({ ok: false, error: 'Could not save the ladder. Try again.' }, 502);
      return jsonResponse({ ok: true, week, champ: champ.name });
    }
  }
  return jsonResponse({ ok: false, error: 'Not found' }, 404);
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// This week's board (one standings row read) and the champs of the last eight weeks.
async function ladderBoard(deps, family) {
  const week = ladderWeek(), since = new Date(Date.parse(week + 'T12:00:00Z') - 8 * 7 * 86400000).toISOString().slice(0, 10);
  const { data } = await deps.db(`deck_lab_ladder_runs?family=eq.${family}&week=gte.${since}&select=id,week,deckset_hash,result_hash,games_per_pair,deck_count,created_at,champ_name,champ_owner&order=week.desc&limit=1000`);
  const byWeek = new Map();
  for (const r of data || []) { if (!byWeek.has(r.week)) byWeek.set(r.week, []); byWeek.get(r.week).push(r); }
  const pick = rows => { const b = pickLadderBoard(rows); return b ? { ...b, row: rows.find(r => r.id === b.id) } : null; };
  const now = pick(byWeek.get(week) || []);
  let board = null;
  if (now) {
    const { data: one } = await deps.db(`deck_lab_ladder_runs?id=eq.${now.id}&select=standings&limit=1`);
    board = { standings: one?.[0]?.standings || [], confirmations: now.confirmations, n: now.n, decks: now.decks, at: now.at, disputed: now.disputed };
  }
  const past = [...byWeek.keys()].filter(w => w !== week).sort().reverse().map(w => { const b = pick(byWeek.get(w)); return b && { week: w, champ: b.row.champ_name, owner: b.row.champ_owner, confirmations: b.confirmations }; }).filter(Boolean);
  return { ok: true, week, family, board, past };
}
const MAX_GHOSTS = 5, MAX_GHOST_LIST = 60;
// League and deck names: letters, numbers, spaces and a little punctuation; nothing that could look like a link.
export function cleanGhostText(v, max) {
  return String(v || '').normalize('NFKC').replace(/[^\p{L}\p{N} '!?&_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

// ── Page: styles, markup, browser script ──

export const builderStyles = `.dlb{margin-bottom:20px}.dlb h2{margin-top:0}.dlb-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}.dlb-row input{flex:1 1 240px;width:auto}.dlb-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:20px;margin-top:14px}.dlb-results{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;max-height:560px;overflow:auto;padding:4px}.dlb-hit{padding:0!important;border:0!important;background:transparent!important;min-height:0!important;position:relative;border-radius:8px}.dlb-hit img{width:100%;aspect-ratio:5/7;object-fit:cover;border-radius:7px;display:block}.dlb-hit span{position:absolute;inset:auto 4px 4px auto;background:var(--wo-button,#efc379);color:var(--wo-on-button,#17232d);border-radius:20px;padding:1px 8px;font-weight:800}.dlb-hit .dlb-fb{aspect-ratio:5/7;background:var(--wo-surface-alt,#344653);border-radius:7px;display:grid;place-items:center;padding:6px;font-size:12px}.dlb-stats{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end;margin:8px 0}.dlb-count{font-size:26px;color:var(--wo-button,#efc379);font-weight:800}.dlb-curve{display:flex;gap:4px;align-items:flex-end;height:70px}.dlb-curve div{width:22px;background:var(--wo-accent,#9ee1db);border-radius:4px 4px 0 0;position:relative;min-height:2px}.dlb-curve i{position:absolute;bottom:-18px;left:0;right:0;text-align:center;font-style:normal;font-size:11px;color:var(--wo-text-sub,#bbccd6)}.dlb-curve b{position:absolute;top:-16px;left:0;right:0;text-align:center;font-size:11px}.dlb-pips{display:flex;gap:6px;flex-wrap:wrap}.dlb-pips span{padding:2px 8px;border-radius:12px;background:var(--wo-surface-alt,#20323e);border:1px solid var(--wo-border-strong,#627681);font-size:13px}.dlb-list{max-height:520px;overflow:auto}.dlb-list h3{font-size:14px;margin:12px 0 4px;color:var(--wo-button,#efc379);letter-spacing:.04em}.dlb-line{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid #2c3f4b}.dlb-line .dlb-name{overflow-wrap:anywhere}.dlb-line button{min-height:34px!important;padding:2px 10px!important}.dlb-q{font-weight:800;min-width:2ch;text-align:right}.dlb-stock{font-size:12px;color:#9be59b;display:block}.dlb-stock.no{color:var(--wo-text-sub,#bbccd6)}.dlb-buy{margin-top:14px;border-top:1px solid var(--wo-border,#42535e);padding-top:10px}.dlb-buy li{margin:4px 0}.dlb-decks li{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0}.dlb-decks li span{flex:1 1 160px}@media(max-width:820px){.dlb-grid{grid-template-columns:minmax(0,1fr)}.dlb-results{max-height:380px}}`+needsStyles;

export const builderHtml = `<section class="dl-panel dlb" id="dl-builder" aria-labelledby="dlb-title"><h2 id="dlb-title">Build a deck</h2><p class="dl-note">Search any Magic card and tap it to add. Your deck shows its mana curve as you go, which cards we have in stock, and saves to your account when you’re logged in.</p>
<div class="dlb-row"><input id="dlb-url" inputmode="url" maxlength="300" placeholder="Paste a Moxfield or Archidekt deck link" aria-label="Moxfield or Archidekt deck link"><button id="dlb-import">Import link</button></div>
<div class="dlb-grid"><div>${needsThemeHtml}<div class="dlb-row"><input id="dlb-q" type="search" maxlength="200" placeholder="Search cards · e.g. Sol Ring, t:dragon c:r" aria-label="Search cards"><button id="dlb-browse">Browse all cards</button><select id="dlb-to" aria-label="Add cards to"><option value="main">Add to deck</option><option value="sideboard">Add to sideboard</option><option value="commander">Set as commander</option></select></div><p id="dlb-search-note" class="dl-note" role="status">Search uses Scryfall syntax and your selected format.</p><div id="dlb-results" class="dlb-results"></div><nav id="dlb-pages" aria-label="Card result pages" hidden><button id="dlb-prev">Previous page</button> <button id="dlb-next">Next page</button></nav></div>
<div><label for="dlb-name">Deck name</label><input id="dlb-name" maxlength="80" value="My new deck"><div class="dlb-stats"><div><div id="dlb-count" class="dlb-count">0</div><div class="dl-note" id="dlb-count-note">cards</div></div><div class="dlb-curve" id="dlb-curve" aria-label="Mana curve"></div></div><div id="dlb-pips" class="dlb-pips"></div>${needsPanelHtml}
<div class="dl-actions"><button id="dlb-test" class="primary">Test this deck</button><button id="dlb-stock-btn">What’s in stock?</button><button id="dlb-save">Save to my account</button><button id="dlb-copy">Copy list</button><button id="dlb-tcg">Buy on TCGplayer</button><button id="dlb-clear">Clear</button></div><p id="dlb-status" class="dl-status" role="status">Your deck is kept on this device until you save it.</p>
<div id="dlb-list" class="dlb-list"></div><div id="dlb-buy" class="dlb-buy" hidden></div>
<details id="dlb-mine" class="dlb-decks"><summary>My saved decks</summary><div id="dlb-mine-body"><p class="dl-note">Loading…</p></div></details></div></div></section>`;

export const builderClient = [cardKey, deckCardKeys, parseDeckText, deckRowsToText].map(f => f.toString()).join('\n') + String.raw`
(function(){
'use strict';
const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='mp-deck-lab-builder-v1',CARDS='mp-deck-lab-builder-cards-v1',SESSION_KEY='mp-foc-session-v1',SUPABASE_URL='https://vroknjrxubsqyexngwus.supabase.co',SUPABASE_KEY='sb_publishable_wbpX2nL8l-4NbXtZNG_bjA_nabSYaJ5';
const BASIC=/^(plains|island|swamp|mountain|forest|wastes|snow-covered (plains|island|swamp|mountain|forest))$/i;
let deck={name:'My new deck',rows:[],sourceUrl:''},cards={},stock=null,searchTimer=null,searchSeq=0;
let searchPage=1,searchMore=false,browsing=false;
try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s&&Array.isArray(s.rows))deck=s;}catch(_){}
try{cards=JSON.parse(localStorage.getItem(CARDS)||'{}')||{};}catch(_){}
const status=t=>{$('dlb-status').textContent=t;};
function persist(){try{localStorage.setItem(KEY,JSON.stringify(deck));const keep={};for(const r of deck.rows){const k=r.name.toLowerCase();if(cards[k])keep[k]=cards[k];}cards=keep;localStorage.setItem(CARDS,JSON.stringify(cards));}catch(_){}}
function slim(c){const face=c.card_faces?.[0]||{};const img=c.image_uris?.normal||face.image_uris?.normal||'';return{name:c.name,cmc:Number(c.cmc)||0,type:c.type_line||face.type_line||'',colors:c.color_identity||c.colors||[],img:/^https:\/\/cards\.scryfall\.io\//.test(img)?img:'',legal:c.legalities||{},roles:cardRoles(c),kw:(c.keywords||[]).map(k=>String(k).toLowerCase())};}
function typeOf(t){t=String(t||'');for(const k of ['Creature','Planeswalker','Battle','Instant','Sorcery','Artifact','Enchantment','Land'])if(t.includes(k))return k;return 'Other';}
function add(c,section){const info=slim(c),k=info.name.toLowerCase();cards[k]=info;if(section==='commander'){deck.rows=deck.rows.filter(r=>r.section!=='commander');deck.rows.unshift({name:info.name,qty:1,section:'commander'});}else{const r=deck.rows.find(x=>x.section===section&&x.name.toLowerCase()===k);const limit=BASIC.test(info.name)?250:/^a deck can have any number/i.test(c.oracle_text||'')?250:FMT[selectedFormat()]?.cmd?1:4;if(r){if(r.qty>=limit){status('Already at '+limit+' '+info.name+(limit===1?' (Commander decks allow one copy).':'.'));return;}r.qty++;}else deck.rows.push({name:info.name,qty:1,section});}stock=null;persist();render();status('Added '+info.name+'.');}
function selectedFormat(){return $('dl-format')?.value||'casual';}
const FMT=${JSON.stringify(DECK_FORMATS)};
function render(){
 $('dlb-name').value=deck.name||'';
 const main=deck.rows.filter(r=>r.section!=='sideboard'),total=main.reduce((s,r)=>s+r.qty,0),side=deck.rows.filter(r=>r.section==='sideboard').reduce((s,r)=>s+r.qty,0);
 const target=FMT[selectedFormat()]?.size||60;$('dlb-count').textContent=total;$('dlb-count-note').textContent='of '+target+' cards'+(side?' · '+side+' sideboard':'');
 const curve=[0,0,0,0,0,0,0,0],pips={};for(const r of main){const c=cards[r.name.toLowerCase()];if(!c)continue;if(typeOf(c.type)!=='Land')curve[Math.min(7,Math.floor(c.cmc))]+=r.qty;for(const col of c.colors)pips[col]=(pips[col]||0)+r.qty;}
 const top=Math.max(1,...curve);$('dlb-curve').innerHTML=curve.map((n,i)=>'<div style="height:'+Math.round(n/top*60+2)+'px"><b>'+(n||'')+'</b><i>'+(i===7?'7+':i)+'</i></div>').join('');
 const names={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'};$('dlb-pips').innerHTML=Object.entries(pips).map(([k,v])=>'<span>'+esc(names[k]||k)+' '+v+'</span>').join('');
 const groups=[['commander','COMMANDER']];for(const t of ['Creature','Planeswalker','Battle','Instant','Sorcery','Artifact','Enchantment','Land','Other'])groups.push(['main:'+t,t.toUpperCase()+(t==='Other'?' / LOADING':'S')]);groups.push(['sideboard','SIDEBOARD']);
 const groupOf=r=>r.section==='main'?'main:'+typeOf(cards[r.name.toLowerCase()]?.type||''):r.section;
 const html=groups.map(([g,title])=>{const rows=deck.rows.map((r,i)=>[r,i]).filter(([r])=>groupOf(r)===g);if(!rows.length)return'';return '<h3>'+title.replace('OTHERS / LOADING','OTHER')+' ('+rows.reduce((s,[r])=>s+r.qty,0)+')</h3>'+rows.map(([r,i])=>{const s=stock?stock[r.name]:null,have=s?s.reduce((n,x)=>n+x.available,0):0;return '<div class="dlb-line"><span class="dlb-q">'+r.qty+'</span><span class="dlb-name">'+esc(r.name)+(stock?(have?'<span class="dlb-stock">In stock: '+have+' from $'+s[0].price.toFixed(2)+'</span>':'<span class="dlb-stock no">Not in stock</span>'):'')+'</span><span><button data-dlb-minus="'+i+'" aria-label="Remove one '+esc(r.name)+'">−</button> <button data-dlb-plus="'+i+'" aria-label="Add one '+esc(r.name)+'">+</button></span></div>';}).join('');}).join('');
 $('dlb-list').innerHTML=html||'<p class="dl-note">No cards yet. Search on the left and tap a card to add it.</p>';
 renderBuy();renderNeeds();
}
function renderBuy(){const box=$('dlb-buy');if(!stock){box.hidden=true;return;}const lines=[];let total=0,count=0;for(const r of deck.rows){const s=stock[r.name];if(!s)continue;let need=r.qty;for(const x of s){if(need<=0)break;const take=Math.min(need,x.available);need-=take;lines.push({r,x,take});total+=take*x.price;count+=take;}}
 box.hidden=false;if(!lines.length){box.innerHTML='<p>None of these cards are in stock right now. <a href="/category/mtg">Browse our Magic singles</a></p>';return;}
 box.innerHTML='<h3>We have '+count+' of your cards · $'+total.toFixed(2)+'</h3><button id="dlb-cart-all" class="primary">Add all '+count+' to cart</button><ul>'+lines.map((l,i)=>'<li>'+l.take+' × <a href="'+esc(l.x.url)+'">'+esc(l.x.name)+'</a> <span class="dl-note">'+esc([l.x.set,l.x.finish,l.x.condition].filter(Boolean).join(' · '))+'</span> $'+l.x.price.toFixed(2)+' <button data-dlb-cart="'+i+'">Add</button></li>').join('')+'</ul><p class="dl-note">Prices and stock are checked again at checkout.</p>';
 box._lines=lines;}
function addLine(l,btn){if(!window.WO||!window.WO.addToCart){location.href=l.x.url;return false;}const item={id:l.x.id,name:l.x.name,price:l.x.price,image:l.x.image,category:'Magic: The Gathering',available:l.x.available};const have=()=>((window.WO.getCart?window.WO.getCart():[]).find(r=>r.id===item.id)||{}).qty||0;let added=0;for(let n=0;n<l.take&&have()<item.available;n++){window.WO.addToCart(item,btn);added++;}return added;}
async function checkStock(){const names=[...new Set(deck.rows.map(r=>r.name))];if(!names.length){status('Add some cards first.');return;}status('Checking our inventory…');try{const r=await fetch('/deck-lab/api/stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Stock check failed.');stock=d.stock||{};render();const have=Object.keys(stock).length;status(have?'We have '+have+' of your '+names.length+' different cards. See the list below.':'None of these cards are in stock right now.');$('dlb-buy').scrollIntoView({behavior:'smooth',block:'nearest'});}catch(e){status(e.message||'Stock check failed. Try again.');}}
async function lookup(names){const need=[...new Set(names)].filter(n=>!cards[n.toLowerCase()]?.roles);for(let i=0;i<need.length;i+=75){if(i)await new Promise(r=>setTimeout(r,150));const chunk=need.slice(i,i+75);const r=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({identifiers:chunk.map(name=>({name}))})});if(!r.ok)continue;const d=await r.json();for(const c of d.data||[]){const info=slim(c);cards[info.name.toLowerCase()]=info;const asked=chunk.find(n=>n.toLowerCase()===info.name.toLowerCase()||info.name.toLowerCase().startsWith(n.toLowerCase()+' //'));if(asked)cards[asked.toLowerCase()]=info;}}}
async function loadRows(rows,name,sourceUrl){deck={name:name||deck.name,rows,sourceUrl:sourceUrl||''};stock=null;persist();render();status('Loading card details…');await lookup(rows.map(r=>r.name));persist();render();const n=rows.reduce((s,r)=>s+r.qty,0);status('Loaded '+n+' cards'+(name?' from '+name:'')+'.');}
async function importLink(){const u=$('dlb-url').value.trim();if(!u){status('Paste a Moxfield or Archidekt deck link first.');return;}$('dlb-import').disabled=true;status('Importing deck…');try{const r=await fetch('/deck-lab/api/import?url='+encodeURIComponent(u));const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Import failed.');if(d.format&&$('dl-format')&&$('dl-format').value!==d.format){$('dl-format').value=d.format;$('dl-format').dispatchEvent(new Event('change',{bubbles:true}));}await loadRows(d.rows,d.name,u);}catch(e){status(e.message||'Import failed.');}finally{$('dlb-import').disabled=false;}}
function showResults(){const list=$('dlb-results')._cards||[];$('dlb-results').innerHTML=list.map((c,i)=>{const s=slim(c),n=deck.rows.filter(r=>r.name===s.name).reduce((t,r)=>t+r.qty,0);return '<button class="dlb-hit" data-dlb-add="'+i+'" title="Add '+esc(s.name)+'">'+(s.img?'<img src="'+esc(s.img)+'" alt="'+esc(s.name)+'" loading="lazy">':'<div class="dlb-fb">'+esc(s.name)+'</div>')+(n?'<span>'+n+'</span>':'')+'</button>';}).join('');}
function renderSearchPages(loading=false){
 $('dlb-pages').hidden=searchPage===1&&!searchMore;
 $('dlb-prev').disabled=loading||searchPage===1;
 $('dlb-next').disabled=loading||!searchMore;
}
async function fetchSearchPage(q,format,page,seq){
 const note=$('dlb-search-note'),results=$('dlb-results');
 const filter=format==='casual'?'game:paper':'legal:'+format;
 const url=new URL('https://api.scryfall.com/cards/search');
 url.search=new URLSearchParams({unique:'cards',order:'edhrec',q:q?'('+q+') '+filter:filter,page:String(page)});
 note.textContent='Searching…';renderSearchPages(true);
 try{
  const r=await fetch(url,{headers:{Accept:'application/json'}});
  const data=r.status===404?{data:[],total_cards:0}:await r.json();
  if(seq!==searchSeq)return;
  if(!r.ok&&r.status!==404)throw Error(data.details||'Search failed.');
  results._cards=data.data||[];searchPage=page;searchMore=!!data.has_more;
  showResults();results.scrollTop=0;
  const total=data.total_cards||results._cards.length;
  note.textContent=total?total.toLocaleString()+' cards · page '+page:'No cards found'+(format==='casual'?'':' that are legal in '+format)+'.';
 }catch(e){
  if(seq===searchSeq)note.textContent=e.message||'Search failed.';
 }finally{
  if(seq===searchSeq)renderSearchPages();
 }
}
function search({page=1,immediate=false}={}){
 const q=$('dlb-q').value.trim(),format=selectedFormat(),seq=++searchSeq;
 clearTimeout(searchTimer);
 if(page===1){searchPage=1;searchMore=false;$('dlb-results')._cards=[];showResults();renderSearchPages();}
 if(q.length<2&&!browsing){$('dlb-search-note').textContent='Type at least 2 letters, or browse all cards in this format.';return;}
 const run=()=>fetchSearchPage(q,format,page,seq);
 if(immediate)return run();
 searchTimer=setTimeout(run,350);
}
function testDeck(){const text=deckRowsToText(deck.rows);if(!text){status('Add some cards first.');return;}const list=$('dl-list-0'),btn=document.querySelector('[data-load="0"]');if(!list||!btn){status('The tester is not ready yet.');return;}list.value=text;if($('dl-name-0'))$('dl-name-0').value=deck.name||'My deck';const cmd=deck.rows.find(r=>r.section==='commander');if(cmd&&$('dl-format')&&!FMT[$('dl-format').value]?.cmd){$('dl-format').value='commander';$('dl-format').dispatchEvent(new Event('change',{bubbles:true}));}btn.click();list.closest('section')?.scrollIntoView({behavior:'smooth',block:'start'});}
async function sessionToken(){let s=null;try{s=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch(_){}if(!s||!s.access_token)return'';if(Number(s.expires_at||0)*1000>Date.now()+60000)return s.access_token;if(!s.refresh_token)return'';try{const r=await fetch(SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});const n=await r.json().catch(()=>({}));if(!r.ok||!n.access_token)return'';if(!n.expires_at)n.expires_at=Math.floor(Date.now()/1000)+Number(n.expires_in||3600);try{localStorage.setItem(SESSION_KEY,JSON.stringify(n));}catch(_){}return n.access_token;}catch(_){return'';}}
async function api(path,opts={}){const token=await sessionToken();if(!token)throw Object.assign(Error('login'),{login:true});const r=await fetch('/deck-lab/api/'+path,{...opts,headers:{...(opts.headers||{}),Authorization:'Bearer '+token,...(opts.body?{'Content-Type':'application/json'}:{})}});const d=await r.json().catch(()=>({}));if(r.status===401)throw Object.assign(Error('login'),{login:true});if(!r.ok||!d.ok)throw Error(d.error||'Something went wrong.');return d;}
const loginHtml='<p>Log in to save decks to your account and open them on any device. <a href="/login?next='+encodeURIComponent('/deck-lab')+'">Log in or create an account</a></p>';
async function loadMine(){const body=$('dlb-mine-body');try{const d=await api('decks');body.innerHTML=d.decks.length?'<ul style="list-style:none;padding:0">'+d.decks.map(x=>'<li><span><b>'+esc(x.name)+'</b> <span class="dl-note">'+x.card_count+' cards · '+esc(x.format)+' · '+new Date(x.updated_at).toLocaleDateString()+'</span></span><button data-dlb-open="'+esc(x.id)+'">Open</button><button data-dlb-del="'+esc(x.id)+'" data-name="'+esc(x.name)+'">Delete</button></li>').join('')+'</ul>':'<p class="dl-note">No saved decks yet. Build one and tap “Save to my account”.</p>';}catch(e){body.innerHTML=e.login?loginHtml:'<p class="dl-note">'+esc(e.message)+'</p>';}}
async function saveDeck(){deck.name=$('dlb-name').value.trim()||'My deck';persist();if(!deck.rows.length){status('Add some cards first.');return;}status('Saving…');try{await api('decks',{method:'POST',body:JSON.stringify({name:deck.name,format:selectedFormat(),list:deckRowsToText(deck.rows),sourceUrl:deck.sourceUrl||''})});status('Saved “'+deck.name+'” to your account.');$('dlb-mine').open=true;loadMine();}catch(e){if(e.login){status('Log in to save decks to your account.');$('dlb-mine').open=true;$('dlb-mine-body').innerHTML=loginHtml;}else status(e.message);}}
async function openDeck(id){status('Opening deck…');try{const d=await api('decks?id='+encodeURIComponent(id));if(d.deck.format&&$('dl-format')&&$('dl-format').value!==d.deck.format){$('dl-format').value=d.deck.format;$('dl-format').dispatchEvent(new Event('change',{bubbles:true}));}await loadRows(parseDeckText(d.deck.list),d.deck.name,d.deck.source_url||'');$('dl-builder').scrollIntoView({behavior:'smooth',block:'start'});}catch(e){status(e.login?'Log in to open your saved decks.':e.message);}}
async function deleteDeck(id,name){if(!confirm('Delete “'+name+'” from your account?'))return;try{await api('decks?id='+encodeURIComponent(id),{method:'DELETE'});status('Deleted “'+name+'”.');loadMine();}catch(e){status(e.message);}}
document.addEventListener('click',e=>{const t=e.target.closest('button');if(!t||!t.closest('#dl-builder'))return;
 if(needsClick(t))return;
 if(t.id==='dlb-browse'){$('dlb-q').value='';browsing=true;return search({immediate:true});}
 if(t.id==='dlb-prev'||t.id==='dlb-next')return search({page:searchPage+(t.id==='dlb-prev'?-1:1),immediate:true});
 if(t.dataset.dlbAdd!==undefined){const c=$('dlb-results')._cards?.[Number(t.dataset.dlbAdd)];if(c){add(c,$('dlb-to').value);showResults();}return;}
 if(t.dataset.dlbPlus!==undefined){const r=deck.rows[Number(t.dataset.dlbPlus)];if(r&&r.section!=='commander'){r.qty++;stock=null;persist();render();}return;}
 if(t.dataset.dlbMinus!==undefined){const i=Number(t.dataset.dlbMinus),r=deck.rows[i];if(r){r.qty--;if(r.qty<=0)deck.rows.splice(i,1);stock=null;persist();render();}return;}
 if(t.dataset.dlbCart!==undefined){const l=$('dlb-buy')._lines?.[Number(t.dataset.dlbCart)];if(l){const n=addLine(l,t);if(n!==false)t.textContent=n?'Added':'In cart';}return;}
 if(t.id==='dlb-cart-all'){const lines=$('dlb-buy')._lines||[];let n=0;for(const l of lines){const a=addLine(l,t);if(a===false)return;n+=a;}t.textContent=n?'Added '+n+' to cart':'Already in your cart';status(n?'Added '+n+' cards to your cart.':'Those cards are already in your cart.');return;}
 if(t.dataset.dlbOpen){openDeck(t.dataset.dlbOpen);return;}
 if(t.dataset.dlbDel){deleteDeck(t.dataset.dlbDel,t.dataset.name||'this deck');return;}
 if(t.id==='dlb-import')importLink();else if(t.id==='dlb-test')testDeck();else if(t.id==='dlb-stock-btn')checkStock();else if(t.id==='dlb-save')saveDeck();
 else if(t.id==='dlb-tcg'){
  // Store, 2027-01-01: "Build the ... Deck Lab button." The whole deck (or, after "What's in stock?", just the cards
  // we don't have) goes into TCGplayer's cart form through the store's partner link, counted by /go/tcg.
  const need=[];for(const r of deck.rows){let have=0;if(stock&&stock[r.name])have=stock[r.name].reduce((n,x)=>n+x.available,0);const q=r.qty-Math.min(r.qty,have);if(q>0){const e=need.find(x=>x.name===r.name);if(e)e.qty+=q;else need.push({name:r.name,qty:q});}}
  if(!need.length){status(deck.rows.length?'We have every card in this deck. Use Add all to cart below.':'Add some cards first.');return;}
  const target='https://www.tcgplayer.com/massentry?productline=Magic&c='+need.slice(0,250).map(x=>Math.min(250,x.qty)+' '+String(x.name).replace(/\|/g,' ')).join('||');
  const link='/go/tcg?to='+encodeURIComponent('https://partner.tcgplayer.com/k443Ov?u='+encodeURIComponent(target))+'&src=deck-lab';
  window.open(link,'_blank','noopener');status('Opened TCGplayer with '+need.reduce((n,x)=>n+x.qty,0)+' cards'+(stock?' we don’t have in stock':'')+'. We may earn a small commission on TCGplayer purchases.');
 }
 else if(t.id==='dlb-copy'){const text=deckRowsToText(deck.rows);navigator.clipboard?.writeText(text).then(()=>status('Deck list copied.'),()=>status('Could not copy. Use Test this deck to see the list.'));}
 else if(t.id==='dlb-clear'){if(deck.rows.length&&!confirm('Clear this deck?'))return;deck={name:'My new deck',rows:[],sourceUrl:''};stock=null;persist();render();status('Cleared.');}
});
$('dlb-q').addEventListener('input',()=>{browsing=false;search();});$('dlb-url').addEventListener('keydown',e=>{if(e.key==='Enter')importLink();});$('dlb-q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search({immediate:true});}});
$('dlb-name').addEventListener('change',()=>{deck.name=$('dlb-name').value.trim()||'My deck';persist();});
$('dl-format')?.addEventListener('change',()=>{render();search({immediate:browsing});});
$('dlb-mine').addEventListener('toggle',()=>{if($('dlb-mine').open)loadMine();});
`+needsClient+String.raw`
render();if(deck.rows.some(r=>!cards[r.name.toLowerCase()]?.roles))lookup(deck.rows.map(r=>r.name)).then(()=>{persist();render();}).catch(()=>{});
})();`;
