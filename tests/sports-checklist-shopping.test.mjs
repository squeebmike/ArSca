import assert from 'node:assert/strict';
import {footballSets} from '../scripts/topps/football-seed.mjs';
import {footballSections} from '../scripts/topps/football-sections.mjs';
import {sportsChecklistNavigation,sportsChecklistRedirect} from '../scripts/sports-checklist-ui.mjs';
import {sportsListings,sportsListingMatches,sportsListingHtml} from '../scripts/sports-card-marketplace.mjs';
import {handleFootballCatalog} from '../scripts/football-catalog-pages.mjs';
import {baseballChecklistInventoryMatches} from '../scripts/topps/public-checklist-policy.mjs';
import {footballOddsHtml,footballOdds} from '../scripts/football-odds.mjs';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const set=footballSets.find(s=>s.id==='2025-topps-chrome-football'),groups=footballSections[0].sections;
assert.equal(groups.length,40);assert.equal(groups.reduce((n,g)=>n+g.cards.length,0),1975);
const all=groups.flatMap(g=>g.cards);assert.equal(new Set(all.map(c=>c.id)).size,all.length);
const dual=groups.find(g=>g.id==='dual-autographs');assert.equal(dual.cards.length,13);assert.equal(dual.cards.find(c=>c.cardNumber==='DA-AK').subjects.length,2);
assert.ok(!groups.some(g=>g.id==='fanatics-authentics-redemption-cards'),'unnumbered memorabilia redemption subjects are not invented card numbers');
const group=groups.find(g=>g.id==='kaiju'),card=group.cards[0];
const nav=sportsChecklistNavigation(set,groups,esc,{sport:'football',current:group.id});
assert.ok(nav.includes('value="kaiju" selected')&&nav.includes('<optgroup label="Autographs">')&&nav.includes('Pack / box odds'));
assert.ok(nav.includes('/football/checklists/'+set.id+'/sections/kaiju'));
const redirect=sportsChecklistRedirect(new URL('https://example.com/?view=kaiju'),set,groups,'football');assert.equal(redirect.status,303);assert.equal(redirect.headers.get('Location'),'/football/checklists/'+set.id+'/sections/kaiju');
assert.equal(sportsChecklistRedirect(new URL('https://example.com/?view=https://evil.test'),set,groups,'football').status,404);
const listing={itemId:'123',title:'2025 Topps Chrome Football Tom Brady Kaiju KAI-1',imageUrl:'https://i.ebayimg.com/images/card.jpg',affiliateUrl:'https://www.ebay.com/itm/123?campid=5339046175',price:75,currency:'USD'};
assert.ok(sportsListingMatches(listing,card,set,group));
for(const suffix of [' custom',' facsimile',' replica',' proxy'])assert.ok(!sportsListingMatches({...listing,title:listing.title+suffix},card,set,group));
assert.ok(sportsListingMatches({...listing,title:'2025 Topps Chrome Tom Brady Kaiju #KAI-1'},card,set,group),'exact prefixed card identity plus named insert permits seller title without the redundant sport word');
for(const title of ['2025 Topps Chrome Baseball Tom Brady Kaiju KAI-1','2025 Topps Chrome Football Tom Brady KAI-11','2025 Topps Chrome Football Patrick Mahomes KAI-1','2024 Topps Chrome Football Tom Brady KAI-1','2025 Topps Chrome Football Tom Brady KAI-1 LOT','2025 Topps Chrome Tom Brady KAI-1'])assert.ok(!sportsListingMatches({...listing,title},card,set,group),title);
const variation=groups.find(g=>g.id==='base-cards-team-camo-variation'),v=variation.cards[0];
assert.ok(!sportsListingMatches({...listing,title:'2025 Topps Chrome Football '+v.player+' #'+v.cardNumber},v,set,variation));
assert.ok(sportsListingMatches({...listing,title:'2025 Topps Chrome Football '+v.player+' Team Camo #'+v.cardNumber},v,set,variation));
const own={id:'our-kaiju',name:card.player+' #'+card.cardNumber,player:card.player,set:'Football Cards 2025 Topps Chrome',cardNumber:card.cardNumber,categorySlug:'sports-cards',price:60,quantity:1};
assert.ok(baseballChecklistInventoryMatches(own,card,set));assert.ok(!baseballChecklistInventoryMatches({...own,set:'Baseball Cards 2025 Topps Chrome'},card,set));
const mem=new Map(),tasks=[];let searches=0,inventoryLoads=0;
const env={EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async k=>mem.get(k)||null,put:async(k,v)=>mem.set(k,JSON.parse(v))}};
const deps={ctx:{waitUntil:p=>tasks.push(p)},escape:esc,slug:s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-'),shell:p=>p.bodyHtml,available:i=>i.quantity>0,listItems:async()=>{inventoryLoads++;return [own];},searchEbay:async()=>{searches++;return {listings:[listing]};}};
assert.deepEqual(await sportsListings(env,deps.ctx,set,group,deps),[]);await Promise.all(tasks);
assert.equal(searches,0,'HTML and crawler requests must not initiate eBay searches');
await sportsListings(env,deps.ctx,set,group,deps,{wait:true});
const cached=await sportsListings(env,deps.ctx,set,group,deps);assert.equal(cached.length,1);assert.equal(searches,1);assert.ok(sportsListingHtml(cached[0],esc).includes('eBay asking price: $75.00 USD'));
const root='/football/checklists/'+set.id,path=root+'/sections/kaiju';
const request=async path=>handleFootballCatalog(new Request('https://www.themanapocket.com'+path),env,new URL('https://www.themanapocket.com'+path),deps);
const page=await(await request(path)).text();assert.ok(page.includes('/item/our-kaiju/')&&page.includes('eBay asking price: $75.00 USD'));
assert.ok(page.indexOf('/item/our-kaiju/')<page.indexOf('ebay.com/itm/123'));
const loads=inventoryLoads;const lookup=await request(root+'/cards/'+card.id+'?market=1');assert.equal(lookup.status,200);assert.equal((await lookup.json()).listing.itemId,'123');assert.equal(inventoryLoads,loads,'marketplace lookup never queries inventory');
assert.equal((await request(root+'?view=kaiju')).status,303);
const odds=footballOddsHtml(set.id,esc);assert.ok(odds.includes('1:2,559')&&odds.includes('1:4,813')&&odds.includes('6392')&&odds.includes('name="sports-odds-format"'));
assert.equal(footballOdds[set.id].rows.find(r=>r.name==='Kaiju').odds[3],null);
console.log('Mobile section navigation, 1,975 numbered football references, exact card identity, store-first shopping, bounded affiliate lookup and source odds passed');

// Wider discovery must retain exact card/finish identity and auction pricing.
{
 const fs=await import('node:fs'),vm=await import('node:vm');
 const worker=fs.readFileSync(new URL('../cloudflare-worker-full.js',import.meta.url),'utf8').replaceAll('\r\n','\n');
 const fn=name=>{const start=worker.indexOf('function '+name+'(');return worker.slice(start,worker.indexOf('\n}',start)+2);};
 const context={compMoneyValue:v=>Number(v)||0,Date,URLSearchParams,getEbayAppAccessToken:async()=> 'test-token',readApiJson:async r=>({data:await r.json()}),spendPublicEbayBudget:async()=>({ok:true})};
 let requestUrl;
 context.fetch=async url=>{requestUrl=new URL(url);return {ok:true,json:async()=>({itemSummaries:[]})};};
 vm.runInNewContext(fn('normalizeBrowseListing')+'\nasync '+fn('fetchEbayActiveListings')+'\nthis.normalize=normalizeBrowseListing;this.search=fetchEbayActiveListings;',context);
 vm.runInNewContext(fn('normalizeEbayBrowseUsage')+'\n'+fn('ebayBrowseRetryAt')+'\nthis.usage=normalizeEbayBrowseUsage;this.retry=ebayBrowseRetryAt;',context);
 const now=Date.now(),reset=new Date(now+3600000).toISOString();
 const usage=context.usage({rateLimits:[{apiName:'browse',apiContext:'buy',resources:[{name:'buy.browse',rates:[{limit:5000,count:5000,remaining:0,reset,timeWindow:86400}]}]},{apiName:'inventory',apiContext:'sell',resources:[{name:'inventory',rates:[{remaining:0,reset}]}]}]});
 assert.equal(usage.length,1);assert.equal(usage[0].remaining,0);assert.equal(usage[0].count,5000);
 assert.equal(context.retry(usage,null,now).retryAt,new Date(now+3605000).toISOString());assert.equal(context.retry(usage,null,now).exhausted,true);
 assert.equal(context.retry([{resource:'getItems',remaining:0,reset}],null,now).exhausted,false,'an unrelated method quota cannot be treated as the search quota');
 assert.equal(context.retry([],600,now).retryAt,new Date(now+600000).toISOString());
 assert.equal(context.usage({rateLimits:[{apiName:'browse',apiContext:'buy',resources:[{name:'buy.browse',rates:[{}]}]}]})[0].remaining,null,'missing quota is unknown, not zero');
 const auction=context.normalize({itemId:'auction',buyingOptions:['AUCTION'],currentBidPrice:{value:'12.50',currency:'USD'}});
 assert.equal(auction.price,12.5);assert.equal(auction.currency,'USD');assert.equal(auction.priceKind,'currentBid');
 const both=context.normalize({buyingOptions:['AUCTION','FIXED_PRICE'],currentBidPrice:{value:'5',currency:'USD'},price:{value:'30',currency:'USD'}});
 assert.equal(both.price,30);assert.equal(both.priceKind,'buyNow');
 await context.search({},'exact card',{listingType:'AllPurchasable',campaignId:'5339046175'});
 assert.equal(requestUrl.searchParams.get('filter'),'buyingOptions:{FIXED_PRICE|AUCTION}');
 assert.equal((worker.match(/listingType:'AllPurchasable',limit:50,signal/g)||[]).length,2,'both sports catalogs include auctions');
 const {cachedPublicCatalog}=await import('../scripts/public-catalog-cache.mjs');context.cachedPublicCatalog=cachedPublicCatalog;
 vm.runInNewContext('async '+fn('fetchEbayBrowseUsage'),context);
 let analyticsCalls=0;const usageMemory=new Map();
 const usageEnv={LBA_KV:{get:async k=>usageMemory.get(k)||null,put:async(k,v)=>usageMemory.set(k,JSON.parse(v))}};
 context.fetch=async url=>{
  if(String(url).includes('/developer/analytics/')){analyticsCalls++;return {ok:true,json:async()=>({rateLimits:[{apiName:'browse',apiContext:'buy',resources:[{name:'buy.browse',rates:[{limit:5000,count:5000,remaining:0,reset,timeWindow:86400}]}]}]})};}
  return {ok:false,status:429,headers:{get:()=>null},json:async()=>({errors:[{message:'Too many requests'}]})};
 };
 const quota=await context.search(usageEnv,'exact card',{campaignId:'5339046175'});
 assert.equal(quota.rateLimit.exhausted,true);assert.equal(quota.rateLimit.retryAt,new Date(now+3605000).toISOString());
 await context.search(usageEnv,'other card',{campaignId:'5339046175'});assert.equal(analyticsCalls,1,'usage diagnostics share a five-minute cache');
 assert.match(sportsListingHtml({...cached[0],priceKind:'currentBid',price:12.5},esc),/eBay auction bid: \$12.50 USD/);
 const {baseballSets}=await import('../scripts/topps/baseball-seed.mjs');
 const {selectedParallelCard}=await import('../scripts/sports-parallels.mjs');
 const s=baseballSets.find(s=>s.id==='2021-topps-series-1-baseball'),c=s.cards.find(c=>c.cardNumber==='43'),gold=selectedParallelCard(s,c,'gold');
 const g={id:'base',name:'Base Cards',kind:'Base',cards:[c]};
 const valid={...listing,title:'2021 Topps Series 1 Baseball Jo Adell 43 Gold 123/2021',priceKind:'currentBid'};
 assert.ok(sportsListingMatches(valid,gold,s,g),'bare checklist number is accepted with exact release/player/finish');
 for(const title of ['2021 Topps Series 1 Baseball Jo Adell Gold #44 43/2021','2021 Topps Series 1 Baseball Jo Adell Gold #44 /43','2021 Topps Series 1 Baseball Jo Adell Gold #44 PSA 43'])assert.ok(!sportsListingMatches({...valid,title},gold,s,g),title);
 const tatis=selectedParallelCard(s,s.cards.find(c=>c.cardNumber==='1'),'gold');
 assert.ok(!sportsListingMatches({...valid,title:'2021 Topps Series 1 Fernando Tatis Jr Gold 1882/2021 San Diego Padres'},tatis,s,g),'Series 1 is a release label, not card number 1');
 assert.ok(sportsListingMatches({...valid,title:'2021 Topps Series 1 Fernando Tatis Jr 1 Gold 1882/2021 San Diego Padres'},tatis,s,g));
 let calls=0;const queries=[],memory=new Map();
 const e={EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async k=>memory.get(k)||null,put:async(k,v)=>memory.set(k,JSON.parse(v))}};
 const d={searchEbay:async q=>{queries.push(q);return {listings:++calls===1?[{...valid,title:valid.title.replace('Gold','Gold Foil')}]:[valid]};}};
 const result=await sportsListings(e,null,s,g,d,{card:gold,wait:true});
 assert.equal(calls,2);assert.equal(result.length,1);assert.equal(result[0].priceKind,'currentBid');
 assert.notEqual(queries[0],queries[1]);assert.ok(!queries[1].includes('/2021'));
 await sportsListings(e,null,s,g,d,{card:gold,wait:true});assert.equal(calls,2,'cached lookups do not repeat either search');
}

