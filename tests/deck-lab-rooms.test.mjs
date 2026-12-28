import assert from 'node:assert/strict';
import fs from 'node:fs';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {createDeckLabServerEngine} from '../scripts/mtg/deck-lab-server-engine.mjs';
import {roomView,putRoomDeck,applyRoomAction,verifiedRoomDeck,boundedJson} from '../scripts/mtg/deck-lab-room-model.mjs';
import {deckLabClient,deckLabBody} from '../scripts/mtg/deck-lab-page.mjs';
const body=deckLabEngineSource.slice('const Engine=(()=>{'.length,-')();'.length-1);
assert.equal(createDeckLabServerEngine.toString().split('{').slice(1).join('{').slice(0,-1),body,'browser and server execute the same checked-in rules');
const forest={name:'Forest',type_line:'Basic Land — Forest',oracle_text:'',mana_cost:'',id:'11111111-1111-4111-8111-111111111111'},bear={name:'Grizzly Bears',type_line:'Creature — Bear',power:'2',toughness:'2',oracle_text:'',mana_cost:'{1}{G}',cmc:2,id:'22222222-2222-4222-8222-222222222222'};
const cards=[...Array.from({length:24},()=>forest),...Array.from({length:36},()=>bear)];
let r={revision:0,mode:'rules',expiresAt:Date.now()+10000,players:[{keyHash:'host'},null],state:null,inviteHash:'invite'};
r=putRoomDeck(r,0,cards,'Host',0,()=>.5);r.players[1]={keyHash:'guest'};r=putRoomDeck(r,1,cards,'Guest',r.revision,()=>.5);
for(const seat of [0,1]){const v=roomView(r,seat),str=JSON.stringify(v);assert(!str.includes('keyHash'));assert(!str.includes('inviteHash'));assert.equal(v.state.players[0].hand.length,7);assert(v.state.players[0].hand.every(c=>c.name));assert(v.state.players[1].hand.every(c=>Object.keys(c).join()==='hidden'));assert(v.state.players.every(p=>p.library.every(c=>Object.keys(c).join()==='hidden')));assert.equal(v.state.active,seat===0?0:1);}
const rev=r.revision;r=applyRoomAction(r,0,{type:'keep',args:[1,[]]},rev);assert.equal(r.state.players[0].kept,true,'actor index from the client cannot steal the other seat');assert.equal(r.state.players[1].kept,false);assert.throws(()=>applyRoomAction(r,1,{type:'keep',args:[0,[]]},rev),/changed/);r=applyRoomAction(r,1,{type:'keep',args:[0,[]]},r.revision);assert.equal(r.state.phase,'main1');
assert.throws(()=>applyRoomAction(r,1,{type:'land',args:[0,r.state.players[1].hand.find(c=>c.name==='Forest')?.id]},r.revision),/legal/);
assert.throws(()=>applyRoomAction(r,0,{type:'manual',args:[{player:0,kind:'life',value:50}]},r.revision),/not supported/);assert.throws(()=>applyRoomAction(r,0,{type:'byHandDone',args:[0]},r.revision),/not supported/);
const f=r.state.players[0].hand.find(c=>c.name==='Forest');r=applyRoomAction(r,0,{type:'land',args:[0,f.id]},r.revision);assert.equal(roomView(r,1).state.players[1].field[0].name,'Forest');assert.equal(roomView(r,1).state.players[1].hand.length,6);
// Only the prompted seat can see and answer a private opening choice.
{
 const setup=structuredClone(r),s=setup.state;
 s.phase='opening';s.players.forEach(p=>{p.kept=false;});
 const axe={id:'host-axe',owner:0,name:'Leyline Axe',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:'If this card is in your opening hand, you may begin the game with it on the battlefield.\nEquipped creature gets +1/+1 and has double strike and trample.\nEquip {3}'};
 s.players[0].hand.push(axe);
 s.players[1].hand.push({...axe,id:'guest-axe',owner:1});
 const action=(room,seat,type,ids)=>applyRoomAction(room,seat,{type,args:[1-seat,ids]},room.revision);
 const guestKept=action(setup,1,'keep',[]);
 assert.equal(guestKept.state.pending,undefined);
 const bothKept=action(guestKept,0,'keep',[]);
 assert.equal(bothKept.state.phase,'opening');
 assert.deepEqual(roomView(bothKept,0).state.pending.ids,['host-axe']);
 assert.deepEqual(roomView(bothKept,1).state.pending.ids,[]);
 assert.throws(()=>action(bothKept,1,'lookDone',['host-axe']),/Nothing to look at/);
 const hostChose=action(bothKept,0,'lookDone',['host-axe']);
 assert.equal(roomView(hostChose,1).state.players[1].field.at(-1).name,'Leyline Axe');
 assert.deepEqual(roomView(hostChose,1).state.pending.ids,['guest-axe']);
 const started=action(hostChose,1,'lookDone',[]);
 assert.equal(started.state.phase,'main1');
 assert.ok(started.state.players[1].hand.some(c=>c.id==='guest-axe'));
 let freeform=action({...setup,mode:'table'},1,'keep',[]);
 freeform=action(freeform,0,'keep',[]);
 assert.equal(freeform.state.phase,'main1');
 assert.equal(freeform.state.pending,undefined);
}
const withForetell=structuredClone(r);
withForetell.state.players[0].exile.push({id:'secret',name:'Hidden foretold spell',foretoldTurn:1});
assert.equal(roomView(withForetell,0).state.players[0].exile[0].name,'Hidden foretold spell');
assert.deepEqual(roomView(withForetell,1).state.players[1].exile[0],{foretoldTurn:1});
// Only the authorized caster can see a face-down card in another seat's exile.
{
 const setup=structuredClone(r);
 const secret={...bear,id:'hidden-loot',name:'Private stolen card',owner:0,
  exilePermission:{seat:1,duration:'indefinite',hidden:true}};
 setup.state.players[0].exile.push(secret);
 assert.deepEqual(roomView(setup,0).state.players[0].exile.at(-1),{id:secret.id,hiddenExile:true});
 const caster=roomView(setup,1).state.players[1].exile.at(-1);
 assert.equal(caster.name,secret.name);assert.equal(caster.exilePermission.seat,0);
}

