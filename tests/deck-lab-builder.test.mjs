import assert from 'node:assert/strict';
import {cardKey,inventoryCardKeys,parseDeckText,deckRowsToText,parseDeckUrl,archidektToDeck,moxfieldToDeck,matchStock,handleDeckLabApi,builderClient,builderHtml} from '../scripts/mtg/deck-lab-builder.mjs';
import {deckLabBody,handleDeckLab} from '../scripts/mtg/deck-lab-page.mjs';

// Store inventory names: treatments in parentheses, Universes Beyond " - " aliases.
assert.deepEqual(inventoryCardKeys('Fated Firepower (Showcase)'), ['fated firepower']);
assert(inventoryCardKeys('The Banyan Tree - The Great Henge (Borderless)').includes('the great henge'));
assert(inventoryCardKeys('Demonic Tutor (J20)').includes('demonic tutor'));
assert.equal(cardKey('Lim-Dûl’s Vault'), "lim dul's vault");

// Text in and out, with sections; set codes stripped; maybeboard skipped.
const rows = parseDeckText('Commander\n1 Atraxa, Praetors\' Voice\n\nDeck\n1 Sol Ring (CMM) 400\n2 Forest\n1 Sol Ring\nSideboard\n1 Negate *F*\nMaybeboard\n1 Ponder');
assert.deepEqual(rows, [
  {name:"Atraxa, Praetors' Voice",qty:1,section:'commander'},{name:'Sol Ring',qty:2,section:'main'},{name:'Forest',qty:2,section:'main'},{name:'Negate',qty:1,section:'sideboard'}]);
assert.equal(deckRowsToText(rows), "Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n2 Sol Ring\n2 Forest\n\nSideboard\n1 Negate");

// Links.
assert.deepEqual(parseDeckUrl('https://archidekt.com/decks/123456/my_deck'), {site:'archidekt',id:'123456'});
assert.deepEqual(parseDeckUrl('https://www.moxfield.com/decks/oEWXWHM5eEGMmopExLWRCA'), {site:'moxfield',id:'oEWXWHM5eEGMmopExLWRCA'});
assert.equal(parseDeckUrl('https://evil.example/decks/1'), null);
assert.equal(parseDeckUrl('javascript:alert(1)'), null);

// Archidekt: Commander/Sideboard categories; Maybeboard and other excluded categories left out.
const arch = archidektToDeck({name:'Arch',deckFormat:3,categories:[{name:'Maybeboard',includedInDeck:false},{name:'Considering',includedInDeck:false},{name:'Sideboard',includedInDeck:false}],cards:[
  {quantity:1,categories:['Commander'],card:{oracleCard:{name:'Atraxa'}}},{quantity:3,categories:['Ramp'],card:{oracleCard:{name:'Cultivate'}}},
  {quantity:1,categories:['Maybeboard'],card:{oracleCard:{name:'Ponder'}}},{quantity:1,categories:['Considering'],card:{oracleCard:{name:'Brainstorm'}}},{quantity:2,categories:['Sideboard'],card:{oracleCard:{name:'Negate'}}}]});
assert.equal(arch.format,'commander');
assert.deepEqual(arch.rows,[{name:'Atraxa',qty:1,section:'commander'},{name:'Cultivate',qty:3,section:'main'},{name:'Negate',qty:2,section:'sideboard'}]);

// Moxfield v3 (boards) and v2 (top-level) shapes.
const mox3 = moxfieldToDeck({name:'Mox',format:'standard',boards:{mainboard:{cards:{a:{quantity:4,card:{name:'Shock'}}}},commanders:{cards:{}},sideboard:{cards:{b:{quantity:2,card:{name:'Negate'}}}},maybeboard:{cards:{c:{quantity:1,card:{name:'Ponder'}}}}}});
assert.deepEqual(mox3,{name:'Mox',format:'standard',rows:[{name:'Shock',qty:4,section:'main'},{name:'Negate',qty:2,section:'sideboard'}]});
assert.deepEqual(moxfieldToDeck({format:'commander',commanders:{x:{quantity:1,card:{name:'Krenko'}}},mainboard:{y:{quantity:1,card:{name:'Sol Ring'}}}}).rows,[{name:'Krenko',qty:1,section:'commander'},{name:'Sol Ring',qty:1,section:'main'}]);

// Stock: only Magic singles that are for sale, cheapest first; sealed product and other games never match.
const items = [
  {id:'a',name:'Sol Ring (Borderless)',category:'Magic: The Gathering',price:5,quantity:2,set:'CMM'},
  {id:'b',name:'Sol Ring',category:'Magic: The Gathering',price:2,quantity:1},
  {id:'c',name:'Sol Ring',category:'Pokemon',price:1,quantity:1},
  {id:'d',name:'Sol Ring',category:'Magic: The Gathering',price:1,quantity:0},
  {id:'e',name:'The Banyan Tree - The Great Henge (Borderless)',category:'Magic: The Gathering',price:30,quantity:1},
  {id:'f',name:'Magic The Hobbit Play Booster Pack',category:'Magic: The Gathering',price:6,quantity:26},
];
const stock = matchStock(['Sol Ring','The Great Henge','Ponder'], items);
assert.deepEqual(stock['Sol Ring'].map(i=>i.id),['b','a']);
assert.equal(stock['Sol Ring'][1].available,2);
assert.equal(stock['The Great Henge'][0].id,'e');
assert.equal(stock.Ponder,undefined);

