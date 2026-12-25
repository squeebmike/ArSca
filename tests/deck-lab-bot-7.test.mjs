import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 7: Standard card text.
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
const settle=s=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.[0]??null);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}};
const swamp=land('Swamp','Swamp');
const card=(name,type,cost,text)=>({name,type_line:type,mana_cost:cost,cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});

// Deadly Brew: each player sacrifices; you get back another permanent card.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const brew=put(s,0,card('Deadly Brew','Sorcery','{0}',"Each player sacrifices a creature or planeswalker of their choice. If you sacrificed a permanent this way, you may return another permanent card from your graveyard to your hand."),'hand');auto(brew);
 const mine=put(s,0,creature('Bear','{1}{G}',2,2));put(s,1,creature('Ogre','{2}{R}',3,3));
 const old=put(s,0,creature('Old Elf','{3}{G}',3,3),'graveyard');
 E.cast(s,0,brew.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert(!s.pending.ids.includes(mine.id),'the sacrificed card is not offered');
 E.lookDone(s,0,[old.id]);settle(s);
 assert(x.hand.some(c=>c.id===old.id));assert(x.graveyard.some(c=>c.id===mine.id));assert(!y.field.some(isCre=>isCre.name==='Ogre'));
 const t=table();const b2=put(t,0,brew,'hand');put(t,1,creature('Ogre','{2}{R}',3,3));put(t,0,creature('Old Elf','{3}{G}',3,3),'graveyard');
 E.cast(t,0,b2.id);both(t);assert(!t.pending,'nothing sacrificed: no return');
}
const finish=s=>{for(let k=0;k<60&&s.phase!=='main2';k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.[0]??null);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}};

// Grim Reaper: pay {3}{B}; the creature card returns tapped and attacking with a finality counter.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,swamp);
 const gr=put(s,0,creature('Grim Reaper, Lethal Legionnaire','{3}{B}',3,3,"Whenever Grim Reaper attacks, you may pay {3}{B}. When you do, return target creature card from your graveyard to the battlefield tapped and attacking with a finality counter on it. (If a creature with a finality counter on it would die, exile it instead.)",'Legendary Creature — Human Villain'));auto(gr);
 const dead=put(s,0,creature('Old Ogre','{2}{R}',4,4),'graveyard');
 fight(s,[gr.id]);assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);
 for(let k=0;k<10&&(s.pending||s.stack.length)&&s.phase.startsWith('attack');k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 const back=x.field.find(c=>c.id===dead.id);assert(back&&back.tapped&&back.counters.finality===1);assert(s.attackers.includes(dead.id));
 finish(s);assert.equal(y.life,20-7);
}

// Kinscaer Sentry: a creature card with mana value at most the number of attackers, tapped and attacking.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ks=put(s,0,creature('Kinscaer Sentry','{1}{W}',2,2,"First strike, lifelink\nWhenever this creature attacks, you may put a creature card with mana value X or less from your hand onto the battlefield tapped and attacking, where X is the number of attacking creatures you control.",'Creature — Kithkin Soldier'));auto(ks);
 const other=put(s,0,creature('Bear','{1}{G}',2,2));
 const big=put(s,0,creature('Giant','{1}{G}{G}{G}{G}',5,5),'hand'),mid=put(s,0,creature('Ogre','{1}{R}',3,3),'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[ks.id,other.id]);
 for(let k=0;k<10&&(s.pending||s.stack.length)&&s.phase.startsWith('attack');k++){if(s.pending){assert(!s.pending.ids.includes(big.id),'mana value 5 is too big');E.lookDone(s,0,[mid.id]);}else both(s);}
 assert(x.field.some(c=>c.id===mid.id&&c.tapped));assert(s.attackers.includes(mid.id));assert(x.hand.some(c=>c.id===big.id));
 finish(s);assert.equal(y.life,20-7);
}

