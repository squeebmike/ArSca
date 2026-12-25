import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 15: mana lane cards.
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

// Tapestry Warden: a creature with toughness greater than its power stations with its toughness.
{const s=table();
 put(s,0,{name:'Tapestry Warden',type_line:'Artifact Creature — Robot Soldier',mana_cost:'{3}{W}',power:'3',toughness:'4',oracle_text:'Vigilance\nEach creature you control with toughness greater than its power assigns combat damage equal to its toughness rather than its power.\nEach creature you control with toughness greater than its power stations permanents using its toughness rather than its power.'});
 const ship=put(s,0,{name:'Test Ship',type_line:'Artifact — Spacecraft',mana_cost:'{2}',power:'2',toughness:'2',oracle_text:"Station (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 8+.)\n8+ | Flying",keywords:['Station']});
 const wall=put(s,0,creature('Wall','{1}',1,5));E.check(s);
 E.station(s,0,ship.id,wall.id);both(s);assert.equal(ship.counters.charge,5);}

// Sting, Bilbo's Sword: a hone counter per opposing creature, attached on entry; each hone counter is +1/+0.
{const s=table();
 const sting=put(s,0,{name:"Sting, Bilbo's Sword",type_line:'Legendary Artifact — Equipment',mana_cost:'{2}',cmc:2,oracle_text:"Flash\nWhen Sting enters, put a hone counter on Sting for each creature target opponent controls. Attach Sting to up to one target creature you control. (Each hone counter on an Equipment grants +1/+0 to equipped creature.)\nEquip {3}"},'hand');
 auto(sting);put(s,0,mountain);put(s,0,mountain);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 put(s,1,creature('Orc A','{1}',1,1));put(s,1,creature('Orc B','{1}',1,1));
 E.cast(s,0,sting.id);both(s);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.equal(sting.counters.hone,2);assert.equal(sting.attachedTo,bear.id);E.check(s);assert.equal(E.pw(bear),4);assert.equal(E.tg(bear),2);}

// Transmutation Font: the player picks the token; the search needs three artifact tokens with different names.
{const s=table(),x=s.players[0];
 const font=put(s,0,{name:'Transmutation Font',type_line:'Artifact',mana_cost:'{5}',cmc:5,oracle_text:'{T}: Create your choice of a Blood token, a Clue token, or a Food token.\n{3}, {T}, Sacrifice three artifact tokens with different names: Search your library for an artifact card, put it onto the battlefield, then shuffle. Activate only as a sorcery.'});
 auto(font);const make=ab(font,/your choice/),fetch=ab(font,/Sacrifice three/);
 E.activate(s,0,font.id,make);both(s);assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,['Blood','Clue','Food']);
 E.lookDone(s,0,['Food']);while(s.stack.length)both(s);
 assert.deepEqual(x.field.filter(c=>c.token).map(c=>c.name),['Food']);
 font.tapped=false;for(let k=0;k<3;k++)put(s,0,mountain);
 put(s,0,{name:'Food',type_line:'Token Artifact — Food',mana_cost:'',oracle_text:'',token:true});put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:'',token:true});
 assert.equal(E.canActivate(s,0,font,fetch),false,'two names only');
 put(s,0,{name:'Blood',type_line:'Token Artifact — Blood',mana_cost:'',oracle_text:'',token:true});
 assert.equal(E.canActivate(s,0,font,fetch),true);
 const foods=x.field.filter(c=>c.name==='Food').map(c=>c.id);
 assert.throws(()=>E.activate(s,0,font.id,fetch,null,null,[...foods,x.field.find(c=>c.name==='Clue').id]),/different names/);}

// Genesis Device: sacrifice any number of lands, then put up to that many land cards onto the battlefield tapped.
{const s=table(),x=s.players[0];
 const dev=put(s,0,{name:'Genesis Device',type_line:'Legendary Artifact',mana_cost:'{2}{G}',cmc:3,oracle_text:'When Genesis Device enters, search your library for a basic land card or Planet card, put it onto the battlefield tapped, then shuffle.\n{3}{G}{G}, {T}, Sacrifice Genesis Device: Sacrifice any number of lands you control, then search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle. Activate only as a sorcery.'});
 auto(dev);const lands=[0,1,2,3,4].map(()=>put(s,0,forest));
 x.library=[{...island,id:'I1'},{...island,id:'I2'},...x.library.slice(0,5)];
 E.activate(s,0,dev.id,ab(dev,/any number of lands/));both(s);
 for(let k=0;k<10&&s.pending;k++){const L=s.pending;if(L.mode==='effectChoice'){const tapped=lands.find(l=>l.tapped&&L.ids.includes(l.id));E.lookDone(s,0,[x.field.filter(c=>c.name==='Forest').length>3&&tapped?tapped.id:'done']);}else E.lookDone(s,0,L.ids.filter(id=>/^I\d/.test(id)).slice(0,L.n??2));}
 while(s.stack.length)both(s);
 assert(!x.field.includes(dev));assert.equal(x.field.filter(c=>c.name==='Island').length,2,'two Islands fetched');
 assert(x.field.filter(c=>c.name==='Island').every(c=>c.tapped));assert.equal(x.field.filter(c=>c.name==='Forest').length,3);}

