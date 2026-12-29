// CONSIGNOR PORTAL (store, 2026-12-29: "I need Sean Van Overbeke to have a
// login. The only thing he can see and the only tab he has is that comic
// book tab to add comics. All he can see is his inventory ... each thing is
// marked as a consignment and has his name on it. Each cost of the book
// should be $3 ... then we split the profit 50-50" -- after fees).
//
// A consignor is NOT a store member. They are a row in consignor_accounts
// (service role only, no RLS policy), so every staff route, every RLS policy
// and the dashboard keep refusing them exactly as before. This file is the
// only door they have:
//   GET  /consignor/me          who they are and their deal
//   GET  /consignor/items       their own books (and what sold / is owed)
//   POST /consignor/items       add a book (always marked as their consignment)
//   POST /consignor/items/:id   change one of their own books
//   POST /consignor/photo       upload a photo of a book (up to 8 a book)
// plus the comic lookups the Add Comics screen uses (consignorLookupAllowed).
// Every row is matched on data.consignorUserId, set here from the verified
// login -- never from what the page sends.

export const CONSIGNOR_LOOKUPS = ['/pricing/pricecharting/comic-sweep', '/pricing/pricecharting/comics/by-upc', '/pricing/pricecharting/resolve-url', '/identify/comic'];
export function consignorLookupAllowed(pathname = '') {
  const p = String(pathname);
  return CONSIGNOR_LOOKUPS.includes(p) || /^\/pricing\/pricecharting\/product\/[A-Za-z0-9_-]{1,40}$/.test(p);
}

const money = v => { const n = Math.round(Number(v || 0) * 100) / 100; return Number.isFinite(n) && n > 0 ? n : 0; };
const clip = (v, n = 300) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const httpsUrl = v => { const s = clip(v, 600); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; };
const smallObject = (v, max = 4000) => { if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined; const s = JSON.stringify(v); return s.length <= max ? JSON.parse(s) : undefined; };

// What a consignor may set on a book. Anything else the page sends is dropped.
const TEXT_FIELDS = { name:200, title:200, condition:20, series:160, issue:20, issueNumber:20, year:10, variant:120, pricechartingProductId:40, pricechartingProductName:200,
  priceSource:60, marketPriceSource:80, imageSource:60, upc:20, barcode:20, notes:1000, description:2000, addedVia:40, lastPriceUpdate:40, priceUpdatedAt:40 };
const URL_FIELDS = ['providerUrl', 'imageUrl', 'thumbnail', 'coverImageUrl'];
export const CONSIGNOR_MAX_PHOTOS = 8;
// Their own photos: only ones uploaded through /consignor/photo for their store.
export function consignorPhotos(list, storeId = '') {
  if (!Array.isArray(list)) return undefined;
  const mark = `/inventory/photo/inventory-photos/${storeId}/consignor-`;
  return [...new Set(list.map(u => httpsUrl(u)).filter(u => u && storeId && u.includes(mark)))].slice(0, CONSIGNOR_MAX_PHOTOS);
}

// The floor is theirs to set; the price is the PriceCharting guide, never
// under the floor (the storefront's own rule for minPrice). A price typed on
// the Add Comics screen is taken as their floor.
export function consignorFields(input = {}, storeId = '') {
  const out = {};
  const photos = consignorPhotos(input.photos, storeId); if (photos) out.photos = photos;
  for (const [k, n] of Object.entries(TEXT_FIELDS)) if (input[k] != null && input[k] !== '') out[k] = clip(input[k], n);
  for (const k of URL_FIELDS) if (input[k] != null) { const u = httpsUrl(input[k]); if (u) out[k] = u; }
  if (out.upc) out.upc = out.upc.replace(/\D/g, '').slice(0, 17);
  if (out.barcode) out.barcode = out.barcode.replace(/\D/g, '').slice(0, 17);
  const meta = smallObject(input.comicMetadata, 2000); if (meta) out.comicMetadata = meta;
  const prices = smallObject(input.pricechartingComicPrices, 4000); if (prices) out.pricechartingComicPrices = prices;
  if (input.market != null || input.marketPrice != null) { const m = money(input.market ?? input.marketPrice); out.market = m; out.marketPrice = m; }
  if (input.qty != null || input.quantity != null) { const q = Math.floor(Number(input.qty ?? input.quantity)); if (Number.isFinite(q) && q >= 0) out.qty = Math.min(q, 500); }
  const floor = [input.minPrice, input.floor, input.priceOverride, input.listPrice].map(money).find(v => v > 0);
  if (floor != null || input.minPrice === 0 || input.minPrice === '0') out.minPrice = floor || 0;
  return out;
}

