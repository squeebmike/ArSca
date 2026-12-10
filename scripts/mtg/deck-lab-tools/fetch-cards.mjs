// Download a Scryfall Oracle snapshot and keep only the fields used by the coverage tools.
import fs from 'node:fs';
import {createInterface} from 'node:readline';
import {Readable} from 'node:stream';
import {createGunzip} from 'node:zlib';
import {DATA} from './engine.mjs';

const which=process.argv[2]||'all';
const supported=['all','standard','commander','top1000'];
if(!supported.includes(which))throw Error('Use one of: '+supported.join(', '));
const headers={'User-Agent':'TheManaPocket/1.0 (Deck Lab coverage audit)',Accept:'application/json'};

async function getJson(url){
 const r=await fetch(url,{headers,signal:AbortSignal.timeout(180000)});
 if(!r.ok)throw Error('Scryfall HTTP '+r.status+' for '+new URL(url).hostname);
 return r.json();
}

const bulk=await getJson('https://api.scryfall.com/bulk-data/oracle-cards');
const download=new URL(bulk.jsonl_download_uri||bulk.download_uri);
if(download.protocol!=='https:'||download.hostname!=='data.scryfall.io')throw Error('Unexpected Oracle data host');
const cards=bulk.jsonl_download_uri?await readJsonLines(download):await getJson(download);
if(!Array.isArray(cards)||!cards.length||cards.some(c=>!c.name||!c.legalities))throw Error('Incomplete Oracle data');

async function readJsonLines(url){
 const r=await fetch(url,{headers:{...headers,Accept:'*/*'},signal:AbortSignal.timeout(180000)});
 if(!r.ok)throw Error('Scryfall HTTP '+r.status+' for '+url.hostname);
 const stream=Readable.fromWeb(r.body);
 const input=url.pathname.endsWith('.gz')&&!r.headers.get('content-encoding')?stream.pipe(createGunzip()):stream;
 const records=[];
 for await(const line of createInterface({input,crlfDelay:Infinity}))if(line.trim())records.push(JSON.parse(line));
 return records;
}

const format=which==='top1000'?'commander':which;
const formats=which==='all'?['standard','commander']:[format];
const fields=['name','type_line','mana_cost','cmc','power','toughness','loyalty','produced_mana','oracle_text','layout','color_identity','keywords'];
const faceFields=['name','mana_cost','type_line','oracle_text','power','toughness','loyalty'];
const select=(card,keys)=>Object.fromEntries(keys.filter(k=>card[k]!==undefined).map(k=>[k,card[k]]));
fs.mkdirSync(DATA,{recursive:true});
for(const name of formats){
 let legal=cards.filter(card=>card.legalities[name]==='legal');
 if(which==='top1000')legal=legal.sort((a,b)=>(a.edhrec_rank??Infinity)-(b.edhrec_rank??Infinity)).slice(0,1000);
 if(!legal.length)throw Error('Scryfall returned no '+name+'-legal cards');
 const data=legal.map(card=>({...select(card,fields),card_faces:card.card_faces?.map(f=>select(f,faceFields)),
  legalities:{standard:card.legalities.standard,commander:card.legalities.commander}}));
 const file=new URL((which==='top1000'?which:name)+'.json',DATA),tmp=new URL(file.href+'.tmp');
 fs.writeFileSync(tmp,JSON.stringify(data));
 fs.renameSync(tmp,file);
 console.log(name,data.length,'cards saved from snapshot',bulk.updated_at);
}
