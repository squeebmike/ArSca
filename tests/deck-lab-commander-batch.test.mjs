// Commander card batches (store, 2026-12-30: "/loop add cards to commander"). Each block plays the real card's text in
// a small game: the card has to work by itself (no manual steps), and do what it says.
import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
const E=new Function(deckLabEngineSource+'return Engine;')();
const land={name:'Forest',type_line:'Basic Land — Forest',oracle_text:'',mana_cost:''};
const legal={commander:'legal'};
function table(){
  const s=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(s,0);
  for(const x of s.players){x.hand=[];x.field=[];x.graveyard=[];}s.phase='main1';s.active=0;s.priority=0;
  let n=0;const put=(p,c,zone='field')=>{const a={...E.clone(c),id:'cb'+(++n),owner:p,tapped:false,sick:false,damage:0,boost:0};s.players[p][zone].push(a);return a;};
  const resolve=()=>{for(let k=0;k<6&&s.stack?.length;k++){E.pass(s,s.priority);}};
  return {s,put,resolve};
}
const card=(name,type_line,oracle_text,extra={})=>({name,type_line,oracle_text,mana_cost:'{0}',cmc:0,layout:'normal',keywords:[],legalities:legal,...extra});
const auto=c=>{const p=E.support(c);assert.notEqual(p.kind,'manual',c.name+' should run by itself: '+(p.line||p.reason));return p;};

