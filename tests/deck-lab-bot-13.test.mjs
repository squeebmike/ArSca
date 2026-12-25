import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 13: lane cards (lands, Auras, Equipment, Vehicles, artifacts).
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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};
const plains=land('Plains','Plains');

// Valgavoth's Lair: an Enchantment Land that enters tapped, makes the chosen color and has hexproof.
{
 const lair={name:"Valgavoth's Lair",type_line:'Enchantment Land',mana_cost:'',oracle_text:"Hexproof\nThis land enters tapped. As it enters, choose a color.\n{T}: Add one mana of the chosen color."};
 auto(lair);const p=E.support(lair);assert.equal(p.kind,'land');assert(p.tapped);assert(p.kw.includes('hexproof'));
 const s=table(),x=s.players[0];const c=put(s,0,lair,'hand');E.land(s,0,c.id);while(s.stack.length)both(s);
 assert(x.field.includes(c));assert(c.tapped);
}

// Phoenix Fleet Airship: an artifact creature once you control eight permanents with its name.
{
 const ship={name:'Phoenix Fleet Airship',type_line:'Artifact — Vehicle',mana_cost:'{2}{B}{B}',power:'4',toughness:'4',oracle_text:'Flying\nAt the beginning of your end step, if you sacrificed a permanent this turn, create a token that\'s a copy of this Vehicle.\nAs long as you control eight or more permanents named Phoenix Fleet Airship, this Vehicle is an artifact creature.\nCrew 1'};
 auto(ship);const s=table();const ships=[];for(let i=0;i<7;i++)ships.push(put(s,0,ship));
 toUpkeep(s,0);assert(!E.isCreature(ships[0]),'seven ships stay Vehicles');
 ships.push(put(s,0,ship));toUpkeep(s,0);
 assert(E.isCreature(ships[0]),'eight ships are artifact creatures');
}

// Eagle's Rescue returns from the graveyard attached to a small creature you control.
{
 const s=table(),x=s.players[0];for(let i=0;i<2;i++){put(s,0,plains);put(s,0,island);}
 const er=put(s,0,aura("Eagle's Rescue","Enchanted creature gets +2/+2 and has flying.\n{2}{W/U}{W/U}: Return this card from your graveyard to the battlefield attached to target creature you control with power 1 or less. Activate only as a sorcery.",'{2}{W/U}{W/U}'),'graveyard');
 auto(er);const big=put(s,0,creature('Big','{3}',3,3)),small=put(s,0,creature('Small','{1}',1,1));
 const i=ab(er,/graveyard/);assert(i>=0);
 assert.throws(()=>E.activate(s,0,er.id,i,big.id));
 E.activate(s,0,er.id,i,small.id);while(s.stack.length)both(s);
 assert(x.field.includes(er),'back on the battlefield');assert.equal(er.attachedTo,small.id);assert.equal(E.pw(small),3);
}

// Eclipsed Realms: chooses one of its listed types; its colored mana pays only for that type.
{
 const realms={name:'Eclipsed Realms',type_line:'Land',mana_cost:'',oracle_text:'As this land enters, choose Elemental, Elf, Faerie, Giant, Goblin, Kithkin, Merfolk, or Treefolk.\n{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a spell of the chosen type or activate an ability of a source of the chosen type.'};
 auto(realms);const s=table(),x=s.players[0];
 put(s,0,creature('Goblin Guide','{R}',2,2,'','Creature — Goblin Scout'));put(s,0,creature('Elf Kid','{G}',1,1,'','Creature — Elf'),'library');
 const r=put(s,0,realms,'hand');E.land(s,0,r.id);while(s.stack.length)both(s);
 assert.equal(r.chosenType,'Goblin');
 const gob=put(s,0,creature('Goblin Two','{R}',1,1,'','Creature — Goblin'),'hand'),elf=put(s,0,creature('Elf Two','{G}',1,1,'','Creature — Elf'),'hand');
 E.check(s);assert.ok(E.payment(x,'{R}{for:'+gob.id+'}'),'pays red for a Goblin');
 assert.equal(E.payment(x,'{G}{for:'+elf.id+'}'),null,'not green for an Elf');
 assert.ok(E.payment(x,'{1}{for:'+elf.id+'}'),'colorless still pays');
}