// Unidentified Hovership: when it leaves, the exiled card's owner manifests dread.
{const s=table(),y=s.players[1];
 const hov=put(s,0,{name:'Unidentified Hovership',type_line:'Artifact — Vehicle',mana_cost:'{3}',cmc:3,power:'2',toughness:'2',oracle_text:'Flying\nWhen this Vehicle enters, exile up to one target creature with toughness 5 or less.\nWhen this Vehicle leaves the battlefield, the exiled card\'s owner manifests dread.\nCrew 1'},'hand');
 auto(hov);for(let k=0;k<3;k++)put(s,0,mountain);const orc=put(s,1,creature('Orc','{1}',3,3));
 E.cast(s,0,hov.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,orc.id);else both(s);}
 assert(y.exile.some(c=>c.id===orc.id),'the Orc is exiled');const before=y.field.length;
 const bolt=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target artifact.'},'hand');
 E.cast(s,0,bolt.id,hov.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++)both(s);
 assert(!s.players[0].field.includes(hov));assert.equal(y.field.length,before+1,'the Orc owner manifests dread');assert(y.field.some(c=>c.faceDown));}

// Cheering Crowd: at each player's first main phase, that player may add a counter and then {C} per counter.
{const s=table(),x=s.players[0];
 const crowd=put(s,1,creature('Cheering Crowd','{1}{R/G}',2,2,"At the beginning of each player's first main phase, that player may put a +1/+1 counter on this creature. If they do, they add {C} for each counter on it.",'Creature — Human Citizen'),'field',{counters:{'+1/+1':1}});
 auto(crowd);toUpkeep(s,0);for(let k=0;k<6&&!(s.phase==='main1'&&(s.pending||s.stack.length));k++)both(s);
 assert.equal(s.phase,'main1');if(!s.pending)E.pass(s,0),E.pass(s,1);
 assert.equal(s.pending?.mode,'payOffer');assert.equal(s.pending.controller,0,'the active player chooses');
 E.lookDone(s,0,['pay']);assert.equal(crowd.counters['+1/+1'],2);assert.deepEqual(pool(x),['C','C']);}

// The Mind Stone: harnessing turns on its ∞ end step blink.
{const s=table(),x=s.players[0];
 const stone=put(s,0,{name:'The Mind Stone',type_line:'Legendary Artifact — Infinity Stone',mana_cost:'{2}',cmc:2,oracle_text:'Indestructible\n{T}: Add {W}.\n{5}{W}, {T}: Harness The Mind Stone. (Once harnessed, its ∞ ability is active.)\n∞ — At the beginning of your end step, exile up to one other target nonland permanent you control, then return that card to the battlefield under its owner\'s control.'});
 auto(stone);const bear=put(s,0,creature('Bear','{1}{G}',2,2),'field',{counters:{'+1/+1':1}});
 s.phase='main2';both(s);assert.equal(s.phase,'end');assert(!s.pending&&!s.stack.length,'not harnessed: no trigger');
 const t=table(),y=t.players[0];const st=put(t,0,stone);for(let k=0;k<6;k++)put(t,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:''});
 const b2=put(t,0,creature('Bear','{1}{G}',2,2),'field',{counters:{'+1/+1':1}});
 E.activate(t,0,st.id,ab(st,/Harness/));both(t);assert.equal(st.tapped,true);
 t.phase='main2';for(let k=0;k<6&&t.phase!=='cleanup';k++){if(t.pending?.kind==='target')E.targetDone(t,0,b2.id);else if(t.phase==='end'&&!t.stack.length&&!t.pending)break;else both(t);}
 const back=y.field.find(c=>c.name==='Bear');assert(back,'the Bear returns');assert.equal(back.counters?.['+1/+1']||0,0,'the blink resets its counters');}

