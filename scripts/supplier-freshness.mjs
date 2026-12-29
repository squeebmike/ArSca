// Supplier freshness (store, 2026-12-29: "make sure I can fulfill them"): a dropship (BCW) item or a PRH backlist
// book is only buyable while our copy of the supplier's stock data is recent. Old data means request-only: the
// page stays up, the customer asks, the store confirms with the supplier first. Shared by the Worker (pages,
// checkout, Google feed) and the dashboard (stale warnings) so the rules live in one place.
export const BCW_FRESH_DAYS = 7;
export const BACKLIST_FRESH_DAYS = 35;
export const DROPSHIP_MAX_PER_ORDER = 5;
export const PRESALE_GRACE_DAYS = 14;
const DAY = 86400000;

export function ageDays(iso, now = Date.now()) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? Math.floor((now - t) / DAY) : Infinity;
}
export function supplierFresh(checkedAt, now = Date.now(), days = BCW_FRESH_DAYS) {
  return ageDays(checkedAt, now) <= days;
}
export function isDropshipData(d = {}) {
  return d.dropship === true || d.ownershipType === 'supplier';
}
// Why a dropship line can't be checked out right now ('' = fine).
export function dropshipCheckoutBlock(d = {}, qty = 1, now = Date.now()) {
  if (!isDropshipData(d)) return '';
  const name = String(d.name || d.title || 'This supply item').slice(0, 120);
  if (d.supplierAvailability && d.supplierAvailability !== 'in_stock') return `"${name}" is out of stock at our supplier right now.`;
  if (!supplierFresh(d.supplierCheckedAt, now)) return `We're re-checking supplier stock for "${name}". Use "Ask about this item" on its page and we'll confirm it for you.`;
  if (Number(qty) > DROPSHIP_MAX_PER_ORDER) return `Up to ${DROPSHIP_MAX_PER_ORDER} of "${name}" per order. Ask us about larger quantities.`;
  return '';
}
// A comic presale more than two weeks past its on-sale date that was never received: stop taking new orders on it.
export function presalePastDue(d = {}, now = Date.now()) {
  if (!/^foc_presale/.test(String(d.source || ''))) return false;
  if (d.focReceivedAt) return false;
  if (d.focStillComingUntil && Date.parse(d.focStillComingUntil) > now) return false; // staff said it's still coming
  const on = String(d.onSaleDate || d.releaseDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return false;
  return now - Date.parse(on + 'T12:00:00Z') > PRESALE_GRACE_DAYS * DAY;
}
// Backlist: the whole catalog is buyable only while the last completed PRH file import is recent; incentive
// (ratio) covers are always request-only.
export function backlistRequestOnlyReason(sku = {}, lastImportAt, now = Date.now()) {
  if (sku.is_incentive === true) return 'incentive';
  if (!supplierFresh(lastImportAt, now, BACKLIST_FRESH_DAYS)) return 'stale';
  return '';
}
