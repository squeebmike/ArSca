import assert from 'node:assert/strict';
import fs from 'node:fs';
const savedFetch=globalThis.fetch,savedCaches=globalThis.caches;
globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
globalThis.fetch=async input=>{
 const url=String(input.url||input);
 if(url.includes('/privacy-policy'))return new Response('<html><body>No chrome</body></html>');
 if(url.endsWith('/sitemap.xml'))return new Response('<urlset><url><loc>https://www.themanapocket.com/order-confirmation</loc></url><url><loc>https://www.themanapocket.com/shop</loc></url></urlset>',{headers:{'Content-Type':'application/xml'}});
 if(url.endsWith('/order-confirmation'))return new Response('<h1>Order confirmed</h1>');
 return new Response(JSON.stringify([{id:'real-print',status:'in_stock',data:{name:'Actual print',category:'Artwork',quantity:1,priceOverride:30,onlineListed:true,image:'https://images.example/print.jpg'}}]),{headers:{'Content-Type':'application/json'}});
};
try{
 const {default:api}=await import('../cloudflare-worker-full.js');
 const get=path=>api.fetch(new Request('https://www.themanapocket.com'+path),{SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'test'},{waitUntil(){}});
 const policy=await get('/shipping-and-returns');assert.equal(policy.status,200);const policyText=await policy.text();assert.match(policyText,/Returns are accepted for defective items only/);assert.match(policyText,/do not accept change-of-mind returns or exchanges/);assert.doesNotMatch(policyText,/within 7 days|unopened sealed products and raw singles may be returned/);
 const gallery=await get('/shawnwarnerart');assert.equal(gallery.status,200);const html=await gallery.text();assert.match(html,/Actual print/);assert.match(html,/\/item\/real-print\/actual-print/);
 const presalePage=await get('/comics/presale');assert.equal(presalePage.status,301);assert.equal(presalePage.headers.get('location'),'https://www.themanapocket.com/preorders#presale-ratio-covers');
 const sitemap=await get('/sitemap.xml');assert.doesNotMatch(await sitemap.text(),/order-confirmation/);
 const confirmation=await get('/order-confirmation');assert.equal(confirmation.headers.get('X-Robots-Tag'),'noindex, follow');assert.match(await confirmation.text(),/Order confirmed/);
 const config=fs.readFileSync('wrangler.deploy.jsonc','utf8');for(const route of ['shipping-and-returns','shawnwarnerart','sitemap.xml','order-confirmation'])assert.ok(config.includes('www.themanapocket.com/'+route+'*'));
}finally{globalThis.fetch=savedFetch;globalThis.caches=savedCaches;}
console.log('Live-route handlers: real art, policy summary, utility indexing and route bindings passed');

{
 const {artGalleryBody}=await import('../scripts/storefront-help.mjs');
 const html=artGalleryBody([],String,i=>'/item/'+i.id,[{id:'artist',name:'Artist cover',artFeatureKey:'black-caesar-2',price:0,quantity:0,artBook:{publisher:'Publisher',writer:'Writer',interior_artist:'Interior artist',description:'Exact issue synopsis',foc_date:'2027-01-11',on_sale_date:'2027-02-03',cover_image_url:'wrong-cover.jpg',customer_price_cents:999}}]);
 assert.match(html,/Exact issue synopsis/);assert.match(html,/2027-01-11/);assert.match(html,/Publisher FOC date/);assert.match(html,/Price TBD/);assert.match(html,/Cover coming soon/);assert.doesNotMatch(html,/wrong-cover.jpg|9.99/);
}

