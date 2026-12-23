// Summaries of the shop's existing published policies, not new fulfillment promises.
export function shippingAndReturnsBody() {
  return `<div class="mp-crumb"><a href="/shop">Shop</a> / Shipping &amp; returns</div><h1>Shipping, pickup &amp; returns</h1>
<p>Know how your order will arrive before you buy.</p>
<h2>Shipping within the United States</h2><p>We ship within the U.S. Carrier rates are calculated at checkout using your delivery address. Review the total before paying.</p>
<h2>When will my order ship?</h2><dl><dt>In-stock cards, comics and collectibles</dt><dd>These ship from our shop inventory. Contact us if you need an item by a particular date.</dd><dt>Comic preorders</dt><dd>Preorders ship after we receive the books from the distributor, on or after their official release date. A preorder deadline is the ordering cutoff, not the shipping date.</dd><dt>Books &amp; backorders</dt><dd>These travel with our weekly publisher orders and take longer than shelf stock. Check the delivery estimate shown on the book.</dd><dt>BCW supplies</dt><dd>These ship directly from our supplier and may arrive separately from the cards or comics in your order.</dd></dl>
<h2>Local pickup</h2><p>Pickup or meetup requires arranging a time with the shop. <a href="/contact">Contact us</a> to confirm the location and time.</p>
<h2>Returns</h2><p>Under our current terms, unopened sealed products and raw singles may be returned within 7 days of purchase in the same condition sold, for store credit or a refund at the shop's discretion. Contact us before sending anything back.</p><p>Opened sealed products, graded cards, signed or autographed items, and custom or limited-run items—including numbered art prints—are final sale.</p>
<h2>Damaged or incorrect item?</h2><p>If something arrives damaged or was misdescribed, <a href="/contact">contact the shop</a> so we can help. Include your order number and photos of the item and packaging.</p>
<p><a href="/terms-and-conditions">Read the full Terms &amp; Conditions</a> · <a href="/faq">Ordering FAQ</a> · <a href="/privacy-policy">Privacy policy</a></p>`;
}

export function artGalleryBody(items, esc, itemUrl) {
  const art = items.filter(item => /\b(?:artwork|art print|poster|original art)\b/i.test([item.category,item.productType,item.configuration].join(' ')));
  return `<style>.mp-art-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:24px;margin:24px 0}.mp-art-card{border:1px solid var(--wo-border);background:var(--wo-surface);border-radius:16px;padding:18px;color:var(--wo-text)}.mp-art-card a{color:var(--wo-accent)}.mp-art-card img{width:100%;height:320px;object-fit:contain;background:var(--wo-surface-alt);border-radius:10px}.mp-art-card h2{font-size:21px;line-height:1.3}.mp-art-card p{margin:10px 0}</style>
<div class="mp-crumb"><a href="/">Home</a> / Original art</div><h1>Shawn Warner Art</h1><p>Original art, prints, and available releases from Shawn Warner. Explore the work below or <a href="/contact">ask about a piece</a>.</p>
${art.length ? `<div class="mp-art-grid">${art.map(item=>`<article class="mp-art-card"><a href="${esc(itemUrl(item))}">${item.image?`<img src="${esc(item.image)}" alt="${esc(item.name)}" width="400" height="500" loading="lazy">`:''}<h2>${esc(item.name)}</h2></a><p>$${Number(item.price).toFixed(2)} USD</p><a href="${esc(itemUrl(item))}">View print &amp; availability →</a></article>`).join('')}</div>` : '<p>No art is currently listed in the shop. Contact us for current work and availability.</p>'}
<p><a href="/publishing">Explore Walk-Off Publishing</a> · <a href="/shop">Browse the shop</a></p>`;
}

export function excludeUtilityPages(xml) {
  return String(xml).replace(/<url\b[^>]*>[\s\S]*?<\/url>/gi, entry => /<loc>https:\/\/www\.themanapocket\.com\/(?:order-confirmation|login|signup|reset-password|account(?:-[a-z]+)?)(?:[?#<])/i.test(entry) ? '' : entry);
}
