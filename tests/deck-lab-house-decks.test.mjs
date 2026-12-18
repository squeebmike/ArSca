import assert from 'node:assert/strict';
import fs from 'node:fs';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {houseDecks} from '../scripts/mtg/deck-lab-house-decks.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
const E=new Function(deckLabEngineSource+'return Engine;')();
const BASIC=new Set(['Plains','Island','Swamp','Mountain','Forest','Wastes']);
// Ten Standard and ten Commander house decks, each with a name, flavor line and a legal-sized list.
assert.equal(houseDecks.filter(d=>d.format==='standard').length,10);
assert.equal(houseDecks.filter(d=>d.format==='commander').length,10);
assert.equal(new Set(houseDecks.map(d=>d.id)).size,20);
for(const d of houseDecks){
 assert.ok(d.name&&d.flavor.length>20,d.id+' has a name and flavor');
 const r=E.parse(d.list);assert.deepEqual(r.errors,[],d.id+' parses');
 const main=r.entries.filter(e=>e.section!=='commander'&&e.section!=='sideboard');
 const total=r.entries.reduce((n,e)=>n+e.quantity,0);
 if(d.format==='standard'){
  assert.equal(total,60,d.id+' has 60 cards');
  for(const e of main)if(!BASIC.has(e.name))assert.ok(e.quantity<=4,d.id+': '+e.name+' has at most 4 copies');
 }else{
  assert.equal(total,100,d.id+' has 100 cards');
  const cmd=r.entries.filter(e=>e.section==='commander');assert.equal(cmd.length,1,d.id+' has one commander');
  assert.equal(cmd[0].name,d.commander);
 assert.ok(!d.list.includes(' // '),d.id+' uses front-face names, which the card search matches');
  for(const e of main)if(!BASIC.has(e.name))assert.equal(e.quantity,1,d.id+': '+e.name+' is a singleton');
 }
}
// The picker offers every house deck to both seats, and the client loads them with their flavor.
const body=deckLabBody();
for(const d of houseDecks)assert.equal(body.split('value="house:'+d.id+'"').length-1,2,d.id+' appears in both deck pickers');
assert.ok(deckLabClient.includes('const houseDecks=')&&deckLabClient.includes(houseDecks[0].flavor));
// With the local card snapshot, every card must be automated and legal, and the bot must play each deck cleanly.
const snap='.deck-lab-cards';
if(fs.existsSync(snap+'/standard.json')&&fs.existsSync(snap+'/top1000.json')){
 const cards=new Map();for(const f of ['standard','top1000'])for(const c of JSON.parse(fs.readFileSync(snap+'/'+f+'.json','utf8')))for(const n of [c.name,c.name.split(' // ')[0]])if(!cards.has(n))cards.set(n,c);
 for(const d of houseDecks){
  const deck=[];
  for(const e of E.parse(d.list).entries){const c=cards.get(e.name);assert.ok(c,d.id+': '+e.name+' is in the card snapshot');
   assert.notEqual(E.support(c).kind,'manual',d.id+': '+e.name+' is automated');
   for(let i=0;i<e.quantity;i++)deck.push({...structuredClone(c),deckSection:e.section==='commander'?'commander':'main'});}
  assert.deepEqual(E.validateDeck(deck,d.format).errors,[],d.id+' is legal');
  const s=E.create([deck,deck],{format:d.format,mode:'bot',random:()=>.37});E.keep(s,0);
  for(let i=0;i<6000&&!s.result&&s.turn<=24;i++){
   if(s.pending){const P=s.pending,who=P.controller??0;if(who===1&&E.bot(s))continue;
    if(P.ids||P.choices||P.cards)E.lookDone(s,who,(P.ids||P.choices?.map(c=>c.id)||P.cards.map(c=>c.id)).slice(0,P.min??P.n??1));else E.targetDone(s,who,null);continue;}
   if(s.phase==='opening'){E.keep(s,1);continue;}
   if((s.priority===1||s.active===1&&s.phase==='discard')&&E.bot(s))continue;
   if(s.active===0&&s.phase==='discard'){E.discard(s,0,s.players[0].hand[0].id);continue;}
   if(s.active===0&&s.phase==='attack'){E.attack(s,0,[]);continue;}
   if(s.active===1&&s.phase==='block'){E.block(s,0,{});continue;}
   E.pass(s,s.priority);
  }
  assert.ok(s.players[1].field.some(c=>!E.isLand(c))||s.result,d.id+': the bot casts its spells');
 }
 console.log('house decks: every card automated, legal, and played by the bot');
}
console.log('deck-lab house decks ok');