// What is always true of a consignor's book, whatever was sent.
export function consignorForced(account = {}, userId = '') {
  const name = clip(account.consignor_name, 120);
  return { category:'Comic', ownershipType:'consignor', consignorName:name, inventoryOwner:name, consignorUserId:String(userId),
    cost:money(account.unit_cost ?? 3), dropship:false, consignedVia:'consignor_portal', fulfilledBy:'consignor' };
}

export function consignorPrice(d = {}) { return Math.max(money(d.minPrice), money(d.market || d.marketPrice)); }

// Their money on a sale: the marketplace fee comes off first, then their
// $3 a book, then the rest is split (store_split_percent to the store).
export function consignorPayout({ salePrice = 0, fee = 0, ownerFirst = 0, storeSplit = 50 } = {}) {
  const sale = money(salePrice), f = Math.min(sale, money(fee)), net = sale - f;
  const first = Math.min(net, money(ownerFirst));
  const rest = net - first;
  const store = Math.round(rest * Number(storeSplit ?? 50)) / 100;
  return { fee:f, ownerFirst:first, storeCut:store, ownerPayout:Math.round((rest - store + first) * 100) / 100 };
}

// The page sees only these, for its own books.
const OUT_FIELDS = [...Object.keys(TEXT_FIELDS), ...URL_FIELDS, 'comicMetadata', 'pricechartingComicPrices', 'market', 'marketPrice', 'qty', 'minPrice', 'photos', 'category', 'ownershipType', 'consignorName', 'cost', 'createdAt', 'soldAt'];
export function shapeConsignorItem(row = {}) {
  const d = row.data || {};
  const out = { id:row.id, status:row.status || d.status || 'in_stock', lifecycle:row.status || 'in_stock' };
  for (const k of OUT_FIELDS) if (d[k] !== undefined) out[k] = d[k];
  out.price = consignorPrice(d);
  out.listPrice = out.price;
  return out;
}

