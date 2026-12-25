import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 2: Standard cards taught to the engine.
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
const run=(s,pick=()=>null)=>{for(let k=0;k<60&&(s.stack.length||s.pending);k++){if(s.pending){const c=pick(s.pending);if(s.pending.kind==='target')E.targetDone(s,s.pending.controller??0,c??s.pending.ids[0]);else E.lookDone(s,s.pending.controller??0,c??[s.pending.ids[0]]);}else both(s);}};

// Helga, Skittish Seer: draw, gain 1 life and a counter; her mana only pays for big creature spells.
{
 const helga={name:'Helga, Skittish Seer',type_line:'Legendary Creature — Frog Druid',mana_cost:'{G}{W}{U}',power:'1',toughness:'3',cmc:3,
  oracle_text:"Whenever you cast a creature spell with mana value 4 or greater, you draw a card, gain 1 life, and put a +1/+1 counter on CARDNAME.\n{T}: Add X mana of any one color, where X is CARDNAME's power. Spend this mana only to cast creature spells with mana value 4 or greater or creature spells with {X} in their mana costs."};
 auto(helga);
 const s=table(),x=s.players[0];const h=put(s,0,helga);for(let i=0;i<4;i++)put(s,0,forest);
 const big=put(s,0,{...creature('Big','{3}{G}',4,4),cmc:4},'hand');const hand=x.hand.length,life=x.life;
 E.cast(s,0,big.id);run(s);
 assert.equal(x.life,life+1);assert.equal(x.hand.length,hand);assert.equal(h.counters?.['+1/+1'],1);
 const sup=E.support(h);assert(sup.abilities.some(a=>a.effects?.[0]?.restriction==='bigcreature:4'));
}
// Dragonfire Blade: hexproof from monocolored; equip costs {1} less per color of the target.
{
 const blade={name:'Dragonfire Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +2/+2 and has hexproof from monocolored.\nEquip {4}. This ability costs {1} less to activate for each color of the creature it targets.'};
 auto(blade);assert(E.support(blade).bonus.kw.includes('hexproof:mono'));
 const s=table(),x=s.players[0];const bear=put(s,0,creature('Bear','{G}{W}',2,2,'','Creature — Bear'),'field',{colors:['G','W']});
 const b=put(s,0,blade);put(s,0,forest);put(s,0,forest);
 E.activate(s,0,b.id,0,bear.id);run(s);assert.equal(b.attachedTo,bear.id,'two lands pay {4} minus two colors');
 E.check(s);const bolt=put(s,1,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 3 damage to any target.'},'hand',{colors:['R']});
 assert(!E.targets(s,1,bolt).includes(bear.id),'a monocolored spell cannot target it');
 const gold=put(s,1,{name:'Gold Bolt',type_line:'Instant',mana_cost:'{R}{G}',oracle_text:'CARDNAME deals 3 damage to any target.'},'hand',{colors:['R','G']});
 assert(E.targets(s,1,gold).includes(bear.id),'a multicolored spell can');
}
// Tea, Earl Grey, Hot / Phoenix Down: a modal activated ability is one ability per mode.
{
 const tea={name:'Tea, Earl Grey, Hot',type_line:'Artifact — Food',mana_cost:'{2}',oracle_text:'When this artifact enters, draw a card.\n{2}, {T}, Sacrifice this artifact: Choose one —\n• This artifact deals 2 damage to target opponent.\n• You gain 3 life.'};
 auto(tea);const s=table(),x=s.players[0],y=s.players[1];const t=put(s,0,tea);put(s,0,forest);put(s,0,forest);
 const i=ab(t,/deals 2 damage/),j=ab(t,/gain 3 life/);assert(i>=0&&j>=0&&i!==j);
 E.activate(s,0,t.id,i,'player1');run(s);assert.equal(y.life,18);assert(x.graveyard.some(c=>c.name===tea.name));
 const down={name:'Phoenix Down',type_line:'Artifact',mana_cost:'{W}',oracle_text:'{1}{W}, {T}, Exile this artifact: Choose one —\n• Return target creature card with mana value 4 or less from your graveyard to the battlefield tapped.\n• Exile target Skeleton, Spirit, or Zombie.'};
 auto(down);const u=table(),z=u.players[0];const d=put(u,0,down);put(u,0,land('Plains','Plains'));put(u,0,land('Plains','Plains'));
 const dead=put(u,0,{...creature('Dead','{2}{W}',2,2),cmc:3},'graveyard');
 E.activate(u,0,d.id,ab(d,/Return target creature/),dead.id);run(u);assert(z.field.includes(dead)&&dead.tapped);assert(z.exile.some(c=>c.name==='Phoenix Down'));
 const fungus={...creature('Insidious Fungus','{G}',1,2,'{2}, Sacrifice this creature: Choose one —\n• Destroy target artifact.\n• Destroy target enchantment.\n• Draw a card. Then you may put a land card from your hand onto the battlefield tapped.','Creature — Fungus')};
 auto(fungus);assert.equal(E.support(fungus).abilities.length,3);
}
// Kraven the Hunter: only the opponent's biggest creature dying draws and grows him.
{
 const kraven={...creature('Kraven the Hunter','{1}{B}{G}',4,3,'Trample\nWhenever a creature an opponent controls with the greatest power among creatures that player controls dies, draw a card and put a +1/+1 counter on CARDNAME.','Legendary Creature — Human Warrior Villain')};
 auto(kraven);const s=table(),x=s.players[0];const k=put(s,0,kraven);
 const small=put(s,1,creature('Small','{G}',1,1));const big=put(s,1,creature('Big','{3}',3,3));
 const kill=(id)=>{const sp=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,sp.id,id);run(s);};
 kill(small.id);assert.equal(k.counters?.['+1/+1']||0,0,'the smaller creature does not count');
 const hand=x.hand.length;kill(big.id);assert.equal(k.counters?.['+1/+1'],1);assert.equal(x.hand.length,hand+1);
}
// Vincent Valentine: counters equal to the dying creature's power; Galian Beast returns front face up.
{
 const vincent={name:'Vincent Valentine // Galian Beast',layout:'transform',type_line:'Legendary Creature — Assassin // Legendary Creature — Werewolf Beast',mana_cost:'{2}{B}{B}',cmc:4,power:'2',toughness:'2',
  card_faces:[{name:'Vincent Valentine',type_line:'Legendary Creature — Assassin',mana_cost:'{2}{B}{B}',power:'2',toughness:'2',oracle_text:"Whenever a creature an opponent controls dies, put a number of +1/+1 counters on Vincent Valentine equal to that creature's power.\nWhenever Vincent Valentine attacks, you may transform it."},
   {name:'Galian Beast',type_line:'Legendary Creature — Werewolf Beast',mana_cost:'',power:'3',toughness:'2',oracle_text:'Trample, lifelink\nWhen Galian Beast dies, return it to the battlefield tapped (front face up).'}]};
 auto(vincent);const s=table(),x=s.players[0];const v=put(s,0,vincent);const big=put(s,1,creature('Big','{3}',3,3));
 const sp=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,sp.id,big.id);run(s);
 assert.equal(v.counters?.['+1/+1'],3);
 v.face=1;const sp2=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,sp2.id,v.id);run(s);
 const back=x.field.find(c=>c.id===v.id);assert(back,'Galian Beast returns');assert(back.tapped);assert.equal(back.face||0,0);
}
// Appa, Loyal Sky Bison: the modal "enters or attacks" trigger fires on both.
{
 const appa=creature('Appa, Loyal Sky Bison','{4}{W}{W}',4,4,'Flying\nWhenever Appa enters or attacks, choose one —\n• Target creature you control gains flying until end of turn.\n• Airbend another target nonland permanent you control.','Legendary Creature — Bison Ally');
 appa.oracle_text=appa.oracle_text.replace(/Appa/g,'Appa, Loyal Sky Bison');auto(appa);
 const hooks=E.support(appa).modalHooks.map(h=>h.on).sort();assert.deepEqual(hooks,['arrival','attack']);
}
// Origin of the Avengers II: put a Hero from hand, or draw a card if you don't.
{
 const origin={name:'Origin of the Avengers',type_line:'Enchantment — Saga',mana_cost:'{1}{W}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Scry 2.\nII — You may put a Hero creature card with mana value 3 or less from your hand onto the battlefield. If you don\'t, draw a card.\nIII — Put a +1/+1 counter on each creature you control.'};
 auto(origin);
 const s=table(),x=s.players[0];const o=put(s,0,origin,'field',{counters:{lore:1}});const hand=x.hand.length;
 toUpkeep(s,0);while(s.phase!=='main1')both(s);run(s);
 assert.equal(o.counters.lore,2);assert.equal(x.hand.length,hand+2,'draw step card plus the "if you don\'t" draw');
 const t=table(),y=t.players[0];put(t,0,origin,'field',{counters:{lore:1}});const hero=put(t,0,{...creature('Hero','{2}{W}',2,2,'','Creature — Human Hero'),cmc:3},'hand');
 toUpkeep(t,0);while(t.phase!=='main1')both(t);run(t,p=>p.ids.includes(hero.id)?[hero.id]:null);
 assert(y.field.includes(hero),'the Hero is put onto the battlefield');
}
// Bebop & Rocksteady: discard a card, or sacrifice a permanent when the hand is empty.
{
 const bb=creature('Bebop & Rocksteady','{1}{B}{G}',7,5,'Whenever Bebop & Rocksteady attack or block, sacrifice a permanent unless you discard a card.','Legendary Creature — Boar Rhino Mutant');
 bb.oracle_text=bb.oracle_text.replace('attack or block','attacks or blocks');auto(bb);
 const s=table(),x=s.players[0];const b=put(s,0,bb);const card=put(s,0,creature('Spare','{G}',1,1),'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);run(s,p=>p.ids.includes(card.id)?[card.id]:null);
 assert(x.graveyard.includes(card),'the card is discarded');
 const pend=E.support(b).hooks||[];assert(JSON.stringify(E.support(b)).includes('"forced":true'));
}
// Tomik, Wielder of Law: an opponent attacking you with two or more creatures loses 3 life and you draw.
{
 const tomik=creature('Tomik, Wielder of Law','{1}{W}{B}',2,3,'Affinity for planeswalkers\nFlying, vigilance\nWhenever an opponent attacks with creatures, if two or more of those creatures are attacking you and/or planeswalkers you control, that opponent loses 3 life and you draw a card.','Legendary Creature — Human Advisor');
 auto(tomik);const s=table(),x=s.players[0],y=s.players[1];put(s,0,tomik);
 const a=put(s,1,creature('A','{1}',1,1)),b=put(s,1,creature('B','{1}',1,1));
 s.active=s.priority=1;s.phase='main1';s.passes=0;const hand=x.hand.length,life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,1,[a.id,b.id]);for(let k=0;k<20&&s.stack.length;k++)both(s);
 assert.equal(y.life,life-3);assert.equal(x.hand.length,hand+1);
}
// Justice, Vance Astrovik: another nonland permanent of yours returned to hand grows Justice.
{
 const justice=creature('Justice, Vance Astrovik','{2}{U}',2,2,'Flying\nWhen Justice enters, return up to one target nonland, nontoken permanent to its owner\'s hand.\nWhenever another nonland permanent you control is returned to its owner\'s hand, put a +1/+1 counter on Justice.','Legendary Creature — Mutant Hero');
 justice.oracle_text=justice.oracle_text.replace(/Justice(?!,)/g,'Justice, Vance Astrovik');auto(justice);
 const s=table();const j=put(s,0,justice);const elf=put(s,0,creature('Elf','{G}',1,1));
 const sp=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');E.cast(s,0,sp.id,elf.id);run(s);
 assert.equal(j.counters?.['+1/+1'],1);
}
// Mister Negative: exchange life totals, then draw as many cards as you lost.
{
 const neg=creature('Mister Negative','{5}{W}{B}',5,5,'Vigilance, lifelink\nDarkforce Inversion — When Mister Negative enters, you may exchange life totals with target opponent. If you lost life this way, draw that many cards.','Legendary Creature — Human Villain');
 neg.oracle_text=neg.oracle_text.replace(/Mister Negative enters/,'Mister Negative enters');auto(neg);
 const s=table(),x=s.players[0],y=s.players[1];y.life=17;const hand=x.hand.length;
 for(let i=0;i<7;i++)put(s,0,forest);const m=put(s,0,{...neg,mana_cost:'{7}'},'hand');E.cast(s,0,m.id);
 run(s,p=>p.kind==='target'?'player1':p.mode==='payOffer'?['pay']:null);
 assert.equal(x.life,17);assert.equal(y.life,20);assert.equal(x.hand.length,hand+3);
}
console.log('deck-lab bot 2 ok');