// Ninjutsu uses the authenticated seat and reveals the card through the public ability only.
{
 const ninja={...bear,id:'guest-ninja',name:'Ninja of the Deep Hours',oracle_text:'Ninjutsu {U}',keywords:['Ninjutsu'],owner:1};
 const attacker={...bear,id:'guest-attacker',owner:1,tapped:true};
 const setup=structuredClone(r),state=setup.state;
 state.active=state.priority=1;state.phase='block-priority';state.attackers=[attacker.id];state.defOf={[attacker.id]:0};
 state.players[1].field=[attacker,{...forest,id:'guest-island',name:'Island',type_line:'Basic Land — Island'}];
 state.players[1].hand=[ninja];
 assert.throws(()=>applyRoomAction(setup,0,{type:'ninjutsu',args:[1,ninja.id,attacker.id]},setup.revision),/unblocked attacker/);
 let playing=applyRoomAction(setup,1,{type:'ninjutsu',args:[0,ninja.id,attacker.id]},setup.revision);
 assert.ok(roomView(playing,0).state.stack[0].card.name.includes(ninja.name));
 assert.ok(roomView(playing,0).state.players[1].hand.every(c=>c.hidden));
 playing=applyRoomAction(playing,1,{type:'pass',args:[0]},playing.revision);
 playing=applyRoomAction(playing,0,{type:'pass',args:[0]},playing.revision);
 const view=roomView(playing,0).state;
 assert.equal(view.players[1].field.find(c=>c.id===ninja.id).tapped,true);
 assert.equal(view.defOf[ninja.id],0);
}
// Opponent views conceal card identity on the stack and battlefield until it is turned face up.
{
 const hidden={...bear,id:'morph-card',name:'Secret Morph Test',oracle_text:'Morph {G}',keywords:['Morph'],
  image_uris:{normal:'https://cards.scryfall.io/private-morph.png'},owner:0};
 const setup=structuredClone(r);setup.state.players[0].hand=[hidden];
 setup.state.players[0].field=Array.from({length:4},(_,i)=>({...forest,id:'morph-mana-'+i}));
 let playing=applyRoomAction(setup,0,{type:'cast',args:[0,hidden.id,null,null,{faceDown:true}]},setup.revision);
 const guestStack=roomView(playing,1).state;
 assert.equal(guestStack.stack[0].card.name,'Face-down creature');
 assert.doesNotMatch(JSON.stringify(guestStack),/Secret Morph Test|private-morph/);
 assert.equal(roomView(playing,0).state.stack[0].card.hiddenFace.name,hidden.name);
 playing=applyRoomAction(playing,0,{type:'pass',args:[0]},playing.revision);
 playing=applyRoomAction(playing,1,{type:'pass',args:[0]},playing.revision);
 const guestField=roomView(playing,1).state;
 assert.doesNotMatch(JSON.stringify(guestField),/Secret Morph Test|private-morph/);
 assert.throws(()=>applyRoomAction(playing,1,{type:'turnFaceUp',args:[0,hidden.id]},playing.revision),/cannot/);
 playing=applyRoomAction(playing,0,{type:'turnFaceUp',args:[0,hidden.id]},playing.revision);
 assert.equal(roomView(playing,1).state.players[1].field.find(c=>c.id===hidden.id).name,hidden.name);
}
// A spell that looks at a hand shows it only to the spell's controller.
{
 const setup=structuredClone(r),state=setup.state;
 const probe={id:'probe-test',name:'Gitaxian Probe',type_line:'Sorcery',mana_cost:'{U/P}',oracle_text:"Look at target player's hand. Draw a card.",owner:0};
 const secret={...bear,id:'probe-secret',name:'Only the viewer sees this card',owner:1};
 state.players[0].hand=[probe];state.players[1].hand=[secret];
 let playing=applyRoomAction(setup,0,{type:'cast',args:[0,probe.id,'player1']},setup.revision);
 assert.equal(playing.state.players[0].life,18);
 playing=applyRoomAction(playing,0,{type:'pass',args:[0]},playing.revision);
 playing=applyRoomAction(playing,1,{type:'pass',args:[0]},playing.revision);
 assert.equal(roomView(playing,0).state.pending.revealed[0].name,secret.name);
 assert.equal(roomView(playing,1).state.pending.revealed,undefined);
 playing=applyRoomAction(playing,0,{type:'lookDone',args:[0,[]]},playing.revision);
 assert.equal(playing.state.players[0].hand.length,1);
 assert.doesNotMatch(roomView(playing,1).state.log.join(' '),/Only the viewer/);
}
const free={...structuredClone(r),mode:'table'};assert.throws(()=>applyRoomAction(free,1,{type:'manual',args:[{player:1,kind:'draw'}]},free.revision),/own cards/);
const moved=applyRoomAction(free,0,{type:'manual',args:[{player:0,from:'field',to:'graveyard',id:f.id}]},free.revision);assert.equal(roomView(moved,1).state.players[1].graveyard[0].name,'Forest');
const searching=applyRoomAction(moved,1,{type:'search'},moved.revision);assert(roomView(searching,1).state.players[0].library.every(c=>c.name));assert(roomView(searching,0).state.players[1].library.every(c=>c.hidden));const shuffled=applyRoomAction(searching,1,{type:'shuffle'},searching.revision);assert(roomView(shuffled,1).state.players[0].library.every(c=>c.hidden));assert.throws(()=>applyRoomAction(r,0,{type:'search'},r.revision),/not supported/);
const lost=applyRoomAction(r,0,{type:'concede'},r.revision);assert.equal(roomView(lost,1).state.result.winner,0);assert.throws(()=>applyRoomAction(lost,1,{type:'pass',args:[0]},lost.revision),/ended/);
// Rules rooms play like Arena: a deck with cards the engine can't run is refused, and nothing is applied by hand.
{
 const odd={name:'Odd Sorcery',type_line:'Sorcery',oracle_text:'Each player does a strange dance no engine understands.',mana_cost:'{G}',cmc:1,id:'33333333-3333-4333-8333-333333333333'};
 const deck=[...Array.from({length:24},()=>forest),...Array.from({length:36},()=>odd)];
 let q={revision:0,mode:'rules',expiresAt:Date.now()+10000,players:[{keyHash:'host'},null],state:null,inviteHash:'invite'};
 assert.throws(()=>putRoomDeck(q,0,deck,'Host',0,()=>.5),/Not playable in rules games yet: Odd Sorcery/);
 // A room started before this rule (the deck got in) still can't cast the card or resolve anything by hand.
 const ok=[...Array.from({length:60},()=>forest)];
 q=putRoomDeck(q,0,ok,'Host',0,()=>.5);q.players[1]={keyHash:'guest'};q=putRoomDeck(q,1,ok,'Guest',q.revision,()=>.5);
 q=applyRoomAction(q,0,{type:'keep',args:[0,[]]},q.revision);assert.equal(q.state.rulesOnly,true,'rules rooms run in strict mode');q=applyRoomAction(q,1,{type:'keep',args:[0,[]]},q.revision);
 const me=q.state.players[0];me.hand.push({...odd,id:'odd-1',owner:0});const land=me.hand.find(c=>c.name==='Forest');
 q=applyRoomAction(q,0,{type:'land',args:[0,land.id]},q.revision);
 assert.throws(()=>applyRoomAction(q,0,{type:'cast',args:[0,'odd-1',null]},q.revision),/isn’t playable in rules games/);
 assert.throws(()=>applyRoomAction(q,0,{type:'manual',args:[{player:0,kind:'search'}]},q.revision),/not supported/);
}
// Sandbox rooms still keep turn order and one land a turn.
{
 const free={...structuredClone(r),mode:'table'},fs=free.state;fs.active=0;fs.players[1].hand.push({...bear,id:'guest-bear',owner:1},{...forest,id:'guest-forest',owner:1});fs.players[0].hand.push({...forest,id:'host-f1',owner:0},{...forest,id:'host-f2',owner:0});fs.players.forEach(p=>{p.landPlayed=false;});
 assert.throws(()=>applyRoomAction(free,1,{type:'manual',args:[{player:0,from:'hand',to:'field',id:'guest-bear'}]},free.revision),/not your turn/);
 assert.throws(()=>applyRoomAction(free,1,{type:'manual',args:[{player:0,from:'hand',to:'field',id:'guest-forest'}]},free.revision),/not your turn/);
 const one=applyRoomAction(free,0,{type:'manual',args:[{player:0,from:'hand',to:'field',id:'host-f1'}]},free.revision);
 assert.throws(()=>applyRoomAction(one,0,{type:'manual',args:[{player:0,from:'hand',to:'field',id:'host-f2'}]},one.revision),/already played a land/);
}
let calls=0;const verified=await verifiedRoomDeck([{id:forest.id,quantity:24},{id:bear.id,quantity:36}],async(url,init)=>{calls++;assert.equal(url,'https://api.scryfall.com/cards/collection');assert.deepEqual(JSON.parse(init.body).identifiers,[{id:forest.id},{id:bear.id}]);return Response.json({data:[{...forest,set:'lea',collector_number:'295',image_uris:{normal:'https://evil.test/forest.jpg'}},{...bear,set:'lea',collector_number:'199'}]});});assert.equal(calls,1);assert.equal(verified.length,60);assert.equal(verified[0].image_uris.normal,'');
await assert.rejects(()=>verifiedRoomDeck([{id:'bad',quantity:60}]),/identifier/);await assert.rejects(()=>boundedJson(new Response('x'.repeat(300)),100),/large/);
// Ending a room: only the host, for everyone; the room closes within two minutes and takes no more decks or moves.
{let e={revision:0,mode:'rules',expiresAt:Date.now()+3600000,players:[{keyHash:'host'},null],state:null,inviteHash:'invite'};
e=putRoomDeck(e,0,cards,'Host',0,()=>.5);e.players[1]={keyHash:'guest'};e=putRoomDeck(e,1,cards,'Guest',e.revision,()=>.5);
assert.throws(()=>applyRoomAction(e,1,{type:'end',args:[]},e.revision),/Only the player who made the room/);
const ended=applyRoomAction(e,0,{type:'end',args:[]},e.revision);assert.equal(ended.ended,true);assert(ended.expiresAt<=Date.now()+120000);
assert.equal(ended.state.result.ended,true);assert.equal(ended.state.result.winner,null);assert(/ended the game/.test(ended.state.result.reason));
assert.equal(roomView(ended,1).ended,true);assert.equal(roomView(ended,1).state.result.reason,'Host ended the game');
assert.throws(()=>applyRoomAction(ended,1,{type:'concede',args:[]},ended.revision),/ended/);
let lobby={revision:0,mode:'rules',expiresAt:Date.now()+3600000,players:[{keyHash:'host'},null],state:null,inviteHash:'invite'};
lobby=applyRoomAction(lobby,0,{type:'end',args:[]},0);assert.equal(lobby.ended,true);assert.throws(()=>putRoomDeck(lobby,0,cards,'Host',lobby.revision,()=>.5),/ended by the player who made it/);}
new Function(deckLabClient);assert(deckLabBody().includes('Create private room'));assert(fs.readFileSync('wrangler.deploy.jsonc','utf8').includes('deck-lab-room-v1'));
console.log('Online rooms: shared rules, private projection, own-seat authorization, stale revisions, turn legality, public card moves, concession and trusted card verification passed');
