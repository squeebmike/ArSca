// Customer-facing presentation only. Never rewrites inventory records, prices, quantities or identities.
export function customerProductType(item = {}) {
  const raw = String(item.configuration || item.productType || '').trim();
  const key = raw.toLowerCase();
  if (/^graded(?: single| card)?$/.test(key)) return 'Graded card';
  if (/^stuffed animals?$/.test(key)) return 'Stuffed animal';
  if (key === 'bundle') return 'Bundle';
  if (raw && !/^(?:unspecified|unknown|other)$/.test(key)) return raw;
  if (item.categorySlug === 'comics') return 'Comic';
  if (item.categorySlug === 'supplies') return 'Supplies';
  if (item.productTypeSlug === 'graded') return 'Graded card';
  if (item.productTypeSlug === 'sealed') return 'Sealed product';
  if (item.productTypeSlug === 'singles') return 'Single';
  return item.categorySlug === 'collectibles' ? 'Collectible' : 'Other products';
}

export function gradingPresentation(item = {}) {
  const title = String(item.name || '').match(/\b(PSA|BGS|CGC|SGC)\s+(10|[1-9](?:\.5)?)(?![\d.])/i);
  const company = String(item.gradingCompany || '').trim();
  const grade = String(item.grade || '').trim();
  const graded = !!(company || title || item.productTypeSlug === 'graded');
  return {
    graded,
    label: [company || title?.[1]?.toUpperCase(), grade || title?.[2]].filter(Boolean).join(' '),
    recorded: !!(company && grade),
    certificate: String(item.certNumber || '').trim(),
  };
}

export function isReferencePhoto(src) {
  try {
    const url = new URL(src), host = url.hostname.toLowerCase();
    return ['tcgplayer-cdn.tcgplayer.com','cards.scryfall.io','images.penguinrandomhouse.com','images.pricecharting.com'].includes(host)
      || host === 'storage.googleapis.com' && url.pathname.startsWith('/images.pricecharting.com/');
  } catch { return false; }
}

export function productTrustHtml(item, esc) {
  const grade = gradingPresentation(item);
  if (!grade.graded) return '';
  return `<aside class="mp-product-trust" aria-label="Graded item details"><strong>${esc(grade.label || 'Graded listing')}</strong><p>${grade.recorded ? 'Grading company and grade are recorded in the shop inventory.' : 'The grade appears in the listing title; grading details have not been recorded separately.'}</p>${grade.certificate ? `<p>Certificate number: <strong>${esc(grade.certificate)}</strong></p>` : '<p>Certificate number has not been provided.</p>'}${isReferencePhoto(item.image) ? '<p>The image shown is a reference image. Ask the shop for photos of the actual slab and its label before purchasing.</p>' : ''}<a href="#mp-product-ask-box">Ask about this exact copy →</a></aside>`;
}

export function shippingSummaryHtml(item = {}) {
  const timing = item.presaleShipsLater ? 'Preorder: ships after the book arrives from the distributor.' : item.supplierSku || item.dropship ? 'Ships from our supplier and may arrive separately. Supplier dispatch times apply.' : Number(item.quantity)>0 ? 'We ship tomorrow. Applies to paid, in-stock shop items.' : 'Not currently available to ship. Ask us about restocks.';
  return `<div class="mp-product-delivery"><p>${timing}</p><p>U.S. shipping · review the shipping cost and total before paying. Pickup is arranged with the shop.</p><a href="/shipping-and-returns">Shipping, pickup & returns →</a></div>`;
}

export const productPresentationStyles = `<style>
.mp-product-page{color:var(--wo-text)}.mp-product-info{min-width:0}.mp-product-info h1{overflow-wrap:anywhere;line-height:1.18}
.mp-product-trust,.mp-product-delivery{padding:14px 16px;margin:12px 0 18px;border:1px solid var(--wo-border);border-radius:12px;background:var(--wo-surface-alt);color:var(--wo-text);font:14px/1.5 system-ui}
.mp-product-trust p,.mp-product-delivery p{margin:6px 0}.mp-product-trust a,.mp-product-delivery a{color:var(--wo-accent);font-weight:700}.mp-product-trust>strong{font-size:18px}
.mp-product-photo-label{font:13px/1.5 system-ui;color:var(--wo-text-sub);margin:8px 0}.mp-product-buybar[hidden]{display:none!important}
.mp-product-buybar{display:none}.mp-product-info .mp-meta{opacity:1;color:var(--wo-text-sub)}
@media(max-width:640px){body.mp-product-page:not(.mp-product-buybar-visible) #byterider-site,body.mp-product-page:not(.mp-product-buybar-visible) #mp-chat-launcher,body.mp-product-page:not(.mp-product-buybar-visible) #mp-floating-cart{visibility:hidden!important;pointer-events:none!important}.mp-product-page .mp-detail{gap:16px}.mp-product-page .mp-product-gallery img#mp-product-image{max-height:30svh;min-height:180px;aspect-ratio:auto!important}.mp-product-page .mp-product-info{display:contents}.mp-product-page .mp-product-info>h1{grid-row:1;font-size:24px;margin:0}.mp-product-page .mp-product-gallery{grid-row:2}.mp-product-page .mp-product-info>.mp-prices{grid-row:3;margin:0}.mp-product-page #mp-buy{grid-row:4;margin:0}.mp-product-page .mp-product-buy{padding:14px}.mp-product-page .mp-product-add{width:100%;box-sizing:border-box}.mp-product-buybar{display:flex;align-items:center;justify-content:space-between;gap:12px;position:fixed;bottom:0;left:0;right:0;z-index:8000;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:var(--wo-surface);color:var(--wo-text);border-top:1px solid var(--wo-border-strong);box-shadow:0 -8px 24px var(--wo-shadow);font:800 18px system-ui}.mp-product-buybar button{min-height:46px;padding:12px 20px;background:var(--wo-button);color:var(--wo-on-button);border:0;border-radius:10px;font:800 16px system-ui}.mp-product-buybar button:focus-visible{outline:3px solid var(--wo-focus);outline-offset:2px}body.mp-product-buybar-visible{padding-bottom:90px!important}body.mp-product-buybar-visible #byterider-site,body.mp-product-buybar-visible #mp-chat-launcher,body.mp-product-buybar-visible #mp-floating-cart{bottom:calc(85px + env(safe-area-inset-bottom))!important}}
</style>`;

export function customerTypeMatches(item, value) {
  const key = String(value || '').trim().toLowerCase();
  const aliases = {'graded':'graded card','graded single':'graded card','stuffed animals':'stuffed animal'};
  if(key === 'unspecified')return item.productTypeWasMissing === true || !String(item.configuration || item.productType || '').trim();
  return !key || key === 'all' || customerProductType(item).toLowerCase() === (aliases[key] || key)
    || item.productTypeSlug === key || String(item.configuration || '').toLowerCase() === key;
}
