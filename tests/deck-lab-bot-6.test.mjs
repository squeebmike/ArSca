import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bots: Standard card text, worker 6.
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

// Namor the Sub-Mariner: one Merfolk token per blue mana symbol in a noncreature spell's mana cost.
{
 const namor=creature('Namor the Sub-Mariner','{1}{U}{U}',0,3,"Flying\nNamor's power is equal to the number of Merfolk you control.\nWhenever you cast a noncreature spell with one or more blue mana symbols in its mana cost, create that many 1/1 blue Merfolk creature tokens.",'Legendary Creature — Mutant Merfolk Villain');
 auto(namor);
 const s=table(),x=s.players[0];put(s,0,namor);for(let i=0;i<3;i++)put(s,0,island);
 const spell=put(s,0,{name:'Blue Thought',type_line:'Sorcery',mana_cost:'{1}{U}{U}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);settle(s);
 assert.equal(x.field.filter(c=>c.name==='Merfolk token').length,2,'two blue symbols, two Merfolk');
 const t=table(),y=t.players[0];put(t,0,namor);put(t,0,mountain);
 const red=put(t,0,{name:'Red Thought',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Draw a card.'},'hand');
 E.cast(t,0,red.id);settle(t);assert.equal(y.field.filter(c=>c.name==='Merfolk token').length,0);
}

// Magmablood Archaic: +1/+0 to the team for each color of mana spent on an instant or sorcery.
{
 const arch=creature('Magmablood Archaic','{2/R}{2/R}{2/R}',2,2,'Reach, trample\nConverge — This creature enters with a +1/+1 counter on it for each color of mana spent to cast it.\nWhenever you cast an instant or sorcery spell, creatures you control get +1/+0 until end of turn for each color of mana spent to cast that spell.','Creature — Avatar');
 auto(arch);
 const s=table(),x=s.players[0],a=put(s,0,arch),b=put(s,0,elf());put(s,0,mountain);put(s,0,forest);
 const spell=put(s,0,{name:'Gruul Thought',type_line:'Instant',mana_cost:'{R}{G}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);settle(s);
 assert.equal(E.pw(b),4,'two colors spent');assert.equal(E.pw(a),4);
}

// The Fire Nation Drill: tap it on entering to destroy a small creature; permanents lose hexproof.
{
 const drill={name:'The Fire Nation Drill',type_line:'Legendary Artifact — Vehicle',mana_cost:'{2}{B}{B}',power:'6',toughness:'3',oracle_text:'Trample\nWhen CARDNAME enters, you may tap it. When you do, destroy target creature with power 4 or less.\n{1}: Permanents your opponents control lose hexproof and indestructible until end of turn.\nCrew 2'};
 auto(drill);
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,swamp);
 const foe=put(s,1,creature('Foe','{2}',3,3));put(s,1,creature('Big','{5}',5,5));
 const d=put(s,0,drill,'hand');E.cast(s,0,d.id);settle(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);
 assert.deepEqual(s.pending?.ids,[foe.id],'only the 3/3 is a legal target');E.targetDone(s,0,foe.id);settle(s);
 assert(!y.field.includes(foe),'the 3/3 is destroyed');assert(y.field.some(c=>c.name==='Big'));
 assert(s.players[0].field.find(c=>c.name==='The Fire Nation Drill').tapped);
 const t=table();put(t,0,swamp);const me=put(t,0,drill);
 const shy=put(t,1,creature('Shy','{2}',2,2,'Hexproof, indestructible')),rock=put(t,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'Hexproof'});
 assert(E.has(shy,'hexproof'));E.activate(t,0,me.id,ab(me,/lose hexproof/));settle(t);
 assert(!E.has(shy,'hexproof')&&!E.has(shy,'indestructible'));assert(!E.has(rock,'hexproof'),'noncreature permanents too');
}
// Overlord of the Hauntwoods: a tapped Everywhere land token that taps for any color.
{
 const lord={name:'Overlord of the Hauntwoods',type_line:'Enchantment Creature — Avatar Horror',mana_cost:'{3}{G}{G}',power:'6',toughness:'5',oracle_text:'Impending 4—{1}{G}{G}\nWhenever this permanent enters or attacks, create a tapped colorless land token named Everywhere that is every basic land type.'};
 auto(lord);
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);
 const c=put(s,0,lord,'hand');E.cast(s,0,c.id);settle(s);
 const ev=x.field.find(f=>f.name==='Everywhere');assert(ev,'Everywhere is created');
 assert(ev.tapped&&ev.token&&E.isLand(ev));assert.deepEqual(E.manaColors(ev),['W','U','B','R','G']);
}

// Spiders-Man, Heroic Horde: the arrival bonus only when cast using web-slinging.
{
 const sm=creature('Spiders-Man, Heroic Horde','{1}{G}',3,3,'Web-slinging {4}{G}{G}\nWhen Spiders-Man enters, if they were cast using web-slinging, you gain 3 life and create two 2/1 green Spider creature tokens with reach.','Legendary Creature — Spider Hero');
 auto(sm);
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const c=put(s,0,sm,'hand');E.cast(s,0,c.id);settle(s);
 assert.equal(x.field.filter(f=>f.name==='Spider token').length,0);assert.equal(x.life,20);
 const t=table(),y=t.players[0];for(let i=0;i<6;i++)put(t,0,forest);
 const tapped=put(t,0,elf(),'field',{tapped:true});const d=put(t,0,sm,'hand');
 E.cast(t,0,d.id,null,null,{alt:'flexPay',extra:tapped.id});settle(t);
 assert(y.hand.some(h=>h.id===tapped.id),'the tapped creature returns');
 assert.equal(y.field.filter(f=>f.name==='Spider token').length,2);assert.equal(y.life,23);
}
// Dathon, His Heart Open: draw on enchantment casts, 2 damage for Sagas; one more counter of a kind on an enchantment.
{
 const dathon=creature('Dathon, His Heart Open','{G}{U}{R}',3,3,"Whenever you cast an enchantment spell, draw a card. If it's a Saga spell, Dathon deals 2 damage to each opponent.\n{2}: Choose a counter on target enchantment you control. Put another counter of that kind on it. Activate only as a sorcery.",'Legendary Creature — Tamarian Officer');
 auto(dathon);
 const s=table(),x=s.players[0],y=s.players[1];const me=put(s,0,dathon);for(let i=0;i<4;i++)put(s,0,forest);
 const aura=put(s,0,{name:'Plain Charm',type_line:'Enchantment',mana_cost:'{G}',oracle_text:''},'hand');
 const hand=x.hand.length;E.cast(s,0,aura.id);settle(s);
 assert.equal(x.hand.length,hand-1+1,'drew a card');assert.equal(y.life,20,'not a Saga');
 const saga=put(s,0,{name:'Tiny Saga',type_line:'Enchantment — Saga',mana_cost:'{G}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter.)\nI — You gain 1 life.\nII — You gain 1 life.\nIII — You gain 1 life.'},'hand');
 E.cast(s,0,saga.id);settle(s);assert.equal(y.life,18,'Saga: 2 damage');
 const box=put(s,0,{name:'Charge Box',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''},'field',{counters:{charge:2}});
 E.activate(s,0,me.id,ab(me,/another counter/),box.id);settle(s);
 assert.equal(box.counters.charge,3);
}
// Wanderwine Farewell: a Merfolk token for each permanent returned, if you control a Merfolk.
{
 const farewell={name:'Wanderwine Farewell',type_line:'Kindred Sorcery — Merfolk',mana_cost:'{5}{U}{U}',oracle_text:"Convoke\nReturn one or two target nonland permanents to their owners' hands. Then if you control a Merfolk, create a 1/1 white and blue Merfolk creature token for each permanent returned to its owner's hand this way."};
 auto(farewell);
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<7;i++)put(s,0,island);
 put(s,0,creature('Merrow','{U}',1,1,'','Creature — Merfolk'),'field',{sick:true});
 const a=put(s,1,creature('A','{2}',2,2)),b=put(s,1,creature('B','{2}',2,2));
 const c=put(s,0,farewell,'hand');E.cast(s,0,c.id,[a.id,b.id]);settle(s);
 assert(y.hand.some(h=>h.id===a.id)&&y.hand.some(h=>h.id===b.id));
 assert.equal(x.field.filter(f=>f.name==='Merfolk token').length,2);
 const t=table(),u=t.players[0];for(let i=0;i<7;i++)put(t,0,island);const d=put(t,1,creature('D','{2}',2,2));
 const c2=put(t,0,farewell,'hand');E.cast(t,0,c2.id,[d.id,null]);settle(t);
 assert(t.players[1].hand.some(h=>h.id===d.id));assert.equal(u.field.filter(f=>f.name==='Merfolk token').length,0,'no Merfolk, no tokens');
}
// Cid, Timeless Artificer: artifact creatures and Heroes get +1/+1 per Artificer on the field and in the graveyard.
{
 const cid=creature('Cid, Timeless Artificer','{2}{W}{U}',3,3,'Artifact creatures and Heroes you control get +1/+1 for each Artificer you control and each Artificer card in your graveyard.\nA deck can have any number of cards named Cid, Timeless Artificer.\nCycling {W}{U}','Legendary Creature — Human Artificer');
 auto(cid);
 const s=table(),me=put(s,0,cid);
 const bot=put(s,0,creature('Bot','{2}',1,1,'','Artifact Creature — Construct')),hero=put(s,0,creature('Hero','{2}',2,2,'','Creature — Human Hero')),bear=put(s,0,creature('Bear','{2}',2,2,'','Creature — Bear'));
 put(s,0,creature('Old Artificer','{2}',1,1,'','Creature — Human Artificer'),'graveyard');
 E.check(s);assert.equal(E.pw(bot),3);assert.equal(E.tg(hero),4);assert.equal(E.pw(bear),2);assert.equal(E.pw(me),3);
}
// Starving Revenant: surveil 2, then draw and lose 3 life for each card kept on top.
{
 const rev=creature('Starving Revenant','{2}{B}{B}',4,4,'When this creature enters, surveil 2. Then for each card you put on top of your library, you draw a card and you lose 3 life.\nDescend 8 — Whenever you draw a card, if there are eight or more permanent cards in your graveyard, target opponent loses 1 life and you gain 1 life.','Creature — Spirit Horror');
 auto(rev);
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,swamp);
 const c=put(s,0,rev,'hand');E.cast(s,0,c.id);settle(s);
 assert.equal(s.pending?.mode,'surveil');const [a]=s.pending.ids;const hand=x.hand.length;
 E.lookDone(s,0,[a]);settle(s);
 assert(x.graveyard.some(g=>g.id===a));assert.equal(x.hand.length,hand+1,'one kept, one drawn');assert.equal(x.life,17);
}
// Dropkick Bomber: another Goblin gains flying and is sacrificed after it deals combat damage.
{
 const bomber=creature('Dropkick Bomber','{2}{R}',2,2,'Other Goblins you control get +1/+1.\n{R}: Until end of turn, another target Goblin you control gains flying and "When this creature deals combat damage, sacrifice it."','Creature — Goblin Warrior');
 auto(bomber);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,mountain);const me=put(s,0,bomber);
 const gob=put(s,0,creature('Gob','{R}',1,1,'','Creature — Goblin'));
 E.activate(s,0,me.id,ab(me,/gains flying/),gob.id);settle(s);
 assert(E.has(gob,'flying'));
 const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}settle(s);};
 fight(s,[gob.id]);assert.equal(y.life,18,'the 2/2 Goblin hits');assert(!x.field.includes(gob),'then it is sacrificed');assert(x.field.includes(me));
}
// Prismabasher: the X biggest creatures you control get +X/+X, X = colors among your permanents.
{
 const basher=creature('Prismabasher','{4}{G}{G}',6,6,'Trample\nVivid — When this creature enters, up to X target creatures you control get +X/+X until end of turn, where X is the number of colors among permanents you control.','Creature — Elemental');
 auto(basher);
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const red=put(s,0,creature('Red','{R}',2,2,'','Creature — Goblin')),small=put(s,0,elf('Small',1,1));
 const c=put(s,0,basher,'hand');E.cast(s,0,c.id);settle(s);
 const me=x.field.find(f=>f.name==='Prismabasher');
 assert.equal(E.pw(me),8);assert.equal(E.pw(red),4);assert.equal(E.pw(small),1,'only two creatures (two colors)');
}
// Bonecache Overseer: only after three cards left your graveyard this turn, or after you sacrificed a Food.
{
 const sq=creature('Bonecache Overseer','{B}',1,1,"{T}, Pay 1 life: Draw a card. Activate only if three or more cards left your graveyard this turn or if you've sacrificed a Food this turn.",'Creature — Squirrel Warlock');
 auto(sq);
 const s=table(),x=s.players[0];const me=put(s,0,sq);const i=ab(me,/Draw a card/);
 assert(!E.canActivate(s,0,me,i),'no condition yet');
 for(let k=0;k<3;k++)put(s,0,elf('Dead'+k),'graveyard');
 const purge=put(s,0,{name:'Purge',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Exile target player's graveyard."},'hand');
 E.cast(s,0,purge.id,'player0');settle(s);assert.equal(x.graveyard.filter(c=>/^Dead/.test(c.name)).length,0);
 assert(E.canActivate(s,0,me,i),'three cards left the graveyard');
 const t=table(),y=t.players[0];const me2=put(t,0,sq);put(t,0,swamp);put(t,0,swamp);
 const food=put(t,0,{name:'Food',type_line:'Token Artifact — Food',mana_cost:'',oracle_text:'{2}, {T}, Sacrifice this artifact: You gain 3 life.'},'field',{token:true});
 assert(!E.canActivate(t,0,me2,i));E.activate(t,0,food.id,0);settle(t);
 assert(E.canActivate(t,0,me2,i),'a Food was sacrificed');
 const hand=y.hand.length;E.activate(t,0,me2.id,i);settle(t);assert.equal(y.hand.length,hand+1);
}
// Doc Aurlock, Grizzled Genius: plotting costs {2} less; graveyard casts cost {2} less.
{
 const doc=creature('Doc Aurlock, Grizzled Genius','{G}{U}',2,2,'Spells you cast from your graveyard or from exile cost {2} less to cast.\nPlotting cards from your hand costs {2} less.','Legendary Creature — Bear Druid');
 auto(doc);
 const plotted={name:'Plotted Shot',type_line:'Sorcery',mana_cost:'{3}{R}',oracle_text:'CARDNAME deals 3 damage to any target.\nPlot {3}{R}'};
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);const c=put(s,0,plotted,'hand');
 assert(!E.canPlot(s,0,c));put(s,0,doc);assert(E.canPlot(s,0,c),'plot {1}{R}');
 E.plot(s,0,c.id);assert(x.exile.some(e=>e.id===c.id));assert(x.field.filter(f=>f.tapped).length===2);
 const t=table();put(t,0,doc);
 const g=put(t,0,creature('Grave Bear','{3}{G}',2,2),'graveyard'),e=put(t,0,creature('Exiled Bear','{3}{G}',2,2),'exile'),h=put(t,0,creature('Hand Bear','{3}{G}',2,2),'hand');
 assert.equal(E.costFor(t,0,g),'{1}{G}');assert.equal(E.costFor(t,0,e),'{1}{G}');assert.equal(E.costFor(t,0,h),'{3}{G}');
}
console.log('deck-lab bot 6 ok');