export async function requireConsignor(request, env, deps) {
  const { json, supabaseAdminConfig, supabaseAdminFetch } = deps;
  const token = String(request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return { error:json({ ok:false, error:'Sign in first' }, 401) };
  const { base, key } = supabaseAdminConfig(env);
  const res = await fetch(`${base}/auth/v1/user`, { headers:{ apikey:key, Authorization:`Bearer ${token}` } });
  if (!res.ok) return { error:json({ ok:false, error:'Your sign-in expired. Please sign in again.' }, 401) };
  const user = await res.json();
  if (!/^[0-9a-f-]{36}$/i.test(String(user?.id || ''))) return { error:json({ ok:false, error:'Your sign-in expired. Please sign in again.' }, 401) };
  const { data } = await supabaseAdminFetch(env, `consignor_accounts?user_id=eq.${encodeURIComponent(user.id)}&active=eq.true&select=user_id,store_id,consignor_name,consignor_person_id,unit_cost,store_split_percent&limit=1`);
  const account = Array.isArray(data) ? data[0] : null;
  if (!account) return { error:json({ ok:false, error:'This login is not set up as a consignor' }, 403) };
  return { user, account };
}

async function ownItem(env, deps, auth, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
  const { data } = await deps.supabaseAdminFetch(env, `inventory_items?id=eq.${encodeURIComponent(id)}&store_id=eq.${encodeURIComponent(auth.account.store_id)}&data->>consignorUserId=eq.${encodeURIComponent(auth.user.id)}&select=id,status,data,created_at&limit=1`);
  return Array.isArray(data) ? data[0] || null : null;
}

export async function handleConsignorPortal(request, env, url, deps) {
  if (!url.pathname.startsWith('/consignor/')) return null;
  const { json, supabaseAdminFetch, readJsonWithLimit, enforceUsageLimit } = deps;
  const auth = await requireConsignor(request, env, deps);
  if (auth.error) return auth.error;
  const { account, user } = auth;
  const storeId = account.store_id;
  const rate = await enforceUsageLimit(env, `consignor:${user.id}`, 600, 3600);
  if (rate) return rate;
  const split = Number(account.store_split_percent ?? 50), unitCost = money(account.unit_cost ?? 3);

  if (url.pathname === '/consignor/me' && request.method === 'GET') {
    return json({ ok:true, storeId, name:account.consignor_name, unitCost, storeSplitPercent:split, email:user.email || '' });
  }

  if (url.pathname === '/consignor/photo' && request.method === 'POST') {
    if (!env.MTG_CATALOG_R2) return json({ ok:false, error:'Photo storage not configured' }, 500);
    const limited = await enforceUsageLimit(env, `consignor-photo:${user.id}`, 200, 3600);
    if (limited) return limited;
    const type = String(request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    const ext = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp' }[type];
    if (!ext) return json({ ok:false, error:'JPEG, PNG or WebP photos only' }, 400);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) return json({ ok:false, error:'Empty photo' }, 400);
    if (buf.byteLength > 8 * 1024 * 1024) return json({ ok:false, error:'Photo must be under 8MB' }, 400);
    const key = `inventory-photos/${storeId}/consignor-${user.id}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    await env.MTG_CATALOG_R2.put(key, buf, { httpMetadata:{ contentType:type } });
    return json({ ok:true, url:`${url.origin}/inventory/photo/${key}` });
  }

  if (url.pathname === '/consignor/items' && request.method === 'GET') {
    const rows = [];
    for (let offset = 0; offset < 10000; offset += 1000) {
      const { data, response } = await supabaseAdminFetch(env, `inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>consignorUserId=eq.${encodeURIComponent(user.id)}&select=id,status,data,created_at&order=created_at.desc&limit=1000&offset=${offset}`);
      if (!response?.ok) return json({ ok:false, error:'Your books could not be loaded' }, 502);
      rows.push(...(data || []));
      if ((data || []).length < 1000) break;
    }
    const ids = rows.map(r => r.id);
    const sales = [];
    for (let i = 0; i < ids.length; i += 100) {
      const { data } = await supabaseAdminFetch(env, `consignment_items?store_id=eq.${encodeURIComponent(storeId)}&inventory_item_id=in.(${ids.slice(i, i + 100).join(',')})&status=eq.sold&select=inventory_item_id,item_name,sale_price,marketplace_fee,owner_first,store_split_percent,sold_at,paid_out`);
      for (const c of data || []) sales.push({ itemId:c.inventory_item_id, item:c.item_name, soldAt:c.sold_at, salePrice:money(c.sale_price), paidOut:!!c.paid_out,
        ...consignorPayout({ salePrice:c.sale_price, fee:c.marketplace_fee, ownerFirst:c.owner_first, storeSplit:c.store_split_percent }) });
    }
    return json({ ok:true, items:rows.map(r => ({ ...shapeConsignorItem(r), createdAt:r.created_at })), sales });
  }

  if (url.pathname === '/consignor/items' && request.method === 'POST') {
    const parsed = await readJsonWithLimit(request, 64 * 1024);
    if (parsed.error) return parsed.error;
    const input = parsed.data?.item || parsed.data || {};
    const fields = consignorFields(input, storeId);
    if (fields.photos?.length && !fields.thumbnail && !fields.imageUrl) fields.thumbnail = fields.photos[0];
    if (!fields.name) return json({ ok:false, error:'The book needs a title' }, 400);
    if (!(fields.qty > 0)) fields.qty = 1;
    const now = new Date().toISOString();
    const consignmentId = 'cs_' + Date.now() + '_' + crypto.randomUUID().slice(0, 8);
    const data = { ...fields, ...consignorForced(account, user.id), consignmentId, status:'in_stock', lifecycle:'in_stock', onlineListed:true, createdAt:now, addedAt:now, title:fields.title || fields.name };
    const { data:made, response } = await supabaseAdminFetch(env, 'inventory_items', { method:'POST', headers:{ Prefer:'return=representation' },
      body:JSON.stringify({ store_id:storeId, status:'in_stock', data }) });
    const row = Array.isArray(made) ? made[0] : null;
    if (!response?.ok || !row) return json({ ok:false, error:'The book could not be added' }, 502);
    await supabaseAdminFetch(env, 'consignment_items', { method:'POST', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({
      id:consignmentId, store_id:storeId, consignor_id:account.consignor_person_id || null, inventory_item_id:row.id, item_name:data.name, owner_name:account.consignor_name,
      contact:'', list_price:consignorPrice(data), store_split_percent:split, cost_basis:unitCost, owner_first:unitCost, market_value:money(data.market),
      notes:'Added by the consignor (consignor portal)', status:'active', paid_out:false, added_at:now, updated_at:now }) });
    return json({ ok:true, item:shapeConsignorItem(row) });
  }

  const one = url.pathname.match(/^\/consignor\/items\/([0-9a-f-]{36})$/i);
  if (one && (request.method === 'POST' || request.method === 'PATCH')) {
    const row = await ownItem(env, deps, auth, one[1]);
    if (!row) return json({ ok:false, error:'Not one of your books' }, 404);
    if (['sold', 'sold_pending_pickup', 'sold_pending_shipment'].includes(String(row.status))) return json({ ok:false, error:'This book already sold' }, 409);
    const parsed = await readJsonWithLimit(request, 64 * 1024);
    if (parsed.error) return parsed.error;
    const patch = consignorFields(parsed.data?.patch || parsed.data || {}, storeId);
    const now = new Date().toISOString();
    const data = { ...(row.data || {}), ...patch, ...consignorForced(account, user.id), updatedAt:now };
    // A removed photo of theirs that was the main picture stops being it.
    if (patch.photos && String(data.thumbnail || '').includes('/consignor-') && !patch.photos.includes(data.thumbnail)) delete data.thumbnail;
    if (data.photos?.length && !data.thumbnail && !data.imageUrl) data.thumbnail = data.photos[0];
    const { response } = await supabaseAdminFetch(env, `inventory_items?id=eq.${encodeURIComponent(row.id)}&store_id=eq.${encodeURIComponent(storeId)}&data->>consignorUserId=eq.${encodeURIComponent(user.id)}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ data, updated_at:now }) });
    if (!response?.ok) return json({ ok:false, error:'The change was not saved' }, 502);
    if (data.consignmentId) await supabaseAdminFetch(env, `consignment_items?id=eq.${encodeURIComponent(data.consignmentId)}&store_id=eq.${encodeURIComponent(storeId)}&status=eq.active`, { method:'PATCH', headers:{ Prefer:'return=minimal' },
      body:JSON.stringify({ item_name:data.name || '', list_price:consignorPrice(data), market_value:money(data.market), updated_at:now }) });
    return json({ ok:true, item:shapeConsignorItem({ ...row, data }) });
  }
  return json({ ok:false, error:'Not found' }, 404);
}
