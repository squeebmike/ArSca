import {packageFor} from './shipping-package.mjs';
// GOOGLE SHOPPING FEED (store, 2026-12-13: "Do the Google Shopping listings").
//
// /feeds/google-shopping.xml -- every shop item a customer can buy right now,
// in Google Merchant Center's RSS 2.0 product feed format. The store adds this
// URL once in Merchant Center (Products > Feeds > scheduled fetch) and Google
// lists the items free in Google Shopping search.
//
// Public facts only (same as the item page): no cost, no customer data.
// Identifiers come from productIdentity (real GS1 barcodes only); a comic's
// 17-digit UPC+supplement is never cut down into a fake GTIN.
import { productIdentity, productCondition } from './storefront-seo.mjs';
import { gradingPresentation, isReferencePhoto } from './storefront-presentation.mjs';

const SITE = 'https://www.themanapocket.com';
const xml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  // Characters XML 1.0 can't carry at all.
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '');
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t; };
const httpsUrl = u => /^https:\/\/[^\s"<>]+$/i.test(String(u || '')) ? String(u) : '';
const ymd = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : '';

// Google's condition values. Unknown stays unset rather than guessed: Google
// treats a missing condition as "new", so anything graded or described as
// played/used must say used, and only a clearly new item says new.
export function feedCondition(item = {}) {
  if(gradingPresentation(item).graded)return 'used';
  const c = productCondition(item.condition);
  if (c === 'https://schema.org/NewCondition') return 'new';
  if (c === 'https://schema.org/UsedCondition' || item.gradingCompany || item.grade) return 'used';
  return '';
}

// Saved weights and explicitly assigned package profiles qualify. Missing weights
// stay missing; the feed never assigns a new package profile on its own.
export function merchantShippingWeight(item = {},price=Number(item.price)||0) {
  if(item.shipWeightSource==='package_profile'&&Number(item.shipWeightOz)>0){const pkg=packageFor(item,price);return `${pkg.weightOz} oz`;}
  const saved = String(item.shippingWeight || '').trim().match(/^(\d+(?:\.\d+)?) (oz|lb|g|kg)$/);
  const units = { OUNCE:'oz', OUNCES:'oz', OZ:'oz', POUND:'lb', POUNDS:'lb', LB:'lb', GRAM:'g', GRAMS:'g', G:'g', KILOGRAM:'kg', KILOGRAMS:'kg', KG:'kg' };
  const custom = Number(item.shipWeightOz);
  const value = saved ? Number(saved[1]) : custom > 0 ? custom : Number(item.weightValue);
  const unit = saved ? saved[2] : custom > 0 ? 'oz' : units[String(item.weightUnit || '').trim().toUpperCase()];
  const max = { oz:32000, lb:2000, g:1000000, kg:1000 }[unit];
  return Number.isFinite(value) && value > 0 && value <= max ? `${value} ${unit}` : '';
}

// One <item>, or null when Google can't take it (no price, no photo, or a
// presale with no release date).
export function feedEntry(item, { itemSlug, available = true } = {}) {
  if (!item || !item.id || !item.name || !available || item.linkUrl) return null;
  const price = Number(item.price);
  if (!(Number.isFinite(price) && price > 0)) return null;
  // A raw-card reference does not depict the slab being sold. Keep the shop
  // listing, but require a saved exact-copy photo for this Merchant feed.
  const photos = [...new Set([item.image, ...(item.photos || [])].map(httpsUrl).filter(Boolean))].filter(src=>!gradingPresentation(item).graded||!isReferencePhoto(src));
  if (!photos.length) return null;
  const presale = !!item.presaleShipsLater;
  const releaseDate = ymd(item.onSaleDate || item.comic?.storeDate);
  if (presale && !releaseDate) return null;
  const id = String(item.id);
  const link = `${SITE}/item/${encodeURIComponent(id)}/${encodeURIComponent(itemSlug ? itemSlug(item) : 'item')}`;
  const identity = productIdentity(item);
  const gtin = Object.entries(identity).find(([k]) => k.startsWith('gtin'))?.[1] || '';
  const brand = identity.brand?.name || '';
  const condition = feedCondition(item);
  const shippingWeight = merchantShippingWeight(item);
  const bits = [item.set, item.year, item.condition, item.variant].filter(Boolean).join(' · ');
  const description = clip([item.name + (bits ? ' — ' + bits + '.' : '.'), item.description || item.comic?.description || '', presale ? 'Presale: ships when it arrives.' : ''].filter(Boolean).join(' '), 5000);
  const tags = [
    ['g:id', id.slice(0, 50)],
    ['g:title', clip(item.name, 150)],
    ['g:description', description],
    ['g:link', link],
    ['g:image_link', photos[0]],
    ...photos.slice(1, 11).map(p => ['g:additional_image_link', p]),
    ['g:availability', presale ? 'preorder' : 'in_stock'],
    ...(presale ? [['g:availability_date', releaseDate + 'T00:00:00-08:00']] : []),
    ['g:price', price.toFixed(2) + ' USD'],
    ...(shippingWeight ? [['g:shipping_weight', shippingWeight]] : []),
    ...(condition ? [['g:condition', condition]] : []),
    ...(brand ? [['g:brand', clip(brand, 70)]] : []),
    ...(gtin ? [['g:gtin', gtin]] : []),
    ...(item.mpn ? [['g:mpn', clip(item.mpn, 70)]] : []),
    ...(!gtin && !item.mpn ? [['g:identifier_exists', 'no']] : []),
    ...(item.category ? [['g:product_type', clip(item.category + (item.set ? ' > ' + item.set : ''), 750)]] : []),
  ];
  return `<item>${tags.map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('')}</item>`;
}

// A comic cover open for preorder on the FOC wall (preorderFeedItems in foc-preorders.mjs): sold as a
// preorder that ships on its release date, new, linking to the cover's own /preorder page.
export function preorderFeedEntry(p) {
  if (!p || !p.id || !p.title) return null;
  const price = Number(p.price), link = httpsUrl(p.link), image = httpsUrl(p.image), releaseDate = ymd(p.onSaleDate);
  if (!(Number.isFinite(price) && price > 0) || !link || !image || !releaseDate) return null;
  const tags = [
    ['g:id', String(p.id).slice(0, 50)],
    ['g:title', clip(p.title, 150)],
    ['g:description', clip([p.title + '.', p.description || '', 'Preorder: ships when the book comes out.'].filter(Boolean).join(' '), 5000)],
    ['g:link', link],
    ['g:image_link', image],
    ['g:availability', 'preorder'],
    ['g:availability_date', releaseDate + 'T00:00:00-08:00'],
    ['g:price', price.toFixed(2) + ' USD'],
    ['g:condition', 'new'],
    ...(p.publisher ? [['g:brand', clip(p.publisher, 70)]] : []),
    ['g:identifier_exists', 'no'],
    ['g:product_type', p.ratio === false ? 'Comics > Preorders' : 'Comics > Ratio variant preorders'],
  ];
  return `<item>${tags.map(([k, v]) => `<${k}>${xml(v)}</${k}>`).join('')}</item>`;
}

export function googleShoppingFeed(items = [], { itemSlug, isAvailable = () => true, preorders = [] } = {}) {
  const seen = new Set();
  const entries = [];
  for (const item of items) {
    if (!item || seen.has(item.id)) continue;
    const entry = feedEntry(item, { itemSlug, available: isAvailable(item) });
    if (entry) { seen.add(item.id); entries.push(entry); }
  }
  for (const p of preorders || []) {
    if (!p || seen.has(p.id)) continue;
    const entry = preorderFeedEntry(p);
    if (entry) { seen.add(p.id); entries.push(entry); }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>The Mana Pocket</title><link>${SITE}</link><description>Comics, trading cards and collectibles from The Mana Pocket</description>${entries.join('')}</channel></rss>`;
}
