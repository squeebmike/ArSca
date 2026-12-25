import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 18 (mana lane).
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
const settle=s=>{for(let k=0;k<30&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,s.pending.controller??0,s.pending.ids[0]);else if(s.pending?.kind==='look')E.lookDone(s,s.pending.controller??0,[s.pending.ids[0]]);else if(s.pending)break;else both(s);}};

// U.S.S. Voyager: reveal until two lands; they enter tapped, the rest go to the bottom.
{
 const voy={name:'U.S.S. Voyager, Lone Wanderer',type_line:'Legendary Artifact — Spacecraft',mana_cost:'{3}{G}',cmc:4,power:'4',toughness:'4',oracle_text:'When U.S.S. Voyager enters, reveal cards from the top of your library until you reveal two land cards. Put those land cards onto the battlefield tapped and the rest on the bottom of your library in a random order.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It\'s an artifact creature at 8+.)\n8+ | Flying, vigilance'};
 auto(voy);
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const bear=put(s,0,creature('Top Bear','{1}{G}',2,2),'library');x.library.pop();x.library.unshift(x.library.pop());
 const c=put(s,0,voy,'hand');const before=x.field.length;E.cast(s,0,c.id);settle(s);
 const lands=x.field.filter(f=>E.isLand(f)&&f.tapped&&f.name==='Forest'&&!f.id.startsWith('t'));
 assert.equal(x.field.filter(f=>E.isLand(f)).length,6,'two more lands');
 assert(x.field.filter(f=>E.isLand(f)).slice(-2).every(f=>f.tapped),'they enter tapped');
 assert(!x.field.includes(bear));
}

// Turtle Van: +1/+1 counter on the crewer; doubled for a Turtle.
{
 const van={name:'Turtle Van',type_line:'Artifact — Vehicle',mana_cost:'{3}',cmc:3,power:'4',toughness:'4',oracle_text:'Whenever this Vehicle attacks, put a +1/+1 counter on target creature that crewed it this turn. Then if that creature is a Mutant, Ninja, or Turtle, double the number of +1/+1 counters on it.\nCrew 1 (Tap any number of creatures you control with total power 1 or more: This Vehicle becomes an artifact creature until end of turn.)'};
 auto(van);
 for(const [type,want] of [['Creature — Turtle',4],['Creature — Elf',2]]){
  const s=table();const v=put(s,0,van),pilot=put(s,0,creature('Pilot','{1}',1,1,'',type),'field',{counters:{'+1/+1':1}});
  E.crew(s,0,v.id,[pilot.id]);while(s.phase!=='attack')both(s);E.attack(s,0,[v.id]);
  for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[pilot.id]);E.targetDone(s,0,pilot.id);}else both(s);}
  assert.equal(pilot.counters['+1/+1'],want,type);
 }
}

// Synthesizer Labship: at 2+ charge, another artifact becomes a 2/2 flier until end of turn.
{
 const lab={name:'Synthesizer Labship',type_line:'Artifact — Spacecraft',mana_cost:'{U}',cmc:1,power:'4',toughness:'4',oracle_text:'Station (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It\'s an artifact creature at 9+.)\n2+ | At the beginning of combat on your turn, up to one other target artifact you control becomes an artifact creature with base power and toughness 2/2 and gains flying until end of turn.\n9+ | Flying, vigilance'};
 auto(lab);
 const s=table();const ship=put(s,0,lab,'field',{counters:{charge:2}}),rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 for(let k=0;k<20&&s.phase!=='attack';k++){if(s.pending?.kind==='target'){assert(s.pending.ids.includes(rock.id));assert(!s.pending.ids.includes(ship.id));E.targetDone(s,0,rock.id);}else both(s);}
 assert(E.isCreature(rock),'the Rock is a creature');assert.equal(E.pw(rock),2);assert(E.has(rock,'flying'));
}

