// "This week" panel on the dashboard's FOC Wall (store, 2026-12-13): for the
// next customer deadline (PRH + Lunar together) -- what's paid, who saved
// covers but hasn't paid, which ratio covers are unlocked or close, and who
// asked for an incentive. Lean queries only; the cover wall itself still
// does the full per-week math.

const ORDERED = ['paid', 'reserved', 'ready_for_pickup', 'shipped', 'completed'];
const inList = values => `in.(${values.map(v => encodeURIComponent(String(v))).join(',')})`;

export function pacificDay(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  // 12:01 AM Monday reads as Sunday 11:59 PM.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t - 120000));
}

// Open cycles grouped by deadline day, soonest first.
export function deadlineWeeks(cycles, now = Date.now()) {
  const open = (cycles || []).filter(c => c.status === 'open' && new Date(c.customer_cutoff_at).getTime() > now)
    .sort((a, b) => new Date(a.customer_cutoff_at) - new Date(b.customer_cutoff_at));
  const weeks = [];
  for (const c of open) {
    const day = pacificDay(c.customer_cutoff_at);
    let week = weeks.find(w => w.day === day);
    if (!week) weeks.push(week = { day, cutoffAt: c.customer_cutoff_at, cycles: [] });
    week.cycles.push({ id: c.id, distributor: c.distributor || 'PRH', focDate: c.foc_date });
  }
  return weeks;
}

const label = sku => [sku.title, sku.variant_label && sku.variant_label !== 'Cover A' ? sku.variant_label : ''].filter(Boolean).join(' · ');
const who = (profiles, userId, fallback) => {
  const p = profiles.get(userId);
  return (fallback || p?.display_name || p?.email || 'Customer').trim();
};

export function buildWeekSummary({ skus = [], orders = [], orderItems = [], pickLists = [], pickItems = [], requests = [], profiles = [] }) {
  const skuById = new Map(skus.map(s => [s.id, s]));
  const people = new Map(profiles.map(p => [p.id, p]));
  const price = s => Number(s?.customer_price_cents || 0);

  // Paid
  const orderById = new Map(orders.map(o => [o.id, o]));
  const paidQty = new Map();
  const buyers = new Map();
  for (const item of orderItems) {
    const order = orderById.get(item.order_id);
    if (!order || !skuById.has(item.sku_id)) continue;
    const qty = Number(item.quantity || 0);
    paidQty.set(item.sku_id, (paidQty.get(item.sku_id) || 0) + qty);
    const key = order.user_id || order.customer_name || order.id;
    const row = buyers.get(key) || { name: who(people, order.user_id, order.customer_name), covers: 0, cents: 0 };
    row.covers += qty;
    buyers.set(key, row);
  }
  for (const order of orders) {
    const key = order.user_id || order.customer_name || order.id;
    const row = buyers.get(key);
    if (row) row.cents += Number(order.total_cents || 0);
  }
  const paidList = [...buyers.values()].sort((a, b) => b.cents - a.cents);

  // Saved but not paid (paid lines are removed from pick lists).
  const listOwner = new Map(pickLists.map(l => [l.id, l.user_id]));
  const savers = new Map();
  for (const item of pickItems) {
    const sku = skuById.get(item.sku_id);
    const userId = listOwner.get(item.pick_list_id);
    if (!sku || !userId) continue;
    const qty = Math.max(1, Number(item.quantity || 1));
    const row = savers.get(userId) || { name: who(people, userId), covers: 0, cents: 0, books: [] };
    row.covers += qty;
    row.cents += qty * price(sku);
    if (row.books.length < 6) row.books.push(label(sku) + (qty > 1 ? ' ×' + qty : ''));
    savers.set(userId, row);
  }
  const savedList = [...savers.values()].sort((a, b) => b.cents - a.cents);

  // Ratio covers: website paid + shelf copies of the family's regular covers
  // (eBay presales are not counted here; the cover wall counts them).
  const baseByFamily = new Map();
  for (const s of skus) {
    if (s.is_incentive) continue;
    baseByFamily.set(s.family_id, (baseByFamily.get(s.family_id) || 0) + (paidQty.get(s.id) || 0) + Number(s.store_quantity || 0));
  }
  const unlocked = [], close = [];
  for (const s of skus) {
    const ratio = Number(s.ratio_threshold || 0);
    if (!s.is_incentive || !ratio) continue;
    const total = s.qualification_override_total == null ? (baseByFamily.get(s.family_id) || 0) : Number(s.qualification_override_total);
    const row = { title: label(s), ratio, total, needed: Math.max(0, ratio - total), secured: Number(s.secured_quantity || 0) };
    if (total >= ratio) unlocked.push(row);
    else if (total > 0 && row.needed <= Math.max(3, Math.ceil(ratio * 0.25))) close.push(row);
  }
  unlocked.sort((a, b) => b.ratio - a.ratio);
  close.sort((a, b) => a.needed - b.needed);

  // Incentive requests
  const asks = requests.filter(r => skuById.has(r.sku_id)).map(r => {
    const s = skuById.get(r.sku_id);
    const done = unlocked.some(u => u.title === label(s));
    return { name: who(people, r.user_id), title: label(s), qty: Number(r.requested_quantity || 1), status: r.status, unlocked: done };
  });

  const sum = (rows, k) => rows.reduce((n, r) => n + r[k], 0);
  return {
    paid: { orders: orders.length, covers: sum(paidList, 'covers'), cents: sum(paidList, 'cents'), customers: paidList.slice(0, 30) },
    saved: { customers: savedList.slice(0, 30), people: savedList.length, covers: sum(savedList, 'covers'), cents: sum(savedList, 'cents') },
    ratio: { unlocked: unlocked.slice(0, 30), close: close.slice(0, 15) },
    requests: asks.slice(0, 40),
    shelfCopies: skus.reduce((n, s) => n + Number(s.store_quantity || 0), 0),
    covers: skus.length,
  };
}

