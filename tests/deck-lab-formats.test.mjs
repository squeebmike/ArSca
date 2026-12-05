import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {roomView,putRoomDeck,applyRoomAction} from '../scripts/mtg/deck-lab-room-model.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
const E=new Function(deckLabEngineSource+'return Engine;')();
const legal={standard:'legal',commander:'legal'};
const forest={name:'Forest',type_line:'Basic Land — Forest',color_identity:['G'],legalities:legal,deckSection:'main'};
const island={...forest,name:'Island',color_identity:['U'],deckSection:'sideboard'};
const commander={name:'Test Commander',type_line:'Legendary Creature — Elf',mana_cost:'{2}{G}',power:'3',toughness:'3',oracle_text:'',color_identity:['G'],legalities:{commander:'legal',standard:'not_legal'},deckSection:'commander'};
const bear={name:'Test Bear',type_line:'Creature — Bear',oracle_text:'',power:'2',toughness:'2',mana_cost:'{1}{G}',color_identity:['G'],legalities:legal,deckSection:'main'};
const repeats=(c,n)=>Array.from({length:n},()=>structuredClone(c));
const standard=[...repeats(forest,60),...repeats(island,15)];assert.equal(E.validateDeck(standard,'standard').errors.length,0);
const std=E.create([standard,standard],{format:'standard',mode:'manual'});assert.equal(std.players[0].life,20);assert.equal(std.players[0].sideboard.length,15);assert.equal(std.players[0].library.length,53);
assert(E.validateDeck([...repeats(forest,56),...repeats(bear,4),{...bear,deckSection:'sideboard'}],'standard').errors.some(x=>x.includes('5 copies')));assert(E.validateDeck(repeats(forest,59),'standard').errors.some(x=>x.includes('60')));assert(E.validateDeck([...standard,{...island}],'standard').errors.some(x=>x.includes('15')));
assert(E.validateDeck([...repeats(forest,59),{...bear,legalities:{standard:'banned'}}],'standard').errors.some(x=>x.includes('banned')));
const deck=[...repeats(forest,99),commander];assert.equal(E.validateDeck(deck,'commander').errors.length,0);
// 1v1 Commander against the simulated opponent: cast from the command zone with tax, return on death, 21 commander damage, Command Tower.
{const s=E.create([deck,deck],{format:'commander',mode:'bot',random:()=>.4});E.keep(s,0);assert.equal(s.players[1].life,40);
 for(const x of s.players){x.hand=[];x.field=[];}s.phase='main1';s.active=0;s.priority=0;
 const me=s.players[0],cmd=me.commandZone[0],tower={name:'Command Tower',type_line:'Land',mana_cost:'',oracle_text:"{T}: Add one mana of any color in your commander's color identity.",cmdColors:['G']};
 assert.deepEqual(E.manaColors(tower),['G']);assert.deepEqual(E.manaColors({...tower,cmdColors:['W','U']}),['W','U']);assert.deepEqual(me.library[0].cmdColors,['G']);
 for(let i=0;i<7;i++)me.field.push({...E.clone(i?forest:tower),id:'f'+i,owner:0,tapped:false,sick:false,damage:0,boost:0});
 assert.equal(E.costFor(s,0,cmd,null),'{2}{G}');E.cast(s,0,cmd.id,null);assert.equal(me.commandZone.length,0);assert.equal(cmd.commandCasts,1);
 for(let i=0;i<20&&s.stack.length;i++){if(s.priority===0)E.pass(s,0);else E.bot(s);}
 assert(me.field.some(c=>c.id===cmd.id),'the commander resolves onto the battlefield');
 const on=me.field.find(c=>c.id===cmd.id);on.damage=3;E.check(s);assert.equal(me.commandZone[0]?.id,cmd.id,'a commander that dies returns to the command zone');assert(!me.graveyard.some(c=>c.id===cmd.id));
 assert.equal(E.costFor(s,0,me.commandZone[0],null),'{4}{G}','commander tax: {2} more for each earlier cast');
 for(const f of me.field)f.tapped=false;s.phase='main1';s.active=0;s.priority=0;E.cast(s,0,cmd.id,null);assert.equal(cmd.commandCasts,2);
 for(let i=0;i<20&&s.stack.length;i++){if(s.priority===0)E.pass(s,0);else E.bot(s);}
 const c2=me.field.find(c=>c.id===cmd.id);c2.sick=false;s.players[1].commanderDamage={};s.players[1].field=[];
 s.phase='main1';s.active=0;s.priority=0;E.pass(s,0);for(let i=0;i<20&&s.phase!=='attack';i++){if(s.priority===0)E.pass(s,0);else E.bot(s);}
 assert.equal(s.phase,'attack');E.attack(s,0,[cmd.id]);for(let i=0;i<30&&!['main2','end'].includes(s.phase)&&!s.result;i++){if(s.priority===0&&!['block'].includes(s.phase))E.pass(s,0);else E.bot(s);}
 assert.equal(s.players[1].commanderDamage[cmd.id],3,'combat damage from a commander is counted');assert.equal(s.players[1].life,37);
 s.players[1].commanderDamage[cmd.id]=21;E.check(s);assert.deepEqual(s.result,{winner:0,reason:'21 commander damage'});}