// Contested Game Ball: the attacking player takes it; five point counters trade it for a Treasure.
{const s=table(),x=s.players[0],y=s.players[1];
 const ball=put(s,1,{name:'Contested Game Ball',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:"Whenever you're dealt combat damage, the attacking player gains control of this artifact and untaps it.\n{2}, {T}: Draw a card and put a point counter on this artifact. Then if it has five or more point counters on it, sacrifice it and create a Treasure token."},'field',{tapped:true});
 auto(ball);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 fight(s,[bear.id]);while(s.stack.length)both(s);
 assert(x.field.includes(ball),'the attacker gains control');assert.equal(ball.tapped,false);
 const t=table(),z=t.players[0];const b2=put(t,0,ball,'field',{counters:{point:4}});put(t,0,mountain);put(t,0,mountain);const hand=z.hand.length;
 E.activate(t,0,b2.id,ab(b2,/point counter/));both(t);
 assert.equal(z.hand.length,hand+1);assert(!z.field.includes(b2));assert(z.field.some(c=>c.name==='Treasure'));}

// Heirloom Epic: untapped creatures help pay the {4}.
{const s=table(),x=s.players[0];
 const epic=put(s,0,{name:'Heirloom Epic',type_line:'Artifact — Book',mana_cost:'{1}',cmc:1,oracle_text:"{4}, {T}: Draw a card. For each mana in this ability's activation cost, you may tap an untapped creature you control rather than pay that mana. Activate only as a sorcery."});
 auto(epic);put(s,0,mountain);put(s,0,mountain);const a=put(s,0,creature('Elf A','{G}',1,1)),b=put(s,0,creature('Elf B','{G}',1,1));
 const i=ab(epic,/Draw a card/);assert(E.canActivate(s,0,epic,i));const hand=x.hand.length;
 E.activate(s,0,epic.id,i);both(s);assert.equal(x.hand.length,hand+1);assert(a.tapped&&b.tapped,'both creatures tapped to pay');
 const t=table();const e2=put(t,0,epic);put(t,0,mountain);put(t,0,creature('Elf','{G}',1,1));assert.equal(E.canActivate(t,0,e2,i),false,'two sources are not enough');}

// Sidequest: Catch a Fish: taking the creature makes a Food and transforms it into Cooking Campsite.
{const fish={name:'Sidequest: Catch a Fish // Cooking Campsite',layout:'transform',type_line:'Enchantment // Land',mana_cost:'{2}{W}',cmc:3,oracle_text:'',card_faces:[
  {name:'Sidequest: Catch a Fish',type_line:'Enchantment',mana_cost:'{2}{W}',oracle_text:"At the beginning of your upkeep, look at the top card of your library. If it's an artifact or creature card, you may reveal it and put it into your hand. If you put a card into your hand this way, create a Food token and transform this enchantment."},
  {name:'Cooking Campsite',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {W}.\n{3}, {T}, Sacrifice an artifact: Put a +1/+1 counter on each creature you control. Activate only as a sorcery.'}]};
 const s=table(),x=s.players[0];const side=put(s,0,fish);auto(side);
 const fishCard={...creature('Trout','{1}{U}',1,1),id:'TROUT'};x.library.unshift(fishCard);
 s.active=s.priority=1;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===0&&s.pending);k++)both(s);
 assert.equal(s.pending?.mode,'selectTop');E.lookDone(s,0,['TROUT']);while(s.stack.length)both(s);
 assert(x.hand.some(c=>c.id==='TROUT'));assert(x.field.some(c=>c.name==='Food'));assert.equal(side.face,1,'transformed');
 // A land on top: nothing is taken, no Food, no transform.
 const t=table(),y=t.players[0];const s2=put(t,0,fish);y.library.unshift({...forest,id:'TOPF'});
 t.active=t.priority=1;t.phase='end';t.passes=0;for(let k=0;k<40&&!(t.active===0&&(t.pending||t.phase==='main1'));k++)both(t);
 if(t.pending)E.lookDone(t,0,[]);assert(!y.field.some(c=>c.name==='Food'));assert.equal(s2.face||0,0);}

// U.S.S. Reliant: "enters or deals combat damage to a player" reanimates on both.
{const s=table(),x=s.players[0];
 const rel={name:"U.S.S. Reliant, From Hell's Heart",type_line:'Legendary Artifact — Spacecraft',mana_cost:'{2}',cmc:2,power:'6',toughness:'6',keywords:['Station'],oracle_text:"Whenever U.S.S. Reliant enters or deals combat damage to a player, return target creature card with mana value 4 or less from your graveyard to the battlefield with a finality counter on it.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 10+.)\n10+ | Flying"};
 auto(rel);assert(E.support(rel).combatHit,'combat damage trigger');
 const dead=put(s,0,creature('Bear','{1}{G}',2,2),'graveyard');const r=put(s,0,rel,'hand');put(s,0,mountain);put(s,0,mountain);
 E.cast(s,0,r.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else both(s);}
 const back=x.field.find(c=>c.name==='Bear');assert(back);assert.equal(back.counters.finality,1);}

// Buster Sword: after the draw, cast a spell from hand with mana value up to the combat damage for free.
{const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const sword=put(s,0,{name:'Buster Sword',type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:'Equipped creature gets +3/+2.\nWhenever equipped creature deals combat damage to a player, draw a card, then you may cast a spell from your hand with mana value less than or equal to that damage without paying its mana cost.\nEquip {2}'},'field',{attachedTo:bear.id});
 auto(sword);E.check(s);assert.equal(E.pw(bear),5);
 const big=put(s,0,{...creature('Giant','{6}',6,6),cmc:6},'hand'),ogre=put(s,0,{...creature('Ogre','{4}{R}',5,5),cmc:5},'hand');x.library.unshift({...forest,id:'DRAWN'});
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);for(let k=0;k<40&&s.phase!=='main2'&&!s.pending;k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(y.life,15);assert(x.hand.some(c=>c.id==='DRAWN'),'drew first');
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,[ogre.id,'none'],'only mana value 5 or less');
 E.lookDone(s,0,[ogre.id]);assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,ogre.id,null,null,{offer:true});
 while(s.stack.length)both(s);assert(x.field.includes(ogre),'cast for free');assert(x.hand.includes(big));}