// A numbered-ID retry can recover seller name spelling differences, without
// accepting the wrong year, player, unsigned card, or another card number.
{
 const {baseballSets}=await import('../scripts/topps/baseball-seed.mjs'),{sectionsForSet}=await import('../scripts/baseball-section-pages.mjs');
 const s=baseballSets.find(s=>s.id==='2023-topps-cosmic-chrome-baseball'),g=sectionsForSet(s).find(g=>g.name==='Extraterrestrial Talent Autograph Variation'),c=g.cards.find(c=>c.cardNumber==='ETA-Jr.');
 const valid={...listing,title:'2023 Julio Rodriguez Topps Cosmic Chrome Extraterrestrial Talent ETA-JR AUTO'},queries=[],memory=new Map();
 for(const term of ['AUTO','AUTOS','AUTOGRAPH','AUTOGRAPHS','SIGNED'])assert.ok(sportsListingMatches({...valid,title:valid.title.replace('AUTO',term)},c,s,g),'seller autograph wording '+term);
 for(const term of ['NO AUTO','NON-AUTO','UNSIGNED','NOT SIGNED'])assert.ok(!sportsListingMatches({...valid,title:valid.title.replace('AUTO',term)},c,s,g),'negative autograph claim '+term);
 const e={EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async k=>memory.get(k)||null,put:async(k,v)=>memory.set(k,JSON.parse(v))}};
 const d={searchEbay:async q=>{queries.push(q);return {listings:queries.length===1?[]:[{...valid,title:valid.title.replace('2023','2024')},{...valid,title:valid.title.replace('Julio Rodriguez','Juan Soto')},{...valid,title:valid.title.replace('AUTO','')},{...valid,title:valid.title.replace('ETA-JR','ETA-JS')},valid]};}};
 const found=await sportsListings(e,null,s,g,d,{card:c,wait:true});assert.equal(queries.length,2);assert.match(queries[0],/Julio/);assert.ok(!queries[1].includes('Julio'));assert.match(queries[1],/ETA-Jr$/);assert.equal(found.length,1);assert.equal(found[0].title,valid.title);
 await sportsListings(e,null,s,g,d,{card:c,wait:true});assert.equal(queries.length,2,'fallback result is shared, not repeated per visitor');
 const initialGroup=groups.find(g=>g.cards.some(c=>c.player==='A.J. Brown'&&c.cardNumber==='BA-AB')),initialCard=initialGroup.cards.find(c=>c.cardNumber==='BA-AB');
 for(const name of ['AJ Brown','A.J. Brown','A J Brown'])assert.ok(sportsListingMatches({...listing,title:'2025 Topps Chrome Football '+name+' BA-AB Auto'},initialCard,set,initialGroup),name);
 assert.ok(!sportsListingMatches({...listing,title:'2025 Topps Chrome Football DJ Brown BA-AB Auto'},initialCard,set,initialGroup),'initials cannot be dropped to match only the last name');
}