// Raph & Mikey: the revealed creature enters tapped and attacking.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const rm=put(s,0,creature('Raph & Mikey, Troublemakers','{5}{R}{G}',7,7,"Trample, haste\nWhenever Raph & Mikey attack, reveal cards from the top of your library until you reveal a creature card. Put that card onto the battlefield tapped and attacking and the rest on the bottom of your library in a random order.",'Legendary Creature — Mutant Ninja Turtle'));auto(rm);
 x.library.unshift(E.clone(forest),{...E.clone(creature('Turtle','{2}{G}',2,4)),id:'turtle7',owner:0});
 x.library.unshift(E.clone(forest));
 while(s.phase!=='attack')both(s);E.attack(s,0,[rm.id]);finish(s);
 const tu=x.field.find(c=>c.id==='turtle7');assert(tu&&tu.tapped,'the Turtle entered tapped');assert.equal(y.life,20-9);
}

// Shark Shredder: an opponent's creature card comes back under your control, tapped and attacking.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const sh=put(s,0,creature('Shark Shredder, Killer Clone','{2}{B}{B}',2,2,"Sneak {3}{B}{B}\nFirst strike\nWhenever Shark Shredder deals combat damage to a player, put up to one target creature card from that player's graveyard onto the battlefield under your control. It enters tapped and attacking that player.",'Legendary Creature — Shark Octopus Ninja'));auto(sh);
 const theirs=put(s,1,creature('Their Ogre','{2}{R}',3,3),'graveyard');
 while(s.phase!=='attack')both(s);E.attack(s,0,[sh.id]);finish(s);
 assert(x.field.some(c=>c.id===theirs.id&&c.tapped),'the Ogre is ours');assert.equal(y.life,20-2-3,'it deals regular combat damage after first strike');
}
const plains=land('Plains','Plains');
const murder=card('Murder','Instant','{0}','Destroy target creature.');
const drive=(s,stop)=>{for(let k=0;k<60&&!stop();k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.[0]??null);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}};

// Furious Forebear: a creature you control dies while it is in your graveyard; pay {1}{W} to return it to hand.
{
 const s=table(),x=s.players[0];put(s,0,plains);put(s,0,plains);
 const ff=put(s,0,creature('Furious Forebear','{1}{W}',3,1,"Whenever a creature you control dies while this card is in your graveyard, you may pay {1}{W}. If you do, return this card from your graveyard to your hand.",'Creature — Spirit Warrior'),'graveyard');auto(ff);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));const m=put(s,0,murder,'hand');
 E.cast(s,0,m.id,bear.id);both(s);for(let k=0;k<6&&!s.pending&&s.stack.length;k++)both(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);settle(s);
 assert(x.hand.some(c=>c.id===ff.id),'Forebear returns to hand');
 const t=table();put(t,1,{...ff},'graveyard');const ogre=put(t,1,creature('Ogre','{2}{R}',3,3));const m2=put(t,0,murder,'hand');
 E.cast(t,0,m2.id,ogre.id);both(t);assert(!t.pending,'only its controller\'s creatures count');
}

// Persistent Marshstalker: attack with a Rat while seven cards are in your graveyard; pay {2}{B} to return it attacking.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,swamp);
 const pm=put(s,0,creature('Persistent Marshstalker','{1}{B}',1,1,"This creature gets +1/+0 for each other Rat you control.\nThreshold — Whenever you attack with one or more Rats, if there are seven or more cards in your graveyard, you may pay {2}{B}. If you do, return this card from your graveyard to the battlefield tapped and attacking.",'Creature — Rat Berserker'),'graveyard');auto(pm);
 for(let i=0;i<6;i++)put(s,0,forest,'graveyard');
 const rat=put(s,0,creature('Rat','{1}{B}',1,1,'','Creature — Rat'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[rat.id]);
 drive(s,()=>s.pending?.mode==='payOffer');E.lookDone(s,0,['pay']);finish(s);
 assert(x.field.some(c=>c.id===pm.id&&c.tapped));assert.equal(y.life,20-1-2,'Marshstalker attacks as a 2/1 beside the Rat');
}

