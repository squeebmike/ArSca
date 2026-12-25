import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 14: mana-lane cards.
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
const settle=s=>{for(let i=0;i<20&&s.stack.length&&!s.pending;i++)both(s);};

// Three Tree City: mana equal to the number of creatures you control of the chosen type.
{
 const city={name:'Three Tree City',type_line:'Legendary Land',mana_cost:'',oracle_text:'As Three Tree City enters, choose a creature type.\n{T}: Add {C}.\n{2}, {T}: Choose a color. Add an amount of mana of that color equal to the number of creatures you control of the chosen type.'};
 auto(city);
 const s=table(),x=s.players[0];const c=put(s,0,city,'field',{chosenType:'Elf'});put(s,0,forest);put(s,0,forest);
 put(s,0,creature('A','{1}',1,1));put(s,0,creature('B','{1}',1,1));put(s,0,creature('C','{1}',1,1));put(s,0,creature('G','{1}',1,1,'','Creature — Goblin'));
 E.activate(s,0,c.id,ab(c,/Choose a color/));settle(s);if(s.pending?.ids)E.lookDone(s,0,['G']);settle(s);
 assert.equal((x.pool||[]).filter(u=>u.cols.join('')==='G').length,3,'three Elves');
}

// Lifecraft Engine: crewed Vehicles are the chosen type; other creatures of that type get +1/+1.
{
 const eng={name:'Lifecraft Engine',type_line:'Artifact — Vehicle',mana_cost:'{3}',power:'3',toughness:'3',oracle_text:'As this Vehicle enters, choose a creature type.\nVehicle creatures you control are the chosen creature type in addition to their other types.\nEach creature you control of the chosen type other than this Vehicle gets +1/+1.\nCrew 3'};
 auto(eng);assert(E.support(eng).hooks.some(h=>h.on==='vehicleChosen'));
 const s=table(),x=s.players[0];const e=put(s,0,eng,'field',{chosenType:'Elf'});const elf=put(s,0,creature('Elf','{1}',1,1));const gob=put(s,0,creature('Gob','{1}',1,1,'','Creature — Goblin'));
 const cart=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{1}',power:'2',toughness:'2',oracle_text:'Crew 1'},'field',{crewed:true});
 E.check(s);assert.equal(E.pw(elf),2);assert.equal(E.pw(gob),1);assert.equal(E.pw(cart),3,'the crewed Cart is an Elf too');
}

// Gathering Stone: spells of the chosen type cost {1} less; the upkeep look takes a card of that type, else may mill it.
{
 const stone={name:'Gathering Stone',type_line:'Artifact',mana_cost:'{4}',oracle_text:"As this artifact enters, choose a creature type.\nSpells you cast of the chosen type cost {1} less to cast.\nWhen this artifact enters and at the beginning of your upkeep, look at the top card of your library. If it's a card of the chosen type, you may reveal it and put it into your hand. If you don't put the card into your hand, you may put it into your graveyard."};
 auto(stone);assert.equal(E.support(stone).reduce.n,1);
 const s=table(),x=s.players[0];put(s,0,stone,'field',{chosenType:'Elf'});
 const elf=put(s,0,creature('Llanowar Elf','{1}{G}',1,1),'library');x.library.unshift(x.library.pop());
 toUpkeep(s,0);settle(s);
 assert(x.hand.some(c=>c.id===elf.id),'the Elf goes to hand');
 const t=table(),y=t.players[0];put(t,0,stone,'field',{chosenType:'Elf'});const before=y.library.length;
 t.active=t.priority=1;t.phase='end';t.passes=0;for(let k=0;k<40&&!t.pending;k++)both(t);
 assert.match(t.pending?.name||'',/Surveil 1/,'a Forest on top offers the surveil choice');E.lookDone(t,0,t.pending.ids.slice());
 assert.equal(y.library.length,before-1,'the top card was put into the graveyard');
}

// Rimefire Torque: a permanent of the chosen type entering adds a charge counter.
{
 const tq={name:'Rimefire Torque',type_line:'Artifact',mana_cost:'{1}{U}',oracle_text:'As this artifact enters, choose a creature type.\nWhenever a permanent you control of the chosen type enters, put a charge counter on this artifact.\n{T}, Remove three charge counters from this artifact: When you next cast an instant or sorcery spell this turn, copy it. You may choose new targets for the copy.'};
 auto(tq);
 const s=table(),x=s.players[0];const t=put(s,0,tq,'field',{chosenType:'Elf'});put(s,0,forest);put(s,0,forest);
 const elf=put(s,0,creature('Elf','{1}',1,1),'hand');const gob=put(s,0,creature('Gob','{1}',1,1,'','Creature — Goblin'),'hand');
 E.cast(s,0,elf.id,null);settle(s);E.cast(s,0,gob.id,null);settle(s);
 assert.equal(t.counters?.charge,1,'only the Elf counts');
}