// Legacy fallback responses remain compatible, but seller photos never replace references.
{
 const {baseballSets}=await import('../scripts/topps/baseball-seed.mjs');
 const {handleBaseballCatalog}=await import('../scripts/baseball-catalog-pages.mjs');
 const s=baseballSets.find(s=>s.id==='2026-topps-series-1-baseball'),c=s.cards[0];
 const g={id:'base',name:'Base',kind:'Base',cards:s.cards};
 const sale={...listing,title:'2026 Topps Series 1 Aaron Judge #1 Yankees',price:4};
 assert.ok(sportsListingMatches(sale,c,s,g));
 for(const suffix of [' Gold /2026',' Rainbow Foil',' Silver',' Golden Mirror Variation',' SP',' Blue Holo Foil',' Independence Day /76'])assert.ok(!sportsListingMatches({...sale,title:sale.title+suffix},c,s,g),suffix);
 let loads=0,searches=0;const memory=new Map([['sports-reference-provider-paused','1']]);
 const e={EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async k=>memory.get(k)||null,put:async(k,v)=>memory.set(k,JSON.parse(v))}};
 const d={escape:esc,slug:s=>s,shell:p=>p.bodyHtml,listItems:async()=>{loads++;return [];},available:()=>true,searchEbay:async()=>{searches++;return {listings:[{...sale,title:sale.title+' Gold /2026'},sale]};}};
 const url=new URL('https://www.themanapocket.com/baseball/checklists/'+s.id+'/cards/'+c.id+'?reference=1');
 const response=await handleBaseballCatalog(new Request(url),e,url,d),data=await response.json();
 assert.equal(data.reference,null);assert.equal(data.listing.title,sale.title);assert.equal(loads,0);assert.equal(searches,1);
 assert.equal(response.headers.get('cache-control'),'no-store');
 // Exercise the actual browser runtime: photo expands versions, affiliate
 // purchase link lives outside the summary so the two clicks stay distinct.
 const {parseHTML}=await import('linkedom'),vm=await import('node:vm');
 const {document}=parseHTML('<html><body><details class="mp-card-parallels"><summary><span data-sports-reference="/card?reference=1"></span></summary></details></body></html>');
 const target=document.querySelector('[data-sports-reference]');let observed;
 class Observer{constructor(fn){observed=fn;}observe(){}unobserve(){}}
 const {sportsLookupScript}=await import('../scripts/sports-card-marketplace.mjs');
 vm.runInNewContext(sportsLookupScript.slice(sportsLookupScript.indexOf('<script>')+8).replace(/<\/script>$/,''),{document,AbortController,setTimeout,clearTimeout,window:{IntersectionObserver:Observer},IntersectionObserver:Observer,fetch:async()=>({ok:true,json:async()=>data})});
 observed([{target,isIntersecting:true}]);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(target.querySelector('img'),null,'a seller image cannot become the primary reference');
 assert.match(target.textContent,/Reference photo unavailable/);
 const referenceOnlyUrl=new URL(url);referenceOnlyUrl.searchParams.set('reference','3');
 const referenceOnly=await handleBaseballCatalog(new Request(referenceOnlyUrl),e,referenceOnlyUrl,d);
 assert.equal((await referenceOnly.json()).reference,null);assert.equal(searches,1,'reference-only lookup never starts an eBay search');
 assert.equal(document.querySelector('summary a'),null,'main card image keeps its expand/collapse action');
 // A provider-wide 429 must pause other cards too, not just this cache key.
 const paused=new Map([['sports-reference-provider-paused','1']]);let rejectedSearches=0;
 const quotaEnv={...e,LBA_KV:{get:async k=>paused.get(k)||null,put:async(k,v)=>paused.set(k,JSON.parse(v))}};
 const quotaDeps={...d,searchEbay:async()=>{rejectedSearches++;return {warning:'eBay Browse API 429: Too many requests',listings:[]};}};
 for(const card of s.cards.slice(0,2)){
  const u=new URL('https://www.themanapocket.com/baseball/checklists/'+s.id+'/cards/'+card.id+'?reference=2');
  const out=await(await handleBaseballCatalog(new Request(u),quotaEnv,u,quotaDeps)).json();assert.equal(out.providerStatus,429);assert.equal(out.marketplaceUnavailable,true);
 }
 assert.equal(rejectedSearches,1,'one rejected card pauses other photo searches for five minutes');
 // Recent seller photos survive a brief provider outage, but ended auctions
 // and listing data older than the 30-hour display window never return.
 const savedKey=[...memory.keys()].find(k=>k.startsWith('public-catalog:sports-checklist-listings-v15:'));
 const saved=memory.get(savedKey),recent={...data.listing,endTime:new Date(Date.now()+3600000).toISOString()};
 memory.set(savedKey,{at:Date.now()-4*3600000,items:[recent,{...recent,itemId:'ended',endTime:new Date(Date.now()-1000).toISOString()}]});
 memory.set('sports-ebay-photo-pause',{until:Date.now()+3600000});
 const retained=await sportsListings(e,null,s,g,d,{card:c,wait:true});assert.equal(retained.length,1);assert.equal(retained[0].itemId,recent.itemId);
 memory.set(savedKey,{...saved,at:Date.now()-31*3600000});
 // 2026-12-20: past the 30-hour window, the last photo and price anyone saw
 // still show (dated "Last seen on eBay") while eBay is paused; ended auctions never do.
 const lastKey=[...memory.keys()].find(k=>k.startsWith('sports-last-seen-v1:sports-checklist-listings-v15:')&&k.endsWith(savedKey.split(':').slice(-2).join(':')));
 assert.ok(lastKey,'a found listing is also kept as last seen');
 const oldAt=Date.now()-5*864e5;memory.set(lastKey,{at:oldAt,items:[{...recent,checkedAt:oldAt},{...recent,itemId:'ended',endTime:new Date(Date.now()-1000).toISOString()}]});
 const lastSeen=await sportsListings(e,null,s,g,d,{card:c,wait:true});assert.equal(lastSeen.length,1);assert.equal(lastSeen[0].checkedAt,oldAt);
 memory.delete(lastKey);
 await assert.rejects(sportsListings(e,null,s,g,d,{card:c,wait:true}),'with nothing ever seen, an outage still reports unavailable');
}

