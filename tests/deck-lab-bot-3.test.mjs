import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bots: Standard card text, worker 3.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island'),swamp=land('Swamp','Swamp'),plains=land('Plains','Plains');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const settle=s=>{for(let i=0;i<20&&s.stack.length&&!s.pending;i++)both(s);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const elf=(n='Elf',p=2,t=2)=>creature(n,'{1}{G}',p,t);
const toEnd=s=>{s.phase='main2';both(s);settle(s);};
const toUpkeep=s=>{s.active=s.priority=1;s.phase='end';both(s);if(!s.pending)both(s);settle(s);};
const toBeginCombat=s=>{both(s);settle(s);};

// Rent Is Due: tap two untapped creatures and/or Treasures to draw; otherwise sacrifice it.
{
 const rent={name:'Rent Is Due',type_line:'Enchantment',mana_cost:'{W}',oracle_text:'At the beginning of your end step, you may tap two untapped creatures and/or Treasures you control. If you do, draw a card. Otherwise, sacrifice CARDNAME.'};
 auto(rent);
 const s=table(),x=s.players[0],r=put(s,0,rent),a=put(s,0,elf('A')),b=put(s,0,elf('B'));
 toEnd(s);assert.equal(s.pending?.mode,'offer');assert.equal(s.pending.n,2);
 assert.throws(()=>E.lookDone(s,0,[a.id]),/exactly 2/);
 const hand=x.hand.length;E.lookDone(s,0,[a.id,b.id]);settle(s);
 assert.ok(a.tapped&&b.tapped);assert.equal(x.hand.length,hand+1);assert.ok(x.field.includes(r));
 const t=table(),y=t.players[0],r2=put(t,0,rent);put(t,0,elf('Lonely'));
 toEnd(t);settle(t);assert.ok(!y.field.includes(r2),'one creature is not enough: Rent Is Due is sacrificed');
}

// Caparocti Sunborn: the attack trigger taps two artifacts and/or creatures, then discovers 3.
{
 const cap=creature('Caparocti Sunborn','{2}{R}{W}',4,4,'Whenever CARDNAME attacks, you may tap two untapped artifacts and/or creatures you control. If you do, discover 3.','Legendary Creature — Human Soldier');
 auto(cap);
 const offer=E.support(cap).attacks?.[0]||E.support(cap).attacksT?.effects[0];
 assert.equal(offer.t,'offer');assert.equal(offer.n,2);assert.equal(offer.reward.effects[0].kind,'discover');
}

// Mistbreath Elder: return another creature (required) for a counter; otherwise it may return itself.
{
 const elder=creature('Mistbreath Elder','{G}',2,2,"At the beginning of your upkeep, return another creature you control to its owner's hand. If you do, put a +1/+1 counter on CARDNAME. Otherwise, you may return CARDNAME to its owner's hand.",'Creature — Frog Warrior');
 auto(elder);
 const s=table(),x=s.players[0],me=put(s,0,elder),pal=put(s,0,elf('Pal'));
 toUpkeep(s);assert.equal(s.pending?.mode,'offer');
 assert.throws(()=>E.lookDone(s,0,[]),/Choose a card/);
 E.lookDone(s,0,[pal.id]);settle(s);
 assert.ok(x.hand.some(c=>c.id===pal.id));assert.equal(me.counters['+1/+1'],1);
 const t=table(),y=t.players[0],alone=put(t,0,elder);
 toUpkeep(t);assert.equal(t.pending?.mode,'payOffer');E.lookDone(t,0,['pay']);settle(t);
 assert.ok(y.hand.some(c=>c.id===alone.id),'alone, the Elder may return itself');
}