// Virtue of Strength: your basic lands make three times as much mana; opponents' do not.
{
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,{name:'Virtue of Strength',type_line:'Enchantment',mana_cost:'{5}{G}{G}',oracle_text:'If you tap a basic land for mana, it produces three times as much of that mana instead.'});
 put(s,0,forest);put(s,1,forest);E.check(s);
 assert(E.payment(x,'{G}{G}{G}'));assert(!E.payment(x,'{G}{G}{G}{G}'));assert(!E.payment(y,'{G}{G}'));
}

// Ronin, Shadow Stalker: pay 2 life for two mana of one color, only for Equipment; once each turn.
{
 const ronin=creature('Ronin, Shadow Stalker','{2}{B}',3,2,'Pay 2 life: Add two mana of any one color. Spend this mana only to cast Equipment spells or activate equip abilities. Activate only once each turn.\n{T}, Sacrifice an Equipment attached to Ronin: Target creature gets -4/-4 until end of turn. Activate only as a sorcery.','Legendary Creature — Human Rogue Hero');
 auto(ronin);
 const s=table(),x=s.players[0];const r=put(s,0,ronin);const life=x.life;
 E.activate(s,0,r.id,ab(r,/Pay 2 life/));if(s.pending)E.lookDone(s,0,['B']);settle(s);
 assert.equal(x.life,life-2);assert.equal((x.pool||[]).filter(u=>u.restriction==='typesrc:Equipment'&&u.cols.includes('B')).length,2);
 assert.throws(()=>E.activate(s,0,r.id,ab(r,/Pay 2 life/)),'only once each turn');
 const spell=put(s,0,{name:'Pool Test',type_line:'Sorcery',mana_cost:'{B}',oracle_text:'Draw a card.'},'hand');assert.throws(()=>E.cast(s,0,spell.id));
 const g=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{2}',oracle_text:'Equipped creature gets +1/+1.\nEquip {1}'},'hand');E.cast(s,0,g.id);settle(s);
 assert(x.field.some(c=>c.id===g.id),'the Equipment is cast with Ronin mana');
}

// Mjölnir, Hammer of Thor: equip only worthy creatures; equipped creature deals double damage.
{
 const mj={name:'Mjölnir, Hammer of Thor',type_line:'Legendary Artifact — Equipment',mana_cost:'{3}{R}',oracle_text:"When Mjölnir enters, it deals 4 damage to up to one target creature.\nDouble all damage equipped creature would deal.\nEquip worthy {1} (A creature is worthy if it's a legendary non-Villain that's red and/or white.)\n{2}{R}, Discard this card: It deals 2 damage to each creature."};
 auto(mj);
 const s=table(),x=s.players[0],y=s.players[1];const m=put(s,0,mj);put(s,0,mountain);put(s,0,mountain);
 const thor=put(s,0,creature('Thor','{R}',3,3,'','Legendary Creature — God Hero'),'field',{mana_cost:'{R}'});
 const loki=put(s,0,creature('Loki','{R}',3,3,'','Legendary Creature — God Villain'),'field',{mana_cost:'{R}'});
 const grunt=put(s,0,creature('Grunt','{R}',3,3,'','Creature — Human'),'field',{mana_cost:'{R}'});
 const i=ab(m,/Equip worthy/);assert(i>=0);
 assert.throws(()=>E.activate(s,0,m.id,i,loki.id));assert.throws(()=>E.activate(s,0,m.id,i,grunt.id));
 E.activate(s,0,m.id,i,thor.id);settle(s);assert.equal(m.attachedTo,thor.id);
 const life=y.life;fight(s,[thor.id]);assert.equal(y.life,life-6,'3 power, doubled');
}

