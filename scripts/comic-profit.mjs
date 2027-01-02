// COMIC PROFIT BY ISSUE (store, 2027-01-02: "build the profit page.. plus what ratio are still available per each
// issue so we know"). For every comic issue ordered through FOC: what the order cost, what has sold (register, eBay
// and website sales -- every completed pos_sale_lines row on the issue's inventory), how much of that came from the
// ratio covers, what's still on hand, and which ratio covers are still here to sell. Staff only (owner/admin/manager);
// the Worker reads with the service key. Nothing here writes.
//
// Limits, shown on the page: Whatnot show sales that were never rung up have no price (books marked "sold on
// Whatnot/eBay" during the past-due cleanup are counted as "sold, no price"); marketplace fees are not taken out.

const inList = ids => `in.(${ids.map(id => `"${String(id).replace(/"/g, '')}"`).join(',')})`;
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const round2 = n => Math.round(n * 100) / 100;
const ON_HAND = new Set(['in_stock', 'presale', 'active']);

export function ratioLabel(sku) {
  const t = Number(sku?.ratio_threshold);
  if (t > 0) return '1:' + t;
  const m = String(sku?.order_requirement || sku?.title || '').match(/\b1\s*:\s*(\d{1,4})\b/);
  return m ? '1:' + m[1] : 'Ratio';
}

// "Variant Title" / "Variant" labels say nothing -- use the full cover title then.
export function coverName(sku) {
  const label = String(sku?.variant_label || '').trim();
  return (!label || /^(variant( title)?|var)$/i.test(label) ? String(sku?.title || label) : label).trim();
}

// Pure: build the per-issue rows. skus = comic_skus with store_quantity > 0; families = comic_title_families;
// items = FOC inventory rows {id, status, skuId, cost, qty, price, archiveReason}; lines = completed sale lines
// {item_id, quantity, unit_price}.
export function buildComicProfit({ skus = [], families = [], items = [], lines = [] }, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const famById = new Map(families.map(f => [String(f.id), f]));
  const itemsBySku = new Map();
  for (const i of items) { const k = String(i.skuId || ''); if (!k) continue; if (!itemsBySku.has(k)) itemsBySku.set(k, []); itemsBySku.get(k).push(i); }
  const skuByItem = new Map(items.map(i => [String(i.id), String(i.skuId || '')]));
  const soldBySku = new Map();
  for (const l of lines) {
    const k = skuByItem.get(String(l.item_id)); if (!k) continue;
    const s = soldBySku.get(k) || { units: 0, revenue: 0 };
    const q = Math.max(1, num(l.quantity) || 1);
    s.units += q; s.revenue += q * num(l.unit_price);
    soldBySku.set(k, s);
  }
  const issues = new Map();
  for (const sku of skus) {
    const fid = String(sku.family_id || sku.id);
    const fam = famById.get(fid) || {};
    let row = issues.get(fid);
    if (!row) {
      row = { id: fid, issue: String(fam.title || sku.title || '').trim(), publisher: fam.publisher || sku.publisher || '', onSale: fam.on_sale_date || sku.on_sale_date || null,
        ordered: 0, spent: 0, sold: 0, revenue: 0, ratioRevenue: 0, ratioSold: 0, onHand: 0, onHandValue: 0, soldNoPrice: 0, costEstimated: false, ratios: [] };
      issues.set(fid, row);
    }
    const its = itemsBySku.get(String(sku.id)) || [];
    const costs = its.map(i => num(i.cost)).filter(c => c > 0);
    let unitCost = costs.length ? Math.max(...costs) : 0;
    if (!unitCost) { unitCost = num(sku.msrp_cents) / 200; row.costEstimated = true; } // no cost recorded: half of cover price
    const q = Math.max(0, num(sku.store_quantity));
    row.ordered += q; row.spent += q * unitCost;
    const sold = soldBySku.get(String(sku.id)) || { units: 0, revenue: 0 };
    row.sold += sold.units; row.revenue += sold.revenue;
    let left = 0, leftValue = 0, price = 0;
    for (const i of its) {
      if (ON_HAND.has(String(i.status)) && num(i.qty) > 0) { left += num(i.qty); leftValue += num(i.qty) * num(i.price); price = Math.max(price, num(i.price)); }
      if (/sold on whatnot/i.test(String(i.archiveReason || ''))) row.soldNoPrice += 1;
    }
    row.onHand += left; row.onHandValue += leftValue;
    if (sku.is_incentive) {
      row.ratioRevenue += sold.revenue; row.ratioSold += sold.units;
      row.ratios.push({ skuId: String(sku.id), ratio: ratioLabel(sku), cover: coverName(sku), ordered: q, sold: sold.units, left, price: round2(price) });
    }
  }
  const out = [...issues.values()].map(r => {
    const spent = round2(r.spent), revenue = round2(r.revenue), net = round2(r.revenue - r.spent);
    const otherRevenue = r.revenue - r.ratioRevenue;
    let verdict;
    if (r.onSale && r.onSale > today && !r.sold) verdict = 'upcoming';
    else if (r.revenue >= r.spent && r.spent > 0) verdict = r.ratioRevenue > 0 && otherRevenue < r.spent ? 'ratio-paid' : 'paid';
    else if (!r.sold) verdict = 'no-sales';
    else verdict = 'behind';
    r.ratios.sort((a, b) => (b.left - a.left) || String(a.cover).localeCompare(String(b.cover)));
    return { ...r, spent, revenue, net, ratioRevenue: round2(r.ratioRevenue), onHandValue: round2(r.onHandValue), ratioLeft: r.ratios.reduce((n, x) => n + x.left, 0), verdict };
  });
  out.sort((a, b) => String(b.onSale || '').localeCompare(String(a.onSale || '')) || a.issue.localeCompare(b.issue));
  const released = out.filter(r => r.verdict !== 'upcoming');
  const sum = (rows, k) => round2(rows.reduce((n, r) => n + num(r[k]), 0));
  return {
    issues: out,
    totals: { issues: released.length, spent: sum(released, 'spent'), revenue: sum(released, 'revenue'), ratioRevenue: sum(released, 'ratioRevenue'), net: round2(sum(released, 'revenue') - sum(released, 'spent')),
      onHandValue: sum(released, 'onHandValue'), soldNoPrice: sum(released, 'soldNoPrice'), ratioLeft: sum(out, 'ratioLeft'),
      paid: released.filter(r => r.verdict === 'paid').length, ratioPaid: released.filter(r => r.verdict === 'ratio-paid').length,
      behind: released.filter(r => r.verdict === 'behind').length, noSales: released.filter(r => r.verdict === 'no-sales').length, upcoming: out.length - released.length },
  };
}