// Heroic Feast: gaining 2 life puts a counter on each of the two biggest creatures.
{
 const feast={name:'Heroic Feast',type_line:'Enchantment',mana_cost:'{2}{G}',oracle_text:'Whenever you gain life, choose up to that many target creatures you control. Put a +1/+1 counter on each of them.'};
 auto(feast);
 const s=table(),big=put(s,0,elf('Big',4,4)),mid=put(s,0,elf('Mid',3,3)),small=put(s,0,elf('Small',1,1));put(s,0,feast);
 const cup=put(s,0,{name:'Healing Cup',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: You gain 2 life.'});
 E.activate(s,0,cup.id,ab(cup,/gain 2 life/));settle(s);
 assert.equal(s.players[0].life,22);
 assert.equal(big.counters?.['+1/+1'],1);assert.equal(mid.counters?.['+1/+1'],1);assert.ok(!small.counters?.['+1/+1']);
}

// Sylvia Tilly: pay {1} and exile a graveyard card; when you do, a +1/+1 counter on target creature.
{
 const sylvia=creature('Sylvia Tilly, Joy of Discovery','{2}{G}',2,3,'At the beginning of combat on your turn, you may pay {1} and exile a card from your graveyard. When you do, put a +1/+1 counter on target creature.','Legendary Creature — Human Scientist Artificer');
 auto(sylvia);
 const s=table(),x=s.players[0],me=put(s,0,sylvia),f=put(s,0,forest),dead=put(s,0,elf('Old'),'graveyard');
 toBeginCombat(s);assert.equal(s.pending?.mode,'offer');
 E.lookDone(s,0,[dead.id]);settle(s);
 assert.ok(f.tapped,'the {1} is paid');assert.ok(x.exile.some(c=>c.id===dead.id));
 if(s.pending?.kind==='target')E.targetDone(s,0,me.id);settle(s);
 assert.equal(me.counters?.['+1/+1'],1);
 const t=table();put(t,0,sylvia);put(t,0,elf('Old'),'graveyard');
 toBeginCombat(t);assert.notEqual(t.pending?.mode,'offer','no mana: no offer');
}

// Koya, Death from Above: pay {3}{B} at the next end step to keep the creature exiled.
{
 const koya=creature('Koya, Death from Above','{2}{W}',2,2,"Flying\nWhen CARDNAME enters, exile up to one other target creature. At the beginning of the next end step, you may pay {3}{B}. If you don't, return that card to the battlefield under its owner's control.",'Legendary Creature — Mutant Ninja Bird');
 auto(koya);
 for(const pay of [true,false]){
  const s=table(),x=s.players[0],y=s.players[1];
  for(const l of [plains,plains,plains,swamp,swamp,swamp,swamp])put(s,0,l);
  const foe=put(s,1,elf('Foe')),k=put(s,0,koya,'hand');
  E.cast(s,0,k.id);settle(s);
  if(s.pending?.kind==='target')E.targetDone(s,0,foe.id);settle(s);
  assert.ok(y.exile.some(c=>c.id===foe.id),'the creature is exiled');
  toEnd(s);assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,pay?['pay']:[]);settle(s);
  assert.equal(y.field.some(c=>c.id===foe.id),!pay,pay?'paid: it stays exiled':'not paid: it returns');
 }
}

// Roll-Roll-Roll-Roll: each chapter flickers up to one creature or land until the next end step.
{
 const saga={name:'Roll-Roll-Roll-Roll',type_line:'Enchantment — Saga',mana_cost:'{2}{U}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI, II, III, IV — Exile up to one target creature or land you control. If you do, return it to the battlefield under its owner's control at the beginning of the next end step."};
 auto(saga);
}

// Rakdos, Patron of Chaos: the opponent may sacrifice two nonland, nontoken permanents, or you draw two.
{
 const rakdos=creature('Rakdos, Patron of Chaos','{4}{B}{R}',6,6,"Flying, trample\nAt the beginning of your end step, target opponent may sacrifice two nonland, nontoken permanents of their choice. If they don't, you draw two cards.",'Legendary Creature — Demon');
 auto(rakdos);
 // The bot as the opponent keeps its permanents; you draw two.
 const s=table(),x=s.players[0];put(s,0,rakdos);put(s,1,elf('Bot A'));put(s,1,elf('Bot B'));
 const hand=x.hand.length;toEnd(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');settle(s);
 assert.equal(x.hand.length,hand+2);assert.equal(s.players[1].field.length,2);
 // You as the opponent choose exactly two (tokens and lands don't count).
 const t=table(),y=t.players[0],a=put(t,0,elf('Mine A')),b=put(t,0,elf('Mine B'));put(t,0,{...elf('Token'),token:true});put(t,0,forest);
 put(t,1,rakdos);const botHand=t.players[1].hand.length;
 t.active=t.priority=1;toEnd(t);
 assert.equal(t.pending?.mode,'offer');assert.equal(t.pending.controller,0);assert.equal(t.pending.ids.length,2);
 E.lookDone(t,0,[a.id,b.id]);settle(t);
 assert.ok(y.graveyard.some(c=>c.id===a.id)&&y.graveyard.some(c=>c.id===b.id));assert.equal(t.players[1].hand.length,botHand);
}

// Tell Me What You See: the targeted opponent lets you draw, or loses 4 life while you surveil 1.
{
 const tell={name:'Tell Me What You See',type_line:'Enchantment',mana_cost:'{1}{B}',oracle_text:"When CARDNAME enters, target opponent may have you draw a card. If they don't, they lose 4 life and you surveil 1.\nWhenever you face a dilemma, you may return CARDNAME to its owner's hand."};
 auto(tell);
 for(const life of [20,8]){
  const s=table(),x=s.players[0];put(s,0,swamp);put(s,0,swamp);s.players[1].life=life;
  const c=put(s,0,tell,'hand');E.cast(s,0,c.id);settle(s);
  if(s.pending?.kind==='target')E.targetDone(s,0,'player1');settle(s);
  if(life===20){assert.equal(s.players[1].life,16,'a healthy bot takes the 4 life');assert.equal(s.pending?.kind,'look');}
  else{assert.equal(s.players[1].life,8);assert.equal(x.hand.length,1,'a low bot lets you draw');}
 }
}

// Tell Me What You See cast by the bot: you choose the branch.
{
 const tell={name:'Tell Me What You See',type_line:'Enchantment',mana_cost:'{1}{B}',oracle_text:"When CARDNAME enters, target opponent may have you draw a card. If they don't, they lose 4 life and you surveil 1."};
 const s=table();put(s,1,swamp);put(s,1,swamp);s.active=s.priority=1;const c=put(s,1,tell,'hand');E.cast(s,1,c.id);settle(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.equal(s.pending.controller,0);assert.deepEqual(s.pending.ids,['yes','no']);
 E.lookDone(s,0,['no']);settle(s);assert.equal(s.players[0].life,16);
}

// Uncover the Moon-Letters: may draw X (mana spent on a noncreature spell), then discard two.
{
 const moon={name:'Uncover the Moon-Letters',type_line:'Enchantment',mana_cost:'{3}{U}',oracle_text:'Whenever you cast a noncreature spell, you may draw X cards, where X is the amount of mana spent to cast that spell. If you do, discard two cards.'};
 auto(moon);
 const s=table(),x=s.players[0];put(s,0,moon);for(let i=0;i<3;i++)put(s,0,forest);
 const spell=put(s,0,{name:'Tonic',type_line:'Sorcery',mana_cost:'{2}{G}',cmc:3,oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,spell.id);settle(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);
 assert.equal(x.hand.length,3,'drew three');
 if(s.pending)E.lookDone(s,0,x.hand.slice(0,2).map(c=>c.id));settle(s);
 assert.equal(x.hand.length,1);
}

// Hydaelyn (Venat's back face): "Until your next turn, it gains indestructible. If that creature is legendary, draw a card."
{
 const hyd=creature('Hydaelyn, the Mothercrystal','',4,4,'Indestructible\nBlessing of Light — At the beginning of combat on your turn, put a +1/+1 counter on another target creature you control. Until your next turn, it gains indestructible. If that creature is legendary, draw a card.','Legendary Creature — God');
 auto(hyd);
 const s=table(),x=s.players[0];put(s,0,hyd);const hero=put(s,0,creature('Hero','{1}{W}',2,2,'','Legendary Creature — Human'));
 toBeginCombat(s);if(s.pending?.kind==='target')E.targetDone(s,0,hero.id);settle(s);
 assert.equal(hero.counters?.['+1/+1'],1);assert.ok(E.has(hero,'indestructible'));assert.equal(x.hand.length,1);
}

// Xu-Ifit: the returned creature is a Skeleton with no abilities (its enter trigger doesn't happen).
{
 const xu=creature('Xu-Ifit, Osteoharmonist','{1}{B}{B}',2,3,"{T}: Return target creature card from your graveyard to the battlefield. It's a Skeleton in addition to its other types and has no abilities. Activate only as a sorcery.",'Legendary Creature — Human Wizard');
 auto(xu);
 const s=table(),x=s.players[0],me=put(s,0,xu),dead=put(s,0,creature('Scholar','{2}{U}',3,3,'Flying\nWhen CARDNAME enters, draw a card.'),'graveyard');
 E.activate(s,0,me.id,ab(me,/Skeleton/),dead.id);settle(s);
 assert.ok(x.field.some(c=>c.id===dead.id));assert.equal(x.hand.length,0,'no enter trigger');
 const back=x.field.find(c=>c.id===dead.id);assert.ok(!E.has(back,'flying'));
}

console.log('deck-lab bot 3 ok');
