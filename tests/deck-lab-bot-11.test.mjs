import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 11: more Standard card text.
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

const plains=land('Plains','Plains');
// Canyon Vaulter: crewing during your main phase gives the Vehicle flying.
{
 const s=table();
 const pilot=put(s,0,creature('Canyon Vaulter','{1}{W}',2,2,'Whenever CARDNAME saddles a Mount or crews a Vehicle during your main phase, that Mount or Vehicle gains flying until end of turn.','Creature — Kor Pilot'));
 const v=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 1'});
 auto(pilot);E.crew(s,0,v.id,[pilot.id]);assert.equal(s.stack.length,1);
 while(s.stack.length)both(s);assert(E.has(v,'flying'),'the crewed Vehicle flies');
}
// Reckless Velocitaur: saddling a Mount gives it +2/+0 and trample.
{
 const s=table();
 const rider=put(s,0,creature('Reckless Velocitaur','{3}{R}',3,3,'Whenever CARDNAME saddles a Mount or crews a Vehicle during your main phase, that Mount or Vehicle gets +2/+0 and gains trample until end of turn.','Creature — Minotaur Pilot'));
 const mount=put(s,0,creature('Steed','{2}',2,2,'Saddle 1','Creature — Horse Mount'));
 E.saddle(s,0,mount.id,[rider.id]);while(s.stack.length)both(s);
 assert.equal(E.pw(mount),4);assert(E.has(mount,'trample'));assert(mount.saddledTurn===s.turn);
 // Not during combat or an opponent's turn.
 const t=table();const r2=put(t,0,creature('Reckless Velocitaur','{3}{R}',3,3,rider.oracle_text,'Creature — Minotaur Pilot'));
 const v=put(t,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 1'});
 t.phase='begin-combat';E.crew(t,0,v.id,[r2.id]);assert.equal(t.stack.length,0);
}
// Tarnation Vista: one mana of each color among monocolored permanents.
{
 const s=table(),x=s.players[0];put(s,0,forest);
 put(s,0,creature('Elf','{G}',1,1));put(s,0,creature('Gob','{R}',1,1,'','Creature — Goblin'));put(s,0,creature('Gold','{R}{W}',1,1,'','Creature — Human'));
 const vista=put(s,0,{name:'Tarnation Vista',type_line:'Land',mana_cost:'',oracle_text:'This land enters tapped. As it enters, choose a color.\n{T}: Add one mana of the chosen color.\n{1}, {T}: For each color among monocolored permanents you control, add one mana of that color.'},'field',{chosenColor:'W'});
 auto(vista);E.activate(s,0,vista.id,ab(vista,/monocolored/));assert.deepEqual(pool(x),['G','R']);
}
// Wildborn Preserver: pay X for X counters when another non-Human creature enters.
{
 const s=table(),x=s.players[0];for(let k=0;k<3;k++)put(s,0,forest);
 const w=put(s,0,creature('Wildborn Preserver','{1}{G}',2,2,'Flash\nReach\nWhenever another non-Human creature you control enters, you may pay {X}. When you do, put X +1/+1 counters on this creature.','Creature — Elf Archer'));
 auto(w);const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');
 E.cast(s,0,bear.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,['x0','x1']);
 E.lookDone(s,0,['x1']);while(s.stack.length)both(s);assert.equal(w.counters?.['+1/+1'],1);
 const human=put(s,0,creature('Guy','{0}',1,1,'','Creature — Human'),'hand');E.cast(s,0,human.id);while(s.stack.length)both(s);assert(!s.pending);
}
// Tester of the Tangential: pay X to move X counters to another creature.
{
 const s=table();for(let k=0;k<2;k++)put(s,0,forest);
 const t=put(s,0,creature('Tester of the Tangential','{1}{U}',1,1,"Increment (Whenever you cast a spell, if the amount of mana you spent is greater than this creature's power or toughness, put a +1/+1 counter on this creature.)\nAt the beginning of combat on your turn, you may pay {X}. When you do, move X +1/+1 counters from this creature onto another target creature.",'Creature — Djinn Wizard'),'field',{counters:{'+1/+1':3}});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));auto(t);
 for(let k=0;k<10&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,['x0','x1','x2']);E.lookDone(s,0,['x2']);
 for(let k=0;k<5&&s.pending?.kind!=='target';k++)both(s);
 if(s.pending)E.targetDone(s,0,bear.id);while(s.stack.length)both(s);
 assert.equal(bear.counters?.['+1/+1'],2);assert.equal(t.counters['+1/+1'],1);
}