// The Masamune: first strike and must be blocked while attacking; death triggers of the equipped creature trigger twice.
{
 const masa={name:'The Masamune',type_line:'Legendary Artifact — Equipment',mana_cost:'{3}',oracle_text:'As long as equipped creature is attacking, it has first strike and must be blocked if able.\nEquipped creature has "If a creature dying causes a triggered ability of this creature or an emblem you own to trigger, that ability triggers an additional time."\nEquip {2}'};
 auto(masa);
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,forest);
 const ghoul=put(s,0,creature('Gravewatcher','{2}',2,2,'Whenever another creature dies, you gain 1 life.'));
 put(s,0,masa,'field',{attachedTo:ghoul.id});
 const victim=put(s,1,creature('Victim','{1}',1,1));
 const kill=put(s,0,{name:'Snuff',type_line:'Sorcery',mana_cost:'{1}',oracle_text:'Destroy target creature.'},'hand');
 const life=x.life;E.cast(s,0,kill.id,victim.id);while(s.stack.length)both(s);
 assert(!s.players[1].field.includes(victim));assert.equal(x.life,life+2,'the death trigger fires twice');
 assert(!E.has(ghoul,'first strike'),'no first strike at rest');
 while(s.phase!=='attack')both(s);E.attack(s,0,[ghoul.id]);
 assert(E.has(ghoul,'first strike'),'first strike while attacking');
}

// Redshift, Rocketeer Chief: X mana for abilities only; exhaust puts permanent cards from hand onto the battlefield.
{
 const red=creature('Redshift, Rocketeer Chief','{R}{G}',3,3,"Vigilance\n{T}: Add X mana of any one color, where X is Redshift's power. Spend this mana only to activate abilities.\nExhaust — {10}{R}{G}: Put any number of permanent cards from your hand onto the battlefield. (Activate each exhaust ability only once.)",'Legendary Creature — Goblin Pilot');
 auto(red);const s=table(),x=s.players[0];const r=put(s,0,red);
 const i=ab(r,/Add X mana/);assert(i>=0);E.activate(s,0,r.id,i);while(s.stack.length)both(s);if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);
 assert.equal((x.pool||[]).length,3,'three mana');assert(x.pool.every(u=>u.restriction==='abilities'),'for abilities only');
 const t=table(),y=t.players[0];for(let k=0;k<12;k++)put(t,0,k%2?mountain:forest);const r2=put(t,0,red);
 const bear=put(t,0,creature('Bear','{1}{G}',2,2),'hand'),bolt=put(t,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',oracle_text:'Zap deals 1 damage to any target.'},'hand');
 E.activate(t,0,r2.id,ab(r2,/Exhaust/));while(t.stack.length)both(t);
 assert.equal(t.pending?.mode,'handland');assert(t.pending.ids.includes(bear.id));assert(!t.pending.ids.includes(bolt.id),'instants stay');
 E.lookDone(t,0,[bear.id]);assert(y.field.includes(bear));
}

