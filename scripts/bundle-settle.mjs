// A bundle that sold anywhere -- Whatnot, eBay, the website, the register -- marks the books inside it sold too
// (store, 2026-11-24: "when that bundle sells it takes off 1 of each book"). The books left stock when the bundle was
// built (status 'bundled'); this closes them out as sold with the bundle's sale, so per-book sales history has them.
// The register already did this at checkout (cascadeMarkBundleMembersSold); online sales didn't. A sweep, so it
// covers every channel: rows still 'bundled' whose bundle has sold.
export const BUNDLE_SOLD = ['sold', 'sold_pending_pickup', 'sold_pending_shipment'];

// A bundle listed with a quantity (store, 2026-11-28: one listing, "Qty 4", instead of 4 identical ones) keeps each
// physical set in data.bundleSets ([[ids of set 1], [ids of set 2], ...]). Its quantity going down is how many sets
// sold: sets.length - qty, the first ones first (the register's cascade takes them in the same order).
export function bundleSetsSold(bundle) {
  const bd = bundle?.data || {}, sets = Array.isArray(bd.bundleSets) ? bd.bundleSets : null;
  if (!sets) return null;
  if (BUNDLE_SOLD.includes(String(bundle.status || ''))) return sets.length;
  const left = Math.max(0, Math.floor(Number(bd.quantity ?? bd.qty ?? sets.length) || 0));
  return Math.max(0, Math.min(sets.length, sets.length - left));
}
// members: [{id, data}] at status 'bundled'; bundles: [{id, status, data}] -> [{id, data}] to write as sold.
export function bundleMembersToSettle(members = [], bundles = [], now = new Date().toISOString()) {
  const byId = new Map(bundles.map(b => [b.id, b]));
  const out = [];
  for (const m of members) {
    const d = m.data || {}, b = byId.get(d.bundledIntoId);
    if (!b) continue;
    const sold = bundleSetsSold(b);
    if (sold == null) { if (!BUNDLE_SOLD.includes(String(b.status || ''))) continue; }
    else if (!b.data.bundleSets.slice(0, sold).some(set => Array.isArray(set) && set.includes(m.id))) continue;
    const bd = b.data || {};
    out.push({ id: m.id, data: { ...d, status: 'sold', lifecycle: 'sold', soldAt: bd.soldAt || bd.lastSoldAt || now, ...(bd.saleId ? { saleId: bd.saleId } : {}), soldInBundle: true } });
  }
  return out;
}

// db(path, init) -> { data } (supabaseAdminFetch). Reads only bundled rows and their bundles' status (small).
export async function settleSoldBundleMembers(storeId, db) {
  const s = encodeURIComponent(storeId);
  const { data: members } = await db(`inventory_items?store_id=eq.${s}&status=eq.bundled&select=id,data&limit=500`);
  const ids = [...new Set((members || []).map(m => m.data?.bundledIntoId).filter(id => /^[0-9a-f-]{36}$/i.test(String(id))))];
  if (!ids.length) return { settled: 0 };
  const bundles = [];
  for (let i = 0; i < ids.length; i += 50) {
    // Sold bundles, and bundles with a quantity (still in stock while some of their sets have sold).
    const { data } = await db(`inventory_items?store_id=eq.${s}&id=in.(${ids.slice(i, i + 50).join(',')})&select=id,status,soldAt:data->>soldAt,saleId:data->>saleId,lastSoldAt:data->>lastSoldAt,quantity:data->>quantity,qty:data->>qty,bundleSets:data->bundleSets`);
    for (const b of data || []) if (BUNDLE_SOLD.includes(String(b.status || '')) || Array.isArray(b.bundleSets)) bundles.push({ id: b.id, status: b.status, data: { soldAt: b.soldAt, saleId: b.saleId, lastSoldAt: b.lastSoldAt, quantity: b.quantity, qty: b.qty, ...(Array.isArray(b.bundleSets) ? { bundleSets: b.bundleSets } : {}) } });
  }
  const todo = bundleMembersToSettle(members || [], bundles);
  for (const m of todo) await db(`inventory_items?id=eq.${encodeURIComponent(m.id)}&store_id=eq.${s}&status=eq.bundled`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ data: m.data, status: 'sold' }) });
  return { settled: todo.length };
}
