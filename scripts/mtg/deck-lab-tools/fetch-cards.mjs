// Downloads card lists from Scryfall into .deck-lab-cards/ (slowly: one request every 600 ms).
//   node scripts/mtg/deck-lab-tools/fetch-cards.mjs standard     -> every Standard-legal card
//   node scripts/mtg/deck-lab-tools/fetch-cards.mjs top1000      -> the 1000 most-played Commander cards (EDHREC order)
// It only writes a file when every page arrived.
import fs from 'node:fs';
import {DATA} from './engine.mjs';
const which=process.argv[2]||'standard';
const q={standard:'legal:standard',top1000:'legal:commander'}[which];if(!q){console.log('use: standard | top1000');process.exit(1);}
const max=which==='top1000'?1000:Infinity,wait=ms=>new Promise(r=>setTimeout(r,ms)),H={headers:{'User-Agent':'DeckLabTest/1.0',Accept:'application/json'}};
let url='https://api.scryfall.com/cards/search?unique=cards'+(which==='top1000'?'&order=edhrec':'')+'&q='+encodeURIComponent(q),all=[],total=0;
while(url&&all.length<max){let r=await fetch(url,H);
 if(r.status===429){console.log('rate limited, waiting 70 s');await wait(70000);r=await fetch(url,H);}
 if(!r.ok){console.log('status',r.status,'- not saving');process.exit(1);}
 const j=await r.json();total=j.total_cards;all.push(...j.data.map(c=>({name:c.name,type_line:c.type_line,mana_cost:c.mana_cost,cmc:c.cmc,power:c.power,toughness:c.toughness,loyalty:c.loyalty,produced_mana:c.produced_mana,oracle_text:c.oracle_text,layout:c.layout,color_identity:c.color_identity,card_faces:c.card_faces?.map(f=>({name:f.name,mana_cost:f.mana_cost,type_line:f.type_line,oracle_text:f.oracle_text,power:f.power,toughness:f.toughness,loyalty:f.loyalty})),keywords:c.keywords,legalities:{standard:c.legalities.standard,commander:c.legalities.commander}})));
 url=j.has_more?j.next_page:null;await wait(600);}
if(max===Infinity&&all.length<total){console.log('incomplete',all.length,'of',total,'- not saving');process.exit(1);}
fs.mkdirSync(DATA,{recursive:true});fs.writeFileSync(new URL(which+'.json',DATA),JSON.stringify(all.slice(0,max)));console.log(which,Math.min(all.length,max),'cards saved');
