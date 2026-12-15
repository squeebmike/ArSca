import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// 2026-12-15 Standard batch: wordings the engine already had rules for, plus small new effects.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain');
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

// Investigate twice makes two Clues.
{
 const s=table(),x=s.players[0];
 const spell=put(s,0,{name:'Twin Leads',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Investigate twice.'},'hand');
 auto(spell);E.cast(s,0,spell.id);both(s);
 assert.equal(x.field.filter(c=>c.name==='Clue').length,2);
}

// "Put one into your hand and the other into your graveyard."
{
 const s=table(),x=s.players[0],hand=x.hand.length,grave=x.graveyard.length;
 const spell=put(s,0,{name:'Two Choices',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Look at the top two cards of your library. Put one into your hand and the other into your graveyard.'},'hand');
 auto(spell);E.cast(s,0,spell.id);both(s);
 if(s.pending)E.lookDone(s,0,[s.pending.ids?.[0]??s.pending.cards?.[0]?.id].filter(Boolean));
 assert.equal(x.hand.length,hand+1);assert.equal(x.graveyard.length,grave+2);// the spell and the other card
}

// Each opponent discards a card and loses life; you draw and gain.
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,1,forest,'hand');
 const spell=put(s,0,{name:'Swap Shop',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Each opponent discards a card and loses 2 life. You draw a card and gain 2 life.'},'hand');
 auto(spell);E.cast(s,0,spell.id);both(s);
 assert.equal(y.hand.length,0);assert.equal(y.life,18);assert.equal(x.life,22);assert.equal(x.hand.length,1);
}

// Counters on up to two OTHER creatures you control.
{
 const spell={name:'Pep Talk',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on each of up to two other target creatures you control.'};
 auto(spell);
 const target=E.support(spell).target;
 assert.ok(Array.isArray(target)&&target.length===2&&target.every(t=>t.startsWith('?')&&t.includes('"other":true')));
}

// Two mana of any one color from a creature pays a two-pip spell.
{
 const s=table(),bovine=put(s,0,creature('Transdimensional Bovine','{2}{G}',3,3,'Flying\n{T}: Add two mana of any one color.','Creature — Ox Avatar'));
 auto(bovine);
 const spell=put(s,0,{name:'Blue Draw',type_line:'Sorcery',mana_cost:'{U}{U}',cmc:2,oracle_text:'Draw a card.'},'hand');
 assert.ok(E.canCastNow(s,0,spell));E.cast(s,0,spell.id);both(s);assert.ok(bovine.tapped);
 const mixed=put(s,0,{name:'Mixed Draw',type_line:'Sorcery',mana_cost:'{U}{R}',cmc:2,oracle_text:'Draw a card.'},'hand');
 bovine.tapped=false;assert.throws(()=>E.cast(s,0,mixed.id),/Not enough/,'both mana are one color');
}

// Landfall doubles the creature's power.
{
 const s=table(),tifa=put(s,0,{...creature('Tifa Lockhart','{1}{G}',1,2,
  "Trample\nLandfall — Whenever a land you control enters, double Tifa Lockhart's power until end of turn.",'Legendary Creature — Human Monk'),keywords:['Trample','Landfall','Double']});
 auto(tifa);tifa.boost=2;// 3 power
 const f=put(s,0,forest,'hand');E.land(s,0,f.id);both(s);
 assert.equal(E.pw(tifa),6);
}

// Gaining life puts a loyalty counter on each planeswalker you control.
{
 const s=table();
 const way=put(s,0,{name:'Way of the Mentor',type_line:'Legendary Enchantment',mana_cost:'{2}{W}',oracle_text:'Whenever you gain life, put a loyalty counter on each planeswalker you control.'});
 auto(way);
 const walker=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'3',oracle_text:'+1: You gain 1 life.'},'field',{counters:{loyalty:3}});
 const spell=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');
 E.cast(s,0,spell.id);both(s);while(s.stack?.length)both(s);
 assert.equal(walker.counters.loyalty,4);
}
// "You may have it fight": the fight happens on a chosen target and can be skipped.
for(const skip of [false,true]){
 const s=table(),y=s.players[1];
 const indrik=put(s,0,creature('Affectionate Indrik','{0}',4,4,"When this creature enters, you may have it fight target creature you don't control."),'hand');
 auto(indrik);const bear=put(s,1,creature('Bear','{1}{G}',2,2));
 E.cast(s,0,indrik.id);both(s);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,skip?null:bear.id);while(s.stack?.length)both(s);
 assert.equal(y.field.includes(bear),skip);
}

// "You may have target creature get +2/+2."
{
 const shaman={...creature('Battle-Rattle Shaman','{3}{R}',2,2,'At the beginning of combat on your turn, you may have target creature get +2/+0 until end of turn.')};
 auto(shaman);
}

// Return all attacking creatures to their owners' hands.
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('Attacker','{1}{G}',2,2)),home=put(s,0,creature('Stays home','{1}{G}',2,2));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
 const aetherize=put(s,1,{name:'Aetherize',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return all attacking creatures to their owner's hand."},'hand');
 auto(aetherize);s.priority=1;E.cast(s,1,aetherize.id);both(s);
 assert.ok(x.hand.some(c=>c.id===a.id));assert.ok(x.field.includes(home));
}

// Stun two creatures an opponent controls.
{
 const s=table(),y=s.players[1],a=put(s,1,creature('A','{1}',2,2)),b=put(s,1,creature('B','{1}',2,2));
 const spell=put(s,0,{name:'Succumb to the Cold',type_line:'Instant',mana_cost:'{0}',oracle_text:'Tap one or two target creatures an opponent controls. Put a stun counter on each of them.'},'hand');
 auto(spell);assert.deepEqual(E.support(spell).target,['creature-opp','?creature-opp']);
 E.cast(s,0,spell.id,[a.id,b.id]);both(s);
 assert.ok(a.tapped&&b.tapped);assert.equal(a.counters.stun,1);assert.equal(b.counters.stun,1);
}

// Counters on each creature a target player controls; a target player gains life and draws.
{
 const s=table(),x=s.players[0],mine=put(s,0,creature('Mine','{1}',1,1)),theirs=put(s,1,creature('Theirs','{1}',1,1));
 const fates={name:'Twisted Fates',type_line:'Sorcery',mana_cost:'{2}{W}{W}{B}',oracle_text:'Put a +1/+1 counter on each creature target player controls.'};
 auto(fates);const spell=put(s,0,{...fates,mana_cost:'{0}'},'hand');E.cast(s,0,spell.id,'player0');both(s);
 assert.equal(mine.counters['+1/+1'],1);assert.ok(!theirs.counters?.['+1/+1']);
 const gift=put(s,0,{name:'Gift',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target player gains 2 life and draws a card.'},'hand');
 auto(gift);const hand=x.hand.length;E.cast(s,0,gift.id,'player0');both(s);
 assert.equal(x.life,22);assert.equal(x.hand.length,hand);// cast one, drew one
}
// Valiant: the first time each turn one of your spells targets it.
{
 const s=table(),hero=put(s,0,{...creature('Valiant Hero','{1}{W}',1,1,'Valiant — Whenever this creature becomes the target of a spell or ability you control for the first time each turn, put a +1/+1 counter on it.'),keywords:['Valiant']});
 auto(hero);
 for(let i=0;i<2;i++){const spell=put(s,0,{name:'Boost '+i,type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
  E.cast(s,0,spell.id,hero.id);while(s.stack.length)both(s);}
 assert.equal(hero.counters['+1/+1'],1,'only the first time each turn');
 const foe=put(s,1,{name:'Enemy Boost',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 assert.ok(!E.support(hero).hooks.find(h=>h.on==='targeted').opp);
}

// "Attacks while you control a creature with power 4 or greater."
for(const big of [false,true]){
 const s=table(),pursuer=put(s,0,{...creature('Nighthowl Pursuer','{3}{B}',3,3,'Ferocious — Whenever this creature attacks while you control a creature with power 4 or greater, this creature gets +2/+2 until end of turn.'),keywords:['Ferocious']});
 auto(pursuer);if(big)put(s,0,creature('Big','{4}',4,4));
 while(s.phase!=='attack')both(s);E.attack(s,0,[pursuer.id]);while(s.stack.length)both(s);
 assert.equal(E.pw(pursuer),big?5:3);
}

// The first life gain each turn triggers, the second does not.
{
 const s=table(),seraph=put(s,0,creature('Vanguard Seraph','{3}{W}',2,1,'Flying\nWhenever you gain life for the first time each turn, surveil 1.','Creature — Angel Warrior'));
 auto(seraph);let looks=0;
 for(let i=0;i<2;i++){const heal=put(s,0,{name:'Heal '+i,type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
  E.cast(s,0,heal.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending){looks++;E.lookDone(s,0,[]);}else both(s);}}
 assert.equal(looks,1,'surveil once');
}

// Gaining or losing life on your turn, but not on an opponent's turn.
{
 const s=table(),witness=put(s,0,creature('Wax-Wane Witness','{3}{W}',1,4,'Flying, vigilance\nWhenever you gain or lose life during your turn, this creature gets +1/+0 until end of turn.','Creature — Human Cleric'));
 auto(witness);
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,heal.id);while(s.stack.length)both(s);
 const pay=put(s,0,{name:'Pay',type_line:'Instant',mana_cost:'{0}',oracle_text:'You lose 1 life.'},'hand');E.cast(s,0,pay.id);while(s.stack.length)both(s);
 assert.equal(E.pw(witness),3);
}

// A spell you cast that targets your creature triggers; one that targets an opponent's creature does not.
{
 const s=table(),colleen=put(s,0,creature('Mockingbird, Ace Agent','{3}{W}',2,2,'Double strike\nWhenever you cast a spell that targets a creature you control, put a +1/+1 counter on Mockingbird.','Legendary Creature — Human Spy Hero'));
 auto(colleen);const foe=put(s,1,creature('Foe','{1}',3,3));
 const a=put(s,0,{name:'Boost A',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,a.id,foe.id);while(s.stack.length)both(s);assert.ok(!colleen.counters?.['+1/+1']);
 const b=put(s,0,{name:'Boost B',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,b.id,colleen.id);while(s.stack.length)both(s);assert.equal(colleen.counters['+1/+1'],1);
}

// Activating a loyalty ability triggers.
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Way of the Paradox',type_line:'Legendary Enchantment',mana_cost:'{2}{G}',oracle_text:'Whenever you activate a loyalty ability, you gain 1 life.'});
 const walker=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'3',oracle_text:'+1: Draw a card.'},'field',{counters:{loyalty:3}});
 E.activate(s,0,walker.id,0);while(s.stack.length)both(s);
 assert.equal(x.life,21);assert.equal(walker.counters.loyalty,4);
}
// Double a target creature's power; double the +1/+1 counters on each of your creatures.
{
 const s=table(),bear=put(s,0,creature('Bear','{1}{G}',3,2)),foe=put(s,1,creature('Foe','{1}',2,2),'field',{counters:{'+1/+1':1}});
 const bulk={name:'Bulk Up',type_line:'Instant',mana_cost:'{1}{R}',oracle_text:'Double target creature\'s power until end of turn.\nFlashback {4}{R}{R}',keywords:['Double','Flashback']};
 auto(bulk);const spell=put(s,0,{...bulk,mana_cost:'{0}'},'hand');E.cast(s,0,spell.id,bear.id);both(s);
 assert.equal(E.pw(bear),6);assert.equal(E.tg(bear),2);
 const mine=put(s,0,creature('Grown','{1}',1,1),'field',{counters:{'+1/+1':2}});
 const bill=put(s,0,creature('Bristly Bill, Spine Sower','{1}{G}',2,2,'{0}: Double the number of +1/+1 counters on each creature you control.','Legendary Creature — Plant Druid'));
 auto(bill);E.activate(s,0,bill.id,0);both(s);
 assert.equal(mine.counters['+1/+1'],4);assert.equal(foe.counters['+1/+1'],1);
}
console.log('deck-lab standard batch ok');
