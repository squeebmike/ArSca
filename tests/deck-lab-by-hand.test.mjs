import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
// STEP 4 (2026-12-04): every card plays at the automated table. What the engine understands runs by itself; when a
// card does something it can't read on being cast or entering, the game pauses and the player applies it by hand.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),island=land('Island','Island'),mountain=land('Mountain','Mountain');
const creature=(name,cost,p,t,text='')=>({name,type_line:'Creature — Test',mana_cost:cost,power:String(p),toughness:String(t),cmc:2,oracle_text:text});
const opt={name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Look at the top card of target player\'s library.\nDraw a card.'};
const fireball={name:'Fireball',type_line:'Sorcery',mana_cost:'{X}{R}',cmc:1,oracle_text:'This spell deals X damage divided as you choose among any number of targets.'};
const pridemate=creature('Pridemate','{1}{W}',2,2,'Flying\nWhenever another creature you control becomes tapped, you gain 1 life.');
const seer=creature('Seer','{1}{U}',1,1,'When Seer enters, look at the top card of target player\'s library.');
const fetch={name:'Misty Rainforest',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life, Sacrifice Misty Rainforest: Search your library for a Forest or Island card, put it onto the battlefield, then shuffle.'};
const goyf={name:'Goyf',type_line:'Creature — Lhurgoyf',mana_cost:'{1}{G}',power:'*',toughness:'1+*',oracle_text:'Goyf\'s power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1.'};

// What stays automatic on a partly understood card.
assert.equal(E.support(pridemate).kind,'manual');assert.equal(E.support(pridemate).as,'creature');assert(E.has({...pridemate},'flying'),'its keywords still work');
assert.equal(E.support(pridemate).pause,false,'a trigger that is not about entering does not pause on resolve');
assert.equal(E.support(seer).pause,true);assert.equal(E.support(opt).as,'instant');assert.equal(E.isLand(fetch),true);assert.equal(E.simpleCost(fireball),false);

function table(){const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}s.phase='main1';s.active=0;s.priority=0;return s;}
let n=0;const put=(s,p,c,zone='field')=>{const card={...E.clone(c),id:'h'+(++n),owner:p,tapped:false,sick:false,damage:0,boost:0};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};

// An instant the engine can't read: cast at instant speed, then the game waits for Done.
{const s=table();put(s,0,island);const o=put(s,0,opt,'hand');s.active=1;s.priority=0;E.cast(s,0,o.id,null);both(s);
 assert.equal(s.pending.name,'Opt');assert.match(s.pending.text,/target player/);assert(s.players[0].graveyard.some(c=>c.id===o.id));
 assert.throws(()=>E.pass(s,0),/by hand/);assert.equal(E.bot(s),false,'the opponent waits too');
 E.manual(s,{player:0,kind:'draw'});assert.equal(s.players[0].hand.length,1);E.byHandDone(s,0);assert.equal(s.pending,null);E.pass(s,s.priority);}
// {X} costs are paid by hand: tap what the card needs.
{const s=table();for(let i=0;i<4;i++)put(s,0,mountain);const f=put(s,0,fireball,'hand');const lands=s.players[0].field.map(c=>c.id);
 assert.throws(()=>E.cast(s,0,f.id,null,['nope']),/Not enough|untapped/);E.cast(s,0,f.id,null,lands.slice(0,3));assert.equal(s.players[0].field.filter(c=>c.tapped).length,3);both(s);
 const bear=put(s,1,creature('Bear','{1}{G}',2,2));E.manual(s,{player:1,kind:'damage',id:bear.id,value:2});E.byHandDone(s,0);assert(s.players[1].graveyard.some(c=>c.id===bear.id),'damage dealt by hand is checked on Done');}
// A creature with an "enters" trigger the engine can't read pauses as it enters; its keywords keep working in combat.
{const s=table();put(s,0,island);put(s,0,island);const se=put(s,0,seer,'hand');E.cast(s,0,se.id,null);both(s);assert.equal(s.pending.id,se.id);assert(s.players[0].field.some(c=>c.id===se.id));E.byHandDone(s,0);
 const flier=put(s,0,pridemate),bear=put(s,1,creature('Bear','{1}{G}',2,2));assert.equal(E.canBlock(bear,flier),false);}
