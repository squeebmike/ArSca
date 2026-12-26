import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 29: Demonic Pact, Kobayashi Maru Scenario, Triple Triad, Connecting the Dots.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const pool=x=>(x.pool||[]).map(u=>u.cols.join('')).sort();
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};

// Picks the mode whose label matches re from an open mode prompt.
const pick=(s,re)=>{const c=s.pending.choices.find(c=>re.test(c.label));assert(c,'mode '+re);E.lookDone(s,0,[c.id]);while(s.stack.length||s.pending?.mode==='targets')both(s);};
const upkeepPrompt=s=>{s.active=s.priority=1;s.phase='end';s.passes=0;for(let k=0;k<40&&!s.pending&&!(s.active===0&&s.phase==='main1');k++)both(s);};

// Demonic Pact: each upkeep a mode not chosen before; the last one loses the game.
{
 const pact={name:'Demonic Pact',type_line:'Enchantment',mana_cost:'{2}{B}{B}',cmc:4,oracle_text:"At the beginning of your upkeep, choose one that hasn't been chosen —\n• This enchantment deals 4 damage to any target and you gain 4 life.\n• Target opponent discards two cards.\n• Draw two cards.\n• You lose the game."};
 auto(pact);const s=table(),x=s.players[0];put(s,0,pact);
 upkeepPrompt(s);assert.equal(s.pending?.mode,'effectChoice');assert.equal(s.pending.ids.length,4);
 const hand=x.hand.length;pick(s,/Draw two/);assert(x.hand.length>=hand+2);
 upkeepPrompt(s);assert.equal(s.pending.ids.length,3,'the draw mode is used up');
 assert(!s.pending.choices.some(c=>/Draw two/.test(c.label)));
 pick(s,/lose the game/);assert(x.lostGame,'you lose the game');
}

// Kobayashi Maru Scenario: the Transport mode makes two 1/1 red Officers.
{
 const km={name:'Kobayashi Maru Scenario',type_line:'Enchantment',mana_cost:'{1}{U}{U}',cmc:3,oracle_text:"At the beginning of your upkeep, choose one that hasn't been chosen —\n• Hail — Return up to one target creature an opponent controls with mana value 3 or less to its owner's hand.\n• Sensors — Draw two cards.\n• Transport — Create two 1/1 red Officer creature tokens.\n• Abandon Ship — You lose the game."};
 auto(km);const s=table(),x=s.players[0];put(s,0,km);
 upkeepPrompt(s);pick(s,/Transport/);
 assert.equal(x.field.filter(c=>c.token&&/Officer/.test(c.name+' '+c.type_line)).length,2);
 upkeepPrompt(s);assert(!s.pending.choices.some(c=>/Transport/.test(c.label)));
 pick(s,/Abandon Ship/);assert(x.lostGame);
}

// Triple Triad: each player exiles their top card; you may play yours and each lesser-value one for free.
{
 const tt={name:'Triple Triad',type_line:'Enchantment',mana_cost:'{3}{R}{R}{R}',cmc:6,oracle_text:"At the beginning of your upkeep, each player exiles the top card of their library. Until end of turn, you may play the card you own exiled this way and each other card exiled this way with lesser mana value than it without paying their mana costs."};
 auto(tt);
 const big={...creature('Big Bear','{4}{G}',5,5),cmc:5},small={...creature('Small Bear','{1}{G}',2,2),cmc:2};
 const s2=table(),x2=s2.players[0],y2=s2.players[1];put(s2,0,tt);
 const mine=put(s2,0,big,'library');x2.library.unshift(x2.library.pop());
 const theirs=put(s2,1,small,'library');y2.library.unshift(y2.library.pop());
 const high=put(s2,1,creature('Huge Bear','{6}{G}',7,7),'library');
 toUpkeep(s2,0);while(s2.phase!=='main1')both(s2);
 assert(x2.exile.some(c=>c.id===mine.id)&&y2.exile.some(c=>c.id===theirs.id));
 assert(E.exileCastable(s2,x2.exile.find(c=>c.id===mine.id),0),'your card is playable');
 assert(E.exileCastable(s2,y2.exile.find(c=>c.id===theirs.id),0),'the lesser card is playable');
 assert(E.canAlt(s2,0,mine,'freeCast'));E.cast(s2,0,mine.id,null,null,{alt:'freeCast'});while(s2.stack.length)both(s2);
 assert(x2.field.some(c=>c.id===mine.id),'cast without paying');
 E.cast(s2,0,theirs.id,null,null,{alt:'freeCast'});while(s2.stack.length)both(s2);
 assert(x2.field.some(c=>c.id===theirs.id),"the opponent's lesser card too");
 const s3=table(),x3=s3.players[0],y3=s3.players[1];put(s3,0,tt);
 const low=put(s3,0,small,'library');x3.library.unshift(x3.library.pop());
 const hi=put(s3,1,big,'library');y3.library.unshift(y3.library.pop());
 toUpkeep(s3,0);while(s3.phase!=='main1')both(s3);
 assert(!E.exileCastable(s3,y3.exile.find(c=>c.id===hi.id),0),'a greater card is not playable');
}

// Connecting the Dots: attacks exile your top card face down; the ability returns them all to hand.
{
 const ctd={name:'Connecting the Dots',type_line:'Enchantment',mana_cost:'{1}{R}',cmc:2,oracle_text:"Whenever a creature you control attacks, exile the top card of your library face down. (You can't look at it.)\n{1}{R}, Discard your hand, Sacrifice this enchantment: Put all cards exiled with this enchantment into their owners' hands."};
 auto(ctd);const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,mountain);
 const dots=put(s,0,ctd),a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const tops=x.library.slice(0,2).map(c=>c.id);
 fight(s,[a.id,b.id]);while(s.stack.length)both(s);
 assert.deepEqual(x.exile.filter(c=>c.hiddenExile).map(c=>c.id).sort(),tops.slice().sort(),'two cards exiled face down');
 const junk=put(s,0,creature('Junk','{1}',1,1),'hand');
 s.phase='main2';s.active=s.priority=0;
 E.activate(s,0,dots.id,ab(dots,/Discard your hand/));while(s.stack.length)both(s);
 assert(!x.field.includes(dots),'sacrificed');assert(x.graveyard.some(c=>c.id===junk.id),'hand discarded');
 assert.deepEqual(x.hand.map(c=>c.id).sort(),tops.slice().sort(),'the exiled cards come to hand');
 assert(!x.exile.some(c=>tops.includes(c.id)));
}

console.log('deck-lab bot 29 ok');