const s=E.create([deck,deck],{format:'commander',mode:'manual',random:()=>.4});assert.equal(s.players[0].life,40);assert.equal(s.players[0].library.length,92);assert.equal(s.players[0].commandZone.length,1);assert.equal(s.players[0].hand.some(c=>c.isCommander),false);
const all=state=>state.players.flatMap(p=>['hand','library','field','graveyard','exile','commandZone','sideboard'].flatMap(z=>p[z]||[])).concat(state.stack.map(t=>t.card));assert.equal(all(s).length,200);assert.equal(new Set(all(s).map(c=>c.id)).size,200);
const id=s.players[0].commandZone[0].id;assert.throws(()=>E.manual(s,{player:0,kind:'commander-cast',id}),/opening/);E.mulligan(s,0,()=>.3);assert.equal(s.players[0].commandZone[0].id,id);E.keep(s,0,[s.players[0].hand[0].id]);E.keep(s,1);
E.manual(s,{player:0,kind:'commander-cast',id});assert.equal(s.stack[0].card.commandCasts,1);assert.equal(s.players[0].commandZone.length,0);E.manual(s,{player:0,kind:'commander-resolve',id});assert.equal(s.players[0].field[0].id,id);E.manual(s,{player:0,from:'field',to:'graveyard',id});E.manual(s,{player:0,from:'graveyard',to:'commandZone',id});assert.equal(s.players[0].commandZone[0].commandCasts*2,2);
E.manual(s,{player:0,kind:'commander-cast',id});E.manual(s,{player:0,kind:'commander-counter',id});E.manual(s,{player:0,from:'graveyard',to:'commandZone',id});assert.equal(s.players[0].commandZone[0].commandCasts*2,4);assert.equal(all(s).length,200);
const other=s.players[1].commandZone[0].id;E.manual(s,{player:0,kind:'commander-damage',id:other,value:21});assert.equal(s.players[0].commanderDamage[other],21);assert.equal(s.players[0].life,40,'life changes remain separate for manual replacement/prevention handling');assert.equal(s.result,null,'freeform loss conditions are reviewed by players');assert.throws(()=>E.manual(s,{player:0,kind:'commander-damage',id:'invented',value:21}),/Invalid/);
assert.throws(()=>E.manual(s,{player:0,from:'hand',to:'commandZone',id:s.players[0].hand[0].id}),/designated/);
assert(E.validateDeck([...repeats(forest,98),bear,commander],'commander').errors.length===0);assert(E.validateDeck([...repeats(forest,98),{...bear,color_identity:['R']},commander],'commander').errors.some(x=>x.includes('color identity')));assert(E.validateDeck([...repeats(forest,97),bear,bear,commander],'commander').errors.some(x=>x.includes('2 copies')));
const partner={...commander,name:'Other Commander'};const pair=[...repeats(forest,98),commander,partner];assert(E.validateDeck(pair,'commander').warnings.some(x=>x.includes('pairing')));
const pairState=E.create([pair,pair],{format:'commander',mode:'manual'});E.keep(pairState,0);E.keep(pairState,1);const cmds=pairState.players[1].commandZone;E.manual(pairState,{player:0,kind:'commander-damage',id:cmds[0].id,value:10});E.manual(pairState,{player:0,kind:'commander-damage',id:cmds[1].id,value:11});assert.equal(Math.max(...Object.values(pairState.players[0].commanderDamage)),11,'different commanders do not combine toward 21');
let room={revision:0,mode:'table',format:'commander',expiresAt:Date.now()+1000,players:[{keyHash:'one'},null],state:null};room=putRoomDeck(room,0,deck,'One',0,()=>.4);room.players[1]={keyHash:'two'};room=putRoomDeck(room,1,deck,'Two',room.revision,()=>.4);assert.equal(roomView(room,1).state.players[0].life,40);assert.equal(roomView(room,1).state.commanders.find(c=>c.owner===0).id,room.state.players[1].commandZone[0].id);assert(roomView(room,1).state.players[1].hand.every(c=>c.hidden));room=applyRoomAction(room,0,{type:'keep',args:[0,[]]},room.revision);room=applyRoomAction(room,1,{type:'keep',args:[0,[]]},room.revision);room=applyRoomAction(room,1,{type:'manual',args:[{player:0,kind:'commander-cast',id:room.state.players[1].commandZone[0].id}]},room.revision);assert.equal(roomView(room,1).state.stack[0].controller,0);
{let rr={revision:0,mode:'rules',format:'commander',expiresAt:Date.now()+1000,players:[{keyHash:'one'},{keyHash:'two'}],state:null};rr=putRoomDeck(rr,0,deck,'One',0,()=>.4);rr=putRoomDeck(rr,1,deck,'Two',rr.revision,()=>.4);assert.equal(rr.state.players[0].life,40,'online Commander rooms can be rules-checked');assert.equal(rr.state.players[1].commandZone.length,1);}
const stdRoom={...room,format:'standard',state:std};assert(roomView(stdRoom,0).state.players[1].sideboard.every(c=>c.hidden));assert.equal(roomView(stdRoom,0).state.players[0].sideboard[0].name,'Island');
{const presets=new Function(deckLabClient.slice(deckLabClient.indexOf('const presets='),deckLabClient.indexOf('// Two 100-card Commander decks'))+deckLabClient.slice(deckLabClient.indexOf('presets.tatyova='),deckLabClient.indexOf(';presets.maja='))+';'+deckLabClient.slice(deckLabClient.indexOf('presets.maja='),deckLabClient.indexOf('\n',deckLabClient.indexOf('presets.maja=')))+'return presets;')();
 for(const k of ['tatyova','maja']){const r=E.parse(presets[k]);assert.deepEqual(r.errors,[]);assert.equal(r.entries.reduce((n,e)=>n+e.quantity,0),100,k+' has 100 cards');assert.equal(r.entries.filter(e=>e.section==='commander').length,1);}}
new Function(deckLabClient);assert(deckLabBody().includes('id="dl-format"'));assert(deckLabBody().includes('Commander · 100 cards · 40 life'));
console.log('Formats: Standard size/copies/sideboard/legality, Commander 100/40/color identity/singleton, command-zone conservation/tax/stack/return, per-commander damage, private online zones and seat projection passed');