// Repurposing Bay: sacrifice an artifact, fetch one with mana value one higher onto the battlefield.
{
 const bay={name:'Repurposing Bay',type_line:'Artifact',mana_cost:'{2}{U}',cmc:3,oracle_text:'{2}, {T}, Sacrifice another artifact: Search your library for an artifact card with mana value equal to 1 plus the sacrificed artifact\'s mana value, put that card onto the battlefield, then shuffle. Activate only as a sorcery.'};
 auto(bay);
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 const b=put(s,0,bay),rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const two=put(s,0,{name:'Two Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''},'library'),three=put(s,0,{name:'Three Rock',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'library');
 E.activate(s,0,b.id,0,null,null,rock.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='look'||s.pending?.mode==='search'){assert(s.pending.ids.includes(two.id));assert(!s.pending.ids.includes(three.id));E.lookDone(s,0,[two.id]);}else if(s.pending?.kind==='choose')E.chooseDone?.(s,0,[rock.id]);else both(s);}
 assert(x.field.some(c=>c.id===two.id),'Two Rock is fetched');assert(!x.field.includes(rock));
}

// H.M.S. Bounty: draws, and takes one extra turn with a Whale (only until it has begun one).
{
 const bounty={name:'H.M.S. Bounty, Unlikely Timeship',type_line:'Legendary Artifact — Spacecraft',mana_cost:'{4}{U}',cmc:5,power:'6',toughness:'5',oracle_text:'When H.M.S. Bounty enters, you may search your library for a Whale card, reveal it, put it into your hand, then shuffle.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It\'s an artifact creature at 8+.)\n8+ | Flying\nWhenever H.M.S. Bounty deals combat damage to a player, draw a card. If you control a Whale and haven\'t begun an extra turn this game, take an extra turn after this one.'};
 auto(bounty);
 const run=(whale,begun)=>{const s=table(),x=s.players[0];const b=put(s,0,bounty,'field',{counters:{charge:8}});if(whale)put(s,0,creature('Whale','{3}',3,3,'','Creature — Whale'));if(begun)x.begunExtraTurn=true;
  const hand=x.hand.length;fight(s,[b.id]);settle(s);return {s,drew:x.hand.length-hand};};
 const a=run(true,false);assert.equal(a.drew,1);assert.equal((a.s.extraTurns||[]).length,1,'extra turn with a Whale');
 assert.equal((run(false,false).s.extraTurns||[]).length,0,'no Whale');
 assert.equal((run(true,true).s.extraTurns||[]).length,0,'already begun an extra turn');
}

// Cursecloth Wrappings: a creature card in your graveyard gains embalm (its mana cost) until end of turn.
{
 const cw={name:'Cursecloth Wrappings',type_line:'Artifact',mana_cost:'{2}{B}{B}',cmc:4,oracle_text:'Zombies you control get +1/+1.\n{T}: Target creature card in your graveyard gains embalm until end of turn. The embalm cost is equal to its mana cost. (Exile that card and pay its embalm cost: Create a token that\'s a copy of it, except it\'s a white Zombie in addition to its other types and has no mana cost. Embalm only as a sorcery.)'};
 auto(cw);
 const s=table(),x=s.players[0];for(let i=0;i<2;i++)put(s,0,forest);
 const w=put(s,0,cw),bear=put(s,0,creature('Grave Bear','{1}{G}',2,2),'graveyard');
 E.activate(s,0,w.id,E.support(w).abilities.findIndex(a=>/embalm/.test(a.text)),bear.id);settle(s);
 const i=E.support(bear).abilities.findIndex(a=>/^Embalm/.test(a.text));assert(i>=0,'the Bear has embalm');
 E.activate(s,0,bear.id,i);settle(s);
 assert(x.field.some(c=>c.token&&/Grave Bear/.test(c.name)),'an embalmed token');assert(x.exile.includes(bear));
 const t=table(),y=t.players[0];const w2=put(t,0,cw),b2=put(t,0,creature('Grave Bear','{1}{G}',2,2),'graveyard');
 E.activate(t,0,w2.id,E.support(w2).abilities.findIndex(a=>/embalm/.test(a.text)),b2.id);settle(t);
 assert(E.support(b2).abilities.some(a=>/^Embalm/.test(a.text)));toUpkeep(t,0);
 assert(!E.support(b2).abilities.some(a=>/^Embalm/.test(a.text)),'embalm ends with the turn');
}

// Ghost Vacuum: exiled creature cards come back as 1/1 Spirits with flying counters.
{
 const gv={name:'Ghost Vacuum',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:'{T}: Exile target card from a graveyard.\n{6}, {T}, Sacrifice this artifact: Put each creature card exiled with this artifact onto the battlefield under your control with a flying counter on it. Each of them is a 1/1 Spirit in addition to its other types. Activate only as a sorcery.'};
 auto(gv);
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const v=put(s,0,gv),ogre=put(s,1,creature('Ogre','{4}',5,5,'','Creature — Ogre'),'graveyard');
 E.activate(s,0,v.id,0,ogre.id);settle(s);assert(s.players[1].exile.includes(ogre));
 v.tapped=false;E.activate(s,0,v.id,1);settle(s);
 assert(x.field.includes(ogre),'the Ogre is mine');assert.equal(E.pw(ogre),1);assert.equal(E.tg(ogre),1);assert(E.has(ogre,'flying'));
 assert(/Spirit/.test(E.sourceTypes?.(ogre)??'Spirit'));assert(!x.field.includes(v));
}

// The Darkness Crystal: opposing nontoken creatures are exiled instead of dying (you gain 2), and can come back under your control.
{
 const dc={name:'The Darkness Crystal',type_line:'Legendary Artifact',mana_cost:'{2}{B}{B}',cmc:4,oracle_text:'Black spells you cast cost {1} less to cast.\nIf a nontoken creature an opponent controls would die, instead exile it and you gain 2 life.\n{4}{B}{B}, {T}: Put target creature card exiled with The Darkness Crystal onto the battlefield tapped under your control with two additional +1/+1 counters on it.'};
 auto(dc);
 const s=table(),x=s.players[0],o=s.players[1];for(let i=0;i<6;i++)put(s,0,land('Swamp','Swamp'));
 const cr=put(s,0,dc),ogre=put(s,1,creature('Ogre','{4}',5,5,'','Creature — Ogre')),mine=put(s,0,creature('Mine','{1}',1,1));
 const life=x.life;ogre.damage=5;mine.damage=1;E.check(s);settle(s);
 assert(o.exile.includes(ogre),'exiled instead');assert.equal(x.life,life+2);assert(x.graveyard.includes(mine),'my creature still dies');
 E.activate(s,0,cr.id,E.support(cr).abilities.findIndex(a=>/exiled with/.test(a.text)));settle(s);
 assert(x.field.includes(ogre));assert(ogre.tapped);assert.equal(ogre.counters['+1/+1'],2);
}

// Wishing Well: a coin counter, then (reflexively) cast a graveyard instant or sorcery with mana value equal to the coin count for free; it is exiled after.
{
 const ww={name:'Wishing Well',type_line:'Artifact',mana_cost:'{3}{U}',cmc:4,oracle_text:'{T}: Put a coin counter on this artifact. When you do, you may cast target instant or sorcery card with mana value equal to the number of coin counters on this artifact from your graveyard without paying its mana cost. If that spell would be put into your graveyard, exile it instead. Activate only as a sorcery.'};
 auto(ww);
 const s=table(),x=s.players[0];const w=put(s,0,ww);
 const one=put(s,0,{name:'Opt One',type_line:'Sorcery',mana_cost:'{U}',cmc:1,oracle_text:'Draw two cards.'},'graveyard');
 const two=put(s,0,{name:'Opt Two',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw a card.'},'graveyard');
 E.activate(s,0,w.id,0);let offered=false;
 for(let k=0;k<15&&(s.pending||s.stack.length);k++){
  if(s.pending?.mode==='castOffer'){offered=true;E.cast(s,0,one.id,null,null,{offer:true});}
  else if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[one.id],'only mana value 1');E.targetDone(s,0,one.id);}
  else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert(offered);assert.equal(w.counters.coin,1);assert.equal(x.hand.length,2,'drew two');assert(x.exile.includes(one),'exiled instead');assert(x.graveyard.includes(two));
}

// Roxanne, Starfall Savant: a tapped Meteorite token (2 damage as it enters); artifact tokens tapped for mana make one more.
{
 const rox={name:'Roxanne, Starfall Savant',type_line:'Legendary Creature — Cat Druid',mana_cost:'{3}{R}{G}',cmc:5,power:'4',toughness:'3',oracle_text:'Whenever Roxanne enters or attacks, create a tapped colorless artifact token named Meteorite with "When this token enters, it deals 2 damage to any target" and "{T}: Add one mana of any color."\nWhenever you tap an artifact token for mana, add one mana of any type that artifact token produced.'};
 auto(rox);
 const s=table(),x=s.players[0],o=s.players[1];for(let i=0;i<3;i++)put(s,0,forest);for(let i=0;i<2;i++)put(s,0,mountain);
 const r=put(s,0,rox,'hand');const life=o.life;E.cast(s,0,r.id);
 for(let k=0;k<20&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes('p1')?'p1':s.pending.ids.find(id=>/^p?1$/.test(id))??s.pending.ids.at(-1));else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 const met=x.field.find(c=>c.name==='Meteorite');assert(met,'a Meteorite');assert(met.token&&met.tapped);
 met.tapped=false;for(const c of x.field)if(E.isLand(c))c.tapped=true;E.check(s);
 assert.deepEqual(E.payment(x,'{U}{B}'),[met.id],'the Meteorite makes two mana');
}

console.log('deck-lab bot 18 ok');