// ── Expertise: cast a spell with mana value N or less from your hand for free ──
{
  const sram=card("Sram's Expertise",'Sorcery','Create three 1/1 colorless Servo artifact creature tokens.\nYou may cast a spell with mana value 3 or less from your hand without paying its mana cost.');
  auto(sram);
  const {s,put,resolve}=table();const me=s.players[0];
  const big=put(0,card('Big Thing','Creature — Giant','',{mana_cost:'{5}',cmc:5,power:'5',toughness:'5'}),'hand');
  const bear=put(0,card('Grizzly','Creature — Bear','',{mana_cost:'{1}{G}',cmc:2,power:'2',toughness:'2'}),'hand');
  const spell=put(0,sram,'hand');
  E.cast(s,0,spell.id);resolve();
  if(s.pending)E.lookDone(s,0,[bear.id]);assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,bear.id,null,null,{offer:true});resolve();
  assert(me.field.some(c=>c.name==='Grizzly'),'the 2-drop is cast free');
  assert(me.hand.includes(big),'the 5-drop is over the limit and stays in hand');
  assert.equal(me.field.filter(c=>/Servo/.test(c.name)).length,3);
  console.log("Sram's Expertise: three Servos, then a free spell of mana value 3 or less");
}
// ── Random discard: seeded, so the same game gives the same card every time ──
{
  const wail=card("Specter's Wail",'Sorcery','Target player discards a card at random.');auto(wail);
  const run=()=>{const {s,put,resolve}=table();for(const n of ['A','B','C','D'])put(1,card(n,'Instant','Draw a card.'),'hand');
    const sp=put(0,wail,'hand');E.cast(s,0,sp.id,'player1');if(s.pending?.kind==='target')E.targetDone(s,0,'player1');resolve();
    return {left:s.players[1].hand.map(c=>c.name).join(''),gone:s.players[1].graveyard.map(c=>c.name).join('')};};
  const a=run(),b=run();
  assert.equal(a.left.length,3);assert.equal(a.gone.length,1);assert.deepEqual(a,b,'fixed seed: same discard both times');
  const hymn=card('Each Opp','Sorcery','Each opponent discards a card at random.');auto(hymn);
  const {s,put,resolve}=table();put(1,card('X','Instant','Draw a card.'),'hand');put(1,card('Y','Instant','Draw a card.'),'hand');put(0,card('Mine','Instant','Draw a card.'),'hand');
  const h=put(0,hymn,'hand');E.cast(s,0,h.id);resolve();
  assert.equal(s.players[1].hand.length,1);assert.equal(s.players[0].hand.length,1,'not me');
  console.log('Random discard: target player / each opponent, seeded');
}
// ── Rallying Roar: pump and untap ──
{
  const roar=card('Rallying Roar','Instant','Creatures you control get +1/+1 until end of turn. Untap them.');auto(roar);
  const {s,put,resolve}=table();const a=put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));a.tapped=true;
  const r=put(0,roar,'hand');E.cast(s,0,r.id);resolve();
  assert.equal(a.tapped,false,'untapped');assert.equal(a.boost,1,'+1/+1 until end of turn');
  console.log('Rallying Roar: +1/+1 and untap');
}
// ── Spiteful Blow: two targets, both destroyed ──
{
  const blow=card('Spiteful Blow','Sorcery','Destroy target creature and target land.');auto(blow);
  const {s,put,resolve}=table();const bear=put(1,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));const f=put(1,land);
  const b=put(0,blow,'hand');E.cast(s,0,b.id,[bear.id,f.id]);resolve();
  assert(!s.players[1].field.includes(bear)&&!s.players[1].field.includes(f),'creature and land destroyed');
  console.log('Spiteful Blow: creature and land');
}
// ── Yarok's Wavecrasher: returns ANOTHER creature, never itself ──
{
  const wave=card("Yarok's Wavecrasher",'Creature — Elemental','When this creature enters, return another creature you control to its owner\'s hand.',{power:'4',toughness:'4'});
  wave.oracle_text=wave.oracle_text.replace('this creature','CARDNAME');auto({...wave,oracle_text:"When Yarok's Wavecrasher enters, return another creature you control to its owner's hand."});
  const {s,put,resolve}=table();const elf=put(0,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));
  const w=put(0,{...wave,oracle_text:"When Yarok's Wavecrasher enters, return another creature you control to its owner's hand."},'hand');E.cast(s,0,w.id);resolve();if(s.pending)E.lookDone(s,0,[elf.id]);resolve();
  assert(s.players[0].hand.includes(elf),'the other creature goes back');assert(s.players[0].field.some(c=>c.id===w.id),'itself stays');
  console.log("Yarok's Wavecrasher: returns another creature, keeps itself");
}
// ── Batch 2: Blood Feud (two creatures fight), Mental Agony (discard + life loss) ──
{
  const feud=card('Blood Feud','Sorcery','Target creature fights another target creature.');auto(feud);
  const {s,put,resolve}=table();const big=put(1,card('Ogre','Creature — Ogre','',{power:'4',toughness:'4'}));const small=put(1,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));
  const f=put(0,feud,'hand');E.cast(s,0,f.id,[big.id,small.id]);resolve();
  assert(!s.players[1].field.includes(small),'the 1/1 dies');assert(s.players[1].field.includes(big),'the 4/4 lives');assert.equal(big.damage,1);
  const agony=card('Mental Agony','Sorcery','Target player discards two cards and loses 2 life.');auto(agony);
  const t=table();for(const n of ['A','B','C'])t.put(1,card(n,'Instant','Draw a card.'),'hand');const life=t.s.players[1].life;
  const m=t.put(0,agony,'hand');E.cast(t.s,0,m.id,'player1');t.resolve();if(t.s.pending)E.lookDone(t.s,t.s.pending.controller??1,t.s.pending.ids.slice(0,2));t.resolve();
  assert.equal(t.s.players[1].hand.length,1);assert.equal(t.s.players[1].life,life-2);
  console.log('Blood Feud and Mental Agony');
}
// ── Batch 3: Water Wurm -- +0/+1 only while an opponent controls an Island ──
{
  const wurm=card('Water Wurm','Creature — Wurm','Water Wurm gets +0/+1 as long as an opponent controls an Island.',{power:'2',toughness:'2'});auto(wurm);
  const {s,put}=table();const w=put(0,wurm);
  E.check(s);assert.equal(E.tg(w),2,'no Island yet');
  put(1,{name:'Island',type_line:'Basic Land — Island',oracle_text:'',mana_cost:''});
  E.check(s);assert.equal(E.tg(w),3,'opponent Island');
  const t=table();const w2=t.put(0,wurm);t.put(0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'',mana_cost:''});
  E.check(t.s);assert.equal(E.tg(w2),2,'my own Island does not count');
  console.log('Water Wurm: opponent Island only');
}
// ── Batch 3: Fallow Wurm -- discard a land card or sacrifice it ──
{
  const wurm=card('Fallow Wurm','Creature — Wurm','Trample\nWhen Fallow Wurm enters, sacrifice it unless you discard a land card.',{power:'4',toughness:'4',keywords:['Trample']});auto(wurm);
  const play=(hand,pick)=>{const {s,put,resolve}=table();const extra=hand.map(h=>put(0,h,'hand'));const w=put(0,wurm,'hand');E.cast(s,0,w.id);resolve();
    if(s.pending){assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,[pick(s,extra)]);}resolve();return {s,w,extra};};
  const bolt=card('Bolt','Instant','Draw a card.');
  let r=play([land,bolt],(s,x)=>x[0].id);
  assert(r.s.players[0].field.some(c=>c.id===r.w.id),'kept by discarding the land');assert(r.s.players[0].hand.some(c=>c.id===r.extra[1].id),'the instant is not offered');
  assert(r.s.players[0].graveyard.some(c=>c.id===r.extra[0].id));
  r=play([land],()=> 'sac');assert(!r.s.players[0].field.some(c=>c.id===r.w.id),'chose to sacrifice');
  r=play([bolt],()=>null);assert(!r.s.players[0].field.some(c=>c.id===r.w.id),'no land card: sacrificed');assert.equal(r.s.players[0].hand.length,1);
  console.log('Fallow Wurm: land discard or sacrifice');
}
// ── Batch 4: Carnophage (pay 1 life or tap), Cephalid Looter (target player loots) ──
{
  const carno=card('Carnophage','Creature — Zombie','At the beginning of your upkeep, tap Carnophage unless you pay 1 life.',{power:'2',toughness:'2'});auto(carno);
  const up=pay=>{const {s,put}=table();const c=put(0,carno);s.active=s.priority=1;s.phase='end';s.passes=0;
    for(let k=0;k<40&&!s.pending&&!(s.active===0&&s.phase==='main1');k++){E.pass(s,s.priority);if(!s.pending)E.pass(s,s.priority);}
    assert(s.pending,'upkeep asks');E.lookDone(s,0,pay?['pay']:[]);return {s,c};};
  let r=up(true);assert.equal(r.s.players[0].life,19);assert.equal(r.c.tapped,false);
  r=up(false);assert.equal(r.s.players[0].life,20);assert.equal(r.c.tapped,true);
  const looter=card('Cephalid Looter','Creature — Cephalid Rogue','{T}: Target player draws a card, then discards a card.',{power:'2',toughness:'1'});auto(looter);
  console.log('Carnophage: pay 1 life or tap; Cephalid Looter reads');
}
// ── Batch 5: Arc Lightning -- 3 damage divided among one, two, or three targets, split chosen as it is cast ──
{
  const arc=card('Arc Lightning','Sorcery','Arc Lightning deals 3 damage divided as you choose among one, two, or three targets.');auto(arc);
  const {s,put,resolve}=table();const a=put(1,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));const b=put(1,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));
  const sp=put(0,arc,'hand');E.cast(s,0,sp.id,[a.id,b.id,null]);
  assert.equal(s.pending?.mode,'effectChoice','asks how to divide');
  const pick=s.pending.choices.find(c=>c.label==='1 to Elf, 2 to Bear');assert(pick,s.pending.choices.map(c=>c.label).join(' | '));
  E.lookDone(s,0,[pick.id]);resolve();
  assert(!s.players[1].field.includes(a)&&!s.players[1].field.includes(b),'both die');
  const t=table();const life=t.s.players[1].life;const c2=t.put(0,arc,'hand');E.cast(t.s,0,c2.id,['player1',null,null]);t.resolve();
  assert.equal(t.s.players[1].life,life-3,'one target takes all 3');
  // Bot: lethal to each creature first.
  const u=table();const e2=u.put(0,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));const b2=u.put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));
  const bc=u.put(1,arc,'hand');u.s.active=u.s.priority=1;E.cast(u.s,1,bc.id,[b2.id,e2.id,null]);u.resolve();
  assert(!u.s.players[0].field.includes(e2)&&!u.s.players[0].field.includes(b2),'bot split kills both');
  console.log('Arc Lightning: divide damage on cast (player picks, bot kills first)');
}
// ── Batch 6: Kumano -- a creature it dealt damage to this turn is exiled instead of dying ──
{
  const kumano=card('Kumano, Master Yamabushi','Legendary Creature — Human Shaman','{1}{R}: Kumano, Master Yamabushi deals 1 damage to any target.\nIf a creature dealt damage by Kumano, Master Yamabushi this turn would die, exile it instead.',{power:'4',toughness:'4'});auto(kumano);
  const kill=card('Murder','Instant','Destroy target creature.');
  const {s,put,resolve}=table();const k=put(0,kumano);const elf=put(1,card('Elf','Creature — Elf','',{power:'1',toughness:'2'}));const bear=put(1,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));
  for(let i=0;i<6;i++)put(0,{name:'Mountain',type_line:'Basic Land — Mountain',oracle_text:'',mana_cost:''});
  const ab=E.support(k).abilities.findIndex(a=>/1 damage/.test(a.text||''));assert(ab>=0);
  E.activate(s,0,k.id,ab,elf.id);resolve();assert.equal(elf.damage,1);
  const m=put(0,kill,'hand');E.cast(s,0,m.id,elf.id);resolve();
  assert(s.players[1].exile.some(c=>c.id===elf.id),'the hurt Elf is exiled when destroyed');
  const m2=put(0,kill,'hand');E.cast(s,0,m2.id,bear.id);resolve();
  assert(s.players[1].graveyard.some(c=>c.id===bear.id),'an unhurt Bear goes to the graveyard');
  console.log('Kumano: exiles what it hurt');
}
// ── Batch 7: Sphere of Law (red sources: prevent 2), Protection of the Hekma (opponents' sources: prevent 1) ──
{
  const sphere=card('Sphere of Law','Enchantment','If a red source would deal damage to you, prevent 2 of that damage.');auto(sphere);
  const hekma=card('Protection of the Hekma','Enchantment','If a source an opponent controls would deal damage to you, prevent 1 of that damage.');auto(hekma);
  const bolt=(name,colors)=>card(name,'Instant',name+' deals 3 damage to any target.',{colors,mana_cost:'{0}'});
  const shoot=(mine,colors)=>{const {s,put,resolve}=table();for(const m of mine)put(0,m);const b=put(1,bolt('Zap',colors),'hand');s.active=s.priority=1;E.cast(s,1,b.id,'player0');resolve();return 20-s.players[0].life;};
  assert.equal(shoot([sphere],['R']),1,'red: 3-2');
  assert.equal(shoot([sphere],['B']),3,'black is not stopped');
  assert.equal(shoot([sphere,hekma],['R']),0,'both: 3-2-1');
  assert.equal(shoot([hekma],['B']),2,'any opponent source: 3-1');
  console.log('Spheres: prevent part of the damage');
}
// ── Batch 8: ability-word "instead" (Threshold / Morbid / ...) -- checked as the spell resolves ──
{
  const fate=card('Grizzly Fate','Sorcery','Create two 2/2 green Bear creature tokens.\nThreshold — Create four 2/2 green Bear creature tokens instead if there are seven or more cards in your graveyard.');auto(fate);
  const bears=grave=>{const {s,put,resolve}=table();for(let i=0;i<grave;i++)put(0,card('Old'+i,'Instant','Draw a card.'),'graveyard');const f=put(0,fate,'hand');E.cast(s,0,f.id);resolve();return s.players[0].field.filter(c=>/Bear/.test(c.name)).length;};
  assert.equal(bears(3),2,'no threshold');assert.equal(bears(7),4,'threshold');
  const stench=card('Toxic Stench','Instant','Target nonblack creature gets -1/-1 until end of turn.\nThreshold — If there are seven or more cards in your graveyard, instead destroy that creature. It can\'t be regenerated.');auto(stench);
  const hit=grave=>{const {s,put,resolve}=table();for(let i=0;i<grave;i++)put(0,card('Old'+i,'Instant','Draw a card.'),'graveyard');const ogre=put(1,card('Ogre','Creature — Ogre','',{power:'3',toughness:'3'}));
    const t=put(0,stench,'hand');E.cast(s,0,t.id,ogre.id);resolve();return {alive:s.players[1].field.includes(ogre),boost:ogre.boost||0};};
  assert.deepEqual(hit(0),{alive:true,boost:-1});assert.equal(hit(7).alive,false,'threshold destroys it');
  console.log('Threshold instead: Grizzly Fate, Toxic Stench');
}
// ── Batch 9: abilities a card has only while a condition holds (Threshold, Lieutenant) ──
{
  const arson=card('Pardic Arsonist','Creature — Dwarf Barbarian','Threshold — As long as there are seven or more cards in your graveyard, this creature has "When this creature enters, it deals 3 damage to any target."',{power:'3',toughness:'3'});auto(arson);
  const etb=grave=>{const {s,put,resolve}=table();for(let i=0;i<grave;i++)put(0,card('Old'+i,'Instant','Draw a card.'),'graveyard');const a=put(0,arson,'hand');E.cast(s,0,a.id);resolve();
    if(s.pending?.kind==='target')E.targetDone(s,0,'player1');resolve();return 20-s.players[1].life;};
  assert.equal(etb(2),0,'no threshold: no trigger');assert.equal(etb(7),3,'threshold: 3 damage');
  const kraken=card('Stormsurge Kraken','Creature — Kraken','Hexproof\nLieutenant — As long as you control your commander, this creature gets +2/+2 and has "Whenever this creature becomes blocked, you may draw two cards."',{power:'5',toughness:'5',keywords:['Hexproof']});auto(kraken);
  const {s,put}=table();const k=put(0,kraken);E.check(s);assert.equal(E.pw(k),5,'no commander');
  const cmd=put(0,card('My Commander','Legendary Creature — Human','',{power:'1',toughness:'1'}));cmd.isCommander=true;E.check(s);assert.equal(E.pw(k),7,'with my commander: +2/+2');
  console.log('Threshold ETB and Lieutenant');
}
// ── Batch 10: Inspired (untap triggers) and Heroic triggers that target, on the stack ──
{
  const disciple=card("Sphinx's Disciple",'Creature — Human Wizard','Flying\nInspired — Whenever Sphinx\'s Disciple becomes untapped, draw a card.',{power:'2',toughness:'2',keywords:['Flying']});auto(disciple);
  const {s,put}=table();const d=put(0,disciple);d.tapped=true;const hand=s.players[0].hand.length;
  s.active=s.priority=1;s.phase='end';s.passes=0;
  for(let k=0;k<40&&!(s.active===0&&s.phase==='main1');k++){if(s.pending)E.lookDone(s,s.pending.controller??0,[]);else E.pass(s,s.priority);}
  assert.equal(d.tapped,false);assert.equal(s.players[0].hand.length,hand+2,'untap trigger draw + the draw step');
  const champ=card('Labyrinth Champion','Creature — Human Warrior','Heroic — Whenever you cast a spell that targets Labyrinth Champion, Labyrinth Champion deals 2 damage to any target.',{power:'2',toughness:'2'});auto(champ);
  const t=table();const c=t.put(0,champ);const pump=t.put(0,card('Pump','Instant','Target creature gets +1/+1 until end of turn.'),'hand');
  E.cast(t.s,0,pump.id,c.id);assert.equal(t.s.pending?.kind,'target','heroic trigger asks for its target');E.targetDone(t.s,0,'player1');assert.equal(t.s.stack.length,2,'heroic trigger on the stack above the spell');t.resolve();
  assert.equal(t.s.players[1].life,18,'heroic: 2 damage');assert.equal(c.boost,1);
  console.log('Inspired untap trigger; Heroic with a target');
}
// ── Batch 11: Landfall "If that land is a Mountain ... instead"; "you may have target X ..." ──
{
  const hk=card('Akoum Hellkite','Creature — Dragon','Flying\nLandfall — Whenever a land you control enters, this creature deals 1 damage to any target. If that land is a Mountain, this creature deals 2 damage instead.',{power:'4',toughness:'4',keywords:['Flying']});auto(hk);
  const hit=land=>{const {s,put,resolve}=table();put(0,hk);const l=put(0,card(land,'Basic Land — '+land,''),'hand');E.land(s,0,l.id);
    if(s.pending?.kind==='target')E.targetDone(s,0,'player1');resolve();return 20-s.players[1].life;};
  assert.equal(hit('Forest'),1,'any land: 1');assert.equal(hit('Mountain'),2,'Mountain: 2 instead');
  const crawl=card('Caustic Crawler','Creature — Insect','Landfall — Whenever a land you control enters, you may have target creature get -1/-1 until end of turn.',{power:'4',toughness:'3'});auto(crawl);
  const {s,put,resolve}=table();put(0,crawl);const elf=put(1,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));const l=put(0,card('Forest','Basic Land — Forest',''),'hand');E.land(s,0,l.id);
  assert.equal(s.pending?.kind,'target');E.targetDone(s,0,elf.id);resolve();assert(s.players[1].graveyard.includes(elf),'-1/-1 kills the Elf');
  console.log('Landfall land-type instead; you may have target');
}
// ── Batch 12: Circle of Protection -- the next damage from a chosen red source this turn ──
{
  const cop=card('Circle of Protection: Red','Enchantment','{1}: The next time a red source of your choice would deal damage to you this turn, prevent that damage.');auto(cop);
  const {s,put,resolve}=table();const c=put(0,cop);for(let i=0;i<2;i++)put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));
  const gob=put(1,card('Goblin','Creature — Goblin','',{power:'2',toughness:'2',colors:['R']})),ogre=put(1,card('Ogre','Creature — Ogre','',{power:'3',toughness:'3',colors:['R']}));
  s.active=1;s.priority=0;s.phase='main1';s.passes=0;
  E.activate(s,0,c.id,0);resolve();assert.equal(s.pending?.mode,'effectChoice','two red sources: choose one');E.lookDone(s,0,[ogre.id]);resolve();
  assert.deepEqual(s.players[0].sourceShields.map(w=>w.id),[ogre.id]);
  s.phase='attack';s.priority=1;E.attack(s,1,[ogre.id,gob.id]);
  for(let k=0;k<20&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,0,{});else E.pass(s,s.priority);}
  assert.equal(s.players[0].life,18,'Ogre damage prevented, Goblin hits');
  console.log('Circle of Protection: chosen source');
}
// ── Batch 13: Phyrexian mana in activated ability costs ──
{
  const {s,put,resolve}=table();const gob=put(0,card('Phyrexian Cleric','Creature — Phyrexian Cleric','{1}{B/P}, {T}: Draw a card.',{power:'1',toughness:'1'}));gob.sick=false;
  put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));const hand=s.players[0].hand.length;
  E.activate(s,0,gob.id,0);resolve();assert.equal(s.players[0].life,18,'2 life for {B/P}');assert.equal(s.players[0].hand.length,hand+1);
  const t=table();const g2=t.put(0,card('Phyrexian Cleric','Creature — Phyrexian Cleric','{1}{B/P}, {T}: Draw a card.',{power:'1',toughness:'1'}));g2.sick=false;
  t.put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));t.put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));
  E.activate(t.s,0,g2.id,0);t.resolve();assert.equal(t.s.players[0].life,20,'paid with {B} when it can');
  console.log('Phyrexian mana in ability costs');
}
// ── Batch 14: "you may pay {X}. If you do, ... X ..."; "you may pay {E}. If you do, it gets ..." ──
{
  const vigil=card('Vigil for the Lost','Enchantment','Whenever a creature you control dies, you may pay {X}. If you do, you gain X life.');auto(vigil);
  const {s,put,resolve}=table();put(0,vigil);for(let i=0;i<3;i++)put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));
  const elf=put(0,card('Elf','Creature — Elf','',{power:'1',toughness:'1'}));const bolt=put(1,card('Shock','Instant','Shock deals 2 damage to any target.'),'hand');
  s.priority=1;E.cast(s,1,bolt.id,elf.id);resolve();
  assert.equal(s.pending?.mode,'effectChoice','choose X');assert.deepEqual(s.pending.choices.map(c=>c.id),['x0','x1','x2','x3']);
  E.lookDone(s,0,['x2']);resolve();assert.equal(s.players[0].life,22,'paid {2}: gain 2');
  assert.equal(s.players[0].field.filter(f=>f.tapped).length,2);
  console.log('Pay {X}: Vigil for the Lost');
}
// ── Batch 15: triggers that work from the graveyard ("return this card from your graveyard") ──
{
  const spit=card('Spit Flame','Instant','Spit Flame deals 4 damage to target creature.\nWhenever a Dragon you control enters, you may pay {R}. If you do, return this card from your graveyard to your hand.');auto(spit);
  const {s,put,resolve}=table();const sf=put(0,spit,'graveyard');put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));
  const dr=put(0,card('Whelp','Creature — Dragon','',{power:'2',toughness:'2'}),'hand');E.cast(s,0,dr.id);resolve();
  assert.equal(s.pending?.mode,'payOffer','the graveyard card triggers');E.lookDone(s,0,['pay']);resolve();
  assert(s.players[0].hand.includes(sf),'back to hand');assert(!s.players[0].graveyard.includes(sf));
  const t=table();const live=t.put(0,spit,'hand');const d2=t.put(0,card('Whelp','Creature — Dragon','',{power:'2',toughness:'2'}),'hand');E.cast(t.s,0,d2.id);t.resolve();
  assert.notEqual(t.s.pending?.mode,'payOffer','not from the hand');
  console.log('Graveyard triggers: Spit Flame');
}
// ── Batch 16: upkeep triggers from the graveyard; "When it dies, you may pay ... return it to the battlefield" ──
{
  const pyre=card('Pyre Zombie','Creature — Zombie','At the beginning of your upkeep, if this card is in your graveyard, you may pay {1}{B}{B}. If you do, return it to your hand.\n{1}{R}{R}, Sacrifice Pyre Zombie: Pyre Zombie deals 2 damage to any target.',{power:'2',toughness:'1'});auto(pyre);
  const {s,put}=table();const z=put(0,pyre,'graveyard');for(let i=0;i<3;i++)put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));
  s.active=s.priority=1;s.phase='end';s.passes=0;
  for(let k=0;k<40&&!s.pending&&!(s.active===0&&s.phase==='main1');k++)E.pass(s,s.priority);
  assert.equal(s.pending?.mode,'payOffer','upkeep trigger from the graveyard');E.lookDone(s,0,['pay']);
  for(let k=0;k<10&&s.stack.length;k++)E.pass(s,s.priority);
  assert(s.players[0].hand.includes(z),'Pyre Zombie back in hand');
  const dead=card('Tenacious Dead','Creature — Skeleton Warrior','When Tenacious Dead dies, you may pay {1}{B}. If you do, return it to the battlefield tapped under its owner\'s control.',{power:'1',toughness:'1'});auto(dead);
  const t=table();const d=t.put(0,dead);t.put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));t.put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));
  const shock=t.put(1,card('Shock','Instant','Shock deals 2 damage to any target.'),'hand');t.s.priority=1;E.cast(t.s,1,shock.id,d.id);t.resolve();
  assert.equal(t.s.pending?.mode,'payOffer');E.lookDone(t.s,0,['pay']);t.resolve();
  const back=t.s.players[0].field.find(f=>f.name==='Tenacious Dead');assert(back&&back.tapped,'back tapped');
  console.log('Graveyard upkeep; pay to return on death');
}
// ── Batch 17: "sacrifice it unless you sacrifice / return / discard ..." ──
{
  const rathi=card('Rathi Dragon','Creature — Dragon','Flying\nWhen Rathi Dragon enters, sacrifice it unless you sacrifice two Mountains.',{power:'5',toughness:'5',keywords:['Flying']});auto(rathi);
  const {s,put,resolve}=table();const m1=put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)')),m2=put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)')),m3=put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));
  const d=put(0,rathi,'hand');E.cast(s,0,d.id);resolve();
  assert.equal(s.pending?.mode,'effectChoice');assert(s.pending.ids.includes('sac'));E.lookDone(s,0,[m1.id]);resolve();
  assert.equal(s.pending?.mode,'effectChoice','pick the second Mountain');assert(!s.pending.ids.includes('sac'),'committed');E.lookDone(s,0,[m2.id]);resolve();
  assert(s.players[0].field.some(f=>f.name==='Rathi Dragon'),'kept');assert.equal(s.players[0].field.filter(f=>f.name==='Mountain').length,1);
  const t=table();t.put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));const d2=t.put(0,rathi,'hand');E.cast(t.s,0,d2.id);t.resolve();
  assert(!t.s.players[0].field.some(f=>f.name==='Rathi Dragon'),'one Mountain: sacrificed');
  const hawk=card('Glint Hawk','Creature — Bird','Flying\nWhen Glint Hawk enters, sacrifice it unless you return an artifact you control to its owner\'s hand.',{power:'2',toughness:'2'});auto(hawk);
  const u=table();const art=u.put(0,card('Bauble','Artifact',''));const h=u.put(0,hawk,'hand');E.cast(u.s,0,h.id);u.resolve();E.lookDone(u.s,0,[art.id]);u.resolve();
  assert(u.s.players[0].hand.some(c=>c.name==='Bauble'),'artifact back in hand');assert(u.s.players[0].field.some(f=>f.name==='Glint Hawk'));
  console.log('Sacrifice unless you sacrifice/return');
}
// ── Batch 18: "sacrifice another creature"; "Sacrifice X. If you can't, Y." ──
{
  const lord=card('Lord of the Pit','Creature — Demon','Flying, trample\nAt the beginning of your upkeep, sacrifice a creature other than Lord of the Pit. If you can\'t, Lord of the Pit deals 7 damage to you.',{power:'7',toughness:'7'});auto(lord);
  const run=withFodder=>{const {s,put}=table();put(0,lord);if(withFodder)put(0,card('Grizzly Bears','Creature — Bear','',{power:'2',toughness:'2'}));
   s.active=s.priority=1;s.phase='end';s.passes=0;
   for(let k=0;k<60&&!(s.active===0&&s.phase==='main1');k++){if(s.pending)E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);else E.pass(s,s.priority);}
   return s;};
  const a=run(true);assert(!a.players[0].field.some(f=>f.name==='Grizzly Bears'),'bear sacrificed');assert(a.players[0].field.some(f=>f.name==='Lord of the Pit'),'not itself');assert.equal(a.players[0].life,20);
  const b=run(false);assert.equal(b.players[0].life,13,'7 damage when nothing to sacrifice');
  console.log('Sacrifice another; if you can\'t');
}
// ── Batch 19: "for each other attacking Goblin", "for each land defending player controls" ──
{
  const pile=card('Goblin Piledriver','Creature — Goblin Warrior','Protection from blue\nWhenever Goblin Piledriver attacks, Goblin Piledriver gets +2/+0 until end of turn for each other attacking Goblin.',{power:'1',toughness:'2'});auto(pile);
  const {s,put,resolve}=table();const g=put(0,pile),a=put(0,card('Goblin Guide','Creature — Goblin Scout','',{power:'2',toughness:'2'})),b=put(0,card('Goblin Raider','Creature — Goblin Warrior','',{power:'2',toughness:'1'})),c=put(0,card('Grizzly Bears','Creature — Bear','',{power:'2',toughness:'2'}));
  s.phase='attack';E.attack(s,0,[g.id,a.id,b.id,c.id]);resolve();
  assert.equal(E.pw(s.players[0].field.find(f=>f.id===g.id)),5,'1 + 2×2 Goblins');
  const coast=card('Coastline Marauders','Creature — Human Pirate','Trample\nWhenever Coastline Marauders attacks, it gets +1/+0 until end of turn for each land defending player controls.',{power:'0',toughness:'4'});auto(coast);
  const t=table();const m=t.put(0,coast);for(let i=0;i<3;i++)t.put(1,card('Island','Basic Land — Island','({T}: Add {U}.)'));
  t.s.phase='attack';E.attack(t.s,0,[m.id]);t.resolve();
  assert.equal(E.pw(t.s.players[0].field.find(f=>f.id===m.id)),3,'3 lands');
  console.log('Attack pumps: other attackers, defending player');
}
// ── Batch 20: "you may have CARDNAME deal ...", "you may sacrifice it. If you do" ──
{
  const titan=card('Laccolith Titan','Creature — Beast','Whenever Laccolith Titan becomes blocked, you may have it deal damage equal to its power to target creature. If you do, Laccolith Titan assigns no combat damage this turn.',{power:'6',toughness:'6'});auto(titan);
  const {s,put,resolve}=table();const t=put(0,titan),b=put(1,card('Wall','Creature — Wall','',{power:'0',toughness:'7'})),v=put(1,card('Victim','Creature — Bear','',{power:'2',toughness:'2'}));
  s.phase='attack';E.attack(s,0,[t.id]);let blocked=false;
  for(let k=0;k<40&&s.phase!=='main2';k++){
   if(s.pending){if(String(s.pending.kind).includes('target')||s.pending.mode==='target')E.targetDone(s,0,v.id);else E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);continue;}
   if(s.phase==='block'&&!blocked){blocked=true;E.block(s,1,{[t.id]:[b.id]});continue;}
   E.pass(s,s.priority);}
  assert(!s.players[1].field.some(f=>f.id===v.id),'victim took 6');
  const wall=s.players[1].field.find(f=>f.id===b.id);assert(wall&&!(wall.damage>0),'no combat damage to the wall');
  const shrike=card('Impaler Shrike','Creature — Bird','Flying\nWhenever Impaler Shrike deals combat damage to a player, you may sacrifice it. If you do, draw three cards.',{power:'3',toughness:'1'});auto(shrike);
  console.log('You may have it deal; sacrifice it');
}
// ── Batch 21: "if you cast it from your hand"; search library and/or graveyard for a named card ──
{
  const coal=card('Coal Stoker','Creature — Elemental','When Coal Stoker enters, if you cast it from your hand, add {R}{R}{R}.',{power:'3',toughness:'3',mana_cost:'{3}{R}',cmc:4});auto(coal);
  const troll=card('Feasting Troll King','Creature — Troll Noble','Vigilance, trample\nWhen Feasting Troll King enters, if you cast it from your hand, create three Food tokens.',{power:'7',toughness:'6',mana_cost:'{2}{G}{G}{G}',cmc:5});auto(troll);
  const {s,put,resolve}=table();for(let i=0;i<5;i++)put(0,card('Forest','Basic Land — Forest','({T}: Add {G}.)'));
  const t=put(0,troll,'hand');E.cast(s,0,t.id);resolve();
  assert.equal(s.players[0].field.filter(f=>/Food/.test(f.name)).length,3,'cast from hand: 3 Food');
  const guide=card("Sorin's Guide",'Creature — Vampire','When Sorin\'s Guide enters, you may search your library and/or graveyard for a card named Sorin, Vampire Lord, reveal it, and put it into your hand. If you search your library this way, shuffle.',{power:'2',toughness:'2',mana_cost:'{1}',cmc:1});auto(guide);
  const v=table();v.put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));v.put(0,card('Sorin, Vampire Lord','Legendary Planeswalker — Sorin',''),'graveyard');
  const g=v.put(0,guide,'hand');E.cast(v.s,0,g.id);v.resolve();
  assert(v.s.players[0].hand.some(c=>c.name==='Sorin, Vampire Lord'),'found in the graveyard');
  console.log('Cast from hand; named card from library or graveyard');
}
// ── Batch 22: prevention wordings; "Add X mana of any one color, where X is ..." ──
{
  const smith=card('Argivian Blacksmith','Creature — Human Artificer','{T}: Prevent the next 2 damage that would be dealt to target artifact creature this turn.',{power:'2',toughness:'2'});auto(smith);
  const {s,put,resolve}=table();const b=put(0,smith),golem=put(0,card('Golem','Artifact Creature — Golem','',{power:'3',toughness:'3'}));
  E.activate(s,0,b.id,0,golem.id);resolve();
  const shock=put(1,card('Shock','Instant','Shock deals 2 damage to any target.'),'hand');s.priority=1;E.cast(s,1,shock.id,golem.id);resolve();
  assert(!(s.players[0].field.find(f=>f.id===golem.id).damage>0),'2 prevented');
  const weaver=card('Sanctum Weaver','Enchantment Creature — Dryad','{T}: Add X mana of any one color, where X is the number of enchantments you control.',{power:'0',toughness:'2'});auto(weaver);
  const harabaz=card('Harabaz Druid','Creature — Human Druid Ally','{T}: Add X mana of any one color, where X is the number of Allies you control.',{power:'0',toughness:'1'});auto(harabaz);
  const t=table();const w=t.put(0,weaver);t.put(0,card('Aura','Enchantment',''));const h=t.put(0,harabaz);t.put(0,card('Ally','Creature — Elf Ally','',{power:'1',toughness:'1'}));
  const bear=t.put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2',mana_cost:'{1}{G}{G}',cmc:3}),'hand');E.cast(t.s,0,bear.id);t.resolve();
  assert(t.s.players[0].field.some(f=>f.name==='Bear'),'Harabaz 2 + Weaver 2 pay for {1}{G}{G}');
  console.log('Prevention wordings; X mana of one color');
}
// ── Batch 23: "you may reveal a Dragon card from your hand" reads as behold a Dragon ──
for(const boosted of [false,true]){
  const roar=card('Draconic Roar','Instant','As an additional cost to cast this spell, you may reveal a Dragon card from your hand.\nDraconic Roar deals 3 damage to target creature. If you revealed a Dragon card or controlled a Dragon as you cast this spell, Draconic Roar deals 3 damage to that creature\'s controller.',{mana_cost:'{1}{R}',cmc:2});auto(roar);
  const {s,put,resolve}=table();put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));
  const dragon=put(0,card('Shivan Dragon','Creature — Dragon','Flying',{power:'5',toughness:'5',mana_cost:'{4}{R}{R}',cmc:6}),'hand');
  const bear=put(1,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));const r=put(0,roar,'hand');
  E.cast(s,0,r.id,bear.id,null,boosted?{behold:dragon.id}:{});resolve();
  assert(!s.players[1].field.some(f=>f.id===bear.id));assert.equal(s.players[1].life,boosted?17:20);
}
console.log('Reveal a Dragon = behold');
// ── Batch 24: Gustcloak ("untap it and remove it from combat"); "defending player mills two cards" ──
{
  const gust=card('Gustcloak Runner','Creature — Human Soldier','Whenever Gustcloak Runner becomes blocked, you may untap it and remove it from combat.',{power:'1',toughness:'1'});auto(gust);
  const {s,put}=table();const g=put(0,gust),w=put(1,card('Wall','Creature — Wall','',{power:'3',toughness:'3'}));
  s.phase='attack';E.attack(s,0,[g.id]);let blocked=false;
  for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending){E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);continue;}if(s.phase==='block'&&!blocked){blocked=true;E.block(s,1,{[g.id]:[w.id]});continue;}E.pass(s,s.priority);}
  const me=s.players[0].field.find(f=>f.id===g.id);assert(me,'survives');assert(!me.tapped,'untapped');
  const golem=card('Flint Golem','Artifact Creature — Golem','Whenever Flint Golem becomes blocked, defending player mills three cards.',{power:'2',toughness:'3'});auto(golem);
  const t=table();const f=t.put(0,golem),b=t.put(1,card('Wall','Creature — Wall','',{power:'0',toughness:'4'}));for(let i=0;i<5;i++)t.put(1,card('Card'+i,'Instant',''),'library');
  t.s.phase='attack';E.attack(t.s,0,[f.id]);blocked=false;
  for(let k=0;k<40&&t.s.phase!=='main2';k++){if(t.s.pending){E.lookDone(t.s,t.s.pending.controller,[t.s.pending.ids?.[0]]);continue;}if(t.s.phase==='block'&&!blocked){blocked=true;E.block(t.s,1,{[f.id]:[b.id]});continue;}E.pass(t.s,t.s.priority);}
  assert(t.s.log.includes('Opponent mills 3.'),'defender milled 3');
  console.log('Gustcloak; defending player mills');
}
// ── Batch 25: aura death triggers using the creature's last power/toughness ──
{
  const inv=card('Murder Investigation','Enchantment — Aura','Enchant creature you control\nWhen enchanted creature dies, create X 1/1 white Soldier creature tokens, where X is its power.',{mana_cost:'{1}{W}',cmc:2});auto(inv);
  const {s,put,resolve}=table();const bear=put(0,card('Ogre','Creature — Ogre','',{power:'3',toughness:'3'}));const a=put(0,inv);a.attachedTo=bear.id;
  const bolt=put(1,card('Murder','Instant','Destroy target creature.'),'hand');s.priority=1;E.cast(s,1,bolt.id,bear.id);resolve();
  assert.equal(s.players[0].field.filter(f=>f.name==='Soldier'||/Soldier/.test(f.type_line||'')).length,3,'3 Soldiers');
  console.log('Aura death: X = its power');
}
// ── Batch 26: "The first artifact spell you cast each turn costs {1} less" (Artificer Class) ──
{
  const {s,put,resolve}=table();
  const cls=E.support({name:'Artificer Class',layout:'class',type_line:'Enchantment — Class',mana_cost:'{U}',oracle_text:'(Gain the next level as a sorcery to add its ability.)\nThe first artifact spell you cast each turn costs {1} less to cast.\n{1}{U}: Level 2\nWhen this Class becomes level 2, reveal cards from the top of your library until you reveal an artifact card. Put that card into your hand and the rest on the bottom of your library in a random order.\n{5}{U}: Level 3\nAt the beginning of your end step, create a token that\'s a copy of target artifact you control.'});
  assert.notEqual(cls.kind,'manual');
  put(0,{...card('Artificer Class','Enchantment — Class','(Gain the next level as a sorcery to add its ability.)\nThe first artifact spell you cast each turn costs {1} less to cast.\n{1}{U}: Level 2\nWhen this Class becomes level 2, reveal cards from the top of your library until you reveal an artifact card. Put that card into your hand and the rest on the bottom of your library in a random order.\n{5}{U}: Level 3\nAt the beginning of your end step, create a token that\'s a copy of target artifact you control.'),layout:'class'});
  put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));
  const a1=put(0,card('Rock','Artifact','',{mana_cost:'{2}',cmc:2}),'hand'),a2=put(0,card('Stone','Artifact','',{mana_cost:'{2}',cmc:2}),'hand');
  E.cast(s,0,a1.id);resolve();assert(s.players[0].field.some(f=>f.name==='Rock'),'first artifact costs {1}');
  assert.throws(()=>E.cast(s,0,a2.id),'second artifact pays full {2} with one Island left');
  console.log('First artifact spell each turn costs less');
}
// ── Batch 27: "that player discards a card at random" (Hypnotic Specter, Bottomless Pit) ──
{
  const spec=card('Hypnotic Specter','Creature — Specter','Flying\nWhenever Hypnotic Specter deals damage to an opponent, that player discards a card at random.',{power:'2',toughness:'2'});auto(spec);
  const {s,put}=table();const c=put(0,spec);c.summoningSick=false;c.sick=false;
  for(let i=0;i<3;i++)put(1,card('Filler'+i,'Instant','Draw a card.'),'hand');
  const before=s.players[1].hand.length;
  s.phase='attack';E.attack(s,0,[c.id]);
  for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending){E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);continue;}if(s.phase==='block'){E.block(s,1,{});continue;}E.pass(s,s.priority);}
  assert.equal(s.players[1].hand.length,before-1,'opponent discarded one at random');
  console.log('Hypnotic Specter: random discard');
}
// ── Batch 28: "that player/opponent X" read as target player X aimed at the damaged player ──
{
  const gm=card('Graveblade Marauder','Creature — Human Warrior','Deathtouch\nWhenever Graveblade Marauder deals combat damage to a player, that player loses life equal to the number of creature cards in your graveyard.',{power:'1',toughness:'4'});auto(gm);
  const {s,put}=table();const c=put(0,gm);c.summoningSick=false;c.sick=false;
  for(let i=0;i<3;i++)put(0,card('Dead'+i,'Creature — Zombie','',{power:'1',toughness:'1'}),'graveyard');
  s.phase='attack';E.attack(s,0,[c.id]);
  for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending){E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);continue;}if(s.phase==='block'){E.block(s,1,{});continue;}E.pass(s,s.priority);}
  assert.equal(s.players[1].life,20-1-3,'1 combat + 3 life loss');
  console.log('That player: target player reading');
}
// ── Batch 29: "Each opponent X" read once per opponent (Mindleech Ghoul) ──
{
  const gh=card('Mindleech Ghoul','Creature — Zombie','When Mindleech Ghoul enters, each opponent exiles a card from their hand.',{power:'2',toughness:'2',mana_cost:'{1}{B}',cmc:2});auto(gh);
  const {s,put,resolve}=table();put(1,card('Shock','Instant','Shock deals 2 damage to any target.'),'hand');put(1,card('Opt','Instant','Draw a card.'),'hand');
  for(let i=0;i<2;i++)put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));
  const h=put(0,gh,'hand');E.cast(s,0,h.id);resolve();
  for(let k=0;k<5&&s.pending;k++)E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);
  assert.equal(s.players[1].hand.length,1,'opponent exiled one card from hand');assert.equal(s.players[1].exile.length,1);
  console.log('Each opponent: per-opponent reading');
}
// ── Batch 30: "Each player X" read once per player (Centaur Peacemaker, Ichor Rats) ──
{
  const cp=card('Centaur Peacemaker','Creature — Centaur Cleric','When Centaur Peacemaker enters, each player gains 4 life.',{power:'3',toughness:'3',mana_cost:'{1}{G}{W}',cmc:3});auto(cp);
  const {s,put,resolve}=table();put(0,card('Forest','Basic Land — Forest','({T}: Add {G}.)'));put(0,card('Forest','Basic Land — Forest','({T}: Add {G}.)'));put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));
  const h=put(0,cp,'hand');E.cast(s,0,h.id);resolve();
  assert.equal(s.players[0].life,24);assert.equal(s.players[1].life,24);
  console.log('Each player: per-player reading');
}
// ── Batch 31: "Its controller discards a card" after a targeted destroy (Assassin's Strike) ──
{
  const as=card("Assassin's Strike",'Sorcery','Destroy target creature. Its controller discards a card.',{mana_cost:'{4}{B}{B}',cmc:6});auto(as);
  const {s,put,resolve}=table();const bear=put(1,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));put(1,card('Opt','Instant','Draw a card.'),'hand');
  for(let i=0;i<6;i++)put(0,card('Swamp','Basic Land — Swamp','({T}: Add {B}.)'));
  const h=put(0,as,'hand');E.cast(s,0,h.id,bear.id);resolve();
  for(let k=0;k<5&&s.pending;k++)E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);
  assert(!s.players[1].field.includes(bear),'destroyed');assert.equal(s.players[1].hand.length,0,'its controller discarded');
  console.log("Its controller: you-reading done by that controller");
}
// ── Batch 32: "target opponent X" uses the "target player X" reading (Soldevi Steam Beast) ──
{
  const sb=card('Soldevi Steam Beast','Artifact Creature — Beast','When Soldevi Steam Beast enters, target opponent gains 2 life.',{power:'4',toughness:'4',mana_cost:'{5}',cmc:5});auto(sb);
  const {s,put,resolve}=table();for(let i=0;i<5;i++)put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));
  const h=put(0,sb,'hand');E.cast(s,0,h.id);resolve();for(let k=0;k<5&&s.pending;k++){const pd=s.pending;if(pd.kind==='target'||pd.targets)E.targetDone?.(s,pd.controller,'player1');else break;}
  resolve();assert.equal(s.players[1].life,22,'opponent gained 2');assert.equal(s.players[0].life,20);
  console.log('Target opponent: target player reading');
}
// ── Batch 33: "You gain life equal to the life lost this way" after each opponent loses life ──
{
  const bc=card('Bubbling Cauldron','Artifact','{1}, {T}: Each opponent loses 4 life. You gain life equal to the life lost this way.',{mana_cost:'{2}',cmc:2});
  const {s,put,resolve}=table();const c=put(0,bc);put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));
  E.activate(s,0,c.id,0);resolve();
  assert.equal(s.players[1].life,16);assert.equal(s.players[0].life,24,'gained the 4 lost');
  console.log('Life lost this way');
}
// ── Batch 34: bare "sacrifice a Goblin" (Puppet Conjurer-style upkeep) ──
{
  const pc=card('Goblin Boss','Creature — Goblin','When Goblin Boss enters, sacrifice a Goblin.',{power:'2',toughness:'2',mana_cost:'{1}',cmc:1});auto(pc);
  const {s,put,resolve}=table();put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));const g=put(0,card('Goblin Grunt','Creature — Goblin','',{power:'1',toughness:'1'}));put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));
  const h=put(0,pc,'hand');E.cast(s,0,h.id);resolve();for(let k=0;k<5&&s.pending;k++)E.lookDone(s,s.pending.controller,[g.id]);
  const goblins=s.players[0].field.filter(f=>/Goblin/.test(f.type_line||''));assert.equal(goblins.length,1,'one Goblin sacrificed');assert(s.players[0].field.some(f=>f.name==='Bear'),'non-Goblin stays');
  console.log('Bare sacrifice a Goblin');
}
// ── Batch 35: "Reveal the top four... Put all Goblin cards revealed this way into your hand" (Goblin Ringleader) ──
{
  const gr=card('Goblin Ringleader','Creature — Goblin','Haste\nWhen Goblin Ringleader enters, reveal the top four cards of your library. Put all Goblin cards revealed this way into your hand and the rest on the bottom of your library in any order.',{power:'2',toughness:'1',mana_cost:'{3}{R}',cmc:4});auto(gr);
  const {s,put,resolve}=table();for(let i=0;i<4;i++)put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));
  s.players[0].library.length=0;
  for(const [n,t] of [['Gob A','Creature — Goblin'],['Elf','Creature — Elf'],['Gob B','Creature — Goblin'],['Rock','Artifact'],['Deep','Instant']])put(0,card(n,t,''),'library');
  const h=put(0,gr,'hand');E.cast(s,0,h.id);resolve();
  for(let k=0;k<5&&s.pending;k++)E.lookDone(s,s.pending.controller,s.pending.ids);
  const names=s.players[0].hand.map(c=>c.name).sort();assert.deepEqual(names,['Gob A','Gob B']);
  assert.equal(s.players[0].library[0].name,'Deep','unrevealed card stays on top');assert.equal(s.players[0].library.length,3);
  console.log('Reveal top N, take all of a type');
}
// ── Batch 35b: "sacrifice it unless {U} was spent to cast it" (Azorius Herald) ──
{
  const ah=card('Azorius Herald','Creature — Spirit','Azorius Herald can\'t be blocked.\nWhen Azorius Herald enters, you gain 4 life.\nWhen Azorius Herald enters, sacrifice it unless {U} was spent to cast it.',{power:'2',toughness:'1',mana_cost:'{2}{W}',cmc:3});auto(ah);
  const a=table();for(let i=0;i<3;i++)a.put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));
  const h=a.put(0,ah,'hand');E.cast(a.s,0,h.id);a.resolve();a.resolve();a.resolve();
  assert(!a.s.players[0].field.some(f=>f.name==='Azorius Herald'),'no blue: sacrificed');
  const b=table();b.put(0,card('Plains','Basic Land — Plains','({T}: Add {W}.)'));b.put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));b.put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));
  const h2=b.put(0,ah,'hand');E.cast(b.s,0,h2.id);b.resolve();b.resolve();b.resolve();
  assert(b.s.players[0].field.some(f=>f.name==='Azorius Herald'),'blue spent: stays');
  console.log('Sacrifice unless {U} was spent');
}
// ── Batch 37: "attacking Warriors get +1/+1 until end of turn" (Blaring Captain) ──
{
  const bc=card('Blaring Captain','Creature — Human Warrior','Whenever Blaring Captain attacks, attacking Warriors get +1/+1 until end of turn.',{power:'2',toughness:'2'});auto(bc);
  const {s,put}=table();const c=put(0,bc),w=put(0,card('Grunt','Creature — Orc Warrior','',{power:'1',toughness:'1'})),b=put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));
  s.phase='attack';E.attack(s,0,[c.id,w.id,b.id]);
  for(let k=0;k<6&&s.phase!=='block';k++){if(s.pending){E.lookDone(s,s.pending.controller,[s.pending.ids?.[0]]);continue;}E.pass(s,s.priority);}
  assert.equal(E.pw(s.players[0].field.find(f=>f.id===w.id)),2,'attacking Warrior pumped');assert.equal(E.pw(s.players[0].field.find(f=>f.id===b.id)),2,'Bear not pumped');
  console.log('Attacking Warriors get +1/+1');
}
// ── Batch 38: "Discard a card at random" as an activation cost (Ogre Shaman) ──
{
  const os=card('Ogre Shaman','Creature — Ogre Shaman','{2}, Discard a card at random: Ogre Shaman deals 2 damage to any target.',{power:'3',toughness:'3'});auto(os);
  const {s,put,resolve}=table();const c=put(0,os);put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));
  put(0,card('A','Instant',''),'hand');put(0,card('B','Instant',''),'hand');
  E.activate(s,0,c.id,0,'player1');resolve();
  assert.equal(s.players[1].life,18);assert.equal(s.players[0].hand.length,1,'one card discarded at random');assert.equal(s.players[0].graveyard.length,1);
  console.log('Random discard activation cost');
}
// ── Batch 39: "Return a land you control to its owner's hand" as a cost (Soratami Mindsweeper) ──
{
  const sm=card('Soratami Mindsweeper','Creature — Moonfolk Wizard',"Flying\n{2}, Return a land you control to its owner's hand: Target player mills two cards.",{power:'2',toughness:'1'});auto(sm);
  const {s,put,resolve}=table();const c=put(0,sm);const l1=put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));put(0,card('Wastes','Basic Land','({T}: Add {C}.)'));
  for(let i=0;i<5;i++)put(1,card('Lib'+i,'Instant',''),'library');
  E.activate(s,0,c.id,0,'player1',null,[l1.id]);if(s.pending)E.lookDone(s,0,[l1.id]);resolve();
  assert.equal(s.players[1].graveyard.length,2,'milled two');assert.ok(s.players[0].hand.some(h=>h.name==='Wastes'),'land returned to hand');
  console.log('Return a land as a cost');
}
// ── Batch 40: "Remove an oil counter from CARDNAME" as a cost (Glistener Seer) ──
{
  const gs=card('Glistener Seer','Creature — Phyrexian Advisor','Glistener Seer enters with three oil counters on it.\n{T}, Remove an oil counter from Glistener Seer: Scry 1.',{power:'2',toughness:'3'});auto(gs);
  const {s,put,resolve}=table();const c=put(0,gs);c.counters={oil:3};c.sick=false;
  for(let i=0;i<3;i++)put(0,card('Lib'+i,'Instant',''),'library');
  E.activate(s,0,c.id,0);resolve();if(s.pending)E.lookDone(s,0,[]);
  assert.equal(s.players[0].field.find(f=>f.id===c.id).counters.oil,2,'one oil counter removed');
  console.log('Remove an oil counter as a cost');
}
// ── Batch 41: "{1}{U}, Discard two cards: Return this card from your graveyard to the battlefield tapped." (Stitchwing Skaab) ──
{
  const sk=card('Stitchwing Skaab','Creature — Zombie Horror','Flying\n{1}{U}, Discard two cards: Return this card from your graveyard to the battlefield tapped.',{power:'3',toughness:'1'});auto(sk);
  const {s,put}=table();const c=put(0,sk,'graveyard');put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));
  const h1=put(0,card('A','Instant',''),'hand'),h2=put(0,card('B','Instant',''),'hand');
  E.activate(s,0,c.id,0,null,null,[h1.id,h2.id]);if(s.pending)E.lookDone(s,0,[h1.id,h2.id]);for(let k=0;k<4&&s.stack.length;k++)E.pass(s,s.priority);
  const f=s.players[0].field.find(x=>x.name==='Stitchwing Skaab');assert.ok(f&&f.tapped,'returned tapped');assert.equal(s.players[0].hand.length,0);
  console.log('Discard two: return from graveyard');
}
// ── Batch 42: a quoted activated ability granted until end of turn (Lightning Volley) ──
{
  const lv=card('Lightning Volley','Instant','Until end of turn, creatures you control gain "{T}: This creature deals 1 damage to any target."',{mana_cost:'{3}{R}'});auto(lv);
  const {s,put,resolve}=table();const b=put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));b.sick=false;const h=put(0,lv,'hand');
  for(let i=0;i<4;i++)put(0,card('Mountain','Basic Land — Mountain','({T}: Add {R}.)'));
  E.cast(s,0,h.id,null);resolve();
  const i=E.support(s.players[0].field.find(f=>f.id===b.id)).abilities.findIndex(a=>/deals 1 damage/.test(a.text));assert.ok(i>=0,'granted ability');
  E.activate(s,0,b.id,i,'player1');resolve();assert.equal(s.players[1].life,19);
  console.log('Granted activated ability until end of turn');
}
// ── Batch 43: subtype groups gain a quoted activated ability (Psychic Trance, Furystoke Giant) ──
{
  const pt=card('Psychic Trance','Instant','Until end of turn, Wizards you control gain "{T}: Counter target spell."',{mana_cost:'{2}{U}{U}'});auto(pt);
  const {s,put,resolve}=table();const w=put(0,card('Mage','Creature — Human Wizard','',{power:'1',toughness:'1'})),b=put(0,card('Bear','Creature — Bear','',{power:'2',toughness:'2'}));const h=put(0,pt,'hand');
  for(let i=0;i<4;i++)put(0,card('Island','Basic Land — Island','({T}: Add {U}.)'));
  E.cast(s,0,h.id,null);resolve();
  const has=id=>E.support(s.players[0].field.find(f=>f.id===id)).abilities.some(a=>/Counter target spell/.test(a.text));
  assert.ok(has(w.id),'Wizard gains it');assert.ok(!has(b.id),'Bear does not');
  console.log('Wizards you control gain an ability');
}
