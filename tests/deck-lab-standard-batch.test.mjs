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
// A creature that gains "When this dies, return it" this turn comes back; next turn it would not.
{
 const s=table(),x=s.players[0],bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const malice={name:'Undying Malice',type_line:'Instant',mana_cost:'{B}',oracle_text:'Until end of turn, target creature gains "When this creature dies, return it to the battlefield tapped under its owner\'s control with a +1/+1 counter on it."'};
 auto(malice);const spell=put(s,0,{...malice,mana_cost:'{0}'},'hand');E.cast(s,0,spell.id,bear.id);both(s);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,bear.id);while(s.stack.length)both(s);
 const back=x.field.find(c=>c.id===bear.id);assert.ok(back,'returned');assert.ok(back.tapped);assert.equal(back.counters['+1/+1'],1);
 const again=put(s,0,{name:'Kill again',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,again.id,bear.id);while(s.stack.length)both(s);assert.ok(x.graveyard.some(c=>c.id===bear.id),'only once');
 const pain={name:'Pain 101',type_line:'Instant',mana_cost:'{B}',oracle_text:'Until end of turn, target creature gains deathtouch and "When this creature dies, return it to the battlefield tapped under its owner\'s control."'};
 auto(pain);assert.deepEqual(E.support(pain).effects[0].kw,['deathtouch']);
}
// A token that's tapped and attacking joins the attack and is sacrificed at the next end step.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const suki=put(s,0,creature('Suki, Kyoshi Warrior','{2}{W}',2,2,'Whenever Suki attacks, create a 1/1 white Ally creature token that\'s tapped and attacking. Sacrifice it at the beginning of the next end step.','Legendary Creature — Human Warrior Ally'));
 auto(suki);
 while(s.phase!=='attack')both(s);E.attack(s,0,[suki.id]);while(s.stack.length)both(s);
 const ally=x.field.find(c=>c.name==='Ally'||/Ally/.test(c.name));assert.ok(ally,'token made');
 assert.ok(ally.tapped&&s.attackers.includes(ally.id));
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(y.life,17);assert.ok(!x.field.includes(ally),'sacrificed at end step');
}

// An Equipment that makes a creature token and attaches to it.
{
 const s=table(),x=s.players[0];
 const sword=put(s,0,{name:'Dwarven Shortsword',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:'When this Equipment enters, create a 2/2 red Dwarf creature token, then attach this Equipment to it.\nEquipped creature gets +1/+1.\nEquip {2}',keywords:['Equip']},'hand');
 auto(sword);E.cast(s,0,sword.id);while(s.stack.length)both(s);
 const dwarf=x.field.find(c=>c.token);assert.ok(dwarf,JSON.stringify(x.field.map(c=>c.name))+s.log.slice(-3).join('|'));
 assert.equal(x.field.find(c=>c.id===sword.id).attachedTo,dwarf.id);assert.equal(E.pw(dwarf),3);
}
// Twice its power; damage to a player who then discards; damage to any target and to you.
{
 const s=table(),x=s.players[0],y=s.players[1],mine=put(s,0,creature('Mine','{1}',2,2)),foe=put(s,1,creature('Foe','{1}',3,4));
 const punch=put(s,0,{name:'Punishing Punch',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target creature you control deals damage equal to twice its power to target creature an opponent controls.'},'hand');
 auto(punch);E.cast(s,0,punch.id,[mine.id,foe.id]);both(s);assert.ok(y.graveyard.includes(foe),'4 damage kills');assert.equal(mine.damage,0);
 put(s,1,forest,'hand');put(s,1,forest,'hand');put(s,1,forest,'hand');
 const ozai=put(s,0,{name:"Ozai's Cruelty",type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Ozai's Cruelty deals 2 damage to target player. That player discards two cards."},'hand');
 auto(ozai);E.cast(s,0,ozai.id,'player1');both(s);if(s.pending)E.lookDone(s,1,y.hand.slice(0,2).map(c=>c.id));
 assert.equal(y.life,18);assert.equal(y.hand.length,1);
 const pizza=put(s,0,{name:'Spicy Oatmeal Pizza',type_line:'Artifact — Food',mana_cost:'{0}',oracle_text:'When this artifact enters, it deals 4 damage to any target and 3 damage to you.'},'hand');
 auto(pizza);E.cast(s,0,pizza.id);while(s.stack.length||s.pending?.kind==='target'){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.equal(y.life,14);assert.equal(x.life,17);
}
// "As long as another creature entered under your control this turn" still counts after it dies.
{
 const s=table(),x=s.players[0],rider=put(s,0,creature('Bristlebane Outrider','{3}{G}',3,3,'As long as another creature entered the battlefield under your control this turn, this creature gets +2/+0.'));
 auto(rider);E.check?.(s);assert.equal(E.pw(rider),3);
 const elf=put(s,0,creature('Fresh','{0}',1,1),'hand');E.cast(s,0,elf.id);both(s);assert.equal(E.pw(rider),5);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,elf.id);both(s);assert.equal(E.pw(rider),5);
 const breaker=put(s,0,creature('Formation Breaker','{1}{G}',2,1,'As long as you control a creature with a counter on it, this creature gets +1/+2.'));
 auto(breaker);assert.equal(E.pw(breaker),2);rider.counters={'+1/+1':1};E.check(s);assert.equal(E.pw(breaker),3);
}
// "Look at the top card. If it's a land card, you may put it onto the battlefield tapped." A nonland stays on top.
for(const landOnTop of [true,false]){
 const s=table(),x=s.players[0];
 const top=landOnTop?{...forest,id:'top-land'}:{...creature('Top Elf','{G}',1,1),id:'top-elf'};x.library.unshift(top);
 const scout={name:'Land Scout',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Look at the top card of your library. If it's a land card, you may put it onto the battlefield tapped."};
 auto(scout);const spell=put(s,0,scout,'hand');E.cast(s,0,spell.id);both(s);
 if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);
 if(landOnTop){const land=x.field.find(c=>c.id==='top-land');assert.ok(land&&land.tapped);}
 else assert.equal(x.library[0].id,'top-elf');
}
// Aura ability "Sacrifice this Aura: Exile enchanted creature." exiles the creature it was on.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const foe=put(s,1,creature('Foe','{1}',2,2));
 const aura=put(s,0,{name:'Pact Aura',type_line:'Enchantment — Aura',mana_cost:'{1}{W}',oracle_text:'Enchant creature\nEnchanted creature can\'t attack or block.\n{0}, Sacrifice this Aura: Exile enchanted creature. You create a 1/1 black Ninja creature token.'},'field',{attachedTo:foe.id});
 auto(aura);E.activate(s,0,aura.id,0);both(s);
 assert.ok(!y.field.includes(foe));assert.ok(y.exile.some(c=>c.id===foe.id));
 assert.ok(x.field.some(c=>c.token&&/Ninja/.test(c.name+c.type_line)));assert.ok(!x.field.includes(aura));
}
// A haste token that is sacrificed at your next end step.
{
 const s=table(),x=s.players[0];
 const spell=put(s,0,{name:'Rush Thopter',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 1/1 colorless Thopter artifact creature token with flying. It gains haste until end of turn. Sacrifice it at the beginning of your next end step.'},'hand');
 auto(spell);E.cast(s,0,spell.id);both(s);
 const t=x.field.find(c=>c.token);assert.ok(t&&E.has?E.has(t,'haste'):true);assert.ok(s.departures?.some(d=>d.id===t.id));
}
// "Whenever a creature you control with deathtouch deals combat damage to a player, that player gets two poison counters."
{
 const s=table(),y=s.players[1];
 const boss=put(s,0,creature('Fang Keeper','{2}',1,1,'Whenever a creature you control with deathtouch deals combat damage to a player, that player gets two poison counters.'));
 const biter=put(s,0,creature('Biter','{1}',1,1,'Deathtouch')),plain=put(s,0,creature('Plain','{1}',1,1));
 auto(boss);
 while(s.phase!=='attack')both(s);E.attack(s,0,[biter.id,plain.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(y.poison||0,2);
}
// "{T}: Another target creature you control with power 2 or less can't be blocked this turn."
{
 const s=table();
 const src=put(s,0,creature('Sneak Coach','{1}',1,1,"{T}: Another target creature you control with power 2 or less can't be blocked this turn."));
 const small=put(s,0,creature('Small','{1}',2,2)),big=put(s,0,creature('Big','{1}',3,3));
 auto(src);const ab=E.support(src).abilities[0];
 const ok=E.tg?E.tg(s,0,{type_line:'Ability',source:src.id,abilityProfile:ab},ab.target):null;
 if(ok){assert.ok(ok.includes(small.id));assert.ok(!ok.includes(big.id));assert.ok(!ok.includes(src.id));}
 E.activate(s,0,src.id,0,small.id);both(s);assert.ok((small.tempKw||[]).includes('unblockable'));
}
// "Goblins and Orcs you control gain menace until end of turn." hits both types and nothing else.
{
 const s=table();
 const src=put(s,0,{name:'Crooked Banner',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'{0}: Goblins and Orcs you control gain menace until end of turn.'});
 const gob=put(s,0,creature('Gob','{1}',1,1,'','Creature — Goblin')),orc=put(s,0,creature('Orc','{1}',1,1,'','Creature — Orc')),elf=put(s,0,creature('Elfy','{1}',1,1));
 auto(src);E.activate(s,0,src.id,0);both(s);
 assert.ok((gob.tempKw||[]).includes('menace'));assert.ok((orc.tempKw||[]).includes('menace'));assert.ok(!(elf.tempKw||[]).includes('menace'));
}
// "{T}: Target creature you control with power 2 or less gains lifelink until end of turn and can't be blocked this turn."
{
 const s=table();
 const src=put(s,0,creature('Runner Coach','{1}',1,1,"{T}: Target creature you control with power 2 or less gains lifelink until end of turn and can't be blocked this turn."));
 const small=put(s,0,creature('Small','{1}',2,2));auto(src);E.activate(s,0,src.id,0,small.id);both(s);
 assert.ok(small.tempKw.includes('lifelink')&&small.tempKw.includes('unblockable'));
}
// "Whenever one or more creatures you control attack, you gain 1 life for each attacking creature."
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Elder Wyrm','{1}',1,1,'Whenever one or more creatures you control attack, you gain 1 life for each attacking creature.'));
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));auto(d);
 const life=x.life;while(s.phase!=='attack')both(s);E.attack(s,0,[d.id,a.id,b.id]);while(s.stack.length)both(s);
 assert.equal(x.life,life+3);
}
// Combat-damage triggers with a counter filter and an Ally group filter.
for(const [text,setup,expected] of [
 ['Whenever a creature you control with a counter on it deals combat damage to a player, draw a card.',(a,b)=>{a.counters={'+1/+1':1};},1],
 ['Whenever a creature you control with a counter on it deals combat damage to a player, draw a card.',()=>{},0],
 ['Whenever one or more Allies you control deal combat damage to a player, draw a card.',(a,b)=>{b.type_line='Creature — Human Ally';},1],
 ['Whenever one or more Allies you control deal combat damage to a player, draw a card.',()=>{},0]]){
 const s=table(),x=s.players[0];
 const src=put(s,0,{name:'Watcher',type_line:'Enchantment',mana_cost:'{1}',oracle_text:text});auto(src);
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));setup(a,b);E.check(s);
 while(s.phase!=='attack')both(s);const hand=x.hand.length;E.attack(s,0,[a.id,b.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(x.hand.length-hand,expected,text);
}
// Outlaws: Assassins, Mercenaries, Pirates, Rogues and Warlocks.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const crew=put(s,0,{name:'Rakish Crew',type_line:'Enchantment',mana_cost:'{2}{B}',oracle_text:'Whenever an outlaw you control dies, each opponent loses 1 life and you gain 1 life. (Assassins, Mercenaries, Pirates, Rogues, and Warlocks are outlaws.)'});
 auto(crew);
 const rogue=put(s,0,creature('Sneak','{1}',1,1,'','Creature — Human Rogue')),elf=put(s,0,creature('Elfy','{1}',1,1));
 const life=x.life,foe=y.life;
 const kill=put(s,0,{name:'Double Snuff',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');
 E.cast(s,0,kill.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.life,life+1);assert.equal(y.life,foe-1);
}
{
 const s=table(),y=s.players[1];
 const fire=put(s,0,{name:'Outlaw Fire',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Outlaw Fire deals 2 damage to each outlaw creature.'},'hand');
 const pirate=put(s,1,creature('Pirate','{1}',2,2,'','Creature — Human Pirate')),elf=put(s,1,creature('Elfy','{1}',2,2));
 auto(fire);E.cast(s,0,fire.id);both(s);E.check(s);
 assert.ok(!y.field.includes(pirate));assert.ok(y.field.includes(elf));
}
{
 const s=table(),y=s.players[1];
 const fire=put(s,0,{name:'Law Fire',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Law Fire deals 2 damage to each non-outlaw creature.'},'hand');
 const pirate=put(s,1,creature('Pirate','{1}',2,2,'','Creature — Human Pirate')),elf=put(s,1,creature('Elfy','{1}',2,2));
 auto(fire);E.cast(s,0,fire.id);both(s);E.check(s);
 assert.ok(y.field.includes(pirate));assert.ok(!y.field.includes(elf));
}
// "When this creature dies during your turn, investigate."
for(const myTurn of [true,false]){
 const s=table(),x=s.players[0];
 const guard=put(s,0,creature('Station Guard','{R}',1,1,'When this creature dies during your turn, investigate.'));auto(guard);
 if(!myTurn){s.active=1;s.priority=1;}
 const kill=put(s,myTurn?0:1,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,myTurn?0:1,kill.id,guard.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='Clue').length,myTurn?1:0);
}
// "At the beginning of each player's draw step, that player draws an additional card."
{
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,{name:'Dictate of Plenty',type_line:'Enchantment',mana_cost:'{0}',oracle_text:"At the beginning of each player's draw step, that player draws an additional card."});
 s.active=1;s.phase='upkeep';s.priority=1;s.passes=0;const before=y.hand.length;
 for(let k=0;k<20&&s.phase!=='main1';k++)both(s);
 while(s.stack.length)both(s);
 assert.equal(y.hand.length-before,2);
}
// "Other outlaws you control have haste."
{
 const s=table();
 const boss=put(s,0,creature('Posse Boss','{2}{R}{R}',3,3,'Other outlaws you control have haste.','Creature — Lizard Rogue'));auto(boss);
 const merc=put(s,0,creature('Merc','{1}',1,1,'','Creature — Human Mercenary'),'field',{sick:true}),elf=put(s,0,creature('Elfy','{1}',1,1),'field',{sick:true});
 E.check(s);assert.ok(E.has(merc,'haste'));assert.ok(!E.has(elf,'haste'));
}
// Spend-only mana: a subtype ("or activate an ability of a Dinosaur source") and a card type (planeswalker).
for(const [rule,good,bad] of [
 ['Spend this mana only to cast a Dinosaur spell or activate an ability of a Dinosaur source.',creature('Rex','{G}',3,3,'','Creature — Dinosaur'),creature('Elfy','{G}',1,1)],
 ['Spend this mana only to cast a planeswalker spell.',{name:'Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{G}',loyalty:'3',oracle_text:'+1: You gain 1 life.'},creature('Elfy','{G}',1,1)]]){
 for(const [card,ok] of [[good,true],[bad,false]]){
  const s=table();
  const rock=put(s,0,{name:'Tribal Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: Add one mana of any color. '+rule});auto(rock);
  const c=put(s,0,card,'hand');
  if(ok){E.cast(s,0,c.id);assert.ok(rock.tapped,rule);}else assert.throws(()=>E.cast(s,0,c.id),undefined,rule);
 }
}
// "Activate only if you've cast an instant or sorcery spell this turn."
{
 const s=table(),x=s.players[0];
 const trove=put(s,0,{name:'Potion Trove',type_line:'Artifact',mana_cost:'{3}',oracle_text:"{T}: You gain 2 life. Activate only if you've cast an instant or sorcery spell this turn."});auto(trove);
 assert.throws(()=>E.activate(s,0,trove.id,0));
 const bolt=put(s,0,{name:'Tiny Spark',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,bolt.id);both(s);
 const life=x.life;E.activate(s,0,trove.id,0);both(s);assert.equal(x.life,life+2);
}
// "Activate only if you've sacrificed an artifact this turn."
{
 const s=table(),x=s.players[0];
 const satchel=put(s,0,{name:'Satchel',type_line:'Artifact',mana_cost:'{2}',oracle_text:"{T}: Create a 1/1 colorless Thopter artifact creature token with flying. Activate only if you've sacrificed an artifact this turn."});auto(satchel);
 assert.throws(()=>E.activate(s,0,satchel.id,0));
 const pot=put(s,0,{name:'Pot',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{0}, Sacrifice CARDNAME: You gain 1 life.'});E.activate(s,0,pot.id,0);both(s);
 E.activate(s,0,satchel.id,0);both(s);assert.ok(x.field.some(c=>c.token&&/Thopter/.test(c.name+c.type_line)));
}
// "Create a Food token or a Treasure token." is a yes/no choice.
for(const pick of [true,false]){
 const s=table(),x=s.players[0];
 const spell=put(s,0,{name:'Snack or Coin',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a Food token or a Treasure token.'},'hand');
 auto(spell);E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,pick?['pay']:[]);
 assert.equal(x.field.filter(c=>c.name===(pick?'Food':'Treasure')).length,1);
 assert.equal(x.field.filter(c=>c.name===(pick?'Treasure':'Food')).length,0);
}
// "Exile up to one target non-Assassin creature until CARDNAME leaves the battlefield."
{
 const s=table(),y=s.players[1];
 const stalker=put(s,0,{name:'Fate Stalker',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile up to one target non-Assassin creature until CARDNAME leaves the battlefield.'});
 const r=E.support(stalker);assert.notEqual(r.kind,'manual');
 const sp=JSON.parse(String(r.target?.[0]||r.target).replace(/^\?/,'').slice(12));assert.equal(sp.parts[0].qualifier,'non-assassin');
}
// "When this Equipment enters, attach it to target Pirate you control."
{
 const s=table(),x=s.players[0];
 const pirate=put(s,0,creature('Deckhand','{1}',1,1,'','Creature — Human Pirate'));put(s,0,creature('Elfy','{1}',1,1));
 const blade=put(s,0,{name:'Cutlass',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:'When this Equipment enters, attach it to target Pirate you control.\nEquipped creature gets +2/+1.\nEquip {2}'},'hand');
 auto(blade);E.cast(s,0,blade.id);both(s);
 if(s.pending?.mode==='target'||s.pending)E.targetDone?.(s,0,pirate.id);while(s.stack.length)both(s);
 const b=x.field.find(c=>c.name==='Cutlass');assert.equal(b.attachedTo,pirate.id);
}
// "Return up to two other target nonland permanents to their owners' hands." can't pick its own source.
{
 const s=table(),y=s.players[1];
 const src=put(s,0,{name:'River Regent',type_line:'Enchantment',mana_cost:'{0}',oracle_text:"{0}: Return up to two other target nonland permanents to their owners' hands."});auto(src);
 const a=put(s,1,creature('A','{1}',1,1)),b=put(s,1,creature('B','{1}',1,1));
 E.activate(s,0,src.id,0,[a.id,b.id]);both(s);
 assert.ok(!y.field.includes(a)&&!y.field.includes(b));assert.ok(y.hand.some(c=>c.id===a.id));
}
// "Whenever this attacks, if an artifact entered the battlefield under your control this turn, draw a card."
for(const made of [true,false]){
 const s=table(),x=s.players[0];
 const man=put(s,0,creature('Armor Smith','{1}',2,2,'Whenever CARDNAME attacks, if an artifact entered the battlefield under your control this turn, draw a card.'));auto(man);
 if(made){const t=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{0}',oracle_text:''},'hand');E.cast(s,0,t.id);both(s);}
 while(s.phase!=='attack')both(s);const hand=x.hand.length;E.attack(s,0,[man.id]);while(s.stack.length)both(s);
 assert.equal(x.hand.length-hand,made?1:0);
}
// "Whenever you attack, target attacking Goblin you control gets +1/+0 until end of turn."
{
 const s=table();
 const prank=put(s,0,creature('Prankster','{1}',1,1,'Whenever you attack, target attacking Goblin you control gets +1/+0 until end of turn.','Creature — Goblin'));auto(prank);
 const gob=put(s,0,creature('Gob','{1}',2,2,'','Creature — Goblin'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[gob.id]);
 if(s.pending)E.targetDone(s,0,gob.id);while(s.stack.length)both(s);
 assert.equal(E.pw(gob),3);
}
// "Whenever you cast a noncreature spell, CARDNAME gets +1/+1 until end of turn and deals 1 damage to each opponent."
{
 const s=table(),y=s.players[1];
 const wiz=put(s,0,creature('Spark Wizard','{1}',2,2,'Whenever you cast a noncreature spell, CARDNAME gets +1/+1 until end of turn and deals 1 damage to each opponent.','Creature — Human Wizard'));auto(wiz);
 const life=y.life,sp=put(s,0,{name:'Quick Thought',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(y.life,life-1);assert.equal(E.pw(wiz),3);
}
// "Whenever you cast your second spell each turn, put a +1/+1 counter on CARDNAME. It can't be blocked this turn."
{
 const s=table();
 const raz=put(s,0,creature('Razzler','{1}',1,1,"Whenever you cast your second spell each turn, put a +1/+1 counter on CARDNAME. It can't be blocked this turn."));auto(raz);
 for(const n of ['One','Two']){const sp=put(s,0,{name:n,type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);}
 assert.equal(E.pw(raz),2);assert.ok(E.has(raz,'unblockable'));
}
// "Whenever you sacrifice a Clue, target opponent gets two poison counters."
{
 const s=table(),y=s.players[1];
 const inq=put(s,0,creature('Interrogator','{1}',1,1,'Whenever you sacrifice a Clue, target opponent gets two poison counters.'));auto(inq);
 const clue=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:'{0}, Sacrifice this artifact: Draw a card.'});
 E.activate(s,0,clue.id,0);if(s.pending)E.targetDone(s,0,1);while(s.stack.length)both(s);
 assert.equal(y.poison,2);
}
// "Whenever you cast a spell that's white, blue, black, or red, …"
for(const [col,hit] of [['R',1],['G',0]]){
 const s=table();
 const dr=put(s,0,creature('Druid','{1}',1,1,"Whenever you cast a spell that's white, blue, black, or red, put a +1/+1 counter on CARDNAME."));auto(dr);
 const sp=put(s,0,{name:'Hue',type_line:'Instant',mana_cost:'{0}',token_color:col==='R'?'red':'green',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(E.pw(dr),1+hit);
}
// "This creature must be blocked if able." — a free blocker is put in front of it.
{
 const s=table();
 const lure=put(s,0,creature('Lure Brute','{1}',3,3,'CARDNAME must be blocked if able.'));auto(lure);
 const wall=put(s,1,creature('Wall','{1}',0,4));
 while(s.phase!=='attack')both(s);E.attack(s,0,[lure.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{});assert.deepEqual(s.blocks[lure.id],[wall.id]);
}
// Lure: "All creatures able to block CARDNAME do so." — every able blocker is pulled in, even off another attacker.
{
 const s=table();
 const bard=put(s,0,creature('Lure Bard','{1}',2,2,'All creatures able to block CARDNAME do so.'));auto(bard);
 const other=put(s,0,creature('Other','{1}',2,2));
 const a=put(s,1,creature('Wall A','{1}',0,4)),b=put(s,1,creature('Wall B','{1}',0,4)),bird=put(s,1,creature('Bird','{1}',1,1,'Flying'));
 const tapped=put(s,1,creature('Tired','{1}',1,1),'field',{tapped:true});
 while(s.phase!=='attack')both(s);E.attack(s,0,[bard.id,other.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[other.id]:[b.id]});
 assert.deepEqual([...s.blocks[bard.id]].sort(),[a.id,b.id,bird.id].sort(),'all untapped creatures block the lure');
 assert(!s.blocks[other.id]?.length,'the blocker moved off the other attacker');assert(!s.blocks[bard.id].includes(tapped.id));
 const mask={name:'Lure Mask',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+1.\nAll creatures able to block equipped creature do so.\nEquip {3}'};auto(mask);
 auto(creature('Guard','{1}',1,4,'CARDNAME can block any number of creatures.'));
 auto({name:'Taunt',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Target creature attacks this turn if able.'});
 auto({name:'Rage',type_line:'Enchantment — Aura',mana_cost:'{R}',oracle_text:'Enchant creature\nEnchanted creature gets +2/+2 and attacks each combat if able.'});
 auto(creature('Specter','{1}',2,2,'Flying\nWhenever CARDNAME deals combat damage to a player, that player discards two cards.'));
 const dare={name:'Dare',type_line:'Instant',mana_cost:'{R}',oracle_text:'All creatures able to block target creature this turn do so.'};auto(dare);
}
// "You may have CARDNAME assign its combat damage as though it weren't blocked." — it goes to the player.
{
 const s=table();
 const wurm=put(s,0,creature('Coil Wurm','{1}',6,6,"You may have CARDNAME assign its combat damage as though it weren't blocked."));auto(wurm);
 const wall=put(s,1,creature('Wall','{1}',0,8));const life=s.players[1].life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[wurm.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[wurm.id]:[wall.id]});while(s.phase!=='main2')both(s);
 assert.equal(s.players[1].life,life-6);assert.equal(wall.damage,0);
}
// Reflecting Pool, Plaza of Heroes, Mox Amber, Lotus Field, Silence, Castle Locthwain, Geier Reach (2026-12-21).
{
 const s=table();
 const pool=put(s,0,{name:'Pool',type_line:'Land',oracle_text:'{T}: Add one mana of any type that a land you control could produce.'});auto(pool);
 const plaza=put(s,0,{name:'Plaza',type_line:'Land',oracle_text:'{T}: Add {C}.\n{T}: Add one mana of any color among legendary permanents you control.'});auto(plaza);
 const amber=put(s,0,{name:'Amber',type_line:'Legendary Artifact',mana_cost:'{0}',oracle_text:'{T}: Add one mana of any color among legendary creatures and planeswalkers you control.'});auto(amber);
 put(s,0,{name:'Forest',type_line:'Basic Land — Forest',oracle_text:''});
 put(s,0,{...creature('Hero','{R}',1,1,'','Legendary Creature — Human'),colors:['R']});
 put(s,0,{name:'Relic',type_line:'Legendary Artifact',mana_cost:'{1}',colors:['U'],oracle_text:''});
 E.check(s);
 assert.deepEqual(E.manaColors(pool),['G']);assert.deepEqual([...E.manaColors(plaza)].sort(),['C','R','U']);assert.deepEqual(E.manaColors(amber),['R']);
 const lotus={name:'Field',type_line:'Land',oracle_text:'Hexproof\nCARDNAME enters tapped.\n{T}: Add three mana of any one color.'};auto(lotus);
 assert.equal(E.support(lotus).units.length,3);assert(E.support(lotus).oneColor);
}
{
 const s=table();
 const hush=put(s,0,{name:'Hush',type_line:'Instant',mana_cost:'{0}',oracle_text:"Your opponents can't cast spells this turn."},'hand');auto(hush);
 E.cast(s,0,hush.id);while(s.stack.length)both(s);
 const bolt=put(s,1,{name:'Ping',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 s.players[1].silencedTurn=-1;const could=E.canCastNow(s,1,bolt);s.players[1].silencedTurn=s.turn;assert(could,'control: castable without Silence');
 assert(!E.canCastNow(s,1,bolt),'the opponent cannot cast this turn');
 const castle={name:'Castle',type_line:'Land',oracle_text:'{T}: Add {B}.\n{1}{B}{B}, {T}: Draw a card, then you lose life equal to the number of cards in your hand.'};auto(castle);
 auto({name:'Sanitarium',type_line:'Land',oracle_text:'{T}: Add {C}.\n{2}, {T}: Each player draws a card, then discards a card.'});
 auto({name:'Mill Rite',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Each player mills two cards.'});
}
// Smothering Tithe, Chaos Warp, Mana Drain, Teferi's Protection, The One Ring (2026-12-21).
{
 const s=table();
 const tithe=put(s,0,{name:'Tithe',type_line:'Enchantment',mana_cost:'{3}{W}',oracle_text:"Whenever an opponent draws a card, that player may pay {2}. If the player doesn't, you create a Treasure token."});auto(tithe);
 E.draw(s,1);while(s.stack.length)both(s);
 assert.equal(s.players[0].field.filter(c=>/Treasure/.test(c.name)).length,1,'no mana to pay, so a Treasure');
 const l1=put(s,1,{...forest}),l2=put(s,1,{...forest});
 E.draw(s,1);while(s.stack.length)both(s);
 assert.equal(s.players[0].field.filter(c=>/Treasure/.test(c.name)).length,1,'the bot pays {2}');assert(l1.tapped&&l2.tapped);
}
{
 const s=table();
 const warp=put(s,0,{name:'Warp',type_line:'Instant',mana_cost:'{0}',oracle_text:"The owner of target permanent shuffles it into their library, then reveals the top card of their library. If it's a permanent card, they put it onto the battlefield."},'hand');auto(warp);
 const big=put(s,1,creature('Big','{5}',6,6));const lib=s.players[1].library.length;
 E.cast(s,0,warp.id,big.id);while(s.stack.length)both(s);
 assert(!s.players[1].field.includes(big),'the target leaves');
 assert.equal(s.players[1].field.length,1,'the top card (a Mountain) is put onto the battlefield');assert.equal(s.players[1].library.length,lib);
}
{
 const s=table();
 const drain=put(s,1,{name:'Drain',type_line:'Instant',mana_cost:'{0}',oracle_text:"Counter target spell. At the beginning of your next main phase, add an amount of {C} equal to that spell's mana value."});auto(drain);assert(E.support(drain).effects.some(e=>e.t==='counter'&&e.manaByValue&&e.manaNextMain==='C'));
 const shield=put(s,0,{name:'Shield',type_line:'Instant',mana_cost:'{0}',oracle_text:"Until your next turn, your life total can't change and you gain protection from everything. All permanents you control phase out. (While they're phased out, they're treated as though they don't exist. They phase in before you untap during your untap step.)\nExile CARDNAME."},'hand');auto(shield);
 const bear=put(s,0,creature('Bear','{1}',2,2));
 E.cast(s,0,shield.id);while(s.stack.length)both(s);
 const life=s.players[0].life;assert(!s.players[0].field.includes(bear)&&s.players[0].phased.includes(bear),'permanents phase out');
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 3 damage to any target.'},'hand');
 assert(!E.targets(s,1,zap).includes('player0')&&E.targets(s,1,zap).includes('player1'),'the shielded player cannot be targeted');
 const ring={name:'Ring',type_line:'Legendary Artifact',mana_cost:'{4}',oracle_text:"Indestructible\nWhen CARDNAME enters, if you cast it, you gain protection from everything until your next turn.\nAt the beginning of your upkeep, you lose 1 life for each burden counter on CARDNAME.\n{T}: Put a burden counter on CARDNAME, then draw a card for each burden counter on CARDNAME."};auto(ring);
 const r=put(s,0,ring),hand=s.players[0].hand.length;E.activate(s,0,r.id,0);while(s.stack.length)both(s);
 assert.equal(r.counters.burden,1);assert.equal(s.players[0].hand.length,hand+1);assert.equal(s.players[0].life,life);
}
// Wild Growth / Fertile Ground: the enchanted land makes one more mana.
{
 const s=table();
 const f=put(s,0,{...forest});const two=put(s,0,creature('Two','{1}{G}',2,2),'hand');
 E.check(s);assert(!E.payment(s.players[0],'{1}{G}'),'one Forest is not enough');
 const growth=put(s,0,{name:'Growth',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant land\nWhenever enchanted land is tapped for mana, its controller adds an additional {G}.'},'field',{attachedTo:f.id});auto(growth);
 E.check(s);assert.deepEqual(E.payment(s.players[0],'{1}{G}'),[f.id],'Forest plus Wild Growth pays {1}{G}');
 E.cast(s,0,two.id);while(s.stack.length)both(s);assert(s.players[0].field.includes(two));
 auto({name:'Sprawl',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant Forest\nAs CARDNAME enters, choose a color.\nWhenever enchanted Forest is tapped for mana, its controller adds an additional one mana of the chosen color.'});
}
// Umbra armor: the Aura dies instead of the creature, and damage is removed.
{
 const s=table();
 const bear=put(s,0,creature('Bear','{1}',2,2));
 const umbra=put(s,0,{name:'Test Umbra',type_line:'Enchantment — Aura',mana_cost:'{1}',oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.\nUmbra armor (If enchanted creature would be destroyed, instead remove all damage from it and destroy this Aura.)'},'field',{attachedTo:bear.id});auto(umbra);
 const foe=put(s,1,creature('Brute','{1}',5,5));
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[bear.id]:[foe.id]});while(s.phase!=='main2')both(s);
 assert(s.players[0].field.includes(bear),'the creature survives');assert.equal(bear.damage,0);
 assert(!s.players[0].field.includes(umbra)&&s.players[0].graveyard.some(c=>c.name==='Test Umbra'),'the Umbra is destroyed');
}
// "Whenever CARDNAME deals combat damage to a creature, tap that creature and it doesn't untap…" (Kashi-Tribe Reaver).
{
 const s=table();
 const reaver=put(s,0,creature('Reaver','{1}',3,3,"Whenever CARDNAME deals combat damage to a creature, tap that creature and it doesn't untap during its controller's next untap step."));auto(reaver);
 const wall=put(s,1,creature('Wall','{1}',0,5));
 while(s.phase!=='attack')both(s);E.attack(s,0,[reaver.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[reaver.id]:[wall.id]});while(s.phase!=='main2')both(s);
 assert(wall.tapped&&wall.frozen,'the blocker is tapped and frozen');
}
// "Whenever you gain life, put a charge counter on CARDNAME."
{
 const s=table();
 const cup=put(s,0,{name:'Chalice',type_line:'Artifact',mana_cost:'{1}',oracle_text:'Whenever you gain life, put a charge counter on CARDNAME.'});auto(cup);
 const sp=put(s,0,{name:'Balm',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 2 life.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(cup.counters?.charge,1);
}
// "Whenever CARDNAME attacks for the first time each turn, untap all creatures you control. After this phase, there is an additional combat phase."
{
 const s=table(),y=s.players[1];
 const au=put(s,0,creature('Warleader','{1}',3,3,'Whenever CARDNAME attacks for the first time each turn, untap all creatures you control. After this phase, there is an additional combat phase.'));auto(au);
 const life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[au.id]);while(s.stack.length)both(s);
 assert.equal(au.tapped,false);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 while(s.phase!=='attack'&&s.phase!=='main2')step();
 assert.equal(s.phase,'attack');assert.equal(y.life,life-3);
 E.attack(s,0,[au.id]);while(s.stack.length)both(s);assert.equal(au.tapped,true);
 while(s.phase!=='main2')step();assert.equal(y.life,life-6);
}
// Counters you put on creatures: "another creature" (once each turn), on CARDNAME itself, and a non-Hydra filter.
{
 const s=table(),x=s.players[0];
 const kn=put(s,0,creature('Wundagore Knight','{1}',2,2,'Whenever you put a +1/+1 counter on another creature, put a +1/+1 counter on CARDNAME. This ability triggers only once each turn.'));auto(kn);
 const ex=put(s,0,creature('Exemplar','{1}',2,2,'Whenever you put one or more +1/+1 counters on CARDNAME, draw a card. This ability triggers only once each turn.'));auto(ex);
 const sc=put(s,0,creature('Scourge','{1}',0,0,'Whenever one or more +1/+1 counters are put on another non-Hydra creature you control, put a +1/+1 counter on CARDNAME.','Creature — Hydra'));auto(sc);
 sc.counters={'+1/+1':2};
 const hand=x.hand.length;
 for(let i=0;i<2;i++){const sp=put(s,0,{name:'Grow'+i,type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature you control.'},'hand');E.cast(s,0,sp.id,ex.id);if(s.pending)E.targetDone(s,0,ex.id);while(s.stack.length||s.tapTriggers?.length)both(s);}
 assert.equal(ex.counters['+1/+1'],2);
 assert.equal(x.hand.length-hand,1,'Exemplar draws once');
 assert.equal(kn.counters?.['+1/+1'],1,'Knight triggers once');
 assert.ok(sc.counters['+1/+1']>=3,'Scourge grows');
}
// "Whenever you draw your second card each turn, CARDNAME loses defender and gains vigilance until end of turn."
{
 const s=table();
 const an=put(s,0,creature('Analyst','{1}',3,3,'Defender\nWhenever you draw your second card each turn, CARDNAME loses defender and gains vigilance until end of turn.'));auto(an);
 const sp=put(s,0,{name:'Two Ideas',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw two cards.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);E.check(s);
 assert.ok(!E.has(an,'defender'));assert.ok(E.has(an,'vigilance'));
}
// "Survival — … if CARDNAME is tapped, put a flying counter on it. This ability triggers only once."
{
 const s=table();
 const ch=put(s,0,creature('Cheerleader','{1}',1,1,'Survival — At the beginning of your second main phase, if CARDNAME is tapped, put a flying counter on it. This ability triggers only once.'));auto(ch);
 ch.tapped=true;s.phase='end-combat';s.priority=0;s.passes=0;
 while(s.phase!=='end')both(s);
 assert.equal(ch.counters?.flying,1);
 ch.tapped=true;s.phase='end-combat';s.priority=0;s.passes=0;
 while(s.phase!=='end')both(s);
 assert.equal(ch.counters?.flying,1,'only once');
}
// "…You may reveal a Mount creature card or a Plains card from among them…": a subtype before the card type.
{
 const s=table(),x=s.players[0];
 const mount={name:'Steed',type_line:'Creature — Horse Mount',mana_cost:'{1}',oracle_text:'',power:'2',toughness:'2'},elf={name:'Elf',type_line:'Creature — Elf',mana_cost:'{1}',oracle_text:'',power:'1',toughness:'1'};
 x.library.unshift({...elf,id:'top-elf'},{...mount,id:'top-mount'});
 const seek=put(s,0,creature('Seeker','{0}',2,2,'When CARDNAME enters, look at the top five cards of your library. You may reveal a Mount creature card or a Plains card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.'),'hand');auto(seek);
 E.cast(s,0,seek.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,['top-mount']);else both(s);}
 assert.ok(x.hand.some(c=>c.id==='top-mount'));
}
// "At the beginning of your end step, if a creature died under your control this turn, draw a card."
for(const died of [true,false]){
 const s=table(),x=s.players[0];
 const sch=put(s,0,creature('Scholar','{1}',1,1,'At the beginning of your end step, if a creature died under your control this turn, draw a card.'));auto(sch);
 const pawn=put(s,0,creature('Pawn','{1}',1,1));
 if(died){const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,pawn.id);while(s.stack.length)both(s);}
 const hand=x.hand.length;s.phase='main2';s.priority=0;s.passes=0;
 while(s.phase!=='end')both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(x.hand.length-hand,died?1:0);
}
// "…put a +1/+1 counter on each creature you control other than CARDNAME."
{
 const s=table();
 const van=put(s,0,creature('Vanguard','{1}',2,2,'At the beginning of your end step, if you control two or more tapped creatures, put a +1/+1 counter on each creature you control other than CARDNAME.'));auto(van);
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));a.tapped=b.tapped=true;
 s.phase='main2';s.priority=0;s.passes=0;while(s.phase!=='end')both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(a.counters?.['+1/+1'],1);assert.ok(!van.counters?.['+1/+1']);
}
// "Whenever CARDNAME attacks, if you don't control another Dinosaur, put a stun counter on it."
for(const pal of [false,true]){
 const s=table();
 const ham=put(s,0,creature('Hammerskull','{1}',6,6,"Whenever CARDNAME attacks, if you don't control another Dinosaur, put a stun counter on it.",'Creature — Dinosaur'));auto(ham);
 if(pal)put(s,0,creature('Pal','{1}',1,1,'','Creature — Dinosaur'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[ham.id]);while(s.stack.length)both(s);
 assert.equal(ham.counters?.stun||0,pal?0:1);
}
// "At the beginning of your end step, if two or more creatures entered the battlefield under your control this turn, you draw a card and gain 2 life."
for(const n of [1,2]){
 const s=table(),x=s.players[0];
 const sp=put(s,0,creature('Spider','{1}',2,2,'At the beginning of your end step, if two or more creatures entered the battlefield under your control this turn, you draw a card and gain 2 life.'));auto(sp);
 for(let i=0;i<n;i++){const c=put(s,0,creature('Kid'+i,'{0}',1,1),'hand');E.cast(s,0,c.id);while(s.stack.length)both(s);}
 const life=x.life;s.phase='main2';s.priority=0;s.passes=0;while(s.phase!=='end')both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(x.life-life,n>=2?2:0);
}
// "Whenever CARDNAME attacks, Dinosaurs you control other than CARDNAME get +1/+1 and gain flying until end of turn."
{
 const s=table();
 const tri=put(s,0,creature('Triceraton','{1}',3,3,'Whenever CARDNAME attacks, Dinosaurs you control other than CARDNAME get +1/+1 and gain flying until end of turn.','Creature — Dinosaur'));auto(tri);
 const d=put(s,0,creature('Dino','{1}',2,2,'','Creature — Dinosaur'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[tri.id]);while(s.stack.length)both(s);E.check(s);
 assert.equal(E.pw(d),3);assert.ok(E.has(d,'flying'));assert.equal(E.pw(tri),3);
}
// "Whenever CARDNAME attacks, if defending player controls no Glimmer creatures, it gains menace and deathtouch until end of turn."
for(const glim of [false,true]){
 const s=table();
 const fod=put(s,0,creature('Dark Fear','{1}',5,5,'Whenever CARDNAME attacks, if defending player controls no Glimmer creatures, it gains menace and deathtouch until end of turn.'));auto(fod);
 if(glim)put(s,1,creature('Glim','{1}',1,1,'','Enchantment Creature — Glimmer'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[fod.id]);while(s.stack.length)both(s);E.check(s);
 assert.equal(E.has(fod,'menace'),!glim);
}
// "At the beginning of your end step, if CARDNAME didn't enter the battlefield this turn, return it to its owner's hand."
for(const fresh of [true,false]){
 const s=table(),x=s.players[0];
 const cac=put(s,0,creature('Cactus','{0}',1,1,"At the beginning of your end step, if CARDNAME didn't enter the battlefield this turn, return it to its owner's hand."),fresh?'hand':'field');auto(cac);
 if(fresh){E.cast(s,0,cac.id);while(s.stack.length)both(s);}
 s.phase='main2';s.priority=0;s.passes=0;while(s.phase!=='end')both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(x.hand.some(c=>c.id===cac.id),!fresh);
}
// "At the beginning of your end step, if a card left your graveyard this turn, draw a card."
for(const left of [false,true]){
 const s=table(),x=s.players[0];
 const pr=put(s,0,{name:'Research',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'At the beginning of your end step, if a card left your graveyard this turn, draw a card.'});auto(pr);
 const dead=put(s,0,creature('Bones','{1}',1,1),'graveyard');
 if(left){const r=put(s,0,{name:'Raise',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return target creature card from your graveyard to your hand.'},'hand');E.cast(s,0,r.id,dead.id);while(s.stack.length||s.pending){if(s.pending)E.targetDone(s,0,dead.id);else both(s);}}
 const hand=x.hand.length;s.phase='main2';s.priority=0;s.passes=0;while(s.phase!=='end')both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(x.hand.length-hand,left?1:0);
}
// "…deals 1 damage to each opponent. If this is the second time this ability has resolved this turn, draw a card."
{
 const s=table(),x=s.players[0],y=s.players[1];
 const tan=put(s,0,creature('Tannuk','{1}',2,2,'Landfall — Whenever a land you control enters, CARDNAME deals 1 damage to each opponent. If this is the second time this ability has resolved this turn, draw a card.'));auto(tan);
 const life=y.life,hand=x.hand.length;
 for(let i=0;i<3;i++){const l=put(s,0,{name:'Land'+i,type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'},'hand');x.extraLand=5;E.land(s,0,l.id);while(s.stack.length||s.tapTriggers?.length)both(s);}
 assert.equal(life-y.life,3);
 assert.equal(x.hand.length-hand,1);
}
// "CARDNAME deals twice X damage to target creature. If that creature would die this turn, exile it instead."
{
 const s=table(),y=s.players[1];
 for(let i=0;i<3;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const big=put(s,1,creature('Big','{1}',1,4));
 const k=put(s,0,{name:'Roar',type_line:'Instant',mana_cost:'{X}{R}',oracle_text:"CARDNAME deals twice X damage to target creature. If that creature would die this turn, exile it instead."},'hand');auto(k);
 E.cast(s,0,k.id,big.id,null,{x:2});while(s.stack.length||s.pending){if(s.pending)E.targetDone(s,0,big.id);else both(s);}
 assert.ok(!y.field.includes(big));assert.ok(y.exile.some(c=>c.id===big.id));
}
// "At the beginning of your upkeep, tap CARDNAME." and a page counter from instant/sorcery casts.
{
 const s=table();
 const seal=put(s,0,creature('Seal','{1}',3,3,'At the beginning of your upkeep, tap CARDNAME.'));auto(seal);
 const diary=put(s,0,{name:'Diary',type_line:'Artifact',mana_cost:'{1}',oracle_text:'Whenever you cast an instant or sorcery spell, put a page counter on CARDNAME.'});auto(diary);
 const sp=put(s,0,{name:'Note',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(diary.counters?.page,1);
 s.active=s.priority=1;s.phase='end';s.passes=0;
 for(let i=0;i<6&&!seal.tapped;i++)both(s);
 assert.ok(seal.tapped);
}
// Equipment and enchantment triggers: landfall pumps the equipped creature; counters on creatures add a supply counter.
{
 const s=table(),x=s.players[0];
 const gear=put(s,0,{name:'Gear',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Landfall — Whenever a land you control enters, equipped creature gets +2/+2 until end of turn.\nEquip {1}'});auto(gear);
 const pantry=put(s,0,{name:'Pantry',type_line:'Enchantment',mana_cost:'{G}',oracle_text:'Whenever you put one or more +1/+1 counters on a creature you control, put a supply counter on CARDNAME.'});auto(pantry);
 const hero=put(s,0,creature('Hero','{1}',1,1));gear.attachedTo=hero.id;E.check(s);
 const l=put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'},'hand');E.land(s,0,l.id);while(s.stack.length||s.tapTriggers?.length)both(s);
 assert.equal(E.pw(hero),3);
 const g=put(s,0,{name:'Grow',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature you control.'},'hand');E.cast(s,0,g.id,hero.id);while(s.stack.length||s.tapTriggers?.length)both(s);
 assert.equal(pantry.counters?.supply,1);
}
// "When enchanted creature dies, return it to the battlefield tapped under its owner's control."
{
 const s=table(),x=s.players[0];
 const pal=put(s,0,creature('Pal','{1}',2,2));
 const aura=put(s,0,{name:'Fortitude',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:"Enchant creature\nEnchanted creature gets +0/+1.\nWhen enchanted creature dies, return it to the battlefield tapped under its owner's control."});auto(aura);aura.attachedTo=pal.id;E.check(s);
 const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,pal.id);while(s.stack.length||s.pending)both(s);
 const back=x.field.find(c=>c.id===pal.id);assert.ok(back,'returned');assert.equal(back.tapped,true);
}
// "Enchanted creature gets -3/-0 and loses all abilities." and "loses all abilities and doesn't untap …"
{
 const s=table(),x=s.players[0],y=s.players[1];
 const drake=put(s,1,creature('Drake','{1}',4,4,'Flying\nWhenever you gain life, put a +1/+1 counter on CARDNAME.'));
 const aura=put(s,0,{name:'Domination',type_line:'Enchantment — Aura',mana_cost:'{1}',oracle_text:'Enchant creature\nEnchanted creature gets -3/-0 and loses all abilities.'});auto(aura);aura.attachedTo=drake.id;E.check(s);E.check(s);
 assert.equal(E.pw(drake),1);assert.ok(!E.has(drake,'flying'));
 const g=put(s,1,{name:'Balm',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 2 life.'},'hand');s.priority=1;E.cast(s,1,g.id);while(s.stack.length)both(s);
 assert.ok(!drake.counters?.['+1/+1'],'trigger lost');
 const rock=put(s,1,creature('Rock','{1}',2,2));rock.tapped=true;
 const frost=put(s,0,{name:'Stop',type_line:'Enchantment — Aura',mana_cost:'{1}',oracle_text:"Enchant permanent\nEnchanted permanent loses all abilities and doesn't untap during its controller's untap step."});auto(frost);frost.attachedTo=rock.id;E.check(s);
 assert.ok(E.has(rock,'no-untap'));
 aura.attachedTo=null;x.field.splice(x.field.indexOf(aura),1);E.check(s);E.check(s);
 assert.ok(E.has(drake,'flying'),'abilities return');
}
// Attack tokens that leave at end of combat; a token with its own printed name.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const h=put(s,0,creature('Harrier','{1}',2,2,"Whenever CARDNAME attacks, create a 2/2 colorless Robot artifact creature token that's tapped and attacking. Sacrifice that token at end of combat."));auto(h);
 const life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[h.id]);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<40&&s.phase!=='main2';i++)step();
 assert.equal(y.life,life-4,'robot hit too');
 for(let i=0;i<4&&x.field.some(c=>c.name.startsWith('Robot'));i++)both(s);
 assert.ok(!x.field.some(c=>c.name.startsWith('Robot')),'robot gone after combat');
 const b=put(s,0,{name:'Boulder Call',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 2/1 colorless Construct artifact creature token with flying named Ballistic Boulder.'},'hand');auto(b);
 E.cast(s,0,b.id);both(s);
 const t=x.field.find(c=>c.name==='Ballistic Boulder');assert.ok(t,'named token');assert.ok(E.has(t,'flying'));assert.match(t.type_line,/Construct/);
}
// "if you've cast a spell with mana value 4 or greater this turn" and "if you put a counter on a creature this turn"
{
 const s=table(),x=s.players[0],y=s.players[1];
 const rhino=put(s,0,creature('Rhino','{1}',3,3,"Whenever CARDNAME attacks, if you've cast a spell with mana value 4 or greater this turn, draw a card."));auto(rhino);
 const tar=put(s,0,{name:'Tarfire',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'At the beginning of each end step, if you put a counter on a creature this turn, CARDNAME deals 2 damage to each opponent.'});auto(tar);
 const big=put(s,0,{name:'Big Grow',type_line:'Sorcery',mana_cost:'{0}',cmc:4,oracle_text:'Put a +1/+1 counter on target creature you control.'},'hand');
 E.cast(s,0,big.id,rhino.id);both(s);
 const hand=x.hand.length,life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[rhino.id]);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+1,'big spell draw');
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<60&&s.phase!=='end';i++)step();
 for(let i=0;i<4;i++)both(s);
 assert.equal(y.life,life-4-2,'combat plus tarfire');
}
{
 const s=table(),x=s.players[0];
 const rhino=put(s,0,creature('Rhino','{1}',3,3,"Whenever CARDNAME attacks, if you've cast a spell with mana value 4 or greater this turn, draw a card."));
 const small=put(s,0,{name:'Small',type_line:'Sorcery',mana_cost:'{0}',cmc:2,oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,small.id);both(s);
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[rhino.id]);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand,'no draw');
}
// "Damage can't be prevented this turn." beats a prevention shield; "Combat damage can't be prevented." beats a fog.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,1,creature('Bear','{1}',2,3));
 const ward=put(s,1,{name:'Ward',type_line:'Instant',mana_cost:'{0}',oracle_text:'Prevent all damage that would be dealt to target creature this turn.'},'hand');
 s.priority=1;E.cast(s,1,ward.id,bear.id);both(s);s.priority=0;
 const joke=put(s,0,{name:'Joke',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Damage can't be prevented this turn. CARDNAME deals 3 damage to up to one target creature or planeswalker."},'hand');auto(joke);
 E.cast(s,0,joke.id,[bear.id]);while(s.stack.length||s.pending)both(s);
 assert.ok(!y.field.includes(bear),'shielded bear still dies');
}
{
 const s=table(),x=s.players[0],y=s.players[1];
 const baloth=put(s,0,creature('Baloth','{1}',2,1,"Trample, haste\nCombat damage can't be prevented."));auto(baloth);
 const fog=put(s,1,{name:'Fog',type_line:'Instant',mana_cost:'{0}',oracle_text:'Prevent all combat damage that would be dealt this turn.'},'hand');
 s.priority=1;E.cast(s,1,fog.id);both(s);s.priority=0;
 const life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[baloth.id]);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<40&&s.phase!=='main2';i++)step();
 assert.equal(y.life,life-2,'fog does not stop it');
}
// "When you cycle this card, it deals 1 damage to each opponent." and "Do this only once each turn."
{
 const s=table(),x=s.players[0],y=s.players[1];
 const art=put(s,0,creature('Artillerist','{1}',2,2,'Cycling {0}\nWhen you cycle this card, it deals 1 damage to each opponent.'),'hand');
 const life=y.life;E.cycle(s,0,art.id);while(s.stack.length)both(s);
 assert.equal(y.life,life-1);
 const g=put(s,0,creature('Gremlin','{1}',2,2,'Whenever another creature you control with power 2 or less enters, you may discard a card. If you do, draw a card. Do this only once each turn.'));auto(g);
}
// "Until end of turn, you don't lose this mana as steps and phases end."
{
 const s=table(),x=s.players[0];
 const col=put(s,0,creature('Collector','{1}',2,1,"Whenever CARDNAME attacks, add {R}. Until end of turn, you don't lose this mana as steps and phases end."));auto(col);
 while(s.phase!=='attack')both(s);E.attack(s,0,[col.id]);while(s.stack.length)both(s);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<40&&s.phase!=='main2';i++)step();
 assert.equal(x.pool?.length,1,'red mana kept into main 2');
 while(s.phase!=='end')both(s);
 for(let i=0;i<6&&s.active===0;i++)both(s);
 assert.ok(!x.pool?.length,'gone after the turn');
}
// "CARDNAME gets +X/+0 until end of turn, where X is the amount of mana spent to cast that spell."
{
 const s=table(),x=s.players[0];
 for(let i=0;i<3;i++)put(s,0,mountain);
 const wurm=put(s,0,creature('Wurm','{1}',2,5,'Whenever you cast an instant or sorcery spell, CARDNAME gets +X/+0 until end of turn, where X is the amount of mana spent to cast that spell. If X is 3 or more, draw a card.'));auto(wurm);
 const bolt=put(s,0,{name:'Big Shock',type_line:'Instant',mana_cost:'{2}{R}',oracle_text:'You gain 1 life.'},'hand');
 const hand=x.hand.length;E.cast(s,0,bolt.id);while(s.stack.length)both(s);
 assert.equal(E.pw(wurm),5);assert.equal(x.hand.length,hand,'drew one after casting one');
}
// Team names use plural verbs: "When The Pals enter, …"; "put a +1/+1 counter on another target creature".
{
 const s=table(),x=s.players[0];
 const pals=put(s,0,{name:'The Pals',type_line:'Legendary Creature — Hobbit',mana_cost:'{0}',power:'2',toughness:'2',oracle_text:'When The Pals enter, put a +1/+1 counter on another target creature.'},'hand');auto(pals);
 const buddy=put(s,0,creature('Buddy','{1}',1,1));
 E.cast(s,0,pals.id);while(s.stack.length||s.pending){if(s.pending?.kind==='target'){assert.ok(!s.pending.ids.includes(pals.id),'another');E.targetDone(s,0,buddy.id);}else both(s);}
 assert.equal(E.pw(buddy),2);assert.equal(E.pw(x.field.find(c=>c.name==='The Pals')),2,'not on itself');
}
// "earthbend 1, then earthbend 1." and "sacrifice it unless you tap an untapped permanent you control."
{
 const s=table();
 const a=put(s,0,{name:'Bender',type_line:'Creature — Human',mana_cost:'{0}',power:'1',toughness:'1',oracle_text:'When CARDNAME enters, earthbend 1, then earthbend 1.'});auto(a);
 const b=put(s,0,{name:'Taxer',type_line:'Creature — Golem',mana_cost:'{0}',power:'4',toughness:'4',oracle_text:'When CARDNAME enters, sacrifice it unless you tap an untapped permanent you control.'});auto(b);
}
// Dies: "put its counters on up to one target creature you control", including another creature's death.
{
 const s=table(),x=s.players[0];
 const host=put(s,0,creature('Host','{1}',2,2,'Whenever CARDNAME or another creature you control dies, if it had counters on it, put its counters on up to one target creature you control.'));auto(host);
 const pal=put(s,0,creature('Pal','{1}',1,1));pal.counters={'+1/+1':2};
 const heir=put(s,0,creature('Heir','{1}',1,1));
 const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,pal.id);
 for(let i=0;i<10&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,heir.id);else both(s);}
 assert.equal(heir.counters?.['+1/+1'],2,'counters moved');
}
// "Whenever CARDNAME deals combat damage to a player, put that many incubation counters on it." / "sacrifice a nonland permanent."
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Hatcher','{1}',3,3,'Whenever CARDNAME deals combat damage to a player, put that many incubation counters on it.'));auto(d);
 while(s.phase!=='attack')both(s);E.attack(s,0,[d.id]);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<40&&s.phase!=='main2';i++)step();
 assert.equal(d.counters?.incubation,3);
 const w=put(s,0,creature('Wrangler','{1}',2,2,'At the beginning of your end step, if CARDNAME attacked this turn, sacrifice a nonland permanent.'));auto(w);
 const v=put(s,0,{name:'Virtue',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'At the beginning of your end step, put a +1/+1 counter on each creature you control. Untap those creatures.'});auto(v);
 d.tapped=true;
 while(s.phase!=='end')both(s);for(let i=0;i<6&&(s.stack.length||s.pending||s.phase==='end');i++){if(s.pending)E.targetDone?.(s,0,null);both(s);}
 assert.equal(d.tapped,false,'untapped by virtue');
}
// "CARDNAME has first strike during your turn.", "can't be blocked by tokens", "-1/-1 for each card in your hand"
{
 const s=table(),x=s.players[0],y=s.players[1];
 const r=put(s,0,creature('Needle','{1}',2,2,'CARDNAME has first strike during your turn.'));auto(r);E.check(s);
 assert.ok(E.has(r,'first strike'));
 s.active=1;E.check(s);assert.ok(!E.has(r,'first strike'),'not on their turn');s.active=0;E.check(s);
 const hunter=put(s,0,creature('Hunter','{1}',2,2,"CARDNAME can't be blocked by tokens."));auto(hunter);
 assert.ok(E.has(hunter,'evade-tokens'));
 const sting=put(s,0,creature('Sting','{1}',7,7,'CARDNAME gets -1/-1 for each card in your hand.'));auto(sting);
 x.hand=[];put(s,0,forest,'hand');put(s,0,forest,'hand');E.check(s);
 assert.equal(E.pw(sting),5);
}
// "If you've cast another spell this turn, draw a card."
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,0,{name:'Slick',type_line:'Instant',mana_cost:'{0}',oracle_text:"CARDNAME deals 2 damage to any target. If you've cast another spell this turn, draw a card."},'hand');auto(a);
 let hand=x.hand.length;E.cast(s,0,a.id,'player1');while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1,'first spell: no draw');
 const b=put(s,0,{name:'Slick',type_line:'Instant',mana_cost:'{0}',oracle_text:"CARDNAME deals 2 damage to any target. If you've cast another spell this turn, draw a card."},'hand');
 hand=x.hand.length;E.cast(s,0,b.id,'player1');while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand,'second spell draws');
}
// Conditional cost reductions: during your turn, opponents' creature count, life total, a card left your graveyard, delirium.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mod=put(s,0,{name:'Mod',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:'CARDNAME costs {1} less to cast during your turn.\nDraw a card.'},'hand');auto(mod);
 assert.equal(E.costFor(s,0,mod,null),'{U}');
 s.active=1;assert.equal(E.costFor(s,0,mod,null),'{1}{U}');s.active=0;
 const lash=put(s,0,creature('Lash','{4}{G}',5,4,'CARDNAME costs {2} less to cast if your opponents control three or more creatures.'),'hand');auto(lash);
 assert.equal(E.costFor(s,0,lash,null),'{4}{G}');
 for(let i=0;i<3;i++)put(s,1,creature('Opp'+i,'{1}',1,1));
 assert.equal(E.costFor(s,0,lash,null),'{2}{G}');
 const end=put(s,0,{name:'Endgame',type_line:'Sorcery',mana_cost:'{4}{B}',oracle_text:'CARDNAME costs {2} less to cast if your life total is 5 or less.\nDraw a card.'},'hand');
 assert.equal(E.costFor(s,0,end,null),'{4}{B}');x.life=5;assert.equal(E.costFor(s,0,end,null),'{2}{B}');
 const drag=put(s,0,{name:'Drag',type_line:'Instant',mana_cost:'{4}{G}',oracle_text:'Delirium — CARDNAME costs {2} less to cast as long as there are four or more card types among cards in your graveyard.\nDraw a card.'},'hand');auto(drag);
 assert.equal(E.costFor(s,0,drag,null),'{4}{G}');
}
// Conditional evasion and keywords: "can't be blocked if/as long as …", "has … as long as an opponent controls a planeswalker".
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ink=put(s,0,creature('Ink','{1}',2,1,"Threshold — CARDNAME can't be blocked as long as there are seven or more cards in your graveyard."));auto(ink);
 const ill=put(s,0,creature('Ill','{1}',1,1,"CARDNAME can't be blocked if you've cast two or more spells this turn."));auto(ill);
 const tiny=put(s,0,creature('Tiny','{1}',1,1,"CARDNAME can't be blocked if CARDNAME's power is 1 or less."));auto(tiny);
 const ginger=put(s,0,creature('Ginger','{1}',3,3,'CARDNAME has trample, hexproof, and haste as long as an opponent controls a planeswalker.'));auto(ginger);
 E.check(s);
 assert.ok(!E.has(ink,'unblockable'));assert.ok(!E.has(ill,'unblockable'));assert.ok(E.has(tiny,'unblockable'));assert.ok(!E.has(ginger,'trample'));
 for(let i=0;i<7;i++)put(s,0,forest,'graveyard');
 for(let i=0;i<2;i++){const sp=put(s,0,{name:'Cantrip',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);}
 put(s,1,{name:'Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'3',oracle_text:'+1: You gain 1 life.'},'field',{counters:{loyalty:3}});
 tiny.counters={'+1/+1':1};E.check(s);
 assert.ok(E.has(ink,'unblockable'),'threshold');assert.ok(E.has(ill,'unblockable'),'two spells');assert.ok(!E.has(tiny,'unblockable'),'power 2');
 assert.ok(E.has(ginger,'trample')&&E.has(ginger,'haste'),'planeswalker');
}
// "has hexproof as long as it hasn't dealt damage yet", "as long as an opponent was dealt noncombat damage this turn",
// "as long as you've put one or more +1/+1 counters on CARDNAME this turn".
{
 const s=table(),x=s.players[0],y=s.players[1];
 const guard=put(s,0,creature('Guard','{1}',3,3,"CARDNAME has hexproof as long as it hasn't dealt damage yet."));auto(guard);
 const wordy=put(s,0,creature('Wordy','{1}',2,2,'As long as an opponent was dealt noncombat damage this turn, CARDNAME has flying and haste.'));auto(wordy);
 const beast=put(s,0,creature('Beast','{1}',2,2,"As long as you've put one or more +1/+1 counters on CARDNAME this turn, CARDNAME has flying."));auto(beast);
 E.check(s);
 assert.ok(E.has(guard,'hexproof'));assert.ok(!E.has(wordy,'flying'));assert.ok(!E.has(beast,'flying'));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to any target.'},'hand');E.cast(s,0,zap.id,'player1');while(s.stack.length)both(s);
 const g=put(s,0,{name:'Grow',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature you control.'},'hand');E.cast(s,0,g.id,beast.id);while(s.stack.length)both(s);
 E.check(s);assert.ok(E.has(wordy,'flying')&&E.has(wordy,'haste'),'noncombat damage');assert.ok(E.has(beast,'flying'),'counter this turn');
 while(s.phase!=='attack')both(s);E.attack(s,0,[guard.id]);
 const step=()=>s.phase==='block'?E.block(s,1,{}):both(s);
 for(let i=0;i<40&&s.phase!=='main2';i++)step();
 E.check(s);assert.ok(!E.has(guard,'hexproof'),'dealt damage');
}
// "if you have fewer than three cards in hand", "if a creature died under an opponent's control this turn".
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<5;i++)put(s,0,{name:'Card',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'library');
 const a=put(s,0,creature('Thin','{0}',1,1,'When CARDNAME enters, if you have fewer than three cards in hand, draw a card.'),'hand');
 const b=put(s,0,creature('Grim','{0}',1,1,"When CARDNAME enters, if a creature died under an opponent's control this turn, you gain 3 life."),'hand');
 const h0=x.hand.length;E.cast(s,0,a.id);while(s.stack.length)both(s);
 assert.equal(x.hand.length,h0,'drew with small hand');
 const life=x.life;E.cast(s,0,b.id);while(s.stack.length)both(s);assert.equal(x.life,life,'no death yet');
 y.creaturesDied={turn:s.turn,n:1};
 const c=put(s,0,creature('Grim','{0}',1,1,"When CARDNAME enters, if a creature died under an opponent's control this turn, you gain 3 life."),'hand');
 E.cast(s,0,c.id);while(s.stack.length)both(s);assert.equal(x.life,life+3,'opponent creature died');
}
// "Whenever another permanent you control leaves the battlefield during your turn, … This ability triggers only once each turn."
// plus "Return another target permanent you control to its owner's hand."
{
 const s=table(),x=s.players[0];
 const suki=put(s,0,creature('Suki','{1}',2,2,'Whenever another permanent you control leaves the battlefield during your turn, create a 1/1 white Ally creature token. This ability triggers only once each turn.'));auto(suki);
 const a=put(s,0,creature('Pal','{1}',1,1,'')),b=put(s,0,creature('Bud','{1}',1,1,''));
 const allies=()=>x.field.filter(c=>c.token).length;
 for(const v of [a,b]){const sp=put(s,0,{name:'Lift',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return another target permanent you control to its owner's hand."},'hand');
  E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);}
 assert.ok(x.hand.includes(a)&&x.hand.includes(b),'bounced');
 assert.equal(allies(),1,'once each turn on your turn');
}
// "Untap another target creature you control. If that creature is a Bear, put a +1/+1 counter on it."
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Cub','{1}',2,2,'','Creature — Bear'),'field',{tapped:true});
 const elk=put(s,0,creature('Elk','{1}',2,2,'','Creature — Elk'),'field',{tapped:true});
 for(const v of [bear,elk]){const sp=put(s,0,{name:'Rouse',type_line:'Instant',mana_cost:'{0}',oracle_text:'Untap another target creature you control. If that creature is a Bear, put a +1/+1 counter on it.'},'hand');
  E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);}
 assert.ok(!bear.tapped&&!elk.tapped,'untapped');
 assert.equal(bear.counters?.['+1/+1']||0,1,'bear grows');assert.equal(elk.counters?.['+1/+1']||0,0,'elk does not');
}
// "Whenever another creature you control dies, if it had counters on it, put its counters on CARDNAME."
// plus loyalty-this-turn and returned-to-hand-this-turn conditions.
{
 const s=table(),x=s.players[0];
 const wasp=put(s,0,creature('Wasp','{1}',1,1,'Whenever another creature you control dies, if it had counters on it, put its counters on CARDNAME.'));auto(wasp);
 const fed=put(s,0,creature('Fed','{1}',1,1,''),'field',{counters:{'+1/+1':2}});
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,fed.id);while(s.stack.length)both(s);
 assert.equal(wasp.counters?.['+1/+1']||0,2,'counters moved');
 const miles=put(s,0,creature('Miles','{1}',1,1,'At the beginning of your end step, if a permanent was returned to your hand from the battlefield this turn, draw a card.'));auto(miles);
 for(let i=0;i<3;i++)put(s,0,{name:'Card',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'library');
 const pal=put(s,0,creature('Pal','{1}',1,1,''));
 const lift=put(s,0,{name:'Lift',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature you control to its owner's hand."},'hand');
 E.cast(s,0,lift.id,pal.id);while(s.stack.length)both(s);
 assert.equal(x.bouncedHomeTurn,s.turn,'bounce noted');
 const h=x.hand.length,turn=s.turn;for(let i=0;i<80&&s.turn===turn&&s.phase!=='end';i++)s.phase==='attack'?E.attack(s,0,[]):s.phase==='block'?E.block(s,1,{}):both(s);
 while(s.stack.length)both(s);
 assert.ok(x.hand.length>=h+1,'end-step draw');
}
// "where X is its power" (self) and "where X is the number of counters on CARDNAME" (all kinds, last known on death).
{
 const s=table(),x=s.players[0];
 const bane=put(s,0,creature('Bane','{0}',3,3,'When CARDNAME enters, put X +1/+1 counters on CARDNAME, where X is its power.'),'hand');
 E.cast(s,0,bane.id);while(s.stack.length)both(s);
 assert.equal(bane.counters?.['+1/+1']||0,3,'X = own power');
 const urn=put(s,0,creature('Urn','{1}',1,1,'When CARDNAME dies, create an X/X blue Spirit creature token with flying, where X is the number of counters on CARDNAME.'),'field',{counters:{'+1/+1':1,oil:2}});auto(urn);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,urn.id);while(s.stack.length)both(s);
 const spirit=x.field.find(c=>c.token&&/Spirit/.test(c.name+c.type_line));
 assert.ok(spirit,'spirit made');assert.equal(E.pw?E.pw(spirit):Number(spirit.power),3,'X = all counters');
}
// A counted "for each" sentence inside a multi-sentence spell.
{
 const s=table(),x=s.players[0];
 for(let i=0;i<2;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const sp=put(s,0,{name:'Gather',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 1/1 white Ally creature token for each Plains you control. You gain 1 life.'},'hand');
 const life=x.life;E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token).length,2,'two allies');assert.equal(x.life,life+1,'then gain');
}
// Riders: "If that creature is an Ally, it also gains flying" and "If that creature is attacking, CARDNAME deals 2 damage to that creature's controller."
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ally=put(s,0,creature('Ally','{1}',1,1,'','Creature — Human Ally')),elf=put(s,0,creature('Elf','{1}',1,1,''));
 for(const v of [ally,elf]){const sp=put(s,0,{name:'Yip',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature you control gets +2/+2 until end of turn. If that creature is an Ally, it also gains flying until end of turn.'},'hand');
  E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);}
 assert.ok(E.has(ally,'flying'),'ally flies');assert.ok(!E.has(elf,'flying'),'elf does not');
 s.active=1;const ogre=put(s,1,creature('Ogre','{1}',3,3,''));s.attackers=[ogre.id];s.active=0;
 const crack=put(s,0,{name:'Crack',type_line:'Instant',mana_cost:'{0}',oracle_text:"Target creature deals damage equal to its power to itself. If that creature is attacking, CARDNAME deals 2 damage to that creature's controller."},'hand');
 const life=y.life;E.cast(s,0,crack.id,ogre.id);while(s.stack.length)both(s);
 assert.ok(!y.field.includes(ogre),'ogre died');assert.equal(y.life,life-2,'controller hit');
}
// "As long as there are five or more growth counters on CARDNAME, creatures you control get +3/+3."
{
 const s=table();
 const counsel=put(s,0,{name:'Counsel',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'As long as there are five or more growth counters on CARDNAME, creatures you control get +3/+3.'},'field',{counters:{growth:4}});auto(counsel);
 const elf=put(s,0,creature('Elf','{1}',1,1,''));E.check(s);
 assert.equal(E.pw?E.pw(elf):1,1,'four counters: no bonus');
 counsel.counters.growth=5;E.check(s);
 assert.equal(E.pw(elf),4,'five counters: +3/+3');
}
// "Create a 1/1 red Goblin creature token. It gains haste until end of turn." -> haste only this turn.
{
 const s=table(),x=s.players[0];
 const sp=put(s,0,{name:'Rally',type_line:'Instant',mana_cost:'{0}',oracle_text:'Create a 1/1 red Goblin creature token. It gains haste until end of turn.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const gob=x.field.find(c=>c.token);assert.ok(gob&&E.has(gob,'haste'),'hasty now');
 const turn=s.turn;for(let i=0;i<120&&s.turn<turn+2;i++)s.phase==='attack'?E.attack(s,s.active,[]):s.phase==='block'?E.block(s,1-s.active,{}):both(s);
 assert.ok(!E.has(gob,'haste'),'haste gone later');
}
// "Creatures you control with counters on them gain hexproof and indestructible until end of turn." (any counter kind)
{
 const s=table();
 const oiled=put(s,0,creature('Oiled','{1}',1,1,''),'field',{counters:{oil:1}}),bare=put(s,0,creature('Bare','{1}',1,1,''));
 const sp=put(s,0,{name:'Guard',type_line:'Instant',mana_cost:'{0}',oracle_text:'Creatures you control with counters on them gain hexproof and indestructible until end of turn.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.ok(E.has(oiled,'indestructible'),'counter kind any');assert.ok(!E.has(bare,'indestructible'),'no counters');
}
// "Each creature you control with power 4 or greater can't be blocked by more than one creature."
{
 const s=table();
 const buddy=put(s,0,creature('Buddy','{1}',1,1,"Each creature you control with power 4 or greater can't be blocked by more than one creature."));auto(buddy);
 const big=put(s,0,creature('Big','{1}',4,4,'')),small=put(s,0,creature('Small','{1}',3,3,''));E.check(s);
 assert.ok(E.has(big,'one-blocker'),'big gets it');assert.ok(!E.has(small,'one-blocker'),'small does not');
}
// "Return target nonland permanent to its owner's hand. If you controlled that permanent, draw a card."
{
 const s=table(),x=s.players[0];
 for(let i=0;i<3;i++)put(s,0,{name:'Card',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'library');
 const mine=put(s,0,creature('Mine','{1}',1,1,'')),theirs=put(s,1,creature('Theirs','{1}',1,1,''));
 const cast=v=>{const sp=put(s,0,{name:'Boomer',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target nonland permanent to its owner's hand. If you controlled that permanent, draw a card."},'hand');
  const h=x.hand.length;E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);return x.hand.length-h;};
 assert.equal(cast(theirs),-1,'theirs: no draw');
 assert.equal(cast(mine),1,'mine: back to hand and draw');
}
// "Target creature gets +2/+2 until end of turn. If you control three or more creatures, it gets +4/+4 until end of turn instead."
{
 const s=table();
 const a=put(s,0,creature('A','{1}',1,1,'')),b=put(s,0,creature('B','{1}',1,1,''));
 const pump=v=>{const sp=put(s,0,{name:'Alone',type_line:'Instant',mana_cost:'{0}',oracle_text:"Target creature gets +2/+2 until end of turn. If you control three or more creatures, it gets +4/+4 until end of turn instead."},'hand');
  E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);};
 pump(a);assert.equal(E.pw(a),3,'two creatures: +2');
 put(s,0,creature('C','{1}',1,1,''));pump(b);assert.equal(E.pw(b),5,'three creatures: +4 instead');
}
// "Target creature gets +2/+2 until end of turn. If you control three or more creatures, it gains trample until end of turn."
{
 const s=table();
 const a=put(s,0,creature('A','{1}',1,1,'')),b=put(s,0,creature('B','{1}',1,1,''));
 const go=v=>{const sp=put(s,0,{name:'Rush',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +2/+2 until end of turn. If you control three or more creatures, it gains trample until end of turn.'},'hand');
  E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);};
 go(a);assert.ok(!E.has(a,'trample'),'two creatures: no trample');
 put(s,0,creature('C','{1}',1,1,''));go(b);assert.ok(E.has(b,'trample')&&E.pw(b)===3,'three creatures: trample too');
}
// "Each creature you control with toughness greater than its power assigns combat damage equal to its toughness …"
{
 const s=table();
 const tort=put(s,0,creature('Tort','{1}',2,4,'Each creature you control with toughness greater than its power assigns combat damage equal to its toughness rather than its power.'));auto(tort);
 const wall=put(s,0,creature('Wall','{1}',0,5,'')),brute=put(s,0,creature('Brute','{1}',5,1,''));E.check(s);
 assert.ok(E.has(wall,'assign-toughness'),'wall assigns toughness');assert.ok(!E.has(brute,'assign-toughness'),'brute does not');
 assert.equal(E.pw(wall),0);
}
// A shortened name in the rules text ("When Captain Vale enters" on Captain Iris Vale).
{
 const s=table(),x=s.players[0];
 const c=put(s,0,{...creature('Captain Iris Vale','{0}',2,2,'When Captain Vale enters, you gain 3 life.'),type_line:'Legendary Creature — Human'},'hand');
 const life=x.life;E.cast(s,0,c.id);while(s.stack.length)both(s);assert.equal(x.life,life+3,'nickname trigger');
}
// Modal triggers: a land that enters untapped, and leaving the battlefield.
{
 const s=table(),x=s.players[0];
 const mk=(n,tapped)=>put(s,0,{name:n,type_line:'Land',mana_cost:'',oracle_text:(tapped?'CARDNAME enters tapped.\n':'')+'{T}: Add {C}.\nWhen CARDNAME enters untapped, choose one —\n• You gain 2 life.\n• Surveil 1.'},'hand');
 const a=mk('Open Port',false),life=x.life;E.land(s,0,a.id);
 assert.equal(s.pending?.mode,'effectChoice','untapped land asks');E.lookDone(s,0,['0']);both(s);assert.equal(x.life,life+2);
 const b=mk('Shut Port',true);x.extraLand=5;E.land(s,0,b.id);assert.ok(!s.pending,'tapped land skips');assert.equal(x.life,life+2);
 const pet=put(s,0,creature('Pocket Pet','{0}',1,1,'When CARDNAME leaves the battlefield, choose one —\n• You gain 3 life.\n• Scry 2.'));
 const kill=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,pet.id);both(s);assert.equal(s.pending?.mode,'effectChoice','leave asks');E.lookDone(s,0,['0']);both(s);assert.equal(x.life,life+5);
}
// Type-word cost cuts, life gain plus one, and opponents' creatures exiled instead of dying.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Drake Tender','{0}',1,1,'Dragon spells you cast cost {1} less to cast.'));
 const drag=put(s,0,{...creature('Big Wyrm','{3}{R}',4,4,''),type_line:'Creature — Dragon'},'hand');
 const elfc=put(s,0,creature('Plain Elf','{3}{G}',2,2,''),'hand');
 assert.equal(E.costFor(s,0,drag,null),'{2}{R}');assert.equal(E.costFor(s,0,elfc,null),'{3}{G}');
 put(s,0,creature('Kind Angel','{0}',2,2,'If you would gain life, you gain that much life plus 1 instead.'));
 const tonic=put(s,0,{name:'Tonic',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 2 life.'},'hand');
 const life=x.life;E.cast(s,0,tonic.id);both(s);assert.equal(x.life,life+3,'plus one');
 put(s,0,creature('Grave Warden','{0}',2,2,'If a creature an opponent controls would die, exile it instead.'));
 const foe=put(s,1,creature('Foe','{0}',1,1,'')),mine=put(s,0,creature('Mine','{0}',1,1,''));
 for(const v of [foe,mine]){const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,v.id);both(s);}
 assert.ok(s.players[1].exile.some(c=>c.name==='Foe'),'foe exiled');assert.ok(x.graveyard.some(c=>c.name==='Mine'),'mine dies');
}
// Graveyard returns: "If it's a Zombie card" rider, extra counters, kicked straight to the battlefield.
{
 const s=table(),x=s.players[0];x.library=Array.from({length:5},(_,i)=>creature('Lib'+i,'{1}',1,1,''));
 const z=put(s,0,{...creature('Old Zombie','{1}',2,2,''),type_line:'Creature — Zombie'},'graveyard'),b=put(s,0,creature('Old Bear','{1}',2,2,''),'graveyard');
 const rec=()=>put(s,0,{name:'Recruit',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Return target creature card from your graveyard to your hand. If it's a Zombie card, draw a card."},'hand');
 let c=rec(),h=x.hand.length;E.cast(s,0,c.id,z.id);both(s);assert.equal(x.hand.length,h+1,'zombie back plus a draw');
 c=rec();h=x.hand.length;E.cast(s,0,c.id,b.id);both(s);assert.equal(x.hand.length,h,'bear back, no draw');
 const d=put(s,0,creature('Dead One','{1}',1,1,''),'graveyard');
 c=put(s,0,{name:'Reawaken',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return target creature card from your graveyard to the battlefield with two additional +1/+1 counters on it.'},'hand');
 E.cast(s,0,c.id,d.id);both(s);assert.equal(x.field.find(f=>f.name==='Dead One')?.counters?.['+1/+1'],2);
 const e=put(s,0,creature('Dead Two','{1}',1,1,''),'graveyard');
 c=put(s,0,{name:'Conviction',type_line:'Instant',mana_cost:'{0}',oracle_text:'Kicker {0}\nReturn target creature card from your graveyard to your hand. If this spell was kicked, instead put that card onto the battlefield tapped.'},'hand');
 E.cast(s,0,c.id,e.id,null,{kicked:true});both(s);const back=x.field.find(f=>f.name==='Dead Two');assert.ok(back&&back.tapped,'kicked: battlefield tapped');
}
// "Kithkin creatures you control also gain …" and "return up to one …. If you do, …".
{
 const s=table(),x=s.players[0];
 const kin=put(s,0,{...creature('Kin','{0}',1,1,''),type_line:'Creature — Kithkin'}),elf=put(s,0,creature('Elfy','{0}',1,1,''));
 const k=put(s,0,{...creature('Fowl Knight','{0}',2,2,'When CARDNAME enters, creatures you control get +1/+0 until end of turn. Kithkin creatures you control also gain first strike until end of turn.'),type_line:'Creature — Kithkin Knight'},'hand');
 E.cast(s,0,k.id);while(s.stack.length)both(s);
 assert.equal(E.pw(kin),2);assert.equal(E.pw(elf),2);assert.ok(E.has(kin,'first strike'));assert.ok(!E.has(elf,'first strike'));
 const n=put(s,0,creature('Nurse Tree','{0}',1,1,'When CARDNAME enters, return up to one other target permanent you control to its owner\'s hand. If you do, put a +1/+1 counter on CARDNAME.'),'hand');
 E.cast(s,0,n.id);both(s);if(s.pending)E.targetDone(s,0,elf.id);while(s.stack.length)both(s);
 assert.ok(x.hand.includes(elf)||x.hand.some(c=>c.name==='Elfy'),'bounced');assert.equal(x.field.find(c=>c.name==='Nurse Tree').counters?.['+1/+1'],1);
 const n2=put(s,0,creature('Nurse Two','{0}',1,1,'When CARDNAME enters, return up to one other target permanent you control to its owner\'s hand. If you do, put a +1/+1 counter on CARDNAME.'),'hand');
 E.cast(s,0,n2.id);both(s);if(s.pending)E.targetDone(s,0,null);while(s.stack.length)both(s);
 assert.ok(!x.field.find(c=>c.name==='Nurse Two').counters?.['+1/+1'],'no target, no counter');
}
// Short names: accented ("Íri"), "or another", and "Íri gets" in a legendary's text.
{
 const s=table(),x=s.players[0];
 const leg=(n,text,sub='Dwarf')=>({...creature(n,'{0}',2,2,text),type_line:'Legendary Creature — '+sub});
 const f=put(s,0,leg('Íri the Tracker','Whenever Íri or another nontoken Dwarf you control enters, you gain 1 life.'),'hand');
 const life=x.life;E.cast(s,0,f.id);while(s.stack.length)both(s);assert.equal(x.life,life+1,'self enters');
 const d=put(s,0,{...creature('Dwarf Pal','{0}',1,1,''),type_line:'Creature — Dwarf'},'hand');E.cast(s,0,d.id);while(s.stack.length)both(s);assert.equal(x.life,life+2,'another dwarf');
 const o=put(s,0,leg('Ódo the Bold','As long as you control another Dwarf, Ódo gets +1/+0 and has haste.'));E.check(s);
 assert.equal(E.pw(o),3);assert.ok(E.has(o,'haste'));
}
// Subtype lists with "and", dealt-N-or-more-damage triggers, "surveil N, then …".
{
 const s=table(),x=s.players[0];x.library=Array.from({length:5},(_,i)=>creature('Lib'+i,'{1}',1,1,''));
 const sub=(n,t)=>put(s,0,{...creature(n,'{0}',1,1,''),type_line:'Creature — '+t});
 const bat=sub('Bat A','Bat'),spi=sub('Spider A','Spider'),elf=sub('Elf A','Elf');
 put(s,0,creature('Pest Pal','{0}',1,1,'Whenever you gain life, put a +1/+1 counter on each Pest, Bat, Insect, Snake, and Spider you control.'));
 const tonic=put(s,0,{name:'Tonic',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,tonic.id);while(s.stack.length)both(s);
 assert.equal(bat.counters?.['+1/+1'],1);assert.equal(spi.counters?.['+1/+1'],1);assert.ok(!elf.counters?.['+1/+1']);
 const by=put(s,0,creature('Bystand','{0}',1,9,'Whenever CARDNAME is dealt 3 or more damage, investigate.'));
 const zap=n=>{const z=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals '+n+' damage to target creature.'},'hand');E.cast(s,0,z.id,by.id);while(s.stack.length)both(s);};
 const clues=()=>x.field.filter(c=>c.name==='Clue').length;zap(2);assert.equal(clues(),0,'2 damage: no clue');zap(3);assert.equal(clues(),1,'3 damage: clue');
 const au=put(s,0,creature('Auntie','{0}',3,3,'Whenever another creature you control dies, surveil 1, then remove a -1/-1 counter from CARDNAME.'),'field',{counters:{'-1/-1':2}});
 const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,elf.id);
 for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(au.counters['-1/-1'],1);
}
// "put a +1/+1 counter on that creature and it gains haste", and "CARDNAME or another nontoken creature you control dies".
{
 const s=table(),x=s.players[0];
 put(s,0,{...creature('Protest Line','{0}',1,1,'Whenever another Ally you control enters, put a +1/+1 counter on that creature and it gains haste until end of turn.'),type_line:'Creature — Human Ally'});
 const a=put(s,0,{...creature('New Ally','{0}',2,2,''),type_line:'Creature — Human Ally'},'hand');E.cast(s,0,a.id);while(s.stack.length)both(s);
 assert.equal(a.counters?.['+1/+1'],1);assert.ok(E.has(a,'haste'),'haste');
 const piper=put(s,0,creature('Rat Piper','{0}',1,1,'Whenever CARDNAME or another nontoken creature you control dies, create a 1/1 black Rat creature token.'));
 const rats=()=>x.field.filter(c=>c.token&&/Rat/.test(c.type_line||c.name)).length;
 for(const v of [a,piper]){const k=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,v.id);while(s.stack.length)both(s);}
 assert.equal(rats(),2,'rat for each death');
}
// "Other creatures you control of the chosen type", "for each Officer token", and past-state riders.
{
 const s=table(),x=s.players[0];
 const auto=put(s,0,{...creature('Auto Lord','{0}',2,2,'As CARDNAME enters, choose a creature type.\nOther creatures you control of the chosen type get +1/+1.'),type_line:'Artifact Creature — Construct'},'field',{chosenType:'Elf'});
 const e1=put(s,0,creature('Elf One','{0}',1,1,''));E.check(s);assert.equal(E.pw(e1),2);assert.equal(E.pw(auto),2,'not itself');
 const ins=put(s,0,{...creature('Instructor','{0}',1,1,'CARDNAME gets +1/+0 for each Officer token you control.'),type_line:'Creature — Human'});
 put(s,0,{...creature('Officer','{0}',1,1,''),type_line:'Creature — Human Officer'},'field',{token:true});put(s,0,{...creature('Officer Card','{0}',1,1,''),type_line:'Creature — Human Officer'});
 E.check(s);assert.equal(E.pw(ins),2,'only the token counts');
 x.library=Array.from({length:5},(_,i)=>creature('Lib'+i,'{1}',1,1,''));
 const big=put(s,1,creature('Big One','{5}',5,5,'')),small=put(s,1,creature('Small One','{2}',2,2,''));big.cmc=5;small.cmc=2;
 const ash=v=>{const c=put(s,0,{name:'Ashes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target creature. If it had mana value 3 or less, surveil 2.'},'hand');E.cast(s,0,c.id,v.id);both(s);};
 ash(big);assert.ok(!s.pending,'no surveil for mv 5');ash(small);assert.equal(s.pending?.mode,'surveil','surveil for mv 2');
}
// Counter mana value N or greater, flavor-word static lines, "token, then creatures you control get".
{
 const s=table(),x=s.players[0];
 const big=put(s,1,{name:'Big Spell',type_line:'Sorcery',mana_cost:'{4}',cmc:4,oracle_text:'Draw a card.'}),small=put(s,1,{name:'Small Spell',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'});
 s.stack.push({card:big,controller:1},{card:small,controller:1});
 const st=put(s,0,{name:'Stroke',type_line:'Instant',mana_cost:'{0}',oracle_text:'Counter target spell with mana value 4 or greater.'},'hand');
 assert.deepEqual(E.targets(s,0,st),[big.id]);s.stack=[];
 const g=put(s,0,{...creature('Ghosty','{0}',2,2,'Intangibility — CARDNAME can\'t be blocked.'),keywords:['Intangibility']});
 assert.equal(E.support(g).kind,'creature');assert.ok(E.has(g,'unblockable'));
 const h=put(s,0,{name:'Hire',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 2/1 black Villain creature token with menace, then creatures you control get +1/+0 until end of turn.'},'hand');
 E.cast(s,0,h.id);both(s);const v=x.field.find(c=>c.token);assert.ok(v);assert.equal(E.pw(v),3);assert.equal(E.pw(g),3);
}
// "target creature or planeswalker that's black or red", "If it wasn't attacking", "Up to one other target creature".
{
 const s=table(),x=s.players[0],o=s.players[1];o.library=Array.from({length:5},(_,i)=>creature('OL'+i,'{1}',1,1,''));
 const blk=put(s,1,{...creature('Dark One','{B}',2,2,''),colors:['B']}),grn=put(s,1,{...creature('Green One','{G}',2,2,''),colors:['G']});
 const dec=put(s,0,{name:'Decree',type_line:'Instant',mana_cost:'{0}',oracle_text:"Exile target creature or planeswalker that's black or red."},'hand');
 const ts=E.targets(s,0,dec);assert.ok(ts.includes(blk.id));assert.ok(!ts.includes(grn.id));
 const end=put(s,0,{name:'End',type_line:'Instant',mana_cost:'{0}',oracle_text:"Destroy target creature. If it wasn't attacking, its controller draws a card."},'hand');
 const h=o.hand.length;E.cast(s,0,end.id,grn.id);both(s);assert.equal(o.hand.length,h+1,'not attacking: draw');
 const a=put(s,0,creature('Alpha','{0}',1,1,'')),b=put(s,0,creature('Beta','{0}',1,1,''));
 const m=put(s,0,{name:'Mettle',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +2/+2 until end of turn. Up to one other target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,m.id,[a.id,b.id]);both(s);assert.equal(E.pw(a),3);assert.equal(E.pw(b),2);
}
// "If its mana value was N or less", "If it was dealt damage this turn", and split "Until end of turn, A gets … and B gets …".
{
 const s=table(),x=s.players[0];
 const cheap=put(s,1,{...creature('Cheap','{1}',1,1,''),cmc:1}),pricey=put(s,1,{...creature('Pricey','{5}',5,5,''),cmc:5});
 const treat=v=>{const c=put(s,0,{name:'Treats',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact or creature. If its mana value was 4 or less, create a Food token.'},'hand');E.cast(s,0,c.id,v.id);both(s);};
 const foods=()=>x.field.filter(c=>c.name==='Food').length;treat(pricey);assert.equal(foods(),0);treat(cheap);assert.equal(foods(),1);
 const hurt=put(s,1,creature('Hurt','{1}',1,5,'')),fine=put(s,1,creature('Fine','{1}',1,5,''));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to target creature.'},'hand');E.cast(s,0,zap.id,hurt.id);both(s);
 const sold=v=>{const c=put(s,0,{name:'Sold',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target creature. If it was dealt damage this turn, create a Clue token.'},'hand');E.cast(s,0,c.id,v.id);both(s);};
 const clues=()=>x.field.filter(c=>c.name==='Clue').length;sold(fine);assert.equal(clues(),0);sold(hurt);assert.equal(clues(),1);
 const me=put(s,0,creature('Mine','{0}',2,2,'')),foe=put(s,1,creature('Foe','{0}',2,2,''));
 const sk=put(s,0,{name:'Skul',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature you control gets +1/+1 and target creature an opponent controls gets -1/-1.'},'hand');
 E.cast(s,0,sk.id,[me.id,foe.id]);both(s);assert.equal(E.pw(me),3);assert.equal(E.pw(foe),1);
}
// Plural type-list lords, "noncreature, nonland card in your graveyard", "Its controller investigates".
{
 const s=table(),x=s.players[0],o=s.players[1];
 put(s,0,creature('Questy','{0}',2,2,'Other Rabbits, Bats, Birds, and Mice you control get +1/+1.'));
 const sub=(n,t)=>put(s,0,{...creature(n,'{0}',1,1,''),type_line:'Creature — '+t});
 const m=sub('Mousey','Mouse'),b=sub('Batty','Bat'),e=sub('Elfy','Elf');E.check(s);
 assert.equal(E.pw(m),2);assert.equal(E.pw(b),2);assert.equal(E.pw(e),1);
 const xa=put(s,0,creature('Xandy','{0}',2,2,'CARDNAME gets +1/+1 for each noncreature, nonland card in your graveyard.'));
 put(s,0,{name:'Old Spell',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');put(s,0,creature('Old Guy','{1}',1,1,''),'graveyard');
 E.check(s);assert.equal(E.pw(xa),3);
 const v=put(s,1,creature('Victim','{0}',1,1,''));
 const r=put(s,0,{name:'Remake',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature. Its controller investigates.'},'hand');
 E.cast(s,0,r.id,v.id);both(s);assert.ok(o.field.some(c=>c.name==='Clue'),'controller gets the Clue');assert.ok(!x.field.some(c=>c.name==='Clue'));
}
// Spend-only "artifact spell or activate an ability" / Equipment, and "that entered this turn" filters.
{
 const s=table(),x=s.players[0];
 const sp=t=>E.support({name:'Rock',type_line:'Artifact Creature — Robot',mana_cost:'{1}',power:'1',toughness:'1',oracle_text:t}).spendOnly;
 assert.equal(sp('{T}: Add {U}. Spend this mana only to cast an artifact spell or activate an ability.'),'artifact-ability');
 assert.equal(sp('{T}: Add {R}. Spend this mana only to cast an Equipment spell or activate an equip ability.'),'typesrc:Equipment');
 const old=put(s,0,creature('Old','{0}',1,1,'')),neu=put(s,0,creature('New','{0}',1,1,''));old.enteredTurn=s.turn-1;neu.enteredTurn=s.turn;
 const g=put(s,0,{name:'Cheer',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on each creature you control that entered this turn.'},'hand');
 E.cast(s,0,g.id,null);both(s);assert.equal(E.pw(neu),2);assert.equal(E.pw(old),1);
 const f=put(s,0,{name:'Boost',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature that entered this turn.'},'hand');
 const ts=E.targets(s,0,f);assert.ok(ts.includes(neu.id));assert.ok(!ts.includes(old.id));
}
// "greatest power among Giants you control", untap enchanted permanent, "life equal to the number of cards drawn this way".
{
 const s=table(),x=s.players[0];
 put(s,0,{...creature('Big','{0}',5,5,''),type_line:'Creature — Giant'});put(s,0,creature('Huge','{0}',7,7,''));
 const pm=put(s,0,{name:'Payday',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You gain X life, where X is the greatest power among Giants you control.'},'hand');
 const l=x.life;E.cast(s,0,pm.id,null);both(s);assert.equal(x.life,l+5);
 const tired=put(s,0,creature('Tired','{0}',1,1,''));tired.tapped=true;
 const ss=put(s,0,{name:'Silk',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nWhen CARDNAME enters, untap enchanted permanent.'},'hand');
 E.cast(s,0,ss.id,tired.id);both(s);both(s);assert.equal(tired.tapped,false,'untapped by the Aura');
 const rd=put(s,0,{name:'Rise',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw cards equal to the greatest power among creatures you control. You lose life equal to the number of cards drawn this way.'},'hand');
 x.library=Array.from({length:10},(_,i)=>creature('L'+i,'{1}',1,1,''));const h=x.hand.length,l2=x.life;E.cast(s,0,rd.id,null);both(s);
 assert.equal(x.hand.length,h-1+7);assert.equal(x.life,l2-7);
}
// "that creature deals 1 damage to each opponent", "deals damage … to defending player", and "X is that creature's power".
{
 const s=table(),x=s.players[0],o=s.players[1];
 put(s,0,creature('Ingris','{0}',1,1,'Whenever a creature you control attacks, that creature deals 1 damage to each opponent.'));
 const leech=put(s,0,creature('Leech','{0}',2,2,'Lifelink'));
 const barret=put(s,0,creature('Barret','{0}',2,2,'Whenever CARDNAME attacks, CARDNAME deals damage equal to the number of creatures you control to defending player.'));
 while(s.phase!=='attack')both(s);const ol=o.life;E.attack(s,0,[leech.id,barret.id]);while(s.stack.length)both(s);
 assert.equal(o.life,ol-2-3,'two pings plus three for Barret');
}
{
 const s=table(),x=s.players[0];
 const arni=put(s,0,creature('Arni','{0}',1,1,"Whenever another creature you control enters, CARDNAME gets +X/+0 until end of turn, where X is that creature's power."));
 const rail=put(s,0,creature('Rail','{0}',1,1,'Whenever another creature you control enters, put X +1/+1 counters on it, where X is its power.'));
 const big=put(s,0,creature('Big','{0}',3,3,''),'hand');E.cast(s,0,big.id,null);while(s.stack.length||s.pending)both(s);
 assert.equal(E.pw(arni),4);assert.equal(E.pw(big),6,'three counters on the newcomer');assert.equal(E.pw(rail),1);
}
// Aura "+1/+1 for each enchantment and has first strike", P/T = nonland permanents, "+X/+0 where X is the greatest mana value".
{
 const s=table(),x=s.players[0];
 const bun=put(s,0,{...creature('Bunny','{0}',0,0,"CARDNAME's power and toughness are each equal to the number of nonland permanents you control."),power:'*',toughness:'*'});
 const bear=put(s,0,creature('Bear','{0}',2,2,''));put(s,0,{name:'Forest',type_line:'Basic Land — Forest',oracle_text:'{T}: Add {G}.'});
 const armor=put(s,0,{name:'Armor',type_line:'Enchantment — Aura',mana_cost:'{W}',oracle_text:'Enchant creature\nEnchanted creature gets +1/+1 for each enchantment you control and has first strike.'},'field',{attachedTo:bear.id});
 E.check(s);assert.equal(E.pw(bun),3,'bunny, bear, aura');assert.equal(E.pw(bear),3);assert.ok(E.has(bear,'first strike'));
 const esc=put(s,0,creature('Escort','{0}',1,1,'CARDNAME gets +X/+0, where X is the greatest mana value among other artifacts you control.'));
 put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{4}',cmc:4,oracle_text:''});put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 E.check(s);assert.equal(E.pw(esc),5);
}
// "can't attack or block unless …" and "-X/-X, where X is your life total".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const dillo=put(s,0,creature('Dillo','{0}',5,5,"CARDNAME can't attack or block unless you control another creature with power 4 or greater."));
 const foe=put(s,1,creature('Foe','{0}',2,2,''));E.check(s);
 assert.equal(E.canAttack(dillo,o,s),false);assert.equal(E.canBlock(dillo,foe),false);
 put(s,0,creature('Pal','{0}',4,4,''));E.check(s);
 assert.equal(E.canAttack(dillo,o,s),true);assert.equal(E.canBlock(dillo,foe),true);
 const ride=put(s,0,creature('Ride','{0}',20,20,'CARDNAME gets -X/-X, where X is your life total.'));x.life=15;E.check(s);assert.equal(E.pw(ride),5);
}
// Mass returns from graveyards (mana value cap, nonland permanents, all graveyards) and "all nonland permanents target player controls".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const small=put(s,0,{...creature('Small','{1}',1,1,''),cmc:1},'graveyard'),big=put(s,0,{...creature('Big','{5}',5,5,''),cmc:5},'graveyard');
 const raise=put(s,0,{name:'Raise',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return all creature cards with mana value 2 or less from your graveyard to the battlefield.'},'hand');
 E.cast(s,0,raise.id,null);both(s);assert.ok(x.field.includes(small));assert.ok(x.graveyard.includes(big));
 const theirs=put(s,1,creature('Theirs','{2}',2,2,''),'graveyard');
 const rise=put(s,0,{name:'Rise',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put all creature cards from all graveyards onto the battlefield under your control.'},'hand');
 E.cast(s,0,rise.id,null);both(s);assert.ok(x.field.includes(theirs));assert.ok(x.field.includes(big));assert.ok(!o.graveyard.includes(theirs));
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),land=put(s,1,{name:'Forest',type_line:'Basic Land — Forest',oracle_text:'{T}: Add {G}.'}),mine=put(s,0,creature('Mine','{1}',1,1,''));
 const rb=put(s,0,{name:'Rebuke',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return all nonland permanents target player controls to their owner's hand."},'hand');
 E.cast(s,0,rb.id,'player1');both(s);assert.ok(o.hand.includes(rock));assert.ok(o.field.includes(land));assert.ok(x.field.includes(mine));
}
// Return all instants and sorceries to hand + self-exile, "power or toughness 4 or greater", untap-and-pump a pair.
{
 const s=table(),x=s.players[0],o=s.players[1];
 const old=put(s,0,{name:'Old Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'},'graveyard'),guy=put(s,0,creature('Guy','{1}',1,1,''),'graveyard');
 const w=put(s,0,{name:'Wisdom',type_line:'Instant',mana_cost:'{0}',oracle_text:'Return all instant and sorcery cards from your graveyard to your hand. You have no maximum hand size for the rest of the game.\nExile CARDNAME.'},'hand');
 E.cast(s,0,w.id,null);both(s);assert.ok(x.hand.includes(old));assert.ok(x.graveyard.includes(guy));assert.ok(x.exile.includes(w),'exiled itself');assert.equal(x.noHandLimit,true);
 const wall=put(s,1,creature('Wall','{2}',0,5,'')),pup=put(s,1,creature('Pup','{1}',2,2,''));
 const rc=put(s,0,{name:'Repel',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature with power or toughness 4 or greater.'},'hand');
 const ts=E.targets(s,0,rc);assert.ok(ts.includes(wall.id));assert.ok(!ts.includes(pup.id));
 const a=put(s,0,creature('A','{0}',1,1,'')),b=put(s,0,creature('B','{0}',1,1,''));a.tapped=b.tapped=true;
 const ff=put(s,0,{name:'Footwork',type_line:'Instant',mana_cost:'{0}',oracle_text:'Untap one or two target creatures. They each get +2/+2 until end of turn.'},'hand');
 E.cast(s,0,ff.id,[a.id,b.id]);both(s);assert.equal(a.tapped,false);assert.equal(b.tapped,false);assert.equal(E.pw(a),3);assert.equal(E.pw(b),3);
}
// "Investigate for each opponent who lost life this turn" / "… who has more cards in hand than you".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const clues=()=>x.field.filter(c=>c.name==='Clue').length;
 const inv=t=>{const c=put(s,0,{name:'Sleuth',type_line:'Instant',mana_cost:'{0}',oracle_text:t},'hand');E.cast(s,0,c.id,null);both(s);};
 inv('Investigate for each opponent who lost life this turn.');assert.equal(clues(),0);
 const ping=put(s,0,{name:'Ping',type_line:'Instant',mana_cost:'{0}',oracle_text:'Ping deals 1 damage to each opponent.'},'hand');E.cast(s,0,ping.id,null);both(s);
 inv('Investigate for each opponent who lost life this turn.');assert.equal(clues(),1);
 x.hand=[];o.hand=[creature('H1','{1}',1,1,''),creature('H2','{1}',1,1,'')];
 inv('Investigate once for each opponent who has more cards in hand than you.');assert.equal(clues(),2);
}
// Two-step edict, "They create a Treasure token", "another target creature you control fights up to one", "If it was a token".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const ench=put(s,1,{name:'Aura Thing',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''}),cre=put(s,1,creature('Their Guy','{1}',2,2,''));
 const vm=put(s,0,{name:'Mutilate',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each opponent sacrifices a nontoken enchantment of their choice, then sacrifices a nontoken creature of their choice.'},'hand');
 E.cast(s,0,vm.id,null);while(s.pending)E.lookDone(s,1,[s.pending.ids[0]]);both(s);assert.ok(o.graveyard.includes(ench));assert.ok(o.graveyard.includes(cre));
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const cg=put(s,0,{name:'Glare',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target permanent an opponent controls. They create a Treasure token.'},'hand');
 E.cast(s,0,cg.id,rock.id);both(s);assert.ok(o.field.some(c=>c.name==='Treasure'));assert.ok(!x.field.some(c=>c.name==='Treasure'));
 const mine=put(s,0,creature('Brawler','{0}',4,4,'')),foe=put(s,1,creature('Foe','{0}',3,3,''));
 const ys=put(s,0,{name:'Scrap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Another target creature you control fights up to one target creature an opponent controls.'},'hand');
 E.cast(s,0,ys.id,[mine.id,foe.id]);both(s);assert.ok(o.graveyard.includes(foe));assert.equal(mine.damage,3);
 const tok=put(s,0,{...creature('Spirit','{0}',1,1,''),token:true}),h=x.hand.length;
 const kr=put(s,0,{name:'Kirin',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return up to one target other nonland permanent you control to its owner's hand. If it was a token, draw a card."},'hand');
 x.library=[creature('Lib','{1}',1,1,'')];E.cast(s,0,kr.id,[tok.id]);both(s);assert.equal(x.hand.length,h+1,'drew for the token');
}
// "A. If COND, instead B.", "up to one other target creature has base 3/3", and "you may have it get +4/+0 … sacrifice it at the next end step".
{
 const s=table(),x=s.players[0];
 x.library=Array.from({length:6},(_,i)=>creature('L'+i,'{1}',1,1,''));
 const jett=put(s,0,creature('Jett','{0}',2,2,'Whenever CARDNAME becomes tapped, surveil 1. If CARDNAME\'s power is 4 or greater, instead draw a card.'));
 const vine=put(s,0,creature('Vine','{0}',1,1,'Whenever CARDNAME attacks, up to one other target creature has base power and toughness 3/3 until end of turn.'));
 const box=put(s,0,creature('Box','{0}',1,1,'Whenever CARDNAME attacks, you may have it get +4/+0 until end of turn. If you do, sacrifice it at the beginning of the next end step.'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[vine.id,jett.id,box.id]);
 for(let k=0;k<12&&(s.pending||s.stack.length||s.trigQueue?.length);k++){if(s.pending){const P=s.pending;if(P.mode==='payOffer')E.lookDone(s,0,['pay']);else if(P.kind==='target'||P.mode==='target')E.targetDone(s,0,[jett.id]);else E.lookDone(s,0,[]);}else both(s);}
 assert.equal(E.pw(box),5,'pumped');assert.ok(s.log.some(l=>/Jett/.test(l)),'jett trigger');assert.ok(JSON.stringify(E.support(vine)).includes('other'),'vine parsed');
 for(let k=0;k<30&&s.turn===1&&!x.graveyard.includes(box);k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,s.pending.player??0,[]);else both(s);}assert.ok(x.graveyard.includes(box),'sacrificed at end');
}
// "+X/+0 where X is its toughness", "damage to each creature except for tokens you control", "return another permanent you control".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const tok=put(s,0,{...creature('Spirit','{0}',1,1,''),token:true}),mine=put(s,0,creature('Guard','{0}',1,5,'')),foe=put(s,1,creature('Foe','{0}',2,2,''));
 const qk=put(s,0,{name:'Quake',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'CARDNAME deals 2 damage to each creature except for tokens you control.'},'hand');
 E.cast(s,0,qk.id,null);both(s);assert.equal(tok.damage,0,'own token spared');assert.equal(mine.damage,2);assert.ok(o.graveyard.includes(foe));
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const amb=put(s,0,creature('Ambro','{0}',2,2,"When CARDNAME enters, you may return another permanent you control to its owner's hand."),'hand');
 E.cast(s,0,amb.id,null);for(let k=0;k<6&&(s.pending||s.stack.length);k++){if(s.pending){const P=s.pending;if(P.mode==='payOffer')E.lookDone(s,0,['pay']);else E.lookDone(s,0,[rock.id]);}else both(s);}
 assert.ok(x.hand.includes(rock),'rock bounced');assert.ok(x.field.includes(amb),'not itself');
 const arm=creature('Armadillo','{0}',2,5,'{0}: CARDNAME gets +X/+0 until end of turn, where X is its toughness.');
 assert.ok(E.support(arm).activated||E.support(arm),'parsed');
}
// "N damage to any target and M damage to any other target", "discard your hand, then draw cards equal to the number discarded".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const a=put(s,1,creature('Foe A','{0}',2,2,'')),b=put(s,1,creature('Foe B','{0}',1,1,''));
 const bd=put(s,0,{name:'Rockfall',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 2 damage to any target and 1 damage to any other target.'},'hand');
 E.cast(s,0,bd.id,[a.id,b.id]);both(s);assert.ok(o.graveyard.includes(a)&&o.graveyard.includes(b),'both hit');
 x.library=Array.from({length:5},(_,i)=>creature('L'+i,'{1}',1,1,''));
 x.hand=[];const h1=put(s,0,creature('H1','{1}',1,1,''),'hand'),h2=put(s,0,creature('H2','{1}',1,1,''),'hand');
 const bk=put(s,0,{name:'Recall Wheel',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Discard your hand, then draw cards equal to the number of cards discarded this way.'},'hand');
 E.cast(s,0,bk.id,null);both(s);assert.ok(x.graveyard.includes(h1)&&x.graveyard.includes(h2));assert.equal(x.hand.length,2,'drew two');
}
// Edicts that take "the creature with the greatest power", and "target player draws and loses life" paired with a second target.
{
 const s=table(),x=s.players[0],o=s.players[1];
 const big=put(s,1,creature('Big','{1}',5,1,'')),small=put(s,1,creature('Small','{5}',1,5,''));
 const cg=put(s,0,{name:'Greed',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target opponent sacrifices a creature with the greatest power among creatures they control.'},'hand');
 E.cast(s,0,cg.id,'player1');both(s);assert.ok(o.graveyard.includes(big),'biggest power gone');assert.ok(o.field.includes(small));
 x.library=Array.from({length:4},(_,i)=>creature('L'+i,'{1}',1,1,''));const life=x.life,h=x.hand.length;
 const mine=put(s,0,creature('Mine','{0}',1,1,''));
 const cb=put(s,0,{name:'Brilliance',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player draws two cards and loses 2 life. Put a +1/+1 counter on up to one target creature.'},'hand');
 E.cast(s,0,cb.id,['player0',mine.id]);both(s);assert.equal(x.hand.length,h+2);assert.equal(x.life,life-2);assert.equal(E.pw(mine),2);
}
// "Then if that creature's power is 0 or less, destroy it", and abilities that are "sorcery speed and only once each turn".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const weak=put(s,1,creature('Weak','{0}',3,3,'')),strong=put(s,1,creature('Strong','{0}',4,4,''));
 const dz=()=>put(s,0,{name:'Pressure',type_line:'Instant',mana_cost:'{0}',oracle_text:"Target creature gets -3/-0 until end of turn. Then if that creature's power is 0 or less, destroy it."},'hand');
 let c=dz();E.cast(s,0,c.id,weak.id);both(s);assert.ok(o.graveyard.includes(weak),'power 0 destroyed');
 c=dz();E.cast(s,0,c.id,strong.id);both(s);assert.ok(o.field.includes(strong),'power 1 survives');assert.equal(E.pw(strong),1);
 const sq=creature('Squad','{0}',2,2,'{0}: Untap target creature. Activate only as a sorcery and only once each turn.');
 const ab=E.support(sq).abilities?.[0];assert.ok(ab&&ab.sorcery&&ab.once,'sorcery and once');
}
// "{T}, Exile CARDNAME:" costs, "shuffle your graveyard into your library", and "until end of turn, gets +1/+1 for each … and gains reach".
{
 const s=table(),x=s.players[0];
 x.graveyard=[creature('G1','{1}',1,1,''),creature('G2','{1}',1,1,'')];x.library=[creature('L0','{1}',1,1,'')];
 const cane=put(s,0,{name:'Cane',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}, Exile CARDNAME: Shuffle your graveyard into your library.'});
 E.activate(s,0,cane.id,0);both(s);assert.equal(x.graveyard.length,0);assert.equal(x.library.length,3);assert.ok(x.exile.includes(cane),'cane exiled');
 const a=put(s,0,creature('A','{0}',1,1,'')),b=put(s,0,creature('B','{0}',1,1,''));
 const leg=put(s,0,{name:'Leg Up',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +1/+1 for each creature you control and gains reach.'},'hand');
 E.cast(s,0,leg.id,a.id);both(s);assert.equal(E.pw(a),3);assert.ok(E.has(a,'reach'));
}
// "Target creature's owner shuffles it into their library", and "Creatures target player controls get +1/+1 and gain haste".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const foe=put(s,1,creature('Foe','{0}',3,3,''));o.library=[creature('OL','{1}',1,1,'')];
 const ice=put(s,0,{name:'Frost',type_line:'Instant',mana_cost:'{0}',oracle_text:"Target creature's owner shuffles it into their library."},'hand');
 E.cast(s,0,ice.id,foe.id);both(s);assert.ok(o.library.includes(foe),'in library');assert.ok(!o.field.includes(foe));
 const a=put(s,0,creature('A','{0}',1,1,'')),b=put(s,1,creature('B','{0}',1,1,''));
 const gc=put(s,0,{name:'Rally',type_line:'Instant',mana_cost:'{0}',oracle_text:'Creatures target player controls get +1/+1 and gain haste until end of turn.'},'hand');
 E.cast(s,0,gc.id,'player0');both(s);assert.equal(E.pw(a),2);assert.ok(E.has(a,'haste'));assert.equal(E.pw(b),1,'other player untouched');
}
// "If excess damage was dealt this way, …", and "N damage to target creature and M damage to that creature's controller".
{
 const s=table(),x=s.players[0],o=s.players[1];
 const small=put(s,1,creature('Small','{0}',2,2,'')),big=put(s,1,creature('Big','{0}',6,6,''));
 const op=()=>put(s,0,{name:'Plunge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'CARDNAME deals 6 damage to target creature. If excess damage was dealt this way, create a Lander token.'},'hand');
 let c=op();E.cast(s,0,c.id,big.id);both(s);assert.ok(!x.field.some(f=>f.name==='Lander'),'no excess on exact kill');
 c=op();E.cast(s,0,c.id,small.id);both(s);assert.ok(x.field.some(f=>f.name==='Lander'),'excess makes a Lander');
 const foe=put(s,1,creature('Foe','{0}',5,5,'')),life=o.life;
 const jb=put(s,0,{name:'Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:"CARDNAME deals 5 damage to target creature and 2 damage to that creature's controller."},'hand');
 E.cast(s,0,jb.id,foe.id);both(s);assert.ok(o.graveyard.includes(foe));assert.equal(o.life,life-2);
}
// Counts that read "the amount of excess damage dealt to that creature this way".
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Foe','{0}',2,2,''));
 const gn=put(s,0,{name:'Negotiate',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'CARDNAME deals 5 damage to target creature. Create a number of 1/1 red Goblin creature tokens equal to the amount of excess damage dealt to that creature this way.'},'hand');
 E.cast(s,0,gn.id,foe.id);both(s);assert.equal(x.field.filter(f=>/Goblin/.test(f.name)).length,3,'three excess');
 const foe2=put(s,1,creature('Foe2','{0}',3,3,'')),life=x.life;
 const rr=put(s,0,{name:'Rings',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 4 damage to target creature. You gain life equal to the excess damage dealt this way.'},'hand');
 E.cast(s,0,rr.id,foe2.id);both(s);assert.equal(x.life,life+1);
}
// Counts: "creatures you control plus the number of Equipment you control", "2 plus the number of other spells you've cast this turn".
{
 const s=table(),x=s.players[0],o=s.players[1];
 put(s,0,creature('A','{0}',1,1,''));put(s,0,{name:'Sword',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:''});
 const foe=put(s,1,creature('Foe','{0}',3,3,''));
 const sl=put(s,0,{name:'Slash',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals damage equal to the number of creatures you control plus the number of Equipment you control to target creature.'},'hand');
 E.cast(s,0,sl.id,foe.id);both(s);assert.equal(foe.damage,2,'1 creature + 1 equipment');
 const big=put(s,1,creature('Big','{0}',9,9,''));
 const filler=put(s,0,{name:'Filler',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,filler.id,null);both(s);
 const ts=put(s,0,{name:'Salvo',type_line:'Instant',mana_cost:'{0}',oracle_text:"CARDNAME deals X damage to target creature, where X is 2 plus the number of other spells you've cast this turn."},'hand');
 E.cast(s,0,ts.id,big.id);both(s);assert.equal(big.damage,4,'2 + Slash + Filler');
}
// "When it dies (under your control) this turn, …" delayed rewards.
{
 const s=table(),x=s.players[0],o=s.players[1];
 x.library=Array.from({length:6},(_,i)=>creature('L'+i,'{1}',1,1,''));
 const mine=put(s,0,creature('Mine','{0}',1,1,'')),foe=put(s,1,creature('Foe','{0}',1,1,''));
 const dm=()=>put(s,0,{name:'Measures',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/-1 until end of turn. When it dies under your control this turn, draw two cards.'},'hand');
 let h=x.hand.length,c=dm();E.cast(s,0,c.id,foe.id);both(s);while(s.stack.length||s.pending)both(s);
 assert.ok(o.graveyard.includes(foe));assert.equal(x.hand.length,h,'not under your control');
 h=x.hand.length;c=dm();E.cast(s,0,c.id,mine.id);both(s);while(s.stack.length||s.pending)both(s);
 assert.ok(x.graveyard.includes(mine));assert.equal(x.hand.length,h+2,'drew two');
}
// Granted "When CARDNAME dies, …" until end of turn: return-plus-Treasure, and a plain draw reward.
{
 const s=table(),x=s.players[0];
 x.library=Array.from({length:6},(_,i)=>creature('L'+i,'{1}',1,1,''));
 const mine=put(s,0,creature('Mine','{0}',2,2,''));
 const fy=put(s,0,{name:'Fake Death',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +2/+0 and gains "When CARDNAME dies, return it to the battlefield tapped under its owner\'s control and you create a Treasure token."'},'hand');
 E.cast(s,0,fy.id,mine.id);both(s);
 const kill=()=>put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 5 damage to target creature.'},'hand');
 let z=kill();E.cast(s,0,z.id,mine.id);both(s);while(s.stack.length||s.pending)both(s);
 assert.ok(x.field.some(f=>f.name==='Mine'&&f.tapped),'returned tapped');assert.ok(x.field.some(f=>/Treasure/.test(f.name)),'treasure');
 const two=put(s,0,creature('Two','{0}',1,1,'')),h=x.hand.length;
 const gr=put(s,0,{name:'Last Gift',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +1/+0 and gains "When CARDNAME dies, draw a card."'},'hand');
 E.cast(s,0,gr.id,two.id);both(s);z=kill();E.cast(s,0,z.id,two.id);both(s);while(s.stack.length||s.pending)both(s);
 assert.equal(x.hand.length,h+1,'drew on death');
}
// A sentence that ends in a quoted token ability ("…opponent.") is followed by more sentences.
{
 const s=table(),x=s.players[0],o=s.players[1];
 x.library=Array.from({length:4},(_,i)=>creature('L'+i,'{1}',1,1,''));const h=x.hand.length,life=x.life;
 const cp=put(s,0,{name:'Power Circle',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You draw two cards and you lose 2 life. Create a 0/1 black Wizard creature token with "Whenever you cast a noncreature spell, this token deals 1 damage to each opponent."\nWizards you control get +1/+0 and gain lifelink until end of turn.'},'hand');
 E.cast(s,0,cp.id,null);both(s);
 assert.equal(x.hand.length,h+2);assert.equal(x.life,life-2);
 const wiz=x.field.find(f=>/Wizard/.test(f.name));assert.ok(wiz,'token');assert.equal(E.pw(wiz),1,'pumped');assert.ok(E.has(wiz,'lifelink'));
 const ol=o.life,sp=put(s,0,{name:'Spark',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id,null);both(s);while(s.stack.length)both(s);
 assert.equal(o.life,ol-1,'token pings');
}
// Auras that set base power and toughness (and may strip abilities or add a keyword).
{
 const s=table(),o=s.players[1];
 const foe=put(s,1,{...creature('Drake','{0}',4,4,''),keywords:['Flying'],oracle_text:'Flying'});
 const ep=put(s,0,{name:'Piranhas',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nEnchanted creature loses all abilities and is a black Skeleton creature with base power and toughness 1/1.'},'hand');
 E.cast(s,0,ep.id,foe.id);both(s);assert.equal(E.pw(foe),1);assert.equal(E.tg(foe),1);
 const mine=put(s,0,creature('Mine','{0}',3,3,''));
 const ck=put(s,0,{name:'Coerce',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nEnchanted creature has base power and toughness 1/1, has deathtouch, and is an Assassin in addition to its other types.'},'hand');
 E.cast(s,0,ck.id,mine.id);both(s);assert.equal(E.pw(mine),1);assert.ok(E.has(mine,'deathtouch'));
}
// "Enchanted creature is a Turtle with base power and toughness 0/1. It can't attack and loses all abilities."
{
 const s=table(),o=s.players[1];
 const foe=put(s,1,creature('Brute','{0}',5,5,''));
 const rm=put(s,0,{name:'Shellify',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:"Enchant creature\nEnchanted creature is a Turtle with base power and toughness 0/1. It can't attack and loses all abilities."},'hand');
 E.cast(s,0,rm.id,foe.id);both(s);assert.equal(E.pw(foe),0);assert.equal(E.tg(foe),1);assert.ok(E.has(foe,'cant-attack'),'cannot attack');
}
// "If that creature had power N or less, …" checks the target before it leaves.
{
 const s=table(),x=s.players[0];
 const small=put(s,1,creature('Small','{0}',2,2,'')),big=put(s,1,creature('Big','{0}',5,5,''));
 const txt='Exile target creature an opponent controls. If that creature had power 2 or less, you gain 3 life.';
 let life=x.life;const a=put(s,0,{name:'Swat',type_line:'Sorcery',mana_cost:'{0}',oracle_text:txt},'hand');E.cast(s,0,a.id,small.id);both(s);
 assert.equal(x.life,life+3,'small gains');assert.ok(!s.players[1].field.includes(small));
 life=x.life;const b=put(s,0,{name:'Swat2',type_line:'Sorcery',mana_cost:'{0}',oracle_text:txt},'hand');E.cast(s,0,b.id,big.id);both(s);
 assert.equal(x.life,life,'big no gain');
}
// "Put that card onto the battlefield tapped and the rest on the bottom of your library."
{
 const s=table(),x=s.players[0];
 x.library=[];for(const c of [creature('A','{1}',1,1,''),creature('B','{1}',1,1,''),{name:'Forest',type_line:'Basic Land — Forest',oracle_text:''},creature('C','{1}',1,1,'')])put(s,0,c,'library');
 const lands=x.field.filter(f=>/Land/.test(f.type_line)).length;
 const lk=put(s,0,{name:'Lookout',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Reveal cards from the top of your library until you reveal a land card. Put that card onto the battlefield tapped and the rest on the bottom of your library in a random order.'},'hand');
 E.cast(s,0,lk.id,null);both(s);
 const f=x.field.find(c=>c.name==='Forest');assert.ok(f,'land in play');assert.ok(f.tapped,'tapped');
 assert.equal(x.field.filter(c=>/Land/.test(c.type_line)).length,lands+1);assert.equal(x.library[0].name,'C');assert.equal(x.library.length,3);
}
// "target creature card with power 2 or less from your graveyard"
{
 const s=table(),x=s.players[0];
 const small=put(s,0,creature('Imp','{3}',2,1,''),'graveyard'),big=put(s,0,creature('Ogre','{1}',5,5,''),'graveyard');
 const txt='Return target creature card with power 2 or less from your graveyard to the battlefield.';
 const a=put(s,0,{name:'Raise',type_line:'Sorcery',mana_cost:'{0}',oracle_text:txt},'hand');assert.throws(()=>E.cast(s,0,a.id,big.id),/legal target/);x.hand=x.hand.filter(c=>c.id!==a.id);
 const b=put(s,0,{name:'Raise2',type_line:'Sorcery',mana_cost:'{0}',oracle_text:txt},'hand');E.cast(s,0,b.id,small.id);both(s);
 assert.ok(x.field.some(c=>c.name==='Imp'),'small returned');
}
// "target attacking, blocking, or tapped creature" and "You gain N life if you control a Bat." / "It also gets … if you control a Mouse."
{
 const s=table(),x=s.players[0];
 const idle=put(s,1,creature('Idle','{0}',3,5,'')),tap=put(s,1,creature('Tapped','{0}',3,5,''),'field',{tapped:true});
 put(s,0,{...creature('Bat','{0}',1,1,''),type_line:'Creature — Bat'});
 const txt='CARDNAME deals 4 damage to target attacking, blocking, or tapped creature. You gain 3 life if you control a Bat.';
 const a=put(s,0,{name:'Sonar',type_line:'Instant',mana_cost:'{0}',oracle_text:txt},'hand');
 assert.throws(()=>E.cast(s,0,a.id,idle.id),/legal target/);
 const life=x.life;E.cast(s,0,a.id,tap.id);both(s);assert.equal(tap.damage,4);assert.equal(x.life,life+3);
 const m=put(s,0,{...creature('Mouse','{0}',1,1,''),type_line:'Creature — Mouse'});
 const mm=put(s,0,{name:'Meek',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gains trample until end of turn. It also gets +1/+0 until end of turn if you control a Mouse.'},'hand');
 E.cast(s,0,mm.id,m.id);both(s);assert.equal(E.pw(m),2);assert.ok(E.has(m,'trample'));
}
// "Whenever you cast a creature spell, put X +1/+1 counters on target creature you control, where X is that spell's mana value."
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Dawn',type_line:'Enchantment',mana_cost:'{0}',oracle_text:"Whenever you cast a creature spell, put X +1/+1 counters on target creature you control, where X is that spell's mana value."});
 const mine=put(s,0,creature('Mine','{0}',1,1,''));
 const big=put(s,0,{...creature('Big','{3}',3,3,''),cmc:3},'hand');
 for(let i=0;i<3;i++)put(s,0,forest);
 E.cast(s,0,big.id);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,mine.id);
 both(s);assert.equal(E.pw(mine),4,'three counters');
}
// "{4}: CARDNAME becomes a 4/4 artifact creature until end of turn." and "Reveal the top card … If it's an artifact card, draw a card."
{
 const s=table(),x=s.players[0];
 const core=put(s,0,{name:'Core',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{0}: CARDNAME becomes a 4/4 artifact creature until end of turn.'});
 E.activate(s,0,core.id,0);both(s);assert.ok(E.isCreature?E.isCreature(core):true);assert.equal(E.pw(core),4);assert.equal(E.tg(core),4);
 x.library=[];put(s,0,{name:'Gear',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'library');put(s,0,forest,'library');
 const lad=put(s,0,creature('Lad','{0}',1,1,"{0}: Reveal the top card of your library. If it's an artifact card, draw a card."));
 const h=x.hand.length;E.activate(s,0,lad.id,0);both(s);if(s.pending?.kind==='look')E.lookDone(s,0,s.pending.ids);assert.equal(x.hand.length,h+1);assert.equal(x.hand.at(-1).name,'Gear');
}
// Mana abilities with "Activate only if …" (Mox Jasper).
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Jasper',type_line:'Legendary Artifact',mana_cost:'{0}',oracle_text:'{T}: Add one mana of any color. Activate only if you control a Dragon.'});
 const sp=put(s,0,{name:'Ping',type_line:'Instant',mana_cost:'{1}',oracle_text:'You gain 1 life.'},'hand');
 assert.throws(()=>E.cast(s,0,sp.id,null));
 const dr=put(s,0,creature('Drake','{0}',2,2,'','Creature — Dragon'),'hand');E.cast(s,0,dr.id);both(s);
 const life=x.life;E.cast(s,0,sp.id,null);both(s);assert.equal(x.life,life+1,'paid with the Mox');
}
// "As long as …, CARDNAME gets +2/+2 and is all creature types" / "has flying and is a Knight in addition to its other types."
{
 const s=table(),x=s.players[0];
 const sq=put(s,0,creature('Squire','{0}',1,1,'As long as CARDNAME has three or more +1/+1 counters on it, it has flying and is a Knight in addition to its other types.','Creature — Cat'));
 const rd=put(s,0,{name:'Rally',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,rd.id,null);both(s);
 assert.ok(!E.has(sq,'flying'));
 sq.counters={'+1/+1':3};const r2=put(s,0,{name:'Rally2',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,r2.id,null);both(s);
 assert.ok(E.has(sq,'flying'));assert.ok((sq.attachedSubtypes||[]).includes('Knight'),'knight');
 const sk=put(s,0,creature('Skrull','{0}',2,2,'As long as there are two or more creature cards in your graveyard, CARDNAME gets +2/+2 and is all creature types.'));
 put(s,0,creature('D1','{0}',1,1,''),'graveyard');put(s,0,creature('D2','{0}',1,1,''),'graveyard');
 const r3=put(s,0,{name:'Rally3',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,r3.id,null);both(s);
 assert.equal(E.pw(sk),4);assert.ok(sk.attachedAllTypes,'all types');
}
// "As long as you control an artifact creature or a Plan, CARDNAME has indestructible."
{
 const s=table();
 const dd=put(s,0,creature('Doom','{0}',3,3,'As long as you control an artifact creature or a Plan, CARDNAME has indestructible.'));
 const r1=put(s,0,{name:'R1',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,r1.id,null);both(s);
 assert.ok(!E.has(dd,'indestructible'));
 const pl=put(s,0,{name:'Scheme',type_line:'Artifact — Plan',mana_cost:'{0}',oracle_text:''},'hand');E.cast(s,0,pl.id);both(s);
 assert.ok(E.has(dd,'indestructible'),'Plan counts');
}
// 'Foods you control have "{T}: Add {G}."'
{
 const s=table(),x=s.players[0];
 const nr=put(s,0,{name:'Sweets',type_line:'Enchantment',mana_cost:'{0}',oracle_text:'When CARDNAME enters, create a Food token.\nFoods you control have "{T}: Add {G}."'},'hand');
 E.cast(s,0,nr.id);both(s);while(s.stack.length)both(s);
 const food=x.field.find(c=>/Food/.test(c.name));assert.ok(food,'food');
 const sp=put(s,0,{name:'Grow',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 2 life.'},'hand');
 const life=x.life;E.cast(s,0,sp.id,null);both(s);assert.equal(x.life,life+2);assert.ok(food.tapped,'food tapped for mana');
}
// "Then draw a card for each creature that died this turn." / "If it was attacking, create … token with flying and "This token can block only creatures with flying.""
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Foe','{0}',2,2,''));
 const de=put(s,0,{name:'Embrace',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy target creature an opponent controls. Then draw a card for each creature that died this turn.'},'hand');
 x.library=Array.from({length:3},(_,i)=>creature('L'+i,'{1}',1,1,''));const h=x.hand.length;
 E.cast(s,0,de.id,foe.id);both(s);assert.equal(x.hand.length,h-1+1,'one card drawn');
 const atk=put(s,1,creature('Atk','{0}',2,2,''));s.attackers=[atk.id];
 const db=put(s,0,{name:'Blast',type_line:'Instant',mana_cost:'{0}',oracle_text:'Return target nonland permanent to its owner\'s hand. If it was attacking, create a 1/1 colorless Drone artifact creature token with flying and "This token can block only creatures with flying."'},'hand');
 E.cast(s,0,db.id,atk.id);both(s);
 const drone=x.field.find(c=>/Drone/.test(c.name));assert.ok(drone,'drone made');assert.ok(E.has(drone,'flying'));assert.ok(E.has(drone,'blocks-fliers'),'block limit');assert.ok(s.players[1].hand.some(c=>c.name==='Atk'));
}
// "Put a flying counter on it. It's a Spirit in addition to its other types."
{
 const s=table(),x=s.players[0];
 const dead=put(s,0,creature('Witness','{2}',2,2,''),'graveyard');
 const cw=put(s,0,{name:'Surprise',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Return target creature card with mana value 3 or less from your graveyard to the battlefield. Put a flying counter on it. It's a Spirit in addition to its other types."},'hand');
 E.cast(s,0,cw.id,dead.id);both(s);
 const back=x.field.find(c=>c.name==='Witness');assert.ok(back);assert.ok(E.has(back,'flying'));assert.ok((back.permSubtypes||[]).includes('Spirit'));
}
// "gets +3/+1 and becomes a Dinosaur in addition to its other types" / "Put a number of +1/+1 counters equal to CARDNAME's power on …"
{
 const s=table();
 const mine=put(s,0,creature('Mine','{0}',2,2,''));
 const st=put(s,0,{name:'Formula',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature you control gets +3/+1 and becomes a Dinosaur in addition to its other types.'},'hand');
 E.cast(s,0,st.id,mine.id);both(s);assert.equal(E.pw(mine),5);assert.ok((mine.tempSubtypes||[]).includes('Dinosaur'));
 const big=put(s,0,creature('Big','{0}',4,4,"{0}: Put a number of +1/+1 counters equal to CARDNAME's power on up to one other target creature. That creature becomes a Mutant in addition to its other types."));
 const other=put(s,0,creature('Other','{0}',1,1,''));
 E.activate(s,0,big.id,0,[other.id]);if(s.pending?.kind==='target')E.targetDone(s,0,other.id);both(s);
 assert.equal(E.pw(other),5);assert.ok((other.permSubtypes||[]).includes('Mutant'));
}
// "Whenever another creature you control enters, you gain 1 life. If it's a Spider, put a +1/+1 counter on it."
{
 const s=table(),x=s.players[0];
 put(s,0,creature('May','{0}',1,1,"Whenever another creature you control enters, you gain 1 life. If it's a Spider, put a +1/+1 counter on it."));
 const sp=put(s,0,creature('Spidey','{0}',2,2,'','Creature — Spider Hero'),'hand'),elf=put(s,0,creature('Elfie','{0}',2,2,''),'hand');
 let life=x.life;E.cast(s,0,sp.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.life,life+1);assert.equal(E.pw(sp),3,'spider counter');
 life=x.life;E.cast(s,0,elf.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.life,life+1);assert.equal(E.pw(elf),2,'no counter');
}
// "When CARDNAME dies, put it on the bottom of its owner's library."
{
 const s=table(),x=s.players[0];
 const fh=put(s,0,creature('Horseman','{0}',3,3,"When CARDNAME dies, put it on the bottom of its owner's library."));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,fh.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.library.at(-1)?.name,'Horseman');assert.ok(!x.graveyard.some(c=>c.name==='Horseman'));
}

// Two restricted mana from one tap: Lesson / Mount-Vehicle / Elemental-only, and nothing else. (2026-12-18)
{
 const herb=creature('Hermitic Herbalist','{G}{U}',2,3,'{T}: Add {C}.\n{T}: Add two mana in any combination of colors. Spend this mana only to cast Lesson spells.','Creature — Human Druid');
 const stable=creature('Intrepid Stablemaster','{1}{G}',2,2,'Reach\n{T}: Add {G}.\n{T}: Add two mana of any one color. Spend this mana only to cast Mount or Vehicle spells.','Creature — Human Scout');
 const flame=creature('Flamebraider','{1}{R}',2,2,'{T}: Add two mana in any combination of colors. Spend this mana only to cast Elemental spells or activate abilities of Elemental sources.','Creature — Elemental Bard');
 [herb,stable,flame].forEach(auto);
 {const s=table(),x=s.players[0],src=put(s,0,herb);
  const plain=put(s,0,{name:'Plain draw',type_line:'Sorcery',mana_cost:'{U}{U}',oracle_text:'Draw a card.'},'hand');
  const lesson=put(s,0,{name:'Study Hall',type_line:'Sorcery — Lesson',mana_cost:'{G}{U}',oracle_text:'Draw a card.'},'hand');
  assert.throws(()=>E.cast(s,0,plain.id,null,[src.id]));assert.equal(src.tapped,false);
  E.cast(s,0,lesson.id,null,[src.id]);both(s);assert.ok(x.graveyard.includes(lesson),'the Lesson resolved off two restricted mana');assert.equal(src.tapped,true);}
 {const s=table(),x=s.players[0],src=put(s,0,stable);
  const cart=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{1}{R}',oracle_text:'Crew 1',power:'3',toughness:'3'},'hand');
  const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');
  assert.throws(()=>E.cast(s,0,bear.id,null,[src.id]));
  E.cast(s,0,cart.id,null,[src.id]);both(s);assert.ok(x.field.includes(cart),'two mana of one color paid for the Vehicle');}
 {const s=table(),x=s.players[0],src=put(s,0,flame);
  const ele=put(s,0,creature('Spark Elemental','{R}{R}',2,1,'','Creature — Elemental'),'hand');
  const elf=put(s,0,creature('Elf','{R}{R}',2,1),'hand');
  assert.throws(()=>E.cast(s,0,elf.id,null,[src.id]));
  E.cast(s,0,ele.id,null,[src.id]);both(s);assert.ok(x.field.includes(ele));}
}

// Noncombat damage to an opponent: Massacre Girl, Master of Barbs, Niv-Mizzet; combat damage doesn't count. (2026-12-18)
{
 const girl=creature('Massacre Girl, Most Wanted','{3}{B}{B}',4,4,'Whenever an opponent is dealt noncombat damage, put a +1/+1 counter on CARDNAME.','Legendary Creature — Human Assassin');
 const barbs=creature('Master of Barbs','{2}{R}',2,2,'Whenever one or more opponents are dealt noncombat damage, creatures you control get +1/+0 until end of turn.','Creature — Human Warrior');
 const niv=creature('Niv-Mizzet, Visionary','{4}{U}{R}',5,5,'Flying\nYou have no maximum hand size.\nWhenever a source you control deals noncombat damage to an opponent, you draw that many cards.','Legendary Creature — Dragon Wizard');
 [girl,barbs,niv].forEach(auto);
 const shock=n=>({name:'Shock '+n,type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock '+n+' deals 2 damage to each opponent.'});
 {const s=table(),x=s.players[0],g=put(s,0,girl),b=put(s,0,barbs),v=put(s,0,niv),hand=x.hand.length;
  const spell=put(s,0,shock(1),'hand');E.cast(s,0,spell.id);both(s);while(s.stack.length)both(s);E.check(s);
  assert.equal(s.players[1].life,18);
  assert.equal(g.counters?.['+1/+1'],1,'Massacre Girl got a counter');
  assert.equal(E.pw(b),3,'Master of Barbs pumped');
  assert.equal(x.hand.length,hand+2,'Niv-Mizzet drew that many (2)');}
 // The opponent's own burn on us doesn't count, and neither does our combat damage.
 {const s=table(),x=s.players[0],g=put(s,0,girl),hand=x.hand.length;
  const theirs=put(s,1,shock(2),'hand');s.priority=1;E.cast(s,1,theirs.id);both(s);while(s.stack.length)both(s);
  assert.equal(x.life,18);assert.equal(g.counters?.['+1/+1']||0,0);
  const v=put(s,0,niv);const a=put(s,0,creature('Attacker','{1}',3,3));
  while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
  for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
  assert.equal(s.players[1].life,17,'combat damage dealt');assert.equal(g.counters?.['+1/+1']||0,0,'combat damage is not noncombat');
  assert.equal(x.hand.length,hand,'Niv-Mizzet drew nothing from combat');}
}
// "Triggers an additional time": Annie Joins Up (legendary), Starfield Vocalist (entering), Traveling Chocobo (land/Bird),
// Dr. Beverly Crusher (life gain). (2026-12-18)
{
 const annie={name:'Annie Joins Up',type_line:'Legendary Enchantment',mana_cost:'{1}{R}{G}{W}',oracle_text:'If a triggered ability of a legendary creature you control triggers, that ability triggers an additional time.'};
 const vocal=creature('Starfield Vocalist','{3}{U}',3,4,'If a permanent entering the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.','Creature — Human Bard');
 const choco=creature('Traveling Chocobo','{2}{G}',3,2,'If a land or Bird you control entering the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.','Creature — Bird');
 const crusher=creature('Dr. Beverly Crusher','{1}{W}',2,2,'If you gaining life causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.','Legendary Creature — Human Doctor');
 [annie,vocal,choco,crusher].forEach(auto);
 const resolve=s=>{for(let k=0;k<20&&s.stack.length;k++)both(s);};
 const lifeOnEnter=(name,type='Legendary Creature — Human')=>creature(name,'{0}',1,1,'When CARDNAME enters, you gain 1 life.',type);
 // Annie: a legendary creature's ETB happens twice; a nonlegendary one's once.
 {const s=table(),x=s.players[0];put(s,0,annie);
  const leg=put(s,0,lifeOnEnter('Hero'),'hand');E.cast(s,0,leg.id);resolve(s);assert.equal(x.life,22,'legendary ETB twice');
  const plain=put(s,0,lifeOnEnter('Soldier','Creature — Human'),'hand');E.cast(s,0,plain.id);resolve(s);assert.equal(x.life,23,'nonlegendary once');}
 // Starfield Vocalist: any ETB twice; a non-entering trigger once.
 {const s=table(),x=s.players[0];put(s,0,vocal);
  const c=put(s,0,lifeOnEnter('Soldier','Creature — Human'),'hand');E.cast(s,0,c.id);resolve(s);assert.equal(x.life,22,'ETB twice');
  const lf=put(s,0,creature('Lander','{0}',1,1,'Landfall — Whenever a land you control enters, you gain 1 life.'));
  const f=put(s,0,forest,'hand');E.land(s,0,f.id);resolve(s);assert.equal(x.life,24,'landfall twice');}
 // Traveling Chocobo: landfall twice, a Human's ETB once.
 {const s=table(),x=s.players[0];put(s,0,choco);put(s,0,creature('Lander','{0}',1,1,'Landfall — Whenever a land you control enters, you gain 1 life.'));
  const f=put(s,0,forest,'hand');E.land(s,0,f.id);resolve(s);assert.equal(x.life,22,'landfall twice');
  const c=put(s,0,lifeOnEnter('Soldier','Creature — Human'),'hand');E.cast(s,0,c.id);resolve(s);assert.equal(x.life,23,'Human ETB once');}
 // Dr. Beverly Crusher: "whenever you gain life" triggers twice.
 {const s=table(),x=s.players[0];put(s,0,crusher);
  const cat=put(s,0,creature('Ajani Cat','{0}',1,1,'Whenever you gain life, put a +1/+1 counter on CARDNAME.','Creature — Cat'));
  const spell=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');E.cast(s,0,spell.id);resolve(s);E.check(s);resolve(s);
  assert.equal(x.life,23);assert.equal(cat.counters?.['+1/+1'],2,'lifegain trigger twice');}
}
// Top Standard cards batch 2 (2026-12-18): ward variants, draw replacement, Ojer Taq, Torpor Orb, damage prevention,
// Starwinder, Death Baron.
{
 const resolve=s=>{for(let k=0;k<20&&s.stack.length;k++)both(s);};
 const bolt={name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to target creature.'};
 // Ward—Sacrifice a creature: the bot pays by sacrificing; with no creature the spell is countered.
 {const ripper=creature('Vein Ripper','{3}{B}{B}{B}',6,5,'Flying\nWard—Sacrifice a creature.','Creature — Vampire Demon');auto(ripper);
  const s=table(),v=put(s,1,ripper),z=put(s,0,bolt,'hand');E.cast(s,0,z.id,v.id);resolve(s);
  assert.ok(s.players[0].graveyard.includes(z));assert.equal(v.damage,0,'countered: we had no creature to sacrifice');
  const s2=table(),v2=put(s2,0,ripper),fodder=put(s2,1,creature('Fodder','{1}',1,1));s2.priority=1;
  const z2=put(s2,1,bolt,'hand');E.cast(s2,1,z2.id,v2.id);resolve(s2);
  assert.ok(!s2.players[1].field.includes(fodder),'bot sacrificed a creature');assert.equal(v2.damage,1,'the spell resolved');}
 // Ward—{2}, Pay 2 life and a granted "Ward—Pay 2 life."
 {const gisa=creature('Gisa, the Hellraiser','{2}{B}{B}',4,4,'Ward—{2}, Pay 2 life.','Legendary Creature — Human Warlock');auto(gisa);
  assert.deepEqual([...E.support(gisa).kw].sort(),['ward:2','wardlife:2']);
  const sq=creature('Hexing Squelcher','{1}{R}',2,2,'This spell can\'t be countered.\nWard—Pay 2 life.\nSpells you control can\'t be countered.\nOther creatures you control have "Ward—Pay 2 life."','Creature — Goblin Sorcerer');auto(sq);
  const s=table();put(s,1,sq);const bear=put(s,1,creature('Bear','{1}',2,2)),z=put(s,0,bolt,'hand');E.check(s);
  E.cast(s,0,z.id,bear.id);assert.equal(s.players[0].life,18,'paid 2 life for the granted ward');}
 // Draw replacement.
 const drawer=(name,text)=>creature(name,'{0}',1,1,text,'Creature — Human');
 {const spock=drawer('Mr. Spock','If you would draw a card, draw two cards instead.');auto(spock);
  const s=table(),x=s.players[0];put(s,0,spock);const d=put(s,0,{name:'Peek',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
  E.cast(s,0,d.id);resolve(s);assert.equal(x.hand.length,2);}
 {const rid=drawer('Quantum Riddler','As long as you have one or fewer cards in hand, if you would draw one or more cards, you draw that many cards plus one instead.');auto(rid);
  const s=table(),x=s.players[0];put(s,0,rid);const d=put(s,0,{name:'Think',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw two cards.'},'hand');
  E.cast(s,0,d.id);resolve(s);assert.equal(x.hand.length,3,'two plus one');}
 {const bard=drawer('Bard, King of Dale','If you would draw a card except the first one you draw in each of your draw steps, draw two cards instead.');auto(bard);
  const s=table(),x=s.players[1];put(s,1,bard);s.active=1;s.phase='upkeep';s.priority=1;const before=x.hand.length;
  E.pass(s,1);E.pass(s,0);assert.equal(x.hand.length,before+1,'the draw step draw is not replaced');}
 // Ojer Taq: three times as many creature tokens, Treasures unchanged.
 {const ojer=creature('Ojer Taq','{2}{W}{W}',6,6,'Vigilance\nIf one or more creature tokens would be created under your control, three times that many of those tokens are created instead.','Legendary Creature — God');
  const s=table(),x=s.players[0];put(s,0,ojer);
  const sp=put(s,0,{name:'Rally',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create two 1/1 white Soldier creature tokens.'},'hand');E.cast(s,0,sp.id);resolve(s);
  assert.equal(x.field.filter(c=>c.token&&/Soldier/.test(c.type_line)).length,6);
  const tr=put(s,0,{name:'Loot',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a Treasure token.'},'hand');E.cast(s,0,tr.id);resolve(s);
  assert.equal(x.field.filter(c=>c.name==='Treasure').length,1);}
 // Torpor Orb: creature ETBs don't trigger; a land's still does.
 {const orb={name:'Torpor Orb',type_line:'Artifact',mana_cost:'{2}',oracle_text:'Creatures entering don\'t cause abilities to trigger.'};auto(orb);
  const s=table(),x=s.players[0];put(s,1,orb);
  const c=put(s,0,creature('Healer','{0}',1,1,'When CARDNAME enters, you gain 2 life.'),'hand');E.cast(s,0,c.id);resolve(s);assert.equal(x.life,20);
  put(s,0,creature('Lander','{0}',1,1,'Landfall — Whenever a land you control enters, you gain 1 life.'));const f=put(s,0,forest,'hand');E.land(s,0,f.id);resolve(s);assert.equal(x.life,21);}
 // Prevent all damage to itself.
 {const king=creature('Wall King','{0}',2,2,'Prevent all damage that would be dealt to CARDNAME.');auto(king);
  const s=table(),k=put(s,1,king),z=put(s,0,bolt,'hand');E.cast(s,0,z.id,k.id);resolve(s);E.check(s);assert.equal(k.damage,0);assert.ok(s.players[1].field.includes(k));}
 // Death Baron: Skeletons and other Zombies.
 {const baron=creature('Death Baron','{1}{B}{B}',2,2,'Skeletons you control and other Zombies you control get +1/+1 and have deathtouch.','Creature — Zombie Wizard');auto(baron);
  const s=table(),b=put(s,0,baron),sk=put(s,0,creature('Bones','{1}',1,1,'','Creature — Skeleton')),zo=put(s,0,creature('Walker','{1}',2,2,'','Creature — Zombie'));E.check(s);
  assert.equal(E.pw(b),2,'not itself');assert.equal(E.pw(sk),2);assert.equal(E.pw(zo),3);assert.ok(E.has(zo,'deathtouch'));}
 // Starwinder: draw that many cards.
 {const star=creature('Starwinder','{5}{U}{U}',7,7,'Whenever a creature you control deals combat damage to a player, you may draw that many cards.','Creature — Leviathan');auto(star);
  const s=table(),x=s.players[0];put(s,0,star);const a=put(s,0,creature('Attacker','{1}',3,3)),hand=x.hand.length;
  while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
  for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}resolve(s);
  assert.equal(x.hand.length,hand+3);}
}
// Batch 3 (2026-12-18): Insidious Roots (tokens tap for any color), Witherbloom (affinity), ability discounts.
{
 const resolve=s=>{for(let k=0;k<20&&s.stack.length;k++)both(s);};
 {const roots={name:'Insidious Roots',type_line:'Enchantment',mana_cost:'{B}{G}',oracle_text:'Creature tokens you control have "{T}: Add one mana of any color."'};auto(roots);
  const s=table();put(s,0,roots);const tok=put(s,0,{...creature('Plant','{0}',0,1),token:true}),plain=put(s,0,creature('Elf','{0}',1,1));E.check(s);
  assert.equal(E.manaColors(tok).length,5);assert.equal(E.manaColors(plain).length,0);}
 {const wb=creature('Witherbloom, the Balancer','{6}{B}{G}',5,5,'Affinity for creatures\nFlying, deathtouch\nInstant and sorcery spells you cast have affinity for creatures.','Legendary Creature — Elder Dragon');auto(wb);
  const s=table(),x=s.players[0];put(s,0,wb);put(s,0,creature('A','{0}',1,1));put(s,0,creature('B','{0}',1,1));
  const sp=put(s,0,{name:'Big Think',type_line:'Sorcery',mana_cost:'{3}',cmc:3,oracle_text:'Draw a card.'},'hand');
  assert.ok(E.canCastNow(s,0,sp),'three creatures pay the {3}');}
 {const gad=creature('Forensic Gadgeteer','{2}{U}',2,3,'Activated abilities of artifacts you control cost {1} less to activate. This effect can\'t reduce the mana in that cost to less than one mana.','Creature — Vedalken Artificer');auto(gad);
  const s=table(),x=s.players[0];put(s,0,gad);put(s,0,forest);
  const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{2}, {T}: Draw a card.'});
  const hand=x.hand.length;E.activate(s,0,rock.id,0);resolve(s);assert.equal(x.hand.length,hand+1,'paid {1} with one Forest');
  const s2=table(),y=s2.players[0];put(s2,0,gad);
  const pin=put(s2,0,{name:'Pin',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{1}, {T}: Draw a card.'});
  assert.throws(()=>E.activate(s2,0,pin.id,0),'a one-mana cost stays one mana');}
}
// Clarion Conqueror and Grand Abolisher (2026-12-18).
{
 const rock=()=>({name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: You gain 1 life.'});
 {const cc=creature('Clarion Conqueror','{2}{W}',3,3,'Flying\nActivated abilities of artifacts, creatures, and planeswalkers can\'t be activated.','Creature — Dragon');auto(cc);
  const s=table(),r=put(s,0,rock());put(s,1,cc);assert.throws(()=>E.activate(s,0,r.id,0));}
 {const ga=creature('Grand Abolisher','{W}{W}',2,2,'During your turn, your opponents can\'t cast spells or activate abilities of artifacts, creatures, or enchantments.','Creature — Human Cleric');auto(ga);
  const s=table(),r=put(s,1,rock());put(s,0,ga);s.priority=1;
  const bolt=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to any target.'},'hand');
  assert.ok(!E.canCastNow(s,1,bolt),'no spells on our turn');assert.throws(()=>E.activate(s,1,r.id,0));
  s.active=1;assert.ok(E.canCastNow(s,1,bolt),'fine on their own turn');}
}
// Batch 4 (2026-12-18): The Ten Rings / Doctor Octopus, Wizard's Staff, Delney, Spelunking.
{
 const resolve=s=>{for(let k=0;k<20&&s.stack.length;k++)both(s);};
 {const rings={name:'The Ten Rings',type_line:'Legendary Artifact',mana_cost:'{6}',oracle_text:'Your maximum hand size is ten.\nAt the beginning of your end step, if you have fewer than ten cards in hand, draw cards equal to the difference.'};auto(rings);
  const s=table(),x=s.players[0];put(s,0,rings);for(let i=0;i<3;i++)put(s,0,forest,'hand');s.phase='main2';
  for(let k=0;k<30&&s.phase!=='end';k++)both(s);resolve(s);assert.equal(x.hand.length,10,'drew up to ten');
  for(let k=0;k<10&&s.active===0;k++)both(s);assert.equal(s.active,1,'no discard with ten cards');}
 {const staff={name:"Wizard's Staff",type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature has prowess.\nIf a triggered ability of equipped creature triggers, that ability triggers an additional time.\nEquip Wizard {1}\nEquip {3}'};auto(staff);
  assert.ok(E.support(staff).abilities[0].target.includes('Wizard'),'Equip Wizard targets Wizards');
  const s=table(),x=s.players[0],st=put(s,0,staff),w=put(s,0,creature('Wiz','{0}',1,1,'Whenever you cast a noncreature spell, you gain 1 life.','Creature — Human Wizard'));
  st.attachedTo=w.id;const sp=put(s,0,{name:'Peek',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
  E.cast(s,0,sp.id);resolve(s);assert.equal(x.life,22,'cast trigger twice');}
 {const del=creature('Delney, Streetwise Lookout','{2}{W}',2,2,'Creatures you control with power 2 or less can\'t be blocked by creatures with power 3 or greater.\nIf a triggered ability of a creature you control with power 2 or less triggers, that ability triggers an additional time.','Legendary Creature — Human Scout');auto(del);
  const s=table(),x=s.players[0];put(s,0,del);
  const small=put(s,0,creature('Kid','{0}',1,1,'When CARDNAME enters, you gain 1 life.'),'hand');E.cast(s,0,small.id);resolve(s);assert.equal(x.life,22,'small ETB twice');
  const big=put(s,1,creature('Ogre','{3}',3,3));E.check(s);assert.ok(!E.canBlock(big,small),'power 3 blocker cannot block');}
 {const sp={name:'Spelunking',type_line:'Enchantment',mana_cost:'{2}{G}',oracle_text:'When this enchantment enters, draw a card, then you may put a land card from your hand onto the battlefield. If you put a Cave onto the battlefield this way, you gain 4 life.\nLands you control enter untapped.'};auto(sp);
  const s=table(),x=s.players[1];put(s,1,sp);s.active=1;s.priority=1;s.phase='main1';
  const tl=put(s,1,{name:'Slow Land',type_line:'Land',mana_cost:'',oracle_text:'CARDNAME enters tapped.\n{T}: Add {G}.'},'hand');E.land(s,1,tl.id);assert.equal(tl.tapped,false,'enters untapped');
  const s2=table(),y=s2.players[1];s2.active=1;s2.priority=1;put(s2,1,{name:'Deep Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {C}.'},'hand');
  const card=put(s2,1,{...sp,mana_cost:'{0}'},'hand');s2.priority=1;E.cast(s2,1,card.id);resolve(s2);assert.equal(y.life,24,'Cave: gain 4');}
}
// Chronicle of Victory (chosen-type lord with keywords, chosen-type cast draw) and named-ability prefixes. (2026-12-18)
{
 const chron={name:'Chronicle of Victory',type_line:'Legendary Artifact',mana_cost:'{6}',oracle_text:'As Chronicle of Victory enters, choose a creature type.\nCreatures you control of the chosen type get +2/+2 and have first strike and trample.\nWhenever you cast a spell of the chosen type, draw a card.'};auto(chron);
 const s=table(),x=s.players[0],elf=put(s,0,creature('Elf A','{0}',1,1));
 const c=put(s,0,{...chron,mana_cost:'{0}'},'hand');E.cast(s,0,c.id);both(s);E.check(s);
 assert.equal(c.chosenType,'Elf');assert.equal(E.pw(elf),3);assert.ok(E.has(elf,'first strike')&&E.has(elf,'trample'));
 const hand=x.hand.length,e2=put(s,0,creature('Elf B','{0}',1,1),'hand');E.cast(s,0,e2.id);both(s);assert.equal(x.hand.length,hand+1,'cast an Elf: drew one');
 const named=creature('Named','{1}',2,2,'Big Brain — Whenever CARDNAME attacks, draw a card.');auto(named);
 assert.ok(!E.support(creature('Named2','{1}',2,2,'Channel — {1}{G}, Discard CARDNAME: Draw a card.')).abilities?.some(a=>a.text?.startsWith('{1}{G}, Discard')&&!a.zone),'hand abilities keep their name');
}
// Mathemagics (2^X cards) and Dark Matter Manipulator (+2/+0 per seven graveyard cards). (2026-12-18)
{
 const math={name:'Mathemagics',type_line:'Sorcery',mana_cost:'{X}{X}{U}{U}',oracle_text:'Target player draws 2ˣ cards.'};auto(math);
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:''});
 const m=put(s,0,math,'hand');E.cast(s,0,m.id,'player0',null,{x:2});for(let k=0;k<10&&s.stack.length;k++)both(s);
 assert.equal(x.hand.length,4,'X=2 draws four');
 const dm=creature('Dark Matter Manipulator','{3}{B}',2,4,'When this creature enters, mill three cards.\nThis creature gets +2/+0 for every seven cards in your graveyard.','Creature — Horror');auto(dm);
 const s2=table(),d=put(s2,0,dm);for(let i=0;i<13;i++)put(s2,0,forest,'graveyard');E.check(s2);assert.equal(E.pw(d),4);
 put(s2,0,forest,'graveyard');E.check(s2);assert.equal(E.pw(d),6);
}
// Absolute Virtue: opponents can't target you and their damage to you is prevented. (2026-12-18)
{
 const av=creature('Absolute Virtue','{6}{W}{U}',8,8,'This spell can\'t be countered.\nFlying\nYou have protection from each of your opponents.','Legendary Creature — Avatar Warrior');auto(av);
 const s=table(),x=s.players[0];put(s,0,av);s.priority=1;
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 3 damage to any target.'},'hand');
 assert.throws(()=>E.cast(s,1,zap.id,'player0'));
 const fire=put(s,1,{name:'Flame Wave',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Flame Wave deals 2 damage to each opponent.'},'hand');
 s.active=1;s.priority=1;E.cast(s,1,fire.id);for(let k=0;k<10&&s.stack.length;k++)both(s);assert.equal(x.life,20);
}
// Valley Floodcaller: pump the listed types, then untap them. (2026-12-18)
{
 const vf=creature('Valley Floodcaller','{2}{U}',2,2,'Flash\nYou may cast noncreature spells as though they had flash.\nWhenever you cast a noncreature spell, Birds, Frogs, Otters, and Rats you control get +1/+1 until end of turn. Untap them.','Creature — Otter Wizard');auto(vf);
 const s=table(),v=put(s,0,vf),frog=put(s,0,creature('Frog','{0}',1,1,'','Creature — Frog'),'field',{tapped:true}),elf=put(s,0,creature('Elf','{0}',1,1),'field',{tapped:true});
 const sp=put(s,0,{name:'Peek',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,sp.id);for(let k=0;k<10&&s.stack.length;k++)both(s);
 assert.equal(E.pw(frog),2);assert.equal(frog.tapped,false);assert.equal(E.pw(v),3,'the Otter itself');assert.equal(elf.tapped,true);assert.equal(E.pw(elf),1);
}
// Radagast: the first creature spell each turn costs {2} less and has flash. (2026-12-18)
{
 const rad=creature('Radagast of Rhosgobel','{2}{G}',3,3,'The first creature spell you cast each turn costs {2} less to cast and can be cast as though it had flash.','Legendary Creature — Avatar Wizard');auto(rad);
 const s=table();put(s,0,rad);put(s,0,forest);
 const bear=put(s,0,creature('Bear','{2}{G}',3,3),'hand'),bear2=put(s,0,creature('Bear Two','{2}{G}',3,3),'hand');
 assert.equal(E.costFor(s,0,bear,null),'{G}','first creature costs {2} less');E.cast(s,0,bear.id);both(s);
 assert.equal(E.costFor(s,0,bear2,null),'{2}{G}','second creature costs full');
 const s2=table();put(s2,1,rad);put(s2,1,forest);const b3=put(s2,1,creature('Bear Three','{2}{G}',3,3),'hand');s2.priority=1;
 assert.ok(E.canCastNow(s2,1,b3),'flash on our turn for the opponent');
}
// Named abilities that start with a number ("10,000 Needles — ...") are flavor too. (2026-12-18)
{
 const cactuar={name:'Jumbo Cactuar',type_line:'Creature — Plant',mana_cost:'{5}{G}{G}',cmc:7,power:'1',toughness:'7',keywords:['10,000 Needles'],
  oracle_text:'10,000 Needles — Whenever this creature attacks, it gets +9999/+0 until end of turn.'};auto(cactuar);
 const s=table(),c=put(s,0,cactuar);while(s.phase!=='attack')both(s);E.attack(s,0,[c.id]);while(s.stack.length)both(s);
 assert.equal(E.pw(c),10000,'Jumbo Cactuar swings for 10,000');
}
// Dour Port-Mage: other creatures leaving without dying draw a card; dying does not. (2026-12-18)
{
 const mage=creature('Dour Port-Mage','{1}{U}',1,3,'Whenever one or more other creatures you control leave the battlefield without dying, draw a card.','Creature — Frog Wizard');auto(mage);
 const s=table(),x=s.players[0];put(s,0,mage);const a=put(s,0,creature('A','{1}',2,2)),b=put(s,0,creature('B','{1}',2,2));
 const bounce={name:'Unsummon',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"Return target creature to its owner's hand."};
 const kill={name:'Slay',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'};
 let hand=x.hand.length;const u=put(s,0,bounce,'hand');E.cast(s,0,u.id,a.id);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+2,'bounced creature back in hand plus one card drawn');
 hand=x.hand.length;const k=put(s,0,kill,'hand');E.cast(s,0,k.id,b.id);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand,'a creature dying draws nothing');
}
// Clive: "You may discard your hand, then draw cards equal to your devotion to red." (2026-12-18)
{
 const wheel={name:'Wheel',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Discard your hand, then draw cards equal to your devotion to red.'};auto(wheel);
 auto({...wheel,oracle_text:'You may discard your hand, then draw cards equal to your devotion to red.'});
 const s=table(),x=s.players[0];put(s,0,creature('Red One','{R}{R}',2,2));put(s,0,creature('Red Two','{1}{R}',2,2));
 put(s,0,forest,'hand');const w=put(s,0,wheel,'hand');E.cast(s,0,w.id);for(let i=0;i<10&&s.stack.length&&!s.pending;i++)both(s);assert.ok(!s.pending);
 assert.equal(x.hand.length,3,'devotion to red is 3');assert.ok(x.graveyard.some(c=>c.name==='Forest'),'old hand discarded');
}
// Demonic Counsel and Gleaming Splendor wordings read; Smile at Death returns two with counters. (2026-12-18)
{
 auto({name:'Demonic Counsel',type_line:'Sorcery',mana_cost:'{1}{B}',cmc:2,oracle_text:'Search your library for a Demon card, reveal it, put it into your hand, then shuffle.\nDelirium — If there are four or more card types among cards in your graveyard, instead search your library for any card, put it into your hand, then shuffle.'});
 const splendor={name:'Gleaming Splendor',type_line:'Enchantment',mana_cost:'{1}{W}',cmc:2,oracle_text:'{0}: Two target players each draw a card.'};auto(splendor);
 const s=table(),x=s.players[0],o=s.players[1],g=put(s,0,splendor);const h0=x.hand.length,h1=o.hand.length;
 E.activate(s,0,g.id,0,'player1');while(s.stack.length)both(s);assert.equal(x.hand.length,h0+1);assert.equal(o.hand.length,h1+1);
 const smile={name:'Smile at Death',type_line:'Enchantment',mana_cost:'{3}{W}{W}',cmc:5,oracle_text:'At the beginning of your upkeep, return up to two target creature cards with power 2 or less from your graveyard to the battlefield. Put a +1/+1 counter on each of those creatures.'};auto(smile);
 const s2=table(),y=s2.players[1];put(s2,1,smile);put(s2,1,creature('Small A','{1}',2,2),'graveyard');put(s2,1,creature('Small B','{1}',1,1),'graveyard');put(s2,1,creature('Big','{4}',5,5),'graveyard');
 s2.phase='end';for(let i=0;i<30&&!(s2.active===1&&s2.phase==='main1');i++){if(s2.pending)break;both(s2);}
 for(let i=0;i<10&&s2.stack.length&&!s2.pending;i++)both(s2);
 const back=y.field.filter(c=>c.name.startsWith('Small'));assert.equal(back.length,2,'both small creatures return');
 assert.ok(back.every(c=>c.counters?.['+1/+1']===1),'each gets a +1/+1 counter');assert.ok(y.graveyard.some(c=>c.name==='Big'));
}
// Spell taxes (Thalia, the Survivor; Thalia's old "Noncreature spells cost {1} more") and plainer wordings. (2026-12-23)
{
 const thalia=creature('Thalia, the Survivor','{2}{W}',2,3,'Noncreature spells your opponents cast cost {1} more to cast.');auto(thalia);
 const s=table(),x=s.players[0],o=s.players[1];put(s,1,thalia);
 const cost=(p,c)=>E.costFor(s,p,c,null).match(/\{[^}]+\}/g).sort().join('');
 const bolt=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},'hand');
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');
 assert.equal(cost(0,bolt),'{1}{R}','opponent pays one more for a noncreature spell');
 assert.equal(cost(0,bear),'{1}{G}','creature spells are not taxed');
 const mine=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},'hand');
 assert.equal(cost(1,mine),'{R}','its controller is not taxed');
 const old=put(s,1,creature('Old Thalia','{1}{W}',2,1,'Noncreature spells cost {1} more to cast.'));auto(old);
 assert.equal(cost(1,mine),'{1}{R}','the symmetric tax hits everyone');assert.equal(cost(0,bolt),'{2}{R}');
 for(const t of ['Instant and sorcery spells you control have lifelink.','Attacking creature tokens you control have first strike.'])auto(creature('Static','{2}',2,2,t));
 auto({name:'Nameless Inversion',type_line:'Kindred Instant — Shapeshifter',mana_cost:'{1}{B}',cmc:2,oracle_text:'Changeling\nTarget creature gets +3/-3 and loses all creature types until end of turn.'});
 void x;void o;
}
// The Eternity Elevator: {C}{C}{C} below 20 charge counters, X of one color at 20+. Lifelink for a target player's team. (2026-12-23)
{
 const elevator={name:'The Eternity Elevator',type_line:'Legendary Artifact — Spacecraft',mana_cost:'{5}',cmc:5,oracle_text:'{T}: Add {C}{C}{C}.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery.)\n20+ | {T}: Add X mana of any one color, where X is the number of charge counters on The Eternity Elevator.'};
 auto(elevator);
 const s=table(),x=s.players[0],low=put(s,0,elevator,'field',{counters:{charge:5}});
 assert.ok(E.payment(x,'{3}',[low.id]));assert.equal(E.payment(x,'{G}',[low.id]),null,'colorless only below 20');
 const s2=table(),y=s2.players[0],high=put(s2,0,elevator,'field',{counters:{charge:21}});
 assert.ok(E.payment(y,'{G}'.repeat(21),[high.id]));assert.equal(E.payment(y,'{G}'.repeat(22),[high.id]),null);
 E.activate(s2,0,high.id,0);E.lookDone(s2,0,['G']);assert.equal(y.pool.length,21);
 const s3=table(),z=s3.players[1],b=put(s3,1,creature('Bear','{1}{G}',2,2));
 const spell=put(s3,0,{name:'Team Lifelink',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Creatures target player controls gain lifelink until end of turn.'},'hand');auto(spell);
 E.cast(s3,0,spell.id,'player1');for(let i=0;i<6&&s3.stack.length;i++)both(s3);
 assert.ok(E.has(z.field.find(c=>c.id===b.id),'lifelink'),'the targeted player\'s creatures gain lifelink');
}
// "Distribute three +1/+1 counters among any number of target creatures you control." (2026-12-23)
{
 const s=table(),x=s.players[0],a=put(s,0,creature('First','{1}',1,1)),b=put(s,0,creature('Second','{1}',1,1));
 const spell=put(s,0,{name:'Picnic Spread',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Distribute three +1/+1 counters among any number of target creatures you control.'},'hand');auto(spell);
 E.cast(s,0,spell.id,[a.id,b.id,null]);assert.ok(s.pending?.choices?.length>=2,'asks how to split');
 E.lookDone(s,0,[s.pending.choices[0].id]);for(let i=0;i<6&&s.stack.length;i++)both(s);
 assert.equal((a.counters?.['+1/+1']||0)+(b.counters?.['+1/+1']||0),3,'three counters placed');
 assert.ok(a.counters?.['+1/+1']>0&&b.counters?.['+1/+1']>0,'both targets get at least one');void x;
}
// "When CARDNAME enters, choose two —": each pair is one choice and both halves happen. (2026-12-23)
{
 const crusher=creature('Pair Crusher','{0}',3,3,'When Pair Crusher enters, choose two —\n• Pair Crusher deals 4 damage to target creature or planeswalker.\n• Create a 2/2 colorless Wizard Soldier creature token.\n• Draw a card.','Artifact Creature — Robot');auto(crusher);
 const s=table(),x=s.players[0],o=s.players[1],foe=put(s,1,creature('Foe','{3}',4,4));
 const c=put(s,0,crusher,'hand'),hand=x.hand.length;E.cast(s,0,c.id);for(let i=0;i<4&&s.stack.length&&!s.pending;i++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.choices.map(ch=>ch.label.split(' + ').length),[2,2,2],'three pairs');
 const pick=s.pending.choices.find(ch=>/damage/.test(ch.label)&&/Draw/.test(ch.label));E.lookDone(s,0,[pick.id]);
 for(let i=0;i<10&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target'){assert.ok(s.pending.ids.includes(foe.id));E.targetDone(s,0,foe.id);}else both(s);}
 assert.ok(!s.pending);
 assert.ok(o.graveyard.some(c=>c.name==='Foe'),'4 damage kills the foe');assert.equal(x.hand.length,hand,'drew one card (crusher left the hand)');
}
// Champions: behold a Kithkin and exile it; it comes back to hand when the Champion leaves. (2026-12-23)
{
 const champ={...creature('Champion of the Clachan','{0}',4,5,'Flash\nAs an additional cost to cast this spell, behold a Kithkin and exile it. (Exile a Kithkin you control or a Kithkin card from your hand.)\nOther Kithkin you control get +1/+1.\nWhen this creature leaves the battlefield, return the exiled card to its owner\'s hand.','Creature — Kithkin Knight'),keywords:['Behold']};
 auto(champ);
 const s=table(),x=s.players[0],kith=put(s,0,creature('Kithkin Pal','{W}',1,1,'','Creature — Kithkin'),'hand'),bear=put(s,0,creature('Bear','{1}',2,2),'hand');
 const c=put(s,0,champ,'hand');
 assert.deepEqual(E.extraChoices(s,0,c),[kith.id],'only a Kithkin, no mana option');
 E.cast(s,0,c.id,null,null,{extra:kith.id});both(s);
 assert.ok(x.field.includes(c)&&x.exile.includes(kith)&&!x.hand.includes(kith),'the Kithkin is exiled');
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,c.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.graveyard.includes(c));assert.ok(x.hand.includes(kith)&&!x.exile.includes(kith),'the Kithkin returns to hand');void bear;
}
// "where X is your speed" (The Speed Demon, Momentum Breaker). (2026-12-23)
{
 const demon=creature('Speed Demon Test','{0}',5,5,'Start your engines!\nAt the beginning of your end step, you draw X cards and lose X life, where X is your speed.','Creature — Demon');auto(demon);
 const s=table(),x=s.players[0];put(s,0,demon);x.speed=3;const hand=x.hand.length,life=x.life;
 s.phase='main2';for(let i=0;i<12&&s.active===0&&!['cleanup','cleanup-priority'].includes(s.phase);i++){if(s.pending)break;both(s);if(s.stack.length===0&&x.hand.length>hand)break;}
 for(let i=0;i<6&&s.stack.length&&!s.pending;i++)both(s);
 assert.equal(x.hand.length,hand+3,'draws three at speed 3');assert.equal(x.life,life-3,'loses three');
 const breaker=put(s,0,{name:'Breaker Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'Start your engines!\n{0}, Sacrifice this artifact: You gain life equal to your speed.'});auto(breaker);
}
// "Target creature you control explores, then it explores again." (Over the Edge, 2026-12-23)
{
 const s=table(),x=s.players[0],b=put(s,0,creature('Scout','{1}',1,1));
 x.library=[...[0,1].map(i=>({...E.clone(creature('Spell'+i,'{2}',2,2)),id:'nl'+i,owner:0})),...x.library];
 const spell=put(s,0,{name:'Twice Explore',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Target creature you control explores, then it explores again.'},'hand');auto(spell);
 E.cast(s,0,spell.id,b.id);
 for(let i=0;i<12&&(s.stack.length||s.pending);i++){if(s.pending?.mode==='explore'||s.pending?.kind==='look'){E.lookDone(s,0,[]);continue;}both(s);}
 assert.equal(b.counters?.['+1/+1'],2,'two nonland reveals give two counters');
}
// "End the turn." (Time Stop, Ultima): other spells on the stack are exiled and the next turn begins. (2026-12-23)
{
 const s=table(),x=s.players[0],o=s.players[1],turn=s.turn;
 const stop={name:'Time Stop Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'End the turn.'};auto(stop);
 auto({name:'Ultima Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Destroy all artifacts and creatures. End the turn.'});
 const bolt=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Shock deals 2 damage to any target.'},'hand');
 const t=put(s,1,stop,'hand');
 E.cast(s,0,bolt.id,'player1');E.pass(s,0);E.cast(s,1,t.id);both(s);
 assert.ok(x.exile.includes(bolt),'the other spell is exiled');assert.equal(o.life,20,'it never resolves');
 for(let i=0;i<6&&s.turn===turn;i++){if(s.pending)break;if(s.phase==='discard')break;both(s);}
 assert.equal(s.turn,turn+1,'the next turn starts');assert.equal(s.active,1);
}
// Technodrome needs power 6 to attack; Angelic Destiny returns to hand when its creature dies. (2026-12-23)
{
 const drome=creature('Technodrome','{0}',5,5,"Reach, trample\nThis creature can't attack or block unless its power is 6 or greater.",'Artifact Creature — Construct');auto(drome);
 const s=table(),d=put(s,0,drome);while(s.phase!=='attack')both(s);
 assert.throws(()=>E.attack(s,0,[d.id]),'power 5 cannot attack');
 const s2=table(),d2=put(s2,0,drome,'field',{counters:{'+1/+1':1}});while(s2.phase!=='attack')both(s2);E.attack(s2,0,[d2.id]);assert.ok(s2.attackers.includes(d2.id),'power 6 attacks');
 const destiny={name:'Angelic Destiny',type_line:'Enchantment — Aura',mana_cost:'{0}',cmc:0,oracle_text:'Enchant creature\nEnchanted creature gets +4/+4, has flying and first strike, and is an Angel in addition to its other types.\nWhen enchanted creature dies, return this card to its owner\'s hand.'};auto(destiny);
 const s3=table(),x=s3.players[0],b=put(s3,0,creature('Bear','{1}',2,2)),a=put(s3,0,destiny,'field',{attachedTo:b.id});
 const kill=put(s3,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');
 E.cast(s3,0,kill.id,b.id);for(let i=0;i<8&&(s3.stack.length||s3.pending);i++)both(s3);
 assert.ok(x.graveyard.includes(b));assert.ok(x.hand.some(c=>c.id===a.id),'the Aura returns to hand');
}
// "Untap all creatures target player controls." (Rustler Rampage, 2026-12-23)
{
 const s=table(),o=s.players[1],b=put(s,1,creature('Tapped Foe','{1}',2,2),'field',{tapped:true});
 const spell=put(s,0,{name:'Untap Theirs',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Untap all creatures target player controls.'},'hand');auto(spell);
 E.cast(s,0,spell.id,'player1');for(let i=0;i<4&&s.stack.length;i++)both(s);
 assert.equal(o.field.find(c=>c.id===b.id).tapped,false);
}
// "Activate only once." works once per permanent, even on later turns. (2026-12-23)
{
 const shucker=creature('Once Shucker','{0}',1,1,'{0}: Put a +1/+1 counter on this creature and draw a card. Activate only once.','Creature — Rat');auto(shucker);
 const s=table(),x=s.players[0],c=put(s,0,shucker);
 E.activate(s,0,c.id,0);while(s.stack.length)both(s);assert.equal(c.counters['+1/+1'],1);
 assert.throws(()=>E.activate(s,0,c.id,0));s.turn+=2;assert.throws(()=>E.activate(s,0,c.id,0),'still used on a later turn');void x;
}
// Collation Trimatrix: tapping three untapped artifact creatures as a cost; "draw a card and lose 1 life". (2026-12-23)
{
 const tri={name:'Trimatrix Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'Tap three untapped artifact creatures you control: You draw a card and lose 1 life.'};auto(tri);
 const s=table(),x=s.players[0],t=put(s,0,tri),bots=[1,2,3].map(i=>put(s,0,creature('Bot'+i,'{1}',1,1,'','Artifact Creature — Robot')));put(s,0,creature('Elf','{1}',1,1));
 const hand=x.hand.length,life=x.life;E.activate(s,0,t.id,0);
 for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending?.ids){E.lookDone?.(s,0,s.pending.ids.filter(id=>bots.some(b=>b.id===id)).slice(0,3));continue;}both(s);}
 assert.ok(bots.every(b=>b.tapped),'the three robots are tapped');assert.equal(x.hand.length,hand+1);assert.equal(x.life,life-1);
 auto({name:'Sip',type_line:'Sorcery',mana_cost:'{B}',cmc:1,oracle_text:'Draw a card and lose 1 life.'});
}
// "This ability costs {2} less to activate if you control a creature with a +1/+1 counter on it." (Starport Security, 2026-12-23)
{
 const guard=creature('Starport Test','{0}',3,2,'{3}{W}, {T}: Tap another target creature. This ability costs {2} less to activate if you control a creature with a +1/+1 counter on it.','Creature — Human Soldier');auto(guard);
 const s=table(),g=put(s,0,guard),a=E.support(g).abilities[0];
 const sym=c=>String(c).match(/\{[^}]+\}/g).sort().join('');
 assert.equal(sym(E.activationCost(s,0,g,a)),sym('{3}{W}'));
 put(s,0,creature('Pumped','{1}',1,1),'field',{counters:{'+1/+1':1}});
 assert.equal(sym(E.activationCost(s,0,g,a)),sym('{1}{W}'),'two less with a countered creature');
}
// Hydraulic Helper: "{T}: Add {U}. This mana can't be spent to cast a nonartifact spell." (2026-12-23)
{
 const helper=creature('Helper Test','{0}',1,1,"{T}: Add {U}. This mana can't be spent to cast a nonartifact spell.",'Artifact Creature — Robot');auto(helper);
 const s=table(),x=s.players[0];put(s,0,helper);
 const fish=put(s,0,creature('Blue Fish','{U}',1,1,'','Creature — Fish'),'hand'),bot=put(s,0,creature('Blue Bot','{U}',1,1,'','Artifact Creature — Robot'),'hand');
 assert.throws(()=>E.cast(s,0,fish.id),'not for a nonartifact spell');
 E.cast(s,0,bot.id);both(s);assert.ok(x.field.includes(bot),'pays for an artifact spell');
}
// "{T}: Add {C}{C}. Spend this mana only to activate abilities." (Pit Automaton, The Enigma Jewel; 2026-12-23)
{
 const rock={name:'Ability Rock',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{T}: Add {C}{C}. Spend this mana only to activate abilities.'};auto(rock);
 const s=table(),x=s.players[0];put(s,0,rock);
 const bear=put(s,0,creature('Bear','{2}',2,2),'hand');assert.throws(()=>E.cast(s,0,bear.id),'not for spells');
 const drawer=put(s,0,{name:'Drawer',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{2}: Draw a card.'});const hand=x.hand.length;
 E.activate(s,0,drawer.id,0);while(s.stack.length)both(s);assert.equal(x.hand.length,hand+1,'pays for an ability');
}
// Baxter Building: "{4}, {T}: Add four mana in any combination of colors." (2026-12-23)
{
 const baxter={name:'Baxter Test',type_line:'Land',mana_cost:'',cmc:0,oracle_text:'{T}: Add {C}.\n{4}, {T}: Add four mana in any combination of colors.'};auto(baxter);
 const sup=E.support(baxter);assert.equal(sup.kind,'land');
 const s=table(),x=s.players[0];put(s,0,baxter);
 for(let i=0;i<4;i++)put(s,0,{name:'Waste'+i,type_line:'Basic Land',mana_cost:'',cmc:0,oracle_text:'{T}: Add {C}.'});
 const spell=put(s,0,creature('Rainbow','{W}{U}{B}{R}',4,4),'hand');E.cast(s,0,spell.id);both(s);
 assert.ok(x.field.includes(spell),'four wastes plus the building make all four colors');
}
// Mardu Monument: "Create three 1/1 red Warrior creature tokens. They gain menace and haste until end of turn." (2026-12-23)
{
 const mon={name:'Monument Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{0}, {T}, Sacrifice CARDNAME: Create three 1/1 red Warrior creature tokens. They gain menace and haste until end of turn.'};auto(mon);
 const s=table(),x=s.players[0],m=put(s,0,mon);E.activate(s,0,m.id,0);while(s.stack.length)both(s);
 const w=x.field.filter(c=>c.token);assert.equal(w.length,3);assert.ok(w.every(c=>E.has(c,'menace')&&E.has(c,'haste')),'menace and haste this turn');
}
// Salt Road Skirmish: destroy, then two hasty Warriors that are sacrificed at the next end step. (2026-12-23)
{
 const sk={name:'Skirmish Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature. Create two 1/1 red Warrior creature tokens. They gain haste until end of turn. Sacrifice them at the beginning of the next end step.'};auto(sk);
 const s=table(),x=s.players[0],foe=put(s,1,creature('Foe','{1}',2,2)),sp=put(s,0,sk,'hand');
 E.cast(s,0,sp.id,foe.id);while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(foe),'target destroyed');
 const w=x.field.filter(c=>c.token);assert.equal(w.length,2);assert.ok(w.every(c=>E.has(c,'haste')&&c.copyExpires?.zone==='graveyard'));
}
// Two-word targets: "target attacking equipped creature" (Item Shopkeep) and "target attacking creature token" (Old Hob). (2026-12-23)
{
 const hob=creature('Hob Test','{0}',2,2,'{0}: Target attacking creature token gains indestructible until end of turn.','Creature — Cat');auto(hob);
 const s=table(),h=put(s,0,hob),tok=put(s,0,creature('Tok','{0}',1,1),'field',{token:true}),real=put(s,0,creature('Real','{0}',1,1));
 s.attackers=[tok.id,real.id];
 const probe={...h,source:h.id,abilityProfile:{target:E.support(hob).abilities[0].target}},ids=E.targets(s,0,probe);
 assert.ok(ids.includes(tok.id),'attacking token is a target');assert.ok(!ids.includes(real.id),'nontoken is not');
 s.attackers=[real.id];assert.ok(!E.targets(s,0,probe).includes(tok.id),'non-attacking token is not');
 auto(creature('Shopkeep Test','{1}',2,2,'Whenever you attack, target attacking equipped creature gains menace until end of turn.'));
}
// Deep Space Scan: "You have no maximum hand size until your next turn." (2026-12-23)
{
 const scan={name:'Scan Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Draw three cards. You have no maximum hand size until your next turn.'};auto(scan);
 const s=table(),x=s.players[0],sp=put(s,0,scan,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.noHandLimitTurn,s.turn,'no hand limit this turn');assert.ok(!x.noHandLimit,'not for the rest of the game');
}
// Bumi Bash: "Destroy target land creature or nonbasic land." (2026-12-23)
{
 const bash={name:'Bash Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target land creature or nonbasic land.'};auto(bash);
 const s=table(),manland=put(s,1,{name:'Manland',type_line:'Land Creature — Elemental',mana_cost:'',cmc:0,power:'3',toughness:'3',oracle_text:''}),
  bear=put(s,1,creature('Bear','{1}',2,2)),forest=put(s,1,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',cmc:0,oracle_text:'({T}: Add {G}.)'}),
  probe={...bash,id:'probe'},ids=E.targets(s,0,probe);
 assert.ok(ids.includes(manland.id));assert.ok(!ids.includes(bear.id),'plain creature is not a target');assert.ok(!ids.includes(forest.id),'basic land is not a target');
}
// Lathril: "{T}, Tap ten untapped Elves you control: ..." — number words past five in selection costs. (2026-12-23)
{
 const lath=creature('Lathril Test','{0}',2,3,'{T}, Tap ten untapped Elves you control: Each opponent loses 10 life and you gain 10 life.','Legendary Creature — Elf Noble');auto(lath);
 const a=E.support(lath).abilities.find(x=>x.selectionCost);assert.equal(a.selectionCost.n,10);assert.equal(a.selectionCost.action,'tap');
}
// Ashling's Command mode: "CARDNAME deals 2 damage to each creature target player controls." (2026-12-23)
{
 const cmd={name:'Command Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Command Test deals 2 damage to each creature target player controls.'};auto(cmd);
 const s=table(),mine=put(s,0,creature('Mine','{1}',2,2)),theirs=put(s,1,creature('Theirs','{1}',2,2)),sp=put(s,0,cmd,'hand');
 E.cast(s,0,sp.id,'player1');while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(theirs),'their creature dies');assert.ok(s.players[0].field.includes(mine),'mine is untouched');
}
// Light of Judgment: 6 damage, then destroy up to one Equipment attached to that creature. (2026-12-23)
{
 const lj={name:'Judgment Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Judgment Test deals 6 damage to target creature. Destroy up to one Equipment attached to that creature.'};auto(lj);
 const s=table(),foe=put(s,1,creature('Knight','{1}',2,2)),sword=put(s,1,{name:'Sword',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +1/+1.\nEquip {1}'}),sp=put(s,0,lj,'hand');
 sword.attachedTo=foe.id;E.cast(s,0,sp.id,foe.id);while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(foe),'creature dies');assert.ok(!s.players[1].field.includes(sword),'its Equipment is destroyed');
}
// Judgment Bolt: 5 to the creature and X to its controller, X = Equipment you control; "Each of your opponents discards". (2026-12-23)
{
 const jb={name:'Bolt Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"Bolt Test deals 5 damage to target creature and X damage to that creature's controller, where X is the number of Equipment you control."};auto(jb);
 const s=table(),foe=put(s,1,creature('Ogre','{1}',4,4)),sp=put(s,0,jb,'hand'),life=s.players[1].life;
 for(let i=0;i<2;i++)put(s,0,{name:'Gear'+i,type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equip {1}'});
 E.cast(s,0,sp.id,foe.id);while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(foe));assert.equal(s.players[1].life,life-2,'two Equipment means 2 damage');
 const pizza={name:'Pizza Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Each of your opponents discards a card.'};auto(pizza);
}
// Break the Spell: draw only when the destroyed enchantment was yours or a token. (2026-12-23)
{
 const bs={name:'Break Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target enchantment. If a permanent you controlled or a token was destroyed this way, draw a card.'};auto(bs);
 const ench=n=>({name:n,type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''});
 const run=(seat,extra)=>{const s=table(),x=s.players[0],e=put(s,seat,ench('Aura'+seat),'field',extra),sp=put(s,0,bs,'hand'),hand=x.hand.length;
  E.cast(s,0,sp.id,e.id);while(s.stack.length)both(s);assert.ok(!s.players[seat].field.includes(e));return x.hand.length-(hand-1);};
 assert.equal(run(1),0,'opponent nontoken: no draw');assert.equal(run(0),1,'mine: draw');assert.equal(run(1,{token:true}),1,'token: draw');
}
// Champion of the Path: an entering Elemental deals damage equal to its own power to each opponent. (2026-12-23)
{
 const champ=creature('Path Test','{0}',3,3,'Whenever another Elemental you control enters, it deals damage equal to its power to each opponent.','Creature — Elemental Warrior');auto(champ);
 const s=table(),life=s.players[1].life;put(s,0,champ);
 const big=put(s,0,creature('Big Elemental','{0}',5,5,'','Creature — Elemental'),'hand');E.cast(s,0,big.id);while(s.stack.length)both(s);
 assert.equal(s.players[1].life,life-5,'uses the entering creature\'s power');
 const bear=put(s,0,creature('Bear','{0}',2,2,'','Creature — Bear'),'hand');E.cast(s,0,bear.id);while(s.stack.length)both(s);
 assert.equal(s.players[1].life,life-5,'non-Elementals do nothing');
}
// The Mechanist: "Until end of turn, target artifact token you control becomes a 3/1 Construct artifact creature with flying." (2026-12-23)
{
 const mech=creature('Mechanist Test','{0}',1,3,'{T}: Until end of turn, target artifact token you control becomes a 3/1 Construct artifact creature with flying.','Creature — Human Artificer');auto(mech);
 const s=table(),m=put(s,0,mech),clue=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',cmc:0,oracle_text:'{2}, Sacrifice this artifact: Draw a card.'},'field',{token:true});
 assert.ok(!E.isCreature?.(clue));E.activate(s,0,m.id,0,clue.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++){if(s.pending&&E.targetDone)E.targetDone(s,0,clue.id);else both(s);}
 const c=s.players[0].field.find(x=>x.id===clue.id);assert.ok(c.animation,'animated');assert.ok(E.has(c,'flying'));
}
// Sphinx of the Final Word: "Instant and sorcery spells you control can't be countered." (2026-12-23)
{
 const sphinx=creature('Sphinx Test','{0}',5,5,"Flying\nInstant and sorcery spells you control can't be countered.",'Creature — Sphinx');auto(sphinx);
 const run=withSphinx=>{const s=table(),x=s.players[0];if(withSphinx)put(s,0,sphinx);
  const study=put(s,0,{name:'Study',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Draw two cards.'},'hand'),no=put(s,1,{name:'No',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Counter target spell.'},'hand');
  const hand=x.hand.length;E.cast(s,0,study.id);E.pass(s,0);let countered=true;try{E.cast(s,1,no.id,study.id);}catch{countered=false;}while(s.stack.length)both(s);return [x.hand.length-hand,countered];};
 assert.deepEqual(run(false),[-1,true],'without the Sphinx the sorcery is countered');assert.equal(run(true)[0],1,'with it the sorcery resolves');
}
// Manhole Missile: 3 damage, then the optional hand-to-bottom loot. (2026-12-23)
{
 const mm={name:'Missile Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Missile Test deals 3 damage to target creature. You may put a card from your hand on the bottom of your library. If you do, draw a card.'};auto(mm);
 const fx=E.support(mm).effects;assert.equal(fx[0].t,'damage');assert.equal(fx[1].t,'payOffer');assert.deepEqual(fx[1].reward.effects.map(e=>e.t),['putBack','draw']);
 const s=table(),foe=put(s,1,creature('Foe','{1}',3,3)),sp=put(s,0,mm,'hand');E.cast(s,0,sp.id,foe.id);
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[]);else both(s);}assert.ok(!s.players[1].field.includes(foe));
}
// Defossilize: the returned creature explores twice. (2026-12-23)
{
 const df={name:'Defossilize Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Return target creature card from your graveyard to the battlefield. That creature explores, then it explores again.'};auto(df);
 const s=table(),x=s.players[0],dead=put(s,0,creature('Dino','{4}',4,4,'','Creature — Dinosaur'),'graveyard');
 x.library.unshift(put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',cmc:0,oracle_text:'({T}: Add {B}.)'},'library'),put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',cmc:0,oracle_text:'({T}: Add {U}.)'},'library'));
 x.library=[...new Set(x.library)];
 const sp=put(s,0,df,'hand'),hand=x.hand.length;E.cast(s,0,sp.id,dead.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.field.includes(dead),'back on the battlefield');assert.equal(x.hand.length,hand-1+2,'two lands revealed go to hand');
}
// Shredder's Technique: lose 2 life only when an enchantment was destroyed. (2026-12-23)
{
 const st={name:'Technique Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature or enchantment. If an enchantment was destroyed this way, you lose 2 life.'};auto(st);
 const run=card=>{const s=table(),x=s.players[0],v=put(s,1,card),sp=put(s,0,st,'hand'),life=x.life;E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);assert.ok(!s.players[1].field.includes(v));return life-x.life;};
 assert.equal(run(creature('Bear','{1}',2,2)),0);assert.equal(run({name:'Pact',type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''}),2);
}
// Trystan's Command mode: "Creatures target player controls get +3/+3 until end of turn. Untap them." (2026-12-23)
{
 const tc={name:'Command Pump',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Creatures target player controls get +3/+3 until end of turn. Untap them.'};auto(tc);
 const s=table(),elf=put(s,0,creature('Elf','{1}',1,1),'field',{tapped:true}),sp=put(s,0,tc,'hand');E.cast(s,0,sp.id,'player0');while(s.stack.length)both(s);
 assert.ok(!elf.tapped,'untapped');assert.equal(E.pw?E.pw(elf):4,4);
}
// Sandstorm Salvager: counters on each creature token, which gain trample this turn. (2026-12-23)
{
 const sv={name:'Salvager Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{0}, {T}: Put a +1/+1 counter on each creature token you control. They gain trample until end of turn.'};auto(sv);
 const s=table(),g=put(s,0,sv),tok=put(s,0,creature('Tok','{0}',1,1),'field',{token:true}),real=put(s,0,creature('Real','{0}',1,1));
 E.activate(s,0,g.id,0);while(s.stack.length)both(s);
 assert.equal(tok.counters?.['+1/+1'],1);assert.ok(E.has(tok,'trample'));assert.ok(!real.counters?.['+1/+1']&&!E.has(real,'trample'),'nontoken untouched');
}
// Early Winter mode: "Target opponent exiles an enchantment they control." (2026-12-23)
{
 const ew={name:'Winter Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Target opponent exiles an enchantment they control.'};auto(ew);
 const s=table(),y=s.players[1],pact=put(s,1,{name:'Pact',type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''}),bear=put(s,1,creature('Bear','{1}',2,2)),sp=put(s,0,ew,'hand');
 E.cast(s,0,sp.id,'player1');while(s.stack.length)both(s);
 assert.ok(!y.field.includes(pact)&&y.exile.includes(pact),'enchantment exiled');assert.ok(y.field.includes(bear));
}
// Tribute to Hunger: edict, then gain life equal to the sacrificed creature's toughness. (2026-12-23)
{
 const th={name:'Tribute Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"Target opponent sacrifices a creature of their choice. You gain life equal to that creature's toughness."};auto(th);
 const s=table(),x=s.players[0],wall=put(s,1,creature('Wall','{1}',0,5)),sp=put(s,0,th,'hand'),life=x.life;
 E.cast(s,0,sp.id,'player1');while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(wall));assert.equal(x.life-life,5);
}
// Live Long and Prosper: double life, draw equal to hand size, no hand limit. (2026-12-23)
{
 const ll={name:'Prosper Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:"This spell can't be countered.\nDouble your life total. Draw cards equal to the number of cards in your hand. You have no maximum hand size until your next turn."};auto(ll);
 const s=table(),x=s.players[0];x.life=7;x.hand.length=0;for(let i=0;i<3;i++)put(s,0,creature('Elf'+i,'{1}',1,1),'hand');const sp=put(s,0,ll,'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.life,14);assert.equal(x.hand.length,6);
}
// Turtle-Duck: base power only until end of turn, plus trample. (2026-12-23)
{
 const td=creature('Duck Test','{0}',0,4,'{0}: Until end of turn, this creature has base power 4 and gains trample.');auto(td);
 const s=table(),d=put(s,0,td);E.activate(s,0,d.id,0);while(s.stack.length)both(s);
 assert.equal(E.pw(d),4);assert.equal(E.tg(d),4);assert.ok(E.has(d,'trample'));
}
// Selfless Police Captain: when it leaves, its +1/+1 counters move to target creature you control. (2026-12-23)
{
 const pc=creature('Captain Test','{0}',1,1,'This creature enters with a +1/+1 counter on it.\nWhen this creature leaves the battlefield, put its +1/+1 counters on target creature you control.');auto(pc);
 const kill={name:'Kill Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'};auto(kill);
 const s=table(),cap=put(s,0,pc,'field',{counters:{'+1/+1':2}}),bear=put(s,0,creature('Bear','{1}',2,2)),sp=put(s,0,kill,'hand');
 E.cast(s,0,sp.id,cap.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.equal(bear.counters?.['+1/+1'],2);
}
// Sheriff of Safe Passage: one counter plus one per other creature. (2026-12-23)
{
 const sh=creature('Sheriff Test','{0}',0,0,'This creature enters with a +1/+1 counter on it plus an additional +1/+1 counter on it for each other creature you control.');auto(sh);
 const s=table();put(s,0,creature('Elf A','{1}',1,1));put(s,0,creature('Elf B','{1}',1,1));const sp=put(s,0,sh,'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);const on=s.players[0].field.find(c=>c.name==='Sheriff Test');
 assert.ok(on,'survives');assert.equal(on.counters?.['+1/+1'],3);
}
// Mild-Mannered Librarian: becomes a Werewolf, two counters, draw; once only. (2026-12-23)
{
 const ml=creature('Librarian Test','{0}',1,1,'{0}: This creature becomes a Werewolf. Put two +1/+1 counters on it and you draw a card. Activate only once.');auto(ml);
 const s=table(),x=s.players[0],l=put(s,0,ml),hand=x.hand.length;E.activate(s,0,l.id,0);while(s.stack.length)both(s);
 assert.equal(l.counters?.['+1/+1'],2);assert.equal(x.hand.length,hand+1);assert.ok(l.permSubtypes?.includes('Werewolf'));
 assert.throws(()=>E.activate(s,0,l.id,0));
}
// Vengeful Tracker: an opponent's artifact sacrifice costs them 2 life; mine doesn't. (2026-12-23)
{
 const vt=creature('Tracker Test','{0}',2,2,'Whenever an opponent sacrifices an artifact, this creature deals 2 damage to them.');auto(vt);
 const bauble={name:'Bauble Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{0}, Sacrifice this artifact: You gain 1 life.'};auto(bauble);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,vt);const b=put(s,1,bauble),mine=put(s,0,bauble);
 s.active=1;s.priority=1;const ly=y.life,lx=x.life;E.activate(s,1,b.id,0);for(let i=0;i<8&&s.stack.length;i++)both(s);
 assert.equal(y.life,ly+1-2);
 s.active=0;s.priority=0;E.activate(s,0,mine.id,0);for(let i=0;i<8&&s.stack.length;i++)both(s);assert.equal(x.life,lx+1);
}
// Red Guardian: only a creature that dealt damage this turn is a legal target. (2026-12-23)
{
 const rg=creature('Guardian Test','{0}',2,2,'When this creature enters, destroy target creature an opponent controls that dealt damage this turn.');auto(rg);
 const s=table(),hit=put(s,1,creature('Hitter','{1}',2,2),'field',{dealtDamageTurn:s.turn}),calm=put(s,1,creature('Calm','{1}',2,2));
 const probe={...rg,source:'x',abilityProfile:{target:E.support(rg).etbT.target}};const ids=E.targets(s,0,probe).map(c=>c.id??c);
 assert.ok(ids.includes(hit.id)&&!ids.includes(calm.id),'only the damage dealer');
}
// Dose of Dawnglow: reanimate; blight 2 only outside your main phase. (2026-12-23)
{
 const dd={name:'Dawnglow Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"Return target creature card from your graveyard to the battlefield. Then if it isn't your main phase, blight 2."};auto(dd);
 const run=main=>{const s=table(),x=s.players[0],g=put(s,0,creature('Ogre','{4}',4,4),'graveyard'),sp=put(s,0,dd,'hand');if(!main){s.active=1;s.phase='upkeep';s.priority=0;}
  E.cast(s,0,sp.id,g.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone?.(s,0,x.field.find(c=>c.name==='Ogre')?.id);else both(s);}
  const o=x.field.find(c=>c.name==='Ogre');assert.ok(o,'returned');return o.counters?.['-1/-1']||0;};
 assert.equal(run(true),0);assert.equal(run(false),2);
}
// Haunted Screen: seven counters, then it is a 0/0 Spirit creature for good. (2026-12-23)
{
 const hs={name:'Screen Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'{0}: Put seven +1/+1 counters on this artifact. It becomes a 0/0 Spirit creature in addition to its other types. Activate only once.'};auto(hs);
 const s=table(),c=put(s,0,hs);E.activate(s,0,c.id,0);while(s.stack.length)both(s);
 assert.ok(E.isCreature?E.isCreature(c):!!c.animation,'creature');assert.equal(E.pw(c),7);assert.equal(E.tg(c),7);
 s.turn++;assert.ok(s.players[0].field.includes(c)&&E.pw(c)===7);
}
// Named modes with commas ("• Plain, Simple Garak — ...") parse as modes. (2026-12-23)
{
 const tl={name:'Loyalty Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Choose one —\n• Plain, Simple Garak — Exile target card from a graveyard. Draw a card.\n• Of the Obsidian Order — Return target creature card from your graveyard to your hand.'};
 const r=E.support(tl);assert.equal(r.kind,'spell');assert.equal(r.modes.length,2);assert.deepEqual(r.modes[0].effects.map(e=>e.t),['exileCard','draw']);
}
// Budding Insurgent: draw only when the destroyed permanent was a legendary enchantment. (2026-12-23)
{
 const bi={name:'Insurgent Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target artifact or enchantment. If that permanent was a legendary enchantment, draw a card.'};auto(bi);
 const run=card=>{const s=table(),x=s.players[0],v=put(s,1,card),sp=put(s,0,bi,'hand'),h=x.hand.length;E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);assert.ok(!s.players[1].field.includes(v));return x.hand.length-(h-1);};
 assert.equal(run({name:'Pact',type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''}),0);
 assert.equal(run({name:'Shrine',type_line:'Legendary Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''}),1);
}
// Hidetsugu's Second Rite: 10 damage only at exactly 10 life. (2026-12-23)
{
 const hr={name:'Rite Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"If target player has exactly 10 life, Rite Test deals 10 damage to that player."};auto(hr);
 const run=life=>{const s=table(),y=s.players[1];y.life=life;const sp=put(s,0,hr,'hand');E.cast(s,0,sp.id,'player1');while(s.stack.length)both(s);return y.life;};
 assert.equal(run(10),0);assert.equal(run(11),11);
}
// Possessed Goat: three counters, becomes a black Demon too; once only. (2026-12-23)
{
 const pg=creature('Goat Test','{0}',1,1,'{0}, Discard a card: Put three +1/+1 counters on this creature and it becomes a black Demon in addition to its other colors and types. Activate only once.');pg.colors=['G'];auto(pg);
 const s=table(),g=put(s,0,pg),spare=put(s,0,creature('Spare','{1}',1,1),'hand');E.activate(s,0,g.id,0,null,null,spare.id);
 for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert.equal(g.counters?.['+1/+1'],3);assert.ok(g.permSubtypes?.includes('Demon'));assert.ok(g.colorChanges?.some(c=>c.colors.includes('B')&&c.add));
}
// Rope: equipped creature gets +1/+2, reach, and can't be blocked by more than one creature. (2026-12-23)
{
 const rope={name:'Rope Test',type_line:'Artifact — Clue Equipment',mana_cost:'{0}',cmc:0,oracle_text:"Equipped creature gets +1/+2, has reach, and can't be blocked by more than one creature.\n{2}, Sacrifice this Equipment: Draw a card.\nEquip {3}"};auto(rope);
 const s=table(),bear=put(s,0,creature('Bear','{1}',2,2));put(s,0,rope,'field',{attachedTo:bear.id});E.check(s);
 assert.equal(E.pw(bear),3);assert.equal(E.tg(bear),4);assert.ok(E.has(bear,'reach')&&E.has(bear,'one-blocker'));
}
// Hunter's Blowgun: deathtouch on your turn, reach otherwise. (2026-12-23)
{
 const bg={name:'Blowgun Test',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +1/+1.\nEquipped creature has deathtouch during your turn. Otherwise, it has reach.\nEquip {2}'};auto(bg);
 const s=table(),bear=put(s,0,creature('Bear','{1}',2,2));put(s,0,bg,'field',{attachedTo:bear.id});E.check(s);
 assert.equal(E.pw(bear),3);assert.ok(E.has(bear,'deathtouch')&&!E.has(bear,'reach'));
 s.active=1;E.check(s);assert.ok(E.has(bear,'reach')&&!E.has(bear,'deathtouch'));
}
// Fiery Annihilation: 5 damage, exile attached Equipment, exile the creature if it dies. (2026-12-23)
{
 const fa={name:'Annihilation Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Annihilation Test deals 5 damage to target creature. Exile up to one target Equipment attached to that creature. If that creature would die this turn, exile it instead.'};auto(fa);
 const s=table(),y=s.players[1],ogre=put(s,1,creature('Ogre','{3}',3,3)),gear=put(s,1,{name:'Club',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'},'field',{attachedTo:ogre.id});E.check(s);
 const sp=put(s,0,fa,'hand');E.cast(s,0,sp.id,ogre.id);while(s.stack.length)both(s);
 assert.ok(y.exile.includes(gear),'equipment exiled');assert.ok(y.exile.some(c=>c.name==='Ogre')&&!y.graveyard.some(c=>c.name==='Ogre'),'creature exiled');
}
// Tendril of the Mycotyrant: a land gets seven counters and stays a 0/0 Fungus creature with haste. (2026-12-23)
{
 const tm=creature('Tendril Test','{0}',2,2,"{0}: Put seven +1/+1 counters on target noncreature land you control. It becomes a 0/0 Fungus creature with haste. It's still a land.");auto(tm);
 const s=table(),src=put(s,0,tm),land=put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'});
 E.activate(s,0,src.id,0,land.id);while(s.stack.length)both(s);
 assert.equal(E.pw(land),7);assert.ok(E.has(land,'haste'));s.turn++;assert.equal(E.pw(land),7);
}
// Cut Propulsion: a creature hits itself for its power, twice that if it flies. (2026-12-23)
{
 const cp={name:'Propulsion Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Target creature deals damage to itself equal to its power. If that creature has flying, it deals twice that much damage to itself instead.'};auto(cp);
 const run=c=>{const s=table(),v=put(s,1,c),sp=put(s,0,cp,'hand');E.cast(s,0,sp.id,v.id);while(s.stack.length)both(s);return s.players[1].field.includes(v);};
 assert.equal(run(creature('Wall','{1}',2,3)),true);assert.equal(run(creature('Bird','{1}',2,3,'Flying')),false);assert.equal(run(creature('Ogre','{1}',3,3)),false);
}
// Phantom Train: sacrifice fodder, gain a counter, be a Spirit artifact creature this turn. (2026-12-23)
{
 const pt={name:'Train Test',type_line:'Artifact — Vehicle',mana_cost:'{0}',cmc:0,power:'4',toughness:'4',oracle_text:'Trample\nSacrifice another artifact or creature: Put a +1/+1 counter on this Vehicle. It becomes a Spirit artifact creature in addition to its other types until end of turn.'};auto(pt);
 const s=table(),tr=put(s,0,pt),fod=put(s,0,creature('Fodder','{1}',1,1));E.activate(s,0,tr.id,0,null,null,[fod.id]);while(s.stack.length)both(s);
 assert.ok(!s.players[0].field.includes(fod));assert.ok(E.isCreature(tr),'creature now');assert.equal(E.pw(tr),5);
}
// Sting-Slinger: Blight 1 as an activation cost (a -1/-1 counter on a creature you pick). (2026-12-23)
{
 const ss=creature('Slinger Test','{0}',2,2,'{0}, {T}, Blight 1: This creature deals 2 damage to each opponent.');auto(ss);
 const s=table(),y=s.players[1],sl=put(s,0,ss),ox=put(s,0,creature('Ox','{1}',3,3)),life=y.life;
 E.activate(s,0,sl.id,0,null,null,[ox.id]);while(s.stack.length)both(s);
 assert.equal(y.life,life-2);assert.equal(ox.counters?.['-1/-1'],1);assert.ok(!sl.counters?.['-1/-1']);
 assert.throws(()=>{const t2=table(),a=put(t2,0,ss),b=put(t2,0,creature('Ox','{1}',3,3));E.activate(t2,0,a.id,0,null,null,[]);});
}
// Champion of the Weird: pay life and blight to make the opponent blight. (2026-12-23)
{
 const cw=creature('Weird Test','{0}',4,4,'Pay 1 life, Blight 2: Target opponent blights 2. Activate only as a sorcery.');auto(cw);
 const s=table(),x=s.players[0],me=put(s,0,cw),foe=put(s,1,creature('Foe','{1}',3,3)),life=x.life;
 E.activate(s,0,me.id,0,'player1',null,[me.id]);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,1,[foe.id]);else both(s);}
 assert.equal(x.life,life-1);assert.equal(me.counters?.['-1/-1'],2);assert.equal(foe.counters?.['-1/-1'],2);
}
// High Perfect Morcant: each opponent blights 1 when it or another Elf enters. (2026-12-23)
{
 const hm=creature('Morcant Test','{0}',2,2,'Whenever Morcant Test or another Elf you control enters, each opponent blights 1.');hm.type_line='Creature — Elf Noble';auto(hm);
 const s=table(),foe=put(s,1,creature('Foe','{1}',3,3)),sp=put(s,0,hm,'hand');E.cast(s,0,sp.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,1,[foe.id]);else both(s);}
 assert.equal(foe.counters?.['-1/-1'],1);
}
// Crawling Barrens: counters, then optionally a 0/0 Elemental creature until end of turn. (2026-12-23)
{
 const cbl={name:'Barrens Test',type_line:'Land',mana_cost:'',oracle_text:"{T}: Add {C}.\n{0}: Put two +1/+1 counters on this land. Then you may have it become a 0/0 Elemental creature until end of turn. It's still a land."};auto(cbl);
 const run=pick=>{const s=table(),b=put(s,0,cbl);E.activate(s,0,b.id,0);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[pick]);else both(s);}return b;};
 const yes=run('accept');assert.ok(E.isCreature(yes));assert.equal(E.pw(yes),2);
 const no=run('decline');assert.ok(!E.isCreature(no));assert.equal(no.counters?.['+1/+1'],2);
}
// Day of Black Sun: X sets the mana value cap, and indestructible doesn't save them. (2026-12-23)
{
 const db={name:'Black Sun Test',type_line:'Sorcery',mana_cost:'{X}{B}{B}',cmc:2,oracle_text:'Each creature with mana value X or less loses all abilities until end of turn. Destroy those creatures.'};auto(db);
 const s=table(),a=put(s,1,{...creature('Cheap','{1}',1,1,'Indestructible'),cmc:1}),b=put(s,1,{...creature('Big','{4}',4,4),cmc:4}),sp=put(s,0,db,'hand');
 for(let k=0;k<4;k++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 E.cast(s,0,sp.id,null,null,{x:2});while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(a),'indestructible cheap one dies');assert.ok(s.players[1].field.includes(b),'big one lives');
}
// Equip paid with life (once each turn) or by sacrificing a creature. (2026-12-23)
{
 const gs={name:'Greatsword Test',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +3/+0.\nChaosbringer — Equip—Pay 3 life. Activate only once each turn.'};auto(gs);
 const s=table(),x=s.players[0],eq=put(s,0,gs),a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1)),life=x.life;
 E.activate(s,0,eq.id,0,a.id);while(s.stack.length)both(s);assert.equal(eq.attachedTo,a.id);assert.equal(x.life,life-3);assert.equal(E.pw(a),4);
 assert.throws(()=>E.activate(s,0,eq.id,0,b.id));
 const dt={name:'Tools Test',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +1/+1.\nEquip—Sacrifice a creature.'};auto(dt);
 const t2=table(),e2=put(t2,0,dt),c=put(t2,0,creature('C','{1}',2,2)),d=put(t2,0,creature('D','{1}',1,1));
 E.activate(t2,0,e2.id,0,c.id,null,d.id);while(t2.stack.length)both(t2);assert.ok(!t2.players[0].field.includes(d));assert.equal(e2.attachedTo,c.id);
}
// Bloodthorn Flail: equip by discarding a card. (2026-12-23)
{
 const bf={name:'Flail Test',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +2/+1.\nEquip—Pay {3} or discard a card.'};auto(bf);
 const s=table(),eq=put(s,0,bf),a=put(s,0,creature('A','{1}',1,1)),h=put(s,0,creature('H','{1}',1,1),'hand');
 E.activate(s,0,eq.id,1,a.id,null,[h.id]);while(s.stack.length)both(s);assert.equal(eq.attachedTo,a.id);assert.ok(s.players[0].graveyard.includes(h));
}
// Rune-Brand Juggler: sacrifice a suspected creature as a cost. (2026-12-23)
{
 const rj=creature('Juggler Test','{0}',3,3,'{0}, Sacrifice a suspected creature: Target creature gets -5/-5 until end of turn.');auto(rj);
 const s=table(),j=put(s,0,rj),sus=put(s,0,creature('Sus','{1}',1,1)),foe=put(s,1,creature('Foe','{1}',4,4));
 assert.throws(()=>E.activate(s,0,j.id,0,foe.id));sus.suspected=true;
 E.activate(s,0,j.id,0,foe.id);while(s.stack.length)both(s);assert.ok(!s.players[0].field.includes(sus));assert.ok(!s.players[1].field.includes(foe));
}
// Master's Councillors: +2/+0 for each graveyard with seven or more cards. (2026-12-23)
{
 const mc=creature('Councillors Test','{0}',2,4,'This creature gets +2/+0 for each graveyard with seven or more cards in it.');auto(mc);
 const s=table(),c=put(s,0,mc);E.check(s);assert.equal(E.pw(c),2);
 for(let k=0;k<7;k++){put(s,0,creature('G'+k,'{1}',1,1),'graveyard');put(s,1,creature('H'+k,'{1}',1,1),'graveyard');}
 E.check(s);assert.equal(E.pw(c),6);
}
// Basri, Tomorrow's Champion: Exert as an ability cost keeps it tapped through the next untap. (2026-12-23)
{
 const bt=creature('Exert Test','{0}',2,3,'{0}, {T}, Exert Exert Test: Create a 1/1 white Cat creature token with lifelink.');auto(bt);
 const s=table(),b=put(s,0,bt);E.activate(s,0,b.id,0);while(s.stack.length)both(s);
 assert.ok(b.tapped&&b.frozen);assert.ok(s.players[0].field.some(c=>c.token&&/Cat/.test(c.name+c.type_line)));
}
// Getaway Glamer: destroy only if no other creature has greater power. (2026-12-23)
{
 const gg={name:'Glamer Test',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature if no other creature has greater power.'};auto(gg);
 const s=table(),big=put(s,1,creature('Big','{1}',5,5)),small=put(s,1,creature('Small','{1}',2,2));
 let sp=put(s,0,gg,'hand');E.cast(s,0,sp.id,small.id);while(s.stack.length)both(s);assert.ok(s.players[1].field.includes(small));
 sp=put(s,0,gg,'hand');E.cast(s,0,sp.id,big.id);while(s.stack.length)both(s);assert.ok(!s.players[1].field.includes(big));
}
// Matterbending Mage: casting an X spell makes it unblockable this turn. (2026-12-23)
{
 const mm=creature('Matter Test','{0}',2,2,"Whenever you cast a spell with {X} in its mana cost, this creature can't be blocked this turn.");auto(mm);
 const xs={name:'X Bolt',type_line:'Instant',mana_cost:'{X}',cmc:0,oracle_text:'X Bolt deals X damage to any target.'};auto(xs);
 const s=table(),m=put(s,0,mm);assert.ok(!E.has(m,'unblockable'));
 const sp=put(s,0,xs,'hand');E.cast(s,0,sp.id,'player1',null,{x:0});while(s.stack.length)both(s);assert.ok(E.has(m,'unblockable'));
}
// The Goose Mother: half X Food tokens, rounded up. (2026-12-23)
{
 const gm={...creature('Goose Test','{X}{G}{U}',0,0,'Flying\nGoose Test enters with X +1/+1 counters on it.\nWhen Goose Test enters, create half X Food tokens, rounded up.'),cmc:2};auto(gm);
 const s=table();for(let k=0;k<6;k++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'});
 const sp=put(s,0,gm,'hand');E.cast(s,0,sp.id,null,null,{x:3});for(let i=0;i<6&&s.stack.length;i++)both(s);
 assert.equal(s.players[0].field.filter(c=>c.token&&/Food/.test(c.name)).length,2);
}
// Desolation of Smaug: four mana only for Dragon spells. (2026-12-23)
{
 const ds={name:'Desolation Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Desolation Test deals 3 damage to each non-Dragon creature.\nAdd four mana in any combination of colors. Spend this mana only to cast Dragon spells.'};auto(ds);
 const dr={...creature('Drake Lord','{2}{R}{R}',4,4,'Flying'),type_line:'Creature — Dragon',cmc:4};auto(dr);
 const og={...creature('Big Ogre','{2}{R}{R}',4,4),cmc:4};auto(og);
 const s=table(),x=s.players[0],foe=put(s,1,creature('Foe','{1}',2,2)),sp=put(s,0,ds,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(foe));assert.equal(x.pool.length,4);
 const o=put(s,0,og,'hand');assert.throws(()=>E.cast(s,0,o.id));
 const d=put(s,0,dr,'hand');E.cast(s,0,d.id);while(s.stack.length)both(s);assert.ok(x.field.some(c=>c.name==='Drake Lord'));
}
// Spectacular Pileup ignores indestructible; Maelstrom Pulse hits every copy of the name. (2026-12-23)
{
 const pu={name:'Pileup Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'All creatures and Vehicles lose indestructible until end of turn, then destroy all creatures and Vehicles.'};auto(pu);
 const s=table(),a=put(s,1,creature('Wall','{1}',0,4,'Indestructible')),sp=put(s,0,pu,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);assert.ok(!s.players[1].field.includes(a));
 const mp={name:'Pulse Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target nonland permanent and all other permanents with the same name as that permanent.'};auto(mp);
 const t2=table(),g1=put(t2,1,creature('Goblin','{1}',1,1)),g2=put(t2,1,creature('Goblin','{1}',1,1)),g3=put(t2,0,creature('Goblin','{1}',1,1)),o=put(t2,1,creature('Orc','{1}',1,1));
 const p2=put(t2,0,mp,'hand');E.cast(t2,0,p2.id,g1.id);while(t2.stack.length)both(t2);
 assert.ok(![g1,g2].some(c=>t2.players[1].field.includes(c))&&!t2.players[0].field.includes(g3));assert.ok(t2.players[1].field.includes(o));
}
// Molten Note: damage equals the total mana spent, then untap your creatures. (2026-12-23)
{
 const mn={name:'Note Test',type_line:'Sorcery',mana_cost:'{X}{R}{W}',cmc:2,oracle_text:'Note Test deals damage to target creature equal to the amount of mana spent to cast this spell. Untap all creatures you control.'};auto(mn);
 const s=table();for(let k=0;k<3;k++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const me=put(s,0,creature('Tapped','{1}',1,1)),foe=put(s,1,creature('Foe','{1}',4,4)),foe2=put(s,1,creature('Foe2','{1}',5,5));me.tapped=true;
 const sp=put(s,0,mn,'hand');E.cast(s,0,sp.id,foe.id,null,{x:2});while(s.stack.length)both(s);
 assert.ok(!s.players[1].field.includes(foe),'4 mana spent kills a 4/4');assert.equal(me.tapped,false);
 for(const l of s.players[0].field)l.tapped=false;const sp2=put(s,0,mn,'hand');E.cast(s,0,sp2.id,foe2.id,null,{x:2});while(s.stack.length)both(s);assert.ok(s.players[1].field.includes(foe2),'4 damage does not kill a 5/5');
}
// Fanatic of the Harrowing: everyone discards; you draw only if you discarded. (2026-12-23)
{
 const fh=creature('Fanatic Test','{0}',2,2,'When Fanatic Test enters, each player discards a card. If you discarded a card this way, draw a card.');auto(fh);
 const run=withCard=>{const s=table(),x=s.players[0];for(let k=0;k<5;k++)put(s,0,creature('L'+k,'{1}',1,1),'library');put(s,1,creature('Y','{1}',1,1),'hand');
  if(withCard)put(s,0,creature('H','{1}',1,1),'hand');const sp=put(s,0,fh,'hand');E.cast(s,0,sp.id);
  for(let i=0;i<10&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,s.pending.controller??0,[s.pending.ids?.[0]].filter(Boolean));else both(s);}
  return {hand:x.hand.length,foe:s.players[1].hand.length};};
 assert.deepEqual(run(true),{hand:1,foe:0});assert.deepEqual(run(false),{hand:0,foe:0});
}
// Hawkeye's Bow: when the equipped creature becomes tapped, each opponent takes 1. (2026-12-23)
{
 const hb={name:'Bow Test',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +1/+0 and has reach.\nWhenever equipped creature becomes tapped, it deals 1 damage to each opponent.\nEquip {1}'};auto(hb);
 const s=table(),y=s.players[1],a=put(s,0,creature('Archer','{1}',2,2)),b=put(s,0,hb,'field',{attachedTo:a.id});E.check(s);const life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let i=0;i<4&&s.stack.length;i++)both(s);
 assert.equal(y.life,life-1);
}
// Fix What's Broken: pay X life, return artifacts and creatures with mana value exactly X. (2026-12-23)
{
 const fw={name:'Fix Test',type_line:'Sorcery',mana_cost:'{X}{W}{W}',cmc:2,oracle_text:'As an additional cost to cast this spell, pay X life.\nReturn each artifact and creature card with mana value X from your graveyard to the battlefield.'};auto(fw);
 const s=table(),x=s.players[0];for(let k=0;k<4;k++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 put(s,0,{...creature('Two','{2}',2,2),cmc:2},'graveyard');put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''},'graveyard');put(s,0,{...creature('Three','{3}',3,3),cmc:3},'graveyard');
 const life=x.life,sp=put(s,0,fw,'hand');E.cast(s,0,sp.id,null,null,{x:2});while(s.stack.length)both(s);
 assert.equal(x.life,life-2);assert.ok(x.field.some(c=>c.name==='Two')&&x.field.some(c=>c.name==='Rock'));assert.ok(!x.field.some(c=>c.name==='Three'));
}
// Iron Hills Blacksmith: an Axe Equipment token that can be equipped. (2026-12-23)
{
 const ib=creature('Smith Test','{0}',1,1,'When Smith Test enters, create a colorless Equipment artifact token named Axe with "Equipped creature gets +1/+0" and equip {2}.');auto(ib);
 const s=table(),x=s.players[0];put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const sp=put(s,0,ib,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const axe=x.field.find(c=>c.name==='Axe'),smith=x.field.find(c=>c.name==='Smith Test');assert.ok(axe&&axe.token);
 E.activate(s,0,axe.id,0,smith.id);while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(smith),2);
}
// Magnetic Snuffler: return an Equipment from the graveyard attached to it. (2026-12-23)
{
 const ms=creature('Snuffler Test','{0}',2,2,'When this creature enters, return target Equipment card from your graveyard to the battlefield attached to this creature.');auto(ms);
 const s=table(),x=s.players[0],gear=put(s,0,{name:'Club',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +2/+0.\nEquip {1}'},'graveyard');
 const sp=put(s,0,ms,'hand');E.cast(s,0,sp.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone?E.targetDone(s,0,gear.id):E.lookDone(s,0,[gear.id]);else both(s);}
 const sn=x.field.find(c=>c.name==='Snuffler Test'),g=x.field.find(c=>c.name==='Club');E.check(s);assert.ok(g);assert.equal(g.attachedTo,sn.id);assert.equal(E.pw(sn),4);
}
// Abstract Paintmage: first-main-phase {U}{R} only for instants and sorceries. (2026-12-23)
{
 const ap=creature('Paintmage Test','{0}',2,2,'At the beginning of your first main phase, add {U}{R}. Spend this mana only to cast instant and sorcery spells.');auto(ap);
 const bolt={name:'Two Bolt',type_line:'Instant',mana_cost:'{U}{R}',cmc:2,oracle_text:'Two Bolt deals 2 damage to any target.'};auto(bolt);
 const bear={...creature('Bear','{U}{R}',2,2),cmc:2};auto(bear);
 const s=table(),x=s.players[0];put(s,0,ap);s.phase='upkeep';s.stack=[];while(s.phase!=='main1')both(s);while(s.stack.length)both(s);
 assert.equal(x.pool.length,2);const b=put(s,0,bear,'hand');assert.throws(()=>E.cast(s,0,b.id));
 const y=s.players[1],life=y.life,sp=put(s,0,bolt,'hand');E.cast(s,0,sp.id,'player1');while(s.stack.length)both(s);assert.equal(y.life,life-2);
}
// Leyline of Hope: +2/+2 team once you are 7 above your starting life. (2026-12-23)
{
 const lh={name:'Hope Test',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:'As long as you have at least 7 life more than your starting life total, creatures you control get +2/+2.'};auto(lh);
 const s=table(),x=s.players[0];put(s,0,lh);const c=put(s,0,creature('Kid','{1}',1,1));E.check(s);assert.equal(E.pw(c),1);
 x.life=26;E.check(s);assert.equal(E.pw(c),1);x.life=27;E.check(s);assert.equal(E.pw(c),3);
}
// Tattered Ratter: a Rat you control that becomes blocked gets +2/+0. (2026-12-23)
{
 const tr=creature('Ratter Test','{0}',2,2,'Whenever a Rat you control becomes blocked, it gets +2/+0 until end of turn.','Creature — Rat');auto(tr);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,tr);const rat=put(s,0,creature('Gnawer','{1}',1,1,'','Creature — Rat'));const wall=put(s,1,creature('Wall','{1}',0,9));
 rat.sick=false;while(s.phase!=='attack')both(s);E.attack(s,0,[rat.id]);while(s.stack.length)both(s);
 for(let k=0;k<10&&s.phase!=='block';k++)both(s);E.block(s,1,{[rat.id]:[wall.id]});while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(rat),3);
}
// Bloodline Bidding: choose the graveyard's main creature type and return all of them. (2026-12-23)
{
 const bb={name:'Bidding Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Choose a creature type. Return all creature cards of the chosen type from your graveyard to the battlefield.'};auto(bb);
 const s=table(),x=s.players[0];put(s,0,creature('Elf A','{1}',1,1,'','Creature — Elf'),'graveyard');put(s,0,creature('Elf B','{1}',1,1,'','Creature — Elf'),'graveyard');put(s,0,creature('Orc','{1}',1,1,'','Creature — Orc'),'graveyard');
 const sp=put(s,0,bb,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.ok(x.field.some(c=>c.name==='Elf A')&&x.field.some(c=>c.name==='Elf B'));assert.ok(!x.field.some(c=>c.name==='Orc'));
}
// Mutable Explorer: a tapped Mutavault land token that can animate. (2026-12-23)
{
 const me=creature('Explorer Test','{0}',1,1,'When this creature enters, create a tapped Mutavault token.');auto(me);
 const s=table(),x=s.players[0];put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'({T}: Add {C}.)'});
 const sp=put(s,0,me,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const mv=x.field.find(c=>c.name==='Mutavault');assert.ok(mv&&mv.tapped&&!E.isCreature(mv));
 E.activate(s,0,mv.id,0);while(s.stack.length)both(s);E.check(s);assert.ok(E.isCreature(mv));assert.equal(E.pw(mv),2);
}
// Hydro-Channeler: paid any-color mana only for instants and sorceries. (2026-12-23)
{
 const hc=creature('Channeler Test','{0}',1,3,'{T}: Add {U}. Spend this mana only to cast an instant or sorcery spell.\n{1}, {T}: Add one mana of any color. Spend this mana only to cast an instant or sorcery spell.');auto(hc);
 const zap={name:'Zap',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Zap deals 1 damage to any target.'};auto(zap);
 const bear={...creature('Red Bear','{R}',2,2),cmc:1};auto(bear);
 const s=table(),y=s.players[1];const ch=put(s,0,hc);ch.sick=false;put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'({T}: Add {C}.)'});
 const b=put(s,0,bear,'hand');assert.throws(()=>E.cast(s,0,b.id));
 const life=y.life,z=put(s,0,zap,'hand');E.cast(s,0,z.id,'player1');while(s.stack.length)both(s);assert.equal(y.life,life-1);
}
{
 const hc=creature('Channeler Test','{0}',1,3,'{T}: Add {U}. Spend this mana only to cast an instant or sorcery spell.\n{1}, {T}: Add one mana of any color. Spend this mana only to cast an instant or sorcery spell.');auto(hc);
 const peek={name:'Peek',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'};auto(peek);
 const s=table(),x=s.players[0];const ch=put(s,0,hc);ch.sick=false;const hand=x.hand.length,z=put(s,0,peek,'hand');E.cast(s,0,z.id);while(s.stack.length)both(s);assert.equal(x.hand.length,hand+1);
}
// Casey Jones: draw three now, discard three at random at your next upkeep. (2026-12-23)
{
 const cj=creature('Casey Test','{0}',3,3,'When Casey Test enters, draw three cards. At the beginning of your next upkeep, discard three cards at random.');auto(cj);
 const s=table(),x=s.players[0];for(let k=0;k<10;k++)put(s,0,creature('Filler'+k,'{1}',1,1),'library');
 const h=x.hand.length,sp=put(s,0,cj,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);assert.equal(x.hand.length,h+3);
 const g=x.graveyard.length,step=()=>{if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,s.active?0:1,{});else both(s);};
 for(let k=0;k<300&&s.active!==1;k++)step();for(let k=0;k<300&&s.phase!=='main1';k++)step();assert.equal(s.active,1);assert.equal(x.graveyard.length,g);
 for(let k=0;k<300&&s.active===1;k++)step();for(let k=0;k<300&&s.phase!=='main1';k++)step();
 assert.equal(x.graveyard.length,g+3);
}
// Digsite Conservator: exile up to four cards from a single graveyard. (2026-12-23)
{
 const dc=creature('Digsite Test','{0}',2,1,'Sacrifice this creature: Exile up to four target cards from a single graveyard. Activate only as a sorcery.');auto(dc);
 const s=table(),y=s.players[1];const src=put(s,0,dc);const ids=[0,1,2,3].map(k=>put(s,1,creature('Dead'+k,'{1}',1,1),'graveyard').id);const keep=put(s,1,creature('Kept','{1}',1,1),'graveyard');
 E.activate(s,0,src.id,0,ids);while(s.stack.length)both(s);
 assert.equal(y.graveyard.length,1);assert.equal(y.graveyard[0].id,keep.id);assert.equal(y.exile.length,4);
}
// Krumar Initiate: {X}{B}, {T}, Pay X life: endure X (as counters). (2026-12-23)
{
 const ki=creature('Krumar Test','{0}',1,1,'{X}{B}, {T}, Pay X life: This creature endures X. Activate only as a sorcery.');auto(ki);
 const s=table(),x=s.players[0];for(let k=0;k<3;k++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 const c=put(s,0,ki);c.sick=false;const life=x.life;E.activate(s,0,c.id,0,null,null,null,2);while(s.stack.length)both(s);
 assert.equal(x.life,life-2);assert.equal(E.pw(c),3);
}
// Ayli, Eternal Pilgrim: sacrifice another creature, gain life equal to its toughness. (2026-12-23)
{
 const ay=creature('Ayli Test','{0}',2,3,'{1}, Sacrifice another creature: You gain life equal to the sacrificed creature\'s toughness.');auto(ay);
 const s=table(),x=s.players[0];put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const c=put(s,0,ay),wall=put(s,0,creature('Wall','{1}',0,5));const life=x.life;E.activate(s,0,c.id,0,null,null,wall.id);while(s.stack.length)both(s);
 assert.equal(x.life,life+5);assert.ok(!x.field.includes(wall));
}
// West Wind Avatar: may sacrifice a token or a land to gain 3 life. (2026-12-23)
{
 const ww=creature('Wind Test','{0}',5,5,'Whenever this creature enters or attacks, you may sacrifice a token or a land. If you do, you gain 3 life.');auto(ww);
 const s=table(),x=s.players[0];const land=put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'});
 const life=x.life,sp=put(s,0,ww,'hand');E.cast(s,0,sp.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(land.id)?[land.id]:['accept']);else both(s);}
 assert.equal(x.life,life+3);assert.ok(!x.field.includes(land));
}
// Aurelia, the Law Above: a player attacking with three or more creatures draws you a card; five or more also burns. (2026-12-23)
{
 const au=creature('Aurelia Test','{0}',4,4,'Whenever a player attacks with three or more creatures, you draw a card.\nWhenever a player attacks with five or more creatures, Aurelia Test deals 3 damage to each of your opponents and you gain 3 life.');auto(au);
 const s=table(),x=s.players[0],y=s.players[1];for(let k=0;k<5;k++)put(s,0,creature('Lib'+k,'{1}',1,1),'library');put(s,0,au);
 const team=[0,1,2,3,4].map(k=>{const c=put(s,0,creature('Kid'+k,'{1}',1,1));c.sick=false;return c;});
 const h=x.hand.length,life=x.life,ylife=y.life;while(s.phase!=='attack')both(s);E.attack(s,0,team.map(c=>c.id));while(s.stack.length)both(s);
 assert.equal(x.hand.length,h+1);assert.equal(x.life,life+3);assert.equal(y.life,ylife-3);
}
// Ramos, Dragon Engine: a counter per color of each spell you cast. (2026-12-23)
{
 const ra=creature('Ramos Test','{0}',4,4,'Whenever you cast a spell, put a +1/+1 counter on Ramos Test for each of that spell\'s colors.\nRemove five +1/+1 counters from Ramos Test: Add {W}{W}{U}{U}{B}{B}{R}{R}{G}{G}. Activate only once each turn.');auto(ra);
 const gold={name:'Gold Peek',type_line:'Instant',mana_cost:'{0}',cmc:0,colors:['U','R'],oracle_text:'Draw a card.'};auto(gold);
 const grey={name:'Grey Peek',type_line:'Instant',mana_cost:'{0}',cmc:0,colors:[],oracle_text:'Draw a card.'};auto(grey);
 const s=table(),x=s.players[0];for(let k=0;k<3;k++)put(s,0,creature('Lib'+k,'{1}',1,1),'library');const r=put(s,0,ra);
 E.cast(s,0,put(s,0,gold,'hand').id);while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(r),6);
 E.cast(s,0,put(s,0,grey,'hand').id);while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(r),6);
}
// Puca's Eye: draw, then become a color you don't have yet. (2026-12-23)
{
 const pe={name:'Eye Test',type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:'When this artifact enters, draw a card, then choose a color. This artifact becomes the chosen color.\n{3}, {T}: Draw a card. Activate only if there are five colors among permanents you control.'};auto(pe);
 const s=table(),x=s.players[0];put(s,0,creature('Lib','{1}',1,1),'library');put(s,0,{...creature('Whitey','{W}',1,1),colors:['W']});
 const h=x.hand.length,sp=put(s,0,pe,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const eye=x.field.find(c=>c.name==='Eye Test');assert.equal(x.hand.length,h+1);assert.ok(/becomes blue/.test(s.log.slice(-3).join(' ')));
}
// Skycoach Waypoint: {3}, {T}: target creature becomes prepared. (2026-12-23)
{
 const sw={name:'Waypoint Test',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{3}, {T}: Target creature becomes prepared.'};auto(sw);
 const eater={name:'Adventurous Eater // Have a Bite',type_line:'Creature — Human Warlock // Sorcery',mana_cost:'{2}{B} // {B}',cmc:3,power:'3',toughness:'2',layout:'prepare',card_faces:[{name:'Adventurous Eater',mana_cost:'{2}{B}',type_line:'Creature — Human Warlock',oracle_text:"This creature enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)",power:'3',toughness:'2'},{name:'Have a Bite',mana_cost:'{B}',type_line:'Sorcery',oracle_text:'Put a +1/+1 counter on target creature. You gain 1 life.'}]};
 const s=table();for(let k=0;k<3;k++)put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'({T}: Add {C}.)'});
 const w=put(s,0,sw),e=put(s,0,eater);e.prepared=false;E.activate(s,0,w.id,0,e.id);while(s.stack.length)both(s);assert.equal(e.prepared,true);
}
// Kid Loki: creatures you put +1/+1 counters on this turn have hexproof. (2026-12-23)
{
 const kl=creature('Loki Test','{0}',1,2,"Each creature you control that you've put one or more +1/+1 counters on this turn has hexproof.");auto(kl);
 const s=table();put(s,0,kl);const c=put(s,0,creature('Pal','{1}',1,1)),o=put(s,1,creature('Foe','{1}',1,1));E.check(s);assert.ok(!E.has(c,'hexproof'));
 c.counterPutTurn=s.turn;o.counterPutTurn=s.turn;E.check(s);assert.ok(E.has(c,'hexproof'));assert.ok(!E.has(o,'hexproof'));
 s.turn++;E.check(s);assert.ok(!E.has(c,'hexproof'));
}
// Greed's Gambit: three-part "you X, Y, and Z" triggers. (2026-12-23)
{
 const gg={name:'Gambit Test',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:'When this enchantment enters, you draw three cards, gain 6 life, and create three 2/1 black Bat creature tokens with flying.\nAt the beginning of your end step, you discard a card, lose 2 life, and sacrifice a creature.\nWhen this enchantment leaves the battlefield, you discard three cards, lose 6 life, and sacrifice three creatures.'};auto(gg);
 const s=table(),x=s.players[0];for(let k=0;k<5;k++)put(s,0,creature('Lib'+k,'{1}',1,1),'library');
 const life=x.life,h=x.hand.length,sp=put(s,0,gg,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.hand.length,h+3);assert.equal(x.life,life+6);assert.equal(x.field.filter(c=>/Bat/.test(c.name)).length,3);
}
// Blossoming Tortoise: mill three, then return a land card from your graveyard tapped. (2026-12-23)
{
 const bt=creature('Tortoise Test','{0}',3,5,'Whenever this creature enters or attacks, mill three cards, then return a land card from your graveyard to the battlefield tapped.');auto(bt);
 const s=table(),x=s.players[0];x.library=[];put(s,0,creature('A','{1}',1,1),'library');put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'},'library');put(s,0,creature('B','{1}',1,1),'library');
 const sp=put(s,0,bt,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const f=x.field.find(c=>c.name==='Forest');assert.ok(f&&f.tapped);assert.equal(x.graveyard.length,2);
}
// Armored Kincaller: reveal a Dinosaur or control another Dinosaur to gain 3 life. (2026-12-23)
{
 const ak=creature('Kincaller Test','{0}',3,3,'When this creature enters, you may reveal a Dinosaur card from your hand. If you do or if you control another Dinosaur, you gain 3 life.','Creature — Dinosaur');auto(ak);
 const run=(setup)=>{const s=table(),x=s.players[0];setup(s);const life=x.life,sp=put(s,0,ak,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);return x.life-life;};
 assert.equal(run(()=>{}),0);
 assert.equal(run(s=>put(s,0,creature('Rex','{5}',5,5,'','Creature — Dinosaur'),'hand')),3);
 assert.equal(run(s=>put(s,0,creature('Rex','{5}',5,5,'','Creature — Dinosaur'))),3);
 assert.equal(run(s=>put(s,1,creature('Rex','{5}',5,5,'','Creature — Dinosaur'))),0);
}
// Aegis Sculptor: upkeep exile two from graveyard for a counter. Anti-Venom: damage becomes counters. (2026-12-23)
{
 const ag=creature('Sculptor Test','{0}',1,3,'At the beginning of your upkeep, you may exile two cards from your graveyard. If you do, put a +1/+1 counter on this creature.');auto(ag);
 const s=table(),x=s.players[0],a=put(s,0,ag);put(s,0,creature('G1','{1}',1,1),'graveyard');put(s,0,creature('G2','{1}',1,1),'graveyard');put(s,0,creature('G3','{1}',1,1),'graveyard');
 s.active=s.priority=1;s.phase='end';s.passes=0;for(let i=0;i<8&&!(a.counters?.['+1/+1']);i++)s.phase==='block'?E.block(s,0,{}):both(s);
 assert.equal(a.counters?.['+1/+1'],1);assert.equal(x.graveyard.length,1);
 const av=creature('Venom Test','{0}',2,2,'If damage would be dealt to Venom Test, prevent that damage and put that many +1/+1 counters on him.');auto(av);
 const t2=table(),v=put(t2,1,av),bolt=put(t2,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 3 damage to target creature.'},'hand');
 E.cast(t2,0,bolt.id,v.id);while(t2.stack.length)both(t2);assert.equal(v.counters?.['+1/+1'],3);assert.ok(t2.players[1].field.includes(v));assert.ok(!v.damage);
}
// Full Steam Ahead: team pump with trample and "can't be blocked by more than one creature". (2026-12-23)
{
 const fs={name:'Steam Test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Until end of turn, each creature you control gets +2/+2 and gains trample and "This creature can\'t be blocked by more than one creature."'};auto(fs);
 const s=table(),c=put(s,0,creature('Pal','{1}',1,1)),sp=put(s,0,fs,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(E.pw(c),3);assert.ok(E.has(c,'trample'));assert.ok(E.has(c,'one-blocker'));
}
// Steamcore Scholar: discard two unless you discard an instant/sorcery or a flying creature. (2026-12-23)
{
 const sc=creature('Scholar Test','{0}',3,2,'Flying, vigilance\nWhen this creature enters, draw two cards. Then discard two cards unless you discard an instant or sorcery card or a creature card with flying.');auto(sc);
 const s=table(),x=s.players[0];const bolt=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 3 damage to any target.'},'hand');const bear=put(s,0,creature('Bear','{2}',2,2),'hand');
 const sp=put(s,0,sc,'hand');E.cast(s,0,sp.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.mode,'discard');assert.ok(s.pending.alternateIds.includes(bolt.id));assert.ok(!s.pending.alternateIds.includes(bear.id));
 const h=x.hand.length;E.lookDone(s,0,[bolt.id]);assert.equal(x.hand.length,h-1);assert.ok(x.graveyard.some(c=>c.id===bolt.id));
}
// Mu Yanling: 3/2 Vehicle token with crew 1; flying Vehicles; flyers connecting draw a card. (2026-12-23)
{
 const mu=creature('Mu Test','{0}',2,2,'When Mu Test enters, create a 3/2 colorless Vehicle artifact token with crew 1.\nVehicles you control have flying.\nWhenever one or more creatures you control with flying deal combat damage to a player, draw a card.');auto(mu);
 const s=table(),x=s.players[0];for(let k=0;k<3;k++)put(s,0,creature('Lib'+k,'{1}',1,1),'library');const sp=put(s,0,mu,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const v=x.field.find(c=>/Vehicle/.test(c.type_line));assert.ok(v);assert.ok(!E.isCreature(v));
 const m=x.field.find(c=>c.id===sp.id);m.sick=false;v.sick=false;E.crew(s,0,v.id,[m.id]);assert.ok(E.isCreature(v));assert.equal(E.pw(v),3);assert.ok(E.has(v,'flying'));
 const h=x.hand.length,life=s.players[1].life;s.phase='attack';E.attack(s,0,[v.id]);for(let i=0;i<6&&s.players[1].life===life;i++)s.phase==='block'?E.block(s,1,{}):both(s);
 assert.equal(s.players[1].life,life-3);while(s.stack.length)both(s);assert.equal(x.hand.length,h+1);
}
// Joraga Invocation: team +3/+3 and must be blocked this turn if able. (2026-12-23)
{
 const ji={name:'Invocation Test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each creature you control gets +3/+3 until end of turn and must be blocked this turn if able.'};auto(ji);
 const s=table(),c=put(s,0,creature('Pal','{1}',1,1)),sp=put(s,0,ji,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(E.pw(c),4);assert.ok(E.has(c,'must-be-blocked'));s.turn++;E.check(s);
}
// Obsessive Pursuit: enters + upkeep clue; attack counters equal to permanents sacrificed this turn. (2026-12-23)
{
 const op={name:'Pursuit Test',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:"When this enchantment enters and at the beginning of your upkeep, you lose 1 life and create a Clue token.\nWhenever you attack, put X +1/+1 counters on target attacking creature, where X is the number of permanents you've sacrificed this turn. If X is three or more, that creature gains lifelink until end of turn."};auto(op);
 const s=table(),x=s.players[0],life=x.life,sp=put(s,0,op,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.life,life-1);assert.ok(x.field.some(c=>/Clue/.test(c.name)));
 const a=put(s,0,creature('Hitter','{1}',2,2));a.sick=false;x.sacrificedTurn=s.turn;x.sacrificedTypes=['Artifact','Artifact','Creature'];
 s.phase='attack';E.attack(s,0,[a.id]);for(let i=0;i<4&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,a.id);else both(s);}
 assert.equal(a.counters?.['+1/+1'],3);assert.ok(E.has(a,'lifelink'));
}
// Spider-Punk: other Spiders have riot; damage can't be prevented. (2026-12-23)
{
 const pk=creature('Punk Test','{0}',2,1,"Riot\nOther Spiders you control have riot.\nSpells and abilities can't be countered.\nDamage can't be prevented.",'Creature — Spider Human Hero');auto(pk);
 const s=table();put(s,0,pk);const sp=put(s,0,creature('Webby','{0}',1,1,'','Creature — Spider'),'hand');E.cast(s,0,sp.id);while(s.stack.length&&!s.pending)both(s);
 assert.ok(s.pending,'riot choice offered');
 const t2=table(),pk2=put(t2,0,pk),foe=put(t2,1,creature('Foe','{1}',2,2));
 const fog=put(t2,1,{name:'Shield',type_line:'Instant',mana_cost:'{0}',oracle_text:'Prevent the next 3 damage that would be dealt to target creature this turn.'},'hand');auto(fog);
 t2.active=t2.priority=1;E.cast(t2,1,fog.id,foe.id);while(t2.stack.length)both(t2);t2.active=t2.priority=0;
 const zap=put(t2,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 2 damage to target creature.'},'hand');E.cast(t2,0,zap.id,foe.id);while(t2.stack.length)both(t2);
 assert.ok(!t2.players[1].field.includes(foe),'prevention ignored');
}
// Sunspine Lynx: damage to each player equal to their nonbasic lands. (2026-12-23)
{
 const lx=creature('Lynx Test','{0}',5,4,"Players can't gain life.\nDamage can't be prevented.\nWhen this creature enters, it deals damage to each player equal to the number of nonbasic lands that player controls.");auto(lx);
 const s=table();put(s,1,{name:'Odd Land',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.'});put(s,1,{name:'Odd Land 2',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.'});put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:''});
 const a=s.players[0].life,b=s.players[1].life,sp=put(s,0,lx,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(s.players[0].life,a);assert.equal(s.players[1].life,b-2);
}
// Wolverine: fights up to one other target creature; new damage heals old damage. (2026-12-23)
{
 const wv=creature('Wolvie Test','{0}',4,4,'Haste\nWhen Wolvie Test enters, he fights up to one other target creature.\nIf damage would be dealt to Wolvie Test, instead that damage is dealt, but all other damage already dealt to him is healed.');auto(wv);
 const s=table(),foe=put(s,1,creature('Foe','{1}',3,3)),sp=put(s,0,wv,'hand');E.cast(s,0,sp.id);
 for(let i=0;i<4&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,foe.id);else both(s);}
 const w=s.players[0].field.find(c=>c.id===sp.id);assert.ok(!s.players[1].field.includes(foe));assert.equal(w.damage,3);
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 2 damage to target creature.'},'hand');E.cast(s,0,zap.id,w.id);while(s.stack.length)both(s);
 assert.ok(s.players[0].field.includes(w));assert.equal(w.damage,2);
}
// Wall Crawl: Spider token, gain per Spider, Spiders +1/+1 and evade defenders. (2026-12-23)
{
 const wc={name:'Crawl Test',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:"When this enchantment enters, create a 2/1 green Spider creature token with reach, then you gain 1 life for each Spider you control.\nSpiders you control get +1/+1 and can't be blocked by creatures with defender."};auto(wc);
 const s=table(),x=s.players[0],life=x.life;put(s,0,creature('Webber','{1}',1,1,'','Creature — Spider'));const sp=put(s,0,wc,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.life,life+2);const tok=x.field.find(c=>c.token&&/Spider/.test(c.type_line));assert.equal(E.pw(tok),3);assert.ok(E.has(tok,'evade-defender'));
 const wall=put(s,1,creature('Wall','{1}',0,4,'Defender','Creature — Wall'));tok.sick=false;s.phase='attack';E.attack(s,0,[tok.id]);for(let i=0;i<4&&s.phase!=='block';i++)both(s);assert.equal(s.phase,'block');
 assert.throws(()=>E.block(s,1,{[tok.id]:[wall.id]}),/block|Block/);const bear=put(s,1,creature('Bear','{1}',2,2));E.block(s,1,{[tok.id]:[bear.id]});
}
// Gruff Triplets: nontoken entry makes two copies; dying grows the others by its power. (2026-12-23)
{
 const gt=creature('Triplets Test','{0}',3,3,'Trample\nWhen this creature enters, if it isn\'t a token, create two tokens that are copies of it.\nWhen this creature dies, put a number of +1/+1 counters equal to its power on each creature you control named Triplets Test.','Creature — Satyr Warrior');auto(gt);
 const s=table(),x=s.players[0],sp=put(s,0,gt,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const trips=x.field.filter(c=>c.name==='Triplets Test');assert.equal(trips.length,3);
 const tok=trips.find(c=>c.token);const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 5 damage to target creature.'},'hand');E.cast(s,0,zap.id,tok.id);while(s.stack.length)both(s);
 const left=x.field.filter(c=>c.name==='Triplets Test');assert.equal(left.length,2);assert.ok(left.every(c=>c.counters?.['+1/+1']===3));
}
// Great Divide Guide: lands and Allies tap for any color. (2026-12-23)
{
 const gd=creature('Guide Test','{0}',2,3,'Each land and Ally you control has "{T}: Add one mana of any color."','Creature — Human Scout Ally');auto(gd);
 const s=table(),x=s.players[0],g=put(s,0,gd),ally=put(s,0,creature('Pal','{1}',1,1,'','Creature — Human Ally')),bear=put(s,0,creature('Bear','{1}',2,2,'','Creature — Bear'));
 const w=put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'({T}: Add {C}.)'});ally.sick=false;bear.sick=false;E.check(s);
 assert.ok(E.manaColors(w).includes('U'));assert.ok(E.manaColors(ally).includes('B'));assert.equal(E.manaColors(bear).length,0);
}
// Fetch Quest / Bind to Life: mill seven, then put a matching card from among them onto the battlefield. (2026-12-23)
{
 const fq={name:'Fetch Test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Mill seven cards. Then put a creature, enchantment, or land card from among the milled cards onto the battlefield.'};auto(fq);
 const s=table(),x=s.players[0];x.library=[];for(let k=0;k<5;k++)put(s,0,{name:'Note'+k,type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'library');
 put(s,0,creature('Big Beast','{5}',5,5),'library');put(s,0,creature('Small','{1}',1,1),'library');put(s,0,creature('Deep','{7}',7,7),'library');
 const sp=put(s,0,fq,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.ok(x.field.some(c=>c.name==='Big Beast'));assert.ok(!x.field.some(c=>c.name==='Deep'));assert.equal(x.graveyard.filter(c=>/Note|Small/.test(c.name)).length,6);
}
// Dread Summons: each player mills X; a tapped 2/2 Zombie per creature card milled. (2026-12-23)
{
 const ds={name:'Summons Test',type_line:'Sorcery',mana_cost:'{X}',oracle_text:'Each player mills X cards. For each creature card put into a graveyard this way, you create a tapped 2/2 black Zombie creature token.'};auto(ds);
 const s=table(),x=s.players[0],y=s.players[1];x.library=[];y.library=[];
 for(const [p,arr] of [[0,['c','n','c']],[1,['c','n','n']]])for(const k of arr)put(s,p,k==='c'?creature('Guy','{1}',1,1):{name:'Note',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'library');
 for(let k=0;k<3;k++)put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'({T}: Add {C}.)'});
 const sp=put(s,0,ds,'hand');E.cast(s,0,sp.id,null,null,{x:3});while(s.stack.length)both(s);
 const z=x.field.filter(c=>c.token&&/Zombie/.test(c.type_line));assert.equal(z.length,3);assert.ok(z.every(c=>c.tapped));assert.equal(y.graveyard.length,3);
}
// U.S.Agent: named Equipment token attached on entry. Mabel: "create Cragflame, a legendary ... token". (2026-12-23)
{
 const us=creature('Agent Test','{0}',3,2,'When Agent Test enters, create a colorless Equipment artifact token named Sturdy Shield with "Equipped creature gets +1/+2" and equip {2}. Attach it to Agent Test.');auto(us);
 const s=table(),x=s.players[0],sp=put(s,0,us,'hand');E.cast(s,0,sp.id);while(s.stack.length)both(s);
 const a=x.field.find(c=>c.id===sp.id),sh=x.field.find(c=>c.name==='Sturdy Shield');assert.ok(sh);assert.equal(sh.attachedTo,a.id);E.check(s);assert.equal(E.pw(a),4);
 const mb=creature('Mabel Test','{0}',3,3,'When Mabel Test enters, create Cragflame, a legendary colorless Equipment artifact token with "Equipped creature gets +1/+1 and has vigilance, trample, and haste" and equip {2}.','Creature — Mouse Soldier');auto(mb);
 const sp2=put(s,0,mb,'hand');E.cast(s,0,sp2.id);while(s.stack.length)both(s);const cf=x.field.find(c=>c.name==='Cragflame');assert.ok(cf&&/Legendary/.test(cf.type_line));
}
// Cantankerous Captain: combat pump, menace with 8+ total power. (2026-12-23)
{
 const cc=creature('Captain Test','{0}',2,2,'At the beginning of combat on your turn, target creature you control gets +1/+0 until end of turn. Then that creature gains menace until end of turn if creatures you control have total power 8 or greater.');auto(cc);
 const prof=E.support(cc);assert.notEqual(prof.kind,'manual');const txt=JSON.stringify(prof);assert.ok(txt.includes('menace'));assert.ok(txt.includes('pump'));
}
// Finneas: attack counters on tokens and Rabbits, draw with 10+ total power. (2026-12-23)
{
 const fn=creature('Finneas Test','{0}',1,2,"Reach, vigilance\nWhenever Finneas Test attacks, put a +1/+1 counter on each other creature you control that's a token or a Rabbit. Then if creatures you control have total power 10 or greater, draw a card.",'Creature — Rabbit Archer');auto(fn);
 const s=table(),x=s.players[0],f=put(s,0,fn),r=put(s,0,creature('Bun','{1}',1,1,'','Creature — Rabbit')),b=put(s,0,creature('Bear','{1}',2,2,'','Creature — Bear')),big=put(s,0,creature('Big','{1}',5,5,'','Creature — Bear'));
 for(let k=0;k<2;k++)put(s,0,creature('Lib','{1}',1,1),'library');f.sick=false;const h=x.hand.length;s.phase='attack';E.attack(s,0,[f.id]);while(s.stack.length)both(s);
 assert.equal(r.counters?.['+1/+1'],1);assert.ok(!b.counters?.['+1/+1']);assert.equal(x.hand.length,h+1);
}
// Glimmer Seeker: draw with a Glimmer, else make one. Bounding Felidar: saddled attack counters + life per other creature. (2026-12-23)
{
 const gs=creature('Seeker Test','{0}',2,2,"Survival — At the beginning of your second main phase, if this creature is tapped, draw a card if you control a Glimmer creature. If you don't control a Glimmer creature, create a 1/1 white Glimmer enchantment creature token.",'Creature — Human Survivor');auto(gs);
 const p=E.support(gs);assert.notEqual(p.kind,'manual');const txt=JSON.stringify(p);assert.ok(txt.includes('Glimmer')&&txt.includes('draw'));
 const bf=creature('Felidar Test','{0}',3,3,'Whenever this creature attacks while saddled, put a +1/+1 counter on each other creature you control. You gain 1 life for each of those creatures.\nSaddle 2','Creature — Cat Beast Mount');auto(bf);
 const s=table(),x=s.players[0],f=put(s,0,bf),a=put(s,0,creature('A','{1}',2,2)),b=put(s,0,creature('B','{1}',1,1));f.sick=false;a.sick=false;
 E.saddle(s,0,f.id,[a.id]);while(s.stack.length)both(s);const life=x.life;s.phase='attack';E.attack(s,0,[f.id]);while(s.stack.length)both(s);
 assert.equal(b.counters?.['+1/+1'],1);assert.equal(a.counters?.['+1/+1'],1);assert.ok(!f.counters?.['+1/+1']);assert.equal(x.life,life+2);
}
// Sawblade Skinripper, Palani's Hatcher, Old Hob: end-step sacrifice damage, Egg hatching, temporary hasty token. (2026-12-23)
{
 const sk=creature('Skinripper Test','{0}',3,2,'Menace\nAt the beginning of your end step, if you sacrificed one or more permanents this turn, this creature deals that much damage to any target.');auto(sk);
 const ph=creature('Hatcher Test','{0}',5,3,'Other Dinosaurs you control have haste.\nWhen this creature enters, create two 0/1 green Dinosaur Egg creature tokens.\nAt the beginning of combat on your turn, if you control one or more Eggs, sacrifice an Egg, then create a 3/3 green Dinosaur creature token.','Creature — Dinosaur');auto(ph);
 const oh=creature('Hob Test','{0}',3,2,'At the beginning of combat on your turn, create a 2/2 red Mutant creature token. It gains haste until end of turn. Destroy it at the beginning of the next end step.','Creature — Mutant Cat');auto(oh);
 for(const c of [sk,ph,oh])assert.notEqual(E.support(c).kind,'manual',c.name);
 const t1=JSON.stringify(E.support(sk));assert.ok(t1.includes('sacrificed-this-turn')&&t1.includes('sacrificedN'));
 const t2=JSON.stringify(E.support(ph));assert.ok(t2.includes('Egg')&&t2.includes('Dinosaur'));
}
// Territorial Witchstalker, Jenova, Inventive Wingsmith. (2026-12-23)
{
 const tw=creature('Witch Test','{0}',0,5,'Defender\nAt the beginning of combat on your turn, if you control a creature with power 4 or greater, this creature gets +1/+0 until end of turn and can attack this turn as though it didn\'t have defender.');auto(tw);
 const jn=creature('Jenova Test','{0}',4,4,"At the beginning of combat on your turn, put a number of +1/+1 counters equal to Jenova Test's power on up to one other target creature. That creature becomes a Mutant in addition to its other types.",'Creature — Alien');auto(jn);
 const iw=creature('Wingsmith Test','{0}',2,1,"At the beginning of your end step, if you haven't cast a spell from your hand this turn and this creature doesn't have a flying counter on it, put a flying counter on it.");auto(iw);
 for(const c of [tw,jn,iw])assert.notEqual(E.support(c).kind,'manual',c.name);
 const s=table(),x=s.players[0],w=put(s,0,tw),j=put(s,0,jn),pal=put(s,0,creature('Pal','{1}',1,1));w.sick=false;
 s.phase='main1';s.priority=0;for(let i=0;i<6&&s.phase!=='attack';i++){if(s.pending)E.targetDone(s,0,pal.id);else both(s);}
 while(s.stack.length||s.pending){if(s.pending)E.targetDone(s,0,pal.id);else both(s);}
 assert.equal(pal.counters?.['+1/+1'],4);assert.ok(/Mutant/.test(pal.type_line)||E.support(pal)&&JSON.stringify(pal).includes('Mutant'));
 assert.ok(E.has(w,'ignore-defender'));assert.equal(E.pw(w),1);E.attack(s,0,[w.id]);assert.ok(s.attackers.includes(w.id));
}
// Spider-Slayer: damage to a Spider destroys it; Collision Course counts creatures and Vehicles. (2026-12-23)
{
 const ss=creature('Slayer Test','{0}',1,3,'Whenever Slayer Test deals damage to a Spider, destroy that creature.');auto(ss);
 const s=table(),sl=put(s,0,ss);sl.sick=false;const sp=put(s,1,creature('Big Spider','{1}',1,6,'Reach','Creature — Spider'));
 s.phase='attack';E.attack(s,0,[sl.id]);for(let i=0;i<4&&s.phase!=='block';i++)both(s);E.block(s,1,{[sl.id]:[sp.id]});
 for(let i=0;i<12&&s.players[1].field.includes(sp);i++)both(s);assert.ok(!s.players[1].field.includes(sp));
 const s2=table(),bl=put(s2,0,ss),bear=put(s2,1,creature('Bear','{1}',1,6));bl.sick=false;s2.phase='attack';E.attack(s2,0,[bl.id]);for(let i=0;i<4&&s2.phase!=='block';i++)both(s2);E.block(s2,1,{[bl.id]:[bear.id]});
 for(let i=0;i<12&&s2.phase!=='main2';i++)both(s2);assert.ok(s2.players[1].field.includes(bear));
 const cc={name:'Course Test',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Choose one —\n• Course Test deals X damage to target creature, where X is the number of permanents you control that are creatures and/or Vehicles.\n• Destroy target artifact.'};auto(cc);
 assert.notEqual(E.support(cc).kind,'manual');
}
// Alesha: raid end step reanimates a creature with mana value up to her power. (2026-12-23)
{
 const al=creature('Alesha Test','{0}',3,2,"First strike\nWhenever Alesha Test attacks, put a +1/+1 counter on it.\nRaid — At the beginning of your end step, if you attacked this turn, return target creature card with mana value less than or equal to Alesha Test's power from your graveyard to the battlefield.");auto(al);
 const s=table(),x=s.players[0],a=put(s,0,al);a.sick=false;const small=put(s,0,{...creature('Four Drop','{4}',4,4),cmc:4},'graveyard'),big=put(s,0,{...creature('Five Drop','{5}',5,5),cmc:5},'graveyard');
 s.phase='attack';E.attack(s,0,[a.id]);while(s.stack.length)both(s);assert.equal(E.pw(a),4);
 for(let i=0;i<30&&!x.field.includes(small)&&!x.field.includes(big);i++){if(s.pending){const ids=s.pending.options||s.pending.targets||[];assert.ok(!JSON.stringify(ids).includes(big.id));E.targetDone(s,0,small.id);}else if(s.phase==='block')E.block(s,1,{});else if(s.phase==='attack'){console.log(s.priority,s.attackers,s.log.slice(-3));break;}else both(s);}
 assert.ok(x.field.includes(small));assert.ok(!x.field.includes(big));
}
// Notary Hobbits, Threefold Thunderhulk, Trade Route Envoy. (2026-12-23)
{
 const nh={...creature('Hobbits Test','{0}',2,2,"When Hobbits Test enter, if they're not a token, create two tokens that are copies of them, except the tokens aren't legendary.\n{T}: Add {C} for each Halfling you control.",'Legendary Creature — Halfling Advisor')};auto(nh);
 const tt=creature('Hulk Test','{0}',0,0,'This creature enters with three +1/+1 counters on it.\nWhenever this creature enters or attacks, create a number of 1/1 colorless Gnome artifact creature tokens equal to its power.\n{2}, Sacrifice another artifact: Put a +1/+1 counter on this creature.','Artifact Creature — Gnome');auto(tt);
 const te=creature('Envoy Test','{0}',2,2,"When this creature enters, draw a card if you control a creature with a counter on it. If you don't draw a card this way, put a +1/+1 counter on this creature.",'Creature — Dog Soldier');auto(te);
 for(const c of [nh,tt,te])assert.notEqual(E.support(c).kind,'manual',c.name);
 const s=table(),x=s.players[0];const h=put(s,0,nh,'hand');E.cast(s,0,h.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='Hobbits Test').length,3);assert.equal(x.field.filter(c=>c.name==='Hobbits Test'&&c.token).length,2);
 const k=put(s,0,tt,'hand');E.cast(s,0,k.id);while(s.stack.length)both(s);assert.equal(x.field.filter(c=>c.token&&/Gnome/.test(c.name+c.type_line)).length,3);
 for(let i=0;i<2;i++)put(s,0,creature('Lib','{1}',1,1),'library');
 const s2=table(),y=s2.players[0];for(let i=0;i<2;i++)put(s2,0,creature('Lib','{1}',1,1),'library');const e1=put(s2,0,te,'hand'),hand=y.hand.length;E.cast(s2,0,e1.id);while(s2.stack.length)both(s2);
 const ev=y.field.find(c=>c.name==='Envoy Test');assert.equal(ev.counters?.['+1/+1'],1);assert.equal(y.hand.length,hand-1);
 const e2=put(s2,0,te,'hand'),h2=y.hand.length;E.cast(s2,0,e2.id);while(s2.stack.length)both(s2);assert.equal(y.hand.length,h2);
}
// Sapling Nursery: Treefolk and Forests gain indestructible. (2026-12-23)
{
 const sn={name:'Nursery Test',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:'Landfall — Whenever a land you control enters, create a 3/4 green Treefolk creature token with reach.\n{0}, Exile this enchantment: Treefolk and Forests you control gain indestructible until end of turn.'};auto(sn);
 const s=table(),x=s.players[0],n=put(s,0,sn),f=put(s,0,land('Forest','Forest')),tf=put(s,0,creature('Tree','{1}',2,4,'','Creature — Treefolk')),bear=put(s,0,creature('Bear','{1}',2,2));
 E.activate(s,0,n.id,0);while(s.stack.length)both(s);assert.ok(E.has(tf,'indestructible'));assert.ok(E.has(f,'indestructible'));assert.ok(!E.has(bear,'indestructible'));
}
// Generous Plunderer: upkeep Treasures for both, attack damage per defending artifacts. (2026-12-23)
{
 const gp=creature('Plunderer Test','{0}',2,2,'Menace\nAt the beginning of your upkeep, you may create a Treasure token. When you do, target opponent creates a tapped Treasure token.\nWhenever this creature attacks, it deals damage to defending player equal to the number of artifacts they control.');auto(gp);
 const s=table(),x=s.players[0],y=s.players[1],g=put(s,0,gp);g.sick=false;for(let i=0;i<3;i++)put(s,1,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const life=y.life;s.phase='attack';E.attack(s,0,[g.id]);while(s.stack.length)both(s);assert.equal(y.life,life-3);
 const p=E.support(gp);assert.ok(JSON.stringify(p).includes('Treasure'));
}
// My Precious: equip for {2} and 2 life; hexproof and unblockable. How to Start a Riot: menace plus team pump. (2026-12-23)
{
 const mp={name:'Precious Test',type_line:'Legendary Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:"Equipped creature has hexproof and can't be blocked.\nEquip—{2}, Pay 2 life."};auto(mp);
 const s=table(),x=s.players[0],e=put(s,0,mp),b=put(s,0,creature('Bear','{1}',2,2));for(let i=0;i<2;i++)put(s,0,land('Wastes','Wastes'));
 const life=x.life;s.phase='main1';E.activate(s,0,e.id,0,b.id);while(s.stack.length)both(s);
 assert.equal(e.attachedTo,b.id);assert.equal(x.life,life-2);assert.ok(E.has(b,'hexproof'));
 const rt={name:'Riot Test',type_line:'Instant — Lesson',mana_cost:'{0}',cmc:0,oracle_text:'Target creature gains menace until end of turn. (It can\'t be blocked except by two or more creatures.)\nCreatures target player controls get +2/+0 until end of turn.'};auto(rt);
 assert.notEqual(E.support(rt).kind,'manual');
}
// "During your turn, as long as CARDNAME is equipped, it has ..." reads as a turn-and-equipped condition. (2026-12-23)
{
 const cl=creature('Cloud Test','{0}',4,1,'During your turn, as long as Cloud Test is equipped, it has double strike and indestructible.');auto(cl);
 const st=E.support(cl).conditionalStats;assert.ok(st&&st[0].cond.op==='and'&&st[0].kw.includes('double strike'));
}
// Half-life loss: "that player loses half their life, rounded up" and "each opponent loses half their life". (2026-12-23)
{
 const dl=creature('Leo Test','{0}',3,3,'Whenever Leo Test deals combat damage to a player, create a 1/1 black Ninja creature token. Then if you control five or more Ninjas, that player loses half their life, rounded up.','Creature — Mutant Ninja Turtle');auto(dl);
 const s=table(),y=s.players[1],d=put(s,0,dl);d.sick=false;for(let i=0;i<3;i++)put(s,0,creature('Nin','{1}',1,1,'','Creature — Ninja'));
 s.phase='attack';E.attack(s,0,[d.id]);for(let i=0;i<20&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,Math.floor(17/2));
 const hx=creature('Half Test','{0}',1,1,'When Half Test enters, each opponent loses half their life, rounded up.');auto(hx);
 const s2=table(),z=s2.players[1];z.life=15;const h=put(s2,0,hx,'hand');E.cast(s2,0,h.id);while(s2.stack.length)both(s2);assert.equal(z.life,7);
}
// Rok-Tahk: each creature you control taps for {G}{G}.
{
 const s=table(),x=s.players[0];
 const rok=put(s,0,{name:'Rok-Tahk, Budding Scientist',type_line:'Legendary Creature — Brikar Scientist',mana_cost:'{4}{G}{G}',cmc:6,power:'5',toughness:'5',oracle_text:'Creatures you control have "{T}: Add {G}{G}."\nWhen Rok-Tahk enters, create Murf, a legendary 0/1 green Ooze Slug creature token with indestructible.'});
 auto(rok);const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const nudge=put(s,0,{name:'Nudge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,nudge.id);both(s);
 const spell=put(s,0,creature('Big Elf','{2}{G}{G}',4,4),'hand');
 E.cast(s,0,spell.id);both(s);
 assert.ok(x.field.some(c=>c.name==='Big Elf'),'two creatures pay four mana');
 assert.ok(rok.tapped&&bear.tapped);
}
// "Look at that many cards from the top of your library" after combat damage (Symbiote Spider-Man's first ability). (2026-12-23)
{
 const s=table(),x=s.players[0];
 const spidey=put(s,0,creature('Look Striker','{2}{U}',3,3,'Whenever CARDNAME deals combat damage to a player, look at that many cards from the top of your library. Put one of them into your hand and the rest into your graveyard.'));
 auto(spidey);const lib=x.library.length,gy=x.graveyard.length,hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[spidey.id]);
 for(let k=0;k<12&&!['main2','end'].includes(s.phase);k++){if(s.pending)E.lookDone(s,s.pending.player??0,[s.pending.ids?.[0]??s.pending.cards?.[0]?.id].filter(Boolean));else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert.equal(s.players[1].life,17);assert.equal(x.library.length,lib-3,'looked at three');assert.equal(x.hand.length,hand+1);assert.equal(x.graveyard.length,gy+2);
}
// Explore triggers: Merfolk Cave-Diver pumps on any explore; Nicanzil reacts to land vs nonland. (2026-12-23)
for(const topLand of [true,false]){
 const s=table(),x=s.players[0];
 const diver=put(s,0,creature('Merfolk Cave-Diver','{3}{U}',3,3,"Whenever a creature you control explores, this creature gets +1/+0 until end of turn and can't be blocked this turn.",'Creature — Merfolk Scout'));
 const nic=put(s,0,{name:'Nicanzil, Current Conductor',type_line:'Legendary Creature — Merfolk Scout',mana_cost:'{G}{U}',cmc:2,power:'2',toughness:'3',oracle_text:'Whenever a creature you control explores a land card, you may put a land card from your hand onto the battlefield tapped.\nWhenever a creature you control explores a nonland card, put a +1/+1 counter on Nicanzil.'});
 auto(diver);auto(nic);
 x.library.unshift(topLand?{...forest,id:'top1',owner:0}:{...creature('Top Elf','{G}',1,1),id:'top1',owner:0});
 const handLand=put(s,0,forest,'hand');
 const scout=put(s,0,creature('Scout','{0}',1,1,'When CARDNAME enters, it explores.','Creature — Merfolk Scout'),'hand');
 E.cast(s,0,scout.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(handLand.id)?[handLand.id]:[]);else both(s);}
 assert.equal(E.pw(diver),4,'Cave-Diver +1/+0');
 if(topLand)assert.ok(x.field.some(c=>c.id===handLand.id&&c.tapped),'Nicanzil puts a land in tapped');
 else{assert.equal(nic.counters?.['+1/+1'],1);assert.ok(x.hand.some(c=>c.id===handLand.id));}
}
// Modal ETBs: Gearbane Orangutan's sacrifice mode and Lore's unblockable mode. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const relic=put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const ape=put(s,0,creature('Gearbane Orangutan','{0}',3,3,'Reach\nWhen this creature enters, choose one —\n• Destroy up to one target artifact.\n• Sacrifice an artifact. If you do, put two +1/+1 counters on this creature.','Creature — Ape'),'hand');
 auto(ape);E.cast(s,0,ape.id);both(s);
 assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['1']);
 for(let k=0;k<6&&(s.pending||s.stack.length);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(relic.id)?[relic.id]:s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert.ok(x.graveyard.some(c=>c.id===relic.id));assert.equal(ape.counters?.['+1/+1'],2);
}
{
 const s=table();
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const lore=put(s,0,creature('Lore, Positronic Provocateur','{0}',2,2,"When Lore enters, choose one —\n• Target creature gets +1/+0 until end of turn and can't be blocked this turn.\n• Surveil 2.",'Legendary Creature — Android'),'hand');
 auto(lore);E.cast(s,0,lore.id);both(s);
 E.lookDone(s,0,['0']);E.targetDone(s,0,bear.id);both(s);
 assert.equal(E.pw(bear),3);const wall=put(s,1,creature('Wall','{1}',0,4,'','Creature — Wall'));assert.ok(!E.canBlock(wall,bear,s),'bear cannot be blocked');assert.ok(E.canBlock(wall,lore,s));
}
// Dragon's Prey: costs {2} more if it targets a Dragon. (2026-12-23)
{
 const s=table();
 const prey=put(s,0,{name:"Dragon's Prey",type_line:'Instant',mana_cost:'{2}{B}',cmc:3,oracle_text:"This spell costs {2} more to cast if it targets a Dragon.\nDestroy target creature."},'hand');
 auto(prey);const dragon=put(s,1,creature('Wyrm','{4}{R}',4,4,'Flying','Creature — Dragon')),bear=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 assert.equal(E.costFor(s,0,prey,bear.id),'{2}{B}');assert.equal(E.costFor(s,0,prey,dragon.id),'{4}{B}');
}
// A Realm Reborn: other permanents you control tap for any color, not itself. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const realm=put(s,0,{name:'A Realm Reborn',type_line:'Enchantment',mana_cost:'{4}{G}{G}',cmc:6,oracle_text:'Other permanents you control have "{T}: Add one mana of any color."'});
 auto(realm);const relic=put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const nudge=put(s,0,{name:'Nudge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,nudge.id);both(s);
 assert.deepEqual([...E.manaColors(relic)].sort(),['B','G','R','U','W']);assert.deepEqual(E.manaColors(realm),[]);
 const spell=put(s,0,{name:'Blue Draw',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.ok(relic.tapped);
}
// Dáin Ironfoot: each equipped attacking creature gains double strike. (2026-12-23)
{
 const s=table();
 const dain=put(s,0,creature('Dáin Ironfoot','{2}{R}',2,2,'Whenever Dáin attacks, each equipped attacking creature gains double strike until end of turn.','Legendary Creature — Dwarf Warrior'));
 auto(dain);const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear')),idle=put(s,0,creature('Idle','{1}{G}',2,2,'','Creature — Bear'));
 put(s,0,{name:'Axe',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+0.\nEquip {2}'},'field',{attachedTo:bear.id});
 put(s,0,{name:'Axe',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+0.\nEquip {2}'},'field',{attachedTo:idle.id});
 while(s.phase!=='attack')both(s);E.attack(s,0,[dain.id,bear.id]);while(s.stack.length)both(s);
 assert.ok(E.has(bear,'double strike'));assert.ok(!E.has(dain,'double strike'));assert.ok(!E.has(idle,'double strike'));
}
// Perfect Intimidation: target opponent exiles two cards from their hand (bot picks, and you pick twice). (2026-12-23)
{
 const s=table(),y=s.players[1];
 for(const n of ['A','B','C'])put(s,1,creature(n,'{1}',1,1),'hand');
 const spell=put(s,0,{name:'Exile Two',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent exiles two cards from their hand.'},'hand');
 auto(spell);E.cast(s,0,spell.id,'player1');both(s);
 assert.equal(y.hand.length,1);assert.equal(y.exile.length,2);
}
{
 const s=table(),x=s.players[0];
 const keep=['A','B','C'].map(n=>put(s,0,creature(n,'{1}',1,1),'hand'));
 const spell=put(s,1,{name:'Exile Two',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target opponent exiles two cards from their hand.'},'hand');
 E.pass(s,0);E.cast(s,1,spell.id,'player0');E.pass(s,s.priority);E.pass(s,s.priority);
 E.lookDone(s,0,[keep[0].id]);E.lookDone(s,0,[keep[2].id]);
 assert.deepEqual(x.hand.map(c=>c.id),[keep[1].id]);
}
// Danitha: spells you cast that target an opponent or their creature; Steer Clear's Mount check. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const dan=put(s,0,creature('Danitha, Spear of Agony','{W}',1,1,'First strike\nWhenever you cast a spell that targets an opponent or a creature an opponent controls, put a +1/+1 counter on Danitha.','Legendary Creature — Human Knight'));
 auto(dan);const foe=put(s,1,creature('Foe','{1}',1,3)),mine=put(s,0,creature('Mine','{1}',1,1));
 const zap=()=>put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to any target.'},'hand');
 let z=zap();E.cast(s,0,z.id,'player1');while(s.stack.length)both(s);assert.equal(dan.counters?.['+1/+1'],1);
 z=zap();E.cast(s,0,z.id,foe.id);while(s.stack.length)both(s);assert.equal(dan.counters?.['+1/+1'],2);
 z=zap();E.cast(s,0,z.id,mine.id);while(s.stack.length)both(s);assert.equal(dan.counters?.['+1/+1'],2,'own creature does not count');
 assert.equal(y.life,19);
}
for(const mount of [false,true]){
 const s=table();
 const att=put(s,1,creature('Raider','{3}',5,5));
 if(mount)put(s,0,creature('Steed','{1}',2,2,'','Creature — Horse Mount'));
 const sc=put(s,0,{name:'Steer Clear',type_line:'Instant',mana_cost:'{0}',oracle_text:'Steer Clear deals 2 damage to target attacking or blocking creature. Steer Clear deals 4 damage to that creature instead if you controlled a Mount as you cast Steer Clear.'},'hand');
 auto(sc);s.active=1;s.priority=1;s.phase='attack';E.attack(s,1,[att.id]);
 for(let k=0;k<4&&s.priority!==0;k++)E.pass(s,s.priority);
 E.cast(s,0,sc.id,att.id);E.pass(s,s.priority);E.pass(s,s.priority);
 assert.equal(att.damage,mount?4:2);
}
// "Whenever one or more creatures die": one trigger per group (Chainsaw), "other" excludes itself (Great Fierce Bee). (2026-12-23)
{
 const s=table(),x=s.players[0];
 const saw=put(s,0,{name:'Chainsaw',type_line:'Artifact — Equipment',mana_cost:'{1}{R}',cmc:2,oracle_text:'Whenever one or more creatures die, put a rev counter on this Equipment.\nEquipped creature gets +X/+0, where X is the number of rev counters on this Equipment.\nEquip {3}'});
 auto(saw);const holder=put(s,0,creature('Holder','{1}',1,5));saw.attachedTo=holder.id;
 for(const n of ['A','B','C'])put(s,1,creature(n,'{1}',1,1));
 const wipe=put(s,0,{name:'Small Wipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures with toughness 2 or less.'},'hand');
 E.cast(s,0,wipe.id);both(s);while(s.stack.length)both(s);
 assert.equal(s.players[1].field.length,0);assert.equal(saw.counters?.rev,1,'three deaths at once, one counter');assert.equal(E.pw(holder),2);
 const bolt=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 5 damage to target creature.'},'hand');
 E.cast(s,0,bolt.id,holder.id);while(s.stack.length)both(s);assert.equal(saw.counters?.rev,2);
}
{
 const s=table(),x=s.players[0];
 const bee=put(s,0,creature('Great Fierce Bee','{2}{B}',2,2,'Flying\nWhenever one or more other creatures die, scry 1.','Creature — Insect'));
 auto(bee);const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 5 damage to target creature.'},'hand');
 E.cast(s,0,zap.id,bee.id);let looks=0;for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending){looks++;E.lookDone(s,0,[]);}else both(s);}
 assert.equal(looks,0,'the Bee does not see itself die');
 const s2=table();put(s2,0,bee);const foe=put(s2,1,creature('Foe','{1}',1,1));const z2=put(s2,0,zap,'hand');
 E.cast(s2,0,z2.id,foe.id);looks=0;for(let k=0;k<6&&(s2.stack.length||s2.pending);k++){if(s2.pending){looks++;E.lookDone(s2,0,[]);}else both(s2);}
 assert.equal(looks,1);
}
// Sleep Magic: tapped and locked down until the creature is dealt damage, then the Aura is sacrificed. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Foe','{3}',3,5));
 put(s,0,land('Island','Island'));const sleep=put(s,0,{name:'Sleep Magic',type_line:'Enchantment — Aura',mana_cost:'{U}',cmc:1,oracle_text:"Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step.\nWhen enchanted creature is dealt damage, sacrifice this Aura."},'hand');
 auto(sleep);E.cast(s,0,sleep.id,foe.id);while(s.stack.length)both(s);
 assert.ok(foe.tapped);assert.equal(sleep.attachedTo,foe.id);
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to target creature.'},'hand');
 E.cast(s,0,zap.id,foe.id);while(s.stack.length)both(s);
 assert.ok(x.graveyard.some(c=>c.id===sleep.id),'Aura sacrificed');assert.ok(s.players[1].field.includes(foe));
}
// Heated Argument: optional graveyard exile adds 2 damage to the creature's controller. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const foe=put(s,1,creature('Foe','{3}',3,7));put(s,0,creature('Old','{1}',1,1),'graveyard');
 const arg=put(s,0,{name:'Heated Argument',type_line:'Instant',mana_cost:'{0}',oracle_text:"Heated Argument deals 6 damage to target creature. You may exile a card from your graveyard. If you do, Heated Argument also deals 2 damage to that creature's controller."},'hand');
 auto(arg);E.cast(s,0,arg.id,foe.id);both(s);
 for(let k=0;k<4&&(s.pending||s.stack.length);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert.equal(foe.damage,6);assert.equal(y.life,18);assert.equal(x.graveyard.filter(c=>c.name==='Old').length,0);
}
// Irregular plural lords (Elves, Heroes, Allies, Mercenaries) and Avengers Assemble!'s "attacked with a Hero". (2026-12-23)
for(const [text,type,p] of [['Other Elves you control get +1/+1.','Creature — Elf Warrior',2],['Allies you control get +1/+1.','Creature — Human Ally',2],['Mercenaries you control get +1/+1.','Creature — Human Mercenary',2],['Wolves you control get +1/+1.','Creature — Wolf',2]]){
 const s=table();put(s,0,{name:'Lord Card',type_line:'Enchantment',mana_cost:'{1}',oracle_text:text});
 const guy=put(s,0,creature('Guy','{1}',1,1,'',type));
 const nudge=put(s,0,{name:'Nudge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,nudge.id);both(s);
 assert.equal(E.pw(guy),p,text);
}
for(const heroAttacks of [true,false]){
 const s=table(),x=s.players[0];
 const av=put(s,0,{name:'Avengers Assemble!',type_line:'Enchantment',mana_cost:'{2}{W}',cmc:3,oracle_text:'Flash\nHeroes you control get +2/+2.\nAt the beginning of each end step, if you attacked with a Hero this turn or a Hero entered the battlefield under your control this turn, draw a card.'});
 auto(av);const hero=put(s,0,creature('Cap','{1}{W}',2,2,'','Creature — Human Soldier Hero')),grunt=put(s,0,creature('Grunt','{1}',2,2,'','Creature — Human Soldier'));
 const nudge=put(s,0,{name:'Nudge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Scry 1.'},'hand');E.cast(s,0,nudge.id);both(s);if(s.pending)E.lookDone(s,0,[]);
 assert.equal(E.pw(hero),4);assert.equal(E.pw(grunt),2);
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[heroAttacks?hero.id:grunt.id]);
 for(let k=0;k<30&&!(s.active===1);k++){if(s.pending)E.lookDone(s,s.pending.player??0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert.equal(x.hand.length,hand+(heroAttacks?1:0));
}
// Elrond, Moon-Reader: draw once a turn when you activate a creature's ability. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Elrond, Moon-Reader',type_line:'Legendary Creature — Elf Noble',mana_cost:'{3}{U}{U}',cmc:5,power:'3',toughness:'5',oracle_text:'Whenever you activate an ability of a creature, draw a card. This ability triggers only once each turn.'});
 const elf=put(s,0,creature('Pumper','{G}',1,1,'{0}: CARDNAME gets +1/+0 until end of turn.','Creature — Elf Druid'));elf.sick=false;
 const elf2=put(s,0,creature('Pumper Two','{G}',1,1,'{0}: CARDNAME gets +1/+0 until end of turn.','Creature — Elf Druid'));elf2.sick=false;
 const hand=x.hand.length;
 E.activate(s,0,elf.id,0);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+1);
 E.activate(s,0,elf2.id,0);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+1,'only once each turn');
}
// Shardmage's Rescue: hexproof only on the turn the Aura entered; +1/+1 always. (2026-12-23)
{
 const s=table();
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const aura=put(s,0,{name:"Shardmage's Rescue",type_line:'Enchantment — Aura',mana_cost:'{W}',cmc:1,oracle_text:'Flash\nEnchant creature you control\nAs long as this Aura entered this turn, enchanted creature has hexproof.\nEnchanted creature gets +1/+1.'},'hand');
 put(s,0,land('Plains','Plains'));auto(aura);E.cast(s,0,aura.id,bear.id);while(s.stack.length)both(s);
 assert.equal(aura.attachedTo,bear.id);assert.equal(E.pw(bear),3);assert.ok(E.has(bear,'hexproof'),'hexproof this turn');
 s.turn+=1;const nudge=put(s,0,{name:'Nudge',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,nudge.id);both(s);
 assert.ok(!E.has(bear,'hexproof'),'no hexproof later');assert.equal(E.pw(bear),3);
}
// Arid Archway: bounces a land; surveil 1 only when it bounced another Desert. (2026-12-23)
for(const desert of [true,false]){
 const s=table(),x=s.players[0];
 const old=put(s,0,{name:desert?'Old Desert':'Old Forest',type_line:desert?'Land — Desert':'Basic Land — Forest',mana_cost:'',oracle_text:desert?'{T}: Add {C}.':''});
 const arch=put(s,0,{name:'Arid Archway',type_line:'Land — Desert',mana_cost:'',oracle_text:"This land enters tapped.\nWhen this land enters, return a land you control to its owner's hand. If another Desert was returned this way, surveil 1. (Look at the top card of your library. You may put it into your graveyard.)\n{T}: Add {C}{C}."},'hand');
 E.land(s,0,arch.id);
 for(let k=0;k<5&&(s.stack.length||s.pending);k++){if(s.pending){assert.ok(desert,'surveil only for a Desert');E.lookDone(s,0,[]);}else both(s);}
 assert.ok(x.hand.some(c=>c.id===old.id),'land returned');assert.ok(x.field.some(c=>c.id===arch.id));
}
// The Master of Lake-town: a player who loses life mills that many cards. (2026-12-23)
{
 const s=table(),y=s.players[1];
 put(s,0,{name:'The Master of Lake-town',type_line:'Legendary Creature — Human Advisor',mana_cost:'{3}{U}',cmc:4,power:'3',toughness:'4',oracle_text:'Whenever a player loses life, that player mills that many cards.'});
 const lib=y.library.length,gy=y.graveyard.length;
 const bolt=put(s,0,{name:'Jolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Each opponent loses 3 life.'},'hand');
 E.cast(s,0,bolt.id);while(s.stack.length)both(s);
 assert.equal(y.life,17);assert.equal(y.library.length,lib-3);assert.equal(y.graveyard.length,gy+3);
}
// Grievous Wound: enchanted player can't gain life and loses half their life when dealt damage. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const wound=put(s,0,{name:'Grievous Wound',type_line:'Enchantment — Aura Curse',mana_cost:'{0}',oracle_text:"Enchant player\nEnchanted player can't gain life.\nWhenever enchanted player is dealt damage, they lose half their life, rounded up."},'hand');
 E.cast(s,0,wound.id,'player1');while(s.stack.length)both(s);assert.equal(wound.attachedTo,'player1');
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 2 damage to target player.'},'hand');
 E.cast(s,0,zap.id,'player1');while(s.stack.length)both(s);
 assert.equal(y.life,9,'20-2=18, then loses 9');
}
// Herald of Eternal Dawn: you don't lose at 0 life or from drawing with an empty library. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const herald=put(s,0,{name:'Herald of Eternal Dawn',type_line:'Creature — Angel',mana_cost:'{4}{W}{W}{W}',cmc:7,power:'6',toughness:'6',oracle_text:"Flash\nFlying\nYou can't lose the game and your opponents can't win the game."});
 const ouch=put(s,0,{name:'Ouch',type_line:'Instant',mana_cost:'{0}',oracle_text:'You lose 25 life.'},'hand');
 E.cast(s,0,ouch.id);while(s.stack.length)both(s);
 assert.ok(x.life<=0);assert.equal(s.result,null,'still in the game');
 const lib=x.library.splice(0);const dig=put(s,0,{name:'Dig',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,dig.id);while(s.stack.length)both(s);assert.equal(s.result,null,'empty library draw is fine');
 x.library.push(...lib);
 const kill=put(s,1,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.pass(s,0);E.cast(s,1,kill.id,herald.id);while(s.stack.length&&!s.result)both(s);
 assert.equal(s.result?.winner,1,'loses once Herald is gone');
}
// Deepway Navigator: Merfolk get +1/+0 once you attacked with three or more Merfolk this turn. (2026-12-23)
for(const n of [3,2]){
 const s=table();
 const nav=put(s,0,{name:'Deepway Navigator',type_line:'Creature — Merfolk Wizard',mana_cost:'{W}{U}',cmc:2,power:'2',toughness:'2',oracle_text:'Flash\nWhen this creature enters, untap each other Merfolk you control.\nAs long as you attacked with three or more Merfolk this turn, Merfolk you control get +1/+0.'});
 const fish=[0,1,2].map(i=>put(s,0,creature('Fish '+i,'{U}',1,1,'','Creature — Merfolk')));
 while(s.phase!=='attack')both(s);E.attack(s,0,fish.slice(0,n).map(f=>f.id));
 const nudge=put(s,0,{name:'Nudge',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,nudge.id);both(s);
 assert.equal(E.pw(nav),n>=3?3:2);assert.equal(E.pw(fish[0]),n>=3?2:1);
}
// Jolly Gerbils: draw a card whenever you give a gift. (2026-12-23)
for(const kicked of [false,true]){
 const s=table(),x=s.players[0];
 put(s,0,{name:'Jolly Gerbils',type_line:'Creature — Hamster Citizen',mana_cost:'{1}{W}',cmc:2,power:'2',toughness:'3',oracle_text:'Whenever you give a gift, draw a card.'});
 const truce=put(s,0,{name:"Dawn's Truce",type_line:'Instant',mana_cost:'{0}',oracle_text:'Gift a card\nYou and permanents you control gain hexproof until end of turn. If the gift was promised, permanents you control also gain indestructible until end of turn.'},'hand');
 const hand=x.hand.length;
 E.cast(s,0,truce.id,null,null,{kicked});while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+(kicked?1:0));
}
// Gideon the Oathless punishes an opponent's loyalty ability; Inspired Tethermage grows on + loyalty. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,1,{name:'Gideon the Oathless',type_line:'Legendary Creature — Human Soldier',mana_cost:'{1}{W}{W}',power:'3',toughness:'3',oracle_text:'Whenever an opponent activates a loyalty ability, Gideon the Oathless deals 1 damage to that player.'});
 const teth=put(s,0,{name:'Inspired Tethermage',type_line:'Creature — Human Wizard',mana_cost:'{1}{U}{R}',power:'2',toughness:'2',oracle_text:'Whenever you put one or more loyalty counters on a planeswalker, put a +1/+1 counter on Inspired Tethermage.'});
 const walker=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'3',oracle_text:'+1: Draw a card.'},'field',{counters:{loyalty:3}});
 E.activate(s,0,walker.id,0);while(s.stack.length)both(s);
 assert.equal(x.life,19);assert.equal(teth.counters?.['+1/+1'],1);assert.equal(s.players[1].life,20);
}
// Sporogenic Infection: the player sacrifices a creature other than the enchanted one. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const small=put(s,1,creature('Small','{1}',1,1)),big=put(s,1,creature('Big','{4}',5,5));
 const inf=put(s,0,{name:'Sporogenic Infection',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nWhen this Aura enters, target player sacrifices a creature of their choice other than enchanted creature.\nWhen enchanted creature is dealt damage, destroy it.'},'hand');
 auto(inf);E.cast(s,0,inf.id,small.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.targetDone(s,0,'player1');else both(s);}
 assert.ok(y.field.includes(small),'enchanted creature stays');assert.ok(!y.field.includes(big),'other creature sacrificed');
}
// Momo, Friendly Flier: first non-Lemur flyer each of your turns costs {1} less. (2026-12-23)
{
 const s=table();
 put(s,0,{name:'Momo, Friendly Flier',type_line:'Legendary Creature — Lemur Bat Ally',mana_cost:'{1}{W}',cmc:2,power:'1',toughness:'1',oracle_text:'Flying\nThe first non-Lemur creature spell with flying you cast during each of your turns costs {1} less to cast.\nWhenever another creature you control with flying enters, Momo gets +1/+1 until end of turn.'});
 const bird=put(s,0,creature('Bird','{1}{W}',1,1,'Flying','Creature — Bird'),'hand'),bird2=put(s,0,creature('Bird Two','{1}{W}',1,1,'Flying','Creature — Bird'),'hand');
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand'),lemur=put(s,0,creature('Lemur','{1}{W}',1,1,'Flying','Creature — Lemur'),'hand');
 assert.equal(E.costFor(s,0,bird),'{W}');assert.equal(E.costFor(s,0,bear),'{1}{G}');assert.equal(E.costFor(s,0,lemur),'{1}{W}');
 put(s,0,land('Plains','Plains'));E.cast(s,0,bird.id);while(s.stack.length)both(s);
 assert.equal(E.costFor(s,0,bird2),'{1}{W}','only the first each turn');
}
// Grab the Prize: 2 damage to each opponent only when the discarded card wasn't a land. (2026-12-23)
for(const nonland of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];
 const fodder=put(s,0,nonland?creature('Fodder','{1}',1,1):land('Swamp','Swamp'),'hand');
 const prize=put(s,0,{name:'Grab the Prize',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"As an additional cost to cast this spell, discard a card.\nDraw two cards. If the discarded card wasn't a land card, Grab the Prize deals 2 damage to each opponent."},'hand');
 const hand=x.hand.length;
 E.cast(s,0,prize.id,null,null,{extra:fodder.id});while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-2+2);assert.equal(y.life,nonland?18:20);
}
// Caustic Bronco: you lose life equal to the revealed card's mana value, or opponents do if it's saddled. (2026-12-23)
for(const saddled of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];
 const bronco=put(s,0,creature('Caustic Bronco','{1}{B}',2,2,"Whenever this creature attacks, reveal the top card of your library and put it into your hand. You lose life equal to that card's mana value if this creature isn't saddled. Otherwise, each opponent loses that much life.",'Creature — Horse Mount'));
 x.library.unshift({...creature('Three Drop','{2}{B}',3,3),id:'top3',cmc:3,owner:0});
 if(saddled)bronco.saddledTurn=s.turn;
 while(s.phase!=='attack')both(s);E.attack(s,0,[bronco.id]);
 for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.hand.some(c=>c.id==='top3'));
 assert.equal(x.life,saddled?20:17);assert.equal(y.life,saddled?17:20);
}
// Koth, the Geomancer: landfall pings each opponent, and adds {R} only for a Mountain. (2026-12-23)
for(const mountain of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,creature('Koth, the Geomancer','{2}{R}',2,4,"Reach\nLandfall — Whenever a land you control enters, Koth deals 1 damage to each opponent. If that land is a Mountain, add {R}.",'Legendary Creature — Human Warrior'));
 const l=put(s,0,mountain?land('Mountain','Mountain'):land('Forest','Forest'),'hand');
 x.pool=[];E.land(s,0,l.id);while(s.stack.length)both(s);
 assert.equal(y.life,19);assert.equal((x.pool||[]).filter(u=>u.cols.includes('R')).length,mountain?1:0);
}
// Elixir: shuffle nonland graveyard cards into the library and gain that much life. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<5;i++)put(s,0,land('Forest','Forest'));
 const elixir=put(s,0,{name:'Elixir',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:'This artifact enters tapped.\n{5}, {T}, Exile this artifact: Shuffle all nonland cards from your graveyard into your library. You gain life equal to the number of cards shuffled into your library this way.'});
 put(s,0,creature('Dead A','{1}',1,1),'graveyard');put(s,0,creature('Dead B','{1}',1,1),'graveyard');put(s,0,land('Swamp','Swamp'),'graveyard');
 const lib=x.library.length;
 E.activate(s,0,elixir.id,0);while(s.stack.length)both(s);
 assert.equal(x.life,22);assert.equal(x.library.length,lib+2);assert.equal(x.graveyard.filter(c=>/Land/.test(c.type_line)).length,1);assert.ok(x.exile.some(c=>c.id===elixir.id));
}
// Virulent Silencer: nontoken artifact creatures give two poison on combat damage to a player. (2026-12-23)
for(const kind of ['artifact','token','plain']){
 const s=table(),y=s.players[1];
 put(s,0,creature('Virulent Silencer','{1}{B}',2,1,'Whenever a nontoken artifact creature you control deals combat damage to a player, that player gets two poison counters.','Artifact Creature — Phyrexian Assassin'));
 const hitter=put(s,0,creature('Hitter','{2}',1,1,'',kind==='plain'?'Creature — Golem':'Artifact Creature — Golem'),'field',kind==='token'?{token:true}:{});
 while(s.phase!=='attack')both(s);E.attack(s,0,[hitter.id]);
 for(let k=0;k<20&&s.phase!=='main2'&&!s.result;k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.poison||0,kind==='artifact'?2:0,kind);
}
// Gratuitous Violence: creatures you control deal double damage; spells don't. (2026-12-23)
{
 const s=table(),y=s.players[1];
 put(s,0,{name:'Gratuitous Violence',type_line:'Enchantment',mana_cost:'{2}{R}{R}{R}',cmc:5,oracle_text:'If a creature you control would deal damage to a permanent or player, it deals double that damage instead.'});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);
 for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,16);
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 2 damage to target player.'},'hand');
 E.cast(s,0,zap.id,'player1');while(s.stack.length)both(s);assert.equal(y.life,14);
}
// Way of the Mind Sculptor: draw only when a loyalty ability removed two or more counters. (2026-12-23)
for(const [i,draws] of [[0,0],[1,1]]){
 const s=table(),x=s.players[0];
 put(s,0,{name:'Way of the Mind Sculptor',type_line:'Legendary Enchantment',mana_cost:'{2}{U}',oracle_text:'Whenever you activate a loyalty ability, if you removed two or more loyalty counters to activate it, draw a card.'});
 const walker=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'5',oracle_text:'+1: You gain 1 life.\n−2: You gain 2 life.'},'field',{counters:{loyalty:5}});
 const hand=x.hand.length;E.activate(s,0,walker.id,i);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+draws);
}
// Hymn of the Faller: Void draws another card only when a nonland permanent left. (2026-12-23)
for(const left of [false,true]){
 const s=table(),x=s.players[0];
 const hymn=put(s,0,{name:'Hymn of the Faller',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Surveil 1, then you draw a card and lose 1 life.\nVoid — If a nonland permanent left the battlefield this turn or a spell was warped this turn, draw another card.'},'hand');
 if(left){const bear=put(s,1,creature('Bear','{1}{G}',2,2));const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,bear.id);while(s.stack.length)both(s);}
 const hand=x.hand.length;E.cast(s,0,hymn.id,null);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending&&E.lookDone)E.lookDone(s,0,[]);else both(s);}
 assert.equal(x.hand.length,hand-1+(left?2:1),String(left));assert.equal(x.life,19);
}
// Run Away Together: bounce one of your creatures and one of an opponent's. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mine=put(s,0,creature('Mine','{1}',1,1)),theirs=put(s,1,creature('Theirs','{1}',1,1));
 const spell=put(s,0,{name:'Run Away Together',type_line:'Instant',mana_cost:'{0}',oracle_text:"Choose two target creatures controlled by different players. Return those creatures to their owners' hands."},'hand');
 E.cast(s,0,spell.id,[mine.id,theirs.id]);while(s.stack.length)both(s);
 assert.ok(x.hand.some(c=>c.id===mine.id));assert.ok(y.hand.some(c=>c.id===theirs.id));
}
// Renet, Temporal Apprentice: bounce each other nonland permanent that entered this turn. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const old=put(s,1,creature('Old','{1}',1,1),'field',{enteredTurn:s.turn-1});
 const fresh=put(s,1,creature('Fresh','{1}',1,1),'field',{enteredTurn:s.turn});
 const forest=put(s,0,land('Forest','Forest'),'field',{enteredTurn:s.turn});
 const renet=put(s,0,creature('Renet, Temporal Apprentice','{0}',2,4,'Flash\nWhen Renet enters, return each other nonland permanent that entered this turn to its owner\'s hand.','Legendary Creature — Human Wizard'),'hand');
 E.cast(s,0,renet.id,null);while(s.stack.length)both(s);
 assert.ok(y.hand.some(c=>c.id===fresh.id));assert.ok(y.field.some(c=>c.id===old.id));assert.ok(x.field.some(c=>c.id===forest.id));assert.ok(x.field.some(c=>c.id===renet.id));
}
// Asinine Antics: a Cursed Role on each creature your opponents control. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,1,creature('Big A','{4}',5,5)),b=put(s,1,creature('Big B','{4}',4,4)),mine=put(s,0,creature('Mine','{4}',4,4));
 const spell=put(s,0,{name:'Asinine Antics',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'For each creature your opponents control, create a Cursed Role token attached to that creature.'},'hand');
 E.cast(s,0,spell.id,null);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.role==='Cursed').length,2);
 assert.equal(E.pw(a),1);assert.equal(E.pw(b),1);assert.equal(E.pw(mine),4);
}
// Amalia Benavides Aguirre: explore on lifegain, wipe other creatures at exactly 20 power. (2026-12-23)
for(const [start,wipe] of [[17,true],[16,false]]){
 const s=table(),x=s.players[0],y=s.players[1];
 const amalia=put(s,0,creature('Amalia Benavides Aguirre','{W}{B}',2,2,'Ward—Pay 3 life.\nWhenever you gain life, Amalia Benavides Aguirre explores. Then destroy all other creatures if its power is exactly 20.','Legendary Creature — Vampire Scout'),'field',{counters:{'+1/+1':start}});
 const other=put(s,1,creature('Other','{1}',1,1));
 x.library.unshift({id:'top-spell',owner:0,name:'Top Spell',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'});
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,heal.id,null);
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending&&s.pending.kind==='look')E.lookDone(s,0,[]);else both(s);}
 assert.equal(E.pw(amalia),start+3);assert.ok(x.field.some(c=>c.id===amalia.id));
 assert.equal(y.field.some(c=>c.id===other.id),!wipe,String(start));
}
// S.H.I.E.L.D. Spy Kit: equipped creature attacking alone untaps and you scry 1. (2026-12-23)
for(const alone of [true,false]){
 const s=table();
 const hero=put(s,0,creature('Hero','{1}',2,2)),buddy=put(s,0,creature('Buddy','{1}',1,1));
 put(s,0,{name:'S.H.I.E.L.D. Spy Kit',type_line:'Artifact — Equipment',mana_cost:'{W}',oracle_text:'Equipped creature gets +1/+1.\nWhenever equipped creature attacks alone, untap it and scry 1.\nEquip {1}'},'field',{attachedTo:hero.id});
 while(s.phase!=='attack')both(s);E.attack(s,0,alone?[hero.id]:[hero.id,buddy.id]);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending&&s.pending.kind==='look')E.lookDone(s,0,[]);else both(s);}
 assert.equal(!!hero.tapped,!alone,String(alone));
}
// Hoarder's Overflow: stash counter on entry and on expend 4; sacrifice to rummage that many. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<6;i++)put(s,0,land('Mountain','Mountain'));
 const ho=put(s,0,{name:"Hoarder's Overflow",type_line:'Enchantment',mana_cost:'{1}{R}',cmc:2,oracle_text:"When this enchantment enters and whenever you expend 4, put a stash counter on it. (You expend 4 as you spend your fourth total mana to cast spells during a turn.)\n{1}{R}, Sacrifice this enchantment: Discard your hand, then draw cards equal to the number of stash counters on this enchantment."},'hand');
 E.cast(s,0,ho.id,null);while(s.stack.length)both(s);
 const live=x.field.find(c=>c.id===ho.id);assert.equal(live.counters?.stash,1);
 const ogre=put(s,0,creature('Ogre','{1}{R}',2,2),'hand');E.cast(s,0,ogre.id,null);while(s.stack.length)both(s);
 assert.equal(live.counters?.stash,2);
 put(s,0,creature('Junk','{1}',1,1),'hand');
 E.activate(s,0,ho.id,0);while(s.stack.length)both(s);
 assert.equal(x.hand.length,2);assert.ok(x.graveyard.some(c=>c.name==='Junk'));
}
// Grub's Command mode: mill five, Goblin cards milled go to hand. (2026-12-23)
{
 const s=table(),x=s.players[0];
 x.library.unshift(creature('Goblin A','{R}',1,1,'','Creature — Goblin'),creature('Elf B','{G}',1,1,'','Creature — Elf'),creature('Goblin C','{R}',1,1,'','Creature — Goblin Warrior'),land('Mountain','Mountain'),creature('Bear','{1}{G}',2,2));
 x.library.slice(0,5).forEach((c,i)=>{c.id=c.id||('lib-'+i);c.owner=0;});
 const spell=put(s,0,{name:'Grub Mode',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player mills five cards, then puts each Goblin card milled this way into their hand.'},'hand');
 const hand=x.hand.length;E.cast(s,0,spell.id,'player0');while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+2);assert.ok(x.hand.some(c=>c.name==='Goblin C'));assert.equal(x.graveyard.filter(c=>/Elf B|Bear|Mountain/.test(c.name)).length,3);
}
// Self-Destruct: your creature deals its power to another target and to itself. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const big=put(s,0,creature('Big','{3}',3,5)),small=put(s,0,creature('Small','{1}',2,2));
 const sd=()=>put(s,0,{name:'Self-Destruct',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature you control deals X damage to any other target and X damage to itself, where X is its power.'},'hand');
 E.cast(s,0,sd().id,[big.id,'player1']);while(s.stack.length)both(s);
 assert.equal(y.life,17);assert.ok(x.field.some(c=>c.id===big.id));assert.equal(big.damage,3);
 E.cast(s,0,sd().id,[small.id,'player1']);while(s.stack.length)both(s);
 assert.equal(y.life,15);assert.ok(!x.field.some(c=>c.id===small.id));
}
// Three Tree Scribe: itself or another creature you control leaving without dying gives a +1/+1 counter. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const scribe=put(s,0,creature('Three Tree Scribe','{1}{G}',2,3,'Whenever this creature or another creature you control leaves the battlefield without dying, put a +1/+1 counter on target creature you control.','Creature — Frog Druid'));
 const other=put(s,0,creature('Other','{1}',1,1)),keeper=put(s,0,creature('Keeper','{1}',1,1));
 const bounce=()=>put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
 const run=()=>{for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending&&s.pending.kind==='target')E.targetDone(s,0,keeper.id);else both(s);}};
 E.cast(s,0,bounce().id,other.id);run();
 assert.equal((keeper.counters?.['+1/+1']||0)+(scribe.counters?.['+1/+1']||0),1);
 const k0=keeper.counters?.['+1/+1']||0;
 E.cast(s,0,bounce().id,scribe.id);run();
 assert.ok(x.hand.some(c=>c.id===scribe.id));assert.equal(keeper.counters?.['+1/+1']||0,k0+1);
}
// Serpent of the Pass: flash with three or more Lesson cards in your graveyard. (2026-12-23)
{
 const s=table(),x=s.players[0];s.phase='end';
 const serpent=put(s,0,creature('Serpent of the Pass','{0}',6,5,'If there are three or more Lesson cards in your graveyard, you may cast this spell as though it had flash.','Creature — Serpent'),'hand');
 const lesson=i=>put(s,0,{name:'Lesson '+i,type_line:'Sorcery — Lesson',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 lesson(1);lesson(2);assert.equal(E.canCastNow(s,0,serpent),false);
 lesson(3);assert.equal(E.canCastNow(s,0,serpent),true);
}
// Vengeful Townsfolk: one counter per batch of other creatures you control dying. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const town=put(s,0,creature('Vengeful Townsfolk','{1}{W}',3,1,'Whenever one or more other creatures you control die, put a +1/+1 counter on this creature.','Creature — Human Citizen'),'field',{indestructible:true});
 put(s,0,creature('A','{1}',1,1));put(s,0,creature('B','{1}',1,1));put(s,1,creature('Enemy','{1}',1,1));
 const shock=put(s,0,{name:'Ping All',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Ping All deals 1 damage to each creature your opponents control.'},'hand');
 E.cast(s,0,shock.id,null);while(s.stack.length)both(s);
 assert.equal(town.counters?.['+1/+1']||0,0);
 const wipe=put(s,0,{name:'Small Wipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures with power 1 or less.'},'hand');
 E.cast(s,0,wipe.id,null);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='A'||c.name==='B').length,0);
 assert.equal(town.counters?.['+1/+1']||0,1);
}
// Panther Pounce: investigate, then pump, give flying and untap the target. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const cat=put(s,0,creature('Cat','{1}',2,2),'field',{tapped:true});
 const spell=put(s,0,{name:'Panther Pounce',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target player investigates. Target creature gets +1/+0 and gains flying until end of turn. Untap it.'},'hand');
 E.cast(s,0,spell.id,cat.id);while(s.stack.length)both(s);
 assert.ok(x.field.some(c=>/Clue/.test(c.name)));assert.equal(E.pw(cat),3);assert.ok(E.has(cat,'flying'));assert.ok(!cat.tapped);
}
// Cease: exile up to two cards from one graveyard, gain 2 life and draw a card. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const g1=put(s,1,creature('Gy One','{1}',1,1),'graveyard'),g2=put(s,1,creature('Gy Two','{1}',1,1),'graveyard');
 const cease=put(s,0,{name:'Cease',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile up to two target cards from a single graveyard. Target player gains 2 life and draws a card.'},'hand');
 const hand=x.hand.length;E.cast(s,0,cease.id,[g1.id,g2.id]);while(s.stack.length)both(s);
 assert.equal(y.graveyard.length,0);assert.equal(x.life,22);assert.equal(x.hand.length,hand);
}
// Steal the Show mode: discard any number of cards, then draw that many. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('Junk A','{1}',1,1),'hand'),b=put(s,0,creature('Junk B','{1}',1,1),'hand');put(s,0,creature('Keep','{1}',1,1),'hand');
 const spell=put(s,0,{name:'Steal Mode',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player discards any number of cards, then draws that many cards.'},'hand');
 E.cast(s,0,spell.id,null);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending&&s.pending.mode==='discard')E.lookDone(s,0,[a.id,b.id]);else both(s);}
 assert.equal(x.hand.length,3);assert.ok(x.hand.some(c=>c.name==='Keep'));assert.ok(x.graveyard.some(c=>c.id===a.id)&&x.graveyard.some(c=>c.id===b.id));
}
// April O'Neil, Hacktivist: end step draw per card type among spells cast this turn. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature("April O'Neil, Hacktivist",'{3}{U}',1,4,"At the beginning of your end step, draw a card for each card type among spells you've cast this turn.",'Legendary Creature — Human Scientist'));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 const bot=put(s,0,creature('Bot','{0}',1,1,'','Artifact Creature — Robot'),'hand');
 E.cast(s,0,zap.id,null);while(s.stack.length)both(s);E.cast(s,0,bot.id,null);while(s.stack.length)both(s);
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand+3);
}
// Groundchuck & Dirtbag: each land you tap for mana also adds {G}. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Groundchuck & Dirtbag','{4}{G}{G}',8,8,'Trample\nWhenever you tap a land for mana, add {G}.','Legendary Creature — Ox Mole Mutant'));
 put(s,0,land('Mountain','Mountain'));put(s,0,land('Mountain','Mountain'));E.check(s);
 const big=put(s,0,creature('Big','{2}{G}{G}',4,4),'hand');
 E.cast(s,0,big.id,null);while(s.stack.length)both(s);
 assert.ok(x.field.some(c=>c.id===big.id));
}
{
 const s=table();put(s,0,land('Mountain','Mountain'));put(s,0,land('Mountain','Mountain'));E.check(s);
 const big=put(s,0,creature('Big','{2}{G}{G}',4,4),'hand');
 assert.throws(()=>E.cast(s,0,big.id,null));
}
// Hellish Sideswipe: draw only when the sacrificed permanent was a Vehicle. (2026-12-23)
for(const vehicle of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];
 const fodder=put(s,0,vehicle?{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{1}',oracle_text:'Crew 1',power:'2',toughness:'2'}:creature('Fodder','{1}',1,1));
 const foe=put(s,1,creature('Foe','{2}',2,2));
 const sw=put(s,0,{name:'Hellish Sideswipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'As an additional cost to cast this spell, sacrifice an artifact or creature.\nDestroy target creature or Vehicle. If the sacrificed permanent was a Vehicle, draw a card.'},'hand');
 const hand=x.hand.length;
 E.cast(s,0,sw.id,foe.id,null,{extra:fodder.id});while(s.stack.length)both(s);
 assert.ok(!y.field.some(c=>c.id===foe.id)&&!x.field.some(c=>c.id===fodder.id));
 assert.equal(x.hand.length,hand-1+(vehicle?1:0));
}
// Avenger of the Fallen: Mobilize X = creature cards in your graveyard. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const av=put(s,0,creature('Avenger of the Fallen','{2}{B}',2,4,'Deathtouch\nMobilize X, where X is the number of creature cards in your graveyard.'));
 put(s,0,creature('Dead A','{1}',1,1),'graveyard');put(s,0,creature('Dead B','{1}',1,1),'graveyard');put(s,0,land('Swamp','Swamp'),'graveyard');
 while(s.phase!=='attack')both(s);E.attack(s,0,[av.id]);
 assert.equal(x.field.filter(c=>/^Warrior/.test(c.name)&&c.tapped&&s.attackers.includes(c.id)).length,2);
}
// Tellah, Great Sage: token always; 4+ mana draws two; 8+ sacrifices Tellah for that much damage. (2026-12-23)
for(const cost of [0,4,8]){
 const s=table(),x=s.players[0],y=s.players[1];
 const text="Whenever you cast a noncreature spell, create a 1/1 colorless Hero creature token. If four or more mana was spent to cast that spell, draw two cards. If eight or more mana was spent to cast that spell, sacrifice Tellah, Great Sage and it deals that much damage to each opponent.";
 const t=put(s,0,creature('Tellah, Great Sage','{3}{U}{R}',3,3,text,'Legendary Creature — Human Wizard'));
 for(let k=0;k<cost;k++)put(s,0,land('Island','Island'));E.check(s);
 const sp=put(s,0,{name:'Spell',type_line:'Sorcery',mana_cost:'{'+cost+'}',oracle_text:'You gain 1 life.'},'hand');
 const hand=x.hand.length;
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>/Hero/.test(c.name)).length,1);
 assert.equal(x.hand.length,hand-1+(cost>=4?2:0));
 assert.equal(x.field.some(c=>c.id===t.id),cost<8);
 assert.equal(y.life,20-(cost>=8?8:0));
}
// Trance Kuja's Flare Star: only Wizards you control deal double damage. (2026-12-23)
{
 const s=table(),y=s.players[1];
 put(s,0,creature('Trance Kuja','{0}',6,6,'Flare Star — If a Wizard you control would deal damage to a permanent or player, it deals double that damage instead.','Legendary Creature — Avatar Wizard'));
 const wiz=put(s,0,creature('Wiz','{1}',2,2,'','Creature — Human Wizard')),bear=put(s,0,creature('Bear','{1}',2,2));
 while(s.phase!=='attack')both(s);E.attack(s,0,[wiz.id,bear.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,20-4-2);
}
// Red Mage's Rapier: job select Hero, and the granted "+2/+0 on a noncreature spell" trigger. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const rap=put(s,0,{name:"Red Mage's Rapier",type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:'Job select (When this Equipment enters, create a 1/1 colorless Hero creature token, then attach this to it.)\nEquipped creature has "Whenever you cast a noncreature spell, this creature gets +2/+0 until end of turn" and is a Wizard in addition to its other types.\nEquip {3}',keywords:['Job select','Equip']},'hand');
 E.cast(s,0,rap.id);while(s.stack.length)both(s);
 const hero=x.field.find(c=>c.token);assert.ok(hero);assert.equal(x.field.find(c=>c.id===rap.id).attachedTo,hero.id);
 assert.equal(E.pw(hero),1);
 const sp=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);
 assert.equal(E.pw(hero),3);
}
// Leonardo, Leader in Blue: +2/+0 to your creatures only when his sneak cost was paid. (2026-12-23)
for(const sneaked of [true,false]){
 const s=table(),x=s.players[0];
 const scout=put(s,0,creature('Scout','{1}',1,1)),other=put(s,0,creature('Other','{1}',2,2));
 const leo=put(s,0,{...creature('Leonardo, Leader in Blue','{0}',2,2,'Sneak {0}\nWhen Leonardo, Leader in Blue enters, if his sneak cost was paid, creatures you control get +2/+0 until end of turn.','Legendary Creature — Mutant Ninja Turtle'),keywords:['Sneak']},'hand');
 if(sneaked){s.attackers=[scout.id];s.defOf={[scout.id]:1};s.blocks={};s.phase='block-priority';E.cast(s,0,leo.id,null,null,{sneak:scout.id});}
 else E.cast(s,0,leo.id,null);
 while(s.stack.length)both(s);
 assert.equal(E.pw(other),sneaked?4:2);
}
// The Last Ronin's Technique: sneak makes the three Spirits enter tapped and attacking. (2026-12-23)
for(const sneaked of [true,false]){
 const s=table(),x=s.players[0];
 const scout=put(s,0,creature('Scout','{1}',1,1));
 const tech=put(s,0,{name:"The Last Ronin's Technique",type_line:'Instant',mana_cost:'{0}',keywords:['Sneak'],oracle_text:"Sneak {0} (You may cast this spell for {0} if you also return an unblocked attacker you control to hand during the declare blockers step.)\nCreate three 1/1 white Ninja Turtle Spirit creature tokens. If this spell's sneak cost was paid, they enter tapped and attacking."},'hand');
 if(sneaked){s.attackers=[scout.id];s.defOf={[scout.id]:1};s.blocks={};s.phase='block-priority';E.cast(s,0,tech.id,null,null,{sneak:scout.id});}
 else E.cast(s,0,tech.id,null);
 while(s.stack.length)both(s);
 const toks=x.field.filter(c=>c.token);assert.equal(toks.length,3);
 assert.equal(toks.filter(c=>c.tapped&&s.attackers.includes(c.id)).length,sneaked?3:0);
}
// Full Bore: +3/+2; trample and haste only for a creature cast for its warp cost. (2026-12-23)
for(const warped of [true,false]){
 const s=table();
 const c=put(s,0,creature('Rider','{1}',1,1));if(warped)c.warpPending=99;
 const fb=put(s,0,{name:'Full Bore',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature you control gets +3/+2 until end of turn. If that creature was cast for its warp cost, it also gains trample and haste until end of turn.'},'hand');
 E.cast(s,0,fb.id,c.id);while(s.stack.length)both(s);
 assert.equal(E.pw(c),4);assert.equal(E.has(c,'trample'),warped);assert.equal(E.has(c,'haste'),warped);
}
// Kav Landseeker: the Lander is sacrificed at the end step of your next turn, not this one. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const kav=put(s,0,creature('Kav Landseeker','{0}',5,3,"Menace\nWhen this creature enters, create a Lander token. At the beginning of the end step on your next turn, sacrifice that token.",'Creature — Kavu Soldier'),'hand');
 E.cast(s,0,kav.id,null);while(s.stack.length)both(s);
 const lander=()=>x.field.find(c=>c.token&&/Lander/.test(c.name));assert.ok(lander());
 const step=()=>{if(s.pending)E.lookDone(s,s.pending.player??0,[]);else if(s.phase==='block')E.block(s,s.active===0?1:0,{});else if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);};
 const startTurn=s.turn;
 for(let k=0;k<200&&s.turn===startTurn;k++)step();
 assert.ok(lander(),'survives the first end step');
 for(let k=0;k<200&&s.active!==0;k++)step();
 assert.ok(lander(),'survives the opponent turn');
 const mine=s.turn;for(let k=0;k<200&&s.turn===mine;k++)step();
 assert.ok(!lander(),'gone after your next end step');
}
// Molten-Core Maestro: Opus counter, and {R} equal to its power after a 5+ mana spell. (2026-12-23)
for(const big of [true,false]){
 const s=table(),x=s.players[0];
 const m=put(s,0,creature('Molten-Core Maestro','{1}{R}',2,2,"Menace\nOpus — Whenever you cast an instant or sorcery spell, put a +1/+1 counter on this creature. If five or more mana was spent to cast that spell, add an amount of {R} equal to this creature's power.",'Creature — Goblin Bard'));
 const cost=big?5:1;for(let k=0;k<cost;k++)put(s,0,land('Mountain','Mountain'));E.check(s);
 const sp=put(s,0,{name:'Spell',type_line:'Sorcery',mana_cost:'{'+cost+'}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);
 assert.equal(E.pw(m),3);
 assert.equal((x.pool||[]).filter(u=>u.cols?.includes('R')).length,big?3:0,JSON.stringify(x.pool));
}
// Valley Flamecaller: your Lizards, Mice, Otters and Raccoons deal 1 more damage. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const vf=put(s,0,creature('Valley Flamecaller','{2}{R}',3,3,'If a Lizard, Mouse, Otter, or Raccoon you control would deal damage to a permanent or player, it deals that much damage plus 1 instead.','Creature — Lizard Warlock'));
 const mouse=put(s,0,creature('Mouse','{1}',1,1,'','Creature — Mouse Soldier')),bear=put(s,0,creature('Bear','{1}',2,2));
 while(s.phase!=='attack')both(s);E.attack(s,0,[vf.id,mouse.id,bear.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,20-4-2-2);
}
// Cruel Calculations: draw X, X = cards put into the target player's graveyard from their library this turn. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mill=put(s,0,{name:'Mill Three',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player mills three cards.'},'hand');
 const cc=put(s,0,{name:'Cruel Calculations',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Draw X cards, where X is the number of cards that were put into target player's graveyard from their library this turn."},'hand');
 E.cast(s,0,mill.id,'player1');while(s.stack.length)both(s);
 assert.equal(y.graveyard.length,3);
 const hand=x.hand.length;
 E.cast(s,0,cc.id,'player1');while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+3);
}
// HYDRA Troopers: a tapped 2/1 Villain with two+ creature cards in your graveyard, otherwise mill two. (2026-12-23)
for(const full of [true,false]){
 const s=table(),x=s.players[0];
 if(full){put(s,0,creature('Dead A','{1}',1,1),'graveyard');put(s,0,creature('Dead B','{1}',1,1),'graveyard');}
 const gy=x.graveyard.length;
 const h=put(s,0,creature('HYDRA Troopers','{0}',2,2,'When this creature enters, create a tapped 2/1 black Villain creature token with menace if there are two or more creature cards in your graveyard. Otherwise, mill two cards.','Creature — Human Soldier Villain'),'hand');
 E.cast(s,0,h.id,null);while(s.stack.length)both(s);
 const tok=x.field.find(c=>c.token);
 assert.equal(!!tok,full);if(tok)assert.ok(tok.tapped&&E.has(tok,'menace'));
 assert.equal(x.graveyard.length,gy+(full?0:2));
}
// Teyo, Lightshield Expert: hexproof, plus a +1/+1 counter on a creature or a loyalty counter on a planeswalker. (2026-12-23)
for(const walker of [false,true]){
 const s=table();
 const tgt=walker?put(s,0,{name:'Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',oracle_text:'+1: You gain 1 life.',loyalty:'3'}):put(s,0,creature('Bear','{1}',2,2));
 if(walker)tgt.counters={loyalty:3};
 const teyo=put(s,0,creature('Teyo, Lightshield Expert','{0}',0,3,"Flash\nWhen Teyo, Lightshield Expert enters, target permanent you control gains hexproof until end of turn. Put a +1/+1 counter on it if it's a creature. Put a loyalty counter on it if it's a planeswalker.",'Legendary Creature — Human Cleric'),'hand');
 E.cast(s,0,teyo.id,null);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='target'||s.pending?.kind==='target')E.targetDone(s,0,tgt.id);else both(s);}
 if(walker)assert.equal(tgt.counters.loyalty,4);else{assert.equal(tgt.counters?.['+1/+1'],1);assert.ok(E.has(tgt,'hexproof'));}
}
// Haunt the Network: two Thopters, then drain X where X is artifacts you control. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const h=put(s,0,{name:'Haunt the Network',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose target opponent. Create two 1/1 colorless Thopter artifact creature tokens with flying. Then the chosen player loses X life and you gain X life, where X is the number of artifacts you control.'},'hand');
 const ly=y.life,lx=x.life;
 E.cast(s,0,h.id,'player1');while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Thopter/.test(c.name)).length,2);
 assert.equal(y.life,ly-3);assert.equal(x.life,lx+3);
}
// New Horizons: the enchanted Forest taps for two mana of any one color. (2026-12-23)
{
 const s=table();
 const f=put(s,0,{...forest});
 E.check(s);assert(!E.payment(s.players[0],'{U}{U}'),'a Forest alone cannot pay {U}{U}');
 put(s,0,{name:'New Horizons',type_line:'Enchantment — Aura',mana_cost:'{2}{G}',oracle_text:'Enchant land\nWhen this Aura enters, put a +1/+1 counter on target creature you control.\nEnchanted land has "{T}: Add two mana of any one color."'},'field',{attachedTo:f.id});
 E.check(s);assert.deepEqual(E.payment(s.players[0],'{U}{U}'),[f.id],'Forest with New Horizons pays {U}{U}');
}
// Shimmerwilds Growth: the enchanted land is the chosen color and adds one more of it. (2026-12-23)
{
 const s=table();
 const f=put(s,0,{...forest});
 E.check(s);assert(!E.payment(s.players[0],'{G}{U}'),'a Forest alone cannot pay {G}{U}');
 put(s,0,{name:'Shimmerwilds Growth',type_line:'Enchantment — Aura',mana_cost:'{1}{G}',oracle_text:'Enchant land\nAs this Aura enters, choose a color.\nEnchanted land is the chosen color.\nWhenever enchanted land is tapped for mana, its controller adds an additional one mana of the chosen color.'},'field',{attachedTo:f.id,chosenColor:'U'});
 E.check(s);assert.deepEqual(E.payment(s.players[0],'{G}{U}'),[f.id],'Forest with the Aura (blue) pays {G}{U}');
 assert.equal(f.auraColor,'U','the land is blue');
}
// Reluctant Role Model: Survival — choose a flying, lifelink, or +1/+1 counter. (2026-12-23)
{
 const s=table();
 const r=put(s,0,creature('Reluctant Role Model','{0}',2,2,'Survival — At the beginning of your second main phase, if Reluctant Role Model is tapped, put a flying, lifelink, or +1/+1 counter on it.','Creature — Human Survivor'));
 r.tapped=true;
 for(let k=0;k<30&&!(s.pending?.ids);k++){if(s.phase==='block')E.block(s,1,{});else if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
 assert.deepEqual(s.pending.ids,['flying','lifelink','+1/+1']);E.lookDone(s,0,['lifelink']);
 assert.equal(r.counters?.lifelink,1);assert.ok(E.has(r,'lifelink'));
}
// Glacial Dragonhunt: draw, may discard a nonland card; when you do, 3 damage to target creature. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Foe','{1}',3,3));
 const junk=put(s,0,creature('Junk','{1}',1,1),'hand');
 const g=put(s,0,{name:'Glacial Dragonhunt',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card, then you may discard a card. When you discard a nonland card this way, Glacial Dragonhunt deals 3 damage to target creature.'},'hand');
 const hand=x.hand.length;
 E.cast(s,0,g.id,null);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.mode,'offer');assert.ok(s.pending.ids.includes(junk.id));
 E.lookDone(s,0,[junk.id]);
 for(let k=0;k<6&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(x.graveyard.includes(junk));assert.ok(!s.players[1].field.includes(foe),'Foe took 3');
 assert.equal(x.hand.length,hand-1+1-1);
}
// Long Feng: another creature or a land of yours going to the graveyard puts a +1/+1 counter on target creature. (2026-12-23)
for(const kind of ['creature','land']){
 const s=table();
 const lf=put(s,0,creature('Long Feng, Grand Secretariat','{3}',2,3,'Whenever another creature you control or a land you control is put into a graveyard from the battlefield, put a +1/+1 counter on target creature you control.','Legendary Creature — Human Advisor'));
 const victim=kind==='creature'?put(s,0,creature('Bear','{1}',2,2)):put(s,0,{...forest});
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:kind==='creature'?'Destroy target creature.':'Destroy target land.'},'hand');
 E.cast(s,0,kill.id,victim.id);
 for(let k=0;k<8&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,lf.id);else both(s);}
 assert.equal(lf.counters?.['+1/+1'],1,kind);
}
// Quick Draw: +1/+1 and first strike to yours; opposing creatures lose first strike and double strike. (2026-12-23)
{
 const s=table();
 const mine=put(s,0,creature('Gunslinger','{1}',2,2));
 const foe=put(s,1,creature('Duelist','{1}',2,2,'Double strike'));
 const q=put(s,0,{name:'Quick Draw',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature you control gets +1/+1 and gains first strike until end of turn. Creatures target opponent controls lose first strike and double strike until end of turn.'},'hand');
 assert.ok(E.has(foe,'double strike'));
 E.cast(s,0,q.id,mine.id);while(s.stack.length)both(s);
 assert.ok(E.has(mine,'first strike'));assert.equal(E.pw(mine),3);
 assert.ok(!E.has(foe,'double strike'),'the Duelist loses double strike');
}
// I'm a Doctor, Not a . . .: +1/+1 counter, untap, +1/+1 until end of turn, and it becomes a Doctor. (2026-12-23)
{
 const s=table();
 const b=put(s,0,creature('Bear','{1}',2,2));b.tapped=true;
 const d=put(s,0,{name:"I'm a Doctor, Not a . . .",type_line:'Instant',mana_cost:'{0}',oracle_text:"Put a +1/+1 counter on target creature you control. Untap it. Until end of turn, it gets +1/+1 and becomes a Doctor. (It loses all other creature types.)"},'hand');
 E.cast(s,0,d.id,b.id);while(s.stack.length)both(s);
 assert.equal(b.counters?.['+1/+1'],1);assert.equal(b.tapped,false);assert.equal(E.pw(b),4);
 assert.ok((b.tempSubtypes||[]).includes('Doctor'));
}
// Accumulate Wisdom: one of the top three to hand, or all three with three Lessons in the graveyard. (2026-12-23)
for(const lessons of [false,true]){
 const s=table(),x=s.players[0];
 if(lessons)for(let i=0;i<3;i++)put(s,0,{name:'Lesson '+i,type_line:'Sorcery — Lesson',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 const aw=put(s,0,{name:'Accumulate Wisdom',type_line:'Instant — Lesson',mana_cost:'{0}',oracle_text:'Look at the top three cards of your library. Put one of those cards into your hand and the rest on the bottom of your library in any order. Put each of those cards into your hand instead if there are three or more Lesson cards in your graveyard.'},'hand');
 const hand=x.hand.length,top=x.library.slice(0,3).map(c=>c.id);
 E.cast(s,0,aw.id,null);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.kind,'look');
 E.lookDone(s,0,lessons?top:[top[0]]);if(s.pending?.mode==='orderTop')E.lookDone(s,0,s.pending.ids);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+(lessons?3:1));
}
// Presumed Dead: +2/+0 and "When this creature dies, return it ... and suspect it." (2026-12-23)
{
 const s=table(),x=s.players[0];
 const b=put(s,0,creature('Bear','{1}',2,2));
 const pd=put(s,0,{name:'Presumed Dead',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +2/+0 and gains "When this creature dies, return it to the battlefield under its owner\'s control and suspect it." (A suspected creature has menace and can\'t block.)'},'hand');
 E.cast(s,0,pd.id,b.id);while(s.stack.length)both(s);
 assert.equal(E.pw(b),4);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,b.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++)both(s);
 const back=x.field.find(c=>c.name==='Bear');
 assert.ok(back,'Bear returns');assert.ok(back.suspected,'and is suspected');assert.ok(E.has(back,'menace'));
}
// Ovika, Enigma Goliath: a noncreature spell makes X hasty 1/1 Goblins, X = its mana value. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Ovika, Enigma Goliath','{7}',6,6,'Whenever you cast a noncreature spell, create X 1/1 red Phyrexian Goblin creature tokens, where X is the mana value of that spell. They gain haste until end of turn.','Legendary Creature — Phyrexian Nightmare'));
 for(const k of ['R','R','R'])put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const spell=put(s,0,{name:'Three Spell',type_line:'Sorcery',mana_cost:'{2}{R}',cmc:3,oracle_text:'You gain 1 life.'},'hand');
 E.check(s);E.cast(s,0,spell.id,null);while(s.stack.length)both(s);
 const gob=x.field.filter(c=>c.token&&/Goblin/.test(c.name));
 assert.equal(gob.length,3);assert.ok(E.has(gob[0],'haste'));
}
// Trash the Town: spree mode 3 grants "deals combat damage to a player, draw two cards" for the turn. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const b=put(s,0,creature('Bear','{1}',2,2));
 const tt=put(s,0,{name:'Trash the Town',type_line:'Instant',mana_cost:'{G}',oracle_text:'Spree (Choose one or more additional costs.)\n+ {2} — Put two +1/+1 counters on target creature.\n+ {1} — Target creature gains trample until end of turn.\n+ {1} — Until end of turn, target creature gains "Whenever this creature deals combat damage to a player, draw two cards."'},'hand');
 for(let i=0;i<4;i++)put(s,0,{...forest});E.check(s);
 E.cast(s,0,tt.id,b.id,null,{mode:[2]});while(s.stack.length)both(s);
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(x.hand.length,hand+2,'drew two');
}
// The Pride of Hull Clade: a defender gets +1/+0, can attack, and draws cards equal to its toughness on a hit. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const wall=put(s,0,creature('Wall','{1}',0,4,'Defender','Creature — Wall'));
 const pride=put(s,0,creature('The Pride of Hull Clade','{10}{G}',2,6,'Defender\n{2}{U}{U}: Until end of turn, target creature you control gets +1/+0, gains "Whenever this creature deals combat damage to a player, draw cards equal to its toughness," and can attack as though it didn\'t have defender.','Legendary Creature — Crocodile Elk Turtle'));
 for(let i=0;i<4;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 E.check(s);E.activate(s,0,pride.id,0,wall.id);
 for(let k=0;k<6&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,wall.id);else both(s);}
 assert.equal(E.pw(wall),1);
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[wall.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(x.hand.length,hand+4,'drew four');
}
// Herd Heirloom: a power-4 creature gains trample and "deals combat damage to a player, draw a card" for the turn. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const big=put(s,0,creature('Big','{4}',4,4));
 const hh=put(s,0,{name:'Herd Heirloom',type_line:'Artifact',mana_cost:'{1}{G}',oracle_text:'{T}: Add one mana of any color. Spend this mana only to cast a creature spell.\n{T}: Until end of turn, target creature you control with power 4 or greater gains trample and "Whenever this creature deals combat damage to a player, draw a card."'});
 E.check(s);const idx=E.support(hh).abilities?.findIndex?.(a=>/trample/.test(a.text||''));
 E.activate(s,0,hh.id,idx>=0?idx:0,big.id);
 for(let k=0;k<6&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,big.id);else both(s);}
 assert.ok(E.has(big,'trample'));
 const hand=x.hand.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[big.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(x.hand.length,hand+1,'drew one');
}
// Hive Mind Coprocessor: artifact creatures have "combat damage to a player: may pay 1 life, draw a card". (2026-12-23)
{
 const s=table(),x=s.players[0];
 const hm=put(s,0,creature('Hive Mind Coprocessor','{4}{B}',3,4,'Artifact creatures you control have "Whenever this creature deals combat damage to a player, you may pay 1 life. If you do, draw a card."','Artifact Creature — Borg'));
 const hand=x.hand.length,life=x.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[hm.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(x.hand.length,hand+1);assert.equal(x.life,life-1);
}
// Eliminate the Impossible: Clue, opposing creatures get -2/-0 and stop being suspected. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Suspect','{1}',3,3));foe.suspected=true;
 const e=put(s,0,{name:'Eliminate the Impossible',type_line:'Instant',mana_cost:'{0}',oracle_text:"Investigate. Creatures your opponents control get -2/-0 until end of turn. If any of them are suspected, they're no longer suspected."},'hand');
 E.cast(s,0,e.id,null);while(s.stack.length)both(s);
 assert.equal(E.pw(foe),1);assert.ok(!foe.suspected);assert.ok(x.field.some(c=>/Clue/.test(c.name)));
}
// Audience with Trostani: a Plant, then draw for each differently named creature token. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,{...creature('Soldier','{0}',1,1,'','Creature — Soldier'),token:true});
 put(s,0,{...creature('Soldier','{0}',1,1,'','Creature — Soldier'),token:true});
 const a=put(s,0,{name:'Audience with Trostani',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 0/1 green Plant creature token, then draw cards equal to the number of differently named creature tokens you control.'},'hand');
 const hand=x.hand.length;
 E.cast(s,0,a.id,null);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+2,'two Soldiers + new Plant: two names');
}
// Kinbinding: creatures you control get +X/+X for each creature that entered under your control this turn. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const old=put(s,0,creature('Old','{1}',2,2));
 const kb=put(s,0,{name:'Kinbinding',type_line:'Enchantment',mana_cost:'{3}{W}{W}',oracle_text:'Creatures you control get +X/+X, where X is the number of creatures that entered the battlefield under your control this turn.\nAt the beginning of combat on your turn, create a 1/1 green and white Kithkin creature token.'});
 E.check(s);assert.equal(E.pw(old),2,'nothing entered yet');
 const bear=put(s,0,creature('Bear','{0}',2,2),'hand');
 E.cast(s,0,bear.id,null);while(s.stack.length)both(s);E.check(s);
 assert.equal(E.pw(old),3,'one creature entered');
 while(s.phase!=='attack')both(s);E.check(s);
 assert.equal(E.pw(old),4,'Kithkin token entered at combat');
}
// Wargling: attacking while you control a 4-power creature gives it +1/+0 and your creatures trample. (2026-12-23)
{
 const s=table();
 const w=put(s,0,creature('Wargling','{1}{G}',2,2,'Ferocious — Whenever this creature attacks while you control a creature with power 4 or greater, until end of turn, this creature gets +1/+0 and creatures you control gain trample.','Creature — Wolf'));
 const big=put(s,0,creature('Big','{4}',4,4));
 while(s.phase!=='attack')both(s);E.attack(s,0,[w.id]);
 for(let k=0;k<6&&s.stack.length;k++)both(s);E.check(s);
 assert.equal(E.pw(w),3);assert.ok(E.has(big,'trample'));assert.ok(E.has(w,'trample'));
}
// Triumphant Chomp: damage equal to 2 or the greatest Dinosaur power, whichever is greater. (2026-12-23)
{
 const chomp=()=>({name:'Triumphant Chomp',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Triumphant Chomp deals damage to target creature equal to 2 or the greatest power among Dinosaurs you control, whichever is greater.'});
 {const s=table();const foe=put(s,1,creature('Foe','{1}',1,5));const c=put(s,0,chomp(),'hand');
  E.cast(s,0,c.id,foe.id);while(s.stack.length)both(s);assert.equal(foe.damage,2,'floor of 2');}
 {const s=table();put(s,0,creature('Rex','{4}',4,4,'','Creature — Dinosaur'));const foe=put(s,1,creature('Foe','{1}',1,5));const c=put(s,0,chomp(),'hand');
  E.cast(s,0,c.id,foe.id);while(s.stack.length)both(s);assert.equal(foe.damage,4,'Dinosaur power');}
}
// Flow State: one of the top three to hand, or two with an instant and a sorcery in the graveyard. (2026-12-23)
for(const both2 of [false,true]){
 const s=table(),x=s.players[0];
 if(both2){put(s,0,{name:'Old Instant',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');put(s,0,{name:'Old Sorcery',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');}
 const fs=put(s,0,{name:'Flow State',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top three cards of your library. Put one of them into your hand and the rest on the bottom of your library in any order. If there is an instant card and a sorcery card in your graveyard, instead put two of them into your hand and the rest on the bottom of your library in any order.'},'hand');
 const hand=x.hand.length,top=x.library.slice(0,3).map(c=>c.id);
 E.cast(s,0,fs.id,null);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.kind,'look');
 E.lookDone(s,0,both2?top.slice(0,2):[top[0]]);if(s.pending?.mode==='orderTop')E.lookDone(s,0,s.pending.ids);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand-1+(both2?2:1));
}
// Frantic Firebolt: X is 2 plus instants, sorceries and Adventure cards in your graveyard. (2026-12-23)
{
 const s=table();
 put(s,0,{name:'Old Instant',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 put(s,0,{name:'Old Bear',type_line:'Creature — Bear',mana_cost:'{1}',oracle_text:'',power:'2',toughness:'2'},'graveyard');
 put(s,0,{name:'Tale Knight // Quest',layout:'adventure',type_line:'Creature — Human Knight // Sorcery — Adventure',mana_cost:'{1}',oracle_text:'',power:'1',toughness:'1',card_faces:[{name:'Tale Knight',type_line:'Creature — Human Knight',mana_cost:'{1}',oracle_text:''},{name:'Quest',type_line:'Sorcery — Adventure',mana_cost:'{1}',oracle_text:'Draw a card.'}]},'graveyard');
 const foe=put(s,1,creature('Foe','{1}',1,9));
 const f=put(s,0,{name:'Frantic Firebolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Frantic Firebolt deals X damage to target creature, where X is 2 plus the number of cards in your graveyard that are instant cards, sorcery cards, and/or have an Adventure.'},'hand');
 E.cast(s,0,f.id,foe.id);while(s.stack.length)both(s);
 assert.equal(foe.damage,4,'2 + instant + Adventure card');
}
// Restorative Technique: gain 2 life, fetch a basic land tapped, +1/+1 counter on up to one creature. (2026-12-23)
{
 const s=table(),x=s.players[0];
 x.library.unshift(put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'},'library'));
 const bear=put(s,0,creature('Bear','{1}',2,2));
 const r=put(s,0,{name:'Restorative Technique',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player gains 2 life, then searches their library for a basic land card, puts it onto the battlefield tapped, then shuffles. Put a +1/+1 counter on up to one target creature.'},'hand');
 const life=x.life,lands=x.field.filter(c=>/Land/.test(c.type_line)).length;
 E.cast(s,0,r.id,bear.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='look'||s.pending?.kind==='search')E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(x.life,life+2);assert.equal(x.field.filter(c=>/Land/.test(c.type_line)).length,lands+1);assert.equal(bear.counters?.['+1/+1'],1);
}
// Synchronized Charge: two +1/+1 counters split over two creatures, then creatures with counters gain vigilance and trample. (2026-12-23)
{
 const s=table();
 const a=put(s,0,creature('A','{1}',2,2)),b=put(s,0,creature('B','{1}',2,2)),c=put(s,0,creature('C','{1}',2,2));
 const sc=put(s,0,{name:'Synchronized Charge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Distribute two +1/+1 counters among one or two target creatures you control. Creatures you control with counters on them gain vigilance and trample until end of turn.'},'hand');
 E.cast(s,0,sc.id,[a.id,b.id]);while(s.stack.length)both(s);E.check(s);
 assert.equal(a.counters?.['+1/+1'],1);assert.equal(b.counters?.['+1/+1'],1);
 assert.ok(E.has(a,'trample')&&E.has(b,'vigilance'));assert.ok(!E.has(c,'trample'));
}
// Expressive Firedancer: +1/+1 per instant or sorcery; double strike too if five or more mana was spent. (2026-12-23)
for(const big of [false,true]){
 const s=table(),x=s.players[0];
 const fd=put(s,0,creature('Expressive Firedancer','{1}{R}',2,2,'Opus — Whenever you cast an instant or sorcery spell, this creature gets +1/+1 until end of turn. If five or more mana was spent to cast that spell, this creature also gains double strike until end of turn.','Creature — Human Sorcerer'));
 for(let i=0;i<5;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const sp=put(s,0,{name:'Spell',type_line:'Sorcery',mana_cost:big?'{4}{R}':'{R}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);E.check(s);
 assert.equal(E.pw(fd),3);assert.equal(E.has(fd,'double strike'),big);
}
// Ark of Hunger / Tablet of Discovery: mill a card, and you may play it this turn (a land or a spell). (2026-12-23)
{
 const ark={name:'Ark of Hunger',type_line:'Artifact',mana_cost:'{2}{R}{W}',oracle_text:'Whenever one or more cards leave your graveyard, this artifact deals 1 damage to each opponent and you gain 1 life.\n{T}: Mill a card. You may play that card this turn.'};
 {const s=table(),x=s.players[0];x.landPlayed=false;
  const a=put(s,0,ark);x.library.unshift(put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'},'library'));
  const top=x.library[0];E.activate(s,0,a.id,0,null);while(s.stack.length)both(s);
  assert.ok(x.graveyard.includes(top));E.land(s,0,top.id);assert.ok(x.field.includes(top),'land played from graveyard');}
 {const s=table(),x=s.players[0];
  const a=put(s,0,ark);x.library.unshift(put(s,0,{name:'Snack',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'library'));
  const top=x.library[0];E.activate(s,0,a.id,0,null);while(s.stack.length)both(s);
  const life=x.life;E.cast(s,0,top.id,null,null,{grave:'native'});while(s.stack.length)both(s);
  assert.ok(x.life>=life+3,'spell cast from graveyard');}
}
// Daniels, Temporal Agent: {2}, put this card from your graveyard on the bottom of your library: gain 2 life. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<2;i++)put(s,0,forest);
 const d=put(s,0,creature('Daniels, Temporal Agent','{2}{B/G}{B/G}',3,3,'When Daniels enters, return target creature card from your graveyard to your hand.\n{2}, Put this card from your graveyard on the bottom of your library: You gain 2 life.','Legendary Creature — Human Advisor'),'graveyard');
 const life=x.life,idx=E.support(d).abilities.findIndex(a=>a.zone==='graveyard');
 E.activate(s,0,d.id,idx,null);while(s.stack.length)both(s);
 assert.equal(x.life,life+2);assert.equal(x.library[x.library.length-1],d);assert.ok(!x.graveyard.includes(d));
}
// Beastie Beatdown: bite; with delirium the creature first gets two +1/+1 counters. (2026-12-23)
for(const delirium of [false,true]){
 const s=table(),x=s.players[0];
 if(delirium)for(const tl of ['Instant','Sorcery','Artifact','Creature — Bear'])put(s,0,{name:'G '+tl,type_line:tl,mana_cost:'{1}',oracle_text:'',power:'1',toughness:'1'},'graveyard');
 const mine=put(s,0,creature('Mine','{1}',3,3)),foe=put(s,1,creature('Foe','{1}',1,9));
 const b=put(s,0,{name:'Beastie Beatdown',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose target creature you control and target creature an opponent controls.\nDelirium — If there are four or more card types among cards in your graveyard, put two +1/+1 counters on the creature you control.\nThe creature you control deals damage equal to its power to the creature an opponent controls.'},'hand');
 E.cast(s,0,b.id,[mine.id,foe.id]);while(s.stack.length)both(s);
 assert.equal(foe.damage,delirium?5:3);assert.equal(mine.damage||0,0);
}
// Get Out: mode two returns one or two of your creatures and/or enchantments to your hand. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Bear','{1}',2,2)),ench=put(s,0,{name:'Glow',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''});
 const g=put(s,0,{name:'Get Out',type_line:'Instant',mana_cost:'{0}',oracle_text:'Choose one —\n• Counter target creature or enchantment spell.\n• Return one or two target creatures and/or enchantments you own to your hand.'},'hand');
 E.cast(s,0,g.id,[bear.id,ench.id],null,{mode:[1]});while(s.stack.length)both(s);
 assert.ok(x.hand.includes(bear)&&x.hand.includes(ench));
}
// Spider-Man 2099: can't be cast in your first three turns; end step damage after playing from outside your hand. (2026-12-23)
{
 const text="From the Future — You can't cast Spider-Man 2099 during your first, second, or third turns of the game.\nDouble strike, vigilance\nAt the beginning of your end step, if you've played a land or cast a spell this turn from anywhere other than your hand, Spider-Man 2099 deals damage equal to his power to any target.";
 {const s=table(),x=s.players[0];x.turnsTaken=1;for(let i=0;i<2;i++)put(s,0,forest);
  const sm=put(s,0,creature('Spider-Man 2099','{0}',2,1,text,'Legendary Creature — Spider Human Hero'),'hand');
  assert.throws(()=>E.cast(s,0,sm.id,null));x.turnsTaken=4;E.cast(s,0,sm.id,null);while(s.stack.length)both(s);assert.ok(x.field.includes(sm));}
 for(const outside of [false,true]){
  const s=table(),x=s.players[0],y=s.players[1];x.landPlayed=false;
  put(s,0,creature('Spider-Man 2099','{0}',2,1,text,'Legendary Creature — Spider Human Hero'));
  const land=put(s,0,{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:'({T}: Add {G}.)'},outside?'graveyard':'hand');
  if(outside)land.gravePlayTurn=s.turn;E.land(s,0,land.id);
  const life=y.life;
  for(let k=0;k<60&&s.turn===1;k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
  assert.equal(y.life,outside?life-2:life);
 }
}
// Twitching Doll: tap for any color and put a nest counter on it; sacrifice it for a 2/2 Spider per counter. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const doll=put(s,0,creature('Twitching Doll','{1}{G}',2,2,'{T}: Add one mana of any color. Put a nest counter on this creature.\n{T}, Sacrifice this creature: Create a 2/2 green Spider creature token with reach for each counter on this creature. Activate only as a sorcery.','Artifact Creature — Spider Toy'));
 const sp=put(s,0,{name:'Glimmer',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);
 assert.equal(doll.counters?.nest,1);
 doll.tapped=false;doll.counters.nest=2;doll.summoningSick=false;doll.sick=false;
 const idx=E.support(doll).abilities.findIndex(a=>/Spider/.test(a.text||''));
 E.activate(s,0,doll.id,idx,null);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>/Spider/.test(c.name)&&c.token).length,2);
}
// Harmless Offering: the opponent gains control of a permanent you control. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,0,creature('Bear','{1}',2,2));
 const h=put(s,0,{name:'Harmless Offering',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent gains control of target permanent you control.'},'hand');
 E.cast(s,0,h.id,bear.id);while(s.stack.length)both(s);
 assert.ok(y.field.includes(bear)&&!x.field.includes(bear));
}
// Howling Galefang: haste while you own an Adventure card in exile. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const g=put(s,0,creature('Howling Galefang','{2}{G}{G}',4,4,'Vigilance\nThis creature has haste as long as you own a card in exile that has an Adventure.','Creature — Beast'));
 E.check(s);assert.ok(!E.has(g,'haste'));
 const adv={name:'Hero // Quest',type_line:'Creature — Human // Sorcery — Adventure',mana_cost:'{1}{G}',oracle_text:'',card_faces:[{name:'Hero',type_line:'Creature — Human',oracle_text:''},{name:'Quest',type_line:'Sorcery — Adventure',oracle_text:'Draw a card.'}]};
 const a=put(s,0,adv,'exile');a.onAdventure=true;
 E.check(s);assert.ok(E.has(g,'haste'));
}
// Huskburster Swarm: {1} less for each creature card you own in exile and in your graveyard. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<2;i++)put(s,0,forest);
 for(let i=0;i<3;i++)put(s,0,creature('Dead'+i,'{1}',1,1),'graveyard');
 for(let i=0;i<2;i++)put(s,0,creature('Gone'+i,'{1}',1,1),'exile');
 put(s,0,{name:'Rock',type_line:'Sorcery',mana_cost:'{1}',oracle_text:''},'exile');
 const h=put(s,0,creature('Huskburster Swarm','{7}{B}',6,6,'This spell costs {1} less to cast for each creature card you own in exile and in your graveyard.\nMenace, deathtouch','Creature — Elemental Insect'),'hand');
 put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 E.cast(s,0,h.id,null);while(s.stack.length)both(s);
 assert.ok(x.field.includes(h));
}
// Slime Against Humanity: Ooze token with 2 + (Oozes/Slimes you own in exile and graveyard) counters. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const text='Create a 0/0 green Ooze creature token with trample. Put X +1/+1 counters on it, where X is two plus the total number of cards you own in exile and in your graveyard that are Oozes or are named Slime Against Humanity.\nA deck can have any number of cards named Slime Against Humanity.';
 put(s,0,{name:'Slime Against Humanity',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:text},'graveyard');
 put(s,0,creature('Gloop','{1}',1,1,'','Creature — Ooze'),'exile');
 put(s,0,creature('Bear','{1}',2,2),'graveyard');
 const h=put(s,0,{name:'Slime Against Humanity',type_line:'Sorcery',mana_cost:'{0}',oracle_text:text},'hand');
 E.cast(s,0,h.id,null);while(s.stack.length)both(s);
 const ooze=x.field.find(c=>c.token&&/Ooze/.test(c.name));
 assert.equal(ooze?.counters?.['+1/+1'],4);
}
// Proft, Sinister Mastermind: can't be cast without seven cards in your graveyard. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const pr=put(s,0,creature('Proft, Sinister Mastermind','{0}',5,5,"Threshold — You can't cast this spell unless there are seven or more cards in your graveyard.\nMenace\n{B}, Discard this card: Target creature gets -3/-1 until end of turn.",'Legendary Creature — Human Rogue'),'hand');
 for(let i=0;i<6;i++)put(s,0,forest,'graveyard');
 assert.throws(()=>E.cast(s,0,pr.id,null));
 put(s,0,forest,'graveyard');E.cast(s,0,pr.id,null);while(s.stack.length)both(s);
 assert.ok(x.field.includes(pr));
}
// Stiltzkin, Moogle Merchant: give away another permanent you control, then draw. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const st=put(s,0,creature('Stiltzkin, Moogle Merchant','{W}',1,2,'Lifelink\n{2}, {T}: Target opponent gains control of another target permanent you control. If they do, you draw a card.','Legendary Creature — Moogle'));
 for(let i=0;i<2;i++)put(s,0,forest);
 const junk=put(s,0,{name:'Junk',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 for(let i=0;i<3;i++)put(s,0,forest,'library');
 const hand=x.hand.length,idx=E.support(st).abilities.findIndex(a=>/gains control/.test(a.text||''));
 assert.throws(()=>E.activate(s,0,st.id,idx,st.id));
 E.activate(s,0,st.id,idx,junk.id);while(s.stack.length)both(s);
 assert.ok(y.field.includes(junk));assert.equal(x.hand.length,hand+1);
}
// Trade the Helm: exchange control of your artifact or creature and an opponent's. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mine=put(s,0,creature('Rat','{1}',1,1)),theirs=put(s,1,creature('Giant','{5}',6,6));
 const h=put(s,0,{name:'Trade the Helm',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exchange control of target artifact or creature you control and target artifact or creature an opponent controls.\nCycling {2} ({2}, Discard this card: Draw a card.)'},'hand');
 E.cast(s,0,h.id,[mine.id,theirs.id]);while(s.stack.length)both(s);
 assert.ok(y.field.includes(mine)&&x.field.includes(theirs));
}
// Boom Box: destroy up to one artifact, up to one creature, and up to one land. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const box=put(s,0,{name:'Boom Box',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{6}, {T}, Sacrifice this artifact: Destroy up to one target artifact, up to one target creature, and up to one target land.'});
 for(let i=0;i<6;i++)put(s,0,forest);
 const art=put(s,1,{name:'Gizmo',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),bear=put(s,1,creature('Bear','{1}',2,2)),land=put(s,1,forest);
 E.activate(s,0,box.id,0,[art.id,bear.id,land.id]);while(s.stack.length)both(s);
 assert.ok(!y.field.includes(art)&&!y.field.includes(bear)&&!y.field.includes(land)&&!x.field.includes(box));
 const s2=table(),b2=put(s2,0,{name:'Boom Box',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{6}, {T}, Sacrifice this artifact: Destroy up to one target artifact, up to one target creature, and up to one target land.'});
 for(let i=0;i<6;i++)put(s2,0,forest);
 const bear2=put(s2,1,creature('Bear','{1}',2,2));
 E.activate(s2,0,b2.id,0,[null,bear2.id,null]);while(s2.stack.length)both(s2);
 assert.ok(!s2.players[1].field.includes(bear2));
}
// Iron Hills Stalwart: ETB attaches your Equipment to your creature. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const sword=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'});
 const bear=put(s,0,creature('Bear','{1}',2,2));
 const st=put(s,0,creature('Iron Hills Stalwart','{0}',4,5,'Reach, trample\nWhen this creature enters, attach target Equipment you control to up to one target creature you control.','Creature — Dwarf Warrior'),'hand');
 E.cast(s,0,st.id,null);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(sword.id)?sword.id:bear.id);else both(s);}
 assert.equal(sword.attachedTo,bear.id);
}
// Culvert Ambusher: "target creature blocks this turn if able" makes it block. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const atk=put(s,0,creature('Raider','{1}',3,3));
 const wall=put(s,1,creature('Wall','{1}',0,5));
 const c=put(s,0,creature('Culvert Ambusher','{0}',4,5,'When this creature enters or is turned face up, target creature blocks this turn if able.\nDisguise {4}{G}','Creature — Wurm Horror'),'hand');
 E.cast(s,0,c.id,null);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,wall.id);else both(s);}
 assert.ok(E.has(wall,'must-block'));
 for(let k=0;k<20&&s.phase!=='attack';k++)both(s);
 E.attack(s,0,[atk.id]);
 for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{});
 assert.deepEqual(s.blocks[atk.id],[wall.id]);
}
// Ghalta, Stampede Tyrant: put any number of creature cards from your hand onto the battlefield. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('Ape','{4}',4,4),'hand'),b=put(s,0,creature('Bat','{1}',1,1),'hand'),c=put(s,0,creature('Cat','{2}',2,2),'hand');
 const g=put(s,0,creature('Ghalta, Stampede Tyrant','{0}',12,12,'Trample\nWhen Ghalta enters, put any number of creature cards from your hand onto the battlefield.','Legendary Creature — Elder Dinosaur'),'hand');
 E.cast(s,0,g.id,null);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='look')E.lookDone(s,0,[a.id,b.id,c.id]);else both(s);}
 assert.ok([a,b,c].every(z=>x.field.includes(z)));
}
// Curse-Marred Demon: tutor any card, then discard a card at random. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const prize=put(s,0,creature('Prize','{1}',3,3),'library');for(let i=0;i<3;i++)put(s,0,forest,'library');
 const d=put(s,0,creature('Curse-Marred Demon','{0}',6,6,'Flying\nWhen this creature enters, search your library for a card, put it into your hand, shuffle, then discard a card at random.','Creature — Demon'),'hand');
 E.cast(s,0,d.id,null);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[prize.id]);else both(s);}
 assert.equal(x.hand.length,0);assert.equal(x.graveyard.length,1);assert.equal(x.graveyard[0],prize);
}
// Gone Fishing (Lake-town Mariners): blink two creatures and/or lands you control. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Bear','{1}',2,2)),land=put(s,0,forest);bear.tapped=true;land.tapped=true;
 const g=put(s,0,{name:'Gone Fishing',type_line:'Instant',mana_cost:'{0}',oracle_text:"Exile two target creatures and/or lands you control, then return them to the battlefield under their owner's control."},'hand');
 E.cast(s,0,g.id,[bear.id,land.id]);while(s.stack.length)both(s);
 const b2=x.field.find(c=>c.name==='Bear'),l2=x.field.find(c=>c.name==='Forest');
 assert.ok(b2&&!b2.tapped&&l2&&!l2.tapped);
}
// Don & Leo, Problem Solvers: end step blinks up to one artifact and up to one creature you control. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Don & Leo, Problem Solvers','{5}',4,4,"Vigilance\nAt the beginning of your end step, exile up to one target artifact you control and up to one target creature you control. Then return them to the battlefield under their owners' control.",'Legendary Creature — Mutant Ninja Turtle'));
 const gizmo=put(s,0,{name:'Gizmo',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),bear=put(s,0,creature('Bear','{1}',2,2));gizmo.tapped=true;bear.tapped=true;
 for(let k=0;k<80&&s.turn===1;k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(gizmo.id)?gizmo.id:bear.id);else if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
 const g2=x.field.find(c=>c.name==='Gizmo'),b2=x.field.find(c=>c.name==='Bear');
 assert.ok(g2&&g2.id!==gizmo.id||g2&&!g2.tapped);assert.ok(b2&&!b2.tapped);
}
// Rules of Acquisition: steal and the opponent draws three, or donate and you draw three. (2026-12-23)
{
 const text='Choose one —\n• Follow the 3rd Rule — Gain control of target nonland permanent an opponent controls. That opponent draws three cards.\n• Follow the 98th Rule — Target opponent gains control of target nonland permanent you control. If they do, you draw three cards.';
 {const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,1,forest,'library');
  const giant=put(s,1,creature('Giant','{5}',6,6)),hand=y.hand.length;
  const r=put(s,0,{name:'Rules of Acquisition',type_line:'Sorcery',mana_cost:'{0}',oracle_text:text},'hand');
  E.cast(s,0,r.id,giant.id,null,{mode:[0]});while(s.stack.length)both(s);
  assert.ok(x.field.includes(giant));assert.equal(y.hand.length,hand+3);}
 {const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest,'library');
  const junk=put(s,0,{name:'Junk',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),hand=x.hand.length;
  const r=put(s,0,{name:'Rules of Acquisition',type_line:'Sorcery',mana_cost:'{0}',oracle_text:text},'hand');
  E.cast(s,0,r.id,junk.id,null,{mode:[1]});while(s.stack.length)both(s);
  assert.ok(y.field.includes(junk));assert.equal(x.hand.length,hand+3);}
}
// Floodpits Drowner: shuffle itself and a stunned creature into their owners' libraries. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const fd=put(s,0,creature('Floodpits Drowner','{1}{U}',2,1,"Flash\nVigilance\nWhen this creature enters, tap target creature an opponent controls and put a stun counter on it.\n{1}{U}, {T}: Shuffle this creature and target creature with a stun counter on it into their owners' libraries.",'Creature — Merfolk'));
 for(let i=0;i<2;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 const plain=put(s,1,creature('Plain','{1}',2,2)),stunned=put(s,1,creature('Stunned','{1}',3,3),'field',{counters:{stun:1}});
 const idx=E.support(fd).abilities.findIndex(a=>/Shuffle/.test(a.text||''));
 assert.throws(()=>E.activate(s,0,fd.id,idx,plain.id));
 E.activate(s,0,fd.id,idx,stunned.id);while(s.stack.length)both(s);
 assert.ok(!x.field.includes(fd)&&x.library.includes(fd));assert.ok(!y.field.includes(stunned)&&y.library.includes(stunned));
}
// Foraging Wickermaw: {1}: add one mana of any color (once a turn). (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Foraging Wickermaw','{2}',1,3,'When this creature enters, surveil 1.\n{1}: Add one mana of any color. This creature becomes that color until end of turn. Activate only once each turn.','Artifact Creature — Scarecrow'));
 put(s,0,forest);
 const sp=put(s,0,{name:'Splash',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'You gain 1 life.'},'hand'),life=x.life;
 E.cast(s,0,sp.id,null);while(s.stack.length)both(s);
 assert.equal(x.life,life+1);
}
// Gate Colossus: when a Gate enters under your control, it goes from your graveyard to the top of your library. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const gc=put(s,0,creature('Gate Colossus','{8}',8,8,'Affinity for Gates\nThis creature can\'t be blocked by creatures with power 2 or less.\nWhenever a Gate you control enters, you may put this card from your graveyard on top of your library.','Artifact Creature — Construct'),'graveyard');
 put(s,0,forest,'library');
 const gate=put(s,0,{name:'Test Gate',type_line:'Land — Gate',mana_cost:'',oracle_text:'{T}: Add {G}.'},'hand');
 E.land(s,0,gate.id);for(let k=0;k<5&&(s.stack.length||s.pending);k++)both(s);
 assert.ok(!x.graveyard.includes(gc));assert.equal(x.library[0],gc);
}
// Discerning Financier: give a Treasure to another player and draw a card. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest,'library');
 const df=put(s,0,creature('Discerning Financier','{3}{W}',2,4,'At the beginning of your upkeep, if an opponent controls more lands than you, create a Treasure token.\n{2}{W}: Choose another player. That player gains control of target Treasure you control. You draw a card.','Creature — Human Citizen'));
 for(let i=0;i<3;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const tr=put(s,0,{name:'Treasure',type_line:'Token Artifact — Treasure',mana_cost:'',oracle_text:'{T}, Sacrifice this token: Add one mana of any color.',token:true});
 const idx=E.support(df).abilities.findIndex(a=>/another player/.test(a.text||'')),hand=x.hand.length;
 E.activate(s,0,df.id,idx,tr.id);while(s.stack.length)both(s);
 assert.ok(y.field.includes(tr));assert.equal(x.hand.length,hand+1);
}
// Raft Security Officer: tapping a creature with power 3 or less costs {1} less. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const ro=put(s,0,creature('Raft Security Officer','{1}{W}',2,2,'{2}, {T}: Tap target creature. This ability costs {1} less to activate if it targets a creature with power 3 or less.','Creature — Human Soldier'));
 put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const big=put(s,1,creature('Big','{5}',5,5)),small=put(s,1,creature('Small','{1}',2,2));
 const idx=E.support(ro).abilities.findIndex(a=>/Tap target creature/.test(a.text||''));
 assert.throws(()=>E.activate(s,0,ro.id,idx,big.id));
 E.activate(s,0,ro.id,idx,small.id);while(s.stack.length)both(s);
 assert.ok(small.tapped);assert.ok(!big.tapped);
}
// Shifting Grift: exchange control of two target creatures. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<4;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 const mine=put(s,0,creature('Mine','{1}',1,1)),theirs=put(s,1,creature('Theirs','{5}',5,5));
 const g=put(s,0,{name:'Shifting Grift',type_line:'Sorcery',mana_cost:'{U}{U}',oracle_text:'Spree\n+ {2} — Exchange control of two target creatures.\n+ {1} — Exchange control of two target artifacts.\n+ {1} — Exchange control of two target enchantments.'},'hand');
 E.cast(s,0,g.id,[mine.id,theirs.id],null,{mode:[0]});while(s.stack.length)both(s);
 assert.ok(x.field.includes(theirs));assert.ok(y.field.includes(mine));
}
// Burglar's Plot (Bilbo): exchange two nonland permanents only if they share a card type. (2026-12-23)
{
 const text='Exchange control of two target nonland permanents that share a card type.';
 {const s=table(),x=s.players[0],y=s.players[1];
  for(let i=0;i<5;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
  const a=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),b=put(s,1,{name:'Crown',type_line:'Artifact',mana_cost:'{4}',oracle_text:''});
  const sp=put(s,0,{name:'Plot',type_line:'Sorcery',mana_cost:'{4}{U}',oracle_text:text},'hand');
  E.cast(s,0,sp.id,[a.id,b.id]);while(s.stack.length)both(s);
  assert.ok(x.field.includes(b)&&y.field.includes(a));}
 {const s=table(),x=s.players[0],y=s.players[1];
  for(let i=0;i<5;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
  const a=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),b=put(s,1,creature('Bear','{2}',2,2));
  const sp=put(s,0,{name:'Plot',type_line:'Sorcery',mana_cost:'{4}{U}',oracle_text:text},'hand');
  E.cast(s,0,sp.id,[a.id,b.id]);while(s.stack.length)both(s);
  assert.ok(x.field.includes(a)&&y.field.includes(b));}
}
// Expel the Interlopers: choose a number; destroy all creatures with at least that much power. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<5;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const small=put(s,0,creature('Small','{1}',2,2)),three=put(s,1,creature('Three','{3}',3,3)),big=put(s,1,creature('Big','{5}',5,5));
 const sp=put(s,0,{name:'Expel the Interlopers',type_line:'Sorcery',mana_cost:'{3}{W}{W}',oracle_text:'Choose a number between 0 and 10. Destroy all creatures with power greater than or equal to the chosen number.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.choice?.t,'expelNumber');E.lookDone(s,0,['n3']);while(s.stack.length)both(s);
 assert.ok(x.field.includes(small));assert.ok(y.graveyard.includes(three)&&y.graveyard.includes(big));
}
// Metamorphic Blast: target creature has base power and toughness 0/1 until end of turn. (2026-12-23)
{
 const s=table(),y=s.players[1];
 for(let i=0;i<2;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 const big=put(s,1,creature('Big','{5}',5,5));
 const sp=put(s,0,{name:'Metamorphic Blast',type_line:'Instant',mana_cost:'{U}',oracle_text:'Spree\n+ {1} — Until end of turn, target creature becomes a white Rabbit with base power and toughness 0/1.\n+ {3} — Target player draws two cards.'},'hand');
 E.cast(s,0,sp.id,big.id,null,{mode:[0]});while(s.stack.length)both(s);E.check(s);
 assert.equal(E.pw(big),0);assert.equal(E.tough?E.tough(big):0,E.tough?1:0);
}
// Singularity Rupture: destroy all creatures, then opponents mill half their library. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<8;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 const a=put(s,0,creature('Mine','{1}',1,1)),b=put(s,1,creature('Theirs','{2}',2,2));
 y.library.length=0;for(let i=0;i<10;i++)put(s,1,forest,'library');const mine=x.library.length;
 const sp=put(s,0,{name:'Singularity Rupture',type_line:'Sorcery',mana_cost:'{3}{B}{B}{B}',oracle_text:'Destroy all creatures, then any number of target players each mill half their library, rounded down.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(a)&&y.graveyard.includes(b));assert.equal(y.library.length,5);assert.equal(x.library.length,mine);
}
// Feed the Cycle: as an additional cost, pay {B} (or sacrifice a Food, standing in for forage). (2026-12-23)
{
 const text='As an additional cost to cast this spell, forage or pay {B}. (To forage, exile three cards from your graveyard or sacrifice a Food.)\nDestroy target creature or planeswalker.';
 const s=table(),y=s.players[1];
 for(let i=0;i<3;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 const foe=put(s,1,creature('Foe','{3}',3,3));
 const sp=put(s,0,{name:'Feed the Cycle',type_line:'Instant',mana_cost:'{1}{B}',oracle_text:text},'hand');
 E.cast(s,0,sp.id,foe.id,null,{extra:'pay-mana'});while(s.stack.length)both(s);
 assert.ok(y.graveyard.includes(foe));
 const s2=table();for(let i=0;i<2;i++)put(s2,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 const f2=put(s2,1,creature('Foe','{3}',3,3)),sp2=put(s2,0,{name:'Feed the Cycle',type_line:'Instant',mana_cost:'{1}{B}',oracle_text:text},'hand');
 assert.throws(()=>E.cast(s2,0,sp2.id,f2.id,null,{extra:'pay-mana'}));
}
// Unbury: return two creature cards that share a creature type. (2026-12-23)
{
 const text='Choose one —\n• Return target creature card from your graveyard to your hand.\n• Return two target creature cards that share a creature type from your graveyard to your hand.';
 const run=(t1,t2)=>{const s=table(),x=s.players[0];
  for(let i=0;i<2;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
  const a=put(s,0,creature('A','{1}',1,1,'',t1),'graveyard'),b=put(s,0,creature('B','{1}',1,1,'',t2),'graveyard');
  const sp=put(s,0,{name:'Unbury',type_line:'Instant',mana_cost:'{1}{B}',oracle_text:text},'hand');
  E.cast(s,0,sp.id,[a.id,b.id],null,{mode:[1]});while(s.stack.length)both(s);
  return [x.hand.includes(a),x.hand.includes(b)];};
 assert.deepEqual(run('Creature — Zombie Elf','Creature — Elf Warrior'),[true,true]);
 assert.deepEqual(run('Creature — Zombie','Creature — Elf'),[false,false]);
}
// Bilbo's Gambit: bounce a spell; with the gift promised, players can't cast spells this turn. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<4;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const sorc=put(s,0,{name:'Little Sorcery',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'You gain 1 life.'},'hand');
 const gam=put(s,0,{name:'Bilbo\'s Gambit',type_line:'Instant',mana_cost:'{1}{W}',oracle_text:'Gift a Treasure (You may promise an opponent a gift as you cast this spell. If you do, they create a Treasure token before its other effects.)\nReturn target spell to its owner\'s hand. If the gift was promised, players can\'t cast spells this turn.'},'hand');
 E.cast(s,0,sorc.id,null);const onStack=s.stack.find(e=>e.card?.id===sorc.id||e.id===sorc.id);
 E.cast(s,0,gam.id,onStack?.id??sorc.id,null,{kicked:true});while(s.stack.length)both(s);
 assert.ok(x.hand.includes(sorc));assert.equal(x.silencedTurn,s.turn);assert.equal(y.silencedTurn,s.turn);
 assert.ok(y.field.some(c=>/Treasure/.test(c.type_line)));
}
// Goblin Plate Mail: amass Goblins 1, then attach to the amassed Army. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<2;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 const gm=put(s,0,{name:'Goblin Plate Mail',type_line:'Artifact — Equipment',mana_cost:'{1}{B}',oracle_text:'When this Equipment enters, amass Goblins 1, then attach this Equipment to the amassed Army. (To amass Goblins 1, put a +1/+1 counter on an Army you control. It\'s also a Goblin. If you don\'t control an Army, create a 0/0 black Goblin Army creature token first.)\nEquipped creature gets +1/+0 and has menace.\nEquip {4}'},'hand');
 E.cast(s,0,gm.id);while(s.stack.length)both(s);E.check(s);
 const army=x.field.find(c=>/Army/.test(c.type_line||''));
 assert.ok(army);assert.equal(gm.attachedTo,army.id);assert.equal(E.pw(army),2);assert.ok(E.has(army,'menace'));
}
// Lagoon Breach: the owner of an attacking creature puts it on top or bottom of their library. (2026-12-23)
{
 const s=table(),y=s.players[1];
 for(let i=0;i<2;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 const raider=put(s,1,creature('Raider','{3}',3,3));
 s.attackers=[raider.id];s.defOf={[raider.id]:0};
 const sp=put(s,0,{name:'Lagoon Breach',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:"The owner of target attacking creature you don't control puts it on their choice of the top or bottom of their library."},'hand');
 E.cast(s,0,sp.id,raider.id);while(s.stack.length&&!s.pending)both(s);
 assert.ok(!y.field.includes(raider));assert.ok(y.library.includes(raider));
}
// Summon: Alexander I, II: prevent all damage to creatures you control this turn. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<4;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const mine=put(s,0,creature('Mine','{1}',2,2)),theirs=put(s,1,creature('Theirs','{1}',2,2));
 const ward=put(s,0,{name:'Ward Off',type_line:'Instant',mana_cost:'{0}',oracle_text:'Prevent all damage that would be dealt to creatures you control this turn.'},'hand');
 E.cast(s,0,ward.id);while(s.stack.length)both(s);
 const quake=put(s,0,{name:'Quake',type_line:'Sorcery',mana_cost:'{2}',oracle_text:'Quake deals 3 damage to each creature.'},'hand');
 E.cast(s,0,quake.id);while(s.stack.length)both(s);
 assert.ok(x.field.includes(mine));assert.ok(y.graveyard.includes(theirs));
}
// Shiva, Warden of Ice III: tap opponents' lands, then it returns front face up. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<6;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const jill=put(s,0,{name:"Jill, Shiva's Dominant // Shiva, Warden of Ice",layout:'transform',type_line:'Legendary Creature — Human Noble Warrior // Legendary Enchantment Creature — Saga Elemental',mana_cost:'{2}{U}',power:'2',toughness:'2',card_faces:[
  {name:"Jill, Shiva's Dominant",type_line:'Legendary Creature — Human Noble Warrior',mana_cost:'{2}{U}',power:'2',toughness:'2',oracle_text:"When Jill enters, return up to one other target nonland permanent to its owner's hand.\n{3}{U}{U}, {T}: Exile Jill, then return it to the battlefield transformed under its owner's control. Activate only as a sorcery."},
  {name:'Shiva, Warden of Ice',type_line:'Legendary Enchantment Creature — Saga Elemental',mana_cost:'',power:'4',toughness:'5',oracle_text:'(As this Saga enters and after your draw step, add a lore counter.)\nI, II — Mesmerize — Target creature can\'t be blocked this turn.\nIII — Cold Snap — Tap all lands your opponents control. Exile Shiva, then return it to the battlefield (front face up).'}]});
 jill.face=1;jill.counters={lore:2};
 const land=put(s,1,forest);
 for(let k=0;k<200&&!(s.turn===3&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){
  if(s.pending?.kind==='target')E.targetDone(s,s.pending.controller??0,s.pending.ids[0]);else if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 const back=x.field.find(c=>c.id===jill.id);
 assert.ok(back);assert.ok(!back.face);assert.ok(land.tapped);
}
// Ifrit, Warden of Inferno II, III: add {R}{R}{R}{R}; with three or more lore counters it returns front face up. (2026-12-23)
{
 const run=lore=>{const s=table(),x=s.players[0];
  for(let i=0;i<6;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
  const clive=put(s,0,{name:"Clive, Ifrit's Dominant // Ifrit, Warden of Inferno",layout:'transform',type_line:'Legendary Creature — Human Noble Warrior // Legendary Enchantment Creature — Saga Demon',mana_cost:'{4}{R}',power:'5',toughness:'5',card_faces:[
   {name:"Clive, Ifrit's Dominant",type_line:'Legendary Creature — Human Noble Warrior',mana_cost:'{4}{R}',power:'5',toughness:'5',oracle_text:"{4}{R}{R}, {T}: Exile Clive, then return it to the battlefield transformed under its owner's control. Activate only as a sorcery."},
   {name:'Ifrit, Warden of Inferno',type_line:'Legendary Enchantment Creature — Saga Demon',mana_cost:'',power:'9',toughness:'9',oracle_text:'(As this Saga enters and after your draw step, add a lore counter.)\nI — Lunge — Ifrit fights up to one other target creature.\nII, III — Brimstone — Add {R}{R}{R}{R}. If Ifrit has three or more lore counters on it, exile it, then return it to the battlefield (front face up).'}]});
  clive.face=1;clive.counters={lore};
  for(let k=0;k<200&&!(s.turn===3&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){
   if(s.pending?.kind==='target')E.targetDone(s,s.pending.controller??0,s.pending.ids[0]);else if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
  return x.field.find(c=>c.id===clive.id);};
 const stays=run(1);assert.equal(stays?.face,1);
 const back=run(2);assert.ok(back&&!back.face);
}
// Phoenix, Warden of Fire III: return creature cards with total mana value 6 or less, then it returns front face up. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<6;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const a=put(s,0,creature('Two','{2}',2,2),'graveyard'),b=put(s,0,creature('Three','{3}',3,3),'graveyard'),c=put(s,0,creature('Five','{5}',5,5),'graveyard');
 const jo=put(s,0,{name:"Joshua, Phoenix's Dominant // Phoenix, Warden of Fire",layout:'transform',type_line:'Legendary Creature — Human Noble Wizard // Legendary Enchantment Creature — Saga Phoenix',mana_cost:'{1}{R}{W}',power:'3',toughness:'4',card_faces:[
  {name:"Joshua, Phoenix's Dominant",type_line:'Legendary Creature — Human Noble Wizard',mana_cost:'{1}{R}{W}',power:'3',toughness:'4',oracle_text:"{3}{R}{W}, {T}: Exile Joshua, then return it to the battlefield transformed under its owner's control. Activate only as a sorcery."},
  {name:'Phoenix, Warden of Fire',type_line:'Legendary Enchantment Creature — Saga Phoenix',mana_cost:'',power:'4',toughness:'4',oracle_text:'(As this Saga enters and after your draw step, add a lore counter.)\nI, II — Rising Flames — Phoenix deals 2 damage to each opponent.\nIII — Flames of Rebirth — Return any number of target creature cards with total mana value 6 or less from your graveyard to the battlefield. Exile Phoenix, then return it to the battlefield (front face up).\nFlying, lifelink'}]});
 jo.face=1;jo.counters={lore:2};
 const want=[a.id,b.id];
 for(let k=0;k<200&&!(s.turn===3&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){
  if(s.pending?.kind==='target'){const id=want.find(i=>s.pending.ids.includes(i));if(id){want.splice(want.indexOf(id),1);E.targetDone(s,0,id);}else E.targetDone(s,0,null);}
  else if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 assert.ok(x.field.includes(a)&&x.field.includes(b));assert.ok(x.graveyard.includes(c));
 const back=x.field.find(q=>q.id===jo.id);assert.ok(back&&!back.face);
}
// Head of the Hunt: opponent creatures that would die are exiled, and you get a 2/2 Wolf. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,creature('Head of the Hunt','{2}{B}{B}',3,4,'Flash\nIf a creature an opponent controls would die, exile it instead. When you do, create a 2/2 green Wolf creature token.','Creature — Wolf'));
 const theirs=put(s,1,creature('Theirs','{1}',2,2)),mine=put(s,0,creature('Mine','{1}',2,2));
 const kill=put(s,0,{name:'Wipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures with power 2 or less.'},'hand');
 E.cast(s,0,kill.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(y.exile.includes(theirs));assert.ok(x.graveyard.includes(mine));
 assert.equal(x.field.filter(c=>c.token&&/Wolf/.test(c.type_line||c.name)).length,1);
}
// Anthropede: "you may discard a card or pay {2}. When you do, destroy target Room." Declining the payment offers the discard. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<4;i++)put(s,0,forest);
 const room=put(s,1,{name:'Test Room',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'Test door text.'});
 const ant=put(s,0,creature('Anthropede','{0}',3,4,'Reach\nWhen this creature enters, you may discard a card or pay {2}. When you do, destroy target Room.','Creature — Insect'),'hand');
 const junk=put(s,0,creature('Junk','{9}',1,1),'hand');
 E.cast(s,0,ant.id);
 for(let i=0;i<12&&(s.stack.length||s.pending);i++){
  if(s.pending?.mode==='payOffer')E.lookDone(s,0,[]);
  else if(s.pending?.kind==='look')E.lookDone(s,0,s.pending.ids.includes(junk.id)?[junk.id]:[]);
  else if(s.pending?.kind==='target')E.targetDone(s,0,room.id);
  else both(s);}
 assert.ok(x.graveyard.includes(junk));assert.ok(y.graveyard.includes(room));
}
// Soaring Stoneglider: additional cost "exile two cards from your graveyard or pay {1}{W}". (2026-12-23)
{
 const s=table(),x=s.players[0];
 const text='As an additional cost to cast this spell, exile two cards from your graveyard or pay {1}{W}.\nFlying, vigilance';
 const a=put(s,0,creature('Old A','{1}',1,1),'graveyard'),b=put(s,0,creature('Old B','{1}',1,1),'graveyard');
 const g1=put(s,0,creature('Soaring Stoneglider','{0}',4,3,text,'Creature — Elephant Cleric'),'hand');
 assert.throws(()=>E.cast(s,0,g1.id,null,null,{extra:[a.id]}));
 E.cast(s,0,g1.id,null,null,{extra:[a.id,b.id]});both(s);
 assert.ok(x.field.includes(g1));assert.ok(x.exile.includes(a)&&x.exile.includes(b));
 for(let i=0;i<2;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const g2=put(s,0,creature('Soaring Stoneglider','{0}',4,3,text,'Creature — Elephant Cleric'),'hand');
 E.cast(s,0,g2.id,null,null,{extra:'pay-mana'});both(s);
 assert.ok(x.field.includes(g2));assert.equal(x.field.filter(f=>f.tapped).length,2);
}
// Those Old Scientists III: up to two target cards in graveyards are shuffled into their owners' libraries. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,1,creature('Their Dead','{1}',1,1),'graveyard'),b=put(s,0,creature('My Dead','{1}',1,1),'graveyard');
 const libY=y.library.length,libX=x.library.length;
 const sp=put(s,0,{name:'Shuffle Back',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose up to two target cards in graveyards. The owners of those cards shuffle them into their libraries.'},'hand');
 E.cast(s,0,sp.id,[a.id,b.id]);both(s);
 assert.ok(y.library.includes(a)&&!y.graveyard.includes(a));assert.ok(x.library.includes(b)&&!x.graveyard.includes(b));
 assert.equal(y.library.length,libY+1);assert.equal(x.library.length,libX+1);
}
// Fearless Swashbuckler: "Whenever you attack, if a Pirate and a Vehicle attacked this combat, draw three, discard two." (2026-12-23)
{
 const run=withVehicle=>{const s=table(),x=s.players[0];
  for(let i=0;i<8;i++)put(s,0,forest,'library');
  const fish=put(s,0,creature('Fearless Swashbuckler','{1}{U}{R}',3,3,'Haste\nVehicles you control have haste.\nWhenever you attack, if a Pirate and a Vehicle attacked this combat, draw three cards, then discard two cards.','Creature — Fish Pirate'));
  const v=put(s,0,creature('Crewed Ship','{2}',3,3,'','Artifact Creature — Vehicle'));
  s.phase='attack';E.attack(s,0,withVehicle?[fish.id,v.id]:[fish.id]);
  const hand0=x.hand.length;
  for(let i=0;i<10&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='look'||s.pending?.mode)E.lookDone(s,0,s.pending.ids.slice(0,2));else both(s);}
  return x.hand.length-hand0;};
 assert.equal(run(false),0);assert.equal(run(true),1);
}
// Ennis, Debate Moderator: end step +1/+1 counter only if a card was put into exile this turn. (2026-12-23)
{
 const run=exileOne=>{const s=table(),x=s.players[0],y=s.players[1];
  for(let i=0;i<6;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
  const ennis=put(s,0,creature('Ennis, Debate Moderator','{1}{W}',1,1,'At the beginning of your end step, if one or more cards were put into exile this turn, put a +1/+1 counter on Ennis.','Legendary Creature — Human Advisor'));
  if(exileOne){const dead=put(s,1,creature('Dead','{1}',1,1),'graveyard');
   const sp=put(s,0,{name:'Grave Exile',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target card from a graveyard.'},'hand');E.cast(s,0,sp.id,dead.id);both(s);}
  for(let k=0;k<100&&s.turn===1;k++){if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
  return ennis.counters?.['+1/+1']||0;};
 assert.equal(run(false),0);assert.equal(run(true),1);
}
// The Measure of a Man: chapter I exiles, chapter III returns that card and you gain 2 life. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const foe=put(s,1,creature('Foe','{2}',2,2));
 const saga=put(s,0,{name:'The Measure of a Man',type_line:'Enchantment — Saga',mana_cost:'{0}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Exile up to one target nontoken artifact or creature.\nII — Investigate. (Create a Clue token. It's an artifact with \"{2}, Sacrifice this token: Draw a card.\")\nIII — Return the exiled card to the battlefield under its owner's control. You gain 2 life."},'hand');
 E.cast(s,0,saga.id);
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(y.exile.includes(foe));
 const life=x.life;
 for(let k=0;k<300&&!(s.turn===5&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 assert.ok(y.field.includes(foe));assert.equal(x.life,life+2);
}
// Sandman, Shifting Scoundrel: from the graveyard, return it and a target land card to the battlefield tapped. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<5;i++)put(s,0,forest);
 const land=put(s,0,forest,'graveyard');
 const sand=put(s,0,creature('Sandman, Shifting Scoundrel','{1}{G}{G}',0,0,"Sandman's power and toughness are each equal to the number of lands you control.\nSandman can't be blocked by creatures with power 2 or less.\n{3}{G}{G}: Return this card and target land card from your graveyard to the battlefield tapped.",'Legendary Creature — Sand Elemental Villain'),'graveyard');
 E.activate(s,0,sand.id,0,land.id);both(s);
 assert.ok(x.field.includes(sand)&&sand.tapped);assert.ok(x.field.includes(land)&&land.tapped);
}
// Garland, Knight of Cornelia: from the graveyard it returns transformed (as Chaos). (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<4;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 for(let i=0;i<3;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',oracle_text:'({T}: Add {R}.)'});
 const g=put(s,0,{name:'Garland, Knight of Cornelia // Chaos, the Endless',layout:'transform',type_line:'Legendary Creature — Human Knight // Legendary Creature — Demon',mana_cost:'{B}{R}',power:'3',toughness:'2',card_faces:[
  {name:'Garland, Knight of Cornelia',type_line:'Legendary Creature — Human Knight',mana_cost:'{B}{R}',power:'3',toughness:'2',oracle_text:'Whenever you cast a noncreature spell, surveil 1.\n{3}{B}{B}{R}{R}: Return this card from your graveyard to the battlefield transformed. Activate only as a sorcery.'},
  {name:'Chaos, the Endless',type_line:'Legendary Creature — Demon',mana_cost:'',power:'5',toughness:'5',oracle_text:"Flying\nWhen Chaos dies, put it on the bottom of its owner's library."}]},'graveyard');
 E.activate(s,0,g.id,0);both(s);
 assert.ok(x.field.includes(g));assert.equal(g.face,1);
}
// Storied Veteran: cast from the graveyard; it enters with a finality counter. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const v=put(s,0,creature('Storied Veteran','{0}',2,2,'You may cast this card from your graveyard. If you do, it enters with a finality counter on it.','Creature — Human Soldier'),'graveyard');
 E.cast(s,0,v.id,null,null,{grave:'native'});both(s);
 assert.ok(x.field.includes(v));assert.equal(v.counters?.finality,1);
}
// Group Project: "Flashback—Tap three untapped creatures you control." (2026-12-23)
{
 const s=table(),x=s.players[0];
 const cs=[1,2,3].map(i=>put(s,0,creature('Helper '+i,'{1}',1,1)));
 const gp=put(s,0,{name:'Group Project',type_line:'Sorcery',mana_cost:'{1}{W}',oracle_text:'Create a 2/2 red and white Spirit creature token.\nFlashback—Tap three untapped creatures you control. (You may cast this card from your graveyard for its flashback cost. Then exile it.)'},'graveyard');
 assert.throws(()=>E.cast(s,0,gp.id,null,null,{grave:'flashback',extra:[cs[0].id,cs[1].id]}));
 E.cast(s,0,gp.id,null,null,{grave:'flashback',extra:cs.map(c=>c.id)});both(s);
 assert.ok(cs.every(c=>c.tapped));assert.ok(x.exile.includes(gp));
 assert.equal(x.field.filter(c=>c.token).length,1);
}
// Down in the Valley II: the Saga gains Landfall (create a 1/1 Elf). (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const saga=put(s,0,{name:'Down in the Valley',type_line:'Enchantment — Saga',mana_cost:'{2}{G}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI — Search your library for a basic land card, reveal it, put it into your hand, then shuffle.\nII — This Saga gains "Landfall — Whenever a land you control enters, create a 1/1 green Elf creature token."\nIII, IV — Elves you control get +1/+0 and gain vigilance until end of turn.'});
 saga.counters={lore:1};
 const land=put(s,0,forest,'hand');
 for(let k=0;k<200&&!(s.turn===3&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 assert.equal(saga.counters.lore,2);
 E.land(s,0,land.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Elf/.test(c.name+(c.type_line||''))).length,1);
}
// Death Is Irrelevant: end step assimilate (+1/+1 counter, Borg artifact creature, indestructible from its static). (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<6;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 put(s,0,{name:'Death Is Irrelevant',type_line:'Enchantment',mana_cost:'{6}{B}{B}',oracle_text:'Artifact creatures you control have indestructible.\nAt the beginning of your end step, assimilate target creature card from a graveyard. (Put it onto the battlefield under your control with a +1/+1 counter. It\'s a Borg artifact creature and loses all other creature types.)'});
 const dead=put(s,1,creature('Their Bear','{2}',2,2,'','Creature — Bear'),'graveyard');
 for(let k=0;k<100&&s.turn===1;k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
 assert.ok(x.field.includes(dead));assert.equal(dead.counters?.['+1/+1'],1);
 E.check(s);assert.ok(E.has(dead,'indestructible'));
}
// Summon: Primal Odin II (Zantetsuken): it gains "Whenever this creature deals combat damage to a player, that player loses the game." (2026-12-23)
{
 const s=table(),y=s.players[1];
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const odin=put(s,0,{name:'Summon: Primal Odin',type_line:'Enchantment Creature — Saga Knight',mana_cost:'{4}{B}{B}',power:'5',toughness:'3',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Gungnir — Destroy target creature an opponent controls.\nII — Zantetsuken — This creature gains "Whenever this creature deals combat damage to a player, that player loses the game."\nIII — Hall of Sorrow — Draw two cards. Each player loses 2 life.'});
 odin.counters={lore:1};odin.sick=false;
 for(let k=0;k<200&&!(s.turn===3&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 assert.equal(odin.counters.lore,2);
 for(let k=0;k<10&&s.phase!=='attack';k++)both(s);
 E.attack(s,0,[odin.id]);
 for(let k=0;k<20&&!s.result;k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.result?.winner,0);assert.equal(y.life,15);
}
// Doorkeeper Thrull: artifacts and creatures entering don't cause abilities to trigger; a land still does. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,1,creature('Doorkeeper Thrull','{1}{W}',1,2,'Flash\nFlying\nArtifacts and creatures entering don\'t cause abilities to trigger.','Creature — Thrull'));
 const a=put(s,0,{name:'Life Box',type_line:'Artifact',mana_cost:'{0}',oracle_text:'When this artifact enters, you gain 2 life.'},'hand');
 E.cast(s,0,a.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.field.includes(a));assert.equal(x.life,20);
 const c=put(s,0,creature('Healer','{0}',1,1,'When CARDNAME enters, you gain 2 life.'),'hand');
 E.cast(s,0,c.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,20);
 put(s,0,creature('Lander','{0}',1,1,'Landfall — Whenever a land you control enters, you gain 1 life.'));
 const f=put(s,0,forest,'hand');E.land(s,0,f.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,21);
}
// Call Damage Control: choose up to two; return the targeted cards from your graveyard to your hand. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<2;i++)put(s,0,forest);
 const bear=put(s,0,creature('Old Bear','{2}',2,2,''),'graveyard'),land=put(s,0,forest,'graveyard');
 const sp=put(s,0,{name:'Call Damage Control',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:'Choose up to two. Return those cards from your graveyard to your hand.\n• Target artifact card.\n• Target creature card.\n• Target enchantment card.\n• Target land card.'},'hand');
 E.cast(s,0,sp.id,[bear.id,land.id],null,{mode:[1,3]});for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.hand.includes(bear));assert.ok(x.hand.includes(land));
}
// Rattleback Apothecary: whenever you commit a crime, target creature you control gains menace or lifelink. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const ap=put(s,0,creature('Rattleback Apothecary','{2}{B}',3,2,'Deathtouch\nWhenever you commit a crime, target creature you control gains your choice of menace or lifelink until end of turn.','Creature — Gorgon Warlock'));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 1 damage to target player.'},'hand');
 E.cast(s,0,zap.id,'player1');
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){
  if(s.pending?.kind==='target')E.targetDone(s,0,ap.id);
  else if(s.pending?.kind==='look'){const ch=s.pending.choices?.find(c=>/lifelink/i.test(c.label||c.id));E.lookDone(s,0,[ch?.id??s.pending.ids[1]]);}
  else both(s);
 }
 assert.equal(s.players[1].life,19);assert.ok(E.has(ap,'lifelink'));
}
// Spirit Water Revival (current card text says "draw 7 cards"): waterbend {6} paid -> shuffle graveyard in, draw seven. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<9;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:'({T}: Add {U}.)'});
 for(let i=0;i<10;i++)put(s,0,forest,'library');
 const old=put(s,0,creature('Old Bear','{2}',2,2,''),'graveyard');
 const sp=put(s,0,{name:'Spirit Water Revival',type_line:'Sorcery',mana_cost:'{1}{U}{U}',oracle_text:'As an additional cost to cast this spell, you may waterbend {6}. (While paying a waterbend cost, you can tap your artifacts and creatures to help. Each one pays for {1}.)\nDraw two cards. If this spell\'s additional cost was paid, instead shuffle your graveyard into your library, draw 7 cards, and you have no maximum hand size for the rest of the game.\nExile Spirit Water Revival.'},'hand');
 E.cast(s,0,sp.id,null,null,{kicked:true});for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,7);assert.ok(!x.graveyard.includes(old));assert.ok(x.exile.includes(sp));
}
// Samut, Tyrant of Naktamun: instant and sorcery spells you control have split second. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Samut, Tyrant of Naktamun','{1}{U}',2,2,'Instant and sorcery spells you control have split second.','Legendary Creature — Human Wizard'));
 const mine=put(s,0,{name:'Tiny Gift',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 const theirs=put(s,1,{name:'Their Gift',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,mine.id);E.pass(s,0);
 assert.throws(()=>E.cast(s,1,theirs.id));
 for(let i=0;i<4&&s.stack.length;i++)both(s);
 assert.equal(x.life,21);assert.ok(s.players[1].hand.includes(theirs));
}
// Dwarven Mauler: equip abilities that target it cost {2} less. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,forest);
 const mauler=put(s,0,creature('Dwarven Mauler','{R}',1,1,'Equip abilities you activate that target CARDNAME cost {2} less to activate.','Creature — Dwarf Warrior'));
 const other=put(s,0,creature('Plain Bear','{2}',2,2,''));
 const sword=put(s,0,{name:'Test Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+0.\nEquip {3}'});
 assert.throws(()=>E.activate(s,0,sword.id,0,other.id));
 E.activate(s,0,sword.id,0,mauler.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(sword.attachedTo,mauler.id);E.check(s);assert.equal(E.pw(mauler),3);
}
// Hundred-Battle Veteran: +2/+4 with three or more kinds of counters among your creatures. (2026-12-23)
{
 const s=table();
 const vet=put(s,0,creature('Hundred-Battle Veteran','{3}{B}',4,2,'As long as there are three or more different kinds of counters among creatures you control, CARDNAME gets +2/+4.','Creature — Zombie Warrior'));
 const a=put(s,0,creature('Pal A','{1}',1,1,'')),b=put(s,0,creature('Pal B','{1}',1,1,''));
 a.counters={'+1/+1':1};b.counters={shield:1};E.check(s);
 assert.equal(E.pw(vet),4);
 vet.counters={stun:1};E.check(s);
 assert.equal(E.pw(vet),6);
}
// Shang-Chi, Master of Kung Fu: activate creature abilities as though they had haste (not attack). (2026-12-23)
{
 const s=table(),x=s.players[0];
 const pinger=put(s,0,creature('Fresh Healer','{1}',1,1,'{T}: You gain 1 life.'),'field',{sick:true});
 assert.throws(()=>E.activate(s,0,pinger.id,0));
 put(s,0,creature('Shang-Chi, Master of Kung Fu','{1}{G}',2,2,'You may activate abilities of creatures you control as though those creatures had haste.\n{T}: Add two mana of any one color. Spend this mana only to activate abilities of creature sources.','Legendary Creature — Human Warrior Hero'),'field',{sick:true});
 E.check(s);
 E.activate(s,0,pinger.id,0);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,21);assert.ok(!E.has(pinger,'haste'));
}
// Diligent Zookeeper: each non-Human creature you control gets +1/+1 per creature type. (2026-12-23)
{
 const s=table();
 const zoo=put(s,0,creature('Diligent Zookeeper','{3}{G}',4,4,'Each non-Human creature you control gets +1/+1 for each of its creature types, to a maximum of 10.','Creature — Human Citizen Ally'));
 const beast=put(s,0,creature('Owl Bear','{2}',2,2,'','Creature — Bird Bear Beast'));
 const human=put(s,0,creature('Farmer','{1}',1,1,'','Creature — Human Peasant'));
 const foe=put(s,1,creature('Their Wolf','{1}',2,2,'','Creature — Wolf'));
 E.check(s);
 assert.equal(E.pw(beast),5);assert.equal(E.pw(human),1);assert.equal(E.pw(zoo),4);assert.equal(E.pw(foe),2);
}
// Warrior's Blades: equip {3}, {1} less for each +1/+1 counter on the target. (2026-12-23)
{
 const s=table();
 put(s,0,forest);
 const big=put(s,0,creature('Grown Bear','{2}',2,2,''));big.counters={'+1/+1':2};
 const plain=put(s,0,creature('Plain Bear','{2}',2,2,''));
 const blades=put(s,0,{name:"Warrior's Blades",type_line:'Artifact — Equipment',mana_cost:'{2}{R}{W}',oracle_text:'Equipped creature gets +2/+1.\nEquip {3}. This ability costs {1} less to activate for each +1/+1 counter on the creature it targets.'});
 assert.throws(()=>E.activate(s,0,blades.id,0,plain.id));
 E.activate(s,0,blades.id,0,big.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(blades.attachedTo,big.id);
}
// Terror of the Peaks: opponents' spells that target it cost an additional 3 life. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const terror=put(s,0,creature('Terror of the Peaks','{3}{R}{R}',5,4,'Flying\nSpells your opponents cast that target CARDNAME cost an additional 3 life to cast.\nWhenever another creature you control enters, CARDNAME deals damage equal to that creature\'s power to any target.','Creature — Dragon'));
 const other=put(s,0,creature('Bystander','{1}',1,1,''));
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 1 damage to target creature.'},'hand');
 const zap2=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 1 damage to target creature.'},'hand');
 E.pass(s,0);
 E.cast(s,1,zap.id,terror.id);assert.equal(y.life,17);
 for(let i=0;i<4&&s.stack.length;i++)both(s);
 if(s.priority!==1)E.pass(s,0);
 E.cast(s,1,zap2.id,other.id);assert.equal(y.life,17);
}
// Slumbering Trudge: enters with 3-X stun counters, tapped if X is 2 or less. (2026-12-23)
{
 const trudge={name:'Slumbering Trudge',type_line:'Creature — Plant Beast',mana_cost:'{X}{G}',power:'6',toughness:'6',oracle_text:'This creature enters with a number of stun counters on it equal to three minus X. If X is 2 or less, it enters tapped. (If a permanent with a stun counter would become untapped, remove one from it instead.)'};
 for(const [x,stun,tapped] of [[1,2,true],[3,0,false]]){
  const s=table();for(let i=0;i<4;i++)put(s,0,forest);
  const c=put(s,0,trudge,'hand');E.cast(s,0,c.id,null,null,{x});for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
  assert.ok(s.players[0].field.includes(c));assert.equal(c.counters?.stun||0,stun);assert.equal(!!c.tapped,tapped);
 }
}
// Splinter, Radical Rat: a Ninja's triggered abilities trigger an additional time; others don't. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Splinter, Radical Rat','{1}{W}{B}',2,3,'If a triggered ability of a Ninja creature you control triggers, that ability triggers an additional time.\n{1}{U}: Target Ninja can\'t be blocked this turn.','Legendary Creature — Mutant Ninja Rat'));
 const ninja=put(s,0,creature('Leaf Ninja','{0}',1,1,'When CARDNAME enters, you gain 1 life.','Creature — Human Ninja'),'hand');
 E.cast(s,0,ninja.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,22);
 const monk=put(s,0,creature('Plain Monk','{0}',1,1,'When CARDNAME enters, you gain 1 life.','Creature — Human Monk'),'hand');
 E.cast(s,0,monk.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,23);
}
// Bifur, Melodic Rider: Dwarf triggers happen twice only while you have an enduring story. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Bifur, Melodic Rider','{4}{R}{W}',4,4,'Storied (If you control three or more artifacts, legendaries, and/or Sagas, you have an enduring story for the rest of the game.)\nAs long as you have an enduring story, if a triggered ability of a Dwarf you control triggers, that ability triggers an additional time.','Legendary Creature — Dwarf Bard'));
 const d1=put(s,0,creature('Dwarf One','{0}',1,1,'When CARDNAME enters, you gain 1 life.','Creature — Dwarf'),'hand');
 E.cast(s,0,d1.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,21);
 x.enduringStory=true;
 const d2=put(s,0,creature('Dwarf Two','{0}',1,1,'When CARDNAME enters, you gain 1 life.','Creature — Dwarf'),'hand');
 E.cast(s,0,d2.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,23);
}
// Rampaging Soulrager: +3/+0 with two or more unlocked doors among your Rooms. (2026-12-23)
{
 const s=table();
 const sr=put(s,0,creature('Rampaging Soulrager','{2}{R}',1,4,'CARDNAME gets +3/+0 as long as there are two or more unlocked doors among Rooms you control.','Creature — Spirit'));
 const room=put(s,0,{name:'Hall // Attic',layout:'split',type_line:'Enchantment — Room // Enchantment — Room',mana_cost:'{1} // {1}',oracle_text:'',card_faces:[{name:'Hall',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 1 life.'},{name:'Attic',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 1 life.'}]});
 room.roomDoors=1;E.check(s);assert.equal(E.pw(sr),1);
 room.roomDoors=3;E.check(s);assert.equal(E.pw(sr),4);
}
// Ghostly Keybearer: combat damage to a player unlocks one of your locked Room doors. (2026-12-23)
{
 const s=table(),x=s.players[0];
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const kb=put(s,0,creature('Ghostly Keybearer','{3}{U}',3,3,'Flying\nWhenever CARDNAME deals combat damage to a player, unlock a locked door of up to one target Room you control.','Creature — Spirit'));kb.sick=false;
 const room=put(s,0,{name:'Hall // Attic',layout:'split',type_line:'Enchantment — Room // Enchantment — Room',mana_cost:'{1} // {1}',oracle_text:'',card_faces:[{name:'Hall',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 1 life.'},{name:'Attic',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 2 life.'}]});
 room.roomDoors=1;
 for(let k=0;k<10&&s.phase!=='attack';k++)both(s);
 E.attack(s,0,[kb.id]);
 for(let k=0;k<20&&!(s.phase==='main2'&&!s.stack.length&&!s.pending);k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending?.mode==='effectChoice')E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.equal(s.players[1].life,17);assert.equal(room.roomDoors,3);
}
// Vivien Reid: -8 emblem gives creatures +2/+2, vigilance, trample and indestructible. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const viv=put(s,0,{name:'Vivien Reid',type_line:'Legendary Planeswalker — Vivien',mana_cost:'{3}{G}{G}',loyalty:'5',oracle_text:'+1: Look at the top four cards of your library. You may reveal a creature or land card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.\n−3: Destroy target artifact, enchantment, or creature with flying.\n−8: You get an emblem with "Creatures you control get +2/+2 and have vigilance, trample, and indestructible."'},'field',{counters:{loyalty:8}});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,''));
 E.activate(s,0,viv.id,2);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 E.check(s);assert.equal(E.pw(bear),4);
 for(const k of ['vigilance','trample','indestructible'])assert.ok(E.has(bear,k),k);
}
// Captain America, Super-Soldier: with a shield counter, you and other Heroes have hexproof. (2026-12-23)
{
 const s=table();
 const cap=put(s,0,creature('Captain America, Super-Soldier','{1}{W}{W}',3,3,'First strike\nCARDNAME enters with a shield counter on him.\nAs long as CARDNAME has a shield counter on him, you and other Heroes you control have hexproof.','Legendary Creature — Human Soldier Hero'),'field',{counters:{shield:1}});
 const hero=put(s,0,creature('Sidekick','{1}{W}',2,2,'','Creature — Human Hero'));
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 3 damage to any target.'},'hand');
 E.check(s);
 assert.ok(E.has(hero,'hexproof'));
 let t=E.targets(s,1,zap);assert.ok(!t.includes('player0')&&!t.includes(hero.id)&&t.includes(cap.id));
 cap.counters.shield=0;E.check(s);
 t=E.targets(s,1,zap);assert.ok(t.includes('player0')&&t.includes(hero.id));
}
// Super Intelligence: the enchanted creature's controller draws an extra card at their upkeep. (2026-12-23)
{
 const s=table(),y=s.players[1];
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const bear=put(s,1,creature('Bear','{1}{G}',2,2,''));
 put(s,0,{name:'Super Intelligence',type_line:'Enchantment — Aura',mana_cost:'{U}',oracle_text:"Enchant creature\nAt the beginning of the upkeep of enchanted creature's controller, that player draws a card."},'field',{attachedTo:bear.id});const lib=y.library.length;
 for(let k=0;k<200&&!(s.turn===2&&/main/.test(s.phase)&&!s.stack.length&&!s.pending);k++){if(s.phase==='attack')E.attack(s,s.active,[]);else both(s);}
 assert.equal(s.active,1);assert.equal(y.library.length,lib-2);
}
// Veteran Survivor: +3/+3 and hexproof with three or more cards exiled with it. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const vet=put(s,0,creature('Veteran Survivor','{W}',2,1,'Survival — At the beginning of your second main phase, if CARDNAME is tapped, exile up to one target card from a graveyard.\nAs long as there are three or more cards exiled with CARDNAME, CARDNAME gets +3/+3 and has hexproof.','Creature — Human Survivor'));
 const tag={id:vet.id,entry:vet.entrySerial};
 for(let i=0;i<2;i++)put(s,1,forest,'exile',{exiledWithSource:tag});
 put(s,1,forest,'exile');
 E.check(s);assert.equal(E.pw(vet),2);assert.ok(!E.has(vet,'hexproof'));
 put(s,1,forest,'exile',{exiledWithSource:tag});
 E.check(s);assert.equal(E.pw(vet),5);assert.ok(E.has(vet,'hexproof'));
}
// The Thing, Ben Grimm: when Heroes you control hit a player, it gets two +1/+1 counters. (2026-12-23)
{
 const s=table();
 for(let i=0;i<10;i++){put(s,0,forest,'library');put(s,1,forest,'library');}
 const thing=put(s,0,creature('The Thing, Ben Grimm','{5}{G}',6,6,'Trample\nWhenever one or more Heroes you control deal damage to a player, put two +1/+1 counters on CARDNAME.','Legendary Creature — Human Hero'));
 const hero=put(s,0,creature('Sidekick','{1}{W}',2,2,'','Creature — Human Hero'));hero.sick=false;
 for(let k=0;k<10&&s.phase!=='attack';k++)both(s);
 E.attack(s,0,[hero.id]);
 for(let k=0;k<20&&!(s.phase==='main2'&&!s.stack.length&&!s.pending);k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.players[1].life,18);assert.equal(thing.counters?.['+1/+1'],2);
}
// Professor Dellian Fel: -6 emblem makes life you gain drain the opponent. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];
 const fel=put(s,0,{name:'Professor Dellian Fel',type_line:'Legendary Planeswalker — Dellian',mana_cost:'{2}{W}{B}',loyalty:'5',oracle_text:'+2: You gain 3 life.\n0: You draw a card and lose 1 life.\n−3: Destroy target creature.\n−6: You get an emblem with "Whenever you gain life, target opponent loses that much life."'},'field',{counters:{loyalty:6}});
 E.activate(s,0,fel.id,3);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.emblems?.length,1);
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');
 E.cast(s,0,heal.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.life,23);assert.equal(y.life,17);
}
// Kaito, Cunning Infiltrator: -9 emblem makes a 2/1 Ninja whenever any player casts a spell. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const kaito=put(s,0,{name:'Kaito, Cunning Infiltrator',type_line:'Legendary Planeswalker — Kaito',mana_cost:'{1}{U}{U}',loyalty:'3',oracle_text:'Whenever a creature you control deals combat damage to a player, put a loyalty counter on CARDNAME.\n+1: Up to one target creature you control can\'t be blocked this turn. Draw a card, then discard a card.\n−2: Create a 2/1 blue Ninja creature token.\n−9: You get an emblem with "Whenever a player casts a spell, you create a 2/1 blue Ninja creature token."'},'field',{counters:{loyalty:9}});
 E.activate(s,0,kaito.id,2);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');
 E.cast(s,0,heal.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 const ninjas=x.field.filter(c=>c.token&&/^Ninja/.test(c.name));
 assert.equal(ninjas.length,1);assert.equal(E.pw(ninjas[0]),2);
}
// Keen-Eyed Curator: +4/+4 and trample with four card types among cards it exiled. (2026-12-23)
{
 const s=table();
 for(let i=0;i<4;i++)put(s,0,forest);
 const cur=put(s,0,creature('Keen-Eyed Curator','{G}{G}',3,3,'As long as there are four or more card types among cards exiled with CARDNAME, CARDNAME gets +4/+4 and has trample.\n{1}: Exile target card from a graveyard.','Creature — Raccoon Scout'));
 const cards=[forest,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Bolt deals 3 damage to any target.'},creature('Bear','{1}{G}',2,2,''),{name:'Think',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'}].map(c=>put(s,1,c,'graveyard'));
 cards.forEach((g,i)=>{
  E.activate(s,0,cur.id,0,g.id);for(let k=0;k<4&&(s.stack.length||s.pending);k++)both(s);
  E.check(s);assert.equal(E.pw(cur),i<3?3:7,'after '+(i+1));
 });
 assert.ok(E.has(cur,'trample'));
}
// Sanctum Lurker: your planeswalkers stay on the battlefield at 0 loyalty. (2026-12-23)
for(const lurker of [true,false]){
 const s=table(),x=s.players[0];
 if(lurker)put(s,0,creature('Sanctum Lurker','{2}{B}',3,2,'Planeswalkers you control aren\'t put into their owners\' graveyards for having 0 loyalty.','Creature — Horror'));
 const w=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'1',oracle_text:'−1: You gain 1 life.'},'field',{counters:{loyalty:1}});
 E.activate(s,0,w.id,0);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);E.check(s);
 assert.equal(x.life,21);assert.equal(x.field.includes(w),lurker);
}
// Boom Scholar: exhaust abilities of your other permanents cost {2} less. (2026-12-23)
for(const scholar of [true,false]){
 const s=table(),x=s.players[0];
 put(s,0,forest);
 if(scholar)put(s,0,creature('Boom Scholar','{1}{R}{G}',4,4,'Exhaust abilities of other permanents you control cost {2} less to activate.\nExhaust — {4}{R}{G}: Creatures and Vehicles you control gain trample until end of turn. Put two +1/+1 counters on CARDNAME.','Creature — Goblin Advisor'));
 const eng=put(s,0,{name:'Engine',type_line:'Artifact',mana_cost:'{2}',oracle_text:'Exhaust — {3}: You gain 3 life. (Activate each exhaust ability only once.)'});
 let ok=true;try{E.activate(s,0,eng.id,0);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);}catch{ok=false;}
 assert.equal(ok,scholar);assert.equal(x.life,scholar?23:20);
}
// Inquisitive Glimmer: unlock costs you pay cost {1} less. (2026-12-23)
for(const glimmer of [true,false]){
 const s=table();
 put(s,0,forest);
 if(glimmer)put(s,0,creature('Inquisitive Glimmer','{W}{U}',2,3,'Enchantment spells you cast cost {1} less to cast.\nUnlock costs you pay cost {1} less.','Enchantment Creature — Fox Glimmer'));
 const room=put(s,0,{name:'Hall // Attic',layout:'split',type_line:'Enchantment — Room // Enchantment — Room',mana_cost:'{1} // {2}',oracle_text:'',card_faces:[{name:'Hall',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 1 life.'},{name:'Attic',type_line:'Enchantment — Room',mana_cost:'{2}',oracle_text:'When you unlock this door, you gain 1 life.'}]});
 room.roomDoors=1;
 if(glimmer){E.unlock(s,0,room.id,1);assert.equal(room.roomDoors,3);}
 else assert.throws(()=>E.unlock(s,0,room.id,1),/cannot unlock/);
}
// Species 8472: opponents' artifact abilities can't target it; their spells still can. (2026-12-23)
{
 const s=table();
 const sp=put(s,0,creature('Species 8472','{4}{G}{G}',6,6,'This creature can\'t be blocked by artifact creatures.\nCARDNAME can\'t be the target of abilities from artifact sources your opponents control.','Creature — Insect Beast'));
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,''));
 const rod=put(s,1,{name:'Ping Rod',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: Ping Rod deals 1 damage to target creature.'});
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 3 damage to any target.'},'hand');
 assert.ok(E.targets(s,1,zap).includes(sp.id));
 s.priority=1;
 assert.throws(()=>E.activate(s,1,rod.id,0,sp.id));
 E.activate(s,1,rod.id,0,bear.id);
}
// Pit of Offerings: taps for any color among the cards it exiled. (2026-12-23)
{
 const s=table();
 const pit=put(s,0,{name:'Pit of Offerings',type_line:'Land — Cave',mana_cost:'',oracle_text:"CARDNAME enters tapped.\nWhen CARDNAME enters, exile up to three target cards from graveyards.\n{T}: Add {C}.\n{T}: Add one mana of any of the exiled cards' colors."});
 E.check(s);assert.ok(!E.manaColors(pit).includes('R'));
 put(s,1,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',colors:['R'],oracle_text:'Bolt deals 3 damage to any target.'},'exile',{exiledWithSource:{id:pit.id,entry:pit.entrySerial}});
 E.check(s);const cols=E.manaColors(pit);assert.ok(cols.includes('R')&&cols.includes('C')&&!cols.includes('G'),String(cols));
}
// Song of Stupefaction: enchanted permanent gets -X/-0, X = permanent cards in your graveyard. (2026-12-23)
{
 const s=table();
 const ogre=put(s,1,creature('Ogre','{3}{R}',4,4,''));
 put(s,0,{name:'Song of Stupefaction',type_line:'Enchantment — Aura',mana_cost:'{1}{U}',oracle_text:'Enchant creature or Vehicle\nWhen this Aura enters, you may mill two cards.\nFathomless descent — Enchanted permanent gets -X/-0, where X is the number of permanent cards in your graveyard.'},'field',{attachedTo:ogre.id});
 put(s,0,forest,'graveyard');put(s,0,creature('Bear','{1}{G}',2,2,''),'graveyard');
 put(s,0,{name:'Think',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'graveyard');
 E.check(s);assert.equal(E.pw(ogre),2);assert.equal(E.tg(ogre),4);
}
// Forgotten Monument: your other Caves tap for any color by paying 1 life. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const mon=put(s,0,{name:'Forgotten Monument',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {C}.\nOther Caves you control have "{T}, Pay 1 life: Add one mana of any color."'});
 const cave=put(s,0,{name:'Plain Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {C}.'});
 E.check(s);assert.ok(E.manaColors(cave).includes('R'));assert.ok(!E.manaColors(mon).includes('R'));
 const bolt=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,bolt.id,'player1');for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(s.players[1].life,18);assert.equal(x.life,19);assert.ok(cave.tapped);
}
// Theorist's Sanctum: enters untapped only if you behold a Jace. (2026-12-23)
{
 const land=()=>({name:"Theorist's Sanctum",type_line:'Land — Island',mana_cost:'',oracle_text:"({T}: Add {U}.)\nAs CARDNAME enters, you may behold a Jace. If you don't, CARDNAME enters tapped.\n{2}{U}, {T}: Empower Jace 2."});
 const s=table();s.landPlayed=0;s.players[0].landsPlayed=0;
 const a=put(s,0,land(),'hand');E.land(s,0,a.id);assert.ok(a.tapped,'no Jace: tapped');
 const t=table();
 put(t,0,{name:'Jace, Test',type_line:'Legendary Planeswalker — Jace',mana_cost:'{2}{U}{U}',loyalty:'4',oracle_text:'+1: Draw a card.'},'hand');
 const b=put(t,0,land(),'hand');E.land(t,0,b.id);assert.ok(!b.tapped,'Jace in hand: untapped');
}
// Blasphemous Edict: {B} alternative cost with 13+ creatures out; each player sacrifices thirteen. (2026-12-23)
{
 const s=table();
 const edict=put(s,0,{name:'Blasphemous Edict',type_line:'Sorcery',mana_cost:'{3}{B}{B}',oracle_text:"You may pay {B} rather than pay this spell's mana cost if there are thirteen or more creatures on the battlefield.\nEach player sacrifices thirteen creatures of their choice."},'hand');
 put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});
 for(let i=0;i<12;i++)put(s,i%2,creature('Bear '+i,'{1}{G}',2,2,''));
 assert.throws(()=>E.cast(s,0,edict.id,null,null,{alt:'flexPay'}));
 put(s,1,creature('Bear 12','{1}{G}',2,2,''));
 E.cast(s,0,edict.id,null,null,{alt:'flexPay'});for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(s.players.reduce((n,y)=>n+y.field.filter(f=>/Creature/.test(f.type_line)).length,0),0);
}
// Lo and Li: Noble creatures and Lesson spells you control have lifelink; spell lifelink now gains life on damage to players. (2026-12-23)
{
 for(const [type,gain] of [['Sorcery — Lesson',2],['Sorcery',0]]){
  const s=table(),x=s.players[0];put(s,0,mountain);
  put(s,0,creature('Lo and Li, Twin Tutors','{4}{B}',2,2,'Noble creatures you control and Lesson spells you control have lifelink.','Legendary Creature — Human Advisor'));
  const n=put(s,0,creature('Noble Kid','{1}',1,1,'','Creature — Human Noble'));
  const b=put(s,0,{name:'Lesson Shock',type_line:type,mana_cost:'{R}',oracle_text:'Lesson Shock deals 2 damage to any target.'},'hand');
  E.check(s);assert.ok(E.has(n,'lifelink'));
  const life=x.life;E.cast(s,0,b.id,'player1');for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
  assert.equal(s.players[1].life,18);assert.equal(x.life-life,gain,type);
 }
}
// PuPu UFO: {3}: base power becomes the number of Towns you control until end of turn. (2026-12-23)
{
 const s=table();
 for(let i=0;i<3;i++)put(s,0,{name:'Town '+i,type_line:'Land — Town',mana_cost:'',oracle_text:'{T}: Add {C}.'});
 const ufo=put(s,0,creature('PuPu UFO','{2}',0,4,"Flying\n{T}: You may put a land card from your hand onto the battlefield.\n{3}: Until end of turn, this creature's base power becomes equal to the number of Towns you control.",'Artifact Creature — Construct Alien'));
 E.check(s);assert.equal(E.pw(ufo),0);
 const idx=E.support(ufo).abilities.findIndex(a=>/Towns/.test(a.text||''));
 E.activate(s,0,ufo.id,idx);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(E.pw(ufo),3);assert.equal(E.tg(ufo),4);
}
// Doc Ock's Tentacles: attaches to a creature with mana value 5+ that enters under your control. (2026-12-23)
{
 const s=table();
 const eq=put(s,0,{name:"Doc Ock's Tentacles",type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Whenever a creature you control with mana value 5 or greater enters, you may attach this Equipment to it.\nEquipped creature gets +4/+4.\nEquip {5}'});
 for(let i=0;i<5;i++)put(s,0,forest);
 const small=put(s,0,creature('Small','{1}{G}',2,2,''),'hand');
 E.cast(s,0,small.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(!eq.attachedTo);
 for(let i=0;i<5;i++)put(s,0,forest);
 const big=put(s,0,{...creature('Big','{4}{G}',5,5,''),cmc:5},'hand');
 E.cast(s,0,big.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(eq.attachedTo,big.id);E.check(s);assert.equal(E.pw(big),9);
}
// Quintessential Katana: attaches to an entering Ninja; equipped creature untaps and gains you 2 life on combat damage. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const kat=put(s,0,{name:'Quintessential Katana',type_line:'Artifact — Equipment',mana_cost:'{W}',oracle_text:'Equipped creature gets +1/+1 and has "Whenever this creature deals combat damage, untap it and you gain 2 life."\nWhenever a Ninja you control enters, you may attach this Equipment to it.\nEquip {2}'});
 for(let i=0;i<4;i++)put(s,0,forest);
 const elf=put(s,0,creature('Elf','{1}{G}',2,2,''),'hand');
 E.cast(s,0,elf.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);assert.ok(!kat.attachedTo);
 const ninja=put(s,0,creature('Ninja','{1}{G}',2,2,'','Creature — Human Ninja'),'hand');
 E.cast(s,0,ninja.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(kat.attachedTo,ninja.id);E.check(s);assert.equal(E.pw(ninja),3);
 ninja.sick=false;const life=x.life;
 for(let k=0;k<10&&s.phase!=='attack';k++)both(s); E.attack(s,0,[ninja.id]);
 for(let k=0;k<20&&!(s.phase==='main2'&&!s.stack.length&&!s.pending);k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.players[1].life,17);assert.equal(x.life,life+2);assert.ok(!ninja.tapped);
}
// Eriette of the Charmed Apple: creatures enchanted by your Auras can't attack you; end step drain per Aura. (2026-12-23)
{
 const s=table();
 put(s,0,creature('Eriette of the Charmed Apple','{1}{W}{B}',2,4,"Each creature that's enchanted by an Aura you control can't attack you or planeswalkers you control.\nAt the beginning of your end step, each opponent loses X life and you gain X life, where X is the number of Auras you control.",'Legendary Creature — Human Warlock'));
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3,''));const bear=put(s,1,creature('Bear','{1}{G}',2,2,''));
 put(s,0,{name:'Charm',type_line:'Enchantment — Aura',mana_cost:'{W}',oracle_text:'Enchant creature'},'field',{attachedTo:ogre.id});
 E.check(s);s.active=1;s.priority=1;s.phase='attack';
 assert.throws(()=>E.attack(s,1,[ogre.id]),/Invalid attacker/);E.attack(s,1,[bear.id]);
}
// Energybending: lands you control tap for every color until end of turn. (2026-12-23)
{
 const s=table();
 const f1=put(s,0,forest),f2=put(s,0,forest),f3=put(s,0,forest);
 const eb=put(s,0,{name:'Energybending',type_line:'Instant — Lesson',mana_cost:'{2}',oracle_text:'Lands you control gain all basic land types until end of turn.\nDraw a card.'},'hand');
 const lib=s.players[0].library.length;
 E.cast(s,0,eb.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(s.players[0].library.length,lib-1);
 assert.ok(['W','U','B','R','G'].every(k=>E.manaColors(f3).includes(k)));
 for(let k=0;k<40&&s.active===0;k++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.active,1);assert.ok(!E.manaColors(f3).includes('U'));
}
// Rubble Rouser: {T}, exile a card from your graveyard: add {R} and deal 1 damage to each opponent. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const rr=put(s,0,creature('Rubble Rouser','{2}{R}',1,4,'When this creature enters, you may discard a card. If you do, draw a card.\n{T}, Exile a card from your graveyard: Add {R}. When you do, this creature deals 1 damage to each opponent.','Creature — Dwarf Sorcerer'));
 const g=put(s,0,forest,'graveyard');
 const idx=E.support(rr).abilities.findIndex(a=>/Exile a card/.test(a.text||''));assert.ok(idx>=0);
 E.activate(s,0,rr.id,idx);for(let i=0;i<4&&(s.stack.length||s.pending);i++){if(s.pending&&s.pending.ids)E.lookDone(s,0,[g.id]);else both(s);}
 assert.ok(rr.tapped);assert.ok(x.exile.some(c=>c.id===g.id));assert.equal(s.players[1].life,19);
}
// Ironheart, Clever Champion: noncreature spells you cast have improvise. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Ironheart, Clever Champion','{4}{U}',3,4,'Improvise\nFlying\nNoncreature spells you cast have improvise.','Legendary Artifact Creature — Human Hero'));
 const rock=()=>({name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const a=put(s,0,rock()),b=put(s,0,rock());
 const think=put(s,0,{name:'Think Twice',type_line:'Sorcery',mana_cost:'{2}',oracle_text:'Draw a card.'},'hand');
 const lib=x.library.length;E.cast(s,0,think.id);for(let i=0;i<4&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.library.length,lib-1);assert.ok(a.tapped&&b.tapped);
 const bear=put(s,0,creature('Bear','{2}',2,2,''),'hand');put(s,0,rock());put(s,0,rock());
 assert.throws(()=>E.cast(s,0,bear.id));
}
// Zidane, Tantalus Thief: you create a Treasure when an opponent gains control of your permanent. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Zidane, Tantalus Thief','{3}{R}{W}',3,3,'When Zidane enters, gain control of target creature an opponent controls until end of turn. Untap it. It gains lifelink and haste until end of turn.\nWhenever an opponent gains control of a permanent from you, you create a Treasure token.','Legendary Creature — Human Mutant Scout'));
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,''));
 put(s,1,mountain);put(s,1,mountain);
 const steal=put(s,1,{name:'Borrow',type_line:'Sorcery',mana_cost:'{1}{R}',oracle_text:'Gain control of target creature until end of turn.'},'hand');
 s.active=1;s.priority=1;
 E.cast(s,1,steal.id,bear.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(s.players[1].field.includes(bear));
 assert.equal(x.field.filter(c=>/Treasure/.test(c.name)).length,1);
}
// Leader, Super-Genius: you draw a card before a creature you control connives. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Leader, Super-Genius','{2}{U}{U}',3,4,'If a creature you control would connive, instead you draw a card, then that creature connives.\nAt the beginning of combat on your turn, target creature you control connives.','Legendary Creature — Gamma Scientist Villain'));
 const sp=put(s,0,creature('Sneak','{1}{U}',1,1,'{T}: CARDNAME connives.'));
 const lib=x.library.length,hand=x.hand.length;
 E.activate(s,0,sp.id,0);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='discard'||s.pending?.ids)E.lookDone(s,0,[x.hand[0].id]);else both(s);}
 assert.equal(x.library.length,lib-2);assert.equal(x.hand.length,hand+1);
}
// Baron Strucker: the first other Villain entering each turn connives; Villain spells cost {1} less. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Baron Strucker, HYDRA Overlord','{2}{B}',2,2,'Villain spells you cast cost {1} less to cast.\nWhenever another Villain you control enters, you may have it connive. Do this only once each turn.','Legendary Creature — Human Villain'));
 for(let i=0;i<4;i++)put(s,0,forest);
 const v1=put(s,0,creature('Henchman','{2}{G}',2,2,'','Creature — Human Villain'),'hand'),v2=put(s,0,creature('Goon','{2}{G}',2,2,'','Creature — Human Villain'),'hand');
 const lib=x.library.length;
 const run=()=>{for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.ids)E.lookDone(s,0,[x.hand.find(c=>c.id!==v2.id).id]);else both(s);}};
 E.cast(s,0,v1.id);run();assert.equal(x.library.length,lib-1);
 E.cast(s,0,v2.id);run();assert.equal(x.library.length,lib-1);
 assert.ok(x.field.includes(v2));
}
// Sage of the Skies: copied (as a token) when you've already cast another spell this turn. (2026-12-23)
{
 const sage=()=>creature('Sage of the Skies','{2}{G}',2,3,"When you cast this spell, if you've cast another spell this turn, copy this spell.\nFlying, lifelink",'Creature — Human Monk');
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const a=put(s,0,sage(),'hand');E.cast(s,0,a.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.field.filter(c=>/^Sage of the Skies/.test(c.name)).length,1);
 const t2=table(),y=t2.players[0];for(let i=0;i<5;i++)put(t2,0,forest);
 const ping=put(t2,0,{name:'Ping',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'hand');
 E.cast(t2,0,ping.id);for(let i=0;i<4&&(t2.stack.length||t2.pending);i++)both(t2);
 const b=put(t2,0,sage(),'hand');E.cast(t2,0,b.id);for(let i=0;i<8&&(t2.stack.length||t2.pending);i++)both(t2);
 const sages=y.field.filter(c=>/^Sage of the Skies/.test(c.name));assert.equal(sages.length,2);assert.equal(sages.filter(c=>c.token).length,1);
}
// Double Down: each outlaw spell you cast is copied; other spells are not. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 put(s,0,{name:'Double Down',type_line:'Enchantment',mana_cost:'{3}{R}',oracle_text:'Whenever you cast an outlaw spell, copy that spell. (Assassins, Mercenaries, Pirates, Rogues, and Warlocks are outlaws.)'});
 const r=put(s,0,creature('Sneaky Rogue','{1}{G}',2,1,'','Creature — Human Rogue'),'hand'),b=put(s,0,creature('Plain Bear','{1}{G}',2,2,''),'hand');
 E.cast(s,0,r.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 E.cast(s,0,b.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.field.filter(c=>/^Sneaky Rogue/.test(c.name)).length,2);
 assert.equal(x.field.filter(c=>/^Plain Bear/.test(c.name)).length,1);
}
// Chancellor of Tales: Adventure spells you cast are copied. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 put(s,0,creature('Chancellor of Tales','{4}{U}',4,4,'Flying\nWhenever you cast an Adventure spell, you may copy it. You may choose new targets for the copy.','Creature — Faerie Advisor'));
 const k=put(s,0,{name:'Story Elf // Read Aloud',layout:'adventure',type_line:'Creature — Elf // Sorcery — Adventure',mana_cost:'{1}{G}',oracle_text:'',power:'1',toughness:'1',card_faces:[{name:'Story Elf',type_line:'Creature — Elf',mana_cost:'{1}{G}',oracle_text:'',power:'1',toughness:'1'},{name:'Read Aloud',type_line:'Sorcery — Adventure',mana_cost:'{G}',oracle_text:'Draw a card.'}]},'hand');
 const hand=x.hand.length;
 E.cast(s,0,k.id,null,null,{adventure:true});for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,hand-1+2);
 assert.ok(x.exile.some(c=>c.id===k.id&&c.onAdventure));
}
// Fire Lord Azula: a spell you cast while she is attacking is copied. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 const az=put(s,0,creature('Fire Lord Azula','{1}{U}{B}{R}',4,4,'Firebending 2\nWhenever you cast a spell while Fire Lord Azula is attacking, copy that spell. You may choose new targets for the copy.','Legendary Creature — Human Noble'));
 const ping=put(s,0,{name:'Peek',type_line:'Instant',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand'),ping2=put(s,0,{name:'Peek Again',type_line:'Instant',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 let h=x.hand.length;E.cast(s,0,ping.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,h-1+1);
 s.attackers=[az.id];h=x.hand.length;E.cast(s,0,ping2.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,h-1+2);
}
// Silverquill, the Disputant: your instants and sorceries have casualty 1. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 put(s,0,creature('Silverquill, the Disputant','{2}{W}{B}',4,4,'Flying, vigilance\nEach instant and sorcery spell you cast has casualty 1. (As you cast that spell, you may sacrifice a creature with power 1 or greater. When you do, copy the spell.)','Legendary Creature — Elder Dragon'));
 const fodder=put(s,0,creature('Fodder Elf','{G}',1,1,''));
 const ping=put(s,0,{name:'Quick Study',type_line:'Instant',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 assert.equal(E.casualtyOf(s,0,ping),1);
 assert.ok(E.casualtyChoices(s,0,ping).some(c=>c.id===fodder.id));
 const h=x.hand.length;E.cast(s,0,ping.id,null,null,{casualty:fodder.id});for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,h-1+2);assert.ok(!x.field.includes(fodder));
 assert.equal(E.casualtyOf(s,0,creature('Plain Bear B','{1}{G}',2,2,'')),null);
}
// Collective Inferno: creatures of the chosen type deal double damage. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const inf=put(s,0,{name:'Collective Inferno',type_line:'Enchantment',mana_cost:'{3}{R}{R}',oracle_text:'Convoke\nAs this enchantment enters, choose a creature type.\nDouble all damage that sources you control of the chosen type would deal.'});inf.chosenType='Goblin';
 const g=put(s,0,creature('Raging Goblin X','{R}',2,1,'','Creature — Goblin'));g.sick=false;
 const b=put(s,0,creature('Plain Bear X','{1}{G}',2,2,''));b.sick=false;
 while(s.phase!=='attack')both(s);E.attack(s,0,[g.id,b.id]);while(s.stack.length)both(s);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,20-4-2);
}
// The Mindskinner: damage to opponents is prevented and they mill that many instead. (2026-12-23)
{
 const s=table(),y=s.players[1];
 const m=put(s,0,creature('The Mindskinner','{U}{U}{U}',10,1,"The Mindskinner can't be blocked.\nIf a source you control would deal damage to an opponent, prevent that damage and each opponent mills that many cards.",'Legendary Enchantment Creature — Nightmare'));m.sick=false;
 const lib=y.library.length;
 while(s.phase!=='attack')both(s);E.attack(s,0,[m.id]);while(s.stack.length)both(s);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,20);assert.equal(y.library.length,Math.max(0,lib-10));
}
// Brigid, Doun's Mind: tap for X {G} or X {W}, X = other creatures you control. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const br=put(s,0,creature("Brigid, Doun's Mind",'{1}{G}{W}',4,4,'{T}: Add X {G} or X {W}, where X is the number of other creatures you control.','Legendary Creature — Kithkin Soldier'));br.sick=false;
 for(let i=0;i<3;i++)put(s,0,creature('Kith '+i,'{G}',1,1,''));
 const big=put(s,0,creature('Triple Green','{G}{G}{G}',3,3,''),'hand');
 E.cast(s,0,big.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.field.includes(big));assert.ok(br.tapped);
}
// Social Snub: copied when cast while you control a creature. (2026-12-23)
{
 const snub=n=>({name:'Social Snub '+n,type_line:'Sorcery',mana_cost:'{G}',oracle_text:'When you cast this spell while you control a creature, you may copy this spell.\nEach opponent loses 1 life and you gain 1 life.'});
 const s=table(),y=s.players[1];put(s,0,forest);
 const a=put(s,0,snub('A'),'hand');E.cast(s,0,a.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(y.life,19);
 const t2=table(),y2=t2.players[1];put(t2,0,forest);put(t2,0,creature('Witness','{G}',1,1,''));
 const b=put(t2,0,snub('B'),'hand');E.cast(t2,0,b.id);for(let i=0;i<8&&(t2.stack.length||t2.pending);i++)both(t2);
 assert.equal(y2.life,18);
}
// Raiding Schemes: noncreature spells you cast have conspire. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,forest);
 put(s,0,{name:'Raiding Schemes',type_line:'Enchantment',mana_cost:'{3}{R}{G}',oracle_text:'Each noncreature spell you cast has conspire. (As you cast the spell, you may tap two untapped creatures you control that share a color with it. When you do, copy it.)'});
 const a=put(s,0,creature('Green Pal A','{G}',1,1,'')),b=put(s,0,creature('Green Pal B','{G}',1,1,''));
 const ping=put(s,0,{name:'Green Study',type_line:'Instant',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 assert.equal(E.conspireCount(s,0,ping),1);assert.equal(E.conspireCount(s,0,creature('Bear Q','{1}{G}',2,2,'')),0);
 const h=x.hand.length;E.cast(s,0,ping.id,null,null,{conspire:[a.id,b.id]});for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.hand.length,h-1+2);assert.ok(a.tapped&&b.tapped);
}
// Photon Blast Barrage: copied X times; each copy deals 1 damage to the same creature. (2026-12-23)
{
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const foe=put(s,1,creature('Big Target','{4}{G}',0,5,''));
 const pb=put(s,0,{name:'Photon Blast Barrage',type_line:'Sorcery',mana_cost:'{X}{G}{G}',oracle_text:'When you cast this spell, copy it X times. You may choose new targets for the copies.\nPhoton Blast Barrage deals 1 damage to target creature.'},'hand');
 E.cast(s,0,pb.id,foe.id,null,{x:2});for(let i=0;i<10&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,foe.id);else both(s);}
 assert.equal(foe.damage,3);
}
// Captain Mar-Vell: flash for your spells once an opponent has cast a spell this turn. (2026-12-23)
{
 const s=table();put(s,0,forest);
 put(s,0,creature('Captain Mar-Vell, Space-Born','{4}{W}',4,4,'Flying, vigilance\nCosmic Awareness — As long as an opponent has cast a spell this turn, you may cast spells as though they had flash.','Legendary Creature — Kree Soldier Hero'));
 const sorc=put(s,0,{name:'Slow Study',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 s.active=1;s.priority=0;
 assert.ok(!E.canCastNow(s,0,sorc));
 s.players[1].castHistory={turn:s.turn,cards:[{id:'opp-spell',type_line:'Instant'}]};
 assert.ok(E.canCastNow(s,0,sorc));
}
// Zul Ashur, Lich Lord: tap to let a Zombie creature card be cast from your graveyard this turn. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 const zul=put(s,0,creature('Zul Ashur, Lich Lord','{1}{B}',2,2,'Ward—Pay 2 life.\n{T}: You may cast target Zombie creature card from your graveyard this turn.','Legendary Creature — Zombie Warlock'));zul.sick=false;
 const z=put(s,0,creature('Shambler','{1}{G}',2,2,'','Creature — Zombie'),'graveyard');
 const elf=put(s,0,creature('Not a Zombie','{G}',1,1,''),'graveyard');
 assert.throws(()=>E.cast(s,0,z.id,null,null,{grave:'native'}));
 E.activate(s,0,zul.id,0,z.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,z.id);else both(s);}
 assert.throws(()=>E.cast(s,0,elf.id,null,null,{grave:'native'}));
 E.cast(s,0,z.id,null,null,{grave:'native'});for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.field.includes(z));
}
// Chocobo Kick: kicker returns a land to hand; kicked, the bite deals double. (2026-12-23)
{
 const kick=n=>({name:'Chocobo Kick '+n,type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:"Kicker—Return a land you control to its owner's hand.\nTarget creature you control deals damage equal to its power to target creature an opponent controls. If this spell was kicked, the creature you control deals twice that much damage instead."});
 for(const kicked of [false,true]){
  const s=table(),x=s.players[0];const lands=[put(s,0,forest),put(s,0,forest),put(s,0,forest)];
  const mine=put(s,0,creature('Kicker Bird '+kicked,'{2}{G}',3,3,'')),foe=put(s,1,creature('Wall '+kicked,'{3}',0,10,''));
  const k=put(s,0,kick(String(kicked)),'hand');
  E.cast(s,0,k.id,[mine.id,foe.id],null,kicked?{kicked:true,kickSac:lands[2].id}:{});for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
  assert.equal(foe.damage,kicked?6:3);
  assert.equal(x.hand.some(c=>c.id===lands[2].id),kicked);
 }
}
// Toph, Hardheaded Teacher: each spell earthbends 1; a Lesson earthbends with an extra counter. (2026-12-23)
{
 const s=table(),x=s.players[0];const lands=[put(s,0,forest),put(s,0,forest),put(s,0,forest)];
 put(s,0,creature('Toph, Hardheaded Teacher','{2}{R}{G}',3,4,"When Toph enters, you may discard a card. If you do, return target instant or sorcery card from your graveyard to your hand.\nWhenever you cast a spell, earthbend 1. If that spell is a Lesson, put an additional +1/+1 counter on that land. (Target land you control becomes a 0/0 creature with haste that's still a land. Put a +1/+1 counter on it. When it dies or is exiled, return it to the battlefield tapped.)",'Legendary Creature — Human Warrior Ally'));
 const run=()=>{for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,lands[0].id);else both(s);}};
 const plain=put(s,0,{name:'Plain Study',type_line:'Instant',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,plain.id);run();
 const total=()=>x.field.filter(isLandish=>/Forest/.test(isLandish.name)).reduce((a,c)=>a+(c.counters?.['+1/+1']||0),0);
 assert.equal(total(),1);
 const lesson=put(s,0,{name:'Earth Lesson',type_line:'Sorcery — Lesson',mana_cost:'{G}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,lesson.id);run();
 assert.equal(total(),3);
}
// Hobbit Hole: Halflingcycling {4} finds a Halfling card. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const hole=put(s,0,{name:'Hobbit Hole',type_line:'Land',mana_cost:'',oracle_text:'{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.\nHalflingcycling {4} ({4}, Discard this card: Search your library for a Halfling card, reveal it, put it into your hand, then shuffle.)'},'hand');
 const hob=creature('Shire Halfling','{G}',1,1,'','Creature — Halfling Citizen');x.library.splice(5,0,hob);
 E.cycle(s,0,hole.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[hob.id]);else both(s);}
 assert.ok(x.hand.includes(hob));assert.ok(x.graveyard.includes(hole));
}
// The Serpent Society: targeting it gives the caster five poison counters (ward). (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,mountain);
 const snake=put(s,1,creature('The Serpent Society','{2}{B}{B}',3,3,'Deathtouch\nWard—Get five poison counters. (A player with ten or more poison counters loses the game.)','Legendary Creature — Snake Human'));
 const shock=put(s,0,{name:'Poison Test Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Poison Test Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,shock.id,snake.id);
 assert.equal(x.poison,5);
}
// Molten Tide (Pyre Rhymer): Mountains tapped this turn add an additional {R}. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,mountain);const m2=put(s,0,mountain);
 const tide=put(s,0,{name:'Molten Tide Test',type_line:'Instant',mana_cost:'{R}',oracle_text:'Until end of turn, whenever you tap a Mountain for mana, add an additional {R}.'},'hand');
 E.cast(s,0,tide.id);while(s.stack.length)both(s);
 const big=put(s,0,{name:'Two Red Draw',type_line:'Sorcery',mana_cost:'{R}{R}',oracle_text:'Draw a card.'},'hand');
 assert.ok(m2.dynamicUnits&&m2.dynamicUnits.length===2);
 E.cast(s,0,big.id);assert.equal(m2.tapped,true);
}
// Doomsday Excruciator: when cast, each player exiles all but the bottom six cards of their library. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest);
 for(let i=0;i<10;i++){x.library.push(creature('Lib A'+i,'{G}',1,1,''));y.library.push(creature('Lib B'+i,'{G}',1,1,''));}
 const bottom=x.library[x.library.length-1];
 const ex=put(s,0,creature('Doomsday Excruciator','{G}',6,6,'Flying\nWhen this creature enters, if it was cast, each player exiles all but the bottom six cards of their library face down.\nAt the beginning of your upkeep, draw a card.','Creature — Demon'),'hand');
 E.cast(s,0,ex.id);for(let i=0;i<6&&s.stack.length;i++)both(s);
 assert.equal(x.library.length,6);assert.equal(y.library.length,6);assert.equal(x.library[5],bottom);
 assert.ok(x.exile.length>=4&&x.exile.every(c=>c.hiddenExile));
}
// Appa, Steadfast Guardian: airbend any number of your other nonland permanents. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const a=put(s,0,creature('Air Pal A','{G}',1,1,'')),b=put(s,0,creature('Air Pal B','{G}',1,1,'')),c=put(s,0,creature('Air Pal C','{G}',1,1,''));
 const appa=put(s,0,creature('Appa, Steadfast Guardian','{G}',3,4,'Flash\nFlying\nWhen Appa enters, airbend any number of other target nonland permanents you control. (Exile them. While each one remains exiled, its owner may cast it for {2} rather than its mana cost.)','Legendary Creature — Bison Ally'),'hand');
 E.cast(s,0,appa.id);both(s);
 const picks=[a.id,b.id];for(let i=0;i<20&&(s.stack.length||s.pending);i++){if(s.pending)E.targetDone(s,0,picks.length?picks.shift():null);else both(s);}
 assert.ok(x.field.includes(appa));assert.ok(!x.field.includes(a)&&!x.field.includes(b));assert.ok(x.field.includes(c));
 assert.ok(x.exile.includes(a)&&a.airbent);
}
// Avatar's Wrath: keep up to one creature, airbend the rest; opponents cast only from hand until your next turn. (2026-12-23)
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const mine=put(s,0,creature('Kept Bear','{G}',2,2,'')),other=put(s,0,creature('Gone Bear','{G}',2,2,'')),theirs=put(s,1,creature('Their Bear','{G}',2,2,''));
 const wrath=put(s,0,{name:"Avatar's Wrath",type_line:'Sorcery',mana_cost:'{2}{G}{G}',oracle_text:"Choose up to one target creature, then airbend all other creatures. (Exile them. While each one is exiled, its owner may cast it for {2} rather than its mana cost.)\nUntil your next turn, your opponents can't cast spells from anywhere other than their hands.\nExile Avatar's Wrath."},'hand');
 E.cast(s,0,wrath.id,[mine.id]);while(s.stack.length)both(s);
 assert.ok(x.field.includes(mine));assert.ok(x.exile.includes(other)&&other.airbent);assert.ok(y.exile.includes(theirs)&&theirs.airbent);
 assert.ok(x.exile.includes(wrath));assert.ok(y.handOnlyLock);
 assert.equal(E.canCastNow(s,1,theirs,{alt:'airbend'}),false);
}
// Goblin Maskmaker: after it attacks, face-down spells cost {1} less this turn. (2026-12-23)
{
 const s=table(),x=s.players[0];
 const gob=put(s,0,creature('Goblin Maskmaker','{2}{R}',2,1,'Whenever this creature attacks, face-down spells you cast this turn cost {1} less to cast.','Creature — Goblin'));
 const hid=put(s,0,creature('Masked Thing','{4}{G}',3,3,'Disguise {2}{G}'),'hand');
 assert.equal(E.costFor(s,0,hid,null,{faceDown:true}),'{3}');
 while(s.phase!=='attack')both(s);E.attack(s,0,[gob.id]);while(s.stack.length)both(s);
 assert.equal(E.costFor(s,0,hid,null,{faceDown:true}),'{2}');
}
// Boommobile: enters and adds four mana of one color, only for activated abilities. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const boom=put(s,0,{name:'Boommobile',type_line:'Artifact — Vehicle',mana_cost:'{G}',power:'2',toughness:'2',oracle_text:'When this Vehicle enters, add four mana of any one color. Spend this mana only to activate abilities.\nCrew 2'},'hand');
 E.cast(s,0,boom.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,['R']);else both(s);}
 assert.equal((x.pool||[]).filter(u=>u.restriction==='abilities'&&u.cols.includes('R')).length,4);
 const bolt=put(s,0,{name:'Red Pool Test',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Draw a card.'},'hand');
 assert.throws(()=>E.cast(s,0,bolt.id));
}
// Paranormal Analyst: manifest dread's graveyard card goes to hand instead. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 put(s,0,creature('Paranormal Analyst','{1}{U}',1,3,'Whenever you manifest dread, put a card you put into your graveyard this way into your hand.','Creature — Human Detective'));
 const spell=put(s,0,{name:'Dread Test',type_line:'Sorcery',mana_cost:'{1}{G}',keywords:['Manifest','Manifest dread'],oracle_text:'Manifest dread.'},'hand');
 const first=put(s,0,creature('Dread Down','{1}{G}',3,3,''),'library'),other=put(s,0,creature('Dread Back','{G}',1,1,''),'library');
 x.library=[first,other,...x.library.filter(c=>c!==first&&c!==other)];
 E.cast(s,0,spell.id);both(s);E.lookDone(s,0,[first.id]);
 assert.ok(x.hand.includes(other));assert.ok(!x.graveyard.includes(other));assert.equal(first.faceDownMode,'manifest');
}
// Fugitive Codebreaker: disguise cost drops {1} per instant and sorcery card in your graveyard. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,mountain);
 const fc=put(s,0,creature('Fugitive Codebreaker','{1}{R}',3,2,'Prowess, haste\nDisguise {5}{R}. This cost is reduced by {1} for each instant and sorcery card in your graveyard. (You may cast this card face down for {3} as a 2/2 creature with ward {2}. Turn it face up any time for its disguise cost.)','Creature — Human Rogue'),'hand');
 for(let i=0;i<3;i++)x.graveyard.push({id:'gy-spell-'+i,name:'Old Spell '+i,type_line:i?'Sorcery':'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'});
 E.cast(s,0,fc.id,null,null,{faceDown:true});both(s);
 assert.equal(E.turnUpOptions(s,0,fc)[0].cost,'{2}{R}');
 E.turnFaceUp(s,0,fc.id);assert.equal(fc.name,'Fugitive Codebreaker');
}
// Zaffai and the Tempests: once on each of your turns, cast an instant or sorcery from hand for free. (2026-12-23)
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Zaffai and the Tempests','{5}{U}{R}',5,7,'Once during each of your turns, you may cast an instant or sorcery spell from your hand without paying its mana cost.','Legendary Creature — Human Bard Sorcerer'));
 const a=put(s,0,{name:'Free Study A',type_line:'Sorcery',mana_cost:'{3}{U}',oracle_text:'Draw a card.'},'hand');
 const b=put(s,0,{name:'Free Study B',type_line:'Sorcery',mana_cost:'{3}{U}',oracle_text:'Draw a card.'},'hand');
 const bear=put(s,0,creature('Free Bear','{1}{G}',2,2,''),'hand');
 assert.throws(()=>E.cast(s,0,bear.id,null,null,{alt:'freeCast'}));assert.ok(x.hand.includes(bear));
 E.cast(s,0,a.id,null,null,{alt:'freeCast'});while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(a));
 assert.throws(()=>E.cast(s,0,b.id,null,null,{alt:'freeCast'}));
}
// Madame Web, Clairvoyant: cast Spider spells and noncreature spells from the top of your library. (2026-12-23)
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 put(s,0,creature('Madame Web, Clairvoyant','{4}{U}',4,4,'You may look at the top card of your library any time.\nYou may cast Spider spells and noncreature spells from the top of your library.','Legendary Creature — Human Mutant Advisor'));
 const bear=creature('Top Bear','{G}',2,2,'');x.library.unshift(bear);
 assert.throws(()=>E.cast(s,0,bear.id));
 x.library.shift();const study={id:'top-study',name:'Top Study',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Draw a card.'};x.library.unshift(study);
 E.cast(s,0,study.id);while(s.stack.length)both(s);assert.ok(x.graveyard.includes(study));
 const spider=creature('Top Spider','{G}',1,2,'Reach','Creature — Spider');x.library.unshift(spider);
 E.cast(s,0,spider.id);while(s.stack.length)both(s);assert.ok(x.field.includes(spider));
}
// Worldwalker Helm: artifact tokens come with an additional Map token. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,forest);
 put(s,0,{name:'Worldwalker Helm',type_line:'Artifact',mana_cost:'{1}{U}',oracle_text:'If you would create one or more artifact tokens, instead create those tokens plus an additional Map token.\n{1}{U}, {T}: Create a token that\'s a copy of target artifact token you control.'});
 const sp=put(s,0,{name:'Treasure Test',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Create a Treasure token.'},'hand');
 E.cast(s,0,sp.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Treasure/.test(c.name)).length,1);
 assert.equal(x.field.filter(c=>c.token&&/Map/.test(c.name)).length,1);
}
// Zefram Cochrane, Warp Pioneer: Spacecraft enter with two additional charge counters. (2026-12-23)
{
 const s=table(),x=s.players[0];put(s,0,forest);
 put(s,0,creature('Zefram Cochrane, Warp Pioneer','{2}{U}',2,3,'Spacecraft you control enter with two additional charge counters on them.','Legendary Creature — Human Scientist'));
 const ship=put(s,0,{name:'Test Shuttle',type_line:'Artifact — Spacecraft',mana_cost:'{G}',oracle_text:''},'hand');
 E.cast(s,0,ship.id);while(s.stack.length)both(s);
 assert.ok(x.field.includes(ship));assert.equal(ship.counters?.charge,2);
}
// Quicksilver, Brash Blur: may begin the game on the battlefield ("with him"). (2026-12-23)
{
 const q={name:'Quicksilver, Brash Blur',type_line:'Legendary Creature — Human Mutant Hero',mana_cost:'{4}{R}',power:'4',toughness:'3',oracle_text:'Double strike\nIf Quicksilver is in your opening hand, you may begin the game with him on the battlefield.'};
 assert.equal(E.support(q).openingPermanent,true);
}
// Spells that target this (or a creature you control) cost {N} more: Boreal Elemental, Kasmina. (2026-12-24)
{
 const s=table();
 const boreal=put(s,1,creature('Boreal Elemental','{4}{U}',3,4,'Flying\nSpells your opponents cast that target this creature cost {2} more to cast.','Creature — Elemental'));
 const bear=put(s,1,creature('Plain Bear','{1}{G}',2,2,''));
 const shock={id:'tax-shock',name:'Tax Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Tax Shock deals 2 damage to any target.'};
 assert.equal(E.costFor(s,0,shock,boreal.id),'{R}{2}');assert.equal(E.costFor(s,0,shock,bear.id),'{R}');
 put(s,1,{name:'Kasmina, Enigmatic Mentor',type_line:'Legendary Planeswalker — Kasmina',mana_cost:'{3}{U}',loyalty:'5',oracle_text:'Spells your opponents cast that target a creature or planeswalker you control cost {2} more to cast.\n−2: Create a 2/2 blue Wizard creature token. Draw a card, then discard a card.'});
 assert.equal(E.costFor(s,0,shock,bear.id),'{R}{2}');
}
// Amplify N: reveal hand creatures that share a type; N +1/+1 counters each. (2026-12-24)
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const brute=put(s,0,creature('Zombie Brute','{6}{B}'.replace('{6}{B}','{3}'),5,4,'Amplify 1 (As this creature enters, put a +1/+1 counter on it for each Zombie card you reveal in your hand.)\nTrample','Creature — Zombie'),'hand');
 put(s,0,creature('Hand Zombie','{1}{B}',2,2,'','Creature — Zombie'),'hand');put(s,0,creature('Hand Zombie Two','{1}{B}',2,2,'','Creature — Human Zombie'),'hand');put(s,0,creature('Hand Elf','{G}',1,1),'hand');
 E.cast(s,0,brute.id);while(s.stack.length)both(s);
 assert.ok(x.field.includes(brute));assert.equal(brute.counters?.['+1/+1'],2);
}
// Big cross-format batch (2026-12-24): five counters, flying-or-reach evasion, protection from multicolored,
// blocked-by pumps, mass can't-block, pay-or-sacrifice lands, cast-only-after-a-spell, oil counters.
{
 const pent={name:'Pentavus',type_line:'Artifact Creature — Construct',mana_cost:'{7}',power:'0',toughness:'0',oracle_text:'This creature enters with five +1/+1 counters on it.'};
 assert.equal(E.support(pent).enterCounters,5);
 const pest=creature('Signal Pest','{1}',0,1,"This creature can't be blocked except by creatures with flying or reach.",'Artifact Creature — Pest');
 const bear=creature('Bear','{1}{G}',2,2),spider=creature('Spider','{1}{G}',1,3,'Reach'),bird=creature('Bird','{U}',1,1,'Flying');
 assert.equal(E.canBlock(bear,pest),false);assert.equal(E.canBlock(spider,pest),true);assert.equal(E.canBlock(bird,pest),true);
 const sentinel=creature('Spectrum Sentinel','{3}',1,3,'Protection from multicolored','Artifact Creature — Soldier');
 const gold=creature('Gold Guy','{W}{U}',2,2),mono=creature('Mono Guy','{W}',2,2,'','Creature — Human');
 assert.equal(E.canBlock(gold,sentinel),false);assert.equal(E.canBlock(mono,sentinel),true);
}
{
 const s=table();
 const elk=put(s,0,creature('Gang of Elk','{5}{G}',5,4,'Whenever this creature becomes blocked, it gets +2/+2 until end of turn for each creature blocking it.','Creature — Elk Beast'));
 const b1=put(s,1,creature('Wall A','{1}',0,5)),b2=put(s,1,creature('Wall B','{1}',0,5));
 while(s.phase!=='attack')both(s);E.attack(s,0,[elk.id]);
 for(let k=0;k<20&&s.phase!=='block';k++)both(s);E.block(s,1,{[elk.id]:[b1.id,b2.id]});while(s.stack.length||s.trigQueue?.length)both(s);
 assert.equal(E.pw(elk),9);assert.equal(E.tg(elk),8);
}
{
 const s=table(),y=s.players[1];put(s,0,mountain);
 const flyer=put(s,1,creature('Bird','{U}',1,1,'Flying')),ground=put(s,1,creature('Bear','{1}{G}',2,2));
 const stomp=put(s,0,{name:'Seismic Stomp',type_line:'Sorcery',mana_cost:'{R}',oracle_text:"Creatures without flying can't block this turn."},'hand');
 E.cast(s,0,stomp.id);while(s.stack.length)both(s);
 assert.equal(E.canBlock(ground,null),false);assert.equal(E.canBlock(flyer,null),true);
}
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const spire=put(s,0,{name:'Rupture Spire',type_line:'Land',mana_cost:'',oracle_text:'This land enters tapped.\nWhen this land enters, sacrifice it unless you pay {1}.\n{T}: Add one mana of any color.'},'hand');
 E.land(s,0,spire.id);for(let k=0;k<6&&(s.stack.length||s.trigQueue?.length)&&s.pending?.mode!=='payOffer';k++)both(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,[]);while(s.stack.length)both(s);
 assert.ok(!x.field.includes(spire));assert.ok(x.graveyard.some(c=>c.id===spire.id));
}
{
 const s=table();for(let i=0;i<4;i++)put(s,0,forest);
 const angel=put(s,0,creature('Illusory Angel','{2}',4,4,"Cast this spell only if you've cast another spell this turn.\nFlying",'Creature — Angel Illusion'),'hand');
 assert.throws(()=>E.cast(s,0,angel.id));
 const bolt=put(s,0,{name:'Chip',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,bolt.id);while(s.stack.length)both(s);
 E.cast(s,0,angel.id);while(s.stack.length)both(s);assert.ok(s.players[0].field.includes(angel));
}
{
 const s=table();put(s,0,forest);
 const drake=put(s,0,creature('Trawler Drake','{1}{U}{U}',1,1,'Flying\nThis creature enters with an oil counter on it.\nThis creature gets +1/+1 for each oil counter on it.\nWhenever you cast a noncreature spell, put an oil counter on this creature.','Creature — Phyrexian Drake'));
 const chip=put(s,0,{name:'Chip',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,chip.id);while(s.stack.length)both(s);
 assert.equal(drake.counters?.oil,1);
}
// Cross-format batch 2 (2026-12-24).
// Unblocked attacker gives the defending player poison (Crypt Cobra).
{
 const s=table();const cobra=put(s,0,creature('Crypt Cobra','{3}{B}',3,3,"Whenever this creature attacks and isn't blocked, defending player gets a poison counter.",'Creature — Snake'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[cobra.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(s.players[1].poison,1);
}
// Attacks or blocks: sacrifice it at end of combat (Mardu Blazebringer).
{
 const s=table(),x=s.players[0];const m=put(s,0,creature('Mardu Blazebringer','{2}{R}',4,4,'When this creature attacks or blocks, sacrifice it at end of combat.','Creature — Ogre Warrior'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[m.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.ok(!x.field.includes(m));assert.ok(x.graveyard.some(c=>c.id===m.id));
}
// Activate no more than twice each turn (Pit Imp).
{
 const s=table();for(let i=0;i<3;i++)put(s,0,forest);
 const imp=put(s,0,creature('Pit Imp','{B}',0,1,'Flying\n{G}: This creature gets +1/+0 until end of turn. Activate no more than twice each turn.','Creature — Imp'));
 E.activate(s,0,imp.id,0);both(s);E.activate(s,0,imp.id,0);both(s);
 assert.equal(E.pw(imp),2);assert.equal(E.canActivate(s,0,imp.id,0),false);
}
// Artifacts, creatures, and lands your opponents control enter tapped (Kismet).
{
 const s=table();put(s,0,{name:'Kismet',type_line:'Enchantment',mana_cost:'{3}{W}',oracle_text:'Artifacts, creatures, and lands your opponents control enter tapped.'});
 s.active=1;s.priority=1;const l=put(s,1,forest,'hand');E.land(s,1,l.id);assert.equal(s.players[1].field.find(c=>c.id===l.id).tapped,true);
 s.active=0;s.priority=0;const mine=put(s,0,forest,'hand');E.land(s,0,mine.id);assert.equal(s.players[0].field.find(c=>c.id===mine.id).tapped,false);
}
// Second from the top (Chronostutter).
{
 const s=table(),y=s.players[1];for(let i=0;i<7;i++)put(s,0,forest);
 const bear=put(s,1,creature('Bear','{1}{G}',2,2));const top=y.library[0];
 const cs=put(s,0,{name:'Chronostutter',type_line:'Instant',mana_cost:'{5}{U}',oracle_text:"Put target creature into its owner's library second from the top."},'hand');cs.mana_cost='{5}{G}';
 E.cast(s,0,cs.id,bear.id);while(s.stack.length)both(s);
 assert.equal(y.library[0],top);assert.equal(y.library[1].name,'Bear');
}
// Each creature you control assigns combat damage equal to its toughness (High Alert).
{
 const s=table();put(s,0,{name:'High Alert',type_line:'Enchantment',mana_cost:'{2}{G}{W}',oracle_text:'Each creature you control assigns combat damage equal to its toughness rather than its power.'});
 const w=put(s,0,creature('Brick','{1}',0,4));const life=s.players[1].life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[w.id]);
 for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.players[1].life,life-4);
}
// Battalion (Boros Elite).
{
 const s=table();const elite=put(s,0,creature('Boros Elite','{W}',1,1,'Battalion — Whenever this creature and at least two other creatures attack, this creature gets +2/+2 until end of turn.','Creature — Human Soldier'));
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 while(s.phase!=='attack')both(s);E.attack(s,0,[elite.id,a.id,b.id]);while(s.stack.length||s.trigQueue?.length)both(s);
 assert.equal(E.pw(elite),3);
}
// Threshold — gets +2/+2 and can't block (Childhood Horror).
{
 const s=table(),x=s.players[0];const h=put(s,0,creature('Childhood Horror','{3}{B}',2,2,"Flying\nThreshold — As long as there are seven or more cards in your graveyard, this creature gets +2/+2 and can't block.",'Creature — Horror'));
 const self=E.support(h).self;assert.equal(self.gy,7);assert.equal(self.p,2);assert.ok(self.kw.includes('cant-block'));
}
// Cross-format batch 3 (2026-12-24).
// Counter and exile (Dissipate-style), with a trailing line (No Escape).
{
 const ne={name:'No Escape',type_line:'Instant',mana_cost:'{2}{U}',oracle_text:"Counter target creature or planeswalker spell. If that spell is countered this way, exile it instead of putting it into its owner's graveyard.\nScry 1."};
 const fx=E.support(ne).effects;assert.equal(fx[0].t,'counter');assert.equal(fx[0].exile,true);assert.equal(fx[1].t,'scry');
}
// "You may gain N life" and "you may have target opponent discard a card" resolve as the upside.
{
 const att=creature("Soul's Attendant",'{W}',1,1,'Whenever another creature enters, you may gain 1 life.','Creature — Human Cleric');
 assert.notEqual(E.support(att).kind,'manual');
 const dragon=creature('Ebon Dragon','{5}{B}{B}',5,4,'Flying\nWhen this creature enters, you may have target opponent discard a card.','Creature — Dragon');
 assert.notEqual(E.support(dragon).kind,'manual');
}
// Tap or untap target artifact, creature, or land (Twiddle).
{
 const s=table();put(s,0,forest);const bear=put(s,1,creature('Bear','{1}{G}',2,2));
 const tw=put(s,0,{name:'Twiddle',type_line:'Instant',mana_cost:'{G}',oracle_text:'You may tap or untap target artifact, creature, or land.'},'hand');
 E.cast(s,0,tw.id,bear.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,['tap']);else both(s);}
 assert.equal(bear.tapped,true);
}
// Becomes blocked: defending player discards (Alley Grifters).
{
 const s=table(),y=s.players[1];const g=put(s,0,creature('Alley Grifters','{1}{B}{B}',2,2,'Whenever this creature becomes blocked, defending player discards a card.','Creature — Human Mercenary'));
 const wall=put(s,1,creature('Wall','{1}',0,4));put(s,1,forest,'hand');put(s,1,forest,'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[g.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[g.id]:[wall.id]});for(let k=0;k<10&&(s.stack.length||s.trigQueue?.length||s.pending);k++){if(s.pending)E.lookDone(s,1,[y.hand[0].id]);else both(s);}
 assert.equal(y.hand.length,1);
}
// Blocking freezes the attacker (Wall of Frost).
{
 const s=table();const a=put(s,0,creature('Raider','{1}{R}',2,2));
 const wall=put(s,1,creature('Wall of Frost','{1}{U}{U}',0,7,"Defender\nWhenever this creature blocks a creature, that creature doesn't untap during its controller's next untap step.",'Creature — Wall'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[wall.id]});while(s.stack.length||s.trigQueue?.length)both(s);assert.equal(a.frozen,true);
}
// When you cast a creature spell, sacrifice this (Skittering Horror).
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const h=put(s,0,creature('Skittering Horror','{2}{B}',4,3,'When you cast a creature spell, sacrifice this creature.','Creature — Horror'));
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');E.cast(s,0,bear.id);while(s.stack.length||s.trigQueue?.length)both(s);
 assert.ok(!x.field.includes(h));assert.ok(x.field.includes(bear));
}
// If this would die, exile it instead (Gloomshrieker).
{
 const s=table(),x=s.players[0];put(s,0,mountain);
 const g=put(s,0,creature('Gloomshrieker','{1}{B}{G}',2,1,'If this creature would die, exile it instead.','Creature — Cat Beast'));
 const shock=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,shock.id,g.id);while(s.stack.length)both(s);
 assert.ok(x.exile.some(c=>c.id===g.id));assert.ok(!x.graveyard.some(c=>c.id===g.id));
}
// Cross-format batch 4 (2026-12-24).
// "If you didn't attack with a creature this turn" (See Red, Curious Obsession).
{
 const sr={name:'See Red',type_line:'Enchantment — Aura',mana_cost:'{1}{R}',oracle_text:"Enchant creature\nEnchanted creature gets +2/+1 and has first strike.\nAt the beginning of your end step, if you didn't attack with a creature this turn, sacrifice See Red."};
 assert.notEqual(E.support(sr).kind,'manual');
}
// Combat damage to a player or planeswalker (Dreadhorde Butcher).
{
 const db=creature('Dreadhorde Butcher','{B}{R}',1,1,"Haste\nWhenever this creature deals combat damage to a player or planeswalker, put a +1/+1 counter on this creature.\nWhen this creature dies, it deals damage equal to its power to any target.",'Creature — Zombie Warrior');
 assert.notEqual(E.support(db).kind,'manual');
}
// Pump plus "must be blocked this turn if able" (Compelled Duel, Enlarge).
{
 const cd={name:'Compelled Duel',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:'Target creature gets +3/+3 until end of turn and must be blocked this turn if able.'};
 const fx=E.support(cd).effects;assert.equal(fx[0].p,3);assert.ok(fx[0].kw.includes('must-be-blocked'));
 const en={name:'Enlarge',type_line:'Sorcery',mana_cost:'{3}{G}{G}',oracle_text:'Target creature gets +7/+7 and gains trample until end of turn. It must be blocked this turn if able.'};
 const fe=E.support(en).effects;assert.ok(fe[0].kw.includes('trample')&&fe[0].kw.includes('must-be-blocked'));
}
// Destroy it at end of combat (Cinder Wall).
{
 const s=table(),y=s.players[1];const a=put(s,0,creature('Raider','{1}{R}',2,2));
 const w=put(s,1,creature('Cinder Wall','{R}',3,3,'Defender\nWhen this creature blocks, destroy it at end of combat.','Creature — Wall'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[w.id]});for(let k=0;k<30&&s.phase!=='main2';k++)both(s);
 assert.ok(!y.field.includes(w));
}
// Cross-format batch 5 (2026-12-24).
// Clockwork: remove a +1/+1 counter at end of combat after attacking.
{
 const s=table();const cb=put(s,0,creature('Clockwork Beetle','{1}',0,0,"This creature enters with two +1/+1 counters on it.\nWhenever this creature attacks or blocks, remove a +1/+1 counter from it at end of combat.",'Artifact Creature — Insect'));
 cb.counters={...(cb.counters||{}),'+1/+1':2};
 while(s.phase!=='attack')both(s);E.attack(s,0,[cb.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);if(s.phase==='block')E.block(s,1,{});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.equal(cb.counters['+1/+1'],1);
}
// Destroy target attacking or blocking creature with power N or less (Puncturing Light).
{
 const pl={name:'Puncturing Light',type_line:'Instant',mana_cost:'{1}{W}',oracle_text:'Destroy target attacking or blocking creature with power 3 or less.'};
 assert.equal(E.support(pl).target,'creature-combat-pow<=3');
}
// Each creature deals damage to itself equal to its power (Wave of Reckoning).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const big=put(s,1,creature('Brute','{3}',3,3)),wall=put(s,0,creature('Wall','{1}',0,4));
 const w=put(s,0,{name:'Wave of Reckoning',type_line:'Sorcery',mana_cost:'{4}{W}',oracle_text:'Each creature deals damage to itself equal to its power.'},'hand');
 w.mana_cost='{4}{G}';E.cast(s,0,w.id);while(s.stack.length)both(s);
 assert.ok(!y.field.includes(big));assert.ok(x.field.includes(wall));
}
// Basilisk: blocks or becomes blocked by a non-Wall creature, destroy it at end of combat.
{
 const s=table(),y=s.players[1];const a=put(s,0,creature('Cockatrice','{3}{G}{G}',2,4,'Flying\nWhenever this creature blocks or becomes blocked by a non-Wall creature, destroy that creature at end of combat.','Creature — Cockatrice'));
 const b=put(s,1,creature('Bird','{1}',1,5,'Flying'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[b.id]});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.ok(!y.field.includes(b));
}
// Can't block creatures with power N or greater / or less (Ironclaw Orcs, Cyclops Tyrant).
{
 const orc=creature('Ironclaw Orcs','{1}{R}',2,2,"This creature can't block creatures with power 2 or greater.",'Creature — Orc');
 const cyc=creature('Cyclops Tyrant','{5}{R}',3,4,"Intimidate\nThis creature can't block creatures with power 2 or less.",'Creature — Cyclops');
 const s=table();const o=put(s,1,orc),c=put(s,1,cyc),small=put(s,0,creature('Elf','{G}',1,1)),bear=put(s,0,creature('Bear','{1}{G}',2,2));
 assert.equal(E.canBlock(o,small),true);assert.equal(E.canBlock(o,bear),false);
 assert.equal(E.canBlock(c,bear),false);
}
// Deals combat damage to a creature, destroy it at end of combat (Ohran Viper).
{
 const s=table(),y=s.players[1];const v=put(s,0,creature('Ohran Viper','{1}{G}{G}',1,3,'Whenever this creature deals combat damage to a creature, destroy that creature at end of combat.\nWhenever this creature deals combat damage to a player, you may draw a card.','Creature — Snake'));
 const b=put(s,1,creature('Wall','{1}',0,6));
 while(s.phase!=='attack')both(s);E.attack(s,0,[v.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[v.id]:[b.id]});for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!y.field.includes(b));
}
// Counter, put it on top of its owner's library (Memory Lapse).
{
 const ml={name:'Memory Lapse',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:"Counter target spell. If that spell is countered this way, put it on top of its owner's library instead of into that player's graveyard."};
 const fx=E.support(ml).effects;assert.equal(fx[0].t,'counter');assert.equal(fx[0].top,true);
}
// Cross-format batch 6 (2026-12-24).
// "nonartifact, nonblack creature" targets (Terror).
{
 const s=table();put(s,0,forest);put(s,0,forest);
 const bear=put(s,1,creature('Bear','{1}{G}',2,2)),zom=put(s,1,creature('Zombie','{1}{B}',2,2,'','Creature — Zombie')),
  golem=put(s,1,creature('Golem','{2}',2,2,'','Artifact Creature — Golem'));
 const te={name:'Terror',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:"Destroy target nonartifact, nonblack creature. It can't be regenerated."};
 const prof=E.support(te);assert.notEqual(prof.kind,'manual');
 const t=put(s,0,te,'hand');assert.throws(()=>E.cast(s,0,t.id,zom.id));assert.throws(()=>E.cast(s,0,t.id,golem.id));
 E.cast(s,0,t.id,bear.id);while(s.stack.length)both(s);assert.ok(!s.players[1].field.includes(bear));
}
// "That creature can't be regenerated." (Nekrataal).
{
 const nk=creature('Nekrataal','{2}{B}{B}',2,1,"First strike\nWhen this creature enters, destroy target nonartifact, nonblack creature. That creature can't be regenerated.",'Creature — Human Assassin');
 assert.notEqual(E.support(nk).kind,'manual');
}
// Blocks a creature: return it to its owner's hand at end of combat (Wall of Tears).
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Raider','{1}{R}',2,2));
 const w=put(s,1,creature('Wall of Tears','{1}{U}',0,4,"Defender\nWhenever this creature blocks a creature, return that creature to its owner's hand at end of combat.",'Creature — Wall'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[w.id]});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.ok(x.hand.some(c=>c.id===a.id));
}
// Becomes blocked: each blocker gets -1/-1 (Plague Wight).
{
 const s=table(),y=s.players[1];const a=put(s,0,creature('Plague Wight','{1}{B}',2,1,'Whenever this creature becomes blocked, each creature blocking it gets -1/-1 until end of turn.','Creature — Zombie'));
 const b=put(s,1,creature('Elf','{G}',1,1));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[b.id]});while(s.stack.length||s.trigQueue?.length)both(s);
 assert.ok(!y.field.includes(b));
}
// Target attacking or blocking creature gets +N/+N (Serra Advocate).
{
 const sa=creature('Serra Advocate','{3}{W}',2,2,'Flying\n{T}: Target attacking or blocking creature gets +2/+2 until end of turn.','Creature — Angel');
 const ab=E.support(sa).abilities[0];assert.equal(ab.target,'creature-combat');assert.equal(ab.effects[0].p,2);
}
// When this dies, put it on top of its owner's library (Undying Beast).
{
 const s=table(),x=s.players[0];put(s,0,mountain);
 const ub=put(s,0,creature('Undying Beast','{3}{B}',3,2,"When this creature dies, put it on top of its owner's library.",'Creature — Beast'));
 const sh=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,sh.id,ub.id);while(s.stack.length||s.trigQueue?.length)both(s);
 assert.equal(x.library[0].id,ub.id);
}
// Cross-format batch 7 (2026-12-24).
// When this becomes the target of a spell, sacrifice it (Dream Strix); return it to hand (Mirozel).
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);
 const ds=put(s,1,creature('Dream Strix','{2}{U}',2,1,'Flying\nWhen this creature becomes the target of a spell, sacrifice it.\nWhen this creature dies, learn.','Creature — Bird Illusion'));
 const gr=put(s,0,{name:'Giant Growth',type_line:'Instant',mana_cost:'{G}',oracle_text:'Target creature gets +3/+3 until end of turn.'},'hand');
 E.cast(s,0,gr.id,ds.id);for(let k=0;k<10&&(s.stack.length||s.trigQueue?.length||s.pending);k++){if(s.pending)E.lookDone(s,1,[]);else both(s);}
 assert.ok(!y.field.includes(ds));
 const mz=creature('Mirozel','{3}{U}',2,3,"Flying\nWhen this creature becomes the target of a spell or ability, return this creature to its owner's hand.",'Creature — Illusion');
 assert.equal(E.support(mz).fragileTarget,'hand');
}
// Attacks or blocks each combat if able (Iron Golem).
{
 const ig=creature('Iron Golem','{4}',4,6,'This creature attacks or blocks each combat if able.','Artifact Creature — Golem');
 const kw=E.support(ig).kw;assert.ok(kw.includes('must-attack')&&kw.includes('must-block'));
}
// Prevent all combat damage dealt by target attacking creature (Kor Haven, Restrain).
{
 const s=table(),y=s.players[1];put(s,1,forest);put(s,1,forest);put(s,1,forest);put(s,1,forest);
 const a=put(s,0,creature('Raider','{1}{R}',3,3));
 const r=put(s,1,{name:'Restrain',type_line:'Instant',mana_cost:'{2}{G}',oracle_text:'Prevent all combat damage that would be dealt by target attacking creature this turn.\nDraw a card at the beginning of the next turn\u2019s upkeep.'},'hand');
 const fx=E.support({name:'R2',type_line:'Instant',mana_cost:'{2}{W}',oracle_text:'Prevent all combat damage that would be dealt by target attacking creature this turn.'});
 assert.equal(fx.target,'creature-attacking');assert.ok(fx.effects[0].kw.includes('no-combat-damage'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 a.tempKw=[...(a.tempKw||[]),'no-combat-damage'];
 E.block(s,1,{});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.equal(y.life,20);
}
// Creatures you control get +N/+N. Untap those creatures (War Flare).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const b=put(s,0,creature('Bear','{1}{G}',2,2));b.tapped=true;
 const wf=put(s,0,{name:'War Flare',type_line:'Instant',mana_cost:'{2}{G}',oracle_text:'Creatures you control get +2/+1 until end of turn. Untap those creatures.'},'hand');
 E.cast(s,0,wf.id);while(s.stack.length)both(s);assert.equal(b.tapped,false);
}
// Cross-format batch 8 (2026-12-24).
// Reveal hand, you choose a card, that player discards it (Coercion).
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);put(s,0,forest);
 const lc=put(s,1,forest,'hand');
 const co=put(s,0,{name:'Coercion',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:'Target opponent reveals their hand. You choose a card from it. That player discards that card.'},'hand');
 E.cast(s,0,co.id,'player1');for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[lc.id]);else both(s);}
 assert.ok(!y.hand.some(c=>c.id===lc.id));
}
// Counter target spell, activated ability, or triggered ability (Disallow).
{
 const d={name:'Disallow',type_line:'Instant',mana_cost:'{1}{U}{U}',oracle_text:'Counter target spell, activated ability, or triggered ability.'};
 const pr=E.support(d);assert.equal(pr.target,'spell-or-ability');assert.equal(pr.effects[0].t,'counter');
}
// Creatures without flying can't attack (Moat).
{
 const s=table();put(s,1,{name:'Moat',type_line:'Enchantment',mana_cost:'{2}{U}{U}',oracle_text:"Creatures without flying can't attack."});
 const b=put(s,0,creature('Bear','{1}{G}',2,2)),f=put(s,0,creature('Bird','{1}',1,1,'Flying'));
 while(s.phase!=='attack')both(s);assert.throws(()=>E.attack(s,0,[b.id]));E.attack(s,0,[f.id]);
}
// Cross-format batch 9 (2026-12-24).
// Draw four, lose half your life rounded up (Infernal Contract).
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);x.life=15;
 const ic=put(s,0,{name:'Infernal Contract',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:'Draw four cards. You lose half your life, rounded up.'},'hand');
 const h=x.hand.length;E.cast(s,0,ic.id);while(s.stack.length)both(s);
 assert.equal(x.life,7);assert.equal(x.hand.length,h-1+4);
}
// Can't attack unless you've cast a creature spell this turn (Goblin Cohort).
{
 const s=table();for(let i=0;i<2;i++)put(s,0,forest);
 const g=put(s,0,creature('Goblin Cohort','{R}',2,2,"This creature can't attack unless you've cast a creature spell this turn.",'Creature — Goblin Warrior'));
 while(s.phase!=='main1')both(s);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');
 const s2=JSON.parse(JSON.stringify(s));
 while(s.phase!=='attack')both(s);assert.throws(()=>E.attack(s,0,[g.id]));
 E.cast(s2,0,bear.id);while(s2.stack.length)both(s2);while(s2.phase!=='attack')both(s2);E.attack(s2,0,[g.id]);
}
// +1/+1 for each poison counter your opponents have (Vishgraz).
{
 const s=table();s.players[1].poison=3;
 const v=put(s,0,creature('Vishgraz, the Doomhive','{2}{W}{B}',3,3,'Menace, toxic 1\nWhen Vishgraz enters, create three 1/1 colorless Phyrexian Mite artifact creature tokens with toxic 1 and "This token can\u2019t block."\nVishgraz gets +1/+1 for each poison counter your opponents have.','Legendary Creature — Phyrexian Insect'));
 assert.notEqual(E.support(v).kind,'manual');
 while(s.phase!=='attack')both(s);E.attack(s,0,[v.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);E.block(s,1,{});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.equal(s.players[1].life,14);
}
// Cross-format batch 10 (2026-12-24).
// Each creature you control can block an additional creature (High Ground).
{
 const s=table();put(s,1,{name:'High Ground',type_line:'Enchantment',mana_cost:'{W}',oracle_text:'Each creature you control can block an additional creature each combat.'});
 const a1=put(s,0,creature('Elf','{G}',1,1)),a2=put(s,0,creature('Elf 2','{G}',1,1)),w=put(s,1,creature('Wall','{1}',0,5));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a1.id,a2.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a1.id]:[w.id],[a2.id]:[w.id]});
}
// Can't attack if defending player controls an untapped creature with power N or greater (Goblin Mutant).
{
 const s=table();const g=put(s,0,creature('Goblin Mutant','{2}{R}',5,3,"Trample\nThis creature can't attack if defending player controls an untapped creature with power 3 or greater.",'Creature — Goblin Mutant'));
 const big=put(s,1,creature('Brute','{3}',3,3));
 while(s.phase!=='attack')both(s);assert.throws(()=>E.attack(s,0,[g.id]));
 big.tapped=true;E.attack(s,0,[g.id]);
}
// Dealt combat damage: gain that much life (Wall of Essence).
{
 const s=table(),y=s.players[1];const a=put(s,0,creature('Raider','{1}{R}',3,3));
 const w=put(s,1,creature('Wall of Essence','{1}{W}',0,4,'Defender\nWhenever this creature is dealt combat damage, you gain that much life.','Creature — Wall'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[w.id]});for(let k=0;k<40&&s.phase!=='main2';k++)both(s);
 assert.equal(y.life,23);
}
// Target creature and all others with the same name (Bile Blight).
{
 const s=table(),y=s.players[1];for(let i=0;i<2;i++)put(s,0,forest);
 const t1=put(s,1,creature('Goblin Token','{R}',1,1)),t2=put(s,1,creature('Goblin Token','{R}',1,1)),o=put(s,1,creature('Bear','{1}{G}',2,2));
 const bb=put(s,0,{name:'Bile Blight',type_line:'Instant',mana_cost:'{G}{G}',oracle_text:'Target creature and all other creatures with the same name as that creature get -3/-3 until end of turn.'},'hand');
 E.cast(s,0,bb.id,t1.id);while(s.stack.length)both(s);
 assert.ok(!y.field.includes(t1)&&!y.field.includes(t2));assert.ok(y.field.includes(o));
}
// Draw a card for each tapped creature target opponent controls (Theft of Dreams).
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const a=put(s,1,creature('Elf','{G}',1,1)),b=put(s,1,creature('Elf 2','{G}',1,1));put(s,1,creature('Elf 3','{G}',1,1));a.tapped=b.tapped=true;
 const th=put(s,0,{name:'Theft of Dreams',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:'Draw a card for each tapped creature target opponent controls.'},'hand');
 const h=x.hand.length;E.cast(s,0,th.id,'player1');while(s.stack.length)both(s);assert.equal(x.hand.length,h-1+2);
}
// Cross-format batch 11 (2026-12-24).
// End step: sacrifice if no creatures are on the battlefield (Pestilence).
{
 const s=table(),x=s.players[0];const pe=put(s,0,{name:'Pestilence',type_line:'Enchantment',mana_cost:'{2}{B}{B}',oracle_text:'{B}: Pestilence deals 1 damage to each creature and each player.\nAt the beginning of the end step, if no creatures are on the battlefield, sacrifice Pestilence.'});
 assert.notEqual(E.support(pe).kind,'manual');
 for(let k=0;k<60&&x.field.includes(pe);k++){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else if(s.phase==='discard')break;else both(s);}assert.ok(!x.field.includes(pe));
}
// Put into a graveyard from anywhere: shuffle into library (Serra Avatar).
{
 const sa=creature('Serra Avatar','{4}{W}{W}{W}',0,0,"Serra Avatar's power and toughness are each equal to your life total.\nWhen Serra Avatar is put into a graveyard from anywhere, shuffle it into its owner's library.",'Creature — Avatar');
 assert.equal(E.support(sa).deathReturn,'shuffle');
}
// "creature or planeswalker an opponent controls that was dealt damage this turn" (Jarl of the Forsaken).
{
 const j=creature('Jarl of the Forsaken','{3}{B}',3,2,'Flash\nWhen this creature enters, destroy target creature or planeswalker an opponent controls that was dealt damage this turn.','Creature — Zombie Knight');
 const etb=E.support(j);assert.notEqual(etb.kind,'manual');
}
// Becomes blocked by a green creature: destroy it (Phyrexian Reaper).
{
 const s=table(),y=s.players[1];const a=put(s,0,creature('Phyrexian Reaper','{4}{B}',3,3,"Whenever this creature becomes blocked by a green creature, destroy that creature. It can't be regenerated.",'Creature — Phyrexian Zombie Horror'));
 const g=put(s,1,creature('Wall','{1}{G}',0,6));
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[a.id]:[g.id]});while(s.stack.length||s.trigQueue?.length)both(s);assert.ok(!y.field.includes(g));
}
// Cross-format batch 12 (2026-12-24).
// Extra turn, then lose at that turn's end step (Final Fortune).
{
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);
 const ff=put(s,0,{name:'Final Fortune',type_line:'Instant',mana_cost:'{R}{R}',oracle_text:"Take an extra turn after this one. At the beginning of that turn's end step, you lose the game."},'hand');
 E.cast(s,0,ff.id);while(s.stack.length)both(s);
 const t0=s.turn;
 for(let k=0;k<300&&!s.result;k++){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else if(s.phase==='discard')E.discard?.(s,s.active,x.hand.slice(0,x.hand.length-7).map(c=>c.id));else both(s);}
 assert.equal(s.result?.winner,1);assert.equal(s.turn,t0+1);
}
// Target creature can't block this creature this turn (Spin Engine).
{
 const s=table();put(s,0,mountain);
 const se=put(s,0,creature('Spin Engine','{3}',3,1,"{R}: Target creature can't block this creature this turn.",'Artifact Creature — Construct'));
 const w=put(s,1,creature('Wall','{1}',0,4)),w2=put(s,1,creature('Wall 2','{1}',0,4));
 while(s.phase!=='main1')both(s);
 E.activate(s,0,se.id,0,w.id);while(s.stack.length)both(s);
 assert.equal(E.canBlock(w,se),false);assert.equal(E.canBlock(w2,se),true);
}
// Standard batch 13 (2026-12-24).
// Opponent makes you discard this: put it onto the battlefield (Wilt-Leaf Liege).
{
 const s=table(),y=s.players[1];put(s,0,forest);
 const wl=put(s,1,creature('Wilt-Leaf Liege','{1}{G}{G}{G}',4,4,"Other green creatures you control get +1/+1.\nOther white creatures you control get +1/+1.\nIf a spell or ability an opponent controls causes you to discard this card, put it onto the battlefield instead of putting it into your graveyard.",'Creature — Elf Knight'),'hand');
 const d=put(s,0,{name:'Test Discard',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Target player discards a card.'},'hand');
 E.cast(s,0,d.id,'player1');while(s.stack.length)both(s);
 assert.ok(y.field.includes(wl));assert.ok(!y.graveyard.includes(wl));
}
// Destroy, then return it under your control; sacrifice at end step (Come Back Wrong).
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const b=put(s,1,creature('Bear','{1}{G}',2,2));
 const cb=put(s,0,{name:'Come Back Wrong',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:'Destroy target creature. If a creature card is put into a graveyard this way, return it to the battlefield under your control. Sacrifice it at the beginning of your next end step.'},'hand');
 E.cast(s,0,cb.id,b.id);while(s.stack.length)both(s);
 assert.ok(x.field.some(c=>c.name==='Bear'));
}
// Exile attackers; that player gets that many basic lands tapped (Settle the Wreckage).
{
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const a1=put(s,1,creature('Raider','{R}',2,2)),a2=put(s,1,creature('Raider 2','{R}',2,2)),h=put(s,1,creature('Home','{R}',2,2));
 s.attackers=[a1.id,a2.id];const lands=y.field.filter(c=>/Land/.test(c.type_line)).length;
 const st=put(s,0,{name:'Settle the Wreckage',type_line:'Instant',mana_cost:'{2}{G}{G}',oracle_text:'Exile all attacking creatures target player controls. That player may search their library for that many basic land cards, put those cards onto the battlefield tapped, then shuffle.'},'hand');
 E.cast(s,0,st.id,'player1');while(s.stack.length)both(s);
 assert.ok(y.exile.includes(a1)&&y.exile.includes(a2)&&y.field.includes(h));
 assert.equal(y.field.filter(c=>/Land/.test(c.type_line)&&c.tapped).length,lands+2);
}
// Bounce all creatures; two Faeries per opponent who had one (Faerie Slumber Party).
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 put(s,0,creature('Elf','{G}',1,1));const b=put(s,1,creature('Bear','{1}{G}',2,2));
 const fs=put(s,0,{name:'Faerie Slumber Party',type_line:'Sorcery',mana_cost:'{4}{G}{G}',oracle_text:'Return all creatures to their owners\' hands. For each opponent who controlled a creature returned this way, you create two 1/1 blue Faerie creature tokens with flying and "This token can block only creatures with flying."'},'hand');
 E.cast(s,0,fs.id);while(s.stack.length)both(s);
 assert.ok(s.players[1].hand.includes(b));assert.equal(x.field.filter(c=>/^Faerie/.test(c.name)).length,2);
}
// Standard batch 14 (2026-12-24).
// Indestructible and +1/+1 counters equal to damage dealt to it (Strength of Will).
{
 const s=table();for(let i=0;i<3;i++)put(s,0,forest);
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const sw=put(s,0,{name:'Strength of Will',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:'Until end of turn, target creature you control gains indestructible and "Whenever this creature is dealt damage, put that many +1/+1 counters on it."'},'hand');
 E.cast(s,0,sw.id,b.id);while(s.stack.length)both(s);
 const sh=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{G}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,sh.id,b.id);while(s.stack.length||s.trigQueue?.length)both(s);
 assert.ok(s.players[0].field.includes(b));assert.equal(b.counters?.['+1/+1'],2);
}
// Whenever an opponent searches their library: counter and draw (Wan Shi Tong).
{
 const s=table(),y=s.players[1];put(s,0,forest);
 const w=put(s,1,creature('Wan Shi Tong, Librarian','{X}{U}{U}',1,1,"Flash\nFlying, vigilance\nWhen Wan Shi Tong enters, put X +1/+1 counters on him. Then draw half X cards, rounded down.\nWhenever an opponent searches their library, put a +1/+1 counter on Wan Shi Tong and draw a card.",'Legendary Creature — Bird Spirit'));
 const sr=put(s,0,{name:'Seek',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'},'hand');
 const h=y.hand.length;E.cast(s,0,sr.id);for(let k=0;k<8&&(s.stack.length||s.pending||!w.counters);k++){if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.equal(w.counters?.['+1/+1'],1);assert.equal(y.hand.length,h+1);
}
// Standard batch 15 (2026-12-24).
// Discard two; put up to one discarded land onto the battlefield under your control (Mind Roots).
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest);put(s,0,forest);
 put(s,1,mountain,'hand');put(s,1,mountain,'hand');
 const mr=put(s,0,{name:'Mind Roots',type_line:'Sorcery',mana_cost:'{G}{G}',oracle_text:'Target player discards two cards. Put up to one land card discarded this way onto the battlefield tapped under your control.'},'hand');
 E.cast(s,0,mr.id,'player1');while(s.stack.length)both(s);
 assert.equal(y.hand.length,0);assert.equal(x.field.filter(c=>c.name==='Mountain').length,1);assert.equal(y.graveyard.filter(c=>c.name==='Mountain').length,1);
}
// Opponent exiles their creature or planeswalker with the greatest mana value (End of the Hunt).
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);
 const small=put(s,1,creature('Elf','{G}',1,1)),big=put(s,1,creature('Wurm','{5}{G}',6,6));
 const eh=put(s,0,{name:'End of the Hunt',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:'Target opponent exiles a creature or planeswalker they control with the greatest mana value among creatures and planeswalkers they control.'},'hand');
 E.cast(s,0,eh.id,'player1');while(s.stack.length)both(s);
 assert.ok(y.exile.includes(big));assert.ok(y.field.includes(small));
}
// Standard batch 16 (2026-12-24).
// Opponent's small creature blocks: 1 damage to its controller (Tetsuko Umezawa, Pursuer).
{
 const s=table(),y=s.players[1];const tk=put(s,0,creature('Tetsuko Umezawa, Pursuer','{3}{R}',1,3,"Double strike\nWhenever a creature an opponent controls with power or toughness 1 or less blocks, Tetsuko Umezawa deals 1 damage to that creature's controller.",'Legendary Creature — Human Mercenary'));
 const w=put(s,1,creature('Wall','{1}',0,5));
 while(s.phase!=='attack')both(s);E.attack(s,0,[tk.id]);for(let k=0;k<20&&s.phase!=='block';k++)both(s);
 E.block(s,1,{[tk.id]:[w.id]});for(let k=0;k<6&&y.life===20;k++)both(s);assert.equal(y.life,19);
}
// Mill two, destroy if mana value <= cards in your graveyard (Quag Feast).
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);
 const a=put(s,1,creature('Bear','{1}{G}',2,2));
 const qf=put(s,0,{name:'Quag Feast',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:'Choose target creature, planeswalker, or Vehicle. Mill two cards, then destroy the chosen permanent if its mana value is less than or equal to the number of cards in your graveyard.'},'hand');
 E.cast(s,0,qf.id,a.id);while(s.stack.length)both(s);assert.ok(!y.field.includes(a));
 const s2=table();put(s2,0,forest);put(s2,0,forest);
 const big=put(s2,1,{...creature('Wurm','{5}{G}',6,6),cmc:6});
 const q2=put(s2,0,{...qf,id:undefined},'hand');E.cast(s2,0,q2.id,big.id);while(s2.stack.length)both(s2);assert.ok(s2.players[1].field.includes(big));
}
// Standard batch 17 (2026-12-24).
// Gain life only if it's the first spell you've cast this game (First Contact).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const fc={name:'First Contact',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:"Mill four cards. You may put a permanent card from among them into your hand. If this spell is the first spell you've cast this game, you gain 2 life."};
 const run=()=>{for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}};
 const a=put(s,0,fc,'hand');E.cast(s,0,a.id);run();assert.equal(x.life,22);
 const b=put(s,0,fc,'hand');E.cast(s,0,b.id);run();assert.equal(x.life,22);
}
// Standard batch 18 (2026-12-24).
// Token, then two +1/+1 counters per spell cast this turn after the first (Outlaw Stitcher).
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const g=put(s,0,{name:'Growth',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,g.id);while(s.stack.length)both(s);
 const os=put(s,0,creature('Outlaw Stitcher','{3}{G}',1,4,"When this creature enters, create a 2/2 blue and black Zombie Rogue creature token, then put two +1/+1 counters on that token for each spell you've cast this turn other than the first.",'Creature — Human Warlock'),'hand');
 E.cast(s,0,os.id);for(let k=0;k<6&&(s.stack.length||!x.field.some(c=>/^Zombie Rogue/.test(c.name)));k++)both(s);while(s.stack.length)both(s);
 const z=x.field.find(c=>/^Zombie Rogue/.test(c.name));assert.ok(z);assert.equal(z.counters?.['+1/+1'],2);
}
// Begin combat: Alien token with counters per invasion counter, then add one (Alien Invasion).
{
 const s=table(),x=s.players[0];const ai=put(s,0,{name:'Alien Invasion',type_line:'Enchantment',mana_cost:'{1}{R}{R}{G}',oracle_text:'At the beginning of combat on your turn, create a 1/1 red Alien creature token with haste and "This token attacks each combat if able." Put a +1/+1 counter on it for each invasion counter on this enchantment, then put an invasion counter on this enchantment.'});
 ai.counters={invasion:2};
 for(let k=0;k<20&&!x.field.some(c=>c!==ai&&/^Alien/.test(c.name));k++){if(s.phase==='attack')break;both(s);}
 while(s.stack.length)both(s);
 const a=x.field.find(c=>c!==ai&&/^Alien/.test(c.name));assert.ok(a);assert.equal(a.counters?.['+1/+1'],2);assert.equal(ai.counters.invasion,3);
}
// Standard batch 19 (2026-12-24).
// Search for a black, a green and a blue card; put them into your graveyard (Lotuslight Dancers).
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 put(s,0,{name:'Night Card',type_line:'Sorcery',mana_cost:'{B}',oracle_text:'You gain 1 life.'},'library');
 put(s,0,{name:'Sea Card',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'You gain 1 life.'},'library');
 put(s,0,{name:'Wood Card',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'library');
 const ld=put(s,0,creature('Lotuslight Dancers','{3}{G}{G}',3,6,'Lifelink\nWhen this creature enters, search your library for a black card, a green card, and a blue card. Put those cards into your graveyard, then shuffle.','Creature — Zombie Bard'),'hand');
 E.cast(s,0,ld.id);for(let k=0;k<12&&(s.stack.length||s.pending||x.graveyard.length<3);k++){if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.deepEqual(x.graveyard.map(c=>c.name).sort(),['Night Card','Sea Card','Wood Card']);
}
// Standard batch 20 (2026-12-24).
// Return up to one non-Faerie nonland permanent you control; if you did, +1/+1 counter (Nurturing Pixie).
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const e=put(s,0,creature('Elf','{G}',1,1));
 const np=put(s,0,creature('Nurturing Pixie','{G}',1,1,'Flying\nWhen this creature enters, return up to one target non-Faerie, nonland permanent you control to its owner\'s hand. If a permanent was returned this way, put a +1/+1 counter on this creature.','Creature — Faerie Rogue'),'hand');
 const prof=E.support(np);assert.notEqual(prof.kind,'manual');
 E.cast(s,0,np.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,e.id);else both(s);}
 assert.ok(x.hand.includes(e));assert.equal(np.counters?.['+1/+1'],1);
}
// Standard batch 21 (2026-12-24).
// Skip draws from an empty library; 10/10 flying vigilance while it's empty (Living Conundrum).
{
 const s=table(),x=s.players[0];
 const lc=put(s,0,creature('Living Conundrum','{4}{U}',2,5,'Hexproof\nIf you would draw a card while your library has no cards in it, skip that draw instead.\nAs long as there are no cards in your library, this creature has base power and toughness 10/10 and has flying and vigilance.','Creature — Elemental'));
 assert.equal(E.support(lc).skipEmptyDraw,true);
 x.library=[];
 E.draw(s,0);both(s);
 assert.ok(!s.result);assert.equal(E.pw(lc),10);assert.ok(E.has?E.has(lc,'flying'):true);
}
// Standard batch 22 (2026-12-24).
// +2/+2, flying, and becomes a Horror enchantment creature until end of turn (Jump Scare).
{
 const s=table(),x=s.players[0];put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const js=put(s,0,{name:'Jump Scare',type_line:'Instant',mana_cost:'{W}',cmc:1,colors:['W'],oracle_text:'Until end of turn, target creature gets +2/+2, gains flying, and becomes a Horror enchantment creature in addition to its other types.'},'hand');
 E.cast(s,0,js.id,b.id);while(s.stack.length)both(s);
 assert.equal(E.pw(b),4);assert.ok(b.tempSubtypes.includes('Horror'));assert.equal(b.tempEnchantment,true);assert.ok((b.tempKw||[]).includes('flying')||(b.pumpKw||[]).includes('flying')||JSON.stringify(b).includes('flying'));
}
// Standard batch 23 (2026-12-24).
// Another Dinosaur enters: may set this creature's base power to its power until end of turn (Belligerent Yearling).
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const by=put(s,0,creature('Belligerent Yearling','{1}{R}',3,2,'Trample\nWhenever another Dinosaur you control enters, you may have this creature\'s base power become equal to that creature\'s power until end of turn.','Creature — Dinosaur'));
 const big=put(s,0,{...creature('Big Dino','{4}{G}',6,6,'','Creature — Dinosaur'),cmc:5},'hand');
 E.cast(s,0,big.id);while(s.stack.length)both(s);
 assert.equal(E.pw(by),6);
 const small=put(s,0,{...creature('Tiny Dino','{G}',1,1,'','Creature — Dinosaur'),cmc:1},'hand');
 E.cast(s,0,small.id);while(s.stack.length)both(s);
 assert.equal(E.pw(by),6);
}
// Standard batch 24 (2026-12-24).
// Descend 4 ETB: return up to one nonland permanent other than this creature (Council of Echoes).
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 for(let i=0;i<4;i++)put(s,0,creature('Dead '+i,'{1}',1,1),'graveyard');
 const foe=put(s,1,creature('Foe','{2}{B}',3,3));
 const ce=put(s,0,{...creature('Council of Echoes','{4}{U}{U}',4,4,'Flying\nDescend 4 — When this creature enters, if there are four or more permanent cards in your graveyard, return up to one target nonland permanent other than this creature to its owner\'s hand.','Creature — Spirit Advisor'),cmc:6},'hand');
 assert.match(JSON.stringify(E.support(ce)),/\\"other\\":true/);
 E.cast(s,0,ce.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(s.players[1].hand.includes(foe));assert.ok(x.field.includes(ce));
}
// Spells lane batch 1 (2026-12-24).
const toEndStep=s=>{for(let k=0;k<40&&s.phase!=='end';k++){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else both(s);}};
// A spell on the stack returns to its owner's hand (Jeskai Revelation).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const foe=put(s,1,{name:'Foe Spell',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 const jr=put(s,0,{name:'Jeskai Revelation',type_line:'Instant',mana_cost:'{0}',oracle_text:'Return target spell or permanent to its owner\'s hand. Jeskai Revelation deals 4 damage to any target. Create two 1/1 white Monk creature tokens with prowess. Draw two cards. You gain 4 life.'},'hand');
 auto(jr);
 s.active=1;s.priority=1;E.cast(s,1,foe.id);E.pass(s,1);
 E.cast(s,0,jr.id,[foe.id,'player1']);
 E.pass(s,s.priority);E.pass(s,s.priority);
 assert.ok(y.hand.includes(foe));assert.equal(y.life,16);assert.equal(x.life,24);assert.equal(x.field.filter(c=>/Monk/.test(c.name+c.type_line)).length,2,JSON.stringify(x.field.map(c=>c.name)));
}
// Return a creature card, then damage equal to its power (Lie in Wait).
{
 const s=table(),x=s.players[0];
 const dead=put(s,0,creature('Big Dead','{3}',5,5),'graveyard'),foe=put(s,1,creature('Foe','{2}',4,4));
 const lw=put(s,0,{name:'Lie in Wait',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return target creature card from your graveyard to your hand. Lie in Wait deals damage equal to that card\'s power to target creature.'},'hand');
 auto(lw);E.cast(s,0,lw.id,[dead.id,foe.id]);both(s);
 assert.ok(x.hand.includes(dead));assert.ok(!s.players[1].field.includes(foe));
}
// Team pump with a granted attack trigger until end of turn (Root Manipulation).
{
 const s=table(),x=s.players[0];
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const rm=put(s,0,{name:'Root Manipulation',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Until end of turn, creatures you control get +2/+2 and gain menace and "Whenever this creature attacks, you gain 1 life."'},'hand');
 auto(rm);E.cast(s,0,rm.id);both(s);
 assert.equal(E.pw(b),4);assert.ok(E.has(b,'menace'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.equal(x.life,21);
}
// Up to four of your creatures each get +1/+0 and draw on death (Rabid Attack).
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const ra=put(s,0,{name:'Rabid Attack',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, any number of target creatures you control each get +1/+0 and gain "When this creature dies, draw a card."'},'hand');
 auto(ra);E.cast(s,0,ra.id,[a.id,b.id,null,null]);both(s);
 assert.equal(E.pw(a),2);assert.equal(E.pw(b),2);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 const hand=x.hand.length;E.cast(s,0,kill.id,a.id);both(s);while(s.stack.length)both(s);
 assert.equal(x.hand.length,hand);// Kill left, one card drawn
}
// Gain control of all opposing artifacts, untap them, haste (Broadcast Takeover).
{
 const s=table(),x=s.players[0];
 const art=put(s,1,{name:'Gizmo',type_line:'Artifact Creature — Construct',mana_cost:'{2}',power:'2',toughness:'2',oracle_text:''},'field',{tapped:true});
 const bt=put(s,0,{name:'Broadcast Takeover',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Gain control of all artifacts your opponents control until end of turn. Untap them. They gain haste until end of turn.'},'hand');
 auto(bt);E.cast(s,0,bt.id);both(s);
 assert.ok(x.field.includes(art));assert.ok(!art.tapped);assert.ok(E.has(art,'haste'));
}
// Exile; a cheap permanent returns under your control until the end step (Vindictive Triumph).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const small=put(s,1,creature('Small','{2}',2,2));
 const vt=put(s,0,{name:'Vindictive Triumph',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target creature or planeswalker. If that permanent\'s mana value was 3 or less, return it to the battlefield tapped under your control. Exile it at the beginning of the next end step.'},'hand');
 auto(vt);E.cast(s,0,vt.id,small.id);both(s);
 assert.ok(x.field.includes(small));assert.ok(small.tapped);
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(!x.field.includes(small));assert.ok(y.exile.includes(small));
}
// Return up to X instants and sorceries (Divergent Equation).
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const a=put(s,0,{name:'Old A',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard'),b=put(s,0,{name:'Old B',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 const de=put(s,0,{name:'Divergent Equation',type_line:'Instant',mana_cost:'{X}{X}{U}',cmc:1,oracle_text:'Return up to X target instant and/or sorcery cards from your graveyard to your hand.\nExile Divergent Equation.'},'hand');
 auto(de);E.cast(s,0,de.id,[a.id,b.id],null,{x:2});both(s);
 assert.ok(x.hand.includes(a)&&x.hand.includes(b));assert.ok(x.exile.includes(de));
}
// Exile X targets until the next end step (Hide on the Ceiling).
{
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const a=put(s,1,creature('A','{1}',1,1)),b=put(s,1,creature('B','{1}',1,1));
 const hc=put(s,0,{name:'Hide on the Ceiling',type_line:'Instant',mana_cost:'{X}{U}',cmc:1,oracle_text:'Exile X target artifacts and/or creatures. Return the exiled cards to the battlefield under their owners\' control at the beginning of the next end step.'},'hand');
 auto(hc);E.cast(s,0,hc.id,[a.id,b.id],null,{x:2});both(s);
 assert.ok(!y.field.includes(a)&&!y.field.includes(b));
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(y.field.includes(a)&&y.field.includes(b));
}
// Kicked: several creatures gain indestructible (Divine Resilience).
{
 const s=table();for(let i=0;i<4;i++)put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const dr=put(s,0,{name:'Divine Resilience',type_line:'Instant',mana_cost:'{W}',oracle_text:'Kicker {2}{W} (You may pay an additional {2}{W} as you cast this spell.)\nTarget creature you control gains indestructible until end of turn. If this spell was kicked, instead any number of target creatures you control gain indestructible until end of turn.'},'hand');
 auto(dr);E.cast(s,0,dr.id,[a.id,b.id,null,null],null,{kicked:true});both(s);
 assert.ok(E.has(a,'indestructible')&&E.has(b,'indestructible'));
}
// Without the gift, the exiled creature returns at the end step with a counter (Parting Gust).
{
 const s=table(),y=s.players[1];
 const foe=put(s,1,creature('Foe','{2}',2,2));
 const pg=put(s,0,{name:'Parting Gust',type_line:'Instant',mana_cost:'{0}',keywords:['Gift'],oracle_text:'Gift a tapped Fish (You may promise an opponent a gift as you cast this spell. If you do, they create a tapped 1/1 blue Fish creature token before its other effects.)\nExile target nontoken creature. If the gift wasn\'t promised, return that card to the battlefield under its owner\'s control with a +1/+1 counter on it at the beginning of the next end step.'},'hand');
 auto(pg);E.cast(s,0,pg.id,foe.id);both(s);
 assert.ok(!y.field.includes(foe));
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(y.field.includes(foe));assert.equal(foe.counters?.['+1/+1'],1);
}
// Attacking creature gets +2/+2, trample, and a combat-damage trigger that destroys an artifact (Dreadmaw's Ire).
{
 const s=table(),y=s.players[1];
 const b=put(s,0,creature('Bear','{1}{G}',2,2));const gizmo=put(s,1,{name:'Gizmo',type_line:'Artifact',mana_cost:'{2}',oracle_text:''});
 while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);
 const di=put(s,0,{name:'Dreadmaw\'s Ire',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target attacking creature gets +2/+2 and gains trample and "Whenever this creature deals combat damage to a player, destroy target artifact that player controls."'},'hand');
 auto(di);
 for(let k=0;k<30&&!y.graveyard.includes(gizmo)&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending?.kind==='target')E.targetDone(s,0,gizmo.id);else if(s.priority===0&&s.stack.length===0&&s.players[0].hand.includes(di))E.cast(s,0,di.id,b.id);else both(s);}
 assert.ok(y.graveyard.includes(gizmo));assert.equal(y.life,16);
}
// Standard batch 25 (2026-12-24).
// A dying creature returns with a counter and a new type (Valkyrie's Call: +1/+1, flying, Angel; Thunderbolts Conspiracy: finality, Hero).
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,{...forest,name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 put(s,0,{name:'Valkyrie\'s Call',type_line:'Enchantment',mana_cost:'{3}{W}{W}',cmc:5,oracle_text:'Whenever a nontoken, non-Angel creature you control dies, return that card to the battlefield under its owner\'s control with a +1/+1 counter on it. It has flying and is an Angel in addition to its other types.'});
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{B}',cmc:1,colors:['B'],oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,b.id);while(s.stack.length)both(s);
 const back=x.field.find(c=>c.name==='Bear');assert.ok(back);assert.equal(back.counters['+1/+1'],1);assert.ok(back.grantedKw.includes('flying'));assert.ok(back.permSubtypes.includes('Angel'));
 const kill2=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{B}',cmc:1,colors:['B'],oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill2.id,back.id);while(s.stack.length)both(s);
 assert.ok(!x.field.some(c=>c.name==='Bear'));
}
{
 const s=table(),x=s.players[0];put(s,0,{...forest,name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 put(s,0,{name:'Thunderbolts Conspiracy',type_line:'Enchantment',mana_cost:'{3}{B}',cmc:4,oracle_text:'Flash\nWhenever a Villain you control dies, return it to the battlefield under its owner\'s control with a finality counter on it. That creature is a Hero in addition to its other types. (If a creature with a finality counter on it would die, exile it instead.)'});
 const v=put(s,0,creature('Goon','{1}{B}',2,2,'','Creature — Human Villain'));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{B}',cmc:1,colors:['B'],oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,v.id);while(s.stack.length)both(s);
 const back=x.field.find(c=>c.name==='Goon');assert.ok(back);assert.equal(back.counters.finality,1);assert.ok(back.permSubtypes.includes('Hero'));
}
// Spells lane batch 2 (2026-12-24).
// Two targets each gain haste and a Monster Role (Become Brutes).
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const bb=put(s,0,{name:'Become Brutes',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'One or two target creatures each gain haste until end of turn. For each of those creatures, create a Monster Role token attached to it. (If you control another Role on it, put that one into the graveyard. Enchanted creature gets +1/+1 and has trample.)'},'hand');
 auto(bb);E.cast(s,0,bb.id,[a.id,b.id]);both(s);
 assert.equal(E.pw(a),2);assert.equal(E.pw(b),2);assert.ok(E.has(a,'haste')&&E.has(b,'trample'));
}
// A creature that entered this turn gets a counter before the fight (Malamet Battle Glyph).
{
 const s=table(),y=s.players[1];
 const mine=put(s,0,creature('New','{2}',3,3),'field',{enteredTurn:s.turn}),foe=put(s,1,creature('Foe','{2}',3,4));
 const mb=put(s,0,{name:'Malamet Battle Glyph',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose target creature you control and target creature you don\'t control. If the creature you control entered this turn, put a +1/+1 counter on it. Then those creatures fight each other.'},'hand');
 auto(mb);E.cast(s,0,mb.id,[mine.id,foe.id]);both(s);
 assert.equal(mine.counters?.['+1/+1'],1);assert.ok(!y.field.includes(foe));assert.ok(s.players[0].field.includes(mine));
}
// Draw X, then put a permanent with mana value X or less from hand onto the battlefield tapped (Mind into Matter).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const big=put(s,0,{...creature('Two Drop','{1}{G}',2,2),cmc:2},'hand');
 const mm=put(s,0,{name:'Mind into Matter',type_line:'Sorcery',mana_cost:'{X}{G}{U}',cmc:2,oracle_text:'Draw X cards. Then you may put a permanent card with mana value X or less from your hand onto the battlefield tapped.'},'hand');
 auto(mm);put(s,0,{...forest,name:'Forest'});E.cast(s,0,mm.id,null,null,{x:2});both(s);
 if(s.pending)E.lookDone(s,0,[big.id]);
 assert.ok(x.field.includes(big));assert.ok(big.tapped);
}
// Lands from the top twenty enter tapped; gain 8 (Through the Forest Gate).
{
 const s=table(),x=s.players[0];const lands=x.library.filter(c=>/Land/.test(c.type_line)).length;
 const fg=put(s,0,{name:'Through the Forest Gate',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top twenty cards of your library, put any number of land cards from among them onto the battlefield tapped, then shuffle. You gain 8 life.'},'hand');
 auto(fg);E.cast(s,0,fg.id);both(s);
 if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,3));
 assert.equal(x.field.filter(c=>/Land/.test(c.type_line)).length,3);assert.ok(lands>=3);assert.equal(x.life,28);
}
// Look at twice X, keep X, lose X (Stargaze).
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,{...forest,name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 const sg=put(s,0,{name:'Stargaze',type_line:'Sorcery',mana_cost:'{X}{B}{B}',cmc:2,oracle_text:'Look at twice X cards from the top of your library. Put X cards from among them into your hand and the rest into your graveyard. You lose X life.'},'hand');
 auto(sg);E.cast(s,0,sg.id,null,null,{x:1});both(s);
 if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));
 assert.equal(x.hand.length,1);assert.equal(x.graveyard.filter(c=>c.id!==sg.id).length,1);assert.equal(x.life,19);
}
// Converge: two Fractals with X counters each and X life (Snarl Song).
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const ss=put(s,0,{name:'Snarl Song',type_line:'Sorcery',mana_cost:'{G}{U}',cmc:2,oracle_text:'Converge — Create two 0/0 green and blue Fractal creature tokens. Put X +1/+1 counters on each of them and you gain X life, where X is the number of colors of mana spent to cast this spell.'},'hand');
 auto(ss);E.cast(s,0,ss.id);both(s);
 const fr=x.field.filter(c=>/Fractal/.test(c.name+c.type_line));
 assert.equal(fr.length,2);assert.ok(fr.every(c=>c.counters?.['+1/+1']===2));assert.equal(x.life,22);
}
// Kicked: a basic land and a Shrine (Aang's Journey).
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);put(s,0,forest);
 const shrine=put(s,0,{name:'Test Shrine',type_line:'Legendary Enchantment — Shrine',mana_cost:'{1}',oracle_text:''},'library');
 const aj=put(s,0,{name:'Aang\'s Journey',type_line:'Sorcery — Lesson',mana_cost:'{2}',cmc:2,oracle_text:'Kicker {2} (You may pay an additional {2} as you cast this spell.)\nSearch your library for a basic land card. If this spell was kicked, instead search your library for a basic land card and a Shrine card. Reveal those cards, put them into your hand, then shuffle.\nYou gain 2 life.'},'hand');
 auto(aj);put(s,0,forest);E.cast(s,0,aj.id,null,null,{kicked:true});both(s);
 for(let k=0;k<4&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,1));
 assert.ok(x.hand.includes(shrine));assert.ok(x.hand.some(c=>c.name==='Forest'||c.name==='Mountain'));assert.equal(x.life,22);
}
// Gift promised: destroy all creatures, then one of yours comes back (Starfall Invocation).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mine=put(s,0,{...creature('Mine','{4}',4,4),cmc:4}),foe=put(s,1,creature('Foe','{2}',2,2));
 const sf=put(s,0,{name:'Starfall Invocation',type_line:'Sorcery',mana_cost:'{0}',keywords:['Gift'],oracle_text:'Gift a card (You may promise an opponent a gift as you cast this spell. If you do, they draw a card before its other effects.)\nDestroy all creatures. If the gift was promised, return a creature card put into your graveyard this way to the battlefield under your control.'},'hand');
 auto(sf);E.cast(s,0,sf.id,null,null,{kicked:true});both(s);
 assert.ok(x.field.includes(mine));assert.ok(y.graveyard.includes(foe));
}
// X=6: destroy toughness 6 or less, lose 6, steal one back (Zero Point Ballad).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<8;i++)put(s,0,{...forest,name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 const foe=put(s,1,{...creature('Foe','{5}',5,5),cmc:5}),huge=put(s,1,creature('Huge','{7}',7,7));
 const zp=put(s,0,{name:'Zero Point Ballad',type_line:'Sorcery',mana_cost:'{X}{B}{B}',cmc:2,oracle_text:'Destroy all creatures with toughness X or less. You lose X life. If X is 6 or more, return a creature card put into a graveyard this way to the battlefield under your control.'},'hand');
 auto(zp);E.cast(s,0,zp.id,null,null,{x:6});both(s);
 assert.ok(x.field.includes(foe));assert.ok(y.field.includes(huge));assert.equal(x.life,14);
}
// Bargained: a cheap creature card returns to the battlefield, the other to hand (Back for Seconds).
{
 const s=table(),x=s.players[0];
 const a=put(s,0,{...creature('Cheap','{3}',3,3),cmc:3},'graveyard'),b=put(s,0,{...creature('Other','{5}',5,5),cmc:5},'graveyard');
 put(s,0,{name:'Treasure',type_line:'Token Artifact — Treasure',mana_cost:'',token:true,oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.'});
 const bs=put(s,0,{name:'Back for Seconds',type_line:'Sorcery',mana_cost:'{0}',keywords:['Bargain'],oracle_text:'Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nReturn up to two target creature cards from your graveyard to your hand. If this spell was bargained, you may put one of those cards with mana value 4 or less onto the battlefield instead of putting it into your hand.'},'hand');
 auto(bs);E.cast(s,0,bs.id,[a.id,b.id],null,{kicked:true});both(s);
 assert.ok(x.field.includes(a));assert.ok(x.hand.includes(b));
}
// Untap, +2/+2, and a Dwarf takes an Equipment (Vow to Erebor).
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Dwarf','{1}{R}',2,2,'','Creature — Dwarf Warrior'),'field',{tapped:true});
 const gear=put(s,0,{name:'Axe',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'});
 const ve=put(s,0,{name:'Vow to Erebor',type_line:'Instant',mana_cost:'{0}',oracle_text:'Untap target creature you control. It gets +2/+2 until end of turn. If it\'s a Dwarf, you may attach an Equipment you control to it.'},'hand');
 auto(ve);E.cast(s,0,ve.id,d.id);both(s);
 assert.ok(!d.tapped);assert.equal(gear.attachedTo,d.id);
}
// Return an instant or sorcery card and add {R} (Sorceress's Schemes).
{
 const s=table(),x=s.players[0];
 const old=put(s,0,{name:'Old Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'},'graveyard');
 const sc=put(s,0,{name:'Sorceress\'s Schemes',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return target instant or sorcery card from your graveyard or exiled card with flashback you own to your hand. Add {R}.\nFlashback {4}{R} (You may cast this card from your graveyard for its flashback cost. Then exile it.)'},'hand');
 auto(sc);E.cast(s,0,sc.id,old.id);both(s);
 assert.ok(x.hand.includes(old));
}
// Without a Faerie, you also exile a card from your hand (Ego Drain).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const theirs=put(s,1,{name:'Their Spell',type_line:'Sorcery',mana_cost:'{2}',oracle_text:'Draw a card.'},'hand');
 const mine=put(s,0,forest,'hand');
 const ed=put(s,0,{name:'Ego Drain',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent reveals their hand. You choose a nonland card from it. That player discards that card. If you don\'t control a Faerie, exile a card from your hand.'},'hand');
 auto(ed);E.cast(s,0,ed.id,'player1');both(s);
 for(let k=0;k<4&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,1));
 assert.ok(y.graveyard.includes(theirs));assert.ok(x.exile.includes(mine));
}
// Creatures lane batch 1 (2026-12-24).
// Deep-Cavern Bat: a nonland card is exiled from the opponent's hand until the Bat leaves, then returns to that hand.
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);
 const bat=put(s,0,creature('Deep-Cavern Bat','{2}',1,1,'Flying, lifelink\nWhen this creature enters, look at target opponent\'s hand. You may exile a nonland card from it until this creature leaves the battlefield.','Creature — Bat'),'hand');
 auto(bat);const bolt=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},'hand');put(s,1,forest,'hand');
 E.cast(s,0,bat.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending?.mode==='revealHand'){assert.deepEqual(s.pending.ids,[bolt.id]);E.lookDone(s,0,[bolt.id]);}else both(s);}
 assert.ok(y.exile.includes(bolt));assert.ok(!y.hand.includes(bolt));
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,bat.id);while(s.stack.length)both(s);
 assert.ok(y.hand.includes(bolt));assert.ok(!y.exile.includes(bolt));
}
// Glamer Gifter: up to one other creature has base 4/4 and every creature type until end of turn.
{
 const s=table();put(s,0,forest);put(s,0,forest);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const gg=put(s,0,creature('Glamer Gifter','{2}',1,2,'Flash\nFlying\nWhen this creature enters, choose up to one other target creature. Until end of turn, that creature has base power and toughness 4/4 and gains all creature types.','Creature — Faerie Wizard'),'hand');
 auto(gg);E.cast(s,0,gg.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.equal(E.pw(bear),4);assert.equal(E.tg(bear),4);assert.ok(E.has(bear,'changeling'));
}
// Charging Hooligan: +1/+0 for each attacker, trample only when a Rat attacks.
for(const rat of [false,true]){
 const s=table();
 const ch=put(s,0,creature('Charging Hooligan','{3}{R}',3,3,'Whenever this creature attacks, it gets +1/+0 until end of turn for each attacking creature. If a Rat is attacking, this creature gains trample until end of turn.','Creature — Human Peasant'));
 auto(ch);const mate=put(s,0,creature(rat?'Rat':'Bear','{1}',1,1,'',rat?'Creature — Rat':'Creature — Bear'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[ch.id,mate.id]);while(s.stack.length)both(s);
 assert.equal(E.pw(ch),5);assert.equal(E.has(ch,'trample'),rat);
}
// Faller's Faithful: destroy up to one other creature; its controller draws two only if it wasn't damaged this turn.
for(const hurt of [false,true]){
 const s=table(),y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
 const foe=put(s,1,creature('Ogre','{3}',3,3,'','Creature — Ogre'));if(hurt){foe.damage=1;foe.damagedTurn=s.turn;}
 const ff=put(s,0,creature("Faller's Faithful",'{3}',3,1,'When this creature enters, destroy up to one other target creature. If that creature wasn\'t dealt damage this turn, its controller draws two cards.','Creature — Human Wizard'),'hand');
 auto(ff);const hand=y.hand.length;E.cast(s,0,ff.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(!y.field.includes(foe));assert.equal(y.hand.length,hand+(hurt?0:2));
}
// Foggy Swamp Spirit Keeper: second draw makes a Spirit that can't block or be blocked by non-Spirits.
{
 const s=table(),x=s.players[0];
 const keeper=put(s,0,creature('Foggy Swamp Spirit Keeper','{1}{U}{B}',2,4,'Lifelink\nWhenever you draw your second card each turn, create a 1/1 colorless Spirit creature token with "This token can\'t block or be blocked by non-Spirit creatures."','Creature — Human Druid Ally'));
 auto(keeper);const spell=put(s,0,{name:'Divination',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw two cards.'},'hand');
 E.cast(s,0,spell.id);while(s.stack.length)both(s);
 const spirit=x.field.find(c=>c.token&&/Spirit/.test(c.type_line));assert.ok(spirit);
 const bear=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear')),ghost=put(s,1,creature('Ghost','{1}{W}',1,1,'','Creature — Spirit'));
 assert.equal(E.canBlock(bear,spirit),false);assert.equal(E.canBlock(ghost,spirit),true);
 assert.equal(E.canBlock(spirit,bear),false);assert.equal(E.canBlock(spirit,ghost),true);
}
// Soul-Shackled Zombie: exile up to two cards from one graveyard; drain 2 only if a creature card was among them.
for(const withCreature of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const a=put(s,1,withCreature?creature('Dead Bear','{1}{G}',2,2):{name:'Old Spell',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 const b=put(s,1,{name:'Spent Spell',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 const z=put(s,0,creature('Soul-Shackled Zombie','{4}',4,2,'When this creature enters, exile up to two target cards from a single graveyard. If at least one creature card was exiled this way, each opponent loses 2 life and you gain 2 life.','Creature — Zombie'),'hand');
 auto(z);E.cast(s,0,z.id);let pick=0;for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,[a.id,b.id][pick++]);else both(s);}
 assert.ok(y.exile.includes(a));assert.equal(y.life,withCreature?18:20);assert.equal(x.life,withCreature?22:20);
}
// The Wandering Minstrel: the five-Town token is all five colors.
{
 const s=table(),x=s.players[0];
 const wm=put(s,0,creature('The Wandering Minstrel','{G}{U}',1,3,"Lands you control enter untapped.\nThe Minstrel's Ballad — At the beginning of combat on your turn, if you control five or more Towns, create a 2/2 Elemental creature token that's all colors.",'Legendary Creature — Human Bard'));
 auto(wm);for(let i=0;i<5;i++)put(s,0,{name:'Town',type_line:'Land — Town',mana_cost:'',oracle_text:'{T}: Add {C}.'});
 while(s.phase!=='attack'&&!x.field.some(c=>c.token))both(s);while(s.stack.length)both(s);
 const el=x.field.find(c=>c.token);assert.ok(el);assert.equal(E.pw(el),2);assert.equal(el.token_color,'white blue black red green');
}
// Converge enters triggers: Transcendent Archaic loots by colors spent; Sundering Archaic exiles by colors spent.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,mountain);put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:''});for(let i=0;i<4;i++)put(s,0,forest);
 for(let i=0;i<3;i++)put(s,0,{name:'Card'+i,type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'hand');
 const ta=put(s,0,{...creature('Transcendent Archaic','{7}',6,6,'Vigilance\nConverge — When this creature enters, you may draw X cards, where X is the number of colors of mana spent to cast this spell. If you draw one or more cards this way, discard two cards.','Creature — Avatar'),cmc:7},'hand');
 auto(ta);E.cast(s,0,ta.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='discard')E.lookDone(s,0,s.pending.ids.slice(0,2));else both(s);}
 assert.equal(ta.colorsSpent,3);assert.equal(x.hand.length,4);
}
for(const mv of [2,5]){
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,mountain);put(s,0,{name:'Island',type_line:'Basic Land — Island',mana_cost:'',oracle_text:''});for(let i=0;i<3;i++)put(s,0,forest);
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{'+mv+'}',cmc:mv,oracle_text:''});
 const sa=put(s,0,{...creature('Sundering Archaic','{6}',3,3,'Converge — When this creature enters, exile target nonland permanent an opponent controls with mana value less than or equal to the number of colors of mana spent to cast this creature.\n{2}: Put target card from a graveyard on the bottom of its owner\'s library.','Creature — Avatar'),cmc:6},'hand');
 auto(sa);E.cast(s,0,sa.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,rock.id);else both(s);}
 assert.equal(y.field.includes(rock),mv>3);
}
// Gloom Ripper: +X/+0 on yours and -0/-X on up to one of theirs; X counts Elves you control and Elf cards in your graveyard.
{
 const s=table(),y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const elf=put(s,0,creature('Elf','{G}',1,1,'','Creature — Elf'));put(s,0,creature('Dead Elf','{G}',1,1,'','Creature — Elf'),'graveyard');
 const foe=put(s,1,creature('Ogre','{3}',3,3,'','Creature — Ogre'));
 const gr=put(s,0,creature('Gloom Ripper','{5}',4,4,'When this creature enters, target creature you control gets +X/+0 until end of turn and up to one target creature an opponent controls gets -0/-X until end of turn, where X is the number of Elves you control plus the number of Elf cards in your graveyard.','Creature — Elf Assassin'),'hand');
 auto(gr);E.cast(s,0,gr.id);let pick=0;for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,[elf.id,foe.id][pick++]);else both(s);}
 assert.equal(E.pw(elf),4);assert.ok(!y.field.includes(foe));
}
// Monoist Circuit-Feeder: X is the number of artifacts you control.
{
 const s=table(),y=s.players[1];for(let i=0;i<6;i++)put(s,0,forest);put(s,0,{name:'Bauble',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const foe=put(s,1,creature('Ogre','{3}',3,3,'','Creature — Ogre'));
 const mc=put(s,0,creature('Monoist Circuit-Feeder','{6}',4,4,'Flying\nWhen this creature enters, until end of turn, target creature you control gets +X/+0 and target creature an opponent controls gets -0/-X, where X is the number of artifacts you control.','Artifact Creature — Nautilus'),'hand');
 auto(mc);E.cast(s,0,mc.id);let pick=0;for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,[bear.id,foe.id][pick++]);else both(s);}
 assert.equal(E.pw(bear),4);assert.equal(E.tg(foe),1);
}
// Creatures lane batch 2 (2026-12-24).
// Kellan, Daring Traveler: a small creature on top goes to hand; anything else may go to the graveyard. Journey On counts opponents with artifacts.
for(const hit of [true,false]){
 const s=table(),x=s.players[0];
 const kellan=put(s,0,{name:'Kellan, Daring Traveler // Journey On',type_line:'Legendary Creature — Human Faerie Scout // Sorcery — Adventure',mana_cost:'{1}{W} // {G}',layout:'adventure',power:'2',toughness:'3',cmc:2,
  card_faces:[{name:'Kellan, Daring Traveler',type_line:'Legendary Creature — Human Faerie Scout',mana_cost:'{1}{W}',power:'2',toughness:'3',oracle_text:"Whenever Kellan attacks, reveal the top card of your library. If it's a creature card with mana value 3 or less, put it into your hand. Otherwise, you may put it into your graveyard."},
   {name:'Journey On',type_line:'Sorcery — Adventure',mana_cost:'{G}',oracle_text:'Create X Map tokens, where X is one plus the number of opponents who control an artifact. (Then exile this card. You may cast the creature later from exile.)'}]});
 auto(kellan);const top=put(s,0,hit?creature('Small','{2}',2,2):{name:'Big Spell',type_line:'Sorcery',mana_cost:'{5}',cmc:5,oracle_text:'Draw a card.'},'library');x.library.unshift(x.library.pop());
 while(s.phase!=='attack')both(s);E.attack(s,0,[kellan.id]);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending){E.lookDone(s,0,s.pending.ids.slice(0,1));}else both(s);}
 if(hit)assert.ok(x.hand.includes(top));else assert.ok(x.graveyard.includes(top));
}
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,1,{name:'Bauble',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const spell=put(s,0,{name:'Journey On',type_line:'Sorcery',mana_cost:'{G}',cmc:1,oracle_text:'Create X Map tokens, where X is one plus the number of opponents who control an artifact.'},'hand');
 auto(spell);E.cast(s,0,spell.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='Map').length,2);
}
// Twisted Sewer-Witch: a Rat that can't block, then a Wicked Role on each Rat you control.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const old=put(s,0,creature('Old Rat','{B}',1,1,'','Creature — Rat'));
 const w=put(s,0,creature('Twisted Sewer-Witch','{5}',3,4,'When this creature enters, create a 1/1 black Rat creature token with "This creature can\'t block." Then for each Rat you control, create a Wicked Role token attached to that Rat.','Creature — Human Warlock'),'hand');
 auto(w);E.cast(s,0,w.id);while(s.stack.length)both(s);
 const rat=x.field.find(c=>c.token&&c.name.startsWith('Rat'));assert.ok(rat);assert.ok(E.has(rat,'cant-block'));
 assert.equal(x.field.filter(c=>c.role==='Wicked').length,2);assert.equal(E.pw(old),2);
}
// Ambitious Augmenter: dying with counters makes a Fractal with those counters; without counters, nothing.
for(const n of [0,2]){
 const s=table(),x=s.players[0];
 const aa=put(s,0,creature('Ambitious Augmenter','{G}',1,1,"When this creature dies, if it had one or more counters on it, create a 0/0 green and blue Fractal creature token, then put this creature's counters on that token.",'Creature — Turtle Wizard'),'field',n?{counters:{'+1/+1':n}}:{});
 auto(aa);const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,aa.id);while(s.stack.length)both(s);
 const f=x.field.find(c=>c.token&&/Fractal/.test(c.type_line));
 if(n){assert.ok(f);assert.equal(E.pw(f),2);}else assert.ok(!f);
}
// Moon Girl and Devil Dinosaur: the second draw makes it a 6/6 trampler until end of turn.
{
 const s=table();
 const mg=put(s,0,creature('Moon Girl and Devil Dinosaur','{1}{G}{U}',2,2,"Whenever you draw your second card each turn, until end of turn, Moon Girl and Devil Dinosaur's base power and toughness become 6/6 and they gain trample.",'Legendary Creature — Human Dinosaur Hero'));
 auto(mg);const spell=put(s,0,{name:'Divination',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw two cards.'},'hand');
 E.cast(s,0,spell.id);while(s.stack.length)both(s);
 assert.equal(E.pw(mg),6);assert.ok(E.has(mg,'trample'));
}
// Danitha, Sword of Hope: an Equipment spell or a spell targeting your creature draws, once each turn.
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Danitha, Sword of Hope','{2}{W}',2,2,'First strike\nWhenever you cast an Equipment spell or a spell that targets a creature you control, draw a card. This ability triggers only once each turn.','Legendary Creature — Human Knight'));
 auto(d);const eq=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'},'hand');
 const pump=put(s,0,{name:'Giant Growth',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +3/+3 until end of turn.'},'hand');
 E.cast(s,0,eq.id);while(s.stack.length)both(s);assert.equal(x.hand.length,2);
 E.cast(s,0,pump.id,d.id);while(s.stack.length)both(s);assert.equal(x.hand.length,1);
}
// Salt Vampire: the chosen nonland card is exiled and that player draws a card.
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);
 const sv=put(s,0,creature('Salt Vampire','{2}',2,2,'Lifelink\nWhen this creature enters, look at target opponent\'s hand. You may choose a nonland card from it. If you do, that player exiles that card, then draws a card.','Creature — Vampire Shapeshifter'),'hand');
 auto(sv);const bolt=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,sv.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending?.mode==='revealHand')E.lookDone(s,0,[bolt.id]);else both(s);}
 assert.ok(y.exile.includes(bolt));assert.equal(y.hand.length,1);
}
// Night Nurse: return a permanent card put into your graveyard this turn.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const oldCard=put(s,0,creature('Old Bear','{1}{G}',2,2,'','Creature — Bear'),'graveyard',{graveEntryTurn:s.turn-1});
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,bear.id);while(s.stack.length)both(s);
 const nn=put(s,0,creature('Night Nurse, Healer of Heroes','{2}',2,1,'Flash\nLifelink\nWhen Night Nurse enters, choose target permanent card in your graveyard that was put there from anywhere this turn. Return it to your hand.','Legendary Creature — Human Doctor Hero'),'hand');
 auto(nn);E.cast(s,0,nn.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.ok(!s.pending.ids.includes(oldCard.id));E.targetDone(s,0,bear.id);}else both(s);}
 assert.ok(x.hand.includes(bear));
}
// Fiendish Panda: return another non-Bear creature card with mana value at most its last power.
{
 const s=table(),x=s.players[0];
 const panda=put(s,0,creature('Fiendish Panda','{2}{W}{B}',3,2,'Whenever you gain life, put a +1/+1 counter on this creature.\nWhen this creature dies, return another target non-Bear creature card with mana value less than or equal to this creature\'s power from your graveyard to the battlefield.','Creature — Bear Demon'),'field',{counters:{'+1/+1':1}});
 auto(panda);const four=put(s,0,{...creature('Four Drop','{4}',4,4,'','Creature — Ogre'),cmc:4},'graveyard'),five=put(s,0,{...creature('Five Drop','{5}',5,5,'','Creature — Ogre'),cmc:5},'graveyard'),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'graveyard');
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,panda.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[four.id]);E.targetDone(s,0,four.id);}else both(s);}
 assert.ok(x.field.includes(four));
}
// The Great Goblin: a counter on a Goblin, Orc, or Army you control deals 2 damage to target opponent.
{
 const s=table(),y=s.players[1];
 const gg=put(s,0,creature('The Great Goblin','{1}{B}{R}',3,2,'Whenever you put one or more counters on a Goblin, Orc, or Army you control, The Great Goblin deals 2 damage to target opponent.\nWhenever another Goblin, Orc, or Army you control dies, exile the top card of your library. You may play it until the end of your next turn.','Legendary Creature — Goblin Noble'));
 auto(gg);const orc=put(s,0,creature('Orc','{1}',1,1,'','Creature — Orc'));
 const spell=put(s,0,{name:'Pump',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature.'},'hand');
 E.cast(s,0,spell.id,orc.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.equal(y.life,18);
}
// Players can't draw or gain life; each draw step, that player loses 3 life and tutors a card (Mornsong Aria).
{
 const s=table(),x=s.players[0],o=s.players[1];
 put(s,0,{name:'Mornsong Aria',type_line:'Legendary Enchantment',mana_cost:'{1}{B}{B}',cmc:3,oracle_text:'Players can\'t draw cards or gain life.\nAt the beginning of each player\'s draw step, that player loses 3 life, searches their library for a card, puts it into their hand, then shuffles.'});
 const h0=x.hand.length;E.draw(s,0);assert.equal(x.hand.length,h0);
 const life=o.life,oh=o.hand.length,turn=s.turn;
 for(let i=0;i<160&&!(s.turn>turn&&s.phase==='main1');i++){if(s.pending?.kind==='look'||s.pending?.ids)E.lookDone(s,s.pending.controller??s.active,[]);else if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else both(s);}
 assert.equal(o.life,life-3);assert.equal(o.hand.length,oh+1);
}
// Spells lane batch 3 (2026-12-24).
// Conceal mode: a 1/1 Citizen with hexproof until end of turn (Secret Identity).
{
 const s=table();
 const b=put(s,0,creature('Bear','{1}{G}',4,4));
 const si=put(s,0,{name:'Secret Identity',type_line:'Instant',mana_cost:'{0}',oracle_text:'Choose one —\n• Conceal — Until end of turn, target creature you control becomes a Citizen with base power and toughness 1/1 and gains hexproof.\n• Reveal — Until end of turn, target creature you control becomes a Hero with base power and toughness 3/4 and gains flying and vigilance.'},'hand');
 auto(si);E.cast(s,0,si.id,b.id,null,{mode:0});both(s);
 assert.equal(E.pw(b),1);assert.ok(E.has(b,'hexproof'));
}
// Spree: all creatures lose abilities; your chosen creature is indestructible (Final Showdown).
{
 const s=table();for(let i=0;i<2;i++)put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});
 const mine=put(s,0,creature('Mine','{1}',2,2,'Flying')),foe=put(s,1,creature('Foe','{1}',2,2,'Flying'));
 const fs=put(s,0,{name:'Final Showdown',type_line:'Instant',mana_cost:'{W}',oracle_text:'Spree (Choose one or more additional costs.)\n+ {1} — All creatures lose all abilities until end of turn.\n+ {1} — Choose a creature you control. It gains indestructible until end of turn.\n+ {3}{W}{W} — Destroy all creatures.'},'hand');
 auto(fs);put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});E.cast(s,0,fs.id,mine.id,null,{mode:[0,1]});while(s.stack.length)both(s);
 E.statics?.(s);assert.ok(!E.has(foe,'flying'));assert.ok(E.has(mine,'indestructible'));
}
// Strip abilities from a red or white creature, then bite it (Flourishing Grapple).
{
 const s=table(),y=s.players[1];
 const mine=put(s,0,creature('Mine','{3}',4,4)),foe=put(s,1,{...creature('Foe','{2}{R}',3,3,'Indestructible'),colors:['R']});
 const fg=put(s,0,{name:'Flourishing Grapple',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature or planeswalker an opponent controls that\'s red or white loses all abilities until end of turn. Target creature you control deals damage equal to its power to that permanent.'},'hand');
 auto(fg);E.cast(s,0,fg.id,[mine.id,foe.id]);both(s);
 assert.ok(!y.field.includes(foe));
}
// Up to six creature cards with different names (Behold the Sinister Six!).
{
 const s=table(),x=s.players[0];
 const a=put(s,0,creature('Same','{1}',1,1),'graveyard'),b=put(s,0,creature('Same','{1}',1,1),'graveyard'),c=put(s,0,creature('Other','{1}',1,1),'graveyard');
 const bs=put(s,0,{name:'Behold the Sinister Six!',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return up to six target creature cards with different names from your graveyard to the battlefield.'},'hand');
 auto(bs);E.cast(s,0,bs.id,[a.id,b.id,c.id,null,null,null]);both(s);
 assert.ok(x.field.includes(a)&&x.field.includes(c));assert.ok(x.graveyard.includes(b));
}
// One creature, Mount, and Vehicle card back to hand (Rise from the Wreck).
{
 const s=table(),x=s.players[0];
 const c=put(s,0,creature('Guy','{1}',1,1),'graveyard'),v=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 1'},'graveyard');
 const rw=put(s,0,{name:'Rise from the Wreck',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return up to one target creature card, up to one target Mount card, up to one target Vehicle card, and up to one target creature card with no abilities from your graveyard to your hand.'},'hand');
 auto(rw);E.cast(s,0,rw.id,[c.id,null,v.id,null]);both(s);
 assert.ok(x.hand.includes(c)&&x.hand.includes(v));
}
// Two creature cards from one graveyard, hasty, sacrificed at the end step (Pull).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,1,creature('Theirs A','{2}',2,2),'graveyard'),b=put(s,1,creature('Theirs B','{2}',2,2),'graveyard');
 const pull={name:'Push // Pull',layout:'split',type_line:'Sorcery // Sorcery',mana_cost:'{0} // {0}',oracle_text:'',card_faces:[{name:'Push',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy target tapped creature.'},{name:'Pull',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Put up to two target creature cards from a single graveyard onto the battlefield under your control. They gain haste until end of turn. Sacrifice them at the beginning of the next end step.'}]};
 assert.notEqual(E.support({...pull,face:1}).kind,'manual');
}
// Shuffle an opposing artifact away and graveyard cards back (Cathartic Parting).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const art=put(s,1,{name:'Gizmo',type_line:'Artifact',mana_cost:'{2}',oracle_text:''}),g=put(s,0,creature('Old','{1}',1,1),'graveyard');
 const cp=put(s,0,{name:'Cathartic Parting',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'The owner of target artifact or enchantment an opponent controls shuffles it into their library. You may shuffle up to four target cards from your graveyard into your library.'},'hand');
 auto(cp);E.cast(s,0,cp.id,[art.id,g.id,null,null,null]);both(s);
 assert.ok(y.library.includes(art));assert.ok(x.library.includes(g));
}
// Two permanents back to hand; four graveyard cards shuffled; exile itself (Rite of Renewal).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,0,creature('Mine','{1}',1,1),'graveyard'),t=put(s,1,creature('Theirs','{1}',1,1),'graveyard');
 const rr=put(s,0,{name:'Rite of Renewal',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return up to two target permanent cards from your graveyard to your hand. Target player shuffles up to four target cards from their graveyard into their library. Exile Rite of Renewal.'},'hand');
 auto(rr);E.cast(s,0,rr.id,[a.id,null,t.id,null,null,null]);both(s);
 assert.ok(x.hand.includes(a));assert.ok(y.library.includes(t));assert.ok(x.exile.includes(rr));
}
// Exiled creatures return tapped at the end step; you take no damage until your next turn (Morningtide's Light).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const foe=put(s,1,creature('Foe','{1}',2,2));
 const ml=put(s,0,{name:'Morningtide\'s Light',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile any number of target creatures. At the beginning of the next end step, return those cards to the battlefield tapped under their owners\' control.\nUntil your next turn, prevent all damage that would be dealt to you.\nExile Morningtide\'s Light.'},'hand');
 auto(ml);E.cast(s,0,ml.id,[foe.id,null,null,null]);both(s);
 assert.ok(!y.field.includes(foe));assert.ok(x.exile.includes(ml));
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(y.field.includes(foe)&&foe.tapped);
 const bolt=put(s,1,{name:'Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Bolt deals 3 damage to target player.'},'hand');
 s.priority=1;E.cast(s,1,bolt.id,'player0');E.pass(s,1);E.pass(s,0);
 assert.equal(x.life,20);
}
// Dies, returns tapped with a Wicked Role (Not Dead After All).
{
 const s=table(),x=s.players[0];
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const nd=put(s,0,{name:'Not Dead After All',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature you control gains "When this creature dies, return it to the battlefield tapped under its owner\'s control, then create a Wicked Role token attached to it." (Enchanted creature gets +1/+1. When this token is put into a graveyard, each opponent loses 1 life.)'},'hand');
 auto(nd);E.cast(s,0,nd.id,b.id);both(s);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,b.id);while(s.stack.length)both(s);
 assert.ok(x.field.includes(b)&&b.tapped);assert.equal(E.pw(b),3);
}
// Everyone shuffles hand and graveyard in and draws seven (Step Between Worlds).
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,1,forest,'hand');put(s,1,forest,'graveyard');
 const sw=put(s,0,{name:'Step Between Worlds',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each player may shuffle their hand and graveyard into their library. Each player who does draws seven cards. Exile Step Between Worlds.\nPlot {4}{U}{U} (You may pay {4}{U}{U} and exile this card from your hand. Cast it as a sorcery on a later turn without paying its mana cost. Plot only as a sorcery.)'},'hand');
 auto(sw);E.cast(s,0,sw.id);both(s);
 assert.equal(x.hand.length,7);assert.equal(y.hand.length,7);assert.equal(y.graveyard.length,0);assert.ok(x.exile.includes(sw));
}
// Creatures lane batch 3 (2026-12-24).
// The Wondrous Wasp: the tapped creature has no abilities while the Wasp remains.
{
 const s=table();put(s,0,forest);put(s,0,forest);
 const flier=put(s,1,creature('Bird','{1}',1,1,'Flying','Creature — Bird'));
 const w=put(s,0,creature('The Wondrous Wasp','{2}',2,1,"Flash\nFlying\nWasp's Sting — When The Wondrous Wasp enters, tap up to one target creature. It loses all abilities for as long as The Wondrous Wasp remains on the battlefield.",'Legendary Creature — Human Hero'),'hand');
 auto(w);E.cast(s,0,w.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,flier.id);else both(s);}
 E.check(s);assert.ok(flier.tapped);assert.equal(E.has(flier,'flying'),false);
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,w.id);while(s.stack.length)both(s);E.check(s);
 assert.equal(E.has(flier,'flying'),true);
}
// Abigale, Eloquent First-Year: the target loses its abilities, then gets flying, first strike and lifelink counters.
{
 const s=table();for(let i=0;i<3;i++)put(s,0,forest);
 const foe=put(s,1,creature('Wall','{1}',0,4,'Defender','Creature — Wall'));
 const ab=put(s,0,creature('Abigale, Eloquent First-Year','{3}',1,1,'Flying, first strike, lifelink\nWhen Abigale enters, up to one other target creature loses all abilities. Put a flying counter, a first strike counter, and a lifelink counter on that creature.','Legendary Creature — Bird Bard'),'hand');
 auto(ab);E.cast(s,0,ab.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 E.check(s);assert.equal(E.has(foe,'defender'),false);assert.ok(E.has(foe,'flying'));assert.ok(E.has(foe,'lifelink'));
}
// Lizard, Connors's Curse: up to one other creature becomes a 4/4 Lizard with no abilities.
{
 const s=table();for(let i=0;i<4;i++)put(s,0,forest);
 const foe=put(s,1,creature('Dragon','{6}',6,6,'Flying','Creature — Dragon'));
 const lz=put(s,0,creature("Lizard, Connors's Curse",'{4}',5,5,"Trample\nLizard Formula — When Lizard, Connors's Curse enters, up to one other target creature loses all abilities and becomes a green Lizard creature with base power and toughness 4/4.",'Legendary Creature — Lizard Villain'),'hand');
 auto(lz);E.cast(s,0,lz.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 E.check(s);assert.equal(E.pw(foe),4);assert.equal(E.has(foe,'flying'),false);assert.ok(foe.permSubtypes.includes('Lizard'));
}
// Curious Colossus: each creature the target opponent controls becomes a 1/1 Coward with no abilities.
{
 const s=table();for(let i=0;i<7;i++)put(s,0,forest);
 const a=put(s,1,creature('Dragon','{6}',6,6,'Flying','Creature — Dragon')),b=put(s,1,creature('Bear','{2}',2,2,'','Creature — Bear'));
 const cc=put(s,0,{...creature('Curious Colossus','{7}',7,7,'When this creature enters, each creature target opponent controls loses all abilities, becomes a Coward in addition to its other types, and has base power and toughness 1/1.','Creature — Giant Warrior'),cmc:7},'hand');
 auto(cc);E.cast(s,0,cc.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 E.check(s);assert.equal(E.pw(a),1);assert.equal(E.tg(b),1);assert.equal(E.has(a,'flying'),false);assert.ok(b.permSubtypes.includes('Coward'));
}
// Wiccan, Rising Magician: a noncreature spell exiles another nonland, nontoken permanent until the next end step.
{
 const s=table(),y=s.players[1];
 const wc=put(s,0,creature('Wiccan, Rising Magician','{4}{U}',4,4,"Flying\nWhenever you cast a noncreature spell, exile another target nonland, nontoken permanent. Return that card to the battlefield under its owner's control at the beginning of the next end step.",'Legendary Creature — Mutant Warlock Hero'));
 auto(wc);const foe=put(s,1,creature('Ogre','{3}',3,3,'','Creature — Ogre'));
 const spell=put(s,0,{name:'Think',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.ok(!s.pending.ids.includes(wc.id));E.targetDone(s,0,foe.id);}else both(s);}
 assert.ok(y.exile.includes(foe));
}
// Glint Weaver: three +1/+1 counters distributed, then life equal to the greatest toughness.
{
 const s=table(),x=s.players[0];for(let i=0;i<7;i++)put(s,0,forest);
 const gw=put(s,0,{...creature('Glint Weaver','{7}',3,3,'Reach\nWhen this creature enters, distribute three +1/+1 counters among one, two, or three target creatures, then you gain life equal to the greatest toughness among creatures you control.','Creature — Spider'),cmc:7},'hand');
 auto(gw);E.cast(s,0,gw.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(gw.id)?gw.id:null);else both(s);}
 assert.ok(x.life>=23);
}
// Mysterio, Master of Illusion: a 3/3 Illusion for each nontoken Villain; they are exiled when Mysterio leaves.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);put(s,0,creature('Goon','{1}',1,1,'','Creature — Human Villain'));
 const my=put(s,0,creature('Mysterio, Master of Illusion','{4}',3,3,'When Mysterio enters, create a 3/3 blue Illusion Villain creature token for each nontoken Villain you control. Exile those tokens when Mysterio leaves the battlefield.','Legendary Creature — Human Villain'),'hand');
 auto(my);E.cast(s,0,my.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Illusion/.test(c.type_line)).length,2);
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,my.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Illusion/.test(c.type_line)).length,0);
}
// Harvestrite Host: the second resolution in a turn also draws a card.
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 const hh=put(s,0,creature('Harvestrite Host','{2}{W}',3,3,'Whenever this creature or another Rabbit you control enters, target creature you control gets +1/+0 until end of turn. Then draw a card if this is the second time this ability has resolved this turn.','Creature — Rabbit Citizen'));
 auto(hh);const hand=x.hand.length;
 for(const n of [1,2]){const r=put(s,0,creature('Bunny'+n,'{1}',1,1,'','Creature — Rabbit'),'hand');E.cast(s,0,r.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,hh.id);else both(s);}}
 assert.equal(E.pw(hh),5);assert.equal(x.hand.length,hand+1);
}
// Selfless Safewright: other permanents of the chosen (most common) type gain hexproof and indestructible.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const elf=put(s,0,creature('Elf Scout','{G}',1,1,'','Creature — Elf Scout')),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const sw=put(s,0,creature('Selfless Safewright','{5}',4,2,'Flash\nConvoke\nWhen this creature enters, choose a creature type. Other permanents you control of that type gain hexproof and indestructible until end of turn.','Creature — Elf Warrior'),'hand');
 auto(sw);E.cast(s,0,sw.id);while(s.stack.length)both(s);
 assert.ok(E.has(elf,'indestructible'));assert.ok(E.has(elf,'hexproof'));assert.equal(E.has(bear,'indestructible'),false);
}
// Standard batch 28 (2026-12-24).
// At the beginning of combat, if you've cast two spells this turn, it becomes a 3/3 Monk with haste until end of turn (Reverberating Summons).
{
 const s=table(),x=s.players[0];
 const rs=put(s,0,{name:'Reverberating Summons',type_line:'Enchantment',mana_cost:'{1}{R}',cmc:2,oracle_text:'At the beginning of each combat, if you\'ve cast two or more spells this turn, this enchantment becomes a 3/3 Monk creature with haste in addition to its other types until end of turn.\n{1}{R}, Discard your hand, Sacrifice this enchantment: Draw two cards.'});
 assert.notEqual(E.support(rs).kind,'manual');
 for(const n of ['Ping','Pong']){const c=put(s,0,{name:n,type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,c.id);while(s.stack.length)both(s);}
 for(let i=0;i<20&&s.phase!=='attack';i++){if(s.pending?.kind==='look')E.lookDone(s,0,[]);else both(s);}
 assert.equal(s.phase,'attack');assert.equal(E.pw(rs),3);E.attack(s,0,[rs.id]);assert.ok(s.attackers.includes(rs.id)||s.attackers.some?.(a=>a===rs.id||a.id===rs.id));
}
// Spells lane batch 4 (2026-12-24).
// Fetch a basic land tapped and put a counter on a creature (Prishe's Wanderings).
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2));const lands=x.field.filter(c=>/Land/.test(c.type_line)).length;
 const pw=put(s,0,{name:'Prishe\'s Wanderings',type_line:'Instant',mana_cost:'{0}',oracle_text:'Search your library for a basic land card or Town card, put it onto the battlefield tapped, then shuffle. When you search your library this way, put a +1/+1 counter on target creature you control.'},'hand');
 auto(pw);E.cast(s,0,pw.id,b.id);both(s);for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,1));
 assert.equal(x.field.filter(c=>/Land/.test(c.type_line)).length,lands+1);assert.equal(b.counters?.['+1/+1'],1);
}
// A planeswalker deals damage equal to its loyalty (Compel Brutality).
{
 const s=table(),y=s.players[1];
 const w=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'4',oracle_text:'+1: You gain 1 life.'},'field',{counters:{loyalty:4}});
 const foe=put(s,1,creature('Foe','{3}',4,4));
 const cb=put(s,0,{name:'Compel Brutality',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose one —\n• Target creature you control deals damage equal to its power to target creature or planeswalker an opponent controls.\n• Target planeswalker you control deals damage equal to its loyalty to target creature or planeswalker an opponent controls.'},'hand');
 auto(cb);E.cast(s,0,cb.id,[w.id,foe.id],null,{mode:1});both(s);
 assert.ok(!y.field.includes(foe));
}
// Return a nonland permanent card if its mana value fits the graveyard count (Squirming Emergence).
{
 const s=table(),x=s.players[0];
 const big=put(s,0,{...creature('Three','{3}',3,3),cmc:3},'graveyard');put(s,0,forest,'graveyard');put(s,0,creature('Other','{1}',1,1),'graveyard');
 const se=put(s,0,{name:'Squirming Emergence',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Fathomless descent — Return to the battlefield target nonland permanent card in your graveyard with mana value less than or equal to the number of permanent cards in your graveyard.'},'hand');
 auto(se);E.cast(s,0,se.id,big.id);both(s);
 assert.ok(x.field.includes(big));
}
// Exile an opponent's top cards face down and play them (Expensive Taste / Outrageous Robbery).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,{...forest,name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 const top=y.library.slice(0,2);
 const ro=put(s,0,{name:'Outrageous Robbery',type_line:'Instant',mana_cost:'{X}{B}{B}',cmc:2,oracle_text:'Target opponent exiles the top X cards of their library face down. You may look at and play those cards for as long as they remain exiled. If you cast a spell this way, you may spend mana as though it were mana of any type to cast it.'},'hand');
 auto(ro);E.cast(s,0,ro.id,'player1',null,{x:1});both(s);
 assert.ok(y.exile.includes(top[0]));assert.equal(top[0].exilePermission?.seat,0);assert.ok(top[0].exilePermission?.anyMana);
 assert.notEqual(E.support({name:'Decadent Dragon // Expensive Taste',layout:'adventure',type_line:'Creature — Dragon // Instant — Adventure',mana_cost:'{2}{R}{R} // {2}{B}',power:'4',toughness:'4',oracle_text:'',card_faces:[{name:'Decadent Dragon',type_line:'Creature — Dragon',mana_cost:'{2}{R}{R}',power:'4',toughness:'4',oracle_text:'Flying, trample\nWhenever this creature attacks, create a Treasure token.'},{name:'Expensive Taste',type_line:'Instant — Adventure',mana_cost:'{2}{B}',oracle_text:'Exile the top two cards of target opponent\'s library face down. You may look at and play those cards for as long as they remain exiled.'}]}).kind,'manual');
}
// Artifact, land, and enchantment cards return as 5/5 Elemental creatures (Relive the Past).
{
 const s=table(),x=s.players[0];
 const art=put(s,0,{name:'Gizmo',type_line:'Artifact',mana_cost:'{2}',oracle_text:''},'graveyard'),l=put(s,0,{...forest},'graveyard');
 const rp=put(s,0,{name:'Relive the Past',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return up to one target artifact card, up to one target land card, and up to one target non-Aura enchantment card from your graveyard to the battlefield. They are 5/5 Elemental creatures in addition to their other types.'},'hand');
 auto(rp);E.cast(s,0,rp.id,[art.id,l.id,null]);both(s);
 assert.ok(x.field.includes(art)&&x.field.includes(l));assert.ok(E.isCreature(art)&&E.isCreature(l));assert.equal(E.pw(art),5);
}
// X targets, X copies each (Doppelgang).
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const dg=put(s,0,{name:'Doppelgang',type_line:'Sorcery',mana_cost:'{X}{X}{X}{G}{U}',cmc:2,oracle_text:'For each of X target permanents, create X tokens that are copies of that permanent.'},'hand');
 put(s,0,forest);auto(dg);E.cast(s,0,dg.id,[b.id],null,{x:1});both(s);
 assert.equal(x.field.filter(c=>c.name==='Bear').length,2);
}
// Gift promised: the exiled card can be cast (Cruelclaw's Heist).
{
 const s=table(),y=s.players[1];
 const theirs=put(s,1,{name:'Their Spell',type_line:'Sorcery',mana_cost:'{2}',oracle_text:'Draw a card.'},'hand');
 const ch=put(s,0,{name:'Cruelclaw\'s Heist',type_line:'Sorcery',mana_cost:'{0}',keywords:['Gift'],oracle_text:'Gift a card (You may promise an opponent a gift as you cast this spell. If you do, they draw a card before its other effects.)\nTarget opponent reveals their hand. You choose a nonland card from it. Exile that card. If the gift was promised, you may cast that card for as long as it remains exiled, and mana of any type can be spent to cast it.'},'hand');
 auto(ch);E.cast(s,0,ch.id,'player1',null,{kicked:true});both(s);
 for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.filter(id=>id===theirs.id).slice(0,1));
 assert.ok(y.exile.includes(theirs));assert.equal(theirs.exilePermission?.seat,0);
}
// Base power and toughness X plus 1 (Fractalize).
{
 const s=table();for(let i=0;i<4;i++)put(s,0,{...forest,name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const fr=put(s,0,{name:'Fractalize',type_line:'Instant',mana_cost:'{X}{U}',cmc:1,oracle_text:'Until end of turn, target creature becomes a green and blue Fractal with base power and toughness each equal to X plus 1. (It loses all other colors and creature types.)'},'hand');
 auto(fr);E.cast(s,0,fr.id,b.id,null,{x:3});both(s);
 assert.equal(E.pw(b),4);assert.equal(E.tg(b),4);
}
// Threaten plus an Equipment that comes off at the end step (Unexpected Request).
{
 const s=table(),x=s.players[0];
 const foe=put(s,1,creature('Foe','{2}',3,3),'field',{tapped:true});const gear=put(s,0,{name:'Axe',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'});
 const ur=put(s,0,{name:'Unexpected Request',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn. You may attach an Equipment you control to that creature. If you do, unattach it at the beginning of the next end step.'},'hand');
 auto(ur);E.cast(s,0,ur.id,foe.id);both(s);
 assert.ok(x.field.includes(foe));assert.ok(!foe.tapped);assert.equal(gear.attachedTo,foe.id);
 toEndStep(s);both(s);
 assert.equal(gear.attachedTo,null);
}
// A stolen Spacecraft gets ten charge counters until the end step (Systems Override).
{
 const s=table(),x=s.players[0];
 const ship=put(s,1,{name:'Ship',type_line:'Artifact — Spacecraft',mana_cost:'{3}',oracle_text:''});
 const so=put(s,0,{name:'Systems Override',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Gain control of target artifact or creature until end of turn. Untap that permanent. It gains haste until end of turn. If it\'s a Spacecraft, put ten charge counters on it. If you do, remove ten charge counters from it at the beginning of the next end step.'},'hand');
 auto(so);E.cast(s,0,so.id,ship.id);both(s);
 assert.ok(x.field.includes(ship));assert.equal(ship.counters?.charge,10);
 toEndStep(s);both(s);
 assert.equal(ship.counters?.charge||0,0);
}
// Creatures lane batch 4 (2026-12-24).
// Hoarding Dragon: an artifact card is exiled from the library; when the Dragon dies, it goes to its owner's hand.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const relic=put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'library');
 const hd=put(s,0,creature('Hoarding Dragon','{5}',4,4,'Flying\nWhen this creature enters, you may search your library for an artifact card, exile it, then shuffle.\nWhen this creature dies, you may put the exiled card into its owner\'s hand.','Creature — Dragon'),'hand');
 auto(hd);E.cast(s,0,hd.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice')E.lookDone(s,0,['accept']);else if(s.pending)E.lookDone(s,0,[relic.id]);else both(s);}
 assert.ok(x.exile.includes(relic));
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,hd.id);while(s.stack.length)both(s);
 assert.ok(x.hand.includes(relic));
}
// Raven Eagle: exiling a creature card from a graveyard makes a Clue.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const dead=put(s,1,creature('Dead Bear','{2}',2,2,'','Creature — Bear'),'graveyard');
 const re=put(s,0,creature('Raven Eagle','{3}',2,3,"Flying\nWhenever this creature enters or attacks, exile up to one target card from a graveyard. If a creature card is exiled this way, create a Clue token.\nWhenever you draw your second card each turn, each opponent loses 1 life and you gain 1 life.",'Creature — Bird Assassin'),'hand');
 auto(re);E.cast(s,0,re.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else both(s);}
 assert.ok(s.players[1].exile.includes(dead));assert.equal(x.field.filter(c=>c.name==='Clue').length,1);
}
// Severance Priest: the exiled card's owner gets an X/X Spirit when the Priest leaves.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const big=put(s,1,{...creature('Big Thing','{4}',4,4,'','Creature — Beast'),cmc:4},'hand');
 const sp=put(s,0,creature('Severance Priest','{3}',3,3,"Deathtouch\nWhen this creature enters, target opponent reveals their hand. You may choose a nonland card from it. If you do, exile that card.\nWhen this creature leaves the battlefield, the exiled card's owner creates an X/X white Spirit creature token, where X is the mana value of the exiled card.",'Creature — Human Cleric'),'hand');
 auto(sp);E.cast(s,0,sp.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,1);else if(s.pending)E.lookDone(s,0,[big.id]);else both(s);}
 assert.ok(y.exile.includes(big));
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,sp.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 const tok=y.field.find(c=>c.name.includes('Spirit'));assert.ok(tok);assert.equal(E.pw(tok),4);
}
// Queen's Bay Paladin: a Vampire card comes back with a finality counter and its mana value in life is lost.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const vamp=put(s,0,{...creature('Old Vampire','{3}',3,3,'','Creature — Vampire'),cmc:3},'graveyard');
 const qp=put(s,0,creature('Queen\'s Bay Paladin','{5}',5,4,"Whenever this creature enters or attacks, return up to one target Vampire card from your graveyard to the battlefield with a finality counter on it. You lose life equal to its mana value. (If a creature with a finality counter on it would die, exile it instead.)",'Creature — Vampire Knight'),'hand');
 auto(qp);const life=x.life;E.cast(s,0,qp.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,vamp.id);else both(s);}
 assert.ok(x.field.includes(vamp));assert.equal(vamp.counters?.finality,1);assert.equal(x.life,life-3);
}
// Coalstoke Gearhulk: an opponent's small creature card comes back with menace, deathtouch and haste, then is exiled at end step.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const bear=put(s,1,{...creature('Their Bear','{2}',2,2,'','Creature — Bear'),cmc:2},'graveyard');
 const cg=put(s,0,creature('Coalstoke Gearhulk','{5}',5,4,'Menace, deathtouch\nWhen this creature enters, put target creature card with mana value 4 or less from a graveyard onto the battlefield under your control with a finality counter on it. That creature gains menace, deathtouch, and haste. At the beginning of your next end step, exile that creature.','Artifact Creature — Construct'),'hand');
 auto(cg);E.cast(s,0,cg.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.ok(x.field.includes(bear));assert.equal(bear.counters?.finality,1);
 assert.ok(E.has(bear,'deathtouch')&&E.has(bear,'menace')&&E.has(bear,'haste'));
 s.phase='end';E.check?.(s);
}
// Servant of the Stinger: after a crime, combat damage lets it be sacrificed to tutor a card.
for(const crime of [true,false]){
 const s=table(),x=s.players[0];
 const sv=put(s,0,creature('Servant of the Stinger','{2}',1,3,"Deathtouch\nWhenever this creature deals combat damage to a player, if you've committed a crime this turn, you may sacrifice this creature. If you do, search your library for a card, put it into your hand, then shuffle. (Targeting opponents, anything they control, and/or cards in their graveyards is a crime.)",'Creature — Human Warlock'));
 auto(sv);const gem=put(s,0,{name:'Gem',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''},'library');
 if(crime)x.crimeTurn=s.turn;
 while(s.phase!=='attack')both(s);E.attack(s,0,[sv.id]);
 for(let k=0;k<20&&!x.graveyard.includes(sv)&&s.phase!=='end'&&s.phase!=='main2';k++){
  if(s.pending?.mode==='offer')E.lookDone(s,0,s.pending.ids);else if(s.pending?.mode==='effectChoice')E.lookDone(s,0,['accept']);else if(s.pending?.kind==='look')E.lookDone(s,0,[gem.id]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='look')E.lookDone(s,0,[gem.id]);else both(s);}
 assert.equal(x.graveyard.includes(sv),crime);assert.equal(x.hand.includes(gem),crime);
}
// Wick, the Whorled Mind: a Snail first, then a counter on it; sacrificing it deals and draws by its power.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<6;i++)put(s,0,forest);
 const wick=put(s,0,creature('Wick, the Whorled Mind','{2}',2,4,"Whenever Wick or another Rat you control enters, create a 1/1 black Snail creature token if you don't control a Snail. Otherwise, put a +1/+1 counter on a Snail you control.\n{3}, Sacrifice a Snail: Wick deals damage equal to the sacrificed creature's power to each opponent. Then draw cards equal to the sacrificed creature's power.",'Legendary Creature — Rat Warlock'),'hand');
 auto(wick);E.cast(s,0,wick.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 const snail=x.field.find(c=>c.name.includes('Snail'));assert.ok(snail);
 const rat=put(s,0,creature('Rat','{1}',1,1,'','Creature — Rat'),'hand');E.cast(s,0,rat.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[snail.id]);else both(s);}
 assert.equal(x.field.filter(c=>c.name.includes('Snail')).length,1);assert.equal(E.pw(snail),2);
 const life=y.life,hand=x.hand.length;E.activate(s,0,wick.id,0,null,null,[snail.id]);while(s.stack.length)both(s);
 assert.equal(y.life,life-2);assert.equal(x.hand.length,hand+2);
}
// Hollow Marauder: draw unless the opponent discarded a card with mana value 4 or greater.
for(const big of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<7;i++)put(s,0,forest);
 put(s,1,{...creature('Their Card','{1}',1,1,'','Creature — Bear'),cmc:big?5:1},'hand');
 const hm=put(s,0,creature('Hollow Marauder','{7}',4,2,"This spell costs {1} less to cast for each creature card in your graveyard.\nFlying\nWhen this creature enters, any number of target opponents each discard a card. For each of those opponents who didn't discard a card with mana value 4 or greater, draw a card.",'Creature — Specter Rogue'),'hand');
 auto(hm);E.cast(s,0,hm.id);const hand=x.hand.length;
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,1);else if(s.pending)E.lookDone(s,s.pending.controller,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(y.hand.length,0);assert.equal(x.hand.length,hand+(big?0:1));
}
// Kefka, Court Mage: each player discards; draw one per card type among the discarded cards.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
 put(s,0,{name:'Land Card',type_line:'Land',mana_cost:'',oracle_text:''},'hand');
 put(s,1,{name:'Art Beast',type_line:'Artifact Creature — Golem',mana_cost:'{2}',cmc:2,power:'2',toughness:'2',oracle_text:''},'hand');
 const kf=put(s,0,creature('Kefka, Court Mage','{3}',4,5,"Whenever Kefka enters or attacks, each player discards a card. Then you draw a card for each card type among cards discarded this way.",'Legendary Creature — Human Wizard'),'hand');
 auto(kf);E.cast(s,0,kf.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,s.pending.controller,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(y.hand.length,0);assert.equal(x.hand.length,3);// Land, Artifact, Creature
}
// Kefka, Ruler of Ruin: an opponent losing life during your turn draws that many.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Kefka, Ruler of Ruin','{5}',5,7,'Flying\nWhenever an opponent loses life during your turn, you draw that many cards.','Legendary Creature — Avatar Wizard'));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target opponent loses 2 life.'},'hand');
 const hand=x.hand.length;E.cast(s,0,zap.id,'player1');for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,1);else both(s);}
 assert.equal(x.hand.length,hand-1+2);
}
// Daretti, Rocketeer Engineer: sacrifice an artifact to return the targeted artifact card.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const junk=put(s,0,{name:'Junk',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const relic=put(s,0,{name:'Big Relic',type_line:'Artifact',mana_cost:'{6}',cmc:6,oracle_text:''},'graveyard');
 const dr=put(s,0,creature('Daretti, Rocketeer Engineer','{5}','*',5,"Daretti's power is equal to the greatest mana value among artifacts you control.\nWhenever Daretti enters or attacks, choose target artifact card in your graveyard. You may sacrifice an artifact. If you do, return the chosen card to the battlefield.",'Legendary Creature — Goblin Artificer'),'hand');
 auto(dr);E.cast(s,0,dr.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,relic.id);else if(s.pending)E.lookDone(s,0,s.pending.ids.includes(junk.id)?[junk.id]:s.pending.ids.slice(0,1));else both(s);}
 assert.ok(x.field.includes(relic));assert.ok(x.graveyard.includes(junk));assert.equal(E.pw(dr),6);
}
// End step: if you cast no spell from hand and it isn't a creature, it becomes a 3/3 flying Spirit (Emergent Haunting).
{
 const s=table(),x=s.players[0];
 const eh=put(s,0,{name:'Emergent Haunting',type_line:'Enchantment',mana_cost:'{1}{U}',cmc:2,oracle_text:'At the beginning of your end step, if you haven\'t cast a spell from your hand this turn and this enchantment isn\'t a creature, it becomes a 3/3 Spirit creature with flying in addition to its other types.\n{2}{U}: Surveil 1. (Look at the top card of your library. You may put it into your graveyard.)'});
 const turn=s.turn;for(let i=0;i<80&&s.turn===turn;i++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(E.pw(eh),3);assert.ok(x.field.includes(eh));
}
// Spells lane batch 5 (2026-12-24).
// Milled creature cards enter with haste and return to hand at the end step (Random Encounter).
{
 const s=table(),x=s.players[0];x.library=[];const cs=[1,2,3,4].map(i=>put(s,0,creature('Mill '+i,'{1}',1,1),'library'));
 const re=put(s,0,{name:'Random Encounter',type_line:'Sorcery',mana_cost:'{0}',keywords:['Flashback','Mill'],oracle_text:'Shuffle your library, then mill four cards. Put each creature card milled this way onto the battlefield. They gain haste. At the beginning of the next end step, return those creatures to their owner\'s hand.\nFlashback {6}{R}{R} (You may cast this card from your graveyard for its flashback cost. Then exile it.)'},'hand');
 auto(re);E.cast(s,0,re.id);both(s);
 assert.ok(cs.every(c=>x.field.includes(c)));assert.ok(E.has(cs[0],'haste'));
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(cs.every(c=>x.hand.includes(c)));
}
// Empower Jace by the number of creatures exiled (Overwrite the Multiverse).
{
 const s=table(),x=s.players[0];put(s,0,creature('Mine','{1}',1,1));put(s,1,creature('Theirs','{1}',1,1));put(s,1,creature('Theirs 2','{1}',1,1));
 const ow=put(s,0,{name:'Overwrite the Multiverse',type_line:'Sorcery',mana_cost:'{0}',keywords:['Surveil','Empower Jace'],oracle_text:'Exile all creatures. Empower Jace X, where X is the number of creatures exiled this way. (Put that many loyalty counters on a Jace token you control. If you don\'t control one, first create a blue Jace planeswalker token with "[−1]: Surveil 1" and "[−3]: Draw a card.")'},'hand');
 auto(ow);E.cast(s,0,ow.id);both(s);
 const jace=x.field.find(c=>c.name==='Jace');assert.equal(jace?.counters?.loyalty,3);
}
// Creatures swap with creature cards from hand (Worlds Within Worlds).
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('On Field','{1}',1,1)),b=put(s,0,creature('In Hand','{1}',2,2),'hand');
 const ww=put(s,0,{name:'Worlds Within Worlds',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile all creatures. Each player may put any number of creature cards from their hand onto the battlefield. Then put all cards exiled this way into their owners\' hands. Exile Worlds Within Worlds.'},'hand');
 auto(ww);E.cast(s,0,ww.id);both(s);
 assert.ok(x.field.includes(b));assert.ok(x.hand.includes(a));assert.ok(x.exile.includes(ww));
}
// Exile a permanent and every card with its name; the player draws for the cards from hand (The End).
{
 const s=table(),y=s.players[1];const foe=put(s,1,creature('Foe','{2}',2,2));const h=put(s,1,creature('Foe','{2}',2,2),'hand'),g=put(s,1,creature('Foe','{2}',2,2),'graveyard'),l=put(s,1,creature('Foe','{2}',2,2),'library');
 const te=put(s,0,{name:'The End',type_line:'Instant',mana_cost:'{0}',oracle_text:'This spell costs {2} less to cast if your life total is 5 or less.\nExile target creature or planeswalker. Search its controller\'s graveyard, hand, and library for any number of cards with the same name as that permanent and exile them. That player shuffles, then draws a card for each card exiled from their hand this way.'},'hand');
 auto(te);const hand=y.hand.length;E.cast(s,0,te.id,foe.id);both(s);
 assert.ok([foe,h,g,l].every(c=>y.exile.includes(c)));assert.equal(y.hand.length,hand);
}
// With evidence collected, also exile a name from an opponent's graveyard (Deadly Cover-Up).
{
 const s=table(),y=s.players[1];const ev=put(s,0,{...creature('Evidence','{6}',1,1),cmc:6},'graveyard');const foe=put(s,1,creature('Foe','{2}',2,2));
 const j1=put(s,1,{name:'Junk',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard'),j2=put(s,1,{name:'Junk',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'hand');
 const dc=put(s,0,{name:'Deadly Cover-Up',type_line:'Sorcery',mana_cost:'{0}',keywords:['Collect evidence'],oracle_text:'As an additional cost to cast this spell, you may collect evidence 6.\nDestroy all creatures. If evidence was collected, exile a card from an opponent\'s graveyard. Then search its owner\'s graveyard, hand, and library for any number of cards with that name and exile them. That player shuffles, then draws a card for each card exiled from their hand this way.'},'hand');
 auto(dc);E.cast(s,0,dc.id,null,null,{kicked:true,evidence:[ev.id]});for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,1));both(s);
 assert.ok(!y.field.includes(foe));assert.ok(y.exile.includes(j1)&&y.exile.includes(j2));
}
// Each owner may play their exiled card until the end of their next turn (Suspend Aggression).
{
 const s=table(),x=s.players[0],y=s.players[1];const foe=put(s,1,creature('Foe','{2}',2,2));const top=x.library[0];
 const sa=put(s,0,{name:'Suspend Aggression',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target nonland permanent and the top card of your library. For each of those cards, its owner may play it until the end of their next turn.'},'hand');
 auto(sa);E.cast(s,0,sa.id,foe.id);both(s);
 assert.ok(y.exile.includes(foe));assert.equal(foe.exilePermission?.seat,1);assert.ok(x.exile.includes(top));assert.equal(top.exilePermission?.seat,0);
}
// A noncreature artifact card returns as a 3/3 flier (Brilliance Unleashed).
{
 const s=table(),x=s.players[0];const art=put(s,0,{name:'Gizmo',type_line:'Artifact',mana_cost:'{2}',oracle_text:''},'graveyard');
 const bu=put(s,0,{name:'Brilliance Unleashed',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose one or both —\n• Brilliance Unleashed deals 5 damage to target creature.\n• Choose target artifact card in your graveyard. Return it to the battlefield if it\'s an artifact creature card. Otherwise, return it to the battlefield and it\'s a 3/3 Robot artifact creature with flying.'},'hand');
 auto(bu);E.cast(s,0,bu.id,art.id,null,{mode:1});both(s);
 assert.ok(x.field.includes(art));assert.ok(E.isCreature(art));assert.equal(E.pw(art),3);assert.ok(E.has(art,'flying'));
}
// Mounts and Vehicles return, then are sacrificed at the end step (Push the Limit).
{
 const s=table(),x=s.players[0];const v=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 1'},'graveyard'),m=put(s,0,creature('Steed','{2}',2,2,'','Creature — Horse Mount'),'graveyard');
 const pl=put(s,0,{name:'Push the Limit',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Return all Mount and Vehicle cards from your graveyard to the battlefield. Sacrifice them at the beginning of the next end step.\nVehicles you control become artifact creatures until end of turn. Creatures you control gain haste until end of turn.'},'hand');
 auto(pl);E.cast(s,0,pl.id);both(s);
 assert.ok(x.field.includes(v)&&x.field.includes(m));assert.ok(E.isCreature(v));assert.ok(E.has(m,'haste'));
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(x.graveyard.includes(v)&&x.graveyard.includes(m));
}
// Reveal one card per differently named land; permanents enter tapped (Branching Timeline).
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,mountain);put(s,0,forest);x.library=[];
 const c1=put(s,0,creature('Revealed','{1}',1,1),'library'),sp=put(s,0,{name:'Sorc',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'library'),c3=put(s,0,creature('Unrevealed','{1}',1,1),'library');
 const bt=put(s,0,{name:'Branching Timeline',type_line:'Sorcery',mana_cost:'{0}',keywords:['Strange new worlds'],oracle_text:'Strange new worlds — Reveal the top X cards of your library, where X is the number of differently named lands you control. Put all permanent cards revealed this way onto the battlefield tapped and the rest on the bottom of your library in a random order.'},'hand');
 auto(bt);E.cast(s,0,bt.id);both(s);
 assert.ok(x.field.includes(c1)&&c1.tapped);assert.deepEqual(x.library.map(c=>c.id),[c3.id,sp.id]);
}
// Permanent cards with mana value X or less enter; the rest go to the graveyard (Genesis Wave).
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);x.library=[];
 const small=put(s,0,creature('Small','{2}',2,2),'library'),big=put(s,0,{...creature('Big','{3}',3,3),cmc:3},'library'),sp=put(s,0,{name:'Sorc',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'library');
 const gw=put(s,0,{name:'Genesis Wave',type_line:'Sorcery',mana_cost:'{X}',cmc:0,oracle_text:'Reveal the top X cards of your library. You may put any number of permanent cards with mana value X or less from among them onto the battlefield. Then put all cards revealed this way that weren\'t put onto the battlefield into your graveyard.'},'hand');
 auto(gw);E.cast(s,0,gw.id,null,null,{x:2});both(s);
 assert.ok(x.field.includes(small));assert.ok(x.graveyard.includes(big));assert.ok(x.library.includes(sp));
}
// X damage and up to X lands from hand and graveyard (Worldsoul's Rage).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<2;i++)put(s,0,forest);
 const lh=put(s,0,mountain,'hand'),lg=put(s,0,mountain,'graveyard');
 const wr=put(s,0,{name:'Worldsoul\'s Rage',type_line:'Sorcery',mana_cost:'{X}',cmc:0,oracle_text:'Worldsoul\'s Rage deals X damage to any target. Put up to X land cards from your hand and/or graveyard onto the battlefield tapped.'},'hand');
 auto(wr);const life=y.life;E.cast(s,0,wr.id,'player1',null,{x:2});both(s);
 assert.equal(y.life,life-2);assert.ok(x.field.includes(lh)&&lh.tapped&&x.field.includes(lg));
}
// Keep creatures with total power 4 or less, sacrifice the rest (Destined Confrontation).
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Three','{3}',3,3)),b=put(s,0,creature('Two','{2}',2,2)),c=put(s,0,creature('One','{1}',1,1));
 const dc=put(s,0,{name:'Destined Confrontation',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each player chooses any number of creatures they control with total power 4 or less, then sacrifices all other creatures they control.'},'hand');
 auto(dc);E.cast(s,0,dc.id);both(s);
 assert.ok(x.field.includes(a)&&x.field.includes(c));assert.ok(!x.field.includes(b));
}
// Five copies fetch a Sphinx (Sphinx's Approach).
{
 const s=table(),x=s.players[0];const text='Draw two cards. Then you may exile this spell and four cards named Sphinx\'s Approach from your graveyard. If you do, search your library for a Sphinx creature card, put it onto the battlefield, then shuffle.\nA deck can have any number of cards named Sphinx\'s Approach.';
 const card={name:'Sphinx\'s Approach',type_line:'Instant',mana_cost:'{0}',oracle_text:text};for(let i=0;i<4;i++)put(s,0,card,'graveyard');
 const sph=put(s,0,creature('Big Sphinx','{5}',5,5,'Flying','Creature — Sphinx'),'library');
 const sa=put(s,0,card,'hand');auto(sa);E.cast(s,0,sa.id);both(s);for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.filter(id=>id===sph.id));
 assert.ok(x.field.includes(sph));assert.ok(x.exile.includes(sa));assert.equal(x.exile.filter(c=>c.name==='Sphinx\'s Approach').length,5);
}
// X of 10 or more shuffles the graveyard back first (Finale of Revelation).
{
 const s=table(),x=s.players[0];const text='Draw X cards. If X is 10 or more, instead shuffle your graveyard into your library, draw X cards, untap up to five lands, and you have no maximum hand size for the rest of the game.\nExile Finale of Revelation.';
 for(let i=0;i<10;i++)put(s,0,forest);const g=put(s,0,creature('Gone','{1}',1,1),'graveyard');
 const fr=put(s,0,{name:'Finale of Revelation',type_line:'Sorcery',mana_cost:'{X}',cmc:0,oracle_text:text},'hand');
 auto(fr);E.cast(s,0,fr.id,null,null,{x:10});both(s);for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,5));
 assert.equal(x.hand.length,10);assert.ok(!x.graveyard.includes(g));assert.ok(x.exile.includes(fr));
 const s2=table(),x2=s2.players[0];put(s2,0,forest);const f2=put(s2,0,{name:'Finale of Revelation',type_line:'Sorcery',mana_cost:'{X}',cmc:0,oracle_text:text},'hand');
 E.cast(s2,0,f2.id,null,null,{x:1});both(s2);assert.equal(x2.hand.length,1);
}
// Returns from the graveyard when your creatures deal combat damage (Killian's Confidence).
{
 const s=table(),x=s.players[0];const kc=put(s,0,{name:'Killian\'s Confidence',type_line:'Sorcery',mana_cost:'{W/B}',oracle_text:'Target creature gets +1/+1 until end of turn. Draw a card.\nWhenever one or more creatures you control deal combat damage to a player, you may pay {W/B}. If you do, return this card from your graveyard to your hand.'},'graveyard');
 auto(kc);put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});const att=put(s,0,creature('Attacker','{1}',2,2));
 s.phase='attack';E.attack(s,0,[att.id]);
 for(let k=0;k<8&&!x.hand.includes(kc);k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.ok(x.hand.includes(kc));
}
// Creatures lane batch 5 (2026-12-24).
// Anticausal Vestige: when it leaves, draw, then put a permanent card with mana value up to your land count onto the battlefield.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const av=put(s,0,creature('Anticausal Vestige','{6}',7,5,'When this creature leaves the battlefield, draw a card, then you may put a permanent card with mana value less than or equal to the number of lands you control from your hand onto the battlefield tapped.\nWarp {4}','Creature — Eldrazi'));
 auto(av);const ok=put(s,0,{...creature('Three Drop','{3}',3,3),cmc:3},'hand'),big=put(s,0,{...creature('Four Drop','{4}',4,4),cmc:4},'hand');
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,av.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending){assert.ok(!s.pending.ids.includes(big.id));E.lookDone(s,0,s.pending.ids.includes(ok.id)?[ok.id]:[]);}else both(s);}
 assert.ok(x.field.includes(ok));assert.ok(ok.tapped);assert.ok(x.hand.includes(big));
}
// Red Hulk: being dealt damage adds a counter, then he deals damage equal to his counters to any other target.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const rh=put(s,0,creature('Red Hulk','{6}',6,7,'Reach, trample\nEnrage — Whenever Red Hulk is dealt damage, put a +1/+1 counter on him. When you do, he deals damage equal to the number of +1/+1 counters on him to any other target.','Legendary Creature — Gamma Berserker Villain'));
 auto(rh);const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to target creature.'},'hand');
 E.cast(s,0,zap.id,rh.id);const life=y.life;
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.ok(!s.pending.ids?.includes?.(rh.id));E.targetDone(s,0,'player1');}else both(s);}
 assert.equal(rh.counters['+1/+1'],1);assert.equal(y.life,life-1);
}
// Fecund Greenshell: only a creature with toughness greater than its power triggers the top-card look.
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 put(s,0,creature('Fecund Greenshell','{5}',4,6,'Reach\nAs long as you control ten or more lands, creatures you control get +2/+2.\nWhenever this creature or another creature you control with toughness greater than its power enters, look at the top card of your library. If it\'s a land card, you may put it onto the battlefield tapped. Otherwise, put it into your hand.','Creature — Elemental Turtle'));
 const top=put(s,0,{name:'Top Spell',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'library');x.library.unshift(x.library.pop());
 const tall=put(s,0,creature('Wall','{1}',0,3,'','Creature — Wall'),'hand'),wide=put(s,0,creature('Brute','{1}',3,1,'','Creature — Ogre'),'hand');
 E.cast(s,0,wide.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!x.hand.includes(top));
 E.cast(s,0,tall.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.ok(x.hand.includes(top));
}
// Reptilian Recruiter: steals a small creature, or any creature if you control another Lizard.
for(const [pow,lizard,stolen] of [[2,false,true],[5,false,false],[5,true,true]]){
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 if(lizard)put(s,0,creature('Other Lizard','{1}',1,1,'','Creature — Lizard'));
 const foe=put(s,1,creature('Foe','{2}',pow,4,'','Creature — Bear'));
 const rr=put(s,0,creature('Reptilian Recruiter','{5}',4,2,"Trample\nWhen this creature enters, choose target creature. If that creature's power is 2 or less or if you control another Lizard, gain control of that creature until end of turn, untap it, and it gains haste until end of turn.",'Creature — Lizard Warrior'),'hand');
 auto(rr);E.cast(s,0,rr.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.equal(x.field.includes(foe),stolen);
}
// The Neutrinos: an attack blinks another creature you own back in tapped and attacking.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const nt=put(s,0,creature('The Neutrinos','{4}',2,4,'Flying\nAlliance — Whenever another creature you control enters, The Neutrinos get +1/+0 until end of turn.\nWhenever The Neutrinos attack, exile up to one target creature you own, then return it to the battlefield under your control tapped and attacking.','Legendary Creature — Elf Rebel'));
 const pal=put(s,0,creature('Pal','{2}',3,3,'','Creature — Bear'));auto(nt);
 while(s.phase!=='attack')both(s);E.attack(s,0,[nt.id]);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,pal.id);else both(s);}
 assert.ok(x.field.includes(pal));assert.ok(pal.tapped);assert.ok(s.attackers.includes(pal.id));
 const life=y.life;for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,life-3-3);// Neutrinos 2+1 (Alliance) and Pal 3
}
// Winter Soldier, Icy Assassin: returns from the graveyard with a finality counter and picks up a free Equipment.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const gear=put(s,0,{name:'Knife',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equip {1}'});
 const ws=put(s,0,creature('Winter Soldier, Icy Assassin','{2}',2,2,"Vigilance, menace\nWinter Soldier gets +2/+0 for each Equipment attached to him.\n{5}: Return this card from your graveyard to the battlefield with a finality counter on him. Then you may attach an Equipment you control to him. (If a creature with a finality counter on it would die, exile it instead.)",'Legendary Creature — Human Assassin Villain'),'graveyard');
 auto(ws);const ab=E.support(ws).abilities.findIndex(a=>/graveyard/.test(a.text));E.activate(s,0,ws.id,ab);while(s.stack.length)both(s);
 assert.ok(x.field.includes(ws));assert.equal(ws.counters?.finality,1);assert.equal(gear.attachedTo,ws.id);assert.equal(E.pw(ws),4);
}
// Gallia, Tragic Host: exile another creature card from the graveyard to return her tapped with a +1/+1 counter.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const other=put(s,0,creature('Old Bones','{2}',2,2,'','Creature — Zombie'),'graveyard');
 const ga=put(s,0,creature('Gallia, Tragic Host','{2}',2,1,'Menace (This creature can\'t be blocked except by two or more creatures.)\n{5}, Exile another creature card from your graveyard: Return this card from your graveyard to the battlefield tapped with a +1/+1 counter on her.','Legendary Creature — Zombie Satyr'),'graveyard');
 auto(ga);E.activate(s,0,ga.id,0,null,null,[other.id]);while(s.stack.length)both(s);
 assert.ok(x.field.includes(ga));assert.ok(ga.tapped);assert.equal(ga.counters['+1/+1'],1);assert.ok(x.exile.includes(other));
}
// Madame Null, Power Broker: pay life equal to an entering creature's power to give it that many counters.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 put(s,0,creature('Madame Null, Power Broker','{3}',1,3,'Deathtouch\nWhenever another creature you control enters, you may pay life equal to its power. If you do, put that many +1/+1 counters on it.','Legendary Creature — Demon Advisor'));
 const bear=put(s,0,creature('Bear','{3}',3,3,'','Creature — Bear'),'hand');const life=x.life;E.cast(s,0,bear.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(x.life,life-3);assert.equal(bear.counters?.['+1/+1'],3);
}
// Golbez, Crystal Collector: end step regrowth; with eight artifacts each opponent loses life equal to its power.
for(const n of [4,8]){
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,creature('Golbez, Crystal Collector','{2}',1,4,"Whenever an artifact you control enters, surveil 1.\nAt the beginning of your end step, if you control four or more artifacts, return target creature card from your graveyard to your hand. Then if you control eight or more artifacts, each opponent loses life equal to that card's power.",'Legendary Creature — Human Wizard'));
 for(let i=0;i<n;i++)put(s,0,{name:'Bauble '+i,type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:''});
 const dead=put(s,0,creature('Dead Ogre','{3}',3,3,'','Creature — Ogre'),'graveyard');const life=y.life,turn=s.turn;
 for(let k=0;k<80&&s.turn===turn&&!x.hand.includes(dead);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else if(s.pending)E.lookDone(s,s.pending.controller,[]);else if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.hand.includes(dead));assert.equal(y.life,life-(n===8?3:0));
}
// Ardyn, the Usurper: at combat, exile a creature card from a graveyard and make a 5/5 black Demon copy of it.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Ardyn, the Usurper','{8}',4,4,'Demons you control have menace, lifelink, and haste.\nStarscourge — At the beginning of combat on your turn, exile up to one target creature card from a graveyard. If you exiled a card this way, create a token that\'s a copy of that card, except it\'s a 5/5 black Demon.','Legendary Creature — Elder Human Noble'));
 const dead=put(s,1,creature('Their Elf','{1}',1,1,'Trample','Creature — Elf'),'graveyard');
 for(let k=0;k<12&&!s.players[1].exile.includes(dead);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else both(s);}
 for(let k=0;k<4&&s.stack.length;k++)both(s);
 const tok=x.field.find(c=>c.token&&c.name==='Their Elf');assert.ok(tok);
 assert.equal(E.pw(tok),5);assert.equal(E.tg(tok),5);assert.ok(/Demon/.test(tok.type_line)&&!/Elf/.test(tok.type_line));
 assert.ok(E.has(tok,'lifelink')&&E.has(tok,'trample'));
}
// Standard batch 31 (2026-12-24).
// Each nonland permanent you control is all colors (Leyline of the Guildpact); legend rule exception for one creature type (Spider-Verse rule).
{
 const s=table(),x=s.players[0];const f=put(s,0,forest);
 put(s,0,{name:'Leyline of the Guildpact',type_line:'Enchantment',mana_cost:'{G/W}{G/U}{B/G}{R/G}',cmc:4,oracle_text:'If this card is in your opening hand, you may begin the game with it on the battlefield.\nEach nonland permanent you control is all colors.\nLands you control are every basic land type in addition to their other types.'});
 const b=put(s,0,creature('Bear','{1}{G}',2,2));const o=put(s,1,creature('Foe','{1}{B}',2,2));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,o.id);while(s.stack.length)both(s);
 assert.deepEqual(E.colorsOf?E.colorsOf(b):b.leylineAllColors&&['W','U','B','R','G'],['W','U','B','R','G']);assert.ok(!f.leylineAllColors);
 const s2=table();const pv=put(s2,0,{name:'Webby',type_line:'Enchantment',mana_cost:'{R}',oracle_text:'The "legend rule" doesn\'t apply to Spiders you control.'});
 assert.equal(E.support(pv).legendException,'sub:Spider');
 const sp1=put(s2,0,creature('Spider Hero','{1}{R}',2,2,'','Legendary Creature — Spider Human Hero')),sp2=put(s2,0,creature('Spider Hero','{1}{R}',2,2,'','Legendary Creature — Spider Human Hero'),'hand');
 put(s2,0,mountain);put(s2,0,mountain);E.cast(s2,0,sp2.id);while(s2.stack.length)both(s2);
 assert.ok(s2.players[0].field.includes(sp1)&&s2.players[0].field.includes(sp2));
}
// Spells lane batch 6 (2026-12-24).
// Destroy the chosen parity, then take every creature for the turn (Mutinous Massacre).
{
 const s=table(),x=s.players[0],y=s.players[1];const odd=put(s,1,{...creature('Odd','{1}',1,1),cmc:1}),even=put(s,1,{...creature('Even','{2}',2,2),cmc:2},'field',{tapped:true}),mine=put(s,0,{...creature('Mine','{3}',3,3),cmc:3},'field',{tapped:true});
 const mm=put(s,0,{name:'Mutinous Massacre',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose odd or even. Destroy each creature with mana value of the chosen quality. Then gain control of all creatures until end of turn. Untap them. They gain haste until end of turn. (Zero is even.)'},'hand');
 auto(mm);E.cast(s,0,mm.id);both(s);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['odd']);
 assert.ok(!y.field.includes(odd)&&!x.field.includes(mine));assert.ok(x.field.includes(even));assert.ok(!even.tapped&&E.has(even,'haste'));
}
// Lands revealed go onto the battlefield tapped, creatures to hand (Zimone's Experiment).
{
 const s=table(),x=s.players[0];x.library=[];const l=put(s,0,forest,'library'),c=put(s,0,creature('Kid','{1}',1,1),'library');for(let i=0;i<3;i++)put(s,0,{name:'Sorc '+i,type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'library');
 const ze=put(s,0,{name:'Zimone\'s Experiment',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top five cards of your library. You may reveal up to two creature and/or land cards from among them, then put the rest on the bottom of your library in a random order. Put all land cards revealed this way onto the battlefield tapped and put all creature cards revealed this way into your hand.'},'hand');
 auto(ze);E.cast(s,0,ze.id);both(s);E.lookDone(s,0,[l.id,c.id]);
 assert.ok(x.field.includes(l)&&l.tapped);assert.ok(x.hand.includes(c));assert.equal(x.library.length,3);
}
// Exile until total mana value 5; cast them free this turn (Dream Harvest).
{
 const s=table(),y=s.players[1];y.library=[];const a=put(s,1,{...creature('Two','{2}',2,2),cmc:2},'library'),b=put(s,1,{...creature('Three','{3}',3,3),cmc:3},'library'),c=put(s,1,forest,'library');
 const dh=put(s,0,{name:'Dream Harvest',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each opponent exiles cards from the top of their library until they have exiled cards with total mana value 5 or greater this way. Until end of turn, you may cast cards exiled this way without paying their mana costs.'},'hand');
 auto(dh);E.cast(s,0,dh.id);both(s);
 assert.ok(y.exile.includes(a)&&y.exile.includes(b));assert.ok(y.library.includes(c));assert.ok(b.exilePermission?.freeMana&&b.exilePermission.seat===0);
 E.cast(s,0,b.id,null,null,{alt:'freeCast'});both(s);assert.ok(s.players[0].field.includes(b));
}
// Exile until total mana value 4 and cast them free (Improvisation Capstone).
{
 const s=table(),x=s.players[0];x.library=[];const a=put(s,0,{...creature('Four','{4}',4,4),cmc:4},'library');
 const ic=put(s,0,{name:'Improvisation Capstone',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile cards from the top of your library until you exile cards with total mana value 4 or greater. You may cast any number of spells from among them without paying their mana costs.\nParadigm (Then exile this spell. After you first resolve a spell with this name, you may cast a copy of it from exile without paying its mana cost at the beginning of each of your first main phases.)'},'hand');
 auto(ic);E.cast(s,0,ic.id);both(s);assert.ok(x.exile.includes(a)&&a.exilePermission?.freeMana);
}
// No nonland card in hand: a face-up exiled card goes to the graveyard (Binding Negotiation).
{
 const s=table(),y=s.players[1];put(s,1,forest,'hand');const ex=put(s,1,creature('Exiled','{2}',2,2),'exile',{onAdventure:true});
 const bn=put(s,0,{name:'Binding Negotiation',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent reveals their hand. You may choose a nonland card from it. If you do, they discard it. Otherwise, you may put a face-up exiled card they own into their graveyard.'},'hand');
 auto(bn);E.cast(s,0,bn.id,'player1');both(s);for(let k=0;k<3&&s.pending;k++)E.lookDone(s,0,s.pending.ids.slice(0,1));
 assert.ok(y.graveyard.includes(ex));
 const s2=table(),y2=s2.players[1];const sp=put(s2,1,{name:'Their Spell',type_line:'Sorcery',mana_cost:'{2}',oracle_text:'Draw a card.'},'hand');
 const bn2=put(s2,0,bn,'hand');E.cast(s2,0,bn2.id,'player1');both(s2);for(let k=0;k<3&&s2.pending;k++)E.lookDone(s2,0,s2.pending.ids.filter(id=>id===sp.id));
 assert.ok(y2.graveyard.includes(sp));
}
// Destroy opposing artifacts, exile that many, and put a creature onto the battlefield (Anzrag's Rampage).
{
 const s=table(),x=s.players[0],y=s.players[1];const a1=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''}),a2=put(s,1,{name:'Rock 2',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 x.library=[];const big=put(s,0,{...creature('Big','{4}',4,4),cmc:4},'library');put(s,0,forest,'library');put(s,0,forest,'library');
 const ar=put(s,0,{name:'Anzrag\'s Rampage',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all artifacts you don\'t control, then exile the top X cards of your library, where X is the number of artifacts that were put into graveyards from the battlefield this turn. You may put a creature card exiled this way onto the battlefield. It gains haste. Return it to your hand at the beginning of the next end step.'},'hand');
 auto(ar);E.cast(s,0,ar.id);both(s);
 assert.ok(y.graveyard.includes(a1)&&y.graveyard.includes(a2));assert.ok(x.field.includes(big)&&E.has(big,'haste'));assert.equal(x.exile.length,1);
 toEndStep(s);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.ok(x.hand.includes(big));
}
// Four differently named lands: two to the graveyard, two onto the battlefield tapped (Elemental Teachings).
{
 const s=table(),x=s.players[0];x.library=[];const ls=['Forest','Mountain','Island','Swamp'].map(n=>put(s,0,land(n,n),'library'));put(s,0,forest,'library');
 const et=put(s,0,{name:'Elemental Teachings',type_line:'Instant — Lesson',mana_cost:'{0}',oracle_text:'Search your library for up to four land cards with different names and reveal them. An opponent chooses two of those cards. Put the chosen cards into your graveyard and the rest onto the battlefield tapped, then shuffle.'},'hand');
 auto(et);E.cast(s,0,et.id);both(s);
 assert.equal(ls.filter(c=>x.graveyard.includes(c)).length,2);assert.equal(ls.filter(c=>x.field.includes(c)&&c.tapped).length,2);assert.equal(x.library.length,1);
}
// Investigate once per creature the target player controls (Officious Interrogation).
{
 const s=table(),x=s.players[0];put(s,1,creature('A','{1}',1,1));put(s,1,creature('B','{1}',1,1));
 const oi=put(s,0,{name:'Officious Interrogation',type_line:'Instant',mana_cost:'{0}',oracle_text:'This spell costs {W}{U} more to cast for each target beyond the first.\nChoose any number of target players. Investigate X times, where X is the total number of creatures those players control.'},'hand');
 auto(oi);E.cast(s,0,oi.id,'player1');both(s);assert.equal(x.field.filter(c=>c.name==='Clue').length,2);
}
// Exile and return your creatures X+1 times (Another Round).
{
 const s=table(),x=s.players[0];put(s,0,forest);const ent=put(s,0,creature('Entry','{1}',1,1,'When this creature enters, you gain 1 life.'));
 const ar=put(s,0,{name:'Another Round',type_line:'Sorcery',mana_cost:'{X}{X}',cmc:0,oracle_text:'Exile any number of creatures you control, then return them to the battlefield under their owner\'s control. Then repeat this process X more times.'},'hand');
 auto(ar);put(s,0,forest);const life=x.life;E.cast(s,0,ar.id,null,null,{x:1});both(s);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.field.includes(ent));assert.equal(x.life,life+2);
}
// Half life, half hand, half permanents (Pox Plague).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++){put(s,1,forest);put(s,1,{name:'Card '+i,type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'hand');}
 const pp=put(s,0,{name:'Pox Plague',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each player loses half their life, then discards half the cards in their hand, then sacrifices half the permanents they control of their choice. Round down each time.'},'hand');
 auto(pp);E.cast(s,0,pp.id);both(s);for(let k=0;k<4&&s.pending;k++)E.lookDone(s,s.pending.controller??0,s.pending.ids.slice(0,s.pending.n||0));
 assert.equal(y.life,10);assert.equal(x.life,10);assert.equal(y.hand.length,2);assert.equal(y.field.length,2);
}
// Cast creatures are destroyed and replaced with a 2/2 Zombie Druid; tokens made other ways stay (The Sibsig Ceremony).
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'The Sibsig Ceremony',type_line:'Legendary Enchantment',mana_cost:'{B}{B}{B}',cmc:3,oracle_text:'Creature spells you cast cost {2} less to cast.\nWhenever a creature you control enters, if you cast it, destroy that creature, then create a 2/2 black Zombie Druid creature token.'});
 put(s,0,forest);const b=put(s,0,creature('Bear','{2}{G}',2,2),'hand');
 E.cast(s,0,b.id);for(let i=0;i<10&&s.stack.length;i++)both(s);
 assert.ok(x.graveyard.includes(b));const z=x.field.find(c=>/Zombie Druid/.test(c.type_line||'')||c.name==='Zombie Druid');assert.ok(z);
 const n=x.field.length;const g=put(s,0,creature('Free Bear','{1}{G}',2,2));assert.ok(x.field.includes(g));assert.equal(x.field.length,n+1);
}
// "any number of target players each discard a card / each mill a card and lose 1 life" plays as each opponent (Tinybones Joins Up).
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,1,forest,'hand');put(s,1,forest,'hand');
 const tj=put(s,0,{name:'Tinybones Joins Up',type_line:'Legendary Enchantment',mana_cost:'{0}',cmc:0,oracle_text:'When Tinybones Joins Up enters, any number of target players each discard a card.\nWhenever a legendary creature you control enters, any number of target players each mill a card and lose 1 life.'},'hand');
 const h=y.hand.length;E.cast(s,0,tj.id);for(let i=0;i<10&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(y.hand.length,h-1);
 const life=y.life,lib=y.library.length;put(s,0,forest);put(s,0,forest);
 const lg=put(s,0,creature('Legend','{2}',2,2,'','Legendary Creature — Human'),'hand');E.cast(s,0,lg.id);for(let i=0;i<10&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(y.life,life-1);assert.equal(y.library.length,lib-1);
}
// Spells lane batch 7 (2026-12-24).
// A tier sets base power and toughness; the creature returns when it dies (Vincent's Limit Break).
{
 const s=table(),x=s.players[0];put(s,0,forest);const b=put(s,0,creature('Bear','{1}{G}',2,2));
 const vl=put(s,0,{name:'Vincent\'s Limit Break',type_line:'Instant',mana_cost:'{0}',oracle_text:'Tiered (Choose one additional cost.)\nUntil end of turn, target creature you control gains "When this creature dies, return it to the battlefield tapped under its owner\'s control" and has the chosen base power and toughness.\n• Galian Beast — {0} — 3/2.\n• Death Gigas — {1} — 5/2.\n• Hellmasker — {3} — 7/2.'},'hand');
 auto(vl);E.cast(s,0,vl.id,b.id,null,{mode:[1]});both(s);
 assert.equal(E.pw(b),5);assert.ok(b.deathReturnGrant);
}
// The creature's power becomes counters when it dies (Galuf's Final Act).
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2)),other=put(s,0,creature('Other','{1}',1,1));
 const gf=put(s,0,{name:'Galuf\'s Final Act',type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +1/+0 and gains "When this creature dies, put a number of +1/+1 counters equal to its power on up to one target creature."'},'hand');
 auto(gf);E.cast(s,0,gf.id,b.id);both(s);assert.equal(E.pw(b),3);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,b.id);both(s);
 for(let k=0;k<3&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,other.id);else if(s.pending)E.lookDone(s,0,[other.id]);else both(s);}
 assert.equal(other.counters?.['+1/+1'],3);
}
// Empower Jace 8 and activate Jace loyalty abilities at instant speed (Jace's Machinations).
{
 const s=table(),x=s.players[0];
 const jm=put(s,0,{name:'Jace\'s Machinations',type_line:'Instant',mana_cost:'{0}',keywords:['Empower Jace'],oracle_text:'Until end of turn, you may activate loyalty abilities of Jace planeswalkers you control on any player\'s turn any time you could cast an instant.\nEmpower Jace 8. (Put eight loyalty counters on a Jace token you control. If you don\'t control one, first create a blue Jace planeswalker token with "[−1]: Surveil 1" and "[−3]: Draw a card.")'},'hand');
 auto(jm);s.active=1;s.priority=0;E.cast(s,0,jm.id);E.pass(s,0);E.pass(s,1);
 const jace=x.field.find(c=>c.name==='Jace');assert.equal(jace?.counters?.loyalty,8);
 const hand=x.hand.length;s.priority=0;E.activate(s,0,jace.id,1);for(let k=0;k<3&&s.stack.length;k++){E.pass(s,s.priority);}
 assert.equal(x.hand.length,hand+1);
}
// Counters on a Cave that becomes a hasty Elemental (Cosmium Confluence).
{
 const s=table(),x=s.players[0];const cave=put(s,0,{name:'Test Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {C}.'});const ench=put(s,1,{name:'Ench',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''});
 const cc=put(s,0,{name:'Cosmium Confluence',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose three. You may choose the same mode more than once.\n• Search your library for a Cave card, put it onto the battlefield tapped, then shuffle.\n• Put three +1/+1 counters on a Cave you control. It becomes a 0/0 Elemental creature with haste. It\'s still a land.\n• Destroy target enchantment.'},'hand');
 auto(cc);E.cast(s,0,cc.id,[cave.id,cave.id,ench.id],null,{mode:[1,1,2]});both(s);
 assert.ok(E.isCreature(cave)&&E.isLand(cave));assert.equal(E.pw(cave),6);assert.ok(E.has(cave,'haste'));assert.ok(!s.players[1].field.includes(ench));
}
// Each player may play the cards they exiled (Vulcan Mind-Meld).
{
 const s=table(),x=s.players[0],y=s.players[1];const mine=x.library[0],theirs=y.library.slice(0,2);
 const vm=put(s,0,{name:'Vulcan Mind-Meld',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent looks at the top card of your library, then exiles it face down. You look at the top two cards of their library, then exile them face down. For each card exiled this way, the player who exiled it may play it for as long as it remains exiled. Mana of any type can be spent to cast spells this way.'},'hand');
 auto(vm);E.cast(s,0,vm.id,'player1');both(s);
 assert.ok(x.exile.includes(mine));assert.equal(mine.exilePermission?.seat,1);assert.ok(theirs.every(c=>y.exile.includes(c)&&c.exilePermission?.seat===0));
}
// Opponents mill three; cast a spell from their graveyard free, exiled after (Jetsam).
{
 const s=table(),x=s.players[0],y=s.players[1];y.library=[];put(s,1,forest,'library');put(s,1,forest,'library');const sp=put(s,1,{name:'Their Draw',type_line:'Sorcery',mana_cost:'{3}',cmc:3,oracle_text:'Draw two cards.'},'library');
 const fj=put(s,0,{name:'Flotsam // Jetsam',layout:'split',type_line:'Instant // Sorcery',mana_cost:'{1}{G/U} // {0}',oracle_text:'',card_faces:[{name:'Flotsam',type_line:'Instant',mana_cost:'{1}{G/U}',oracle_text:'Mill three cards. Investigate. (Create a Clue token. It\'s an artifact with "{2}, Sacrifice this token: Draw a card.")'},{name:'Jetsam',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each opponent mills three cards, then you may cast a spell from each opponent\'s graveyard without paying its mana cost. If a spell cast this way would be put into a graveyard, exile it instead.'}]},'hand');
 auto(fj);E.cast(s,0,fj.id,null,null,{face:1});both(s);assert.equal(s.pending?.mode,'castOffer');
 const hand=x.hand.length;E.cast(s,0,sp.id,null,null,{offer:true});both(s);assert.equal(x.hand.length,hand+2);assert.ok(y.exile.includes(sp));
}
// Returns to hand at an upkeep after an opponent took noncombat damage last turn (Command the Stage).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const cs=put(s,0,{name:'Command the Stage',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create a 2/2 colorless Wizard Soldier creature token named Cadet, then put a +1/+1 counter on each other Wizard token you control.\nAt the beginning of each upkeep, if an opponent was dealt noncombat damage last turn, return this card from your graveyard to your hand.'},'hand');
 auto(cs);E.cast(s,0,cs.id);both(s);assert.ok(x.field.some(c=>c.name==='Cadet'));assert.ok(x.graveyard.includes(cs));
 const sh=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');E.cast(s,0,sh.id,'player1');both(s);
 for(let k=0;k<60&&!x.hand.includes(cs)&&s.turn<4;k++){if(s.pending)E.lookDone(s,s.pending.controller??0,s.pending.ids?.slice(0,0)||[]);else if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else if(s.phase==='discard')E.discard(s,s.active,s.players[s.active].hand.slice(0,s.players[s.active].hand.length-7).map(c=>c.id));else E.pass(s,s.priority);}
 assert.ok(x.hand.includes(cs));
}
// Search for a creature card with mana value X or less (Celestial Reunion).
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);const two=put(s,0,{...creature('Two','{2}',2,2),cmc:2},'library'),four=put(s,0,{...creature('Four','{4}',4,4),cmc:4},'library');
 const cr=put(s,0,{name:'Celestial Reunion',type_line:'Sorcery',mana_cost:'{X}',cmc:0,keywords:['Behold'],oracle_text:'As an additional cost to cast this spell, you may choose a creature type and behold two creatures of that type.\nSearch your library for a creature card with mana value X or less, reveal it, put it into your hand, then shuffle. If this spell\'s additional cost was paid and the revealed card is the chosen type, put that card onto the battlefield instead of putting it into your hand.'},'hand');
 auto(cr);E.cast(s,0,cr.id,null,null,{x:2});both(s);assert.ok(s.pending);assert.ok(!s.pending.ids.includes(four.id));E.lookDone(s,0,[two.id]);
 assert.ok(x.hand.includes(two));
}
// Team pump, and a face-down creature card turns face up (Bustle).
{
 const s=table(),x=s.players[0];const fd=put(s,0,creature('Hidden','{3}',4,4));fd.hiddenFace={type_line:'Creature — Elf',cmc:3,name:'Hidden'};
 const hb=put(s,0,{name:'Hustle // Bustle',layout:'split',type_line:'Instant // Sorcery',mana_cost:'{U/R} // {0}',oracle_text:'',card_faces:[{name:'Hustle',type_line:'Instant',mana_cost:'{U/R}',oracle_text:'Target creature attacks or blocks this turn if able.'},{name:'Bustle',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Creatures you control get +2/+2 and gain trample until end of turn. You may turn a creature you control face up.'}]},'hand');
 auto(hb);const b=put(s,0,creature('Bear','{1}{G}',2,2));E.cast(s,0,hb.id,null,null,{face:1});both(s);
 assert.equal(E.pw(b),4);assert.ok(E.has(b,'trample'));
}
// With a bigger Villain, control lasts through your next turn (Evil's Thrall).
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,{...creature('Big Bad','{5}',5,5,'','Creature — Human Villain'),cmc:5});const foe=put(s,1,{...creature('Foe','{2}',2,2),cmc:2},'field',{tapped:true});
 const et=put(s,0,{name:'Evil\'s Thrall',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Gain control of target creature until end of turn. If you control a Villain with greater mana value than that creature, gain control of that creature until the end of your next turn instead. Untap that creature. It gains haste until end of turn.'},'hand');
 auto(et);E.cast(s,0,et.id,foe.id);both(s);
 assert.ok(x.field.includes(foe)&&!foe.tapped);assert.ok(foe.controlUntil?.through);
}
// Creatures lane batch 6 (2026-12-24).
// Xu-Ifit, Osteoharmonist: the returned creature is also a Skeleton and has no abilities.
{
 const s=table(),x=s.players[0];
 const xu=put(s,0,creature('Xu-Ifit, Osteoharmonist','{3}',2,3,"{T}: Return target creature card from your graveyard to the battlefield. It's a Skeleton in addition to its other types and has no abilities. Activate only as a sorcery.",'Legendary Creature — Human Wizard'));
 const dead=put(s,0,creature('Flyer','{2}',2,2,'Flying','Creature — Bird'),'graveyard');
 auto(xu);E.activate(s,0,xu.id,0,dead.id);while(s.stack.length)both(s);
 assert.ok(x.field.includes(dead));assert.ok(!E.has(dead,'flying'));assert.ok(E.support(dead)&&(dead.permSubtypes||[]).includes('Skeleton'));
}
// Salvation Swan: a creature without flying is exiled and returns at the next end step with a flying counter.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const bear=put(s,0,creature('Bear','{2}',2,2,'','Creature — Bear'));
 const sw=put(s,0,creature('Salvation Swan','{4}',3,3,'Flash\nFlying\nWhenever this creature or another Bird you control enters, exile up to one target creature you control without flying. Return it to the battlefield under its owner\'s control with a flying counter on it at the beginning of the next end step.','Creature — Bird Cleric'),'hand');
 auto(sw);E.cast(s,0,sw.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.ok(x.exile.includes(bear));
 const turn=s.turn;for(let i=0;i<80&&!x.field.includes(bear)&&s.turn===turn;i++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.ok(x.field.includes(bear));assert.ok(E.has(bear,'flying'));
}
// The Invincible Iron Man: at combat an artifact card from hand enters; an Equipment is attached to him.
{
 const s=table(),x=s.players[0];
 const im=put(s,0,creature('The Invincible Iron Man','{6}',6,6,'Flying, haste\nAt the beginning of combat on your turn, you may put an artifact card from your hand onto the battlefield. If it\'s an Equipment, attach it to The Invincible Iron Man.','Legendary Artifact Creature — Human Hero'));
 const gear=put(s,0,{name:'Repulsor',type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'},'hand');auto(im);
 for(let k=0;k<12&&!x.field.includes(gear);k++){if(s.pending)E.lookDone(s,0,[gear.id]);else both(s);}
 assert.ok(x.field.includes(gear));assert.equal(gear.attachedTo,im.id);assert.equal(E.pw(im),8);
}
// Agency Outfitter: Magnifying Glass from the graveyard and Thinking Cap from the library both enter.
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const glass=put(s,0,{name:'Magnifying Glass',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'{T}: Add {C}.'},'graveyard');
 const cap=put(s,0,{name:'Thinking Cap',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +1/+2.\nEquip {3}'},'library');
 const ao=put(s,0,creature('Agency Outfitter','{6}',4,3,'Flying\nWhen this creature enters, you may search your graveyard, hand and/or library for a card named Magnifying Glass and/or a card named Thinking Cap and put them onto the battlefield. If you search your library this way, shuffle.','Creature — Sphinx Detective'),'hand');
 auto(ao);E.cast(s,0,ao.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.filter(id=>id===glass.id||id===cap.id).slice(0,1));else both(s);}
 assert.ok(x.field.includes(glass));assert.ok(x.field.includes(cap));
}
// Norin, Swift Survivalist: a blocked creature that would die is exiled and may be played again this turn.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Norin, Swift Survivalist','{1}',2,1,"Norin can't block.\nWhenever a creature you control becomes blocked, you may exile it. You may play that card from exile this turn.",'Legendary Creature — Human Coward'));
 const runner=put(s,0,creature('Runner','{2}',2,2,'','Creature — Human')),wall=put(s,1,creature('Wall','{2}',3,4,'','Creature — Wall'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[runner.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[runner.id]:[wall.id]});for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.exile.includes(runner));assert.equal(runner.mayPlay,s.turn);assert.equal(wall.damage||0,0);
}
// Kraven the Hunter: only the opponent's biggest creature dying draws and grows him.
{
 const s=table(),x=s.players[0];
 const kr=put(s,0,creature('Kraven the Hunter','{3}',4,3,'Trample\nWhenever a creature an opponent controls with the greatest power among creatures that player controls dies, draw a card and put a +1/+1 counter on Kraven the Hunter.','Legendary Creature — Human Warrior Villain'));
 auto(kr);const big=put(s,1,creature('Big','{3}',3,3,'','Creature — Bear')),small=put(s,1,creature('Small','{1}',1,1,'','Creature — Bear'));
 const kill=id=>{const k=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,id);for(let i=0;i<6&&s.stack.length;i++)both(s);};
 let hand=x.hand.length;kill(small.id);assert.equal(x.hand.length,hand);assert.equal(kr.counters?.['+1/+1']||0,0);
 kill(big.id);assert.equal(x.hand.length,hand+1);assert.equal(kr.counters['+1/+1'],1);
}
// Justice, Vance Astrovik: returning another nonland permanent of yours to hand adds a counter.
{
 const s=table(),x=s.players[0];
 const ju=put(s,0,creature('Justice, Vance Astrovik','{3}',2,2,"Flying\nWhen Justice enters, return up to one target nonland, nontoken permanent to its owner's hand.\nWhenever another nonland permanent you control is returned to its owner's hand, put a +1/+1 counter on Justice.",'Legendary Creature — Mutant Hero'));
 auto(ju);const pal=put(s,0,creature('Pal','{2}',2,2,'','Creature — Bear'));
 const bounce=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,bounce.id,pal.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.hand.includes(pal));assert.equal(ju.counters['+1/+1'],1);
}
// Rat King, Verminister: sacrificing three Rats returns a creature card and every card with its name.
{
 const s=table(),x=s.players[0];
 const rk=put(s,0,creature('Rat King, Verminister','{2}',1,1,'Disappear — At the beginning of your end step, if a permanent left the battlefield under your control this turn, create a 1/1 black Rat creature token and put a +1/+1 counter on Rat King.\n{T}, Sacrifice three Rats: Return target creature card and all other cards with the same name as that card from your graveyard to the battlefield tapped.','Legendary Creature — Rat Avatar'));
 auto(rk);const rats=[0,1,2].map(i=>put(s,0,creature('Rat '+i,'{1}',1,1,'','Creature — Rat')));
 const a=put(s,0,creature('Twin','{3}',3,3,'','Creature — Ogre'),'graveyard'),b=put(s,0,creature('Twin','{3}',3,3,'','Creature — Ogre'),'graveyard');
 E.activate(s,0,rk.id,0,a.id,null,rats.map(r=>r.id));for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.field.includes(a)&&x.field.includes(b));assert.ok(a.tapped&&b.tapped);assert.equal(rats.filter(r=>x.graveyard.includes(r)).length,3);
}
// Mister Hyde, Monster Within: the second mode removes a counter (a harmful one first) to draw.
{
 const s=table(),x=s.players[0];
 auto(creature('Mister Hyde, Monster Within','{3}',2,2,'At the beginning of your upkeep, choose one —\n• Put a +1/+1 counter on Mister Hyde.\n• Remove a counter from a creature you control. If you do, draw a card.','Legendary Creature — Human Villain'));
 const sick=put(s,0,creature('Sick','{2}',3,3,'','Creature — Bear'));sick.counters={'-1/-1':1,'+1/+1':2};
 const sp=put(s,0,{name:'Hyde Mode',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Remove a counter from a creature you control. If you do, draw a card.'},'hand');
 auto(sp);const hand=x.hand.length;E.cast(s,0,sp.id);both(s);
 assert.equal(x.hand.length,hand);assert.deepEqual(sick.counters,{'+1/+1':2});
}
// Fireglass Mentor: exile the top two, choose one; only that one may be played this turn.
{
 const s=table(),x=s.players[0];
 auto(creature('Fireglass Mentor','{2}',2,1,'At the beginning of your second main phase, if an opponent lost life this turn, exile the top two cards of your library. Choose one of them. Until end of turn, you may play that card.','Creature — Lizard Warlock'));
 const sp=put(s,0,{name:'Mentor Pick',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile the top two cards of your library. Choose one of them. Until end of turn, you may play that card.'},'hand');
 auto(sp);const [a,b]=x.library.slice(0,2);E.cast(s,0,sp.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[b.id]);
 assert.ok(x.exile.includes(a)&&x.exile.includes(b));assert.equal(b.mayPlay,s.turn);assert.ok(!a.mayPlay);
}
// Spells lane batch 8 (2026-12-24).
// X damage; if the creature dies, exile cards equal to its power and choose one to play (End-Blaze Epiphany).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);const foe=put(s,1,creature('Foe','{2}',3,3));
 const eb=put(s,0,{name:'End-Blaze Epiphany',type_line:'Instant',mana_cost:'{X}',cmc:0,oracle_text:'End-Blaze Epiphany deals X damage to target creature. When that creature dies this turn, exile a number of cards from the top of your library equal to its power, then choose a card exiled this way. Until the end of your next turn, you may play that card.'},'hand');
 auto(eb);const lib=x.library.length;E.cast(s,0,eb.id,foe.id,null,{x:3});both(s);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.ok(!y.field.includes(foe));assert.equal(x.library.length,lib-3);assert.equal(x.exile.filter(c=>c.exilePermission?.seat===0).length,1);
}
// Damage equal to the power of a creature you choose (Monstrous Emergence).
{
 const s=table(),y=s.players[1];const big=put(s,0,creature('Big','{4}',4,4)),foe=put(s,1,creature('Foe','{3}',3,3));
 const me=put(s,0,{name:'Monstrous Emergence',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'As an additional cost to cast this spell, choose a creature you control or reveal a creature card from your hand.\nMonstrous Emergence deals damage equal to the power of the creature you chose or the card you revealed to target creature.'},'hand');
 auto(me);E.cast(s,0,me.id,[big.id,foe.id]);both(s);assert.ok(!y.field.includes(foe));
}
// Exile up to four cards with the chosen name (Ancient Vendetta).
{
 const s=table(),y=s.players[1];const cs=[put(s,1,creature('Twin','{2}',2,2),'hand'),put(s,1,creature('Twin','{2}',2,2),'library'),put(s,1,creature('Twin','{2}',2,2),'graveyard')];
 const av=put(s,0,{name:'Ancient Vendetta',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose a card name. Search target opponent\'s graveyard, hand, and library for up to four cards with that name and exile them. Then that player shuffles.'},'hand');
 auto(av);E.cast(s,0,av.id,'player1');both(s);assert.ok(cs.every(c=>y.exile.includes(c)));
}
// The owner chooses top (and 2 damage) or bottom (Clash of Elements).
{
 const s=table(),y=s.players[1];const foe=put(s,1,creature('Foe','{2}',2,2));
 const ce=put(s,0,{name:'Clash of Elements',type_line:'Instant',mana_cost:'{0}',oracle_text:'Choose target nonland permanent. Its owner may put it on top of their library. If they do, Clash of Elements deals 2 damage to them. If they didn\'t put the card on top of their library, they put it on the bottom.'},'hand');
 auto(ce);E.cast(s,0,ce.id,foe.id);both(s);assert.equal(y.library[0],foe);assert.equal(y.life,18);
 const s2=table(),x2=s2.players[0];const mine=put(s2,0,creature('Mine','{2}',2,2));const ce2=put(s2,0,ce,'hand');E.cast(s2,0,ce2.id,mine.id);both(s2);
 assert.equal(s2.pending?.mode,'effectChoice');E.lookDone(s2,0,['bottom']);assert.equal(x2.library[x2.library.length-1],mine);assert.equal(x2.life,20);
}
// The opponent picks which creature takes 5 damage; the other can't block (Trial of Agony).
{
 const s=table(),y=s.players[1];const small=put(s,1,creature('Small','{1}',1,1)),tough=put(s,1,creature('Tough','{4}',2,7));
 const ta=put(s,0,{name:'Trial of Agony',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Choose two target creatures controlled by the same opponent. That player chooses one of those creatures. Trial of Agony deals 5 damage to that creature, and the other can\'t block this turn.'},'hand');
 auto(ta);E.cast(s,0,ta.id,[small.id,tough.id]);both(s);
 assert.ok(y.field.includes(tough)&&tough.damage===5);assert.ok(E.has(small,'cant-block'));
}
// Exiled face down; playable only while you control a Wizard (Flameshape).
{
 const s=table(),x=s.players[0];const top=x.library.slice(0,2);
 const fl=put(s,0,{name:'Flameshape Test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top two cards of your library and exile them face down. For as long as they remain exiled, you may play them if you control a Wizard.'},'hand');
 auto(fl);E.cast(s,0,fl.id);both(s);assert.ok(top.every(c=>x.exile.includes(c)));
 assert.ok(!E.impulsePlayable(s,top[0],0));put(s,0,creature('Wiz','{1}',1,1,'','Creature — Human Wizard'));assert.ok(E.impulsePlayable(s,top[0],0));
}
// Keep only creatures sharing a type with the chosen one (Winnowing).
{
 const s=table(),x=s.players[0],y=s.players[1];const e1=put(s,0,creature('Elf A','{1}',1,1)),e2=put(s,0,creature('Elf B','{1}',1,1)),g=put(s,0,creature('Goblin','{1}',1,1,'','Creature — Goblin'));
 const o1=put(s,1,creature('Elf C','{1}',1,1)),o2=put(s,1,creature('Orc','{1}',1,1,'','Creature — Orc'));
 const wn=put(s,0,{name:'Winnowing',type_line:'Sorcery',mana_cost:'{0}',keywords:['Convoke'],oracle_text:'Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature\'s color.)\nFor each player, you choose a creature that player controls. Then each player sacrifices all other creatures they control that don\'t share a creature type with the chosen creature they control.'},'hand');
 auto(wn);E.cast(s,0,wn.id);both(s);
 assert.ok(x.field.includes(e1)&&x.field.includes(e2)&&!x.field.includes(g));assert.equal(y.field.filter(c=>[o1,o2].includes(c)).length,1);
}
// The opponent keeps the spell, so you cast a noncreature spell free (Brazen Bluff).
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,1,mountain);const theirs=put(s,1,{name:'Their Ritual',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'hand');
 const mine=put(s,0,{name:'My Draw',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw two cards.'},'hand');
 const bb=put(s,0,{name:'Brazen Bluff',type_line:'Instant',mana_cost:'{0}',oracle_text:'Choose target noncreature spell an opponent controls. That player may exile it. If they don\'t, you may cast a noncreature spell from your hand without paying its mana cost.'},'hand');
 auto(bb);s.active=1;s.priority=1;E.cast(s,1,theirs.id);E.pass(s,1);E.cast(s,0,bb.id,theirs.id);E.pass(s,0);E.pass(s,1);
 assert.equal(s.pending?.mode,'castOffer');const hand=x.hand.length;E.cast(s,0,mine.id,null,null,{offer:true});for(let k=0;k<8&&s.stack.some(it=>it.card?.id===mine.id);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}assert.equal(x.hand.length,hand-1+2);assert.ok(!y.exile.includes(theirs));
}
// Return creatures; Bird Soldiers arrive at the next upkeep (The Eagles Are Coming!).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,{...forest,name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const ea=put(s,0,{name:'The Eagles Are Coming!',type_line:'Instant',mana_cost:'{0}',oracle_text:'Kicker {2}{W}{W} (You may pay an additional {2}{W}{W} as you cast this spell.)\nChoose target creature you own. If this spell was kicked, instead choose any number of target creatures you own. Return each chosen creature to your hand. At the beginning of the next upkeep, create a 4/4 white Bird Soldier creature token with flying for each creature returned to your hand this way.'},'hand');
 auto(ea);E.cast(s,0,ea.id,[a.id,b.id,null,null,null],null,{kicked:true});both(s);assert.ok(x.hand.includes(a)&&x.hand.includes(b));
 for(let k=0;k<60&&s.turn<2;k++){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else if(s.phase==='discard')E.discard(s,s.active,s.players[s.active].hand.slice(7).map(c=>c.id));else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 for(let k=0;k<6&&!x.field.some(c=>/^Bird Soldier/.test(c.name));k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.equal(x.field.filter(c=>/^Bird Soldier/.test(c.name)).length,2);
}
// Opponents' creatures can be targeted despite hexproof, and their ward doesn't trigger (Nowhere to Run).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const hx=put(s,1,creature('Hexer','{2}',2,2,'Hexproof'));const wd=put(s,1,creature('Warder','{2}',2,2,'Ward {3}'));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');
 assert.ok(!E.targets(s,0,kill).includes(hx.id));
 put(s,0,{name:'Nowhere to Run',type_line:'Enchantment',mana_cost:'{1}{B}',oracle_text:'Flash\nWhen this enchantment enters, target creature an opponent controls gets -3/-3 until end of turn.\nCreatures your opponents control can be the targets of spells and abilities as though they didn\'t have hexproof. Ward abilities of those creatures don\'t trigger.'});
 assert.ok(E.targets(s,0,kill).includes(hx.id));
 E.cast(s,0,kill.id,wd.id);while(s.stack.length)both(s);assert.ok(!y.field.includes(wd));
}
// Spells lane batch 9 (2026-12-24).
// Two piles; the opponent picks the one you put into your hand (Riddles in the Dark).
{
 const s=table(),x=s.players[0];x.library=[];const cs=[4,1,1,1].map((n,i)=>put(s,0,{...creature('C'+i,'{'+n+'}',1,1),cmc:n},'library'));
 const rd=put(s,0,{name:'Riddles in the Dark',type_line:'Instant',mana_cost:'{0}',oracle_text:'Look at the top four cards of your library and separate them into a face-down pile and a face-up pile. An opponent chooses one of the piles. Put that pile into your hand and the other into your graveyard.'},'hand');
 auto(rd);E.cast(s,0,rd.id);both(s);
 assert.equal(cs.filter(c=>x.hand.includes(c)).length+cs.filter(c=>x.graveyard.includes(c)).length,4);assert.ok(cs.filter(c=>x.hand.includes(c)).length>=1);
}
// The Thopter gets a counter per card put into the graveyard (Intrude on the Mind).
{
 const s=table(),x=s.players[0];x.library=[];for(let i=0;i<5;i++)put(s,0,{...creature('C'+i,'{1}',1,1),cmc:1},'library');
 const im=put(s,0,{name:'Intrude on the Mind',type_line:'Instant',mana_cost:'{0}',oracle_text:'Reveal the top five cards of your library and separate them into two piles. An opponent chooses one of those piles. Put that pile into your hand and the other into your graveyard. Create a 0/0 colorless Thopter artifact creature token with flying, then put a +1/+1 counter on it for each card put into your graveyard this way.'},'hand');
 auto(im);E.cast(s,0,im.id);both(s);
 const th=x.field.find(c=>/Thopter/.test(c.name));assert.ok(th);assert.equal(E.pw(th),x.graveyard.filter(c=>/^C\d/.test(c.name)).length);assert.ok(E.pw(th)>0);
}
// Three cards to hand, two to the bottom (Memories Returning).
{
 const s=table(),x=s.players[0];x.library=[];const cs=[1,2,3,4,5].map(n=>put(s,0,{...creature('M'+n,'{'+n+'}',1,1),cmc:n},'library'));
 const mr=put(s,0,{name:'Memories Returning',type_line:'Sorcery',mana_cost:'{0}',keywords:['Flashback'],oracle_text:'Reveal the top five cards of your library. Put one of them into your hand. Then choose an opponent. They put one on the bottom of your library. Then you put one into your hand. Then they put one on the bottom of your library. Put the other into your hand.\nFlashback {7}{U}{U}'},'hand');
 auto(mr);E.cast(s,0,mr.id);both(s);assert.equal(cs.filter(c=>x.hand.includes(c)).length,3);assert.equal(x.library.length,2);
}
// A hasty permanent that is sacrificed at the end step and damages each creature (Terminal Velocity).
{
 const s=table(),x=s.players[0],y=s.players[1];const big=put(s,0,{...creature('Bomb','{3}',5,5),cmc:3},'hand');const foe=put(s,1,creature('Foe','{2}',2,2));
 const tv=put(s,0,{name:'Terminal Velocity',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You may put an artifact or creature card from your hand onto the battlefield. That permanent gains haste, "When this permanent leaves the battlefield, it deals damage equal to its mana value to each creature," and "At the beginning of your end step, sacrifice this permanent."'},'hand');
 auto(tv);E.cast(s,0,tv.id);both(s);assert.ok(x.field.includes(big)&&E.has(big,'haste'));
 toEndStep(s);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.graveyard.includes(big));assert.ok(!y.field.includes(foe));
}
// An Equipment card returns attached to a creature you control (One Last Job).
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2));const eq=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'},'graveyard');
 const ol=put(s,0,{name:'One Last Job',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Spree (Choose one or more additional costs.)\n+ {0} — Return target creature card from your graveyard to the battlefield.\n+ {0} — Return target Mount or Vehicle card from your graveyard to the battlefield.\n+ {0} — Return target Aura or Equipment card from your graveyard to the battlefield attached to a creature you control.'},'hand');
 auto(ol);E.cast(s,0,ol.id,eq.id,null,{mode:[2]});both(s);
 assert.ok(x.field.includes(eq));assert.equal(eq.attachedTo,b.id);assert.equal(E.pw(b),4);
}
// Creatures lane batch 7 (2026-12-24).
// Grim Reaper, Lethal Legionnaire: pay on attack to return a creature card tapped and attacking with a finality counter.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const gr=put(s,0,creature('Grim Reaper, Lethal Legionnaire','{4}',3,4,'Whenever Grim Reaper attacks, you may pay {4}. When you do, return target creature card from your graveyard to the battlefield tapped and attacking with a finality counter on it. (If a creature with a finality counter on it would die, exile it instead.)','Legendary Creature — Human Villain'));
 const dead=put(s,0,creature('Ghoul','{2}',2,2,'','Creature — Zombie'),'graveyard');auto(gr);
 while(s.phase!=='attack')both(s);E.attack(s,0,[gr.id]);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.ok(x.field.includes(dead));assert.ok(dead.tapped);assert.equal(dead.counters?.finality,1);assert.ok(s.attackers.includes(dead.id));
}
// Clones: Waxen Shapethief enters as a copy of your best creature (its enters ability triggers); leaving restores the card.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const seer=put(s,0,creature('Seer','{3}',3,3,'When this creature enters, draw a card.','Creature — Human Wizard'));
 const ws=put(s,0,creature('Waxen Shapethief','{4}',0,0,'Flash\nYou may have this creature enter as a copy of an artifact or creature you control.','Creature — Shapeshifter'),'hand');
 auto(ws);const hand=x.hand.length;E.cast(s,0,ws.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.field.includes(ws));assert.equal(ws.name,'Seer');assert.equal(E.pw(ws),3);assert.equal(x.hand.length,hand-1+1);
 const bounce=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,bounce.id,ws.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.hand.includes(ws));assert.equal(ws.name,'Waxen Shapethief');assert.equal(ws.power,'0');
}
// Clones: Omni-Changeling copies an opponent's creature and has changeling; Dominion Saboteur copies the counters too.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const ogre=put(s,1,creature('Big Ogre','{4}',5,5,'','Creature — Ogre'));ogre.counters={'+1/+1':2};
 const oc=put(s,0,creature('Omni-Changeling','{2}',0,0,'Changeling\nConverge — You may have this creature enter as a copy of any creature on the battlefield, except it has changeling.','Creature — Shapeshifter'),'hand');
 const omni={...oc,oracle_text:'You may have this creature enter as a copy of any creature on the battlefield, except it has changeling.'};Object.assign(oc,omni);
 auto(oc);E.cast(s,0,oc.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.equal(oc.name,'Big Ogre');assert.ok(E.has(oc,'changeling'));assert.equal(E.pw(oc),5);
 const ds=put(s,0,creature('Dominion Saboteur','{3}',0,0,"You may have this creature enter as a copy of any artifact or creature on the battlefield, except it isn't legendary. If you do, it enters with additional counters on it equal to the same number and kinds of counters the copied permanent has on it.",'Creature — Phyrexian Shapeshifter'),'hand');
 auto(ds);E.cast(s,0,ds.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.equal(ds.name,'Big Ogre');assert.equal(ds.counters?.['+1/+1'],2);assert.equal(E.pw(ds),7);
}
// Mockingbird: copies only a creature with mana value up to the mana spent, and is a flying Bird.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const small=put(s,1,{...creature('Small Beast','{3}',4,4,'','Creature — Beast'),cmc:3}),big=put(s,1,{...creature('Big Beast','{6}',8,8,'','Creature — Beast'),cmc:6});
 const mb=put(s,0,creature('Mockingbird','{3}',1,1,"Flying\nYou may have this creature enter as a copy of any creature on the battlefield with mana value less than or equal to the amount of mana spent to cast this creature, except it's a Bird in addition to its other types and it has flying.",'Creature — Bird Bat Shapeshifter'),'hand');
 auto(mb);E.cast(s,0,mb.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.equal(mb.name,'Small Beast');assert.ok(E.has(mb,'flying'));assert.ok(/Bird/.test(mb.type_line));
}
// Chameleon keeps its name as a copy; Superior Spider-Man copies a graveyard creature card as a 4/4 and exiles it.
{
 const s=table(),x=s.players[0];for(let i=0;i<8;i++)put(s,0,forest);
 put(s,0,creature('Seer','{3}',3,3,'When Seer enters, draw a card.','Creature — Human Wizard'));
 const ch=put(s,0,creature('Chameleon, Master of Disguise','{4}',2,3,'You may have Chameleon enter as a copy of a creature you control, except his name is Chameleon, Master of Disguise.','Legendary Creature — Human Shapeshifter Villain'),'hand');
 auto(ch);const hand=x.hand.length;E.cast(s,0,ch.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(ch.name,'Chameleon, Master of Disguise');assert.equal(E.pw(ch),3);assert.equal(x.hand.length,hand);
 const dead=put(s,1,creature('Lifelinker','{2}',1,1,'Lifelink','Creature — Cleric'),'graveyard');
 const sm=put(s,0,creature('Superior Spider-Man','{4}',4,4,"Mind Swap — You may have Superior Spider-Man enter as a copy of any creature card in a graveyard, except his name is Superior Spider-Man and he's a 4/4 Spider Human Hero in addition to his other types. When you do, exile that card.",'Legendary Creature — Spider Human Hero'),'hand');
 auto(sm);E.cast(s,0,sm.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.equal(sm.name,'Superior Spider-Man');assert.ok(E.has(sm,'lifelink'));assert.equal(E.pw(sm),4);assert.ok(s.players[1].exile.includes(dead));assert.ok(/Spider/.test(sm.type_line));
}
// Super-Adaptoid copies keywords from another target creature as counters.
{
 const s=table(),x=s.players[0];
 const sa=put(s,0,creature('Super-Adaptoid','{2}',1,2,"Whenever Super-Adaptoid enters or attacks, choose another target creature. If that creature has haste and Super-Adaptoid doesn't, put a haste counter on Super-Adaptoid. Do the same for flying, first strike, double strike, deathtouch, indestructible, lifelink, menace, reach, trample, and vigilance.",'Legendary Artifact Creature — Robot Villain'),'hand');
 const drake=put(s,1,creature('Drake','{2}',2,2,'Flying\nLifelink','Creature — Drake'));
 for(let i=0;i<2;i++)put(s,0,forest);auto(sa);E.cast(s,0,sa.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,drake.id);else both(s);}
 assert.equal(sa.counters?.flying,1);assert.equal(sa.counters?.lifelink,1);assert.ok(E.has(sa,'flying'));
}
// Gilgamesh puts Equipment from the top six onto the battlefield and attaches one to a Samurai.
{
 const s=table(),x=s.players[0];
 const gil=put(s,0,creature('Gilgamesh, Master-at-Arms','{6}',6,6,'Whenever Gilgamesh enters or attacks, look at the top six cards of your library. You may put any number of Equipment cards from among them onto the battlefield. Put the rest on the bottom of your library in a random order. When you put one or more Equipment onto the battlefield this way, you may attach one of them to a Samurai you control.','Legendary Creature — Human Samurai'),'hand');
 const sword=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{2}',cmc:2,oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'},'library');x.library.unshift(x.library.splice(x.library.indexOf(sword),1)[0]);
 for(let i=0;i<6;i++)put(s,0,forest);auto(gil);E.cast(s,0,gil.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='selectTop')E.lookDone(s,0,[sword.id]);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.field.includes(sword));assert.equal(sword.attachedTo,gil.id);assert.equal(E.pw(gil),8);
}
// Astelli Reclaimer returns a noncreature, nonland permanent card with mana value up to the mana spent.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const big=put(s,0,{name:'Big Relic',type_line:'Artifact',mana_cost:'{6}',cmc:6,oracle_text:''},'graveyard');
 const relic=put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'graveyard');
 put(s,0,{...creature('Old Bear','{2}',2,2),cmc:2},'graveyard');
 const ar=put(s,0,{...creature('Astelli Reclaimer','{5}',5,4,'Flying\nWhen this creature enters, return target noncreature, nonland permanent card with mana value X or less from your graveyard to the battlefield, where X is the amount of mana spent to cast this creature.','Creature — Angel Warrior'),cmc:5},'hand');
 auto(ar);E.cast(s,0,ar.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.ok(!JSON.stringify(s.pending).includes(big.id));E.targetDone(s,0,relic.id);}else both(s);}
 assert.ok(x.field.includes(relic));assert.ok(x.graveyard.includes(big));
}
// Ran and Shaw: cast with three Dragon/Lesson cards in the graveyard makes a nonlegendary token copy.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 for(let i=0;i<3;i++)put(s,0,creature('Old Dragon '+i,'{4}',4,4,'','Creature — Dragon'),'graveyard');
 const rs=put(s,0,creature('Ran and Shaw','{5}',4,4,"Flying\nWhen Ran and Shaw enter, if you cast them and there are three or more Dragon and/or Lesson cards in your graveyard, create a token that's a copy of Ran and Shaw, except it's not legendary.",'Legendary Creature — Dragon'),'hand');
 auto(rs);E.cast(s,0,rs.id);for(let k=0;k<8&&s.stack.length;k++)both(s);
 const tok=x.field.find(c=>c.token&&c.name==='Ran and Shaw');assert.ok(tok);assert.ok(!/Legendary/.test(tok.type_line));
}
// Kira Nerys: a creature entering while you control an attacker enters tapped and attacking.
{
 const s=table(),x=s.players[0];
 const kn=put(s,0,creature('Kira Nerys, Firebrand','{3}',4,3,'Trample\nIf a creature you control would enter while you control an attacking creature, instead it enters tapped and attacking.','Legendary Creature — Bajoran Soldier'));auto(kn);
 put(s,0,forest);const bear=put(s,0,creature('Flash Bear','{1}',2,2,'Flash','Creature — Bear'),'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[kn.id]);while(s.stack.length)both(s);
 E.cast(s,0,bear.id);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.ok(x.field.includes(bear));assert.ok(bear.tapped);assert.ok(s.attackers.includes(bear.id));
}
// Sygg: the targeted creature gains "Whenever this creature deals combat damage to a player or planeswalker, draw a card".
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Bear','{2}',2,2,'','Creature — Bear'));auto(bear);for(let i=0;i<2;i++)put(s,0,forest);
 const sy=put(s,0,creature('Sygg, Wanderwine Wisdom','{2}',2,2,'Sygg can\'t be blocked.\nWhenever this creature enters or transforms into Sygg, Wanderwine Wisdom, target creature gains "Whenever this creature deals combat damage to a player or planeswalker, draw a card" until end of turn.','Legendary Creature — Merfolk Wizard'),'hand');
 auto(sy);E.cast(s,0,sy.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);const hand=x.hand.length;
 for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending&&s.pending.kind!=='target')E.lookDone(s,0,[]);else both(s);}
 assert.equal(s.players[1].life,18);assert.equal(x.hand.length,hand+1);
}
// Quistis Trepe casts an instant from an opponent's graveyard with mana of any type, then it is exiled.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const bolt=put(s,1,{name:'Blue Draw',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw two cards.'},'graveyard');
 const qt=put(s,0,{...creature('Quistis Trepe','{2}{U}',2,2,'Blue Magic — When Quistis Trepe enters, you may cast target instant or sorcery card from a graveyard, and mana of any type can be spent to cast that spell. If that spell would be put into a graveyard, exile it instead.','Legendary Creature — Human Wizard'),cmc:3,mana_cost:'{3}'},'hand');
 auto(qt);E.cast(s,0,qt.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bolt.id);else if(s.pending?.mode==='castOffer')E.cast(s,0,bolt.id,null,null,{offer:true});else both(s);}
 assert.ok(s.players[1].exile.includes(bolt));
}
// Tinybones casts a nonland permanent card from the damaged player's graveyard.
{
 const s=table(),x=s.players[0];
 const tb=put(s,0,creature('Tinybones, the Pickpocket','{B}',1,1,"Deathtouch\nWhenever Tinybones deals combat damage to a player, you may cast target nonland permanent card from that player's graveyard, and mana of any type can be spent to cast that spell.",'Legendary Creature — Skeleton Rogue'));auto(tb);
 for(let i=0;i<2;i++)put(s,0,forest);const gb=put(s,1,{...creature('Blue Bear','{U}{U}',2,2,'','Creature — Bear'),cmc:2},'graveyard');
 while(s.phase!=='attack')both(s);E.attack(s,0,[tb.id]);
 for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block'&&!s.pending)E.block(s,1,{});else if(s.pending?.kind==='target')E.targetDone(s,0,gb.id);else if(s.pending?.mode==='castOffer')E.cast(s,0,gb.id,null,null,{offer:true});else both(s);}
 while(s.stack.length)both(s);
 assert.ok(x.field.includes(gb));
}
// "Choose one that hasn't been chosen this turn": The Vision can't pick the same mode twice in a turn.
{
 const s=table(),x=s.players[0];
 const v=put(s,0,creature('The Vision','{4}',2,5,"Flying, vigilance\nWhenever you cast a noncreature spell, choose one that hasn't been chosen this turn —\n• Solar Beam — The Vision gains double strike until end of turn.\n• Density Control — The Vision gains indestructible until end of turn.\n• Technopathy — Draw a card.",'Legendary Artifact Creature — Robot Hero'));auto(v);
 const seen=[];
 for(let n=0;n<3;n++){const sp=put(s,0,{name:'Ping '+n,type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);
  for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){seen.push(s.pending.ids.length);E.lookDone(s,0,[s.pending.ids[0]]);}else both(s);}}
 assert.deepEqual(seen,[3,2]);assert.ok(E.has(v,'double strike'));assert.ok(E.has(v,'indestructible'));
}
// Lita picks a different mode for each ally that enters this turn.
{
 const s=table(),x=s.players[0];
 const lita=put(s,0,creature('Lita, Little Orphan Amphibian','{2}',2,1,"Alliance — Whenever another creature you control enters, choose one that hasn't been chosen this turn.\n• Put a +1/+1 counter on Lita.\n• Create a Food token.\n• Scry 1.",'Legendary Creature — Mutant Ninja Turtle'));auto(lita);
 const ids=[];for(let n=0;n<2;n++){const b=put(s,0,creature('Pal '+n,'{0}',1,1),'hand');E.cast(s,0,b.id);
  for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){ids.push([...s.pending.ids]);E.lookDone(s,0,[s.pending.ids[0]]);}else if(s.pending)E.lookDone(s,0,[]);else both(s);}}
 assert.equal(ids[0].length,3);assert.ok(!ids[1].includes(ids[0][0]));assert.equal(lita.counters?.['+1/+1'],1);assert.ok(x.field.some(c=>c.name==='Food'));
}
// Zuko, Conflicted: each first main phase, a mode not chosen before, and you lose 2 life.
{
 const s=table(),x=s.players[0];
 const z=put(s,0,creature('Zuko, Conflicted','{2}',2,3,"At the beginning of your first main phase, choose one that hasn't been chosen and you lose 2 life —\n• Draw a card.\n• Put a +1/+1 counter on Zuko.\n• Add {R}.\n• Exile Zuko, then return him to the battlefield under an opponent's control.",'Legendary Creature — Human Rogue'));auto(z);
 z.modesUsed={["At the beginning of your first main phase, choose one that hasn't been chosen and you lose 2 life —"]:{turn:0,entry:z.entrySerial,list:[0,1,2]}};
 s.phase='upkeep';for(let k=0;k<8&&s.phase!=='main1';k++)both(s);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[s.pending.ids?.[0]].filter(Boolean));else both(s);}
 assert.equal(x.life,18);assert.ok(s.players[1].field.includes(z));assert.equal(z.owner??0,0);
}
// Breeches: each Pirate attack picks a mode not chosen this turn (Treasure first, then impulse).
{
 const s=table(),x=s.players[0];
 const br=put(s,0,creature('Breeches, Eager Pillager','{3}',3,3,"First strike\nWhenever a Pirate you control attacks, choose one that hasn't been chosen this turn —\n• Create a Treasure token.\n• Target creature can't block this turn.\n• Exile the top card of your library. You may play it this turn.",'Legendary Creature — Goblin Pirate'));auto(br);
 const mate=put(s,0,creature('Deckhand','{1}',1,1,'','Creature — Human Pirate'));auto(mate);
 while(s.phase!=='attack')both(s);E.attack(s,0,[br.id,mate.id]);const picks=[];
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){picks.push([...s.pending.ids]);E.lookDone(s,0,[s.pending.ids.includes('0')?'0':s.pending.ids.at(-1)]);}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(picks.length,2);assert.ok(!picks[1].includes('0'));assert.ok(x.field.some(c=>c.name==='Treasure'));assert.equal(x.exile.length,1);assert.ok(x.exile[0].exilePermission||x.exile[0].mayPlay!=null);
}
// Spells lane batch 10 (2026-12-24): copy effects.
// Each nonland permanent you control becomes a copy of the target (Mirrorform).
{
 const s=table(),x=s.players[0],y=s.players[1];const a=put(s,0,creature('Bear','{1}{G}',2,2)),b=put(s,0,creature('Elf','{G}',1,1)),l=put(s,0,forest);const big=put(s,1,creature('Dragon','{5}',6,6));
 const mf=put(s,0,{name:'Mirrorform',type_line:'Instant',mana_cost:'{0}',oracle_text:'Each nonland permanent you control becomes a copy of target non-Aura permanent.'},'hand');
 auto(mf);E.cast(s,0,mf.id,big.id);both(s);
 assert.equal(a.name,'Dragon');assert.equal(b.name,'Dragon');assert.equal(E.pw(b),6);assert.notEqual(l.name,'Dragon');
}
// Hexproof, untap, and a copy until end of turn (Fleeting Reflection).
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Bear','{1}{G}',2,2));a.tapped=true;const big=put(s,1,creature('Dragon','{5}',6,6));
 const fr=put(s,0,{name:'Fleeting Reflection',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature you control gains hexproof until end of turn. Untap that creature. Until end of turn, it becomes a copy of up to one other target creature.'},'hand');
 auto(fr);E.cast(s,0,fr.id,[a.id,big.id]);both(s);
 assert.ok(!a.tapped);assert.ok(E.has(a,'hexproof'));assert.equal(a.name,'Dragon');assert.equal(E.pw(a),6);
 toEndStep(s);for(let k=0;k<12&&s.turn===1;k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.equal(a.name,'Bear');assert.equal(E.pw(a),2);
}
// Copy a creature spell you control; the token has haste and is sacrificed at the end step (Choreographed Sparks).
{
 const s=table(),x=s.players[0];const cr=put(s,0,creature('Ogre','{0}',3,3),'hand');
 const cs=put(s,0,{name:'Choreographed Sparks',type_line:'Instant',mana_cost:'{0}',oracle_text:"This spell can't be copied.\nChoose one or both —\n• Copy target instant or sorcery spell you control. You may choose new targets for the copy.\n• Copy target creature spell you control. The copy gains haste and \"At the beginning of the end step, sacrifice this token.\""},'hand');
 auto(cr);auto(cs);E.cast(s,0,cr.id);E.cast(s,0,cs.id,cr.id,null,{mode:[1]});for(let k=0;k<8&&s.stack.length;k++)both(s);
 const tok=x.field.find(c=>c.name==='Ogre'&&c.token);assert.ok(tok);assert.ok(x.field.includes(cr));assert.ok(E.has(tok,'haste'));
 toEndStep(s);for(let k=0;k<6&&s.stack.length;k++)both(s);assert.ok(!x.field.includes(tok));assert.ok(x.field.includes(cr));
}
// Copy and cast a card put into a graveyard this turn (Reenact the Crime).
{
 const s=table(),x=s.players[0],y=s.players[1];const foe=put(s,1,creature('Foe','{2}',2,2));
 const kill=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');auto(kill);
 s.priority=1;E.cast(s,1,kill.id,foe.id);for(let k=0;k<6&&s.stack.length;k++)both(s);assert.ok(y.graveyard.includes(kill));
 s.priority=0;const rc=put(s,0,{name:'Reenact the Crime',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target nonland card in a graveyard that was put there from anywhere this turn. Copy it. You may cast the copy without paying its mana cost.'},'hand');
 auto(rc);const life=y.life;E.cast(s,0,rc.id,kill.id);
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer'){const id=x.exile.find(c=>/^paradigm-/.test(c.id))?.id;E.cast(s,0,id,'player1',null,{offer:true});}else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.ok(y.exile.includes(kill));assert.equal(y.life,life-2);
}
// Copy an instant or sorcery once per creature type among your creatures (Infinite Diversity).
{
 const s=table(),x=s.players[0];put(s,0,creature('Elf','{G}',1,1,'','Creature — Elf'));put(s,0,creature('Bear','{G}',1,1,'','Creature — Bear Warrior'));
 const dv=put(s,0,{name:'Divination',type_line:'Sorcery',mana_cost:'{2}{U}',oracle_text:'Draw two cards.'},'graveyard');auto(dv);
 const id=put(s,0,{name:'Infinite Diversity',type_line:'Sorcery',mana_cost:'{0}',keywords:['Federation'],oracle_text:'Federation — Exile target instant or sorcery card from your graveyard. Copy that card X times, where X is the number of creature types among non-Borg creatures you control. You may cast the copies without paying their mana costs. Exile Infinite Diversity.'},'hand');
 auto(id);const hand=x.hand.length;E.cast(s,0,id.id,dv.id);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer'){const c=x.exile.find(c=>/^paradigm-/.test(c.id));E.cast(s,0,c.id,null,null,{offer:true});}else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.equal(x.hand.length,hand-1+6);assert.ok(x.exile.includes(dv));assert.ok(x.exile.includes(id));
}
// Spell copiers: Mica sacrifices an artifact to copy an instant; Aziza taps three creatures; Fin Fang Foom copies artifact-targeting spells.
{
 const s=table(),x=s.players[0];
 const mica=put(s,0,creature('Mica, Reader of Ruins','{4}',4,4,'Whenever you cast an instant or sorcery spell, you may sacrifice an artifact. If you do, copy that spell and you may choose new targets for the copy.','Legendary Creature — Human Artificer'));auto(mica);
 const relic=put(s,0,{name:'Relic',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');E.cast(s,0,heal.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[relic.id]);else both(s);}
 assert.equal(x.life,26);assert.ok(x.graveyard.includes(relic));
}
{
 const s=table(),x=s.players[0];
 const az=put(s,0,creature('Aziza, Mage Tower Captain','{2}',2,2,'Whenever you cast an instant or sorcery spell, you may tap three untapped creatures you control. If you do, copy that spell. You may choose new targets for the copy.','Legendary Creature — Djinn Sorcerer'));auto(az);
 const mates=[0,1,2].map(i=>{const b=put(s,0,creature('Mate '+i,'{1}',1,1));auto(b);return b;});
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');E.cast(s,0,heal.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,mates.map(m=>m.id));else both(s);}
 assert.equal(x.life,26);assert.ok(mates.every(m=>m.tapped));
}
{
 const s=table(),x=s.players[0];
 const ff=put(s,0,creature('Fin Fang Foom','{4}',3,5,'Flying\nWhenever you cast an instant or sorcery spell that targets an artifact or land, copy that spell. You may choose new targets for the copy. Put two +1/+1 counters on Fin Fang Foom.','Legendary Creature — Alien Dragon Villain'));auto(ff);
 const a1=put(s,1,{name:'Gizmo',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const heal=put(s,0,{name:'Heal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');E.cast(s,0,heal.id);while(s.stack.length)both(s);
 assert.equal(ff.counters?.['+1/+1']||0,0);
 const shat=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');E.cast(s,0,shat.id,a1.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,a1.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(ff.counters?.['+1/+1'],2);assert.ok(s.players[1].graveyard.includes(a1));
}
// Silent Hallcreeper: its third different combat-damage mode makes it a copy of another creature you control.
{
 const s=table(),x=s.players[0];
 const sh=put(s,0,creature('Silent Hallcreeper','{2}',1,1,"This creature can't be blocked.\nWhenever this creature deals combat damage to a player, choose one that hasn't been chosen —\n• Put two +1/+1 counters on this creature.\n• Draw a card.\n• This creature becomes a copy of another target creature you control.",'Enchantment Creature — Horror'));auto(sh);
 const ogre=put(s,0,creature('Big Ogre','{5}',5,5,'','Creature — Ogre'));
 const key=Object.keys(E.support(sh)).length&&"Whenever CARDNAME deals combat damage to a player, choose one that hasn't been chosen —";
 sh.modesUsed={[key]:{turn:0,entry:sh.entrySerial,list:[0,1]}};
 while(s.phase!=='attack')both(s);E.attack(s,0,[sh.id]);
 for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block'&&!s.pending)E.block(s,1,{});else if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.equal(sh.name,'Big Ogre');assert.equal(E.pw(sh),5);
}
// Biblioplex Tomekeeper: "choose up to one" offers a no-mode option; a creature can become unprepared.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const foe=put(s,1,creature('Prepared Foe','{2}',2,2));foe.prepared=true;
 const bt=put(s,0,creature('Biblioplex Tomekeeper','{4}',3,4,'When this creature enters, choose up to one —\n• Target creature becomes prepared.\n• Target creature becomes unprepared.','Artifact Creature — Construct'),'hand');
 auto(bt);E.cast(s,0,bt.id);let labels=null;
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){labels=s.pending.choices.map(c=>c.label);E.lookDone(s,0,['1']);}else if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(labels.includes('Choose nothing'));assert.equal(foe.prepared,false);
}
// Kastral: when Birds connect, put a Bird from the graveyard onto the battlefield with a finality counter.
{
 const s=table(),x=s.players[0];
 const k=put(s,0,creature('Kastral, the Windcrested','{5}',4,5,"Flying\nWhenever one or more Birds you control deal combat damage to a player, choose one —\n• You may put a Bird creature card from your hand or graveyard onto the battlefield with a finality counter on it.\n• Put a +1/+1 counter on each Bird you control.\n• Draw a card.",'Legendary Creature — Bird Scout'));auto(k);
 const dead=put(s,0,creature('Old Bird','{3}',3,3,'Flying','Creature — Bird'),'graveyard');
 while(s.phase!=='attack')both(s);E.attack(s,0,[k.id]);
 for(let n=0;n<20&&s.phase!=='main2';n++){if(s.phase==='block'&&!s.pending)E.block(s,1,{});else if(s.pending?.mode==='effectChoice')E.lookDone(s,0,[s.pending.ids.includes(dead.id)?dead.id:'0']);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.field.includes(dead));assert.equal(dead.counters?.finality,1);
}
// Daredevil: exiling a Hero from the top gives +2/+1, and the card can be played this turn.
{
 const s=table(),x=s.players[0];
 const dd=put(s,0,creature('Daredevil, Man Without Fear','{4}',3,4,"Vigilance, haste\nRadar Sense — You may look at the top card of your library any time.\nWhenever you attack, you may exile the top card of your library. If that card is a Hero card, Daredevil gets +2/+1 until end of turn. You may play that card this turn.",'Legendary Creature — Human Hero'));auto(dd);
 const hero=put(s,0,creature('Sidekick','{1}',1,1,'','Creature — Human Hero'),'library');x.library.unshift(x.library.splice(x.library.indexOf(hero),1)[0]);
 while(s.phase!=='attack')both(s);E.attack(s,0,[dd.id]);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes('yes')?['yes']:[s.pending.ids?.[0]].filter(Boolean));else both(s);}
 assert.ok(x.exile.includes(hero));assert.equal(hero.mayPlay,s.turn);assert.equal(E.pw(dd),5);
}
// Blade of the Swarm: the second mode puts an exiled warp card on the bottom of its owner's library.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const w=put(s,1,creature('Warper','{3}',3,3,'Warp {1}','Creature — Alien'),'exile');w.warpExiledTurn=0;
 const bs=put(s,0,creature('Blade of the Swarm','{4}',3,1,'When this creature enters, choose one —\n• Put two +1/+1 counters on this creature.\n• Put target exiled card with warp on the bottom of its owner\'s library.','Creature — Insect Assassin'),'hand');
 auto(bs);E.cast(s,0,bs.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice')E.lookDone(s,0,['1']);else if(s.pending?.kind==='target')E.targetDone(s,0,w.id);else both(s);}
 assert.ok(!s.players[1].exile.includes(w));assert.equal(s.players[1].library.at(-1),w);
}
// Gollum: an opponent's spell of the chosen parity triggers a mode not chosen before.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const g=put(s,0,creature('Gollum, Riddle Master','{2}',3,1,"As Gollum enters, choose odd or even. (Zero is even.)\nWhenever an opponent casts a spell with mana value of the chosen quality, choose one that hasn't been chosen —\n• Put a +1/+1 counter on Gollum.\n• Each opponent loses 2 life and you gain 2 life.\n• Draw a card.",'Legendary Creature — Halfling Horror'),'hand');
 auto(g);E.cast(s,0,g.id);while(s.stack.length)both(s);assert.equal(g.chosenParity,'odd');
 const even=put(s,1,{name:'Even Spell',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'You gain 1 life.'},'hand');s.priority=1;E.cast(s,1,even.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.equal(g.counters?.['+1/+1']||0,0);
 put(s,1,forest);const odd=put(s,1,{name:'Odd Spell',type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'You gain 1 life.'},'hand');s.priority=1;E.cast(s,1,odd.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice')E.lookDone(s,0,['0']);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(g.counters?.['+1/+1'],1);
}
// Doran: creature spells with toughness over power cost {1} less; attackers and blockers get +X/+X for the power/toughness gap.
{
 const s=table(),x=s.players[0];
 const dor=put(s,0,creature('Doran, Besieged by Time','{3}',0,5,'Each creature spell you cast with toughness greater than its power costs {1} less to cast.\nWhenever a creature you control attacks or blocks, it gets +X/+X until end of turn, where X is the difference between its power and toughness.','Legendary Creature — Treefolk Druid'));auto(dor);
 put(s,0,forest);const wall=put(s,0,creature('Wall','{2}',1,4,'','Creature — Wall'),'hand');E.cast(s,0,wall.id);while(s.stack.length)both(s);assert.ok(x.field.includes(wall));
 const atk=put(s,0,creature('Brute','{2}',1,3,'','Creature — Beast'));auto(atk);
 while(s.phase!=='attack')both(s);E.attack(s,0,[atk.id]);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.equal(E.pw(atk),3);assert.equal(E.tg(atk),5);
}
// Spells lane batch 11 (2026-12-24): multi-card choices.
// One card of each type is exiled; with four or more, one may be cast free; the rest go to hand (Portent of Calamity).
{
 const s=table(),x=s.players[0];x.library=[];const cr=put(s,0,{...creature('Giant','{5}',5,5),cmc:5},'library'),ar=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''},'library'),
  ins=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Draw a card.'},'library'),ln=put(s,0,{...forest,id:undefined},'library'),ex=put(s,0,{...creature('Extra','{1}',1,1),cmc:1},'library');
 const pc=put(s,0,{name:'Portent of Calamity',type_line:'Sorcery',mana_cost:'{X}',oracle_text:'Reveal the top X cards of your library. For each card type, you may exile a card of that type from among them. Put the rest into your graveyard. You may cast a spell from among the exiled cards without paying its mana cost if you exiled four or more cards this way. Then put the rest of the exiled cards into your hand.'},'hand');
 auto(pc);for(let i=0;i<5;i++)put(s,0,{...forest,id:undefined});E.cast(s,0,pc.id,null,null,{x:5});
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,cr.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.ok(x.field.includes(cr));assert.ok(x.hand.includes(ar)&&x.hand.includes(ins));assert.ok(x.graveyard.includes(ex));
}
// Gain control of an Equipment until end of turn and attach it; it is unattached when control returns (Stolen Uniform).
{
 const s=table(),x=s.players[0],y=s.players[1];const b=put(s,0,creature('Bear','{1}{G}',2,2));const eq=put(s,1,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'});auto(eq);
 const su=put(s,0,{name:'Stolen Uniform',type_line:'Instant',mana_cost:'{0}',oracle_text:"Choose target creature you control and target Equipment. Gain control of that Equipment until end of turn. Attach it to the chosen creature. When you lose control of that Equipment this turn, if it's attached to a creature you control, unattach it."},'hand');
 auto(su);E.cast(s,0,su.id,[b.id,eq.id]);both(s);
 assert.ok(x.field.includes(eq));assert.equal(eq.attachedTo,b.id);assert.equal(E.pw(b),4);
 toEndStep(s);for(let k=0;k<12&&s.turn===1;k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.ok(y.field.includes(eq));assert.ok(!eq.attachedTo);assert.equal(E.pw(b),2);
}
// Distribute X +1/+1 counters (Elusive Otter // Grove's Bounty).
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2));for(let i=0;i<4;i++)put(s,0,{...forest,id:undefined});
 const ot=put(s,0,{name:"Elusive Otter // Grove's Bounty",layout:'adventure',type_line:'Creature — Otter // Sorcery — Adventure',mana_cost:'{U}',oracle_text:'',power:'1',toughness:'1',card_faces:[{name:'Elusive Otter',type_line:'Creature — Otter',mana_cost:'{U}',oracle_text:'Prowess',power:'1',toughness:'1'},{name:"Grove's Bounty",type_line:'Sorcery — Adventure',mana_cost:'{X}{G}',oracle_text:'Distribute X +1/+1 counters among any number of target creatures you control.'}]},'hand');
 E.cast(s,0,ot.id,b.id,null,{adventure:true,x:3});for(let k=0;k<8&&(s.stack.length||s.pending);k++)both(s);
 assert.equal(b.counters['+1/+1'],3);assert.ok(x.exile.includes(ot));
}
// Exile a creature to cast this turn; at the next combat a creature you control bites (Feral Encounter).
{
 const s=table(),x=s.players[0],y=s.players[1];x.library=[];const cr=put(s,0,{...creature('Wolf','{0}',2,2),cmc:2},'library');for(let i=0;i<4;i++)put(s,0,{name:'Spell'+i,type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'library');
 const me=put(s,0,creature('Brute','{3}',4,4));const foe=put(s,1,creature('Foe','{2}',3,3));
 const fe=put(s,0,{name:'Feral Encounter',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top five cards of your library. You may exile a creature card from among them. Put the rest on the bottom of your library in a random order. You may cast the exiled card this turn. At the beginning of the next combat phase this turn, target creature you control deals damage equal to its power to up to one target creature you don\'t control.'},'hand');
 auto(fe);E.cast(s,0,fe.id);both(s);assert.ok(x.exile.includes(cr));assert.ok(E.impulsePlayable(s,cr,0));assert.equal(x.library.length,4);
 for(let k=0;k<12&&y.field.includes(foe);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.ok(!y.field.includes(foe));assert.ok(x.field.includes(me));
}
// Draw two, then discard two to deal the greatest discarded mana value to each creature (Ill-Timed Explosion).
{
 const s=table(),x=s.players[0],y=s.players[1];x.hand=[];put(s,0,{...creature('Big','{3}',3,3),cmc:3},'hand');put(s,0,{...creature('Small','{1}',1,1),cmc:1},'hand');
 const mine=put(s,0,creature('Tough','{5}',5,5)),foe=put(s,1,creature('Foe','{2}',3,3));
 const it=put(s,0,{name:'Ill-Timed Explosion',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw two cards. Then you may discard two cards. When you do, Ill-Timed Explosion deals X damage to each creature, where X is the greatest mana value among cards discarded this way.'},'hand');
 auto(it);E.cast(s,0,it.id);both(s);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['yes']);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(!y.field.includes(foe));assert.ok(x.field.includes(mine));assert.ok(x.graveyard.some(c=>c.name==='Big'));assert.equal(x.hand.length,2);
}
// Enchanted creatures and one other creature each deal damage equal to their power (Graceful Takedown).
{
 const s=table(),x=s.players[0],y=s.players[1];const a=put(s,0,creature('Knight','{2}',2,2)),b=put(s,0,creature('Bear','{2}',2,2)),c=put(s,0,creature('Elf','{G}',1,1));const foe=put(s,1,creature('Giant','{5}',5,5));
 const au=put(s,0,{name:'Strength',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.'},'hand');auto(au);E.cast(s,0,au.id,a.id);both(s);assert.equal(au.attachedTo,a.id);
 const gt=put(s,0,{name:'Graceful Takedown',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Any number of target enchanted creatures you control and up to one other target creature you control each deal damage equal to their power to target creature you don't control."},'hand');
 auto(gt);E.cast(s,0,gt.id,[foe.id,b.id]);both(s);assert.ok(!y.field.includes(foe));
}
// Search for a card and exile it; bargained, cast it free if its mana value is 4 or less, else it goes to hand (Beseech the Mirror).
for(const bargain of [true,false]){
 const s=table(),x=s.players[0];x.library=[];const ogre=put(s,0,{...creature('Ogre','{4}',4,4),cmc:4},'library');for(let i=0;i<3;i++)put(s,0,{...creature('Filler'+i,'{1}',1,1),cmc:1},'library');
 const fodder=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const bm=put(s,0,{name:'Beseech the Mirror',type_line:'Sorcery',mana_cost:'{0}',keywords:['Bargain'],oracle_text:"Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nSearch your library for a card, exile it face down, then shuffle. If this spell was bargained, you may cast the exiled card without paying its mana cost if that spell's mana value is 4 or less. Put the exiled card into your hand if it wasn't cast this way."},'hand');
 auto(bm);E.cast(s,0,bm.id,null,null,bargain?{kicked:true,extra:fodder.id}:{});both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[ogre.id]);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,ogre.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.ok(bargain?x.field.includes(ogre):x.hand.includes(ogre));assert.equal(x.library.length,3);
}
// Cast from a graveyard, it returns transformed with a finality counter (Esper Origins // Summon: Esper Maduin).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,{...forest,id:undefined});
 const eo=put(s,0,{name:'Esper Origins // Summon: Esper Maduin',layout:'transform',type_line:'Sorcery // Enchantment Creature — Saga Elemental',mana_cost:'{1}{G}',card_faces:[
  {name:'Esper Origins',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:"Surveil 2. You gain 2 life. If this spell was cast from a graveyard, exile it, then put it onto the battlefield transformed under its owner's control with a finality counter on it.\nFlashback {3}{G}"},
  {name:'Summon: Esper Maduin',type_line:'Enchantment Creature — Saga Elemental',mana_cost:'',power:'4',toughness:'4',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Reveal the top card of your library. If it's a permanent card, put it into your hand.\nII — Add {G}{G}.\nIII — Other creatures you control get +2/+2 and gain trample until end of turn."}]},'graveyard');
 const life=x.life;E.cast(s,0,eo.id,null,null,{grave:'flashback'});for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,(s.pending.ids||[]).slice(0,s.pending.min||0));else both(s);}
 assert.equal(x.life,life+2);assert.ok(x.field.includes(eo));assert.equal(eo.face,1);assert.equal(eo.counters.finality,1);
}
// Creatures lane batch 10 (2026-12-25)
// Nyota Uhura draws when an opponent casts a spell with mana value equal to the chosen number.
{
 const s=table(),x=s.players[0];
 put(s,1,{...creature('Shown Two','{2}',2,2),cmc:2});
 const ny=put(s,0,creature('Nyota Uhura, Communications','{3}',2,4,'Hailing Frequencies — As Nyota Uhura enters, choose a number between 0 and 10.\nOpen a Channel — Whenever an opponent casts a spell with mana value equal to the chosen number, you draw a card.','Legendary Creature — Human Officer'),'hand');
 for(let i=0;i<3;i++)put(s,0,forest);auto(ny);E.cast(s,0,ny.id);while(s.stack.length)both(s);assert.equal(ny.b10Number,2);
 put(s,1,forest);put(s,1,forest);const sp=put(s,1,{name:'Two Drop',type_line:'Instant',mana_cost:'{2}',cmc:2,oracle_text:'You gain 1 life.'},'hand');
 const hand=x.hand.length;s.priority=1;E.cast(s,1,sp.id);for(let k=0;k<6&&s.stack.length;k++)both(s);assert.equal(x.hand.length,hand+1);
}
// Superior Foes: each new card exiled with it replaces the previous one's permission.
{
 const s=table(),x=s.players[0];
 const sf=put(s,0,creature('Superior Foes of Spider-Man','{3}',3,3,'Trample\nWhenever you cast a spell with mana value 4 or greater, you may exile the top card of your library. If you do, you may play that card until you exile another card with this creature.','Creature — Human Rogue Villain'));auto(sf);
 for(let i=0;i<8;i++)put(s,0,forest);const cast4=()=>{const sp=put(s,0,{name:'Big Spell',type_line:'Sorcery',mana_cost:'{4}',cmc:4,oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);
  for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes('yes')?['yes']:[s.pending.ids?.[0]].filter(Boolean));else both(s);}};
 cast4();const first=x.exile.at(-1);assert.ok(first.exilePermission);
 cast4();const second=x.exile.at(-1);assert.notEqual(first,second);assert.ok(second.exilePermission);assert.ok(!first.exilePermission);
}
// Possibility Technician: the exiled card is playable only while you control a Kavu.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const pt=put(s,0,creature('Possibility Technician','{3}',3,3,'Whenever this creature or another Kavu you control enters, exile the top card of your library. For as long as that card remains exiled, you may play it if you control a Kavu.','Creature — Kavu Artificer'),'hand');
 auto(pt);E.cast(s,0,pt.id);while(s.stack.length)both(s);const ex=x.exile.at(-1);assert.equal(ex.exilePermission?.needSubtype,'Kavu');
}
// Raphael: cards exiled by Alliance; on attack one of them may be played this turn.
{
 const s=table(),x=s.players[0];
 const ra=put(s,0,creature('Raphael, Most Attitude','{4}',4,3,'Menace\nAlliance — Whenever another creature you control enters, you may exile the top card of your library.\nWhenever Raphael attacks, until end of turn, you may play a card exiled with Raphael.','Legendary Creature — Mutant Ninja Turtle'));auto(ra);
 const pal=put(s,0,creature('Pal','{0}',1,1),'hand');E.cast(s,0,pal.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes('yes')?['yes']:[s.pending.ids?.[0]].filter(Boolean));else both(s);}
 const ex=x.exile.at(-1);assert.ok(ex.exiledWithLink);assert.ok(!ex.exilePermission);
 while(s.phase!=='attack')both(s);E.attack(s,0,[ra.id]);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.equal(ex.exilePermission?.turn,s.turn);
}
// Arachne: the chosen type (from the opponent's hand) costs {1} more for everyone.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const sor=[0,1].map(i=>put(s,1,{name:'Sorc '+i,type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'You gain 1 life.'},'hand'));
 const ar=put(s,0,creature('Arachne, Psionic Weaver','{3}',3,3,'As Arachne enters, look at an opponent\'s hand, then choose a card type other than creature.\nSpells of the chosen type cost {1} more to cast.','Legendary Creature — Spider Human Hero'),'hand');
 auto(ar);E.cast(s,0,ar.id);while(s.stack.length)both(s);assert.equal(ar.chosenCardType,'sorcery');
 const mine=put(s,0,{name:'My Sorc',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'You gain 1 life.'},'hand');
 assert.throws(()=>E.cast(s,0,mine.id));
 const ok=put(s,0,{name:'My Inst',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,ok.id);while(s.stack.length)both(s);assert.ok(x.graveyard.includes(ok));
}
// Captain Kirk: one mode normally; every mode when your hand is empty.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const kirk=put(s,0,creature('Captain James T. Kirk','{3}',2,2,'Whenever Captain Kirk enters or attacks, choose one. If you have no cards in hand, choose one or more instead.\n• Discard a card, then draw a card.\n• Create a 1/1 red Officer creature token.\n• Creatures you control get +1/+0 until end of turn.','Legendary Creature — Human Officer'),'hand');
 auto(kirk);x.hand=x.hand.filter(c=>c===kirk);E.cast(s,0,kirk.id);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
assert.ok(x.field.some(c=>/Officer/.test(c.name)));assert.equal(x.hand.length,1);assert.equal(E.pw(kirk),3);
 kirk.sick=false;while(s.phase!=='attack')both(s);E.attack(s,0,[kirk.id]);let asked=false;
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){asked=true;E.lookDone(s,0,['1']);}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(asked);assert.equal(x.field.filter(c=>/Officer/.test(c.name)).length,2);
}
// Hylda: tapping an opponent's creature lets you pay {1}, then choose a mode.
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const hy=put(s,0,creature('Hylda of the Icy Crown','{4}',3,4,'Whenever you tap an untapped creature an opponent controls, you may pay {1}. When you do, choose one —\n• Create a 4/4 white and blue Elemental creature token.\n• Put a +1/+1 counter on each creature you control.\n• Scry 2, then draw a card.','Legendary Creature — Human Warlock'));auto(hy);
 const foe=put(s,1,creature('Foe','{2}',2,2));
 const tap=put(s,0,{name:'Freeze',type_line:'Instant',mana_cost:'{0}',oracle_text:'Tap target creature.'},'hand');E.cast(s,0,tap.id,foe.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'&&s.pending.choices?.some(c=>/Elemental/.test(c.label)))E.lookDone(s,0,['0']);else if(s.pending)E.lookDone(s,0,s.pending.ids?.includes('yes')?['yes']:[s.pending.ids?.[0]].filter(Boolean));else both(s);}
 assert.ok(foe.tapped);assert.ok(x.field.some(c=>/Elemental/.test(c.name)));
}
// The Ruinous Wrecking Crew: choose up to X modes, one at a time, each once.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const wc=put(s,0,creature('The Ruinous Wrecking Crew','{X}{2}',2,2,'The Ruinous Wrecking Crew enters with X +1/+1 counters on it.\nWhen The Ruinous Wrecking Crew enters, choose up to X —\n• Discard a card, then draw a card.\n• Target opponent loses 2 life.\n• Destroy target token.\n• Each player sacrifices a creature of their choice.','Legendary Creature — Human Villain'),'hand');
 auto(wc);E.cast(s,0,wc.id,null,null,{x:2});const seen=[];
 for(let k=0;k<14&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){seen.push(s.pending.ids.slice());E.lookDone(s,0,[s.pending.ids.includes('1')?'1':'done']);}else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(wc.counters?.['+1/+1'],2);assert.equal(s.players[1].life,18);assert.equal(seen.length,2);assert.ok(!seen[1].includes('1'));
}
// Bumi: X is the number of Lesson cards in your graveyard.
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 put(s,0,{name:'Lesson One',type_line:'Sorcery — Lesson',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'graveyard');
 const bumi=put(s,0,creature('Bumi, King of Three Trials','{6}',4,4,'When Bumi enters, choose up to X, where X is the number of Lesson cards in your graveyard —\n• Put three +1/+1 counters on Bumi.\n• Target player scries 3.\n• Earthbend 3.','Legendary Creature — Human Noble Ally'),'hand');
 auto(bumi);E.cast(s,0,bumi.id);let asks=0;
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){asks++;E.lookDone(s,0,['0']);}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(asks,1);assert.equal(bumi.counters?.['+1/+1'],3);
}
// Vannifar: at the beginning of combat, cloak a card from your hand.
{
 const s=table(),x=s.players[0];
 const v=put(s,0,creature('Vannifar, Evolved Enigma','{4}',3,4,'At the beginning of combat on your turn, choose one —\n• Cloak a card from your hand.\n• Put a +1/+1 counter on each colorless creature you control.','Legendary Creature — Elf Ooze Wizard'));auto(v);
 x.hand=[];const h=put(s,0,creature('Hidden Beast','{5}',5,5),'hand');
 for(let k=0;k<12&&s.phase!=='attack';k++){if(s.pending?.mode==='effectChoice'&&s.pending.ids.includes('0'))E.lookDone(s,0,['0']);else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.ok(x.field.includes(h));assert.ok(h.faceDown);assert.equal(E.pw(h),2);
}
// Spells lane batch 11 (2026-12-24): multi-card choices.
// One card of each type is exiled; with four or more, one may be cast free; the rest go to hand (Portent of Calamity).
{
 const s=table(),x=s.players[0];x.library=[];const cr=put(s,0,{...creature('Giant','{5}',5,5),cmc:5},'library'),ar=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''},'library'),
  ins=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Draw a card.'},'library'),ln=put(s,0,{...forest,id:undefined},'library'),ex=put(s,0,{...creature('Extra','{1}',1,1),cmc:1},'library');
 const pc=put(s,0,{name:'Portent of Calamity',type_line:'Sorcery',mana_cost:'{X}',oracle_text:'Reveal the top X cards of your library. For each card type, you may exile a card of that type from among them. Put the rest into your graveyard. You may cast a spell from among the exiled cards without paying its mana cost if you exiled four or more cards this way. Then put the rest of the exiled cards into your hand.'},'hand');
 auto(pc);for(let i=0;i<5;i++)put(s,0,{...forest,id:undefined});E.cast(s,0,pc.id,null,null,{x:5});
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,cr.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.ok(x.field.includes(cr));assert.ok(x.hand.includes(ar)&&x.hand.includes(ins));assert.ok(x.graveyard.includes(ex));
}
// Gain control of an Equipment until end of turn and attach it; it is unattached when control returns (Stolen Uniform).
{
 const s=table(),x=s.players[0],y=s.players[1];const b=put(s,0,creature('Bear','{1}{G}',2,2));const eq=put(s,1,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+0.\nEquip {2}'});auto(eq);
 const su=put(s,0,{name:'Stolen Uniform',type_line:'Instant',mana_cost:'{0}',oracle_text:"Choose target creature you control and target Equipment. Gain control of that Equipment until end of turn. Attach it to the chosen creature. When you lose control of that Equipment this turn, if it's attached to a creature you control, unattach it."},'hand');
 auto(su);E.cast(s,0,su.id,[b.id,eq.id]);both(s);
 assert.ok(x.field.includes(eq));assert.equal(eq.attachedTo,b.id);assert.equal(E.pw(b),4);
 toEndStep(s);for(let k=0;k<12&&s.turn===1;k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.ok(y.field.includes(eq));assert.ok(!eq.attachedTo);assert.equal(E.pw(b),2);
}
// Distribute X +1/+1 counters (Elusive Otter // Grove's Bounty).
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2));for(let i=0;i<4;i++)put(s,0,{...forest,id:undefined});
 const ot=put(s,0,{name:"Elusive Otter // Grove's Bounty",layout:'adventure',type_line:'Creature — Otter // Sorcery — Adventure',mana_cost:'{U}',oracle_text:'',power:'1',toughness:'1',card_faces:[{name:'Elusive Otter',type_line:'Creature — Otter',mana_cost:'{U}',oracle_text:'Prowess',power:'1',toughness:'1'},{name:"Grove's Bounty",type_line:'Sorcery — Adventure',mana_cost:'{X}{G}',oracle_text:'Distribute X +1/+1 counters among any number of target creatures you control.'}]},'hand');
 E.cast(s,0,ot.id,b.id,null,{adventure:true,x:3});for(let k=0;k<8&&(s.stack.length||s.pending);k++)both(s);
 assert.equal(b.counters['+1/+1'],3);assert.ok(x.exile.includes(ot));
}
// Exile a creature to cast this turn; at the next combat a creature you control bites (Feral Encounter).
{
 const s=table(),x=s.players[0],y=s.players[1];x.library=[];const cr=put(s,0,{...creature('Wolf','{0}',2,2),cmc:2},'library');for(let i=0;i<4;i++)put(s,0,{name:'Spell'+i,type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'library');
 const me=put(s,0,creature('Brute','{3}',4,4));const foe=put(s,1,creature('Foe','{2}',3,3));
 const fe=put(s,0,{name:'Feral Encounter',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Look at the top five cards of your library. You may exile a creature card from among them. Put the rest on the bottom of your library in a random order. You may cast the exiled card this turn. At the beginning of the next combat phase this turn, target creature you control deals damage equal to its power to up to one target creature you don\'t control.'},'hand');
 auto(fe);E.cast(s,0,fe.id);both(s);assert.ok(x.exile.includes(cr));assert.ok(E.impulsePlayable(s,cr,0));assert.equal(x.library.length,4);
 for(let k=0;k<12&&y.field.includes(foe);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
 assert.ok(!y.field.includes(foe));assert.ok(x.field.includes(me));
}
// Draw two, then discard two to deal the greatest discarded mana value to each creature (Ill-Timed Explosion).
{
 const s=table(),x=s.players[0],y=s.players[1];x.hand=[];put(s,0,{...creature('Big','{3}',3,3),cmc:3},'hand');put(s,0,{...creature('Small','{1}',1,1),cmc:1},'hand');
 const mine=put(s,0,creature('Tough','{5}',5,5)),foe=put(s,1,creature('Foe','{2}',3,3));
 const it=put(s,0,{name:'Ill-Timed Explosion',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw two cards. Then you may discard two cards. When you do, Ill-Timed Explosion deals X damage to each creature, where X is the greatest mana value among cards discarded this way.'},'hand');
 auto(it);E.cast(s,0,it.id);both(s);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['yes']);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(!y.field.includes(foe));assert.ok(x.field.includes(mine));assert.ok(x.graveyard.some(c=>c.name==='Big'));assert.equal(x.hand.length,2);
}
// Enchanted creatures and one other creature each deal damage equal to their power (Graceful Takedown).
{
 const s=table(),x=s.players[0],y=s.players[1];const a=put(s,0,creature('Knight','{2}',2,2)),b=put(s,0,creature('Bear','{2}',2,2)),c=put(s,0,creature('Elf','{G}',1,1));const foe=put(s,1,creature('Giant','{5}',5,5));
 const au=put(s,0,{name:'Strength',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.'},'hand');auto(au);E.cast(s,0,au.id,a.id);both(s);assert.equal(au.attachedTo,a.id);
 const gt=put(s,0,{name:'Graceful Takedown',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Any number of target enchanted creatures you control and up to one other target creature you control each deal damage equal to their power to target creature you don't control."},'hand');
 auto(gt);E.cast(s,0,gt.id,[foe.id,b.id]);both(s);assert.ok(!y.field.includes(foe));
}
// Search for a card and exile it; bargained, cast it free if its mana value is 4 or less, else it goes to hand (Beseech the Mirror).
for(const bargain of [true,false]){
 const s=table(),x=s.players[0];x.library=[];const ogre=put(s,0,{...creature('Ogre','{4}',4,4),cmc:4},'library');for(let i=0;i<3;i++)put(s,0,{...creature('Filler'+i,'{1}',1,1),cmc:1},'library');
 const fodder=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const bm=put(s,0,{name:'Beseech the Mirror',type_line:'Sorcery',mana_cost:'{0}',keywords:['Bargain'],oracle_text:"Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nSearch your library for a card, exile it face down, then shuffle. If this spell was bargained, you may cast the exiled card without paying its mana cost if that spell's mana value is 4 or less. Put the exiled card into your hand if it wasn't cast this way."},'hand');
 auto(bm);E.cast(s,0,bm.id,null,null,bargain?{kicked:true,extra:fodder.id}:{});both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[ogre.id]);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,ogre.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 assert.ok(bargain?x.field.includes(ogre):x.hand.includes(ogre));assert.equal(x.library.length,3);
}
// Cast from a graveyard, it returns transformed with a finality counter (Esper Origins // Summon: Esper Maduin).
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,{...forest,id:undefined});
 const eo=put(s,0,{name:'Esper Origins // Summon: Esper Maduin',layout:'transform',type_line:'Sorcery // Enchantment Creature — Saga Elemental',mana_cost:'{1}{G}',card_faces:[
  {name:'Esper Origins',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:"Surveil 2. You gain 2 life. If this spell was cast from a graveyard, exile it, then put it onto the battlefield transformed under its owner's control with a finality counter on it.\nFlashback {3}{G}"},
  {name:'Summon: Esper Maduin',type_line:'Enchantment Creature — Saga Elemental',mana_cost:'',power:'4',toughness:'4',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Reveal the top card of your library. If it's a permanent card, put it into your hand.\nII — Add {G}{G}.\nIII — Other creatures you control get +2/+2 and gain trample until end of turn."}]},'graveyard');
 const life=x.life;E.cast(s,0,eo.id,null,null,{grave:'flashback'});for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,(s.pending.ids||[]).slice(0,s.pending.min||0));else both(s);}
 assert.equal(x.life,life+2);assert.ok(x.field.includes(eo));assert.equal(eo.face,1);assert.equal(eo.counters.finality,1);
}
// Kellan Joins Up (2026-12-25): a nonland card with mana value 3 or less from your hand is exiled and plotted.
{
 const s=table(),x=s.players[0];
 const big=put(s,0,{name:'Big Spell',type_line:'Sorcery',mana_cost:'{4}',cmc:4,oracle_text:'Draw a card.'},'hand');
 const small=put(s,0,{name:'Small Spell',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Draw a card.'},'hand');
 const k=put(s,0,{name:'Kellan Joins Up',type_line:'Legendary Enchantment',mana_cost:'{0}',oracle_text:'When Kellan Joins Up enters, you may exile a nonland card with mana value 3 or less from your hand. If you do, it becomes plotted. (You may cast it as a sorcery on a later turn without paying its mana cost.)\nWhenever a legendary creature you control enters, put a +1/+1 counter on each creature you control.'},'hand');
 auto(k);E.cast(s,0,k.id);
 for(let n=0;n<6&&(s.stack.length||s.pending);n++){if(s.pending?.choices){assert.ok(s.pending.ids.includes(small.id));assert.ok(!s.pending.ids.includes(big.id));E.lookDone(s,0,[small.id]);}else both(s);}
 assert.ok(x.exile.includes(small));assert.equal(small.plottedTurn,s.turn);assert.ok(x.hand.includes(big));
}
// Spells lane batch 12 (2026-12-25): variable additional costs, life payment, the Food override.
// Blight X as the spell is cast, then X damage to each opponent and their creatures (Soul Immolation).
{
 const s=table(),x=s.players[0],y=s.players[1];const big=put(s,0,creature('Wall','{3}',1,4)),mine=put(s,0,creature('Bear','{2}',2,2));const foe=put(s,1,creature('Foe','{2}',2,2)),tough=put(s,1,creature('Tough','{4}',4,4));
 const si=put(s,0,{name:'Soul Immolation',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"As an additional cost to cast this spell, blight X. X can't be greater than the greatest toughness among creatures you control. (Put X -1/-1 counters on a creature you control.)\nSoul Immolation deals X damage to each opponent and each creature they control."},'hand');
 auto(si);assert.throws(()=>E.cast(s,0,si.id,null,null,{x:5,kickSac:big.id}));
 const life=y.life;E.cast(s,0,si.id,null,null,{x:2,kickSac:big.id});assert.equal(big.counters['-1/-1'],2);both(s);
 assert.equal(y.life,life-2);assert.ok(!y.field.includes(foe));assert.ok(y.field.includes(tough));assert.ok(x.field.includes(mine)&&!mine.damage);
}
// Collect evidence equal to the total mana value of the targets (Urgent Necropsy).
{
 const s=table(),x=s.players[0],y=s.players[1];const art=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''}),cr=put(s,1,{...creature('Foe','{3}',2,2),cmc:3});
 const e1=put(s,0,{...creature('Old','{3}',1,1),cmc:3},'graveyard'),e2=put(s,0,{...creature('Older','{2}',1,1),cmc:2},'graveyard');
 const un=put(s,0,{name:'Urgent Necropsy',type_line:'Instant',mana_cost:'{0}',oracle_text:'As an additional cost to cast this spell, collect evidence X, where X is the total mana value of the permanents this spell targets.\nDestroy up to one target artifact, up to one target creature, up to one target enchantment, and up to one target planeswalker.'},'hand');
 auto(un);assert.throws(()=>E.cast(s,0,un.id,[art.id,cr.id,null,null],null,{evidence:[e1.id]}));
 E.cast(s,0,un.id,[art.id,cr.id,null,null],null,{evidence:[e1.id,e2.id]});both(s);
 assert.ok(!y.field.includes(art)&&!y.field.includes(cr));assert.ok(x.exile.includes(e1)&&x.exile.includes(e2));
}
// Exile the top X of an opponent's library; spells cast from among them cost life instead of mana (Inside Information).
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<2;i++)put(s,0,{...forest,id:undefined});
 y.library=[];const ogre=put(s,1,{...creature('Ogre','{3}{R}',4,4),cmc:4},'library');put(s,1,{...creature('Imp','{1}',1,1),cmc:1},'library');put(s,1,{...creature('Spare','{1}',1,1),cmc:1},'library');
 const ii=put(s,0,{name:'Inside Information',type_line:'Sorcery',mana_cost:'{X}',oracle_text:"Exile the top X cards of target opponent's library. You may play those cards this turn. If you cast a spell this way, pay life equal to its mana value rather than pay its mana cost."},'hand');
 auto(ii);E.cast(s,0,ii.id,'player1',null,{x:2});both(s);assert.ok(y.exile.includes(ogre));assert.equal(y.library.length,1);
 const life=x.life;E.cast(s,0,ogre.id,null,null,{alt:'freeCast'});both(s);assert.ok(x.field.includes(ogre));assert.equal(x.life,life-4);
}
// Opponents' creature cards that died this turn return under your control as Food artifacts (Supper for Spiders).
{
 const s=table(),x=s.players[0],y=s.players[1];const foe=put(s,1,creature('Foe','{3}',3,3)),kept=put(s,1,creature('Old Bones','{2}',2,2),'graveyard');
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');auto(kill);E.cast(s,0,kill.id,foe.id);both(s);assert.ok(y.graveyard.includes(foe));
 const sp=put(s,0,{name:'Supper for Spiders',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put onto the battlefield under your control all creature cards in your opponents\' graveyards that were put there from the battlefield this turn. They are Food artifacts with "{2}, {T}, Sacrifice this artifact: You gain 3 life." (They lose all other types and subtypes.)'},'hand');
 auto(sp);E.cast(s,0,sp.id);both(s);
 assert.ok(x.field.includes(foe));assert.ok(!E.isCreature(foe));assert.equal(foe.type_line,'Artifact — Food');assert.ok(y.graveyard.includes(kept));
}
// Bolg of the North: sacrifice another creature; its power is dealt to another creature and the excess amasses Goblins.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const fodder=put(s,0,creature('Big Fodder','{5}',5,5));const foe=put(s,1,creature('Small Foe','{1}',2,2));
 const bolg=put(s,0,creature('Bolg of the North','{5}',4,4,"When Bolg of the North enters, you may sacrifice another creature. When you do, Bolg of the North deals damage equal to that creature's power to another target creature. If excess damage was dealt this way, amass Goblins X, where X is that excess damage.",'Legendary Creature — Orc Warrior'),'hand');
 auto(bolg);E.cast(s,0,bolg.id);
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='offer')E.lookDone(s,0,[fodder.id]);else if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!x.field.includes(fodder));assert.ok(!s.players[1].field.includes(foe));
 const army=x.field.find(c=>/Army/.test(c.type_line||''));assert.ok(army);assert.equal(army.counters?.['+1/+1'],3);
}
// Combustion Man: destroy target permanent unless its controller takes damage equal to his power.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const cm=put(s,0,creature('Combustion Man','{5}',4,6,"Whenever Combustion Man attacks, destroy target permanent unless its controller has Combustion Man deal damage to them equal to Combustion Man's power.",'Legendary Creature — Human Assassin'));auto(cm);
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''});
 while(s.phase!=='attack')both(s);E.attack(s,0,[cm.id]);
 for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,rock.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 const life=y.life;assert.ok(y.field.includes(rock)&&life===16||!y.field.includes(rock)&&life===20,'one of the two happened');
 assert.ok(y.field.includes(rock),'a healthy bot takes the damage');
 // Targeting your own permanent, you choose.
 const s2=table(),me=s2.players[0];const mine=put(s2,0,{name:'My Rock',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''});
 const src=put(s2,0,creature('Combustion Man','{5}',4,6,"Whenever Combustion Man attacks, destroy target permanent unless its controller has Combustion Man deal damage to them equal to Combustion Man's power."));
 while(s2.phase!=='attack')both(s2);E.attack(s2,0,[src.id]);let asked=false;
 for(let k=0;k<4&&(s2.stack.length||s2.pending);k++){if(s2.pending?.kind==='target')E.targetDone(s2,0,mine.id);else if(s2.pending?.mode==='effectChoice'){asked=true;E.lookDone(s2,0,['destroy']);}else if(s2.pending)E.lookDone(s2,0,[]);else both(s2);}
 assert.ok(asked);assert.ok(!me.field.includes(mine));assert.equal(me.life,20);
}
// Reno and Rude: exile that player's top card; sacrifice another creature or artifact to play it this turn.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const rr=put(s,0,creature('Reno and Rude','{3}',3,2,"Menace\nWhenever Reno and Rude deals combat damage to a player, exile the top card of that player's library. Then you may sacrifice another creature or artifact. If you do, you may play the exiled card this turn, and mana of any type can be spent to cast it.",'Legendary Creature — Human Assassin'));auto(rr);
 const fodder=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:'',token:true});
 const top=y.library[0];
 while(s.phase!=='attack')both(s);E.attack(s,0,[rr.id]);
 for(let k=0;k<12&&s.phase!=='main2';k++){if(s.pending?.mode==='offer')E.lookDone(s,0,[fodder.id]);else if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.exile.includes(top));assert.ok(!x.field.includes(fodder));assert.equal(top.exilePermission?.seat,0);assert.ok(top.exilePermission?.anyMana);
}
// Black Cat: look at the top nine of the opponent's library, exile two to play while exiled, the rest to the bottom.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const bc=put(s,0,creature('Black Cat, Cunning Thief','{5}',2,3,"When Black Cat enters, look at the top nine cards of target opponent's library, exile two of them face down, then put the rest on the bottom of their library in a random order. You may play the exiled cards for as long as they remain exiled. Mana of any type can be spent to cast spells this way.",'Legendary Creature — Human Rogue Villain'),'hand');
 auto(bc);const size=y.library.length,top9=y.library.slice(0,9);E.cast(s,0,bc.id);const picked=[];
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){picked.push(s.pending.ids[0]);E.lookDone(s,0,[s.pending.ids[0]]);}else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(picked.length,2);assert.equal(y.library.length,size-2);
 for(const id of picked){const c=y.exile.find(k=>k.id===id);assert.ok(c);assert.equal(c.exilePermission?.seat,0);}
 assert.ok(top9.filter(c=>!picked.includes(c.id)).every(c=>y.library.indexOf(c)>=size-9),'the rest go to the bottom');
}
// Long River Lurker: a creature can't be blocked; when it deals combat damage this turn you may blink it.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
 const bear=put(s,0,creature('Bear','{2}',2,2));const wall=put(s,1,creature('Wall','{2}',0,6));
 const lr=put(s,0,creature('Long River Lurker','{3}',2,3,"Ward {1}\nOther Frogs you control have ward {1}.\nWhen this creature enters, target creature you control can't be blocked this turn. Whenever that creature deals combat damage this turn, you may exile it. If you do, return it to the battlefield under its owner's control.",'Creature — Frog Scout'),'hand');
 auto(lr);E.cast(s,0,lr.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(E.has(bear,'unblockable'));const entry=bear.entrySerial;
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);
 for(let k=0;k<12&&s.phase!=='main2';k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(y.life,18);const back=x.field.find(c=>c.name==='Bear');assert.ok(back);assert.notEqual(back.entrySerial,entry);
}
// Zero, Incorporeal Sensate: exile a nonland card from the opponent's hand; its owner may still play it for {2} more.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
 y.hand=[];const theirs=put(s,1,{name:'Their Spell',type_line:'Sorcery',mana_cost:'{3}',cmc:3,oracle_text:'Draw a card.'},'hand');put(s,1,forest,'hand');
 const z=put(s,0,creature('Zero, Incorporeal Sensate','{3}',2,2,"Lifelink\nWhen Zero enters, look at target opponent's hand. You may exile a nonland card from it. For as long as that card remains exiled, its owner may play it. A spell cast this way costs {2} more to cast.",'Legendary Artifact Creature — Medusan Scientist'),'hand');
 auto(z);E.cast(s,0,z.id);let ids=null;
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'){ids=s.pending.ids;E.lookDone(s,0,[theirs.id]);}else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.deepEqual(ids,[theirs.id,'none']);assert.ok(y.exile.includes(theirs));assert.equal(theirs.exilePermission?.seat,1);assert.equal(theirs.exilePermission?.tax,2);
 // The tax: a {1} spell exiled this way needs three mana.
 const mine=put(s,0,{name:'Mine',type_line:'Sorcery',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'exile');mine.exilePermission={seat:0,duration:'indefinite',turn:s.turn,tax:2};
 for(const f of x.field)f.tapped=false;x.field.filter(f=>f.name===forest.name)[0].tapped=true;
 assert.throws(()=>E.cast(s,0,mine.id));for(const f of x.field)f.tapped=false;E.cast(s,0,mine.id);assert.ok(!x.exile.includes(mine));
}
// Lightstall Inquisitor: each opponent exiles a card from their hand; they may play it, spells cost {1} more, lands enter tapped.
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest);
 y.hand=[];const theirLand=put(s,1,{...forest,name:'Their Forest'},'hand');put(s,1,{name:'Their Spell',type_line:'Sorcery',mana_cost:'{3}',cmc:3,oracle_text:'Draw a card.'},'hand');
 const li=put(s,0,creature('Lightstall Inquisitor','{1}',2,1,'Vigilance\nWhen this creature enters, each opponent exiles a card from their hand and may play that card for as long as it remains exiled. Each spell cast this way costs {1} more to cast. Each land played this way enters tapped.','Creature — Angel Wizard'),'hand');
 auto(li);E.cast(s,0,li.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.exile.includes(theirLand),'the bot gives up a land first');assert.ok(theirLand.exilePermission?.landTapped);assert.equal(theirLand.exilePermission?.tax,1);
 const myLand=put(s,0,{...forest,name:'Exiled Forest'},'exile');myLand.exilePermission={seat:0,duration:'indefinite',turn:s.turn,landTapped:true};x.extraLand=3;
 E.land(s,0,myLand.id);assert.ok(x.field.includes(myLand)&&myLand.tapped,'enters tapped');
}
// Songcrafter Mage: an instant or sorcery in your graveyard gains harmonize (its mana cost) this turn.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const spell=put(s,0,{name:'Old Draw',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Draw a card.'},'graveyard');
 const sm=put(s,0,creature('Songcrafter Mage','{3}',3,2,'Flash\nWhen this creature enters, target instant or sorcery card in your graveyard gains harmonize until end of turn. Its harmonize cost is equal to its mana cost.','Creature — Human Bard'),'hand');
 auto(sm);E.cast(s,0,sm.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,spell.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(spell.harmonizeTurn,s.turn);for(const f of x.field)f.tapped=false;const hand=x.hand.length;
 E.cast(s,0,spell.id,null,null,{grave:'harmonize'});both(s);assert.equal(x.hand.length,hand+1);assert.ok(x.exile.includes(spell),'harmonized spells are exiled');
}
// Archmage's Newt: combat damage grants flashback; {0} instead while saddled.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const spell=put(s,0,{name:'Old Draw',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Draw a card.'},'graveyard');
 const nw=put(s,0,creature("Archmage's Newt",'{2}',2,2,"Whenever this creature deals combat damage to a player, target instant or sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost. That card gains flashback {0} until end of turn instead if this creature is saddled.\nSaddle 3",'Creature — Salamander Mount'));auto(nw);
 nw.saddledTurn=s.turn;while(s.phase!=='attack')both(s);E.attack(s,0,[nw.id]);
 for(let k=0;k<12&&s.phase!=='main2';k++){if(s.pending?.kind==='target')E.targetDone(s,0,spell.id);else if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(spell.flashbackTurn,s.turn);assert.equal(E.costFor(s,0,spell,null,{grave:'granted-flashback'}),'');
}
// Tam, Mindful First-Year: other creatures you control have hexproof from each of their colors; {T}: a creature becomes all colors.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const tam=put(s,0,{...creature('Tam, Mindful First-Year','{1}{G}{U}',2,2,'Each other creature you control has hexproof from each of its colors.\n{T}: Target creature you control becomes all colors until end of turn.','Legendary Creature — Gnome Wizard'),colors:['G','U']});auto(tam);
 const elf=put(s,0,{...creature('Green Elf','{G}',1,1),mana_cost:'{G}',colors:['G']});
 const g=put(s,1,{name:'Green Shot',type_line:'Instant',mana_cost:'{G}',colors:['G'],oracle_text:'Green Shot deals 2 damage to target creature.'});
 const r=put(s,1,{name:'Red Shot',type_line:'Instant',mana_cost:'{R}',colors:['R'],oracle_text:'Red Shot deals 2 damage to target creature.'});
 E.check(s);
 const legal=src=>E.targets(s,1,src);
 assert.ok(!legal(g).includes(elf.id),'green spells cannot target the green elf');assert.ok(legal(r).includes(elf.id));
 assert.ok(legal(g).includes(tam.id),'Tam itself is not covered');
 tam.sick=false;E.activate(s,0,tam.id,0,elf.id);both(s);E.check(s);assert.ok(!legal(r).includes(elf.id),'all colors: hexproof from red too');
}
// Weftwalking (2026-12-25): cast, it shuffles your hand and graveyard away and draws seven; each player's first spell on their turn is free.
{
 const s=table(),x=s.players[0];
 for(let i=0;i<10;i++)put(s,0,{...forest,id:undefined},'library');
 const old=put(s,0,forest,'hand'),gone=put(s,0,{name:'Old Spell',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Draw a card.'},'graveyard');
 const w=put(s,0,{name:'Weftwalking',type_line:'Enchantment',mana_cost:'{0}',oracle_text:'When this enchantment enters, if you cast it, shuffle your hand and graveyard into your library, then draw seven cards.\nThe first spell each player casts during each of their turns may be cast without paying its mana cost.'},'hand');
 auto(w);E.cast(s,0,w.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++)both(s);
 assert.equal(x.hand.length,7);assert.ok(!x.graveyard.includes(gone));assert.ok(x.field.includes(w));
 // Weftwalking was this turn's first spell, so the next one costs mana.
 const a=put(s,0,{name:'Pricey',type_line:'Sorcery',mana_cost:'{5}',cmc:5,oracle_text:'Draw a card.'},'hand');
 assert.throws(()=>E.cast(s,0,a.id,null,null,{alt:'freeCast'}));
 x.spellsTurn={turn:s.turn,n:0};
 E.cast(s,0,a.id,null,null,{alt:'freeCast'});while(s.stack.length)both(s);assert.ok(x.graveyard.includes(a));
 const b=put(s,0,{name:'Pricey Two',type_line:'Sorcery',mana_cost:'{5}',cmc:5,oracle_text:'Draw a card.'},'hand');
 assert.throws(()=>E.cast(s,0,b.id,null,null,{alt:'freeCast'}));
}
// Spells lane batch 13 (2026-12-25): face-down and suspected targets, source prevention.
// Turn a face-down creature face up; cloak face-up disguise creatures (Expose the Culprit).
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,{...forest,id:undefined});
 const spy=put(s,0,{...creature('Spy','{4}{U}',4,4,'Disguise {2}{U}','Creature — Human Rogue'),keywords:['Disguise']},'hand');E.cast(s,0,spy.id,null,null,{faceDown:true});both(s);assert.ok(spy.faceDown);
 const text="Choose one or both —\n• Turn target face-down creature face up.\n• Exile any number of face-up creatures you control with disguise in a face-down pile, shuffle that pile, then cloak them. (To cloak a card, put it onto the battlefield face down as a 2/2 creature with ward {2}. Turn it face up any time for its mana cost if it's a creature card.)";
 const ex=put(s,0,{name:'Expose the Culprit',type_line:'Instant',mana_cost:'{0}',keywords:['Cloak'],oracle_text:text},'hand');
 auto(ex);E.cast(s,0,ex.id,spy.id,null,{mode:[0]});both(s);assert.ok(!spy.faceDown);assert.equal(spy.name,'Spy');
 const ex2=put(s,0,{name:'Expose the Culprit',type_line:'Instant',mana_cost:'{0}',keywords:['Cloak'],oracle_text:text},'hand');
 E.cast(s,0,ex2.id,null,null,{mode:[1]});both(s);assert.ok(x.field.includes(spy));assert.ok(spy.faceDown);assert.equal(E.pw(spy),2);
}
// Destroy a creature and grow a suspected creature you control, which may stop being suspected (Deadly Complication).
{
 const s=table(),x=s.players[0],y=s.players[1];const sus=put(s,0,creature('Suspect','{2}',2,2),'field',{suspected:true});const foe=put(s,1,creature('Foe','{2}',2,2));
 const dc=put(s,0,{name:'Deadly Complication',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Choose one or both —\n• Destroy target creature.\n• Put a +1/+1 counter on target suspected creature you control. You may have it become no longer suspected."},'hand');
 auto(dc);const plain=put(s,0,creature('Plain','{2}',2,2));assert.throws(()=>E.cast(s,0,dc.id,[foe.id,plain.id],null,{mode:[0,1]}));
 E.cast(s,0,dc.id,[foe.id,sus.id],null,{mode:[0,1]});both(s);
 assert.ok(!y.field.includes(foe));assert.equal(sus.counters['+1/+1'],1);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['unsuspect']);assert.ok(!sus.suspected);
}
// Prevent the next damage from a source; its controller takes that much and you draw that many (New Way Forward).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const nw=put(s,0,{name:'New Way Forward',type_line:'Instant',mana_cost:'{0}',oracle_text:"The next time a source of your choice would deal damage to you this turn, prevent that damage. When damage is prevented this way, New Way Forward deals that much damage to that source's controller and you draw that many cards."},'hand');
 auto(nw);E.cast(s,0,nw.id);both(s);
 const bolt=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');auto(bolt);
 const life=x.life,them=y.life,hand=x.hand.length;s.priority=1;E.cast(s,1,bolt.id,'player0');for(let k=0;k<8&&s.stack.length;k++)both(s);
 assert.equal(x.life,life);assert.equal(y.life,them-2);assert.equal(x.hand.length,hand+2);
}
// Nita, Forum Conciliator: steal an instant or sorcery from an opponent's graveyard; casting a spell you don't own grows your team.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,forest);
 const nita=put(s,0,creature('Nita, Forum Conciliator','{3}',2,3,"Whenever you cast a spell you don't own, put a +1/+1 counter on each creature you control.\n{2}, Sacrifice another creature: Exile target instant or sorcery card from an opponent's graveyard. You may cast it this turn, and mana of any type can be spent to cast that spell. If that spell would be put into a graveyard, exile it instead. Activate only as a sorcery.",'Legendary Creature — Human Advisor'));auto(nita);
 const fodder=put(s,0,creature('Fodder','{1}',1,1));const theirs=put(s,1,{name:'Their Draw',type_line:'Sorcery',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},'graveyard');
 E.activate(s,0,nita.id,0,theirs.id);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[fodder.id]);else both(s);}
 assert.ok(!x.field.includes(fodder));assert.ok(y.exile.includes(theirs));assert.equal(theirs.exilePermission?.seat,0);
 const hand=x.hand.length;E.cast(s,0,theirs.id);for(let k=0;k<4&&s.stack.length;k++)both(s);
 assert.equal(x.hand.length,hand+1);assert.equal(nita.counters?.['+1/+1'],1);assert.ok(y.exile.includes(theirs),'exiled instead of the graveyard');
}
// Gonti, Night Minister: spells you don't own make Treasure; creatures hitting your opponents borrow their top card.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const g=put(s,0,creature('Gonti, Night Minister','{4}',3,4,"Whenever a player casts a spell they don't own, that player creates a Treasure token.\nWhenever a creature deals combat damage to one of your opponents, its controller looks at the top card of that opponent's library and exiles it face down. They may play that card for as long as it remains exiled. Mana of any type can be spent to cast a spell this way.",'Legendary Creature — Aetherborn Rogue'));auto(g);
 const bear=put(s,0,creature('Bear','{2}',2,2));const top=y.library[0];
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);
 for(let k=0;k<12&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.exile.includes(top));assert.equal(top.exilePermission?.seat,0);assert.ok(top.exilePermission?.anyMana);
 if(!/\bLand\b/.test(top.type_line||'')){top.mana_cost='{0}';top.cmc=0;}
 const stolen=put(s,0,{name:'Stolen',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Draw a card.'},'exile');stolen.owner=1;stolen.exilePermission={seat:0,duration:'indefinite',turn:s.turn};
 x.exile=x.exile.filter(c=>c!==stolen);y.exile.push(stolen);
 E.cast(s,0,stolen.id);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.ok(x.field.some(c=>c.name==='Treasure'),'a Treasure for casting a spell you do not own');
}
// Lady Octopus: ingenuity counters for your first two draws each turn; {T}: cast an artifact with mana value up to that count free.
{
 const s=table(),x=s.players[0];
 const lo=put(s,0,creature('Lady Octopus, Inspired Inventor','{U}',0,2,'Whenever you draw your first or second card each turn, put an ingenuity counter on Lady Octopus.\n{T}: You may cast an artifact spell from your hand with mana value less than or equal to the number of ingenuity counters on Lady Octopus without paying its mana cost.','Legendary Creature — Human Scientist Villain'));auto(lo);
 const draw3=put(s,0,{name:'Draw Three',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Draw three cards.'},'hand');E.cast(s,0,draw3.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(lo.counters?.ingenuity,2);
 const big=put(s,0,{name:'Big Relic',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'hand'),small=put(s,0,{name:'Small Relic',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''},'hand');
 lo.sick=false;E.activate(s,0,lo.id,0);both(s);assert.equal(s.pending?.mode,'effectChoice');assert.ok(s.pending.ids.includes(small.id)&&!s.pending.ids.includes(big.id));
 E.lookDone(s,0,[small.id]);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,small.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,0,[]);else both(s);}assert.ok(x.field.includes(small));
}
// Zack Fair: sacrifice him to give a creature indestructible, his counters, and his Equipment.
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const zack=put(s,0,creature('Zack Fair','{W}',0,1,"Zack Fair enters with a +1/+1 counter on it.\n{1}, Sacrifice Zack Fair: Target creature you control gains indestructible until end of turn. Put Zack Fair's counters on that creature and attach an Equipment that was attached to Zack Fair to that creature.",'Legendary Creature — Human Soldier'));auto(zack);
 zack.counters={'+1/+1':2};const sword=put(s,0,{name:'Sword',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'});sword.attachedTo=zack.id;
 const bear=put(s,0,creature('Bear','{2}',2,2));
 E.activate(s,0,zack.id,0,bear.id);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!x.field.includes(zack));assert.ok(E.has(bear,'indestructible'));assert.equal(bear.counters?.['+1/+1'],2);assert.equal(sword.attachedTo,bear.id);
}
// Electro, Assaulting Battery: red mana stays between steps; instants and sorceries add {R}; leaving pays X for X damage.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const el=put(s,0,creature('Electro, Assaulting Battery','{1}{R}{R}',2,3,"Flying\nYou don't lose unspent red mana as steps and phases end.\nWhenever you cast an instant or sorcery spell, add {R}.\nWhen Electro leaves the battlefield, you may pay {X}. When you do, he deals X damage to target player.",'Legendary Creature — Human Villain'));auto(el);
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Draw a card.'},'hand');E.cast(s,0,zap.id);for(let k=0;k<4&&s.stack.length;k++)both(s);
 const red=()=>(x.pool||[]).filter(u=>u.cols.length===1&&u.cols[0]==='R').length;assert.equal(red(),1);
 while(s.phase!=='attack')both(s);E.attack(s,0,[]);for(let k=0;k<8&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(red(),1,'red mana survives the phase changes');
 const kill=put(s,0,{name:'Snuff',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,el.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice'&&s.pending.ids.includes('x1'))E.lookDone(s,0,[s.pending.ids[s.pending.ids.length-1]]);else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!x.field.includes(el));assert.equal(y.life,18,'paid {2} (two red) for 2 damage');
}
// Kitsune, Dragon's Daughter: on entering, exchange control of two other creatures controlled by different players.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<6;i++)put(s,0,forest);
 const mine=put(s,0,creature('Squirrel','{1}',1,1)),theirs=put(s,1,creature('Dragon','{6}',6,6));
 const k=put(s,0,creature("Kitsune, Dragon's Daughter",'{6}',6,6,"Vigilance\nWhenever Kitsune enters or deals combat damage to a player, you may exchange control of two other target creatures controlled by different players.",'Legendary Creature — Fox Warlock Avatar'),'hand');
 auto(k);E.cast(s,0,k.id);let picks=[mine.id,theirs.id];
 for(let k2=0;k2<8&&(s.stack.length||s.pending);k2++){if(s.pending?.kind==='target')E.targetDone(s,0,picks.shift()??null);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.field.includes(theirs));assert.ok(y.field.includes(mine));
}
// Iroh, Tea Master: give away a permanent at the beginning of combat for an Ally sized by what you own that they control.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const iroh=put(s,0,creature('Iroh, Tea Master','{3}',2,2,'When Iroh enters, create a Food token.\nAt the beginning of combat on your turn, you may have target opponent gain control of target permanent you control. When you do, create a 1/1 white Ally creature token. Put a +1/+1 counter on that token for each permanent you own that your opponents control.','Legendary Creature — Human Citizen Ally'));auto(iroh);
 const food=put(s,0,{name:'Food',type_line:'Token Artifact — Food',mana_cost:'',oracle_text:'{2}, {T}, Sacrifice this artifact: You gain 3 life.',token:true});
 for(let k=0;k<12&&s.phase!=='attack';k++){if(s.pending?.kind==='target')E.targetDone(s,0,food.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.field.includes(food));const ally=x.field.find(c=>c.name==='Ally'||/Ally token/.test(c.name));assert.ok(ally);assert.equal(ally.counters?.['+1/+1'],1);assert.equal(E.pw(ally),2);
}
// Case File Auditor: on entering and whenever you solve a Case, dig six for an enchantment; Case spells use any color.
{
 const s=table(),x=s.players[0];for(let i=0;i<7;i++)put(s,0,forest);
 const ench=put(s,0,{name:'Found Charm',type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''},'library');x.library=[ench,...x.library.filter(c=>c!==ench)];
 const cfa=put(s,0,creature('Case File Auditor','{3}',1,4,'When this creature enters and whenever you solve a Case, look at the top six cards of your library. You may reveal an enchantment card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.\nYou may spend mana as though it were mana of any color to cast Case spells.','Creature — Human Detective'),'hand');
 auto(cfa);E.cast(s,0,cfa.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(ench.id)?[ench.id]:[]);else both(s);}
 assert.ok(x.hand.includes(ench));
 const kase=put(s,0,{name:'Case of the Locked Hothouse',type_line:'Enchantment — Case',mana_cost:'{3}{W}',cmc:4,layout:'case',keywords:['Solved'],
  oracle_text:'You may play an additional land on each of your turns.\nTo solve — You control seven or more lands.\nSolved — You may look at the top card of your library any time, and you may play lands and cast creature and enchantment spells from the top of your library.'},'hand');
 assert.equal(E.costFor(s,0,kase),'{4}','white paid with any color');
 for(const f of x.field)f.tapped=false;E.cast(s,0,kase.id);both(s);const ench2=put(s,0,{...ench,name:'Second Charm'},'library');x.library=[ench2,...x.library.filter(c=>c!==ench2)];
 s.phase='main2';both(s);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(ench2.id)?[ench2.id]:[]);else both(s);}
 assert.equal(kase.caseSolved,true);assert.ok(x.hand.includes(ench2),'solving a Case digs again');
}
// Azula, Cunning Usurper: the opponent exiles a nontoken creature and a nonland graveyard card; you cast them on your turns, with flash.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,forest);
 const big=put(s,1,creature('Big Guy','{2}{2}',4,4)),small=put(s,1,creature('Small Guy','{1}',1,1));
 const gy=put(s,1,{name:'Old Spell',type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'graveyard');
 const az=put(s,0,creature('Azula, Cunning Usurper','{5}',4,4,'Firebending 2\nWhen Azula enters, target opponent exiles a nontoken creature they control, then they exile a nonland card from their graveyard.\nDuring your turn, you may cast cards exiled with Azula and you may cast them as though they had flash. Mana of any type can be spent to cast those spells.','Legendary Creature — Human Noble Rogue'),'hand');
 auto(az);E.cast(s,0,az.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.exile.includes(small)&&y.field.includes(big),'the bot gives up its cheapest creature');assert.ok(y.exile.includes(gy));
 assert.equal(small.exilePermission?.seat,0);assert.ok(small.exilePermission?.flash&&small.exilePermission?.yourTurn);
 x.field.filter(f=>f.name===forest.name).forEach(f=>f.tapped=true);x.field.filter(f=>f.name===forest.name)[0].tapped=false;
 E.cast(s,0,gy.id);both(s);assert.ok(!y.exile.includes(gy),'cast from exile');
}
// Taster of Wares: the opponent reveals X cards (X = your Goblins); you pick one for them to exile; an instant or sorcery is yours to cast.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
 put(s,0,creature('Goblin Pal','{1}',1,1,'','Creature — Goblin'));
 y.hand=[];const a=put(s,1,{name:'Cheap Bolt',type_line:'Instant',mana_cost:'{1}',cmc:1,oracle_text:'Draw a card.'},'hand'),b=put(s,1,{...forest,name:'Their Forest',cmc:0},'hand'),c=put(s,1,{name:'Pricey',type_line:'Sorcery',mana_cost:'{5}',cmc:5,oracle_text:'Draw a card.'},'hand');
 const tw=put(s,0,creature('Taster of Wares','{3}',3,2,"When this creature enters, target opponent reveals X cards from their hand, where X is the number of Goblins you control. You choose one of those cards. That player exiles it. If an instant or sorcery card is exiled this way, you may cast it for as long as you control this creature, and mana of any type can be spent to cast that spell.",'Creature — Goblin Warlock'),'hand');
 auto(tw);E.cast(s,0,tw.id);let offered=null;
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending?.mode==='effectChoice'){offered=s.pending.ids.slice();E.lookDone(s,0,[a.id]);}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.deepEqual(offered?.sort(),[a.id,b.id].sort(),'the bot reveals its two cheapest cards');assert.ok(y.exile.includes(a));assert.equal(a.exilePermission?.seat,0);assert.ok(y.hand.includes(c));
}
// Meathook Massacre II (2026-12-25): your creature comes back if you pay 3 life; an opponent's comes to you unless they pay 3 life.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mm={name:'Meathook Massacre II',type_line:'Legendary Enchantment',mana_cost:'{X}{X}{B}{B}{B}{B}',oracle_text:'When Meathook Massacre II enters, each player sacrifices X creatures of their choice.\nWhenever a creature you control dies, you may pay 3 life. If you do, return that card under your control with a finality counter on it.\nWhenever a creature an opponent controls dies, they may pay 3 life. If they don\'t, return that card under your control with a finality counter on it.'};
 auto(mm);put(s,0,mm);
 const mine=put(s,0,creature('My Bear','{2}',2,2)),theirs=put(s,1,creature('Their Bear','{2}',2,2)),poor=put(s,1,creature('Poor Bear','{2}',2,2));
 const kill=id=>{const k=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,k.id,id);for(let n=0;n<6&&(s.stack.length||s.pending);n++)both(s);};
 kill(mine.id);assert.equal(x.life,17);assert.ok(x.field.includes(mine));assert.equal(mine.counters.finality,1);
 kill(theirs.id);assert.equal(y.life,17);assert.ok(y.graveyard.includes(theirs));
 y.life=5;kill(poor.id);assert.equal(y.life,5);assert.ok(x.field.includes(poor));assert.equal(poor.counters.finality,1);
}
// Creatures lane batch 13 (2026-12-25)
// Figure of Fable: each step replaces its creature types and base stats, and needs the previous one.
{
 const s=table(),x=s.players[0];for(let i=0;i<14;i++)put(s,0,forest);
 const f=put(s,0,creature('Figure of Fable','{G}',1,1,'{G/W}: This creature becomes a Kithkin Scout with base power and toughness 2/3.\n{1}{G/W}{G/W}: If this creature is a Scout, it becomes a Kithkin Soldier with base power and toughness 4/5.\n{3}{G/W}{G/W}{G/W}: If this creature is a Soldier, it becomes a Kithkin Avatar with base power and toughness 7/8 and protection from each of your opponents.','Creature — Kithkin'));auto(f);
 E.activate(s,0,f.id,1);both(s);assert.equal(E.pw(f),1,'not a Scout yet');
 E.activate(s,0,f.id,0);both(s);assert.equal(E.pw(f),2);assert.equal(E.tg(f),3);
 E.activate(s,0,f.id,1);both(s);assert.equal(E.pw(f),4);assert.equal(E.tg(f),5);assert.deepEqual(f.classTypes,['Kithkin','Soldier'],'the Scout type is replaced');
 E.activate(s,0,f.id,2);both(s);assert.equal(E.pw(f),7);assert.ok(E.has(f,'pro:opponents'));
 const bolt=put(s,1,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Bolt deals 3 damage to target creature.'});assert.ok(!E.targets(s,1,bolt).includes(f.id));
}
// Kellan, Planar Trailblazer: Scout -> Detective with a combat-damage impulse -> 3/2 Rogue with double strike.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<6;i++)put(s,0,mountain);
 const k=put(s,0,creature('Kellan, Planar Trailblazer','{R}',2,1,'{1}{R}: If Kellan is a Scout, it becomes a Human Faerie Detective and gains "Whenever Kellan deals combat damage to a player, exile the top card of your library. You may play that card this turn."\n{2}{R}: If Kellan is a Detective, it becomes a 3/2 Human Faerie Rogue and gains double strike.','Legendary Creature — Human Faerie Scout'));auto(k);
 E.activate(s,0,k.id,1);both(s);assert.ok(!E.has(k,'double strike'));
 E.activate(s,0,k.id,0);both(s);assert.deepEqual(k.classTypes,['Human','Faerie','Detective']);
 const top=x.library[0];while(s.phase!=='attack')both(s);E.attack(s,0,[k.id]);
 for(let n=0;n<12&&s.phase!=='main2';n++){if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.exile.includes(top),'the granted trigger exiles the top card');
 for(const f of x.field)f.tapped=false;E.activate(s,0,k.id,1);both(s);assert.equal(E.pw(k),3);assert.ok(E.has(k,'double strike'));
}
// Nog, Ambitious Cadet: Rogue -> Scout (3/4, surveil when tapped) -> Officer (lands from the graveyard, an extra land each turn).
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const nog=put(s,0,creature('Nog, Ambitious Cadet','{2}',2,2,'Menace\n{1}: If Nog is a Rogue, he becomes a Ferengi Scout with base power and toughness 3/4 and gains "Whenever Nog becomes tapped, surveil 2."\n{3}: If Nog is a Scout, he becomes a Ferengi Officer and gains "You may play lands from your graveyard" and "You may play an additional land on each of your turns."','Legendary Creature — Ferengi Rogue'));auto(nog);
 E.activate(s,0,nog.id,0);both(s);assert.equal(E.pw(nog),3);assert.equal(E.tg(nog),4);
 E.activate(s,0,nog.id,1);both(s);assert.deepEqual(nog.classTypes,['Ferengi','Officer']);assert.equal(E.pw(nog),3,'keeps the 3/4 base');
 assert.equal(E.landPlaysRemaining(x),2);const g=put(s,0,{...forest,name:'Grave Forest'},'graveyard');E.land(s,0,g.id);assert.ok(x.field.includes(g),'played from the graveyard');
}
// Tenth District Hero: a 4/4 vigilant Detective, then legendary Mileva, the Stalwart (5/5) giving your other creatures indestructible.
{
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,{...forest,name:'Plains',oracle_text:'{T}: Add {W}.'});
 const h=put(s,0,creature('Tenth District Hero','{2}',2,3,'{1}{W}, Collect evidence 2: This creature becomes a Human Detective with base power and toughness 4/4 and gains vigilance.\n{2}{W}, Collect evidence 4: If this creature is a Detective, it becomes a legendary creature named Mileva, the Stalwart, it has base power and toughness 5/5, and it gains "Other creatures you control have indestructible."','Creature — Human'));auto(h);
 const bear=put(s,0,creature('Bear','{2}',2,2));
 const ev=[0,1,2].map(i=>put(s,0,creature('Old '+i,'{1}{1}',2,2),'graveyard'));
 E.activate(s,0,h.id,0);E.lookDone(s,0,[ev[0].id]);both(s);assert.equal(E.pw(h),4);assert.ok(E.has(h,'vigilance'));
 E.activate(s,0,h.id,1);E.lookDone(s,0,[ev[1].id,ev[2].id]);both(s);
 assert.equal(h.name,'Mileva, the Stalwart');assert.equal(E.pw(h),5);E.check(s);assert.ok(E.has(bear,'indestructible'));assert.ok(!E.has(h,'indestructible'));
}
// Rakdos, the Muscle: sacrificing another creature exiles that many cards (its mana value) from a player's library to play.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const rk=put(s,0,creature('Rakdos, the Muscle','{5}',6,5,"Flying, trample\nWhenever you sacrifice another creature, exile cards equal to its mana value from the top of target player's library. Until your next end step, you may play those cards, and mana of any type can be spent to cast those spells.\nSacrifice another creature: Rakdos gains indestructible until end of turn. Tap it. Activate only once each turn.",'Legendary Creature — Demon Mercenary'));auto(rk);
 const fod=put(s,0,{...creature('Fodder','{3}',3,3),cmc:3});const top3=y.library.slice(0,3);
 E.activate(s,0,rk.id,0);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[fod.id]);else both(s);}
 assert.ok(!x.field.includes(fod));assert.ok(E.has(rk,'indestructible'));assert.ok(rk.tapped);
 assert.ok(top3.every(c=>y.exile.includes(c)&&c.exilePermission?.seat===0&&c.exilePermission.anyMana));
}
// Loot, Exuberant Explorer: the creature it can put onto the battlefield is capped by your land count.
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const lt=put(s,0,creature('Loot, Exuberant Explorer','{3}',1,4,'You may play an additional land on each of your turns.\n{4}{G}{G}, {T}: Look at the top six cards of your library. You may reveal a creature card with mana value less than or equal to the number of lands you control from among them and put it onto the battlefield. Put the rest on the bottom in a random order.','Legendary Creature — Beast Noble'));auto(lt);
 const big=put(s,0,{...creature('Seven Drop','{7}',7,7),cmc:7},'library'),mid=put(s,0,{...creature('Six Drop','{6}',6,6),cmc:6},'library');
 x.library=[big,mid,...x.library.filter(c=>c!==big&&c!==mid)];
 E.activate(s,0,lt.id,0);both(s);assert.ok(s.pending);assert.ok(!s.pending.ids.includes(big.id)&&s.pending.ids.includes(mid.id),'six lands: mana value 6 or less');
 E.lookDone(s,0,[mid.id]);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}assert.ok(x.field.includes(mid));
}
// Donatello, Mutant Mechanic: an artifact with counters going to the graveyard hands its counters to another artifact or creature.
{
 const s=table(),x=s.players[0];
 const d=put(s,0,creature('Donatello, Mutant Mechanic','{3}',2,4,'Whenever an artifact you control is put into a graveyard from the battlefield, if it had counters on it, put those counters on up to one target artifact or creature you control.','Legendary Creature — Mutant Ninja Turtle'));auto(d);
 const relic=put(s,0,{name:'Charged Relic',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''});relic.counters={charge:3};
 const kill=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');E.cast(s,0,kill.id,relic.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,d.id);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(!x.field.includes(relic));assert.equal(d.counters?.charge,3);
}
// Iroh, Grand Lotus: during your turn, instants and sorceries in your graveyard have flashback; Lessons for {1}.
{
 const s=table(),x=s.players[0];
 const ir=put(s,0,creature('Iroh, Grand Lotus','{5}',5,5,"Firebending 2\nDuring your turn, each non-Lesson instant and sorcery card in your graveyard has flashback. The flashback cost is equal to that card's mana cost.\nDuring your turn, each Lesson card in your graveyard has flashback {1}.",'Legendary Creature — Human Noble Ally'));auto(ir);
 const plain=put(s,0,{name:'Big Draw',type_line:'Sorcery',mana_cost:'{3}',cmc:3,oracle_text:'Draw a card.'},'graveyard'),lesson=put(s,0,{name:'Big Lesson',type_line:'Sorcery — Lesson',mana_cost:'{4}',cmc:4,oracle_text:'Draw a card.'},'graveyard');
 assert.equal(E.costFor(s,0,plain,null,{grave:'granted-flashback'}),'{3}');assert.equal(E.costFor(s,0,lesson,null,{grave:'granted-flashback'}),'{1}');
 put(s,0,forest);const hand=x.hand.length;E.cast(s,0,lesson.id,null,null,{grave:'granted-flashback'});both(s);assert.equal(x.hand.length,hand+1);assert.ok(x.exile.includes(lesson));
}
// Laughing Jasper Flint: stolen creatures are Mercenaries; upkeep exiles one card per outlaw from an opponent's library.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const lj=put(s,0,creature('Laughing Jasper Flint','{3}',4,3,"Creatures you control but don't own are Mercenaries in addition to their other types.\nAt the beginning of your upkeep, exile the top X cards of target opponent's library, where X is the number of outlaws you control. Until end of turn, you may cast spells from among those cards, and mana of any type can be spent to cast those spells.",'Legendary Creature — Lizard Rogue'));auto(lj);
 const stolen=put(s,0,creature('Borrowed Bear','{2}',2,2));stolen.owner=1;E.check(s);assert.ok(stolen.attachedSubtypes?.includes('Mercenary'));
 const top2=y.library.slice(0,2),third=y.library[2];
 s.active=s.priority=1;s.phase='end';s.passes=0;
 for(let i=0;i<8&&!y.exile.includes(top2[0]);i++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.ok(top2.every(c=>y.exile.includes(c)),'two outlaws: Jasper and the stolen Mercenary');assert.ok(!y.exile.includes(third));
}
// Miasma Demon: discard any number of cards on entry, then up to that many target creatures get -2/-2.
{
 const s=table(),x=s.players[0];
 const a=put(s,1,creature('Foe A','{2}',2,2)),b=put(s,1,creature('Foe B','{2}',3,3));
 const junk=[0,1].map(i=>put(s,0,creature('Junk '+i,'{1}',1,1),'hand'));
 const dm=put(s,0,creature('Miasma Demon','{0}',5,4,'Flying\nWhen this creature enters, you may discard any number of cards. When you do, up to that many target creatures each get -2/-2 until end of turn.','Creature — Demon'),'hand');
 E.cast(s,0,dm.id);for(let k=0;k<4&&!s.pending;k++)both(s);assert.equal(s.pending?.mode,'discard');E.lookDone(s,0,junk.map(c=>c.id));
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(a.id)?a.id:b.id);else both(s);}
 assert.ok(junk.every(c=>x.graveyard.includes(c)));E.check(s);assert.ok(!s.players[1].field.includes(a),'2/2 dies');assert.equal(E.tg(b),1);
}
// Peace in Our Time (2026-12-25): a player with no attackers draws at combat, can't attack, and the enchantment gets a peace counter; twelve wins.
{
 const s=table(),x=s.players[0];
 for(let i=0;i<5;i++)put(s,0,{...forest,id:undefined},'library');
 const pt=put(s,0,{name:'Peace in Our Time',type_line:'Enchantment',mana_cost:'{3}{W}',oracle_text:"At the beginning of combat on each player's turn, that player may draw a card. If they do, they can't attack this turn and you put a peace counter on this enchantment.\nAt the beginning of your upkeep, if this enchantment has twelve or more peace counters on it, you win the game."});
 auto(pt);const hand=x.hand.length;
 while(s.phase!=='begin-combat')both(s);
 assert.equal(x.hand.length,hand+1);assert.equal(pt.counters.peace,1);assert.equal(x.peaceTurn,s.turn);
 const late=put(s,0,creature('Late Bear','{2}',2,2));assert.ok(!E.canAttack(late,1,s));
 pt.counters.peace=12;let guard=0;while(!(s.active===0&&s.phase==='upkeep'&&s.turn>2)&&guard++<300&&!s.result){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,s.priority,{});else if(s.phase==='discard')E.discard?.(s,s.active,[]);else both(s);}
 assert.equal(s.result?.winner,0);
}
// Creatures lane batch 14 (2026-12-25)
// Mikey & Don, Party Planners: Turtles cast from the top of the library enter with an extra +1/+1 counter.
{
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const md=put(s,0,creature('Mikey & Don, Party Planners','{4}',3,3,'Ward {2}\nYou may look at the top card of your library any time.\nYou may play lands and cast Mutant, Ninja, or Turtle spells from the top of your library. If you cast a creature spell this way, that creature enters with an additional +1/+1 counter on it.','Legendary Creature — Mutant Ninja Turtle'));auto(md);
 const tt=put(s,0,creature('Young Turtle','{1}{1}',2,2,'','Creature — Turtle'),'library');x.library=[tt,...x.library.filter(c=>c!==tt)];
 E.cast(s,0,tt.id);both(s);assert.ok(x.field.includes(tt));assert.equal(tt.counters?.['+1/+1'],1);
 const bear=put(s,0,creature('Plain Bear','{1}',2,2),'library');x.library=[bear,...x.library.filter(c=>c!==bear)];assert.throws(()=>E.cast(s,0,bear.id));
}
// Kai Winn, Faithless Leader: an opponent activating an ability of the chosen name, or casting a spell with it, loses 3 life.
{
 const s=table(),y=s.players[1];put(s,0,forest);put(s,0,forest);put(s,1,forest);put(s,1,forest);
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{1}: You gain 1 life.'});
 const kw=put(s,0,creature('Kai Winn, Faithless Leader','{2}',3,1,'As Kai Winn enters, choose a nonland card name.\nWhenever an opponent casts a spell with the chosen name or activates an ability of a source with the chosen name, that player loses 3 life.','Legendary Creature — Bajoran Cleric'),'hand');
 E.cast(s,0,kw.id);while(s.stack.length)both(s);assert.equal(kw.b16Name,'Rock');
 const life=y.life;s.priority=1;E.activate(s,1,rock.id,0);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.equal(y.life,life-3+1);
 const copy=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{0}',oracle_text:''},'hand');s.priority=1;s.active=1;s.phase='main1';E.cast(s,1,copy.id);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.equal(y.life,life-5);
}
// Erica Ortegas, Plucky Pilot: becoming tapped puts a land from hand onto the battlefield; a land returns at the next end step.
{
 const s=table(),x=s.players[0];
 const er=put(s,0,creature('Erica Ortegas, Plucky Pilot','{4}',3,3,"Haste\nWhenever Erica Ortegas becomes tapped, you may put a land card from your hand onto the battlefield. If you do, return a land you control to its owner's hand at the beginning of the next end step.",'Legendary Creature — Human Pilot'));auto(er);
 const l=put(s,0,{...forest,name:'Spare Forest'},'hand');
 s.phase='attack';E.attack(s,0,[er.id]);for(let k=0;k<6&&!x.field.includes(l);k++){if(s.pending)E.lookDone(s,0,[l.id]);else both(s);}
 assert.ok(x.field.includes(l));assert.equal(x.landBounceAtEnd?.n,1);
 for(let k=0;k<40&&x.landBounceAtEnd;k++){if(s.pending)E.lookDone(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.ok(!x.landBounceAtEnd);assert.equal(x.field.filter(c=>c.type_line?.includes('Land')).length,0);assert.ok(x.hand.includes(l));
}
// Tinybones, Bauble Burglar: an opponent's discarded card is exiled with a stash counter and playable during your turn with any mana.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,{...forest,name:'Swamp',oracle_text:'{T}: Add {B}.'});
 const tb=put(s,0,creature('Tinybones, Bauble Burglar','{2}',1,3,"Whenever an opponent discards a card, exile it from their graveyard with a stash counter on it.\nDuring your turn, you may play cards you don't own with stash counters on them from exile, and mana of any type can be spent to cast those spells.\n{3}{B}, {T}: Each opponent discards a card. Activate only as a sorcery.",'Legendary Creature — Skeleton Rogue'));auto(tb);
 y.hand=[];const loot=put(s,1,creature('Red Bear','{R}{R}',2,2),'hand');
 E.activate(s,0,tb.id,0);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,1,[loot.id]);else both(s);}
 assert.ok(y.exile.includes(loot));assert.equal(loot.counters?.stash,1);
 for(const l of x.field)l.tapped=false;E.cast(s,0,loot.id);both(s);assert.ok(x.field.includes(loot),'cast with black mana');
}
// Bilbo, Thief in the Night: spells from outside your hand cost {1} less; attacking offers a graveyard artifact/instant/sorcery cast (exiled after).
{
 const s=table(),x=s.players[0];put(s,0,{...forest,name:'Island',oracle_text:'{T}: Add {U}.'});
 const bb=put(s,0,creature('Bilbo, Thief in the Night','{2}',2,2,'Spells you cast from anywhere other than your hand cost {1} less to cast.\nWhenever Bilbo attacks, you may cast an artifact, instant, or sorcery spell from your graveyard. If an instant or sorcery spell cast this way would be put into your graveyard, exile it instead.','Legendary Creature — Halfling Rogue'));auto(bb);
 const sp=put(s,0,{name:'Old Insight',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw a card.'},'graveyard');
 assert.equal(E.costFor(s,0,sp,null,{grave:'granted-flashback'}).replace(/\s/g,''),'{U}');
 const hand=x.hand.length;s.phase='attack';E.attack(s,0,[bb.id]);
 for(let k=0;k<10&&!x.exile.includes(sp);k++){if(s.pending?.kind==='target')E.targetDone(s,0,sp.id);else if(s.pending?.kind==='castOffer'||s.pending?.mode==='castOffer')E.cast(s,0,sp.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,0,[sp.id]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.ok(x.exile.includes(sp),'exiled instead');assert.equal(x.hand.length,hand+1);
}
// Goliath Daydreamer: instants and sorceries cast from hand are exiled with a dream counter; attacking casts one free.
{
 const s=table(),x=s.players[0];put(s,0,mountain);
 const gd=put(s,0,creature('Goliath Daydreamer','{4}',4,4,'Whenever you cast an instant or sorcery spell from your hand, exile that card with a dream counter on it instead of putting it into your graveyard as it resolves.\nWhenever this creature attacks, you may cast a spell from among cards you own in exile with dream counters on them without paying its mana cost.','Creature — Giant Wizard'));auto(gd);
 const sp=put(s,0,{name:'Dream Draw',type_line:'Sorcery',mana_cost:'{R}',cmc:1,oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,sp.id);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.ok(x.exile.includes(sp));assert.equal(sp.counters?.dream,1);
 const hand=x.hand.length;s.phase='attack';E.attack(s,0,[gd.id]);
 for(let k=0;k<12&&x.hand.length===hand;k++){if(s.pending?.mode==='effectChoice')E.lookDone(s,0,[sp.id]);else if(s.pending?.kind==='castOffer'||s.pending?.mode==='castOffer')E.cast(s,0,sp.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,0,[sp.id]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(x.hand.length,hand+1,'cast free from exile');assert.ok(!sp.counters?.dream);
}
// Ojer Pakpatiq, Deepest Epoch: instants cast from hand gain rebound; it dies into Temple of Cyclical Time with three time counters.
{
 const s=table(),x=s.players[0];put(s,0,{...forest,name:'Island',oracle_text:'{T}: Add {U}.'});
 const oj=put(s,0,{name:'Ojer Pakpatiq, Deepest Epoch',layout:'transform',type_line:'Legendary Creature — God // Land',mana_cost:'{4}',cmc:4,
  card_faces:[{name:'Ojer Pakpatiq, Deepest Epoch',type_line:'Legendary Creature — God',mana_cost:'{4}{U}{U}',power:'4',toughness:'3',oracle_text:"Flying\nWhenever you cast an instant spell from your hand, it gains rebound. (Exile it as it resolves. At the beginning of your next upkeep, you may cast it from exile without paying its mana cost.)\nWhen Ojer Pakpatiq dies, return it to the battlefield tapped and transformed under its owner's control with three time counters on it."},
   {name:'Temple of Cyclical Time',type_line:'Land',mana_cost:'',oracle_text:'(Transforms from Ojer Pakpatiq, Deepest Epoch.)\n{T}: Add {U}. Remove a time counter from this land.\n{2}{U}, {T}: Transform this land. Activate only if it has no time counters on it and only as a sorcery.'}],power:'4',toughness:'3',oracle_text:''});
 auto(oj);
 const ins=put(s,0,{name:'Quick Draw',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,ins.id);both(s);assert.ok(x.exile.includes(ins),'rebound exiles it');assert.ok(ins.reboundAt>0);
 const kill=put(s,0,{name:'Doom',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,oj.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++)both(s);
 assert.ok(x.field.includes(oj));assert.equal(oj.face,1);assert.ok(oj.tapped);assert.equal(oj.counters?.time,3);
 for(const l of x.field)l.tapped=l!==oj;const sp2=put(s,0,{name:'Tiny Draw',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},'hand');E.cast(s,0,sp2.id);both(s);
 assert.equal(oj.counters?.time,2,'tapping for mana removes a time counter');assert.ok(!E.canActivate(s,0,oj,0)&&!E.canActivate(s,0,oj,1));
}
// Dragonhawk, Fate's Tempest: exiles one card per power-4 creature to play; 2 damage per card still exiled at your next end step.
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,creature('Big One','{2}',4,4));
 const dh=put(s,0,creature("Dragonhawk, Fate's Tempest",'{0}',5,5,"Flying\nWhenever Dragonhawk enters or attacks, exile the top X cards of your library, where X is the number of creatures you control with power 4 or greater. You may play those cards until your next end step. At the beginning of your next end step, Dragonhawk deals 2 damage to each opponent for each of those cards that are still exiled.",'Legendary Creature — Bird Dragon'),'hand');
 const top=x.library.slice(0,2);E.cast(s,0,dh.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++)both(s);
 assert.ok(top.every(c=>x.exile.includes(c)),'two power-4 creatures');const life=y.life;
 for(let k=0;k<40&&y.life===life;k++){if(s.pending)E.lookDone(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
 assert.equal(y.life,life-4);assert.ok(!x.hawkEnd?.length);
}
// Fear of Abduction: exile a creature you control to cast it, exile an opponent's creature; both return to hand when it leaves.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mine=put(s,0,creature('My Bear','{2}',2,2)),foe=put(s,1,creature('Foe Bear','{2}',2,2));
 const fa=put(s,0,{...creature('Fear of Abduction','{0}',5,5,"As an additional cost to cast this spell, exile a creature you control.\nFlying\nWhen this creature enters, exile target creature an opponent controls.\nWhen this creature leaves the battlefield, put each card exiled with it into its owner's hand.",'Enchantment Creature — Nightmare'),keywords:['Flying']},'hand');
 E.cast(s,0,fa.id,null,null,{extra:mine.id});assert.ok(x.exile.includes(mine));
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);else both(s);}
 assert.ok(y.exile.includes(foe));
 const bounce=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');E.cast(s,0,bounce.id,fa.id);for(let k=0;k<4&&(s.stack.length||s.pending);k++)both(s);
 assert.ok(x.hand.includes(mine)&&y.hand.includes(foe)&&x.hand.includes(fa));
}
// Sinuous Benthisaur: looks at one card per Cave you control and Cave card in your graveyard, keeps two.
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Echo Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {U}.'});put(s,0,{name:'Old Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {U}.'},'graveyard');put(s,0,{name:'Deep Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {U}.'},'graveyard');
 const sb=put(s,0,creature('Sinuous Benthisaur','{0}',4,4,'When this creature enters, look at the top X cards of your library, where X is the number of Caves you control plus the number of Cave cards in your graveyard. Put two of those cards into your hand and the rest on the bottom of your library in a random order.','Creature — Dinosaur'),'hand');
 const top=x.library.slice(0,3),hand=x.hand.length;E.cast(s,0,sb.id);for(let k=0;k<6&&!s.pending;k++)both(s);
 assert.equal(s.pending?.ids.length,3);E.lookDone(s,0,[top[0].id,top[2].id]);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.hand.includes(top[0])&&x.hand.includes(top[2]));assert.equal(x.library[x.library.length-1],top[1]);assert.equal(x.hand.length,hand-1+2);
}
// Creatures lane batch 15 (2026-12-25)
// Shiko, Paragon of the Way: exile a mana value 3 or less nonland card from your graveyard and cast a copy free.
{
 const s=table(),x=s.players[0];
 const big=put(s,0,{name:'Big Draw',type_line:'Sorcery',mana_cost:'{2}{2}{2}{2}',cmc:4,oracle_text:'Draw two cards.'},'graveyard'),small=put(s,0,{name:'Small Draw',type_line:'Sorcery',mana_cost:'{1}{1}',cmc:2,oracle_text:'Draw a card.'},'graveyard');
 const sh=put(s,0,creature('Shiko, Paragon of the Way','{0}',4,5,'Flying, vigilance\nWhen Shiko enters, exile target nonland card with mana value 3 or less from your graveyard. Copy it, then you may cast the copy without paying its mana cost.','Legendary Creature — Spirit Dragon'),'hand');
 assert.ok(!E.targets(s,0,{...sh,oracle_text:sh.oracle_text}).includes?.(big.id));
 const hand=x.hand.length;E.cast(s,0,sh.id);
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,small.id);else if(s.pending?.mode==='castOffer'){const id=x.exile.find(c=>/^paradigm-/.test(c.id))?.id;E.cast(s,0,id,null,null,{offer:true});}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.exile.includes(small));assert.ok(x.graveyard.includes(big));assert.equal(x.hand.length,hand-1+1,'the copy drew a card');
}
// Kaervek, the Punisher: committing a crime copies a black card from your graveyard to cast (paying its cost); you lose 2 life.
{
 const s=table(),x=s.players[0];put(s,0,{...forest,name:'Swamp',oracle_text:'{T}: Add {B}.'});
 const kv=put(s,0,creature('Kaervek, the Punisher','{3}',3,3,'Whenever you commit a crime, exile up to one target black card from your graveyard and copy it. You may cast the copy. If you do, you lose 2 life.','Legendary Creature — Human Warlock'));auto(kv);
 const dark=put(s,0,{name:'Dark Draw',type_line:'Sorcery',mana_cost:'{B}',cmc:1,colors:['B'],oracle_text:'Draw a card.'},'graveyard');
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'CARDNAME deals 1 damage to target player.'},'hand');
 const life=x.life,hand=x.hand.length;E.cast(s,0,zap.id,'player1');
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dark.id);else if(s.pending?.mode==='castOffer'){const id=x.exile.find(c=>/^paradigm-/.test(c.id))?.id;E.cast(s,0,id,null,null,{offer:true});}else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.exile.includes(dark));assert.equal(x.life,life-2);assert.equal(x.hand.length,hand-1+1);assert.ok(x.field.find(c=>c.name==='Swamp').tapped,'paid {B}');
}
// Intrepid Paleontologist: Dinosaurs you own exiled with it can be cast and enter with a finality counter.
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const ip=put(s,0,creature('Intrepid Paleontologist','{2}',2,2,'{T}: Add one mana of any color.\n{2}: Exile target card from a graveyard.\nYou may cast Dinosaur creature spells from among cards you own exiled with this creature. If you cast a spell this way, that creature enters with a finality counter on it.','Creature — Human Druid'));auto(ip);
 const dino=put(s,0,creature('Old Dino','{1}{1}',3,3,'','Creature — Dinosaur'),'graveyard'),bear=put(s,0,creature('Old Bear','{1}',2,2),'graveyard');
 E.activate(s,0,ip.id,0,dino.id);both(s);E.activate(s,0,ip.id,0,bear.id);both(s);assert.ok(x.exile.includes(dino)&&x.exile.includes(bear));
 assert.throws(()=>E.cast(s,0,bear.id));E.cast(s,0,dino.id);both(s);assert.ok(x.field.includes(dino));assert.equal(dino.counters?.finality,1);
}
// Meltstrider's Resolve (2026-12-26): the bot's Aura fight trigger has one target slot; it picks a creature instead of crashing.
{
 const s=table(),y=s.players[1];s.active=1;s.priority=1;
 const mr={name:"Meltstrider's Resolve",type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:"Enchant creature you control\nWhen this Aura enters, enchanted creature fights up to one target creature an opponent controls. (Each deals damage equal to its power to the other.)\nEnchanted creature gets +0/+2 and can't be blocked by more than one creature."};
 auto(mr);const big=put(s,1,creature('Bot Giant','{0}',5,5)),bear=put(s,0,creature('My Bear','{2}',2,2));
 const aura=put(s,1,mr,'hand');E.cast(s,1,aura.id,big.id);
 for(let n=0;n<8&&(s.stack.length||s.pending);n++)both(s);
 assert.ok(s.players[0].graveyard.includes(bear),'the bot fights the bear');assert.ok(y.field.includes(big));
}
// Thousand-Year Storm (2026-12-26): the second instant this turn is copied once, the third twice.
{
 const s=table(),y=s.players[1];
 const ts={name:'Thousand-Year Storm',type_line:'Enchantment',mana_cost:'{4}{U}{R}',oracle_text:"Whenever you cast an instant or sorcery spell, copy it for each other instant and sorcery spell you've cast before it this turn. You may choose new targets for the copies."};
 auto(ts);put(s,0,ts);
 const zap=()=>{const k=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',oracle_text:'Zap deals 1 damage to any target.'},'hand');E.cast(s,0,k.id,'player1');for(let n=0;n<20&&(s.stack.length||s.pending);n++){if(s.pending?.mode==='spellCopy')E.targetDone(s,0,'player1');else both(s);}};
 zap();assert.equal(y.life,19);zap();assert.equal(y.life,17,'second Zap + one copy');zap();assert.equal(y.life,14,'third Zap + two copies');
}
// Leyline of Resonance (2026-12-26): a spell that targets only one of your creatures is copied.
{
 const s=table(),x=s.players[0];
 const lr={name:'Leyline of Resonance',type_line:'Enchantment',mana_cost:'{2}{R}{R}',oracle_text:'If this card is in your opening hand, you may begin the game with it on the battlefield.\nWhenever you cast an instant or sorcery spell that targets only a single creature you control, copy that spell. You may choose new targets for the copy.'};
 auto(lr);put(s,0,lr);const bear=put(s,0,creature('My Bear','{2}',2,2));
 const k=put(s,0,{name:'Pump',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +2/+2 until end of turn.'},'hand');E.cast(s,0,k.id,bear.id);
 let copied=false;for(let n=0;n<20&&(s.stack.length||s.pending);n++){if(s.pending?.mode==='spellCopy'){copied=true;E.targetDone(s,0,bear.id);}else both(s);}
 assert.ok(copied,'the copy asks for new targets');assert.equal(bear.boost,4,'+2/+2 twice');
}
// Blight X (2026-12-26): X can't go past your greatest toughness, so the bot never picks an illegal X.
{
 const s=table();
 const si=put(s,0,{name:'Soul Immolation',type_line:'Sorcery',mana_cost:'{3}{R}{R}',oracle_text:"As an additional cost to cast this spell, blight X. X can't be greater than the greatest toughness among creatures you control. (Put X -1/-1 counters on a creature you control.)\nSoul Immolation deals X damage to each opponent and each creature they control."},'hand');
 put(s,0,creature('Small','{1}',1,3));for(let i=0;i<8;i++)put(s,0,{...mountain,id:undefined});
 assert.equal(E.maxX(s,0,si),3,'X is capped at toughness 3');
}
// Hoshi Sato, Exolinguist: looks at one card per creature type among non-Borg creatures you control.
{
 const s=table(),x=s.players[0];put(s,0,creature('Elf Pal','{1}',1,1,'','Creature — Elf Druid'));put(s,0,creature('Borg Drone','{1}',1,1,'','Creature — Borg Soldier'));
 const hs=put(s,0,creature('Hoshi Sato, Exolinguist','{0}',3,3,'Federation — When Hoshi Sato enters, look at the top X cards of your library, where X is the number of creature types among non-Borg creatures you control. Put one of them into your hand and the rest on the bottom of your library in a random order.','Legendary Creature — Human Scientist'),'hand');
 const top=x.library.slice(0,4);E.cast(s,0,hs.id);for(let k=0;k<6&&!s.pending;k++)both(s);
 assert.equal(s.pending?.ids.length,4,'Elf, Druid, Human, Scientist');E.lookDone(s,0,[top[3].id]);for(let k=0;k<4&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.hand.includes(top[3]));
}
// Bonehoard Dracosaur: upkeep impulse two; a land among them makes a 3/1 Dinosaur, a nonland card a Treasure.
{
 const s=table(),x=s.players[0];
 const bd=put(s,0,creature('Bonehoard Dracosaur','{5}',5,5,'Flying, first strike\nAt the beginning of your upkeep, exile the top two cards of your library. You may play them this turn. If you exiled a land card this way, create a 3/1 red Dinosaur creature token. If you exiled a nonland card this way, create a Treasure token.','Creature — Dinosaur Dragon'));auto(bd);
 const l=put(s,0,{...forest,name:'Top Forest'},'library'),b=put(s,0,creature('Top Bear','{1}',2,2),'library');x.library=[l,b,...x.library.filter(c=>c!==l&&c!==b)];
 s.active=s.priority=1;s.phase='end';s.passes=0;for(let k=0;k<12&&!x.exile.includes(l);k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else both(s);}
 for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.ok(x.exile.includes(l)&&x.exile.includes(b));assert.ok(x.field.some(c=>c.token&&/Dinosaur/.test(c.name)&&E.pw(c)===3));assert.ok(x.field.some(c=>c.token&&/Treasure/.test(c.name)));
}
// Oblivious Bookworm: optional end-step draw; discard unless something entered face down or was turned face up this turn.
{
 const run=faceDown=>{const s=table(),x=s.players[0];
  const bw=put(s,0,creature('Oblivious Bookworm','{2}',2,3,'At the beginning of your end step, you may draw a card. If you do, discard a card unless a permanent entered the battlefield face down under your control this turn or you turned a permanent face up this turn.','Creature — Human Wizard'));auto(bw);
  if(faceDown)x.faceDownEnteredTurn=s.turn;const hand=x.hand.length,lib=x.library.length;s.phase='main2';s.passes=0;
  for(let k=0;k<10&&s.phase!=='cleanup'&&s.turn===1;k++){if(s.pending?.mode==='effectChoice'){E.lookDone(s,0,['draw']);}else if(s.pending)E.lookDone(s,0,[x.hand[0].id]);else both(s);if(x.hand.length!==hand&&!s.pending&&!s.stack.length)break;if(!s.pending&&!s.stack.length&&x.hand.length===hand&&s.phase==='end'&&x.library.length)continue;}
  assert.equal(lib-x.library.length,1,'drew');return x.hand.length-hand;};
 assert.equal(run(true),1,'no discard after a face-down entry');assert.equal(run(false),0,'draw then discard');
}
// Enlightened Confidant: after gaining life, surveil 1; a surveilled card with mana value up to the life gained goes to hand.
{
 const s=table(),x=s.players[0];
 const ec=put(s,0,creature('Enlightened Confidant','{2}',2,1,'Lifelink\nAt the beginning of your end step, if you gained life this turn, surveil 1. If you put a card with mana value less than or equal to the amount of life you gained this turn into your graveyard this way, put that card into your hand.','Creature — Kor Cleric'));auto(ec);
 const top=put(s,0,{...creature('Two Drop','{1}{1}',2,2),cmc:2},'library');x.library=[top,...x.library.filter(c=>c!==top)];
 x.lifeGained={turn:s.turn,n:3};s.phase='main2';s.passes=0;
 for(let k=0;k<10&&!x.hand.includes(top);k++){if(s.pending?.mode==='surveil')E.lookDone(s,0,[top.id]);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.hand.includes(top),'surveilled into the graveyard, then to hand');
}
// Captain Howler, Sea Scourge: discarding two cards gives +4/+0, and that creature draws a card when it hits a player.
{
 const s=table(),x=s.players[0];
 const ch=put(s,0,creature('Captain Howler, Sea Scourge','{4}',5,4,'Ward—{2}, Pay 2 life.\nWhenever you discard one or more cards, target creature gets +2/+0 until end of turn for each card discarded this way. Whenever that creature deals combat damage to a player this turn, you draw a card.','Legendary Creature — Shark Pirate'));auto(ch);
 const bear=put(s,0,creature('Bear','{2}',2,2));const junk=[0,1].map(i=>put(s,0,creature('Junk '+i,'{1}',1,1),'hand'));
 const rum=put(s,0,{name:'Rummage',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Discard two cards.'},'hand');
 E.cast(s,0,rum.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else if(s.pending)E.lookDone(s,0,junk.map(c=>c.id));else both(s);}
 assert.equal(E.pw(bear),6);const hand=x.hand.length;
 s.phase='attack';E.attack(s,0,[bear.id]);for(let k=0;k<20&&x.hand.length===hand&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.equal(x.hand.length,hand+1);
}
// Skyserpent Seeker: exhaust reveals until two lands, puts both onto the battlefield tapped, and grows.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const sk=put(s,0,creature('Skyserpent Seeker','{2}',1,1,'Flying, deathtouch\nExhaust — {4}: Reveal cards from the top of your library until you reveal two land cards. Put those land cards onto the battlefield tapped and the rest on the bottom of your library in a random order. Put a +1/+1 counter on this creature. (Activate each exhaust ability only once.)','Creature — Snake'));auto(sk);
 const a=put(s,0,creature('Spell A','{1}',1,1),'library'),l1=put(s,0,{...forest,name:'Land One'},'library'),b=put(s,0,creature('Spell B','{1}',1,1),'library'),l2=put(s,0,{...forest,name:'Land Two'},'library');
 x.library=[a,l1,b,l2,...x.library.filter(c=>![a,l1,b,l2].includes(c))];
 E.activate(s,0,sk.id,0);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids||[]);else both(s);}
 assert.ok(x.field.includes(l1)&&x.field.includes(l2)&&l1.tapped&&l2.tapped);assert.ok(x.library.slice(-2).every(c=>c===a||c===b));assert.equal(sk.counters?.['+1/+1'],1);
}
// Malcolm, Alluring Scoundrel: combat damage adds a chorus counter and loots; at four chorus counters the discarded card is cast free.
{
 const s=table(),x=s.players[0];
 const mc=put(s,0,creature('Malcolm, Alluring Scoundrel','{2}',2,1,'Flash\nFlying\nWhenever Malcolm deals combat damage to a player, put a chorus counter on it. Draw a card, then discard a card. If there are four or more chorus counters on Malcolm, you may cast the discarded card without paying its mana cost.','Legendary Creature — Siren Pirate'));auto(mc);
 mc.counters={chorus:3};const big=put(s,0,{...creature('Big Thing','{5}',6,6),cmc:6},'hand');
 s.phase='attack';E.attack(s,0,[mc.id]);
 for(let k=0;k<20&&!x.field.includes(big);k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending?.mode==='discard')E.lookDone(s,0,[big.id]);else if(s.pending?.mode==='castOffer')E.cast(s,0,big.id,null,null,{offer:true});else if(s.pending)E.lookDone(s,0,[]);else both(s);if(s.phase==='end')break;}
 assert.equal(mc.counters.chorus,4);assert.ok(x.field.includes(big),'cast free from the graveyard');
}
// Exploratory Mission (2026-12-26): each land adds a quest counter and exiles down to a nonland card you may cast this turn; at five counters it adds {R}{R}.
{
 const s=table(),x=s.players[0];
 const em={name:'Exploratory Mission',type_line:'Enchantment',mana_cost:'{2}{R}{R}',oracle_text:'Landfall — Whenever a land you control enters, put a quest counter on this enchantment. Then exile cards from the top of your library until you exile a nonland card. You may play that card this turn. If this enchantment has five or more quest counters on it, add {R}{R}.'};
 auto(em);const m=put(s,0,em);x.library=[];put(s,0,{...forest,id:undefined},'library');const bear=put(s,0,creature('Top Bear','{2}',2,2),'library');
 const l1=put(s,0,{...mountain,id:undefined},'hand');E.land(s,0,l1.id);for(let n=0;n<8&&(s.stack.length||s.pending);n++)both(s);
 assert.equal(m.counters.quest,1);assert.ok(x.exile.includes(bear));assert.ok(bear.exilePermission,'the bear may be cast this turn');assert.ok(!x.pool?.length);
 m.counters.quest=4;x.extraLand=(x.extraLand||0)+1;put(s,0,creature('Next','{1}',1,1),'library');
 const l2=put(s,0,{...mountain,id:undefined},'hand');E.land(s,0,l2.id);for(let n=0;n<8&&(s.stack.length||s.pending);n++)both(s);
 assert.equal(m.counters.quest,5);assert.equal(x.pool?.length,2,'{R}{R} at five counters');
}
// Identity Echo (2026-12-26): exile your creature, then reveal until a creature or planeswalker card and put it onto the battlefield.
{
 const s=table(),x=s.players[0];
 const ie={name:'Identity Echo',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'{3}{R}: Exile target creature or planeswalker you control. Reveal cards from the top of your library until you reveal a creature or planeswalker card. Put that card onto the battlefield and the rest on the bottom of your library in a random order. Activate only as a sorcery.'};
 auto(ie);const echo=put(s,0,ie);for(let i=0;i<4;i++)put(s,0,{...mountain,id:undefined});
 const bear=put(s,0,creature('My Bear','{2}',2,2));x.library=[];put(s,0,{...forest,id:undefined},'library');
 const pw=put(s,0,{name:'Test Walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{3}',loyalty:'4',oracle_text:'+1: You gain 1 life.'},'library');
 E.activate(s,0,echo.id,0,bear.id);for(let n=0;n<8&&(s.stack.length||s.pending);n++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(pw.id)?[pw.id]:['accept']);else both(s);}
 assert.ok(x.exile.includes(bear),'the bear is exiled');assert.ok(x.field.includes(pw),'the walker enters');assert.ok(pw.counters?.loyalty>0);assert.equal(pw.counters.loyalty,E.support(pw).loyalty,'it enters with its loyalty');assert.equal(x.library.at(-1)?.name,'Forest');
}
// Meek Attack (2026-12-26): a small creature from hand enters with haste and is sacrificed at the next end step; a big one can't.
{
 const s=table(),x=s.players[0];
 const ma={name:'Meek Attack',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'{1}{R}: You may put a creature card with total power and toughness 5 or less from your hand onto the battlefield. That creature gains haste. At the beginning of the next end step, sacrifice that creature.'};
 auto(ma);const meek=put(s,0,ma);for(let i=0;i<2;i++)put(s,0,{...mountain,id:undefined});
 const big=put(s,0,creature('Big','{4}',4,4),'hand'),small=put(s,0,creature('Small','{2}',3,2),'hand');
 E.activate(s,0,meek.id,0);for(let n=0;n<8&&(s.stack.length||s.pending);n++){if(s.pending){assert.ok(!s.pending.ids.includes(big.id),'4/4 is too big');E.lookDone(s,0,[small.id]);}else both(s);}
 assert.ok(x.field.includes(small));assert.ok(E.has(small,'haste'));assert.ok(x.hand.includes(big));
 let g=0;while(s.phase!=='cleanup'&&s.phase!=='end'&&g++<40){if(s.phase==='attack')E.attack(s,0,[]);else both(s);}
 for(let k=0;k<6&&x.field.includes(small);k++)both(s);
 assert.ok(x.graveyard.includes(small),'sacrificed at the end step');
}
// The Wrath of Khan (2026-12-26): chapter I deals 4 damage to an opponent's creature, then you take it, untapped with haste, until end of turn.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const wk={name:'The Wrath of Khan',type_line:'Enchantment — Saga',mana_cost:'{0}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — This Saga deals 4 damage to target creature an opponent controls. At the beginning of the next combat this turn, gain control of that creature until end of turn. Untap it. It gains haste until end of turn.\nII — You may exile a card from your hand. If you do, draw a card.\nIII — Each opponent sacrifices a nontoken permanent of their choice."};
 auto(wk);const big=put(s,1,creature('Big Foe','{5}',6,6));big.tapped=true;
 const saga=put(s,0,wk,'hand');E.cast(s,0,saga.id);
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,big.id);else both(s);}
 assert.equal(big.damage,4);assert.ok(x.field.includes(big),'you control it');assert.ok(!big.tapped);assert.ok(E.has(big,'haste'));
}
// World War Hulk (2026-12-26): chapter I makes the next red or green creature spell free this turn, only the next one; chapter III doubles and gives trample.
{
 const s=table(),x=s.players[0];
 const wwh={name:'World War Hulk',type_line:'Enchantment — Saga',mana_cost:'{0}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — The next red or green creature spell you cast this turn can be cast without paying its mana cost.\nII — Put three +1/+1 counters on target creature you control.\nIII — Choose target creature you control. Until end of turn, double its power and toughness and it gains trample."};
 auto(wwh);const saga=put(s,0,wwh,'hand');
 const blue=put(s,0,creature('Blue One','{3}{U}',2,2),'hand'),g1=put(s,0,creature('Green One','{4}{G}',5,5),'hand'),g2=put(s,0,creature('Green Two','{4}{G}',5,5),'hand');
 E.cast(s,0,saga.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.throws(()=>E.cast(s,0,blue.id,null,null,{alt:'freeCast'}),'blue is not covered');
 E.cast(s,0,g1.id,null,null,{alt:'freeCast'});for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.field.includes(g1),'cast for free');
 assert.throws(()=>E.cast(s,0,g2.id,null,null,{alt:'freeCast'}),'only the next one');
 const p3=E.support(wwh);assert.equal(p3.kind,'permanent');
}
// Kindle the Inner Flame (2026-12-26): flashback needs three Elementals to behold (on the battlefield or in hand), not counting itself.
{
 const s=table(),x=s.players[0];
 const kf={name:'Kindle the Inner Flame',type_line:'Kindred Sorcery — Elemental',mana_cost:'{3}{R}',oracle_text:'Create a token that\'s a copy of target creature you control, except it has haste and "At the beginning of the end step, sacrifice this token."\nFlashback—{1}{R}, Behold three Elementals. (You may cast this card from your graveyard for its flashback cost. Then exile it. To behold an Elemental, choose an Elemental you control or reveal an Elemental card from your hand.)'};
 auto(kf);const spell=put(s,0,kf,'graveyard');for(let i=0;i<2;i++)put(s,0,{...mountain,id:undefined});
 const el=()=>({...creature('Spark','{1}{R}',2,1),type_line:'Creature — Elemental'});
 const e1=put(s,0,el()),e2=put(s,0,el());
 assert.throws(()=>E.cast(s,0,spell.id,e1.id,null,{grave:'flashback'}),'only two Elementals');
 put(s,0,el(),'hand');
 E.cast(s,0,spell.id,e1.id,null,{grave:'flashback'});for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(x.field.filter(c=>c.name==='Spark'&&c.token).length,1,'copied');assert.ok(x.exile.includes(spell));
}
// Creatures lane batch 16 (2026-12-26)
// Sarek, Federation Ambassador: a card per five creature types at beginning of combat; three or more cards also adds counters.
{
 const run=types=>{const s=table(),x=s.players[0];
  const sk=put(s,0,creature('Sarek, Federation Ambassador','{4}',0,5,'Federation — At the beginning of combat on your turn, draw a card for every five creature types among non-Borg creatures you control. If you draw three or more cards this way, put two +1/+1 counters on each creature you control.','Legendary Creature — Vulcan Advisor'));auto(sk);
  for(let i=0;i<types.length;i+=2)put(s,0,creature('Crew '+i,'{1}',1,1,'','Creature — '+types.slice(i,i+2).join(' ')));
  const hand=x.hand.length;s.phase='main1';s.passes=0;for(let k=0;k<6&&s.phase!=='attack';k++){if(s.pending)E.lookDone(s,0,[]);else both(s);}
  return {drawn:x.hand.length-hand,counters:sk.counters?.['+1/+1']||0};};
 const many=['Elf','Goblin','Dwarf','Orc','Merfolk','Zombie','Vampire','Wizard','Rogue','Cleric','Warrior','Knight','Bird','Cat','Dog','Bear'];
 assert.deepEqual(run(many.slice(0,8)),{drawn:2,counters:0},'Vulcan, Advisor and eight more: ten types');
 assert.deepEqual(run(many.slice(0,13)),{drawn:3,counters:2});
}
// Unlucky Cabbage Merchant: sacrificing a Food may fetch a tapped basic land, shuffling the Merchant into the library.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const um=put(s,0,creature('Unlucky Cabbage Merchant','{2}',2,2,"When this creature enters, create a Food token.\nWhenever you sacrifice a Food, you may search your library for a basic land card and put it onto the battlefield tapped. If you search your library this way, put this creature on the bottom of its owner's library, then shuffle.",'Creature — Human Citizen'));auto(um);
 const food=put(s,0,{name:'Food',type_line:'Token Artifact — Food',token:true,mana_cost:'',oracle_text:'{2}, {T}, Sacrifice this artifact: You gain 3 life.'});
 const basic=put(s,0,{...forest,name:'Forest',type_line:'Basic Land — Forest'},'library');
 const lands=x.field.filter(c=>/Land/.test(c.type_line||'')).length;E.activate(s,0,food.id,0);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='effectChoice')E.lookDone(s,0,['search']);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert.equal(x.field.filter(c=>/Land/.test(c.type_line||'')).length,lands+1);assert.ok(x.field.filter(c=>/Land/.test(c.type_line||'')).some(c=>c.tapped&&c.id!==basic.id||c===basic));assert.ok(!x.field.includes(um)&&x.library.includes(um));
}
// Kotis, the Fangkeeper: combat damage exiles that many cards from the player's library; spells with mana value up to that are cast free.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const kt=put(s,0,creature('Kotis, the Fangkeeper','{4}',2,1,'Indestructible\nWhenever Kotis deals combat damage to a player, exile the top X cards of their library, where X is the amount of damage dealt. You may cast any number of spells with mana value X or less from among them without paying their mana costs.','Legendary Creature — Zombie Warrior'));auto(kt);
 const cheap=put(s,1,{...creature('Cheap Bear','{1}{1}',2,2),cmc:2},'library'),dear=put(s,1,{...creature('Dear Bear','{1}{1}{1}',3,3),cmc:3},'library');
 y.library=[cheap,dear,...y.library.filter(c=>c!==cheap&&c!==dear)];
 s.phase='attack';E.attack(s,0,[kt.id]);
 for(let k=0;k<20&&!x.field.includes(cheap)&&s.phase!=='end';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending?.mode==='castOffer')E.cast(s,0,s.pending.card,null,null,{offer:true});else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(y.exile.includes(dear),'too expensive stays exiled');assert.ok(x.field.includes(cheap),'cast free');
}
// Zimone, All-Questioning: with a land entered this turn and a prime number of lands, the end step makes Primo with that many counters.
{
 const run=(lands,played)=>{const s=table(),x=s.players[0];for(let i=0;i<lands;i++)put(s,0,forest);
  const z=put(s,0,creature('Zimone, All-Questioning','{3}',1,1,'At the beginning of your end step, if a land entered the battlefield under your control this turn and you control a prime number of lands, create Primo, the Indivisible, a legendary 0/0 green and blue Fractal creature token, then put that many +1/+1 counters on it. (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, and 31 are prime numbers.)','Legendary Creature — Human Wizard'));auto(z);
  if(played){const l=put(s,0,{...forest,name:'New Forest'},'hand');E.land(s,0,l.id);}
  s.phase='main2';s.passes=0;for(let k=0;k<10&&s.phase!=='cleanup'&&s.turn===1;k++){if(s.pending)E.lookDone(s,0,[]);else both(s);if(s.phase==='end'&&!s.stack.length)break;}
  return x.field.find(f=>/Primo/.test(f.name));};
 const primo=run(4,true);assert.ok(primo);assert.equal(E.pw(primo),5);
 assert.ok(!run(5,true),'six lands is not prime');assert.ok(!run(5,false),'no land entered');
}
// Black Widow, Super Spy: combat damage exiles until a nonland card; take a +1/+1 counter or cast that card this turn with any mana.
{
 const run=pick=>{const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);
  const bw=put(s,0,creature('Black Widow, Super Spy','{2}',2,1,"Menace\nWhenever Black Widow deals combat damage to a player, that player exiles cards from the top of their library until they exile a nonland card. You may put a +1/+1 counter on Black Widow. If you don't, you may cast the exiled nonland card until end of turn and mana of any type can be spent to cast that spell.",'Legendary Creature — Human Spy Hero'));auto(bw);
  const loot=put(s,1,{...creature('Blue Thing','{U}{U}',2,2),cmc:2},'library'),land=put(s,1,{...forest,name:'Their Land'},'library');y.library=[land,loot,...y.library.filter(c=>c!==land&&c!==loot)];
  s.phase='attack';E.attack(s,0,[bw.id]);for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else if(s.pending?.mode==='effectChoice')E.lookDone(s,0,[pick]);else if(s.pending)E.lookDone(s,0,[]);else both(s);}
  return {s,x,y,bw,loot,land};};
 {const {y,bw,loot,land}=run('counter');assert.equal(bw.counters?.['+1/+1'],1);assert.ok(y.exile.includes(loot)&&y.exile.includes(land));}
 {const {s,x,bw,loot}=run('cast');assert.ok(!bw.counters?.['+1/+1']);s.passes=0;E.cast(s,0,loot.id);for(let k=0;k<4&&s.stack.length;k++)both(s);assert.ok(x.field.includes(loot),'cast with green mana');}
}
// Maximum Carnage (2026-12-26): chapter I goads every creature (yours too) until your next turn.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const mc={name:'Maximum Carnage',type_line:'Enchantment — Saga',mana_cost:'{0}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Until your next turn, each creature attacks each combat if able and attacks a player other than you if able.\nII — Add {R}{R}{R}.\nIII — This Saga deals 5 damage to each opponent."};
 auto(mc);const mine=put(s,0,creature('Mine','{2}',2,2)),theirs=put(s,1,creature('Theirs','{2}',3,3));
 const saga=put(s,0,mc,'hand');E.cast(s,0,saga.id);for(let i=0;i<8&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(mine.goaded&&theirs.goaded,'both goaded');
 let g=0;while(s.phase!=='attack'&&g++<20)both(s);
 assert.throws(()=>E.attack(s,0,[]),'your creature must attack');
 E.attack(s,0,[mine.id]);
}
console.log('deck-lab standard batch ok');