// "*" creatures don't die on their own; the player handles their size by hand.
{const s=table();const g=put(s,0,goyf);s.players[0].field.push({...E.clone(forest),id:'x'});both(s);assert(s.players[0].field.some(c=>c.id===g.id));}
// Activated abilities (a fetch land): open the by-hand tools, search, move, Done shuffles.
{const s=table();const m=put(s,0,fetch,'hand');put(s,0,forest,'library');E.land(s,0,m.id);assert.equal(s.pending,undefined);
 assert.throws(()=>E.manual(s,{player:0,kind:'life',value:-1}),/freeform/,'no free table edits outside a by-hand step');
 E.byHandOpen(s,0);E.manual(s,{player:0,from:'field',to:'graveyard',id:m.id});E.manual(s,{player:0,kind:'life',value:-1});E.manual(s,{player:0,kind:'search'});assert(s.librarySearch);
 const target=s.players[0].library.find(c=>c.name==='Forest');E.manual(s,{player:0,from:'library',to:'field',id:target.id});E.byHandDone(s,0);assert.equal(s.librarySearch,false);assert(s.players[0].field.some(c=>c.id===target.id));assert.equal(s.players[0].life,19);
 assert.throws(()=>E.manual(s,{player:0,kind:'phase'}),/freeform|by hand/);}
// The practice opponent plays partly-automated permanents; you resolve their text.
{const s=table();s.active=1;s.priority=1;put(s,1,island);put(s,1,island);const se=put(s,1,seer,'hand');assert(E.bot(s));assert.equal(s.stack.at(-1).card.id,se.id);assert(E.bot(s),'the opponent passes priority');E.pass(s,0);
 assert.equal(s.pending.controller,1);assert.equal(E.bot(s),false);E.byHandDone(s,0);}

// Whole games with by-hand cards on both sides finish, with every card accounted for.
for(const skill of ['learner','regular','practiced']){
 let seed=11;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 const blue=[...Array(22).fill(island),...Array(2).fill(fetch),...Array(16).fill(seer),...Array(10).fill(opt),...Array(10).fill(creature('Drake','{2}{U}',2,2,'Flying'))];
 const red=[...Array(24).fill(mountain),...Array(16).fill(creature('Raider','{1}{R}',2,1,'Haste\nWhen Raider enters, you may discard a card. If you do, draw a card.')),...Array(10).fill(fireball),...Array(10).fill(creature('Piker','{1}{R}',2,1))];
 const m=E.create([blue,red],{mode:'bot',skill,random});E.keep(m,0);let steps=0;const cards=()=>m.players.flatMap(p=>['hand','library','field','graveyard','exile'].flatMap(z=>p[z])).concat(m.stack.filter(t=>!t.ability&&!t.copy).map(t=>t.card)).filter(c=>!c.token);
 while(!m.result&&steps++<4000){
  if(m.pending){E.byHandDone(m,0);continue;}
  if(E.bot(m))continue;const me=m.players[0];
  if(m.phase==='attack')E.attack(m,0,me.field.filter(c=>E.canAttack(c)).map(c=>c.id));
  else if(m.phase==='block')E.block(m,0,{});
  else if(m.phase==='discard')E.discard(m,0,me.hand[0].id);
  else{const l=me.hand.find(c=>E.isLand(c)),c=me.hand.find(c=>!E.isLand(c)&&E.canCastNow(m,0,c)&&E.payment(me,E.costOf(c)));
   if(m.active===0&&['main1','main2'].includes(m.phase)&&!m.stack.length&&l&&!me.landPlayed)E.land(m,0,l.id);else if(m.active===0&&['main1','main2'].includes(m.phase)&&!m.stack.length&&c)E.cast(m,0,c.id,null);else E.pass(m,0);}
  assert.equal(cards().length,120);
 }
 assert(m.result,skill+' by-hand match ends');console.log(skill+': '+m.turn+' turns');
}
// Real games play like Arena (2026-12-18): with rulesOnly set, a card the engine can't run is not playable and
// nothing can be applied by hand (no free library searches).
{const s=table();s.rulesOnly=true;put(s,0,island);const o=put(s,0,opt,'hand');
 assert.equal(E.canCastNow(s,0,o),false);assert.throws(()=>E.cast(s,0,o.id,null),/isn’t playable in rules games/);
 assert.throws(()=>E.byHandOpen(s,0),/Nothing can be done by hand/);assert.throws(()=>E.manual(s,{player:0,kind:'search'}),/freeform/);
 const ok=put(s,0,creature('Bear','{G}',2,2),'hand');assert.equal(E.unplayable(s,ok),false,'automated cards still play');}
// The page: bot games are strict, the by-hand button is gone, and a deck with unplayable cards is refused at start.
new Function(deckLabClient);
for(const s of ['renderByHand(add)','Engine.byHandDone(state,ME)','intent.byHand',"kind:'damage'","if(state.mode==='bot')state.rulesOnly=true;","aren’t playable in rules games yet"])assert(deckLabClient.includes(s),s);
assert(!deckLabClient.includes("add('Apply an effect by hand'")&&!deckLabClient.includes('Engine.byHandOpen(state'),'no by-hand button in bot games');
// Tapping a card on the battlefield reaches the card (its abilities), and the magnifier opens it.
assert(deckLabClient.includes('interactCard(located.shown||located.c,located)')&&deckLabClient.includes('inspect(found.shown||found.c,found)'));
console.log('deck-lab by hand ok');