for(const section of groups){
 const r=await handleFootballCatalog(new Request('https://www.themanapocket.com'+root+'/sections/'+section.id),{EBAY_PARTNER_CAMPAIGN_ID:'5339046175'},new URL('https://www.themanapocket.com'+root+'/sections/'+section.id),deps);
 assert.equal(r.status,200);const body=await r.text();
 assert.ok(body.includes('value="'+section.id+'" selected'));
 for(const c of [section.cards[0],section.cards.at(-1)]){
  const u=root+'/cards/'+c.id;const res=await handleFootballCatalog(new Request('https://www.themanapocket.com'+u),{EBAY_PARTNER_CAMPAIGN_ID:'5339046175'},new URL('https://www.themanapocket.com'+u),deps);
  assert.equal(res.status,200);assert.ok((await res.text()).includes(esc(c.cardNumber)));
 }
}

// Holiday's entire printed non-base checklist is native, not a PDF destination.
{
 const {holidayBaseballSections}=await import('../scripts/topps/holiday-baseball-sections.mjs');
 const {holidayOddsRows}=await import('../scripts/topps/holiday-baseball-odds-data.mjs');
 const {baseballSets}=await import('../scripts/topps/baseball-seed.mjs');
 const {handleBaseballCatalog}=await import('../scripts/baseball-catalog-pages.mjs');
 const {sportsMarketplaceNotice,sportsLookupScript}=await import('../scripts/sports-card-marketplace.mjs');
 const holiday=baseballSets.find(s=>s.id==='2026-topps-holiday-baseball'),groups=holidayBaseballSections[0].sections;
 assert.equal(groups.length,11);const cards=groups.flatMap(g=>g.cards);assert.equal(cards.length,440);assert.equal(new Set(cards.map(c=>c.id)).size,440);
 assert.ok(cards.some(c=>c.player==='José Ramírez'));assert.ok(!JSON.stringify(cards).includes('\ufffd'));
 const nav=sportsChecklistNavigation(holiday,groups,esc);
 assert.ok(nav.includes('All non-base cards (440)'));assert.ok(!nav.includes('Autographs (publisher PDF)'));
 assert.equal(sportsChecklistRedirect(new URL('https://example.com/?view=all-non-base'),holiday,groups).headers.get('Location'),'/baseball/checklists/'+holiday.id+'/sections/all-non-base');
 const dep={escape:esc,slug:s=>s,shell:p=>p.bodyHtml,listItems:async()=>[],available:()=>true};
 const get=p=>handleBaseballCatalog(new Request('https://www.themanapocket.com'+p),{},new URL('https://www.themanapocket.com'+p),dep);
 for(const c of cards){const r=await get('/baseball/checklists/'+holiday.id+'/cards/'+c.id);assert.equal(r.status,200,c.id);}
 const page=await(await get('/baseball/checklists/'+holiday.id+'/sections/all-non-base')).text();
 assert.match(page,/440 publisher checklist entries/);assert.match(page,/IntersectionObserver/);assert.match(page,/active<2/);assert.match(page,/data-sports-lookup/);
 assert.match(page,/not independently verified/);assert.match(page,/eBay 1\/1/);
 const chrome=groups.find(g=>g.id==='base-cards-chrome-variation'),c=chrome.cards[0];
 const offer={title:'2026 Topps Holiday Baseball Bobby Witt Jr Chrome HC1'};
 assert.ok(sportsListingMatches(offer,c,holiday,chrome));assert.ok(!sportsListingMatches({title:'2026 Topps Holiday Baseball Bobby Witt Jr H1'},c,holiday,chrome));
 const root=await(await get('/baseball/checklists/'+holiday.id)).text();assert.match(root,/Browse non-base cards/);assert.match(root,/All 440 named non-base entries/);
 assert.equal(holidayOddsRows.length,66);assert.equal(holidayOddsRows.find(r=>r.name==='Base Cards Holiday Lights').odds[1],'4:1');
 let query='';const qenv={EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async()=>null,put:async()=>{}}};
 await sportsListings(qenv,null,holiday,chrome,{searchEbay:async q=>{if(!query)query=q;return {listings:[]};}},{card:c,wait:true});
 assert.match(query,/Bobby Witt Jr/);assert.match(query,/HC1/);assert.ok(!query.includes('Base Cards Chrome Variation'),'printed section headings must not over-constrain seller searches');
 assert.ok(sportsMarketplaceNotice.includes('not authentication'));assert.ok(sportsLookupScript.includes('document.hidden'));
}