// Super-Soldier Serum: +2/+2, first strike, vigilance, a Soldier; attacking pulls your Equipment onto the creature.
{
 const serum=aura('Super-Soldier Serum','Enchanted creature gets +2/+2, has first strike and vigilance, and is a legendary Soldier in addition to its other types.\nWhenever enchanted creature attacks or blocks, attach any number of target Equipment you control to it.','{1}{W}');
 auto(serum);const s=table(),x=s.players[0];
 const cap=put(s,0,creature('Steve','{1}',1,1,'','Creature — Human'));put(s,0,serum,'field',{attachedTo:cap.id});
 const sword=put(s,0,gear('Sword','Equipped creature gets +1/+0.')),other=put(s,0,creature('Other','{1}',1,1));const axe=put(s,0,gear('Axe','Equipped creature gets +0/+1.'),'field',{attachedTo:other.id});
 E.check(s);assert.equal(E.pw(cap),3);assert(E.has(cap,'first strike'));assert(E.has(cap,'vigilance'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[cap.id]);for(let k=0;k<5&&s.stack.length;k++)both(s);
 assert.equal(sword.attachedTo,cap.id);assert.equal(axe.attachedTo,cap.id);
}

// Lost Jitte: a charge counter per combat damage event; each mode is its own ability that removes one.
{
 const jitte={name:'Lost Jitte',type_line:'Legendary Artifact — Equipment',mana_cost:'{1}',oracle_text:'Whenever equipped creature deals combat damage, put a charge counter on Lost Jitte.\nRemove a charge counter from Lost Jitte: Choose one —\n• Untap target land.\n• Target creature can\'t block this turn.\n• Put a +1/+1 counter on equipped creature.\nEquip {1}'};
 auto(jitte);const s=table(),x=s.players[0];
 const sam=put(s,0,creature('Samurai','{1}',2,2));const j=put(s,0,jitte,'field',{attachedTo:sam.id});
 fight(s,[sam.id]);while(s.stack.length)both(s);
 assert.equal(s.players[1].life,18);assert.equal(j.counters?.charge,1,'one charge counter');
 const i=ab(j,/\+1\/\+1 counter on equipped/);assert(i>=0);E.activate(s,0,j.id,i);while(s.stack.length)both(s);
 assert.equal(j.counters.charge,0);assert.equal(sam.counters['+1/+1'],1);
 assert.throws(()=>E.activate(s,0,j.id,i));
}

// Three Bowls of Porridge: each mode is its own ability, usable once.
{
 const bowls={name:'Three Bowls of Porridge',type_line:'Artifact — Food',mana_cost:'{2}',oracle_text:"{2}, {T}: Choose one that hasn't been chosen —\n• This artifact deals 2 damage to target creature.\n• Tap target creature.\n• Sacrifice this artifact. You gain 3 life."};
 auto(bowls);const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const b=put(s,0,bowls),foe=put(s,1,creature('Foe','{2}',3,3));
 const dmg=ab(b,/2 damage/),tap=ab(b,/Tap target/),eat=ab(b,/gain 3 life/);assert(dmg>=0&&tap>=0&&eat>=0);
 E.activate(s,0,b.id,dmg,foe.id);while(s.stack.length)both(s);assert.equal(foe.damage,2);
 b.tapped=false;assert.throws(()=>E.activate(s,0,b.id,dmg,foe.id),'the damage mode is used up');
 E.activate(s,0,b.id,tap,foe.id);while(s.stack.length)both(s);assert(foe.tapped);
}

// Roar of the Fifth People, chapter II: the Saga gives your creatures "{T}: Add {R}, {G}, or {W}."
{
 const roar={name:'Roar of the Fifth People',type_line:'Enchantment — Saga',mana_cost:'',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI — Create two 3/3 green Dinosaur creature tokens.\nII — This Saga gains "Creatures you control have \'{T}: Add {R}, {G}, or {W}.\'"\nIII — Search your library for a Dinosaur card, reveal it, put it into your hand, then shuffle.\nIV — Dinosaurs you control gain double strike and trample until end of turn.'};
 auto(roar);const s=table(),x=s.players[0];
 const dude=put(s,0,creature('Dude','{1}',1,1));put(s,0,roar,'field',{counters:{lore:1}});
 E.check(s);assert(!E.manaColors(dude).length,'no mana yet');
 toUpkeep(s,0);while(s.phase!=='main1')both(s);while(s.stack.length)both(s);
 E.check(s);assert.deepEqual(E.manaColors(dude).slice().sort(),['G','R','W']);
}

// Heartwood Crafter: its {C} can't pay for spells cast from your hand.
{
 const hc=creature('Heartwood Crafter','{G}',1,1,"{T}: Add {C}. This mana can't be spent to cast spells from your hand.",'Creature — Elf Artificer');
 auto(hc);const s=table(),x=s.players[0];put(s,0,hc);
 const bear=put(s,0,creature('Bear','{1}',2,2),'hand'),rock=put(s,0,creature('Rock','{1}',2,2),'graveyard');
 E.check(s);assert.equal(E.payment(x,'{1}{for:'+bear.id+'}'),null,'not for a spell from hand');
 assert.ok(E.payment(x,'{1}{for:'+rock.id+'}'),'a spell from the graveyard is fine');
 assert.ok(E.payment(x,'{1}{abil:Artifact}'),'abilities are fine');
}

// The Emperor of Palamecia: mana for noncreature spells only; a big noncreature spell grows it, and three counters transform it.
{
 const emp={name:'The Emperor of Palamecia // The Lord Master of Hell',layout:'transform',type_line:'Legendary Creature — Human Noble Wizard // Legendary Creature — Demon Noble Wizard',mana_cost:'{U}{R}',power:'2',toughness:'2',card_faces:[
  {name:'The Emperor of Palamecia',type_line:'Legendary Creature — Human Noble Wizard',mana_cost:'{U}{R}',power:'2',toughness:'2',oracle_text:'{T}: Add {U} or {R}. Spend this mana only to cast a noncreature spell.\nWhenever you cast a noncreature spell, if at least four mana was spent to cast it, put a +1/+1 counter on The Emperor of Palamecia. Then if it has three or more +1/+1 counters on it, transform it.'},
  {name:'The Lord Master of Hell',type_line:'Legendary Creature — Demon Noble Wizard',mana_cost:'',power:'3',toughness:'3',oracle_text:'Starfall — Whenever The Lord Master of Hell attacks, it deals X damage to each opponent, where X is the number of noncreature, nonland cards in your graveyard.'}]};
 auto(emp);const s=table(),x=s.players[0];const e=put(s,0,emp,'field',{counters:{'+1/+1':2}});for(let i=0;i<3;i++)put(s,0,island);
 const bear=put(s,0,creature('Bear','{1}',2,2),'hand'),wave=put(s,0,{name:'Wave',type_line:'Sorcery',mana_cost:'{3}{U}',cmc:4,oracle_text:'Draw a card.'},'hand');
 E.check(s);assert.equal(E.payment(x,'{R}{for:'+bear.id+'}'),null,'not for a creature');
 assert.ok(E.payment(x,'{R}{for:'+wave.id+'}'),'pays for a sorcery');
 E.cast(s,0,wave.id);while(s.stack.length)both(s);
 assert.equal(e.counters['+1/+1'],3);assert.equal(e.face,1,'transformed');
}
console.log("deck-lab bot 13 ok");
