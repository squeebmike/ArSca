import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 24: mana-lane cards (artifacts, lands, Auras, Equipment).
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
const dfc=(name,a,b)=>({name:a.name+' // '+b.name,layout:'transform',type_line:a.type_line+' // '+b.type_line,mana_cost:a.mana_cost,card_faces:[a,b],...(name||{})});

// Hall of Echoes: {5}: it becomes a copy of target creature you control until end of turn; no legend rule this turn.
{
 const s=table(),x=s.players[0];
 const hall=put(s,0,{name:'Hall of Echoes',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{5}: CARDNAME becomes a copy of target creature you control until end of turn. The "legend rule" doesn\'t apply to permanents you control this turn.'});
 auto(hall);for(let k=0;k<5;k++)put(s,0,forest);
 const hero=put(s,0,creature('Lone Hero','{2}',4,4,'','Legendary Creature — Human'));
 E.activate(s,0,hall.id,ab(hall,/becomes a copy/),hero.id);while(s.stack.length)both(s);
 assert.equal(hall.name,'Lone Hero');assert(E.isCreature(hall));E.check(s);
 assert(x.field.includes(hall)&&x.field.includes(hero),'the legend rule does not apply this turn');
 toUpkeep(s,0);assert.equal(hall.name,'Hall of Echoes');assert(!E.isCreature(hall));
}

