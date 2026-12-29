// NEEDS ORDERING (store, 2026-12-29: "if people are going to start buying those things, I need to make sure I can
// fulfill them"). Every sold BCW dropship line and every paid Penguin backlist line that hasn't been ordered from the
// supplier yet, with a "mark ordered" switch (supplier_order_marks). Also the freshness status the dashboard warns
// about (BCW scan age, backlist file age). Staff only; the Worker reads with the service key.
import { ageDays, BCW_FRESH_DAYS, BACKLIST_FRESH_DAYS } from './supplier-freshness.mjs';

const LOOKBACK_DAYS = 120;
const inList = ids => `in.(${ids.map(id => `"${String(id).replace(/"/g, '')}"`).join(',')})`;
const clean = (v, n = 200) => String(v ?? '').trim().slice(0, n);

export async function bcwItems(db, storeId) {
  const { data } = await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>dropship=eq.true&data->>vendor=ilike.BCW&select=id,status,sku:data->>supplierSku,name:data->>name,url:data->>supplierUrl,checkedAt:data->>supplierCheckedAt,listed:data->>onlineListed&limit=5000`);
  return data || [];
}

export async function needsOrdering(db, storeId, { now = Date.now() } = {}) {
  const since = new Date(now - LOOKBACK_DAYS * 86400000).toISOString();
  const lines = [];
  // BCW: completed sales of BCW items.
  const items = await bcwItems(db, storeId);
  const byId = new Map(items.map(i => [i.id, i]));
  const ids = [...byId.keys()];
  const saleLines = [];
  for (let i = 0; i < ids.length; i += 80) {
    const { data } = await db(`pos_sale_lines?store_id=eq.${encodeURIComponent(storeId)}&item_id=${inList(ids.slice(i, i + 80))}&created_at=gte.${encodeURIComponent(since)}&select=sale_id,item_id,title,quantity,created_at&limit=1000`);
    saleLines.push(...(data || []));
  }
  const saleIds = [...new Set(saleLines.map(l => l.sale_id).filter(Boolean))];
  const sales = new Map(), orders = new Map();
  for (let i = 0; i < saleIds.length; i += 80) {
    const chunk = saleIds.slice(i, i + 80);
    const [{ data: s }, { data: o }] = await Promise.all([
      db(`pos_sales?id=${inList(chunk)}&select=id,status`),
      db(`storefront_orders?sale_id=${inList(chunk)}&select=sale_id,confirmation_number,customer_name,fulfillment_method,fulfillment_status`),
    ]);
    (s || []).forEach(r => sales.set(r.id, r));
    (o || []).forEach(r => orders.set(r.sale_id, r));
  }
  for (const l of saleLines) {
    if (sales.get(l.sale_id)?.status !== 'completed') continue;
    const item = byId.get(l.item_id) || {};
    const order = orders.get(l.sale_id);
    lines.push({
      key: `bcw:${l.sale_id}:${l.item_id}`, supplier: 'BCW', title: clean(l.title || item.name), code: clean(item.sku, 80),
      codeLabel: 'BCW SKU', url: clean(item.url, 500), quantity: Math.max(1, Number(l.quantity) || 1),
      order: order?.confirmation_number || 'In-store / show sale', customer: clean(order?.customer_name, 120),
      how: order?.fulfillment_method || '', soldAt: l.created_at,
    });
  }
  // Penguin backlist: paid orders whose books haven't been received yet.
  const { data: bl } = await db(`backlist_order_items?store_id=eq.${encodeURIComponent(storeId)}&status=eq.committed&created_at=gte.${encodeURIComponent(since)}&select=id,quantity,sku_snapshot,created_at,backlist_orders!inner(order_number,customer_name,status,paid_at,fulfillment_method)&backlist_orders.status=eq.paid&limit=1000`);
  for (const r of bl || []) {
    const snap = r.sku_snapshot || {};
    lines.push({
      key: `backlist:${r.id}`, supplier: 'Penguin (PRH)', title: clean(snap.title), code: clean(snap.upc || snap.isbn, 40), codeLabel: 'UPC/ISBN',
      url: '', quantity: Math.max(1, Number(r.quantity) || 1), order: r.backlist_orders?.order_number || '', customer: clean(r.backlist_orders?.customer_name, 120),
      how: r.backlist_orders?.fulfillment_method || '', soldAt: r.backlist_orders?.paid_at || r.created_at,
    });
  }
  const marks = new Map();
  const keys = lines.map(l => l.key);
  for (let i = 0; i < keys.length; i += 80) {
    const { data } = await db(`supplier_order_marks?store_id=eq.${encodeURIComponent(storeId)}&line_key=${inList(keys.slice(i, i + 80))}&select=line_key,ordered_at`);
    (data || []).forEach(m => marks.set(m.line_key, m.ordered_at));
  }
  for (const l of lines) l.orderedAt = marks.get(l.key) || null;
  lines.sort((a, b) => (!!a.orderedAt - !!b.orderedAt) || String(a.soldAt).localeCompare(String(b.soldAt)));
  return lines;
}

// Unordered Penguin backlist lines, for the weekly PRH order file.
export async function unorderedBacklistLines(db, storeId) {
  return (await needsOrdering(db, storeId)).filter(l => l.key.startsWith('backlist:') && !l.orderedAt);
}

export async function markOrdered(db, storeId, keys, ordered, userId) {
  const clean = [...new Set((keys || []).map(k => String(k || '')).filter(k => /^(bcw|backlist):[0-9a-zA-Z:_-]{1,200}$/.test(k)))].slice(0, 500);
  if (!clean.length) return 0;
  if (ordered) {
    const rows = clean.map(k => ({ store_id: storeId, line_key: k, supplier: k.startsWith('bcw:') ? 'BCW' : 'PRH', ordered_by: userId || null }));
    await db('supplier_order_marks?on_conflict=store_id,line_key', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) });
  } else {
    await db(`supplier_order_marks?store_id=eq.${encodeURIComponent(storeId)}&line_key=${inList(clean)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  }
  return clean.length;
}