// The Vision: each mode can be chosen only once each turn.
{
 const vis={name:'The Vision',type_line:'Legendary Artifact Creature — Robot Hero',mana_cost:'{4}',power:'3',toughness:'3',oracle_text:"Flying, vigilance\nWhenever you cast a noncreature spell, choose one that hasn't been chosen this turn —\n• Solar Beam — The Vision gains double strike until end of turn.\n• Density Control — The Vision gains indestructible until end of turn.\n• Technopathy — Draw a card."};
 auto(vis);
 const s=table(),x=s.players[0];const v=put(s,0,vis);
 const seen=[];
 for(let k=0;k<4;k++){const sp=put(s,0,{name:'Cantrip '+k,type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 1 life.'},'hand');E.cast(s,0,sp.id);
  for(let j=0;j<10&&(s.stack.length||s.pending);j++){if(s.pending?.mode==='effectChoice'){seen.push(s.pending.ids.length);E.lookDone(s,0,[s.pending.ids[0]]);}else both(s);}}
 assert.deepEqual(seen,[3,2],'three modes, then two; the last one is taken without a prompt');
 assert(E.has(v,'double strike')&&E.has(v,'indestructible'));
}

// V'Ger, the Intruder: "Look at target opponent's hand, then draw a card."
{
 const vg={name:"V'Ger, the Intruder",type_line:'Legendary Artifact Creature — Construct',mana_cost:'{0}',power:'7',toughness:'7',oracle_text:"Flying\nWhenever V'Ger enters or attacks, choose one —\n• Look at target opponent's hand, then draw a card.\n• Creatures your opponents control get -1/-0 until your next turn."};
 auto(vg);
 const s=table(),x=s.players[0];const v=put(s,0,vg,'hand');x.library.push(E.clone(forest));const hand=x.hand.length;
 E.cast(s,0,v.id);const modes=[];
 for(let j=0;j<12&&(s.stack.length||s.pending);j++){if(s.pending?.mode==='effectChoice'){modes.push(s.pending.ids.length);E.lookDone(s,0,['0']);}else if(s.pending?.mode==='viewHand')E.lookDone(s,0,[]);else if(s.pending)break;else both(s);}
 assert.deepEqual(modes,[2]);assert.equal(x.hand.length,hand,'V\u2019Ger left the hand and a card was drawn');
}

// Northampton Farm: exile creatures you own, then sacrifice it to return one and put the rest into hand.
{
 const farm={name:'Northampton Farm',type_line:'Land',mana_cost:'',oracle_text:"{T}: Add {C}.\n{1}, {T}: Exile target creature you own.\n{2}, {T}, Sacrifice this land: Return a creature card exiled with this land to the battlefield under your control. Return each other card exiled with this land to its owner's hand."};
 auto(farm);
 const s=table(),x=s.players[0];const f=put(s,0,farm);for(let k=0;k<3;k++)put(s,0,forest);
 const a=put(s,0,creature('Big','{3}',3,3),'field',{cmc:3});const b=put(s,0,creature('Small','{1}',1,1),'field',{cmc:1});const opp=put(s,1,creature('Theirs','{1}',1,1));
 const ex=ab(f,/Exile target creature you own/);
 assert.throws(()=>E.activate(s,0,f.id,ex,opp.id),'not a creature you own');
 E.activate(s,0,f.id,ex,a.id);settle(s);assert(x.exile.includes(a));
 f.tapped=false;s.players[0].field.filter(c=>c.name==='Forest').forEach(c=>c.tapped=false);
 E.activate(s,0,f.id,ex,b.id);settle(s);assert(x.exile.includes(b));
 f.tapped=false;s.players[0].field.filter(c=>c.name==='Forest').forEach(c=>c.tapped=false);put(s,0,forest);
 E.activate(s,0,f.id,ab(f,/Sacrifice/));for(let j=0;j<8&&(s.stack.length||s.pending);j++){if(s.pending?.mode==='effectChoice'){assert.equal(s.pending.ids.length,2);E.lookDone(s,0,[b.id]);}else both(s);}
 assert(x.field.some(c=>c.id===b.id),'the chosen creature returns');assert(x.hand.some(c=>c.id===a.id),'the other goes to hand');assert(!x.field.includes(f));
}

// The Millennium Calendar: time counters per permanent untapped in your untap step; doubling; 1,000 ends the game.
{
 const cal={name:'The Millennium Calendar',type_line:'Legendary Artifact',mana_cost:'{1}',oracle_text:'Whenever you untap one or more permanents during your untap step, put that many time counters on The Millennium Calendar.\n{2}, {T}: Double the number of time counters on The Millennium Calendar.\nWhen there are 1,000 or more time counters on The Millennium Calendar, sacrifice it and each opponent loses 1,000 life.'};
 auto(cal);
 const s=table(),x=s.players[0],y=s.players[1];const c=put(s,0,cal);const f1=put(s,0,forest,'field',{tapped:true});put(s,0,forest,'field',{tapped:true});put(s,0,forest);
 toUpkeep(s,0);assert.equal(c.counters?.time,2,'two permanents untapped');
 c.counters.time=600;E.activate(s,0,c.id,ab(c,/Double/));settle(s);settle(s);
 assert(!x.field.includes(c),'sacrificed at 1,000 or more');assert(y.life<=0||s.result,'the opponent loses 1,000 life');
}

// Pinnacle Starcage: exiles cheap artifacts and creatures until it leaves; its big ability makes Robots.
{
 const cage={name:'Pinnacle Starcage',type_line:'Artifact',mana_cost:'{1}{W}{W}',cmc:3,oracle_text:"When this artifact enters, exile all artifacts and creatures with mana value 2 or less until this artifact leaves the battlefield.\n{6}{W}{W}: Put each card exiled with this artifact into its owner's graveyard, then create a 2/2 colorless Robot artifact creature token for each card put into a graveyard this way. Sacrifice this artifact."};
 auto(cage);
 const s=table(),x=s.players[0],y=s.players[1];
 const small=put(s,1,creature('Small','{1}',1,1),'field',{cmc:1});const big=put(s,1,creature('Big','{3}',3,3),'field',{cmc:3});const mine=put(s,0,creature('Mine','{G}',1,1),'field',{cmc:1});
 const c=put(s,0,{...cage,mana_cost:'{0}'},'hand',{cmc:3});E.cast(s,0,c.id);settle(s);
 assert(y.exile.includes(small)&&x.exile.includes(mine)&&y.field.includes(big));
 for(let k=0;k<8;k++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:''});
 const on=x.field.find(f=>f.id===c.id);E.activate(s,0,on.id,ab(on,/Robot/));settle(s);
 assert(y.graveyard.includes(small)&&x.graveyard.some(g=>g.id===mine.id));assert.equal(x.field.filter(f=>f.token&&/Robot/.test(f.name)).length,2);assert(!x.field.some(f=>f.id===c.id));
}
// Pinnacle Starcage leaving returns the exiled cards.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const small=put(s,1,creature('Small','{1}',1,1),'field',{cmc:1});
 const c=put(s,0,{name:'Pinnacle Starcage',type_line:'Artifact',mana_cost:'{0}',cmc:3,oracle_text:'When this artifact enters, exile all artifacts and creatures with mana value 2 or less until this artifact leaves the battlefield.'},'hand');
 E.cast(s,0,c.id);settle(s);assert(y.exile.includes(small));
 const kill=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');E.cast(s,0,kill.id,c.id);settle(s);
 assert(y.field.some(f=>f.id===small.id),'the creature returns');
}

