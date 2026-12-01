// ONE COPY TO AN EBAY AUCTION (store, 2026-12-01: "What if I have 10 books and they're all buy it now, and then I have
// one that I start an auction. I don't have 11 books, so I need that figured out too ... I want to start selling some
// of these ratios as auctions on eBay").
//
// The auction is its own eBay listing on its own SKU ("auc-<item id>-<time>"), one copy. Starting it takes that copy
// off the item right away, so the Buy It Now listing, the website and Whatnot all show one fewer -- 10 books become
// 9 for sale plus 1 on auction, never 11. When the auction sells, the sale is recorded against the item without taking
// a second copy off. When it ends with no sale, the copy comes back and the other channels go back up by one.

export const AUCTION_DURATIONS = ['DAYS_1', 'DAYS_3', 'DAYS_5', 'DAYS_7', 'DAYS_10'];

const hexId = id => String(id || '').replace(/-/g, '').toLowerCase();

export function auctionSku(itemId, now = Date.now()) {
  return 'auc-' + hexId(itemId) + '-' + Number(now).toString(36);
}

// The inventory item an auction SKU belongs to, or '' when it is not an auction SKU.
export function auctionItemIdFromSku(sku) {
  const m = /^auc-([0-9a-f]{32})-[0-9a-z]+$/i.exec(String(sku || ''));
  if (!m) return '';
  const h = m[1].toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const money = v => Math.round((Number(v) || 0) * 100) / 100;
const qtyOf = d => Math.max(0, Number(d?.qty ?? d?.quantity ?? 0) || 0);

// Checks the start price, the optional Buy It Now and reserve, and the length. eBay wants a Buy It Now at least 30%
// over the start and a reserve above it.
export function checkAuctionTerms({ startPrice, binPrice, reservePrice, duration } = {}) {
  const start = money(startPrice), bin = money(binPrice), reserve = money(reservePrice);
  if (!(start >= 0.99)) return { error: 'Start price must be at least $0.99' };
  if (bin && bin < money(start * 1.3)) return { error: `Buy It Now must be at least 30% over the start ($${money(start * 1.3).toFixed(2)} or more), or left blank` };
  if (reserve && reserve <= start) return { error: 'Reserve must be more than the start price, or left blank' };
  const dur = AUCTION_DURATIONS.includes(duration) ? duration : 'DAYS_7';
  return { startPrice: start, binPrice: bin, reservePrice: reserve, duration: dur };
}

export function openAuctions(data) {
  return (Array.isArray(data?.ebayAuctions) ? data.ebayAuctions : []).filter(a => a && a.status === 'live');
}

// Takes one copy off the item for a new auction. Refuses when there is no copy left to put up.
export function withAuctionStarted(row, auction) {
  const d = row?.data || {};
  const have = row?.status === 'sold' ? 0 : qtyOf(d);
  if (have < 1) return { error: 'No copy left to put on auction' };
  const left = have - 1;
  const ebayAuctions = [...(Array.isArray(d.ebayAuctions) ? d.ebayAuctions : []), { ...auction, status: 'live' }];
  return { status: row.status, data: { ...d, qty: left, quantity: left, ebayAuctions, ebayAuctionOpen: true } };
}

// The auction sold: its copy already came off when it started, so the count stays. The item is sold out only when
// nothing is left and no other auction is still running.
export function withAuctionSold(row, sku, { salePrice, profit, soldAt, orderId } = {}) {
  const d = row?.data || {};
  const ebayAuctions = (Array.isArray(d.ebayAuctions) ? d.ebayAuctions : []).map(a => a && a.sku === sku ? { ...a, status: 'sold', soldAt, salePrice: money(salePrice), orderId: orderId || '' } : a);
  const stillOpen = ebayAuctions.some(a => a && a.status === 'live');
  const soldOut = qtyOf(d) <= 0 && !stillOpen && row.status !== 'presale';
  const status = soldOut ? 'sold' : row.status;
  const data = { ...d, ebayAuctions, ebayAuctionOpen: stillOpen, salePrice: money(salePrice), profit, channel: 'eBay' };
  if (soldOut) Object.assign(data, { status: 'sold', lifecycle: 'sold', soldAt });
  return { status, data, soldOut };
}

// The auction ended with no sale: the copy goes back on the item.
export function withAuctionReturned(row, sku, endedAt) {
  const d = row?.data || {};
  const list = Array.isArray(d.ebayAuctions) ? d.ebayAuctions : [];
  if (!list.some(a => a && a.sku === sku && a.status === 'live')) return null;
  const ebayAuctions = list.map(a => a && a.sku === sku ? { ...a, status: 'unsold', endedAt } : a);
  const back = (row.status === 'sold' ? 0 : qtyOf(d)) + 1;
  const status = row.status === 'sold' ? 'in_stock' : row.status;
  const data = { ...d, qty: back, quantity: back, ebayAuctions, ebayAuctionOpen: ebayAuctions.some(a => a && a.status === 'live') };
  if (row.status === 'sold') Object.assign(data, { status: 'in_stock', lifecycle: 'in_stock', soldAt: '' });
  return { status, data };
}

// eBay's GetItem answer for an auction: still running, sold, or ended with no sale.
export function auctionStateFromGetItem(xml) {
  const s = String(xml || '');
  const status = (s.match(/<SellingStatus>[\s\S]*?<ListingStatus>([^<]+)<\/ListingStatus>/) || [])[1] || '';
  const sold = Number((s.match(/<SellingStatus>[\s\S]*?<QuantitySold>(\d+)<\/QuantitySold>/) || [])[1] || 0);
  if (sold > 0) return 'sold';
  if (/^(Completed|Ended)$/i.test(status)) return 'unsold';
  return status ? 'live' : '';
}
