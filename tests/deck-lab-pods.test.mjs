import assert from 'node:assert/strict';
import {roomEngine as E,roomView,putRoomDeck,applyRoomAction,ROOM_SEATS} from '../scripts/mtg/deck-lab-room-model.mjs';
const land={name:'Forest',type_line:'Basic Land — Forest',color_identity:['G'],legalities:{commander:'legal'}},cmd={name:'Test Commander',type_line:'Legendary Creature — Elf',color_identity:['G'],legalities:{commander:'legal'},mana_cost:'{G}',power:'1',toughness:'1'};
const deck=()=>[{...cmd,deckSection:'commander'},...Array.from({length:99},()=>({...land,deckSection:'main'}))];
let room={revision:0,mode:'table',format:'commander',players:Array.from({length:4},(_,i)=>({name:'Seat '+i,searching:false})),state:null};
for(let i=0;i<4;i++){room=putRoomDeck(room,i,deck(),'Seat '+i,room.revision,()=>.5);assert.equal(!!room.state,i===3);}
assert.equal(room.state.players.length,4);assert(room.state.players.every(p=>p.life===40&&p.hand.length===7&&p.library.length===92&&p.commandZone.length===1));
for(let seat=0;seat<4;seat++){const v=roomView(room,seat);assert.equal(v.names[0],'Seat '+seat);assert.equal(v.state.players[0].hand[0].name,'Forest');for(let p=1;p<4;p++)assert(v.state.players[p].hand.every(c=>c.hidden&&!c.id));assert(v.state.players.every(p=>p.library.every(c=>c.hidden)));assert.equal(v.state.commanders.find(c=>c.owner===0).id,seat+'-0');}
{
 const test=structuredClone(room),exiled=test.state.players[2].hand.shift();
 test.state.players[2].exile.push({...exiled,mayPlayThrough:{seat:2,ownTurn:1}});
 test.state.players[2].turnsTaken=1;test.state.active=2;
 const projected=roomView(test,2).state;
 assert.equal(projected.players[0].exile[0].mayPlayThrough.seat,0);
 assert.equal(E.exileCastable(projected,projected.players[0].exile[0]),true);
}
room=applyRoomAction(room,2,{type:'mulligan',args:[0]},room.revision);assert.equal(room.state.players[2].mulligans,0);assert.equal(room.state.players[2].mulliganCount,1);
room=applyRoomAction(room,2,{type:'mulligan',args:[0]},room.revision);assert.equal(room.state.players[2].mulligans,1);
for(let i=0;i<4;i++)room=applyRoomAction(room,i,{type:'keep',args:[0,i===2?[room.state.players[2].hand[0].id]:[]]},room.revision);
assert.equal(room.state.phase,'main1');assert.match(room.state.log.at(-1),/starting player also draws/);
assert.throws(()=>applyRoomAction(room,1,{type:'turn'},room.revision),/active player/);
room=applyRoomAction(room,0,{type:'turn'},room.revision);assert.equal(room.state.active,1);room=applyRoomAction(room,1,{type:'turn'},room.revision);assert.equal(room.state.active,2);
room=applyRoomAction(room,2,{type:'manual',args:[{player:0,kind:'commander-cast',id:'2-0'}]},room.revision);assert.equal(roomView(room,2).state.stack[0].controller,0);assert.equal(roomView(room,3).state.stack[0].controller,3);
room=applyRoomAction(room,3,{type:'manual',args:[{player:0,kind:'commander-damage',id:'2-0',value:4}]},room.revision);assert.equal(room.state.players[3].commanderDamage['2-0'],4);assert.equal(room.state.players[3].life,40);
room=applyRoomAction(room,2,{type:'concede'},room.revision);assert.equal(room.state.result,null);assert.equal(room.state.active,3);assert.equal(room.state.stack.length,0);assert.equal(room.state.players[2].field.length,0);assert.throws(()=>applyRoomAction(room,2,{type:'turn'},room.revision),/out of this game/);
room=applyRoomAction(room,3,{type:'turn'},room.revision);assert.equal(room.state.active,0);room=applyRoomAction(room,0,{type:'turn'},room.revision);assert.equal(room.state.active,1);room=applyRoomAction(room,1,{type:'turn'},room.revision);assert.equal(room.state.active,3);
room=applyRoomAction(room,0,{type:'concede'},room.revision);assert.equal(room.state.result,null);room=applyRoomAction(room,1,{type:'concede'},room.revision);assert.equal(room.state.result.winner,3);assert.equal(roomView(room,3).state.result.winner,0);
// Four-player Commander with rules checking: priority goes around the table, attacks name a player, each defender blocks.
{let r={revision:0,mode:'rules',format:'commander',players:Array.from({length:4},(_,i)=>({name:'P'+i,searching:false})),state:null};
 for(let i=0;i<4;i++)r=putRoomDeck(r,i,deck(),'P'+i,r.revision,()=>.5);for(let i=0;i<4;i++)r=applyRoomAction(r,i,{type:'keep',args:[0,[]]},r.revision);
 assert.equal(r.state.phase,'main1');assert.equal(r.state.players[0].hand.length,8,'the starting player draws in multiplayer');
 const act=(seat,type,...args)=>{r=applyRoomAction(r,seat,{type,args:[0,...args]},r.revision);};
 const drive=(stop,max=400)=>{for(let k=0;k<max&&!stop();k++){const s=r.state;if(s.phase==='attack')act(s.active,'attack',[]);else if(s.phase==='block')act(s.blockQueue[0],'block',{});else if(s.phase==='discard')act(s.active,'discard',s.players[s.active].hand[0].id);else act(s.priority,'pass');}assert(stop(),'drive reached its goal');};
 act(0,'land',r.state.players[0].hand.find(c=>c.name==='Forest').id);act(0,'cast','0-0',null);assert.equal(r.state.priority,0);
 act(0,'pass');assert.equal(r.state.priority,1,'priority passes to the next seat');assert.throws(()=>act(0,'pass'),/priority|current choice/);act(1,'pass');act(2,'pass');assert.equal(r.state.stack.length,1);act(3,'pass');assert.equal(r.state.stack.length,0);assert(r.state.players[0].field.some(c=>c.id==='0-0'));
 drive(()=>r.state.active===1);assert.match(roomView(r,3).state.log.join(' '),/Turn 2: P1 untaps.*/,'seat names in the log');drive(()=>r.state.active===0&&r.state.phase==='attack');
 assert.equal(roomView(r,2).state.players[2].field.length,2,'seat 2 sees seat 0 two seats away');
 act(0,'attack',['0-0'],{'0-0':'player2'});assert.equal(r.state.defOf['0-0'],2);drive(()=>r.state.phase==='block');assert.deepEqual(r.state.blockQueue,[2],'only the attacked player blocks');assert.equal(roomView(r,2).state.blockQueue[0],0);
 assert.throws(()=>act(1,'block',{}),/block step/);act(2,'block',{});drive(()=>r.state.phase==='end-combat'||r.state.phase==='main2');
 assert.equal(r.state.players[2].life,39);assert.equal(r.state.players[2].commanderDamage['0-0'],1);assert.equal(r.state.players[1].life,40);
 r.state.players[3].life=0;drive(()=>r.state.players[3].eliminated);assert(r.state.players[3].eliminated,'a player at zero life leaves the game');assert.equal(r.state.result,null);
 drive(()=>r.state.active===2);assert.equal(r.state.turn,7,'turn order skips the eliminated seat');
 // Seat 1 attacks "player1" from its own view: that is seat 2.
 drive(()=>r.state.active===1&&r.state.phase==='attack');r.state.players[1].field.push({...r.state.players[1].library.pop(),name:'Bear',type_line:'Creature — Bear',power:'2',toughness:'2',sick:false,tapped:false,damage:0,boost:0,id:'bear'});act(1,'attack',['bear'],{bear:'player3'});assert.equal(r.state.defOf.bear,0,'targets are relative to the seat: three seats after seat 1 is seat 0');
}
// Myriad copies can attack a planeswalker or be declined, then expire at end of combat.
{
 let r={revision:0,mode:'rules',format:'commander',players:Array.from({length:4},(_,i)=>({name:'Player '+i})),
  state:E.create(Array.from({length:4},deck),{mode:'manual',format:'commander',random:()=>.5})};
 r.state.phase='attack';r.state.active=r.state.priority=1;
 r.state.players[1].field=[{id:'myriad-source',owner:1,name:'Warchief Giant',type_line:'Creature — Giant Warrior',
  mana_cost:'{3}{R}{R}',power:'3',toughness:'3',oracle_text:'Myriad',entrySerial:1,tapped:false,sick:false}];
 r.state.players[0].field=[{id:'walker',owner:0,name:'Myriad walker',type_line:'Legendary Planeswalker — Test',
  mana_cost:'{2}{U}',loyalty:'5',counters:{loyalty:5},oracle_text:'+1: Draw a card.'}];
 const act=(seat,type,...args)=>{r=applyRoomAction(r,seat,{type,args:[0,...args]},r.revision);};
 const pass=()=>{for(let i=0;i<4;i++)act(r.state.priority,'pass');};
 act(1,'attack',['myriad-source'],{'myriad-source':'player1'});pass();
 assert.equal(roomView(r,0).state.pending.choices,undefined);
 assert.equal(roomView(r,1).state.pending.choices[0].text,'Attack Player 0');
 assert.throws(()=>act(0,'lookDone',['walker']),/Nothing to look at/);
 act(1,'lookDone',['walker']);act(1,'lookDone',['decline']);
 const copy=r.state.players[1].field.find(c=>c.token);assert.ok(copy.tapped);
 assert.equal(r.state.defOf[copy.id],0);assert.equal(r.state.attackAt[copy.id],'walker');
 pass();assert.deepEqual(r.state.blockQueue,[2,0]);
 act(2,'block',{});act(0,'block',{});pass();
 assert.equal(r.state.players[0].field[0].counters.loyalty,2);
 assert.equal(r.state.players[2].life,37);assert.equal(r.state.players[3].life,40);
 assert.equal(r.state.phase,'end-combat');assert.equal(r.state.stack.length,1);pass();
 assert.ok(r.state.players[1].field.every(c=>!c.token));assert.equal(r.state.players[1].exile.length,0);
}
// Room projection reveals only the public top card, independently of a private peek.
{
 const r={revision:0,mode:'rules',format:'commander',players:Array.from({length:4},(_,i)=>({name:'Player '+i})),
  state:E.create(Array.from({length:4},deck),{mode:'manual',format:'commander',random:()=>.5})};
 const reveal={name:'Future Sight',type_line:'Enchantment',oracle_text:'Play with the top card of your library revealed.'};
 r.state.players[1].field.push(reveal);
 r.state.players[2].field.push({...reveal,name:'Private peek',oracle_text:'You may look at the top card of your library any time.'});
 const guest=roomView(r,3).state,publicLibrary=guest.players[2].library;
 assert.equal(publicLibrary[0].id,r.state.players[1].library[0].id);
 assert.ok(publicLibrary.slice(1).every(c=>c.hidden));assert.ok(guest.players[3].library.every(c=>c.hidden));
 assert.equal(roomView(r,2).state.players[0].library[0].id,r.state.players[2].library[0].id);
 r.state.players[1].field.pop();assert.ok(roomView(r,3).state.players[2].library.every(c=>c.hidden));
}
console.log('Four-player Commander: four decks/40 life, private seats, cyclic projection, free first mulligan, turn rotation, per-source damage, elimination and last-player result passed');