// The Key to the Vault: look at cards equal to the damage, exile a nonland one and cast it free.
{const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 put(s,0,{name:'The Key to the Vault',type_line:'Legendary Artifact — Equipment',mana_cost:'{1}{U}',cmc:2,oracle_text:'Whenever equipped creature deals combat damage to a player, look at that many cards from the top of your library. You may exile a nonland card from among them. Put the rest on the bottom of your library in a random order. You may cast the exiled card without paying its mana cost.\nEquip {2}{U}'},'field',{attachedTo:bear.id});
 const ogre={...creature('Ogre','{4}{R}',5,5),cmc:5,id:'OGRE'};x.library.unshift({...forest,id:'TOP1'},ogre,{...forest,id:'TOP3'});
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);for(let k=0;k<40&&s.phase!=='main2'&&!s.pending;k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 for(let k=0;k<4&&!s.pending&&s.stack.length;k++)both(s);
 assert.equal(s.pending?.mode,'selectTop');assert.deepEqual(s.pending.shown,['TOP1','OGRE'],'two damage: two cards');
 E.lookDone(s,0,['OGRE']);assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,'OGRE',null,null,{offer:true});
 while(s.stack.length)both(s);assert(x.field.some(c=>c.id==='OGRE'),'cast for free');assert.equal(x.library.at(-1).id,'TOP1','the rest go to the bottom');}

// Urban Retreat: pay {2} and return a tapped creature to put it from your hand onto the battlefield (tapped).
{const s=table(),x=s.players[0];
 const ur=put(s,0,{name:'Urban Retreat',type_line:'Land',mana_cost:'',cmc:0,oracle_text:'This land enters tapped.\n{T}: Add {G}, {W}, or {U}.\n{2}, Return a tapped creature you control to its owner\'s hand: Put this card from your hand onto the battlefield. Activate only as a sorcery.'},'hand');
 auto(ur);put(s,0,mountain);put(s,0,mountain);const i=ab(ur,/Return a tapped/);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));assert.equal(E.canActivate(s,0,ur,i),false,'needs a tapped creature');
 bear.tapped=true;assert(E.canActivate(s,0,ur,i));
 E.activate(s,0,ur.id,i,null,null,[bear.id]);assert(x.hand.some(c=>c.id===bear.id),'the Bear returns as a cost');
 both(s);assert(x.field.includes(ur),'Urban Retreat is on the battlefield');assert.equal(ur.tapped,true);assert.equal(E.landPlaysRemaining(s,0)>0,true,'not a land play');}

console.log('deck-lab bot 15 ok');