// Remarque requests (store, 2026-12-30: "request button for remarques"): only on covers that offer them.
{
 const {artGalleryBody}=await import('../scripts/storefront-help.mjs');
 const html=artGalleryBody([],String,i=>'/item/'+i.id,[{id:'bv-item',name:'BV',artFeatureKey:'bv-valentine-special',price:0,quantity:0,image:'https://x/cover.jpg'},{id:'bc-item',name:'BC',artFeatureKey:'black-caesar-2',price:0,quantity:0}]);
 assert.match(html,/data-remarque="bv-valentine-special"/,'the B&V card links to the request form');
 assert.match(html,/<option value="remarque:bv-valentine-special" data-item="bv-item"/,'and the form offers it');
 assert.doesNotMatch(html,/remarque:black-caesar-2|data-remarque="black-caesar-2"/,'not offered where the store did not turn it on');
 assert.match(html,/'REMARQUE REQUEST · ':'COMMISSION REQUEST · '/);
 assert.match(html,/https:\/\/x\/cover\.jpg/);
 assert.match(artGalleryBody([],String,i=>'',[]),/Another blank, or a remarque/,'the form still shows with no covers set up');
}
console.log('Art page remarque requests passed');

// Blanks are commission-only (store, 2026-12-30): never in the shop, never at checkout; old links go to the request form.
{
 const { isCommissionBlank } = await import('../scripts/storefront-help.mjs');
 assert.ok(isCommissionBlank({ name:'AVENGERS #1 BLANK COVER VARIANT A' }));
 assert.ok(isCommissionBlank({ name:'Sabrina #1 Cvr D Blank Sketch' }));
 assert.ok(!isCommissionBlank({ name:'Blanket Statement #1' }), 'only the word blank');
 assert.ok(!isCommissionBlank({ name:'BV Valentine Special' }));
 const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
 assert.match(w, /function isStorefrontItemAvailable\(i\) \{\n  if\(i\.awaitingReceipt\)return false;\n  if\(typeof isCommissionBlank==='function'&&isCommissionBlank\(i\)\)return false;/, 'not buyable, not in the Google feed');
 assert.match(w, /function isStorefrontItemListable\(i\) \{\n  if\(i\.awaitingReceipt\)return false;\n  if\(typeof isCommissionBlank==='function'&&isCommissionBlank\(i\)\)return false;/, 'not listed in the shop');
 assert.match(w, /if \(typeof isCommissionBlank === 'function' && isCommissionBlank\(d\)\) return \{ error: json\(\{ ok:false, error:`"\$\{d\.name \|\| 'This blank'\}" is for commissions only/, 'checkout refuses a blank');
 assert.match(w, /if \(item && isCommissionBlank\(item\)\) return Response\.redirect\('https:\/\/www\.themanapocket\.com\/shawnwarnerart#mp-art-request', 302\)/);
 console.log('Blanks are commission-only: passed');
}

// Only blanks in hand (store, 2026-12-30: "I don't want pre order blanks available. Only what I have and whats marked as
// in stock"); prints (the Dougvana poster) come before the blanks; the home page reads both from art-showcase.
{
 const { commissionBlanks, artGalleryBody: body } = await import('../scripts/storefront-help.mjs');
 const items = [
  { id:'a', name:'AVENGERS #1 BLANK COVER VARIANT A', quantity:3, inventoryStatus:'in_stock' },
  { id:'b', name:'Sabrina #1 Cvr D Blank Sketch', quantity:10, inventoryStatus:'presale' },
  { id:'c', name:'Hello Halloween #2 E Blank Sketch Variant - PRESALE', quantity:4, inventoryStatus:'in_stock' },
  { id:'d', name:'PRINCESS MURDERS #1 Cvr E Blank Sketch', quantity:1, inventoryStatus:'hold' },
  { id:'e', name:'GI JOE #31 Cvr G Blank Sketch', quantity:0, inventoryStatus:'in_stock' },
 ];
 assert.deepEqual(commissionBlanks(items).map(i => i.id), ['a']);
 const html = body([{ id:'p', name:'Dougvana Poster /100', category:'Poster', price:40 }], String, () => '/x', items);
 assert.ok(html.indexOf('Dougvana Poster') < html.indexOf('Available blanks for commissions'), 'prints show before the blanks');
 assert.ok(!html.includes('Sabrina #1') && !html.includes('Hello Halloween'), 'no presale blanks');
 const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
 assert.match(w, /url\.pathname === '\/public\/storefront\/art-showcase'[\s\S]{0,1600}commissionBlanks\(studio\.map/);
 assert.match(w, /\.map\(i => \(\{ id:i\.id, name:i\.name, image:i\.image \|\| '', url:site \+ '\/shawnwarnerart#mp-art-request' \}\)\)/, 'home blanks carry their id for the quote popup');
 console.log('In-stock blanks only, prints first, home showcase: passed');
}

// Every blank on the art page has its own "Request a quote" button that opens a quick form with that blank filled in
// (store, 2026-12-31: "I need a button under there that's going to let them literally fill out a quick thing").
{
 const { artGalleryBody: body } = await import('../scripts/storefront-help.mjs');
 const html = body([], String, () => '/x', [{ id:'11111111-1111-1111-1111-111111111111', name:'AVENGERS #1 BLANK COVER VARIANT A', quantity:3, inventoryStatus:'in_stock' }]);
 assert.match(html, /data-quote-blank="11111111-1111-1111-1111-111111111111"[^>]*>Request a quote on this blank</);
 assert.match(html, /<div class="mp-art-quote-dlg mp-art-quote-inline" id="mp-art-quote" hidden/, 'the quote form opens inside the blank card (store, 2027-01-02: "right under the book")');
 assert.ok(html.indexOf('About the book') < html.indexOf('Request a quote on this blank'), 'book info first, then the request');
 for (const f of ['name="name"', 'name="email"', 'name="minimum"', 'name="maximum"', 'name="message"', 'name="delivery"']) assert.ok(html.slice(html.indexOf('id="mp-art-quote"')).includes(f), f);
 const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
 new Function(js);
 assert.match(js, /itemId:qItem/);
 console.log('Blank quote button and pop-up: passed');
}

// Presale ratio covers get their own home page row and a section on /preorders; no separate page (store, 2027-01-01).
{
 const { presaleComics } = await import('../scripts/storefront-help.mjs');
 const items=[{id:'b',name:'Later',price:20,presaleShipsLater:true,onSaleDate:'2027-03-04'},{id:'a',name:'Sooner 1:25',price:40,presaleShipsLater:true,onSaleDate:'2027-01-14'},{id:'c',name:'In stock',price:5}];
 assert.deepEqual(presaleComics(items).map(i=>i.id),['a','b']);
 const w=fs.readFileSync(new URL('../cloudflare-worker-full.js',import.meta.url),'utf8');
 assert.match(w,/'\/public\/storefront\/presale-showcase'[\s\S]{0,1500}presaleComics\(/);
 assert.match(w,/allUrl:site \+ '\/preorders#presale-ratio-covers'/);
 console.log('Presale comics row and preorders section: passed');
}

// Shawn Warner add-ons per item (dashboard): a paid signature in the cart and a remarque request form.
{
 const { productShoppingParts } = await import('../scripts/product-shopping.mjs');
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const on=productShoppingParts({id:'x1',name:'Dougvana Poster',price:15,quantity:3,signAddonPrice:10,remarqueRequests:true},true,esc);
 assert.match(on.buy,/id="mp-product-sign" data-addon="10.00"/);
 assert.match(on.buy,/id="mp-product-remarque"/);
 new Function(on.script.slice(8,-9));
 const off=productShoppingParts({id:'x2',name:'Plain',price:5,quantity:1},true,esc);
 assert.doesNotMatch(off.buy,/mp-product-sign|mp-product-remarque"/);
 const w=fs.readFileSync(new URL('../cloudflare-worker-full.js',import.meta.url),'utf8');
 assert.match(w,/req\.signed === true \? signAddon : 0/);
 assert.match(w,/SIGNED by Shawn Warner/);
 const d=fs.readFileSync(new URL('../scripts/dashboard-app.js',import.meta.url),'utf8');
 assert.match(d,/\['signAddonPrice',0,'num'\], \['remarqueRequests',false,'bool'\]/);
 assert.ok(fs.readFileSync(new URL('../dashboard.html',import.meta.url),'utf8').includes('id="edit-sign-addon"'));
 console.log('Signature and remarque add-ons: passed');
}