// The real browser queue must never launch one request per card simultaneously.
{
 const vm=await import('node:vm');const {sportsLookupScript}=await import('../scripts/sports-card-marketplace.mjs');
 const events={},buttons=Array.from({length:5},(_,i)=>({disabled:false,isConnected:true,dataset:{sportsLookup:'/card/'+i+'?market=1'},parentElement:{querySelector:selector=>selector==='[data-sports-result]'?({replaceChildren(){},textContent:''}):null}}));
 let callback,active=0,maximum=0;const releases=[],calls=[];
 const document={hidden:false,addEventListener:(type,fn)=>events[type]=fn,querySelectorAll:()=>buttons};
 class Observer{constructor(cb){callback=cb;}observe(){}unobserve(){}}
 const fetch=url=>{calls.push(url);active++;maximum=Math.max(maximum,active);return new Promise(resolve=>releases.push(()=>{active--;resolve({ok:true,json:async()=>({listing:null})});}));};
 vm.runInNewContext(sportsLookupScript.slice(sportsLookupScript.indexOf('<script>')+8).replace(/<\/script>$/,''),{document,AbortController,setTimeout,clearTimeout,window:{IntersectionObserver:Observer},IntersectionObserver:Observer,fetch});
 callback(buttons.map(target=>({target,isIntersecting:true})));assert.equal(calls.length,2);
 releases[0]();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,3);
 document.hidden=true;releases[1]();releases[2]();await new Promise(resolve=>setImmediate(resolve));assert.equal(calls.length,3,'hidden pages do not start more lookups');
 document.hidden=false;events.visibilitychange();assert.equal(calls.length,5);releases[3]();releases[4]();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(maximum,2);assert.ok(buttons.every(b=>!b.disabled));
}

