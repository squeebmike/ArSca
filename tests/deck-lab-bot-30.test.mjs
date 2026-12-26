import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 30: Part in Friendship, Illicit Masquerade, Doom Reigns Supreme, Case of the Pilfered Proof, Expedited Inheritance.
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
const swamp=land('Swamp','Swamp');
const run=(s,pick=()=>null)=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){const v=s.pending&&pick(s.pending);if(v!=null){if(s.pending.kind==='target')E.targetDone(s,s.pending.controller??0,v);else E.lookDone(s,s.pending.controller??0,v);}else both(s);}};

// Part in Friendship: reveal until a creature card; it enters if its mana value is at most your land count, else it goes to hand. Once each turn.
{
 const pif={name:'Part in Friendship',type_line:'Enchantment',mana_cost:'{4}{G}',oracle_text:'Whenever a nontoken creature you control dies, reveal cards from the top of your library until you reveal a creature card. If its mana value is less than or equal to the number of lands you control, put it onto the battlefield. Otherwise, put it into your hand. Put the rest on the bottom of your library in a random order. This ability triggers only once each turn.'};
 auto(pif);
 const s=table(),x=s.players[0];put(s,0,pif);put(s,0,forest);put(s,0,forest);
 const a=put(s,0,creature('Bear A','{1}{G}',2,2)),b=put(s,0,creature('Bear B','{1}{G}',2,2));
 const small=creature('Small Elf','{G}{G}',1,1),big=creature('Big Elf','{5}{G}',5,5);
 x.library=[{...forest,id:'l1'},{...small,id:'c1'},{...big,id:'c2'},{...forest,id:'l2'}];
 a.damage=5;E.check(s);run(s);
 assert(x.field.some(c=>c.id==='c1'),'mana value 2 with two lands enters');
 assert.equal(x.library[x.library.length-1].id,'l1','the revealed land goes to the bottom');
 b.damage=5;E.check(s);run(s);
 assert(!x.hand.some(c=>c.id==='c2')&&!x.field.some(c=>c.id==='c2'),'only once each turn');
 const t=table(),y=t.players[0];put(t,0,pif);put(t,0,forest);const d=put(t,0,creature('Bear C','{1}{G}',2,2));
 y.library=[{...big,id:'c3'}];d.damage=5;E.check(t);run(t);
 assert(y.hand.some(c=>c.id==='c3'),'a too-expensive creature goes to hand');
}

// Illicit Masquerade: impostor counters on entry; a creature with one dies, it is exiled and another creature card returns.
{
 const im={name:'Illicit Masquerade',type_line:'Enchantment',mana_cost:'{3}{B}',oracle_text:'Flash\nWhen this enchantment enters, put an impostor counter on each creature you control.\nWhenever a creature you control with an impostor counter on it dies, exile it. Return up to one other target creature card from your graveyard to the battlefield.'};
 auto(im);
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,swamp);
 const a=put(s,0,creature('Rogue A','{1}{B}',2,2)),old=put(s,0,creature('Old Bones','{3}{B}',4,4),'graveyard');
 const m=put(s,0,im,'hand');E.cast(s,0,m.id);run(s);
 assert.equal(a.counters?.impostor,1);
 a.damage=5;E.check(s);run(s,L=>L.kind==='target'?(assert(!L.ids.includes(a.id),'not the creature that died'),old.id):null);
 assert(x.exile.some(c=>c.id===a.id),'the dead creature is exiled');
 assert(x.field.some(c=>c.id===old.id),'another creature card returns');
 const b=put(s,0,creature('Rogue B','{1}{B}',2,2));b.damage=5;E.check(s);run(s);
 assert(x.graveyard.some(c=>c.id===b.id),'no counter: no trigger');
}

