import {merchantShippingWeight} from '../scripts/google-shopping-feed.mjs';
import './helpers/mock-body-html-rewriter.mjs';
import {customerProductType} from '../scripts/storefront-presentation.mjs';
import {comicDisplayName} from '../scripts/comic-display-name.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DOMParser} from 'linkedom';
import {catalogSelection,renderBcwCatalog,renderBcwProduct,productPath,isBcwPublished} from '../scripts/bcw-storefront.mjs';
import {prepareDropship,refreshDropship} from '../scripts/dropship-import.mjs';
const source=fs.readFileSync(new URL('../dashboard.html',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../cloudflare-worker-full.js',import.meta.url),'utf8');
const fn=(src,name)=>{const start=src.indexOf('function '+name+'(');assert.ok(start>=0,name);for(let end=src.indexOf('}',start);end>=0;end=src.indexOf('}',end+1)){const candidate=src.slice(start,end+1);try{new Function(candidate);return candidate;}catch{}}throw Error('Cannot extract '+name);};
const elements={};
const ctx=vm.createContext({getLifecycle:(_,fallback)=>fallback,APP_VERSION:'test',document:{getElementById:id=>elements[id]||=( {textContent:'',innerHTML:''})},getUnlinkedTransactionRows:()=>[],getAlertSettings:()=>({}),computeSlowMovers:()=>[],f$:v=>String(v),fd$:v=>String(v),inventoryMarketPrice:i=>i.market,inventoryListPrice:i=>i.priceOverride||i.market});
for(const name of ['BUILT_IN_ITEM_SIMPLE_FIELDS','BUILT_IN_ITEM_ALIASED_FIELDS']){
 const start=source.indexOf('const '+name+' = [');const end=source.indexOf('];',start)+2;vm.runInContext(source.slice(start,end),ctx);
}
for(const name of ['inventoryIsDropship','readBuiltInSimpleField','mergeBuiltInSimpleField','mapBuiltInItem','builtInDataFromItem','inventoryMatchesStatus','inventoryCostBasis','dedupeLinkedInventoryItems','renderStats']) vm.runInContext(fn(source,name),ctx);
const incoming=await prepareDropship({sku:'1-TEST',name:'BCW bags',price:15,cost:7,availability:'in_stock',checked_at:new Date().toISOString(),category_paths:['Comics > Bags'],description:'Protect comics',image_urls:['https://example.com/front.jpg']},{storeId:'test',nowIso:new Date().toISOString(),publish:true});
const mapped=ctx.mapBuiltInItem(incoming);
assert.equal(mapped.dropship,true);assert.equal(mapped.status,'in_stock');assert.equal(mapped.lifecycle,'in_stock');assert.equal(mapped.supplierCost,7);
const saved=ctx.builtInDataFromItem(mapped,{name:'Updated product'});
assert.equal(saved.dropship,true);assert.equal(saved.supplierSku,'1-TEST');assert.equal(saved.supplierCost,7);assert.equal(saved.description,'Protect comics');
const refreshed=refreshDropship({...incoming,data:saved},{...incoming,data:{...incoming.data,quantity:0}});
assert.equal(refreshed.quantity,0);assert.equal(refreshed.qty,0);assert.equal(refreshed.name,'Updated product');
assert.equal(ctx.inventoryMatchesStatus(mapped,'dropship'),true);assert.equal(ctx.inventoryMatchesStatus(mapped,'in_stock'),false);
ctx.all=[{id:'owned',status:'in_stock',qty:2,market:20,cost:5}, {...mapped,cost:999,market:10000}];
ctx.renderStats();
assert.equal(elements.s1.textContent,1);assert.match(elements.s1b.textContent,/^2 units/);assert.equal(elements.s2.textContent,'40');assert.equal(elements.s7.textContent,'40');assert.equal(elements.s5.textContent,'10');
assert.equal(ctx.inventoryCostBasis({...mapped,cost:999}),0);
const publicCtx=vm.createContext({merchantShippingWeight,customerProductType,comicDisplayName,storefrontComicDetailFor:()=>null,offerAllowed:()=>false});
for(const name of ['shopSellsFocPresale']) vm.runInContext(fn(worker,name),publicCtx);
for(const name of ['storefrontCleanText','storefrontDescriptionText','storefrontCleanUrl','storefrontCategorySlug','storefrontProductTypeSlug','roundUpToDollar','marketRulePrice','shapeStorefrontItem']) vm.runInContext(fn(worker,name),publicCtx);
const item=publicCtx.shapeStorefrontItem(incoming);
assert.equal(item.supplierSku,'1-TEST');assert.equal(item.vendor,'BCW');
for(const privateField of ['supplierCost','supplierPriceTiers','cost','supplierReviewNotes','notes'])assert.equal(privateField in item,false,privateField+' stays private');
const selection=catalogSelection([item,{...item,id:'draft',onlineListed:false},{...item,id:'other',vendor:'Other'}],new URLSearchParams());
assert.equal(selection.total,1);assert.equal(catalogSelection([item],new URLSearchParams('q=1-TEST')).total,1);
assert.equal(isBcwPublished({...item,inventoryStatus:'archived'}),false);
for(const supplierAvailability of ['backorder','preorder','out_of_stock','unknown','']){
 assert.equal(isBcwPublished({...item,supplierAvailability}),false);
 assert.equal(catalogSelection([{...item,supplierAvailability}],new URLSearchParams()).total,0);
}
assert.equal(isBcwPublished({...item,quantity:0}),false);
const many=Array.from({length:40},(_,n)=>({...item,id:String(n)}));
assert.equal(catalogSelection(many,new URLSearchParams('page=2')).items.length,4);
const html=renderBcwProduct({...item,name:'Bags </script><script>alert(1)</script>'});
const doc=new DOMParser().parseFromString(html,'text/html');
const trustedDoc=new DOMParser().parseFromString(renderBcwProduct(item),'text/html');
assert.equal(doc.querySelectorAll('script').length,trustedDoc.querySelectorAll('script').length,'untrusted title cannot create scripts');
assert.ok([...doc.querySelectorAll('script')].every(s=>!s.textContent.includes('alert(1)</script>')));
const schema=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
assert.equal(schema[0].sku,'1-TEST');assert.equal(schema[0].offers.price,15);assert.equal(schema[0].offers.availability,'https://schema.org/InStock');
assert.match(renderBcwProduct({...item,quantity:0}),/schema.org\/OutOfStock/);
// Supplier data older than a week: page stays up, but request-only (scripts/supplier-freshness.mjs).
{const stale={...item,supplierCheckedAt:'2026-01-01T00:00:00Z'};assert.equal(isBcwPublished(stale),true);assert.match(renderBcwProduct(stale),/schema.org\/OutOfStock/);assert.match(renderBcwProduct(stale),/Available by request/);assert.match(renderBcwProduct(stale),/mp-product-ask-box" class="mp-product-ask" open/);}
assert.match(renderBcwCatalog(selection),new RegExp(productPath(item)));
assert.match(renderBcwCatalog(catalogSelection([],new URLSearchParams())),/noindex,follow/);
assert.match(renderBcwCatalog(catalogSelection([item],new URLSearchParams('q=bags'))),/noindex,follow/);
assert.equal(productPath({...item,name:'Café + bags'}).split('/').pop(),'cafe-bags');
// Exercise the real Worker route, with only its database and edge cache mocked.
const {default:api}=await import('../cloudflare-worker-full.js');
const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
const requests=[];
globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
globalThis.fetch=async input=>{requests.push(String(input));return new Response(JSON.stringify([incoming]),{headers:{'Content-Type':'application/json'}});};
// 'test' stands in for The Mana Pocket: the public storefront is its website (store-features.mjs).
const env={SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'test-only',OWNER_STORE_IDS:'test'},edge={waitUntil:()=>{}};
try{
 const res=await api.fetch(new Request('https://still-resonance-4f87.swarnerauto.workers.dev/bcw'),env,edge);
 assert.equal(res.status,200);assert.match(await res.text(),/BCW bags/);
 assert.match(requests[0],/store_id=eq\./);assert.match(requests[0],/dropship=eq.true/);
 const catalogApi=await api.fetch(new Request('https://still-resonance-4f87.swarnerauto.workers.dev/public/bcw'),env,edge);
 assert.equal(catalogApi.headers.get('Access-Control-Allow-Origin'),'*');
 assert.equal((await catalogApi.json()).items[0].supplierSku,'1-TEST');
 const itemApi=await api.fetch(new Request('https://still-resonance-4f87.swarnerauto.workers.dev/public/bcw?item='+incoming.id),env,edge);
 assert.equal((await itemApi.json()).item.id,incoming.id);
 const redirect=await api.fetch(new Request('https://themanapocket.com/shop?cat=supplies'),env,edge);
 assert.equal(redirect.status,301);assert.equal(redirect.headers.get('Location'),'https://www.themanapocket.com/bcw');
 const detail=await api.fetch(new Request('https://themanapocket.com'+productPath(item)),env,edge);
 assert.equal(detail.status,200);assert.match(await detail.text(),/mp-product-cart-data/);
 globalThis.fetch=async input=>{
  const path=String(input);
  const data=path.includes('store_settings?')?[{receipt_settings:{storefrontEnabled:true}}]:path.includes('inventory_items?')?[incoming,{...incoming,id:'unpriced-placeholder',data:{...incoming.data,priceOverride:0,market:0,marketPrice:0,rawMarketPrice:0,minPrice:0}}]:[{id:'test',name:'Store'}];
  return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
 };
 const shop=await api.fetch(new Request('https://still-resonance-4f87.swarnerauto.workers.dev/public/storefront?store_id=test'),env,edge);
 assert.equal(shop.status,200);const publicItems=(await shop.json()).items;
 assert.ok(publicItems.some(i=>i.id===incoming.id));assert.ok(!publicItems.some(i=>i.id==='unpriced-placeholder'),'unpriced BCW placeholders cannot reappear in the main shop');
 globalThis.fetch=async()=>new Response('failure',{status:503});
 const failed=await api.fetch(new Request('https://still-resonance-4f87.swarnerauto.workers.dev/public/bcw'),env,edge);
 assert.equal(failed.status,503,'database failures cannot look like an empty successful catalog');
}finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
console.log('BCW dashboard round-trip, owned-stock totals, public privacy, catalog pagination, and product SEO tests passed');

{
 let shell;
 const shared=options=>{shell=options;return 'shared-site-shell';};
 assert.equal(renderBcwProduct(item,productPath(item),item.name,{pageShell:shared}),'shared-site-shell');
 assert.equal(shell.canonicalPath,productPath(item));assert.equal(shell.jsonLd[0]['@type'],'Product');
 assert.ok(shell.bodyHtml.includes('mp-product-cart-data'));assert.ok(shell.bodyHtml.includes('mp-product-buybar'));
 assert.ok(!shell.bodyHtml.includes('data-mp-product-view'),'shared shell emits the product-view event once');
 assert.ok(shell.bodyHtml.includes('.bcw-storefront .detail'));assert.ok(shell.bodyHtml.includes('var(--wo-button'));
 assert.ok(!shell.bodyHtml.includes('<header>'),'shared pages use the real site navigation');
 assert.equal(renderBcwCatalog(selection,{pageShell:shared}),'shared-site-shell');
 assert.equal(shell.jsonLd[0]['@type'],'CollectionPage');assert.equal(shell.canonicalPath,'/bcw');
}