// Echoing Deeps: enters tapped as a copy of a land card in a graveyard, and it is a Cave too.
{
 const s=table(),x=s.players[0];
 put(s,1,{name:'Twin Vale',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {G} or {U}.'},'graveyard');put(s,0,forest,'graveyard');
 const deeps=put(s,0,{name:'Echoing Deeps',type_line:'Land — Cave',mana_cost:'',oracle_text:"You may have CARDNAME enter tapped as a copy of any land card in a graveyard, except it's a Cave in addition to its other types.\n{T}: Add {C}."},'hand');
 auto(deeps);E.land(s,0,deeps.id);while(s.stack.length)both(s);
 assert.equal(deeps.name,'Twin Vale');assert(deeps.tapped);assert(/Cave/.test(deeps.type_line));
 assert.deepEqual([...E.manaColors(deeps)].sort(),['G','U']);
 const t=table();const d2=put(t,0,{...deeps,name:'Echoing Deeps'},'hand');E.land(t,0,d2.id);
 assert.equal(d2.name,'Echoing Deeps');assert(!d2.tapped,'with no land card in a graveyard it enters untapped as itself');
}

// The Irencrag: a legendary creature enters; you may have it become Everflame, an Equipment with equip {3} and +3/+3.
{
 const s=table(),x=s.players[0];
 const crag=put(s,0,{name:'The Irencrag',type_line:'Legendary Artifact',mana_cost:'{2}',oracle_text:'{T}: Add {C}.\nWhenever a legendary creature you control enters, you may have The Irencrag become a legendary Equipment artifact named Everflame, Heroes\' Legacy. If you do, it gains equip {3} and "Equipped creature gets +3/+3" and loses all other abilities.'.replace(/The Irencrag/g,'CARDNAME')});
 auto(crag);for(let k=0;k<5;k++)put(s,0,forest);
 put(s,0,creature('Grunt','{G}',1,1),'hand');const g=x.hand.at(-1);E.cast(s,0,g.id);while(s.stack.length)both(s);
 assert.equal(crag.name,'The Irencrag','a nonlegendary creature does not trigger it');
 const hero=put(s,0,creature('Lone Hero','{1}',2,2,'','Legendary Creature — Human'),'hand');E.cast(s,0,hero.id);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else both(s);}
 assert.equal(crag.name,'Everflame, Heroes’ Legacy');assert.equal(E.support(crag).abilities.some(a=>/Add \{C\}/.test(a.text||'')),false);
 const i=ab(crag,/^Equip \{3\}/);assert(i>=0);E.activate(s,0,crag.id,i,hero.id);while(s.stack.length)both(s);E.check(s);
 assert.equal(crag.attachedTo,hero.id);assert.equal(E.pw(hero),5);
}

// Fabrication Foundry: exile other artifacts with enough total mana value to return an artifact card from your graveyard.
{
 const s=table(),x=s.players[0];
 const ff=put(s,0,{name:'Fabrication Foundry',type_line:'Artifact',mana_cost:'{1}{W}',oracle_text:'{T}: Add {W}. Spend this mana only to cast an artifact spell or activate an ability of an artifact source.\n{2}{W}, {T}, Exile one or more other artifacts you control with total mana value X: Return target artifact card with mana value X or less from your graveyard to the battlefield. Activate only as a sorcery.'});
 auto(ff);put(s,0,plains);put(s,0,plains);put(s,0,plains);
 const rock=(n,mv)=>({name:n,type_line:'Artifact',mana_cost:'{'+mv+'}',cmc:mv,oracle_text:''});
 const a1=put(s,0,rock('Bauble',1)),a3=put(s,0,rock('Cube',3)),a2=put(s,0,rock('Pot',2));
 const big=put(s,0,rock('Golem Core',3),'graveyard'),huge=put(s,0,rock('Titan Core',9),'graveyard');
 const i=ab(ff,/Exile one or more/);assert(i>=0);
 assert.throws(()=>E.activate(s,0,ff.id,i,huge.id),'mana value 9 is more than the other artifacts total');assert(!ff.tapped);
 E.activate(s,0,ff.id,i,big.id);while(s.stack.length)both(s);
 assert(x.field.includes(big),'the artifact returns');
 assert(x.exile.includes(a3)&&!x.exile.includes(a1)&&!x.exile.includes(a2),'the smallest set reaching mana value 3 is exiled');
 assert(x.graveyard.includes(huge));
}

// Planetarium of Wan Shi Tong: after you scry, look at the top card and you may cast it free, only once each turn.
{
 const planet={name:'Planetarium of Wan Shi Tong',type_line:'Legendary Artifact',mana_cost:'{6}',oracle_text:'{1}, {T}: Scry 2.\nWhenever you scry or surveil, look at the top card of your library. You may cast that card without paying its mana cost. Do this only once each turn. (Look at the card after you scry or surveil.)'};
 auto(planet);
 const bolt={name:'Big Bolt',type_line:'Sorcery',mana_cost:'{5}{R}',cmc:6,oracle_text:'CARDNAME deals 3 damage to target player.'};
 const run=(decline)=>{
  const s=table(),x=s.players[0];const pl=put(s,0,planet);put(s,0,mountain);
  const b=put(s,0,bolt,'library');x.library.unshift(x.library.pop());
  E.activate(s,0,pl.id,ab(pl,/Scry 2/));
  for(let k=0;k<12&&(s.stack.length||s.pending);k++){
   if(s.pending?.mode==='scry')E.lookDone(s,0,[]);
   else if(s.pending?.mode==='castOffer'){if(decline)E.lookDone(s,0,[]);else E.cast(s,0,s.pending.card,'player1',null,{offer:true});}
   else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)break;else both(s);}
  return {s,x,b,pl};
 };
 {const {s,x,b,pl}=run(false);assert.equal(s.players[1].life,17,'the top card is cast for free');assert(x.graveyard.includes(b));assert.equal(pl.b24TopTurn,s.turn);}
 {const {s,x,b}=run(true);assert.equal(s.players[1].life,20);assert.equal(x.library[0].id,b.id,'a card not cast stays on top');assert(!x.exile.includes(b));}
}

