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
 assert.match(artGalleryBody([],String,i=>'',[]),/Request a commission or remarque/,'the form still shows with no covers set up');
}
console.log('Art page remarque requests passed');