// Moseo: at your end step, a creature card with mana value up to the life you gained this turn returns.
{
 const s=table(),x=s.players[0];
 const mo=put(s,0,creature("Moseo, Vein's New Dean",'{2}{B}',2,1,"Flying\nWhen Moseo enters, create a 1/1 black and green Pest creature token with \"Whenever this token attacks, you gain 1 life.\"\nInfusion — At the beginning of your end step, if you gained life this turn, return up to one target creature card with mana value X or less from your graveyard to the battlefield, where X is the amount of life you gained this turn.",'Legendary Creature — Bird Skeleton Warlock'));auto(mo);
 const small=put(s,0,creature('Bear','{1}{G}',2,2),'graveyard'),big=put(s,0,creature('Giant','{1}{G}{G}{G}{G}',5,5),'graveyard');
 x.lifeGained={turn:s.turn,n:2};s.phase='main2';
 drive(s,()=>s.pending?.kind==='target'||s.phase==='cleanup'||s.active!==0);
 assert.equal(s.pending?.kind,'target');assert(!s.pending.ids.includes(big.id));E.targetDone(s,0,small.id);settle(s);
 assert(x.field.some(c=>c.id===small.id));
}

// Karai: combat damage returns a creature card to hand, or to the battlefield if her sneak cost was paid this turn.
{
 for(const sneak of [false,true]){
  const s=table(),x=s.players[0];
  const ka=put(s,0,creature('Karai, Future of the Foot','{1}{W}{B}',3,3,"Sneak {2}{W}{B}\nWhenever Karai deals combat damage to a player, return target creature card from your graveyard to your hand. If her sneak cost was paid this turn, instead return that card to the battlefield.",'Legendary Creature — Human Ninja'),'field',sneak?{b7SneakTurn:1}:{});auto(ka);
  if(sneak)ka.b7SneakTurn=s.turn;
  const dead=put(s,0,creature('Bear','{1}{G}',2,2),'graveyard');
  while(s.phase!=='attack')both(s);E.attack(s,0,[ka.id]);finish(s);
  assert(x[sneak?'field':'hand'].some(c=>c.id===dead.id),sneak?'sneak: battlefield':'no sneak: hand');
 }
}

// Pitiless Carnage: sacrifice any number of permanents (one pick at a time), then draw that many.
{
 const s=table(),x=s.players[0];
 const pc=put(s,0,card('Pitiless Carnage','Sorcery','{0}',"Sacrifice any number of permanents you control, then draw that many cards.\nPlot {1}{B}{B} (You may pay {1}{B}{B} and exile this card from your hand. Cast it as a sorcery on a later turn without paying its mana cost. Plot only as a sorcery.)"),'hand');auto(pc);
 const a=put(s,0,creature('Bear','{1}{G}',2,2)),b=put(s,0,forest),keep=put(s,0,mountain);
 E.cast(s,0,pc.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[a.id]);
 assert(s.pending?.ids.includes('done')&&!s.pending.ids.includes(a.id));E.lookDone(s,0,[b.id]);E.lookDone(s,0,['done']);settle(s);
 assert.equal(x.hand.length,2,'two cards drawn');assert(x.field.includes(keep)&&!x.field.includes(a)&&!x.field.includes(b));
}
// Malevolent Witchkite / Lich-Knights' Conquest: only artifacts, enchantments and tokens; the bot sacrifices noncreature tokens.
{
 const wk=creature('Malevolent Witchkite','{4}{B}{B}',4,4,"Flying\nWhen this creature enters, sacrifice any number of artifacts, enchantments, and/or tokens, then draw that many cards.",'Creature — Dragon Warlock');auto(wk);
 const s=table(),y=s.players[1];s.active=1;s.priority=1;
 const tre={name:'Treasure',type_line:'Token Artifact — Treasure',mana_cost:'',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.',token:true};
 put(s,1,tre);put(s,1,tre);put(s,1,creature('Bear','{1}{G}',2,2));
 const w=put(s,1,{...wk,mana_cost:'{0}'},'hand');E.cast(s,1,w.id);for(let k=0;k<6&&s.stack.length;k++)both(s);
 assert.equal(y.hand.length,2,'two Treasures for two cards');assert(!y.field.some(c=>c.name==='Treasure'));assert(y.field.some(c=>c.name==='Bear'));
 const lk=card("Lich-Knights' Conquest",'Sorcery','{0}',"Sacrifice any number of artifacts, enchantments, and/or tokens. Return that many creature cards from your graveyard to the battlefield.");auto(lk);
 const t=table(),x=t.players[0];const art=put(t,0,card('Rock','Artifact','{1}','')),bear=put(t,0,creature('Bear','{1}{G}',2,2));
 const dead=put(t,0,creature('Old Ogre','{2}{R}',4,4),'graveyard');const l=put(t,0,lk,'hand');
 E.cast(t,0,l.id);both(t);assert(!t.pending.ids.includes(bear.id),'a nontoken creature is not eligible');
 E.lookDone(t,0,[art.id]);settle(t);assert(x.field.some(c=>c.id===dead.id));
}

// Fireglass Mentor: exile the top two, choose one to play this turn.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const fm=put(s,0,creature('Fireglass Mentor','{B}{R}',2,1,"At the beginning of your second main phase, if an opponent lost life this turn, exile the top two cards of your library. Choose one of them. Until end of turn, you may play that card.",'Creature — Lizard Warlock'));auto(fm);
 y.life=19;y.lifeLostTurn=s.turn;const a=x.library[0],b=x.library[1];
 while(s.phase!=='attack')both(s);E.attack(s,0,[]);drive(s,()=>s.phase==='main2'||s.pending);
 if(!s.pending)drive(s,()=>s.pending||s.phase!=='main2');
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[b.id]);
 assert(x.exile.includes(a)&&x.exile.includes(b));assert.equal(b.mayPlay,s.turn);assert.notEqual(a.mayPlay,s.turn);
}

