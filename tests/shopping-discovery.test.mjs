import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import './helpers/mock-body-html-rewriter.mjs';
import {injectComicSearch} from '../scripts/comic-search.mjs';
import {matchesPeachMomoko} from '../scripts/shopping-discovery.mjs';
const input=()=>new Response('<html><body><main>Existing shop</main><div class="footer-section">Footer</div></body></html>',{headers:{'Content-Type':'text/html'}});
for(const path of ['/preorders','/bcw','/toploader-size-guide','/comic-bags-boards-size-guide']){
 const html=await injectComicSearch(input(),new Request('https://www.themanapocket.com'+path)).text();
 const {document}=parseHTML(html);
 assert.equal(document.querySelectorAll('#mp-shopping-discovery').length,1);
 assert.ok(document.querySelectorAll('#mp-shopping-discovery a[href]').length>=3);
 assert.ok(html.indexOf('mp-shopping-discovery')<html.indexOf('class="footer-section"'));
 assert.match(html,/Existing shop/);
 if(path!=='/preorders')assert.doesNotMatch(html,/src="\/comics\/search.js"/);
}
assert.equal(matchesPeachMomoko({categorySlug:'comics',name:'X-Men #1 Peach Momoko Momo-Tone Variant'}),true);
assert.equal(matchesPeachMomoko({categorySlug:'mtg',name:'Peach Momoko Art'}),false);
assert.equal(matchesPeachMomoko({categorySlug:'comics',name:'X-Men #1 Other Artist'}),false);
const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
const rows=[['in','X-Men #1 Peach Momoko Variant',1],['sold','Peach Momoko X-Men #2',0],['other','Batman #1 Other Artist',1]].map(([id,name,quantity])=>({id,status:quantity?'in_stock':'sold',data:{name,category:'Comics',quantity,priceOverride:5,onlineListed:true}}));
globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
globalThis.fetch=async input=>{const u=new URL(String(input.url||input));return new Response(u.hostname==='db.test'?JSON.stringify(u.pathname.includes('storefront_inventory')||u.pathname.includes('inventory_items')?(Number(u.searchParams.get('offset')||0)===0?rows:[]):[]):'<html><body></body></html>',{headers:{'Content-Type':'application/json'}});};
try{
 const {default:api}=await import('../cloudflare-worker-full.js');
 const response=await api.fetch(new Request('https://www.themanapocket.com/category/peach-momoko-variant-covers'),{SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'test'},{waitUntil(){}});
 assert.equal(response.status,200);const {document}=parseHTML(await response.text());
 assert.equal(document.querySelectorAll('.mp-grid .mp-card').length,1);
 assert.match(document.querySelector('.mp-grid').textContent,/X-Men #1 Peach Momoko/);
 assert.doesNotMatch(document.querySelector('.mp-grid').textContent,/Batman|#2/);
 assert.match(document.querySelector('link[rel=canonical]').href,/category\/peach-momoko-variant-covers$/);
}finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
console.log('Shopping discovery is crawlable and curated inventory excludes sold/unrelated copies.');