// Found Footage, Lumbering Laundry, Market Gnome: information-only and never-happening lines no longer block them.
{
 const ff={name:'Found Footage',type_line:'Artifact — Clue',mana_cost:'{1}',oracle_text:'You may look at face-down creatures your opponents control any time.\n{2}, Sacrifice this artifact: Surveil 2, then draw a card.'};
 const ll={name:'Lumbering Laundry',type_line:'Artifact Creature — Golem',mana_cost:'{5}',power:'4',toughness:'5',oracle_text:"{2}: Until end of turn, you may look at face-down creatures you don't control any time.\nDisguise {5}"};
 const mg={name:'Market Gnome',type_line:'Artifact Creature — Gnome',mana_cost:'{W}',power:'0',toughness:'3',oracle_text:"When this creature dies, you gain 1 life and draw a card.\nWhen this creature is exiled from the battlefield while you're activating a craft ability, you gain 1 life and draw a card."};
 for(const c of [ff,ll,mg])auto(c);
 const s=table(),x=s.players[0];const l=put(s,0,ll);put(s,0,forest);put(s,0,forest);
 E.activate(s,0,l.id,ab(l,/face-down/));settle(s);assert(s.log.some(t=>/face-down/.test(t)));
 const g=put(s,0,mg);const life=x.life,hand=x.hand.length;
 const kill=put(s,0,{name:'Smite',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,g.id);settle(s);
 assert.equal(x.life,life+1);assert.equal(x.hand.length,hand+1,'a card was drawn');
}

console.log('deck-lab bot 14 ok');