async function pages(db, path, size = 1000, max = 20) {
  const rows = [];
  for (let p = 0; p < max; p++) {
    const { data } = await db(`${path}&limit=${size}&offset=${p * size}`);
    rows.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return rows;
}

export async function loadComicProfit(db, storeId, opts) {
  const s = encodeURIComponent(storeId);
  const [skus, items] = await Promise.all([
    pages(db, `comic_skus?store_id=eq.${s}&store_quantity=gt.0&select=id,family_id,title,variant_label,is_incentive,ratio_threshold,order_requirement,store_quantity,msrp_cents,on_sale_date,publisher&order=id`),
    pages(db, `inventory_items?store_id=eq.${s}&data->>focSkuId=not.is.null&select=id,status,skuId:data->>focSkuId,cost:data->>cost,qty:data->>qty,price:data->>salePrice,archiveReason:data->>archiveReason&order=id`),
  ]);
  const famIds = [...new Set(skus.map(k => k.family_id).filter(Boolean))];
  const families = [];
  for (let i = 0; i < famIds.length; i += 100) {
    const { data } = await db(`comic_title_families?id=${inList(famIds.slice(i, i + 100))}&select=id,title,publisher,on_sale_date`);
    families.push(...(data || []));
  }
  const ids = items.map(i => i.id);
  const rawLines = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await db(`pos_sale_lines?store_id=eq.${s}&item_id=${inList(ids.slice(i, i + 100))}&select=sale_id,item_id,quantity,unit_price&limit=2000`);
    rawLines.push(...(data || []));
  }
  const saleIds = [...new Set(rawLines.map(l => l.sale_id).filter(Boolean))];
  const completed = new Set();
  for (let i = 0; i < saleIds.length; i += 100) {
    const { data } = await db(`pos_sales?id=${inList(saleIds.slice(i, i + 100))}&status=eq.completed&select=id`);
    (data || []).forEach(r => completed.add(r.id));
  }
  return buildComicProfit({ skus, families, items, lines: rawLines.filter(l => completed.has(l.sale_id)) }, opts);
}

export async function handleComicProfit(request, env, url, deps) {
  if (url.pathname !== '/reports/comic-profit' || request.method !== 'GET') return null;
  const storeId = String(url.searchParams.get('store_id') || '').trim().slice(0, 80);
  const auth = await deps.requireStoreUser(request, env, storeId, ['owner', 'admin', 'manager']);
  if (auth.error) return auth.error;
  const q = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const report = await loadComicProfit(q, storeId);
  return deps.json({ ok: true, ...report, generatedAt: new Date().toISOString() }, 200, { 'Cache-Control': 'no-store' });
}