export async function loadWeekSummary(db, storeId, { week = 0, now = Date.now() } = {}) {
  const s = encodeURIComponent(storeId);
  const { data: cycleRows } = await db(`foc_cycles?store_id=eq.${s}&status=eq.open&select=id,distributor,foc_date,customer_cutoff_at,status&order=customer_cutoff_at.asc&limit=30`);
  const weeks = deadlineWeeks(cycleRows || [], now);
  const pick = weeks[Math.max(0, Math.min(weeks.length - 1, Number(week) || 0))];
  const list = weeks.map(w => ({ day: w.day, cutoffAt: w.cutoffAt }));
  if (!pick) return { weeks: list, week: null };
  const ids = pick.cycles.map(c => c.id);
  const [{ data: skus }, { data: orders }, { data: pickLists }, { data: requests }] = await Promise.all([
    db(`comic_skus?cycle_id=${inList(ids)}&select=id,cycle_id,family_id,title,variant_label,is_incentive,ratio_threshold,store_quantity,secured_quantity,qualification_override_total,customer_price_cents&limit=10000`),
    db(`foc_preorder_orders?cycle_id=${inList(ids)}&status=${inList(ORDERED)}&select=id,user_id,customer_name,total_cents&limit=2000`),
    db(`foc_pick_lists?store_id=eq.${s}&cycle_id=${inList(ids)}&select=id,user_id&limit=2000`),
    db(`foc_incentive_requests?cycle_id=${inList(ids)}&status=${inList(['waitlisted', 'offered'])}&select=sku_id,user_id,requested_quantity,status&limit=2000`),
  ]);
  const orderIds = (orders || []).map(o => o.id), listIds = (pickLists || []).map(l => l.id);
  const [{ data: orderItems }, { data: pickItems }] = await Promise.all([
    orderIds.length ? db(`foc_preorder_items?order_id=${inList(orderIds)}&status=eq.committed&select=order_id,sku_id,quantity&limit=10000`) : { data: [] },
    listIds.length ? db(`foc_pick_list_items?pick_list_id=${inList(listIds)}&select=pick_list_id,sku_id,quantity&limit=10000`) : { data: [] },
  ]);
  const userIds = [...new Set([...(pickLists || []), ...(requests || []), ...(orders || [])].map(r => r.user_id).filter(Boolean))];
  const { data: profiles } = userIds.length ? await db(`profiles?id=${inList(userIds)}&select=id,display_name,email`) : { data: [] };
  return {
    weeks: list,
    week: { day: pick.day, cutoffAt: pick.cutoffAt, cycles: pick.cycles, ...buildWeekSummary({ skus: skus || [], orders: orders || [], orderItems: orderItems || [], pickLists: pickLists || [], pickItems: pickItems || [], requests: requests || [], profiles: profiles || [] }) },
  };
}