// Stillness in Motion: mill three; with an empty library, exile it and put five cards back on top.
{
 const s=table(),x=s.players[0];
 const sm=put(s,0,card('Stillness in Motion','Enchantment','{1}{U}',"At the beginning of your upkeep, mill three cards. Then if your library has no cards in it, exile this enchantment and put five cards from your graveyard on top of your library in any order."));auto(sm);
 x.library=x.library.slice(0,2);for(let i=0;i<4;i++)put(s,0,creature('Elf '+i,'{G}',1,1),'graveyard');
 toUpkeep(s,0);
 assert(x.exile.some(c=>c.id===sm.id),'exiled');assert(x.library.length>=4,'cards went back on top');
}

// The Death of Gwen Stacy, chapter II: each player may discard; whoever doesn't loses 3 life.
{
 auto({name:'The Death of Gwen Stacy',type_line:'Enchantment — Saga',mana_cost:'{2}{B}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Destroy target creature.\nII — Each player may discard a card. Each player who doesn't loses 3 life.\nIII — Exile any number of target players' graveyards."});
 const s=table(),x=s.players[0],y=s.players[1];put(s,1,forest,'hand');
 const sp=put(s,0,card('Chapter Two','Sorcery','{0}',"Each player may discard a card. Each player who doesn't loses 3 life."),'hand');put(s,0,forest,'hand');
 E.cast(s,0,sp.id);both(s);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['decline']);settle(s);
 assert.equal(x.life,17);assert.equal(y.life,20,'the opponent discards');assert.equal(y.hand.length,0);
}

// Ultimecia: pay {4}{U}{U}{B}{B} and exile eight graveyard cards at your end step to transform.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,island);for(let i=0;i<4;i++)put(s,0,swamp);
 const u=put(s,0,{name:'Ultimecia, Time Sorceress // Ultimecia, Omnipotent',layout:'transform',type_line:'Legendary Creature — Human Warlock // Legendary Creature — Nightmare Warlock',mana_cost:'{3}{U}{B}',cmc:5,power:'4',toughness:'5',
  card_faces:[{name:'Ultimecia, Time Sorceress',type_line:'Legendary Creature — Human Warlock',mana_cost:'{3}{U}{B}',power:'4',toughness:'5',oracle_text:"Whenever Ultimecia enters or attacks, surveil 2.\nAt the beginning of your end step, you may pay {4}{U}{U}{B}{B} and exile eight cards from your graveyard. If you do, transform Ultimecia."},
   {name:'Ultimecia, Omnipotent',type_line:'Legendary Creature — Nightmare Warlock',mana_cost:'',power:'7',toughness:'7',oracle_text:"Menace\nTime Compression — When this creature transforms into Ultimecia, Omnipotent, take an extra turn after this one."}]});auto(u);
 for(let i=0;i<9;i++)put(s,0,forest,'graveyard');
 s.phase='main2';drive(s,()=>s.pending?.mode==='payOffer'||s.active!==0);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);settle(s);
 assert.equal(u.face,1,'transformed');assert.equal(x.graveyard.length,1);
}
console.log('deck-lab bot 7 ok');