// Doom Reigns Supreme: Villains drain and add plan counters; the fifth one sacrifices it and the opponent exiles five, two of them free to cast.
{
 const doom={name:'Doom Reigns Supreme',type_line:'Enchantment — Plan',mana_cost:'{1}{B}',oracle_text:'Whenever a Villain you control enters, each opponent loses 1 life and you gain 1 life. Put a plan counter on this enchantment.\nWhen the fifth plan counter is put on this enchantment, sacrifice it. When you do, target opponent exiles the top five cards of their library. You may cast up to two spells from among the exiled cards without paying their mana costs.'};
 auto(doom);
 const s=table(),x=s.players[0],y=s.players[1];const d=put(s,0,doom,'field',{counters:{plan:3}});
 const spell=k=>({name:'Shock '+k,type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 2 damage to any target.',id:'sp'+k});
 y.library=[spell(1),spell(2),spell(3),{...mountain,id:'m1'},{...mountain,id:'m2'},{...mountain,id:'m3'}];
 for(let i=0;i<4;i++)put(s,0,swamp);
 const villain=creature('Henchman','{B}',1,1,'','Creature — Human Villain');
 const v1=put(s,0,villain,'hand');E.cast(s,0,v1.id);run(s);
 assert.equal(d.counters.plan,4);assert.equal(x.life,21);assert.equal(y.life,19);
 const v2=put(s,0,villain,'hand');E.cast(s,0,v2.id);run(s,L=>L.kind==='target'?'player1':null);
 assert(!x.field.includes(d),'sacrificed');assert.equal(y.exile.length,5);
 const free=y.exile.filter(c=>c.exilePermission?.freeMana);assert.equal(free.length,3,'the three spells may be cast');
 E.cast(s,0,'sp1','player1',null,{alt:'freeCast'});run(s);assert.equal(y.life,16);
 assert(y.exile.some(c=>c.id==='sp2'&&c.exilePermission),'a second spell is still allowed');
 E.cast(s,0,'sp2','player1',null,{alt:'freeCast'});run(s);assert.equal(y.life,14);
 assert(!y.exile.some(c=>c.id==='sp3'&&c.exilePermission),'only two');
}

// Case of the Pilfered Proof: Detectives get a +1/+1 counter; solved, each token creation also makes a Clue.
{
 const cs={name:'Case of the Pilfered Proof',type_line:'Enchantment — Case',mana_cost:'{1}{W}',layout:'case',keywords:['Solved'],oracle_text:'Whenever a Detective you control enters or is turned face up, put a +1/+1 counter on it.\nTo solve — You control three or more Detectives. (If unsolved, solve at the beginning of your end step.)\nSolved — If one or more tokens would be created under your control, those tokens plus a Clue token are created instead. (It\'s an artifact with "{2}, Sacrifice this token: Draw a card.")'};
 auto(cs);
 const s=table(),x=s.players[0];put(s,0,cs);for(let i=0;i<4;i++)put(s,0,forest);
 const det=creature('Sleuth','{G}',1,1,'','Creature — Human Detective');
 const d1=put(s,0,det,'hand');E.cast(s,0,d1.id);run(s);
 assert.equal(d1.counters?.['+1/+1'],1);
 const elf=put(s,0,creature('Elf','{G}',1,1),'hand');E.cast(s,0,elf.id);run(s);assert(!elf.counters?.['+1/+1']);
 const maker={name:'Raise Militia',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Create two 1/1 white Soldier creature tokens.'};
 const m1=put(s,0,maker,'hand');E.cast(s,0,m1.id);run(s);
 assert.equal(x.field.filter(c=>c.name==='Clue').length,0,'unsolved: no Clue');
 const c=x.field.find(f=>f.name==='Case of the Pilfered Proof');c.caseSolved=true;
 const m2=put(s,0,maker,'hand');E.cast(s,0,m2.id);run(s);
 assert.equal(x.field.filter(c=>c.name==='Soldier token').length,4);
 assert.equal(x.field.filter(c=>c.name==='Clue').length,1,'one Clue for the event');
}

// Expedited Inheritance: a damaged creature's controller may exile that many cards and play them until the end of their next turn.
{
 const ei={name:'Expedited Inheritance',type_line:'Enchantment',mana_cost:'{R}{R}',oracle_text:'Whenever a creature is dealt damage, its controller may exile that many cards from the top of their library. They may play those cards until the end of their next turn.'};
 auto(ei);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,ei);for(let i=0;i<4;i++)put(s,0,mountain);
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,5));const mine=put(s,0,creature('Giant','{3}{R}',4,6));
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 2 damage to any target.'};
 const n1=y.exile.length;const s1=put(s,0,shock,'hand');E.cast(s,0,s1.id,ogre.id);run(s);
 assert.equal(y.exile.length,n1+2,'the bot controller exiles two');assert(y.exile.slice(-2).every(c=>c.mayPlayThrough?.seat===1));
 const n0=x.exile.length;const s2=put(s,0,shock,'hand');E.cast(s,0,s2.id,mine.id);
 let asked=false;run(s,L=>L.mode==='payOffer'?(asked=true,['pay']):null);
 assert(asked,'the human controller is asked');assert.equal(x.exile.length,n0+2);assert(x.exile.slice(-2).every(c=>c.mayPlayThrough?.seat===0));
}

console.log('deck-lab bot 30 ok');