// Bigger pods (2026-12-16: "What if we have 4 5 6 8 player games?"): rooms seat 3, 4, 5, 6 or 8 for Commander.
assert.deepEqual(ROOM_SEATS,[2,3,4,5,6,8]);
assert.throws(()=>E.create(Array.from({length:9},deck),{format:'commander'}),/three to eight/);
assert.throws(()=>E.create(Array.from({length:5},deck),{format:'standard'}),/three to eight/);
for(const n of [3,5,6,8]){
 let r={revision:0,mode:'table',format:'commander',players:Array.from({length:n},(_,i)=>({name:'S'+i,searching:false})),state:null};
 for(let i=0;i<n;i++)r=putRoomDeck(r,i,deck(),'S'+i,r.revision,()=>.5);
 assert.equal(r.state.players.length,n);
 for(let i=0;i<n;i++)r=applyRoomAction(r,i,{type:'keep',args:[0,[]]},r.revision);
 assert.equal(r.state.phase,'main1');
 const v=roomView(r,n-1);assert.equal(v.names[0],'S'+(n-1));assert.equal(v.names[1],'S0');assert.equal(v.state.players.length,n);
 for(let t=0;t<n;t++){assert.equal(r.state.active,t);r=applyRoomAction(r,t,{type:'turn'},r.revision);}
 assert.equal(r.state.active,0);
 assert(JSON.stringify(r).length<1500000,'room stays well under the storage row limit');
}
console.log('Pods of 3, 5, 6 and 8 seats: decks, private views, and turn rotation passed');