// API: stock endpoint, import endpoint (mocked fetch), saved decks need a login and are scoped to the user.
const json = r => r.json();
const env = {};
let r = await handleDeckLabApi(new Request('https://x/deck-lab/api/stock',{method:'POST',body:JSON.stringify({names:['Sol Ring']})}),env,{catalog:async()=>items});
assert.deepEqual((await json(r)).stock['Sol Ring'].map(i=>i.id),['b','a']);
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/import?url='+encodeURIComponent('https://archidekt.com/decks/42/x')),env,{fetch:async u=>{assert.equal(u,'https://archidekt.com/api/decks/42/');return new Response(JSON.stringify({name:'Arch',deckFormat:1,cards:[{quantity:4,categories:[],card:{oracleCard:{name:'Shock'}}}]}));}});
let body = await json(r);
assert.equal(body.text,'Deck\n4 Shock');assert.equal(body.format,'standard');
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/import?url='+encodeURIComponent('https://moxfield.com/decks/abcdEFGH')),env,{fetch:async()=>new Response('no',{status:403})});
assert.equal(r.status,502);assert.match((await json(r)).error,/Export/);
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/import?url=https://evil.example/x'),env,{});
assert.equal(r.status,400);

const calls = [];
const deps = {auth:async req=>req.headers.get('Authorization')==='Bearer good'?{user:{id:'11111111-1111-1111-1111-111111111111'}}:{error:true},
  db:async (path,opts={})=>{calls.push([path,opts]);if(opts.method==='POST')return {response:{ok:true},data:[{id:'d1',name:'Burn'}]};return {response:{ok:true},data:[]};}};
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/decks'),env,deps);
assert.equal(r.status,401);
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/decks',{method:'POST',headers:{Authorization:'Bearer good'},body:JSON.stringify({name:'Burn',format:'standard',list:'4 Shock\n4 Lightning Bolt',sourceUrl:'https://evil.example/x'})}),env,deps);
assert.equal(r.status,200);
const saved = JSON.parse(calls.find(c=>c[1].method==='POST')[1].body);
assert.equal(saved.user_id,'11111111-1111-1111-1111-111111111111');assert.equal(saved.card_count,8);assert.equal(saved.source_url,null);assert.equal(saved.list,'Deck\n4 Shock\n4 Lightning Bolt');
assert(calls.every(([p])=>p.startsWith('deck_lab_decks')&&(p.includes('user_id=eq.11111111')||p.startsWith('deck_lab_decks?on_conflict'))));
r = await handleDeckLabApi(new Request('https://x/deck-lab/api/decks?id=../../x',{headers:{Authorization:'Bearer good'}}),env,deps);
assert.equal(r.status,400);
assert.equal(await handleDeckLabApi(new Request('https://x/deck-lab'),env,deps),null);

// Page and browser script.
new Function(builderClient);
const elements=new Map(), handlers={};
const element=id=>{
 if(!elements.has(id))elements.set(id,{value:'',addEventListener:(type,fn)=>{handlers[id+':'+type]=fn;}});
 return elements.get(id);
};
element('dl-format').value='commander';
const requestedPages=[];
new Function('document','localStorage','fetch',builderClient)(
 {getElementById:element,addEventListener:(type,fn)=>{handlers[type]=fn;}},
 {getItem:()=>null},
 async url=>{
  const page=Number(url.searchParams.get('page'));
  requestedPages.push([url.searchParams.get('q'),page]);
  return new Response(JSON.stringify({total_cards:2,has_more:page===1,data:[{name:page===1?'First match':'Later match'}]}));
 }
);
const click=id=>{const button={id,dataset:{},closest:()=>button};return handlers.click({target:button});};
await click('dlb-browse');
assert.equal(element('dlb-next').disabled,false);
await click('dlb-next');
assert.match(element('dlb-results').innerHTML,/Later match/);
assert.equal(element('dlb-next').disabled,true);
await click('dlb-prev');
assert.match(element('dlb-results').innerHTML,/First match/);
element('dl-format').value='standard';
await handlers['dl-format:change']();
assert.deepEqual(requestedPages,[['legal:commander',1],['legal:commander',2],['legal:commander',1],['legal:standard',1]]);
const html = deckLabBody();
assert(html.includes('id="dl-builder"') && html.includes(builderHtml.slice(0,60)));
assert(html.includes('/deck-lab/builder.js'));
const js = handleDeckLab(new Request('https://x/deck-lab/builder.js'),{shell:()=>''});
assert.match(js.headers.get('Content-Type'),/javascript/);
assert((await js.text()).includes('dlb-cart-all'));
console.log('deck-lab-builder ok');