// Throne of the Grim Captain: craft with a Dinosaur, a Merfolk, a Pirate and a Vampire; The Grim Captain attacks with one of them.
{
 const throne=dfc(null,{name:'Throne of the Grim Captain',type_line:'Legendary Artifact',mana_cost:'{2}',oracle_text:'{T}: Mill two cards.\nCraft with a Dinosaur, a Merfolk, a Pirate, and a Vampire {4}'},
  {name:'The Grim Captain',type_line:'Legendary Creature — Skeleton Spirit Pirate',mana_cost:'',power:'7',toughness:'7',oracle_text:'Menace, trample, lifelink, hexproof\nWhenever The Grim Captain attacks, each opponent sacrifices a nonland permanent of their choice. Then you may put an exiled creature card used to craft The Grim Captain onto the battlefield under your control tapped and attacking.'});
 auto(throne);assert.notEqual(E.support({...throne,face:1}).kind,'manual');
 const s=table(),x=s.players[0];const th=put(s,0,throne);for(let k=0;k<4;k++)put(s,0,forest);
 const dino=put(s,0,creature('Raptor','{2}',4,3,'','Creature — Dinosaur'),'graveyard');
 const fish=put(s,0,creature('Tidecaller','{1}',1,1,'','Creature — Merfolk Pirate'));
 const pirate=put(s,0,creature('Deckhand','{1}',2,1,'','Creature — Human Pirate'),'graveyard');
 const vamp=put(s,0,creature('Night Lord','{1}',2,2,'','Creature — Vampire'),'graveyard');
 const i=ab(th,/^Craft with/);assert(i>=0);assert(E.canActivate(s,0,th,i));
 E.activate(s,0,th.id,i);assert.equal(s.pending?.mode,'craft');
 assert.throws(()=>E.lookDone(s,0,[dino.id,fish.id,pirate.id,pirate.id]));
 const bad=put(s,0,creature('Other Pirate','{1}',1,1,'','Creature — Human Pirate'),'graveyard');s.pending.ids.push(bad.id);s.pending.choices.push({id:bad.id,label:'x'});
 assert.throws(()=>E.lookDone(s,0,[dino.id,fish.id,pirate.id,bad.id]),/each type/);
 x.graveyard=x.graveyard.filter(c=>c!==bad);
 if(!s.pending){E.activate(s,0,th.id,i);}
 E.lookDone(s,0,[dino.id,fish.id,pirate.id,vamp.id]);while(s.stack.length)both(s);
 const cap=x.field.find(c=>c.id===th.id);assert(cap&&cap.face===1,'it returns transformed');
 assert([dino,fish,pirate,vamp].every(c=>x.exile.includes(c)));
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 cap.sick=false;s.phase='main1';
 while(s.phase!=='attack')both(s);E.attack(s,0,[cap.id]);
 for(let k=0;k<20&&!s.pending;k++)both(s);
 assert.equal(s.pending?.choice?.t,'b24GrimPick');assert(!s.players[1].field.includes(rock),'the opponent sacrifices a nonland permanent');
 E.lookDone(s,0,[dino.id]);
 assert(x.field.includes(dino)&&dino.tapped&&s.attackers.includes(dino.id),'the Raptor enters tapped and attacking');
}

// Assimilation Aegis: exile a creature until it leaves; the equipped creature is a copy of the exiled card while attached.
{
 const s=table(),x=s.players[0];for(let k=0;k<7;k++)put(s,0,plains);
 const aegis=put(s,0,{name:'Assimilation Aegis',type_line:'Artifact — Equipment',mana_cost:'{1}{W}{U}',oracle_text:'When this Equipment enters, exile up to one target creature until this Equipment leaves the battlefield.\nWhenever this Equipment becomes attached to a creature, for as long as this Equipment remains attached to it, that creature becomes a copy of a creature card exiled with this Equipment.\nEquip {2}'},'hand',{mana_cost:'{3}'});
 auto(aegis);
 const ogre=put(s,1,creature('Big Ogre','{4}',5,5,'Trample','Creature — Ogre'));
 const elf=put(s,0,creature('Small Elf','{G}',1,1));const bear=put(s,0,creature('Brown Bear','{1}',2,2,'','Creature — Bear'));
 E.cast(s,0,aegis.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else if(s.pending)break;else both(s);}
 assert(s.players[1].exile.includes(ogre),'the Ogre is exiled');
 E.activate(s,0,aegis.id,ab(aegis,/^Equip/),elf.id);while(s.stack.length)both(s);E.check(s);
 assert.equal(elf.name,'Big Ogre');assert.equal(E.pw(elf),5);assert(E.has(elf,'trample'));
 E.activate(s,0,aegis.id,ab(aegis,/^Equip/),bear.id);while(s.stack.length)both(s);E.check(s);
 assert.equal(elf.name,'Small Elf','the old creature stops being a copy');assert.equal(bear.name,'Big Ogre');
}

console.log('deck-lab bot 24 ok');