export async function supplierStatus(db, storeId, { now = Date.now() } = {}) {
  const items = await bcwItems(db, storeId);
  const listed = items.filter(i => i.listed !== 'false' && ['in_stock', 'active'].includes(i.status));
  const checks = listed.map(i => i.checkedAt).filter(Boolean).sort();
  const fresh = listed.filter(i => ageDays(i.checkedAt, now) <= BCW_FRESH_DAYS).length;
  const [{ data: done }, { data: stuck }] = await Promise.all([
    db(`backlist_imports?store_id=eq.${encodeURIComponent(storeId)}&status=eq.completed&order=completed_at.desc.nullslast&limit=1&select=completed_at`),
    db(`backlist_imports?store_id=eq.${encodeURIComponent(storeId)}&status=eq.processing&select=id,started_at&limit=5`),
  ]);
  const lastImportAt = done?.[0]?.completed_at || null;
  return {
    bcw: { listed: listed.length, buyable: fresh, newestCheck: checks[checks.length - 1] || null, oldestCheck: checks[0] || null,
      ageDays: checks.length ? ageDays(checks[checks.length - 1], now) : null, freshDays: BCW_FRESH_DAYS },
    backlist: { lastImportAt, ageDays: lastImportAt ? ageDays(lastImportAt, now) : null, freshDays: BACKLIST_FRESH_DAYS, unfinishedImports: (stuck || []).length },
  };
}

export async function handleSupplierOrders(request, env, url, deps) {
  if (!url.pathname.startsWith('/supplier/')) return null;
  const q = (path, options) => deps.supabaseAdminFetch(env, path, options);
  if (url.pathname === '/supplier/needs-ordering' && request.method === 'GET') {
    const storeId = clean(url.searchParams.get('store_id'), 80);
    const auth = await deps.requireStoreUser(request, env, storeId, ['owner', 'admin', 'manager', 'employee']);
    if (auth.error) return auth.error;
    const [lines, status] = await Promise.all([needsOrdering(q, storeId), supplierStatus(q, storeId)]);
    return deps.json({ ok: true, lines, status });
  }
  if (url.pathname === '/supplier/needs-ordering/mark' && request.method === 'POST') {
    const limited = await deps.readJsonWithLimit(request, 32 * 1024);
    if (limited.error) return limited.error;
    const body = limited.data || {};
    const storeId = clean(body.storeId, 80);
    const auth = await deps.requireStoreUser(request, env, storeId, ['owner', 'admin', 'manager', 'employee']);
    if (auth.error) return auth.error;
    const n = await markOrdered(q, storeId, body.keys, body.ordered !== false, auth.user?.id);
    return deps.json({ ok: true, updated: n });
  }
  return null;
}