// Mobile type collections and subject-aware filters must preserve exact cards.
{
 const {sportsSectionCollections}=await import('../scripts/sports-checklist-ui.mjs');
 const {sportsSectionFilters}=await import('../scripts/sports-section-filters.mjs');
 const collections=sportsSectionCollections(groups),autos=collections.find(g=>g.id==='all-autographs');
 assert.equal(autos.cards.length,groups.filter(g=>/auto/i.test(g.kind)).reduce((n,g)=>n+g.cards.length,0));
 assert.ok(nav.includes('/sections/all-autographs'),'Autos opens all autograph sections');
 const page=await(await request(root+'/sections/all-autographs')).text();
 assert.match(page,/name="player"/);assert.match(page,/name="team"/);assert.match(page,/Next →/);
 assert.match(page,/Dual Autographs/);
 const fixture={cards:[{cardNumber:'DA-1',player:'A / B',subjects:[{name:'A',team:'Team A'},{name:'B',team:'Team B'}]},...Array.from({length:61},(_,i)=>({cardNumber:String(i),player:'A',subjects:[{name:'A',team:'Team A'}]}))]};
 const url=p=>new URL('https://example.com/section'+p);
 assert.equal(sportsSectionFilters(url('?player=A&team=Team+B'),fixture,'/section',esc).cards.length,0,'player and team must belong to the same printed subject');
 const filtered=sportsSectionFilters(url('?player=A&team=Team+A&page=2'),fixture,'/section',esc);
 assert.equal(filtered.cards.length,62);assert.match(filtered.href(1),/player=A&team=Team\+A/);assert.ok(filtered.filtered);
 assert.equal(sportsSectionFilters(url('?page=3'),fixture,'/section',esc),null);
 assert.ok(!sportsSectionFilters(url(''),fixture,'/section',esc).form.includes('id="set-checklist" open'),'filters start compact');
 let numericQuery='';await sportsListings({EBAY_PARTNER_CAMPAIGN_ID:'5339046175',LBA_KV:{get:async()=>null,put:async()=>{}}},null,set,variation,{searchEbay:async q=>{numericQuery=q;return {listings:[]};}},{card:v,wait:true});
 assert.match(numericQuery,/Team Camo/,'numeric IDs need the parallel identity in the marketplace query');
}

// Parallel links require the same printed number and subject identity.
{
 const {relatedParallelLinks}=await import('../scripts/baseball-section-pages.mjs');
 const base=set.cards.find(c=>c.cardNumber==='1');
 const links=relatedParallelLinks(set,base,esc);
 assert.match(links,/Parallels &amp; numbered versions/);
 assert.match(links,/Team Camo/);
 assert.equal(relatedParallelLinks(set,{...base,player:'Unrelated Player',subjects:[{name:'Unrelated Player'}]},esc),'');
 assert.equal(relatedParallelLinks(set,{...base,cardNumber:'NO-SUCH-NUMBER'},esc),'');
 const {manaLoaderStyle}=await import('../scripts/mana-loader.mjs');
 assert.match(manaLoaderStyle,/prefers-reduced-motion/);
}