// Thunderous Velocipede: +1 counter at mana value 4 or less, three counters above.
{
 const s=table();const v=put(s,0,{name:'Thunderous Velocipede',type_line:'Artifact — Vehicle',mana_cost:'{1}{G}{G}',power:'5',toughness:'5',oracle_text:'Trample\nEach other Vehicle and creature you control enters with an additional +1/+1 counter on it if its mana value is 4 or less. Otherwise, it enters with three additional +1/+1 counters on it.\nCrew 3'});
 auto(v);const a=put(s,0,creature('Bear','{0}',2,2),'hand');const b=put(s,0,creature('Giant','{0}',5,5),'hand',{cmc:6});
 E.cast(s,0,a.id);while(s.stack.length)both(s);E.cast(s,0,b.id);while(s.stack.length)both(s);
 assert.equal(a.counters?.['+1/+1'],1);assert.equal(b.counters?.['+1/+1'],3);
}
// Dyadrine: whenever you attack, remove a counter from each of two creatures to draw and make a Robot.
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Dyadrine, Synthesis Amalgam','{X}{G}{W}',0,0,'Trample\nDyadrine enters with a number of +1/+1 counters on it equal to the amount of mana spent to cast it.\nWhenever you attack, you may remove a +1/+1 counter from each of two creatures you control. If you do, draw a card and create a 2/2 colorless Robot artifact creature token.'.replace(/Dyadrine/g,'Dyadrine, Synthesis Amalgam'),'Legendary Artifact Creature — Construct'),'field',{counters:{'+1/+1':3}});
 const e=put(s,0,creature('Elf','{G}',1,1),'field',{counters:{'+1/+1':1}});auto(d);
 const hand=x.hand.length;while(s.phase!=='attack')both(s);E.attack(s,0,[d.id]);
 for(let k=0;k<6&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,['none',d.id+'|'+e.id]);E.lookDone(s,0,[d.id+'|'+e.id]);
 assert.equal(d.counters['+1/+1'],2);assert.equal(e.counters['+1/+1'],0);assert.equal(x.hand.length,hand+1);assert(x.field.some(c=>c.token&&/Robot/.test(c.type_line)));
}
// Pizza Face: at end step, if a permanent left, three counters; a noncreature artifact becomes a 0/0 Mutant creature.
{
 const s=table(),x=s.players[0];
 const pf=put(s,0,creature('Pizza Face, Gastromancer','{3}{B}{G}',4,4,'When Pizza Face, Gastromancer enters, create a Food token.\nDisappear — At the beginning of your end step, if a permanent left the battlefield under your control this turn, put three +1/+1 counters on up to one other target artifact or creature. If it isn\'t a creature, it becomes a 0/0 Mutant creature in addition to its other types.\n{10}, {T}, Sacrifice Pizza Face, Gastromancer: You gain 15 life.','Legendary Artifact Creature — Food Mutant'));
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});auto(pf);
 const sac=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{0}',oracle_text:'Sacrifice CARDNAME: You gain 1 life.'});E.activate(s,0,sac.id,0);while(s.stack.length)both(s);
 s.phase='main2';s.passes=0;for(let k=0;k<20&&s.phase!=='end';k++)both(s);
 for(let k=0;k<6&&!s.pending;k++)both(s);
 if(s.pending)E.targetDone(s,0,rock.id);while(s.stack.length)both(s);
 assert.equal(rock.counters?.['+1/+1'],3);assert(E.isCreature(rock),'the Rock is a creature');assert.equal(E.pw(rock),3);
}
// Winter, Misanthropic Guide: opponents' maximum hand size shrinks with delirium.
{
 const s=table(),y=s.players[1];
 put(s,0,creature('Winter, Misanthropic Guide','{1}{B}{R}{G}',3,4,"Ward {2}\nAt the beginning of your upkeep, each player draws two cards.\nDelirium — As long as there are four or more card types among cards in your graveyard, each opponent's maximum hand size is equal to seven minus the number of those card types.",'Legendary Creature — Human Warlock'));
 for(const c of [forest,creature('Elf','{G}',1,1),{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'x'},{name:'Rite',type_line:'Sorcery',mana_cost:'{B}',oracle_text:'x'}])put(s,0,c,'graveyard');
 
 for(let k=0;k<5;k++)put(s,1,forest,'hand');
 s.active=s.priority=1;s.phase='main2';s.passes=0;for(let k=0;k<10&&s.phase!=='discard';k++)both(s);
 assert.equal(s.phase,'discard','five cards is over the reduced hand size');
}
// Grasping Shadows: a lone attacker gains deathtouch and lifelink; the third dread counter transforms it.
{
 const s=table();
 const gs=put(s,0,{name:"Grasping Shadows // Shadows' Lair",layout:'transform',type_line:'Enchantment // Land — Cave',mana_cost:'{2}{B}',
  card_faces:[{name:'Grasping Shadows',type_line:'Enchantment',mana_cost:'{2}{B}',oracle_text:'Whenever a creature you control attacks alone, it gains deathtouch and lifelink until end of turn. Put a dread counter on this enchantment. Then if there are three or more dread counters on it, transform it.'},
   {name:"Shadows' Lair",type_line:'Land — Cave',mana_cost:'',oracle_text:'(Transforms from Grasping Shadows.)\n{T}: Add {B}.\n{B}, {T}, Remove a dread counter from this land: You draw a card and you lose 1 life.'}]},'field',{counters:{dread:2}});
 auto(gs);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);for(let k=0;k<4&&s.stack.length===0;k++)both(s);while(s.stack.length)both(s);
 assert(E.has(bear,'deathtouch')&&E.has(bear,'lifelink'));assert.equal(gs.counters.dread,3);assert.equal(gs.face,1,'it transforms');
}
// Rambling Possum: while saddled, +1/+2 and riders may return to hand.
{
 const s=table(),x=s.players[0];
 const pos=put(s,0,creature('Rambling Possum','{2}{G}',3,3,'Whenever CARDNAME attacks while saddled, CARDNAME gets +1/+2 until end of turn. Then you may return any number of creatures that saddled it this turn to their owner\'s hand.\nSaddle 1','Creature — Possum Mount'));
 const rider=put(s,0,creature('Rider','{1}',1,1));auto(pos);
 E.saddle(s,0,pos.id,[rider.id]);while(s.stack.length)both(s);
 while(s.phase!=='attack')both(s);E.attack(s,0,[pos.id]);for(let k=0;k<6&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,['none',rider.id]);E.lookDone(s,0,[rider.id]);
 assert(x.hand.some(c=>c.id===rider.id),'the rider returns');assert.equal(E.pw(pos),4);assert.equal(E.tg(pos),5);
}
// Steel Hellkite: destroy nonland permanents with mana value X of a player it hit this turn.
{
 const s=table(),y=s.players[1];for(let k=0;k<3;k++)put(s,0,forest);
 const hkCard=creature('Steel Hellkite','{6}',5,5,'Flying\n{2}: This creature gets +1/+0 until end of turn.\n{X}: Destroy each nonland permanent with mana value X whose controller was dealt combat damage by this creature this turn. Activate only once each turn.','Artifact Creature — Dragon');const hk=put(s,0,hkCard);
 auto(hk);const two=put(s,1,{name:'Two Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''}),one=put(s,1,{name:'One Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const i=ab(hk,/Destroy each/);E.activate(s,0,hk.id,i,null,null,null,2);while(s.stack.length)both(s);
 assert(y.field.includes(two),'no combat damage yet');
 const t=table(),w=t.players[1];for(let k=0;k<3;k++)put(t,0,forest);const h2=put(t,0,hkCard);const r2=put(t,1,{name:'Two Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''}),r1=put(t,1,{name:'One Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 fight(t,[h2.id]);assert.equal(w.life,15);E.activate(t,0,h2.id,i,null,null,null,2);while(t.stack.length)both(t);
 assert(!w.field.includes(r2),'the 2-drop is destroyed');assert(w.field.includes(r1));
}
// The Sensational She-Hulk: the first damage to your creature each turn is redirected at any target.
{
 const s=table(),y=s.players[1];
 const jw=put(s,0,{name:'Jennifer Walters // The Sensational She-Hulk',layout:'transform',type_line:'Legendary Creature — Human Advisor Hero // Legendary Creature — Gamma Hero',mana_cost:'{1}{G}{W}',cmc:3,power:'1',toughness:'3',
  card_faces:[{name:'Jennifer Walters',type_line:'Legendary Creature — Human Advisor Hero',mana_cost:'{1}{G}{W}',power:'1',toughness:'3',oracle_text:"Your opponents can't cast spells during your turn.\n{3}{G}{W}{W}: Transform Jennifer Walters. Activate only as a sorcery."},
   {name:'The Sensational She-Hulk',type_line:'Legendary Creature — Gamma Hero',mana_cost:'',power:'7',toughness:'7',oracle_text:"Reach, trample\nYour opponents can't cast spells during your turn.\nWhenever a creature you control is dealt damage, you may have The Sensational She-Hulk deal that much damage to any target. Do this only once each turn."}]},'field',{face:1});
 auto(jw);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const ping=()=>put(s,0,{name:'Ping',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 1 damage to target creature.'},'hand');
 let sp=ping();E.cast(s,0,sp.id,bear.id);for(let k=0;k<6&&!s.pending&&s.stack.length;k++)both(s);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,'player1');while(s.stack.length)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.equal(s.pending.choices[0].label,'Deal that much damage');E.lookDone(s,0,['accept']);
 assert.equal(y.life,19);sp=ping();E.cast(s,0,sp.id,bear.id);while(s.stack.length)both(s);assert.equal(y.life,19,'only once each turn');
}

console.log('deck-lab bot 11 ok');
