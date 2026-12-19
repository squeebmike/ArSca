import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
// 2026-12-10 chunk: chosen type/color cards, equipment, one-liners (lands from the graveyard, doesn't untap,
// Enduring, Storm) and modal spells whose modes weren't readable yet.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island'),plains=land('Plains','Plains'),swamp=land('Swamp','Swamp');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
const kind=c=>E.support(c).kind;
const C={
 banner:{name:'Heraldic Banner',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'As this artifact enters, choose a color.\nCreatures you control of the chosen color get +1/+0.\n{T}: Add one mana of the chosen color.'},
 territory:{name:'Unclaimed Territory',type_line:'Land',mana_cost:'',cmc:0,oracle_text:'As this land enters, choose a creature type.\n{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a creature spell of the chosen type.'},
 cavern:{name:'Cavern of Souls',type_line:'Land',mana_cost:'',cmc:0,oracle_text:"As this land enters, choose a creature type.\n{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a creature spell of the chosen type, and that spell can't be countered."},
 discovery:{name:'Kindred Discovery',type_line:'Enchantment',mana_cost:'{3}{U}{U}',cmc:5,oracle_text:'As this enchantment enters, choose a creature type.\nWhenever a creature you control of the chosen type enters or attacks, draw a card.'},
 kinship:{name:'Banner of Kinship',type_line:'Artifact',mana_cost:'{5}',cmc:5,oracle_text:'As this artifact enters, choose a creature type. This artifact enters with a fellowship counter on it for each creature you control of the chosen type.\nCreatures you control of the chosen type get +1/+1 for each fellowship counter on this artifact.'},
 palisade:{name:'Raise the Palisade',type_line:'Sorcery',mana_cost:'{4}{U}',cmc:5,oracle_text:"Choose a creature type. Return all creatures that aren't of the chosen type to their owners' hands."},
 cloak:{name:'Whispersilk Cloak',type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:"Equipped creature can't be blocked and has shroud. (It can't be the target of spells or abilities.)\nEquip {2}",keywords:['Equip']},
 hammer:{name:'Colossus Hammer',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +10/+10 and loses flying.\nEquip {8} ({8}: Attach to target creature you control. Equip only as a sorcery.)',keywords:['Equip']},
 clamp:{name:'Skullclamp',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +1/-1.\nWhenever equipped creature dies, draw two cards.\nEquip {1}',keywords:['Equip']},
 blackblade:{name:'Blackblade Reforged',type_line:'Legendary Artifact — Equipment',mana_cost:'{2}',cmc:2,oracle_text:'Equipped creature gets +1/+1 for each land you control.\nEquip legendary creature {3}\nEquip {7}',keywords:['Equip']},
 helm:{name:"Champion's Helm",type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:"Equipped creature gets +2/+2.\nAs long as equipped creature is legendary, it has hexproof. (It can't be the target of spells or abilities your opponents control.)\nEquip {1}",keywords:['Equip']},
 sword:{name:'Sword of Feast and Famine',type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:'Equipped creature gets +2/+2 and has protection from black and from green.\nWhenever equipped creature deals combat damage to a player, that player discards a card and you untap all lands you control.\nEquip {2}',keywords:['Equip']},
 plate:{name:"Commander's Plate",type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:"Equipped creature gets +3/+3 and has protection from each color that's not in your commander's color identity.\nEquip commander {3}\nEquip {5}",keywords:['Equip']},
 crucible:{name:'Crucible of Worlds',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'You may play lands from your graveyard.'},
 basalt:{name:'Basalt Monolith',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:"This artifact doesn't untap during your untap step.\n{T}: Add {C}{C}{C}.\n{3}: Untap this artifact."},
 curiosity:{name:'Enduring Curiosity',type_line:'Enchantment Creature — Cat Glimmer',mana_cost:'{2}{U}{U}',cmc:4,power:'4',toughness:'3',oracle_text:"Flash\nWhenever a creature you control deals combat damage to a player, draw a card.\nWhen Enduring Curiosity dies, if it was a creature, return it to the battlefield under its owner's control. It's an enchantment. (It's not a creature.)",keywords:['Flash']},
 grapeshot:{name:'Grapeshot',type_line:'Sorcery',mana_cost:'{1}{R}',cmc:2,oracle_text:'Grapeshot deals 1 damage to any target.\nStorm (When you cast this spell, copy it for each spell cast before it this turn. You may choose new targets for the copies.)',keywords:['Storm']},
 austere:{name:'Austere Command',type_line:'Sorcery',mana_cost:'{4}{W}{W}',cmc:6,oracle_text:'Choose two —\n• Destroy all artifacts.\n• Destroy all enchantments.\n• Destroy all creatures with mana value 3 or less.\n• Destroy all creatures with mana value 4 or greater.'},
 farewell:{name:'Farewell',type_line:'Sorcery',mana_cost:'{4}{W}{W}',cmc:6,oracle_text:'Choose one or more —\n• Exile all artifacts.\n• Exile all creatures.\n• Exile all enchantments.\n• Exile all graveyards.'},
 akroma:{name:"Akroma's Will",type_line:'Instant',mana_cost:'{3}{W}',cmc:4,oracle_text:'Choose one. If you control a commander as you cast this spell, you may choose both instead.\n• Creatures you control gain flying, vigilance, and double strike until end of turn.\n• Creatures you control gain lifelink, indestructible, and protection from each color until end of turn.'},
 rakdos:{name:'Rakdos Charm',type_line:'Instant',mana_cost:'{B}{R}',cmc:2,oracle_text:"Choose one —\n• Exile target player's graveyard.\n• Destroy target artifact.\n• Each creature deals 1 damage to its controller."},
 reb:{name:'Red Elemental Blast',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Choose one —\n• Counter target blue spell.\n• Destroy target blue permanent.'},
 pyro:{name:'Pyroblast',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:"Choose one —\n• Counter target spell if it's blue.\n• Destroy target permanent if it's blue."},
 wild:{name:'Return of the Wildspeaker',type_line:'Instant',mana_cost:'{4}{G}',cmc:5,oracle_text:'Choose one —\n• Draw cards equal to the greatest power among non-Human creatures you control.\n• Non-Human creatures you control get +3/+3 until end of turn.'},
};

// Every card reads.
for(const [k,c] of Object.entries(C))assert.notEqual(kind(c),'manual',k+' is automated');
assert.deepEqual(E.support(C.akroma).modes[1].effects[0].kw.filter(k=>k.startsWith('pro:')).sort(),['pro:B','pro:G','pro:R','pro:U','pro:W'],'protection from each color');
assert.deepEqual(E.support(C.akroma).modes[0].effects[0].kw,['flying','vigilance','double strike'],'"and" after a comma');
assert.deepEqual(E.support(C.sword).bonus.kw,['pro:B','pro:G'],'protection from black and from green');
assert.ok(E.support(C.basalt).kw.includes('no-untap'));assert.ok(E.support(C.crucible).kw.includes('gy-lands'));
assert.equal(E.support(C.blackblade).abilities[0].target,'creature-own-legendary');assert.equal(E.support(C.plate).abilities[0].target,'creature-own-commander');
assert.equal(kind({...C.territory,oracle_text:'{T}: Add one mana of any color. Spend this mana only to cast a creature spell of the chosen type.'}),'manual','spend-only mana needs a chosen type');

function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const lands=(s,p,l,n)=>{for(let i=0;i<n;i++)put(s,p,l);};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const toCombat=s=>{while(s.phase!=='attack')both(s);};
const elf=(n='Elf',p=2,t=2)=>creature(n,'{1}{G}',p,t);
const goblin=(n='Goblin',p=2,t=2)=>creature(n,'{1}{R}',p,t,'','Creature — Goblin');

// Opening hand permanents enter after mulligans without being cast.
{
 const deck=l=>Array.from({length:60},()=>l);
 const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});
 const line='If this card is in your opening hand, you may begin the game with it on the battlefield.';
 const axe={name:'Leyline Axe',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:line+'\nEquipped creature gets +1/+1 and has double strike and trample.\nEquip {3}'};
 const leyline={name:'Leyline of the Void',type_line:'Enchantment',mana_cost:'{2}{B}{B}',oracle_text:line+"\nIf a card would be put into an opponent's graveyard from anywhere, exile it instead."};
 E.mulligan(s,0,()=>.4);
 const bottomed=put(s,0,axe,'hand'),held=put(s,0,axe,'hand'),start=put(s,0,leyline,'hand');
 const botAxe=put(s,1,axe,'hand');
 E.keep(s,0,[bottomed.id]);
 assert.equal(s.phase,'opening');
 assert.deepEqual(s.pending.ids,[held.id,start.id]);
 assert.throws(()=>E.lookDone(s,0,[start.id,start.id]),/one permanent/);
 E.lookDone(s,0,[start.id]);
 assert.equal(s.players[0].field[0],start);
 assert.equal(s.players[1].field.length,0,'the active player finishes before the opponent chooses');
 assert.deepEqual(s.pending.ids,[held.id]);
 E.lookDone(s,0,[]);
 assert.equal(s.phase,'main1');
 assert.equal(s.pending,null);
 assert.deepEqual(s.stack,[]);
 assert.ok(s.players[0].hand.includes(held));
 assert.equal(s.players[0].library.at(-1),bottomed);
 assert.equal(s.players[1].field[0],botAxe);
 assert.equal(botAxe.tapped,false);
 assert.equal(botAxe.attachedTo,undefined);
 assert.equal(s.players[0].landPlayed,false);
 const opposing=put(s,1,elf('Opponent creature')),own=put(s,0,elf('Own creature'));
 lands(s,0,swamp,6);
 for(const target of [opposing,own]){
  const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{1}{B}{B}',oracle_text:'Destroy target creature.'},'hand');
  E.cast(s,0,kill.id,target.id);while(s.stack.length)both(s);
 }
 assert.ok(s.players[1].exile.some(c=>c.id===opposing.id));
 assert.ok(s.players[0].graveyard.some(c=>c.id===own.id));
}

// Each source reduces a matching spell once, even if it has both named subtypes.
{
 const s=table();
 const banner=put(s,0,creature('Ballyrush Banneret','{1}{W}',2,1,'Kithkin spells and Soldier spells you cast cost {1} less to cast.','Creature — Kithkin Soldier'));
 assert.notEqual(kind(banner),'manual');
 const bothTypes=put(s,0,creature('Both types','{2}{W}',2,2,'','Creature — Kithkin Soldier'),'hand');
 const kithkin=creature('Kithkin only','{2}{W}',2,2,'','Creature — Kithkin');
 const soldier=creature('Soldier only','{2}{W}',2,2,'','Creature — Soldier');
 const soldierSpell={name:'Soldier spell',type_line:'Kindred Instant — Soldier',mana_cost:'{2}{W}',oracle_text:'You gain 2 life.'};
 assert.equal(E.costFor(s,0,bothTypes),'{1}{W}');
 assert.equal(E.costFor(s,0,kithkin),'{1}{W}');
 assert.equal(E.costFor(s,0,soldier),'{1}{W}');
 assert.equal(E.costFor(s,0,soldierSpell),'{1}{W}');
 assert.equal(E.costFor(s,0,elf()),'{1}{G}');
 assert.equal(E.costFor(s,1,bothTypes),'{2}{W}');
 lands(s,0,plains,2);E.cast(s,0,bothTypes.id);both(s);
 assert.ok(s.players[0].field.includes(bothTypes));
}
{
 const s=table();
 const drake=put(s,0,creature('Geyser Drake','{2}{U}',2,3,'Flying\nDuring turns other than yours, spells you cast cost {1} less to cast.'));
 const battlecrier=put(s,0,creature('Temur Battlecrier','{G}{U}{R}',4,3,'During your turn, spells you cast cost {1} less to cast for each creature you control with power 4 or greater.'));
 assert.notEqual(kind(drake),'manual');
 assert.notEqual(kind(battlecrier),'manual');
 const spell={name:'Think Twice',type_line:'Instant',mana_cost:'{3}{U}',oracle_text:'Draw a card.'};
 put(s,0,elf('Large creature',4,4));
 assert.equal(E.costFor(s,0,spell),'{1}{U}');
 assert.equal(E.costFor(s,1,spell),'{3}{U}');
 s.active=1;
 assert.equal(E.costFor(s,0,spell),'{2}{U}');
}

// Celebration counts nonland arrivals under the card's controller this turn.
{
 const s=table(),line='as long as two or more nonland permanents entered the battlefield under your control this turn.';
 const guest=put(s,0,creature('Grand Ball Guest','{1}{R}',2,2,'Celebration — This creature gets +1/+1 and has trample '+line));
 const pie=put(s,0,{...creature('Gallant Pie-Wielder','{2}{W}',2,3,'First strike\nCelebration — This creature has double strike '+line),keywords:['First strike','Celebration']});
 assert.notEqual(kind(guest),'manual');assert.notEqual(kind(pie),'manual');
 lands(s,0,forest,4);E.land(s,0,put(s,0,forest,'hand').id);
 const enter=()=>{const c=put(s,0,elf(),'hand');E.cast(s,0,c.id);both(s);};
 enter();
 assert.equal(E.pw(guest),2);assert.equal(E.has(guest,'trample'),false);assert.equal(E.has(pie,'double strike'),false);
 enter();
 assert.equal(E.pw(guest),3);assert.equal(E.tg(guest),3);assert.ok(E.has(guest,'trample'));assert.ok(E.has(pie,'double strike'));
 s.phase='end';both(s);
 assert.equal(s.turn,2);
 assert.equal(E.pw(guest),2);assert.equal(E.has(guest,'trample'),false);assert.equal(E.has(pie,'double strike'),false);
}

// Explore resolves sequentially from the paid X, with a triggered ability on the stack.
{
 const s=table(),x=s.players[0];
 const spelunker=put(s,0,creature('Jadelight Spelunker','{X}{G}',1,1,'When this creature enters, it explores X times.','Creature — Merfolk Scout'),'hand');
 const nonland=put(s,0,elf('Revealed nonland'),'library'),landCard=put(s,0,forest,'library');
 x.library=[nonland,landCard,...x.library.filter(c=>c!==nonland&&c!==landCard)];
 lands(s,0,forest,3);
 assert.notEqual(kind(spelunker),'manual');
 E.cast(s,0,spelunker.id,null,null,{x:2});both(s);
 assert.equal(s.stack.length,1);assert.ok(s.stack[0].ability);
 assert.equal(x.library[0],nonland);
 both(s);
 assert.equal(s.pending.mode,'explore');
 assert.equal(spelunker.counters['+1/+1'],1);
 E.lookDone(s,0,[nonland.id]);
 assert.equal(s.pending,null);
 assert.ok(x.graveyard.includes(nonland));assert.ok(x.hand.includes(landCard));
 assert.equal(spelunker.counters['+1/+1'],1);
}
{
 const s=table(),x=s.players[0],top=x.library[0];
 const spelunker=put(s,0,creature('Jadelight Spelunker','{X}{G}',1,1,'When this creature enters, it explores X times.'),'hand');
 lands(s,0,forest,1);
 E.cast(s,0,spelunker.id,null,null,{x:0});both(s);
 assert.equal(s.stack.length,1);
 both(s);
 assert.equal(x.library[0],top);assert.equal(s.pending,undefined);
}

// Proliferate gives every chosen recipient one of each counter kind, with a new choice each time.
{
 const s=table(),x=s.players[0],opp=s.players[1];
 const tam=put(s,0,creature('Tam, the Possibility','{1}{G}{U}',2,4,'Planeswalker spells you cast cost {1} less to cast.\n{W}{U}{B}{R}{G}, {T}: Proliferate X times, where X is the number of planeswalker types among planeswalkers you control.'));
 const walker=(name,type)=>({name,type_line:'Legendary Planeswalker — '+type,mana_cost:'{1}{U}',loyalty:'3',oracle_text:'+1: Draw a card.'});
 const jace=put(s,0,walker('First Jace','Jace'),'field',{counters:{loyalty:3,shield:1}});
 const other=put(s,0,walker('Second Jace','Jace'),'field',{counters:{loyalty:3}});
 const tamiyo=put(s,0,walker('Tamiyo','Tamiyo'),'field',{counters:{loyalty:3}});
 for(const basic of [forest,island,mountain,plains,swamp])lands(s,0,basic,1);
 x.energy=1;opp.poison=2;
 assert.notEqual(kind(tam),'manual');
 assert.equal(E.costFor(s,0,walker('New Teferi','Teferi')),'{U}');
 E.activate(s,0,tam.id,0);both(s);
 assert.equal(s.pending.mode,'proliferate');
 assert.throws(()=>E.lookDone(s,0,[jace.id,jace.id]),/only once/);
 E.lookDone(s,0,[jace.id,'player0','player1']);
 assert.equal(x.energy,2);assert.equal(opp.poison,3);
 assert.deepEqual(jace.counters,{loyalty:4,shield:2});
 assert.equal(s.pending.mode,'proliferate');
 E.lookDone(s,0,[tamiyo.id]);
 assert.equal(tamiyo.counters.loyalty,4);assert.equal(other.counters.loyalty,3);
 assert.equal(s.pending,null);
}
{
 const s=table(),x=s.players[0],marked=put(s,0,elf(),'field',{counters:{'+1/+1':1}});
 const expand=put(s,0,{name:'Expand the Sphere',type_line:'Sorcery',mana_cost:'{3}{G}',oracle_text:'Look at the top six cards of your library. Put up to two land cards from among them onto the battlefield tapped and the rest on the bottom of your library in a random order. If you put fewer than two lands onto the battlefield this way, proliferate a number of times equal to the difference.'},'hand');
 const hit=x.library[0];x.library=[hit,put(s,0,elf('Bottomed creature'),'library')];
 lands(s,0,forest,4);
 assert.notEqual(kind(expand),'manual');
 E.cast(s,0,expand.id);both(s);
 E.lookDone(s,0,[hit.id]);
 assert.ok(x.field.includes(hit));assert.equal(hit.tapped,true);
 assert.equal(s.pending.mode,'proliferate');
 E.lookDone(s,0,[marked.id]);
 assert.equal(marked.counters['+1/+1'],2);assert.equal(s.pending,null);
}

// The optional death trigger draws one more card than the player discards.
{
 const s=table(),x=s.players[0],colossus=put(s,0,creature('Colossus of the Blood Age','{5}{R}',5,5,'When this creature dies, discard any number of cards, then draw that many cards plus one.'));
 const first=put(s,0,forest,'hand'),kept=put(s,0,forest,'hand'),top=x.library.slice(0,2);
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{1}{B}{B}',oracle_text:'Destroy target creature.'},'hand');
 lands(s,0,swamp,3);E.cast(s,0,kill.id,colossus.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.mode,'discard');
 E.lookDone(s,0,[first.id]);
 assert.deepEqual(x.hand,[kept,...top]);assert.ok(x.graveyard.includes(first));
}
{
 const s=table(),x=s.players[0],opponent=s.players[1];
 const balin=put(s,0,creature('Balin, Loremaster','{2}{R}',2,2,'Whenever Balin or another Dwarf you control enters, you may discard your hand. Draw X cards, where X is the number of cards discarded this way. If you have an enduring story, Balin deals X damage to each opponent.','Creature — Dwarf'));
 const dwarf=()=>put(s,0,creature('Dwarf friend','{R}',2,2,'','Creature — Dwarf'),'hand');
 const kept=put(s,0,forest,'hand');lands(s,0,mountain,2);
 assert.notEqual(kind(balin),'manual');
 E.cast(s,0,dwarf().id);while(s.stack.length&&!s.pending)both(s);assert.equal(s.pending.mode,'payOffer');E.lookDone(s,0,[]);
 assert.deepEqual(x.hand,[kept]);assert.equal(opponent.life,20);
 x.enduringStory=true;
 const top=x.library[0];E.cast(s,0,dwarf().id);while(s.stack.length&&!s.pending)both(s);E.lookDone(s,0,['pay']);
 assert.deepEqual(x.hand,[top]);assert.ok(x.graveyard.includes(kept));assert.equal(opponent.life,19);
}

// Restricted blue mana can cast artifacts and pay to activate nonartifact abilities.
{
 const s=table(),x=s.players[0],guide=put(s,0,creature('Guidelight Optimizer','{1}{U}',1,3,'{T}: Add {U}. Spend this mana only to cast an artifact spell or activate an ability.','Artifact Creature — Robot'));
 const draw=put(s,0,{name:'Blue spell',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 const artifact=put(s,0,{name:'Blue artifact',type_line:'Artifact',mana_cost:'{U}',oracle_text:''},'hand');
 assert.notEqual(kind(guide),'manual');
 assert.throws(()=>E.cast(s,0,draw.id),/Not enough untapped lands/);assert.equal(guide.tapped,false);
 const ally=put(s,0,creature('Blue ability','{2}{U}',1,1,'{U}: Draw a card.'));
 const top=x.library[0];E.activate(s,0,ally.id,0,[guide.id]);both(s);assert.ok(x.hand.includes(top));
 guide.tapped=false;E.cast(s,0,artifact.id,null,[guide.id]);both(s);assert.ok(x.field.includes(artifact));
}

// Descend gives a second cumulative bonus and limits the number of creatures that can block it.
{
 const s=table(),x=s.players[0];
 const akawalli=put(s,0,creature('Akawalli, the Seething Tower','{1}{B}{G}',3,3,"Descend 4 — As long as there are four or more permanent cards in your graveyard, Akawalli gets +2/+2 and has trample.\nDescend 8 — As long as there are eight or more permanent cards in your graveyard, Akawalli gets an additional +2/+2 and can't be blocked by more than one creature."));
 for(let i=0;i<4;i++)put(s,0,forest,'graveyard');
 E.check(s);assert.equal(E.pw(akawalli),5);assert.equal(E.has(akawalli,'one-blocker'),false);
 for(let i=0;i<4;i++)put(s,0,forest,'graveyard');
 E.check(s);assert.equal(E.pw(akawalli),7);assert.ok(E.has(akawalli,'trample'));assert.ok(E.has(akawalli,'one-blocker'));
 x.graveyard.pop();E.check(s);assert.equal(E.pw(akawalli),5);
}
{
 const s=table(),big=put(s,0,elf('Large creature',4,4)),small=put(s,0,elf('Small creature',3,3));
 const flopsie=put(s,0,creature("Flopsie, Bumi's Buddy",'{3}{G}',4,4,'Each creature you control with power 4 or greater can’t be blocked by more than one creature.'));
 assert.notEqual(kind(flopsie),'manual');
 E.check(s);assert.ok(E.has(big,'one-blocker'));assert.equal(E.has(small,'one-blocker'),false);
}
{
 const s=table(),x=s.players[0],fodder=put(s,0,elf('Attacking fodder',4,4)),foe=s.players[1];
 const front=creature('Callous Sell-Sword','{1}{B}',2,2,'This creature enters with a +1/+1 counter on it for each creature that died under your control this turn.','Creature — Human Soldier');
 const back={name:'Burn Together',type_line:'Sorcery — Adventure',mana_cost:'{R}',oracle_text:'Target creature you control deals damage equal to its power to any other target. Then sacrifice it.'};
 const sell=put(s,0,{...front,name:'Callous Sell-Sword // Burn Together',layout:'adventure',card_faces:[front,back]},'hand');
 assert.notEqual(kind(sell),'manual');
 lands(s,0,mountain,1);lands(s,0,swamp,2);
 E.cast(s,0,sell.id,[fodder.id,'player1'],null,{adventure:true});both(s);
 assert.equal(foe.life,16);assert.ok(x.graveyard.includes(fodder));assert.ok(x.exile.includes(sell));
 E.cast(s,0,sell.id);both(s);
 assert.equal(sell.counters['+1/+1'],1);
}
{
 const s=table(),x=s.players[0];
 const shields={name:'Shields Up!',type_line:'Instant',mana_cost:'{W}',oracle_text:"Target artifact or creature you control gains hexproof and indestructible until end of turn. If it's a creature, put a +1/+1 counter on it."};
 const creatureCard=put(s,0,elf()),artifact=put(s,0,{name:'Test artifact',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 lands(s,0,plains,2);
 for(const card of [creatureCard,artifact]){
  E.cast(s,0,put(s,0,shields,'hand').id,card.id);both(s);
  assert.ok(E.has(card,'hexproof'));assert.ok(E.has(card,'indestructible'));
 }
 assert.equal(creatureCard.counters['+1/+1'],1);assert.equal(artifact.counters?.['+1/+1'],undefined);
 const display={name:'Zealous Display',type_line:'Instant',mana_cost:'{2}{W}',oracle_text:"Creatures you control get +2/+0 until end of turn. If it's not your turn, untap those creatures."};
 for(const active of [0,1]){
  s.active=active;s.priority=0;creatureCard.tapped=true;
  const extraLands=Array.from({length:3},()=>put(s,0,plains));
  E.cast(s,0,put(s,0,display,'hand').id,null,extraLands.map(c=>c.id));both(s);
  assert.equal(creatureCard.tapped,active===0);
 }
 assert.ok(x.field.includes(creatureCard));
}

// Opposing targeting can start a token or an independent trigger with a different target.
{
 const s=table(),x=s.players[0];
 const maco=put(s,0,creature('MACO Strike Team','{2}{R}',2,2,'Whenever a creature you control becomes the target of a spell or ability an opponent controls, create a tapped 1/1 red Officer creature token.'));
 const recruit=put(s,0,creature('Pawpatch Recruit','{G}',2,1,'Offspring {2}\nTrample\nWhenever a creature you control becomes the target of a spell or ability an opponent controls, put a +1/+1 counter on target creature you control other than that creature.'));
 const subject=put(s,0,elf('Targeted creature'));
 const murder={name:'Murder',type_line:'Instant',mana_cost:'{1}{B}{B}',oracle_text:'Destroy target creature.'};
 assert.notEqual(kind(maco),'manual');assert.notEqual(kind(recruit),'manual');
 lands(s,1,swamp,3);s.priority=1;
 E.cast(s,1,put(s,1,murder,'hand').id,subject.id);
 assert.equal(s.pending.kind,'target');
 assert.ok(s.pending.ids.includes(recruit.id));
 assert.ok(!s.pending.ids.includes(subject.id));
 assert.throws(()=>E.targetDone(s,0,subject.id),/target/i);
 E.targetDone(s,0,recruit.id);while(s.stack.length)both(s);
 assert.equal(recruit.counters['+1/+1'],1);
 assert.ok(x.graveyard.includes(subject));
 const token=x.field.find(c=>c.token&&c.type_line.includes('Officer'));
 assert.ok(token?.tapped);assert.equal(E.pw(token),1);
}

// A named noncreature token preserves its leave-the-battlefield ability.
{
 const s=table(),x=s.players[0];
 const manufacturing=put(s,0,{name:'Weapons Manufacturing',type_line:'Enchantment',mana_cost:'{1}{R}',oracle_text:'Whenever a nontoken artifact you control enters, create a colorless artifact token named Munitions with "When this token leaves the battlefield, it deals 2 damage to any target."'});
 assert.notEqual(kind(manufacturing),'manual');
 const artifact=put(s,0,{name:'Workshop artifact',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'hand');
 const shatter=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{1}{R}',oracle_text:'Destroy target artifact.'},'hand');
 lands(s,0,mountain,3);
 E.cast(s,0,artifact.id);while(s.stack.length)both(s);
 const munitions=x.field.filter(c=>c.name==='Munitions');
 assert.equal(munitions.length,1);
 assert.equal(munitions[0].type_line,'Token Artifact');
 E.cast(s,0,shatter.id,munitions[0].id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.kind,'target');
 E.targetDone(s,0,'player1');while(s.stack.length)both(s);
 assert.equal(s.players[1].life,18);
 assert.ok(!x.field.includes(munitions[0]));
}

// Counter parity counts each counter, including kinds other than +1/+1.
{
 const s=table(),x=s.players[0];
 const sab=put(s,0,creature('Sab-Sunen, Luxa Embodied','{2}{G}{G}{U}',6,6,"Reach, trample, indestructible\nSab-Sunen can't attack or block unless it has an even number of counters on it.\nAt the beginning of your first main phase, put a +1/+1 counter on Sab-Sunen. Then if it has an odd number of counters on it, draw two cards."));
 assert.notEqual(kind(sab),'manual');
 assert.equal(E.canAttack(sab,null,s),true);assert.equal(E.canBlock(sab,null),true);
 sab.counters={shield:3};
 assert.equal(E.canAttack(sab,null,s),false);assert.equal(E.canBlock(sab,null),false);
 sab.counters={shield:2};
 s.phase='draw';const prior=x.hand.length;both(s);while(s.stack.length)both(s);
 assert.equal(sab.counters['+1/+1'],1);assert.equal(x.hand.length,prior+2);
 assert.equal(E.canAttack(sab,null,s),false);assert.equal(E.canBlock(sab,null),false);
}
{
 const s=table(),x=s.players[0];
 const kwia=put(s,0,creature('Kwia Vigorbloom','{2}{W}{W}',3,3,'Flying, vigilance, lifelink, ward {2}\nWhenever you gain life, create a colorless artifact token named Lotus with "{T}, Sacrifice this token: Add three mana of any one color." This ability triggers only once each turn.'));
 assert.notEqual(kind(kwia),'manual');
 const heal={name:'Healing spell',type_line:'Instant',mana_cost:'{W}',oracle_text:'You gain 2 life.'};
 lands(s,0,plains,2);
 for(let i=0;i<2;i++){E.cast(s,0,put(s,0,heal,'hand').id);while(s.stack.length)both(s);}
 const lotuses=x.field.filter(c=>c.name==='Lotus');
 assert.equal(lotuses.length,1);
 const [lotus]=lotuses;
 assert.ok(E.canActivate(s,0,lotus,0));
 E.activate(s,0,lotus.id,0);assert.equal(s.pending.kind,'look');
 E.lookDone(s,0,['U']);
 const draw=put(s,0,{name:'Three-mana draw',type_line:'Instant',mana_cost:'{U}{U}{U}',oracle_text:'Draw a card.'},'hand');
 assert.ok(!x.field.includes(lotus));E.cast(s,0,draw.id);both(s);
}
{
 const s=table(),x=s.players[0];
 const feaster=put(s,0,creature('Tragedy Feaster','{2}{B}',3,3,'Trample\nWard—Discard a card.\nInfusion — At the beginning of your end step, sacrifice a permanent unless you gained life this turn.'));
 const plant=put(s,0,elf('Spare creature'));
 assert.notEqual(kind(feaster),'manual');
 s.phase='main2';both(s);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.kind,'look');E.lookDone(s,0,[plant.id]);
 assert.ok(x.graveyard.includes(plant));assert.ok(x.field.includes(feaster));
}

// Haste-based evasion uses the blocker's current abilities.
{
 const s=table(),ginger=put(s,0,creature('Gingerbrute','{1}',1,1,"Haste\n{1}: This creature can't be blocked this turn except by creatures with haste.",'Artifact Creature — Food Golem'));
 const plain=put(s,1,elf('Ordinary blocker')),swift=put(s,1,creature('Swift blocker','{G}',2,2,'Haste'));
 lands(s,0,forest,1);
 assert.notEqual(kind(ginger),'manual');
 assert.equal(E.canBlock(plain,ginger),true);
 E.activate(s,0,ginger.id,0);both(s);
 assert.equal(E.canBlock(plain,ginger),false);
 assert.equal(E.canBlock(swift,ginger),true);
}

// Team permissions and attachment counts update as permanents arrive or leave.
{
 const s=table(),x=s.players[0];
 const wall=put(s,0,creature('Guard wall','{G}',1,4,'Defender','Creature — Wall'));
 const ghalta=put(s,0,creature('Ghalta the Immovable','{10}{G}{G}',8,8,"Creatures you control can attack as though they didn't have defender."));
 assert.equal(E.has(wall,'ignore-defender'),false);
 E.check(s);assert.ok(E.canAttack(wall,null,s));
 x.field.splice(x.field.indexOf(ghalta),1);E.check(s);assert.equal(E.canAttack(wall,null,s),false);
 const kellan=put(s,0,creature('Kellan, the Fae-Blooded','{2}{R}',2,2,'Double strike\nOther creatures you control get +1/+0 for each Aura and Equipment attached to Kellan.'));
 const aura=put(s,0,{name:'Plain Aura',type_line:'Enchantment — Aura',oracle_text:'Enchant creature'},'field',{attachedTo:kellan.id});
 const equip=put(s,0,{name:'Plain Equipment',type_line:'Artifact — Equipment',oracle_text:'Equip {1}'},'field',{attachedTo:kellan.id});
 E.check(s);assert.equal(E.pw(wall),3);assert.equal(E.pw(kellan),2);
 equip.attachedTo=null;E.check(s);assert.equal(E.pw(wall),2);assert.equal(aura.attachedTo,kellan.id);
}

// Cost discounts count qualifying fliers and evaluate X as announced on the spell.
{
 const s=table();
 const eagles=creature('The Lord of the Eagles','{5}{G}',4,4,'Flash\nThis spell costs {X} less to cast, where X is the total power of creatures you control with flying.\nFlying');
 put(s,0,elf('Ground creature',5,5));put(s,0,creature('Flying creature','{G}',2,2,'Flying'));
 assert.notEqual(kind(eagles),'manual');assert.equal(E.costFor(s,0,eagles),'{3}{G}');
 const witch=put(s,0,creature('The Scarlet Witch','{2}{R}',2,3,"Instant and sorcery spells you cast with mana value 4 or greater cost {X} less to cast, where X is The Scarlet Witch's power."));
 assert.notEqual(kind(witch),'manual');
 const fire={name:'Variable spell',type_line:'Sorcery',mana_cost:'{X}{R}',oracle_text:'This spell deals X damage to any target.'};
 assert.equal(E.costFor(s,0,fire,'player1',{x:2}),'{2}{R}');
 assert.equal(E.costFor(s,0,fire,'player1',{x:3}),'{1}{R}');
}

// A cast-only arrival bounces even friendly non-Elementals and keeps Elementals on each side.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const flock=put(s,0,creature('Sunderflock','{4}{U}',5,5,"Flying\nThis spell costs {X} less to cast, where X is the greatest mana value among Elementals you control.\nWhen this creature enters, if you cast it, return all non-Elemental creatures to their owners' hands.",'Creature — Elemental'),'hand');
 const ally=put(s,0,elf('Ally')),enemy=put(s,1,elf('Enemy'));
 const elemental=put(s,0,{...creature('Cost reducer','{3}{U}',3,3,'','Creature — Elemental'),cmc:4});
 lands(s,0,island,1);
 assert.notEqual(kind(flock),'manual');assert.equal(E.costFor(s,0,flock),'{U}');
 E.cast(s,0,flock.id);while(s.stack.length)both(s);
 assert.ok(x.hand.includes(ally));assert.ok(y.hand.includes(enemy));
 assert.ok(x.field.includes(elemental));assert.ok(x.field.includes(flock));
}

// Kicker changes both the target and which permanents get copied.
{
 const s=table(),x=s.players[0];
 const mirror=put(s,0,{name:'Mirror Universe Intrusion',type_line:'Sorcery',mana_cost:'{2}{U}',oracle_text:"Kicker {4}{U}{B}\nCreate a token that's a copy of target creature an opponent controls, except it has menace. If this spell was kicked, instead for each creature target opponent controls, create a token that's a copy of that creature, except it has menace."},'hand');
 put(s,1,elf('First opponent creature'));put(s,1,elf('Second opponent creature'));put(s,0,elf('Friendly creature'));
 lands(s,0,island,8);lands(s,0,swamp,1);
 assert.notEqual(kind(mirror),'manual');
 E.cast(s,0,mirror.id,'player1',null,{kicked:true});while(s.stack.length)both(s);
 assert.deepEqual(x.field.filter(c=>c.token).map(c=>c.name).sort(),['First opponent creature','Second opponent creature']);
 assert.ok(x.field.filter(c=>c.token).every(c=>E.has(c,'menace')));
}

// Each selected Spree mode resolves with its assigned target and counts the affected zone.
{
 const s=table(),y=s.players[1];
 const rush=put(s,0,{name:'Rush of Dread',type_line:'Sorcery',mana_cost:'{1}{B}{B}',oracle_text:"Spree\n+ {1} — Target opponent sacrifices half the creatures they control of their choice, rounded up.\n+ {2} — Target opponent discards half the cards in their hand, rounded up.\n+ {2} — Target opponent loses half their life, rounded up."},'hand');
 for(let i=0;i<3;i++){put(s,1,elf('Opponent creature '+i));put(s,1,forest,'hand');}
 lands(s,0,swamp,8);y.life=19;
 assert.notEqual(kind(rush),'manual');
 E.cast(s,0,rush.id,['player1','player1','player1'],null,{mode:[0,1,2]});while(s.stack.length)both(s);
 assert.equal(y.field.length,1);assert.equal(y.hand.length,1);assert.equal(y.life,9);
}
{
 const s=table(),x=s.players[0],y=s.players[1];
 const zodiark=put(s,0,creature('Zodiark, Umbral God','{5}{B}',6,6,"Indestructible\nWhen Zodiark enters, each player sacrifices half the non-God creatures they control of their choice, rounded down.\nWhenever a player sacrifices another creature, put a +1/+1 counter on Zodiark.",'Legendary Creature — God'),'hand');
 for(let i=0;i<3;i++){put(s,0,elf('Friendly creature '+i));put(s,1,elf('Opponent creature '+i));}
 lands(s,0,swamp,6);
 assert.notEqual(kind(zodiark),'manual');
 const choice=x.field.find(E.isCreature);
 E.cast(s,0,zodiark.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.mode,'sacrificeGroup');assert.ok(!s.pending.ids.includes(zodiark.id));
 E.lookDone(s,0,[choice.id]);while(s.stack.length)both(s);
 assert.equal(y.field.filter(E.isCreature).length,2);
 assert.equal(zodiark.counters['+1/+1'],2);
}

// Lively Dirge chooses its creatures after the library search has resolved.
{
 const s=table(),x=s.players[0];
 const dirge=put(s,0,{name:'Lively Dirge',type_line:'Sorcery',mana_cost:'{1}{B}',oracle_text:'Spree\n+ {1} — Search your library for a card, put it into your graveyard, then shuffle.\n+ {2} — Return up to two creature cards with total mana value 4 or less from your graveyard to the battlefield.'},'hand');
 const found=put(s,0,{...elf('Creature in library'),cmc:3},'library');
 const cheap=put(s,0,{...elf('Cheap creature'),cmc:1},'graveyard'),costly=put(s,0,{...elf('Costly creature'),cmc:2},'graveyard');
 lands(s,0,swamp,5);assert.notEqual(kind(dirge),'manual');
 E.cast(s,0,dirge.id,null,null,{mode:[0,1]});both(s);
 assert.equal(s.pending.mode,'search');
 E.lookDone(s,0,[found.id]);
 assert.equal(s.pending.mode,'reanimateBudget');
 assert.ok(s.pending.ids.includes(found.id));
 assert.throws(()=>E.lookDone(s,0,[found.id,costly.id]),/mana value/);
 E.lookDone(s,0,[found.id,cheap.id]);assert.ok(x.field.includes(found));assert.ok(x.field.includes(cheap));assert.ok(x.graveyard.includes(costly));
}
// Scout for Survivors locks distinct, budgeted targets at casting time.
{
 const s=table(),x=s.players[0];
 const scout=put(s,0,{name:'Scout for Survivors',type_line:'Sorcery',mana_cost:'{2}{W}',oracle_text:'Return up to three target creature cards with total mana value 3 or less from your graveyard to the battlefield. Put a +1/+1 counter on each of them.'},'hand');
 const one=put(s,0,{...elf('One mana'),cmc:1},'graveyard'),two=put(s,0,{...elf('Two mana'),cmc:2},'graveyard'),three=put(s,0,{...elf('Three mana'),cmc:3},'graveyard');
 lands(s,0,plains,3);assert.notEqual(kind(scout),'manual');
 assert.throws(()=>E.cast(s,0,scout.id,[one.id,three.id,null]),/legal target/);
 assert.equal(E.targets(s,0,scout,null,false,[one.id]).includes(three.id),false);
 E.cast(s,0,scout.id,[one.id,two.id,null]);both(s);
 assert.ok(x.field.includes(one));assert.ok(x.field.includes(two));assert.ok(x.graveyard.includes(three));
 assert.equal(one.counters['+1/+1'],1);assert.equal(two.counters['+1/+1'],1);
}

// Aven exiles an uncounterable spell and taxes the owner's later Plot cast.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const aven=put(s,0,{...creature('Aven Interrupter','{1}{W}{W}',2,2,'Flash\nFlying\nWhen this creature enters, exile target spell. It becomes plotted.\nSpells your opponents cast from graveyards or from exile cost {2} more to cast.'),keywords:['Plot','Flash','Flying']},'hand');
 const spell=put(s,1,{name:'Uncounterable spell',type_line:'Instant',mana_cost:'{U}',oracle_text:"This spell can't be countered.\nDraw a card."},'hand');
 lands(s,0,plains,3);lands(s,1,island,1);
 assert.notEqual(kind(aven),'manual');
 s.priority=1;E.cast(s,1,spell.id);E.pass(s,1);E.cast(s,0,aven.id);both(s);
 assert.equal(s.pending.kind,'target');E.targetDone(s,0,spell.id);both(s);
 assert.ok(y.exile.includes(spell));assert.equal(y.hand.length,0);
 assert.equal(spell.plottedTurn,s.turn);
 s.turn++;s.active=s.priority=1;s.phase='main1';
 assert.equal(E.costFor(s,1,spell),'{2}');
 const recall=put(s,1,{name:'Flashback test',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.\nFlashback {U}'},'graveyard');
 assert.equal(E.costFor(s,1,recall,null,{grave:'flashback'}),'{U}{2}');
 assert.throws(()=>E.cast(s,1,spell.id),/required colors/);
 lands(s,1,island,2);
 const top=y.library[0];E.cast(s,1,spell.id);both(s);
 assert.ok(y.hand.includes(top));assert.ok(y.graveyard.includes(spell));
 assert.ok(x.field.includes(aven));
}
// Lilah's trigger marks a resolving hand spell, while a countered spell goes to the graveyard.
for(const countered of [false,true]){
 const s=table(),x=s.players[0];
 const lilah=put(s,0,{...creature('Lilah, Undefeated Slickshot','{1}{U}{R}',3,3,'Prowess\nWhenever you cast a multicolored instant or sorcery spell from your hand, exile that spell instead of putting it into your graveyard as it resolves. If you do, it becomes plotted.'),keywords:['Prowess','Plot']});
 const spell=put(s,0,{name:'Multicolored spell',type_line:'Instant',mana_cost:'{U}{R}',oracle_text:'Draw a card.'},'hand');
 lands(s,0,island,1);lands(s,0,mountain,1);
 assert.notEqual(kind(lilah),'manual');
 const top=x.library[0];
 E.cast(s,0,spell.id);both(s);
 assert.equal(s.stack[0].plotOnResolve,true);
 if(countered){
  lands(s,1,island,2);
  const counter=put(s,1,{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',oracle_text:'Counter target spell.'},'hand');
  E.pass(s,0);E.cast(s,1,counter.id,spell.id);both(s);
  assert.ok(x.graveyard.includes(spell));assert.equal(spell.plottedTurn,undefined);assert.equal(x.library[0],top);
 }else{
  both(s);assert.ok(x.exile.includes(spell));assert.equal(spell.plottedTurn,s.turn);assert.ok(x.hand.includes(top));
 }
}

// The graveyard reward depends on the exiled card's characteristics.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ooze=put(s,0,creature('Scavenging Ooze','{1}{G}',2,2,'{G}: Exile target card from a graveyard. If it was a creature card, put a +1/+1 counter on this creature and you gain 1 life.'));
 const notCreature=put(s,1,mountain,'graveyard'),aCreature=put(s,1,elf(),'graveyard');
 lands(s,0,forest,2);
 E.activate(s,0,ooze.id,0,notCreature.id);both(s);
 assert.ok(y.exile.includes(notCreature));assert.equal(x.life,20);
 E.activate(s,0,ooze.id,0,aCreature.id);both(s);
 assert.ok(y.exile.includes(aCreature));assert.equal(x.life,21);assert.equal(ooze.counters['+1/+1'],1);
}
// The discount applies to the first qualifying spell, and a counterspell can see its actual cost.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const melek=put(s,0,creature('Melek, Reforged Researcher','{3}{U}{R}',2,2,'The first instant or sorcery spell you cast each turn costs {3} less to cast.'));
 const spell={name:'Study spell',type_line:'Instant',mana_cost:'{3}{U}',oracle_text:'Draw a card.'};
 const first=put(s,0,spell,'hand'),second=put(s,0,spell,'hand');
 const unravel=put(s,1,{name:'Unravel',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:'Counter target spell. If the amount of mana spent to cast that spell was less than its mana value, you draw a card.'},'hand');
 lands(s,0,island,1);lands(s,1,island,2);
 assert.notEqual(kind(melek),'manual');assert.equal(E.costFor(s,0,first),'{U}');
 E.cast(s,0,first.id);E.pass(s,0);
 assert.equal(E.costFor(s,0,second),'{3}{U}');
 const top=y.library[0];E.cast(s,1,unravel.id,first.id);while(s.stack.length)both(s);
 assert.ok(y.hand.includes(top));assert.ok(x.graveyard.includes(first));
}
{
 const s=table(),x=s.players[0],y=s.players[1];
 const reveler=put(s,0,creature('Silvan Reveler','{G}',1,1,'When this creature enters, draw a card, then discard a card. If you discard a land card this way, put it from your graveyard onto the battlefield tapped.'),'hand');
 const selected=put(s,0,plains,'hand');
 lands(s,0,forest,1);
 E.cast(s,0,reveler.id);while(s.stack.length&&!s.pending)both(s);E.lookDone(s,0,[selected.id]);
 assert.ok(x.field.includes(selected));assert.equal(selected.tapped,true);assert.equal(y.field.length,0);
}
{
 const s=table(),x=s.players[0];
 const jumper=put(s,0,creature('Claim Jumper','{2}{W}',3,3,'Vigilance\nWhen this creature enters, if an opponent controls more lands than you, you may search your library for a Plains card and put it onto the battlefield tapped. Then if an opponent controls more lands than you, repeat this process once. If you search your library this way, shuffle.'),'hand');
 const found=put(s,0,plains,'library'),another=put(s,0,plains,'library');
 lands(s,0,plains,3);lands(s,1,forest,4);
 assert.notEqual(kind(jumper),'manual');E.cast(s,0,jumper.id);
 while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['accept']);
 assert.equal(s.pending.mode,'search');E.lookDone(s,0,[found.id]);
 assert.ok(x.field.includes(found));assert.equal(found.tapped,true);assert.ok(x.library.includes(another));assert.equal(s.pending,null);
}

// Loading Zone doubles counters on eligible permanents, including entry counters.
{
 const s=table(),x=s.players[0];
 const zone=put(s,0,{name:'Loading Zone',type_line:'Enchantment',mana_cost:'{2}{G}',oracle_text:'If one or more counters would be put on a creature, Spacecraft, or Planet you control, twice that many of each of those kinds of counters are put on it instead.\nWarp {G}',keywords:['Warp']});
 const subject=put(s,0,creature('Arrival creature','{G}',1,1,'This creature enters with two +1/+1 counters on it.'),'hand');
 const artifact=put(s,0,{name:'Unrelated artifact',type_line:'Artifact',mana_cost:'{1}',oracle_text:'This artifact enters with two charge counters on it.'},'hand');
 lands(s,0,forest,2);
 assert.notEqual(kind(zone),'manual');
 for(const c of [subject,artifact]){E.cast(s,0,c.id);while(s.stack.length)both(s);}
 assert.equal(subject.counters['+1/+1'],4);assert.equal(artifact.counters.charge,2);
 assert.ok(x.field.includes(subject));
}
// Each resolved tap trigger adds one to each counter kind for the current turn.
{
 const s=table(),x=s.players[0];
 const brad=put(s,0,creature('Brad Boimler, Eager Ensign','{1}{W}',2,2,'Lifelink\nWhenever Brad Boimler becomes tapped, until end of turn, if one or more counters would be put on a permanent you control, that many plus one of each of those kinds of counters are put on that permanent instead.'));
 const spell={name:'Counter placement',type_line:'Instant',mana_cost:'{G}',oracle_text:'Put a +1/+1 counter and a shield counter on target creature.'};
 lands(s,0,forest,2);
 assert.notEqual(kind(brad),'manual');
 toCombat(s);E.attack(s,0,[brad.id]);
 while(s.stack.length)both(s);
 assert.equal(x.extraCounters.n,1);
 E.cast(s,0,put(s,0,spell,'hand').id,brad.id);while(s.stack.length)both(s);
 assert.deepEqual(brad.counters,{'+1/+1':2,shield:2});
 s.turn++;s.phase='main1';s.priority=0;
 E.cast(s,0,put(s,0,spell,'hand').id,brad.id);while(s.stack.length)both(s);
 assert.deepEqual(brad.counters,{'+1/+1':3,shield:3});
}

// Base toughness setters preserve power and apply before counters.
{
 const s=table();
 const ally=put(s,0,elf('Friendly creature',3,5));
 const rival=put(s,1,elf('Opposing creature',3,5),'field',{counters:{'+1/+1':1}});
 const maha=put(s,0,creature('Maha, Its Feathers Night','{3}{B}{B}',6,5,
  'Flying, trample\nWard—Discard a card.\nCreatures your opponents control have base toughness 1.',
  'Legendary Creature — Elemental Bird'));
 E.check(s);
 assert.deepEqual([E.pw(ally),E.tg(ally)],[3,5]);
 assert.deepEqual([E.pw(rival),E.tg(rival)],[4,2]);
 s.players[0].field.splice(s.players[0].field.indexOf(maha),1);
 E.check(s);assert.equal(E.tg(rival),6);
}

// The equipped creature tracks its Equipment controller's life total.
{
 const s=table();
 const host=put(s,1,elf('Equipped creature',3,5),'field',{counters:{'+1/+1':1}});
 const equipment=put(s,0,{name:'Aettir and Priwen',mana_cost:'{6}',type_line:'Legendary Artifact — Equipment',
  oracle_text:'Equipped creature has base power and toughness X/X, where X is your life total.\nEquip {5}'},
  'field',{attachedTo:host.id});
 s.players[0].life=17;s.players[1].life=8;
 E.check(s);assert.deepEqual([E.pw(host),E.tg(host)],[18,18]);
 s.players[0].life=11;
 E.check(s);assert.deepEqual([E.pw(host),E.tg(host)],[12,12]);
 delete equipment.attachedTo;
 E.check(s);assert.deepEqual([E.pw(host),E.tg(host)],[4,6]);
}

// The Door checks distinct permanent types and the Core counts permanent cards.
{
 const s=table(),x=s.players[0];
 const door=put(s,0,{name:'Matzalantli, the Great Door // The Core',layout:'transform',
  type_line:'Legendary Artifact // Legendary Land',mana_cost:'{3}',card_faces:[
   {name:'Matzalantli, the Great Door',type_line:'Legendary Artifact',mana_cost:'{3}',
    oracle_text:'{T}: Draw a card, then discard a card.\n{4}, {T}: Transform Matzalantli. Activate only if there are four or more permanent types among cards in your graveyard.'},
   {name:'The Core',type_line:'Legendary Land',mana_cost:'',
    oracle_text:'Fathomless descent — {T}: Add X mana of any one color, where X is the number of permanent cards in your graveyard.'}
  ]});
 lands(s,0,forest,4);
 put(s,0,forest,'graveyard');
 put(s,0,elf(),'graveyard');
 put(s,0,elf('Second Elf'),'graveyard');
 put(s,0,{name:'Artifact',type_line:'Artifact',oracle_text:''},'graveyard');
 put(s,0,{name:'Kindred instant',type_line:'Kindred Instant — Elf',oracle_text:''},'graveyard');
 assert.equal(E.canActivate(s,0,door,1),false);
 put(s,0,{name:'Enchantment',type_line:'Enchantment',oracle_text:''},'graveyard');
 assert.equal(E.canActivate(s,0,door,1),true);
 E.activate(s,0,door.id,1);both(s);assert.equal(door.face,1);
 door.tapped=false;
 assert.ok(E.payment(x,'{U}{U}{U}{U}{U}',[door.id]));
 assert.equal(E.payment(x,'{U}{U}{U}{U}{U}{U}',[door.id]),null);
 assert.equal(E.payment(x,'{R}{U}',[door.id]),null);
 E.activate(s,0,door.id,0);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['G']);
 assert.deepEqual(x.pool.map(unit=>unit.cols),Array.from({length:5},()=>['G']));
}

// Granted Storm creates a separate trigger for each instance.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Prismari, the Inspiration','{5}{U}{R}',7,7,
  'Flying\nWard—Pay 5 life.\nInstant and sorcery spells you cast have storm.'));
 const first=put(s,0,elf('First spell'),'hand');lands(s,0,forest,2);
 E.cast(s,0,first.id);both(s);
 const storm=put(s,0,{...C.grapeshot,mana_cost:'{0}'},'hand');
 E.cast(s,0,storm.id,'player1');assert.equal(s.stack.length,3);
 assert.equal(s.stack[0].card.id,storm.id);
 assert.ok(x.field.includes(first));
}

// Quandrix grants Cascade to instants and sorceries cast from hand.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Quandrix, the Proof','{4}{G}{U}',6,6,
  'Flying, trample\nCascade\nInstant and sorcery spells you cast from your hand have cascade.'));
 lands(s,0,forest,3);
 const fast={name:'Test flashback spell',type_line:'Instant',mana_cost:'{1}',
  oracle_text:'You gain 2 life.\nFlashback {1}'};
 const grave=put(s,0,fast,'graveyard');
 E.cast(s,0,grave.id,null,null,{flashback:true});assert.equal(s.stack.length,1);both(s);
 const hand=put(s,0,fast,'hand');
 const hit={name:'Cascade hit',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You gain 3 life.',id:'granted-cascade'};
 x.library.unshift(hit);
 E.cast(s,0,hand.id);assert.equal(s.stack.length,2);
 both(s);assert.equal(s.pending?.card,hit.id);
 E.cast(s,0,hit.id,null,null,{offer:true});assert.equal(s.stack.length,2);
 both(s);both(s);assert.equal(x.life,27);
}

// Damage replacements apply to opposing players and permanents, with combat restrictions.
{
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,creature('Tomik, Izzet Sparkmage','{1}{R}',1,2,'Prowess\nIf a source you control would deal noncombat damage to an opponent or a permanent an opponent controls, it deals that much damage plus 1 instead.'));
 put(s,0,creature('Twinflame Tyrant','{3}{R}{R}',3,5,'Flying\nIf a source you control would deal damage to an opponent or a permanent an opponent controls, it deals double that damage instead.'));
 const foe=put(s,1,elf('Opponent permanent',1,15)),ally=put(s,0,elf('Friendly permanent',1,15));
 function hit(target){
  const bolt=put(s,0,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',
   oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
  E.cast(s,0,bolt.id,target);both(s);
 }
 hit(foe.id);assert.equal(foe.damage,4);
 hit(ally.id);assert.equal(ally.damage,1);
 hit('player0');assert.equal(x.life,19);
 hit('player1');assert.equal(y.life,16);
 const striker=put(s,0,elf('Unblocked striker',1,2));
 toCombat(s);E.attack(s,0,[striker.id]);both(s);E.block(s,1,{});both(s);
 assert.equal(y.life,14);
}

{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,mountain,5);
 const fire=put(s,0,{name:'Fated Firepower',type_line:'Enchantment',mana_cost:'{X}{R}{R}{R}',
  oracle_text:'Flash\nThis enchantment enters with X fire counters on it.\nIf a source you control would deal damage to an opponent or a permanent an opponent controls, it deals that much damage plus an amount of damage equal to the number of fire counters on this enchantment instead.'},'hand');
 E.cast(s,0,fire.id,null,null,{x:2});both(s);
 assert.ok(x.field.includes(fire));assert.equal(fire.counters.fire,2);
 const bolt=()=>put(s,0,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',
   oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
 E.cast(s,0,bolt().id,'player1');both(s);assert.equal(y.life,17);
 fire.counters.fire=1;
 E.cast(s,0,bolt().id,'player1');both(s);assert.equal(y.life,15);
}

{
 const s=table();
 const pet=put(s,0,creature('Prehistoric Pet','{W}',1,2,
  "This creature can't be blocked by creatures with greater power.\n{1}{W}, {T}: Return another target creature you control to its owner's hand. Activate only during your turn."));
 const strong=put(s,1,elf('Strong blocker',2,2)),equal=put(s,1,elf('Equal blocker',1,2));
 toCombat(s);E.attack(s,0,[pet.id]);both(s);
 assert.throws(()=>E.block(s,1,{[pet.id]:strong.id}),/cannot block/i);
 E.block(s,1,{[pet.id]:equal.id});
 assert.deepEqual(s.blocks[pet.id],[equal.id]);
}

// Combat prevention can cover either participant, or only damage to the blocker.
for(const fog of [true,false]){
 const s=table();
 const attacker=put(s,0,elf('Attacker',4,6));
 const blocker=put(s,1,fog?creature('Fog Bank','{1}{U}',0,2,
  'Defender\nFlying\nPrevent all combat damage that would be dealt to and dealt by this creature.','Creature — Wall'):
  creature('Diamond Weapon','{7}{G}{G}',8,8,
   'This spell costs {1} less to cast for each permanent card in your graveyard.\nReach\nImmune — Prevent all combat damage that would be dealt to Diamond Weapon.',
   'Legendary Artifact Creature — Elemental'),'field',fog?{boost:2}:{keywords:['Reach','Immune']});
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{[attacker.id]:blocker.id});both(s);
 assert.equal(blocker.damage,0);
 assert.equal(s.players[0].field.includes(attacker),fog);
 if(fog)assert.equal(attacker.damage,0);
}

// The Barricade shields other friendly creatures only from noncombat damage.
{
 const s=table();
 const wall=put(s,0,creature('Crystal Barricade','{1}{W}',0,4,
  'Defender\nYou have hexproof.\nPrevent all noncombat damage that would be dealt to other creatures you control.',
  'Artifact Creature — Wall'));
 const ally=put(s,0,elf('Friendly creature',2,4)),foe=put(s,1,elf('Opposing creature',2,4));
 for(const target of [wall,ally,foe]){
  const bolt=put(s,0,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
  E.cast(s,0,bolt.id,target.id);both(s);
 }
 assert.deepEqual([wall.damage,ally.damage,foe.damage],[1,0,1]);
 toCombat(s);E.attack(s,0,[ally.id]);both(s);E.block(s,1,{[ally.id]:foe.id});both(s);
 assert.equal(ally.damage,2);
}

// Eerie Interference prevents creature damage to you or your creatures for this turn.
{
 const s=table(),x=s.players[0];
 lands(s,0,plains,3);
 const ally=put(s,0,elf('Friendly creature',2,4));
 const foe=put(s,1,creature('Pinger','{0}',1,1,'{T}: Pinger deals 1 damage to any target.'));
 const protection=put(s,0,{name:'Eerie Interference',type_line:'Instant',mana_cost:'{2}{W}',
  oracle_text:'Prevent all damage that would be dealt to you and creatures you control this turn by creatures.'},'hand');
 E.cast(s,0,protection.id);both(s);
 s.priority=1;E.activate(s,1,foe.id,0,'player0');both(s);assert.equal(x.life,20);
 const spell=put(s,1,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
 s.priority=1;E.cast(s,1,spell.id,ally.id);both(s);assert.equal(ally.damage,1);
 s.turn++;foe.tapped=false;s.priority=1;
 E.activate(s,1,foe.id,0,'player0');both(s);assert.equal(x.life,19);
}

// Hare Apparent counts the other creatures with its printed name.
{
 const s=table(),x=s.players[0];
 const hare=creature('Hare Apparent','{1}{W}',2,2,
  'When this creature enters, create a number of 1/1 white Rabbit creature tokens equal to the number of other creatures you control named Hare Apparent.\nA deck can have any number of cards named Hare Apparent.',
  'Creature — Rabbit Noble');
 lands(s,0,plains,6);
 put(s,1,hare);
 for(let i=0;i<3;i++){
  const card=put(s,0,hare,'hand');E.cast(s,0,card.id);both(s);
  if(s.stack.length)both(s);
  assert.equal(x.field.filter(c=>c.token&&c.name==='Rabbit token').length,i*(i+1)/2);
 }
}

// Emblems outlive their planeswalkers and apply to future creatures and spell casts.
{
 const s=table(),x=s.players[0];
 const ajani=put(s,0,{name:'Ajani Resolute',type_line:'Legendary Planeswalker — Ajani',loyalty:'2',oracle_text:
  'Whenever you gain life, put a loyalty counter on Ajani.\n0: You gain 1 life.\n−4: Create a 2/2 white Cat Soldier creature token named Ajani\'s Pridemate with "Whenever you gain life, put a +1/+1 counter on this token."\n−10: You get an emblem with "Creatures you control get +2/+2."'},'field',{counters:{loyalty:10}});
 assert.equal(E.support(ajani).abilities[1].effects[0].named,"Ajani's Pridemate");
 E.activate(s,0,ajani.id,2);both(s);assert.ok(x.graveyard.includes(ajani));
 const ally=put(s,0,creature('Later creature','{0}',1,1),'hand');
 E.cast(s,0,ally.id);both(s);assert.deepEqual([E.pw(ally),E.tg(ally)],[3,3]);
 const ral=put(s,0,{name:'Ral, Crackling Wit',type_line:'Legendary Planeswalker — Ral',loyalty:'4',oracle_text:
  'Whenever you cast a noncreature spell, put a loyalty counter on Ral.\n+1: Create a 1/1 blue and red Otter creature token with prowess.\n−3: Draw three cards, then discard two cards.\n−10: Draw three cards. You get an emblem with "Instant and sorcery spells you cast have storm."'},
  'field',{counters:{loyalty:10}});
 E.activate(s,0,ral.id,2);both(s);assert.ok(x.graveyard.includes(ral));assert.equal(x.hand.length,3);
 const bolt=put(s,0,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
 E.cast(s,0,bolt.id,'player1');assert.equal(s.stack.length,2);
 const botTable=table();botTable.active=1;botTable.priority=1;
 const botRal=put(botTable,1,{name:ral.name,type_line:ral.type_line,loyalty:ral.loyalty,oracle_text:ral.oracle_text},
  'field',{counters:{loyalty:10}});
 assert.equal(E.bot(botTable),true);assert.ok(botTable.players[1].graveyard.includes(botRal));
 both(botTable);assert.equal(botTable.players[1].emblems[0].storm,true);
}

// Activated discounts lock in the life changed before resolution and apply to each matching spell.
for(const gained of [true,false]){
 const s=table(),x=s.players[0],name=gained?'Will, Scion of Peace':'Rowan, Scion of War';
 const source=put(s,0,creature(name,gained?'{1}{W}{U}':'{1}{B}{R}',2,4,
  (gained?'Vigilance':'Menace')+'\n{T}: Spells you cast this turn that are '+(gained?'white and/or blue':'black and/or red')+
   ' cost {X} less to cast, where X is the amount of life you '+(gained?'gained':'lost')+' this turn. Activate only as a sorcery.',
  'Legendary Creature — Human Wizard'));
 const change=()=>put(s,0,{name:'Life change',type_line:'Instant',mana_cost:'{0}',
  oracle_text:gained?'You gain 2 life.':'You lose 2 life.'},'hand');
 E.cast(s,0,change().id);both(s);assert.equal(x.life,gained?22:18);
 E.activate(s,0,source.id,0);both(s);
 E.cast(s,0,change().id);both(s);assert.equal(x.life,gained?24:16);
 const mana=gained?plains:mountain,cost=gained?'{3}{W}':'{3}{R}';lands(s,0,mana,4);
 for(let i=0;i<2;i++){
  const card=put(s,0,creature('Matching spell '+i,cost,2,2),'hand');
  assert.equal(E.costFor(s,0,card),gained?'{1}{W}':'{1}{R}');
  E.cast(s,0,card.id);both(s);assert.ok(x.field.includes(card));
 }
 assert.equal(E.costFor(s,0,elf('Wrong color',2,2)),'{1}{G}');
 s.turn++;assert.equal(E.costFor(s,0,creature('Next turn',cost,2,2)),cost);
}

// An equipped creature supplies Glamdring's current power without changing other costs.
{
 const s=table(),host=put(s,0,elf('Equipment bearer',2,2));
 const gear=put(s,0,{name:'Glamdring, Foe-hammer // Gleam of Death',layout:'adventure',
  type_line:'Legendary Artifact — Equipment // Sorcery — Adventure',mana_cost:'{2}',card_faces:[
   {name:'Glamdring, Foe-hammer',type_line:'Legendary Artifact — Equipment',mana_cost:'{2}',
    oracle_text:"Instant and sorcery spells you cast cost {X} less to cast, where X is equipped creature's power.\nEquip {2}"},
   {name:'Gleam of Death',type_line:'Sorcery — Adventure',mana_cost:'{3}{U}',
    oracle_text:'Mill six cards, then put all instant and sorcery cards from among them into your hand.'}
  ]},'field',{attachedTo:host.id});
 const spell={name:'Test sorcery',type_line:'Sorcery',mana_cost:'{4}{U}',oracle_text:'Draw a card.'};
 assert.equal(E.costFor(s,0,spell),'{2}{U}');
 host.counters={'+1/+1':1};assert.equal(E.costFor(s,0,spell),'{1}{U}');
 assert.equal(E.costFor(s,0,elf()),'{1}{G}');
 delete gear.attachedTo;assert.equal(E.costFor(s,0,spell),'{4}{U}');
}

// Granted Mayhem checks the current graveyard and uses a separate casting permission.
{
 const s=table(),x=s.players[0];lands(s,0,forest,4);
 const norman=put(s,0,{name:'Norman Osborn // Green Goblin',layout:'transform',
  type_line:'Legendary Creature — Human Scientist Villain // Legendary Creature — Goblin Human Villain',
  mana_cost:'{1}{U}',power:'1',toughness:'1',card_faces:[
   {name:'Norman Osborn',type_line:'Legendary Creature — Human Scientist Villain',mana_cost:'{1}{U}',power:'1',toughness:'1',
    oracle_text:"Norman Osborn can't be blocked.\nWhenever Norman Osborn deals combat damage to a player, he connives.\n{1}{U}{B}{R}: Transform Norman Osborn. Activate only as a sorcery."},
   {name:'Green Goblin',type_line:'Legendary Creature — Goblin Human Villain',mana_cost:'',power:'3',toughness:'3',
    oracle_text:'Flying, menace\nSpells you cast from your graveyard cost {2} less to cast.\nGoblin Formula — Each nonland card in your graveyard has mayhem. The mayhem cost is equal to its mana cost.'}
  ]});
 const ordinary=put(s,0,creature('Later discarded','{3}{G}',2,2),'hand');
 const milled=put(s,0,elf('Not discarded'),'graveyard');
 const discard=put(s,0,{name:'Discard cost',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'As an additional cost to cast this spell, discard a card.\nDraw a card.'},'hand');
 E.cast(s,0,discard.id,null,null,{extra:ordinary.id});both(s);
 assert.equal(E.graveCasting(s,0,ordinary,'granted-mayhem'),null);
 norman.face=1;
 assert.equal(E.graveCasting(s,0,milled,'granted-mayhem'),null);
 assert.equal(E.graveCasting(s,0,ordinary,'granted-mayhem'),ordinary);
 assert.equal(E.costFor(s,0,ordinary,null,{grave:'granted-mayhem'}),'{1}{G}');
 assert.equal(E.costFor(s,0,{...ordinary,id:'similar-from-hand'}),'{3}{G}');
 E.cast(s,0,ordinary.id,null,null,{grave:'granted-mayhem'});both(s);assert.ok(x.field.includes(ordinary));
}

// Discard and sacrifice trigger their rewards on the stack after costs have been paid.
{
 const s=table(),x=s.players[0];
 const titan=put(s,0,creature('Titanbones, Towering Heart','{3}{G}',4,4,
  'Reach\nWhenever you gain life, put two +1/+1 counters on Titanbones.\nWhen you discard this card, you gain 3 life.',
  'Legendary Creature — Skeleton Druid'),'hand');
 const discard=put(s,0,{name:'Discard cost',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'As an additional cost to cast this spell, discard a card.\nDraw a card.'},'hand');
 E.cast(s,0,discard.id,null,null,{extra:titan.id});assert.equal(x.life,20);
 both(s);assert.equal(x.life,23);both(s);
 const novelist=put(s,0,creature('Crime Novelist','{2}{R}',1,3,
  'Whenever you sacrifice an artifact, put a +1/+1 counter on Crime Novelist and add {R}.','Creature — Goblin Bard'));
 const artifact=put(s,0,{name:'Artifact to sacrifice',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const cost=put(s,0,{name:'Sacrifice cost',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'As an additional cost to cast this spell, sacrifice an artifact.\nDraw a card.'},'hand');
 E.cast(s,0,cost.id,null,null,{extra:artifact.id});assert.ok(x.graveyard.includes(artifact));
 assert.equal(novelist.counters?.['+1/+1'],undefined);assert.equal(x.pool?.length||0,0);
 assert.equal(s.stack.length,2);
 both(s);assert.equal(novelist.counters['+1/+1'],1);assert.deepEqual(x.pool.map(m=>m.cols),[['R']]);
}

// The owner chooses where the permanent goes, even when someone else controls it.
for(const position of ['second from the top','bottom']){
 const s=table(),x=s.players[0];lands(s,0,island,5);
 const borrowed=put(s,1,elf('Borrowed permanent'),'field',{owner:0});
 const top=x.library[0];
 const lesson=put(s,0,{name:'Lost Days',type_line:'Instant — Lesson',mana_cost:'{4}{U}',
  oracle_text:'The owner of target creature or enchantment puts it into their library second from the top or on the bottom. You create a Clue token.'},'hand');
 E.cast(s,0,lesson.id,borrowed.id);both(s);
 assert.equal(s.pending?.controller,0);assert.equal(x.field.some(c=>c.token),false);
 E.lookDone(s,0,[position]);assert.equal(x.library[0],top);
 assert.equal(position==='bottom'?x.library.at(-1):x.library[1],borrowed);
 assert.ok(x.field.some(c=>c.name==='Clue'));
}

{
 const s=table(),x=s.players[0];s.mode='hotseat';lands(s,0,island,4);
 const threat=put(s,1,elf('Opposing creature')),scout=put(s,0,elf('Conniving creature'));
 const discard=put(s,0,elf('Nonland discard'),'hand');
 const stratagem=put(s,0,{name:"Trickster's Stratagem",type_line:'Sorcery',mana_cost:'{3}{U}',
  oracle_text:'The owner of target creature an opponent controls puts it into their library second from the top or on the bottom. Then up to one target creature you control connives.'},'hand');
 E.cast(s,0,stratagem.id,[threat.id,scout.id]);both(s);assert.equal(s.pending?.controller,1);
 E.lookDone(s,1,['bottom']);assert.equal(s.players[1].library.at(-1),threat);
 assert.equal(s.pending?.mode,'discard');E.lookDone(s,0,[discard.id]);
 assert.ok(x.graveyard.includes(discard));assert.equal(scout.counters['+1/+1'],1);
}

// Finish the ability for its original controller after another player searches.
for(const search of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];s.mode='hotseat';lands(s,0,forest,1);
 const fault=put(s,0,{name:'Volatile Fault',type_line:'Land — Cave',oracle_text:
  "{T}: Add {C}.\n{1}, {T}, Sacrifice this land: Destroy target nonbasic land an opponent controls. That player may search their library for a basic land card, put it onto the battlefield, then shuffle. You create a Treasure token."});
 const target=put(s,1,{name:'Nonbasic',type_line:'Land',oracle_text:'{T}: Add {C}.'});
 const basic=put(s,1,plains,'library');
 E.activate(s,0,fault.id,0,target.id);both(s);
 assert.ok(y.graveyard.includes(target));assert.equal(s.pending?.controller,1);
 E.lookDone(s,1,[search?'search':'decline']);
 if(search){assert.equal(s.pending?.mode,'search');E.lookDone(s,1,[basic.id]);}
 assert.equal(y.field.includes(basic),search);
 assert.ok(x.field.some(c=>c.name==='Treasure'));assert.equal(y.field.some(c=>c.name==='Treasure'),false);
}

{
 const s=table(),y=s.players[1];s.mode='hotseat';lands(s,0,mountain,4);
 const hellkite=put(s,0,creature('Magmatic Hellkite','{2}{R}{R}',4,5,'Flying\nWhen this creature enters, destroy target nonbasic land an opponent controls. Its controller searches their library for a basic land card, puts it onto the battlefield tapped with a stun counter on it, then shuffles.','Creature — Dragon'),'hand');
 const target=put(s,1,{name:'Nonbasic',type_line:'Land',oracle_text:'{T}: Add {C}.'});
 const basic=put(s,1,plains,'library');
 E.cast(s,0,hellkite.id);both(s);E.targetDone(s,0,target.id);both(s);
 assert.equal(s.pending?.mode,'search');E.lookDone(s,1,[basic.id]);
 assert.ok(y.field.includes(basic));assert.equal(basic.tapped,true);assert.equal(basic.counters.stun,1);
}

// The Buzzcrusher chooses without targeting, then destroys all chosen lands before anyone searches.
{
 const s=table(),x=s.players[0],y=s.players[1];s.mode='hotseat';lands(s,0,mountain,4);
 const cave={name:'Test Cave',type_line:'Land — Cave',oracle_text:'{T}: Add {C}.'};
 const home=put(s,0,cave),away=put(s,1,cave);
 const buzz=put(s,0,creature("Krenko's Buzzcrusher",'{2}{R}{R}',4,4,
  'Flying, trample\nWhen this creature enters, for each player, destroy up to one nonbasic land that player controls. For each land destroyed this way, its controller may search their library for a basic land card, put it onto the battlefield tapped, then shuffle.',
  'Artifact Creature — Insect Thopter'),'hand');
 E.cast(s,0,buzz.id);both(s);if(s.stack.length)both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[home.id]);
 assert.ok(x.field.includes(home));E.lookDone(s,0,[away.id]);
 assert.ok(x.graveyard.includes(home));assert.ok(y.graveyard.includes(away));
 assert.equal(s.pending?.controller,0);E.lookDone(s,0,['decline']);
 assert.equal(s.pending?.controller,1);E.lookDone(s,1,['decline']);
 assert.equal(s.pending,null);
}

// Fleeting Flight prevents combat damage only.
{
 const s=table();lands(s,0,plains,1);
 const ally=put(s,0,elf('Protected creature',2,2));
 const rival=put(s,1,creature('Reach blocker','{1}{G}',4,5,'Reach'));
 const protection=put(s,0,{name:'Fleeting Flight',type_line:'Instant',mana_cost:'{W}',
  oracle_text:'Put a +1/+1 counter on target creature. It gains flying until end of turn. Prevent all combat damage that would be dealt to it this turn.'},'hand');
 E.cast(s,0,protection.id,ally.id);both(s);
 assert.equal(ally.counters['+1/+1'],1);assert.ok(E.has(ally,'flying'));
 const bolt=put(s,1,{name:'Test Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Test Bolt deals 1 damage to any target.'},'hand');
 s.priority=1;E.cast(s,1,bolt.id,ally.id);both(s);assert.equal(ally.damage,1);
 toCombat(s);E.attack(s,0,[ally.id]);both(s);E.block(s,1,{[ally.id]:rival.id});both(s);
 assert.equal(ally.damage,1);assert.equal(rival.damage,3);
}

// An activated Aura uses the last creature it enchanted if the Aura leaves first.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,2);lands(s,1,plains,1);
 const aura=put(s,0,{name:'Dramatic Accusation',type_line:'Enchantment — Aura',mana_cost:'{2}{U}',
  oracle_text:"Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step.\n{U}{U}: Shuffle enchanted creature into its owner's library."});
 const host=put(s,0,elf('Borrowed creature'),'field',{owner:1});aura.attachedTo=host.id;
 E.activate(s,0,aura.id,0);
 const response=put(s,1,{name:'Remove Aura',type_line:'Instant',mana_cost:'{W}',oracle_text:'Destroy target enchantment.'},'hand');
 E.pass(s,0);E.cast(s,1,response.id,aura.id);both(s);assert.ok(x.graveyard.includes(aura));
 both(s);assert.ok(y.library.includes(host));assert.equal(x.field.includes(host),false);
}

// Gandalf's owner draws even when another player controlled the ability.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,6);
 const gandalf=put(s,0,creature('Gandalf, Wandering Wizard','{4}{U}',3,4,
  "Ward {3}\n{6}: Gandalf's owner shuffles him into their library and draws three cards.",
  'Legendary Creature — Avatar Wizard'),'field',{owner:1});
 const before=y.library.length;
 E.activate(s,0,gandalf.id,0);both(s);
 assert.equal(x.hand.length,0);assert.equal(y.hand.length,3);assert.equal(y.library.length,before-2);
 assert.ok(y.library.includes(gandalf)||y.hand.includes(gandalf));
}

{
 const s=table(),x=s.players[0],y=s.players[1];s.mode='hotseat';lands(s,0,plains,2);
 const creatureCard=put(s,1,elf('Exile target'),'field',{owner:0});
 const basic=put(s,1,forest,'library');
 const spell=put(s,0,{name:'70,000 Light-Years from Home',type_line:'Sorcery',mana_cost:'{1}{W}',oracle_text:
  'Exile target creature or Spacecraft. Its controller may search their library for a basic land card, reveal it, put it into their hand, then shuffle.'},'hand');
 E.cast(s,0,spell.id,creatureCard.id);both(s);
 assert.ok(x.exile.includes(creatureCard));assert.equal(s.pending?.controller,1);
 E.lookDone(s,1,['search']);assert.equal(s.pending?.mode,'search');E.lookDone(s,1,[basic.id]);
 assert.ok(y.hand.includes(basic));assert.equal(x.hand.includes(basic),false);
}

// Locking a Room can remove its last unlocked door and unlocking it again fires its ability.
{
 const s=table(),x=s.players[0];lands(s,0,forest,3);
 const room=put(s,0,{name:'Entry Door // Second Door',layout:'split',
  type_line:'Enchantment — Room // Enchantment — Room',card_faces:[
   {name:'Entry Door',type_line:'Enchantment — Room',mana_cost:'{1}',oracle_text:'When you unlock this door, you gain 2 life.'},
   {name:'Second Door',type_line:'Enchantment — Room',mana_cost:'{4}',oracle_text:''}
  ]},'field',{roomDoors:1});
 const keys=put(s,0,{name:'Keys to the House',type_line:'Artifact',mana_cost:'{1}',oracle_text:
  '{1}, {T}, Sacrifice this artifact: Search your library for a basic land card, reveal it, put it into your hand, then shuffle.\n{3}, {T}, Sacrifice this artifact: Lock or unlock a door of target Room you control. Activate only as a sorcery.'});
 E.activate(s,0,keys.id,1,room.id);both(s);E.lookDone(s,0,['0']);
 assert.equal(room.roomDoors,0);assert.ok(x.graveyard.includes(keys));
 const marina=put(s,0,creature('Marina Vendrell','{W}{U}{B}{R}{G}',3,5,
  'When Marina Vendrell enters, reveal the top seven cards of your library. Put all enchantment cards from among them into your hand and the rest on the bottom of your library in a random order.\n{T}: Lock or unlock a door of target Room you control. Activate only as a sorcery.',
  'Legendary Creature — Human Warlock'));
 E.activate(s,0,marina.id,0,room.id);both(s);E.lookDone(s,0,['0']);both(s);
 assert.equal(room.roomDoors,1);assert.equal(x.life,22);
}

// Caradora applies to Vehicles even while they are uncrewed.
{
 const s=table();
 put(s,0,creature('Caradora, Heart of Alacria','{2}{G}{W}',4,2,
  'When Caradora enters, you may search your library for a Mount or Vehicle card, reveal it, put it into your hand, then shuffle.\nIf one or more +1/+1 counters would be put on a creature or Vehicle you control, that many plus one +1/+1 counters are put on it instead.',
  'Legendary Creature — Human Knight'));
 const vehicle=put(s,0,{name:'Uncrewed vehicle',type_line:'Artifact — Vehicle',mana_cost:'{0}',oracle_text:'Crew 2',power:'3',toughness:'3'});
 const artifact=put(s,0,{name:'An artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 for(const target of [vehicle,artifact]){
  const spell=put(s,0,{name:'Counter spell',type_line:'Instant',mana_cost:'{0}',
   oracle_text:'Put a +1/+1 counter on target permanent.'},'hand');
  E.cast(s,0,spell.id,target.id);both(s);
 }
 assert.equal(vehicle.counters['+1/+1'],2);assert.equal(artifact.counters['+1/+1'],1);
}

// Copy spells use the paid X and preserve each chosen permanent's printed values.
{
 const s=table(),x=s.players[0];lands(s,0,mountain,5);
 const target=put(s,0,elf('Original',3,4),'field',{counters:{'+1/+1':2}});
 const spell=put(s,0,{name:'Devastating Onslaught',type_line:'Sorcery',mana_cost:'{X}{X}{R}',oracle_text:
  'Create X tokens that are copies of target artifact or creature you control. Those tokens gain haste until end of turn. Sacrifice them at the beginning of the next end step.'},'hand');
 E.cast(s,0,spell.id,target.id,null,{x:2});both(s);
 const tokens=x.field.filter(c=>c.token);
 assert.equal(tokens.length,2);
 assert.ok(tokens.every(c=>E.pw(c)===3&&E.tg(c)===4&&E.has(c,'haste')&&c.copyExpires?.zone==='graveyard'));
}

{
 const s=table(),x=s.players[0];lands(s,0,mountain,5);
 const one=put(s,1,elf('First original',2,2)),two=put(s,1,elf('Second original',3,4));
 put(s,1,elf('Unchosen creature'));put(s,0,elf('Friendly creature'));
 const spell=put(s,0,{name:'Dominion Infiltration',type_line:'Sorcery',mana_cost:'{X}{R}{R}{R}',oracle_text:
  "Choose X target creatures your opponents control. For each of them, create a token that's a copy of that creature, except it has changeling. Those tokens gain haste. Exile those tokens at the beginning of the next end step."},'hand');
 E.cast(s,0,spell.id,[one.id,two.id],null,{x:2});both(s);
 const tokens=x.field.filter(c=>c.token);
 assert.deepEqual(tokens.map(c=>c.name),[one.name,two.name]);
 assert.ok(tokens.every(c=>E.has(c,'changeling')&&E.has(c,'haste')&&c.copyExpires?.zone==='exile'));
}

// Echocasting creates its token on the target player's battlefield.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,6);
 const target=put(s,0,elf('Gifted copy',2,4));
 const spell=put(s,0,{name:'Echocasting Symposium',type_line:'Sorcery — Lesson',mana_cost:'{4}{U}{U}',oracle_text:
  "Target player creates a token that's a copy of target creature you control.\nParadigm"},'hand');
 E.cast(s,0,spell.id,['player1',target.id]);both(s);
 assert.ok(x.exile.includes(spell));assert.equal(x.field.some(c=>c.token),false);
 assert.ok(y.field.some(c=>c.token&&c.owner===1&&c.name===target.name));
}

// Face Yourself gives each copy its own intervening-if sacrifice trigger.
for(const keep of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,mountain,7);
 put(s,1,elf('Copied foe',2,4));
 if(keep)put(s,0,{name:'Planeswalker',type_line:'Legendary Planeswalker — Test',loyalty:'3',oracle_text:'0: You gain 1 life.'},'field',{counters:{loyalty:3}});
 const spell=put(s,0,{name:'Face Yourself',type_line:'Sorcery',mana_cost:'{5}{R}{R}',oracle_text:
  'For each creature target player controls, create a token that\'s a copy of that creature, except it has haste and "At the beginning of the end step, if you don\'t control a planeswalker, sacrifice this token."'},'hand');
 E.cast(s,0,spell.id,'player1');both(s);
 const token=x.field.find(c=>c.token);assert.ok(token&&E.has(token,'haste'));
 toCombat(s);E.attack(s,0,[]);
 for(let i=0;i<10&&s.phase!=='end';i++)both(s);
 assert.equal(s.phase,'end');if(s.stack.length)both(s);
 assert.equal(x.field.includes(token),keep);
}

{
 const s=table(),x=s.players[0];lands(s,0,swamp,1);
 const joo=put(s,0,creature('Joo Dee, One of Many','{1}{B}',1,1,
  "{B}, {T}: Surveil 1. Create a token that's a copy of this creature, then sacrifice an artifact or creature. Activate only as a sorcery.",'Creature — Human Advisor'));
 const spare=put(s,0,{name:'Spare artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 E.activate(s,0,joo.id,0);both(s);assert.equal(s.pending?.mode,'surveil');
 E.lookDone(s,0,[]);assert.equal(s.pending?.mode,'sacrificeGroup');
 const token=x.field.find(c=>c.token);assert.ok(token);assert.equal(token.name,joo.name);
 E.lookDone(s,0,[spare.id]);assert.ok(x.graveyard.includes(spare));assert.ok(x.field.includes(token));
}

{
 const s=table(),x=s.players[0],y=s.players[1];
 const harvester=put(s,0,creature('Abyssal Harvester','{1}{B}{B}',3,2,
  "{T}: Exile target creature card from a graveyard that was put there this turn. Create a token that's a copy of it, except it's a Nightmare in addition to its other types. Then exile all other Nightmare tokens you control.",'Creature — Demon Warlock'));
 const old=put(s,1,elf('Older creature'),'graveyard',{graveEntryTurn:s.turn-1});
 const newer=put(s,1,elf('Recent creature',3,4),'graveyard',{graveEntryTurn:s.turn});
 const oldToken=put(s,0,{...elf('Previous Nightmare'),type_line:'Token Creature — Nightmare',token:true});
 const target=E.support(harvester).abilities[0].target;
 assert.deepEqual(E.targets(s,0,{abilityProfile:{kind:'spell',target}}),[newer.id]);
 E.activate(s,0,harvester.id,0,newer.id);both(s);
 assert.ok(y.graveyard.includes(old));assert.ok(y.exile.includes(newer));assert.equal(x.field.includes(oldToken),false);
 assert.ok(x.field.some(c=>c.token&&c.name===newer.name&&c.type_line.includes('Nightmare')));
}

// Combat copies survive losing their original before the copy trigger resolves.
{
 const s=table(),x=s.players[0];lands(s,1,mountain,1);
 const attacker=put(s,0,creature('Legendary scout','{1}{G}',2,2,'','Legendary Creature — Elf'));
 put(s,0,{name:'Impostor Syndrome',type_line:'Enchantment',mana_cost:'{4}{U}{U}',oracle_text:
  "Whenever a nontoken creature you control deals combat damage to a player, create a token that's a copy of it, except it isn't legendary."});
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{});both(s);
 assert.equal(s.stack.length,1);
 const bolt=put(s,1,{name:'Test Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Test Bolt deals 2 damage to any target.'},'hand');
 if(s.priority===0)E.pass(s,0);
 E.cast(s,1,bolt.id,attacker.id);both(s);assert.ok(x.graveyard.includes(attacker));
 both(s);assert.ok(x.field.some(c=>c.token&&c.name===attacker.name&&!c.type_line.includes('Legendary')));
}

// Leviathan taxes using the graveyard after surveil, and Brush Off checks the target's spell type.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,3);
 const mills=put(s,0,elf('Surveilled creature'),'library');x.library.unshift(x.library.pop());
 const enemy=put(s,1,{name:'Opponent instant',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 s.priority=1;E.cast(s,1,enemy.id);E.pass(s,1);
 const brush={name:'Brush Off',type_line:'Instant',mana_cost:'{2}{U}{U}',
  oracle_text:'This spell costs {1}{U} less to cast if it targets an instant or sorcery spell.\nCounter target spell.'};
 assert.equal(E.costFor(s,0,brush,enemy.id),'{1}{U}');
 assert.equal(E.costFor(s,0,brush),'{2}{U}{U}');
 const spell=put(s,0,{name:'Swallowed by Leviathan',type_line:'Instant',mana_cost:'{2}{U}',
  oracle_text:'Choose target spell. Surveil 2, then counter the chosen spell unless its controller pays {1} for each card in your graveyard.'},'hand');
 E.cast(s,0,spell.id,enemy.id);both(s);assert.equal(s.pending?.mode,'surveil');
 E.lookDone(s,0,[mills.id]);assert.ok(x.graveyard.includes(mills));assert.ok(y.graveyard.includes(enemy));
}

{
 const s=table(),y=s.players[1];s.mode='hotseat';
 lands(s,0,forest,2);lands(s,0,island,1);lands(s,1,island,4);
 const ally=put(s,0,elf('Mutation recipient',2,2));
 const enemy=put(s,1,{name:'Opponent instant',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 s.priority=1;E.cast(s,1,enemy.id);E.pass(s,1);
 const spell=put(s,0,{name:'Repulsive Mutation',type_line:'Instant',mana_cost:'{X}{G}{U}',
  oracle_text:'Put X +1/+1 counters on target creature you control. Then counter up to one target spell unless its controller pays mana equal to the greatest power among creatures you control.'},'hand');
 E.cast(s,0,spell.id,[ally.id,enemy.id],null,{x:1});both(s);
 assert.equal(E.pw(ally),3);assert.equal(s.pending?.cost,'{3}');assert.equal(s.pending?.controller,1);
 E.lookDone(s,1,[]);assert.ok(y.graveyard.includes(enemy));
}

// A paid-for activated ability can be countered without undoing the cost.
{
 const s=table();lands(s,0,island,3);
 const source=put(s,1,creature('Activated source','{W}',1,2,'{T}: You gain 1 life.'));
 s.priority=1;E.activate(s,1,source.id,0);const ability=s.stack.at(-1).card;
 E.pass(s,1);
 const answer=put(s,0,{name:"Louisoix's Sacrifice",type_line:'Instant',mana_cost:'{U}',oracle_text:
  'As an additional cost to cast this spell, sacrifice a legendary creature or pay {2}.\nCounter target activated ability, triggered ability, or noncreature spell.'},'hand');
 E.cast(s,0,answer.id,ability.id,null,{extra:'pay-mana'});both(s);
 assert.equal(s.stack.length,0);assert.equal(source.tapped,true);assert.equal(s.players[1].life,20);
}

{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,1);lands(s,1,mountain,1);
 const ally=put(s,0,elf('Protected creature'));
 const droid=put(s,0,creature('Fugitive Droid','{U}',1,1,
  "This creature can't be blocked if an artifact entered the battlefield under your control this turn.\n{U}, Sacrifice this creature: Counter target spell that targets an artifact or creature you control.",
  'Artifact Creature — Robot Scientist'));
 s.priority=1;
 const bolt=put(s,1,{name:'Test Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Test Bolt deals 2 damage to any target.'},'hand');
 E.cast(s,1,bolt.id,ally.id);E.pass(s,1);E.activate(s,0,droid.id,0,bolt.id);both(s);
 assert.ok(x.graveyard.includes(droid));assert.ok(y.graveyard.includes(bolt));assert.equal(ally.damage,0);
}

// The counterspell grants the caster permission even when someone else owns the exiled card.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,6);lands(s,1,forest,2);
 s.active=1;s.priority=1;
 const target=put(s,1,elf('Captured creature'),'hand');E.cast(s,1,target.id);E.pass(s,1);
 const decree=put(s,0,{name:"Thranduil's Decree",type_line:'Instant',mana_cost:'{4}{U}{U}',oracle_text:
  "Counter target spell. If a permanent spell is countered this way, exile it instead of putting it into its owner's graveyard. You may cast that card without paying its mana cost for as long as it remains exiled."},'hand');
 E.cast(s,0,decree.id,target.id);both(s);
 assert.ok(y.exile.includes(target));assert.equal(E.canAlt(s,0,target,'freeCast'),true);assert.equal(E.canAlt(s,1,target,'freeCast'),false);
 s.active=0;s.priority=0;s.phase='main1';
 E.cast(s,0,target.id,null,null,{alt:'freeCast'});both(s);assert.ok(x.field.includes(target));assert.equal(target.owner,1);
}

{
 const s=table(),x=s.players[0];lands(s,0,island,4);
 const wizard=put(s,0,creature('Friendly wizard','{U}',1,2,'','Creature — Human Wizard'));wizard.sick=true;
 lands(s,1,forest,2);
 const spell=put(s,1,{name:'Opponent instant',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:'Draw a card.'},'hand');
 s.priority=1;E.cast(s,1,spell.id);E.pass(s,1);
 const sculpt=put(s,0,{name:'Mana Sculpt',type_line:'Instant',mana_cost:'{1}{U}{U}',oracle_text:
  "Counter target spell. If you control a Wizard, add an amount of {C} equal to the amount of mana spent to cast that spell at the beginning of your next main phase."},'hand');
 E.cast(s,0,sculpt.id,spell.id);both(s);
 assert.equal(x.pool?.length||0,0);
 toCombat(s);E.attack(s,0,[]);for(let i=0;i<10&&s.phase!=='main2';i++)both(s);
 assert.equal(s.phase,'main2');assert.equal(s.stack.length,1);
 both(s);assert.deepEqual(x.pool.map(m=>m.cols),[['C'],['C']]);
}

// Counting successful counters excludes spells that can't be countered and includes abilities.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,island,4);
 const spell=put(s,1,{name:'Test spell',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 const secure=put(s,1,{name:'Uncounterable spell',type_line:'Instant',mana_cost:'{0}',oracle_text:"This spell can't be countered.\nDraw a card."},'hand');
 const source=put(s,1,creature('Activated source','{W}',1,2,'{T}: You gain 1 life.'));
 s.priority=1;E.cast(s,1,spell.id);E.cast(s,1,secure.id);E.activate(s,1,source.id,0);E.pass(s,1);
 const answer=put(s,0,{name:"Glen Elendra's Answer",type_line:'Instant',mana_cost:'{2}{U}{U}',oracle_text:
  "This spell can't be countered.\nCounter all spells your opponents control and all abilities your opponents control. Create a 1/1 blue and black Faerie creature token with flying for each spell and ability countered this way."},'hand');
 E.cast(s,0,answer.id);both(s);
 assert.deepEqual(s.stack.map(item=>item.card.id),[secure.id]);assert.ok(y.graveyard.includes(spell));
 assert.equal(x.field.filter(c=>c.token&&c.name==='Faerie token'&&E.has(c,'flying')).length,2);
}

// Graveyard casting pays zone-specific discard and sacrifice costs.
{
 const s=table(),x=s.players[0];lands(s,0,swamp,6);
 const ally=put(s,0,elf('Enchanted creature'));
 const discarded=put(s,0,elf('Discard payment'),'hand');
 const aura=put(s,0,{name:'Alien Symbiosis',type_line:'Enchantment — Aura',mana_cost:'{1}{B}',oracle_text:
  'Enchant creature\nEnchanted creature gets +1/+1, has menace, and is a Symbiote in addition to its other types.\nYou may cast this card from your graveyard by discarding a card in addition to paying its other costs.'},'graveyard');
 assert.throws(()=>E.cast(s,0,aura.id,ally.id,null,{grave:'native'}),/discard/i);
 E.cast(s,0,aura.id,ally.id,null,{grave:'native',extra:discarded.id});both(s);
 assert.ok(x.graveyard.includes(discarded));assert.equal(aura.attachedTo,ally.id);
 const body=put(s,0,creature('Wickerfolk Indomitable','{3}{B}',4,5,
  'You may cast this card from your graveyard by paying 2 life and sacrificing an artifact or creature in addition to paying its other costs.',
  'Artifact Creature — Scarecrow'),'graveyard');
 const artifact=put(s,0,{name:'Sacrifice payment',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 E.cast(s,0,body.id,null,null,{grave:'native',extra:artifact.id});both(s);
 assert.equal(x.life,18);assert.ok(x.graveyard.includes(artifact));assert.ok(x.field.includes(body));
}

// Noctis charges life for an artifact spell and its finality survives the granting source.
{
 const s=table(),x=s.players[0];lands(s,0,island,2);
 const noctis=put(s,0,creature('Noctis, Prince of Lucis','{1}{W}{U}{B}',4,3,
  'Lifelink\nYou may cast artifact spells from your graveyard by paying 3 life in addition to paying their other costs. If you cast a spell this way, that artifact enters with a finality counter on it.',
  'Legendary Creature — Human Noble'));
 const artifact=put(s,0,{name:'Recovered artifact',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'graveyard');
 E.cast(s,0,artifact.id,null,null,{grave:'grave-artifact-life'});
 x.field.splice(x.field.indexOf(noctis),1);both(s);
 assert.equal(x.life,17);assert.ok(x.field.includes(artifact));assert.equal(artifact.counters.finality,1);
}

// The Festival only grants casts in its controller's turn.
{
 const s=table(),x=s.players[0];lands(s,0,mountain,1);
 put(s,0,{name:'Festival of Embers',type_line:'Enchantment',mana_cost:'{4}{R}',oracle_text:
  'During your turn, you may cast instant and sorcery spells from your graveyard by paying 1 life in addition to their other costs.\nIf a card or token would be put into your graveyard from anywhere, exile it instead.\n{1}{R}: Sacrifice this enchantment.'});
 const spell=put(s,0,{name:'Ember spell',type_line:'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'},'graveyard');
 s.active=1;assert.equal(E.graveCasting(s,0,spell,'grave-instant-sorcery'),null);
 s.active=0;E.cast(s,0,spell.id,null,null,{grave:'grave-instant-sorcery'});both(s);
 assert.equal(x.life,19);assert.equal(x.hand.length,1);assert.ok(x.exile.includes(spell));
}

// Artifact creature permission is spent per source, and Leonardo checks either printed stat.
{
 const s=table(),x=s.players[0];lands(s,0,swamp,4);
 put(s,0,creature('Overflow Submatrix','{2}{B}',2,3,
  'Once during each of your turns, you may cast an artifact creature spell from your graveyard. If you cast a spell this way, that artifact creature enters with a finality counter on it.',
  'Artifact Creature — Borg'));
 put(s,0,creature('Leonardo, Sewer Samurai','{3}{W}',3,3,
  'Sneak {2}{W}{W}\nDouble strike\nDuring your turn, you may cast creature spells with power or toughness 1 or less from your graveyard. If you cast a spell this way, that creature enters with a finality counter on it.',
  'Legendary Creature — Mutant Ninja Turtle Samurai'));
 const artifact=put(s,0,creature('Artifact with both stats above one','{B}',2,2,'','Artifact Creature — Construct'),'graveyard');
 const second=put(s,0,creature('Another artifact creature','{B}',2,2,'','Artifact Creature — Construct'),'graveyard');
 const scout=put(s,0,creature('Low toughness','{B}',3,1),'graveyard');
 assert.equal(E.graveCasting(s,0,artifact,'grave-small-creature'),null);
 E.cast(s,0,artifact.id,null,null,{grave:'grave-artifact-creature'});both(s);
 assert.equal(artifact.counters.finality,1);assert.equal(E.graveCasting(s,0,second,'grave-artifact-creature'),null);
 E.cast(s,0,scout.id,null,null,{grave:'grave-small-creature'});both(s);
 assert.ok(x.field.includes(scout));assert.equal(scout.counters.finality,1);
 s.turn++;assert.equal(E.graveCasting(s,0,second,'grave-artifact-creature'),second);
}

{
 const s=table(),x=s.players[0];lands(s,0,swamp,1);lands(s,0,mountain,1);
 const sprinter=put(s,0,creature('Undead Sprinter','{B}{R}',2,2,
  'Trample, haste\nYou may cast this card from your graveyard if a non-Zombie creature died this turn. If you do, this creature enters with a +1/+1 counter on it.',
  'Creature — Zombie'),'graveyard');
 const zombie=put(s,1,creature('A Zombie','{B}',1,1,'','Creature — Zombie'));
 const other=put(s,1,elf('A non-Zombie',1,1));
 const kill=target=>{
  const spell=put(s,0,{name:'Destroy spell',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
  E.cast(s,0,spell.id,target.id);both(s);
 };
 kill(zombie);assert.equal(E.graveCasting(s,0,sprinter,'native'),null);
 kill(other);E.cast(s,0,sprinter.id,null,null,{grave:'native'});both(s);
 assert.ok(x.field.includes(sprinter));assert.equal(sprinter.counters['+1/+1'],1);
}

// As-it-turns-face-up counters apply without a trigger and also apply to a face-up arrival.
for(const faceDown of [true,false]){
 const s=table();lands(s,0,forest,8);lands(s,0,plains,1);
 put(s,0,elf('Other creature'));put(s,0,elf('Second creature'));put(s,1,elf('Opponent'));
 const warden=put(s,0,creature('Crowd-Control Warden','{3}{G}{W}',4,4,
  'As this creature enters or is turned face up, put X +1/+1 counters on it, where X is the number of other creatures you control.\nDisguise {3}{G/W}{G/W}','Creature — Centaur Soldier'),'hand');
 E.cast(s,0,warden.id,null,null,{faceDown});both(s);
 if(faceDown){
  assert.equal(warden.counters?.['+1/+1'],undefined);
  E.turnFaceUp(s,0,warden.id);assert.equal(s.stack.length,0);
 }
 assert.equal(warden.counters['+1/+1'],2);
}

{
 const s=table();lands(s,0,plains,6);
 const ally=put(s,0,elf('Tapped friendly creature'),'field',{tapped:true});
 const foe=put(s,1,elf('Tapped opponent'),'field',{tapped:true});
 const essence=put(s,0,creature('Essence of Antiquity','{3}{W}{W}',1,10,
  'Disguise {2}{W}\nWhen this creature is turned face up, creatures you control gain hexproof until end of turn. Untap them.',
  'Artifact Creature — Golem'),'hand');
 E.cast(s,0,essence.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,essence.id);both(s);
 assert.equal(ally.tapped,false);assert.ok(E.has(ally,'hexproof'));
 assert.equal(foe.tapped,true);assert.equal(E.has(foe,'hexproof'),false);
}

// The Gatekeeper uses who controlled the target at resolution, separately from ownership.
for(const ours of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,plains,5);
 const target=put(s,ours?0:1,elf('Gatekeeper target'),'field',{owner:ours?1:0});
 const gate=put(s,0,creature('Unyielding Gatekeeper','{1}{W}',3,2,
  'Disguise {1}{W}\nWhen this creature is turned face up, exile another target nonland permanent. If you controlled it, return it to the battlefield tapped. Otherwise, its controller creates a 2/2 white and blue Detective creature token.',
  'Creature — Elephant Cleric'),'hand');
 E.cast(s,0,gate.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,gate.id);assert.ok(!s.pending.ids.includes(gate.id));
 E.targetDone(s,0,target.id);both(s);
 if(ours){assert.ok(x.field.includes(target));assert.equal(target.owner,1);assert.equal(target.tapped,true);}
 else{assert.ok(x.exile.includes(target));assert.ok(y.field.some(c=>c.token&&c.name==='Detective token'));}
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,8);
 const bloom=put(s,0,creature('Flourishing Bloom-Kin','{1}{G}',0,0,
  'This creature gets +1/+1 for each Forest you control.\nDisguise {4}{G}\nWhen this creature is turned face up, search your library for up to two Forest cards and reveal them. Put one of them onto the battlefield tapped and the other into your hand, then shuffle.',
  'Creature — Plant Elemental'),'hand');
 const reveal=put(s,0,{name:'Forest dual land',type_line:'Land — Forest Island',oracle_text:'{T}: Add {G} or {U}.'},'library');
 const basic=x.library[0];
 E.cast(s,0,bloom.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,bloom.id);both(s);assert.equal(s.pending?.mode,'search');
 E.lookDone(s,0,[reveal.id,basic.id]);assert.ok(x.field.includes(reveal));assert.equal(reveal.tapped,true);
 assert.ok(x.hand.includes(basic));
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,6);
 const branch=put(s,0,{name:'Branch of Vitu-Ghazi',type_line:'Land',oracle_text:
  "{T}: Add {C}.\nDisguise {3}\nWhen this land is turned face up, add two mana of any one color. Until end of turn, you don't lose this mana as steps and phases end."},'hand');
 E.cast(s,0,branch.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,branch.id);both(s);E.lookDone(s,0,['U']);
 assert.ok(E.isLand(branch));assert.deepEqual(x.pool.map(m=>m.cols),[['U'],['U']]);
 toCombat(s);assert.equal(x.pool.length,2);assert.ok(x.pool.every(m=>m.keepTurn===s.turn));
}

// A face-up Detective qualifies for both Detective abilities, while Cryptid's arrival trigger is separate.
{
 const s=table(),x=s.players[0];lands(s,0,forest,4);
 const enforcer=put(s,0,creature('Perimeter Enforcer','{1}{W}',1,1,
  'Flying, lifelink\nWhenever another Detective you control enters and whenever a Detective you control is turned face up, this creature gets +1/+1 until end of turn.',
  'Creature — Human Detective'));
 const cryptid=put(s,0,creature('Cryptid Inspector','{2}{G}',2,3,
  'Vigilance\nWhenever a face-down permanent you control enters and whenever this creature or another permanent you control is turned face up, put a +1/+1 counter on this creature.',
  'Creature — Elf Warrior'));
 const hidden=put(s,0,creature('Test Detective','{1}{G}',2,2,'Disguise {G}','Creature — Human Detective'),'hand');
 E.cast(s,0,hidden.id,null,null,{faceDown:true});both(s);both(s);
 assert.equal(cryptid.counters['+1/+1'],1);assert.equal(E.pw(enforcer),1);
 E.turnFaceUp(s,0,hidden.id);assert.equal(s.stack.length,2);
 both(s);both(s);assert.ok(x.field.includes(hidden));
 assert.equal(cryptid.counters['+1/+1'],2);assert.equal(E.pw(enforcer),2);
}

{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,mountain,4);
 put(s,0,creature('Pyrotechnic Performer','{1}{R}',3,2,
  'Disguise {R}\nWhenever this creature or another creature you control is turned face up, that creature deals damage equal to its power to each opponent.',
  'Creature — Lizard Assassin'));
 const hidden=put(s,0,creature('Damage source','{1}{R}',4,4,'Lifelink\nDisguise {R}'),'hand');
 E.cast(s,0,hidden.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,hidden.id);assert.equal(y.life,20);both(s);
 assert.equal(y.life,16);assert.equal(x.life,24);
}

// Discover repeats once, even when the two cards go to hand at different times.
{
 const s=table(),x=s.players[0];
 put(s,0,creature("Curator of Sun's Creation",'{3}{R}',3,3,
  'Whenever you discover, discover again for the same value. This ability triggers only once each turn.'));
 const first=put(s,0,elf('First discovery'),'library'),second=put(s,0,elf('Second discovery'),'library');
 x.library=[first,second,...x.library.filter(c=>c!==first&&c!==second)];
 const spell=put(s,0,{name:'Discover spell',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Discover 3.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.equal(s.pending?.card,first.id);
 E.lookDone(s,0,[]);assert.ok(x.hand.includes(first));assert.equal(s.stack.length,1);
 both(s);assert.equal(s.pending?.card,second.id);assert.equal(s.pending.cap,3);
 E.lookDone(s,0,[]);assert.ok(x.hand.includes(second));assert.equal(s.stack.length,0);
}

{
 const s=table(),x=s.players[0];lands(s,0,mountain,7);
 const hit=put(s,0,creature('Eight mana card','{7}{G}',4,4),'library',{cmc:8});
 x.library.unshift(x.library.pop());
 const lode=put(s,0,{name:'Hit the Mother Lode',type_line:'Sorcery',mana_cost:'{4}{R}{R}{R}',oracle_text:
  "Discover 10. If the discovered card's mana value is less than 10, create a number of tapped Treasure tokens equal to the difference."},'hand');
 E.cast(s,0,lode.id);both(s);assert.equal(s.pending?.card,hit.id);E.lookDone(s,0,[]);
 const tokens=x.field.filter(c=>c.token&&c.name==='Treasure');
 assert.equal(tokens.length,2);assert.ok(tokens.every(c=>c.tapped));assert.ok(x.hand.includes(hit));
}

// The first nonland card ends the search even if its spell costs too much.
{
 const s=table(),x=s.players[0];lands(s,0,mountain,3);
 const skipped=x.library[0];
 const high=put(s,0,creature('Equal to Mountain count','{2}{G}',2,2),'library',{cmc:3});
 const low=put(s,0,elf('Later eligible card'),'library');
 x.library=[skipped,high,low,...x.library.filter(c=>![skipped,high,low].includes(c))];
 const spell=put(s,0,{name:'Solstice Revelations',type_line:'Instant — Lesson',mana_cost:'{2}{R}',oracle_text:
  "Exile cards from the top of your library until you exile a nonland card. You may cast that card without paying its mana cost if the spell's mana value is less than the number of Mountains you control. If you don't cast that card this way, put it into your hand.\nFlashback {6}{R}"},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending,null);assert.ok(x.hand.includes(high));assert.ok(x.exile.includes(skipped));assert.equal(x.library[0],low);
}

{
 const s=table(),x=s.players[0],y=s.players[1];s.mode='hotseat';lands(s,0,mountain,2);
 y.library=[];
 const artifact=put(s,0,{name:'Borrowed artifact',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'field',{owner:1});
 const spell=put(s,0,{name:"Zoyowa's Justice",type_line:'Instant',mana_cost:'{1}{R}',oracle_text:
  'The owner of target artifact or creature with mana value 1 or greater shuffles it into their library. Then that player discovers X, where X is its mana value.'},'hand');
 E.cast(s,0,spell.id,artifact.id);both(s);
 assert.equal(s.pending?.controller,1);assert.equal(s.pending?.cap,3);
 E.lookDone(s,1,[]);assert.ok(y.hand.includes(artifact));assert.equal(x.hand.includes(artifact),false);
}

{
 const s=table(),x=s.players[0];
 put(s,0,creature('Spinner of Souls','{2}{G}',4,3,
  'Reach\nWhenever another nontoken creature you control dies, you may reveal cards from the top of your library until you reveal a creature card. Put that card into your hand and the rest on the bottom of your library in a random order.'));
 const creatureCard=put(s,0,elf('Revealed creature'),'library');
 x.library.splice(1,0,x.library.pop());
 const toKill=put(s,0,elf('Nontoken creature'));
 const spell=put(s,0,{name:'Destroy spell',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,spell.id,toKill.id);both(s);if(!s.pending&&s.stack.length)both(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);
 assert.ok(x.hand.includes(creatureCard));
}

// Lands from Riker enter together and are sacrificed at the controller's end step.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Will Riker, First in the Field','{3}{R}',4,3,
  'At the beginning of combat on your turn, reveal cards from the top of your library until you reveal two land cards. Put those land cards onto the battlefield and the rest on the bottom of your library in a random order. Sacrifice those lands at the beginning of your next end step.'));
 const a=x.library[0],b=x.library[1];
 const skipped=put(s,0,elf('Skipped nonland'),'library');x.library.splice(1,0,x.library.pop());
 both(s);assert.equal(s.phase,'begin-combat');both(s);
 assert.ok(x.field.includes(a)&&x.field.includes(b));
 assert.equal(x.library.at(-1),skipped);
 if(s.phase!=='attack')toCombat(s);
 E.attack(s,0,[]);for(let i=0;i<10&&s.phase!=='end';i++)both(s);
 assert.equal(s.phase,'end');
 while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(a)&&x.graveyard.includes(b));
}

// Life-gain conditions use the resolving player's turn history.
{
 const spell=(name,oracle_text,type_line='Instant')=>({name,type_line,mana_cost:'{0}',oracle_text});
 const payLife=spell('Life Surge','You gain 2 life.');
 const play=(s,card,target)=>{const c=put(s,0,card,'hand');E.cast(s,0,c.id,target);return c;};
 const efflorescence=spell('Efflorescence','Put two +1/+1 counters on target creature.\nInfusion — If you gained life this turn, that creature also gains trample and indestructible until end of turn.');
 const fate=spell('Foolish Fate',"Destroy target creature.\nInfusion — If you gained life this turn, that creature's controller loses 3 life.");
 const curse=spell('Withering Curse','All creatures get -2/-2 until end of turn.\nInfusion — If you gained life this turn, destroy all creatures instead.','Sorcery');
 const favor=spell("Lumaret's Favor",'Infusion — When you cast this spell, copy it if you gained life this turn. You may choose new targets for the copy.\nTarget creature gets +2/+4 until end of turn.');
 const poisoner=creature("Poisoner's Apprentice",'{0}',2,2,'Infusion — When this creature enters, target creature an opponent controls gets -4/-4 until end of turn if you gained life this turn.');
 const striker=creature('Thornfist Striker','{0}',2,2,'Ward {1}\nInfusion — Creatures you control get +1/+0 and have trample as long as you gained life this turn.');
 for(const c of [efflorescence,fate,curse,favor,poisoner,striker])assert.notEqual(kind({...c,keywords:['Infusion',...(c===striker?['Ward']:[])]}),'manual',c.name);

 for(const infused of [false,true]){
  const s=table(),foe=s.players[1],life=foe.life;
  const ally=put(s,0,elf()),enemy=put(s,1,elf());
  if(infused){play(s,payLife);both(s);}
  play(s,efflorescence,ally.id);both(s);
  assert.equal(ally.counters['+1/+1'],2);
  assert.equal(E.has(ally,'indestructible'),infused);
  assert.equal(E.has(ally,'trample'),infused);
  play(s,fate,enemy.id);both(s);
  assert.ok(foe.graveyard.includes(enemy));
  assert.equal(foe.life,life-(infused?3:0));
 }
 for(const infused of [false,true]){
  const s=table(),foe=s.players[1];
  const large=put(s,1,elf('Large',5,5)),small=put(s,1,creature('Small','{1}',2,2,'Indestructible'));
  if(infused){play(s,payLife);both(s);}
  play(s,curse);both(s);
  assert.equal(foe.field.includes(large),!infused);
  assert.equal(foe.field.includes(small),infused);
 }
 {
  const s=table(),ally=put(s,0,elf()),victim=put(s,1,elf('Victim',3,3));
  put(s,0,striker);E.check(s);
  assert.equal(E.pw(ally),2);
  play(s,poisoner);both(s);
  assert.deepEqual(s.pending.ids,[victim.id]);
  E.targetDone(s,0,victim.id);
  play(s,payLife);both(s);both(s);
  assert.ok(s.players[1].graveyard.includes(victim));
  assert.equal(E.pw(ally),3);
  assert.ok(E.has(ally,'trample'));
 }
 {
  const s=table(),first=put(s,0,elf()),second=put(s,0,elf());
  play(s,favor,first.id);
  assert.equal(s.stack.length,2);
  play(s,payLife);both(s);both(s);
  assert.equal(s.pending.kind,'target');
  E.targetDone(s,0,second.id);both(s);both(s);
  assert.equal(E.tg(first),6);assert.equal(E.tg(second),6);
 }
 {
  const s=table(),x=s.players[0],life=x.life;
  const cornucopia={name:'Ancient Cornucopia',type_line:'Artifact',mana_cost:'{0}',oracle_text:"Whenever you cast a spell that's one or more colors, you may gain 1 life for each of that spell's colors. Do this only once each turn.\n{T}: Add one mana of any color."};
  assert.notEqual(kind(cornucopia),'manual');put(s,0,cornucopia);
  play(s,{...spell('Colorless study','Draw a card.'),colors:[]});assert.equal(s.stack.length,1);both(s);
  lands(s,0,forest,2);lands(s,0,island,2);
  const colored={...spell('Two-color study','Draw a card.'),mana_cost:'{G}{U}',colors:['G','U']};
  play(s,colored);assert.equal(s.stack.length,2);both(s);
  assert.equal(s.pending.mode,'effectChoice');
  E.lookDone(s,0,['gain']);both(s);assert.equal(x.life,life+2);
  play(s,colored);assert.equal(s.stack.length,1);both(s);
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],life=x.life,oppLife=foe.life;
  const rotcaller=put(s,0,creature('Valley Rotcaller','{0}',1,3,'Menace\nWhenever this creature attacks, each opponent loses X life and you gain X life, where X is the number of other Squirrels, Bats, Lizards, and Rats you control.','Creature — Squirrel Warlock'));
  const gul=creature('Gul Dukat, Colonial Prefect','{0}',3,3,'Menace\nAt the beginning of each end step, each opponent loses life equal to the life that player lost this turn. You gain life equal to the life lost this way.');
  assert.notEqual(kind(rotcaller),'manual');assert.notEqual(kind(gul),'manual');put(s,0,gul);
  put(s,0,creature('Squirrel Bat','{0}',2,2,'','Creature — Squirrel Bat'));
  put(s,0,creature('Rat','{0}',2,2,'','Creature — Rat'));
  put(s,0,elf());
  toCombat(s);E.attack(s,0,[rotcaller.id]);
  assert.equal(x.life,life,'the life changes wait for the attack trigger to resolve');
  both(s);
  assert.equal(x.life,life+2);assert.equal(foe.life,oppLife-2);
  s.phase='main2';s.active=0;s.priority=0;both(s);
  assert.equal(s.phase,'end');
  assert.ok(s.stack.length);both(s);
  assert.equal(x.life,life+4);assert.equal(foe.life,oppLife-4);
 }
}

// Counter replacements distinguish the player placing counters from the permanent's controller.
{
 const spell=(name,oracle_text)=>({name,type_line:'Instant',mana_cost:'{0}',oracle_text});
 const permanent=(name,oracle_text,type_line='Artifact')=>({name,type_line,mana_cost:'{0}',oracle_text});
 const resolveStack=s=>{while(s.stack.length){assert.ok(!s.pending);both(s);}};
 const play=(s,p,c,target)=>{const card=put(s,p,c,'hand');s.priority=p;E.cast(s,p,card.id,target);return card;};
 const grow=spell('Grow','Put a +1/+1 counter on target creature.');
 const charge=spell('Charge','Put a charge counter on target artifact.');
 const destroy=spell('Removal','Destroy target creature.');
 const mBenga=creature("Dr. Joseph M'Benga",'{0}',2,2,"Other creatures you control with counters on them have hexproof.\nIf you would put one or more counters on a creature you control, put twice that many of each of those kinds of counters on that creature instead.");
 const crystal=permanent('The Earth Crystal','Green spells you cast cost {1} less to cast.\nIf one or more +1/+1 counters would be put on a creature you control, twice that many +1/+1 counters are put on that creature instead.\n{4}{G}{G}, {T}: Distribute two +1/+1 counters among one or two target creatures you control.');
 const doc=creature('Doc Samson, Super Psychiatrist','{0}',3,4,'If you would put one or more counters on a permanent you control, put that many plus one of each of those kinds of counters on that permanent instead.\n{T}: Add X mana of any one color, where X is Doc Samson’s power.');
 const geordi=creature('Lt. Cmdr. Geordi La Forge','{0}',2,2,'If you would put one or more charge counters on an artifact you control, put twice that many charge counters on that artifact instead.');
 const prairie=creature('Prairie Dog','{0}',2,2,"Lifelink\nAt the beginning of your end step, if you haven't cast a spell from your hand this turn, put a +1/+1 counter on this creature.\n{4}{W}: Until end of turn, if you would put one or more +1/+1 counters on a creature you control, put that many plus one +1/+1 counters on it instead.");
 for(const c of [mBenga,crystal,doc,geordi,prairie])assert.notEqual(kind(c),'manual',c.name);
 {
  const s=table(),target=put(s,0,elf()),relic=put(s,0,permanent('Relic',''));
  put(s,0,mBenga);put(s,0,crystal);put(s,0,doc);put(s,0,geordi);
  play(s,1,grow,target.id);resolveStack(s);
  assert.equal(target.counters['+1/+1'],2,'only the Crystal applies to a counter put by an opponent');
  assert.ok(E.has(target,'hexproof'));
  play(s,0,grow,target.id);resolveStack(s);
  assert.equal(target.counters['+1/+1'],10,'one additional counter is applied before both doubles');
  play(s,1,charge,relic.id);resolveStack(s);assert.equal(relic.counters.charge,1);
  play(s,0,charge,relic.id);resolveStack(s);assert.equal(relic.counters.charge,5);
  const newcomer=play(s,0,creature('Reinforcement','{0}',2,2,'This creature enters with a +1/+1 counter on it.'));
  resolveStack(s);assert.equal(newcomer.counters['+1/+1'],8);
 }
 {
  const s=table(),dog=put(s,0,prairie),ally=put(s,0,elf()),relic=put(s,0,permanent('Relic',''));
  lands(s,0,plains,5);
  E.activate(s,0,dog.id,0);resolveStack(s);
  play(s,0,grow,ally.id);resolveStack(s);assert.equal(ally.counters['+1/+1'],2);
  play(s,1,grow,ally.id);resolveStack(s);assert.equal(ally.counters['+1/+1'],3);
  play(s,0,charge,relic.id);resolveStack(s);assert.equal(relic.counters.charge,1);
  s.turn++;
  play(s,0,grow,ally.id);resolveStack(s);assert.equal(ally.counters['+1/+1'],4);
 }
 {
  const s=table(),hero=put(s,0,creature('Hero','{0}',2,2,'','Creature — Hero'));
  const guard=creature('Wakandan Royal Guard','{0}',4,4,'Vigilance\nWhen this creature enters, put a +1/+1 counter on target creature. If that creature is another Hero, put two +1/+1 counters on it instead.','Creature — Human Soldier Hero');
  assert.notEqual(kind(guard),'manual');
  const first=play(s,0,guard);both(s);E.targetDone(s,0,first.id);resolveStack(s);
  assert.equal(first.counters['+1/+1'],1);
  play(s,0,guard);both(s);E.targetDone(s,0,hero.id);resolveStack(s);
  assert.equal(hero.counters['+1/+1'],2);
 }
 {
  const s=table(),doctor={...creature('Dr. McCoy, Surly Surgeon','{0}',2,2,'When Dr. McCoy enters, put a +1/+1 counter on another target creature you control.\nIf another creature you control with a +1/+1 counter on it would be destroyed, instead remove all +1/+1 counters from it and all damage already dealt to it is healed.'),keywords:['Heal']};
  assert.notEqual(kind(doctor),'manual');
  const ally=put(s,0,elf('Patient',3,3));
  const surgeon=play(s,0,doctor);both(s);E.targetDone(s,0,ally.id);resolveStack(s);
  ally.damage=1;
  play(s,1,destroy,ally.id);resolveStack(s);
  assert.equal(ally.damage,0);assert.equal(ally.counters['+1/+1'],0);assert.ok(s.players[0].field.includes(ally));
  play(s,0,grow,ally.id);resolveStack(s);
  play(s,1,spell('Burn','Burn deals 4 damage to target creature.'),ally.id);resolveStack(s);
  assert.equal(ally.damage,0);assert.equal(ally.counters['+1/+1'],0);assert.ok(s.players[0].field.includes(ally));
  play(s,0,grow,ally.id);resolveStack(s);
  play(s,1,spell('Shrink','Target creature gets -4/-4 until end of turn.'),ally.id);resolveStack(s);
  assert.ok(s.players[0].graveyard.includes(ally),'zero toughness does not destroy the creature');
  play(s,0,grow,surgeon.id);resolveStack(s);play(s,1,destroy,surgeon.id);resolveStack(s);
  assert.ok(s.players[0].graveyard.includes(surgeon),'the surgeon only protects other creatures');
 }
 {
  const s=table(),life=s.players[1].life;
  const vengeance=permanent('Vengeance Mission','Whenever a creature dies, put a quest counter on this enchantment. Target opponent loses 1 life. That player loses 2 life instead if there are seven or more quest counters on this enchantment.','Enchantment');
  const support=permanent('Support Mission','Whenever a creature you control enters, put a quest counter on this enchantment. Put a +1/+1 counter on that creature. If this enchantment has five or more quest counters on it, instead put two +1/+1 counters on that creature.','Enchantment');
  const conquest=permanent('Conquest Mission','Whenever a nontoken artifact you control enters, put a quest counter on this enchantment. Create a 1/1 colorless Borg artifact creature token. If this enchantment has six or more quest counters on it, create two of those tokens instead.','Enchantment');
  for(const c of [vengeance,support,conquest])assert.notEqual(kind(c),'manual',c.name);
  put(s,0,vengeance,'field',{counters:{quest:5}});
  for(let i=0;i<2;i++){
   const victim=put(s,1,elf());
   play(s,0,destroy,victim.id);both(s);
   if(s.pending)E.targetDone(s,0,'player1');
   resolveStack(s);
  }
  assert.equal(s.players[1].life,life-3);
  put(s,0,support,'field',{counters:{quest:3}});
  const a=play(s,0,creature('First Recruit','{0}',2,2));resolveStack(s);
  const b=play(s,0,creature('Second Recruit','{0}',2,2));resolveStack(s);
  assert.equal(a.counters['+1/+1'],1);assert.equal(b.counters['+1/+1'],2);
  put(s,0,conquest,'field',{counters:{quest:5}});
  play(s,0,permanent('Artifact Recruit',''));resolveStack(s);
  assert.equal(s.players[0].field.filter(c=>c.token&&c.name.includes('Borg')).length,2);
 }
}

// Death triggers carry forward the last battlefield state and the resulting graveyard entry.
{
 const instant=(name,oracle_text)=>({name,type_line:'Instant',mana_cost:'{0}',oracle_text});
 const removal=instant('Removal','Destroy target creature.');
 const burn=instant('Burn','Burn deals 4 damage to target creature.');
 const play=(s,p,c,target)=>{const card=put(s,p,c,'hand');s.priority=p;E.cast(s,p,card.id,target);return card;};
 const resolveStack=s=>{while(s.stack.length&&!s.pending)both(s);};
 const kill=(s,c)=>{play(s,1,removal,c.id);both(s);};
 const vessel=creature('Infernal Vessel','{0}',2,2,"When this creature dies, if it wasn't a Demon, return it to the battlefield under its owner's control with two +1/+1 counters on it. It's a Demon in addition to its other types.");
 const wretch=creature('Retched Wretch','{0}',2,2,"When this creature dies, if it had a -1/-1 counter on it, return it to the battlefield under its owner's control and it loses all abilities.");
 const hellcat=creature('Hellcat, Undying Vigilante','{0}',2,2,"Haste\nWhen Hellcat dies, return her to the battlefield under her owner's control with a +1/+1 counter on her. She loses all abilities and gains haste.");
 const cat=creature('Nine-Lives Familiar','{0}',1,1,'This creature enters with eight revival counters on it if you cast it.\nWhen this creature dies, if it had a revival counter on it, return it to the battlefield with one fewer revival counter on it at the beginning of the next end step.');
 const slasher=creature('Unstoppable Slasher','{0}',2,3,"Deathtouch\nWhenever this creature deals combat damage to a player, they lose half their life, rounded up.\nWhen this creature dies, if it had no counters on it, return it to the battlefield tapped under its owner's control with two stun counters on it.");
 for(const c of [vessel,wretch,hellcat,cat,slasher])assert.notEqual(kind(c),'manual',c.name);
 for(const [spec,counters,expected] of [[vessel,{}, {'+1/+1':2}],[wretch,{'-1/-1':1},{}],[hellcat,{}, {'+1/+1':1}],[slasher,{}, {stun:2}]]){
  const s=table(),x=s.players[0],c=put(s,0,spec,'field',{counters});
  kill(s,c);
  assert.ok(x.graveyard.includes(c));assert.equal(s.stack.length,1);
  resolveStack(s);
  assert.ok(x.field.includes(c));assert.deepEqual(c.counters,expected);
  if(spec===hellcat)assert.ok(E.has(c,'haste'));
  if(spec===slasher)assert.ok(c.tapped);
  if(spec===wretch||spec===hellcat)assert.ok(E.support(c).lostAll);
  kill(s,c);resolveStack(s);assert.ok(x.graveyard.includes(c),c.name+' stays in the graveyard on its next death');
 }
 {
  const s=table(),x=s.players[0];
  const c=play(s,0,cat);resolveStack(s);assert.equal(c.counters.revival,8);
  kill(s,c);resolveStack(s);assert.ok(x.graveyard.includes(c));assert.equal(s.stack.length,0);
  s.phase='main2';s.priority=s.active;both(s);
  assert.equal(s.phase,'end');assert.equal(s.stack.length,1);resolveStack(s);
  assert.ok(x.field.includes(c));assert.equal(c.counters.revival,7);
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],life=x.life;
  const ares=creature('Ares, God of War','{0}',4,4,"Ares attacks each combat if able.\nWhenever an attacking creature you control dies, return that card to its owner's hand.");
  const garna=creature('Garna, Bloodfist of Keld','{0}',4,4,'Whenever another creature you control dies, draw a card if it was attacking. Otherwise, Garna deals 1 damage to each opponent.');
  const massacre=creature('Massacre Girl, Known Killer','{0}',4,4,"Menace\nCreatures you control have wither.\nWhenever a creature an opponent controls dies, if its toughness was less than 1, draw a card.");
  for(const c of [ares,garna,massacre])assert.notEqual(kind(c),'manual',c.name);
  put(s,0,ares);put(s,0,garna);put(s,1,massacre);
  const attacker=put(s,0,elf()),bystander=put(s,0,elf('Bystander'));
  s.attackers=[attacker.id];
  kill(s,attacker);resolveStack(s);
  assert.ok(x.hand.includes(attacker));assert.equal(x.hand.length,2);assert.equal(x.life,life);
  const oppLife=foe.life;
  play(s,1,instant('Shrink','Target creature gets -2/-2 until end of turn.'),bystander.id);resolveStack(s);
  assert.equal(foe.life,oppLife-1);assert.equal(foe.hand.length,1);
  put(s,0,elf('Another ally'));
  const beforeWrath=foe.life;
  play(s,0,{...instant('Wrath','Destroy all creatures.'),type_line:'Sorcery'});resolveStack(s);
  assert.equal(foe.life,beforeWrath-2,'Garna sees both allies die in the same destruction event');
 }
 {
  const s=table(),x=s.players[0];
  const colony=creature('Tangled Colony','{0}',3,2,"This creature can't block.\nWhen this creature dies, create X 1/1 black Rat creature tokens with \"This token can't block,\" where X is the amount of damage dealt to it this turn.");
  const fatal={...instant('Fatal Fissure','Choose target creature. When that creature dies this turn, you earthbend 4.'),keywords:['Earthbend']};
  assert.notEqual(kind(colony),'manual');assert.notEqual(kind(fatal),'manual');
  const c=put(s,0,colony),land=put(s,0,forest);
  play(s,0,fatal,c.id);resolveStack(s);assert.equal(land.counters?.['+1/+1'],undefined);
  play(s,1,burn,c.id);resolveStack(s);
  if(s.pending){assert.deepEqual(s.pending.ids,[land.id]);E.targetDone(s,0,land.id);resolveStack(s);}
  assert.equal(land.counters['+1/+1'],4);
  const rats=x.field.filter(c=>c.token);
  assert.equal(rats.length,4,'overkill damage counts toward the colony');
  assert.ok(rats.every(c=>E.has(c,'cant-block')));
 }
 {
  const s=table(),foe=s.players[1],c=put(s,0,slasher);
  foe.life=21;toCombat(s);E.attack(s,0,[c.id]);both(s);E.block(s,1,{});
  both(s);resolveStack(s);
  assert.equal(foe.life,9,'the triggered ability rounds up half of the defending player’s post-combat life');
 }
}

// Hand selection, discard history, and the destination of resolving Omens.
{
 const spell=(name,oracle_text,type_line='Instant')=>({name,type_line,mana_cost:'{0}',oracle_text});
 const removal=spell('Removal','Destroy target creature.');
 const demand=spell('Demand','Target player discards a card.');
 const play=(s,p,c,target,opts)=>{const card=put(s,p,c,'hand');s.priority=p;E.cast(s,p,card.id,target,null,opts);return card;};
 const resolveStack=s=>{while(s.stack.length&&!s.pending)both(s);};
 const warlock=creature('Thought-Stalker Warlock','{0}',2,2,'Menace\nWhen this creature enters, choose target opponent. If they lost life this turn, they reveal their hand, you choose a nonland card from it, and they discard that card. Otherwise, they discard a card.');
 const vitriol=spell('Stinging Vitriol','Stinging Vitriol deals 2 damage to target opponent. That player reveals their hand. You choose a nonland card from it. They discard that card.');
 for(const c of [warlock,vitriol])assert.notEqual(kind(c),'manual',c.name);
 {
  const s=table(),foe=s.players[1],life=foe.life,plain=put(s,1,forest,'hand'),victim=put(s,1,elf(),'hand');
  play(s,0,vitriol,'player1');both(s);
  assert.equal(foe.life,life-2);assert.deepEqual(s.pending.ids,[victim.id]);
  E.lookDone(s,0,[victim.id]);assert.ok(foe.graveyard.includes(victim));assert.ok(foe.hand.includes(plain));
  const fallback=put(s,1,elf('Fallback'),'hand');
  play(s,0,warlock);both(s);
  if(s.pending?.kind==='target')E.targetDone(s,0,'player1');
  both(s);assert.deepEqual(s.pending.ids,[fallback.id]);E.lookDone(s,0,[fallback.id]);
 }
 {
  const s=table(),foe=s.players[1],land=put(s,1,forest,'hand');
  play(s,0,warlock);both(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');
  resolveStack(s);assert.ok(foe.graveyard.includes(land),'without life loss the opponent can discard a land');
 }
 {
  const s=table(),foe=s.players[1],land=put(s,1,forest,'hand'),filler=put(s,1,elf('Hidden Elf'),'hand');
  const gearhulk=creature('Oildeep Gearhulk','{0}',4,4,"Lifelink, ward {1}\nWhen this creature enters, look at target player's hand. You may choose a card from it. If you do, that player discards that card, then draws a card.");
  assert.notEqual(kind(gearhulk),'manual');
  play(s,0,gearhulk);both(s);E.targetDone(s,0,'player1');both(s);
  assert.ok(s.pending.ids.includes(land.id));const library=foe.library.length;
  E.lookDone(s,0,[]);assert.equal(foe.library.length,library);assert.ok(foe.hand.includes(land));
  play(s,0,gearhulk);both(s);E.targetDone(s,0,'player1');both(s);E.lookDone(s,0,[land.id]);
  assert.ok(foe.graveyard.includes(land));assert.equal(foe.library.length,library-1);
  assert.ok(foe.hand.includes(filler));
 }
 {
  const s=table(),creature=put(s,1,elf('Cursed',4,4)),victim=put(s,1,elf('Hidden victim'),'hand');
  const skull=spell('Cracked Skull',"Enchant creature\nWhen this Aura enters, look at target player's hand. You may choose a nonland card from it. That player discards that card.\nWhen enchanted creature is dealt damage, destroy it.",'Enchantment — Aura');
  assert.notEqual(kind(skull),'manual');
  play(s,0,skull,creature.id);both(s);E.targetDone(s,0,'player1');both(s);E.lookDone(s,0,[victim.id]);
  assert.ok(s.players[1].graveyard.includes(victim));
  play(s,0,spell('Sleep','Tap target creature.'),creature.id);resolveStack(s);assert.ok(s.players[1].field.includes(creature));
  play(s,0,spell('Spark','Spark deals 1 damage to target creature.'),creature.id);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(creature));
 }
 {
  const s=table(),x=s.players[0],land=put(s,0,forest,'hand');
  const moonstone=creature('Moonstone, Harsh Mistress','{0}',3,3,'Flying\nWhenever you discard a card, you may exile that card from your graveyard. If you do, until the end of your next turn, you may play that card.');
  assert.notEqual(kind(moonstone),'manual');put(s,0,moonstone);
  play(s,1,demand,'player0');resolveStack(s);
  assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['exile']);
  assert.ok(x.exile.includes(land));assert.ok(E.impulsePlayable(s,land,0));
  const shadow=spell('Shadow of the Goblin','Unreliable Visions — At the beginning of your first main phase, discard a card. If you do, draw a card.\nUndying Vengeance — Whenever you play a land or cast a spell from anywhere other than your hand, this enchantment deals 1 damage to each opponent.','Enchantment');
  assert.notEqual(kind(shadow),'manual');put(s,0,shadow);const life=s.players[1].life;
  s.priority=0;E.land(s,0,land.id);resolveStack(s);assert.equal(s.players[1].life,life-1);
 }
 {
  const s=table(),x=s.players[0];
  const misty=put(s,0,creature('Misty Knight, Hero for Hire','{0}',2,2,"{2}, {T}, Discard a card: Draw a card for each card you've discarded this turn."));
  assert.notEqual(kind(misty),'manual');lands(s,0,forest,2);
  put(s,0,elf(),'hand');play(s,1,demand,'player0');resolveStack(s);
  const second=put(s,0,elf('Second discard'),'hand');
  const library=x.library.length;E.activate(s,0,misty.id,0,null,null,second.id);resolveStack(s);
  assert.equal(x.library.length,library-2);assert.ok(x.graveyard.includes(second));
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],life=foe.life;
  const malboro=creature('Malboro','{0}',4,4,'Bad Breath — When this creature enters, each opponent discards a card, loses 2 life, and exiles the top three cards of their library.\nSwampcycling {2}');
  assert.notEqual(kind(malboro),'manual');const victim=put(s,1,elf(),'hand');
  play(s,0,malboro);resolveStack(s);
  assert.ok(foe.graveyard.includes(victim));assert.equal(foe.life,life-2);assert.equal(foe.exile.length,3);
  const aclazotz={name:'Aclazotz, Deepest Betrayal // Temple of the Dead',layout:'transform',type_line:'Legendary Creature — Bat God // Legendary Land',card_faces:[
   {...creature('Aclazotz, Deepest Betrayal','{0}',4,4,"Flying, lifelink\nWhenever Aclazotz attacks, each opponent discards a card. For each opponent who can't, you draw a card.\nWhenever an opponent discards a land card, create a 1/1 black Bat creature token with flying.\nWhen Aclazotz dies, return it to the battlefield tapped and transformed under its owner's control."),type_line:'Legendary Creature — Bat God'},
   {name:'Temple of the Dead',type_line:'Legendary Land',oracle_text:'{T}: Add {B}.\n{2}{B}, {T}: Transform this land. Activate only if a player has one or fewer cards in hand and only as a sorcery.'}
  ]};
  assert.notEqual(kind(aclazotz),'manual');const god=play(s,0,aclazotz);resolveStack(s);
  const land=put(s,1,forest,'hand');play(s,0,demand,'player1');resolveStack(s);
  assert.ok(foe.graveyard.includes(land));assert.equal(x.field.filter(c=>c.token&&c.name.includes('Bat')).length,1);
  play(s,1,removal,god.id);resolveStack(s);assert.equal(god.face,1);assert.ok(E.isLand(god));assert.ok(god.tapped);
  god.tapped=false;lands(s,0,swamp,3);s.priority=0;
  const index=E.support(god).abilities.findIndex(a=>a.effects.some(e=>e.t==='transform'));
  E.activate(s,0,god.id,index);resolveStack(s);assert.equal(god.face,0);
 }
 {
  const dragon=(name,omen,text)=>({name:name+' // '+omen,layout:'adventure',type_line:'Creature — Dragon // Sorcery — Omen',
   card_faces:[creature(name,'{0}',3,3,'Flying','Creature — Dragon'),spell(omen,text,'Sorcery — Omen')]});
  const feral=dragon('Stormshriek Feral','Flush Out','Discard a card. If you do, draw two cards.');
  const regent=dragon('Bloomvine Regent','Claim Territory','Search your library for up to two basic Forest cards, reveal them, put one onto the battlefield tapped and the other into your hand, then shuffle.');
  for(const c of [feral,regent])assert.notEqual(kind(c),'manual',c.name);
  for(const hasFodder of [false,true]){
   const s=table(),x=s.players[0],fodder=hasFodder&&put(s,0,forest,'hand'),before=x.library.length;
   const omen=play(s,0,feral,null,{adventure:true});resolveStack(s);
   assert.ok(x.library.includes(omen));assert.equal(x.library.length,before+1-(hasFodder?2:0));
   if(fodder)assert.ok(x.graveyard.includes(fodder));
  }
  const s=table(),x=s.players[0],dual={name:'Forest Dual',type_line:'Land — Forest Mountain',mana_cost:'',oracle_text:''};
  x.library=[];const a=put(s,0,forest,'library'),b=put(s,0,forest,'library'),other=put(s,0,dual,'library');
  const omen=play(s,0,regent,null,{adventure:true});both(s);assert.deepEqual(s.pending.ids,[a.id,b.id]);
  E.lookDone(s,0,[a.id,b.id]);assert.ok(x.field.includes(a)&&a.tapped);assert.ok(x.hand.includes(b));assert.ok(x.library.includes(other));
  assert.ok(x.library.includes(omen));
  s.priority=0;const countered=play(s,0,feral,null,{adventure:true});
  play(s,1,spell('Negating Spell','Counter target spell.'),countered.id);resolveStack(s);
  assert.ok(x.graveyard.includes(countered));
 }
}

// Fight participants are tracked across triggers and excess follows actual damage dealt.
{
 const spell=(name,oracle_text,type_line='Instant')=>({name,type_line,mana_cost:'{0}',oracle_text});
 const play=(s,p,c,target)=>{const card=put(s,p,c,'hand');s.priority=p;E.cast(s,p,card.id,target);return card;};
 const resolveStack=s=>{while(s.stack.length&&!s.pending)both(s);};
 const remove=spell('Removal','Destroy target nonland permanent.');
 const p=0;
 const agni=spell('The Last Agni Kai',"Target creature you control fights target creature an opponent controls. If the creature the opponent controls is dealt excess damage this way, add that much {R}.\nUntil end of turn, you don't lose unspent red mana as steps and phases end.");
 const rhino=spell("Rhino's Rampage",'Target creature you control gets +1/+0 until end of turn. It fights target creature an opponent controls. When excess damage is dealt to the creature an opponent controls this way, destroy up to one target noncreature artifact with mana value 3 or less.','Sorcery');
 for(const c of [agni,rhino])assert.notEqual(kind(c),'manual');
 {
  const s=table(),x=s.players[0],ally=put(s,0,creature('Fighter','{0}',4,4,'Deathtouch')),foe=put(s,1,elf('Large creature',2,6));
  play(s,p,agni,[ally.id,foe.id]);resolveStack(s);
  assert.equal(x.pool.length,3);assert.equal(ally.damage,2);assert.ok(s.players[1].graveyard.includes(foe));
  both(s);assert.equal(s.phase,'begin-combat');assert.equal(x.pool.length,3);
 }
 {
  const s=table(),foe=put(s,1,elf()),ally=put(s,0,elf('Fighter',4,4));
  const artifact=put(s,1,spell('Rock','','Artifact'));
  play(s,p,rhino,[ally.id,foe.id]);both(s);
  assert.equal(s.pending.kind,'target');E.targetDone(s,0,artifact.id);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(artifact));
 }
 {
  const s=table(),foe=put(s,1,elf('Shielded Fighter'), 'field',{counters:{shield:1}}),ally=put(s,0,elf('Fighter',4,4));
  play(s,p,agni,[ally.id,foe.id]);resolveStack(s);
  assert.equal(s.players[0].pool?.length||0,0);
  assert.ok(s.players[1].field.includes(foe));
 }
 for(const name of ['Pitiless Fists',"Meltstrider's Resolve",'Novel Nunchaku','Curse of the Werefox']){
  const s=table(),ally=put(s,0,elf('Fighter',3,3)),foe=put(s,1,elf());
  const ability='When this Aura enters, enchanted creature fights up to one target creature an opponent controls.';
  const card=name==='Novel Nunchaku'?spell(name,'When this Equipment enters, attach it to target creature you control. When you do, equipped creature fights up to one target creature an opponent controls.\nEquipped creature gets +1/+1 and has trample.\nEquip {3}','Artifact — Equipment'):
   name==='Curse of the Werefox'?spell(name,"Create a Monster Role token attached to target creature you control. When you do, that creature fights up to one target creature you don't control.",'Sorcery'):
   spell(name,'Enchant creature you control\n'+ability+(name==='Pitiless Fists'?'\nEnchanted creature gets +2/+2.':"\nEnchanted creature gets +0/+2 and can't be blocked by more than one creature."),'Enchantment — Aura');
  assert.notEqual(kind(card),'manual',name);
  const attachment=play(s,p,card,name==='Novel Nunchaku'?null:ally.id);both(s);
  if(name==='Novel Nunchaku'){E.targetDone(s,0,ally.id);both(s);}
  assert.equal(s.pending.kind,'target');E.targetDone(s,0,foe.id);
  if(name==='Pitiless Fists'){
   play(s,1,remove,attachment.id);both(s);
   assert.ok(s.players[0].graveyard.includes(attachment));
  }
  resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(foe),name);
  assert.equal(ally.damage,2);
  if(name==="Meltstrider's Resolve")assert.ok(E.has(ally,'one-blocker'));
 }
 {
  const s=table(),ally=put(s,0,creature('Mount','{0}',2,3,'','Creature — Mount')),foe=put(s,1,elf('Defender',2,3));
  const saddle=spell('Throw from the Saddle',"Target creature you control gets +1/+1 until end of turn. Put a +1/+1 counter on it instead if it's a Mount. Then it deals damage equal to its power to target creature you don't control.");
  play(s,p,saddle,[ally.id,foe.id]);resolveStack(s);
  assert.equal(ally.counters['+1/+1'],1);assert.equal(E.pw(ally),3);assert.equal(ally.damage,0);assert.ok(s.players[1].graveyard.includes(foe));
 }
 for(const earlier of [false,true]){
  const s=table(),ally=put(s,0,elf()),foe=put(s,1,elf('Defender',2,3));
  const barrage=spell('Burrog Barrage',"Target creature you control gets +1/+0 until end of turn if you've cast another instant or sorcery spell this turn. Then it deals damage equal to its power to up to one target creature an opponent controls.");
  assert.notEqual(kind(barrage),'manual');
  if(earlier){play(s,p,spell('Inspiration','Draw a card.'));resolveStack(s);}
  play(s,p,barrage,[ally.id,foe.id]);resolveStack(s);
  assert.equal(E.pw(ally),earlier?3:2);assert.equal(s.players[1].graveyard.includes(foe),earlier);
 }
 {
  const s=table(),ally=put(s,0,elf('Fighter',3,3)),foe=put(s,1,elf()),other=put(s,0,elf('Ally'));
  const betrayal=spell('Betrayal at the Vault','Target creature you control deals damage equal to its power to each of two other target creatures.');
  assert.notEqual(kind(betrayal),'manual');
  play(s,p,betrayal,[ally.id,foe.id,other.id]);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(foe));assert.ok(s.players[0].graveyard.includes(other));
 }
 {
  const s=table(),foe=put(s,1,elf('Defender',1,1));
  const agony={...spell("Archaic's Agony","Converge — Archaic's Agony deals X damage to target creature, where X is the number of colors of mana spent to cast this spell. Exile cards from the top of your library equal to the excess damage dealt to that creature this way. You may play those cards until the end of your next turn.",'Sorcery'),mana_cost:'{1}{R}'};
  assert.notEqual(kind(agony),'manual');lands(s,0,forest,1);lands(s,0,mountain,1);
  play(s,p,agony,foe.id);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(foe));assert.equal(s.players[0].exile.length,1);
  assert.ok(E.impulsePlayable(s,s.players[0].exile[0],0));
 }
 {
  const s=table(),walker=put(s,1,{name:'Watcher',type_line:'Planeswalker — Jace',loyalty:'4',mana_cost:'{0}',oracle_text:'−1: Draw a card.'},'field',{counters:{loyalty:4}});
  const echoes=spell('Violent Echoes','Violent Echoes deals 6 damage to target creature or planeswalker. If excess damage was dealt to that permanent this way, empower Jace X, where X is that excess damage.');
  play(s,p,echoes,walker.id);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(walker));
  assert.equal(s.players[0].field.find(c=>c.token&&c.name==='Jace').counters.loyalty,2);
 }
 {
  const s=table(),foe=put(s,1,elf()),dino=put(s,0,creature('Dinosaur','{0}',4,4,'','Creature — Dinosaur'));
  lands(s,0,forest,2);
  const hunter=creature('Itzquinth, Firstborn of Gishath','{0}',2,2,'Haste\nWhen Itzquinth enters, you may pay {2}. When you do, target Dinosaur you control deals damage equal to its power to another target creature.','Creature — Dinosaur');
  assert.notEqual(kind(hunter),'manual');
  play(s,p,hunter);both(s);
  assert.equal(s.pending.mode,'payOffer');E.lookDone(s,0,['pay']);
  E.targetDone(s,0,dino.id);E.targetDone(s,0,foe.id);resolveStack(s);
  assert.ok(s.players[1].graveyard.includes(foe));assert.equal(dino.damage,0);
 }
 {
  const s=table(),dragon=put(s,1,creature('Dragon','{0}',4,4,'','Creature — Dragon')),victim=put(s,1,elf('Discard'),'hand');
  const arrow=spell('The Black Arrow','Flash\nWhen The Black Arrow enters, it deals 1 damage to any target. If a Dragon is dealt damage this way, destroy it.\nEquipped creature gets +1/+1 and has reach.\nEquip {1}','Artifact — Equipment');
  const shrieker=creature('Sonic Shrieker','{0}',3,3,'Flying\nWhen this creature enters, it deals 2 damage to any target and you gain 2 life. If a player is dealt damage this way, they discard a card.');
  for(const c of [arrow,shrieker])assert.notEqual(kind(c),'manual',c.name);
  play(s,p,arrow);both(s);E.targetDone(s,0,dragon.id);resolveStack(s);assert.ok(s.players[1].graveyard.includes(dragon));
  const life=s.players[0].life;
  play(s,p,shrieker);both(s);E.targetDone(s,0,'player1');resolveStack(s);
  assert.equal(s.players[0].life,life+2);assert.ok(s.players[1].graveyard.includes(victim));
 }
}

// Casting graveyard copies preserves the originals and tracks each separate offer.
{
 const spell=(name,oracle_text,type_line='Instant')=>({name,type_line,mana_cost:'{0}',oracle_text});
 const play=(s,p,c,target,opts={})=>{const card=put(s,p,c,'hand');s.priority=p;E.cast(s,p,card.id,target,null,opts);return card;};
 const resolveStack=s=>{while(s.stack.length&&!s.pending)both(s);};
 const offer=s=>{assert.equal(s.pending?.mode,'castOffer');return s.pending.card;};
 const copy=(s,id)=>E.cast(s,0,id,null,null,{offer:true});
 const shiko=creature('Shiko, Paragon of the Way','{0}',4,4,'Flying, vigilance\nWhen Shiko enters, exile target nonland card with mana value 3 or less from your graveyard. Copy it, then you may cast the copy without paying its mana cost.');
 {
  const s=table(),x=s.players[0],card=put(s,0,creature('Archived creature','{2}{G}',2,2),'graveyard');
  const expensive=put(s,0,{...spell('Expensive','Draw a card.'),mana_cost:'{4}'},'graveyard');
  play(s,0,shiko);both(s);assert.deepEqual(s.pending.ids,[card.id]);
  E.targetDone(s,0,card.id);both(s);const id=offer(s);assert.notEqual(id,card.id);
  copy(s,id);resolveStack(s);
  assert.ok(x.field.some(c=>c.id===id&&c.token));assert.ok(x.exile.includes(card));assert.ok(x.graveyard.includes(expensive));
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1];
  const old=put(s,1,spell('Old Trick','Draw a card.'),'graveyard',{graveEntryTurn:s.turn-1});
  const fresh=put(s,1,{...spell('Fresh Trick','Draw a card.'),mana_cost:'{3}{U}'},'graveyard',{graveEntryTurn:s.turn});
  const reenact=spell('Reenact the Crime','Exile target nonland card in a graveyard that was put there from anywhere this turn. Copy it. You may cast the copy without paying its mana cost.');
  assert.throws(()=>play(s,0,reenact,old.id),/target/i);
  play(s,0,reenact,fresh.id);both(s);const id=offer(s);
  E.lookDone(s,0,[]);assert.ok(foe.exile.includes(fresh));assert.ok(!x.exile.some(c=>c.id===id));
 }
 {
  const s=table(),x=s.players[0],original=put(s,0,spell('Memory','Draw a card.'),'graveyard');
  const diversity=spell('Infinite Diversity','Federation — Exile target instant or sorcery card from your graveyard. Copy that card X times, where X is the number of creature types among non-Borg creatures you control. You may cast the copies without paying their mana costs. Exile Infinite Diversity.','Sorcery');
  put(s,0,creature('Human Scout','{0}',2,2,'','Creature — Human Scout'));
  put(s,0,creature('Another Scout','{0}',2,2,'','Creature — Scout'));
  put(s,0,creature('Borg Wizard','{0}',2,2,'','Creature — Borg Wizard'));
  const before=x.hand.length,card=play(s,0,diversity,original.id);both(s);
  const first=offer(s);copy(s,first);const second=offer(s);assert.notEqual(first,second);
  E.lookDone(s,0,[]);resolveStack(s);
  assert.equal(x.hand.length,before+1);assert.ok(x.exile.includes(card));assert.ok(x.exile.includes(original));
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],before=foe.life;
  const ark=put(s,0,spell('Ark of Hunger','Whenever one or more cards leave your graveyard, this artifact deals 1 damage to each opponent and you gain 1 life.\n{T}: Mill a card. You may play that card this turn.','Artifact'));
  const previouslyMilled=put(s,0,forest,'graveyard'),land=put(s,0,mountain,'library');
  x.library=[land,...x.library.filter(c=>c!==land)];
  E.activate(s,0,ark.id,0);resolveStack(s);
  assert.ok(E.canPlayGraveLand(s,0,land));assert.ok(!E.canPlayGraveLand(s,0,previouslyMilled));
  E.land(s,0,land.id);resolveStack(s);assert.equal(foe.life,before-1);
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],top=put(s,0,forest,'library');
  x.library=[top,...x.library.filter(c=>c!==top)];
  const permanent=put(s,1,elf());
  const suspend=spell('Suspend Aggression','Exile target nonland permanent and the top card of your library. For each of those cards, its owner may play it until the end of their next turn.');
  play(s,0,suspend,permanent.id);resolveStack(s);
  assert.ok(x.exile.includes(top)&&E.impulsePlayable(s,top,0));
  assert.ok(foe.exile.includes(permanent)&&E.impulsePlayable(s,permanent,1));assert.ok(!E.impulsePlayable(s,permanent,0));
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1],other=put(s,1,{...spell('Foreign Spell','Draw a card.'),mana_cost:'{U}'},'graveyard');
  const nita=put(s,0,creature('Nita, Forum Conciliator','{0}',2,2,"Whenever you cast a spell you don't own, put a +1/+1 counter on each creature you control.\n{2}, Sacrifice another creature: Exile target instant or sorcery card from an opponent's graveyard. You may cast it this turn, and mana of any type can be spent to cast that spell. If that spell would be put into a graveyard, exile it instead. Activate only as a sorcery."));
  const fodder=put(s,0,elf());lands(s,0,mountain,3);
  E.activate(s,0,nita.id,0,other.id,null,fodder.id);resolveStack(s);assert.ok(foe.exile.includes(other));
  E.cast(s,0,other.id);resolveStack(s);
  assert.equal(nita.counters['+1/+1'],1);assert.ok(foe.exile.includes(other));assert.ok(!E.impulsePlayable(s,other,0));
 }
 {
  const s=table(),x=s.players[0],foe=put(s,1,elf('Defender',3,1));
  lands(s,0,mountain,1);
  const epiphany={...spell('End-Blaze Epiphany','End-Blaze Epiphany deals X damage to target creature. When that creature dies this turn, exile a number of cards from the top of your library equal to its power, then choose a card exiled this way. Until the end of your next turn, you may play that card.'),mana_cost:'{X}'};
  play(s,0,epiphany,foe.id,{x:1});resolveStack(s);
  assert.equal(x.exile.length,3);assert.equal(s.pending.ids.length,3);
  const chosen=s.pending.ids[1];E.lookDone(s,0,[chosen]);assert.deepEqual(x.exile.filter(c=>E.impulsePlayable(s,c,0)).map(c=>c.id),[chosen]);
 }
}

// Attack triggers use the declared attackers and apply their effects on resolution.
{
 const play=(s,c,target=null,opts={})=>{const card=put(s,0,c,'hand');s.priority=0;E.cast(s,0,card.id,target,null,opts);return card;};
 const resolveStack=s=>{while(s.stack.length&&!s.pending)both(s);};
 const attack=(s,cards)=>{toCombat(s);E.attack(s,0,cards.map(c=>c.id));};
 const finneas=creature('Finneas, Ace Archer','{0}',2,2,"Reach, vigilance\nWhenever Finneas attacks, put a +1/+1 counter on each other creature you control that's a token or a Rabbit. Then if creatures you control have total power 10 or greater, draw a card.",'Creature — Rabbit Archer');
 const anim=creature('Anim Pakal, Thousandth Moon','{0}',1,2,'Whenever you attack with one or more non-Gnome creatures, put a +1/+1 counter on Anim Pakal, then create X 1/1 colorless Gnome artifact creature tokens that are tapped and attacking, where X is the number of +1/+1 counters on Anim Pakal.');
 {
  const s=table(),x=s.players[0],a=put(s,0,anim),f=put(s,0,finneas);
  const rabbit=put(s,0,creature('Rabbit','{0}',3,3,'','Creature — Rabbit'));
  const token=put(s,0,elf('Token'), 'field',{token:true}),other=put(s,0,elf('Bystander'));
  attack(s,[f]);
  assert.equal(a.counters?.['+1/+1'],undefined);
  resolveStack(s);
  const gnomes=x.field.filter(c=>c.token&&c!==token);assert.equal(gnomes.length,1);
  assert.ok(gnomes[0].tapped&&s.attackers.includes(gnomes[0].id));
  assert.equal(rabbit.counters['+1/+1'],1);assert.equal(token.counters['+1/+1'],1);
  assert.equal(other.counters?.['+1/+1'],undefined);
  assert.equal(x.hand.length,1);
 }
 {
  const s=table(),x=s.players[0];
  const hulk=creature('Threefold Thunderhulk','{0}',0,0,'This creature enters with three +1/+1 counters on it.\nWhenever this creature enters or attacks, create a number of 1/1 colorless Gnome artifact creature tokens equal to its power.\n{2}, Sacrifice another artifact: Put a +1/+1 counter on this creature.','Artifact Creature — Gnome');
  const card=play(s,hulk);resolveStack(s);assert.equal(x.field.filter(c=>c.token).length,3);
  card.sick=false;attack(s,[card]);resolveStack(s);assert.equal(x.field.filter(c=>c.token).length,6);
 }
 {
  const s=table(),x=s.players[0];
  const landmaker=creature('Overlord of the Hauntwoods','{0}',6,5,'Impending 4—{1}{G}{G}\nWhenever this permanent enters or attacks, create a tapped colorless land token named Everywhere that is every basic land type.','Enchantment Creature — Avatar Horror');
  const card=play(s,landmaker);resolveStack(s);const token=x.field.find(c=>c.token);
  assert.equal(token.name,'Everywhere');assert.ok(token.tapped&&E.isLand(token));
  assert.equal(E.manaColors(token).length,5);
  card.sick=false;attack(s,[card]);resolveStack(s);assert.equal(x.field.filter(c=>c.token).length,2);
 }
 {
  const s=table(),x=s.players[0],land=put(s,0,mountain,'graveyard');
  const tortoise=creature('Blossoming Tortoise','{0}',3,3,'Whenever this creature enters or attacks, mill three cards, then return a land card from your graveyard to the battlefield tapped.\nActivated abilities of lands you control cost {1} less to activate.\nLand creatures you control get +1/+1.');
  play(s,tortoise);resolveStack(s);assert.ok(s.pending.ids.includes(land.id));
  E.lookDone(s,0,[land.id]);assert.ok(x.field.includes(land)&&land.tapped);
 }
 {
  const s=table(),x=s.players[0],foe=s.players[1];
  const bronco=put(s,0,creature('Caustic Bronco','{0}',2,2,"Whenever this creature attacks, reveal the top card of your library and put it into your hand. You lose life equal to that card's mana value if this creature isn't saddled. Otherwise, each opponent loses that much life.\nSaddle 3",'Creature — Snake Horse Mount'));
  const felidar=put(s,0,creature('Bounding Felidar','{0}',4,7,'Whenever this creature attacks while saddled, put a +1/+1 counter on each other creature you control. You gain 1 life for each of those creatures.\nSaddle 2','Creature — Cat Beast Mount'),'field',{saddledTurn:s.turn});
  const helper=put(s,0,elf('Rider',3,3));
  E.saddle(s,0,bronco.id,[helper.id]);resolveStack(s);
  const revealed=put(s,0,elf('Revealed'),'library');x.library=[revealed,...x.library.filter(c=>c!==revealed)];
  const life=x.life,foeLife=foe.life;attack(s,[bronco,felidar]);resolveStack(s);
  assert.ok(x.hand.includes(revealed));assert.equal(x.life,life+2);assert.equal(foe.life,foeLife-2);
  assert.equal(helper.counters['+1/+1'],1);assert.equal(felidar.counters?.['+1/+1'],undefined);
 }
 {
  const s=table(),x=s.players[0];
  const pirate=put(s,0,creature('Fearless Swashbuckler','{0}',3,3,'Haste\nVehicles you control have haste.\nWhenever you attack, if a Pirate and a Vehicle attacked this combat, draw three cards, then discard two cards.','Creature — Pirate'));
  const vehicle=put(s,0,{...creature('Fast Boat','{0}',3,3,'Crew 1'),type_line:'Artifact — Vehicle'},'field',{crewed:true});
  const rat=put(s,0,creature('Rat','{0}',1,1,'','Creature — Rat'));
  const hooligan=put(s,0,creature('Charging Hooligan','{0}',2,2,'Whenever this creature attacks, it gets +1/+0 until end of turn for each attacking creature. If a Rat is attacking, this creature gains trample until end of turn.'));
  const enemy=put(s,1,creature('Sabotage Strategist','{0}',2,2,'Flying, vigilance\nWhenever one or more creatures attack you, those creatures get -1/-0 until end of turn.\nExhaust — {5}{U}{U}: Put three +1/+1 counters on this creature.'));
  const library=x.library.length;attack(s,[pirate,vehicle,rat,hooligan]);resolveStack(s);
  if(s.pending?.mode==='discard'){E.lookDone(s,0,s.pending.ids.slice(0,2));resolveStack(s);}
  assert.equal(x.library.length,library-3);assert.equal(x.hand.length,1);assert.equal(E.pw(hooligan),5);
  assert.ok(E.has(hooligan,'trample'));assert.equal(E.pw(enemy),2);
 }
 {
  const s=table(),shop=put(s,0,creature('Item Shopkeep','{0}',2,2,'Whenever you attack, target attacking equipped creature gains menace until end of turn.'));
  const maskmaker=put(s,0,creature('Goblin Maskmaker','{0}',2,2,'Whenever this creature attacks, face-down spells you cast this turn cost {1} less to cast.'));
  put(s,0,{name:'Gear',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:'Equip {1}'},'field',{attachedTo:maskmaker.id});
  attack(s,[maskmaker,shop]);if(s.pending?.kind==='target')E.targetDone(s,0,maskmaker.id);resolveStack(s);
  assert.ok(E.has(maskmaker,'menace'));assert.ok(!E.has(shop,'menace'));
  const disguise={...creature('Disguised Elf','{4}{G}',2,2,'Disguise {2}'),id:'disguise-cost-fixture'};
  assert.equal(E.costFor(s,0,E.faceDownView(disguise,'disguise'),null,{faceDown:'disguise'}),'{2}');
 }
}

// Cast watchers distinguish a spell's caster from their controller and count the right spells.
{
 const s=table(),human=s.players[0],foe=s.players[1];
 const lizard=put(s,0,creature('Magebane Lizard','{1}{R}',1,4,"Whenever a player casts a noncreature spell, this creature deals damage to that player equal to the number of noncreature spells they've cast this turn."));
 const raptor=put(s,1,creature('Scytheclaw Raptor','{2}{R}',4,3,"Whenever a player casts a spell, if it's not their turn, this creature deals 4 damage to them."));
 assert.notEqual(kind(lizard),'manual');assert.notEqual(kind(raptor),'manual');
 const instant={name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'};
 const cast=(p,card)=>{s.priority=p;const play=put(s,p,card,'hand');E.cast(s,p,play.id);while(s.stack.length)both(s);};
 const life=human.life,oppLife=foe.life;
 cast(0,instant);
 cast(0,creature('Young Recruit','{0}',1,1));
 cast(0,instant);
 assert.equal(human.life,life-3);
 cast(1,instant);
 assert.equal(foe.life,oppLife-5,'the off-turn caster takes both penalties, even when they control the Raptor');
}

{
 const s=table(),x=s.players[0],before=x.life;
 put(s,0,creature('Magebane Lizard','{1}{R}',1,4,"Whenever a player casts a noncreature spell, this creature deals damage to that player equal to the number of noncreature spells they've cast this turn."));
 const notes={name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'};
 const first=put(s,0,notes,'hand'),second=put(s,0,notes,'hand');
 E.cast(s,0,first.id);E.cast(s,0,second.id);
 while(s.stack.length)both(s);
 assert.equal(x.life,before-4,'each trigger counts both spells when it resolves');
}

{
 const s=table(),x=s.players[0];
 const ally=put(s,0,elf('Original Elf'));
 const march=put(s,0,{name:'March of the World Ooze',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:"Creatures you control have base power and toughness 6/6 and are Oozes in addition to their other types.\nWhenever an opponent casts a spell, if it's not their turn, you create a 3/3 green Elephant creature token."},'hand');
 E.cast(s,0,march.id);both(s);
 assert.equal(E.pw(ally),6);
 assert.equal(E.tg(ally),6);
 const opponentCast=put(s,1,{name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 s.priority=1;E.cast(s,1,opponentCast.id);while(s.stack.length)both(s);
 const token=x.field.find(c=>c.token);assert.ok(token);
 assert.equal(E.pw(token),6);assert.equal(E.tg(token),6);
 assert.ok(token.attachedSubtypes.includes('Ooze'));assert.match(token.type_line,/\bElephant\b/);
}

for(const discard of [true,false]){
 const s=table(),x=s.players[0],before=x.life;
 const enchantment=put(s,1,{name:'Painful Quandary',type_line:'Enchantment',mana_cost:'{3}{B}{B}',
  oracle_text:'Whenever an opponent casts a spell, that player loses 5 life unless they discard a card.'});
 const spare=put(s,0,forest,'hand');
 const spell=put(s,0,{name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 assert.notEqual(kind(enchantment),'manual');E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending?.controller,0);assert.deepEqual(s.pending?.ids,[spare.id]);
 E.lookDone(s,0,discard?[spare.id]:[]);both(s);
 assert.equal(x.life,before-(discard?0:5));assert.equal(x.graveyard.includes(spare),discard);
}

// The second spell creates a Zombie, and each later Zombie counts the other entries that turn.
{
 const s=table(),x=s.players[0];
 const geralf=put(s,0,creature('Geralf, the Fleshwright','{2}{U}',2,3,
  'Whenever you cast a spell during your turn other than your first spell that turn, create a 2/2 blue and black Zombie Rogue creature token.\nWhenever a Zombie you control enters, put a +1/+1 counter on it for each other Zombie that entered the battlefield under your control this turn.'));
 assert.notEqual(kind(geralf),'manual');
 const spell={name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'};
 for(let i=0;i<3;i++){
  const notes=put(s,0,spell,'hand');E.cast(s,0,notes.id);while(s.stack.length)both(s);
  const tokens=x.field.filter(c=>c.token);
  assert.equal(tokens.length,i);
  if(i>0)assert.equal(tokens.at(-1).counters?.['+1/+1']||0,i-1);
 }
}

// Graveyard replacements apply to every relevant zone and suppress death triggers.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const peace=put(s,0,{name:'Rest in Peace',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:'When this enchantment enters, exile all graveyards.\nIf a card or token would be put into a graveyard from anywhere, exile it instead.'},'hand');
 const old=put(s,1,elf('Buried Elf'),'graveyard');
 assert.notEqual(kind(peace),'manual');
 E.cast(s,0,peace.id);while(s.stack.length)both(s);
 assert.ok(y.exile.includes(old));
 const target=put(s,1,creature('Test Witness','{0}',2,2,'When this creature dies, you gain 7 life.'));
 const wipe=put(s,0,{name:'Sweeping Verdict',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Destroy all creatures and enchantments.'},'hand');
 const life=y.life;
 E.cast(s,0,wipe.id);while(s.stack.length)both(s);
 assert.ok(x.exile.includes(peace),'the replacement applies to the source as it leaves');
 assert.ok(y.exile.includes(target),'the replacement applies to other permanents destroyed in the same event');
 assert.equal(y.life,life);
 assert.ok(x.graveyard.includes(wipe),'the spell goes to the graveyard after the replacement leaves');
}

{
 const s=table(),x=s.players[0];
 const dryad=put(s,1,creature('Dryad Militant','{G/W}',2,1,
  'If an instant or sorcery card would be put into a graveyard from anywhere, exile it instead.'));
 assert.notEqual(kind(dryad),'manual');
 const notes={name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'};
 const milled={...notes,id:'milled-notes',owner:0};x.library.unshift(milled);
 const mill=put(s,0,{name:'Grindstone Test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Mill one card.'},'hand');
 E.cast(s,0,mill.id);while(s.stack.length)both(s);
 assert.ok(x.exile.includes(mill));assert.ok(x.exile.includes(milled));
 const ordinary=put(s,0,elf('Target Elf'));
 const removal=put(s,0,{name:'Clean Cut',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,removal.id,ordinary.id);while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(ordinary));assert.ok(x.exile.includes(removal));
}

{
 const s=table(),x=s.players[0],y=s.players[1];
 const garruk=put(s,0,creature('Garruk, Veiled Butcher','{0}',4,4,
  'If a creature an opponent controls would die, exile it instead.'));
 const controlled=put(s,1,elf('Stolen Elf'),'field',{owner:0});
 assert.notEqual(kind(garruk),'manual');
 const sweep=put(s,0,{name:'Sweeping Verdict',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');
 E.cast(s,0,sweep.id);while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(garruk));assert.ok(x.exile.includes(controlled));assert.ok(!y.exile.includes(controlled));
}

// Effect-based replacement multiplies different counters, but a loyalty cost stays fixed.
{
 const s=table(),x=s.players[0];
 const season={name:'Doubling Season',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:'If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.\nIf an effect would put one or more counters on a permanent you control, it puts twice that many of those counters on that permanent instead.'};
 assert.notEqual(kind(season),'manual');
 put(s,0,season);put(s,0,season);
 const walker=put(s,0,{name:'Gatekeeper',type_line:'Legendary Planeswalker — Test',mana_cost:'{0}',loyalty:'3',
  oracle_text:'+1: You gain 2 life.'},'hand');
 E.cast(s,0,walker.id);both(s);
 assert.equal(walker.counters.loyalty,12);
 E.activate(s,0,walker.id,0);both(s);
 assert.equal(walker.counters.loyalty,13);
 const printed=put(s,0,creature('Young Guardian','{0}',1,1,'This creature enters with a +1/+1 counter on it.'),'hand');
 E.cast(s,0,printed.id);both(s);
 assert.equal(printed.counters['+1/+1'],4,'a printed entry counter is multiplied once per enchantment');
 const blocked=put(s,0,elf('Dormant Elf'));
 const instant=put(s,1,{name:'Deep Sleep',type_line:'Instant',mana_cost:'{0}',
  oracle_text:'Tap target creature. Put a stun counter on it.'},'hand');
 s.priority=1;E.cast(s,1,instant.id,blocked.id);both(s);
 assert.equal(blocked.counters.stun,4,'the recipient’s replacement applies even to an opponent’s spell');
 assert.ok(x.field.includes(printed));
}

{
 const s=table(),x=s.players[0],life=x.life;
 put(s,0,{name:'Doubling Season',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:'If an effect would put one or more counters on a permanent you control, it puts twice that many of those counters on that permanent instead.'});
 const saga=put(s,0,{name:'Saga Test',type_line:'Enchantment — Saga',mana_cost:'{0}',
  oracle_text:'I — You gain 2 life.\nII — You gain 3 life.\nIII — You gain 4 life.'},'hand');
 E.cast(s,0,saga.id);while(s.stack.length)both(s);
 assert.equal(saga.counters.lore,2);
 assert.equal(x.life,life+5,'both chapter thresholds crossed on entry trigger');
 s.phase='draw';both(s);while(s.stack.length)both(s);
 assert.equal(x.life,life+9);
 assert.ok(x.graveyard.includes(saga),'the next turn-based lore counter completes the Saga');
}

// Recovery keeps each destination tied to its own targets and checks the returned card's type.
for(const zombie of [false,true]){
 const s=table(),x=s.players[0],recruit=put(s,0,{name:'Cemetery Recruitment',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:"Return target creature card from your graveyard to your hand. If it's a Zombie card, draw a card."},'hand');
 const card=put(s,0,creature('Returned Test Card','{0}',2,2,'',zombie?'Creature — Zombie':'Creature — Elf'),'graveyard');
 E.cast(s,0,recruit.id,card.id);both(s);
 assert.ok(x.hand.includes(card));assert.equal(x.hand.length,zombie?2:1);
}

{
 const s=table(),x=s.players[0];
 const weft=put(s,0,{name:'Pull Through the Weft',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Return up to two target nonland permanent cards from your graveyard to your hand, then return up to two target land cards from your graveyard to the battlefield tapped.'},'hand');
 const card=put(s,0,elf('Returned Elf'),'graveyard'),basic=put(s,0,forest,'graveyard');
 assert.throws(()=>E.cast(s,0,weft.id,[basic.id,null,card.id,null]),/target/i);
 E.cast(s,0,weft.id,[card.id,null,basic.id,null]);both(s);
 assert.ok(x.hand.includes(card));assert.ok(x.field.includes(basic));assert.ok(basic.tapped);
}

{
 const s=table(),x=s.players[0];
 const overlord=put(s,0,creature('Overlord of the Balemurk','{0}',5,5,
  'When this creature enters, mill four cards, then you may return a non-Avatar creature card or a planeswalker card from your graveyard to your hand.'),'hand');
 const avatar=put(s,0,creature('Avatar Test','{0}',3,2,'','Creature — Avatar'),'graveyard');
 const eligible=put(s,0,elf('Eligible Elf'),'graveyard');
 E.cast(s,0,overlord.id);while(s.stack.length&&!s.pending)both(s);
 assert.ok(s.pending?.ids.includes(eligible.id));
 assert.ok(!s.pending?.ids.includes(avatar.id));
 E.lookDone(s,0,[eligible.id]);
 assert.ok(x.hand.includes(eligible));assert.ok(x.graveyard.includes(avatar));
}

{
 const s=table();
 const mod=put(s,0,{name:'Mental Modulation',type_line:'Instant',mana_cost:'{1}{U}',
  oracle_text:'This spell costs {1} less to cast during your turn.\nTap target artifact or creature.\nDraw a card.'},'hand');
 const crown=put(s,0,{name:"Hylda's Crown of Winter",type_line:'Legendary Artifact',mana_cost:'{3}',
  oracle_text:'{1}, {T}: Tap target creature. This ability costs {1} less to activate during your turn.'});
 const target=put(s,1,elf());
 assert.equal(E.costFor(s,0,mod,target.id),'{U}');
 assert.equal(E.activationCost(s,0,crown,E.support(crown).abilities[0]),'');
 s.active=1;
 assert.equal(E.costFor(s,0,mod,target.id),'{1}{U}');
 assert.equal(E.activationCost(s,0,crown,E.support(crown).abilities[0]),'{1}');
 assert.throws(()=>E.activate(s,0,crown.id,0,target.id),/mana|activate|cost/i);
 s.active=0;E.activate(s,0,crown.id,0,target.id);both(s);assert.ok(target.tapped);
}

{
 const s=table(),x=s.players[0];
 const wisdom=put(s,0,{name:'Wisdom of Ages',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Return all instant and sorcery cards from your graveyard to your hand. You have no maximum hand size for the rest of the game. Exile this spell.'},'hand');
 const instant=put(s,0,{name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'graveyard');
 const sorcery=put(s,0,{name:'Final Notes',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'graveyard');
 const other=put(s,0,elf(),'graveyard');
 E.cast(s,0,wisdom.id);both(s);
 assert.deepEqual(x.hand,[instant,sorcery]);assert.deepEqual(x.graveyard,[other]);
 assert.ok(x.noHandLimit);assert.ok(x.exile.includes(wisdom));
}

// Graveyard arrivals remember their origin and trigger once for a group of cards.
{
 const s=table(),x=s.players[0];
 const hedge=put(s,0,{name:'Hedge Shredder',type_line:'Artifact — Vehicle',mana_cost:'{0}',power:'5',toughness:'5',
  oracle_text:'Whenever one or more land cards are put into your graveyard from your library, put them onto the battlefield tapped.\nCrew 1'});
 const first={...forest,id:'hedge-first',owner:0},second={...mountain,id:'hedge-second',owner:0};
 const discarded=put(s,0,plains,'hand');
 x.library.unshift(first,second);
 const mill=put(s,0,{name:'Otherworldly Study',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Discard a card. Mill two cards.'},'hand');
 assert.notEqual(kind(hedge),'manual');
 E.cast(s,0,mill.id);both(s);
 if(s.pending)E.lookDone(s,0,[discarded.id]);
 assert.equal(s.stack.filter(it=>it.card.source===hedge.id).length,1);
 while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(discarded));
 for(const card of [first,second]){assert.ok(x.field.includes(card));assert.ok(card.tapped);}
}

{
 const s=table(),x=s.players[0],before=x.life;
 const robot=put(s,0,{name:'Robot Domination',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:'Whenever one or more creature cards are put into your graveyard from anywhere, you draw a card, lose 1 life, and put a plan counter on this enchantment.'});
 const first=put(s,0,elf('First Creature')),second=put(s,0,elf('Second Creature'));
 const wipe=put(s,0,{name:'Sweeping Verdict',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');
 E.cast(s,0,wipe.id);both(s);
 assert.equal(s.stack.filter(it=>it.card.source===robot.id).length,1);
 while(s.stack.length)both(s);
 assert.ok(x.graveyard.includes(first));assert.ok(x.graveyard.includes(second));
 assert.equal(x.life,before-1);assert.equal(x.hand.length,1);assert.equal(robot.counters.plan,1);
}

{
 const s=table(),x=s.players[0];
 const sovereign=put(s,0,creature('Sovereign Okinec Ahau','{0}',3,4,
  "Whenever this creature attacks, for each creature you control with power greater than that creature's base power, put a number of +1/+1 counters on that creature equal to the difference."));
 const buffed=put(s,0,elf('Stronger Elf'), 'field',{boost:1,counters:{'+1/+1':1}});
 const unchanged=put(s,0,elf('Unchanged Elf'));
 s.phase='attack';E.attack(s,0,[sovereign.id]);while(s.stack.length)both(s);
 assert.equal(buffed.counters['+1/+1'],3);assert.ok(!unchanged.counters?.['+1/+1']);
 assert.ok(x.field.includes(sovereign));
}

// Simultaneously tapped Merfolk produce one trigger and a tapped token does not qualify.
{
 const s=table(),x=s.players[0];
 const pilgrimage=put(s,0,{name:'Deeproot Pilgrimage',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:'Whenever one or more nontoken Merfolk you control become tapped, create a 1/1 blue Merfolk creature token with hexproof.'});
 const fish=n=>creature(n,'{0}',2,2,'','Creature — Merfolk');
 const first=put(s,0,fish('First Merfolk')),second=put(s,0,fish('Second Merfolk'));
 const token=put(s,0,fish('Merfolk Token'),'field',{token:true});
 s.phase='attack';E.attack(s,0,[first.id,second.id,token.id]);
 assert.equal(s.stack.filter(it=>it.card.source===pilgrimage.id).length,1);
 while(s.stack.length)both(s);
 const created=x.field.filter(c=>c.token&&c!==token);assert.equal(created.length,1);assert.ok(E.has(created[0],'hexproof'));
 s.phase='attack';s.priority=0;token.tapped=false;E.attack(s,0,[token.id]);
 assert.equal(s.stack.filter(it=>it.card.source===pilgrimage.id).length,0);
}

{
 const s=table(),x=s.players[0];
 const pilot=put(s,0,creature('Jett Reno, Problem Solver','{0}',3,3,
  "Whenever this creature becomes tapped, surveil 1. If this creature's power is 4 or greater, instead draw a card."));
 s.phase='attack';E.attack(s,0,[pilot.id]);
 pilot.boost=1;
 while(s.stack.length)both(s);
 assert.ok(!s.pending);
 assert.equal(x.hand.length,1,'the tap trigger checks power as it resolves');
}

for(const solo of [false,true]){
 const s=table(),x=s.players[0],life=x.life;
 const crowd=put(s,0,creature('Crowd of True Believers','{0}',1,2,
  "{T}: Target creature you control that's attacking alone gets +1/+0 until end of turn. You gain 1 life."));
 const fighter=put(s,0,elf('First Fighter')),second=put(s,0,elf('Second Fighter'));
 s.phase='attack';E.attack(s,0,solo?[fighter.id]:[fighter.id,second.id]);
 if(solo){E.activate(s,0,crowd.id,0,fighter.id);both(s);assert.equal(E.pw(fighter),3);assert.equal(x.life,life+1);}
 else assert.equal(E.canActivate(s,0,crowd,0),false);
}

// Waterbend X keeps zero out of the choices and accepts artifacts and creatures as payment.
{
 const s=table();
 const katara=put(s,0,creature("Katara, Water Tribe's Hope",'{2}{W}{U}{U}',2,3,
  "Waterbend {X}: Creatures you control have base power and toughness X/X until end of turn. X can't be 0. Activate only during your turn."));
 const ally=put(s,0,elf('Waterbend Ally',4,4),'field',{counters:{'+1/+1':1}});
 const foe=put(s,1,elf('Opponent Creature',3,3));
 assert.notEqual(kind(katara),'manual');
 E.activate(s,0,katara.id,0);
 assert.deepEqual(s.pending.ids,['1','2']);
 E.lookDone(s,0,['2']);both(s);
 assert.ok(katara.tapped&&ally.tapped);
 assert.equal(E.pw(katara),2);assert.equal(E.pw(ally),3);assert.equal(E.pw(foe),3);
}

for(const kicked of [false,true]){
 const s=table(),x=s.players[0];
 put(s,0,swamp);lands(s,0,forest,4);
 const back=put(s,0,elf('Return Candidate'),'graveyard');
 const conviction=put(s,0,{name:"Zuko's Conviction",type_line:'Instant',mana_cost:'{B}',
  oracle_text:"Kicker {4}\nReturn target creature card from your graveyard to your hand. If this spell was kicked, instead put that card onto the battlefield tapped."},'hand');
 assert.notEqual(kind(conviction),'manual');
 E.cast(s,0,conviction.id,back.id,null,{kicked});both(s);
 assert.equal(x.hand.includes(back),!kicked);assert.equal(x.field.includes(back),kicked);assert.equal(back.tapped,kicked);
}

for(const kicked of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];
 put(s,0,plains);put(s,0,forest);
 const testCreature=put(s,0,elf('Protected Ally'));
 const original=y.hand.length;
 const truce=put(s,0,{name:"Dawn's Truce",type_line:'Instant',mana_cost:'{1}{W}',
  oracle_text:'Gift a card\nYou and permanents you control gain hexproof until end of turn. If the gift was promised, permanents you control also gain indestructible until end of turn.'},'hand');
 E.cast(s,0,truce.id,null,null,{kicked});while(s.stack.length)both(s);
 assert.ok(E.has(testCreature,'hexproof'));assert.equal(E.has(testCreature,'indestructible'),kicked);
 assert.equal(y.hand.length-original,kicked?1:0);
 const check=put(s,1,{name:'Target Check',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target player draws a card.'},'hand');
 assert.ok(!E.targets(s,1,check).includes('player0'));assert.ok(x.field.includes(testCreature));
}

for(const kicked of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,mountain,5);
 const foe=put(s,1,elf('Borrowed Creature'),'field',{tapped:true});
 const jet=put(s,0,{name:"Jet's Brainwashing",type_line:'Sorcery',mana_cost:'{R}',
  oracle_text:"Kicker {3}\nTarget creature can't block this turn. If this spell was kicked, gain control of that creature until end of turn, untap it, and it gains haste until end of turn.\nCreate a Clue token."},'hand');
 E.cast(s,0,jet.id,foe.id,null,{kicked});both(s);
 assert.equal(x.field.includes(foe),kicked);assert.equal(y.field.includes(foe),!kicked);
 assert.ok(E.has(foe,'cant-block'));assert.equal(E.has(foe,'haste'),kicked);assert.equal(foe.tapped,!kicked);
 assert.ok(x.field.some(c=>c.token&&c.name==='Clue'));
}

// Waterbend X determines the required set of graveyard targets, with copies expiring on the caster's end step.
{
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,swamp,2);put(s,0,forest);
 const helperA=put(s,0,elf('Cost Helper One')),helperB=put(s,0,elf('Cost Helper Two'));
 const a=put(s,0,elf('Copy Candidate One'),'graveyard'),b=put(s,1,elf('Copy Candidate Two'),'graveyard');
 const visions=put(s,0,{name:'Foggy Swamp Visions',type_line:'Sorcery',mana_cost:'{1}{B}{B}',
  oracle_text:"As an additional cost to cast this spell, waterbend {X}. (You can tap artifacts and creatures here.)\nExile X target creature cards from graveyards. For each creature card exiled this way, create a token that's a copy of it. At the beginning of your next end step, sacrifice those tokens."},'hand');
 assert.equal(E.maxX(s,0,visions),2);
 assert.throws(()=>E.cast(s,0,visions.id,[a.id],null,{x:2}),/legal target/i);
 assert.ok(!helperA.tapped&&!helperB.tapped);
 E.cast(s,0,visions.id,[a.id,b.id],null,{x:2});both(s);
 assert.ok(x.exile.includes(a)&&y.exile.includes(b));
 assert.ok(helperA.tapped&&helperB.tapped);
 assert.equal(x.field.filter(c=>c.token).length,2);
 s.phase='main2';both(s);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token).length,0);
}

// Choose fewer tap targets than X, then distribute all three counters among the currently tapped opposing creatures.
{
 const s=table();lands(s,0,island,2);
 put(s,0,elf('Cost Helper One'));put(s,0,elf('Cost Helper Two'));
 const foe=put(s,1,elf('Untapped Foe')),already=put(s,1,elf('Tapped Foe'),'field',{tapped:true});
 const excluded=put(s,1,elf('Other Untapped Foe'));
 const wave=put(s,0,{name:'Crashing Wave',type_line:'Instant',mana_cost:'{U}{U}',
  oracle_text:'As an additional cost to cast this spell, waterbend {X}. (You can tap artifacts and creatures here.)\nTap up to X target creatures, then distribute three stun counters among any number of tapped creatures your opponents control.'},'hand');
 E.cast(s,0,wave.id,[foe.id],null,{x:2});both(s);
 assert.deepEqual(s.pending.ids,[foe.id,already.id]);
 E.lookDone(s,0,[foe.id]);E.lookDone(s,0,[already.id]);E.lookDone(s,0,[already.id]);
 assert.equal(foe.counters.stun,1);assert.equal(already.counters.stun,2);assert.ok(!excluded.tapped);
}

// Aura changes are continuous and the target keeps its counters when its base stats change.
{
 const s=table(),x=s.players[0],ally=put(s,0,creature('Winged Elf','{0}',4,5,'Flying','Artifact Creature — Elf'),
  'field',{counters:{'+1/+1':1}});
 const aura=put(s,0,{name:'Eaten by Piranhas',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:'Flash\nEnchant creature\nEnchanted creature loses all abilities and is a black Skeleton creature with base power and toughness 1/1.'},'hand');
 E.cast(s,0,aura.id,ally.id);both(s);
 assert.equal(E.pw(ally),2);assert.equal(E.tg(ally),2);assert.ok(!E.has(ally,'flying'));
 const artifactSpell=put(s,0,{name:'Remove Artifact',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 assert.ok(!E.targets(s,0,artifactSpell).includes(ally.id));
 const removal=put(s,0,{name:'Remove Enchantment',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target enchantment.'},'hand');
 E.cast(s,0,removal.id,aura.id);both(s);
 assert.ok(x.graveyard.includes(aura));assert.equal(E.pw(ally),5);
 assert.ok(E.has(ally,'flying'));assert.ok(E.targets(s,0,artifactSpell).includes(ally.id));
}

{
 const s=table();
 const artifact=put(s,0,{name:'Ancient Lens',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const glyph=put(s,0,{name:'Zoetic Glyph',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:'Enchant artifact\nEnchanted artifact is a Golem creature with base power and toughness 5/4 in addition to its other types.'},'hand');
 E.cast(s,0,glyph.id,artifact.id);both(s);
 assert.ok(E.isCreature(artifact));assert.equal(E.pw(artifact),5);assert.equal(E.tg(artifact),4);
 const destroy=put(s,1,{name:'Remove Artifact',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 assert.ok(E.targets(s,1,destroy).includes(artifact.id));
}

{
 const s=table(),ally=put(s,0,elf('Bound Elf'));
 const aura=put(s,0,{name:'Blossombind',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:"Enchant creature\nWhen this Aura enters, tap enchanted creature.\nEnchanted creature can't become untapped and can't have counters put on it."},'hand');
 E.cast(s,0,aura.id,ally.id);while(s.stack.length)both(s);
 assert.ok(ally.tapped);
 const ready=put(s,0,{name:'Refresh',type_line:'Instant',mana_cost:'{0}',oracle_text:'Untap target creature.'},'hand');
 const counters=put(s,0,{name:'Reinforce the Elf',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature.'},'hand');
 E.cast(s,0,ready.id,ally.id);both(s);E.cast(s,0,counters.id,ally.id);both(s);
 assert.ok(ally.tapped);assert.ok(!ally.counters?.['+1/+1']);
}

{
 const s=table(),x=s.players[0];
 const winged=put(s,0,creature('Winged Elf','{0}',4,4,'Flying'));
 const moon=put(s,0,{name:'Imprisoned in the Moon',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:'Enchant creature, land, or planeswalker\nEnchanted permanent is a colorless land with "{T}: Add {C}" and loses all other card types and abilities.'},'hand');
 E.cast(s,0,moon.id,winged.id);both(s);
 assert.ok(E.isLand(winged));assert.ok(!E.isCreature(winged));assert.ok(!E.has(winged,'flying'));
 assert.deepEqual(E.manaColors(winged),['C']);
 const payable=put(s,0,{name:'Colorless Test',type_line:'Artifact',mana_cost:'{C}',oracle_text:''},'hand');
 E.cast(s,0,payable.id);both(s);
 assert.ok(winged.tapped&&x.field.includes(payable));
}

{
 const s=table(),x=s.players[0],before=x.life;
 lands(s,0,forest,2);const elfCard=put(s,0,elf('Food Candidate'));
 const coat=put(s,0,{name:'Sugar Coat',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:'Flash\nEnchant creature or Food\nEnchanted permanent is a colorless Food artifact with "{2}, {T}, Sacrifice this artifact: You gain 3 life" and loses all other card types and abilities.'},'hand');
 E.cast(s,0,coat.id,elfCard.id);both(s);
 assert.ok(!E.isCreature(elfCard));assert.ok(E.canActivate(s,0,elfCard,0));
 E.activate(s,0,elfCard.id,0);both(s);
 assert.equal(x.life,before+3);assert.ok(x.graveyard.includes(elfCard));
 assert.equal(E.support(elfCard).kind,'creature','the card recovers its printed profile in the graveyard');
}

for(const detective of [false,true]){
 const s=table();
 const host=put(s,0,creature('Aura Recipient','{0}',3,3,'',detective?'Creature — Human Detective':'Creature — Human'));
 const burden=put(s,0,{name:'Burden of Proof',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:"Flash\nEnchant creature\nEnchanted creature gets +2/+2 as long as it's a Detective you control. Otherwise, it has base power and toughness 1/1 and can't block Detectives."},'hand');
 const attacker=put(s,1,creature('Detective Attacker','{0}',1,1,'','Creature — Detective'));
 E.cast(s,0,burden.id,host.id);both(s);
 assert.equal(E.pw(host),detective?5:1);assert.equal(E.canBlock(host,attacker),detective);
}

{
 const s=table(),host=put(s,1,elf('Original Name'));
 const work=put(s,0,{name:'Honest Work',type_line:'Enchantment — Aura',mana_cost:'{0}',
  oracle_text:'Enchant creature an opponent controls\nEnchanted creature loses all abilities and is a Citizen with base power and toughness 1/1 and "{T}: Add {C}" named Humble Merchant.'},'hand');
 E.cast(s,0,work.id,host.id);both(s);
 assert.equal(host.name,'Original Name');assert.equal(host.attachmentForm.name,'Humble Merchant');
 assert.deepEqual(E.manaColors(host),['C']);
}

// This spell chooses two creatures at resolution, even if one has shroud.
{
 const s=table(),x=s.players[0];
 const one=put(s,0,creature('Quiet Elf','{0}',1,2,'Shroud'));
 const five=put(s,0,elf('Large Elf',5,5));
 const spare=put(s,0,elf('Spare Elf',2,2));
 const spry=put(s,0,{name:'Spry and Mighty',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:"Choose exactly two creatures you control. You draw X cards and the chosen creatures get +X/+X and gain trample until end of turn, where X is the difference between the chosen creatures' powers."},'hand');
 E.cast(s,0,spry.id);both(s);
 assert.ok(s.pending.ids.includes(one.id));
 E.lookDone(s,0,[one.id]);
 assert.ok(!s.pending.ids.includes(one.id));
 E.lookDone(s,0,[five.id]);
 assert.equal(x.hand.length,4);assert.equal(E.pw(one),5);assert.equal(E.pw(five),9);
 assert.ok(E.has(one,'trample')&&E.has(five,'trample'));assert.equal(E.pw(spare),2);
}

{
 const s=table(),x=s.players[0];
 const galion=put(s,0,creature("Galion, Elvenking's Butler",'{0}',2,2,
  "Whenever Galion attacks, choose up to one other target creature you control. Its base power and toughness become equal to Galion's power and toughness until end of turn."),'field',{boost:2});
 const ally=put(s,0,elf('Selected Ally',1,1),'field',{counters:{'+1/+1':1}});
 const destroy=put(s,1,{name:'Clean Cut',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 s.phase='attack';E.attack(s,0,[galion.id]);assert.deepEqual(s.pending.ids,[ally.id]);
 E.targetDone(s,0,ally.id);s.priority=1;E.cast(s,1,destroy.id,galion.id);both(s);both(s);
 assert.ok(x.graveyard.includes(galion));
 assert.equal(E.pw(ally),5);assert.equal(E.tg(ally),5);
}

{
 const s=table();
 const attacker=put(s,0,elf('Equipped Attacker',3,3)),target=put(s,0,elf('Chosen Attacker',4,4));
 const gear=put(s,0,{name:'Atomic Microsizer',type_line:'Artifact — Equipment',mana_cost:'{0}',
  oracle_text:"Equipped creature gets +1/+0.\nWhenever equipped creature attacks, choose up to one target creature. That creature can't be blocked this turn and has base power and toughness 1/1 until end of turn.\nEquip {2}"},'field',{attachedTo:attacker.id});
 assert.notEqual(kind(gear),'manual');
 s.phase='attack';E.attack(s,0,[attacker.id,target.id]);E.targetDone(s,0,target.id);both(s);
 assert.equal(E.pw(target),1);assert.ok(E.has(target,'unblockable'));
}

// A copied creature has its printed stats and can expire independently of the original.
{
 const s=table();lands(s,0,mountain,2);
 const original=put(s,0,elf('Original'), 'field',{counters:{'+1/+1':2},tapped:true,damage:1});
 const spell=put(s,0,{name:'Duplicate',type_line:'Sorcery',mana_cost:'{1}{R}',oracle_text:"Create a token that's a copy of target creature you control. It gains haste. Sacrifice it at the beginning of the next end step."},'hand');
 E.cast(s,0,spell.id,original.id);both(s);
 const copy=s.players[0].field.find(c=>c.token);assert.ok(copy);assert.notEqual(copy.id,original.id);
 assert.equal(E.pw(copy),2);assert.equal(copy.damage,0);assert.equal(copy.tapped,false);assert.ok(E.has(copy,'haste'));
 s.phase='main2';both(s);assert.ok(s.players[0].field.includes(copy));both(s);
 assert.ok(!s.players[0].field.includes(copy));assert.ok(s.players[0].field.includes(original));
}

// Copy exceptions change the copy's base characteristics and keep unrelated printed values.
{
 const s=table();lands(s,0,mountain,5);
 const original=put(s,0,creature('Original Hero','{G}',3,3,'Vigilance','Legendary Creature — Elf'));
 const production=put(s,0,{name:'Ember Island Production',type_line:'Sorcery',mana_cost:'{3}{R}',oracle_text:"Choose one —\n• Create a token that's a copy of target creature you control, except it's not legendary and it's a 4/4 Hero in addition to its other types.\n• Create a token that's a copy of target creature an opponent controls, except it's not legendary and it's a 2/2 Coward in addition to its other types."},'hand');
 E.cast(s,0,production.id,original.id,null,{mode:0});both(s);
 const copy=s.players[0].field.find(c=>c.token);
 assert.equal(copy.type_line,'Creature — Elf Hero');
 assert.equal(E.pw(copy),4);assert.equal(E.tg(copy),4);assert.ok(E.has(copy,'vigilance'));
 assert.equal(original.type_line,'Legendary Creature — Elf');
}

{
 const s=table();lands(s,0,mountain,1);
 const original=put(s,0,elf('Balloon Original',3,3));
 const maker=put(s,0,creature('The Jolly Balloon Man','{1}{R}{W}',1,4,"Haste\n{1}, {T}: Create a token that's a copy of another target creature you control, except it's a 1/1 red Balloon creature in addition to its other colors and types and it has flying and haste. Sacrifice it at the beginning of the next end step. Activate only as a sorcery."));
 E.activate(s,0,maker.id,0,original.id);both(s);
 const copy=s.players[0].field.find(c=>c.token);
 assert.equal(copy.type_line,'Creature — Elf Balloon');
 assert.equal(copy.mana_cost,original.mana_cost);assert.deepEqual(copy.copiedAddedColors,['R']);
 assert.equal(E.pw(copy),1);assert.equal(E.tg(copy),1);assert.ok(E.has(copy,'flying')&&E.has(copy,'haste'));
 s.phase='main2';both(s);assert.ok(s.players[0].field.includes(copy));both(s);
 assert.ok(!s.players[0].field.includes(copy));assert.ok(s.players[0].field.includes(original));
}

{
 const s=table();lands(s,0,island,5);
 const artifact=put(s,0,{name:'Original Artifact',type_line:'Artifact',mana_cost:'{2}',oracle_text:''});
 const aura=put(s,0,{name:'Original Aura',type_line:'Enchantment — Aura',mana_cost:'{U}',oracle_text:'Enchant creature'},'field',{attachedTo:put(s,0,elf('Host')).id});
 const geometry=put(s,0,{name:'Applied Geometry',type_line:'Sorcery',mana_cost:'{3}{U}',oracle_text:"Create a token that's a copy of target non-Aura permanent you control, except it's a 0/0 Fractal creature in addition to its other types. Put six +1/+1 counters on it."},'hand');
 assert.ok(E.targets(s,0,geometry).includes(artifact.id));
 assert.ok(!E.targets(s,0,geometry).includes(aura.id));
 E.cast(s,0,geometry.id,artifact.id);both(s);
 const copy=s.players[0].field.find(c=>c.token);
 assert.equal(copy.type_line,'Artifact Creature — Fractal');assert.ok(E.isCreature(copy));
 assert.equal(copy.counters['+1/+1'],6);assert.equal(E.pw(copy),6);assert.equal(E.tg(copy),6);
}

// A graveyard copy exiles the chosen card, triggers departure, and sacrifices only the token.
{
 const s=table();lands(s,0,mountain,4);
 const wanted=put(s,0,elf('Small Specimen'),'graveyard');
 put(s,0,{...elf('Large Specimen'),mana_cost:'{4}{G}',cmc:5},'graveyard');
 put(s,1,elf('Opponent Specimen'),'graveyard');
 const original=put(s,0,creature('Blastoneuron','{3}{R}',3,3,"Flying\nWhen this creature enters, exile target creature card with mana value 3 or less from your graveyard. Create a token that's a copy of it. That token gains haste. Sacrifice it at the beginning of the next end step.\nWhenever one or more cards leave your graveyard, each opponent loses 1 life and you gain 1 life."),'hand');
 E.cast(s,0,original.id);both(s);
 if(s.pending){assert.deepEqual(s.pending.ids,[wanted.id]);E.targetDone(s,0,wanted.id);}
 for(let pass=0;s.stack.length&&pass<4;pass++)both(s);
 const copy=s.players[0].field.find(c=>c.token);
 assert.equal(copy.name,wanted.name);assert.ok(E.has(copy,'haste'));
 assert.ok(s.players[0].exile.includes(wanted));assert.equal(s.players[1].life,19);
 s.phase='main2';both(s);both(s);
 assert.ok(s.players[0].field.includes(original));assert.ok(!s.players[0].field.includes(copy));
}

{
 const s=table();lands(s,0,swamp,6);
 const victim=put(s,0,creature('Legendary Elf','{G}',3,3,'','Legendary Creature — Elf'),'graveyard');
 const saga=put(s,0,{name:'The Cloning of Shredder',type_line:'Enchantment — Saga',mana_cost:'{4}{B}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Exile target creature card from your graveyard. Create a token that's a copy of it, except it isn't legendary and is a Mutant in addition to its other types.\nII, III — Create a token that's a copy of a card exiled with this Saga, except it isn't legendary and is a Mutant in addition to its other types."},'hand');
 E.cast(s,0,saga.id);both(s);if(s.pending)E.targetDone(s,0,victim.id);both(s);
 const copies=()=>s.players[0].field.filter(c=>c.token&&c.name===victim.name);
 const advanceChapter=n=>{
  for(let i=0;saga.counters?.lore<n&&i<100;i++){
   if(s.phase==='attack')E.attack(s,s.active,[]);
   else if(s.phase==='block')E.block(s,1-s.active,{});
   else E.pass(s,s.priority);
  }
  assert.equal(saga.counters?.lore,n);
  for(let i=0;s.stack.length&&i<5;i++)both(s);
 };
 assert.equal(copies()[0].type_line,'Creature — Elf Mutant');
 advanceChapter(2);assert.equal(copies().length,2);
 advanceChapter(3);assert.equal(copies().length,3);assert.ok(s.players[0].graveyard.includes(saga));
 assert.ok(s.players[0].exile.includes(victim));
}

// Replacement effects apply once each to a batch and exclude the other player's creatures.
{
 const s=table();
 const rule='If one or more +1/+1 counters would be put on a creature you control, that many plus one +1/+1 counters are put on it instead.';
 put(s,0,creature('Yoshimaru, Beloved Companion','{W}',1,1,rule));
 put(s,0,creature('Michelangelo, Weirdness to 11','{2}{G}',2,2,rule));
 const own=put(s,0,elf('Own Creature')),other=put(s,1,elf('Other Creature'));
 const counter={name:'Counter Test',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put two +1/+1 counters on target creature.'};
 for(const target of [own,other]){
  const spell=put(s,0,counter,'hand');E.cast(s,0,spell.id,target.id);both(s);
 }
 assert.equal(own.counters['+1/+1'],4);assert.equal(other.counters['+1/+1'],2);
}

// Power-based mana uses the current power and all units have one chosen color.
{
 const s=table(),x=s.players[0];
 const mona=put(s,0,creature('Mona Lisa, Science Geek','{2}{G}',2,4,"Reach\n{T}: Add X mana of any one color, where X is Mona Lisa's power."),'field',{counters:{'+1/+1':1}});
 assert.equal(E.payment(x,'{R}{U}',[mona.id]),null);
 assert.ok(E.payment(x,'{W/U}{U/B}{W/U}',[mona.id]),'hybrid costs can all be paid in blue');
 assert.ok(E.payment(x,'{U}{U}{U}',[mona.id]));
 assert.equal(E.payment(x,'{U}{U}{U}{U}',[mona.id]),null);
 E.activate(s,0,mona.id,0);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['G']);
 assert.deepEqual(x.pool.map(unit=>unit.cols),[['G'],['G'],['G']]);
}

for(const isGoat of [true,false]){
 const s=table();lands(s,0,mountain,3);
 const target=put(s,1,creature('Borrowed','{2}{G}',2,2,'','Creature — '+(isGoat?'Goat':'Elf')),'field',{tapped:true});
 const spell=put(s,0,{name:'Goatnap',type_line:'Sorcery',mana_cost:'{2}{R}',oracle_text:'Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn. If that creature is a Goat, it also gets +3/+0 until end of turn.'},'hand');
 E.cast(s,0,spell.id,target.id);both(s);
 assert.ok(s.players[0].field.includes(target));assert.equal(target.tapped,false);
 assert.ok(E.has(target,'haste'));assert.equal(E.pw(target),isGoat?5:2);
 s.phase='end';both(s);
 assert.ok(s.players[1].field.includes(target));assert.equal(E.pw(target),2);assert.equal(E.has(target,'haste'),false);
}

// The target must belong to the defending player, and the effect survives their turn.
{
 const s=table();s.mode='rules';
 const fear=put(s,0,creature('Fear of Falling','{3}{U}',3,2,"Flying\nWhenever this creature attacks, target creature defending player controls gets -2/-0 and loses flying until your next turn."));
 const ally=put(s,0,creature('Friendly Bird','{U}',2,2,'Flying'));
 const foe=put(s,1,creature('Defending Bird','{U}',3,3,'Flying'));
 const backup=put(s,1,creature('Other Bird','{U}',2,2,'Flying'));
 s.phase='attack';E.attack(s,0,[fear.id]);
 assert.deepEqual(s.pending.ids,[foe.id,backup.id]);E.targetDone(s,0,foe.id);both(s);
 assert.equal(E.pw(foe),1);assert.ok(!E.has(foe,'flying'));assert.ok(E.has(ally,'flying')&&E.has(backup,'flying'));
 s.phase='end';both(s);assert.equal(s.active,1);
 assert.equal(E.pw(foe),1);assert.ok(!E.has(foe,'flying'));
 s.phase='end';both(s);assert.equal(s.active,0);
 assert.equal(E.pw(foe),3);assert.ok(E.has(foe,'flying'));
}

// An Equipment Vehicle grants its keyword while attached and detaches when it becomes a creature.
{
 const s=table();lands(s,0,mountain,4);
 const driver=put(s,0,elf('Driver',2,2)),bearer=put(s,0,elf('Bearer'));
 const rover=put(s,0,{...creature('Rover Blades','{2}',1,1,"Double strike\nEquipped creature has double strike.\nEquip {4}\nCrew 2",'Artifact — Equipment Vehicle')});
 E.activate(s,0,rover.id,0,bearer.id);both(s);
 assert.equal(rover.attachedTo,bearer.id);assert.ok(E.has(bearer,'double strike'));
 E.crew(s,0,rover.id,[driver.id]);
 assert.ok(E.isCreature(rover)&&E.has(rover,'double strike'));
 assert.ok(!rover.attachedTo&&!E.has(bearer,'double strike'));
}

// Attack-granted affinity counts artifacts when casting and waits for a qualifying spell.
{
 const s=table();s.mode='rules';
 const duo=put(s,0,creature('Don & Raph, Hard Science','{2}{U}{R}',4,4,"Menace\nWhenever Don & Raph attack, the next noncreature spell you cast this turn has affinity for artifacts."));
 s.phase='attack';E.attack(s,0,[duo.id]);assert.equal(s.stack.length,1);both(s);
 s.phase='main2';
 const artifact=put(s,0,{name:'Zero-mana Artifact Creature',type_line:'Artifact Creature — Construct',power:'1',toughness:'1',mana_cost:'{0}',oracle_text:''},'hand');
 const spell={name:'Test Draw',type_line:'Sorcery',mana_cost:'{3}',oracle_text:'Draw a card.'};
 const draw=put(s,0,spell,'hand');
 assert.equal(E.costFor(s,0,draw),'{3}');E.cast(s,0,artifact.id);both(s);
 assert.equal(E.costFor(s,0,draw),'{2}');
 assert.throws(()=>E.cast(s,0,draw.id),/mana|lands/i);
 put(s,0,{name:'Second Artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 lands(s,0,island,1);
 assert.equal(E.costFor(s,0,draw),'{1}');E.cast(s,0,draw.id);both(s);
 assert.equal(E.costFor(s,0,put(s,0,spell,'hand')),'{3}');
}

{
 const s=table();
 const kaza=put(s,0,creature('Kaza, Roil Chaser','{U}{R}',1,2,"Flying, haste\n{T}: The next instant or sorcery spell you cast this turn costs {X} less to cast, where X is the number of Wizards you control as this ability resolves.",'Legendary Creature — Human Wizard'));
 E.activate(s,0,kaza.id,0);
 put(s,0,creature('Second Wizard','{U}',1,1,'','Creature — Wizard'));
 both(s);
 put(s,0,creature('Third Wizard','{U}',1,1,'','Creature — Wizard'));
 const draw=put(s,0,{name:'Wizard Draw',type_line:'Sorcery',mana_cost:'{4}',oracle_text:'Draw a card.'},'hand');
 assert.equal(E.costFor(s,0,draw),'{2}');
 s.phase='end';both(s);
 assert.equal(E.costFor(s,0,draw),'{4}');
}

// An intervening condition checks both entry and resolution, using the departed creature's last stats.
for(const revise of ['none','weaken','leave','never']){
 const s=table();
 const rookie=put(s,0,creature('Sharp-Eyed Rookie','{1}{G}',2,2,"Vigilance\nWhenever a creature you control enters, if its power is greater than this creature's power or its toughness is greater than this creature's toughness, put a +1/+1 counter on this creature and investigate."));
 const entrant=put(s,0,creature('Small Wall','{0}',1,revise==='never'?2:3),'hand');
 E.cast(s,0,entrant.id);both(s);
 if(revise==='never'){assert.equal(s.stack.length,0);continue;}
 assert.equal(s.stack.length,1);
 if(revise==='weaken'){
  const shrink=put(s,0,{name:'Shrink',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets -0/-1 until end of turn.'},'hand');
  E.cast(s,0,shrink.id,entrant.id);both(s);
 }else if(revise==='leave'){
  const bounce=put(s,0,{name:'Bounce',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
  E.cast(s,0,bounce.id,entrant.id);both(s);
  assert.ok(s.players[0].hand.includes(entrant));
 }
 both(s);
 assert.equal(rookie.counters?.['+1/+1']||0,revise==='weaken'?0:1);
 assert.equal(s.players[0].field.some(card=>card.token&&/Clue/.test(card.type_line)),revise!=='weaken');
}

{
 const s=table();
 put(s,0,{name:'Tribute to the World Tree',type_line:'Enchantment',mana_cost:'{G}{G}{G}',oracle_text:'Whenever a creature you control enters, draw a card if its power is 3 or greater. Otherwise, put two +1/+1 counters on it.'});
 const entrant=put(s,0,creature('Little Elf','{0}',1,2),'hand');
 E.cast(s,0,entrant.id);both(s);assert.equal(s.stack.length,1);
 const buff=put(s,0,{name:'Grow',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +2/+2 until end of turn.'},'hand');
 E.cast(s,0,buff.id,entrant.id);both(s);const cards=s.players[0].hand.length;both(s);
 assert.equal(s.players[0].hand.length,cards+1);assert.equal(entrant.counters?.['+1/+1']||0,0);
}

// A play permission ends at the beginning of the next eligible end step.
for(const duringEnd of [false,true]){
 const s=table();s.mode='rules';lands(s,0,mountain,1);
 const target=put(s,0,elf('Hasty Elf'));
 const card={name:'Haste Magic',type_line:'Instant',mana_cost:'{R}',oracle_text:'Target creature gets +3/+1 and gains haste until end of turn. Exile the top card of your library. You may play it until your next end step.'};
 const spell=put(s,0,card,'hand'),exiled=s.players[0].library[0];
 s.phase=duringEnd?'end':'main2';E.cast(s,0,spell.id,target.id);both(s);
 assert.ok(s.players[0].exile.includes(exiled));assert.ok(E.impulsePlayable(s,exiled,0));
 both(s);
 if(duringEnd){
  assert.equal(s.active,1);assert.ok(E.impulsePlayable(s,exiled,0));
  s.phase='end';both(s);assert.equal(s.active,0);assert.ok(E.impulsePlayable(s,exiled,0));
  s.phase='main2';both(s);
 }
 assert.equal(s.phase,'end');assert.ok(!E.impulsePlayable(s,exiled,0));
}

{
 const s=table(),x=s.players[0];
 const witness=put(s,0,creature('Unlucky Witness','{R}',1,1,'When this creature dies, exile the top two cards of your library. Until your next end step, you may play one of those cards.'));
 const destroy=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 x.library.unshift({...elf('Free Creature'),id:'exile-option',owner:0,mana_cost:'{0}'});
 const [first,second]=x.library;
 E.cast(s,0,destroy.id,witness.id);both(s);assert.equal(x.exile.length,0);
 both(s);assert.ok(E.impulsePlayable(s,first,0)&&E.impulsePlayable(s,second,0));
 E.land(s,0,second.id);assert.ok(!E.impulsePlayable(s,first,0));
}

{
 const s=table(),x=s.players[0];
 const jessica=put(s,0,creature('Jessica Jones, Private Eye','{2}{B}',2,4,"{T}, Put a stun counter on Jessica Jones: Exile the top X cards of your library, where X is Jessica Jones's power. You may play those cards this turn."));
 E.activate(s,0,jessica.id,0);assert.ok(jessica.tapped);assert.equal(jessica.counters.stun,1);
 both(s);assert.equal(x.exile.length,2);assert.ok(x.exile.every(c=>E.impulsePlayable(s,c,0)));
}

// A counter threshold triggered by paying a cost resolves before the activated ability.
{
 const s=table();
 const tome=put(s,0,{name:'Mazemind Tome',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{T}, Put a page counter on this artifact: Scry 1.\n{2}, {T}, Put a page counter on this artifact: Draw a card.\nWhen there are four or more page counters on this artifact, exile it. If you do, you gain 4 life.'},'field',{counters:{page:3}});
 E.activate(s,0,tome.id,0);assert.equal(tome.counters.page,4);assert.equal(s.stack.length,2);
 both(s);assert.ok(s.players[0].exile.includes(tome));assert.equal(s.players[0].life,24);
 both(s);assert.equal(s.pending?.mode,'scry');E.lookDone(s,0,[]);
}

{
 const s=table(),x=s.players[0];
 put(s,0,creature('Shadow Urchin','{2}{R}',3,2,"Whenever this creature attacks, blight 1.\nWhenever a creature you control with one or more counters on it dies, exile that many cards from the top of your library. Until your next end step, you may play those cards."));
 const marked=put(s,0,elf('Marked Elf',1,1),'field',{counters:{'+1/+1':2,stun:1}});
 const burn=put(s,0,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 5 damage to any target.'},'hand');
 E.cast(s,0,burn.id,marked.id);both(s);assert.ok(x.graveyard.includes(marked));both(s);
 assert.equal(x.exile.length,3);assert.ok(x.exile.every(c=>E.impulsePlayable(s,c,0)));
}

// Bargain changes how deep Farsight Ritual looks and keeps the same number of cards.
for(const kicked of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,island,4);
 const fodder=put(s,0,{name:'Bargain Artifact',type_line:'Artifact',oracle_text:'',mana_cost:'{0}'});
 const ritual=put(s,0,{name:'Farsight Ritual',type_line:'Instant',mana_cost:'{2}{U}{U}',keywords:['Bargain'],oracle_text:'Bargain\nLook at the top four cards of your library. If this spell was bargained, look at the top eight cards of your library instead. Put two of them into your hand and the rest on the bottom of your library in a random order.'},'hand');
 E.cast(s,0,ritual.id,null,null,kicked?{kicked:true,extra:fodder.id}:{});
 both(s);
 assert.equal(s.pending?.shown.length,kicked?8:4);assert.equal(s.pending?.min,2);
 E.lookDone(s,0,s.pending.ids.slice(-2));assert.equal(x.hand.length,2);
 assert.equal(x.graveyard.includes(fodder),kicked);
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,5);lands(s,0,island,1);
 const luck=put(s,0,{name:'Make Your Own Luck',type_line:'Sorcery',mana_cost:'{3}{G}{U}',keywords:['Plot'],oracle_text:'Look at the top three cards of your library. You may exile a nonland card from among them. If you do, it becomes plotted. Put the rest into your hand.'},'hand');
 const picked=put(s,0,{...elf('Plotted Elf'),mana_cost:'{6}{G}'},'library');
 x.library.unshift(x.library.pop());
 const [plotCandidate,other1,other2]=x.library;assert.equal(plotCandidate,picked);
 E.cast(s,0,luck.id);both(s);assert.deepEqual(s.pending.ids,[picked.id]);E.lookDone(s,0,[picked.id]);
 assert.ok(x.exile.includes(picked));assert.ok(x.hand.includes(other1)&&x.hand.includes(other2));
 assert.ok(!E.exileCastable(s,picked,0));s.turn++;assert.ok(E.exileCastable(s,picked,0));
 E.cast(s,0,picked.id);both(s);assert.ok(x.field.includes(picked));
}

for(const choose of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,plains,3);
 const ace=put(s,0,creature('Pulsar Squadron Ace','{2}{W}',2,2,"When this creature enters, look at the top five cards of your library. You may reveal a Spacecraft card from among them and put it into your hand. Put the rest on the bottom of your library in a random order. If you didn't put a card into your hand this way, put a +1/+1 counter on this creature."),'hand');
 const ship=put(s,0,{name:'Test Spacecraft',type_line:'Artifact — Spacecraft',mana_cost:'{2}',oracle_text:''},'library');
 x.library.unshift(x.library.pop());
 E.cast(s,0,ace.id);both(s);assert.deepEqual(s.pending.ids,[ship.id]);E.lookDone(s,0,choose?[ship.id]:[]);
 assert.equal(x.hand.includes(ship),choose);assert.equal(ace.counters?.['+1/+1']||0,choose?0:1);
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,4);
 const botanist=put(s,0,creature('Traveling Botanist','{1}{G}',1,2,"Whenever this creature becomes tapped, look at the top card of your library. If it's a land card, you may reveal it and put it into your hand. If you don't put the card into your hand, you may put it into your graveyard."));
 const first=x.library[0];s.phase='attack';E.attack(s,0,[botanist.id]);both(s);
 assert.equal(s.pending?.selection.to,'hand');E.lookDone(s,0,[]);
 assert.equal(s.pending?.selection.to,'gy');assert.deepEqual(s.pending.ids,[first.id]);E.lookDone(s,0,[first.id]);
 assert.ok(x.graveyard.includes(first));
}

// Choosing a graveyard-only search leaves the library in its original order.
{
 const s=table(),x=s.players[0];lands(s,0,plains,4);
 const eligible={name:'Small Artifact',type_line:'Artifact',mana_cost:'{2}',oracle_text:'',cmc:2};
 const libraryCopy=put(s,0,eligible,'library'),buried=put(s,0,eligible,'graveyard');
 put(s,0,{...eligible,name:'Big Artifact',mana_cost:'{3}',cmc:3},'graveyard');
 const moogle=put(s,0,creature('Delivery Moogle','{3}{W}',2,3,"Flying\nWhen this creature enters, search your library and/or graveyard for an artifact card with mana value 2 or less, reveal it, and put it into your hand. If you search your library this way, shuffle."),'hand');
 const order=x.library.map(c=>c.id);
 E.cast(s,0,moogle.id);both(s);assert.equal(s.pending?.mode,'effectChoice');
 E.lookDone(s,0,['graveyard']);assert.deepEqual(s.pending.ids,[buried.id]);
 E.lookDone(s,0,[buried.id]);assert.ok(x.hand.includes(buried));assert.ok(x.library.includes(libraryCopy));
 assert.deepEqual(x.library.map(c=>c.id),order);
}

{
 const s=table(),x=s.players[0];lands(s,0,island,6);
 const artifact=put(s,0,creature('Construct','{4}',2,2,'','Artifact Creature — Construct'),'graveyard');
 const quest=put(s,0,{name:'Vision Quest',type_line:'Sorcery',mana_cost:'{X}{U}',oracle_text:'Search your library and/or graveyard for an artifact creature card with mana value X or less and put it onto the battlefield with X additional +1/+1 counters on it. If X is 4 or greater, it gains haste until end of turn. If you search your library this way, shuffle.'},'hand');
 E.cast(s,0,quest.id,null,null,{x:4});both(s);
 E.lookDone(s,0,['graveyard']);assert.deepEqual(s.pending.ids,[artifact.id]);E.lookDone(s,0,[artifact.id]);
 assert.ok(x.field.includes(artifact));assert.equal(artifact.counters['+1/+1'],4);assert.ok(E.has(artifact,'haste'));
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,3);
 const guide=put(s,0,{name:"Dina's Guidance",type_line:'Instant',mana_cost:'{2}{G}',oracle_text:'Search your library for a creature card, reveal it, put it into your hand or graveyard, then shuffle.'},'hand');
 const creatureCard=put(s,0,elf('Found Elf'),'library');
 E.cast(s,0,guide.id);both(s);E.lookDone(s,0,[creatureCard.id]);assert.equal(s.pending?.mode,'effectChoice');
 E.lookDone(s,0,['gy']);assert.ok(x.graveyard.includes(creatureCard));assert.ok(!x.hand.includes(creatureCard));
}

for(const search of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,plains,2);
 const courier=put(s,0,creature('Courier of Comestibles','{1}{W}',2,2,"When this creature enters, you may search your library for a Food card, reveal it, put it into your hand, then shuffle. If you don't put a card into your hand this way, create a Food token."),'hand');
 const food=put(s,0,{name:'Food Card',type_line:'Artifact — Food',mana_cost:'{1}',oracle_text:''},'library');
 E.cast(s,0,courier.id);both(s);E.lookDone(s,0,[search?'accept':'decline']);
 if(search)E.lookDone(s,0,[food.id]);
 assert.equal(x.hand.includes(food),search);
 assert.equal(x.field.some(c=>c.token&&/Food/.test(c.type_line)),!search);
}

for(const flashback of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,plains,7);
 const vow=put(s,0,{name:'From Father to Son',type_line:'Sorcery',mana_cost:'{3}{W}',oracle_text:'Search your library for a Vehicle card, reveal it, and put it into your hand. If this spell was cast from a graveyard, put that card onto the battlefield instead. Then shuffle.\nFlashback {4}{W}{W}{W}'},flashback?'graveyard':'hand');
 const vehicle=put(s,0,{...creature('Test Vehicle','{3}',3,3,'Crew 2','Artifact — Vehicle')},'library');
 E.cast(s,0,vow.id,null,null,flashback?{flashback:true}:{});both(s);
 assert.deepEqual(s.pending?.ids,[vehicle.id]);E.lookDone(s,0,[vehicle.id]);
 assert.equal(x.field.includes(vehicle),flashback);assert.equal(x.hand.includes(vehicle),!flashback);
}

{
 const s=table(),x=s.players[0];lands(s,0,forest,4);
 const blank=put(s,0,elf('No Abilities'),'graveyard');
 put(s,0,creature('Flying Elf','{G}',1,1,'Flying'),'graveyard');
 const inBook=put(s,0,{...elf('No Abilities')},'library');
 const summoner=put(s,0,creature('Fang-Druid Summoner','{3}{G}',3,3,'Reach\nWhen this creature enters, you may search your library and/or graveyard for a creature card with no abilities, reveal it, and put it into your hand. If you search your library this way, shuffle.'),'hand');
 E.cast(s,0,summoner.id);both(s);E.lookDone(s,0,['both']);
 assert.deepEqual(s.pending?.ids,[inBook.id,blank.id]);E.lookDone(s,0,[blank.id]);assert.ok(x.hand.includes(blank));
}

// A revealed creature can go to the battlefield or hand, with haste only on the battlefield.
for(const route of ['battlefield','hand','ineligible']){
 const s=table(),x=s.players[0];lands(s,0,mountain,1);lands(s,0,forest,1);
 const card=put(s,0,{...elf('Revealed Elf'),mana_cost:route==='ineligible'?'{2}{G}':'{1}{G}',cmc:route==='ineligible'?3:2},'library');
 x.library.unshift(x.library.pop());
 const breakout=put(s,0,{name:'Break Out',type_line:'Sorcery',mana_cost:'{R}{G}',oracle_text:"Look at the top six cards of your library. You may reveal a creature card from among them. If that card has mana value 2 or less, you may put it onto the battlefield and it gains haste until end of turn. If you didn't put the revealed card onto the battlefield this way, put it into your hand. Put the rest on the bottom of your library in a random order."},'hand');
 E.cast(s,0,breakout.id);both(s);
 E.lookDone(s,0,[card.id]);
 if(route==='ineligible')assert.equal(s.pending,null);
 else{assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[route]);}
 assert.equal(x.field.includes(card),route==='battlefield');
 assert.equal(x.hand.includes(card),route!=='battlefield');
 assert.equal(E.has(card,'haste'),route==='battlefield');
}

for(const kicked of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,forest,8);
 const fodder=put(s,0,{name:'Bargain Artifact',type_line:'Artifact',oracle_text:'',mana_cost:'{0}'});
 const card=put(s,0,elf('Debut Creature'),'library');x.library.unshift(x.library.pop());
 const debut=put(s,0,{name:'Thunderous Debut',type_line:'Sorcery',mana_cost:'{6}{G}{G}',keywords:['Bargain'],oracle_text:'Bargain\nLook at the top twenty cards of your library. You may reveal up to two creature cards from among them. If this spell was bargained, put the revealed cards onto the battlefield. Otherwise, put the revealed cards into your hand. Then shuffle.'},'hand');
 E.cast(s,0,debut.id,null,null,kicked?{kicked:true,extra:fodder.id}:{});
 both(s);assert.equal(s.pending?.shown.length,20);E.lookDone(s,0,[card.id]);
 assert.equal(x.field.includes(card),kicked);assert.equal(x.hand.includes(card),!kicked);
}

{
 const s=table(),x=s.players[0];lands(s,0,island,4);
 put(s,0,creature("Geometer's Arthropod",'{2}{U}',2,3,'Whenever you cast a spell with {X} in its mana cost, look at the top X cards of your library. Put one of them into your hand and the rest on the bottom of your library in a random order.'));
 const draw=put(s,0,{name:'Variable Draw',type_line:'Sorcery',mana_cost:'{X}{U}',oracle_text:'Draw X cards.'},'hand');
 E.cast(s,0,draw.id,null,null,{x:2});assert.equal(s.stack.length,2);
 both(s);assert.equal(s.pending?.shown.length,2);assert.equal(s.pending?.min,1);
 E.lookDone(s,0,[s.pending.ids[0]]);assert.equal(x.hand.length,1);both(s);assert.equal(x.hand.length,3);
}

// Faebloom Trick chooses a target only after creating the Faeries.
{
 const s=table();lands(s,0,island,3);
 const foe=put(s,1,elf('Opposing Elf'));
 const spell=put(s,0,{name:'Faebloom Trick',type_line:'Instant',mana_cost:'{2}{U}',oracle_text:'Create two 1/1 blue Faerie creature tokens with flying. When you do, tap target creature an opponent controls.'},'hand');
 E.cast(s,0,spell.id);assert.ok(!s.pending);both(s);
 assert.equal(s.players[0].field.filter(c=>c.token).length,2);assert.ok(!foe.tapped);
 assert.deepEqual(s.pending?.ids,[foe.id]);E.targetDone(s,0,foe.id);both(s);
 assert.ok(foe.tapped);
}

{
 const s=table(),x=s.players[0];
 const claimant=put(s,0,{name:'Claim the Kingdom',type_line:'Enchantment',mana_cost:'{2}{W}',oracle_text:'Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature you control and a plan counter on this enchantment.\nWhen the fourth plan counter is put on this enchantment, sacrifice it. When you do, put an indestructible counter on target creature you control.'},'field',{counters:{plan:3}});
 const elfCard=put(s,0,elf('Claimant Elf'));
 const landCard=put(s,0,plains,'hand');E.land(s,0,landCard.id);
 E.targetDone(s,0,elfCard.id);both(s);
 assert.equal(elfCard.counters['+1/+1'],1);assert.equal(claimant.counters.plan,4);
 assert.ok(x.field.includes(claimant));
 both(s);assert.ok(x.graveyard.includes(claimant));assert.deepEqual(s.pending?.ids,[elfCard.id]);
 E.targetDone(s,0,elfCard.id);both(s);assert.equal(elfCard.counters.indestructible,1);
}

{
 const s=table(),x=s.players[0];
 const triumph=put(s,0,{name:'Political Triumph',type_line:'Enchantment',mana_cost:'{2}{W}',oracle_text:'Whenever a creature you control enters, scry 1 and put a plan counter on this enchantment.\nWhen the fourth plan counter is put on this enchantment, sacrifice it, draw a card, and put a +1/+1 counter on each creature you control.'},'field',{counters:{plan:3}});
 const entrant=put(s,0,{...elf('New Arrival'),mana_cost:'{0}'},'hand');
 E.cast(s,0,entrant.id);both(s);assert.equal(s.stack.length,1);both(s);E.lookDone(s,0,[]);
 assert.equal(triumph.counters.plan,4);assert.equal(s.stack.length,1);
 both(s);assert.ok(x.graveyard.includes(triumph));assert.equal(entrant.counters['+1/+1'],1);
 assert.equal(x.hand.length,1);
}

{
 const s=table();lands(s,0,forest,2);
 const landsTarget=s.players[0].field[0],foe=put(s,1,elf('Foe'));
 const rumble=put(s,0,{name:'Earth Rumble',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:"Earthbend 2. When you do, up to one target creature you control fights target creature an opponent controls."},'hand');
 E.cast(s,0,rumble.id,landsTarget.id);both(s);
 assert.ok(E.isCreature(landsTarget));assert.equal(landsTarget.counters['+1/+1'],2);
 E.targetDone(s,0,landsTarget.id);E.targetDone(s,0,foe.id);both(s);
 assert.ok(s.players[1].graveyard.includes(foe));
}

// The Saga chapter mills first, then chooses a target using the updated graveyard.
{
 const s=table(),x=s.players[0];lands(s,0,forest,3);lands(s,0,swamp,1);
 const millCard=put(s,0,elf('Big Creature',5,5),'library');x.library.unshift(x.library.pop());
 const foe=put(s,1,elf('Opposing Creature',4,4));
 const saga=put(s,0,{name:"Kraven's Last Hunt",type_line:'Enchantment — Saga',mana_cost:'{2}{B}{G}',oracle_text:"(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Mill five cards. When you do, this Saga deals damage equal to the greatest power among creature cards in your graveyard to target creature.\nII — Target creature you control gets +2/+2 until end of turn.\nIII — Return target creature card from your graveyard to your hand."},'hand');
 E.cast(s,0,saga.id);both(s);assert.ok(!s.pending);assert.ok(!x.graveyard.includes(millCard));
 both(s);assert.ok(x.graveyard.includes(millCard));assert.deepEqual(s.pending?.ids,[foe.id]);
 E.targetDone(s,0,foe.id);both(s);assert.ok(s.players[1].graveyard.includes(foe));
}

// A target that leaves before resolution does not pass its assigned damage to another target.
{
 const s=table();lands(s,0,mountain,2);
 const ally=put(s,0,elf('Bounce Target',3,3));
 const twin=put(s,0,{name:'Twin Bolt',type_line:'Instant',mana_cost:'{1}{R}',oracle_text:'Twin Bolt deals 2 damage divided as you choose among one or two targets.'},'hand');
 E.cast(s,0,twin.id,[ally.id,'player1']);
 const bounce=put(s,0,{name:'Bounce',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,bounce.id,ally.id);both(s);both(s);
 assert.ok(s.players[0].hand.includes(ally));assert.equal(s.players[1].life,19);
}

{
 const s=table(),x=s.players[0];lands(s,0,mountain,2);
 const plan=put(s,0,{name:'Death to Our Enemies',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'Whenever you cast a noncreature spell, create a tapped Treasure token and put a plan counter on this enchantment.\nWhen the fourth plan counter is put on this enchantment, sacrifice it. When you do, it deals 7 damage divided as you choose among one or two targets.'},'field',{counters:{plan:3}});
 const enemy=put(s,1,elf('Enemy',4,4));
 const spell=put(s,0,{name:'Draw',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.ok(x.graveyard.includes(plan));assert.equal(s.pending?.kind,'target');
 E.targetDone(s,0,enemy.id);E.targetDone(s,0,'player1');assert.equal(s.pending?.mode,'effectChoice');
 E.lookDone(s,0,['5']);both(s);
 assert.ok(s.players[1].graveyard.includes(enemy));assert.equal(s.players[1].life,18);
 both(s);
}

{
 const s=table();lands(s,0,mountain,3);
 const enemy=put(s,1,elf('Enemy One',3,3)),other=put(s,1,elf('Enemy Two',3,3));
 const ureni=put(s,0,creature('Ureni, the Song Unending','{0}',10,10,"Flying, protection from white and from black\nWhen Ureni enters, it deals X damage divided as you choose among any number of target creatures and/or planeswalkers your opponents control, where X is the number of lands you control.",'Legendary Creature — Spirit Dragon'),'hand');
 E.cast(s,0,ureni.id);both(s);
 assert.deepEqual(s.pending?.ids,[enemy.id,other.id]);E.targetDone(s,0,enemy.id);E.targetDone(s,0,other.id);
 if(s.pending?.kind==='target')E.targetDone(s,0,null);
 E.lookDone(s,0,['2']);put(s,0,mountain);both(s);
 assert.equal(enemy.damage,2);assert.equal(other.damage,1);
}

// A death trigger cannot use its returning card to pay for evidence.
{
 const s=table(),x=s.players[0];
 const phoenix=put(s,0,creature('Lamplight Phoenix','{1}{R}{R}',3,3,
  'Flying\nWhen this creature dies, you may exile it and collect evidence 4. If you do, return this card to the battlefield tapped.'));
 const material=put(s,0,{...elf('Evidence'),cmc:4},'graveyard');
 const burn=put(s,0,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 5 damage to any target.'},'hand');
 assert.notEqual(kind(phoenix),'manual');
 E.cast(s,0,burn.id,phoenix.id);both(s);
 assert.ok(x.graveyard.includes(phoenix));assert.equal(s.stack.length,1);both(s);
 assert.equal(s.pending?.mode,'evidence');assert.ok(s.pending.ids.includes(material.id));assert.ok(!s.pending.ids.includes(phoenix.id));
 E.lookDone(s,0,[material.id]);
 assert.ok(x.field.includes(phoenix));assert.ok(phoenix.tapped);assert.ok(x.exile.includes(material));
}

// Exiling the Scavengers creates a separate trigger that uses their power before death.
{
 const s=table(),x=s.players[0];
 const scavengers=put(s,0,creature('Sandbender Scavengers','{W}{B}',1,1,
  'Whenever you sacrifice another permanent, put a +1/+1 counter on this creature.\nWhen this creature dies, you may exile it. When you do, return target creature card with mana value less than or equal to this creature’s power from your graveyard to the battlefield.'),
  'field',{counters:{'+1/+1':2}});
 const eligible=put(s,0,{...elf('Eligible'),cmc:3},'graveyard');
 const tooLarge=put(s,0,{...elf('Too Large'),cmc:4},'graveyard');
 const burn=put(s,0,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 5 damage to any target.'},'hand');
 assert.notEqual(kind(scavengers),'manual');
 E.cast(s,0,burn.id,scavengers.id);both(s);
 assert.ok(!s.pending);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['exile']);
 assert.deepEqual(s.pending?.ids,[eligible.id]);E.targetDone(s,0,eligible.id);both(s);
 assert.ok(x.field.includes(eligible));assert.ok(x.graveyard.includes(tooLarge));assert.ok(x.exile.includes(scavengers));
}

// Declining the exile leaves the creature in the graveyard and creates no reflexive trigger.
{
 const s=table(),x=s.players[0];
 const worm=put(s,0,creature('Paramecia Coloniex','{1}{B}',2,2,
  'When this creature enters, mill three cards.\nWhen this creature dies, you may exile it. When you do, put target creature card from your graveyard on top of your library.'));
 put(s,0,elf('Available target'),'graveyard');
 const burn=put(s,0,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 2 damage to any target.'},'hand');
 assert.notEqual(kind(worm),'manual');
 E.cast(s,0,burn.id,worm.id);both(s);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['decline']);
 assert.ok(x.graveyard.includes(worm));assert.equal(s.stack.length,0);assert.ok(!s.pending);
}

// Descent counts permanent cards put in the graveyard, and the resulting tokens cannot block.
{
 const s=table(),x=s.players[0];
 const tyrant=put(s,0,creature('The Mycotyrant','{1}{B}{G}','*','*',
  'Trample\nThe Mycotyrant’s power and toughness are each equal to the number of creatures you control that are Fungi and/or Saprolings.\nAt the beginning of your end step, create X 1/1 black Fungus creature tokens with "This token can\'t block," where X is the number of times you descended this turn.',
  'Legendary Creature — Elder Fungus'));
 const mill={name:'Mill',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You mill three cards.'};
 const spell=put(s,0,mill,'hand');
 for(const card of [mountain,mill,forest])x.library.unshift({...card,id:'t'+(++serial),owner:0});
 assert.notEqual(kind(tyrant),'manual');
 E.cast(s,0,spell.id);both(s);
 assert.equal(E.pw(tyrant),1);
 s.phase='main2';both(s);
 assert.equal(s.phase,'end');both(s);
 const fungi=x.field.filter(card=>card.token);
 assert.equal(fungi.length,2);assert.ok(fungi.every(token=>E.has(token,'cant-block')));
 assert.equal(E.pw(tyrant),3);
}

// Molten Collapse checks descent as it is cast and binds separate targets to the chosen modes.
{
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,swamp,1);lands(s,0,mountain,1);
 const spell=put(s,0,{name:'Molten Collapse',type_line:'Sorcery',mana_cost:'{B}{R}',
  oracle_text:'Choose one. If you descended this turn, you may choose both instead.\n• Destroy target creature or planeswalker.\n• Destroy target noncreature, nonland permanent with mana value 1 or less.'},'hand');
 const victim=put(s,1,elf()),artifact=put(s,1,{name:'Stone',type_line:'Artifact',mana_cost:'{1}',cmc:1});
 const mill=put(s,0,{name:'Mill',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You mill one card.'},'hand');
 x.library.unshift({...forest,id:'descent-land',owner:0});
 assert.equal(kind(spell),'spell');assert.equal(E.modeLimit(s,0,spell),1);
 assert.throws(()=>E.cast(s,0,spell.id,[victim.id,artifact.id],null,{mode:[0,1]}),/Choose a mode/);
 E.cast(s,0,mill.id);both(s);
 assert.equal(E.modeLimit(s,0,spell),2);
 E.cast(s,0,spell.id,[victim.id,artifact.id],null,{mode:[0,1]});both(s);
 assert.ok(y.graveyard.includes(victim));assert.ok(y.graveyard.includes(artifact));
}

// Wail counts permanent cards and retains all selected modes even if its graveyard shrinks.
{
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,island,1);lands(s,0,swamp,1);
 const spell=put(s,0,{name:'Wail of the Forgotten',type_line:'Sorcery',mana_cost:'{U}{B}',keywords:['Descend'],
  oracle_text:"Descend 8 — Choose one. If there are eight or more permanent cards in your graveyard as you cast this spell, choose one or more instead.\n• Return target nonland permanent to its owner's hand.\n• Target opponent discards a card.\n• Look at the top three cards of your library. Put one of them into your hand and the rest into your graveyard."},'hand');
 const victim=put(s,1,elf('Bounce target')),discard=put(s,1,elf('Discard choice'),'hand');
 const top=x.library.slice(0,3);
 for(let i=0;i<7;i++)put(s,0,forest,'graveyard');
 put(s,0,{name:'Instant',type_line:'Instant'},'graveyard');
 assert.equal(kind(spell),'spell');assert.equal(E.modeLimit(s,0,spell),1);
 put(s,0,forest,'graveyard');
 assert.equal(E.modeLimit(s,0,spell),3);
 E.cast(s,0,spell.id,[victim.id,'player1'],null,{mode:[0,1,2]});
 x.exile.push(...x.graveyard.splice(0));
 both(s);
 assert.equal(y.hand.length,1);assert.ok(y.graveyard.includes(discard)||y.graveyard.includes(victim));
 E.lookDone(s,0,[top[0].id]);
 assert.ok(x.hand.includes(top[0]));assert.ok(top.slice(1).every(card=>x.graveyard.includes(card)));
}

// Delirium counts distinct card types and the three effects resolve in their printed order.
{
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,swamp,2);
 const spell=put(s,0,{name:"Let's Play a Game",type_line:'Sorcery',mana_cost:'{3}{B}',keywords:['Delirium'],
  oracle_text:'Delirium — Choose one. If there are four or more card types among cards in your graveyard, choose one or more instead.\n• Creatures your opponents control get -1/-1 until end of turn.\n• Each opponent discards two cards.\n• Each opponent loses 3 life and you gain 3 life.'},'hand');
 const victim=put(s,1,elf('Opposing creature',2,2));put(s,1,elf('Discard choice'),'hand');
 put(s,0,{...elf(),type_line:'Artifact Creature — Construct'},'graveyard');put(s,0,forest,'graveyard');
 assert.equal(kind(spell),'spell');assert.equal(E.modeLimit(s,0,spell),1);
 put(s,0,{name:'Instant',type_line:'Instant'},'graveyard');lands(s,0,swamp,2);
 assert.equal(E.modeLimit(s,0,spell),3);
 E.cast(s,0,spell.id,null,null,{mode:[0,1,2]});both(s);
 assert.equal(E.tg(victim),1);assert.equal(y.hand.length,0);assert.equal(y.life,17);assert.equal(x.life,23);
}

// Players choose in turn order before any discards or sacrifices happen.
{
 const deck=Array.from({length:99},()=>({...forest,color_identity:['G']}));
 const decks=Array.from({length:4},(_,seat)=>[...deck,{...creature('Commander '+seat,'{G}',2,2,'','Legendary Creature — Elf'),
  color_identity:['G'],deckSection:'commander'}]);
 const s=E.create(decks,{mode:'manual',format:'commander',random:()=>.4});
 for(const x of s.players){x.field=[];x.hand=[];}
 s.phase='main1';s.active=s.priority=0;
 const zoyowa=put(s,0,creature('Zoyowa Lava-Tongue','{B}{R}',2,2,
  "Deathtouch\nAt the beginning of your end step, if you descended this turn, each opponent may discard a card or sacrifice a permanent of their choice. Zoyowa deals 3 damage to each opponent who didn't.",
  'Legendary Creature — Goblin Warlock'));
 const discard=put(s,1,elf('Discard choice'),'hand'),sacrifice=put(s,2,forest);
 const keep=put(s,3,elf('Keep this'),'hand');
 const mill=put(s,0,{name:'Mill',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You mill one card.'},'hand');
 const pass=()=>{for(let i=0;i<4;i++)E.pass(s,s.priority);};
 assert.equal(kind(zoyowa),'creature');
 E.cast(s,0,mill.id);pass();s.phase='main2';pass();pass();
 assert.equal(s.pending?.controller,1);E.lookDone(s,1,[discard.id]);
 assert.ok(s.players[1].hand.includes(discard));
 assert.equal(s.pending?.controller,2);E.lookDone(s,2,[sacrifice.id]);
 assert.ok(s.players[2].field.includes(sacrifice));
 assert.equal(s.pending?.controller,3);const before=s.players[3].life;E.lookDone(s,3,['decline']);
 assert.ok(s.players[1].graveyard.includes(discard));assert.ok(s.players[2].graveyard.includes(sacrifice));
 assert.ok(s.players[3].hand.includes(keep));assert.equal(s.players[3].life,before-3);
}

// The targeted version gives the target the choice and cannot take a land as payment.
{
 const s=table();s.mode='manual';
 const y=s.players[1],life=y.life;
 const source=put(s,0,creature('Thornplate Intimidator','{0}',4,3,
  "Offspring {3}\nWhen this creature enters, target opponent loses 3 life unless they sacrifice a nonland permanent of their choice or discard a card."),'hand');
 const land=put(s,1,swamp),hand=put(s,1,elf('Discard choice'),'hand');
 assert.equal(kind(source),'creature');
 E.cast(s,0,source.id);both(s);
 assert.equal(s.stack.at(-1)?.target,'player1');both(s);
 assert.equal(s.pending?.controller,1);assert.deepEqual(s.pending.ids,[hand.id,'decline']);
 E.lookDone(s,1,['decline']);
 assert.ok(y.field.includes(land));assert.ok(y.hand.includes(hand));assert.equal(y.life,life-3);
}

// When the source leaves before its trigger resolves, damage uses its last power and lifelink.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const life=x.life,opponentLife=y.life;
 const source=put(s,0,creature('Osseous Sticktwister','{1}{B}',2,2,
  "Lifelink\nDelirium — At the beginning of your end step, if there are four or more card types among cards in your graveyard, each opponent may sacrifice a nonland permanent of their choice or discard a card. Then this creature deals damage equal to its power to each opponent who didn't sacrifice a permanent or discard a card this way."),
  'field',{counters:{'+1/+1':2}});
 for(const type_line of ['Artifact Creature','Instant','Land'])put(s,0,{name:type_line,type_line},'graveyard');
 const burn=put(s,1,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 5 damage to any target.'},'hand');
 assert.equal(kind(source),'creature');
 s.phase='main2';both(s);E.pass(s,0);
 E.cast(s,1,burn.id,source.id);both(s);both(s);
 assert.ok(x.graveyard.includes(source));assert.equal(y.life,opponentLife-4);assert.equal(x.life,life+4);
}

// Either additional-cost choice puts a permanent in the graveyard for the creature's stats.
for(const sacrifice of [false,true]){
 const s=table(),x=s.players[0];lands(s,0,swamp,2);
 const body=put(s,0,{...creature('Souls of the Lost','{1}{B}','*','*+1',
  "As an additional cost to cast this spell, discard a card or sacrifice a permanent.\nFathomless descent — Souls of the Lost's power is equal to the number of permanent cards in your graveyard and its toughness is equal to that number plus 1."),
  keywords:['Fathomless descent']},'hand');
 const cost=put(s,0,elf('Payment'),sacrifice?'field':'hand');
 assert.equal(kind(body),'creature');
 E.cast(s,0,body.id,null,null,{extra:cost.id});both(s);
 assert.ok(x.graveyard.includes(cost));assert.ok(x.field.includes(body));assert.equal(E.pw(body),1);assert.equal(E.tg(body),2);
}

// Both Epic Fight modes may share a target. The first mode's boost applies before the fight.
{
 const s=table(),x=s.players[0],y=s.players[1];lands(s,0,mountain,6);
 const fighter=put(s,0,elf('Fighter')),enemy=put(s,1,elf('Enemy',3,3));
 const spell=put(s,0,{name:'Epic Fight',type_line:'Sorcery',mana_cost:'{4}{R}',keywords:['Double','Fight'],
  oracle_text:"Choose one or both —\n• Double target creature's power and toughness until end of turn.\n• Target creature you control fights target creature an opponent controls."},'hand');
 assert.equal(kind(spell),'spell');
 assert.equal(E.modesOk(E.support(spell),[0,1]),true);
 assert.ok(E.targets(s,0,spell,[0,1],false,[fighter.id]).includes(fighter.id));
 E.cast(s,0,spell.id,[fighter.id,fighter.id,enemy.id],null,{mode:[0,1]});both(s);
 assert.ok(x.field.includes(fighter));assert.equal(E.pw(fighter),4);assert.equal(E.tg(fighter),4);
 assert.equal(fighter.damage,3);assert.ok(y.graveyard.includes(enemy));
}

// Dragonclaw Strike can omit its fight target and still double the friendly creature.
{
 const s=table(),fighter=put(s,0,elf('Fighter',3,2));
 const spell=put(s,0,{name:'Dragonclaw Strike',type_line:'Sorcery',mana_cost:'{0}',keywords:['Double','Fight'],
  oracle_text:'Double the power and toughness of target creature you control until end of turn. Then it fights up to one target creature an opponent controls.'},'hand');
 assert.equal(kind(spell),'spell');
 E.cast(s,0,spell.id,[fighter.id,null]);both(s);
 assert.equal(E.pw(fighter),6);assert.equal(E.tg(fighter),4);
}

// Triple uses the current signed power and toughness, including counters and prior effects.
{
 const s=table();lands(s,0,forest,10);
 const target=put(s,0,elf('Fighter',1,4),'field',{boost:-3,tboost:3,counters:{'+1/+1':1}});
 const spell=put(s,0,{name:"Tifa's Limit Break",type_line:'Instant',mana_cost:'{G}',
  keywords:['Triple','Final Heaven','Meteor Strikes','Somersault','Tiered','Double'],
  oracle_text:"Tiered\n• Somersault — {0} — Target creature gets +2/+2 until end of turn.\n• Meteor Strikes — {2} — Double target creature's power and toughness until end of turn.\n• Final Heaven — {6}{G} — Triple target creature's power and toughness until end of turn."},'hand');
 assert.equal(kind(spell),'spell');assert.equal(E.pw(target),-1);assert.equal(E.tg(target),5);
 E.cast(s,0,spell.id,target.id,null,{mode:2});both(s);
 assert.equal(E.pw(target),-3);assert.equal(E.tg(target),15);
}

// The Faerie bonus is remembered even if a response removes the Faerie before resolution.
{
 const s=table(),target=put(s,1,elf('Target',4,4)),faerie=put(s,0,creature('Faerie','{B}',1,1,'','Creature — Faerie'));
 lands(s,0,swamp,2);
 const spell=put(s,0,{name:'Faerie Fencing',type_line:'Instant',mana_cost:'{X}{B}',
  oracle_text:'Target creature gets -X/-X until end of turn. That creature gets an additional -3/-3 until end of turn if you controlled a Faerie as you cast this spell.'},'hand');
 const burn=put(s,1,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 2 damage to any target.'},'hand');
 assert.equal(kind(spell),'spell');
 E.cast(s,0,spell.id,target.id,null,{x:1});E.pass(s,0);E.cast(s,1,burn.id,faerie.id);both(s);both(s);
 assert.ok(s.players[0].graveyard.includes(faerie));assert.ok(s.players[1].graveyard.includes(target));
}

// The second pump effect uses the first spell target and checks delirium during resolution.
{
 const s=table(),x=s.players[0],target=put(s,0,elf());
 const spell=put(s,0,{name:'Violent Urge',type_line:'Instant',mana_cost:'{0}',keywords:['Delirium'],
  oracle_text:'Target creature gets +1/+0 and gains first strike until end of turn.\nDelirium — If there are four or more card types among cards in your graveyard, that creature gains double strike until end of turn.'},'hand');
 for(const type_line of ['Artifact Creature','Land','Sorcery'])put(s,0,{name:type_line,type_line},'graveyard');
 assert.equal(kind(spell),'spell');
 E.cast(s,0,spell.id,target.id);both(s);
 assert.equal(E.pw(target),3);assert.ok(E.has(target,'first strike'));assert.ok(E.has(target,'double strike'));
}

// Activating exhaust triggers both the battlefield token maker and the graveyard return.
{
 const s=table(),x=s.players[0];lands(s,0,forest,6);
 const buggy=put(s,0,creature('Rocketeer Boostbuggy','{R}{G}',2,3,
  'Whenever this Vehicle attacks, create a Treasure token.\nExhaust — {3}: This Vehicle becomes an artifact creature. Put a +1/+1 counter on it.\nCrew 1','Artifact — Vehicle'));
 const rangers=put(s,0,creature("Rangers' Aetherhive",'{3}{G}',3,3,
  'Vigilance\nWhenever you activate an exhaust ability, create a 1/1 colorless Thopter artifact creature token with flying.\nCrew 1','Artifact — Vehicle'));
 const expert=put(s,0,creature('Afterburner Expert','{2}{G}',4,2,
  'Exhaust — {2}{G}{G}: Put two +1/+1 counters on this creature.\nWhenever you activate an exhaust ability, return this card from your graveyard to the battlefield.'),'graveyard');
 assert.equal(kind(buggy),'permanent');assert.equal(kind(rangers),'permanent');assert.equal(kind(expert),'creature');
 assert.equal(E.isCreature(buggy),false);
 E.activate(s,0,buggy.id,0);
 assert.equal(s.stack.length,3);assert.equal(E.isCreature(buggy),false);
 while(s.stack.length)both(s);
 assert.ok(x.field.includes(expert));assert.ok(x.field.some(c=>c.token&&c.name==='Thopter token'));
 assert.equal(E.isCreature(buggy),true);assert.equal(E.pw(buggy),3);assert.equal(E.canActivate(s,0,buggy,0),false);
 s.phase='end';both(s);assert.equal(E.isCreature(buggy),true);
}

// The Mechcycle cannot tap an already tapped Vehicle and counts each other Mount or Vehicle once.
{
 const s=table(),mech=put(s,0,creature('Spire Mechcycle','{4}{R}',5,4,
  'Haste\nExhaust — Tap another untapped Mount or Vehicle you control: This Vehicle becomes an artifact creature. Put a +1/+1 counter on it for each Mount and/or Vehicle you control other than this Vehicle.\nCrew 2','Artifact — Vehicle'));
 const mount=put(s,0,creature('Mount fixture','{0}',2,2,'','Creature — Mount'));
 const tapped=put(s,0,creature('Other vehicle','{0}',3,3,'Crew 1','Artifact — Vehicle'),'field',{tapped:true});
 assert.equal(kind(mech),'permanent');
 E.activate(s,0,mech.id,0);
 assert.deepEqual(s.pending?.ids,[mount.id]);assert.throws(()=>E.lookDone(s,0,[tapped.id]));
 E.lookDone(s,0,[mount.id]);both(s);
 assert.ok(mount.tapped);assert.equal(mech.counters?.['+1/+1'],2);
}

// A temporary animation wears off at cleanup and leaves its counters in place.
{
 const s=table(),car=put(s,0,creature('Voyager Glidecar','{W}',1,2,
  'When this Vehicle enters, scry 1.\nTap three other untapped creatures you control: Until end of turn, this Vehicle becomes an artifact creature and gains flying. Put a +1/+1 counter on it.\nCrew 1','Artifact — Vehicle'));
 const helpers=[put(s,0,elf('First')),put(s,0,elf('Second')),put(s,0,elf('Third'))];
 assert.equal(kind(car),'permanent');E.activate(s,0,car.id,0,null,null,helpers.map(c=>c.id));both(s);
 assert.equal(E.isCreature(car),true);assert.ok(E.has(car,'flying'));assert.equal(E.pw(car),2);
 s.phase='end';both(s);
 assert.equal(E.isCreature(car),false);assert.equal(E.has(car,'flying'),false);assert.equal(car.counters?.['+1/+1'],1);
}

// Conditional artifact creatures follow their own counters and the active player's turn.
{
 const s=table();lands(s,0,forest,3);
 const balloon=put(s,0,creature('War Balloon','{3}',3,3,
  "Flying\n{1}: Put a fire counter on this Vehicle.\nAs long as this Vehicle has three or more fire counters on it, it's an artifact creature.\nCrew 3",'Artifact — Vehicle'));
 const mangler=put(s,0,creature('Midnight Mangler','{2}',3,2,
  'During turns other than yours, this Vehicle is an artifact creature.\nCrew 2','Artifact — Vehicle'));
 assert.equal(kind(balloon),'permanent');assert.equal(kind(mangler),'permanent');
 for(let i=0;i<3;i++){assert.equal(E.isCreature(balloon),false);E.activate(s,0,balloon.id,0);both(s);}
 assert.equal(E.isCreature(balloon),true);--balloon.counters.fire;assert.equal(E.isCreature(balloon),false);
 assert.equal(E.isCreature(mangler),false);s.phase='end';both(s);
 assert.equal(E.isCreature(mangler),true);s.phase='end';both(s);
 assert.equal(E.isCreature(mangler),false);
}

// Tune Up returns a Vehicle, then animates it as a separate action.
{
 const s=table(),x=s.players[0];
 const car=put(s,0,creature('Repaired vehicle','{3}',3,3,'Crew 2','Artifact — Vehicle'),'graveyard');
 const tune=put(s,0,{name:'Tune Up',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:"Return target artifact card from your graveyard to the battlefield. If it's a Vehicle, it becomes an artifact creature."},'hand');
 assert.equal(kind(tune),'spell');E.cast(s,0,tune.id,car.id);both(s);
 assert.ok(x.field.includes(car));assert.equal(E.isCreature(car),true);
 assert.ok(!x.creatureArrivals?.ids.includes(car.id));assert.ok(car.sick);
}

// The one-color exhaust mana ability spends its activation cost and produces a single chosen color.
{
 const s=table(),x=s.players[0];lands(s,0,forest,2);
 const loot=put(s,0,creature('Loot, the Pathfinder','{G}{U}{R}',2,4,
  'Double strike, vigilance, haste\nExhaust — {G}, {T}: Add three mana of any one color.\nExhaust — {U}, {T}: Draw three cards.\nExhaust — {R}, {T}: Loot deals 3 damage to any target.',
  'Legendary Creature — Beast Noble'));
 assert.equal(kind(loot),'creature');E.activate(s,0,loot.id,0);
 assert.equal(s.stack.length,0);assert.equal(s.pending?.mode,'effectChoice');
 E.lookDone(s,0,['U']);
 assert.deepEqual(x.pool.map(mana=>mana.cols),[['U'],['U'],['U']]);assert.ok(loot.tapped);
 loot.tapped=false;assert.equal(E.canActivate(s,0,loot,0),false);
}

// Biogenic Upgrade locks the distribution before payment and preserves it when a target leaves.
{
 const s=table(),x=s.players[0];
 lands(s,0,forest,6);
 const first=put(s,0,elf('First'),'field',{counters:{'+1/+1':1}}),second=put(s,0,elf('Second'));
 const spell=put(s,0,{name:'Biogenic Upgrade',type_line:'Sorcery',mana_cost:'{4}{G}{G}',keywords:['Double'],
  oracle_text:'Distribute three +1/+1 counters among one, two, or three target creatures, then double the number of +1/+1 counters on each of those creatures.'},'hand');
 const burn=put(s,1,{name:'Burn',type_line:'Instant',mana_cost:'{0}',oracle_text:'Burn deals 4 damage to any target.'},'hand');
 assert.equal(kind(spell),'spell');
 assert.throws(()=>E.cast(s,0,spell.id,[first.id,second.id,null],null,{counterAllocation:[3,0]}),/legal distribution/);
 E.cast(s,0,spell.id,[first.id,second.id,null]);
 assert.deepEqual(s.pending?.choices.map(c=>c.label),['2 on First, 1 on Second','1 on First, 2 on Second']);
 assert.ok(x.hand.includes(spell));assert.ok(x.field.filter(E.isLand).every(land=>!land.tapped));
 E.lookDone(s,0,['1']);
 assert.deepEqual(s.stack.at(-1)?.counterAmounts,[1,2,0]);
 E.pass(s,0);E.cast(s,1,burn.id,second.id);both(s);both(s);
 assert.ok(x.graveyard.includes(second));assert.equal(first.counters['+1/+1'],4);
}

// Flytrap triggers at four distinct types and checks for six after distributing the counters.
for(const six of [false,true]){
 const s=table(),a=put(s,0,elf('First')),b=put(s,0,elf('Second'));
 const flytrap=put(s,0,{...creature('Omnivorous Flytrap','{0}',2,4,
  'Delirium — Whenever this creature enters or attacks, if there are four or more card types among cards in your graveyard, distribute two +1/+1 counters among one or two target creatures. Then if there are six or more card types among cards in your graveyard, double the number of +1/+1 counters on those creatures.'),
  keywords:['Delirium','Double']},'hand');
 for(const type_line of ['Artifact Creature','Land','Sorcery'])put(s,0,{name:type_line,type_line},'graveyard');
 assert.equal(kind(flytrap),'creature');E.cast(s,0,flytrap.id);both(s);
 E.targetDone(s,0,a.id);E.targetDone(s,0,b.id);
 if(six)for(const type_line of ['Enchantment','Instant'])put(s,0,{name:type_line,type_line},'graveyard');
 both(s);assert.equal(a.counters['+1/+1'],six?2:1);assert.equal(b.counters['+1/+1'],six?2:1);
}

// Doubling each kind of counter applies to artifacts and leaves zero quantities alone.
{
 const s=table();lands(s,0,forest,1);lands(s,0,island,1);
 const zimone=put(s,0,creature('Zimone, Paradox Sculptor','{2}{G}{U}',1,4,
  'At the beginning of combat on your turn, put a +1/+1 counter on each of up to two target creatures you control.\n{G}{U}, {T}: Double the number of each kind of counter on up to two target creatures and/or artifacts you control.',
  'Legendary Creature — Human Wizard'));
 const a=put(s,0,{name:'Battery',type_line:'Artifact',mana_cost:'{1}'},'field',{counters:{charge:2,stun:1}});
 const b=put(s,0,elf('Target'),'field',{counters:{'+1/+1':1,shield:1}});
 assert.equal(kind(zimone),'creature');
 E.activate(s,0,zimone.id,0,[a.id,b.id]);both(s);
 assert.deepEqual(a.counters,{charge:4,stun:2});assert.deepEqual(b.counters,{'+1/+1':2,shield:2});
}

// Byrke creates one untargeted doubling trigger for each qualifying attacker.
{
 const s=table(),byrke=put(s,0,creature('Byrke, Long Ear of the Law','{4}{G}{W}',4,4,
  'Vigilance\nWhen Byrke enters, put a +1/+1 counter on each of up to two target creatures.\nWhenever a creature you control with a +1/+1 counter on it attacks, double the number of +1/+1 counters on it.',
  'Legendary Creature — Rabbit Soldier'));
 const a=put(s,0,elf('Augmented'),'field',{counters:{'+1/+1':2}}),b=put(s,0,elf('Unaided'));
 assert.equal(kind(byrke),'creature');toCombat(s);E.attack(s,0,[a.id,b.id]);
 assert.equal(s.stack.length,1);assert.ok(!s.pending);both(s);
 assert.equal(a.counters['+1/+1'],4);assert.ok(!b.counters?.['+1/+1']);
}

// A linked recovery can choose a newly milled permanent, but cannot take an older graveyard card.
{
 const s=table(),x=s.players[0];
 const older=put(s,0,elf('Earlier'),'graveyard');
 const milled=put(s,0,elf('Milled'),'library');
 x.library.unshift(x.library.pop());
 const spell=put(s,0,{name:'Midnight Tilling',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Mill four cards, then you may return a permanent card from among them to your hand.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending?.mode,'recoverMilled');assert.ok(s.pending.ids.includes(milled.id));assert.ok(!s.pending.ids.includes(older.id));
 assert.throws(()=>E.lookDone(s,0,[older.id]));E.lookDone(s,0,[milled.id]);
 assert.ok(x.hand.includes(milled));assert.ok(x.graveyard.includes(older));
}

// Skipping the optional mill still lets Another Chance return cards already in the graveyard.
{
 const s=table(),x=s.players[0],c=put(s,0,elf('Earlier'),'graveyard'),size=x.library.length;
 const spell=put(s,0,{name:'Another Chance',type_line:'Instant',mana_cost:'{0}',
  oracle_text:'You may mill two cards. Then return up to two creature cards from your graveyard to your hand.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id);both(s);E.lookDone(s,0,['decline']);
 assert.equal(x.library.length,size);assert.deepEqual(s.pending?.ids,[c.id]);
 E.lookDone(s,0,[c.id]);assert.ok(x.hand.includes(c));
}

// A required land recovery creates a Treasure only when the mill leaves no eligible land.
for(const landMilled of [true,false]){
 const s=table(),x=s.players[0];
 const source=put(s,0,creature('Patient Naturalist','{0}',2,3,
  "When this creature enters, mill three cards. Put a land card from among the milled cards into your hand. If you can't, create a Treasure token."),'hand');
 const older=put(s,0,forest,'graveyard'),newLand=landMilled?put(s,0,mountain,'library'):null;
 if(newLand)x.library.unshift(x.library.pop());
 x.library.splice(newLand?1:0,newLand?2:3,...Array.from({length:newLand?2:3},(_,i)=>({name:'Instant '+i,id:'milled-i'+i,owner:0,type_line:'Instant'})));
 assert.equal(kind(source),'creature');E.cast(s,0,source.id);both(s);both(s);
 assert.ok(x.graveyard.includes(older));assert.equal(x.field.some(card=>card.token&&/Treasure/.test(card.name)),!landMilled);
 if(newLand)assert.ok(x.hand.includes(newLand));
}

// A top-of-library destination moves the selected card out of the graveyard without drawing it.
{
 const s=table(),x=s.players[0];
 const source=put(s,0,creature('Lluwen, Imperfect Naturalist','{0}',1,3,
  'When Lluwen enters, mill four cards, then you may put a creature or land card from among the milled cards on top of your library.',
  'Legendary Creature — Elf Druid'),'hand');
 const c=put(s,0,elf('Milled creature'),'library');x.library.unshift(x.library.pop());
 assert.equal(kind(source),'creature');E.cast(s,0,source.id);both(s);
 assert.equal(s.pending?.destination,'top');E.lookDone(s,0,[c.id]);
 assert.equal(x.library[0],c);assert.ok(!x.hand.includes(c));
}

// Rounding up an odd library mills the larger half.
{
 const s=table(),y=s.players[1];y.library=y.library.slice(0,5);
 const spell=put(s,0,{name:"Kitsune's Technique",type_line:'Instant',mana_cost:'{0}',
  oracle_text:'Target opponent mills half their library, rounded up.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,'player1');both(s);
 assert.equal(y.graveyard.length,3);assert.equal(y.library.length,2);
}

// Say Its Name pays with exactly three namesakes, then searches only the selected zones.
{
 const s=table(),x=s.players[0];
 const card={name:'Say Its Name',type_line:'Sorcery',mana_cost:'{1}{G}',
  oracle_text:"Mill three cards. Then you may return a creature or land card from your graveyard to your hand.\nExile this card and two other cards named Say Its Name from your graveyard: Search your graveyard, hand, and/or library for a card named Altanak, the Thrice-Called and put it onto the battlefield. If you search your library this way, shuffle. Activate only as a sorcery."};
 const [source,a,b]=Array.from({length:3},()=>put(s,0,card,'graveyard'));
 const unrelated=put(s,0,elf(),'graveyard');
 const target=put(s,0,creature('Altanak, the Thrice-Called','{5}{G}{G}',9,9),'hand'),library=x.library.slice();
 assert.equal(kind(source),'spell');assert.ok(E.canActivate(s,0,source,0));
 assert.throws(()=>E.activate(s,0,source.id,0,null,null,[a.id,unrelated.id]));
 E.activate(s,0,source.id,0,null,null,[a.id,b.id]);both(s);
 assert.ok([source,a,b].every(c=>x.exile.includes(c)));
 E.lookDone(s,0,['hand']);assert.deepEqual(s.pending?.ids,[target.id]);E.lookDone(s,0,[target.id]);
 assert.ok(x.field.includes(target));assert.deepEqual(x.library,library);
}

// Seasoned Cryomancer creates a reflexive trigger with one stun target per discarded nonland card.
{
 const s=table(),x=s.players[0];
 const cryomancer=put(s,0,creature('Seasoned Cryomancer','{0}',2,2,
  'When this creature enters, draw two cards, then discard two cards. When you discard one or more nonland cards this way, tap up to that many target creatures and put a stun counter on each of them.\n{3}{U}{U}, Exile this card from your graveyard: Draw two cards.'),'hand');
 const nonland=put(s,0,elf('Discarded creature'),'hand'),land=put(s,0,forest,'hand');
 const victim=put(s,1,elf('Stun target')),other=put(s,1,elf('Unchosen'));
 assert.equal(kind(cryomancer),'creature');E.cast(s,0,cryomancer.id);both(s);
 if(!s.pending)both(s);
 assert.equal(s.pending?.mode,'discard');assert.ok(s.pending.ids.includes(nonland.id));
 E.lookDone(s,0,[nonland.id,land.id]);
 assert.equal(s.pending?.kind,'target');assert.equal(s.pending.kindList?.length??s.pending.ability.abilityProfile.target.length,1);
 E.targetDone(s,0,victim.id);both(s);
 assert.ok(x.graveyard.includes(nonland));assert.ok(victim.tapped);assert.equal(victim.counters.stun,1);assert.ok(!other.tapped);
}

// An attack with several Faeries still loots once and chooses its target after discarding.
{
 const s=table(),x=s.players[0];
 const talion=put(s,0,creature("Talion's Messenger",'{2}{U}',1,3,
  "Flying\nWhenever you attack with one or more Faeries, draw a card, then discard a card. When you discard a card this way, put a +1/+1 counter on target Faerie you control.",'Creature — Faerie Noble'));
 const faerie=put(s,0,creature('Winged creature','{0}',2,2,'','Creature — Faerie'));
 const other=put(s,0,elf('Non-Faerie'));
 const discard=put(s,0,elf('Discard choice'),'hand');
 assert.equal(kind(talion),'creature');toCombat(s);E.attack(s,0,[talion.id,faerie.id]);
 assert.equal(s.stack.length,1);assert.ok(!s.pending);both(s);
 E.lookDone(s,0,[discard.id]);
 assert.deepEqual(s.pending?.ids,[talion.id,faerie.id]);
 E.targetDone(s,0,faerie.id);both(s);
 assert.ok(x.graveyard.includes(discard));assert.equal(faerie.counters['+1/+1'],1);assert.ok(!other.counters?.['+1/+1']);
}

// Hostile Investigator triggers for either player but only once in the same turn.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const source=put(s,0,creature('Hostile Investigator','{3}{B}',4,3,
  'When this creature enters, target opponent discards a card.\nWhenever one or more players discard one or more cards, investigate. This ability triggers only once each turn.'));
 put(s,1,elf('One'),'hand');put(s,1,elf('Two'),'hand');
 const spell={name:'Force discard',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target opponent discards a card.'};
 assert.equal(kind(source),'creature');
 for(let i=0;i<2;i++){
  const card=put(s,0,spell,'hand');E.cast(s,0,card.id,'player1');both(s);
  while(s.stack.length)both(s);
 }
 assert.equal(y.graveyard.length,2);assert.equal(x.field.filter(c=>c.token&&/Clue/.test(c.name)).length,1);
}

// Attacking different players alone can trigger independently in a four-seat game.
{
 const deck=Array.from({length:99},()=>({...forest,color_identity:['G']}));
 const decks=Array.from({length:4},(_,seat)=>[...deck,{...creature('Commander '+seat,'{G}',2,2,'','Legendary Creature — Elf'),
  color_identity:['G'],deckSection:'commander'}]);
 const s=E.create(decks,{mode:'manual',format:'commander',random:()=>.4});
 for(const x of s.players){x.field=[];x.hand=[];}
 s.phase='attack';s.active=s.priority=0;
 const jiang=put(s,0,creature('Jiang Yanggu, Alone','{4}{R}',4,4,
  "Menace\nWhenever a creature you control attacks a player alone, discard a card, then draw a card. Then put a +1/+1 counter on that creature for each card you've discarded this turn.",
  'Legendary Creature — Human Berserker'));
 const a=put(s,0,elf('Solo attacker')),b=put(s,0,elf('Group one')),c=put(s,0,elf('Group two'));
 const d=put(s,0,elf('Other solo attacker'));
 put(s,0,forest,'hand');
 assert.equal(kind(jiang),'creature');
 E.attack(s,0,[a.id,b.id,c.id,d.id],{[a.id]:'player1',[b.id]:'player2',[c.id]:'player2',[d.id]:'player3'});
 assert.equal(s.stack.length,2);
 for(let i=0;i<8;i++)E.pass(s,s.priority);
 assert.deepEqual([a.counters?.['+1/+1'],d.counters?.['+1/+1']].sort(),[1,2]);
 assert.ok(!b.counters?.['+1/+1']);assert.ok(!c.counters?.['+1/+1']);
}

// Moment of Glory's flashback adds one counter to each other creature without duplicating the main target.
{
 const s=table(),x=s.players[0];lands(s,0,plains,6);
 const first=put(s,0,elf('Target')),second=put(s,0,elf('Other')),enemy=put(s,1,elf());
 const spell=put(s,0,{name:'Moment of Glory',type_line:'Instant',mana_cost:'{W}',keywords:['Flashback'],
  oracle_text:'Put a +1/+1 counter on target creature you control. If this spell was cast from a graveyard, also put a +1/+1 counter on each other creature you control.\nFlashback {4}{W}'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,first.id);both(s);
 assert.equal(first.counters['+1/+1'],1);assert.ok(!second.counters?.['+1/+1']);
 E.cast(s,0,spell.id,first.id,null,{grave:'flashback'});both(s);
 assert.equal(first.counters['+1/+1'],2);assert.equal(second.counters['+1/+1'],1);
 assert.ok(!enemy.counters?.['+1/+1']);assert.ok(x.exile.includes(spell));
}

// A cast-origin token reward applies only to the newly made tokens.
{
 const s=table(),x=s.players[0];lands(s,0,island,5);
 const existing=put(s,0,creature('Earlier Otter','{0}',1,1,'','Creature — Otter'));
 const spell=put(s,0,{name:'Otterball Antics',type_line:'Sorcery',mana_cost:'{1}{U}',keywords:['Flashback'],
  oracle_text:'Create a 1/1 blue and red Otter creature token with prowess. If this spell was cast from anywhere other than your hand, put a +1/+1 counter on that creature.\nFlashback {3}{U}'},'graveyard');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,null,null,{grave:'flashback'});both(s);
 const token=x.field.find(c=>c.token);
 assert.ok(token);assert.equal(token.counters['+1/+1'],1);assert.ok(!existing.counters?.['+1/+1']);
}

// Flashback can require a discard without changing the cost or the draw from hand.
{
 const s=table(),x=s.players[0];lands(s,0,island,4);
 const spell=put(s,0,{name:'Twinned Vision',type_line:'Instant',mana_cost:'{U}',keywords:['Flashback'],
  oracle_text:"Draw a card. If this spell wasn't cast from your hand, draw two cards instead.\nFlashback—{1}{U/R}{U/R}, Discard a card."},'graveyard');
 const payment=put(s,0,elf('Payment'),'hand');
 assert.equal(kind(spell),'spell');
 assert.deepEqual(E.extraChoices(s,0,spell,{grave:'flashback'}),[payment.id]);
 assert.throws(()=>E.cast(s,0,spell.id,null,null,{grave:'flashback'}),/Choose a card to discard/);
 E.cast(s,0,spell.id,null,null,{grave:'flashback',extra:payment.id});both(s);
 assert.equal(x.hand.length,2);assert.ok(x.graveyard.includes(payment));assert.ok(x.exile.includes(spell));
}

// A targeted card cast through Waverider is a new spell, then goes to exile.
{
 const s=table(),x=s.players[0];
 const wizard=put(s,0,creature('Daring Waverider','{0}',4,4,
  'When this creature enters, you may cast target instant or sorcery card with mana value 4 or less from your graveyard without paying its mana cost. If that spell would be put into your graveyard, exile it instead.'),'hand');
 const draw=put(s,0,{name:'Draw from grave',type_line:'Sorcery',mana_cost:'{3}{U}',cmc:4,
  oracle_text:'Draw a card.'},'graveyard');
 put(s,0,{name:'Too costly',type_line:'Sorcery',mana_cost:'{4}{U}',cmc:5,oracle_text:'Draw two cards.'},'graveyard');
 assert.equal(kind(wizard),'creature');E.cast(s,0,wizard.id);both(s);
 if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[draw.id]);E.targetDone(s,0,draw.id);}
 assert.equal(s.stack.at(-1)?.target,draw.id);both(s);
 assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,draw.id,null,null,{offer:true});
 both(s);assert.ok(x.exile.includes(draw));assert.equal(x.hand.length,1);
}

// Full Throttle inserts two combats immediately, including when cast in the postcombat main phase.
for(const phase of ['main1','main2']){
 const s=table(),x=s.players[0],attacked=put(s,0,elf('Attacked'),'field',{tapped:true,attackedTurn:s.turn}),other=put(s,0,elf('Other'),'field',{tapped:true});
 const spell=put(s,0,{name:'Full Throttle',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'After this main phase, there are two additional combat phases.\nAt the beginning of each combat this turn, untap all creatures that attacked this turn.'},'hand');
 s.phase=phase;
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id);both(s);both(s);
 for(let i=0;i<2;i++){
  assert.equal(s.phase,'begin-combat');assert.ok(attacked.tapped);
  assert.ok(s.stack.at(-1)?.ability);both(s);
  assert.ok(!attacked.tapped);assert.ok(other.tapped);
  attacked.tapped=true;both(s);E.attack(s,0,[]);both(s);
 }
 assert.equal(s.phase,phase==='main1'?'begin-combat':'end');
 assert.ok(x.field.includes(attacked));
}

// All-Out Assault inserts its own main phase after the additional combat and untaps once.
{
 const s=table(),a=put(s,0,elf('Attacker'));
 const spell=put(s,0,{name:'All-Out Assault',type_line:'Enchantment',mana_cost:'{0}',
  oracle_text:"Creatures you control get +1/+1 and have deathtouch.\nWhen this enchantment enters, if it's your main phase, there is an additional combat phase after this phase followed by an additional main phase. When you next attack this turn, untap each creature you control."},'hand');
 assert.equal(kind(spell),'permanent');E.cast(s,0,spell.id);both(s);both(s);both(s);both(s);
 assert.equal(s.phase,'attack');E.attack(s,0,[a.id]);assert.ok(a.tapped);
 both(s);assert.equal(a.tapped,false);
 s.phase='end-combat';both(s);assert.equal(s.phase,'main2');
 both(s);assert.equal(s.phase,'begin-combat');both(s);E.attack(s,0,[a.id]);
 assert.ok(a.tapped);assert.equal(s.stack.length,0);
}

// The first attack by a creature can happen in an additional combat after it sat out the first.
{
 const s=table(),fear=put(s,0,creature('Fear of Missing Out','{1}{R}',2,3,
  "When this creature enters, discard a card, then draw a card.\nDelirium — Whenever this creature attacks for the first time each turn, if there are four or more card types among cards in your graveyard, untap target creature. After this phase, there is an additional combat phase.",
  'Enchantment Creature — Nightmare'));
 for(const type_line of ['Artifact Creature','Land','Instant'])put(s,0,{name:type_line,type_line},'graveyard');
 assert.equal(kind(fear),'creature');s.combatNo={turn:s.turn,n:1};s.phase='begin-combat';both(s);
 E.attack(s,0,[fear.id]);
 if(s.pending?.kind==='target')E.targetDone(s,0,fear.id);
 assert.equal(s.stack.length,1);both(s);
 assert.equal(fear.tapped,false);
 s.phase='end-combat';both(s);both(s);E.attack(s,0,[fear.id]);
 assert.equal(s.stack.length,0);assert.ok(fear.tapped);
}

// Bumi's restriction applies to the inserted combat only.
{
 const s=table(),x=s.players[0],bumi=put(s,0,creature('Bumi, Unleashed','{2}{R}{G}',5,4,
  'Trample\nWhen Bumi enters, earthbend 4.\nWhenever Bumi deals combat damage to a player, untap all lands you control. After this phase, there is an additional combat phase. Only land creatures can attack during that combat phase.',
  'Legendary Creature — Human Noble'));
 const land=put(s,0,forest,'field',{tapped:true,animation:{p:2,q:2,kw:[],colors:[],persistent:true}});
 const other=put(s,0,elf('Nonland'));
 assert.equal(kind(bumi),'creature');toCombat(s);E.attack(s,0,[bumi.id]);both(s);E.block(s,1,{});both(s);
 assert.ok(x.field.includes(land));assert.equal(land.tapped,false);
 assert.equal(s.phase,'end-combat');both(s);both(s);
 assert.equal(E.canAttack(other,s.players[1],s),false);assert.equal(E.canAttack(land,s.players[1],s),true);
 assert.throws(()=>E.attack(s,0,[other.id]),/Invalid attacker/);
 E.attack(s,0,[]);both(s);assert.equal(s.phase,'main2');assert.equal(E.canAttack(other,s.players[1],s),true);
}

// The targeted spell's controller can pay Syncopate's X or let their spell be exiled.
for(const pay of [false,true]){
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,island,3);lands(s,1,forest,2);
 const draw=put(s,1,{name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 const counter=put(s,0,{name:'Syncopate',type_line:'Instant',mana_cost:'{X}{U}',
  oracle_text:"Counter target spell unless its controller pays {X}. If that spell is countered this way, exile it instead of putting it into its owner's graveyard."},'hand');
 assert.equal(kind(counter),'spell');
 s.mode='manual';s.active=s.priority=1;
 E.cast(s,1,draw.id);E.pass(s,1);E.cast(s,0,counter.id,draw.id,null,{x:2});both(s);
 assert.equal(s.pending?.controller,1);assert.equal(s.pending?.cost,'{2}');
 E.lookDone(s,1,pay?['pay']:[]);
 assert.equal(y.exile.includes(draw),!pay);assert.ok(!y.graveyard.includes(draw));
 if(pay){assert.ok(y.field.every(land=>land.tapped));both(s);assert.equal(y.hand.length,1);}
 assert.ok(x.graveyard.includes(counter));
}

// The reward for paying the tax goes to the counterspell's controller.
{
 const s=table(),x=s.players[0],y=s.players[1];
 lands(s,0,island,2);lands(s,1,forest,2);
 const draw=put(s,1,{name:'Study Notes',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 const counter=put(s,0,{name:'Divert Disaster',type_line:'Instant',mana_cost:'{1}{U}',
  oracle_text:'Counter target spell unless its controller pays {2}. If they do, you create a Lander token.'},'hand');
 assert.equal(kind(counter),'spell');
 s.mode='manual';s.active=s.priority=1;
 E.cast(s,1,draw.id);E.pass(s,1);E.cast(s,0,counter.id,draw.id);both(s);E.lookDone(s,1,['pay']);
 assert.ok(x.field.some(c=>c.token&&c.name==='Lander'));assert.ok(!y.field.some(c=>c.token));
 assert.equal(s.stack.at(-1).card,draw);both(s);
}

// Stuns stay on the chosen creatures when a spell also targets a player.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const first=put(s,0,elf('First')),second=put(s,1,elf('Second'));
 const spell=put(s,0,{name:'Homesickness',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Target player draws two cards. Tap up to two target creatures. Put a stun counter on each of them.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,['player1',first.id,second.id]);both(s);
 assert.equal(y.hand.length,2);assert.equal(x.hand.length,0);
 for(const card of [first,second]){assert.ok(card.tapped);assert.equal(card.counters.stun,1);}
}

// The modal spell taps all its surviving targets, then lets its controller choose one to stun.
{
 const s=table(),first=put(s,1,elf('First')),second=put(s,1,elf('Second'));
 const spell=put(s,0,{name:'Aerith Rescue Mission',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Choose one —\n• Take the Elevator — Create three 1/1 colorless Hero creature tokens.\n• Take 59 Flights of Stairs — Tap up to three target creatures. Put a stun counter on one of them.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,[first.id,second.id,null],null,{mode:1});both(s);
 assert.ok(first.tapped&&second.tapped);assert.deepEqual(s.pending?.ids,[first.id,second.id]);
 E.lookDone(s,0,[second.id]);assert.equal(second.counters.stun,1);assert.ok(!first.counters?.stun);
}

// The stun count for Procrastinate is twice the chosen X.
{
 const s=table(),target=put(s,1,elf());lands(s,0,island,4);
 const spell=put(s,0,{name:'Procrastinate',type_line:'Sorcery',mana_cost:'{X}{U}',
  oracle_text:'Tap target creature. Put twice X stun counters on it.'},'hand');
 assert.equal(kind(spell),'spell');E.cast(s,0,spell.id,target.id,null,{x:3});both(s);
 assert.ok(target.tapped);assert.equal(target.counters.stun,6);
}

// A crime is recorded during casting and the same source triggers once per turn.
{
 const s=table();lands(s,0,mountain,2);lands(s,0,island,2);
 const bat=put(s,0,creature('Blood Hustler','{1}{B}',1,1,'Whenever you commit a crime, put a +1/+1 counter on this creature. This ability triggers only once each turn.'));
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'};
 const first=put(s,0,shock,'hand'),second=put(s,0,shock,'hand');
 const seize=put(s,0,{name:'Seize the Secrets',type_line:'Sorcery',mana_cost:'{2}{U}',oracle_text:"This spell costs {1} less to cast if you've committed a crime this turn.\nDraw two cards."},'hand');
 assert.equal(E.costFor(s,0,seize,null),'{2}{U}');E.cast(s,0,first.id,'player1');
 assert.equal(E.costFor(s,0,seize,null),'{1}{U}');assert.ok(s.stack.at(-1)?.ability);
 E.cast(s,0,second.id,'player1');assert.equal(s.stack.filter(item=>item.ability).length,1);
 while(s.stack.length)both(s);assert.equal(E.pw(bat),2);
}

// Renew is paid from the graveyard and grants lasting keyword counters.
{
 const s=table();lands(s,0,swamp,3);
 const target=put(s,0,elf());
 const revenant=put(s,0,{...creature('Qarsi Revenant','{1}{B}{B}',3,3,'Flying, deathtouch, lifelink\nRenew — {2}{B}, Exile this card from your graveyard: Put a flying counter, a deathtouch counter, and a lifelink counter on target creature. Activate only as a sorcery.'),keywords:['Flying','Deathtouch','Lifelink','Renew']},'graveyard');
 assert.equal(kind(revenant),'creature');assert.ok(E.canActivate(s,0,revenant,0));
 E.activate(s,0,revenant.id,0,target.id);assert.ok(s.players[0].exile.includes(revenant));both(s);
 assert.ok(E.has(target,'flying')&&E.has(target,'deathtouch')&&E.has(target,'lifelink'));
}

// A two-counter stun keeps the creature tapped through two untap steps.
{
 const s=table();lands(s,0,island,2);
 const target=put(s,1,elf()),st=put(s,0,{name:'Stun',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:'Tap target creature and put two stun counters on it.'},'hand');
 E.cast(s,0,st.id,target.id);both(s);assert.equal(target.counters?.stun,2);
 for(const left of [1,0]){
  s.active=s.priority=0;s.phase='end';both(s);assert.equal(target.counters.stun,left);assert.ok(target.tapped);
 }
 s.active=s.priority=0;s.phase='end';both(s);assert.equal(target.tapped,false);
}

// Library permission can be used once per turn and never authorizes a deeper card.
{
 const s=table();lands(s,0,island,3);
 const source=put(s,0,{name:'Johann, Apprentice Sorcerer',type_line:'Creature — Human Wizard',mana_cost:'{2}{U}{R}',power:'2',toughness:'5',
  oracle_text:'You may look at the top card of your library any time.\nOnce each turn, you may cast an instant or sorcery spell from the top of your library.'});
 const base={name:'Practice Spell',type_line:'Instant',mana_cost:'{U}',oracle_text:'You gain 1 life.',owner:0};
 const first={...base,id:'top-1'},second={...base,id:'top-2'};
 s.players[0].library=[first,second];
 assert.equal(kind(source),'creature');assert.equal(E.visibleTop(s,0),first);
 assert.throws(()=>E.cast(s,0,second.id),/priority/);
 E.cast(s,0,first.id);both(s);assert.equal(s.players[0].life,21);assert.equal(s.players[0].library[0],second);
 assert.equal(E.topPermission(s,0,second),null);assert.throws(()=>E.cast(s,0,second.id),/priority/);
 s.turn++;E.cast(s,0,second.id);both(s);assert.equal(s.players[0].life,22);
}

// A look effect enforces eligible types and lets the player order the rest.
{
 const s=table();lands(s,0,forest,1);const top=s.players[0].library=[
  {...elf('Eligible'),id:'eligible',owner:0},{...forest,id:'bottom-1',owner:0},{...forest,id:'bottom-2',owner:0},{...forest,id:'left',owner:0}
 ];
 const commune=put(s,0,{name:'Commune Test',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Look at the top three cards of your library. You may reveal a creature card from among them and put it into your hand. Put the rest on the bottom of your library in any order.'},'hand');
 E.cast(s,0,commune.id);both(s);assert.deepEqual(s.pending?.ids,['eligible']);
 assert.throws(()=>E.lookDone(s,0,['bottom-1']),/Choose from/);
 E.lookDone(s,0,['eligible']);assert.equal(s.pending?.mode,'orderTop');
 E.lookDone(s,0,['bottom-2','bottom-1']);
 assert.ok(s.players[0].hand.includes(top[0]));assert.deepEqual(s.players[0].library.map(c=>c.id),['left','bottom-2','bottom-1']);
}

// Milling a permanent records Descend for its owner, while a milled instant does not.
for(const permanent of [false,true]){
 const s=table();lands(s,0,swamp,1);
 const bat=put(s,0,creature('Ruin-Lurker Bat','{W}',1,1,'Flying\nAt the beginning of your end step, if you descended this turn, scry 1.'));
 const mill=put(s,0,{name:'Mill',type_line:'Sorcery',mana_cost:'{B}',oracle_text:'You mill one card.'},'hand');
 s.players[0].library=[{...(permanent?forest:{name:'Instant',type_line:'Instant'}),id:'mill-top',owner:0},{...forest,id:'next'}];
 assert.equal(kind(bat),'creature');E.cast(s,0,mill.id);both(s);s.phase='main2';both(s);
 assert.equal(s.stack.some(t=>t.ability),permanent);if(permanent){both(s);assert.equal(s.pending?.mode,'scry');}
}

// A two-target spell validates each slot. Its independent first effect survives loss of the second target.
{
 const s=table();lands(s,0,forest,1);lands(s,1,mountain,1);
 const a=put(s,0,elf('Hunter',3,3)),b=put(s,1,elf('Prey',2,2));
 const shot=put(s,0,{name:'Rabid Gnaw',type_line:'Sorcery',mana_cost:'{G}',oracle_text:"Target creature you control gets +1/+0 until end of turn. Then it deals damage equal to its power to target creature you don't control."},'hand');
 const response=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 assert.deepEqual(E.targets(s,0,shot),[a.id]);assert.deepEqual(E.targets(s,0,shot,null,false,[a.id]),[b.id]);
 assert.throws(()=>E.cast(s,0,shot.id,[b.id,a.id]),/legal target/);
 E.cast(s,0,shot.id,[a.id,b.id]);E.pass(s,0);E.cast(s,1,response.id,b.id);both(s);both(s);
 assert.equal(E.pw(a),4);assert.ok(s.players[1].graveyard.includes(b));
}

// The bot chooses a favorable fight and uses the second creature as the defender.
{
 const s=table();s.active=s.priority=1;lands(s,1,forest,1);
 const a=put(s,1,elf('Hunter',3,3)),b=put(s,0,elf('Prey',2,2));
 const fight=put(s,1,{name:'Duel',type_line:'Sorcery',mana_cost:'{G}',oracle_text:"Target creature you control fights target creature you don't control."},'hand');
 E.bot(s);assert.equal(s.stack.at(-1)?.card.id,fight.id);assert.deepEqual(s.stack.at(-1).target,[a.id,b.id]);
 both(s);assert.equal(a.damage,2);assert.ok(s.players[0].graveyard.includes(b));
}

// Up-to-two targeting can use one graveyard card and enforces its mana limit.
{
 const s=table();lands(s,0,plains,2);
 const low=put(s,0,{...elf('Scout'),cmc:2},'graveyard'),high=put(s,0,{...elf('Titan'),cmc:5},'graveyard');
 const cure=put(s,0,{name:'Rally',type_line:'Sorcery',mana_cost:'{1}{W}',oracle_text:'Return up to two target creature cards each with mana value 2 or less from your graveyard to the battlefield.'},'hand');
 assert.deepEqual(E.targets(s,0,cure),[low.id]);assert.throws(()=>E.cast(s,0,cure.id,[low.id,high.id]),/legal target/);
 E.cast(s,0,cure.id,[low.id,null]);both(s);assert.ok(s.players[0].field.includes(low));assert.ok(s.players[0].graveyard.includes(high));
}

// Becoming tapped triggers once, and leaving reports the erstwhile permanent's controller.
{
 const s=table();lands(s,0,mountain,1);lands(s,1,mountain,1);
 const scout=put(s,0,creature('Scout','{2}{R}',2,2,'Whenever this creature becomes tapped, you gain 1 life.'));
 s.phase='attack';E.attack(s,0,[scout.id]);both(s);assert.equal(s.players[0].life,21);
 const pigeon=put(s,0,creature('City Pigeon','{W}',2,1,'When this creature leaves the battlefield, create a Food token.'));
 const shock=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.pass(s,0);E.cast(s,1,shock.id,pigeon.id);both(s);assert.ok(s.stack.at(-1)?.ability);both(s);
 assert.ok(s.players[0].field.some(c=>c.name==='Food'));
}

// An artifact token enters normally and can trigger the new watcher.
{
 const s=table();lands(s,0,plains,1);
 const watcher=put(s,0,creature('Artifact Watcher','{2}{W}',2,2,'Whenever an artifact you control enters, put a +1/+1 counter on this creature.'));
 const make=put(s,0,{name:'Evidence',type_line:'Sorcery',mana_cost:'{W}',oracle_text:'Create two Clue tokens.'},'hand');
 E.cast(s,0,make.id);both(s);assert.equal(s.stack.length,2);
 both(s);both(s);assert.equal(E.pw(watcher),4);
}

// A reflexive trigger gets a target after the chosen permanent is sacrificed.
for(const accept of [false,true]){
 const s=table();lands(s,0,mountain,5);
 const clue=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue'},'field',{token:true});
 const foe=put(s,1,elf('Guard',3,3));
 const crook=put(s,0,creature('Cornered Crook','{4}{R}',5,4,'When this creature enters, you may sacrifice an artifact. When you do, this creature deals 3 damage to any target.'),'hand');
 E.cast(s,0,crook.id);both(s);assert.equal(s.pending?.mode,'offer');assert.ok(s.players[0].field.includes(clue));
 E.lookDone(s,0,accept?[clue.id]:[]);assert.equal(s.players[0].field.includes(clue),!accept);
 if(accept){assert.equal(s.pending?.kind,'target');E.targetDone(s,0,foe.id);both(s);assert.ok(s.players[1].graveyard.includes(foe));}
 else assert.equal(s.stack.length,0);
}

const room=(left,right)=>({name:left[0]+' // '+right[0],type_line:'Enchantment — Room // Enchantment — Room',mana_cost:left[1]+' // '+right[1],layout:'split',card_faces:[left,right].map(([name,mana_cost,oracle_text])=>({name,type_line:'Enchantment — Room',mana_cost,oracle_text}))});

const smokyRoom=()=>room(
 ['Smoky Lounge','{2}{R}','At the beginning of your first main phase, add {R}{R}. Spend this mana only to cast Room spells and unlock doors.'],
 ['Misty Salon','{3}{U}','When you unlock this door, create an X/X blue Spirit creature token with flying, where X is the number of unlocked doors among Rooms you control.']);

{
 const s=table(),x=s.players[0];
 const lounge=put(s,0,smokyRoom(),'field',{roomDoors:1});
 const other=put(s,0,room(['Left Door','{1}',''],['Right Door','{1}','']),'field',{roomDoors:3});
 put(s,0,island);put(s,0,forest);
 assert.equal(kind(smokyRoom()),'permanent');
 s.phase='draw';both(s);
 assert.equal(s.stack.at(-1).card.source,lounge.id);
 both(s);assert.equal(x.pool.length,2);
 assert.equal(E.payment({...x,field:[]},'{R}'),null,'ordinary costs cannot use that mana');
 const nonroom=put(s,0,creature('Not a Room','{R}',1,1),'hand');
 assert.throws(()=>E.cast(s,0,nonroom.id),/not enough untapped lands/i);
 assert.ok(E.canUnlock(s,0,lounge,1));
 E.unlock(s,0,lounge.id,1);assert.equal(x.pool.length,0);both(s);
 const spirit=x.field.find(c=>c.token);
 assert.equal(E.pw(spirit),4);assert.equal(E.tg(spirit),4);assert.ok(E.has(spirit,'flying'));
 assert.equal(other.roomDoors,3);
}

{
 const s=table(),x=s.players[0];
 put(s,0,smokyRoom(),'field',{roomDoors:1});
 const next=put(s,0,room(['Hallway','{1}{R}',''],['Other Hallway','{4}{U}','']),'hand');
 s.phase='draw';both(s);both(s);
 E.cast(s,0,next.id);both(s);
 assert.ok(x.field.includes(next));assert.equal(next.roomDoors,1);assert.equal(x.pool.length,0);
}

for(const unlock of [true,false]){
 const s=table(),x=s.players[0];
 const r=put(s,0,room(['Entry Door','{1}',''],['Expensive Door','{4}{U}','']),'field',{roomDoors:1});
 const enchantment=put(s,0,{name:'Lost Enchantment',type_line:'Enchantment',mana_cost:'{3}',oracle_text:''},'graveyard');
 const dancers=put(s,0,creature('Ghostly Dancers','{0}',2,2,
  'Flying\nWhen this creature enters, return an enchantment card from your graveyard to your hand or unlock a locked door of a Room you control.\nEerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, create a 3/1 white Spirit creature token with flying.'),'hand');
 E.cast(s,0,dancers.id);while(s.stack.length&&!s.pending)both(s);
 const choice=s.pending.choices.find(c=>c.label.startsWith(unlock?'Unlock ':'Return '));
 E.lookDone(s,0,[choice.id]);while(s.stack.length)both(s);
 assert.equal(r.roomDoors,unlock?3:1);
 assert.equal(x.hand.includes(enchantment),!unlock);
 assert.equal(x.field.filter(c=>c.token).length,unlock?1:0);
}

// A cast Room opens its chosen door. The other door takes a separate payment.
{
 const s=table();lands(s,0,mountain,8);const foe=put(s,1,elf('Guard',4,4));
 const r=put(s,0,room(['Glassworks','{2}{R}','When you unlock this door, this Room deals 4 damage to target creature an opponent controls.'],['Shattered Yard','{4}{R}','At the beginning of your end step, this Room deals 1 damage to each opponent.']),'hand');
 assert.equal(kind(r),'permanent');E.cast(s,0,r.id);both(s);assert.equal(r.roomDoors,1);
 E.targetDone(s,0,foe.id);both(s);assert.ok(s.players[1].graveyard.includes(foe));
 assert.throws(()=>E.unlock(s,0,r.id,0),/cannot unlock/);
 s.phase='main2';both(s);assert.equal(s.stack.length,0);
 assert.throws(()=>E.unlock(s,0,r.id,1),/cannot unlock/);
 s.phase='main2';E.unlock(s,0,r.id,1);assert.equal(r.roomDoors,3);
 both(s);assert.equal(s.players[1].life,19);
}

// The back door is cast at its own cost, and the first door's optional target can be declined.
{
 const s=table();lands(s,0,island,6);put(s,1,elf());
 const r=put(s,0,room(['Bottomless Pool','{U}',"When you unlock this door, return up to one target creature to its owner's hand."],['Locker Room','{4}{U}','Whenever one or more creatures you control deal combat damage to a player, draw a card.']),'hand');
 E.cast(s,0,r.id,null,null,{face:1});both(s);assert.equal(r.roomDoors,2);assert.equal(s.pending?.kind,undefined);
 assert.equal(s.players[0].field.filter(c=>c.tapped).length,5);
 E.unlock(s,0,r.id,0);assert.equal(r.roomDoors,3);assert.equal(s.pending?.optional,true);
 E.targetDone(s,0,null);assert.equal(s.stack.length,0);
}

// Power-up discounts the activation on entry and tracks each ability across turns.
{
 const s=table();lands(s,0,island,6);
 const doombot=put(s,0,{...creature('Aerial Doombot','{U}',1,1,'Power-up — {5}{U}: Put three +1/+1 counters on this creature.'),keywords:['Power-up']},'hand');
 E.cast(s,0,doombot.id);both(s);const a=E.support(doombot).abilities[0];
 assert.equal(E.activationCost(s,0,doombot,a),'{5}');
 E.activate(s,0,doombot.id,0);both(s);assert.equal(E.pw(doombot),4);
 s.turn++;s.players[0].field.forEach(c=>c.tapped=false);
 assert.equal(E.canActivate(s,0,doombot,0),false);
}

// Sneak can only return an unblocked attacker and the incoming creature inherits its defender.
for(const p of [0,1]){
 const s=table();s.active=s.priority=p;lands(s,p,plains,1);
 const attacker=put(s,p,elf('Scout',0,1)),blocked=put(s,p,elf('Blocked',1,1)),blocker=put(s,1-p,elf('Blocker'));
 const sneak=put(s,p,{...creature('Sneak Adept','{2}{W}',3,3,'Sneak {W}'),keywords:['Sneak']},'hand');
 s.attackers=[attacker.id,blocked.id];s.defOf={[attacker.id]:1-p,[blocked.id]:1-p};s.blocks={[blocked.id]:[blocker.id]};
 assert.throws(()=>E.cast(s,p,sneak.id,null,null,{sneak:attacker.id}),/main phase/);
 s.phase='block-priority';assert.throws(()=>E.cast(s,p,sneak.id,null,null,{sneak:blocked.id}),/main phase/);
 if(p===1)E.bot(s);else E.cast(s,p,sneak.id,null,null,{sneak:attacker.id});
 assert.ok(s.players[p].hand.includes(attacker));assert.equal(s.stack.at(-1)?.card.id,sneak.id);
 both(s);assert.ok(s.attackers.includes(sneak.id)&&sneak.tapped);assert.equal(s.defOf[sneak.id],1-p);
}

// Plot is a sorcery-speed action that pays now and gives a free cast on a later turn.
{
 const s=table();lands(s,0,island,4);
 const djinn=put(s,0,{...creature("Djinn of Fool's Fall",'{4}{U}',4,3,'Flying\nPlot {3}{U}'),keywords:['Flying','Plot']},'hand');
 assert.ok(E.canPlot(s,0,djinn));E.plot(s,0,djinn.id);
 assert.ok(s.players[0].exile.includes(djinn));assert.equal(s.stack.length,0);
 assert.throws(()=>E.cast(s,0,djinn.id),/priority/);
 s.turn++;assert.ok(E.canCastNow(s,0,djinn));assert.equal(E.costFor(s,0,djinn,null),'');
 E.cast(s,0,djinn.id);both(s);assert.ok(s.players[0].field.includes(djinn));
}

// Intervening-if triggers check their condition both when created and when resolving.
{
 const s=table();lands(s,0,forest,2);lands(s,1,mountain,1);
 const other=put(s,0,elf('Other Elf'));
 const elite=put(s,0,creature("Dwynen's Elite",'{1}{G}',2,2,"When this creature enters, if you control another Elf, create a 1/1 green Elf Warrior creature token."),'hand');
 const shock=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,elite.id);both(s);assert.ok(s.stack.at(-1)?.ability);
 E.pass(s,0);E.cast(s,1,shock.id,other.id);both(s);both(s);
 assert.deepEqual(s.players[0].field.filter(E.isCreature).map(c=>c.id),[elite.id]);
}

// Cast triggers count the controller's spells and reset for the next turn.
{
 const s=table();lands(s,0,island,3);lands(s,1,island,1);
 const operative=put(s,0,{...creature('Illvoi Operative','{1}{U}',1,3,'Whenever you cast your second spell each turn, put a +1/+1 counter on this creature.'),owner:0});
 const study={name:'Study',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'};
 const first=put(s,0,study,'hand'),second=put(s,0,study,'hand'),third=put(s,0,study,'hand'),other=put(s,1,study,'hand');
 E.cast(s,0,first.id);E.pass(s,0);E.cast(s,1,other.id);assert.equal(s.stack.length,2);
 both(s);both(s);E.cast(s,0,second.id);assert.ok(s.stack.at(-1)?.ability);both(s);both(s);
 assert.equal(E.pw(operative),2);s.turn++;E.cast(s,0,third.id);assert.equal(s.stack.length,1);
}
{
 const s=table();s.active=s.priority=1;lands(s,1,island,4);
 const djinn=put(s,1,{...creature("Djinn of Fool's Fall",'{4}{U}',4,3,'Flying\nPlot {3}{U}'),keywords:['Flying','Plot']},'hand');
 E.bot(s);assert.ok(s.players[1].exile.includes(djinn));
 s.turn++;E.bot(s);assert.equal(s.stack.at(-1)?.card.id,djinn.id);
}
{
 const s=table();lands(s,0,mountain,4);
 const sharpshooter=put(s,0,{...creature('Longhorn Sharpshooter','{2}{R}',3,3,'Reach\nWhen this card becomes plotted, it deals 2 damage to any target.\nPlot {3}{R}'),keywords:['Reach','Plot']},'hand');
 E.plot(s,0,sharpshooter.id);E.targetDone(s,0,'player1');both(s);
 assert.equal(s.players[1].life,18);
}

// Warp casts at the alternate cost, then creates a delayed trigger and a later full-price cast.
const wurm=()=>({...creature('Germinating Wurm','{4}{G}',4,4,'When this creature enters, you gain 2 life.\nWarp {1}{G}'),keywords:['Warp']});
{
 const s=table();s.active=s.priority=1;lands(s,1,forest,2);
 const w=put(s,1,wurm(),'hand');E.bot(s);assert.equal(s.stack.at(-1)?.warp,true);
 both(s);assert.ok(s.players[1].field.includes(w));assert.equal(s.players[1].life,22);
 s.phase='main2';both(s);assert.equal(s.phase,'end');assert.ok(s.players[1].field.includes(w));
 both(s);assert.ok(s.players[1].exile.includes(w));assert.equal(E.exileCastable(s,w),false);
 s.turn++;s.phase='main1';assert.equal(E.exileCastable(s,w),true);
 lands(s,1,forest,5);assert.throws(()=>E.cast(s,1,w.id,null,null,{warp:true}),/hand/);
 E.cast(s,1,w.id);both(s);assert.ok(s.players[1].field.includes(w));assert.equal(w.warpPending,undefined);
}
{
 const s=table();lands(s,0,forest,2);lands(s,1,mountain,1);
 const w=put(s,0,wurm(),'hand');
 const kill=put(s,1,{name:'Doom Blade',type_line:'Instant',mana_cost:'{R}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,w.id,null,null,{warp:true});both(s);s.phase='main2';both(s);
 E.pass(s,0);E.cast(s,1,kill.id,w.id);both(s);both(s);
 assert.ok(s.players[0].graveyard.includes(w));assert.equal(E.exileCastable(s,w),false);
}

// A Tiered spell pays for one mode and can respond at instant speed.
{
 const s=table();lands(s,0,mountain,4);const victim=put(s,1,elf('Guard',4,4));
 const thunder=put(s,0,{name:'Thunder Magic',type_line:'Instant',mana_cost:'{R}',keywords:['Thunder','Thundara','Thundaga','Tiered'],oracle_text:'Tiered\n• Thunder — {0} — Thunder Magic deals 2 damage to target creature.\n• Thundara — {3} — Thunder Magic deals 4 damage to target creature.\n• Thundaga — {5}{R} — Thunder Magic deals 8 damage to target creature.'},'hand');
 assert.equal(E.support(thunder).instant,true);
 assert.throws(()=>E.cast(s,0,thunder.id,victim.id,null,{mode:[0,1]}),/Choose/);
 assert.throws(()=>E.cast(s,0,thunder.id,victim.id,null,{mode:2}),/Not enough/);
 E.cast(s,0,thunder.id,victim.id,null,{mode:1});both(s);
 assert.ok(s.players[1].graveyard.includes(victim));
}

// A player's own earlier spell qualifies for a discount, including on an opponent's turn.
{
 const s=table();lands(s,0,island,2);lands(s,1,island,1);
 const one={name:'Study',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'};
 const focus=put(s,0,{name:'Focus the Mind',type_line:'Instant',mana_cost:'{4}{U}',oracle_text:"This spell costs {2} less to cast if you've cast another spell this turn.\nDraw three cards."},'hand');
 const yours=put(s,0,one,'hand'),theirs=put(s,1,one,'hand');
 s.active=s.priority=1;E.cast(s,1,theirs.id);E.pass(s,1);assert.equal(E.costFor(s,0,focus,null),'{4}{U}');
 E.cast(s,0,yours.id);assert.equal(E.costFor(s,0,focus,null),'{2}{U}');
}

// Maps explore with their target, and Landers find a tapped basic land.
for(const tokenName of ['Map','Lander']){
 const s=table();lands(s,0,forest,3);
 const card=put(s,0,{name:'Artifact Maker',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Create a '+tokenName+' token.'},'hand');
 const target=put(s,0,elf());
 const top={...(tokenName==='Map'?elf('Top'):forest),id:'known-top',owner:0};
 s.players[0].library=[top];E.cast(s,0,card.id);both(s);
 const token=s.players[0].field.find(c=>c.name===tokenName);
 assert.ok(E.canActivate(s,0,token,0));E.activate(s,0,token.id,0,tokenName==='Map'?target.id:null);both(s);
 assert.ok(!s.players[0].field.includes(token));
 if(tokenName==='Map'){assert.equal(E.pw(target),3);assert.equal(s.pending?.mode,'explore');}
 else{E.lookDone(s,0,[top.id]);assert.ok(s.players[0].field.includes(top)&&top.tapped);}
}

// Bargain discounts can make a spell affordable, including on the bot's turn.
{
 const glutton=creature('Hamlet Glutton','{5}{G}{G}',6,6,"Bargain\nThis spell costs {2} less to cast if it's bargained.\nTrample\nWhen this creature enters, you gain 3 life.",'Creature — Giant');
 const s=table();s.active=s.priority=1;lands(s,1,forest,5);
 const food=put(s,1,{name:'Food',type_line:'Token Artifact — Food'},'field',{token:true});
 const g=put(s,1,glutton,'hand');
 assert.equal(kind(g),'creature');assert.equal(E.payment(s.players[1],E.costFor(s,1,g,null)),null);
 assert.ok(E.payment(s.players[1],E.costFor(s,1,g,null,{kicked:true})));
 E.bot(s);assert.equal(s.stack.at(-1)?.card.id,g.id);assert.equal(s.stack.at(-1).kicked,true);
 assert.ok(!s.players[1].field.includes(food));both(s);assert.ok(s.players[1].field.includes(g));
 assert.equal(s.players[1].life,23);
}

const giftSpell=(name,cost,text)=>({name,type_line:'Instant',mana_cost:cost,oracle_text:text});
const flood=giftSpell('Into the Flood Maw','{U}',"Gift a tapped Fish\nReturn target creature an opponent controls to its owner's hand. If the gift was promised, instead return target nonland permanent an opponent controls to its owner's hand.");
const hunger=giftSpell('Nocturnal Hunger','{2}{B}',"Gift a Food\nDestroy target creature. If the gift wasn't promised, you lose 2 life.");
const pull=giftSpell("Long River's Pull",'{U}{U}',"Gift a card\nCounter target creature spell. If the gift was promised, instead counter target spell.");
const rally=giftSpell('Valley Rally','{2}{R}','Gift a Food\nCreatures you control get +2/+0 until end of turn. If the gift was promised, target creature you control gains first strike until end of turn.');

// Promising a gift can replace a spell's target restriction.
{
 const s=table();lands(s,0,island,1);const f=put(s,0,flood,'hand');
 const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}'});
 assert.deepEqual(E.targets(s,0,f),[]);assert.deepEqual(E.targets(s,0,f,null,true),[rock.id]);
 assert.throws(()=>E.cast(s,0,f.id,rock.id),/legal target/);
 E.cast(s,0,f.id,rock.id,null,{kicked:true});assert.equal(s.players[1].field.length,1);both(s);
 assert.ok(s.players[1].hand.includes(rock));assert.ok(s.players[1].field.some(c=>c.name==='Fish token'&&c.tapped));
}

// The bot promises a gift when it needs to counter a noncreature spell.
{
 const s=table();s.skill='practiced';lands(s,0,island,4);lands(s,1,island,2);
 const draw=put(s,0,{...giftSpell('Learn','{3}{U}','Draw a card.'),cmc:4},'hand');
 const counter=put(s,1,pull,'hand');E.cast(s,0,draw.id);E.pass(s,0);
 assert.deepEqual(E.targets(s,1,counter),[]);E.bot(s);
 assert.equal(s.stack.at(-1)?.kicked,true);assert.equal(s.players[0].hand.length,0);
 both(s);assert.ok(s.players[0].graveyard.includes(draw));assert.equal(s.players[0].hand.length,1);
}

// An unpromised gift can carry a penalty. A countered spell never gives its gift.
for(const kicked of [false,true]){
 const s=table();lands(s,0,swamp,3);const victim=put(s,1,elf()),h=put(s,0,hunger,'hand');
 E.cast(s,0,h.id,victim.id,null,{kicked});both(s);
 assert.ok(s.players[1].graveyard.includes(victim));assert.equal(s.players[0].life,kicked?20:18);
 assert.equal(s.players[1].field.some(c=>c.name==='Food'),kicked);
}
{
 const s=table();lands(s,0,swamp,3);lands(s,1,island,2);
 const victim=put(s,1,elf()),h=put(s,0,hunger,'hand'),counter=put(s,1,giftSpell('Counterspell','{U}{U}','Counter target spell.'),'hand');
 E.cast(s,0,h.id,victim.id,null,{kicked:true});E.pass(s,0);E.cast(s,1,counter.id,h.id);both(s);
 assert.ok(s.players[1].field.includes(victim));assert.ok(!s.players[1].field.some(c=>c.name==='Food'));
}

// If the target added by Gift goes away, none of the spell's effects happen.
{
 const s=table();lands(s,0,mountain,3);lands(s,1,mountain,1);
 const target=put(s,0,elf('Scout')),other=put(s,0,elf('Guard')),r=put(s,0,rally,'hand');
 const shock=put(s,1,giftSpell('Shock','{R}','Shock deals 2 damage to any target.'),'hand');
 assert.throws(()=>E.cast(s,0,r.id,null,null,{kicked:true}),/legal target/);
 E.cast(s,0,r.id,target.id,null,{kicked:true});E.pass(s,0);E.cast(s,1,shock.id,target.id);both(s);both(s);
 assert.equal(E.pw(other),2);assert.ok(!s.players[1].field.some(c=>c.name==='Food'));
}

// A promised permanent creates a separate gift trigger and can attach on entry.
{
 const s=table();lands(s,0,forest,4);
 const sword=put(s,0,{name:'Starforged Sword',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:'Gift a tapped Fish\nWhen this Equipment enters, if the gift was promised, attach this Equipment to target creature you control.\nEquipped creature gets +3/+3 and loses flying.\nEquip {3}'},'hand');
 const target=put(s,0,elf());E.cast(s,0,sword.id,null,null,{kicked:true});both(s);
 assert.ok(s.players[0].field.includes(sword));assert.equal(s.players[1].field.length,0);
 E.targetDone(s,0,target.id);both(s);assert.equal(sword.attachedTo,target.id);both(s);
 assert.ok(s.players[1].field.some(c=>c.name==='Fish token'&&c.tapped));
}

// CHOSEN COLOR: Heraldic Banner picks the deck's color, pumps it and taps for it.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));lands(s,0,forest,3);const bear=put(s,0,elf()),gob=put(s,0,goblin());
 const b=put(s,0,C.banner,'hand');E.cast(s,0,b.id);both(s);const on=s.players[0].field.find(c=>c.id===b.id);assert.equal(on.chosenColor,'G');
 E.check(s);assert.equal(E.pw(bear),3,'green creature +1/+0');assert.equal(E.tg(bear),2);assert.equal(E.pw(gob),2,'other colors unchanged');assert.deepEqual(E.manaColors(on),['G']);}

// UNCLAIMED TERRITORY: its colored mana only casts creatures of the chosen type.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));const t=put(s,0,C.territory,'hand');E.land(s,0,t.id);
 const on=s.players[0].field.find(c=>c.id===t.id);assert.equal(on.chosenType,'Elf');lands(s,0,mountain,1);
 const myElf=put(s,0,elf('Llanowar','{G}',1,1),'hand'),myGob=put(s,0,creature('Mogg','{G}',1,1,'','Creature — Goblin'),'hand'),growth=put(s,0,{name:'Giant Growth',type_line:'Instant',mana_cost:'{G}',cmc:1,oracle_text:'Target creature gets +3/+3 until end of turn.'},'hand');
 assert.ok(E.payment(s.players[0],E.costFor(s,0,myElf,null)),'an Elf can use the colored mana');
 assert.equal(E.payment(s.players[0],E.costFor(s,0,myGob,null)),null,'a Goblin cannot');
 assert.equal(E.payment(s.players[0],'{G}'),null,'a spell with no card cannot');
 assert.ok(E.payment(s.players[0],E.costFor(s,0,myGob,null).replace('{G}','{1}')),'colorless still works for anything');
 assert.equal(E.payment(s.players[0],E.costFor(s,0,growth,null)),null,'an instant cannot use it either');
 E.cast(s,0,myElf.id);both(s);assert.ok(s.players[0].field.some(c=>c.id===myElf.id));}

// CAVERN OF SOULS: the chosen-type creature can't be countered.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));const cv=put(s,0,C.cavern,'hand');E.land(s,0,cv.id);lands(s,0,forest,1);
 const big=put(s,0,elf('Elvish Champion','{1}{G}',2,2),'hand');lands(s,1,island,2);const cs=put(s,1,{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',cmc:2,oracle_text:'Counter target spell.'},'hand');
 E.cast(s,0,big.id,null,[cv.id,s.players[0].field.find(c=>c.name==='Forest').id]);E.pass(s,0);E.cast(s,1,cs.id,big.id);both(s);both(s);
 assert.ok(s.players[0].field.some(c=>c.id===big.id),'Cavern creature resolves through Counterspell');assert.ok(/can’t be countered/.test(s.log.join(' ')));}

// KINDRED DISCOVERY: draws when an Elf enters or attacks.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));lands(s,0,island,5);const kd=put(s,0,C.discovery,'hand');E.cast(s,0,kd.id);both(s);
 lands(s,0,forest,2);const e=put(s,0,elf(),'hand');const hand0=s.players[0].hand.length;E.cast(s,0,e.id);both(s);assert.equal(s.players[0].hand.length,hand0,'drew one as the Elf entered (cast one, drew one)');
 const old=put(s,0,elf('Old Elf'));toCombat(s);const h=s.players[0].hand.length;E.attack(s,0,[old.id]);assert.equal(s.players[0].hand.length,h+1,'drew one on attack');}

// BANNER OF KINSHIP: fellowship counters for each creature of the chosen type, +1/+1 each.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));const a=put(s,0,elf('A')),b=put(s,0,elf('B')),g=put(s,0,goblin());lands(s,0,forest,5);
 const bk=put(s,0,C.kinship,'hand');E.cast(s,0,bk.id);both(s);const on=s.players[0].field.find(c=>c.id===bk.id);assert.equal(on.counters.fellowship,2);E.check(s);
 assert.equal(E.pw(a),4);assert.equal(E.tg(b),4);assert.equal(E.pw(g),2);}

// RAISE THE PALISADE: bounces everything that isn't the chosen type.
{const s=table();s.players[0].library=Array.from({length:8},()=>({...elf(),id:'L'+(++serial)}));const a=put(s,0,elf('A')),b=put(s,0,elf('B')),g=put(s,1,goblin()),g2=put(s,0,goblin('G2'));lands(s,0,island,5);
 const rp=put(s,0,C.palisade,'hand');E.cast(s,0,rp.id);both(s);assert.ok(s.players[0].field.includes(a)&&s.players[0].field.includes(b));assert.ok(s.players[1].hand.some(c=>c.id===g.id)&&s.players[0].hand.some(c=>c.id===g2.id));}

// EQUIPMENT: Whispersilk Cloak, Colossus Hammer, Skullclamp, Blackblade, Champion's Helm, Sword, Commander's Plate.
{const s=table();const bear=put(s,0,elf()),cloak=put(s,0,C.cloak);lands(s,0,forest,2);E.activate(s,0,cloak.id,0,bear.id);both(s);E.check(s);
 assert.ok(E.has(bear,'unblockable')&&E.has(bear,'shroud'));const wall=put(s,1,goblin('Wall',0,5));assert.equal(E.canBlock(wall,bear),false);
 const bolt={name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'};const sh=put(s,1,bolt,'hand');assert.ok(!E.targets(s,1,sh).includes(bear.id),'shroud');}
{const s=table();const bird=put(s,0,creature('Bird','{W}',1,1,'Flying','Creature — Bird')),ham=put(s,0,C.hammer);lands(s,0,plains,8);assert.ok(E.has(bird,'flying'));
 E.activate(s,0,ham.id,0,bird.id);both(s);E.check(s);assert.equal(E.pw(bird),11);assert.equal(E.has(bird,'flying'),false,'loses flying');}
{const s=table();const rat=put(s,0,elf('Rat',1,1)),clamp=put(s,0,C.clamp);lands(s,0,forest,1);const h=s.players[0].hand.length;E.activate(s,0,clamp.id,0,rat.id);both(s);E.check(s);
 assert.equal(s.players[0].hand.length,h+2,'1/1 dies to +1/-1 and Skullclamp draws two');assert.ok(s.players[0].graveyard.some(c=>c.id===rat.id));}
{const s=table();const hero=put(s,0,creature('Hero','{2}{G}',2,2,'','Legendary Creature — Elf')),grunt=put(s,0,elf('Grunt')),bb=put(s,0,C.blackblade);lands(s,0,forest,4);
 const ab=E.support(bb).abilities;assert.deepEqual(E.targets(s,0,{id:'view',source:bb.id,abilityProfile:{kind:'spell',target:ab[0].target,effects:ab[0].effects}}),[hero.id],'Equip legendary creature only targets legends');
 E.activate(s,0,bb.id,0,hero.id);both(s);E.check(s);assert.equal(E.pw(hero),6,'+1/+1 for each of 4 lands');assert.equal(E.tg(hero),6);}
{const s=table();const hero=put(s,0,creature('Hero','{2}{G}',2,2,'','Legendary Creature — Elf')),helm=put(s,0,C.helm);lands(s,0,forest,1);E.activate(s,0,helm.id,0,hero.id);both(s);E.check(s);
 assert.ok(E.has(hero,'hexproof'));assert.equal(E.pw(hero),4);const grunt=put(s,0,elf('Grunt'));const h2=put(s,0,C.helm);lands(s,0,forest,1);E.activate(s,0,h2.id,0,grunt.id);both(s);E.check(s);assert.ok(!E.has(grunt,'hexproof'),'nonlegendary: no hexproof');}
{const s=table();const bear=put(s,0,elf()),sw=put(s,0,C.sword);lands(s,0,forest,2);E.activate(s,0,sw.id,0,bear.id);both(s);E.check(s);assert.ok(E.has(bear,'pro:G')&&E.has(bear,'pro:B'));
 put(s,1,elf('Card'),'hand');put(s,1,elf('Card2'),'hand');for(const l of s.players[0].field)if(E.isLand(l))l.tapped=true;
 toCombat(s);E.attack(s,0,[bear.id]);both(s);E.block(s,1,{});while(['block-priority','damage','attack-priority'].includes(s.phase)&&!s.pending)both(s);if(s.pending)E.lookDone(s,1,[s.players[1].hand[0].id]);
 assert.equal(s.players[1].life,16,'4 combat damage');assert.equal(s.players[1].hand.length,1,'that player discards');assert.ok(s.players[0].field.filter(E.isLand).every(l=>!l.tapped),'untaps all lands');}
{const deck=l=>Array.from({length:99},()=>l);const cmdr={...creature('Boss','{2}{G}',3,3,'','Legendary Creature — Elf'),color_identity:['G'],deckSection:'commander'};
 const s=E.create([[...deck({...forest,color_identity:[]}),cmdr],[...deck({...mountain,color_identity:[]}),{...cmdr,name:'Boss2'}]],{mode:'manual',random:()=>.4,format:'casual'});E.keep(s,0);E.keep(s,1);
 for(const x of s.players){x.hand=[];x.field=[];}s.phase='main1';s.active=0;s.priority=0;
 const boss=put(s,0,{...cmdr},'field',{isCommander:true}),grunt=put(s,0,elf('Grunt')),plate=put(s,0,{...C.plate},'field',{cmdColors:['G']});lands(s,0,forest,3);
 const ab=E.support(plate).abilities;assert.deepEqual(E.targets(s,0,{id:'view',source:plate.id,abilityProfile:{kind:'spell',target:ab[0].target,effects:ab[0].effects}}),[boss.id],'Equip commander');
 E.activate(s,0,plate.id,0,boss.id);both(s);E.check(s);assert.equal(E.pw(boss),6);assert.ok(['W','U','B','R'].every(k=>E.has(boss,'pro:'+k))&&!E.has(boss,'pro:G'),'protection from colors outside the identity');}

// LANDS FROM THE GRAVEYARD: Crucible of Worlds.
{const s=table();const l=put(s,0,forest,'graveyard');assert.throws(()=>E.land(s,0,l.id),/not legal/);put(s,0,C.crucible);E.land(s,0,l.id);assert.ok(s.players[0].field.includes(l));assert.ok(!s.players[0].graveyard.includes(l));
 const l2=put(s,0,forest,'graveyard');assert.throws(()=>E.land(s,0,l2.id),/not legal/,'still one land a turn');}

// DOESN'T UNTAP: Basalt Monolith stays tapped until its own ability untaps it.
{const s=table();const bm=put(s,0,C.basalt);assert.equal(E.manaColors(bm)[0],'C');bm.tapped=true;
 while(s.active===0){if(s.phase==='attack')E.attack(s,0,[]);else both(s);}while(s.active===1&&!s.result){if(s.phase==='attack')E.attack(s,1,[]);else if(s.phase==='block')E.block(s,0,{});else both(s);}
 assert.equal(bm.tapped,true,'stays tapped through the untap step');lands(s,0,forest,3);while(!['main1'].includes(s.phase))both(s);E.activate(s,0,bm.id,0);both(s);assert.equal(bm.tapped,false,'{3}: untap');}

// ENDURING: dies as a creature, comes back as an enchantment (not a creature), still draws.
{const s=table();const cat=put(s,0,C.curiosity);const bolt=put(s,1,{name:'Burn',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Burn deals 5 damage to target creature.'},'hand');lands(s,1,mountain,1);
 E.pass(s,0);E.cast(s,1,bolt.id,cat.id);both(s);assert.ok(s.players[0].field.includes(cat),'returned');assert.equal(E.isCreature(cat),false,"it's an enchantment");assert.ok(/returns to the battlefield as an enchantment/.test(s.log.join(' ')));
 const bear=put(s,0,elf());s.active=0;s.priority=0;s.phase='main1';s.stack=[];const h=s.players[0].hand.length;toCombat(s);E.attack(s,0,[bear.id]);both(s);E.block(s,1,{});while(s.phase!=='end-combat'&&s.phase!=='main2')both(s);assert.equal(s.players[0].hand.length,h+1,'still draws on combat damage');}

// STORM: Grapeshot copies for each spell cast before it.
{const s=table();lands(s,0,mountain,5);const sp=()=>put(s,0,{name:'Ping',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Ping deals 1 damage to any target.'},'hand');
 const a=sp(),b=sp();E.cast(s,0,a.id,'player1');both(s);E.cast(s,0,b.id,'player1');both(s);const g=put(s,0,C.grapeshot,'hand');E.cast(s,0,g.id,'player1');assert.equal(s.stack.length,2,'original + Storm trigger');both(s);
 E.targetDone(s,0,'keep-original');E.targetDone(s,0,'keep-original');assert.equal(s.stack.length,3,'original + 2 copies');
 while(s.stack.length)both(s);assert.equal(s.players[1].life,20-2-3);assert.equal(s.players[0].graveyard.filter(c=>c.name==='Grapeshot').length,1,'copies are not cards');}

// MODAL: Austere Command, Farewell, Akroma's Will, Rakdos Charm, Red Elemental Blast, Pyroblast, Return of the Wildspeaker.
{const s=table();lands(s,0,plains,6);const small=put(s,1,elf('Small')),big=put(s,1,{...creature('Big','{3}{G}{G}',5,5),cmc:5}),art=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'{T}: Add {C}.'});
 const ac=put(s,0,C.austere,"hand");E.cast(s,0,ac.id,null,null,{mode:[0,3]});both(s);assert.ok(s.players[1].field.includes(small)&&!s.players[1].field.includes(big)&&!s.players[1].field.includes(art));}
{const s=table();lands(s,0,plains,6);put(s,1,elf(),'graveyard');put(s,0,elf(),'graveyard');const fw=put(s,0,C.farewell,'hand');E.cast(s,0,fw.id,null,null,{mode:[3]});both(s);assert.equal(s.players[0].graveyard.length+s.players[1].graveyard.length,1,'only Farewell itself');}
{const s=table();lands(s,0,plains,4);const bear=put(s,0,elf());const aw=put(s,0,C.akroma,'hand');E.cast(s,0,aw.id,null,null,{mode:[1]});both(s);assert.ok(E.has(bear,'indestructible')&&E.has(bear,'pro:R'));}
{const s=table();put(s,0,swamp);put(s,0,mountain);put(s,0,elf());put(s,0,elf());put(s,1,elf());const rc=put(s,0,C.rakdos,'hand');E.cast(s,0,rc.id,null,null,{mode:[2]});both(s);assert.equal(s.players[0].life,18);assert.equal(s.players[1].life,19);}
{const s=table();lands(s,0,mountain,2);lands(s,1,island,1);const blue={name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Scry 1.'};s.active=1;s.priority=1;const o=put(s,1,blue,'hand');E.cast(s,1,o.id);E.pass(s,1);
 const r=put(s,0,C.reb,'hand');assert.deepEqual(E.targets(s,0,r,0),[o.id]);E.cast(s,0,r.id,o.id,null,{mode:0});both(s);assert.ok(s.players[1].graveyard.some(c=>c.id===o.id)&&/is countered/.test(s.log.join(' ')));
 const bear=put(s,1,elf());const p=put(s,0,C.pyro,'hand');s.active=0;s.priority=0;E.cast(s,0,p.id,bear.id,null,{mode:1});both(s);assert.ok(s.players[1].field.includes(bear),'not blue: nothing happens');}
{const s=table();lands(s,0,forest,5);put(s,0,elf('E',3,3));put(s,0,creature('Hu','{1}{W}',7,7,'','Creature — Human'));const h=s.players[0].hand.length;const rw=put(s,0,C.wild,'hand');E.cast(s,0,rw.id,null,null,{mode:0});both(s);assert.equal(s.players[0].hand.length,h+3,'Human power ignored');}

// NEAR-MISS BATCH (Standard and Commander cards one line away).
const N={
 halfling:{name:'Delighted Halfling',type_line:'Creature — Halfling Citizen',mana_cost:'{G}',cmc:1,power:'1',toughness:'2',oracle_text:"{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a legendary spell, and that spell can't be countered."},
 capital:{name:'Capital City',type_line:'Land — Town',mana_cost:'',cmc:0,oracle_text:'{T}: Add {C}.\n{1}, {T}: Add one mana of any color.\nCycling {2} ({2}, Discard this card: Draw a card.)'},
 village:{name:'Crossroads Village',type_line:'Land — Town',mana_cost:'',cmc:0,oracle_text:'This land enters tapped. As it enters, choose a color.\n{T}: Add one mana of the chosen color.'},
 gathering:{name:'Gathering Place',type_line:'Land',mana_cost:'',cmc:0,oracle_text:'{T}: Add {C}.\n{T}: Add {G} or {W}. Activate only if this land entered this turn or if you control a basic land.'},
 harrow:{name:'Harrow',type_line:'Instant',mana_cost:'{2}{G}',cmc:3,oracle_text:'As an additional cost to cast this spell, sacrifice a land.\nSearch your library for up to two basic land cards, put them onto the battlefield, then shuffle.'},
 rite:{name:'Cryptolith Rite',type_line:'Enchantment',mana_cost:'{1}{G}',cmc:2,oracle_text:'Creatures you control have "{T}: Add one mana of any color."'},
 vampire:{name:'Welcoming Vampire',type_line:'Creature — Vampire',mana_cost:'{2}{W}',cmc:3,power:'2',toughness:'3',oracle_text:'Flying\nWhenever one or more other creatures you control with power 2 or less enter, draw a card. This ability triggers only once each turn.'},
 informant:{name:'Lys Alana Informant',type_line:'Creature — Elf Scout',mana_cost:'{1}{G}',cmc:2,power:'3',toughness:'1',oracle_text:'When this creature enters or dies, surveil 1. (Look at the top card of your library. You may put it into your graveyard.)'},
 wizard:{name:'Erudite Wizard',type_line:'Creature — Human Wizard',mana_cost:'{2}{U}',cmc:3,power:'2',toughness:'3',oracle_text:'Whenever you draw your second card each turn, put a +1/+1 counter on this creature.'},
 storm:{name:'Corroding Dragonstorm',type_line:'Enchantment',mana_cost:'{1}{B}',cmc:2,oracle_text:'When this enchantment enters, each opponent loses 2 life and you gain 2 life. Surveil 2. (Look at the top two cards of your library, then put any number of them into your graveyard and the rest on top of your library in any order.)\nWhen a Dragon you control enters, return this enchantment to its owner\'s hand.'},
 processor:{name:'Isolinear Processor',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'{T}: Add {C}. Spend this mana only to cast an artifact spell or activate an ability of an artifact source.\n{2}, {T}: Draw a card, then discard a card.'},
 shroud:{name:'Shroudstomper',type_line:'Creature — Elemental',mana_cost:'{3}{W}{W}{B}{B}',cmc:7,power:'5',toughness:'5',oracle_text:'Deathtouch\nWhenever this creature enters or attacks, each opponent loses 2 life. You gain 2 life and draw a card.'},
};
for(const [k,c] of Object.entries(N))assert.notEqual(kind(c),'manual',k+' is automated');
assert.equal(E.support(N.shroud).etb.length>0&&!!E.support(N.shroud).attacks,true,'enters or attacks: both triggers');
assert.ok(E.support(N.informant).etb.length&&E.support(N.informant).dies,'enters or dies: both triggers');
// Delighted Halfling: its colored mana pays only for legendary spells, which then can't be countered.
{const s=table();const h=put(s,0,N.halfling);const legend=put(s,0,{...creature('Legend','{G}',2,2,'','Legendary Creature — Elf')},'hand'),plain=put(s,0,elf('Plain','{G}',1,1),'hand');
 assert.ok(E.payment(s.players[0],E.costFor(s,0,legend,null)));assert.equal(E.payment(s.players[0],E.costFor(s,0,plain,null)),null);assert.ok(E.payment(s.players[0],'{1}'),'colorless for anything');
 lands(s,1,island,2);const cs=put(s,1,{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',cmc:2,oracle_text:'Counter target spell.'},'hand');E.cast(s,0,legend.id);E.pass(s,0);E.cast(s,1,cs.id,legend.id);both(s);both(s);assert.ok(s.players[0].field.includes(legend),'legendary spell paid by Halfling resolves');}
// Isolinear Processor: artifact spells only.
{const s=table();put(s,0,N.processor);const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:'{T}: Add {C}.'},'hand'),bear=put(s,0,elf('Bear','{1}',1,1),'hand');
 assert.ok(E.payment(s.players[0],E.costFor(s,0,rock,null)));assert.equal(E.payment(s.players[0],E.costFor(s,0,bear,null)),null);}
// Capital City filters {1} into any color; Crossroads Village taps for its chosen color; Gathering Place needs a basic (or entered this turn).
{const s=table();put(s,0,N.capital);put(s,0,N.capital);assert.ok(E.payment(s.players[0],'{R}'),'{1} from one, {R} from the other');assert.equal(E.payment(s.players[0],'{R}{R}'),null);}
{const s=table();s.players[0].library=Array.from({length:8},()=>({...creature('R','{R}{R}',1,1),id:'L'+(++serial)}));const v=put(s,0,N.village,'hand');E.land(s,0,v.id);const on=s.players[0].field.find(c=>c.id===v.id);assert.equal(on.tapped,true);assert.equal(on.chosenColor,'R');assert.deepEqual(E.manaColors(on),['R']);}
{const s=table();const g=put(s,0,N.gathering,'hand');E.land(s,0,g.id);assert.ok(E.payment(s.players[0],'{G}'),'entered this turn');
 const s2=table();put(s2,0,N.gathering);assert.equal(E.payment(s2.players[0],'{G}'),null,'no basic, not new');put(s2,0,forest);assert.ok(E.payment(s2.players[0],'{W}'),'with a basic land');}
// Harrow: sacrifice a land as you cast it.
{const s=table();lands(s,0,forest,4);s.players[0].library=[...Array.from({length:5},()=>({...forest,id:'F'+(++serial)})),...s.players[0].library];const h=put(s,0,N.harrow,'hand');
 assert.throws(()=>E.cast(s,0,h.id),/land to sacrifice/);const sac=s.players[0].field[3];E.cast(s,0,h.id,null,s.players[0].field.slice(0,3).map(c=>c.id),{extra:sac.id});both(s);if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,2));
 assert.equal(s.players[0].field.filter(E.isLand).length,5,'4 - 1 + 2');}
// Cryptolith Rite: creatures tap for any color.
{const s=table();put(s,0,N.rite);const bear=put(s,0,elf());E.check(s);assert.deepEqual(E.manaColors(bear).sort(),['B','G','R','U','W']);assert.ok(E.payment(s.players[0],'{U}'));}
// Welcoming Vampire: once each turn.
{const s=table();put(s,0,N.vampire);lands(s,0,forest,4);const h=s.players[0].hand.length;const a=put(s,0,elf('A','{1}',1,1),'hand'),b=put(s,0,elf('B','{1}',1,1),'hand');E.cast(s,0,a.id);both(s);E.cast(s,0,b.id);both(s);assert.equal(s.players[0].hand.length,h+1,'drew once');}
// Erudite Wizard: the second draw each turn.
{const s=table();const w=put(s,0,N.wizard);s.phase='main1';E.check(s);const dr={name:'Draw2',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw two cards.'};lands(s,0,island,1);const d=put(s,0,dr,'hand');E.cast(s,0,d.id);both(s);assert.equal(w.counters?.['+1/+1'],1);}
// Dragonstorm: returns to hand when a Dragon enters.
{const s=table();const st=put(s,0,N.storm);lands(s,0,mountain,2);const dragon=put(s,0,creature('Drake','{1}{R}',2,2,'Flying','Creature — Dragon'),'hand');E.cast(s,0,dragon.id);both(s);assert.ok(s.players[0].hand.some(c=>c.id===st.id),'back to hand');}
// Shroudstomper: drains on entering and on attacking.
{const s=table();lands(s,0,plains,7);s.players[0].field.slice(0,7).forEach(l=>{l.name='Mox';l.type_line='Land';l.oracle_text='{T}: Add {W} or {B}.';});const st=put(s,0,N.shroud,'hand');E.cast(s,0,st.id);both(s);assert.equal(s.players[1].life,18);
 const on=s.players[0].field.find(c=>c.id===st.id);on.sick=false;toCombat(s);E.attack(s,0,[on.id]);assert.equal(s.players[1].life,16);}

// PREPARE: enters prepared; casting the copy unprepares it and the copy goes nowhere.
{const eater={name:'Adventurous Eater // Have a Bite',type_line:'Creature — Human Warlock // Sorcery',mana_cost:'{2}{B} // {B}',cmc:3,power:'3',toughness:'2',layout:'prepare',card_faces:[{name:'Adventurous Eater',mana_cost:'{2}{B}',type_line:'Creature — Human Warlock',oracle_text:"This creature enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)",power:'3',toughness:'2'},{name:'Have a Bite',mana_cost:'{B}',type_line:'Sorcery',oracle_text:'Put a +1/+1 counter on target creature. You gain 1 life.'}]};
 assert.notEqual(kind(eater),'manual','prepare card automated');assert.ok(E.support(eater).prepare,'has a prepared spell');
 const s=table();lands(s,0,swamp,4);const e=put(s,0,eater,'hand');E.cast(s,0,e.id);both(s);const on=s.players[0].field.find(c=>c.id===e.id);assert.equal(on.prepared,true,'enters prepared');
 const life=s.players[0].life,gy=s.players[0].graveyard.length;E.cast(s,0,on.id,on.id,null,{prepared:true});assert.equal(on.prepared,false,'casting unprepares');both(s);
 assert.equal(s.players[0].life,life+1);assert.equal(on.counters?.['+1/+1']||on.counters?.p1p1||E.pw(on)-3,1,'counter landed');assert.equal(s.players[0].graveyard.length,gy,'copy goes nowhere');
 assert.throws(()=>E.cast(s,0,on.id,on.id,null,{prepared:true}),/not prepared/);}

// BARGAIN / GIFT / OFFSPRING / ENDURE / EXILE-AND-PLAY: optional costs that work like kicker.
{const B={
 glory:{name:"Archon's Glory",type_line:'Instant',mana_cost:'{W}',cmc:1,oracle_text:'Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nTarget creature gets +2/+2 until end of turn. If this spell was bargained, that creature also gains flying and lifelink until end of turn.'},
 grapple:{name:'Candy Grapple',type_line:'Instant',mana_cost:'{1}{B}',cmc:2,oracle_text:'Bargain (You may sacrifice an artifact, enchantment, or token as you cast this spell.)\nTarget creature gets -3/-3 until end of turn. If this spell was bargained, that creature gets -5/-5 until end of turn instead.'},
 crumb:{name:'Crumb and Get It',type_line:'Instant',mana_cost:'{W}',cmc:1,oracle_text:'Gift a Food (You may promise an opponent a gift as you cast this spell.)\nTarget creature you control gets +2/+2 until end of turn. If the gift was promised, that creature also gains indestructible until end of turn.'},
 rabbit:creature('Intrepid Rabbit','{2}{W}',3,2,'Offspring {1} (You may pay an additional {1} as you cast this spell.)\nWhen this creature enters, target creature you control gets +1/+1 until end of turn.','Creature — Rabbit Soldier'),
 guard:creature('Fortress Kin-Guard','{1}{W}',1,2,'When this creature enters, it endures 1. (Put a +1/+1 counter on it or create a 1/1 white Spirit creature token.)','Creature — Dog Soldier'),
 gundabad:creature('Gundabad Opportunist','{3}{R}',3,3,'When this creature enters, exile the top card of your library. Until the end of your next turn, you may play that card.','Creature — Goblin Rogue')};
 for(const [k,c] of Object.entries(B))assert.notEqual(kind(c),'manual',k+' is automated');
 // Bargain sacrifices a token and adds flying + lifelink.
 {const s=table();lands(s,0,plains,2);const bear=put(s,0,elf()),clue=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:''},'field',{token:true}),g=put(s,0,B.glory,'hand');
  E.cast(s,0,g.id,bear.id,null,{kicked:true});assert.ok(!s.players[0].field.some(f=>f.id===clue.id),'token sacrificed');both(s);E.check(s);assert.equal(E.pw(bear),4);assert.ok(E.has(bear,'flying')&&E.has(bear,'lifelink'));}
 {const s=table();lands(s,0,plains,2);const g=put(s,0,B.glory,'hand'),bear=put(s,0,elf());assert.throws(()=>E.cast(s,0,g.id,bear.id,null,{kicked:true}),/Bargain needs/);}
 // Bargained Candy Grapple gives -5/-5 instead.
 {const s=table();lands(s,0,swamp,2);const big=put(s,1,creature('Big','{3}{G}',4,4)),tok=put(s,0,{name:'Food',type_line:'Token Artifact — Food',mana_cost:'',oracle_text:''},'field',{token:true}),g=put(s,0,B.grapple,'hand');
  E.cast(s,0,g.id,big.id,null,{kicked:true});both(s);E.check(s);assert.ok(!s.players[1].field.some(f=>f.id===big.id),'4/4 dies to -5/-5');}
 // Gift a Food: the opponent gets a Food, my creature gets indestructible.
 {const s=table();lands(s,0,plains,1);const bear=put(s,0,elf()),g=put(s,0,B.crumb,'hand');E.cast(s,0,g.id,bear.id,null,{kicked:true});
  assert.ok(!s.players[1].field.some(f=>f.name==='Food'),'the gift is only promised on cast');both(s);E.check(s);
  assert.ok(s.players[1].field.some(f=>f.name==='Food'),'opponent got a Food on resolution');assert.ok(E.has(bear,'indestructible'));}
 // Offspring makes a 1/1 copy.
 {const s=table();lands(s,0,plains,4);const r=put(s,0,B.rabbit,'hand');E.cast(s,0,r.id,null,null,{kicked:true});both(s);while(s.stack.length)both(s);
  const rs=s.players[0].field.filter(f=>/Intrepid Rabbit/.test(f.name));assert.equal(rs.length,2,'card plus token');const t=rs.find(f=>f.token);assert.ok(t);E.check(s);assert.equal(E.tg(t)>=1,true);assert.equal(Number(t.power),1);}
 // Endure 1: a +1/+1 counter.
 {const s=table();lands(s,0,plains,2);const g=put(s,0,B.guard,'hand');E.cast(s,0,g.id);both(s);while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(s.players[0].field.find(f=>f.id===g.id)),2);}
 // Exile the top card; it can be played until the end of my next turn, not after.
 {const s=table();lands(s,0,mountain,4);s.players[0].library=[{...forest,id:'X1'},...Array.from({length:8},()=>({...forest,id:'L'+(++serial)}))];const g=put(s,0,B.gundabad,'hand');
  E.cast(s,0,g.id);both(s);while(s.stack.length)both(s);const ex=s.players[0].exile.find(c=>c.id==='X1');assert.ok(ex&&E.exileCastable(s,ex),'exiled with permission');
  E.land(s,0,'X1');assert.ok(s.players[0].field.some(f=>f.id==='X1'),'played from exile');}
 {const s=table();lands(s,0,mountain,4);s.players[0].library=[{...forest,id:'X2'},...Array.from({length:8},()=>({...forest,id:'L'+(++serial)}))];const g=put(s,0,B.gundabad,'hand');E.cast(s,0,g.id);both(s);while(s.stack.length)both(s);
  for(let i=0;i<4;i++){s.phase='end';both(s);}
  s.phase='main1';assert.throws(()=>E.land(s,0,'X2'),/not legal/,'permission ends after my next turn');}
}

// Station uses current power at resolution, or the creature's last power if it leaves.
{const s=table(),sweeper=put(s,0,{name:'Wurmwall Sweeper',type_line:'Artifact — Spacecraft',mana_cost:'{2}',cmc:2,power:'2',toughness:'2',
 oracle_text:"When this Spacecraft enters, surveil 2.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 4+.)\n4+ | Flying",keywords:['Station','Surveil']});
 const worker=put(s,0,elf('Worker',4,4));lands(s,1,swamp,2);
 const removal=put(s,1,{name:'Murder',type_line:'Instant',mana_cost:'{B}{B}',cmc:2,oracle_text:'Destroy target creature.'},'hand');
 assert.equal(E.isCreature(sweeper),false);
 E.station(s,0,sweeper.id,worker.id);assert.equal(worker.tapped,true);assert.equal(sweeper.counters?.charge,undefined);
 E.pass(s,0);E.cast(s,1,removal.id,worker.id);both(s);assert.ok(s.players[0].graveyard.includes(worker));
 both(s);assert.equal(sweeper.counters.charge,4);assert.ok(E.isCreature(sweeper)&&E.has(sweeper,'flying'));assert.equal(E.pw(sweeper),2);}

// Land mana scales with board state and an activated land remains both a creature and a land.
{const s=table();put(s,0,{name:"Gaea's Cradle",type_line:'Legendary Land',mana_cost:'',cmc:0,oracle_text:'{T}: Add {G} for each creature you control.'});
 assert.equal(E.payment(s.players[0],'{G}'),null);put(s,0,elf());put(s,0,elf());assert.ok(E.payment(s.players[0],'{G}{G}'));assert.equal(E.payment(s.players[0],'{G}{G}{G}'),null);}
{const s=table();lands(s,0,plains,2);lands(s,0,island,1);
 const anchorage=put(s,0,{name:'Restless Anchorage',type_line:'Land',mana_cost:'',cmc:0,
 oracle_text:"This land enters tapped.\n{T}: Add {W} or {U}.\n{1}{W}{U}: Until end of turn, this land becomes a 2/3 white and blue Bird creature with flying. It's still a land.\nWhenever this land attacks, create a Map token."},'field',{tapped:true});
 E.activate(s,0,anchorage.id,0);both(s);assert.ok(E.isCreature(anchorage)&&E.isLand(anchorage)&&E.has(anchorage,'flying'));assert.equal(E.pw(anchorage),2);}

// Speed increases once per own turn, even if the opponent gains back the lost life.
{const s=table();lands(s,0,mountain,2);
 const racer=put(s,0,{...creature('Burnout Bashtronaut','{R}',1,1,'Menace\nStart your engines!\nMax speed — This creature has double strike.'),keywords:['Menace','Start your engines!','Max speed']},'hand');
 E.cast(s,0,racer.id);both(s);
 put(s,1,creature('Life watcher','{4}{B}',2,2,'Whenever an opponent loses life, you gain that much life.'));
 const fire=()=>{const burn=put(s,0,{name:'Speed test',type_line:'Instant',mana_cost:'{0}',oracle_text:'Each player loses 1 life.'},'hand');
  E.cast(s,0,burn.id);both(s);};
 assert.equal(s.players[0].speed,1);assert.equal(E.has(racer,'double strike'),false);
 fire();assert.equal(s.players[1].life,20);assert.equal(s.players[0].speed,1);both(s);assert.equal(s.players[0].speed,2);
 fire();assert.equal(s.stack.length,0);assert.equal(s.players[0].speed,2);
 s.turn+=2;fire();both(s);assert.equal(s.players[0].speed,3);
 s.turn+=2;fire();both(s);assert.equal(s.players[0].speed,4);assert.ok(E.has(racer,'double strike'));}

// Pilfer reveals the hand but permits choosing only a nonland card.
{const s=table();lands(s,0,swamp,2);const chosen=put(s,1,elf(),'hand'),landCard=put(s,1,forest,'hand');
 const pilfer=put(s,0,{name:'Pilfer',type_line:'Sorcery',mana_cost:'{1}{B}',cmc:2,oracle_text:'Target opponent reveals their hand. You choose a nonland card from it. That player discards that card.'},'hand');
 E.cast(s,0,pilfer.id,'player1');both(s);assert.deepEqual(s.pending.ids,[chosen.id]);assert.equal(s.pending.revealed.length,2);
 assert.throws(()=>E.lookDone(s,0,[landCard.id]),/cards you are looking at/);E.lookDone(s,0,[chosen.id]);assert.ok(s.players[1].graveyard.includes(chosen));}

// Expend triggers on the threshold crossing, before the spell that paid for it resolves.
{const s=table(),duo=put(s,0,creature('Bakersbane Duo','{1}{G}',2,2,'Whenever you expend 4, this creature gets +1/+1 until end of turn.'));
 lands(s,0,forest,5);
 const spell=cost=>put(s,0,{name:'Expend test',type_line:'Instant',mana_cost:cost,oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,spell('{3}').id);both(s);assert.equal(E.pw(duo),2);
 E.cast(s,0,spell('{1}').id);assert.equal(s.stack.length,2);both(s);assert.equal(E.pw(duo),3);
 both(s);E.cast(s,0,spell('{1}').id);assert.equal(s.stack.length,1);}

// Separate target instructions can choose the same legal creature.
{const s=table(),bear=put(s,0,elf('Twin target',3,3));
 const spell=put(s,0,{name:'Repeat choice',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature. Target creature gains flying until end of turn.'},'hand');
 assert.ok(E.targets(s,0,spell,null,false,[bear.id]).includes(bear.id));
 E.cast(s,0,spell.id,[bear.id,bear.id]);both(s);assert.equal(E.pw(bear),4);assert.ok(E.has(bear,'flying'));}

// Hunter's Talent adds abilities at successive levels without re-running its entrance trigger.
{const s=table();lands(s,0,forest,8);const attacker=put(s,0,elf('Hunter',4,4)),prey=put(s,1,elf('Prey',2,2));
 const c=put(s,0,{name:"Hunter's Talent",type_line:'Enchantment — Class',layout:'class',mana_cost:'{1}{G}',
 oracle_text:"When this Class enters, target creature you control deals damage equal to its power to target creature you don't control.\n{1}{G}: Level 2\nWhenever you attack, target attacking creature gets +1/+0 and gains trample until end of turn.\n{3}{G}: Level 3\nAt the beginning of your end step, if you control a creature with power 4 or greater, draw a card."},'hand');
 E.cast(s,0,c.id);both(s);E.targetDone(s,0,attacker.id);E.targetDone(s,0,prey.id);both(s);assert.ok(s.players[1].graveyard.includes(prey));
 E.activate(s,0,c.id,0);assert.equal(c.classLevel,undefined);both(s);assert.equal(c.classLevel,2);
 E.activate(s,0,c.id,0);both(s);assert.equal(c.classLevel,3);assert.equal(E.support(c).abilities.length,0);}

// Firebending mana pays for a spell after blocks and expires at the end of combat.
{const s=table();const scout=put(s,0,{...creature('Fire Sages','{2}{R}',3,2,'Firebending 2'),keywords:['Firebending']});
 toCombat(s);E.attack(s,0,[scout.id]);both(s);assert.equal(s.players[0].pool.length,2);both(s);
 E.block(s,1,{});
 const spell=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,spell.id,'player1');both(s);assert.equal(s.players[0].pool.length,1);
 both(s);assert.equal(s.players[0].pool.length,1);both(s);assert.equal(s.players[0].pool.length,0);}

// Exhaust is usable once per battlefield entry.
{const s=table();lands(s,0,forest,4);const c=put(s,0,{...creature('Exhaust test','{G}',2,2,'Exhaust — {2}: Put two +1/+1 counters on this creature.'),keywords:['Exhaust']});
 E.activate(s,0,c.id,0);both(s);assert.equal(E.pw(c),4);
 s.turn+=2;assert.throws(()=>E.activate(s,0,c.id,0),/can’t be activated/);}

// Unearth is a graveyard ability, grants haste, and replaces a move to the graveyard with exile.
{const s=table();lands(s,0,plains,3);lands(s,1,swamp,1);
 const c=put(s,0,{...creature('Scrapwork Cohort','{4}',3,1,'Unearth {2}{W}','Artifact Creature — Soldier'),keywords:['Unearth']},'graveyard');
 E.activate(s,0,c.id,0);assert.ok(s.players[0].graveyard.includes(c));both(s);assert.ok(s.players[0].field.includes(c)&&E.canAttack(c));
 const kill=put(s,1,{name:'Removal',type_line:'Instant',mana_cost:'{B}',oracle_text:'Destroy target creature.'},'hand');
 E.pass(s,0);E.cast(s,1,kill.id,c.id);both(s);assert.ok(s.players[0].exile.includes(c));}

// Dash sets up a delayed return and Evoke queues a sacrifice after entering.
{const s=table();lands(s,0,mountain,2);
 const c=put(s,0,{...creature('Dash test','{4}{R}',3,2,'Dash {1}{R}'),keywords:['Dash']},'hand');
 E.cast(s,0,c.id,null,null,{alt:'dash'});both(s);assert.ok(E.canAttack(c));
 s.phase='main2';both(s);assert.ok(s.players[0].field.includes(c));both(s);assert.ok(s.players[0].hand.includes(c));}
{const s=table();lands(s,0,island,3);
 const c=put(s,0,{...creature('Mulldrifter','{4}{U}',2,2,'Flying\nWhen this creature enters, draw two cards.\nEvoke {2}{U}'),keywords:['Flying','Evoke']},'hand');
 E.cast(s,0,c.id,null,null,{alt:'evoke'});both(s);assert.equal(s.players[0].hand.length,2);
 assert.ok(s.players[0].field.includes(c));both(s);assert.ok(s.players[0].graveyard.includes(c));}

// Echo checks at the controller's next upkeep and can be declined even with mana available.
{const s=table();lands(s,0,mountain,1);
 const c=put(s,0,{...creature('Echo test','{R}',2,2,'Echo {R}'),keywords:['Echo']},'hand');
 E.cast(s,0,c.id);both(s);s.active=s.priority=1;s.phase='end';both(s);both(s);
 assert.equal(s.pending.mode,'payOffer');E.lookDone(s,0,[]);assert.ok(s.players[0].graveyard.includes(c));}

// Soulshift identifies Spirits by subtype and respects its mana value limit.
{const s=table();lands(s,0,swamp,1);
 const c=put(s,0,{...creature('Soulshift test','{3}{B}',2,2,'Soulshift 3','Creature — Spirit'),cmc:4,keywords:['Soulshift']});
 const spirit=put(s,0,creature('Spirit at limit','{B}',1,1,'','Creature — Spirit'),'graveyard');
 const nonSpirit=put(s,0,elf(),'graveyard');
 const kill=put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{B}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,c.id);both(s);assert.deepEqual(s.pending.ids,[spirit.id]);E.targetDone(s,0,spirit.id);both(s);
 assert.ok(s.players[0].hand.includes(spirit)&&s.players[0].graveyard.includes(nonSpirit));}

// A Confluence resolves modes in printed order and can repeat a target.
{const s=table();lands(s,0,swamp,5);const foe=put(s,1,elf('Confluence target',3,3));
 const c=put(s,0,{name:'Wretched Confluence',type_line:'Instant',mana_cost:'{3}{B}{B}',cmc:5,
 oracle_text:"Choose three. You may choose the same mode more than once.\n• Target player draws a card and loses 1 life.\n• Target creature gets -2/-2 until end of turn.\n• Return target creature card from your graveyard to your hand."},'hand');
 E.cast(s,0,c.id,['player1',foe.id,foe.id],null,{mode:[1,0,1]});both(s);
 assert.equal(s.players[1].life,19);assert.equal(s.players[1].hand.length,1);assert.ok(s.players[1].graveyard.includes(foe));}

// A Season limits the pawprint budget and makes its untargeted choices on resolution.
{const s=table();lands(s,0,forest,6);const c=put(s,0,{name:'Season of Gathering',type_line:'Sorcery',mana_cost:'{4}{G}{G}',cmc:6,
 oracle_text:"Choose up to five {P} worth of modes. You may choose the same mode more than once.\n{P} — Put a +1/+1 counter on a creature you control. It gains vigilance and trample until end of turn.\n{P}{P} — Choose artifact or enchantment. Destroy all permanents of the chosen type.\n{P}{P}{P} — Draw cards equal to the greatest power among creatures you control."},'hand');
 const bear=put(s,0,creature('Shrouded bear','{G}',2,2,'Shroud'));
 assert.equal(E.modesOk(E.support(c),[1,1,1]),false);
 E.cast(s,0,c.id,null,null,{mode:[2,0,0]});both(s);
 assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,[bear.id]);assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,[bear.id]);
 assert.equal(E.pw(bear),4);assert.equal(s.players[0].hand.length,4);}

// Cascade puts the offered spell above the original and puts the skipped cards on the bottom.
{const s=table();lands(s,0,mountain,1);lands(s,0,forest,3);
 const card=put(s,0,{name:'Bloodbraid Elf',type_line:'Creature — Elf Berserker',mana_cost:'{2}{R}{G}',cmc:4,power:'3',toughness:'2',oracle_text:'Haste\nCascade',keywords:['Haste','Cascade']},'hand');
 const skipped={...forest,id:'skip-land'},spell={name:'Cascade sorcery',id:'cass',type_line:'Sorcery',mana_cost:'{2}{G}',cmc:3,oracle_text:'You gain 3 life.'};
 s.players[0].library.unshift(skipped,spell);
 E.cast(s,0,card.id);both(s);assert.equal(s.pending.card,spell.id);assert.equal(s.stack.at(-1).card.id,card.id);
 assert.throws(()=>E.cast(s,0,skipped.id,null,null,{offer:true}),/cannot be cast/);
 E.cast(s,0,spell.id,null,null,{offer:true});assert.equal(s.players[0].library.at(-1).id,skipped.id);
 assert.equal(s.stack.at(-1).card.id,spell.id);both(s);both(s);assert.equal(s.players[0].life,23);}

// Discover can put its hit into hand and the casting permission ends with the choice.
{const s=table();lands(s,0,forest,4);
 const discover=put(s,0,{name:'Discover test',type_line:'Sorcery',mana_cost:'{3}{G}',cmc:4,oracle_text:'Discover 3.',keywords:['Discover']},'hand');
 const prize={...elf('Found'),id:'found'};s.players[0].library.unshift(prize);
 E.cast(s,0,discover.id);both(s);assert.equal(s.pending.kindName,'discover');
 E.lookDone(s,0,[]);assert.ok(s.players[0].hand.includes(prize));
 assert.throws(()=>E.cast(s,0,prize.id,null,null,{offer:true}),/cannot be cast/);}

// Rebound creates a new cast on the next upkeep and a second resolution sends the card to the graveyard.
{const s=table();lands(s,0,mountain,3);
 const burn=put(s,0,{name:'Staggershock',type_line:'Instant',mana_cost:'{2}{R}',cmc:3,oracle_text:'Staggershock deals 2 damage to any target.\nRebound',keywords:['Rebound']},'hand');
 E.cast(s,0,burn.id,'player1');both(s);assert.ok(s.players[0].exile.includes(burn));assert.equal(s.players[1].life,18);
 s.active=s.priority=1;s.phase='end';both(s);both(s);assert.equal(s.pending.kindName,'rebound');
 E.cast(s,0,burn.id,'player1',null,{offer:true});both(s);assert.equal(s.players[1].life,16);assert.ok(s.players[0].graveyard.includes(burn));}

// Suspend is a special action, and the last time counter leads to a separate cast trigger.
{const s=table();lands(s,0,island,1);
 const suspended=put(s,0,{name:'Suspended draw',type_line:'Sorcery',mana_cost:'',cmc:0,oracle_text:'Suspend 1—{U}\nDraw a card.',keywords:['Suspend']},'hand');
 assert.throws(()=>E.cast(s,0,suspended.id),/Cast sorceries/);
 E.suspend(s,0,suspended.id);assert.ok(s.players[0].exile.includes(suspended));assert.equal(s.stack.length,0);
 s.active=s.priority=1;s.phase='end';both(s);both(s);assert.equal(suspended.counters.time,0);
 assert.ok(!s.pending&&s.stack.length===1);both(s);assert.equal(s.pending.kindName,'suspend');
 E.lookDone(s,0,[]);assert.ok(s.players[0].exile.includes(suspended));}

// A foretold instant is unavailable on the turn it is hidden and costs its foretell price on a later turn.
{const s=table();lands(s,0,mountain,3);
 const c=put(s,0,{name:'Demon Bolt',type_line:'Instant',mana_cost:'{2}{R}',cmc:3,oracle_text:'Demon Bolt deals 4 damage to target creature or planeswalker.\nForetell {R}',keywords:['Foretell']},'hand');
 const enemy=put(s,1,elf('Bolt victim',3,3));
 E.foretell(s,0,c.id);assert.ok(s.players[0].exile.includes(c));assert.equal(E.exileCastable(s,c),false);
 assert.throws(()=>E.cast(s,0,c.id,enemy.id),/do not have priority/);
 s.turn++;
 assert.equal(E.costFor(s,0,c,enemy.id),'{R}');
 E.cast(s,0,c.id,enemy.id);both(s);assert.ok(s.players[1].graveyard.includes(enemy));}

// Backup gives the target its counter and lends the printed attack trigger for the current turn.
{const s=table();lands(s,0,plains,4);
 const receiver=put(s,0,elf('Backup receiver')),foe=put(s,1,elf('Tapped target'));
 const backup=put(s,0,{...creature('Bola Slinger','{3}{W}',2,2,'Backup 1\nWhenever this creature attacks, tap target artifact or creature an opponent controls.'),keywords:['Backup']},'hand');
 E.cast(s,0,backup.id);both(s);E.targetDone(s,0,receiver.id);both(s);assert.equal(E.pw(receiver),3);
 toCombat(s);E.attack(s,0,[receiver.id]);E.targetDone(s,0,foe.id);both(s);assert.ok(foe.tapped);}

// Fabricate puts Servo artifact creatures onto the battlefield when the token option is chosen.
{const s=table();lands(s,0,forest,4);
 const card=put(s,0,{...creature('Visionary Augmenter','{2}{G}{G}',2,1,'Fabricate 2'),keywords:['Fabricate']},'hand');
 E.cast(s,0,card.id);both(s);both(s);assert.deepEqual(s.pending.ids,['counters','tokens']);
 E.lookDone(s,0,['tokens']);assert.equal(s.players[0].field.filter(c=>c.token&&c.type_line.includes('Artifact Creature')).length,2);}

// A prevention shield absorbs damage across events and does not stop direct life loss.
{const s=table();lands(s,0,plains,1);lands(s,0,mountain,3);lands(s,0,swamp,1);
 const salve=put(s,0,{name:'Healing Salve',type_line:'Instant',mana_cost:'{W}',oracle_text:'Choose one —\n• Target player gains 3 life.\n• Prevent the next 3 damage that would be dealt to any target this turn.'},'hand');
 E.cast(s,0,salve.id,'player1',null,{mode:1});both(s);
 const ping=()=>{const bolt=put(s,0,{name:'Damage test',type_line:'Instant',mana_cost:'{R}',oracle_text:'Damage test deals 2 damage to any target.'},'hand');E.cast(s,0,bolt.id,'player1');both(s);};
 ping();assert.equal(s.players[1].life,20);assert.equal(s.players[1].preventDamage.n,1);
 const drain=put(s,0,{name:'Life-loss test',type_line:'Instant',mana_cost:'{B}',oracle_text:'Target opponent loses 1 life.'},'hand');
 E.cast(s,0,drain.id,'player1');both(s);assert.equal(s.players[1].life,19);assert.equal(s.players[1].preventDamage.n,1);
 ping();assert.equal(s.players[1].life,18);}

// Jace Beleren's loyalty abilities all resolve automatically.
{const s=table();lands(s,0,island,3);
 const j=put(s,0,{name:'Jace Beleren',type_line:'Legendary Planeswalker — Jace',mana_cost:'{1}{U}{U}',cmc:3,loyalty:'3',
 oracle_text:'+2: Each player draws a card.\n−1: Target player draws a card.\n−10: Target player mills twenty cards.'},'hand');
 assert.equal(E.support(j).byHandParts,false);
 E.cast(s,0,j.id);both(s);E.activate(s,0,j.id,0);both(s);
 assert.equal(j.counters.loyalty,5);assert.equal(s.players[0].hand.length,1);assert.equal(s.players[1].hand.length,1);}

// Sacrifice kicker costs are paid on casting and add a separate target.
{const s=table();lands(s,0,mountain,4);
 const recruit=put(s,0,goblin()),enemy=put(s,1,elf('Barrage target',4,4));
 const c=put(s,0,{name:'Goblin Barrage',type_line:'Sorcery',mana_cost:'{3}{R}',cmc:4,
 oracle_text:'Kicker—Sacrifice an artifact or Goblin.\nGoblin Barrage deals 4 damage to target creature. If this spell was kicked, it also deals 4 damage to target player or planeswalker.'},'hand');
 assert.throws(()=>E.cast(s,0,c.id,[enemy.id,'player1'],null,{kicked:true,kickSac:enemy.id}),/sacrifice for kicker/);
 E.cast(s,0,c.id,[enemy.id,'player1'],null,{kicked:true,kickSac:recruit.id});
 assert.ok(s.players[0].graveyard.includes(recruit));both(s);assert.ok(s.players[1].graveyard.includes(enemy));assert.equal(s.players[1].life,16);}

// Kicker grants abilities for as long as the kicked permanent remains on the battlefield.
{const s=table();lands(s,0,island,5);
 const c=put(s,0,{...creature('Faerie Squadron','{U}',1,1,'Kicker {3}{U}\nIf this creature was kicked, it enters with two +1/+1 counters on it and with flying.'),keywords:['Kicker']},'hand');
 E.cast(s,0,c.id,null,null,{kicked:true});both(s);assert.equal(E.pw(c),3);assert.ok(E.has(c,'flying'));}

// Teamwork taps selected creatures and keeps a multi-target mode's targets distinct from the other mode.
{const s=table();lands(s,0,forest,2);
 const fighter=put(s,0,elf('Teamwork fighter',3,3)),opponent=put(s,1,elf('Opponent fighter',2,2));
 const c=put(s,0,{name:'Go Nuts!',type_line:'Sorcery',mana_cost:'{1}{G}',cmc:2,keywords:['Teamwork'],
 oracle_text:"Teamwork 3\nChoose one. If this spell was cast using teamwork, choose both instead.\n• Put a +1/+1 counter on target creature.\n• Target creature you control fights target creature an opponent controls."},'hand');
 assert.throws(()=>E.cast(s,0,c.id,[fighter.id,fighter.id,opponent.id],null,{mode:[0,1]}),/Choose/);
 assert.throws(()=>E.cast(s,0,c.id,[fighter.id,fighter.id,opponent.id],null,{mode:[0,1],kicked:true,team:[opponent.id]}),/total power/);
 E.cast(s,0,c.id,[fighter.id,fighter.id,opponent.id],null,{mode:[0,1],kicked:true,team:[fighter.id]});
 assert.ok(fighter.tapped);both(s);assert.equal(E.pw(fighter),4);assert.equal(fighter.damage,2);assert.ok(s.players[1].graveyard.includes(opponent));}

// An additional discard cost can turn a sorcery into a Madness cast with another spell on stack.
{const s=table();lands(s,0,swamp,1);
 const alms=put(s,0,{name:'Alms of the Vein',type_line:'Sorcery',mana_cost:'{2}{B}',cmc:3,keywords:['Madness'],oracle_text:'Target opponent loses 3 life and you gain 3 life.\nMadness {B}'},'hand');
 const outlet=put(s,0,{name:'Discard outlet',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'As an additional cost to cast this spell, discard a card.\nDraw a card.'},'hand');
 assert.notEqual(E.support(alms).kind,'manual');
 E.cast(s,0,outlet.id,null,null,{extra:alms.id});
 assert.ok(s.players[0].exile.includes(alms));both(s);assert.equal(s.pending.kindName,'madness');
 assert.equal(E.costFor(s,0,alms,'player1',{offer:true}),'{B}');
 E.cast(s,0,alms.id,'player1',null,{offer:true});both(s);
 assert.equal(s.players[0].life,23);assert.equal(s.players[1].life,17);
 assert.ok(s.players[0].graveyard.includes(alms));assert.equal(s.stack[0].card,outlet);
}

// Retrace discards a land and the spell is available from the graveyard after resolution.
{const s=table();lands(s,0,mountain,1);
 const jab=put(s,0,{name:'Flame Jab',type_line:'Sorcery',mana_cost:'{R}',cmc:1,keywords:['Retrace'],oracle_text:'Flame Jab deals 1 damage to any target.\nRetrace'},'graveyard');
 const card=put(s,0,elf('Nonland discard'),'hand'), landCard=put(s,0,mountain,'hand');
 assert.throws(()=>E.cast(s,0,jab.id,'player1',null,{grave:'retrace',extra:card.id}),/land card/);
 E.cast(s,0,jab.id,'player1',null,{grave:'retrace',extra:landCard.id});both(s);
 assert.equal(s.players[1].life,19);assert.ok(s.players[0].graveyard.includes(jab));
 assert.ok(s.players[0].graveyard.includes(landCard));assert.ok(s.players[0].hand.includes(card));
}

// Jump-start exiles the card as it resolves.
{const s=table();lands(s,0,island,2);
 const idea=put(s,0,{name:'Radical Idea',type_line:'Instant',mana_cost:'{1}{U}',cmc:2,keywords:['Jump'],oracle_text:'Draw a card.\nJump-start'},'graveyard');
 const card=put(s,0,elf('Jump-start discard'),'hand');
 E.cast(s,0,idea.id,null,null,{grave:'jumpstart',extra:card.id});both(s);
 assert.ok(s.players[0].exile.includes(idea));assert.ok(s.players[0].graveyard.includes(card));
 assert.equal(s.players[0].hand.length,1);
}

// Escape pays its alternative mana cost and exactly two other cards, then applies the counters.
{const s=table();lands(s,0,forest,1);
 const bear=put(s,0,{...creature('Escaped Bear','{3}{G}',2,2,'Escape—{G}, Exile two other cards from your graveyard.\nThis creature escapes with two +1/+1 counters on it.'),keywords:['Escape']},'graveyard');
 const a=put(s,0,elf('First escape cost'),'graveyard'),b=put(s,0,elf('Second escape cost'),'graveyard');
 assert.equal(E.costFor(s,0,bear,null,{grave:'escape'}),'{G}');
 assert.throws(()=>E.cast(s,0,bear.id,null,null,{grave:'escape',extra:[a.id,a.id]}),/2 other graveyard cards/);
 E.cast(s,0,bear.id,null,null,{grave:'escape',extra:[a.id,b.id]});both(s);
 assert.deepEqual(s.players[0].exile,[a,b]);assert.ok(s.players[0].field.includes(bear));assert.equal(E.pw(bear),4);
}

// Cleanup finishes all discards before offering Madness.
{const s=table();s.phase='discard';lands(s,0,swamp,1);
 const alms=put(s,0,{name:'Alms of the Vein',type_line:'Sorcery',mana_cost:'{2}{B}',cmc:3,keywords:['Madness'],oracle_text:'Target opponent loses 3 life and you gain 3 life.\nMadness {B}'},'hand');
 for(let i=0;i<8;i++)put(s,0,swamp,'hand');
 E.discard(s,0,alms.id);assert.equal(s.phase,'discard');assert.equal(s.stack.length,0);
 E.discard(s,0,s.players[0].hand[0].id);assert.equal(s.phase,'cleanup-priority');both(s);
 assert.equal(s.pending.kindName,'madness');E.lookDone(s,0,[]);
 assert.ok(s.players[0].graveyard.includes(alms));both(s);assert.equal(s.active,1);
}

// The opponent can pay an alternative graveyard cost as part of its main-phase plan.
{const s=table();s.active=s.priority=1;s.mode='bot';lands(s,1,island,2);
 const idea=put(s,1,{name:'Radical Idea',type_line:'Instant',mana_cost:'{1}{U}',cmc:2,keywords:['Jump'],oracle_text:'Draw a card.\nJump-start'},'graveyard');
 const card=put(s,1,elf('Bot discard'),'hand');
 assert.equal(E.bot(s),true);assert.ok(s.players[1].graveyard.includes(card));
 assert.equal(s.stack.at(-1)?.card,idea);both(s);assert.ok(s.players[1].exile.includes(idea));
}

// Living weapon and For Mirrodin are separate triggers with different creature tokens.
{const s=table();lands(s,0,mountain,4);
 const husk=put(s,0,{name:'Flayer Husk',type_line:'Artifact — Equipment',mana_cost:'{1}',keywords:['Living weapon'],oracle_text:'Living weapon\nEquipped creature gets +1/+1.\nEquip {2}'},'hand');
 const fist=put(s,0,{name:'Barbed Batterfist',type_line:'Artifact — Equipment',mana_cost:'{1}{R}',keywords:['For Mirrodin!'],oracle_text:'For Mirrodin!\nEquipped creature gets +1/-1.\nEquip {1}'},'hand');
 E.cast(s,0,husk.id);both(s);assert.equal(s.players[0].field.filter(c=>c.token).length,0);both(s);
 const germ=s.players[0].field.find(c=>c.id===husk.attachedTo);assert.equal(germ.type_line,'Token Creature — Phyrexian Germ');assert.equal(E.tg(germ),1);
 E.cast(s,0,fist.id);both(s);both(s);
 const rebel=s.players[0].field.find(c=>c.id===fist.attachedTo);assert.equal(rebel.type_line,'Token Creature — Rebel');assert.equal(E.pw(rebel),3);
}

// Modular transfers the counters present at death onto a chosen artifact creature.
{const s=table();lands(s,0,mountain,2);
 const modular=put(s,0,{...creature('Arcbound Prototype','{1}',0,0,'Modular 2','Artifact Creature — Construct'),keywords:['Modular']},'hand');
 const machine=put(s,1,creature('Artifact creature','{2}',2,2,'','Artifact Creature — Golem'));
 const regular=put(s,0,elf('Regular creature'));
 E.cast(s,0,modular.id);both(s);assert.equal(E.pw(modular),2);modular.counters['+1/+1']++;
 const burn=put(s,0,{name:'Modular test burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Modular test burn deals 3 damage to target creature.'},'hand');
 E.cast(s,0,burn.id,modular.id);both(s);
 assert.ok(s.players[0].graveyard.includes(modular));assert.deepEqual(s.pending.ids,[machine.id]);
 assert.throws(()=>E.targetDone(s,0,regular.id),/highlighted target/);E.targetDone(s,0,machine.id);both(s);assert.equal(E.pw(machine),5);
}

// A permanent can return from its owner's graveyard, even if it was controlled by an opponent.
{const s=table();lands(s,0,mountain,1);
 const spirit=put(s,1,creature('Returning Spirit','{1}',1,1,'When Returning Spirit dies, return it to its owner’s hand.'),'field',{owner:0});
 const burn=put(s,0,{name:'Return test burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Return test burn deals 1 damage to target creature.'},'hand');
 E.cast(s,0,burn.id,spirit.id);both(s);assert.ok(s.players[0].graveyard.includes(spirit));both(s);
 assert.ok(s.players[0].hand.includes(spirit));
}

// Blocks triggers wait for the declaration and apply before combat damage.
{const s=table();
 const attacker=put(s,0,elf('Blocked attacker',2,2));
 const defender=put(s,1,creature('Shu Defender','{2}{W}',2,2,'Whenever Shu Defender blocks, Shu Defender gets +0/+2 until end of turn.'));
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);
 E.block(s,1,{[attacker.id]:[defender.id]});assert.equal(E.tg(defender),2);both(s);assert.equal(E.tg(defender),4);
}

// A defender-specific attack restriction is checked before tapping the attacker.
{const s=table();const monster=put(s,0,creature('Sea Monster','{4}{U}{U}',6,6,"Sea Monster can't attack unless defending player controls an Island."));
 toCombat(s);assert.equal(E.canAttack(monster,s.players[1]),false);
 assert.throws(()=>E.attack(s,0,[monster.id]),/Invalid attacker/);assert.equal(monster.tapped,false);
 lands(s,1,island,1);E.attack(s,0,[monster.id]);assert.equal(s.defOf[monster.id],1);
}

// Opponents' lands are counted when the land enters.
for(const n of [7,8]){const s=table();lands(s,1,island,n);
 const fen=put(s,0,{name:'Turbulent Fen',type_line:'Land',oracle_text:'Turbulent Fen enters tapped unless your opponents control eight or more lands.\n{T}: Add {U} or {B}.'},'hand');
 E.land(s,0,fen.id);assert.equal(fen.tapped,n<8);
}

// Aftermath uses the back face's timing and cost only from the graveyard.
{const s=table();lands(s,0,forest,3);lands(s,0,island,4);
 const split=put(s,0,{name:'Spring // Mind',layout:'split',type_line:'Sorcery // Instant',cmc:9,keywords:['Aftermath'],card_faces:[
  {name:'Spring',type_line:'Sorcery',mana_cost:'{2}{G}',oracle_text:'Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'},
  {name:'Mind',type_line:'Instant',mana_cost:'{4}{U}{U}',oracle_text:'Aftermath\nDraw two cards.'}
 ]},'hand');
 assert.equal(E.graveCasting(s,0,split,'aftermath'),null);
 assert.throws(()=>E.cast(s,0,split.id,null,null,{face:1}),/one face/);
 E.cast(s,0,split.id);both(s);if(s.pending)E.lookDone(s,0,[]);
 assert.ok(s.players[0].graveyard.includes(split));const view=E.graveCasting(s,0,split,'aftermath');
 assert.equal(E.costOf(view),'{4}{U}{U}');assert.throws(()=>E.cast(s,0,split.id,null,null,{grave:'aftermath'}),/required colors/);
 assert.equal(split.face,0);for(const mana of s.players[0].field)mana.tapped=false;
 s.active=s.priority=1;s.phase='upkeep';E.pass(s,1);
 const before=s.players[0].hand.length;E.cast(s,0,split.id,null,null,{grave:'aftermath'});both(s);
 assert.ok(s.players[0].exile.includes(split));assert.equal(split.face,0);assert.equal(s.players[0].hand.length,before+2);
}

// Combat damage from an Assassin enables Freerunning, and a shared Rogue type enables Prowl.
{const s=table();lands(s,0,swamp,4);
 const attacker=put(s,0,creature('Assassin Rogue','{1}{B}',2,2,'','Creature — Assassin Rogue'));
 const runner=put(s,0,{...creature('Merciless Harlequin','{4}{B}',2,1,'Freerunning {1}{B}'),keywords:['Freerunning']},'hand');
 const theft=put(s,0,{name:'Morsel Theft',type_line:'Kindred Sorcery — Rogue',mana_cost:'{2}{B}{B}',keywords:['Prowl'],oracle_text:'Prowl {1}{B}\nTarget player loses 3 life and you gain 3 life. If this spell’s prowl cost was paid, draw a card.'},'hand');
 assert.throws(()=>E.cast(s,0,runner.id,null,null,{alt:'freerunning'}),/alternative casting cost/);
 assert.equal(E.canAlt(s,0,theft,'prowl'),false);
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{});both(s);both(s);
 assert.equal(s.phase,'main2');assert.ok(E.canAlt(s,0,runner,'freerunning'));assert.ok(E.canAlt(s,0,theft,'prowl'));
 E.cast(s,0,runner.id,null,null,{alt:'freerunning'});both(s);assert.ok(s.players[0].field.includes(runner));
 const before=s.players[0].hand.length;
 E.cast(s,0,theft.id,'player1',null,{alt:'prowl'});both(s);
 assert.equal(s.players[0].hand.length,before);assert.equal(s.players[0].life,23);assert.equal(s.players[1].life,15);
 s.turn++;assert.equal(E.canAlt(s,0,theft,'prowl'),false);
}

// Ninjutsu can replace a first striker before the regular combat damage step.
{const s=table();lands(s,0,island,2);
 const striker=put(s,0,creature('First striker','{2}{W}',2,2,'First strike'));
 const ninja=put(s,0,{...creature('Ninja of the Deep Hours','{3}{U}',2,2,'Ninjutsu {1}{U}\nWhenever this creature deals combat damage to a player, you may draw a card.','Creature — Human Ninja'),keywords:['Ninjutsu']},'hand');
 toCombat(s);E.attack(s,0,[striker.id]);both(s);assert.equal(E.ninjutsuChoices(s,0,ninja).length,0);
 E.block(s,1,{});both(s);assert.equal(s.phase,'first-strike-priority');assert.equal(s.players[1].life,18);
 E.ninjutsu(s,0,ninja.id,striker.id);assert.ok(s.players[0].hand.includes(striker));assert.ok(s.players[0].hand.includes(ninja));
 both(s);assert.ok(ninja.tapped);assert.ok(s.attackers.includes(ninja.id));both(s);
 assert.equal(s.players[1].life,16);assert.ok(s.players[0].field.includes(ninja));
}

// Commander ninjutsu uses its ability cost and preserves commander damage and the Ninja trigger.
{const s=table();lands(s,0,island,1);lands(s,0,swamp,1);
 const lurker=put(s,0,elf('Unblocked Elf',1,1));
 const yuriko=put(s,0,{...creature("Yuriko, the Tiger's Shadow",'{1}{U}{B}',1,3,
 "Commander ninjutsu {U}{B}\nWhenever a Ninja you control deals combat damage to a player, reveal the top card of your library and put that card into your hand. Each opponent loses life equal to that card's mana value.",'Legendary Creature — Human Ninja'),keywords:['Commander ninjutsu']},'commandZone',{isCommander:true,commandCasts:4});
 const revealed=s.players[0].library[0];revealed.cmc=5;
 toCombat(s);E.attack(s,0,[lurker.id]);both(s);E.block(s,1,{});
 E.ninjutsu(s,0,yuriko.id,lurker.id);both(s);assert.equal(yuriko.commandCasts,4);
 both(s);assert.equal(s.players[1].commanderDamage[yuriko.id],1);assert.equal(s.players[1].life,19);
 both(s);assert.equal(s.players[1].life,14);assert.ok(s.players[0].hand.includes(revealed));
}

// Prototype uses its alternative characteristics until the permanent changes zones.
{const s=table();lands(s,0,forest,4);lands(s,0,mountain,1);
 const proto=put(s,0,{...creature('Boulderbranch Golem','{7}',6,5,'Prototype {3}{G} — 3/3\nWhen this creature enters, you gain life equal to its power.','Artifact Creature — Golem'),cmc:7,layout:'prototype',keywords:['Prototype']},'hand');
 const burn=put(s,0,{name:'Prototype test burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Prototype test burn deals 3 damage to target creature.'},'hand');
 assert.equal(E.costFor(s,0,proto,null,{alt:'prototype'}),'{3}{G}');
 E.cast(s,0,proto.id,null,null,{alt:'prototype'});assert.equal(s.stack[0].card.cmc,4);both(s);
 assert.equal(E.pw(proto),3);assert.equal(s.players[0].life,23);
 E.cast(s,0,burn.id,proto.id);both(s);
 assert.ok(s.players[0].graveyard.includes(proto));assert.equal(proto.cmc,7);assert.equal(E.costOf(proto),'{7}');assert.equal(proto.power,'6');
}

// Prototype is also an available presentation for an offered cast.
{const s=table();
 const warplow=put(s,0,{...creature('Goring Warplow','{6}',5,4,'Prototype {1}{B} — 1/1\nDeathtouch','Artifact Creature — Construct'),cmc:6,layout:'prototype',keywords:['Prototype','Deathtouch']},'exile');
 s.pending={kind:'look',mode:'castOffer',controller:0,card:warplow.id,kindName:'cascade',cap:6,ids:[],skipped:[],rest:[]};
 assert.equal(E.offerFaces(s,0,warplow).length,2);
 E.cast(s,0,warplow.id,null,null,{offer:true,alt:'prototype'});both(s);
 assert.ok(E.has(warplow,'deathtouch'));assert.equal(E.tg(warplow),1);
}

// A face-down cast uses three mana and turns face up without leaving the battlefield.
{const s=table();lands(s,0,forest,5);lands(s,0,island,1);
 const big=put(s,0,{...creature('Megamorph test creature','{6}{G}',4,5,'Megamorph {1}{G}\nWhen this creature is turned face up, draw a card.'),keywords:['Megamorph']},'hand');
 E.cast(s,0,big.id,null,null,{faceDown:true});
 assert.equal(big.name,'Face-down creature');assert.equal(big.cmc,0);assert.equal(E.costOf(big),'');
 assert.equal(s.players[0].field.filter(c=>c.tapped).length,3);both(s);
 const entry=big.entrySerial;big.damage=1;big.counters={'+1/+1':2};
 const before=s.players[0].hand.length;
 E.turnFaceUp(s,0,big.id);
 assert.equal(big.name,'Megamorph test creature');assert.equal(big.entrySerial,entry);assert.equal(big.damage,1);
 assert.equal(E.pw(big),7);assert.equal(s.players[0].hand.length,before);both(s);assert.equal(s.players[0].hand.length,before+1);
}

// Disguise has ward while face down and loses it on turning face up.
{const s=table();lands(s,0,plains,4);
 const disguise=put(s,0,{...creature('Disguise test creature','{3}{W}',3,2,'Disguise {W}'),keywords:['Disguise']},'hand');
 E.cast(s,0,disguise.id,null,null,{faceDown:true});both(s);assert.equal(E.kwN(disguise,'ward'),2);
 E.turnFaceUp(s,0,disguise.id);assert.equal(E.kwN(disguise,'ward'),0);assert.equal(E.pw(disguise),3);assert.equal(s.stack.length,0);
}

// A face-down spell reveals its real card on its way to the graveyard when countered.
{const s=table();lands(s,0,forest,3);lands(s,1,island,2);
 const morph=put(s,0,{...creature('Morph test creature','{4}{G}',4,4,'Morph {G}'),keywords:['Morph']},'hand');
 const counter=put(s,1,{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',oracle_text:'Counter target spell.'},'hand');
 E.cast(s,0,morph.id,null,null,{faceDown:true});E.pass(s,0);E.cast(s,1,counter.id,morph.id);both(s);
 assert.ok(s.players[0].graveyard.includes(morph));assert.equal(morph.name,'Morph test creature');assert.equal(morph.hiddenFace,undefined);
}

// Manifest dread puts the chosen card down and only the other card into the graveyard.
{const s=table();lands(s,0,forest,4);
 const spell=put(s,0,{name:'Manifest Dread',type_line:'Sorcery',mana_cost:'{1}{G}',keywords:['Manifest','Manifest dread'],oracle_text:'Manifest dread.'},'hand');
 const first=put(s,0,creature('Manifested Elf','{1}{G}',3,3,'When this creature enters, draw a card.'),'library');
 const other=put(s,0,forest,'library');s.players[0].library=[first,other,...s.players[0].library.filter(c=>c!==first&&c!==other)];
 E.cast(s,0,spell.id);both(s);
 assert.deepEqual(s.pending.ids,[first.id,other.id]);assert.throws(()=>E.lookDone(s,0,[]),/permitted number/);
 E.lookDone(s,0,[first.id]);assert.ok(s.players[0].graveyard.includes(other));assert.equal(first.faceDownMode,'manifest');assert.equal(E.pw(first),2);
 const handSize=s.players[0].hand.length;E.turnFaceUp(s,0,first.id,'mana');
 assert.equal(E.pw(first),3);assert.equal(first.name,'Manifested Elf');assert.equal(s.players[0].hand.length,handSize);
}

// The cloaked card gains ward and the entering Equipment attaches before the next check.
{const s=table();lands(s,0,island,3);
 const coat=put(s,0,{name:'Cryptic Coat',type_line:'Artifact — Equipment',mana_cost:'{2}{U}',keywords:['Cloak'],oracle_text:"When this Equipment enters, cloak the top card of your library, then attach this Equipment to it.\nEquipped creature gets +1/+0 and can't be blocked.\n{1}{U}: Return this Equipment to its owner's hand."},'hand');
 const blank=put(s,0,island,'library');s.players[0].library=[blank];
 E.cast(s,0,coat.id);both(s);assert.equal(coat.attachedTo,blank.id);assert.equal(E.kwN(blank,'ward'),2);
 assert.equal(E.pw(blank),3);assert.ok(E.has(blank,'unblockable'));assert.deepEqual(E.turnUpOptions(s,0,blank),[]);
}

// Both X symbols are paid. Onslaught adds the counters only after all choices.
{const s=table();lands(s,0,forest,5);
 const spell=put(s,0,{name:"Valgavoth's Onslaught",type_line:'Sorcery',mana_cost:'{X}{X}{G}',keywords:['Manifest','Manifest dread'],
  oracle_text:'Manifest dread X times, then put X +1/+1 counters on each of those creatures.'},'hand');
 const cards=Array.from({length:4},(_,i)=>put(s,0,elf('Onslaught '+i),'library'));s.players[0].library=cards.slice();
 assert.equal(E.costFor(s,0,spell,null,{x:2}),'{2}{2}{G}');
 E.cast(s,0,spell.id,null,null,{x:2});both(s);
 E.lookDone(s,0,[cards[0].id]);assert.equal(E.pw(cards[0]),2);
 E.lookDone(s,0,[cards[2].id]);assert.equal(E.pw(cards[0]),4);assert.equal(E.pw(cards[2]),4);
 assert.ok(s.players[0].graveyard.includes(cards[1]));assert.ok(s.players[0].graveyard.includes(cards[3]));
}

// A spell cast from its own graveyard still requires distinct cards of the specified type.
{const s=table();lands(s,0,island,3);
 const ruinator=put(s,0,{...creature('Skaab Ruinator','{1}{U}{U}',5,6,'As an additional cost to cast this spell, exile three creature cards from your graveyard.\nFlying\nYou may cast this card from your graveyard.','Creature — Zombie Horror'),keywords:['Flying']},'graveyard');
 const fodder=Array.from({length:3},(_,i)=>put(s,0,elf('Ruinator fodder '+i),'graveyard'));
 const landCard=put(s,0,island,'graveyard'),ids=fodder.map(c=>c.id);
 assert.deepEqual(E.extraChoices(s,0,ruinator,{grave:'native'}),ids);
 assert.throws(()=>E.cast(s,0,ruinator.id,null,null,{grave:'native',extra:[ids[0],ids[1],landCard.id]}),/eligible graveyard cards/);
 assert.ok(s.players[0].field.every(c=>!c.tapped));assert.equal(s.players[0].exile.length,0);
 E.cast(s,0,ruinator.id,null,null,{grave:'native',extra:ids});both(s);
 assert.ok(s.players[0].field.includes(ruinator));assert.deepEqual(s.players[0].exile,fodder);assert.ok(s.players[0].graveyard.includes(landCard));
}

// The graveyard permission is rechecked against the current battlefield.
{const s=table();lands(s,0,swamp,1);
 const crawler=put(s,0,creature('Gravecrawler','{B}',2,1,"This creature can't block.\nYou may cast this card from your graveyard as long as you control a Zombie.",'Creature — Zombie'),'graveyard');
 assert.throws(()=>E.cast(s,0,crawler.id,null,null,{grave:'native'}),/graveyard casting cost/);
 put(s,0,creature('Other Zombie','{B}',1,1,'','Creature — Zombie'));
 E.cast(s,0,crawler.id,null,null,{grave:'native'});both(s);assert.ok(s.players[0].field.includes(crawler));
}

// Level up adds counters on resolution and replaces only the level band's characteristics.
{const s=table();lands(s,0,plains,8);
 const student=put(s,0,{...creature('Student of Warfare','{W}',1,1,'Level up {W}\nLEVEL 2-6\n3/3\nFirst strike\nLEVEL 7+\n4/4\nDouble strike','Creature — Human Knight'),layout:'leveler',keywords:['Level Up','First strike','Double strike']},'hand');
 E.cast(s,0,student.id);both(s);assert.equal(E.pw(student),1);
 for(let i=1;i<=7;i++){
  const ability=E.support(student).abilities.findIndex(a=>a.effects[0].t==='levelUp');
  E.activate(s,0,student.id,ability);assert.equal(student.counters?.level||0,i-1);both(s);
  assert.equal(student.counters.level,i);
  assert.equal(E.pw(student),i===7?4:i>=2?3:1);
 }
 assert.ok(E.has(student,'double strike'));assert.equal(E.has(student,'first strike'),false);
 s.active=1;assert.equal(E.canActivate(s,0,student,0),false);
}

// Protection on a leveler follows the current level and removes an illegal attachment.
{const s=table();const hydra=put(s,0,{...creature('Hexdrinker','{G}',2,1,'Level up {1}\nLEVEL 3-7\n4/4\nProtection from instants\nLEVEL 8+\n6/6\nProtection from everything'),layout:'leveler',keywords:['Level Up','Protection']});
 const gear=put(s,0,{name:'Equipment',type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:'Equipped creature gets +1/+1.\nEquip {1}'},'field',{attachedTo:hydra.id});
 const bolt=put(s,1,{name:'Burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Burn deals 3 damage to target creature.'},'hand');
 hydra.counters={level:3};E.check(s);assert.ok(!E.targets(s,1,bolt).includes(hydra.id));assert.equal(E.pw(hydra),5);
 hydra.counters.level=8;E.check(s);assert.equal(gear.attachedTo,null);assert.equal(E.pw(hydra),6);
}

// A Case rechecks its condition when its end-step trigger resolves and then unlocks its rules.
{const s=table();lands(s,0,forest,6);
 const card=put(s,0,{name:'Case of the Locked Hothouse',type_line:'Enchantment — Case',mana_cost:'{3}{G}',layout:'case',keywords:['Solved'],
  oracle_text:'You may play an additional land on each of your turns.\nTo solve — You control seven or more lands.\nSolved — You may look at the top card of your library any time, and you may play lands and cast creature and enchantment spells from the top of your library.'},'hand');
 const first=put(s,0,forest,'hand'),second=put(s,0,forest,'hand'),top=s.players[0].library[0];
 E.land(s,0,first.id);assert.equal(E.landPlaysRemaining(s.players[0]),0);
 E.cast(s,0,card.id);both(s);assert.equal(E.landPlaysRemaining(s.players[0]),1);
 E.land(s,0,second.id);assert.equal(E.landPlaysRemaining(s.players[0]),0);
 assert.equal(E.visibleTop(s,0),null);
 s.phase='main2';both(s);assert.equal(s.phase,'end');assert.equal(s.stack.length,1);
 const removed=s.players[0].field.splice(0,2);both(s);assert.equal(card.caseSolved,undefined);
 s.players[0].field.push(...removed);s.phase='main2';both(s);both(s);
 assert.equal(card.caseSolved,true);assert.equal(E.visibleTop(s,0),top);
}

// Attack-step spells are available only to a player attacked in that step.
{const s=table();lands(s,1,forest,1);
 const attacker=put(s,0,elf('Fog attacker',4,4));
 const fog=put(s,1,{name:'Heavy Fog',type_line:'Instant',mana_cost:'{G}',oracle_text:"Cast this spell only during the declare attackers step and only if you've been attacked this step.\nPrevent all damage that would be dealt to you this turn by attacking creatures."},'hand');
 assert.equal(E.canCastNow(s,1,fog),false);
 toCombat(s);E.attack(s,0,[attacker.id]);E.pass(s,0);
 assert.equal(E.canCastNow(s,1,fog),true);E.cast(s,1,fog.id);both(s);both(s);
 E.block(s,1,{});assert.equal(E.canCastNow(s,1,fog),false);both(s);assert.equal(s.players[1].life,20);
}

// A flash surcharge applies outside normal timing, and only the second spell gets the discount.
{const s=table();lands(s,0,plains,7);
 const rout=put(s,0,{name:'Rout',type_line:'Sorcery',mana_cost:'{3}{W}{W}',oracle_text:'You may cast this spell as though it had flash if you pay {2} more to cast it.\nDestroy all creatures. They can’t be regenerated.'},'hand');
 assert.equal(E.costFor(s,0,rout,null),'{3}{W}{W}');
 s.active=1;assert.equal(E.canCastNow(s,0,rout),true);assert.equal(E.costFor(s,0,rout,null),'{3}{W}{W}{2}');
 const bell=put(s,0,creature('Bell-Ringer','{1}{W}',1,1,'The second spell you cast each turn costs {1} less to cast.'));
 const cast=()=>E.cast(s,0,put(s,0,{name:'Zero',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand').id);
 s.active=0;cast();both(s);assert.equal(E.costFor(s,0,rout,null),'{2}{W}{W}');
 cast();both(s);assert.equal(E.costFor(s,0,rout,null),'{3}{W}{W}');
}

// Mayhem is available only for a card actually discarded during the current turn.
{const s=table();lands(s,0,mountain,2);
 const bolt=put(s,0,{name:"Electro's Bolt",type_line:'Instant',mana_cost:'{3}{R}',keywords:['Mayhem'],oracle_text:"Electro's Bolt deals 4 damage to target creature.\nMayhem {1}{R}"},'graveyard');
 const foe=put(s,1,elf('Bolt target',3,3));
 assert.throws(()=>E.cast(s,0,bolt.id,foe.id,null,{grave:'mayhem'}),/graveyard casting cost/);
 s.players[0].hand.push(s.players[0].graveyard.pop());
 const outlet=put(s,0,{name:'Outlet',type_line:'Instant',mana_cost:'{0}',oracle_text:'As an additional cost to cast this spell, discard a card.\nDraw a card.'},'hand');
 E.cast(s,0,outlet.id,null,null,{extra:bolt.id});
 assert.equal(E.costFor(s,0,bolt,foe.id,{grave:'mayhem'}),'{1}{R}');
 E.cast(s,0,bolt.id,foe.id,null,{grave:'mayhem'});both(s);
 assert.ok(s.players[1].graveyard.includes(foe));assert.equal(E.graveCasting(s,0,bolt,'mayhem'),null);
}

// A discarded Mayhem land can be played as the land for the turn.
{const s=table();const site=put(s,0,{name:'Oscorp Industries',type_line:'Land',keywords:['Mayhem'],
 oracle_text:'This land enters tapped.\nWhen this land enters from a graveyard, you lose 2 life.\n{T}: Add {U}, {B}, or {R}.\nMayhem'},'hand');
 const outlet=put(s,0,{name:'Land outlet',type_line:'Instant',mana_cost:'{0}',oracle_text:'As an additional cost to cast this spell, discard a card.\nDraw a card.'},'hand');
 E.cast(s,0,outlet.id,null,null,{extra:site.id});both(s);
 E.land(s,0,site.id);assert.ok(site.tapped);assert.ok(s.players[0].field.includes(site));
 assert.equal(s.players[0].life,20);both(s);assert.equal(s.players[0].life,18);
}

// Harmonize taps at most one creature you control and reduces only the generic mana.
{const s=table();lands(s,0,mountain,1);
 const helper=put(s,0,elf('Harmonize helper',4,4),'field',{sick:true});
 const other=put(s,1,elf('Opposing helper',5,5));
 const spell=put(s,0,{name:'Wild Ride',type_line:'Sorcery',mana_cost:'{R}',keywords:['Harmonize'],oracle_text:'Target creature gets +3/+0 and gains haste until end of turn.\nHarmonize {4}{R}'},'graveyard');
 assert.equal(E.costFor(s,0,spell,helper.id,{grave:'harmonize',harmony:helper.id}),'{R}');
 assert.throws(()=>E.cast(s,0,spell.id,helper.id,null,{grave:'harmonize',harmony:other.id}),/untapped creature/);
 assert.equal(helper.tapped,false);
 E.cast(s,0,spell.id,helper.id,null,{grave:'harmonize',harmony:helper.id});
 assert.ok(helper.tapped);both(s);assert.ok(s.players[0].exile.includes(spell));assert.equal(E.pw(helper),7);
}

// Phyrexian symbols can be paid in mana or life, with Compleated based on the payment made.
for(const withMana of [false,true]){
 const s=table();lands(s,0,forest,1);if(withMana)lands(s,0,island,1);
 const walker=put(s,0,{name:'Compleated test walker',type_line:'Legendary Planeswalker — Test',mana_cost:'{1}{U/P}',cmc:2,keywords:['Compleated'],
  loyalty:'4',oracle_text:'Compleated\n+1: Draw a card.'},'hand');
 const pay=E.payment(s.players[0],E.costOf(walker));assert.equal(pay.lifePaid,withMana?0:2);
 E.cast(s,0,walker.id,null,pay);both(s);
 assert.equal(s.players[0].life,withMana?20:18);assert.equal(walker.counters.loyalty,withMana?4:2);
}

// A two-brid symbol can be paid with either its color or two generic mana.
{const s=table();lands(s,0,forest,1);lands(s,0,mountain,1);
 assert.equal(E.payment(s.players[0],'{2}{2/U}'),null);
 assert.equal(E.payment(s.players[0],'{2/U}').length,2);
 lands(s,0,island,1);assert.equal(E.payment(s.players[0],'{2/U}').length,1);
}

// A creature can supply two different mana symbols with the same tap.
{const s=table();const elder=put(s,0,creature('Nantuko Elder','{2}{G}',1,2,'{T}: Add {C}{G}.'));
 const spell=put(s,0,creature('Mana test','{C}{G}',2,2),'hand');
 assert.deepEqual(E.payment(s.players[0],E.costOf(spell)),[elder.id]);
 E.cast(s,0,spell.id);both(s);assert.ok(s.players[0].field.includes(spell));assert.ok(elder.tapped);
}

// Sacrificing a mana land produces floating mana immediately and consumes the land.
{const s=table();const land=put(s,0,{name:'Havenwood Battleground',type_line:'Land',oracle_text:'This land enters tapped.\n{T}: Add {G}.\n{T}, Sacrifice this land: Add {G}{G}.'});
 const spell=put(s,0,creature('Mana test','{G}{G}',2,2),'hand');
 assert.equal(E.payment(s.players[0],E.costOf(spell)),null);
 E.activate(s,0,land.id,0);assert.equal(s.stack.length,0);assert.ok(s.players[0].graveyard.includes(land));
 assert.equal(s.players[0].pool.length,2);E.cast(s,0,spell.id);both(s);assert.equal(s.players[0].pool.length,0);
}

// A final Saga chapter waits on the stack, then returns the same card as a new permanent.
{const s=table();lands(s,0,forest,2);
 const saga=put(s,0,{name:"Azusa's Many Journeys // Likeness of the Seeker",type_line:'Enchantment — Saga // Enchantment Creature — Human Monk',
  layout:'transform',cmc:2,keywords:['Transform'],card_faces:[
   {name:"Azusa's Many Journeys",type_line:'Enchantment — Saga',mana_cost:'{1}{G}',
    oracle_text:'I — You may play an additional land this turn.\nII — You gain 3 life.\nIII — Exile this Saga, then return it to the battlefield transformed under your control.'},
   {name:'Likeness of the Seeker',type_line:'Enchantment Creature — Human Monk',mana_cost:'',power:'3',toughness:'3',
    oracle_text:'Whenever Likeness of the Seeker becomes blocked, untap up to three lands you control.'}
  ]},'hand');
 E.cast(s,0,saga.id);both(s);
 const entry=saga.entrySerial;saga.counters.lore=2;s.phase='draw';both(s);
 assert.equal(s.stack.length,1);assert.ok(s.players[0].field.includes(saga));assert.equal(saga.face||0,0);
 both(s);assert.equal(saga.face,1);assert.notEqual(saga.entrySerial,entry);assert.equal(E.pw(saga),3);
 assert.equal(saga.counters?.lore,undefined);assert.equal(s.players[0].exile.includes(saga),false);
}

// Increment compares power and toughness both when the spell is cast and when the trigger resolves.
{const s=table();lands(s,0,forest,5);
 const scholar=put(s,0,{...creature('Topiary Lecturer','{2}{G}',1,2,'Increment'),keywords:['Increment']});
 const small=put(s,0,creature('Two-mana creature','{1}{G}',1,1),'hand');
 const large=put(s,0,creature('Three-mana creature','{2}{G}',2,2),'hand');
 E.cast(s,0,small.id);assert.equal(s.stack.length,2);
 scholar.boost=2;both(s);assert.equal(scholar.counters?.['+1/+1'],undefined);
 both(s);scholar.boost=0;E.cast(s,0,large.id);both(s);
 assert.equal(scholar.counters['+1/+1'],1);
}

// Opus distinguishes five mana spent from the printed mana value of the spell.
{const s=table();lands(s,0,mountain,5);
 put(s,0,creature('Thunderdrum Soloist','{3}{R}',2,3,
 'Reach\nOpus — Whenever you cast an instant or sorcery spell, this creature deals 1 damage to each opponent. If five or more mana was spent to cast that spell, this creature deals 3 damage to each opponent instead.'));
 const big=put(s,0,{name:'Practice Opus',type_line:'Instant',mana_cost:'{4}{R}',oracle_text:'Draw a card.'},'hand');
 const free=put(s,0,{...big,name:'Free Opus',id:undefined,owner:undefined,plottedTurn:s.turn-1},'exile');
 E.cast(s,0,free.id);both(s);assert.equal(s.players[1].life,19);both(s);
 E.cast(s,0,big.id);both(s);assert.equal(s.players[1].life,16);
}

// Rampage counts the blockers still blocking when the trigger resolves.
{const s=table();lands(s,0,mountain,1);
 const giant=put(s,0,{...creature('Craw Giant','{4}{G}{G}{G}',6,4,'Trample\nRampage 2'),keywords:['Trample','Rampage']});
 const blockers=Array.from({length:3},(_,i)=>put(s,1,elf('Rampage blocker '+i)));
 const burn=put(s,0,{name:'Rampage test burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Rampage test burn deals 2 damage to target creature.'},'hand');
 toCombat(s);E.attack(s,0,[giant.id]);both(s);E.block(s,1,{[giant.id]:blockers.map(c=>c.id)});
 assert.equal(E.pw(giant),6);E.cast(s,0,burn.id,blockers[0].id);both(s);both(s);
 assert.equal(E.pw(giant),8);assert.equal(E.tg(giant),6);
}

// An Aura's ability can still use its last attachment after the Aura leaves.
{const s=table();lands(s,0,plains,2);lands(s,1,plains,2);
 const ally=put(s,0,elf('Blessed ally'));
 const aura=put(s,0,{name:'Armor of Faith',type_line:'Enchantment — Aura',mana_cost:'{W}',keywords:['Enchant'],
  oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.\n{W}: Enchanted creature gets +0/+1 until end of turn.'},'hand');
 const disenchant=put(s,1,{name:'Disenchant',type_line:'Instant',mana_cost:'{1}{W}',oracle_text:'Destroy target artifact or enchantment.'},'hand');
 E.cast(s,0,aura.id,ally.id);both(s);E.activate(s,0,aura.id,0);E.pass(s,0);
 E.cast(s,1,disenchant.id,aura.id);both(s);assert.equal(E.tg(ally),2);both(s);assert.equal(E.tg(ally),3);
}

// Optional Ally counters let the controller decline or take the counter.
{const s=table();lands(s,0,forest,3);
 const survivor=put(s,0,creature('Oran-Rief Survivalist','{1}{G}',1,1,
  'Whenever this creature or another Ally you control enters, you may put a +1/+1 counter on this creature.','Creature — Human Warrior Ally'),'hand');
 E.cast(s,0,survivor.id);both(s);both(s);assert.deepEqual(s.pending.ids,['put','decline']);
 E.lookDone(s,0,['decline']);assert.equal(E.pw(survivor),1);
 const ally=put(s,0,creature('Second Ally','{G}',1,1,'','Creature — Human Ally'),'hand');
 E.cast(s,0,ally.id);both(s);both(s);E.lookDone(s,0,['put']);assert.equal(E.pw(survivor),2);
}

// Force of Negation exiles the blue card used for payment and the spell it counters.
{const s=table();lands(s,1,mountain,1);
 const force=put(s,0,{name:'Force of Negation',type_line:'Instant',mana_cost:'{1}{U}{U}',
  oracle_text:"If it's not your turn, you may exile a blue card from your hand rather than pay this spell's mana cost.\nCounter target noncreature spell. If that spell is countered this way, exile it instead of putting it into its owner's graveyard."},'hand');
 const pitch=put(s,0,creature('Blue payment','{U}',1,1),'hand');
 const wrong=put(s,0,creature('Wrong payment','{G}',1,1),'hand');
 const draw=put(s,1,{name:'Red instant',type_line:'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'},'hand');
 assert.equal(E.canAlt(s,0,force,'pitch'),false);
 s.active=s.priority=1;E.cast(s,1,draw.id);E.pass(s,1);
 assert.throws(()=>E.cast(s,0,force.id,draw.id,null,{alt:'pitch',extra:wrong.id}),/required color/);
 assert.ok(s.players[0].hand.includes(wrong));assert.ok(s.players[0].hand.includes(pitch));
 E.cast(s,0,force.id,draw.id,null,{alt:'pitch',extra:pitch.id});both(s);
 assert.ok(s.players[0].exile.includes(pitch));assert.ok(s.players[1].exile.includes(draw));
}

// Recurring upkeep costs are paid through an explicit choice each upkeep.
{const s=table();lands(s,0,island,1);
 const c=put(s,0,creature('Recurring upkeep','{2}{U}',2,2,'At the beginning of your upkeep, sacrifice this creature unless you pay {U}.'));
 s.active=s.priority=1;s.phase='end';both(s);both(s);
 assert.equal(s.pending.mode,'payOffer');E.lookDone(s,0,['pay']);
 assert.ok(s.players[0].field.includes(c));assert.ok(s.players[0].field.find(x=>x!==c).tapped);
 s.active=s.priority=1;s.phase='end';both(s);both(s);
 E.lookDone(s,0,[]);assert.ok(s.players[0].graveyard.includes(c));
}

// Each Extort ability resolves separately, and spending white or black is optional.
{const s=table();lands(s,0,plains,1);lands(s,0,swamp,1);
 const guard=put(s,0,{...creature('Basilica Guards','{2}{W}',1,4,'Defender\nExtort\nExtort'),keywords:['Defender','Extort']});
 const spell=put(s,0,creature('Free creature','{0}',1,1),'hand');
 E.cast(s,0,spell.id);assert.equal(s.stack.length,3);
 both(s);assert.equal(s.pending.name,guard.name);E.lookDone(s,0,[]);
 assert.equal(s.players[1].life,20);
 both(s);assert.equal(s.pending.cost,'{W/B}');E.lookDone(s,0,['pay']);
 assert.equal(s.players[0].life,21);assert.equal(s.players[1].life,19);both(s);
 assert.ok(s.players[0].field.includes(spell));
}

// A color watcher triggers for an opponent's spell and can be paid by its controller.
{const s=table();lands(s,0,plains,1);
 put(s,0,{name:'Wooden Sphere',type_line:'Artifact',mana_cost:'{1}',
  oracle_text:'Whenever a player casts a green spell, you may pay {1}. If you do, you gain 1 life.'});
 lands(s,1,forest,1);const spell=put(s,1,creature('Green spell','{G}',1,1),'hand');
 s.active=s.priority=1;E.cast(s,1,spell.id);both(s);
 assert.equal(s.pending.controller,0);E.lookDone(s,0,['pay']);assert.equal(s.players[0].life,21);
}

// Mentor only offers smaller attackers and checks the power again at resolution.
for(const grows of [false,true]){
 const s=table();
 const mentor=put(s,0,{...creature('Hammer Dropper','{2}{R}{W}',5,2,'Mentor'),keywords:['Mentor']});
 const student=put(s,0,elf('Mentor student',2,2));
 const equal=put(s,0,elf('Equal attacker',5,5));put(s,0,elf('Stays home'));
 toCombat(s);E.attack(s,0,[mentor.id,student.id,equal.id]);assert.deepEqual(s.pending.ids,[student.id]);
 E.targetDone(s,0,student.id);if(grows)student.boost=3;
 both(s);assert.equal(student.counters?.['+1/+1']||0,grows?0:1);
}

// Frost Breath still affects its surviving target when the other target leaves.
{const s=table();lands(s,0,island,3);lands(s,1,island,1);
 const first=put(s,1,goblin('First frost target')),second=put(s,1,goblin('Second frost target'));
 const spell=put(s,0,{name:'Frost Breath',type_line:'Instant',mana_cost:'{2}{U}',
  oracle_text:"Tap up to two target creatures. Those creatures don't untap during their controller's next untap step."},'hand');
 const bounce=put(s,1,{name:'Unsummon',type_line:'Instant',mana_cost:'{U}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,spell.id,[first.id,second.id]);E.pass(s,0);E.cast(s,1,bounce.id,first.id);both(s);both(s);
 assert.ok(s.players[1].hand.includes(first));assert.ok(second.tapped&&second.frozen);
}

// Global Sliver bonuses apply to both sides and disappear with their source.
{const s=table();
 const muscle=put(s,0,creature('Muscle Sliver','{1}{G}',1,1,'All Sliver creatures get +1/+1.','Creature — Sliver'));
 const winged=put(s,1,creature('Winged Sliver','{1}{U}',1,1,'All Sliver creatures have flying.','Creature — Sliver'));
 const ally=put(s,0,elf('Ordinary Elf'));
 E.check(s);assert.equal(E.pw(winged),2);assert.equal(E.pw(muscle),2);assert.equal(E.pw(ally),2);
 assert.equal(E.has(muscle,'flying'),true);assert.equal(E.has(ally,'flying'),false);
 s.players[0].field=s.players[0].field.filter(c=>c!==muscle);E.check(s);assert.equal(E.pw(winged),1);
}

// Sacrificing the artifact is the cost, and the damage still goes on the stack.
{const s=table();lands(s,0,forest,3);
 const trap=put(s,0,{name:'Bear Trap',type_line:'Artifact',mana_cost:'{1}',
  oracle_text:'{3}, {T}, Sacrifice this artifact: It deals 3 damage to target creature.'});
 const victim=put(s,1,goblin('Trap target',2,3));
 E.activate(s,0,trap.id,0,victim.id);assert.ok(s.players[0].graveyard.includes(trap));
 assert.ok(s.players[1].field.includes(victim));both(s);assert.ok(s.players[1].graveyard.includes(victim));
}

// The discount still counts creatures that attacked and subsequently left combat.
{const s=table();lands(s,0,mountain,2);
 const a=put(s,0,elf('Attacker A')),b=put(s,0,elf('Attacker B'));
 const target=put(s,1,goblin('Frenzy target',5,5));
 const spell=put(s,0,{name:'Witchstalker Frenzy',type_line:'Instant',mana_cost:'{3}{R}',
  oracle_text:'Witchstalker Frenzy costs {1} less to cast for each creature that attacked this turn.\nWitchstalker Frenzy deals 5 damage to target creature.'},'hand');
 assert.equal(E.costFor(s,0,spell,target.id),'{3}{R}');
 toCombat(s);E.attack(s,0,[a.id,b.id]);s.attackers=[];s.phase='main2';
 assert.equal(E.costFor(s,0,spell,target.id),'{1}{R}');
 E.cast(s,0,spell.id,target.id);both(s);assert.ok(s.players[1].graveyard.includes(target));
}

// Rebel searches can put creatures and Auras onto the battlefield.
for(const useAura of [false,true]){
 const s=table();lands(s,0,swamp,4);
 const recruiter=put(s,0,creature('Blightspeaker','{1}{B}',1,1,
  '{4}, {T}: Search your library for a Rebel permanent card with mana value 3 or less, put it onto the battlefield, then shuffle.',
  'Creature — Human Rebel Cleric'));
 const recruit=put(s,0,creature('Rebel recruit','{2}{B}',2,2,'When this creature enters, you gain 2 life.',
  'Creature — Rebel'),'library',{cmc:3});
 const aura=put(s,0,{name:'Bound in Silence',type_line:'Kindred Enchantment — Rebel Aura',mana_cost:'{2}{W}',cmc:3,
  oracle_text:["Enchant creature","Enchanted creature can't attack or block."].join('\n')},'library');
 put(s,0,creature('Expensive Rebel','{4}{B}',5,5,'','Creature — Rebel'),'library',{cmc:5});
 put(s,0,{name:'Rebel instant',type_line:'Kindred Instant — Rebel',mana_cost:'{B}',cmc:1,oracle_text:'Draw a card.'},'library');
 const protectedTarget=put(s,1,creature('Shrouded creature','{G}',1,1,'Shroud'));
 E.activate(s,0,recruiter.id,0);both(s);assert.deepEqual(s.pending.ids,[recruit.id,aura.id]);
 E.lookDone(s,0,[useAura?aura.id:recruit.id]);
 if(useAura){
  assert.equal(s.pending.mode,'recruitAura');assert.ok(s.pending.ids.includes(protectedTarget.id));
  E.lookDone(s,0,[protectedTarget.id]);assert.equal(aura.attachedTo,protectedTarget.id);
  assert.ok(s.players[0].field.includes(aura));assert.ok(E.has(protectedTarget,'cant-attack'));
 }else{
  assert.ok(s.players[0].field.includes(recruit));assert.equal(recruit.sick,true);assert.equal(s.players[0].life,22);
 }
}

// Land-dependency triggers once and still resolves if an Island appears in response.
{const s=table();
 const fish=put(s,0,creature('Dandân','{U}{U}',4,1,
  'When you control no Islands, sacrifice Dandân.','Creature — Fish'));
 E.check(s);E.check(s);assert.equal(s.stack.length,1);
 put(s,0,island);both(s);assert.ok(s.players[0].graveyard.includes(fish));
}

// A two-creature blocker divides its damage across its assignments once.
{const s=table();
 const first=put(s,0,elf('First attacker',2,2)),second=put(s,0,elf('Second attacker',3,3)),third=put(s,0,elf('Third attacker',1,1));
 const blocker=put(s,1,creature('Wide blocker','{3}{G}',4,7,'This creature can block an additional creature each combat.'));
 const ordinary=put(s,1,elf('Single blocker'));
 toCombat(s);E.attack(s,0,[first.id,second.id,third.id]);both(s);
 assert.throws(()=>E.block(s,1,{[first.id]:ordinary.id,[second.id]:ordinary.id}),/too many/);
 assert.throws(()=>E.block(s,1,{[first.id]:blocker.id,[second.id]:blocker.id,[third.id]:blocker.id}),/too many/);
 E.block(s,1,{[first.id]:blocker.id,[second.id]:blocker.id});both(s);
 assert.ok(s.players[0].graveyard.includes(first));assert.equal(second.damage,2);
 assert.equal(blocker.damage,5);assert.equal(s.players[1].life,19);
}

// Reshape validates its artifact cost and searches against the chosen X.
{const s=table();lands(s,0,island,3);
 const fmt=(name,cost)=>({name,type_line:'Artifact',mana_cost:cost,oracle_text:''});
 const fodder=put(s,0,fmt('Sacrifice artifact','{0}'));
 const plain=put(s,0,elf('Nonartifact'));
 const spell=put(s,0,{name:'Reshape',type_line:'Sorcery',mana_cost:'{X}{U}{U}',
  oracle_text:['As an additional cost to cast this spell, sacrifice an artifact.',
   'Search your library for an artifact card with mana value X or less, put it onto the battlefield, then shuffle.'].join('\n')},'hand');
 const eligible=put(s,0,fmt('One-mana artifact','{1}'),'library',{cmc:1});
 put(s,0,fmt('Two-mana artifact','{2}'),'library',{cmc:2});
 assert.throws(()=>E.cast(s,0,spell.id,null,null,{x:1,extra:plain.id}),/Choose an artifact/);
 assert.ok(s.players[0].field.includes(fodder));assert.ok(s.players[0].hand.includes(spell));
 E.cast(s,0,spell.id,null,null,{x:1,extra:fodder.id});both(s);
 assert.ok(s.players[0].graveyard.includes(fodder));assert.deepEqual(s.pending.ids,[eligible.id]);
 E.lookDone(s,0,[eligible.id]);assert.ok(s.players[0].field.includes(eligible));
}

// Protection sees an artifact as the source even when its activated ability sacrifices it.
{const s=table();lands(s,0,forest,3);
 const trap=put(s,0,{name:'Bear Trap',type_line:'Artifact',mana_cost:'{1}',
  oracle_text:'{3}, {T}, Sacrifice this artifact: It deals 3 damage to target creature.'});
 const warded=put(s,1,creature('Needlebug','{4}',2,2,'Protection from artifacts'));
 const victim=put(s,1,goblin('Trap target',2,3));
 assert.throws(()=>E.activate(s,0,trap.id,0,warded.id),/target/i);
 E.activate(s,0,trap.id,0,victim.id);
 victim.tempKw=['pro:artifact'];both(s);
 assert.ok(s.players[0].graveyard.includes(trap));assert.ok(s.players[1].field.includes(victim));
 assert.equal(victim.damage,0);
}

// A grounded sweep skips flyers, and the wolf checks each blocker's current power.
{const s=table();lands(s,0,mountain,3);
 const wolf=put(s,0,creature('Wandering Wolf','{1}{G}',2,1,
  "Creatures with power less than Wandering Wolf's power can't block it."));
 const flyer=put(s,1,creature('Flyer','{R}',1,2,'Flying'));
 const grounded=put(s,1,goblin('Ground creature',2,2));
 assert.equal(E.canBlock(flyer,wolf),false);assert.equal(E.canBlock(grounded,wolf),true);
 const spell=put(s,0,{name:'Seismic Rupture',type_line:'Sorcery',mana_cost:'{2}{R}',
  oracle_text:'Seismic Rupture deals 2 damage to each creature without flying.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.ok(s.players[1].graveyard.includes(grounded));
 assert.ok(s.players[1].field.includes(flyer));assert.equal(flyer.damage,0);
}

// The creature's owner decides where it goes, then the caster continues with surveil.
{const s=table();s.mode='manual';lands(s,0,island,4);
 const creatureCard=put(s,1,elf('Owned by the other seat'));
 const spell=put(s,0,{name:'Uncharted Voyage',type_line:'Instant',mana_cost:'{3}{U}',
  oracle_text:"Target creature's owner puts it on their choice of the top or bottom of their library. Surveil 1."},'hand');
 E.cast(s,0,spell.id,creatureCard.id);both(s);assert.equal(s.pending.controller,1);
 assert.throws(()=>E.lookDone(s,0,['bottom']),/Nothing to look at/);E.lookDone(s,1,['bottom']);
 assert.equal(s.players[1].library.at(-1),creatureCard);
 assert.equal(s.pending.mode,'surveil');assert.equal(s.pending.controller,0);
 E.lookDone(s,0,[]);assert.equal(s.pending,null);
}

// Aether Gust can move a colored spell on the stack without resolving it.
{const s=table();s.mode='manual';lands(s,0,island,2);lands(s,1,mountain,1);
 const red=put(s,1,{name:'Red Spell',type_line:'Instant',mana_cost:'{R}',oracle_text:'Draw a card.'},'hand');
 const gust=put(s,0,{name:'Aether Gust',type_line:'Instant',mana_cost:'{1}{U}',
  oracle_text:"Choose target spell or permanent that's red or green. Its owner puts it on their choice of the top or bottom of their library."},'hand');
 s.active=s.priority=1;E.cast(s,1,red.id);E.pass(s,1);E.cast(s,0,gust.id,red.id);both(s);
 E.lookDone(s,1,['top']);assert.equal(s.stack.length,0);assert.equal(s.players[1].library[0],red);
 assert.equal(s.players[1].hand.length,0);
}

// Temporary flashback uses the targeted card's own mana cost, including X.
for(const expires of [true,false]){
 const s=table();lands(s,0,island,4);
 const mage=put(s,0,creature('Snapcaster Mage','{1}{U}',2,1,
  ['Flash','When Snapcaster Mage enters, target instant or sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost.'].join('\n')),'hand');
 const draw=put(s,0,{name:'Flashback test draw',type_line:'Sorcery',mana_cost:'{X}{U}',oracle_text:'Draw X cards.'},'graveyard');
 assert.equal(E.graveCasting(s,0,draw,'granted-flashback'),null);
 E.cast(s,0,mage.id);both(s);E.targetDone(s,0,draw.id);both(s);
 assert.equal(E.graveCasting(s,0,draw,'granted-flashback'),draw);
 if(expires){
  s.phase='end';both(s);
  assert.equal(E.graveCasting(s,0,draw,'granted-flashback'),null);
 }else{
  const before=s.players[0].hand.length;
  E.cast(s,0,draw.id,null,null,{grave:'granted-flashback',x:1});both(s);
  assert.ok(s.players[0].exile.includes(draw));assert.equal(s.players[0].hand.length,before+1);
 }
}

// Lier grants flashback only while on the battlefield and prevents both players from countering spells.
{const s=table();lands(s,0,island,1);lands(s,1,island,1);
 const lier=put(s,0,creature('Lier, Disciple of the Drowned','{3}{U}{U}',3,4,
  ["Spells can't be countered.","Each instant and sorcery card in your graveyard has flashback. The flashback cost is equal to that card's mana cost."].join('\n')));
 const draw=put(s,0,{name:'Lier draw',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'},'graveyard');
 const counter=put(s,1,{name:'Lier counter test',type_line:'Instant',mana_cost:'{U}',oracle_text:'Counter target spell.'},'hand');
 assert.equal(E.graveCasting(s,0,draw,'granted-flashback'),draw);E.cast(s,0,draw.id,null,null,{grave:'granted-flashback'});
 E.pass(s,0);E.cast(s,1,counter.id,draw.id);both(s);assert.equal(s.stack.at(-1).card,draw);
 both(s);assert.ok(s.players[0].exile.includes(draw));
 const other=put(s,0,{...draw,id:undefined},'graveyard');
 s.players[0].field=s.players[0].field.filter(c=>c!==lier);assert.equal(E.graveCasting(s,0,other,'granted-flashback'),null);
}

// Transmute is a sorcery-speed activation and only reveals matching mana values.
{const s=table();lands(s,0,island,3);
 const transmute=put(s,0,{name:'Tolaria West',type_line:'Land',mana_cost:'',cmc:0,keywords:['Transmute'],
  oracle_text:['Tolaria West enters tapped.','{T}: Add {U}.','Transmute {1}{U}{U}'].join('\n')},'hand');
 const eligible=[s.players[0].library[0],put(s,0,island,'library')];
 put(s,0,elf('Nonzero mana value'),'library');
 const idx=E.support(transmute).abilities.findIndex(a=>a.zone==='hand');
 s.phase='upkeep';assert.equal(E.canActivate(s,0,transmute,idx),false);
 s.phase='main1';assert.equal(E.canActivate(s,0,transmute,idx),true);
 E.activate(s,0,transmute.id,idx);assert.ok(s.players[0].graveyard.includes(transmute));assert.equal(s.stack.length,1);
 both(s);assert.deepEqual(s.pending.ids,eligible.map(c=>c.id));
 E.lookDone(s,0,[eligible[0].id]);assert.ok(s.players[0].hand.includes(eligible[0]));
}

// Channel discards from hand and discounts its cost using the current battlefield.
{const s=table();lands(s,0,island,2);
 put(s,0,creature('Legendary ally','{1}{U}',2,2,'','Legendary Creature — Human'));
 const land=put(s,0,{name:'Otawara, Soaring City',type_line:'Legendary Land',mana_cost:'',
  oracle_text:["{T}: Add {U}.","Channel — {3}{U}, Discard this card: Return target artifact, creature, enchantment, or planeswalker to its owner's hand. This ability costs {1} less to activate for each legendary creature you control."].join('\n')},'hand');
 const target=put(s,1,goblin('Channel target'));
 const idx=E.support(land).abilities.findIndex(a=>a.zone==='hand');
 assert.equal(E.canActivate(s,0,land,idx),false);
 put(s,0,creature('Second legendary ally','{U}',1,1,'','Legendary Creature — Human'));
 assert.equal(E.canActivate(s,0,land,idx),true);
 E.activate(s,0,land.id,idx,target.id);assert.ok(s.players[0].graveyard.includes(land));
 assert.ok(s.players[1].field.includes(target));both(s);assert.ok(s.players[1].hand.includes(target));
}

// Support excludes the source and applies one counter per distinct choice.
{const s=table();lands(s,0,forest,4);
 const source=put(s,0,creature('Saddleback Lagac','{3}{G}',3,1,'When this creature enters, support 2.'),'hand');
 const ally=put(s,0,elf('Support ally')),enemy=put(s,1,goblin('Support opponent'));
 E.cast(s,0,source.id);both(s);assert.deepEqual(s.pending.ids,[ally.id,enemy.id]);
 E.targetDone(s,0,ally.id);assert.deepEqual(s.pending.ids,[enemy.id]);E.targetDone(s,0,enemy.id);both(s);
 assert.equal(E.pw(source),3);assert.equal(E.pw(ally),3);assert.equal(E.pw(enemy),3);
}

// Battle cry affects other attackers, and three-blocker restrictions reject partial blocks.
{const s=table();
 const soldier=put(s,0,creature('Loxodon Partisan','{4}{W}',3,4,'Battle cry'));
 const beast=put(s,0,creature('Rampaging Ceratops','{4}{R}',5,4,"This creature can't be blocked except by three or more creatures."));
 const defenders=Array.from({length:3},(_,i)=>put(s,1,elf('Defender '+i)));
 toCombat(s);E.attack(s,0,[soldier.id,beast.id]);both(s);
 assert.equal(E.pw(soldier),3);assert.equal(E.pw(beast),6);both(s);
 assert.throws(()=>E.block(s,1,{[beast.id]:defenders.slice(0,2).map(c=>c.id)}),/at least 3/);
 E.block(s,1,{[beast.id]:defenders.map(c=>c.id)});
}

// A frozen permanent can still untap on another player's turn.
{const s=table();
 put(s,0,creature('Seedborn Muse','{3}{G}{G}',2,4,"Untap all permanents you control during each other player's untap step."));
 const frozen=put(s,0,forest,'field',{tapped:true,frozen:true}),other=put(s,1,island,'field',{tapped:true});
 s.phase='end';both(s);
 assert.equal(s.active,1);assert.equal(frozen.tapped,false);assert.equal(frozen.frozen,true);assert.equal(other.tapped,false);
}

// A creature can help pay for a creature spell granted convoke even if it just entered.
{const s=table();
 put(s,0,{name:'Convoke effect',type_line:'Enchantment',mana_cost:'{3}{W}',
  oracle_text:'Creature spells you cast have convoke.'});
 const helper=put(s,0,elf('New helper'),'field',{sick:true});
 const spell=put(s,0,creature('Convoke creature','{G}',2,2),'hand');
 E.cast(s,0,spell.id);assert.ok(helper.tapped);both(s);assert.ok(s.players[0].field.includes(spell));
}

// A Pilot contributes its increased power to saddle, which takes effect after resolution.
{const s=table();lands(s,0,island,2);
 const road=put(s,0,{name:'Reef Roads',type_line:'Land',oracle_text:
  ['{T}: Add {U}.','{1}{U}, {T}, Sacrifice this land: Create a 1/1 colorless Pilot creature token with "This token saddles Mounts and crews Vehicles as though its power were 2 greater." Activate only as a sorcery.'].join('\n')});
 const mount=put(s,0,creature('Test Mount','{1}{G}',3,3,
  ['Saddle 3','Whenever this creature attacks while saddled, this creature gets +1/+2 until end of turn.'].join('\n'),'Creature — Mount'));
 E.activate(s,0,road.id,E.support(road).abilities.findIndex(a=>a.sac));both(s);
 const pilot=s.players[0].field.find(c=>c.token);assert.ok(pilot);assert.equal(E.pw(pilot),1);
 assert.deepEqual(E.saddlePick(s,0,mount),[pilot.id]);
 assert.throws(()=>E.saddle(s,0,mount.id,[pilot.id,pilot.id]),/only once/);
 E.saddle(s,0,mount.id,[pilot.id]);assert.equal(pilot.tapped,true);
 assert.equal(mount.saddledTurn,undefined);both(s);assert.equal(mount.saddledTurn,s.turn);
 toCombat(s);E.attack(s,0,[mount.id]);both(s);assert.equal(E.pw(mount),4);assert.equal(E.tg(mount),5);
}

// Quoted token rules retain sorcery timing and the token's printed color.
{const s=table();lands(s,0,mountain,3);
 const source=put(s,0,creature('Prickly Pair','{2}{R}',2,2,
  'When this creature enters, create a 1/1 red Mercenary creature token with "{T}: Target creature you control gets +1/+0 until end of turn. Activate only as a sorcery."'),'hand');
 E.cast(s,0,source.id);both(s);
 const token=s.players[0].field.find(c=>c.token);assert.ok(token);assert.equal(E.support(token).abilities[0].sorcery,true);
 const protectedTarget=put(s,1,creature('Has red protection','{W}',2,2,'Protection from red'));
 assert.equal(E.canBlock(token,protectedTarget),false);
 token.sick=false;E.activate(s,0,token.id,0,source.id);both(s);assert.equal(E.pw(source),3);
}

// Overload pays every X symbol and affects opposing ground creatures without targeting.
{const s=table();lands(s,0,mountain,6);
 const spell=put(s,0,{name:'Street Spasm',type_line:'Instant',mana_cost:'{X}{R}',keywords:['Overload'],
  oracle_text:["Street Spasm deals X damage to target creature without flying you don't control.",'Overload {X}{X}{R}{R}'].join('\n')},'hand');
 const friend=put(s,0,elf('Own ground creature'));
 const enemy=put(s,1,creature('Hexproof opponent','{G}',2,2,'Hexproof'));
 const flyer=put(s,1,creature('Flying opponent','{R}',2,2,'Flying'));
 assert.deepEqual(E.targets(s,0,spell),[]);
 E.cast(s,0,spell.id,null,null,{overload:true,x:2});both(s);
 assert.equal(s.players[0].field.filter(c=>c.tapped).length,6);
 assert.ok(s.players[1].graveyard.includes(enemy));assert.ok(s.players[1].field.includes(flyer));
 assert.ok(s.players[0].field.includes(friend));
}

// An artifact animated by Rise and Shine stays a creature across turns.
{const s=table();lands(s,0,island,6);
 const create=(name,type_line)=>({name,type_line,mana_cost:'{1}',oracle_text:'',power:'2',toughness:'2'});
 const part=put(s,0,create('Artifact to animate','Artifact'));
 const existing=put(s,0,create('Existing artifact creature','Artifact Creature — Construct'));
 const enemy=put(s,1,create('Opponent artifact','Artifact'));
 const spell=put(s,0,{name:'Rise and Shine',type_line:'Sorcery',mana_cost:'{1}{U}',
  oracle_text:['Target noncreature artifact you control becomes a 0/0 artifact creature. Put four +1/+1 counters on each artifact that became a creature this way.','Overload {4}{U}{U}'].join('\n')},'hand');
 E.cast(s,0,spell.id,null,null,{overload:true});both(s);assert.equal(E.pw(part),4);
 assert.equal(E.pw(existing),2);assert.equal(E.isCreature(enemy),false);
 s.phase='end';both(s);assert.equal(E.isCreature(part),true);assert.equal(E.pw(part),4);
}

// A later temporary control effect overrides an Aura, then the Aura regains control.
{const s=table();lands(s,0,island,5);lands(s,1,mountain,3);lands(s,1,plains,2);
 const beast=put(s,1,goblin('Stolen creature'), 'field',{tapped:true,counters:{'+1/+1':1}});
 const aura=put(s,0,{name:'Mind Control',type_line:'Enchantment — Aura',mana_cost:'{3}{U}{U}',
  oracle_text:['Enchant creature','You control enchanted creature.'].join('\n')},'hand');
 const treason=put(s,1,{name:'Act of Treason',type_line:'Sorcery',mana_cost:'{2}{R}',
  oracle_text:'Gain control of target creature until end of turn. Untap that creature. It gains haste until end of turn.'},'hand');
 const removal=put(s,1,{name:'Disenchant',type_line:'Instant',mana_cost:'{1}{W}',oracle_text:'Destroy target artifact or enchantment.'},'hand');
 E.cast(s,0,aura.id,beast.id);both(s);assert.ok(s.players[0].field.includes(beast));assert.equal(beast.sick,true);
 s.active=s.priority=1;E.cast(s,1,treason.id,beast.id);both(s);
 assert.ok(s.players[1].field.includes(beast));assert.equal(beast.tapped,false);assert.ok(E.has(beast,'haste'));
 s.phase='end';both(s);assert.ok(s.players[0].field.includes(beast));assert.equal(E.has(beast,'haste'),false);
 E.pass(s,0);E.cast(s,1,removal.id,aura.id);both(s);
 assert.ok(s.players[1].field.includes(beast));assert.equal(beast.owner,1);assert.equal(E.pw(beast),3);
}

// Learn offers a sideboard Lesson, a discard and draw, or declining.
for(const option of ['lesson','discard','decline']){
 const s=table();lands(s,0,plains,2);
 const professor=put(s,0,creature('Professor of Symbology','{1}{W}',2,1,'When this creature enters, learn.'),'hand');
 const lesson=put(s,0,{name:'Lesson card',type_line:'Sorcery — Lesson',mana_cost:'{1}',oracle_text:'Draw a card.'},'sideboard');
 const discard=put(s,0,elf('Discard choice'),'hand');
 const unrelated=put(s,0,elf('Sideboard non-Lesson'),'sideboard');
 E.cast(s,0,professor.id);both(s);
 assert.deepEqual(s.pending.ids,[lesson.id,discard.id,'decline']);
 assert.throws(()=>E.lookDone(s,0,[unrelated.id]),/Choose from/);
 E.lookDone(s,0,[option==='lesson'?lesson.id:option==='discard'?discard.id:'decline']);
 assert.equal(s.players[0].hand.includes(lesson),option==='lesson');
 assert.equal(s.players[0].graveyard.includes(discard),option==='discard');
 assert.equal(s.players[0].hand.length,option==='lesson'?2:1);
}

// Phasing preserves counters and attachments while making the object untargetable.
{const s=table();lands(s,0,island,1);lands(s,0,plains,1);lands(s,1,mountain,1);
 const host=put(s,0,elf('Phase host'));
 const aura=put(s,0,{name:'Phase Aura',type_line:'Enchantment — Aura',mana_cost:'{W}',
  oracle_text:['Enchant creature','Enchanted creature gets +1/+1.'].join('\n')},'hand');
 const slip=put(s,0,{name:'Slip Out the Back',type_line:'Instant',mana_cost:'{U}',
  oracle_text:'Put a +1/+1 counter on target creature. It phases out.'},'hand');
 const bolt=put(s,1,{name:'Phase burn',type_line:'Instant',mana_cost:'{R}',
  oracle_text:'Phase burn deals 3 damage to any target.'},'hand');
 E.cast(s,0,aura.id,host.id);both(s);E.pass(s,0);E.cast(s,1,bolt.id,host.id);E.pass(s,1);
 E.cast(s,0,slip.id,host.id);both(s);
 assert.deepEqual(s.players[0].phased,[host,aura]);assert.equal(host.counters['+1/+1'],1);
 assert.ok(!E.targets(s,1,bolt).includes(host.id));both(s);assert.ok(s.players[1].graveyard.includes(bolt));
 s.phase='end';both(s);assert.equal(s.players[0].phased.length,2);
 s.phase='end';both(s);assert.equal(s.players[0].phased.length,0);
 assert.equal(aura.attachedTo,host.id);assert.equal(E.pw(host),4);
}

// The keyword alternates between phasing out and phasing in on its controller's untap steps.
{const s=table();
 const flier=put(s,0,creature('Breezekeeper','{3}{U}',4,4,['Flying','Phasing'].join('\n')));
 s.active=s.priority=1;s.phase='end';both(s);assert.ok(s.players[0].phased.includes(flier));
 s.active=s.priority=1;s.phase='end';both(s);assert.ok(s.players[0].field.includes(flier));
}

// Discard Ward triggers after casting and asks the spell's controller whether to pay.
for(const pays of [false,true]){
 const s=table();lands(s,0,mountain,1);
 const warded=put(s,1,creature('Spectral Snatcher','{4}{B}{B}',6,5,'Ward—Discard a card.'));
 const fire=put(s,0,{name:'Ward burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Ward burn deals 5 damage to target creature.'},'hand');
 const discard=put(s,0,elf('Ward payment'),'hand');
 E.cast(s,0,fire.id,warded.id);assert.equal(s.stack.length,2);assert.ok(s.players[0].hand.includes(discard));
 both(s);assert.equal(s.pending.controller,0);E.lookDone(s,0,[pays?discard.id:'decline']);
 if(pays){assert.ok(s.players[0].graveyard.includes(discard));both(s);assert.ok(s.players[1].graveyard.includes(warded));}
 else{assert.ok(s.players[0].graveyard.includes(fire));assert.ok(s.players[1].field.includes(warded));}
}

// Riot chooses at resolution and permanent haste survives cleanup.
for(const option of ['haste','counter']){
 const s=table();lands(s,0,mountain,1);lands(s,0,forest,1);
 const riot=put(s,0,creature('Zhur-Taa Goblin','{R}{G}',2,2,'Riot'),'hand');
 E.cast(s,0,riot.id);both(s);
 assert.equal(s.pending.mode,'entryChoice');assert.ok(!s.players[0].field.includes(riot));
 E.lookDone(s,0,[option]);assert.equal(E.pw(riot),option==='counter'?3:2);
 assert.equal(E.has(riot,'haste'),option==='haste');s.phase='end';both(s);
 assert.equal(E.has(riot,'haste'),option==='haste');
}

// Unleash prevents blocking whenever the creature has a +1/+1 counter.
{const s=table();lands(s,0,swamp,3);
 const drake=put(s,0,creature('Rakdos Drake','{2}{B}',1,2,['Flying','Unleash'].join('\n')),'hand');
 E.cast(s,0,drake.id);both(s);E.lookDone(s,0,['none']);assert.ok(E.canBlock(drake));
 drake.counters={'+1/+1':1};assert.equal(E.canBlock(drake),false);
}

// Devour sacrifices each chosen creature before arrival and adds counters per sacrifice.
{const s=table();lands(s,0,mountain,4);
 const first=put(s,0,elf('First sacrifice')),second=put(s,0,elf('Second sacrifice')),opp=put(s,1,goblin('Opponent creature'));
 const devour=put(s,0,creature('Thorn-Thrash Viashino','{3}{R}',2,2,'Devour 2'),'hand');
 E.cast(s,0,devour.id);both(s);assert.equal(s.pending.mode,'devour');
 assert.throws(()=>E.lookDone(s,0,[opp.id]),/Choose from/);assert.ok(s.players[0].field.includes(first));
 E.lookDone(s,0,[first.id,second.id]);assert.equal(E.pw(devour),6);
 assert.ok(s.players[0].graveyard.includes(first)&&s.players[0].graveyard.includes(second));
}

// Suspect grants menace and prevents blocking until the permanent leaves.
{const s=table();lands(s,0,mountain,3);lands(s,1,island,1);
 const creatureCard=put(s,0,creature('Person of Interest','{2}{R}',2,2,
  'When this creature enters, suspect it. Create a 2/2 white and blue Detective creature token.'),'hand');
 const bounce=put(s,1,{name:'Suspect bounce',type_line:'Instant',mana_cost:'{U}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,creatureCard.id);both(s);
 assert.ok(E.has(creatureCard,'menace'));assert.equal(E.canBlock(creatureCard),false);
 assert.equal(s.players[0].field.filter(c=>c.token).length,1);
 E.pass(s,0);E.cast(s,1,bounce.id,creatureCard.id);both(s);
 assert.ok(s.players[0].hand.includes(creatureCard));assert.equal(creatureCard.suspected,undefined);
}

// Bargained Brave the Wilds chooses an additional land target and animates it permanently.
{const s=table();lands(s,0,forest,1);
 const land=s.players[0].field[0],fodder=put(s,0,{name:'Bargain artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const brave=put(s,0,{name:'Brave the Wilds',type_line:'Sorcery',mana_cost:'{G}',
  oracle_text:['Bargain',"If this spell was bargained, target land you control becomes a 3/3 Elemental creature with haste that's still a land.",'Search your library for a basic land card, reveal it, put it into your hand, then shuffle.'].join('\n')},'hand');
 assert.equal(E.targetKind(brave,null,false),null);assert.equal(E.targetKind(brave,null,true),'perm-own:land');
 E.cast(s,0,brave.id,land.id,null,{kicked:true,kickSac:fodder.id});both(s);
 assert.equal(s.pending.mode,'search');E.lookDone(s,0,[]);
 assert.ok(E.isLand(land)&&E.isCreature(land)&&E.has(land,'haste'));assert.equal(E.pw(land),3);
 s.phase='end';both(s);assert.ok(E.isCreature(land));
}

// Coiling Rebirth creates the 1/1 copy only when the returned creature is nonlegendary.
for(const legendary of [false,true]){
 const s=table();lands(s,0,swamp,5);
 const spell=put(s,0,{name:'Coiling Rebirth',type_line:'Sorcery',mana_cost:'{3}{B}{B}',
  oracle_text:['Gift a card','Return target creature card from your graveyard to the battlefield.',"Then if the gift was promised and that creature isn't legendary, create a token that's a copy of that creature, except it's 1/1."].join('\n')},'hand');
 const original=put(s,0,creature('Rebirth creature','{3}{B}',4,4,'',legendary?'Legendary Creature — Vampire':'Creature — Vampire'),'graveyard');
 E.cast(s,0,spell.id,original.id,null,{kicked:true});both(s);
 assert.equal(s.players[1].hand.length,1);assert.ok(s.players[0].field.includes(original));
 const copies=s.players[0].field.filter(c=>c.token);assert.equal(copies.length,legendary?0:1);
 if(copies.length)assert.equal(E.pw(copies[0]),1);
}

// The kicked healer can return an Aura and attach it without targeting its host.
{const s=table();lands(s,0,plains,4);
 const healer=put(s,0,creature('Sun-Blessed Healer','{1}{W}',3,1,
  ['Kicker {1}{W}','Lifelink','When this creature enters, if it was kicked, return target nonland permanent card with mana value 2 or less from your graveyard to the battlefield.'].join('\n')),'hand');
 const aura=put(s,0,{name:'Aura from the graveyard',type_line:'Enchantment — Aura',mana_cost:'{W}',cmc:1,
  oracle_text:['Enchant creature','Enchanted creature gets +1/+1.'].join('\n')},'graveyard');
 const host=put(s,0,creature('Shrouded host','{G}',2,2,'Shroud'));
 E.cast(s,0,healer.id,null,null,{kicked:true});both(s);E.targetDone(s,0,aura.id);both(s);
 assert.ok(s.pending.ids.includes(host.id));E.lookDone(s,0,[host.id]);
 assert.equal(aura.attachedTo,host.id);assert.equal(E.pw(host),3);
}

// Roles from different players coexist, and a newer Role replaces its controller's older one.
{const s=table();lands(s,0,forest,2);lands(s,1,forest,1);
 const host=put(s,0,elf('Role host',4,4));
 const role=(p,name,kind)=>put(s,p,{name,type_line:'Instant',mana_cost:'{G}',keywords:['Role token'],
  oracle_text:'Create a '+kind+' Role token attached to target creature.'},'hand');
 const wicked=role(0,'Wicked role source','Wicked'),monster=role(1,'Monster role source','Monster'),cursed=role(0,'Cursed role source','Cursed');
 E.cast(s,0,wicked.id,host.id);both(s);assert.equal(E.pw(host),5);
 E.pass(s,0);E.cast(s,1,monster.id,host.id);both(s);assert.equal(E.pw(host),6);
 E.cast(s,0,cursed.id,host.id);both(s);
 assert.deepEqual(s.players[0].field.filter(c=>c.role).map(c=>c.role),['Cursed']);
 assert.deepEqual(s.players[1].field.filter(c=>c.role).map(c=>c.role),['Monster']);
 assert.equal(s.players[1].life,19);assert.equal(E.pw(host),2);assert.ok(E.has(host,'trample'));
}

// Bitter Triumph accepts either additional payment and rejects unaffordable life atomically.
for(const lifePays of [false,true]){
 const s=table();lands(s,0,swamp,2);
 const spell=put(s,0,{name:'Bitter Triumph',type_line:'Instant',mana_cost:'{1}{B}',
  oracle_text:['As an additional cost to cast this spell, discard a card or pay 3 life.','Destroy target creature or planeswalker.'].join('\n')},'hand');
 const cost=put(s,0,elf('Potential discard'),'hand'),enemy=put(s,1,goblin('Removal target'));
 s.players[0].life=2;assert.throws(()=>E.cast(s,0,spell.id,enemy.id,null,{extra:'pay-life'}),/additional|discard|life/);
 assert.ok(s.players[0].hand.includes(spell));assert.ok(s.players[0].field.every(c=>!c.tapped));
 s.players[0].life=20;E.cast(s,0,spell.id,enemy.id,null,{extra:lifePays?'pay-life':cost.id});both(s);
 assert.equal(s.players[0].life,lifePays?17:20);assert.equal(s.players[0].graveyard.includes(cost),!lifePays);
 assert.ok(s.players[1].graveyard.includes(enemy));
}

// Hatred chooses X from life rather than mana and uses that value for its effect.
{const s=table();lands(s,0,swamp,5);
 const ally=put(s,0,elf('Hatred ally'));
 const spell=put(s,0,{name:'Hatred',type_line:'Instant',mana_cost:'{3}{B}{B}',
  oracle_text:['As an additional cost to cast this spell, pay X life.','Target creature gets +X/+0 until end of turn.'].join('\n')},'hand');
 assert.equal(E.maxX(s,0,spell,ally.id,{}),20);
 E.cast(s,0,spell.id,ally.id,null,{x:5});assert.equal(s.players[0].life,15);both(s);assert.equal(E.pw(ally),7);
}

// Embalm preserves printed stats while Eternalize makes a black 4/4, both without mana costs.
for(const eternal of [false,true]){
 const s=table();lands(s,0,plains,4);
 const card=put(s,0,creature('Zombie template','{2}{W}',2,3,
  eternal?'Eternalize—{2}{W}{W}, Discard a card.':'Embalm {2}{W}{W}','Creature — Human'),'graveyard');
 const handCard=put(s,0,elf('Eternalize payment'),'hand'),index=E.support(card).abilities.findIndex(a=>a.exileSelf);
 if(eternal)assert.throws(()=>E.activate(s,0,card.id,index),/discard/);
 E.activate(s,0,card.id,index,null,null,eternal?handCard.id:null);assert.ok(s.players[0].exile.includes(card));both(s);
 const token=s.players[0].field.find(c=>c.token);
 assert.equal(token.mana_cost,'');assert.match(token.type_line,/Human Zombie/);assert.equal(E.pw(token),eternal?4:2);
 assert.equal(token.token_color,eternal?'black':'white');assert.equal(s.players[0].graveyard.includes(handCard),eternal);
}

// Strive pays for the extra target, rejects duplicates, and applies to the surviving target.
{const s=table();lands(s,0,plains,4);lands(s,1,mountain,1);
 const first=put(s,0,elf('First Strive target')),second=put(s,0,elf('Second Strive target'));
 const spell=put(s,0,{name:"Ajani's Presence",type_line:'Instant',mana_cost:'{W}',keywords:['Strive'],
  oracle_text:['Strive — This spell costs {2}{W} more to cast for each target beyond the first.',
   'Any number of target creatures each get +1/+1 and gain indestructible until end of turn.'].join('\n')},'hand');
 const burn=put(s,1,{name:'Strive test burn',type_line:'Instant',mana_cost:'{R}',oracle_text:'Strive test burn deals 2 damage to target creature.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,[first.id,first.id]),/legal target/);
 assert.ok(s.players[0].hand.includes(spell));assert.ok(!spell.abilityProfile);
 E.cast(s,0,spell.id,[first.id,second.id]);assert.equal(s.players[0].field.filter(c=>c.tapped).length,4);
 E.pass(s,0);E.cast(s,1,burn.id,first.id);both(s);both(s);
 assert.ok(s.players[0].graveyard.includes(first));assert.equal(E.pw(second),3);assert.ok(E.has(second,'indestructible'));
}

// An any-number Strive spell can be cast with zero targets.
{const s=table();lands(s,0,island,1);
 const spell=put(s,0,{name:"Kiora's Dismissal",type_line:'Instant',mana_cost:'{U}',keywords:['Strive'],
  oracle_text:["Strive — This spell costs {U} more to cast for each target beyond the first.","Return any number of target enchantments to their owners' hands."].join('\n')},'hand');
 E.cast(s,0,spell.id,[]);both(s);assert.ok(s.players[0].graveyard.includes(spell));
}

// Casualty validates the sacrifice and creates a separately targeted copy.
for(const counterOriginal of [false,true]){
 const s=table();lands(s,0,island,3);lands(s,1,island,2);
 const fodder=put(s,0,elf('Casualty payment',1,1)),weak=put(s,0,elf('Too weak',0,2));
 const first=put(s,1,goblin('Original target')),second=put(s,1,goblin('Copy target'));
 const spell=put(s,0,{name:'Rooftop Nuisance',type_line:'Sorcery',mana_cost:'{2}{U}',keywords:['Casualty'],
  oracle_text:['Casualty 1',"Tap target creature. It doesn't untap during its controller's next untap step.",'Draw a card.'].join('\n')},'hand');
 const counter=put(s,1,{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',oracle_text:'Counter target spell.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,first.id,null,{casualty:weak.id}),/enough power/);
 assert.ok(s.players[0].field.includes(weak));assert.ok(s.players[0].hand.includes(spell));
 E.cast(s,0,spell.id,first.id,null,{casualty:fodder.id});assert.ok(s.players[0].graveyard.includes(fodder));
 assert.equal(s.stack.length,2);
 if(counterOriginal){E.pass(s,0);E.cast(s,1,counter.id,spell.id);both(s);assert.ok(s.players[0].graveyard.includes(spell));}
 both(s);assert.equal(s.pending.mode,'spellCopy');assert.ok(s.pending.ids.includes(second.id));
 E.targetDone(s,0,second.id);assert.equal(s.stack.at(-1).copy,true);both(s);
 assert.ok(second.tapped&&second.frozen);
 if(!counterOriginal)both(s);
 assert.equal(first.tapped,!counterOriginal);assert.equal(s.players[0].graveyard.filter(c=>c.name===spell.name).length,1);
}

// Multiple Replicate payments make separate copies whose targets can differ.
{const s=table();lands(s,0,mountain,6);
 const spell=put(s,0,{name:'Pyromatics',type_line:'Instant',mana_cost:'{1}{R}',keywords:['Replicate'],
  oracle_text:['Replicate {1}{R}','Pyromatics deals 1 damage to any target.'].join('\n')},'hand');
 const targets=Array.from({length:3},(_,i)=>put(s,1,goblin('Replicate target '+i,1,1)));
 E.cast(s,0,spell.id,targets[0].id,null,{replicate:2});assert.equal(s.stack.length,2);
 assert.equal(s.players[0].field.filter(c=>c.tapped).length,6);both(s);
 E.targetDone(s,0,targets[1].id);E.targetDone(s,0,targets[2].id);
 assert.equal(s.stack.length,3);
 while(s.stack.length)both(s);
 assert.ok(targets.every(c=>s.players[1].graveyard.includes(c)));
 assert.deepEqual(s.players[0].graveyard,[spell]);
}

// Simultaneous combat damage from one creature generates one Spirit Link trigger.
{
 const s=table(),attacker=put(s,0,elf('Attacker',3,6));
 put(s,0,{name:'Spirit Link',type_line:'Enchantment — Aura',mana_cost:'{W}',oracle_text:'Enchant creature\nWhenever enchanted creature deals damage, you gain that much life.'},'field',{attachedTo:attacker.id});
 const first=put(s,1,goblin('First',1,2)),second=put(s,1,goblin('Second',1,2));
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{[attacker.id]:[first.id,second.id]});both(s);
 assert.equal(s.players[0].life,20);
 assert.equal(s.stack.length,1);
 both(s);assert.equal(s.players[0].life,23);
}

// Creatures with this restriction need a companion in either declaration.
{
 const s=table(),pegasus=creature('Loyal Pegasus','{W}',2,1,"Flying\nLoyal Pegasus can't attack or block alone.");
 assert.notEqual(kind(pegasus),'manual');
 const attacker=put(s,0,pegasus),ally=put(s,0,elf()),blocker=put(s,1,pegasus),backup=put(s,1,goblin());
 toCombat(s);assert.throws(()=>E.attack(s,0,[attacker.id]),/cannot attack alone/);
 E.attack(s,0,[attacker.id,ally.id]);both(s);
 assert.throws(()=>E.block(s,1,{[attacker.id]:blocker.id}),/cannot block alone/);
 E.block(s,1,{[attacker.id]:blocker.id,[ally.id]:backup.id});assert.equal(s.phase,'block-priority');
}

// Metalcraft counts artifacts the creature's controller has on the battlefield.
{
 const s=table(),rhino=put(s,0,creature('Razorfield Rhino','{6}',4,4,'Metalcraft — Razorfield Rhino gets +2/+2 as long as you control three or more artifacts.','Artifact Creature — Rhino'));
 assert.notEqual(kind(rhino),'manual');
 put(s,0,C.basalt);put(s,1,C.basalt);E.pass(s,0);
 assert.equal(E.pw(rhino),4);
 put(s,0,C.basalt);E.pass(s,1);assert.equal(E.pw(rhino),6);
}

// Protection choices resolve before later instructions and can stop a pending spell.
{
 const s=table(),bear=put(s,0,elf());
 const plains={name:'Plains',type_line:'Basic Land — Plains',oracle_text:'{T}: Add {W}.'};
 lands(s,0,plains,1);lands(s,1,mountain,1);
 const bolt=put(s,1,{name:'Lightning Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Lightning Bolt deals 3 damage to any target.'},'hand');
 const prayer=put(s,0,{name:'Gods Willing',type_line:'Instant',mana_cost:'{W}',oracle_text:'Target creature you control gains protection from the color of your choice until end of turn.\nScry 1.'},'hand');
 E.pass(s,0);E.cast(s,1,bolt.id,bear.id);E.pass(s,1);E.cast(s,0,prayer.id,bear.id);both(s);
 assert.deepEqual(s.pending.ids,['W','U','B','R','G']);
 E.lookDone(s,0,['R']);assert.equal(s.pending.mode,'scry');E.lookDone(s,0,[]);
 both(s);assert.ok(s.players[0].field.includes(bear));assert.equal(bear.damage,0);
}

// Each player can trigger the artifact, and its controller may decline the life.
{
 const s=table(),eye=put(s,0,{name:"Dragon's Claw",type_line:'Artifact',mana_cost:'{2}',oracle_text:'Whenever a player casts a red spell, you may gain 1 life.'});
 assert.notEqual(kind(eye),'manual');lands(s,1,mountain,4);
 for(const choice of ['decline','gain']){
  const h=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
  E.pass(s,0);E.cast(s,1,h.id,'player1');both(s);
  assert.deepEqual(s.pending.ids,['gain','decline']);E.lookDone(s,0,[choice]);both(s);
  assert.equal(s.players[0].life,choice==='gain'?21:20);
 }
}

// The entry trigger uses the last attachment if the Aura leaves in response.
{
 const s=table(),bear=put(s,1,elf());
 const island={name:'Island',type_line:'Basic Land — Island',oracle_text:'{T}: Add {U}.'};
 lands(s,0,island,3);lands(s,1,forest,2);
 const aura=put(s,0,{name:'Waterknot',type_line:'Enchantment — Aura',mana_cost:'{1}{U}{U}',oracle_text:"Enchant creature\nWhen Waterknot enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step."},'hand');
 const remove=put(s,1,{name:'Naturalize',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:'Destroy target artifact or enchantment.'},'hand');
 E.cast(s,0,aura.id,bear.id);both(s);
 assert.equal(bear.tapped,false);assert.equal(s.stack.length,1);
 E.pass(s,0);E.cast(s,1,remove.id,aura.id);both(s);both(s);
 assert.ok(s.players[0].graveyard.includes(aura));assert.equal(bear.tapped,true);
}

// Amass can build a fresh Army or add a type to one of several existing Armies.
{
 const s=table();lands(s,0,mountain,3);
 function castAmass(type){
  const spell=put(s,0,{name:'Gather '+type,type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Amass '+type+' 2.'},'hand');
  E.cast(s,0,spell.id);both(s);
 }
 castAmass('Orcs');
 const orcs=s.players[0].field.find(c=>c.token);
 assert.equal(orcs.type_line,'Token Creature — Orc Army');assert.equal(E.pw(orcs),2);
 const other=put(s,0,creature('Veteran','{R}',1,1,'','Creature — Zombie Army'));
 const outsider=put(s,0,goblin());
 castAmass('Goblins');
 assert.deepEqual(s.pending.ids,[orcs.id,other.id]);
 assert.throws(()=>E.lookDone(s,0,[outsider.id]));
 E.lookDone(s,0,[other.id]);
 assert.equal(E.pw(other),3);assert.deepEqual(other.amassTypes,['Goblin']);
 assert.equal(E.pw(orcs),2);
}

// A compulsory return checks color and control but does not target.
{
 const s=table();lands(s,0,mountain,1);lands(s,0,forest,1);
 const ally=put(s,0,creature('Shrouded Ally','{G}',2,2,'Shroud'));
 const foe=put(s,1,goblin());
 const wrong=put(s,0,creature('Blue Ally','{U}',2,2));
 const kavu=put(s,0,creature('Horned Kavu','{R}{G}',3,4,"When Horned Kavu enters, return a red or green creature you control to its owner's hand."),'hand');
 E.cast(s,0,kavu.id);both(s);both(s);
 assert.deepEqual(s.pending.ids,[ally.id,kavu.id]);E.lookDone(s,0,[ally.id]);
 assert.ok(s.players[0].hand.includes(ally));assert.ok(s.players[1].field.includes(foe));assert.ok(s.players[0].field.includes(wrong));
}

// A token copy made by a draw trigger must not fire the same trigger again in the same draw
// (Homunculus Horde used to copy itself forever and freeze the game).
{
 const s=table();lands(s,0,island,2);s.players[0].drawN=0;
 const horde=put(s,0,creature('Homunculus Horde','{3}{U}',2,2,"Whenever you draw your second card each turn, create a token that's a copy of this creature.",'Creature — Homunculus'));
 const study=put(s,0,{name:'Deep Study',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw two cards.'},'hand');
 E.cast(s,0,study.id);both(s);
 const copies=s.players[0].field.filter(c=>c.name==='Homunculus Horde');
 assert.equal(copies.length,2,'one token copy');assert.ok(copies.includes(horde));
}

// A replacement that shuffles the card into its library prevents a death.
{
 const s=table();
 const colossus=creature('Darksteel Colossus','{11}',11,11,"Trample, indestructible\nIf Darksteel Colossus would be put into a graveyard from anywhere, reveal Darksteel Colossus and shuffle it into its owner's library instead.",'Artifact Creature — Golem');
 assert.notEqual(kind(colossus),'manual');
 const fieldCard=put(s,0,colossus),handCard=put(s,0,colossus,'hand');
 lands(s,0,mountain,1);
 const spell=put(s,0,{name:'Exchange',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'As an additional cost to cast Exchange, sacrifice a creature.\nDraw a card.'},'hand');
 E.cast(s,0,spell.id,null,null,{extra:fieldCard.id});
 assert.equal(s.players[0].field.includes(fieldCard),false);
 assert.ok(s.players[0].library.includes(fieldCard));assert.ok(!s.diedThisTurn);
 both(s);
 const discard=put(s,0,{name:'Pitch',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'As an additional cost to cast Pitch, discard a card.\nDraw a card.'},'hand');
 E.cast(s,0,discard.id,null,null,{extra:handCard.id});assert.ok(s.players[0].library.includes(handCard));
 assert.equal(s.players[0].graveyard.length,1);
}

// A single discard event with several cards creates one counter trigger.
{
 const s=table(),mako=put(s,0,creature('Marauding Mako','{R}',1,1,'Whenever you discard one or more cards, put that many +1/+1 counters on Marauding Mako.'));
 assert.notEqual(kind(mako),'manual');
 put(s,0,forest,'hand');put(s,0,forest,'hand');
 const spell=put(s,0,{name:'Pitch Two',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Discard two cards.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.equal(E.pw(mako),1);assert.equal(s.stack.length,1);
 both(s);assert.equal(mako.counters['+1/+1'],2);
}

// The latest extra turn comes first, then the original turn order resumes.
{
 const s=table();
 const seize=put(s,0,{name:'Savor',type_line:'Instant',mana_cost:'{0}',oracle_text:'Take an extra turn after this one. Skip the untap step of that turn.'},'hand');
 const beacon=put(s,0,{name:'Beacon of Tomorrows',type_line:'Instant',mana_cost:'{0}',oracle_text:"Target player takes an extra turn after this one. Shuffle Beacon of Tomorrows into its owner's library."},'hand');
 const tapped=put(s,0,forest,'field',{tapped:true});
 E.cast(s,0,seize.id);both(s);E.cast(s,0,beacon.id,'player1');both(s);
 assert.ok(s.players[0].library.includes(beacon));
 s.phase='end';both(s);assert.equal(s.active,1);
 s.phase='end';both(s);assert.equal(s.active,0);assert.equal(tapped.tapped,true);
 s.phase='end';both(s);assert.equal(s.active,1);
}

// An extra-turn spell with a replacement effect also shuffles after normal resolution.
{
 const s=table(),nexus=put(s,0,{name:'Nexus of Fate',type_line:'Instant',mana_cost:'{0}',oracle_text:"Take an extra turn after this one.\nIf Nexus of Fate would be put into a graveyard from anywhere, reveal Nexus of Fate and shuffle it into its owner's library instead."},'hand');
 E.cast(s,0,nexus.id);both(s);assert.ok(s.players[0].library.includes(nexus));
 assert.deepEqual(s.extraTurns,[{seat:0,skipUntap:false}]);
}

// Extra turns taken by another player do not end permission early.
{
 const s=table(),top=s.players[0].library[0];
 const offer=put(s,0,{name:'Opportunity',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile the top card of your library to play until your next turn ends.'},'hand');
 const stretch=put(s,0,{name:'Time Stretch',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Target player takes two extra turns after this one.'},'hand');
 E.cast(s,0,offer.id);both(s);E.cast(s,0,stretch.id,'player1');both(s);
 for(const active of [1,1,1,0]){s.phase='end';both(s);assert.equal(s.active,active);assert.ok(E.exileCastable(s,top));}
 s.phase='end';both(s);assert.equal(E.exileCastable(s,top),false);
}

// The Case counts distinct damage sources and grants play permission for only one card.
{
 const s=table();
 const name='Case of the Burning Masks',c=put(s,0,{name,layout:'case',type_line:'Enchantment — Case',mana_cost:'{1}{R}{R}',oracle_text:
  "When this Case enters, it deals 3 damage to target creature an opponent controls.\nTo solve — Three or more sources you controlled dealt damage this turn.\nSolved — Sacrifice this Case: Exile the top three cards of your library. Choose one of them. You may play that card this turn."});
 assert.notEqual(kind(c),'manual');
 const burn=()=>put(s,0,{name:'Spark',type_line:'Instant',mana_cost:'{0}',oracle_text:'Spark deals 1 damage to each player.'},'hand');
 for(let i=0;i<3;i++){const spell=burn();E.cast(s,0,spell.id);both(s);}
 s.phase='main2';both(s);assert.equal(s.stack.length,1);both(s);assert.ok(c.caseSolved);
 const options=s.players[0].library.slice(0,3);
 E.activate(s,0,c.id,0);both(s);
 assert.deepEqual(s.pending.ids,options.map(c=>c.id));E.lookDone(s,0,[options[1].id]);
 assert.deepEqual(options.map(c=>E.exileCastable(s,c)),[false,true,false]);
}

// The Case allocates counters when targets are chosen.
for(const two of [false,true]){
 const s=table(),plant=put(s,0,elf('Plant')),bear=put(s,0,elf('Bear'));
 lands(s,0,forest,3);lands(s,1,mountain,1);
 const c=put(s,0,{name:'Case of the Trampled Garden',layout:'case',type_line:'Enchantment — Case',mana_cost:'{2}{G}',oracle_text:
  'When this Case enters, distribute two +1/+1 counters among one or two target creatures you control.\nTo solve — Creatures you control have total power 8 or greater.\nSolved — Whenever you attack, put a +1/+1 counter on target attacking creature. It gains trample until end of turn.'},'hand');
 E.cast(s,0,c.id);both(s);E.targetDone(s,0,plant.id);E.targetDone(s,0,two?bear.id:null);
 if(two){
  const burn=put(s,1,{name:'Lightning Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Lightning Bolt deals 3 damage to any target.'},'hand');
  E.pass(s,0);E.cast(s,1,burn.id,bear.id);both(s);
 }
 both(s);assert.equal(plant.counters['+1/+1'],two?1:2);
}

// A vivid land spends a charge only when it supplies a color outside its free mana.
{
 const s=table(),vivid=put(s,0,{name:'Vivid Grove',type_line:'Land',oracle_text:'This land enters tapped with two charge counters on it.\n{T}: Add {G}.\n{T}, Remove a charge counter from this land: Add one mana of any color.'},'hand');
 E.land(s,0,vivid.id);
 assert.equal(vivid.tapped,true);assert.equal(vivid.counters.charge,2);
 vivid.tapped=false;
 const green=put(s,0,creature('Green Creature','{G}',1,1),'hand');
 E.cast(s,0,green.id);both(s);assert.equal(vivid.counters.charge,2);
 const blue=put(s,0,creature('Blue Creature','{U}',1,1),'hand');
 vivid.tapped=false;E.cast(s,0,blue.id);both(s);assert.equal(vivid.counters.charge,1);
 vivid.counters.charge=0;vivid.tapped=false;
 assert.deepEqual(E.manaColors(vivid),['G']);
}

// Scavenge exiles the card as a sorcery-speed cost and can target any creature.
{
 const s=table(),head=put(s,0,{...creature('Slitherhead','{B/G}',1,1,'Scavenge {0}'),keywords:['Scavenge']},'graveyard');
 const receiver=put(s,1,goblin());
 E.activate(s,0,head.id,0,receiver.id);
 assert.ok(s.players[0].exile.includes(head));assert.equal(E.pw(receiver),2);
 both(s);assert.equal(E.pw(receiver),3);
}

// Damage from multiple blockers in one combat step removes only one Phantom counter.
{
 const s=table(),phantom=put(s,0,creature('Phantom Tiger','{2}{G}',1,0,'Phantom Tiger enters with two +1/+1 counters on it.\nIf damage would be dealt to Phantom Tiger, prevent that damage. Remove a +1/+1 counter from Phantom Tiger.'),'field',{counters:{'+1/+1':2}});
 const first=put(s,1,goblin('First')),second=put(s,1,goblin('Second'));
 assert.notEqual(kind(phantom),'manual');
 toCombat(s);E.attack(s,0,[phantom.id]);both(s);E.block(s,1,{[phantom.id]:[first.id,second.id]});both(s);
 assert.equal(phantom.counters['+1/+1'],1);assert.equal(phantom.damage,0);
}

// The Spider's bonus triggers only when it blocks a flying creature.
for(const flying of [false,true]){
 const s=table(),attacker=put(s,0,creature('Attacker','{U}',2,2,flying?'Flying':''));
 const spider=put(s,1,creature('Netcaster Spider','{2}{G}',2,3,'Reach\nWhenever Netcaster Spider blocks a creature with flying, Netcaster Spider gets +2/+0 until end of turn.'));
 assert.notEqual(kind(spider),'manual');
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{[attacker.id]:spider.id});
 assert.equal(s.stack.length,Number(flying));assert.equal(E.pw(spider),2);
 if(flying){both(s);assert.equal(E.pw(spider),4);}
}

// Entwine charges once for all modes and keeps each mode's target distinct.
{
 const s=table(),island={name:'Island',type_line:'Basic Land — Island',oracle_text:'{T}: Add {U}.'};
 lands(s,0,island,1);
 const tap=put(s,1,goblin()),untap=put(s,0,elf(),'field',{tapped:true});
 const spell=put(s,0,{name:"Dream's Grip",type_line:'Instant',mana_cost:'{U}',keywords:['Entwine'],
  oracle_text:'Choose one —\n• Tap target permanent.\n• Untap target permanent.\nEntwine {1}'},'hand');
 assert.notEqual(kind(spell),'manual');
 assert.throws(()=>E.cast(s,0,spell.id,[tap.id,untap.id],null,{mode:[0,1]}),/Not enough/);
 assert.equal(s.players[0].hand.length,1);
 lands(s,0,island,1);E.cast(s,0,spell.id,[tap.id,untap.id],null,{mode:[0,1]});
 assert.ok(s.players[0].field.filter(E.isLand).every(c=>c.tapped));assert.equal(s.stack[0].kicked,undefined);
 both(s);assert.equal(tap.tapped,true);assert.equal(untap.tapped,false);
}

// Tooth and Nail completes the search before offering cards to put onto the battlefield.
{
 const s=table();lands(s,0,forest,9);
 const first=put(s,0,elf('First Candidate'),'library'),second=put(s,0,elf('Second Candidate'),'library');
 const tooth=put(s,0,{name:'Tooth and Nail',type_line:'Sorcery',mana_cost:'{5}{G}{G}',keywords:['Entwine'],
  oracle_text:'Choose one —\n• Search your library for up to two creature cards, reveal them, put them into your hand, then shuffle.\n• Put up to two creature cards from your hand onto the battlefield.\nEntwine {2}'},'hand');
 E.cast(s,0,tooth.id,null,null,{mode:[0,1]});both(s);
 assert.equal(s.pending.mode,'search');E.lookDone(s,0,[first.id,second.id]);
 assert.equal(s.pending.mode,'handland');assert.equal(s.pending.n,2);
 assert.throws(()=>E.lookDone(s,0,[first.id,first.id]),/distinct/);
 E.lookDone(s,0,[first.id,second.id]);
 assert.ok(s.players[0].field.includes(first));assert.ok(s.players[0].field.includes(second));
}

// Promise of Power counts the hand after the draw mode resolves.
{
 const s=table(),swamp={name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'{T}: Add {B}.'};
 lands(s,0,swamp,9);
 const promise=put(s,0,{name:'Promise of Power',type_line:'Sorcery',mana_cost:'{2}{B}{B}{B}',keywords:['Entwine'],
  oracle_text:'Choose one —\n• You draw five cards and you lose 5 life.\n• Create an X/X black Demon creature token with flying, where X is the number of cards in your hand.\nEntwine {4}'},'hand');
 E.cast(s,0,promise.id,null,null,{mode:[0,1]});both(s);
 const demon=s.players[0].field.find(c=>c.token);
 assert.equal(E.pw(demon),5);assert.equal(E.tg(demon),5);assert.equal(s.players[0].life,15);
}

// Reinforce discards its source immediately. Outlast taps and resolves separately.
{
 const s=table(),plains={name:'Plains',type_line:'Basic Land — Plains',oracle_text:'{T}: Add {W}.'};
 lands(s,0,plains,3);
 const guard=put(s,0,{...creature('Mosquito Guard','{W}',1,1,'Reinforce 1—{1}{W}'),keywords:['Reinforce']},'hand');
 const bond=put(s,0,{...creature('Ainok Bond-Kin','{1}{W}',2,1,'Outlast {W}'),keywords:['Outlast']});
 E.activate(s,0,guard.id,0,bond.id);assert.ok(s.players[0].graveyard.includes(guard));
 assert.equal(E.canActivate(s,0,bond,0),false);
 both(s);assert.equal(E.pw(bond),3);
 E.activate(s,0,bond.id,0);assert.equal(bond.tapped,true);assert.equal(E.pw(bond),3);
 both(s);assert.equal(E.pw(bond),4);
}

// A nonlethal exile rider applies to a later sacrifice in the same turn.
{
 const s=table(),bear=put(s,0,elf('Bear',2,5));
 lands(s,0,mountain,2);
 const burn=put(s,0,{name:'Pillar of Flame',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Pillar of Flame deals 2 damage to any target. If a creature dealt damage this way would die this turn, exile it instead.'},'hand');
 E.cast(s,0,burn.id,bear.id);both(s);
 assert.equal(bear.damage,2);
 const exchange=put(s,0,{name:'Exchange',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'As an additional cost to cast Exchange, sacrifice a creature.\nDraw a card.'},'hand');
 E.cast(s,0,exchange.id,null,null,{extra:bear.id});
 assert.ok(s.players[0].exile.includes(bear));assert.ok(!s.players[0].graveyard.includes(bear));
}

// The life gain trigger drains a fixed amount even when the gain was larger.
{
 const s=table();
 put(s,0,creature('Marauding Blight-Priest','{2}{B}',3,2,'Whenever you gain life, each opponent loses 1 life.'));
 const gain=put(s,0,{name:'Renewal',type_line:'Instant',mana_cost:'{0}',oracle_text:'You gain 3 life.'},'hand');
 E.cast(s,0,gain.id);both(s);assert.equal(s.players[0].life,23);assert.equal(s.players[1].life,20);
 both(s);assert.equal(s.players[1].life,19);
}

// Surge uses the caster's prior spells and puts the bonus on the stack.
{
 const s=table(),ally=put(s,0,goblin());
 lands(s,0,mountain,2);
 const bush=put(s,0,{...creature('Reckless Bushwhacker','{2}{R}',2,1,
  'Surge {1}{R}\nHaste\nWhen Reckless Bushwhacker enters, if its surge cost was paid, other creatures you control get +1/+0 and gain haste until end of turn.'),keywords:['Surge','Haste']},'hand');
 const spark={name:'Spark',type_line:'Instant',mana_cost:'{0}',oracle_text:'Spark deals 1 damage to any target.'};
 const opposing=put(s,1,spark,'hand');
 E.pass(s,0);E.cast(s,1,opposing.id,'player0');both(s);
 assert.equal(E.canAlt(s,0,bush,'surge'),false);
 const own=put(s,0,spark,'hand');E.cast(s,0,own.id,'player1');both(s);
 assert.equal(E.canAlt(s,0,bush,'surge'),true);
 E.cast(s,0,bush.id,null,null,{alt:'surge'});both(s);
 assert.equal(E.pw(ally),2);assert.equal(s.stack.length,1);
 both(s);assert.equal(E.pw(ally),3);assert.equal(E.pw(bush),2);
}

// Scavenge reads a characteristic-defining power in the graveyard before exiling the card.
{
 const s=table(),swamp={name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'{T}: Add {B}.'};
 lands(s,0,swamp,5);
 const myco=put(s,0,{...creature('Boneyard Mycodrax','{2}{B}','*','*',
  "Boneyard Mycodrax's power and toughness are each equal to the number of other creature cards in your graveyard.\nScavenge {4}{B}"),keywords:['Scavenge']},'graveyard');
 put(s,0,elf(),'graveyard');put(s,0,elf(),'graveyard');
 const ally=put(s,0,elf());
 E.activate(s,0,myco.id,0,ally.id);assert.ok(s.players[0].exile.includes(myco));
 both(s);assert.equal(ally.counters['+1/+1'],2);
}

// The targeted opponent chooses which of their own cards to exile.
{
 const s=table();s.mode='rules';
 const first=put(s,1,elf('First'),'hand'),second=put(s,1,goblin('Second'),'hand');
 const agent=put(s,0,creature('Unscrupulous Agent','{0}',1,1,'When Unscrupulous Agent enters, target opponent exiles a card from their hand.'),'hand');
 E.cast(s,0,agent.id);both(s);both(s);
 assert.equal(s.pending.controller,1);assert.deepEqual(s.pending.ids,[first.id,second.id]);
 assert.throws(()=>E.lookDone(s,0,[second.id]),/Nothing to look at/);
 E.lookDone(s,1,[second.id]);
 assert.ok(s.players[1].exile.includes(second));assert.ok(s.players[1].hand.includes(first));
}

// Only lands milled by this entry effect may be recovered.
for(const takeLand of [false,true]){
 const s=table(),old=put(s,0,forest,'graveyard');
 const land=put(s,0,mountain,'library');s.players[0].library=[land,...s.players[0].library.slice(0,2)];
 const wayfarer=put(s,0,creature('Ainok Wayfarer','{0}',1,1,"When Ainok Wayfarer enters, mill three cards. You may put a land card from among them into your hand. If you don't, put a +1/+1 counter on Ainok Wayfarer."),'hand');
 E.cast(s,0,wayfarer.id);both(s);assert.ok(!s.pending.ids.includes(old.id));
 E.lookDone(s,0,[takeLand?land.id:'decline']);
 assert.equal(s.players[0].hand.includes(land),takeLand);assert.equal(E.pw(wayfarer),takeLand?1:2);
}

// Conspire taps eligible creatures and allows the copy to choose a new target.
{
 const s=table(),red=put(s,0,goblin('Red',1,1),'field',{sick:true}),green=put(s,0,elf('Green',1,1));
 lands(s,0,mountain,1);
 const trail=put(s,0,{name:'Burn Trail',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Burn Trail deals 3 damage to any target.\nConspire',keywords:['Conspire']},'hand');
 assert.deepEqual(E.conspireChoices(s,0,trail),[red]);
 assert.throws(()=>E.cast(s,0,trail.id,'player1',null,{conspire:[red.id,green.id]}),/Conspire/);
 assert.equal(red.tapped,false);
 const ally=put(s,0,goblin('Other'));
 E.cast(s,0,trail.id,'player1',null,{conspire:[red.id,ally.id]});
 assert.ok(red.tapped&&ally.tapped);
 both(s);assert.ok(s.pending?.ids.includes('player0'));
 E.targetDone(s,0,'player0');
 both(s);both(s);
 assert.equal(s.players[0].life,17);assert.equal(s.players[1].life,17);
}

// A provider grants Conspire only for spells with a matching color and type.
{
 const s=table();
 put(s,0,creature('Wort','{R}{G}',3,3,'Each red or green instant or sorcery spell you cast has conspire.'));
 const bolt=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 const draw=put(s,0,{name:'Study',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 assert.equal(E.conspireCount(s,0,bolt),1);assert.equal(E.conspireCount(s,0,draw),0);
}

// Forgotten Cellar grants graveyard casting and diverts later cards into exile.
{
 const s=table(),room=put(s,0,{name:'Walk-In Closet // Forgotten Cellar',layout:'split',
  type_line:'Enchantment — Room // Enchantment — Room',card_faces:[
   {name:'Walk-In Closet',type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:'You may play lands from your graveyard.'},
   {name:'Forgotten Cellar',type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:'When you unlock this door, you may cast spells from your graveyard this turn, and if a card would be put into your graveyard from anywhere this turn, exile it instead.'}
  ]},'hand');
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'graveyard');
 const controlled=put(s,1,elf('Stolen Ally'),'field',{owner:0});
 assert.equal(E.graveCasting(s,0,kill,'native'),null);
 E.cast(s,0,room.id);both(s);E.unlock(s,0,room.id,1);both(s);
 assert.equal(E.graveCasting(s,0,kill,'native'),kill);
 E.cast(s,0,kill.id,controlled.id,null,{grave:'native'});both(s);
 assert.ok(s.players[0].exile.includes(kill));assert.ok(s.players[0].exile.includes(controlled));assert.ok(!s.diedThisTurn);
}

// Gazebo may return only permanent cards deposited by its own mill effect.
{
 const s=table(),old=put(s,0,elf('Old'),'graveyard');
 const a=put(s,0,elf('First'),'library'),b=put(s,0,forest,'library');
 const instant=put(s,0,{name:'Trick',type_line:'Instant',mana_cost:'{0}',oracle_text:'Scry 1.'},'library');
 s.players[0].library=[a,b,instant,...s.players[0].library.slice(0,1)];
 const gazebo=put(s,0,{name:'Greenhouse // Rickety Gazebo',layout:'split',
  type_line:'Enchantment — Room // Enchantment — Room',card_faces:[
   {name:'Greenhouse',type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:'Lands you control have "{T}: Add one mana of any color."'},
   {name:'Rickety Gazebo',type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:'When you unlock this door, mill four cards, then return up to two permanent cards from among them to your hand.'}
  ]},'hand');
 E.cast(s,0,gazebo.id,null,null,{face:1});both(s);both(s);
 assert.equal(s.pending.mode,'recoverMilled');
 assert.ok(!s.pending.ids.includes(old.id)&&!s.pending.ids.includes(instant.id));
 E.lookDone(s,0,[a.id,b.id]);assert.deepEqual(s.players[0].hand,[a,b]);
}

// A Dragon card revealed for Molten Exhale stays in hand.
{
 const s=table(),dragon=put(s,0,creature('Dragon','{R}',3,3,'Flying','Creature — Dragon'),'hand');
 const friend=put(s,0,elf('Friend')),enemy=put(s,1,elf('Enemy'));
 const molten=put(s,0,{name:'Molten Exhale',type_line:'Sorcery',mana_cost:'{R}',keywords:['Behold'],
  oracle_text:'You may cast this spell as though it had flash if you behold a Dragon as an additional cost to cast it.\nMolten Exhale deals 4 damage to target creature or planeswalker.'},'hand');
 lands(s,0,mountain,1);s.active=1;s.priority=0;
 assert.throws(()=>E.cast(s,0,molten.id,enemy.id),/main phase/);
 assert.throws(()=>E.cast(s,0,molten.id,enemy.id,null,{behold:friend.id}),/Choose a Dragon/);
 E.cast(s,0,molten.id,enemy.id,null,{behold:dragon.id});both(s);
 assert.ok(s.players[0].hand.includes(dragon));assert.ok(s.players[1].graveyard.includes(enemy));
 assert.ok(s.log.some(line=>/reveals Dragon/.test(line)));
}

// Beholding changes Dispelling Exhale's counterspell tax and leaves its Dragon untapped.
for(const boosted of [false,true]){
 const s=table(),island={name:'Island',type_line:'Basic Land — Island',oracle_text:'{T}: Add {U}.'};
 const dragon=put(s,0,creature('Dragon','{R}',3,3,'','Creature — Dragon'));
 lands(s,0,island,2);lands(s,1,island,3);
 const foe=put(s,1,{name:'Draw',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 const dispel=put(s,0,{name:'Dispelling Exhale',type_line:'Instant',mana_cost:'{1}{U}',keywords:['Behold'],
  oracle_text:'As an additional cost to cast this spell, you may behold a Dragon.\nCounter target spell unless its controller pays {2}. If a Dragon was beheld, counter that spell unless its controller pays {4} instead.'},'hand');
 E.pass(s,0);E.cast(s,1,foe.id);E.pass(s,1);
 E.cast(s,0,dispel.id,foe.id,null,boosted?{behold:dragon.id}:{});both(s);
 assert.equal(s.stack.some(item=>item.card===foe),!boosted);assert.equal(dragon.tapped,false);
}

// The draw trigger applies to a creature spell on the stack.
{
 const s=table();
 const guard=put(s,0,creature('Surrak, Elusive Hunter','{2}{G}',4,3,
  'Whenever a creature you control or a creature spell you control becomes the target of a spell or ability an opponent controls, draw a card.'));
 const incoming=put(s,0,creature('Ally','{0}',2,2),'hand');
 const counter=put(s,1,{name:'Dismiss Creature',type_line:'Instant',mana_cost:'{0}',oracle_text:'Counter target creature spell.'},'hand');
 E.cast(s,0,incoming.id);E.pass(s,0);E.cast(s,1,counter.id,incoming.id);
 assert.equal(s.stack.length,3);assert.equal(s.stack.at(-1).card.source,guard.id);
 both(s);assert.equal(s.players[0].hand.length,1);both(s);
 assert.ok(s.players[0].graveyard.includes(incoming));
}

// The discard alternative accepts one creature or requires two other cards.
{
 const s=table(),creatureCard=put(s,0,elf('Discard Creature'),'hand');
 const stories=put(s,0,{name:'Winternight Stories',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Draw three cards. Then discard two cards unless you discard a creature card.'},'hand');
 E.cast(s,0,stories.id);both(s);
 const land=s.players[0].hand.find(E.isLand);
 assert.throws(()=>E.lookDone(s,0,[land.id]),/Choose 2/);
 assert.throws(()=>E.lookDone(s,0,[land.id,land.id]),/Choose 2/);
 E.lookDone(s,0,[creatureCard.id]);assert.ok(s.players[0].graveyard.includes(creatureCard));assert.equal(s.players[0].hand.length,3);
}

// Counters on a card that leaves transfer by their last known types and quantities.
{
 const s=table(),target=put(s,0,elf('Receiver'));
 const hei=put(s,0,creature('Hei Bai, Spirit of Balance','{3}{G}',3,3,'When Hei Bai leaves the battlefield, put its counters on target creature you control.'),
  'field',{counters:{'+1/+1':2,stun:1}});
 const bounce=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{0}',oracle_text:"Return target creature to its owner's hand."},'hand');
 E.cast(s,0,bounce.id,hei.id);both(s);
 assert.deepEqual(hei.counters,{});E.targetDone(s,0,target.id);both(s);
 assert.deepEqual(target.counters,{'+1/+1':2,stun:1});
}

// Vivid counts each color once, even when more than one permanent has it.
{
 const s=table();
 put(s,0,elf('First'));put(s,0,elf('Second'));
 put(s,0,creature('Two Colors','{W}{U}',2,2));
 const card={...creature('Wildvine Pummeler','{7}{G}',5,5,'Vivid — Wildvine Pummeler costs {1} less to cast for each color among permanents you control.'),keywords:['Vivid']};
 assert.notEqual(kind(card),'manual');
 assert.equal(E.costFor(s,0,card),'{4}{G}');
}

// Opponent-only static modifiers apply under the permanent's current controller.
{
 const s=table(),ally=put(s,0,elf('Ally',3,3)),foe=put(s,1,goblin('Foe',3,3));
 const stone=put(s,0,{name:'Cumber Stone',type_line:'Artifact',mana_cost:'{3}{U}',oracle_text:'Creatures your opponents control get -1/-0.'});
 E.check(s);assert.equal(E.pw(ally),3);assert.equal(E.pw(foe),2);
 s.players[0].field.splice(s.players[0].field.indexOf(stone),1);s.players[1].field.push(stone);
 E.check(s);assert.equal(E.pw(ally),2);assert.equal(E.pw(foe),3);
}

// Undaunted counts each opposing seat still in the game.
{
 const s=table();
 s.players.push({field:[],eliminated:false},{field:[],eliminated:true});
 const spell={name:'Sublime Exhalation',type_line:'Sorcery',mana_cost:'{6}{W}',keywords:['Undaunted'],oracle_text:'Undaunted\nDestroy all creatures.'};
 assert.notEqual(kind(spell),'manual');assert.equal(E.costFor(s,0,spell),'{4}{W}');
 s.players[2].eliminated=true;assert.equal(E.costFor(s,0,spell),'{5}{W}');
}

// Returning an untyped creature is compulsory and allows choosing the entering creature.
{
 const s=table(),friend=put(s,0,elf());
 const drake=put(s,0,creature('Shrieking Drake','{0}',1,1,"Flying\nWhen Shrieking Drake enters, return a creature you control to its owner's hand."),'hand');
 E.cast(s,0,drake.id);both(s);assert.equal(s.stack.length,1);both(s);
 assert.deepEqual(s.pending.ids,[friend.id,drake.id]);
 E.lookDone(s,0,[drake.id]);assert.ok(s.players[0].hand.includes(drake));
}

// A Bargain payment enables the entrance fight, including the choice of target.
{
 const s=table(),artifact=put(s,0,C.basalt),foe=put(s,1,goblin('Opponent',2,2));
 const champion=put(s,0,{...creature("Agatha's Champion",'{0}',4,4,"Bargain\nTrample\nWhen this creature enters, if it was bargained, it fights up to one target creature you don't control."),keywords:['Bargain','Trample']},'hand');
 E.cast(s,0,champion.id,null,null,{kicked:true,kickSac:artifact.id});both(s);
 E.targetDone(s,0,foe.id);both(s);
 assert.ok(s.players[1].graveyard.includes(foe));assert.ok(s.players[0].graveyard.includes(artifact));
}

// Reanimation through a kicked ability grants haste and triggers a sacrifice at end of turn.
{
 const s=table(),fallen=put(s,0,elf('Fallen'),'graveyard');
 const atrocity=put(s,0,creature('Balduvian Atrocity','{0}',2,3,'Kicker {R}\nMenace\nWhen this creature enters, if it was kicked, return target creature card with mana value 3 or less from your graveyard to the battlefield. It gains haste. Sacrifice it at the beginning of the next end step.'),'hand');
 lands(s,0,mountain,1);
 E.cast(s,0,atrocity.id,null,null,{kicked:true});both(s);E.targetDone(s,0,fallen.id);both(s);
 assert.ok(E.has(fallen,'haste'));
 s.phase='main2';both(s);assert.ok(s.players[0].field.includes(fallen));both(s);
 assert.ok(s.players[0].graveyard.includes(fallen));
}

// Delayed spell copies wait for the first spell within their mana-value limit.
{
 const s=table();lands(s,0,mountain,3);
 const copy=put(s,0,{name:'Dual Strike',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'When you next cast an instant or sorcery spell with mana value 2 or less this turn, copy that spell. You may choose new targets for the copy.'},'hand');
 const dear=put(s,0,{name:'Study',type_line:'Sorcery',mana_cost:'{3}',oracle_text:'Draw a card.'},'hand');
 const cheap=put(s,0,{name:'Spark',type_line:'Instant',mana_cost:'{0}',oracle_text:'Spark deals 1 damage to any target.'},'hand');
 E.cast(s,0,copy.id);both(s);E.cast(s,0,dear.id);assert.equal(s.stack.length,1);both(s);
 E.cast(s,0,cheap.id,'player1');assert.equal(s.stack.length,2);both(s);
 E.targetDone(s,0,'player0');both(s);both(s);
 assert.equal(s.players[0].life,19);assert.equal(s.players[1].life,19);
 assert.equal(s.players[0].nextSpellCopies.length,0);
}

// Cumulative upkeep adds an age counter before calculating the cost.
{
 const s=table();
 const remora=put(s,0,{name:'Mystic Remora',type_line:'Enchantment',mana_cost:'{U}',keywords:['Cumulative upkeep'],oracle_text:'Cumulative upkeep {1}'});
 lands(s,0,island,2);
 const upkeep=()=>{s.phase='end';both(s);s.phase='end';both(s);both(s);};
 upkeep();assert.equal(remora.counters.age,1);assert.equal(s.pending.cost,'{1}');
 E.lookDone(s,0,['pay']);assert.equal(s.players[0].field.filter(c=>E.isLand(c)&&c.tapped).length,1);
 upkeep();assert.equal(remora.counters.age,2);assert.equal(s.pending.cost,'{2}');
 E.lookDone(s,0,['pay']);assert.equal(s.players[0].field.filter(c=>E.isLand(c)&&c.tapped).length,2);
 upkeep();assert.equal(s.pending,null);assert.ok(s.players[0].graveyard.includes(remora));
}

// Declining the discard upkeep still leaves an age counter for the death trigger.
{
 const s=table(),card=put(s,0,forest,'hand');
 const sphinx=put(s,0,creature('Vexing Sphinx','{1}{U}{U}',4,4,
  'Flying\nCumulative upkeep—Discard a card.\nWhen Vexing Sphinx dies, draw a card for each age counter on it.'));
 s.phase='end';both(s);s.phase='end';both(s);both(s);
 assert.equal(s.pending.payLabel,'Discard 1 card');E.lookDone(s,0,[]);
 assert.ok(s.players[0].graveyard.includes(sphinx));assert.ok(s.players[0].hand.includes(card));
 both(s);assert.equal(s.players[0].hand.length,2);
}

// Switching is applied after stat boosts, and a second switch cancels the first.
{
 const s=table(),target=put(s,0,elf('Receiver',1,5));
 const shift=()=>put(s,0,{name:'Inversion',type_line:'Instant',mana_cost:'{0}',oracle_text:"Switch target creature's power and toughness until end of turn."},'hand');
 let spell=shift();E.cast(s,0,spell.id,target.id);both(s);assert.deepEqual([E.pw(target),E.tg(target)],[5,1]);
 const boost=put(s,0,{name:'Boost',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +3/+0 until end of turn.'},'hand');
 E.cast(s,0,boost.id,target.id);both(s);assert.deepEqual([E.pw(target),E.tg(target)],[5,4]);
 spell=shift();E.cast(s,0,spell.id,target.id);both(s);assert.deepEqual([E.pw(target),E.tg(target)],[4,5]);
}

// A pair-based block trigger runs once for each creature that blocked the attacker.
{
 const s=table(),attacker=put(s,0,creature('Inferno Elemental','{4}{R}{R}',4,4,
  'Whenever Inferno Elemental blocks or becomes blocked by a creature, Inferno Elemental deals 3 damage to that creature.','Creature — Elemental'));
 const first=put(s,1,goblin('First')),second=put(s,1,goblin('Second'));
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{[attacker.id]:[first.id,second.id]});
 assert.equal(s.stack.length,2);both(s);both(s);
 assert.ok(s.players[1].graveyard.includes(first));assert.ok(s.players[1].graveyard.includes(second));
}

// Two stat adjustments require distinct targets.
{
 const s=table(),ally=put(s,0,elf('Ally')),enemy=put(s,1,goblin('Enemy'));
 const spell=put(s,0,{name:'Leeching Bite',type_line:'Instant',mana_cost:'{0}',
  oracle_text:'Target creature gets +1/+1 until end of turn. Another target creature gets -1/-1 until end of turn.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,[ally.id,ally.id]),/legal target/);
 E.cast(s,0,spell.id,[ally.id,enemy.id]);both(s);
 assert.equal(E.pw(ally),3);assert.equal(E.pw(enemy),1);
}

// Changing a permanent spell's color carries through to the battlefield.
{
 const s=table();
 const card=put(s,0,creature('Receiver','{R}',2,2),'hand');
 const spell=put(s,1,{name:'Chaoslace',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target spell or permanent becomes white.'},'hand');
 lands(s,0,mountain,1);
 E.cast(s,0,card.id);E.pass(s,0);
 E.cast(s,1,spell.id,card.id);both(s);both(s);
 assert.ok(s.players[0].field.includes(card));
 const removal={name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target nonwhite creature.'};
 assert.ok(!E.targets(s,1,removal).includes(card.id));
 assert.deepEqual(card.colorChanges[0].colors,['W']);
}

// A temporary color choice overrides the earlier effect until cleanup.
{
 const s=table(),card=put(s,0,elf('Receiver'));
 const color=(name,line)=>put(s,0,{name,type_line:'Instant',mana_cost:'{0}',oracle_text:line},'hand');
 const lace=color('Lace','Target permanent becomes red.');
 E.cast(s,0,lace.id,card.id);both(s);
 const shift=color('Shift','Target creature becomes the color or colors of your choice until end of turn.');
 E.cast(s,0,shift.id,card.id);both(s);
 assert.equal(s.pending.mode,'chooseColors');
 assert.throws(()=>E.lookDone(s,0,['W','W']),/distinct colors/);
 E.lookDone(s,0,['W','U']);
 assert.deepEqual(card.colorChanges.at(-1).colors,['W','U']);
 s.phase='end';both(s);
 assert.deepEqual(card.colorChanges.map(change=>change.colors),[['R']]);
}

// Paid mana abilities skip the stack.
{
 const s=table();lands(s,0,forest,2);
 const fixer=put(s,0,{name:"Signpost Scarecrow",type_line:"Artifact Creature — Scarecrow",mana_cost:"{4}",power:"2",toughness:"4",oracle_text:"Vigilance\n{2}: Add one mana of any color."});
 E.activate(s,0,fixer.id,0);
 assert.equal(s.stack.length,0);assert.equal(s.players[0].pool.length,1);
 assert.equal(s.players[0].field.filter(c=>E.isLand(c)&&c.tapped).length,2);
}

// Selvala produces one color, counting equal creature powers only once.
{
 const s=table();
 const selvala=put(s,0,creature("Selvala, Eager Trailblazer","{2}{G}{W}",4,5,"{T}: Choose a color. Add one mana of that color for each different power among creatures you control."));
 put(s,0,elf("First",2,2));put(s,0,elf("Second",2,2));
 E.activate(s,0,selvala.id,0);
 assert.equal(s.stack.length,0);assert.ok(selvala.tapped);
 assert.equal(s.pending.mode,"effectChoice");E.lookDone(s,0,["U"]);
 assert.deepEqual(s.players[0].pool.map(unit=>unit.cols),[["U"],["U"]]);
}

// A Monument remains an artifact and loses its creature characteristics at cleanup.
{
 const s=table();lands(s,0,island,5);lands(s,0,forest,1);
 const monument=put(s,0,{name:"Dromoka Monument",type_line:"Artifact",mana_cost:"{3}",
  oracle_text:"{T}: Add {G} or {W}.\n{4}{G}{W}: Dromoka Monument becomes a 4/4 green and white Dragon artifact creature with flying until end of turn."});
 lands(s,0,{name:"Plains",type_line:"Basic Land — Plains",oracle_text:"{T}: Add {W}."},1);
 E.activate(s,0,monument.id,0);both(s);
 assert.deepEqual([E.pw(monument),E.tg(monument)],[4,4]);assert.ok(E.has(monument,"flying"));
 const remove={name:"Removal",type_line:"Instant",mana_cost:"{0}",oracle_text:"Destroy target artifact."};
 assert.ok(E.targets(s,1,remove).includes(monument.id));
 s.phase="end";both(s);assert.equal(monument.animation,undefined);
}

// The equipped attack can only target a creature controlled by the attacked seat.
{
 const s=table();s.players.push({...E.clone(s.players[1]),field:[]});
 const attacker=put(s,0,elf("Attacker")),other=put(s,1,goblin("Other opponent"));
 const blocker=put(s,2,goblin("Defender"));
 const lasso=put(s,0,{name:"Thunder Lasso",type_line:"Artifact — Equipment",mana_cost:"{3}",
  oracle_text:"Equipped creature gets +1/+1.\nWhenever equipped creature attacks, tap target creature defending player controls.\nEquip {2}"},
  "field",{attachedTo:attacker.id});
 assert.notEqual(kind(lasso),"manual");
 toCombat(s);E.attack(s,0,[attacker.id],{[attacker.id]:"player2"});
 assert.deepEqual(s.pending.ids,[blocker.id]);
 E.targetDone(s,0,blocker.id);
 for(let i=0;i<3;i++)E.pass(s,s.priority);
 assert.ok(blocker.tapped);assert.ok(!other.tapped);
}

// The graveyard activation exiles its source as a cost and targets another card.
{
 const s=table(),target=put(s,0,elf("Fallen"),"graveyard");
 const agent=put(s,0,creature("Bonebind Orator","{B}",1,1,
  "{0}, Exile this card from your graveyard: Return another target creature card from your graveyard to your hand."),"graveyard");
 assert.throws(()=>E.activate(s,0,agent.id,0,agent.id),/legal target/);
 E.activate(s,0,agent.id,0,target.id);assert.ok(s.players[0].exile.includes(agent));
 both(s);assert.ok(s.players[0].hand.includes(target));
}

// The card is discarded as a cost before the draw resolves.
{
 const s=table(),discard=put(s,0,forest,"hand");
 const knight=put(s,0,creature("Charging Strifeknight","{1}{R}",2,2,"{T}, Discard a card: Draw a card."));
 E.activate(s,0,knight.id,0,null,null,discard.id);
 assert.ok(knight.tapped);assert.ok(s.players[0].graveyard.includes(discard));
 assert.equal(s.players[0].hand.length,0);
 both(s);assert.equal(s.players[0].hand.length,1);
}

// The target deals the damage, including lifelink for its own controller.
{
 const s=table(),target=put(s,1,creature("Receiver","{W}",3,2,"Lifelink"));
 const spell=put(s,0,{name:"Justice Strike",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Target creature deals damage to itself equal to its power."},"hand");
 E.cast(s,0,spell.id,target.id);both(s);
 assert.ok(s.players[1].graveyard.includes(target));assert.equal(s.players[1].life,23);
}

// A flying-only sweeper leaves grounded creatures untouched.
{
 const s=table(),flyer=put(s,0,creature("Flyer","{U}",2,2,"Flying")),grounded=put(s,1,goblin("Grounded"));
 const spell=put(s,0,{name:"Needle Storm",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Needle Storm deals 4 damage to each creature with flying."},"hand");
 E.cast(s,0,spell.id);both(s);
 assert.ok(s.players[0].graveyard.includes(flyer));assert.ok(s.players[1].field.includes(grounded));
}

// Spell limits count earlier casts and are tracked per player.
{
 const s=table();
 const draw=(p,name)=>put(s,p,{name,type_line:"Instant",mana_cost:"{0}",oracle_text:"Draw a card."},"hand");
 const a=draw(0,"First"),b=draw(0,"Second"),other=draw(1,"Opponent");
 const law=put(s,0,{name:"Rule of Law",type_line:"Enchantment",mana_cost:"{2}{W}",
  oracle_text:"Each player can’t cast more than one spell each turn."});
 E.cast(s,0,a.id);both(s);
 assert.throws(()=>E.cast(s,0,b.id),/limits the spells/);
 assert.ok(E.canCastNow(s,1,other));
 s.players[0].field.splice(s.players[0].field.indexOf(law),1);
 E.cast(s,0,b.id);both(s);
}

// Deafening Silence allows creatures after the first noncreature spell.
{
 const s=table();
 const silence=put(s,0,{name:"Deafening Silence",type_line:"Enchantment",mana_cost:"{W}",
  oracle_text:"Each player can’t cast more than one noncreature spell each turn."});
 assert.notEqual(kind(silence),"manual");
 const a=put(s,0,{name:"Gift",type_line:"Artifact",mana_cost:"{0}",oracle_text:""},"hand");
 const b=put(s,0,creature("Creature","{0}",2,2),"hand");
 E.cast(s,0,a.id);both(s);assert.equal(E.canCastNow(s,0,a),false);
 E.cast(s,0,b.id);both(s);assert.ok(s.players[0].field.includes(b));
}

// An opponent’s Archon taps a nonbasic land as it enters.
{
 const s=table();
 put(s,1,creature("Archon of Emeria","{2}{W}",2,3,
  "Flying\nEach player can’t cast more than one spell each turn.\nNonbasic lands your opponents control enter tapped."));
 const land=put(s,0,{name:"Land",type_line:"Land",oracle_text:"{T}: Add {C}."},"hand");
 E.land(s,0,land.id);assert.ok(land.tapped);
}

// A named search runs on the stack and limits the cards the player can find.
{
 const s=table();
 const hawk=creature("Squadron Hawk","{0}",1,1,
  "Flying\nWhen Squadron Hawk enters, you may search your library for up to three cards named Squadron Hawk, reveal them, put them into your hand, then shuffle.");
 const spell=put(s,0,hawk,"hand");
 const copies=Array.from({length:4},()=>put(s,0,hawk,"library"));
 E.cast(s,0,spell.id);both(s);assert.equal(s.stack.length,1);both(s);
 assert.equal(s.pending.mode,"effectChoice");E.lookDone(s,0,["search"]);
 assert.deepEqual(s.pending.ids,copies.slice(0,3).map(c=>c.id));
 E.lookDone(s,0,copies.slice(0,3).map(c=>c.id));
 assert.deepEqual(s.players[0].hand,copies.slice(0,3));
 assert.ok(s.players[0].library.includes(copies[3]));
}

// Graveyard discounts count each matching card once.
{
 const s=table();
 put(s,0,{name:"Both",layout:"split",type_line:"Instant // Sorcery",oracle_text:""},"graveyard");
 put(s,0,{name:"Lesson",type_line:"Sorcery",oracle_text:""},"graveyard");
 put(s,0,elf("Unrelated"),"graveyard");
 put(s,1,{name:"Opponent spell",type_line:"Instant",oracle_text:""},"graveyard");
 const reveler=creature("Bedlam Reveler","{6}{R}{R}",3,4,
  "Bedlam Reveler costs {1} less to cast for each instant and sorcery card in your graveyard.");
 assert.equal(E.costFor(s,0,reveler),"{4}{R}{R}");
}

// Equipment affinity counts attached and unattached Equipment.
{
 const s=table();
 const wearer=put(s,0,elf());
 put(s,0,C.hammer,"field",{attachedTo:wearer.id});put(s,0,C.cloak);put(s,0,C.basalt);put(s,1,C.helm);
 const finisher=creature("Oxidda Finisher","{5}{R}{R}",7,5,"Affinity for Equipment\nTrample");
 assert.equal(E.costFor(s,0,finisher),"{3}{R}{R}");
}

// Setting base stats preserves counters and pumps and expires at cleanup.
{
 const s=table(),card=put(s,0,elf("Receiver",5,6),"field",{counters:{"+1/+1":2}});
 const spell=put(s,0,{name:"Diminish",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Target creature has base power and toughness 1/1 until end of turn."},"hand");
 const boost=put(s,0,{name:"Boost",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Target creature gets +2/+0 until end of turn."},"hand");
 E.cast(s,0,boost.id,card.id);both(s);E.cast(s,0,spell.id,card.id);both(s);
 assert.deepEqual([E.pw(card),E.tg(card)],[5,3]);
 s.phase="end";both(s);assert.deepEqual([E.pw(card),E.tg(card)],[7,8]);
}

// Alliance goes on the stack when another creature enters.
{
 const s=table();
 const avatar=put(s,0,{...creature("East Wind Avatar","{2}{R}",2,3,
  "Alliance — Whenever another creature you control enters, East Wind Avatar gets +1/+0 until end of turn."),keywords:["Alliance"]});
 const newcomer=put(s,0,creature("Newcomer","{0}",2,2),"hand");
 E.cast(s,0,newcomer.id);both(s);assert.equal(s.stack.length,1);assert.equal(E.pw(avatar),2);
 both(s);assert.equal(E.pw(avatar),3);
}

// A two-color counter can target either stated color.
{
 const s=table();lands(s,0,mountain,1);lands(s,0,forest,1);lands(s,0,island,1);
 const counter={name:"Flashfreeze",type_line:"Instant",mana_cost:"{0}",oracle_text:"Counter target red or green spell."};
 for(const [color,valid] of [["R",true],["G",true],["U",false]]){
  const spell=put(s,0,creature("Creature","{"+color+"}",2,2),"hand");
  E.cast(s,0,spell.id);assert.equal(E.targets(s,1,counter).includes(spell.id),valid);both(s);
 }
}

// Empower creates a token, then adds loyalty to the existing token on later casts.
{
 const s=table();
 const spell=()=>put(s,0,{name:"No Admittance",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Empower Jace 2.",keywords:["Empower Jace"]},"hand");
 E.cast(s,0,spell().id);both(s);
 const jace=s.players[0].field[0];
 assert.ok(jace.token&&E.isWalker(jace));assert.equal(jace.counters.loyalty,2);
 assert.equal(E.support(jace).abilities.length,2);
 E.cast(s,0,spell().id);both(s);assert.deepEqual(s.players[0].field,[jace]);
 assert.equal(jace.counters.loyalty,4);
}

// Token doubling leaves the choice of Jace open until loyalty is added.
{
 const s=table();
 put(s,0,{name:"Doubling Season",type_line:"Enchantment",mana_cost:"{4}{G}",
  oracle_text:"If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead."});
 const spell=put(s,0,{name:"Practice",type_line:"Sorcery",mana_cost:"{0}",oracle_text:"Empower Jace 2."},"hand");
 E.cast(s,0,spell.id);both(s);
 const tokens=s.players[0].field.filter(c=>c.token);
 assert.equal(tokens.length,2);assert.deepEqual(s.pending.ids,tokens.map(c=>c.id));
 E.lookDone(s,0,[tokens[1].id]);
 assert.deepEqual(s.players[0].field.filter(c=>c.token),[tokens[1]]);assert.equal(tokens[1].counters.loyalty,2);
}

// The two predefined tokens have usable mana and counter abilities.
{
 const s=table(),target=put(s,0,elf("Receiver"));
 const spell=put(s,0,{name:"Supplies",type_line:"Sorcery",mana_cost:"{0}",oracle_text:"Create a Heartwood token. Create a Mutagen token."},"hand");
 E.cast(s,0,spell.id);both(s);
 const heartwood=s.players[0].field.find(c=>c.name==="Heartwood"),mutagen=s.players[0].field.find(c=>c.name==="Mutagen");
 assert.deepEqual(E.manaColors(heartwood),["R","G"]);
 E.activate(s,0,mutagen.id,0,target.id);both(s);
 assert.equal(target.counters["+1/+1"],1);assert.ok(!s.players[0].field.includes(mutagen));
}

// A mana source can tap a summoning-sick helper, but cannot tap itself twice.
{
 const s=table(),helper=put(s,0,elf("Helper"),"field",{sick:true});
 const line="{T}, Tap an untapped creature you control: Add one mana of any color.";
 const source=put(s,0,creature("Loam Dryad","{G}",1,2,line));
 assert.deepEqual(E.tapHelpers(s.players[0],source),[helper]);
 assert.throws(()=>E.activate(s,0,source.id,0,null,null,source.id),/untapped creature/);
 assert.ok(!source.tapped&&!helper.tapped);
 E.activate(s,0,source.id,0,null,null,helper.id);
 assert.ok(source.tapped&&helper.tapped);assert.equal(s.stack.length,0);
 const spell=put(s,0,creature("Receiver","{B}",1,1),"hand");
 E.cast(s,0,spell.id);both(s);assert.ok(s.players[0].field.includes(spell));
}

// The bot activates the Drum when the resulting mana unlocks a cast.
{
 const s=table();s.active=s.priority=1;
 const helper=put(s,1,elf("Helper"),"field",{sick:true});
 const drum=put(s,1,{name:"Springleaf Drum",type_line:"Artifact",mana_cost:"{1}",
  oracle_text:"{T}, Tap an untapped creature you control: Add one mana of any color."});
 const spell=put(s,1,creature("Receiver","{B}",2,2),"hand");
 assert.ok(E.bot(s));assert.ok(helper.tapped&&drum.tapped);
 assert.ok(E.bot(s));assert.equal(s.stack[0].card,spell);
}

// The Role is created when the player declines to discard.
{
 const s=table(),creature=put(s,0,elf());put(s,0,forest,"hand");
 const mark=put(s,0,{name:"Witch’s Mark",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"You may discard a card. If you do, draw two cards.\nCreate a Wicked Role token attached to up to one target creature you control."},"hand");
 E.cast(s,0,mark.id,[creature.id]);both(s);assert.equal(s.pending.mode,"offer");
 E.lookDone(s,0,[]);
 assert.equal(s.players[0].hand.length,1);
 assert.ok(s.players[0].field.some(c=>c.role==="Wicked"&&c.attachedTo===creature.id));
}

// Strategic Betrayal leaves the creature choice with the targeted player.
{
 const s=table();s.active=s.priority=1;
 const own=put(s,0,elf("Elf")),victim=put(s,0,elf("Other Elf")),dead=put(s,0,elf("Grave card"),"graveyard");
 const spell=put(s,1,{name:"Strategic Betrayal",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Target opponent exiles a creature they control and their graveyard."},"hand");
 E.cast(s,1,spell.id,"player0");both(s);
 assert.deepEqual(s.pending.ids,[own.id,victim.id]);E.lookDone(s,0,[victim.id]);
 assert.deepEqual(s.players[0].field,[own]);assert.deepEqual(s.players[0].exile,[victim,dead]);
}

// The death trigger uses the creature’s toughness before it left.
{
 const s=table();
 put(s,0,creature("South Wind Avatar","{3}{B}",3,3,"Whenever another creature you control dies, you gain life equal to its toughness."));
 const fallen=put(s,0,elf("Fallen",2,2),"field",{counters:{"+1/+1":2},tboost:1});
 const spell=put(s,0,{name:"Removal",type_line:"Instant",mana_cost:"{0}",oracle_text:"Destroy target creature."},"hand");
 E.cast(s,0,spell.id,fallen.id);both(s);assert.equal(s.players[0].life,20);
 both(s);assert.equal(s.players[0].life,25);
}

// Hurl into History captures the countered spell’s mana value before moving it.
{
 const s=table();lands(s,1,forest,2);s.active=s.priority=1;
 const victim=put(s,1,{...creature("Creature","{1}{G}",2,2),cmc:2},"hand");
 const hidden=put(s,0,{name:"Hidden",type_line:"Sorcery",mana_cost:"{2}",cmc:2,oracle_text:"Draw a card."},"library");
 s.players[0].library=[hidden,...s.players[0].library.filter(c=>c!==hidden)];
 const spell=put(s,0,{name:"Hurl into History",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Counter target artifact or creature spell. Discover X, where X is that spell’s mana value."},"hand");
 E.cast(s,1,victim.id);E.pass(s,1);E.cast(s,0,spell.id,victim.id);both(s);
 assert.ok(s.players[1].graveyard.includes(victim));
 assert.equal(s.pending.cap,2);assert.equal(s.pending.card,hidden.id);
 E.lookDone(s,0,[]);assert.ok(s.players[0].hand.includes(hidden));
}

// A blockers-step spell becomes available once blockers have been declared.
{
 const s=table(),attacker=put(s,0,elf("Attacker",4,4));
 const fog=put(s,0,{name:"Fog Patch",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Cast this spell only during the declare blockers step.\nAttacking creatures become blocked."},"hand");
 assert.equal(E.canCastNow(s,0,fog),false);
 toCombat(s);E.attack(s,0,[attacker.id]);assert.equal(E.canCastNow(s,0,fog),false);
 both(s);E.block(s,1,{});assert.ok(E.canCastNow(s,0,fog));
 E.cast(s,0,fog.id);both(s);assert.deepEqual(s.blocks[attacker.id],[]);
 both(s);assert.equal(s.players[1].life,20);
 assert.equal(E.canCastNow(s,0,fog),false);
}

// An attacker without blockers still assigns its damage if it has trample.
{
 const s=table(),attacker=put(s,0,creature("Attacker","{G}",4,4,"Trample"));
 const curtain=put(s,0,{name:"Curtain of Light",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Cast this spell only during combat after blockers are declared.\nTarget unblocked attacking creature becomes blocked.\nDraw a card."},"hand");
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{});
 E.cast(s,0,curtain.id,attacker.id);both(s);
 assert.equal(s.players[0].hand.length,1);
 assert.ok(!E.targets(s,0,curtain).includes(attacker.id));
 both(s);assert.equal(s.players[1].life,16);
}

// Before-blockers spells stop being legal when blockers are declared.
{
 const s=table(),attacker=put(s,0,elf());
 const panic=put(s,0,{name:"Panic",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Cast this spell only during combat before blockers are declared.\nTarget creature can’t block this turn."},"hand");
 assert.equal(E.canCastNow(s,0,panic),false);both(s);assert.ok(E.canCastNow(s,0,panic));
 toCombat(s);E.attack(s,0,[attacker.id]);assert.ok(E.canCastNow(s,0,panic));
 both(s);E.block(s,1,{});assert.equal(E.canCastNow(s,0,panic),false);
}

// An artifact arriving under this player’s control lets the Sentry attack.
{
 const s=table();
 const sentry=put(s,0,creature("Shipwreck Sentry","{1}{U}",3,3,
  "Defender\nAs long as an artifact entered the battlefield under your control this turn, Shipwreck Sentry can attack as though it didn’t have defender."));
 const land=put(s,0,{name:"Bridge",type_line:"Artifact Land",oracle_text:"{T}: Add {C}."},"hand");
 assert.ok(!E.canAttack(sentry,s.players[1],s));E.land(s,0,land.id);
 assert.ok(E.canAttack(sentry,s.players[1],s));assert.ok(E.has(sentry,"defender"));
 toCombat(s);E.attack(s,0,[sentry.id]);assert.deepEqual(s.attackers,[sentry.id]);
}

// A wheel discards the old hands and draws seven cards for each player.
{
 const s=table(),ours=put(s,0,forest,"hand"),theirs=put(s,1,mountain,"hand");
 const wheel=put(s,0,{name:"Wheel of Fortune",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Each player discards their hand, then draws seven cards."},"hand");
 E.cast(s,0,wheel.id);both(s);
 assert.deepEqual(s.players.map(p=>p.hand.length),[7,7]);
 assert.ok(s.players[0].graveyard.includes(ours));assert.ok(s.players[1].graveyard.includes(theirs));
}

// A graveyard shuffle moves only the target player’s graveyard.
{
 const s=table(),ours=put(s,0,forest,"graveyard"),theirs=put(s,1,mountain,"graveyard");
 const spell=put(s,0,{name:"Clear the Mind",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Target player shuffles their graveyard into their library.\nDraw a card."},"hand");
 E.cast(s,0,spell.id,"player1");both(s);
 assert.ok(s.players[1].library.includes(theirs));assert.equal(s.players[1].graveyard.length,0);
 assert.ok(s.players[0].graveyard.includes(ours));assert.equal(s.players[0].hand.length,1);
}

// Bloodrush discards the creature card as the cost of its combat ability.
{
 const s=table(),attacker=put(s,0,elf("Attacker",2,2)),spectator=put(s,0,elf("Spectator"));lands(s,0,mountain,1);
 const rush=put(s,0,{...creature("Rubblebelt Maaka","{3}{R}",3,3,
  "Bloodrush — {R}, Discard this card: Target attacking creature gets +3/+3 until end of turn."),keywords:["Bloodrush"]},"hand");
 assert.equal(E.canActivate(s,0,rush,0),false);
 toCombat(s);E.attack(s,0,[attacker.id]);both(s);E.block(s,1,{});
 assert.throws(()=>E.activate(s,0,rush.id,0,spectator.id),/legal target/);
 E.activate(s,0,rush.id,0,attacker.id);assert.ok(s.players[0].graveyard.includes(rush));
 assert.equal(E.pw(attacker),2);both(s);assert.equal(E.pw(attacker),5);
}

// An untap ability that says another cannot target its own source.
{
 const s=table(),land=put(s,0,forest,"field",{tapped:true});
 const follower=put(s,0,creature("Kiora’s Follower","{G}{U}",2,2,"{T}: Untap another target permanent."));
 assert.throws(()=>E.activate(s,0,follower.id,0,follower.id),/legal target/);
 E.activate(s,0,follower.id,0,land.id);both(s);
 assert.ok(follower.tapped);assert.ok(!land.tapped);
}

// The targeted spell’s controller can pay or decline a graveyard-based tax.
for(const pays of [false,true]){
 const s=table(),land=put(s,0,forest);put(s,1,mountain,"graveyard");
 const creature=put(s,0,{name:"Receiver",type_line:"Creature — Elf",mana_cost:"{0}",power:"2",toughness:"2"},"hand");
 const counter=put(s,1,{name:"Circular Logic",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Counter target spell unless its controller pays {1} for each card in your graveyard."},"hand");
 E.cast(s,0,creature.id);E.pass(s,0);E.cast(s,1,counter.id,creature.id);both(s);
 assert.equal(s.pending.controller,0);assert.equal(s.pending.cost,"{1}");
 E.lookDone(s,0,pays?["pay"]:[]);assert.equal(land.tapped,pays);
 if(pays){both(s);assert.ok(s.players[0].field.includes(creature));}
 else assert.ok(s.players[0].graveyard.includes(creature));
}

// A targeted copy can use a new target while the original keeps its target.
{
 const s=table();
 const burn=put(s,0,{name:"Spark",type_line:"Instant",mana_cost:"{0}",oracle_text:"Spark deals 2 damage to any target."},"hand");
 const copy=put(s,0,{name:"Twincast",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Copy target instant or sorcery spell. You may choose new targets for the copy."},"hand");
 E.cast(s,0,burn.id,"player1");E.cast(s,0,copy.id,burn.id);both(s);
 assert.equal(s.pending.mode,"spellCopy");E.targetDone(s,0,"player0");
 assert.equal(s.stack.length,2);assert.ok(s.stack[1].copy);
 both(s);both(s);assert.deepEqual(s.players.map(p=>p.life),[18,18]);
 assert.deepEqual(s.players[0].graveyard,[copy,burn]);
}

// Narset’s Reversal returns the original after the copy’s target is chosen.
{
 const s=table();
 const burn=put(s,0,{name:"Spark",type_line:"Instant",mana_cost:"{0}",oracle_text:"Spark deals 2 damage to any target."},"hand");
 const reversal=put(s,0,{name:"Reversal",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Copy target instant or sorcery spell, then return it to its owner’s hand. You may choose new targets for the copy."},"hand");
 assert.notEqual(kind(reversal),"manual");
 E.cast(s,0,burn.id,"player1");E.cast(s,0,reversal.id,burn.id);both(s);
 assert.ok(!s.players[0].hand.includes(burn));E.targetDone(s,0,"keep-original");
 assert.ok(s.players[0].hand.includes(burn));assert.equal(s.stack.length,1);
 both(s);assert.equal(s.players[1].life,18);
}

// A spell that forbids copying remains a legal target, but creates no copy.
{
 const s=table();
 const original=put(s,0,{name:"Study",type_line:"Instant",mana_cost:"{0}",oracle_text:"This spell can’t be copied.\nDraw a card."},"hand");
 const copy=put(s,0,{name:"Twincast",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Copy target instant or sorcery spell. You may choose new targets for the copy."},"hand");
 E.cast(s,0,original.id);E.cast(s,0,copy.id,original.id);both(s);
 assert.equal(s.stack.length,1);assert.ok(!s.pending);
 both(s);assert.equal(s.players[0].hand.length,1);
}

// The opponent copies its own draw spell while it is on the stack.
{
 const s=table();s.active=s.priority=1;
 const draw=put(s,1,{name:"Research",type_line:"Sorcery",mana_cost:"{0}",oracle_text:"Draw a card."},"hand");
 const copy=put(s,1,{name:"Twincast",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Copy target instant or sorcery spell. You may choose new targets for the copy."},"hand");
 E.cast(s,1,draw.id);assert.ok(E.bot(s));
 assert.equal(s.stack.at(-1).card,copy);
 both(s);both(s);both(s);assert.equal(s.players[1].hand.length,2);
}

// Commander Storm counts casts from the command zone, not copies on the stack.
{
 const s=table();
 put(s,0,elf("Commander"),"commandZone",{isCommander:true,commandCasts:2});
 const spell=put(s,0,{name:"Test Storm",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"When you cast this spell, copy it for each time you’ve cast your commander from the command zone this game. You may choose new targets for the copies.\nDraw a card."},"hand");
 E.cast(s,0,spell.id);assert.equal(s.stack.length,2);both(s);
 assert.equal(s.stack.filter(item=>item.copy).length,2);
 both(s);both(s);both(s);assert.equal(s.players[0].hand.length,3);
}

// Flashing back Increasing Vengeance produces two copies.
{
 const s=table();
 const draw=put(s,0,{name:"Study",type_line:"Instant",mana_cost:"{0}",oracle_text:"Draw a card."},"hand");
 const spell=put(s,0,{name:"Increasing Vengeance",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Copy target instant or sorcery spell you control. If this spell was cast from a graveyard, copy that spell twice instead. You may choose new targets for the copies.\nFlashback {0}"},"graveyard");
 E.cast(s,0,draw.id);E.cast(s,0,spell.id,draw.id,null,{flashback:true});both(s);
 assert.equal(s.stack.filter(item=>item.copy).length,2);assert.ok(s.players[0].exile.includes(spell));
 both(s);both(s);both(s);assert.equal(s.players[0].hand.length,3);
}

// A redirected spell keeps its controller’s targeting restrictions.
{
 const s=table();s.active=s.priority=1;
 const ours=put(s,0,elf("Ours")),first=put(s,1,goblin("First")),second=put(s,1,goblin("Second"));
 const buff=put(s,1,{name:"Boost",type_line:"Instant",mana_cost:"{0}",oracle_text:"Target creature you control gets +2/+2 until end of turn."},"hand");
 const redirect=put(s,0,{name:"Bolt Bend",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Change the target of target spell or ability with a single target."},"hand");
 E.cast(s,1,buff.id,first.id);E.pass(s,1);E.cast(s,0,redirect.id,buff.id);both(s);
 assert.deepEqual(s.pending.ids,[second.id]);assert.throws(()=>E.targetDone(s,0,ours.id),/legal new target/);
 E.targetDone(s,0,second.id);assert.equal(s.stack[0].target,second.id);both(s);
 assert.equal(E.pw(first),2);assert.equal(E.pw(second),4);
}

// Reroute can change an activated ability and draw a card afterward.
{
 const s=table(),caster=put(s,0,creature("Tinkerer","{R}",1,2,"{T}: Tinkerer deals 1 damage to any target."));
 const reroute=put(s,0,{name:"Reroute",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Change the target of target activated ability with a single target. Draw a card."},"hand");
 E.activate(s,0,caster.id,0,"player1");
 const ability=s.stack[0];assert.ok(ability.activated);
 E.cast(s,0,reroute.id,ability.card.id);both(s);
 E.targetDone(s,0,"player0");assert.equal(s.players[0].hand.length,1);
 both(s);assert.equal(s.players[0].life,19);assert.equal(s.players[1].life,20);
}

// Redirecting a spell to a new opposing target triggers ward.
{
 const s=table();s.active=s.priority=1;
 const ward=put(s,0,creature("Protected","{2}{U}",2,2,"Ward {2}"));
 const burn=put(s,1,{name:"Spark",type_line:"Instant",mana_cost:"{0}",oracle_text:"Spark deals 2 damage to any target."},"hand");
 const redirect=put(s,0,{name:"Bolt Bend",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Change the target of target spell or ability with a single target."},"hand");
 E.cast(s,1,burn.id,"player0");E.pass(s,1);E.cast(s,0,redirect.id,burn.id);both(s);
 E.targetDone(s,0,ward.id);assert.equal(s.stack.length,2);both(s);
 assert.equal(s.stack.length,0);assert.ok(s.players[1].graveyard.includes(burn));assert.equal(ward.damage,0);
}

// The redirect can swap distinct targets while preserving their spell slots.
{
 const s=table(),first=put(s,0,elf("First",3,3)),second=put(s,1,goblin("Second",3,3));
 const spell=put(s,0,{name:"Leeching Bite",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"Target creature gets +1/+1 until end of turn. Another target creature gets -1/-1 until end of turn."},"hand");
 const redirect=put(s,0,{name:"Turn Aside",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"You may choose new targets for target spell."},"hand");
 E.cast(s,0,spell.id,[first.id,second.id]);E.cast(s,0,redirect.id,spell.id);both(s);
 assert.ok(s.pending.ids.includes(second.id));E.targetDone(s,0,second.id);
 assert.equal(s.pending.canKeep,false);E.targetDone(s,0,first.id);
 assert.deepEqual(s.stack[0].target,[second.id,first.id]);both(s);
 assert.equal(E.pw(first),2);assert.equal(E.pw(second),4);
}

// Ricochet redirects the original spell before offering new targets for a copy.
{
 const s=table();
 const burn=put(s,0,{name:"Spark",type_line:"Instant",mana_cost:"{0}",oracle_text:"Spark deals 2 damage to any target."},"hand");
 const ricochet=put(s,0,{name:"Wild Ricochet",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"You may choose new targets for target instant or sorcery spell. Then copy that spell. You may choose new targets for the copy."},"hand");
 E.cast(s,0,burn.id,"player1");E.cast(s,0,ricochet.id,burn.id);both(s);
 E.targetDone(s,0,"player0");assert.equal(s.stack[0].target,"player0");
 assert.equal(s.pending.mode,"spellCopy");E.targetDone(s,0,"player1");
 both(s);both(s);assert.deepEqual(s.players.map(p=>p.life),[18,18]);
}

// Damage from a mana ability is preventable and is paid once per activation.
for(const prevent of [false,true]){
 const s=table();
 const elves=put(s,0,creature("Elves of Deep Shadow","{G}",1,1,"{T}: Add {B}. This creature deals 1 damage to you."));
 if(prevent){
  const ward=put(s,0,{name:"Shield",type_line:"Instant",mana_cost:"{0}",oracle_text:"Prevent the next 1 damage that would be dealt to you this turn."},"hand");
  E.cast(s,0,ward.id);both(s);
 }
 const spell=put(s,0,creature("Creature","{B}",2,2),"hand");
 E.cast(s,0,spell.id);assert.ok(elves.tapped);assert.equal(s.players[0].life,prevent?20:19);
}

// Ingest uses the current top card of the damaged player’s library when it resolves.
{
 const s=table(),drone=put(s,0,creature("Culling Drone","{1}{B}",2,2,"Devoid\nIngest"));
 const original=s.players[1].library[0],replacement=s.players[1].library[1];
 toCombat(s);E.attack(s,0,[drone.id]);both(s);E.block(s,1,{});both(s);
 assert.equal(s.players[1].life,18);assert.equal(s.stack.length,1);assert.equal(s.players[1].exile.length,0);
 s.players[1].library.shift();s.players[1].library.push(original);
 both(s);assert.deepEqual(s.players[1].exile,[replacement]);
}

// Awaken adds a land target, retains the land type, and can target the same land twice.
{
 const s=table(),land=put(s,0,forest);
 const spell=put(s,0,{name:"Earthen Arms",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Put two +1/+1 counters on target permanent.\nAwaken 4—{G}",keywords:["Awaken"]},"hand");
 assert.equal(E.costFor(s,0,spell,[land.id,land.id],{alt:"awaken"}),"{G}");
 assert.deepEqual(E.targets(s,0,E.awakenView(spell),null,false,[land.id]),[land.id]);
 E.cast(s,0,spell.id,[land.id,land.id],null,{alt:"awaken"});both(s);
 assert.ok(E.isLand(land)&&E.isCreature(land)&&E.has(land,"haste"));
 assert.deepEqual([E.pw(land),E.tg(land)],[6,6]);
 s.phase="end";both(s);assert.ok(E.isCreature(land));
 assert.equal(E.support(spell).isAwaken,undefined);
}

// An awakened spell still resolves its surviving target when the land is removed.
{
 const s=table(),land=put(s,0,forest),foe=put(s,1,goblin("Opponent"));
 const spell=put(s,0,{name:"Ruinous Path",type_line:"Sorcery",mana_cost:"{0}",
  oracle_text:"Destroy target creature or planeswalker.\nAwaken 4—{0}",keywords:["Awaken"]},"hand");
 const remove=put(s,1,{name:"Removal",type_line:"Instant",mana_cost:"{0}",oracle_text:"Destroy target land."},"hand");
 E.cast(s,0,spell.id,[foe.id,land.id],null,{alt:"awaken"});E.pass(s,0);E.cast(s,1,remove.id,land.id);
 both(s);both(s);assert.ok(s.players[0].graveyard.includes(land));assert.ok(s.players[1].graveyard.includes(foe));
}

// Blight is paid before resolution and may use a creature that will die.
{
 const s=table(),fodder=put(s,0,elf("Fodder",1,1)),foe=put(s,1,goblin("Opponent",3,3));
 const card=put(s,0,{name:"Cinder Strike",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"As an additional cost to cast this spell, you may blight 1.\nCinder Strike deals 2 damage to target creature. It deals 4 damage to that creature instead if this spell’s additional cost was paid."},"hand");
 assert.throws(()=>E.cast(s,0,card.id,foe.id,null,{kicked:true,kickSac:foe.id}),/creature you control/);
 E.cast(s,0,card.id,foe.id,null,{kicked:true,kickSac:fodder.id});
 assert.ok(s.players[0].graveyard.includes(fodder));assert.ok(s.players[1].field.includes(foe));
 both(s);assert.ok(s.players[1].graveyard.includes(foe));
}

// Blighting for Pyrrhic Strike requires both modes and cancels paired counters.
{
 const s=table(),fodder=put(s,0,elf("Fodder",2,3),"field",{counters:{"+1/+1":1}}),artifact=put(s,1,C.basalt);
 const foe=put(s,1,goblin("Opponent"),"field",{cmc:4});
 const card=put(s,0,{name:"Pyrrhic Strike",type_line:"Instant",mana_cost:"{0}",
  oracle_text:"As an additional cost to cast this spell, you may blight 2.\nChoose one. If this spell’s additional cost was paid, choose both instead.\n• Destroy target artifact or enchantment.\n• Destroy target creature with mana value 3 or greater."},"hand");
 assert.throws(()=>E.cast(s,0,card.id,artifact.id,null,{mode:0,kicked:true,kickSac:fodder.id}),/modes/);
 E.cast(s,0,card.id,[artifact.id,foe.id],null,{mode:[0,1],kicked:true,kickSac:fodder.id});
 assert.equal(fodder.counters["+1/+1"],0);assert.equal(fodder.counters["-1/-1"],1);
 both(s);assert.deepEqual(s.players[1].graveyard,[artifact,foe]);
}

// An optional blight trigger can be declined.
{
 const s=table();
 const source=put(s,0,creature("Sourbread Auntie","{0}",2,3,
  "When this creature enters, you may blight 2. If you do, create two 1/1 black and red Goblin creature tokens."),"hand");
 E.cast(s,0,source.id);both(s);assert.equal(s.stack.length,1);both(s);
 assert.deepEqual(s.pending.ids,[source.id,"decline"]);E.lookDone(s,0,["decline"]);
 assert.deepEqual(s.players[0].field,[source]);assert.ok(!source.counters?.["-1/-1"]);
}

// Sunburst counts colors spent on generic mana and leaves colorless mana out.
{
 const s=table();lands(s,0,forest,1);lands(s,0,mountain,1);
 put(s,0,{name:"Wastes",type_line:"Basic Land — Wastes",oracle_text:"{T}: Add {C}."});
 const card=put(s,0,creature("Suntouched Myr","{3}",0,0,"Sunburst","Artifact Creature — Myr"),"hand");
 E.cast(s,0,card.id);both(s);assert.ok(s.players[0].field.includes(card));
 assert.equal(card.counters["+1/+1"],2);assert.equal(E.pw(card),2);
}

// Converge counts distinct colors, even when two sources paid the same color.
for(const n of [2,3]){
 const s=table();lands(s,0,swamp,1);lands(s,0,mountain,1);lands(s,0,n===3?forest:mountain,1);
 const spell=put(s,0,{name:"Painful Truths",type_line:"Sorcery",mana_cost:"{2}{B}",
  oracle_text:"Converge — You draw X cards and lose X life, where X is the number of colors of mana spent to cast this spell."},"hand");
 E.cast(s,0,spell.id);both(s);
 assert.equal(s.players[0].hand.length,n);assert.equal(s.players[0].life,20-n);assert.equal(s.players[1].life,20);
}

// Counter removal is a cost, so Walking Ballista can activate with its last counter.
{
 const s=table(),ballista=put(s,0,creature("Walking Ballista","{X}{X}",0,0,
  "Remove a +1/+1 counter from this creature: It deals 1 damage to any target.","Artifact Creature — Construct"),"field",{counters:{"+1/+1":1}});
 E.activate(s,0,ballista.id,0,"player1");
 assert.ok(s.players[0].graveyard.includes(ballista));
 both(s);assert.equal(s.players[1].life,19);
}

// Collect Evidence discounts the spell and validates graveyard payment before casting.
{
 const s=table();lands(s,0,forest,2);
 const first=put(s,0,elf('First evidence'),'graveyard',{cmc:4});
 const second=put(s,0,elf('Second evidence'),'graveyard',{cmc:3});
 const striker=put(s,0,elf('Striker',3,3)),foe=put(s,1,goblin('Opponent',2,3));
 const card=put(s,0,{name:'Bite Down on Crime',type_line:'Sorcery',mana_cost:'{3}{G}',
  oracle_text:"As an additional cost to cast this spell, you may collect evidence 6. This spell costs {2} less to cast if evidence was collected.\nTarget creature you control deals damage equal to its power to target creature you don't control.",
  keywords:['Collect evidence']},'hand');
 assert.equal(kind(card),'spell');
 assert.throws(()=>E.cast(s,0,card.id,[striker.id,foe.id],null,{kicked:true,evidence:[first.id,first.id]}),/mana value/i);
 E.cast(s,0,card.id,[striker.id,foe.id],null,{kicked:true,evidence:[first.id,second.id]});
 assert.deepEqual(s.players[0].exile,[first,second]);
 assert.ok(s.players[1].field.includes(foe));both(s);
 assert.ok(s.players[1].graveyard.includes(foe));
}

// Collecting evidence during resolution triggers the Examiner after payment.
{
 const s=table();
 put(s,0,creature('Evidence Examiner','{G}{U}',2,2,
  'At the beginning of combat on your turn, you may collect evidence 4.\nWhenever you collect evidence, investigate.'));
 const first=put(s,0,elf('First evidence'),'graveyard',{cmc:3});
 const second=put(s,0,elf('Second evidence'),'graveyard',{cmc:2});
 both(s);both(s);
 assert.equal(s.pending.mode,'evidence');
 assert.throws(()=>E.lookDone(s,0,[first.id]),/mana value/i);
 E.lookDone(s,0,[first.id,second.id]);
 assert.deepEqual(s.players[0].exile,[first,second]);
 assert.equal(s.stack.length,1);both(s);
 assert.ok(s.players[0].field.some(c=>c.token&&c.name==='Clue'));
}

// Cancelling an activation leaves its tap and evidence costs unpaid.
{
 const s=table(),foe=put(s,1,goblin('Opponent'));
 const researcher=put(s,0,creature('Forensic Researcher','{2}{U}',1,3,
  "{T}, Collect evidence 3: Tap target creature you don't control."));
 const card=put(s,0,elf('Evidence'),'graveyard',{cmc:4});
 E.activate(s,0,researcher.id,0,foe.id);
 assert.equal(s.pending.mode,'evidence');E.lookDone(s,0,[]);
 assert.equal(researcher.tapped,false);assert.ok(s.players[0].graveyard.includes(card));
 E.activate(s,0,researcher.id,0,foe.id);E.lookDone(s,0,[card.id]);
 assert.ok(researcher.tapped);assert.equal(foe.tapped,false);
 assert.ok(s.players[0].exile.includes(card));both(s);assert.ok(foe.tapped);
}

// Melee counts opponents attacked directly. Dethrone sees a tie for the greatest life total.
{
 const s=table();
 const attacker=put(s,0,creature('Attacker','{2}{R}',2,2,'Melee\nDethrone'));
 const walker=put(s,1,{name:'Walker',type_line:'Planeswalker',loyalty:'3'},'field',{counters:{loyalty:3}});
 const second=put(s,0,elf('Second'));
 toCombat(s);E.attack(s,0,[attacker.id,second.id],{[attacker.id]:'player1',[second.id]:walker.id});
 assert.equal(s.stack.length,2);both(s);both(s);
 assert.equal(attacker.counters['+1/+1'],1);assert.equal(E.pw(attacker),4);
}

// Theorist's Proxy protects the next cast spell, then its protection is consumed.
{
 const s=table();lands(s,0,island,1);
 const proxy=put(s,0,creature("Theorist's Proxy",'{U}',1,1,
  "{U}, Sacrifice this creature: The next spell you cast this turn can't be countered."));
 const bolt={name:'Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Bolt deals 2 damage to any target.'};
 const counter={name:'Counterspell',type_line:'Instant',mana_cost:'{0}',oracle_text:'Counter target spell.'};
 E.activate(s,0,proxy.id,0);both(s);
 assert.ok(s.players[0].graveyard.includes(proxy));
 for(const protectedSpell of [true,false]){
  const spell=put(s,0,bolt,'hand'),reply=put(s,1,counter,'hand');
  E.cast(s,0,spell.id,'player1');E.pass(s,0);
  E.cast(s,1,reply.id,spell.id);both(s);
  assert.equal(s.stack.some(item=>item.card.id===spell.id),protectedSpell);
  if(protectedSpell)both(s);
 }
 assert.equal(s.players[1].life,18);
}

// In a life-total tie, Preacher gets both attack triggers.
{
 const s=table();
 const preacher=put(s,0,creature('Preacher of the Schism','{2}{B}',2,4,
  'Deathtouch\nWhenever this creature attacks the player with the most life or tied for most life, create a 1/1 white Vampire creature token with lifelink.\nWhenever this creature attacks while you have the most life or are tied for most life, you draw a card and you lose 1 life.'));
 toCombat(s);E.attack(s,0,[preacher.id],{[preacher.id]:'player1'});
 assert.equal(s.stack.length,2);both(s);both(s);
 assert.equal(s.players[0].life,19);assert.equal(s.players[0].hand.length,1);
 assert.ok(s.players[0].field.some(c=>c.token&&c.name==='Vampire token'&&E.has(c,'lifelink')));
}

// Adamant counts the mana actually paid for generic symbols as well as colored symbols.
for(const red of [2,3]){
 const s=table();lands(s,0,mountain,red);lands(s,0,forest,3-red);
 const spell=put(s,0,{name:'Slaying Fire',type_line:'Instant',mana_cost:'{2}{R}',
  oracle_text:'Slaying Fire deals 3 damage to any target.\nAdamant — If at least three red mana was spent to cast this spell, it deals 4 damage instead.'},'hand');
 E.cast(s,0,spell.id,'player1');both(s);
 assert.equal(s.players[1].life,red===3?16:17);
}

// Cauldron's Gift mills before the player chooses a card to return.
{
 const s=table();lands(s,0,swamp,5);
 const creatureOnTop=put(s,0,elf('Top creature'),'library');
 s.players[0].library.unshift(s.players[0].library.pop());
 const spell=put(s,0,{name:"Cauldron's Gift",type_line:'Sorcery',mana_cost:'{4}{B}',
  oracle_text:'Adamant — If at least three black mana was spent to cast this spell, mill four cards.\nYou may choose a creature card in your graveyard. If you do, return it to the battlefield with an additional +1/+1 counter on it.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.ok(s.pending.ids.includes(creatureOnTop.id));
 E.lookDone(s,0,[creatureOnTop.id]);
 assert.ok(s.players[0].field.includes(creatureOnTop));
 assert.equal(creatureOnTop.counters['+1/+1'],1);
}

// A Room triggers Eerie on entry and when the second door is unlocked.
{
 const s=table();lands(s,0,island,2);
 const tracker=put(s,0,creature('Entity Tracker','{2}{U}',2,3,
  'Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, draw a card.','Enchantment Creature — Human Scout'));
 const fear=put(s,0,creature('Fear of Infinity','{1}{U}{B}',2,2,
  'Flying, lifelink\nFear of Infinity can’t block.\nEerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, you may return this card from your graveyard to your hand.','Enchantment Creature — Nightmare'),'graveyard');
 assert.equal(kind(tracker),'creature');assert.equal(kind(fear),'creature');
 const r=put(s,0,room(['Underwater Tunnel','{U}',''],['Slimy Aquarium','{U}',
  'When you unlock this door, manifest dread, then put a +1/+1 counter on that creature.']),'hand');
 E.cast(s,0,r.id);both(s);
 assert.equal(r.roomDoors,1);assert.equal(s.stack.length,2);
 both(s);E.lookDone(s,0,['decline']);both(s);
 assert.equal(s.players[0].hand.length,1);
 E.unlock(s,0,r.id,1);
 assert.equal(r.roomDoors,3);assert.equal(s.stack.length,3);
 both(s);E.lookDone(s,0,[fear.id]);both(s);both(s);
 assert.equal(s.pending.mode,'selectTop');E.lookDone(s,0,[s.pending.ids[0]]);
 const manifested=s.players[0].field.find(c=>c.hiddenFace);
 assert.ok(manifested);assert.equal(manifested.counters['+1/+1'],1);
 assert.ok(s.players[0].hand.includes(fear));
}

// Squad is an entry trigger and creates copies even if the original leaves in response.
{
 const s=table();lands(s,0,island,7);
 const card=put(s,0,creature('Sicarian Infiltrator','{2}{U}',1,2,
  'Flash\nSquad {2}\nBenediction of the Omnissiah — When this creature enters, draw a card.','Artifact Creature — Human Soldier'),'hand');
 const removal=put(s,1,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 assert.equal(kind(card),'creature');
 assert.throws(()=>E.cast(s,0,card.id,null,null,{squad:3}),/Not enough untapped lands/);
 E.cast(s,0,card.id,null,null,{squad:2});
 assert.equal(s.stack.length,1);both(s);
 assert.equal(s.stack.length,1);assert.equal(s.players[0].hand.length,1);
 E.pass(s,0);E.cast(s,1,removal.id,card.id);both(s);
 assert.ok(s.players[0].graveyard.includes(card));both(s);
 const copies=s.players[0].field.filter(c=>c.name===card.name);
 assert.equal(copies.length,2);const [copy]=copies;
 assert.ok(copy?.token);assert.equal(E.pw(copy),1);assert.equal(E.tg(copy),2);
 assert.equal(s.players[0].hand.length,3);assert.equal(s.stack.length,0);
}

// Craft pays from two different zones, then returns the source as a new permanent.
{
 const s=table();lands(s,0,swamp,6);
 const source=put(s,0,{name:'Craft Test // Crafted Test',layout:'transform',type_line:'Artifact // Creature — Horror',
  keywords:['Craft'],card_faces:[
   {name:'Craft Test',type_line:'Artifact',mana_cost:'{2}',oracle_text:'Craft with two creatures {5}{B}'},
   {name:'Crafted Test',type_line:'Creature — Horror',mana_cost:'',oracle_text:'Menace',power:'4',toughness:'4'}
  ]});
 const onField=put(s,0,elf('Field material'));
 const inGrave=put(s,0,elf('Graveyard material'),'graveyard');
 const enemy=put(s,1,elf('Ineligible material'));
 assert.equal(kind(source),'permanent');
 assert.throws(()=>E.activate(s,0,source.id,0,null,null,[onField.id,enemy.id]),/valid materials/);
 assert.equal(s.players[0].field.filter(c=>c.tapped).length,0);
 E.activate(s,0,source.id,0);
 assert.deepEqual(s.pending.ids,[inGrave.id,onField.id]);
 E.lookDone(s,0,[]);
 assert.ok(s.players[0].field.includes(source));
 E.activate(s,0,source.id,0);
 assert.throws(()=>E.lookDone(s,0,[inGrave.id,inGrave.id]),/different materials/);
 E.lookDone(s,0,[onField.id,inGrave.id]);
 assert.deepEqual(s.players[0].exile,[source,onField,inGrave]);
 assert.equal(s.stack.length,1);both(s);
 assert.ok(s.players[0].field.includes(source));assert.ok(E.has(source,'menace'));
 assert.equal(source.face,1);assert.ok(source.sick);
 assert.deepEqual(s.players[0].exile,[onField,inGrave]);
}

// The player targeted by Partner with makes the choice and searches their own library.
{
 const s=table();s.mode='manual';
 const card=put(s,0,{...creature('Source Partner','{0}',1,1,'Partner with Named Partner'),keywords:['Partner','Partner with']},'hand');
 const inOwn=put(s,0,elf('Named Partner'),'library');
 const inOther=put(s,1,elf('Named Partner'),'library');
 E.cast(s,0,card.id);both(s);
 assert.equal(s.pending.kind,'target');E.targetDone(s,0,'player1');both(s);
 assert.equal(s.pending.controller,1);
 E.lookDone(s,1,['search']);
 assert.deepEqual(s.pending.ids,[inOther.id]);
 E.lookDone(s,1,[inOther.id]);
 assert.ok(s.players[1].hand.includes(inOther));assert.ok(s.players[0].library.includes(inOwn));
}

// Behind the Mask makes a creature an artifact, with alternate stats if evidence was paid.
for(const kicked of [false,true]){
 const s=table();lands(s,0,island,1);
 const subject=put(s,0,elf('Mask subject',2,2));
 const evidence=put(s,0,elf('Evidence'),'graveyard',{cmc:6});
 const mask=put(s,0,{name:'Behind the Mask',type_line:'Instant',mana_cost:'{U}',
  oracle_text:'As an additional cost to cast this spell, you may collect evidence 6.\nUntil end of turn, target artifact or creature becomes an artifact creature with base power and toughness 4/3. If evidence was collected, it has base power and toughness 1/1 until end of turn instead.'},'hand');
 const shatter=put(s,0,{name:'Shatter',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 assert.deepEqual(E.targets(s,0,shatter),[]);
 E.cast(s,0,mask.id,subject.id,null,{kicked,evidence:[evidence.id]});both(s);
 assert.equal(E.pw(subject),kicked?1:4);assert.equal(E.tg(subject),kicked?1:3);
 assert.ok(E.targets(s,0,shatter).includes(subject.id));
 s.phase='end';both(s);
 assert.equal(E.pw(subject),2);assert.deepEqual(E.targets(s,0,shatter),[]);
}

// Kitnap taps its host even with a promised Gift, and adds stun counters when unpaid.
for(const kicked of [false,true]){
 const s=table();
 const creature=put(s,1,goblin('Kitnap target'));
 const aura=put(s,0,{name:'Kitnap',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:
  "Gift a card\nEnchant creature\nWhen this Aura enters, tap enchanted creature. If the gift wasn't promised, put three stun counters on it.\nYou control enchanted creature."},'hand');
 E.cast(s,0,aura.id,creature.id,null,{kicked});both(s);
 while(s.stack.length)both(s);
 assert.ok(creature.tapped);
 assert.equal(creature.counters?.stun||0,kicked?0:3);
 assert.equal(s.players[1].hand.length,kicked?1:0);
 assert.ok(s.players[0].field.includes(creature));
}

// Linked exile and linked return use separate stack items.
for(const leaveFirst of [false,true]){
 const s=table();
 const victim=put(s,1,elf('Oblivion Ring target'));
 const ring=put(s,0,{name:'Oblivion Ring',type_line:'Enchantment',mana_cost:'{0}',oracle_text:
  "When this enchantment enters, exile another target nonland permanent.\nWhen this enchantment leaves the battlefield, return the exiled card to the battlefield under its owner's control."},'hand');
 const removal=put(s,0,{name:'Disenchant',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact or enchantment.'},'hand');
 E.cast(s,0,ring.id);both(s);
 E.targetDone(s,0,victim.id);
 if(!leaveFirst){both(s);assert.ok(s.players[1].exile.includes(victim));}
 E.cast(s,0,removal.id,ring.id);both(s);
 assert.ok(s.players[0].graveyard.includes(ring));both(s);
 if(leaveFirst){both(s);assert.ok(s.players[1].exile.includes(victim));}
 else assert.ok(s.players[1].field.includes(victim));
}

// Each player decides whether to redraw before anyone's hand changes.
{
 const s=table();s.mode='manual';
 const playerHand=put(s,0,elf('Keeps this card'),'hand');
 const otherHand=put(s,1,elf('Discards this card'),'hand');
 const wheel=put(s,0,{name:"Raphael's Technique",type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'Each player may discard their hand and draw seven cards.'},'hand');
 E.cast(s,0,wheel.id);both(s);
 assert.equal(s.pending.controller,0);E.lookDone(s,0,['decline']);
 assert.equal(s.pending.controller,1);assert.ok(s.players[1].hand.includes(otherHand));
 E.lookDone(s,1,['redraw']);
 assert.deepEqual(s.players[0].hand,[playerHand]);
 assert.ok(s.players[1].graveyard.includes(otherHand));assert.equal(s.players[1].hand.length,7);
}

// The War Band counts damaged opponents once and ignores life loss from other causes.
{
 const s=table();
 const warBand=put(s,0,creature('Gnoll War Band','{5}{R}',5,5,
  'This spell costs {1} less to cast for each opponent who was dealt damage this turn.\nMenace\nMyriad'),'hand');
 const drain=put(s,0,{name:'Drain',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Each opponent loses 1 life.'},'hand');
 const burn=put(s,0,{name:'Scorch',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Scorch deals 1 damage to each opponent.'},'hand');
 E.cast(s,0,drain.id);both(s);
 assert.equal(E.costFor(s,0,warBand,null),'{5}{R}');
 E.cast(s,0,burn.id);both(s);
 assert.equal(E.costFor(s,0,warBand,null),'{4}{R}');
}

// Waterbend may tap sick creatures and a Treasure without sacrificing it. It never pays a blue symbol.
{
 const s=table();lands(s,0,island,1);
 const second=put(s,0,island,'field',{tapped:true});
 const helpers=Array.from({length:4},(_,i)=>put(s,0,elf('Helper '+i),'field',{sick:true}));
 const treasure=put(s,0,{name:'Treasure',token:true,type_line:'Token Artifact — Treasure',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.'});
 const spirit=put(s,0,creature('Benevolent River Spirit','{U}{U}',4,5,
  'As an additional cost to cast this spell, waterbend {5}.\nFlying, ward {2}\nWhen this creature enters, scry 2.'),'hand');
 // Colored mana can come from the Treasure, but that still leaves a generic mana unpaid.
 assert.throws(()=>E.cast(s,0,spirit.id),/Not enough untapped lands/);
 assert.ok(helpers.every(c=>!c.tapped)&&!treasure.tapped);
 second.tapped=false;
 E.cast(s,0,spirit.id);
 assert.ok(helpers.every(c=>c.tapped));
 assert.ok(s.players[0].field.includes(treasure)&&treasure.tapped);
 both(s);assert.ok(s.players[0].field.includes(spirit));
 assert.equal(s.pending.mode,'scry');
}

// A printed tap cost excludes the source from paying its own Waterbend.
{
 const s=table();
 const patrol=put(s,0,creature('North Pole Patrol','{2}{U}',1,3,'Waterbend {3}, {T}: Tap target creature an opponent controls.'));
 const foe=put(s,1,goblin('Patrol target'));
 lands(s,0,island,2);
 assert.equal(E.canActivate(s,0,patrol,0),false);
 const helper=put(s,0,elf('Helper'),'field',{sick:true});
 E.activate(s,0,patrol.id,0,foe.id);
 assert.ok(patrol.tapped&&helper.tapped&&!foe.tapped);both(s);assert.ok(foe.tapped);
}

// A Flare's free alternative requires a colored nontoken creature, paid before resolution.
{
 const s=table();
 const counter=put(s,0,{name:'Flare of Denial',type_line:'Instant',mana_cost:'{1}{U}{U}',oracle_text:
  "You may sacrifice a nontoken blue creature rather than pay this spell's mana cost.\nCounter target spell."},'hand');
 const card=put(s,0,creature('Blue permanent','{U}',1,1));
 const token=put(s,0,creature('Blue token','{U}',1,1),'field',{token:true});
 const spell=put(s,1,{name:'Spell',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.pass(s,0);E.cast(s,1,spell.id);E.pass(s,1);
 assert.deepEqual(E.extraChoices(s,0,counter,{alt:'flexPay'}),[card.id]);
 assert.throws(()=>E.cast(s,0,counter.id,spell.id,null,{alt:'flexPay',extra:token.id}),/eligible card for the alternative cost/);
 E.cast(s,0,counter.id,spell.id,null,{alt:'flexPay',extra:card.id});
 assert.ok(s.players[0].graveyard.includes(card));assert.ok(s.players[0].field.includes(token));
 both(s);assert.ok(s.players[1].graveyard.includes(spell));assert.equal(s.players[1].hand.length,0);
}

// A land that satisfies a life-payment condition need not be untapped.
{
 const s=table();put(s,0,swamp,'field',{tapped:true});
 const target=put(s,1,elf('Snuff Out target'));target.counters={shield:0};
 const spell=put(s,0,{name:'Snuff Out',type_line:'Instant',mana_cost:'{3}{B}',oracle_text:
  "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost.\nDestroy target nonblack creature. It can't be regenerated."},'hand');
 E.cast(s,0,spell.id,target.id,null,{alt:'flexPay'});
 assert.equal(s.players[0].life,16);both(s);
 assert.ok(s.players[1].graveyard.includes(target));
}

// A spell with a multi-land alternative cost requires distinct lands.
{
 const s=table();
 const one=put(s,0,island,'field',{tapped:true}),two=put(s,0,island,'field',{tapped:true});
 const spell=put(s,0,{name:'Gush',type_line:'Instant',mana_cost:'{4}{U}',oracle_text:
  "You may return two Islands you control to their owner's hand rather than pay this spell's mana cost.\nDraw two cards."},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,null,null,{alt:'flexPay',extra:[one.id,one.id]}),/2 eligible cards/);
 E.cast(s,0,spell.id,null,null,{alt:'flexPay',extra:[one.id,two.id]});
 assert.deepEqual(s.players[0].hand,[one,two]);both(s);
 assert.equal(s.players[0].hand.length,4);
}

// A land Aura checks its enchant restriction on cast and when control changes.
{
 const s=table();lands(s,0,plains,2);lands(s,1,forest,1);
 const basic=s.players[0].field[0],opposing=s.players[1].field[0];
 const nonbasic=put(s,0,{name:'Fancy Land',type_line:'Land — Plains',oracle_text:'{T}: Add {W}.'});
 const creature=put(s,1,goblin('Exile target'));
 const aura=put(s,0,{name:'Ossification',type_line:'Enchantment — Aura',mana_cost:'{1}{W}',oracle_text:
  "Enchant basic land you control\nWhen this Aura enters, exile target creature an opponent controls until this Aura leaves the battlefield."},'hand');
 assert.ok(E.targets(s,0,aura).includes(basic.id));
 assert.ok(!E.targets(s,0,aura).includes(opposing.id)&&!E.targets(s,0,aura).includes(nonbasic.id));
 E.cast(s,0,aura.id,basic.id);both(s);E.targetDone(s,0,creature.id);both(s);
 assert.ok(s.players[0].field.includes(aura)&&s.players[1].exile.includes(creature));
 s.players[0].field.splice(s.players[0].field.indexOf(basic),1);s.players[1].field.push(basic);
 E.check(s);
 assert.ok(s.players[0].graveyard.includes(aura)&&s.players[1].field.includes(creature));
}

// Choose an ETB mode before choosing that mode's target.
{
 const s=table();
 const target=put(s,1,C.basalt);
 const cleric=put(s,0,creature('Dawnbringer Cleric','{0}',1,3,
  'When this creature enters, choose one —\n• Cure Wounds — You gain 2 life.\n• Dispel Magic — Destroy target artifact.\n• Gentle Repose — Exile target card from a graveyard.'),'hand');
 E.cast(s,0,cleric.id);both(s);
 assert.equal(s.pending.mode,'effectChoice');assert.deepEqual(s.pending.ids,['0','1']);
 E.lookDone(s,0,['1']);assert.deepEqual(s.pending.ids,[target.id]);
 E.targetDone(s,0,target.id);both(s);
 assert.ok(s.players[1].graveyard.includes(target));assert.equal(s.players[0].life,20);
}

// Detain prevents mana abilities too, through the detained player's next turn.
{
 const s=table();lands(s,0,island,2);
 const elf=put(s,1,creature('Mana Elf','{G}',1,1,'{T}: Add {G}.'));
 const spell=put(s,0,{name:'Inaction Injunction',mana_cost:'{1}{U}',type_line:'Sorcery',
  oracle_text:'Detain target creature an opponent controls.\nDraw a card.'},'hand');
 E.cast(s,0,spell.id,elf.id);both(s);
 assert.deepEqual(E.manaColors(elf),[]);assert.ok(!E.canBlock(elf,creature('Attacker','{0}',1,1)));
 s.phase='end';both(s);assert.deepEqual(E.manaColors(elf),[]);
 s.phase='end';both(s);assert.deepEqual(E.manaColors(elf),['G']);
}

// A Shrine counts the battlefield when its ability resolves.
{
 const s=table();s.mode='manual';
 const honden={name:'Honden of Infinite Rage',type_line:'Legendary Enchantment — Shrine',mana_cost:'{2}{R}',
  oracle_text:'At the beginning of your upkeep, Honden of Infinite Rage deals damage to any target equal to the number of Shrines you control.'};
 put(s,1,honden);
 s.phase='end';both(s);assert.equal(s.pending.kind,'target');
 E.targetDone(s,1,'player0');
 put(s,1,{name:'Second Shrine',type_line:'Legendary Enchantment — Shrine',mana_cost:'{0}',oracle_text:''});
 both(s);assert.equal(s.players[0].life,18);
}

// Energy stays with the player, pays an activation, and cannot be overspent.
{
 const s=table();lands(s,0,island,1);
 const narrative=put(s,0,{name:'Tune the Narrative',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card. You get {E}{E}.'},'hand');
 const zealot=put(s,0,creature('Solstice Zealot','{2}{W}',2,3,'{T}, Pay {E}{E}: Tap target creature.'));
 const target=put(s,1,goblin('Energy target'));
 assert.equal(E.canActivate(s,0,zealot,0),false);
 E.cast(s,0,narrative.id);both(s);assert.equal(s.players[0].energy,2);
 E.activate(s,0,zealot.id,0,target.id);
 assert.equal(s.players[0].energy,0);assert.ok(!target.tapped);both(s);
 assert.ok(target.tapped);
}

// Library search excludes a card of the wrong type and one above the chosen mana value.
{
 const s=table();lands(s,0,forest,3);
 const eligible=put(s,0,elf('Two mana creature'),'library',{cmc:2});
 const expensive=put(s,0,elf('Three mana creature'),'library',{cmc:3});
 const spell=put(s,0,{name:"Nature's Rhythm",type_line:'Sorcery',mana_cost:'{X}{G}',oracle_text:
  'Search your library for a creature card with mana value X or less, put it onto the battlefield, then shuffle.'},'hand');
 E.cast(s,0,spell.id,null,null,{x:2});both(s);
 assert.deepEqual(s.pending.ids,[eligible.id]);
 E.lookDone(s,0,[eligible.id]);
 assert.ok(s.players[0].field.includes(eligible)&&s.players[0].library.includes(expensive));
}

// Ley Weaver needs two distinct lands and pays its tap cost only after picking both.
{
 const s=table();lands(s,0,island,2);
 const [first,second]=s.players[0].field;first.tapped=second.tapped=true;
 const weaver=put(s,0,creature('Ley Weaver','{3}{G}',2,2,'{T}: Untap two target lands.'));
 E.activate(s,0,weaver.id,0);
 E.targetDone(s,0,first.id);
 assert.ok(!weaver.tapped&&!s.pending.ids.includes(first.id));
 E.targetDone(s,0,second.id);
 assert.ok(weaver.tapped&&first.tapped&&second.tapped);both(s);
 assert.ok(!first.tapped&&!second.tapped);
}

// Rad counters persist and mill in the precombat main phase. Only nonlands cost life and rad counters.
{
 const s=table();s.phase='draw';s.players[0].rad=2;
 const deck=s.players[0].library,nonland=put(s,0,elf('Irradiated creature'),'library');
 deck.unshift(deck.pop());
 const landOnTop=deck[1];
 both(s);assert.equal(s.phase,'main1');assert.equal(s.stack.length,1);
 both(s);
 assert.equal(s.players[0].life,19);assert.equal(s.players[0].rad,1);
 assert.deepEqual(s.players[0].graveyard,[nonland,landOnTop]);
}

// A permanent control effect survives the turn and still sends the card to its owner's graveyard.
{
 const s=table();
 const target=put(s,1,elf('Stolen creature'));
 const steal=put(s,0,{name:'Steal',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Gain control of target creature.'},'hand');
 const destroy=put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,steal.id,target.id);both(s);
 assert.ok(s.players[0].field.includes(target));
 s.phase='end';both(s);assert.ok(s.players[0].field.includes(target));
 E.pass(s,1);E.cast(s,0,destroy.id,target.id);both(s);
 assert.ok(s.players[1].graveyard.includes(target));
}

// Palinchron chooses lands without targeting them, including lands controlled by another player.
{
 const s=table();
 lands(s,0,island,7);const opposing=put(s,1,mountain,'field',{tapped:true});
 const card=put(s,0,creature('Palinchron','{5}{U}{U}',4,5,
  "Flying\nWhen this creature enters, untap up to seven lands.\n{2}{U}{U}: Return this creature to its owner's hand.",'Creature — Illusion'),'hand');
 assert.equal(kind(card),'creature');E.cast(s,0,card.id);both(s);
 assert.equal(s.pending.mode,'untapGroup');assert.ok(s.pending.ids.includes(opposing.id));
 const own=s.players[0].field.filter(E.isLand);
 E.lookDone(s,0,[...own.slice(0,6).map(c=>c.id),opposing.id]);
 assert.deepEqual(own.map(c=>c.tapped),[false,false,false,false,false,false,true]);assert.equal(opposing.tapped,false);
}

// Ascend applies as the tenth permanent enters and lasts after its source leaves.
{
 const s=table();
 lands(s,0,forest,9);
 const arch=put(s,0,{name:'Arch of Orazca',type_line:'Land',mana_cost:'',keywords:['Ascend'],
  oracle_text:"Ascend\n{T}: Add {C}.\n{5}, {T}: Draw a card. Activate only if you have the city's blessing."},'hand');
 assert.equal(kind(arch),'land');assert.equal(s.players[0].cityBlessing,undefined);
 E.land(s,0,arch.id);assert.equal(s.players[0].cityBlessing,true);
 E.activate(s,0,arch.id,0);both(s);assert.equal(s.players[0].hand.length,1);
 const removal=put(s,0,{name:'Demolish',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy target land.'},'hand');
 E.cast(s,0,removal.id,arch.id);both(s);assert.ok(s.players[0].graveyard.includes(arch));assert.equal(s.players[0].cityBlessing,true);
}

// The monarch draws on the stack and can lose the title to combat damage.
{
 const s=table();lands(s,0,plains,4);
 const sentinels=put(s,0,creature('Palace Sentinels','{3}{W}',2,4,'When this creature enters, you become the monarch.',
  'Creature — Human Soldier'),'hand');
 const attacker=put(s,1,goblin('Raider'));
 E.cast(s,0,sentinels.id);both(s);assert.equal(s.players[0].monarch,true);
 s.phase='main2';both(s);assert.equal(s.stack.at(-1).card.name,'The monarch · ability');
 both(s);assert.equal(s.players[0].hand.length,1);
 s.active=s.priority=1;s.phase='attack';
 E.attack(s,1,[attacker.id]);both(s);E.block(s,0,{});both(s);
 assert.equal(s.players[0].monarch,true);both(s);assert.equal(s.players[1].monarch,true);assert.equal(s.players[0].monarch,false);
}

// Cycling and its rider resolve separately. The flying counter resolves before drawing.
{
 const s=table();lands(s,0,island,3);
 const host=put(s,0,elf('Counter recipient'));
 const oddity=put(s,0,creature('Avian Oddity','{3}{U}',2,4,
  'Flying\nCycling {2}{U}\nWhen you cycle this card, put a flying counter on target creature you control.','Creature — Bird'),'hand');
 E.cycle(s,0,oddity.id);assert.ok(s.players[0].graveyard.includes(oddity));assert.equal(s.players[0].hand.length,0);
 E.targetDone(s,0,host.id);both(s);assert.equal(host.counters.flying,1);
 assert.equal(s.players[0].hand.length,0);both(s);assert.equal(s.players[0].hand.length,1);
}

// Exploiting itself earns the tutor and declining the sacrifice leaves the creature in play.
for(const take of [false,true]){
 const s=table();lands(s,0,swamp,5);
 const sidisi=put(s,0,creature('Sidisi, Undead Vizier','{3}{B}{B}',4,6,
  'Deathtouch\nExploit\nWhen Sidisi exploits a creature, you may search your library for a card, put it into your hand, then shuffle.',
  'Legendary Creature — Zombie Naga'),'hand');
 assert.equal(kind(sidisi),'creature');E.cast(s,0,sidisi.id);both(s);both(s);
 assert.equal(s.pending.mode,'offer');E.lookDone(s,0,take?[sidisi.id]:[]);
 assert.equal(s.players[0].graveyard.includes(sidisi),take);
 if(take){
  both(s);assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['accept']);
  const found=s.pending.ids[0];E.lookDone(s,0,[found]);assert.ok(s.players[0].hand.some(c=>c.id===found));
 }else assert.equal(s.stack.length,0);
}

// A graveyard ability respects both its target zone and attack-step timing.
{
 const s=table();
 const hua=put(s,0,creature('Hua Tuo, Honored Physician','{1}{G}{G}',1,2,
  '{T}: Put target creature card from your graveyard on top of your library. Activate only during your turn, before attackers are declared.',
  'Legendary Creature — Human'));
 const own=put(s,0,elf('Own graveyard creature'),'graveyard');
 const opp=put(s,1,goblin('Other graveyard creature'),'graveyard');
 s.phase='main2';assert.equal(E.canActivate(s,0,hua,0),false);
 s.phase='main1';assert.equal(E.canActivate(s,0,hua,0),true);
 assert.throws(()=>E.activate(s,0,hua.id,0,opp.id),/legal target/);assert.equal(hua.tapped,false);
 E.activate(s,0,hua.id,0,own.id);both(s);assert.equal(s.players[0].library[0],own);
}

// A Powerstone pays for artifacts and abilities. It cannot pay for a nonartifact spell.
{
 const s=table();
 const spell=(name,type,mana_cost,oracle_text)=>({name,type_line:type,mana_cost,oracle_text});
 const create=put(s,0,spell('Make a stone','Sorcery','{0}','Create a Powerstone token.'),'hand');
 E.cast(s,0,create.id);both(s);
 const stone=s.players[0].field.find(c=>c.name==='Powerstone');
 assert.ok(stone);assert.ok(E.payment(s.players[0],'{1}',[stone.id]));
 const creature=put(s,0,elf('Nonartifact spell'),'hand');
 creature.mana_cost='{1}';
 assert.throws(()=>E.cast(s,0,creature.id,null,[stone.id]),/Not enough/);
 const artifact=put(s,0,spell('Artifact spell','Artifact','{1}',''),'hand');
 E.cast(s,0,artifact.id,null,[stone.id]);both(s);assert.ok(s.players[0].field.includes(artifact));
}

// An extended sacrifice instruction lets the affected player choose among eligible types.
{
 const s=table(),a=put(s,0,elf('Sacrifice candidate')),b=put(s,0,
  {name:'Spare artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 const land=put(s,0,forest);
 const cast=put(s,0,{name:'Sacrifice choice',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'You sacrifice a creature or artifact.'},'hand');
 E.cast(s,0,cast.id);both(s);
 assert.equal(s.pending.mode,'sacrificeGroup');assert.deepEqual(s.pending.ids,[a.id,b.id]);
 assert.throws(()=>E.lookDone(s,0,[land.id]),/Choose from/);
 E.lookDone(s,0,[b.id]);assert.ok(s.players[0].graveyard.includes(b));
 assert.ok(s.players[0].field.includes(a));
}

// Mixed damage groups use the same event and leave the caster's creatures untouched.
{
 const s=table(),mine=put(s,0,elf('Ally',1,1)),theirs=put(s,1,goblin('Opponent creature',1,1));
 const walker=put(s,1,{name:'Opponent walker',type_line:'Planeswalker',mana_cost:'{1}',loyalty:'2',oracle_text:'+1: Draw a card.'},
  'field',{counters:{loyalty:2}});
 const red=put(s,0,{name:'End the Festivities',type_line:'Sorcery',mana_cost:'{R}',
  oracle_text:'End the Festivities deals 1 damage to each opponent and each creature and planeswalker they control.'},'hand');
 lands(s,0,mountain,1);E.cast(s,0,red.id);both(s);
 assert.equal(s.players[1].life,19);assert.ok(s.players[1].graveyard.includes(theirs));
 assert.equal(walker.counters.loyalty,1);assert.ok(s.players[0].field.includes(mine));
}

// Delayed returns use the stack and create a new battlefield object.
{
 const s=table(),host=put(s,1,goblin('Blink recipient'),'field',{entrySerial:3});
 const blink=put(s,0,{name:'Swift Spiral',type_line:'Instant',mana_cost:'{0}',
  oracle_text:"Exile target nontoken creature. Return it to the battlefield under its owner's control at the beginning of the next end step."},'hand');
 s.entrySerial=3;E.cast(s,0,blink.id,host.id);both(s);
 assert.ok(s.players[1].exile.includes(host));assert.equal(s.players[1].field.includes(host),false);
 s.phase='main2';both(s);assert.ok(s.players[1].exile.includes(host));assert.ok(s.stack.at(-1).ability);
 both(s);assert.ok(s.players[1].field.includes(host));assert.ok(host.entrySerial>3);
}

// Multi-card additional costs fail before tapping mana or moving cards.
{
 const s=table();lands(s,0,island,1);
 const cards=[put(s,0,elf('First discard'),'hand'),put(s,0,forest,'hand')];
 const spell=put(s,0,{name:'Collect Thoughts',type_line:'Sorcery',mana_cost:'{U}',
  oracle_text:'As an additional cost to cast Collect Thoughts, discard two cards.\nDraw three cards.'},'hand');
 assert.equal(E.extraPickCount(spell),2);
 assert.throws(()=>E.cast(s,0,spell.id,null,null,{extra:[cards[0].id,cards[0].id]}),/eligible/);
 assert.equal(s.players[0].field[0].tapped,false);
 assert.ok(cards.every(c=>s.players[0].hand.includes(c)));
 E.cast(s,0,spell.id,null,null,{extra:cards.map(c=>c.id)});both(s);
 assert.ok(cards.every(c=>s.players[0].graveyard.includes(c)));assert.equal(s.players[0].hand.length,3);
}

// A multi-Treasure activation locks its costs until the player confirms the selection.
{
 const s=table();
 const knave=put(s,0,creature('Ruthless Knave','{2}{B}',3,2,'Sacrifice three Treasures: Draw a card.'));
 const treasure={name:'Treasure token',type_line:'Token Artifact — Treasure',mana_cost:'',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.'};
 const candidates=Array.from({length:4},()=>put(s,0,treasure,'field',{token:true}));
 E.activate(s,0,knave.id,0);assert.equal(s.pending.mode,'activationSelection');
 assert.equal(s.players[0].field.length,5);
 assert.throws(()=>E.lookDone(s,0,[candidates[0].id,candidates[0].id,candidates[1].id]),/distinct/);
 E.lookDone(s,0,candidates.slice(1).map(c=>c.id));both(s);
 assert.equal(s.players[0].hand.length,1);
 assert.ok(s.players[0].field.includes(candidates[0]));assert.equal(s.players[0].field.length,2);
}

// Both combat and damage triggers keep their original references through resolution.
{
 const s=table();
 const watcher=put(s,0,creature('Attack Watcher','{0}',2,2,'Whenever another creature you control attacks, put a +1/+1 counter on it.'));
 const attacker=put(s,0,elf('Attacking Elf'));
 s.phase='attack';E.attack(s,0,[attacker.id]);
 assert.equal(E.pw(attacker),2);both(s);
 assert.equal(E.pw(attacker),3);assert.equal(E.pw(watcher),2);
}
{
 const s=table(),nest=put(s,0,creature('Hornet Nest','{2}{G}',0,2,
  'Defender\nWhenever this creature is dealt damage, create that many 1/1 green Insect creature tokens with flying and deathtouch.'));
 const bolt=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 s.priority=1;E.cast(s,1,bolt.id,nest.id);both(s);
 assert.ok(s.players[0].graveyard.includes(nest));assert.equal(s.players[0].field.length,0);
 both(s);assert.equal(s.players[0].field.filter(c=>c.token&&E.has(c,'flying')&&E.has(c,'deathtouch')).length,2);
}

// The Aura stays attached to the player and triggers on that player's upkeep.
{
 const s=table();
 const curse=put(s,0,{name:'Curse of the Pierced Heart',type_line:'Enchantment — Aura Curse',mana_cost:'{0}',
  oracle_text:"Enchant player\nAt the beginning of enchanted player's upkeep, Curse of the Pierced Heart deals 1 damage to that player."},'hand');
 assert.equal(kind(curse),'aura');E.cast(s,0,curse.id,'player1');both(s);
 assert.equal(curse.attachedTo,'player1');
 s.phase='end';both(s);assert.equal(s.active,1);both(s);
 assert.equal(s.players[1].life,19);assert.equal(s.players[0].life,20);
}

// Landfall also works when another effect puts a land onto the battlefield.
{
 const s=table();const cat=put(s,0,creature('Landfall Cat','{1}{G}',2,2,
  'Landfall — Whenever a land you control enters, Landfall Cat gets +2/+2 until end of turn.'));
 const chosen=put(s,0,forest,'hand');
 const spiral=put(s,0,{name:'Growth Spiral',type_line:'Instant',mana_cost:'{0}',
  oracle_text:'Draw a card. You may put a land card from your hand onto the battlefield.'},'hand');
 E.cast(s,0,spiral.id);both(s);assert.equal(s.pending.mode,'handland');
 E.lookDone(s,0,[chosen.id]);assert.equal(E.pw(cat),2);both(s);assert.equal(E.pw(cat),4);
}

// A player can keep an optional permanent tapped while ordinary permanents untap.
{
 const s=table(),optional=put(s,0,creature('Slow Watcher','{0}',1,2,'You may choose not to untap this creature during your untap step.'),
  'field',{tapped:true}),ordinary=put(s,0,forest,'field',{tapped:true});
 s.active=s.priority=1;s.phase='end';both(s);
 assert.equal(s.pending.mode,'untapOptional');assert.deepEqual(s.pending.ids,[optional.id]);
 E.lookDone(s,0,[optional.id]);assert.equal(optional.tapped,true);assert.equal(ordinary.tapped,false);
 assert.equal(s.phase,'upkeep');
}

// Job select creates an ordinary Hero, then attaches the Equipment as the trigger resolves.
{
 const s=table();
 lands(s,0,plains,3);
 const arms=put(s,0,{name:"Paladin's Arms",type_line:'Artifact — Equipment',mana_cost:'{2}{W}',keywords:['Job select','Equip'],
  oracle_text:"Job select\nEquipped creature gets +2/+1, has ward {1}, and is a Knight in addition to its other types.\nLightbringer and Hero's Shield — Equip {4}"},'hand');
 E.cast(s,0,arms.id);both(s);assert.ok(s.stack.at(-1).ability);both(s);
 const hero=s.players[0].field.find(c=>c.token);
 assert.ok(hero);assert.equal(hero.power,'1');assert.equal(arms.attachedTo,hero.id);
 assert.equal(E.pw(hero),3);assert.equal(E.tg(hero),2);assert.equal(hero.skw.includes('ward:1'),true);
 const knightTest={name:'Knight boost',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target Knight creature gains lifelink until end of turn.'};
 assert.deepEqual(E.targets(s,0,knightTest),[hero.id]);
}

// Graft moves its counter onto a creature that entered under either player's control.
{
 const s=table();lands(s,0,forest,3);lands(s,1,mountain,1);
 const graft=put(s,0,creature('Vigean Hydropon','{2}{G}',0,0,"Graft 5\nThis creature can't attack or block."),'hand');
 E.cast(s,0,graft.id);both(s);assert.equal(graft.counters['+1/+1'],5);
 const newCard=put(s,1,creature('Newest creature','{R}',1,1),'hand');
 s.active=s.priority=1;E.cast(s,1,newCard.id);both(s);both(s);
 assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['accept']);
 assert.equal(graft.counters['+1/+1'],4);assert.equal(newCard.counters['+1/+1'],1);
}

// Blitz sacrifices at the end step and creates a distinct draw trigger.
{
 const s=table();lands(s,0,mountain,3);
 const victim=put(s,0,creature('Riveteers Requisitioner','{1}{R}',3,1,
  'When this creature dies, create a Treasure token.\nBlitz {2}{R}'),'hand');
 E.cast(s,0,victim.id,null,null,{alt:'blitz'});both(s);assert.ok(E.has(victim,'haste'));
 s.phase='main2';both(s);assert.ok(s.players[0].field.includes(victim));both(s);
 assert.ok(s.players[0].graveyard.includes(victim));assert.ok(s.players[0].field.some(c=>c.name==='Treasure'));
 both(s);assert.equal(s.players[0].hand.length,1);
}

// An effect can cast an opponent's spell from their graveyard for free.
{
 const s=table();
 const spell=put(s,0,{name:'Graveyard offer',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:'You may cast target instant or sorcery card from a graveyard without paying its mana cost. If that spell would be put into a graveyard, exile it instead.'},'hand');
 const stolen=put(s,1,{name:'Expensive insight',type_line:'Sorcery',mana_cost:'{6}{U}',oracle_text:'Draw two cards.'},'graveyard');
 assert.equal(kind(spell),'spell');
 E.cast(s,0,spell.id,stolen.id);both(s);
 assert.equal(s.pending.mode,'castOffer');assert.equal(s.pending.zone,'graveyard');
 E.cast(s,0,stolen.id,null,null,{offer:true});
 assert.equal(s.players[1].graveyard.length,0);both(s);
 assert.equal(s.players[0].hand.length,2);assert.ok(s.players[1].exile.includes(stolen));
}

// Impending keeps the enchantment off the creature target list until the end-step triggers resolve.
{
 const s=table();
 lands(s,0,mountain,1);
 const creatureCard=put(s,0,{...creature('Impending visitor','{4}{R}',5,5,
  'Impending 2—{R}\nWhen this creature enters, draw a card.','Enchantment Creature — Avatar'),keywords:['Impending']},'hand');
 E.cast(s,0,creatureCard.id,null,null,{alt:'impending'});both(s);
 assert.equal(creatureCard.counters.time,2);assert.equal(E.isCreature(creatureCard),false);both(s);
 assert.equal(s.players[0].hand.length,1);
 s.phase='main2';both(s);assert.equal(creatureCard.counters.time,2);both(s);
 assert.equal(creatureCard.counters.time,1);assert.equal(E.isCreature(creatureCard),false);
 s.active=s.priority=1;s.phase='main2';both(s);
 assert.equal(s.stack.length,0);assert.equal(creatureCard.counters.time,1);
 s.active=s.priority=0;s.phase='main2';both(s);both(s);
 assert.equal(creatureCard.counters.time,0);assert.equal(E.isCreature(creatureCard),true);
}

// Rummaging draws exactly the number of cards selected, including zero.
{
 const s=table(),one=put(s,0,forest,'hand'),two=put(s,0,mountain,'hand');
 const card={name:'Rummage',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Discard up to two cards, then draw that many cards.'};
 const spell=put(s,0,card,'hand');E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending.n,2);assert.equal(s.pending.optional,true);
 assert.throws(()=>E.lookDone(s,0,[one.id,one.id]),/Choose/);
 E.lookDone(s,0,[one.id]);
 assert.equal(s.players[0].hand.length,2);assert.ok(s.players[0].hand.includes(two));
 assert.ok(s.players[0].graveyard.includes(one));
 const next=put(s,0,card,'hand');E.cast(s,0,next.id);both(s);E.lookDone(s,0,[]);
 assert.equal(s.players[0].hand.length,2);
}

// Rally triggers for the arriving Ally itself and excludes an opponent's Allies.
{
 const s=table();
 const ally=put(s,0,{...creature('Firemantle Mage','{0}',2,2,
  'Rally — Whenever this creature or another Ally you control enters, creatures you control gain menace until end of turn.',
  'Creature — Human Shaman Ally'),keywords:['Rally']},'hand');
 E.cast(s,0,ally.id);both(s);assert.ok(s.stack.at(-1).ability);both(s);assert.ok(E.has(ally,'menace'));
 const opponentAlly=put(s,1,creature('Other Ally','{0}',2,2,'','Creature — Human Ally'),'hand');
 s.active=s.priority=1;E.cast(s,1,opponentAlly.id);both(s);assert.equal(s.stack.length,0);
}

// A spell with several targets only affects the distinct permanents actually selected.
{
 const s=table(),targets=Array.from({length:4},(_,i)=>put(s,1,elf('Target '+i)));
 const spell=put(s,0,{name:'Three taps',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Tap up to three target creatures an opponent controls.'},'hand');
 assert.equal(E.targetKind(spell).length,3);
 assert.throws(()=>E.cast(s,0,spell.id,[targets[0].id,targets[0].id,null]),/target/i);
 E.cast(s,0,spell.id,[targets[0].id,targets[2].id,null]);both(s);
 assert.deepEqual(targets.map(c=>c.tapped),[true,false,true,false]);
}

// Modal cast triggers use the ordinary mode and target choice flows.
{
 const s=table();
 const source=put(s,0,creature('Modal watcher','{0}',2,2,
  'Whenever you cast a noncreature spell, choose one —\n• You gain 2 life.\n• Draw a card.'));
 const spell=put(s,0,{name:'Spark',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Scry 1.'},'hand');
 assert.equal(kind(source),'creature');E.cast(s,0,spell.id);
 assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['0']);both(s);
 assert.equal(s.players[0].life,22);assert.equal(s.stack.at(-1).card,spell);
}

// A printed blocking restriction evaluates the declared blocker's current creature types.
{
 const s=table(),rat=put(s,0,creature('Bog Rats','{B}',1,1,"Bog Rats can't be blocked by Walls.",'Creature — Rat'));
 const wall=put(s,1,creature('Wall','{0}',0,4,'','Creature — Wall'));
 const elfCard=put(s,1,elf('Elf blocker'));
 assert.equal(kind(rat),'creature');assert.equal(E.canBlock(wall,rat),false);assert.equal(E.canBlock(elfCard,rat),true);
}

// A revealed card pays the additional cost without leaving its owner's hand.
{
 const s=table();lands(s,0,forest,1);
 const dino=put(s,0,creature('Dinosaur to reveal','{2}{G}',3,3,'','Creature — Dinosaur'),'hand');
 const spell=put(s,0,{name:'Reveal cost spell',type_line:'Sorcery',mana_cost:'{G}',oracle_text:
  'As an additional cost to cast this spell, reveal a Dinosaur card from your hand or pay {1}.\nDraw a card.'},'hand');
 assert.equal(kind(spell),'spell');
 assert.throws(()=>E.cast(s,0,spell.id),/not enough untapped lands/i);
 E.cast(s,0,spell.id,null,null,{behold:dino.id});both(s);
 assert.ok(s.players[0].hand.includes(dino));assert.equal(s.players[0].hand.length,2);
}

// A devotion permanent is a creature spell but only a creature permanent above the threshold.
{
 const s=table();lands(s,0,plains,1);
 const god=put(s,0,creature('Devotion God','{W}',4,4,
  "As long as your devotion to white is less than three, Devotion God isn't a creature.",'Legendary Enchantment Creature — God'),'hand');
 const ally=put(s,0,creature('Devoted ally','{W/U}{W}',2,2),'hand');lands(s,0,plains,2);
 E.cast(s,0,god.id);assert.equal(E.isCreature(god),true);both(s);assert.equal(E.isCreature(god),false);
 E.cast(s,0,ally.id);both(s);assert.equal(E.isCreature(god),true);
 const doom=put(s,1,{name:'Doom',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 s.priority=1;E.cast(s,1,doom.id,ally.id);both(s);assert.equal(E.isCreature(god),false);
}

// A triggered effect gives its victim the choice to sacrifice or take damage.
{
 const s=table(),victim=put(s,1,elf('Sacrifice choice'));s.mode='room';
 put(s,0,{name:'Mogis test',type_line:'Enchantment',mana_cost:'{0}',oracle_text:
  "At the beginning of each opponent's upkeep, Mogis test deals 2 damage to that player unless they sacrifice a creature of their choice."});
 s.phase='end';both(s);both(s);assert.equal(s.pending.mode,'offer');assert.equal(s.pending.controller,1);
 E.lookDone(s,1,[victim.id]);assert.ok(s.players[1].graveyard.includes(victim));assert.equal(s.players[1].life,20);
 put(s,1,elf('Second choice'));s.active=s.priority=0;s.phase='end';both(s);both(s);
 E.lookDone(s,1,[]);assert.equal(s.players[1].life,18);assert.equal(s.players[0].life,20);
}

// Adding several counters at once creates one trigger from a one-or-more ability.
{
 const s=table();
 const source=put(s,0,creature('Counter observer','{0}',1,1,
  'This creature enters with two +1/+1 counters on it.\nWhenever one or more +1/+1 counters are put on this creature, draw a card.'),'hand');
 E.cast(s,0,source.id);both(s);assert.equal(source.counters['+1/+1'],2);
 assert.equal(s.stack.length,1);both(s);assert.equal(s.players[0].hand.length,1);
 const spell=put(s,0,{name:'Incrementing Test Spell',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Put two +1/+1 counters on target creature.'},'hand');
 E.cast(s,0,spell.id,source.id);both(s);assert.equal(s.stack.length,1);both(s);
 assert.equal(E.pw(source),5);assert.equal(s.players[0].hand.length,2);
}

// Sacrificing a Clue triggers the Tracker, while destroying a Clue does not.
{
 const s=table();lands(s,0,forest,2);
 const tracker=put(s,0,creature('Tireless Tracker','{2}{G}',3,2,
  'Whenever you sacrifice a Clue, put a +1/+1 counter on this creature.'));
 const clue={name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:'{2}, Sacrifice this artifact: Draw a card.'};
 const paid=put(s,0,clue,'field',{token:true}),destroyed=put(s,0,clue,'field',{token:true});
 E.activate(s,0,paid.id,0);both(s);assert.equal(E.pw(tracker),4);both(s);
 const removal=put(s,1,{name:'Artifact removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 s.priority=1;E.cast(s,1,removal.id,destroyed.id);both(s);
 assert.equal(E.pw(tracker),4);assert.equal(s.stack.length,0);
}

// Surveilling triggers the Spybug even when the player keeps the top card.
{
 const s=table(),spy=put(s,0,creature('Dimir Spybug','{U}{B}',1,1,
  'Whenever you surveil, put a +1/+1 counter on this creature.'));
 const spell=put(s,0,{name:'Library check',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Surveil 1.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.equal(s.pending.mode,'surveil');
 E.lookDone(s,0,[]);assert.equal(E.pw(spy),1);both(s);assert.equal(E.pw(spy),2);
}

// Exiling two creature cards together triggers the graveyard observer once.
{
 const s=table();
 const tomb=put(s,0,{name:'Desecrated Tomb',type_line:'Artifact',mana_cost:'{3}',oracle_text:
  'Whenever one or more creature cards leave your graveyard, create a 1/1 black Bat creature token with flying.'});
 put(s,0,elf('First in graveyard'),'graveyard');put(s,0,elf('Second in graveyard'),'graveyard');
 put(s,1,elf('Opponent in graveyard'),'graveyard');
 const clean=put(s,0,{name:'Graveyard cleanup',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Exile all graveyards.'},'hand');
 assert.equal(kind(tomb),'permanent');E.cast(s,0,clean.id);both(s);
 assert.equal(s.stack.length,1);both(s);assert.equal(s.players[0].field.filter(c=>c.token).length,1);
}

// The untap limit validates the selection before any permanents change.
{
 const s=table();
 put(s,1,{name:'Static Orb',type_line:'Artifact',mana_cost:'{3}',oracle_text:
  "As long as Static Orb is untapped, players can't untap more than two permanents during their untap steps."});
 const field=[put(s,0,forest,'field',{tapped:true}),put(s,0,island,'field',{tapped:true}),put(s,0,elf('Tapped Elf'),'field',{tapped:true})];
 s.active=s.priority=1;s.phase='end';both(s);
 assert.equal(s.pending.mode,'untapOptional');assert.throws(()=>E.lookDone(s,0,[]),/limits/);
 E.lookDone(s,0,[field[1].id]);assert.deepEqual(field.map(c=>c.tapped),[false,true,false]);
}

// A planeswalker's static draw limit resets with the turn.
{
 const s=table();
 put(s,0,{name:'Narset, Parter of Veils',type_line:'Legendary Planeswalker — Narset',mana_cost:'{1}{U}{U}',loyalty:'5',
  oracle_text:"Each opponent can't draw more than one card each turn.\n−2: Draw a card."},'field',{counters:{loyalty:5}});
 E.draw(s,1);E.draw(s,1);E.draw(s,0);E.draw(s,0);
 assert.equal(s.players[1].hand.length,1);assert.equal(s.players[0].hand.length,2);
 s.turn++;E.draw(s,1);assert.equal(s.players[1].hand.length,2);
}

// X can be defined by an extra cost even when the mana cost has no X symbol.
{
 const s=table();lands(s,0,mountain,2);
 const dead=[put(s,0,forest,'graveyard'),put(s,0,island,'graveyard'),put(s,0,plains,'graveyard')];
 const foe=put(s,1,elf('Harvest target',2,2));
 const pyre=put(s,0,{name:'Harvest Pyre',type_line:'Instant',mana_cost:'{1}{R}',oracle_text:
  'As an additional cost to cast Harvest Pyre, exile X cards from your graveyard.\nHarvest Pyre deals X damage to target creature.'},'hand');
 assert.equal(E.maxX(s,0,pyre,foe.id),3);
 assert.throws(()=>E.cast(s,0,pyre.id,foe.id,null,{x:2,extra:[dead[0].id,dead[0].id]}),/eligible/);
 assert.ok(s.players[0].field.every(c=>!c.tapped));
 E.cast(s,0,pyre.id,foe.id,null,{x:2,extra:dead.slice(0,2).map(c=>c.id)});both(s);
 assert.ok(s.players[1].graveyard.includes(foe));assert.ok(s.players[0].graveyard.includes(dead[2]));
}

// Beam me up returns the chosen creature and exiles the countered spell.
{
 const s=table();lands(s,0,island,2);
 const returned=put(s,0,elf('Returned creature'));
 const cast=put(s,0,{name:'Open Communications',type_line:'Sorcery',mana_cost:'{U}',keywords:['Beam me up'],
  oracle_text:'Draw a card.\nBeam me up {1}{U}'},'graveyard');
 const response=put(s,1,{name:'Response Counter',type_line:'Instant',mana_cost:'{0}',oracle_text:'Counter target spell.'},'hand');
 assert.throws(()=>E.cast(s,0,cast.id,null,null,{grave:'beam'}),/Choose a creature/);
 E.cast(s,0,cast.id,null,null,{grave:'beam',extra:returned.id});
 assert.ok(s.players[0].hand.includes(returned));
 E.pass(s,0);E.cast(s,1,response.id,cast.id);both(s);
 assert.ok(s.players[0].exile.includes(cast));assert.equal(s.players[0].hand.length,1);
}

// Recruit creates a Soldier only after a nonland discard.
{
 const s=table();
 const recruit=put(s,0,{name:'Recruiting event',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Recruit.'},'hand');
 const selected=put(s,0,elf('Discarded Elf'),'hand');put(s,0,forest,'hand');
 E.cast(s,0,recruit.id);both(s);assert.equal(s.pending.mode,'discard');
 E.lookDone(s,0,[selected.id]);assert.equal(s.players[0].field.filter(c=>c.token&&/Human Soldier/.test(c.type_line)).length,1);
 const again=put(s,0,recruit,'hand',{abilityProfile:undefined});
 E.cast(s,0,again.id);both(s);E.lookDone(s,0,[s.players[0].hand[0].id]);
 assert.equal(s.players[0].field.filter(c=>c.token).length,1);
}

// Earthbend changes a land through combat and returns it tapped after exile.
{
 const s=table(),land=put(s,0,forest);
 const bend=put(s,0,{name:'Bending lesson',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Earthbend 3.'},'hand');
 E.cast(s,0,bend.id,land.id);both(s);
 assert.ok(E.isCreature(land)&&E.isLand(land)&&E.has(land,'haste'));assert.equal(E.pw(land),3);
 const exile=put(s,1,{name:'Banishment Test',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target creature.'},'hand');
 s.priority=1;E.cast(s,1,exile.id,land.id);both(s);
 assert.ok(s.players[0].exile.includes(land));both(s);
 assert.ok(s.players[0].field.includes(land));assert.ok(land.tapped);assert.equal(E.isCreature(land),false);
}

// Airbend grants the owner only the alternate exile cast.
{
 const s=table(),victim=put(s,1,creature('Airbent creature','{6}{R}',2,2));
 const bend=put(s,0,{name:'Air exercise',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Airbend up to one target creature.'},'hand');
 E.cast(s,0,bend.id,[victim.id]);both(s);assert.ok(s.players[1].exile.includes(victim));
 assert.equal(E.canAlt(s,0,victim,'airbend'),false);assert.equal(E.canAlt(s,1,victim,'airbend'),true);
 lands(s,1,mountain,2);s.active=s.priority=1;
 assert.throws(()=>E.cast(s,1,victim.id),/priority/);
 E.cast(s,1,victim.id,null,null,{alt:'airbend'});both(s);
 assert.ok(s.players[1].field.includes(victim));assert.equal(victim.airbent,undefined);
}

// Foreign exile permissions respect the caster, the turn limit, and the card owner.
{
 const s=table();
 const foreign=put(s,1,{name:'Borrowed insight',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'library');
 const x=s.players[1];x.library.unshift(x.library.pop());
 const spell=put(s,0,{name:'Library borrowing',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  "Exile the top card of target opponent's library. You may cast that card until the end of your next turn."},'hand');
 E.cast(s,0,spell.id,'player1');both(s);
 assert.ok(x.exile.includes(foreign));assert.equal(E.exileCastable(s,foreign,0),true);assert.equal(E.exileCastable(s,foreign,1),false);
 s.players[0].turnsTaken+=2;assert.equal(E.exileCastable(s,foreign,0),false);
 s.players[0].turnsTaken--;lands(s,0,island,1);
 E.cast(s,0,foreign.id);both(s);
 assert.ok(x.graveyard.includes(foreign));assert.equal(s.players[0].hand.length,1);
}

// A spell stolen from the top of a library accepts mana of any type.
{
 const s=table(),theirs=s.players[1],gonti=put(s,0,creature('Gonti, Canny Acquisitor','{2}{B}{G}{U}',5,5,
  "Spells you cast but don't own cost {1} less to cast.\nWhenever one or more creatures you control deal combat damage to a player, look at the top card of that player's library, then exile it face down. You may play that card for as long as it remains exiled, and mana of any type can be spent to cast that spell."));
 const card=put(s,1,{name:'Stolen red spell',type_line:'Sorcery',mana_cost:'{1}{R}',oracle_text:'Draw a card.'},'library');
 theirs.library.unshift(theirs.library.pop());lands(s,0,island,1);
 s.phase='attack';E.attack(s,0,[gonti.id]);both(s);E.block(s,1,{});both(s);both(s);
 assert.equal(theirs.exile[0],card);assert.equal(card.exilePermission.hidden,true);
 while(s.phase!=='main2')both(s);
 E.cast(s,0,card.id);both(s);assert.ok(theirs.graveyard.includes(card));assert.equal(s.players[0].hand.length,1);
}

// An X-cost ability pays the selected amount before sacrificing its source.
{
 const s=table();lands(s,0,mountain,4);
 const foe=put(s,1,elf('Elemental target')),source=put(s,0,creature('Cinder Elemental','{3}{R}',2,2,
  '{X}{R}, {T}, Sacrifice this creature: It deals X damage to any target.'));
 assert.equal(E.canActivate(s,0,source,0),true);
 E.activate(s,0,source.id,0,foe.id);assert.equal(s.pending.mode,'activationX');assert.equal(s.pending.n,3);
 assert.throws(()=>E.lookDone(s,0,['4']),/Choose/);assert.ok(s.players[0].field.includes(source));
 E.lookDone(s,0,['2']);assert.ok(s.players[0].graveyard.includes(source));both(s);
 assert.ok(s.players[1].graveyard.includes(foe));assert.equal(s.players[0].field.filter(c=>c.tapped).length,3);
}

// Variable loyalty is removed at activation and is independent of mana.
{
 const s=table(),walker=put(s,0,{name:'Variable loyalty example',type_line:'Planeswalker',loyalty:'3',mana_cost:'{3}{U}',
  oracle_text:'−X: Draw X cards.'},'field',{counters:{loyalty:3}});
 assert.equal(kind(walker),'planeswalker');
 E.activate(s,0,walker.id,0);assert.equal(s.pending.n,3);E.lookDone(s,0,['2']);
 assert.equal(walker.counters.loyalty,1);both(s);assert.equal(s.players[0].hand.length,2);
}

// Fused halves can choose the same target and resolve left-to-right.
{
 const s=table();lands(s,0,swamp,3);lands(s,0,mountain,3);
 put(s,1,forest,'hand');put(s,1,island,'hand');
 const card=put(s,0,{name:'Toil // Trouble',type_line:'Sorcery // Sorcery',layout:'split',keywords:['Fuse'],card_faces:[
  {name:'Toil',type_line:'Sorcery',mana_cost:'{2}{B}',oracle_text:'Target player draws two cards and loses 2 life.\nFuse'},
  {name:'Trouble',type_line:'Sorcery',mana_cost:'{2}{R}',oracle_text:"Trouble deals damage to target player equal to the number of cards in that player's hand.\nFuse"}
 ]},'hand');
 assert.equal(kind(card),'spell');assert.equal(E.targetKind(E.fusedView(card)).length,2);
 E.cast(s,0,card.id,['player1','player1'],null,{fuse:true});both(s);
 assert.equal(s.players[1].life,14);assert.equal(s.players[1].hand.length,4);
 assert.ok(s.players[0].graveyard.includes(card));
}

// Web-slinging can return the creature tapped to produce mana for the spell.
{
 const s=table(),red=put(s,0,mountain),helper=put(s,0,creature('Mana Elf','{G}',1,1,'{T}: Add {G}.'));
 const spider=put(s,0,{...creature('Scarlet Spider, Ben Reilly','{1}{R}{G}',2,2,
  'Web-slinging {R}{G}\nSensational Save — If Scarlet Spider was cast using web-slinging, he enters with X +1/+1 counters on him, where X is the mana value of the returned creature.'),
  keywords:['Web-slinging','Sensational Save']},'hand');
 E.cast(s,0,spider.id,null,[red.id,helper.id],{alt:'flexPay',extra:helper.id});both(s);
 assert.ok(s.players[0].hand.includes(helper));assert.equal(spider.counters['+1/+1'],1);
}

// Paradigm continues after its original leaves exile and a previously offered copy is declined.
{
 const s=table();
 const card=put(s,0,{name:'Recurring lesson',type_line:'Sorcery — Lesson',mana_cost:'{0}',keywords:['Paradigm'],
  oracle_text:'Draw a card.\nParadigm'},'hand');
 E.cast(s,0,card.id);both(s);assert.ok(s.players[0].exile.includes(card));
 s.players[0].exile.splice(s.players[0].exile.indexOf(card),1);s.players[0].hand.push(card);
 function nextOffer(){s.active=s.priority=1;s.phase='end';for(let i=0;i<6&&!s.pending;i++)both(s);assert.equal(s.pending?.mode,'castOffer');}
 nextOffer();const declined=s.pending.card;E.lookDone(s,0,[]);
 assert.ok(!s.players[0].exile.some(c=>c.id===declined));
 nextOffer();const copy=s.pending.card;E.cast(s,0,copy,null,null,{offer:true});both(s);
 assert.ok(!s.players[0].graveyard.some(c=>c.id===copy));assert.equal(s.players[0].paradigms.length,1);
}

// Storied counts each qualifying permanent once and keeps the designation after losing it.
{
 const s=table();
 const story=put(s,0,creature('Story keeper','{0}',2,2,
  'Storied\nAs long as you have an enduring story, this creature gets +1/+0 and has vigilance.',
  'Legendary Artifact Creature — Dwarf'),'hand');
 const first=put(s,0,{name:'First artifact',type_line:'Artifact',mana_cost:'{0}',oracle_text:''});
 E.cast(s,0,story.id);both(s);assert.equal(s.players[0].enduringStory,undefined);
 const third=put(s,0,{name:'Third permanent',type_line:'Artifact',mana_cost:'{0}',oracle_text:''},'hand');
 E.cast(s,0,third.id);both(s);assert.equal(s.players[0].enduringStory,true);assert.equal(E.pw(story),3);
 const removal=put(s,1,{name:'Destroying event',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 s.priority=1;E.cast(s,1,removal.id,first.id);both(s);assert.equal(s.players[0].enduringStory,true);
 assert.ok(E.has(story,'vigilance'));
}

// Named land tokens keep their printed type, enter tapped, and can later produce mana.
{
 const s=table();
 const card=put(s,0,{name:'New Planet maker',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Create a tapped Planet land token named New Planet with "{T}: Add one mana of any color."'},'hand');
 E.cast(s,0,card.id);both(s);
 const token=s.players[0].field.find(c=>c.token);
 assert.equal(token.name,'New Planet');assert.equal(token.type_line,'Token Land — Planet');assert.equal(token.tapped,true);
 token.tapped=false;assert.equal(kind(token),'land');
 const spell=put(s,0,{name:'White study',type_line:'Sorcery',mana_cost:'{W}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id,null,[token.id]);both(s);
 assert.equal(token.tapped,true);assert.equal(s.players[0].hand.length,1);
}

// Linked exile requires a qualifying target and releases that card when its source leaves.
{
 const s=table(),small=put(s,1,elf('Small creature')),large=put(s,1,creature('Large creature','{G}{G}{G}',3,3));
 const cell=put(s,0,{name:'Seam Rip',type_line:'Enchantment',mana_cost:'{0}',oracle_text:
  'When this enchantment enters, exile target nonland permanent an opponent controls with mana value 2 or less until this enchantment leaves the battlefield.'},'hand');
 E.cast(s,0,cell.id);both(s);
 assert.deepEqual(s.pending.ids,[small.id]);assert.ok(!s.pending.ids.includes(large.id));
 E.targetDone(s,0,small.id);both(s);
 assert.ok(s.players[1].exile.includes(small));
 const removal=put(s,0,{name:'Break the seal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target enchantment.'},'hand');
 E.cast(s,0,removal.id,cell.id);both(s);
 assert.ok(s.players[1].field.includes(small));assert.ok(s.players[1].field.includes(large));
}

// A discard reward counts the selected cards and draws even when none could be discarded.
{
 const s=table(),x=s.players[0];
 const card=put(s,0,creature('Seasoned Pyromancer','{0}',2,2,
  'When this creature enters, discard two cards, then draw two cards. For each nonland card discarded this way, create a 1/1 red Elemental creature token.'),'hand');
 const nonland=put(s,0,elf('Discarded elf'),'hand'),discardedLand=put(s,0,forest,'hand');
 const kept=put(s,0,island,'hand');
 E.cast(s,0,card.id);both(s);
 assert.equal(s.pending?.mode,'discard');
 E.lookDone(s,0,[nonland.id,discardedLand.id]);
 assert.equal(x.hand.length,3);assert.ok(x.hand.includes(kept));assert.ok(x.graveyard.includes(nonland));
 assert.equal(x.field.filter(c=>c.token).length,1);
 const t=table();const alone=put(t,0,{...card},'hand');E.cast(t,0,alone.id);both(t);
 assert.equal(t.players[0].hand.length,2);assert.equal(t.players[0].field.filter(c=>c.token).length,0);
}

// Encore copies the exiled card once per opponent, with haste and distinct attack requirements.
{
 const deck=Array.from({length:99},()=>({...forest,color_identity:['G']}));
 const decks=Array.from({length:4},(_,seat)=>[...deck,{...creature('Commander '+seat,'{G}',2,2,'','Legendary Creature — Elf'),
  color_identity:['G'],deckSection:'commander'}]);
 const s=E.create(decks,{mode:'manual',format:'commander',random:()=>.4});
 for(const x of s.players){x.field=[];x.hand=[];}
 s.phase='main1';s.active=s.priority=0;s.players[3].eliminated=true;
 const source=put(s,0,{...creature('Encore fixture','{0}',2,2,'Encore {0}'),keywords:['Encore']},'graveyard');
 const pass=()=>{for(let n=0;n<3;n++)E.pass(s,s.priority);};
 assert.equal(E.canActivate(s,0,source,0),true);
 E.activate(s,0,source.id,0);assert.ok(s.players[0].exile.includes(source));pass();
 const [first,second]=s.players[0].field;
 assert.equal(s.players[0].field.length,2);
 assert.ok([first,second].every(c=>c.token&&c.sick&&E.has(c,'haste')));
 s.phase='attack';s.priority=0;
 assert.throws(()=>E.attack(s,0,[first.id,second.id],{[first.id]:'player1',[second.id]:'player1'}),/must attack/);
 s.phase='main2';pass();assert.equal(s.phase,'end');
 assert.equal(s.stack.length,1);pass();
 assert.ok(!s.players[0].field.length);
 assert.ok(s.players[0].exile.includes(source));
}

// Activation discounts count both instant and sorcery cards in the graveyard.
{
 const s=table(),x=s.players[0],isle=put(s,0,island);
 const card=put(s,0,creature('Pteramander','{U}',1,1,
  'Flying\n{7}{U}: Adapt 4. This ability costs {1} less to activate for each instant and sorcery card in your graveyard.'));
 for(let i=0;i<6;i++)put(s,0,{name:'Grave spell '+i,type_line:i%2?'Instant':'Sorcery',mana_cost:'{1}'},'graveyard');
 put(s,0,forest,'graveyard');
 assert.equal(E.canActivate(s,0,card,0),false);
 put(s,0,{name:'Final grave spell',type_line:'Sorcery',mana_cost:'{1}'},'graveyard');
 assert.equal(E.canActivate(s,0,card,0),true);
 E.activate(s,0,card.id,0);both(s);
 assert.equal(card.counters['+1/+1'],4);assert.equal(isle.tapped,true);assert.equal(x.graveyard.length,8);
}

// A single restriction can include more than one color.
{
 const s=table();
 const white=put(s,1,creature('White target','{W}',2,2)),blue=put(s,0,creature('Blue target','{U}',2,2));
 put(s,1,creature('Red creature','{R}',2,2));
 const volley=put(s,0,{name:'Rending Volley',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'This spell can’t be countered.\nRending Volley deals 4 damage to target white or blue creature.'},'hand');
 assert.deepEqual(E.targets(s,0,volley).sort(),[white.id,blue.id].sort());
 E.cast(s,0,volley.id,white.id);both(s);
 assert.ok(s.players[1].graveyard.includes(white));
}

// A color filter on a creature needs another source to pay its activation cost.
{
 const s=table(),red=put(s,0,mountain),robot=put(s,0,creature('Filtering robot','{0}',1,3,
  '{T}: Add {C}.\n{1}, {T}: Add one mana of any color.','Artifact Creature — Robot'));
 const spell=put(s,0,{name:'Blue test',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 red.tapped=true;assert.equal(E.payment(s.players[0],'{U}'),null);red.tapped=false;
 assert.deepEqual(E.payment(s.players[0],'{U}').slice().sort(),[red.id,robot.id].sort());
 E.cast(s,0,spell.id);both(s);assert.ok(red.tapped&&robot.tapped);
}

// Cipher offers a non-targeted choice after resolution and casts a disposable copy on combat damage.
{
 const s=table(),x=s.players[0],host=put(s,0,creature('Shrouded carrier','{0}',2,2,'Shroud'));
 const spell=put(s,0,{name:'Last Thoughts',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.\nCipher',keywords:['Cipher']},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.equal(x.hand.length,1);assert.equal(s.pending?.mode,'encodeCipher');assert.deepEqual(s.pending.ids,[host.id]);
 E.lookDone(s,0,[host.id]);assert.ok(x.exile.includes(spell));assert.equal(spell.cipherHost.id,host.id);
 toCombat(s);E.attack(s,0,[host.id]);both(s);E.block(s,1,{});both(s);
 assert.equal(s.stack.length,1);both(s);assert.equal(s.pending?.kindName,'cipher');
 const copy=s.pending.card;assert.notEqual(copy,spell.id);
 E.cast(s,0,copy,null,null,{offer:true});both(s);
 assert.equal(x.hand.length,2);assert.ok(x.exile.includes(spell));assert.ok(!x.graveyard.some(c=>c.id===copy));
 assert.equal(s.pending,null);
}

// Declining to encode follows spell resolution into its owner’s graveyard.
{
 const s=table(),x=s.players[0];put(s,0,elf());
 const spell=put(s,0,{name:'Last Thoughts',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.\nCipher',keywords:['Cipher']},'hand');
 E.cast(s,0,spell.id);both(s);E.lookDone(s,0,[]);
 assert.ok(x.graveyard.includes(spell));assert.ok(!x.exile.includes(spell));
}

// Hidden Strings preserves both distinct targets across two optional tap choices.
{
 const s=table(),first=put(s,0,forest,'field',{tapped:true}),second=put(s,1,island);
 const card=put(s,0,{name:'Hidden Strings',type_line:'Sorcery',mana_cost:'{0}',keywords:['Cipher'],oracle_text:
  'You may tap or untap target permanent, then you may tap or untap another target permanent.\nCipher'},'hand');
 E.cast(s,0,card.id,[first.id,second.id]);both(s);
 assert.equal(s.pending.target,first.id);
 E.lookDone(s,0,['untap']);assert.equal(first.tapped,false);assert.equal(s.pending.target,second.id);
 E.lookDone(s,0,['tap']);assert.equal(second.tapped,true);
 assert.ok(s.players[0].graveyard.includes(card));assert.equal(s.pending,null);
}

// Goad requires a legal attack against an ungoading opponent and expires on the caster’s turn.
{
 const deck=Array.from({length:99},()=>({...forest,color_identity:['G']}));
 const decks=Array.from({length:4},(_,seat)=>[...deck,{...creature('Combat commander '+seat,'{G}',2,2,'','Legendary Creature — Elf'),
  color_identity:['G'],deckSection:'commander'}]);
 const s=E.create(decks,{mode:'manual',format:'commander',random:()=>.4});
 for(const x of s.players){x.field=[];x.hand=[];}
 s.phase='main1';s.active=s.priority=0;
 const attacker=put(s,1,elf('Goaded attacker'));
 const spell=put(s,0,{name:'Taunt from the Rampart',type_line:'Sorcery',mana_cost:'{0}',
  oracle_text:"Goad all creatures your opponents control. Until your next turn, those creatures can't block.",keywords:['Goad']},'hand');
 const pass=()=>{for(let n=0;n<4;n++)E.pass(s,s.priority);};
 E.cast(s,0,spell.id);pass();assert.equal(E.canBlock(attacker),false);
 s.phase='attack';s.active=s.priority=1;
 assert.throws(()=>E.attack(s,1,[]),/must attack/);
 assert.throws(()=>E.attack(s,1,[attacker.id],{[attacker.id]:'player0'}),/must attack/);
 E.attack(s,1,[attacker.id],{[attacker.id]:'player2'});
 assert.equal(s.defOf[attacker.id],2);
 s.phase='end';s.active=s.priority=3;pass();
 assert.equal(s.active,0);assert.equal(attacker.goaded?.[0],undefined);
 attacker.tapped=false;assert.equal(E.canBlock(attacker),true);
}

// The legend rule keeps a selected permanent and leaves another player’s copy alone.
{
 const s=table(),token={name:'Make Porthos',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Create Porthos, a legendary 1/1 green Dog creature token with vigilance.'};
 const existing=put(s,0,{...creature('Porthos','{0}',1,1,'','Legendary Creature — Dog')});
 const other=put(s,1,{...existing});
 const spell=put(s,0,token,'hand');
 E.cast(s,0,spell.id);both(s);
 assert.equal(s.pending?.mode,'legendKeep');
 const created=s.players[0].field.find(c=>c.token);
 assert.equal(created.name,'Porthos');assert.ok(E.has(created,'vigilance'));
 assert.throws(()=>E.lookDone(s,0,[]),/Choose one/);
 E.lookDone(s,0,[created.id]);
 assert.ok(s.players[0].graveyard.includes(existing));assert.ok(s.players[0].field.includes(created));
 assert.ok(s.players[1].field.includes(other));
}

// Storage counters pay for actual mana immediately without consuming the remaining counters.
{
 const s=table(),x=s.players[0];
 const land=put(s,0,{name:'Fountain of Cho',type_line:'Land',oracle_text:
  'This land enters tapped.\n{T}: Put a storage counter on this land.\n{T}, Remove any number of storage counters from this land: Add {W} for each storage counter removed this way.'},
  'field',{counters:{storage:3}});
 const index=E.support(land).abilities.findIndex(a=>a.removeCounters?.variable);
 assert.ok(index>=0);E.activate(s,0,land.id,index);
 assert.equal(s.pending.n,3);E.lookDone(s,0,['2']);
 assert.equal(land.counters.storage,1);assert.equal(land.tapped,true);assert.equal(s.stack.length,0);
 assert.deepEqual(x.pool.map(m=>m.cols),[['W'],['W']]);
 const spell=put(s,0,{name:'White payoff',type_line:'Sorcery',mana_cost:'{W}{W}',oracle_text:'Draw two cards.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.equal(x.hand.length,2);assert.equal(x.pool.length,0);
}

// Choosing more than one mode faces one dilemma, and its trigger precedes the spell.
{
 const s=table(),x=s.players[0],opponent=s.players[1];
 const garak=put(s,0,{...creature('Elim Garak, Simple Tailor','{0}',3,3,
  'Menace\nWhenever you face a dilemma, each opponent loses 2 life and you gain 2 life.'),keywords:['Face a dilemma']});
 const modal=put(s,0,{name:'Dilemma fixture',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Choose two —\n• Draw a card.\n• You gain 3 life.\n• Mill two cards.'},'hand');
 E.cast(s,0,modal.id,null,null,{mode:[0,1]});
 assert.equal(x.dilemmas.n,1);assert.equal(s.stack.length,2);assert.equal(s.stack.at(-1).card.source,garak.id);
 both(s);assert.equal(opponent.life,18);assert.equal(x.life,22);assert.equal(x.hand.length,0);
 both(s);assert.equal(x.life,25);assert.equal(x.hand.length,1);
}

// A Bargain can leave two chosen cards in a specified order before the draw resolves.
{
 const s=table(),x=s.players[0],treasure=put(s,0,{name:'Bargain material',type_line:'Artifact',oracle_text:''});
 const cards=['First','Second','Third','Fourth'].map(name=>put(s,0,elf(name),'library'));
 x.library.unshift(...x.library.splice(-4));
 const spell=put(s,0,{name:"Rowan's Grim Search",type_line:'Instant',mana_cost:'{0}',keywords:['Bargain'],
  oracle_text:"Bargain\nIf this spell was bargained, look at the top four cards of your library, then put up to two of them back on top of your library in any order and the rest into your graveyard.\nYou draw two cards and you lose 2 life."},'hand');
 E.cast(s,0,spell.id,null,null,{kicked:true,extra:treasure.id});both(s);
 assert.equal(s.pending?.mode,'selectTop');E.lookDone(s,0,[cards[3].id,cards[0].id]);
 assert.deepEqual(x.hand.map(c=>c.id),[cards[3].id,cards[0].id]);
 assert.ok(cards.slice(1,3).every(c=>x.graveyard.includes(c)));assert.equal(x.life,18);
}

// A solved Case counts a full turn’s graveyard arrivals on both sides.
{
 const s=table();
 const card=put(s,0,{name:"Case of the Gorgon's Kiss",type_line:'Enchantment — Case',layout:'case',mana_cost:'{0}',keywords:['Solved'],
  oracle_text:"When this Case enters, destroy up to one target creature that was dealt damage this turn.\nTo solve — Three or more creature cards were put into graveyards from anywhere this turn.\nSolved — This Case is a 4/4 Gorgon creature with deathtouch and lifelink in addition to its other types."},'hand');
 for(const [seat,n] of [[0,2],[1,1]]){
  for(let i=0;i<n;i++)put(s,seat,elf('Milled creature '+seat+' '+i),'library');
  const library=s.players[seat].library;library.unshift(...library.splice(-n));
 }
 const mill=put(s,0,{name:'Fill both graveyards',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Mill two cards. Each opponent mills a card.'},'hand');
 E.cast(s,0,card.id);both(s);
 if(s.stack.length)both(s);
 assert.equal(E.isCreature(card),false);
 E.cast(s,0,mill.id);both(s);
 s.phase='main2';s.priority=0;both(s);assert.equal(s.phase,'end');both(s);
 assert.equal(card.caseSolved,true);assert.equal(E.isCreature(card),true);assert.equal(E.pw(card),4);assert.equal(E.tg(card),4);
 assert.ok(E.has(card,'deathtouch')&&E.has(card,'lifelink'));
}

// Finale of Eternity uses the announced X to validate toughness before paying.
{
 const s=table();lands(s,0,swamp,4);
 const small=put(s,1,elf('Small defender',2,2)),large=put(s,1,elf('Large defender',2,3));
 const card=put(s,0,{name:'Finale of Eternity',type_line:'Sorcery',mana_cost:'{X}{B}{B}',oracle_text:
  'Destroy up to three target creatures with toughness X or less. If X is 10 or more, return all creature cards from your graveyard to the battlefield.'},'hand');
 assert.deepEqual(E.targets(s,0,{...card,targetX:2}),[small.id]);
 assert.throws(()=>E.cast(s,0,card.id,[large.id,null,null],null,{x:2}),/legal target/);
 assert.ok(s.players[0].field.every(c=>!c.tapped));
 E.cast(s,0,card.id,[small.id,null,null],null,{x:2});both(s);
 assert.ok(s.players[1].graveyard.includes(small));assert.ok(s.players[1].field.includes(large));
}

// Recommission gives the entry counter only to a creature.
{
 const s=table(),x=s.players[0];
 const elfCard=put(s,0,elf('Returned creature'),'graveyard');
 const artifact=put(s,0,{name:'Returned artifact',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'graveyard');
 const spell={name:'Recommission',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Return target artifact or creature card with mana value 3 or less from your graveyard to the battlefield. If a creature enters this way, it enters with an additional +1/+1 counter on it.'};
 for(const target of [elfCard,artifact]){
  const card=put(s,0,spell,'hand');E.cast(s,0,card.id,target.id);both(s);assert.ok(x.field.includes(target));
 }
 assert.equal(elfCard.counters['+1/+1'],1);assert.equal(artifact.counters?.['+1/+1'],undefined);
}

// Caretaker's Talent triggers once when two tokens enter and cannot trigger again that turn.
{
 const s=table(),x=s.players[0];
 const talent=put(s,0,{name:"Caretaker's Talent",layout:'class',type_line:'Enchantment — Class',mana_cost:'{0}',oracle_text:
  "Whenever one or more tokens you control enter, draw a card. This ability triggers only once each turn.\n{W}: Level 2\nWhen this Class becomes level 2, create a token that's a copy of target token you control.\n{3}{W}: Level 3\nCreature tokens you control get +2/+2."});
 assert.equal(kind(talent),'permanent');
 const maker={name:'Soldier makers',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create two 1/1 white Soldier creature tokens.'};
 const first=put(s,0,maker,'hand');E.cast(s,0,first.id);both(s);assert.equal(s.stack.length,1);
 both(s);assert.equal(x.hand.length,1);
 const second=put(s,0,maker,'hand');E.cast(s,0,second.id);both(s);
 assert.equal(s.stack.length,0);assert.equal(x.field.filter(c=>c.token).length,4);
}

// Two separate target clauses can point to the same token.
{
 const s=table(),target=put(s,1,elf('Sturdy token',1,8),'field',{token:true});
 const card=put(s,0,{name:'Conduct Electricity',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Conduct Electricity deals 6 damage to target creature and 2 damage to up to one target creature token.'},'hand');
 assert.ok(E.targets(s,0,card,null,false,[target.id]).includes(target.id));
 E.cast(s,0,card.id,[target.id,target.id]);both(s);
 assert.ok(!s.players[1].field.includes(target));
}

// The count in a spell-defined X is independent of the mana paid.
{
 const s=table(),small=put(s,1,elf('Small defender',1,2)),large=put(s,1,elf('Large defender',1,4));
 put(s,0,mountain);put(s,0,mountain);put(s,0,forest);
 const card=put(s,0,{name:'Distinct land test',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'All creatures get -X/-X until end of turn, where X is the number of differently named lands you control. If X is 2 or more, create a 1/1 red Goblin creature token.'},'hand');
 E.cast(s,0,card.id);both(s);
 assert.ok(s.players[1].graveyard.includes(small));assert.equal(E.tg(large),2);
 assert.equal(s.players[0].field.filter(c=>c.token).length,1);
}

// Room search checks the names of unlocked doors on Rooms already in play.
{
 const s=table(),x=s.players[0];
 const room=(a,b,first='')=>({name:a+' // '+b,type_line:'Enchantment — Room // Enchantment — Room',
  mana_cost:'{0} // {0}',layout:'split',card_faces:[{name:a,type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:first},
   {name:b,type_line:'Enchantment — Room',mana_cost:'{0}',oracle_text:''}]});
 put(s,0,room('Unlocked Door','Locked Door'),'field',{roomDoors:1});
 const unrelated=put(s,0,forest,'library');
 const excluded=put(s,0,room('New Door','Unlocked Door'),'library');
 const eligible=put(s,0,room('Locked Door','Another New Door'),'library');
 const central=put(s,0,room('Central Elevator','Promising Stairs',
  "When you unlock this door, search your library for a Room card that doesn't have the same name as a Room you control, reveal it, put it into your hand, then shuffle."),'hand');
 E.cast(s,0,central.id);both(s);both(s);
 assert.deepEqual(s.pending.ids,[eligible.id]);
 E.lookDone(s,0,[eligible.id]);
 assert.ok(x.hand.includes(eligible));assert.ok(x.library.includes(excluded)&&x.library.includes(unrelated));
}

// Landfall exposes the first nonland spell and leaves the other exiled cards unavailable.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Territorial Bruntar','{0}',2,2,
  'Landfall — Whenever a land you control enters, exile cards from the top of your library until you exile a nonland card. You may cast that card this turn.'));
 const skipped=put(s,0,forest,'library');
 const spell=put(s,0,{name:'Exiled cantrip',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'library');
 x.library.unshift(...x.library.splice(-2));
 const played=put(s,0,mountain,'hand');E.land(s,0,played.id);both(s);
 assert.ok(x.exile.includes(skipped));assert.equal(E.exileCastable(s,skipped,0),false);
 assert.equal(E.exileCastable({...s,turn:s.turn+1},spell,0),false);
 E.cast(s,0,spell.id);both(s);assert.ok(x.graveyard.includes(spell));
}

// Builder's Talent targets once when several qualifying permanents enter together.
{
 const s=table(),target=put(s,0,elf());
 const talent=put(s,0,{name:"Builder's Talent",layout:'class',type_line:'Enchantment — Class',mana_cost:'{0}',oracle_text:
  'When this Class enters, create a 0/4 white Wall creature token with defender.\n{W}: Level 2\nWhenever one or more noncreature, nonland permanents you control enter, put a +1/+1 counter on target creature you control.\n{4}{W}: Level 3\nWhen this Class becomes level 3, return target noncreature, nonland permanent card from your graveyard to the battlefield.'},'field',{classLevel:2});
 assert.equal(kind(talent),'permanent');
 const spell=put(s,0,{name:'Two treasures',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Create two Treasure tokens.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.equal(s.pending?.kind,'target');
 E.targetDone(s,0,target.id);both(s);
 assert.equal(target.counters['+1/+1'],1);assert.equal(s.pending,null);assert.equal(s.stack.length,0);
}

// The same optional effect accepts either a battlefield sacrifice or a hand discard.
for(const payment of ['artifact','hand']){
 const s=table(),x=s.players[0];
 const artifact=put(s,0,{name:'Payment artifact',type_line:'Artifact',oracle_text:''});
 const hand=put(s,0,forest,'hand');
 const warrior=put(s,0,creature("K'un-Lun Warrior",'{0}',2,2,
  'When this creature enters, you may sacrifice an artifact or discard a card. If you do, draw a card.'),'hand');
 E.cast(s,0,warrior.id);both(s);if(!s.pending&&s.stack.length)both(s);
 assert.equal(s.pending?.mode,'effectChoice');
 E.lookDone(s,0,[payment==='artifact'?artifact.id:hand.id]);
 assert.equal(x.graveyard.includes(artifact),payment==='artifact');
 assert.equal(x.graveyard.includes(hand),payment==='hand');
 assert.equal(x.hand.length,payment==='artifact'?2:1);
}

// Counter divisions are chosen at announcement and stay independent across copies.
{
 const s=table(),one=put(s,0,elf('First target')),two=put(s,0,elf('Second target'));
 const dragon=creature('Armament Dragon','{0}',3,3,
  'Flying\nWhen this creature enters, distribute three +1/+1 counters among one, two, or three target creatures you control.','Creature — Dragon');
 for(const [choice,a,b] of [['1',1,2],['0',3,3]]){
  const cast=put(s,0,dragon,'hand');E.cast(s,0,cast.id);both(s);
  E.targetDone(s,0,one.id);E.targetDone(s,0,two.id);E.targetDone(s,0,null);
  assert.equal(s.pending?.choice?.t,'counterDistribution');assert.equal(s.stack.length,0);
  E.lookDone(s,0,[choice]);both(s);
  assert.equal(one.counters['+1/+1'],a);assert.equal(two.counters['+1/+1'],b);
 }
}

// Repartee triggers once for a creature-targeting spell and leaves the spell on the stack.
{
 const s=table(),x=s.players[0];
 const lecturer=put(s,0,creature('Lecturing Scornmage','{0}',2,2,
  'Repartee — Whenever you cast an instant or sorcery spell that targets a creature, put a +1/+1 counter on this creature.'));
 const target=put(s,0,elf());
 const spell=(name,text)=>put(s,0,{name,type_line:'Instant',mana_cost:'{0}',oracle_text:text},'hand');
 assert.equal(kind(lecturer),'creature');
 E.cast(s,0,spell('Cantrip','Draw a card.').id);assert.equal(s.stack.length,1);both(s);
 E.cast(s,0,spell('Targeted boon','Target creature gets +2/+2 until end of turn.').id,target.id);
 assert.equal(s.stack.length,2);both(s);
 assert.equal(lecturer.counters['+1/+1'],1);assert.equal(E.pw(target),2);
 both(s);assert.equal(E.pw(target),4);assert.equal(x.hand.length,1);
}

// Craft captures the exiled material's mana value for the back face's entry trigger.
{
 const s=table(),x=s.players[0];lands(s,0,forest,7);
 const jade=put(s,0,{name:'Jade Seedstones // Jadeheart Attendant',layout:'transform',type_line:'Artifact // Artifact Creature — Golem',
  keywords:['Craft'],card_faces:[
   {name:'Jade Seedstones',type_line:'Artifact',mana_cost:'{3}{G}',oracle_text:
    'When this artifact enters, distribute three +1/+1 counters among one, two, or three target creatures you control.\nCraft with creature {5}{G}{G}'},
   {name:'Jadeheart Attendant',type_line:'Artifact Creature — Golem',power:'7',toughness:'7',oracle_text:
    'When this creature enters, you gain life equal to the mana value of the exiled card used to craft it.'}
  ]});
 const material=put(s,0,creature('Craft material','{2}{G}{G}',4,4),'graveyard',{cmc:4});
 const life=x.life;
 E.activate(s,0,jade.id,0,null,null,[material.id]);both(s);
 assert.ok(x.exile.includes(material));assert.equal(jade.face,1);assert.equal(kind(jade),'creature');
 assert.equal(x.life,life);both(s);assert.equal(x.life,life+4);
}

// Face-up replacement counters apply immediately. Sumala Sentry uses the stack.
{
 const s=table();lands(s,0,island,9);
 const sentry=put(s,0,creature('Sumala Sentry','{0}',1,3,
  'Whenever a face-down permanent you control is turned face up, put a +1/+1 counter on it and a +1/+1 counter on this creature.'));
 const smuggler=put(s,0,creature('Bubble Smuggler','{1}{U}',2,1,
  'Disguise {5}{U}\nAs this creature is turned face up, put four +1/+1 counters on it.'),'hand');
 assert.equal(kind(sentry),'creature');assert.equal(kind(smuggler),'creature');
 E.cast(s,0,smuggler.id,null,null,{faceDown:true});both(s);
 const watchdog=put(s,1,creature('Karlov Watchdog','{0}',3,2,
  "Permanents your opponents control can't be turned face up during your turn."));
 s.active=1;assert.throws(()=>E.turnFaceUp(s,0,smuggler.id),/cannot be turned face up/);
 s.active=0;assert.equal(kind(watchdog),'creature');
 E.turnFaceUp(s,0,smuggler.id);
 assert.equal(smuggler.counters['+1/+1'],4);assert.equal(s.stack.length,1);
 both(s);assert.equal(smuggler.counters['+1/+1'],5);assert.equal(sentry.counters['+1/+1'],1);
}

// The spell trigger uses mana actually paid, and the Treasure arrives before the spell resolves.
{
 const s=table(),x=s.players[0];lands(s,0,mountain,4);
 const prompto=put(s,0,creature('Prompto Argentum','{0}',2,2,
  'Haste\nSelfie Shot — Whenever you cast a noncreature spell, if at least four mana was spent to cast it, create a Treasure token.'));
 const draw=(cost)=>put(s,0,{name:'Draw spell '+cost,type_line:'Sorcery',mana_cost:cost,oracle_text:'Draw a card.'},'hand');
 assert.equal(kind(prompto),'creature');
 E.cast(s,0,draw('{0}').id);assert.equal(s.stack.length,1);both(s);
 E.cast(s,0,draw('{3}{R}').id);assert.equal(s.stack.length,2);both(s);
 assert.equal(x.field.filter(c=>c.name==='Treasure').length,1);assert.equal(s.stack.length,1);both(s);
}

// Vivid counts distinct colors at resolution, including the creature that entered.
{
 const s=table(),x=s.players[0];lands(s,0,mountain,1);
 put(s,0,creature('Green and blue','{G}{U}',1,1));put(s,0,elf());
 const moth=put(s,0,{...creature('Luminollusk','{R}',2,2,
  'Vivid — When this creature enters, you gain life equal to the number of colors among permanents you control.'),keywords:['Vivid']},'hand');
 const life=x.life;E.cast(s,0,moth.id);both(s);assert.equal(x.life,life);both(s);assert.equal(x.life,life+3);
}

// Hand selection combines exclusions and resumes a different spell target after the choice.
{
 const s=table(),x=s.players[1];
 const landCard=put(s,1,forest,'hand'),creatureCard=put(s,1,elf(),'hand');
 const spellCard=put(s,1,{name:'Revealed instant',type_line:'Instant',mana_cost:'{1}',oracle_text:'Draw a card.'},'hand');
 const duress=put(s,0,{name:'Duress',mana_cost:'{0}',type_line:'Sorcery',oracle_text:
  'Target opponent reveals their hand. You choose a noncreature, nonland card from it. That player discards that card.'},'hand');
 E.cast(s,0,duress.id,'player1');both(s);assert.deepEqual(s.pending.ids,[spellCard.id]);
 E.lookDone(s,0,[spellCard.id]);assert.deepEqual(x.hand,[landCard,creatureCard]);
 const target=put(s,0,elf());
 const render=put(s,0,{name:'Render Speechless',mana_cost:'{0}',type_line:'Sorcery',oracle_text:
  'Target opponent reveals their hand. You choose a nonland card from it. That player discards that card.\nPut two +1/+1 counters on up to one target creature.'},'hand');
 E.cast(s,0,render.id,['player1',target.id]);both(s);assert.deepEqual(s.pending.ids,[creatureCard.id]);
 E.lookDone(s,0,[creatureCard.id]);assert.equal(target.counters['+1/+1'],2);
 assert.ok(x.graveyard.includes(spellCard)&&x.graveyard.includes(creatureCard));
}

// Bargained Torch uses the larger damage, keeps its exile replacement, and scries.
{
 const s=table(),x=s.players[1];
 const token=put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',oracle_text:''},'field',{token:true});
 const target=put(s,1,elf('Three toughness',2,3));
 const torch=put(s,0,{name:'Torch the Tower',mana_cost:'{0}',type_line:'Instant',oracle_text:
  'Bargain\nTorch the Tower deals 2 damage to target creature or planeswalker. If this spell was bargained, instead it deals 3 damage to that permanent and you scry 1.\nIf a permanent dealt damage by Torch the Tower would die this turn, exile it instead.'},'hand');
 E.cast(s,0,torch.id,target.id,null,{kicked:true,kickSac:token.id});both(s);
 assert.equal(s.pending?.mode,'scry');E.lookDone(s,0,[]);
 assert.ok(x.exile.includes(target));assert.ok(!x.graveyard.includes(target));
}

// The counter effect adds the first counter before doubling the total.
{
 const s=table(),target=put(s,0,elf(),'field',{counters:{'+1/+1':2}});
 const growth=put(s,0,{name:'Growth Curve',mana_cost:'{0}',type_line:'Sorcery',oracle_text:
  'Put a +1/+1 counter on target creature you control, then double the number of +1/+1 counters on that creature.'},'hand');
 E.cast(s,0,growth.id,target.id);both(s);assert.equal(target.counters['+1/+1'],6);
}

// A combat damage group counts later qualifying hits once, and ignores unqualified groups.
for(const boosted of [false,true]){
 const s=table(),x=s.players[0];
 const haliya=put(s,0,creature('Haliya, Ascendant Cadet','{0}',2,2,
  'Whenever one or more creatures you control with +1/+1 counters on them deal combat damage to a player, draw a card.'));
 const kutzil=put(s,0,creature('Kutzil, Malamet Exemplar','{0}',2,2,
  'Whenever one or more creatures you control each with power greater than its base power deals combat damage to a player, draw a card.'));
 assert.equal(kind(haliya),'creature');assert.equal(kind(kutzil),'creature');
 const first=put(s,0,elf('First hit'));
 const second=put(s,0,elf('Second hit'),'field',{counters:{'+1/+1':boosted?1:0}});
 const third=put(s,0,elf('Third hit'),'field',{counters:{'+1/+1':boosted?2:0}});
 toCombat(s);E.attack(s,0,[first.id,second.id,third.id]);both(s);E.block(s,1,{});both(s);
 assert.equal(s.stack.length,boosted?2:0);
 if(boosted){both(s);both(s);}
 assert.equal(x.hand.length,boosted?2:0);
}

// A lone attacker receives a boost based on the controller's creature count at resolution.
{
 const s=table();
 put(s,0,creature('Team Avatar','{0}',2,2,
  'Whenever a creature you control attacks alone, it gets +X/+X until end of turn, where X is the number of creatures you control.'));
 const attacker=put(s,0,elf());
 toCombat(s);E.attack(s,0,[attacker.id]);assert.equal(E.pw(attacker),2);
 both(s);assert.equal(E.pw(attacker),4);
}

// Mill recovery only offers cards from that mill event and evaluates rewards after the selection.
{
 const s=table(),x=s.players[0];x.library=[];
 const earlier=put(s,0,creature('Earlier Squirrel','{G}',1,1,'','Creature — Squirrel'),'graveyard');
 const squirrel=put(s,0,creature('Milled Squirrel','{G}',1,1,'','Creature — Squirrel'),'library');
 const instant=put(s,0,{name:'Milled instant',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'library');
 const spell=put(s,0,{name:'Cache Grab',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Mill four cards. You may put a permanent card from among the cards milled this way into your hand. If you control a Squirrel or returned a Squirrel card to your hand this way, create a Food token.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.deepEqual(s.pending.ids,[squirrel.id]);
 E.lookDone(s,0,[squirrel.id]);assert.ok(x.hand.includes(squirrel));
 assert.ok(x.graveyard.includes(earlier)&&x.graveyard.includes(instant));
 assert.equal(x.field.filter(c=>c.name==='Food').length,1);
}

// A required milled-card choice cannot be declined when multiple cards qualify.
{
 const s=table(),x=s.players[0];x.library=[];
 const spell=put(s,0,{name:'Fae recovery',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Mill four cards. Then put an instant, sorcery, or Faerie card from among the milled cards into your hand.'},'hand');
 const faerie=put(s,0,creature('Milled Faerie','{U}',1,1,'','Creature — Faerie'),'library');
 const cantrip=put(s,0,{name:'Milled cantrip',type_line:'Instant',mana_cost:'{0}',oracle_text:'Draw a card.'},'library');
 E.cast(s,0,spell.id);both(s);assert.deepEqual(s.pending.ids,[faerie.id,cantrip.id]);
 assert.throws(()=>E.lookDone(s,0,[]),/Choose 1 distinct cards/);
 E.lookDone(s,0,[faerie.id]);assert.ok(x.hand.includes(faerie)&&x.graveyard.includes(cantrip));
}

// A spell with two targets gets its discount only for the qualifying controlled target.
{
 const s=table();lands(s,0,forest,1);
 const mount=put(s,0,creature('Mount','{0}',3,4,'','Creature — Horse Mount'));
 const plain=put(s,0,elf('Ordinary creature'));
 const enemy=put(s,1,elf('Enemy'));
 const run=put(s,0,{name:'Run Over',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:
  'This spell costs {1} less to cast if it targets a Mount or Vehicle you control.\nTarget creature you control deals damage equal to its power to target creature an opponent controls.'},'hand');
 assert.throws(()=>E.cast(s,0,run.id,[plain.id,enemy.id]),/mana|untapped lands/i);
 E.cast(s,0,run.id,[mount.id,enemy.id]);both(s);assert.ok(s.players[1].graveyard.includes(enemy));
}

// A sacrificed source's final power remains available when its effect resolves.
{
 const s=table();lands(s,0,swamp,3);
 const stalker=put(s,0,creature('Stalactite Stalker','{B}',1,1,
  'Menace\n{2}{B}, Sacrifice this creature: Target creature gets -X/-X until end of turn, where X is this creature\'s power.'),
  'field',{counters:{'+1/+1':2},boost:1});
 const enemy=put(s,1,elf('Victim',4,4));
 E.activate(s,0,stalker.id,0,enemy.id);
 assert.ok(s.players[0].graveyard.includes(stalker));both(s);
 assert.ok(s.players[1].graveyard.includes(enemy));
}

// Animation and the follow-up cantrip both resolve.
{
 const s=table(),x=s.players[0];
 const artifact=put(s,0,{name:'Noncreature artifact',type_line:'Artifact',oracle_text:''});
 const mask=put(s,0,{name:'I Am Iron Man',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Until end of turn, target artifact or creature becomes an artifact creature with base power and toughness 4/4 and gains flying.\nDraw a card.'},'hand');
 E.cast(s,0,mask.id,artifact.id);both(s);
 assert.equal(E.pw(artifact),4);assert.equal(E.tg(artifact),4);assert.ok(E.has(artifact,'flying'));
 assert.equal(x.hand.length,1);
}

// Wick's Patrol selects targets after the full mill. A partial mill creates no second trigger.
for(const size of [2,3]){
 const s=table(),x=s.players[0];x.library=[];
 const target=put(s,1,elf('Patrol target',3,3));
 put(s,0,creature('Mana value three','{G}{G}{G}',3,3),'library');
 for(let i=1;i<size;i++)put(s,0,forest,'library');
 const patrol=put(s,0,creature("Wick's Patrol",'{0}',5,3,
  'When this creature enters, mill three cards. When you do, target creature an opponent controls gets -X/-X until end of turn, where X is the greatest mana value among cards in your graveyard.'),'hand');
 E.cast(s,0,patrol.id);both(s);assert.ok(!s.pending);assert.equal(x.library.length,size);
 both(s);assert.equal(x.library.length,0);
 if(size===3){
  assert.deepEqual(s.pending.ids,[target.id]);E.targetDone(s,0,target.id);both(s);
  assert.ok(s.players[1].graveyard.includes(target));
 }else{assert.ok(!s.pending);assert.ok(s.players[1].field.includes(target));}
}

// Ancestral Anger includes the base +1, counts other copies, and draws once.
{
 const s=table(),x=s.players[0],target=put(s,0,elf());
 const anger={name:'Ancestral Anger',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Target creature gains trample and gets +X/+0 until end of turn, where X is 1 plus the number of cards named Ancestral Anger in your graveyard.\nDraw a card.'};
 put(s,0,anger,'graveyard');const cast=put(s,0,anger,'hand');
 E.cast(s,0,cast.id,target.id);both(s);
 assert.ok(E.has(target,'trample'));assert.equal(E.pw(target),4);assert.equal(x.hand.length,1);
}

// Mana paid toward generic costs also counts for separate color triggers.
for(const bothColors of [false,true]){
 const s=table(),x=s.players[0],ally=put(s,0,elf());
 lands(s,0,plains,bothColors?2:1);lands(s,0,mountain,bothColors?2:1);lands(s,0,island,bothColors?2:4);
 const catharsis=put(s,0,creature('Catharsis','{4}{R/W}{R/W}',4,4,
  'When this creature enters, if {W}{W} was spent to cast it, create two 1/1 green and white Kithkin creature tokens.\nWhen this creature enters, if {R}{R} was spent to cast it, creatures you control get +1/+1 and gain haste until end of turn.\nEvoke {R/W}{R/W}'),'hand');
 E.cast(s,0,catharsis.id);both(s);assert.equal(s.stack.length,bothColors?2:0);
 if(bothColors){both(s);both(s);}
 assert.equal(x.field.filter(c=>c.name==='Kithkin token').length,bothColors?2:0);
 assert.equal(E.pw(ally),bothColors?3:2);
}

// Room attack triggers group by player, and the other door sets a live base power and toughness.
{
 const s=table(),x=s.players[0];s.players.push({...E.clone(s.players[1]),field:[]});
 const resolve=()=>{for(let i=0;i<s.players.length;i++)E.pass(s,s.priority);};
 const gallery=put(s,0,room(["Dollmaker's Shop",'{0}',
  'Whenever one or more non-Toy creatures you control attack a player, create a 1/1 white Toy artifact creature token.'],
  ['Porcelain Gallery','{0}','Creatures you control have base power and toughness each equal to the number of creatures you control.']),'hand');
 const one=put(s,0,elf('First attacker',1,1)),two=put(s,0,elf('Second attacker',1,1));
 const toy=put(s,0,creature('Toy attacker','{0}',1,1,'','Artifact Creature — Toy'));
 E.cast(s,0,gallery.id);resolve();assert.equal(E.pw(one),1);
 E.unlock(s,0,gallery.id,1);assert.equal(E.pw(one),3);
 while(s.phase!=='attack')resolve();E.attack(s,0,[one.id,two.id,toy.id],{[one.id]:'player1',[two.id]:'player2',[toy.id]:'player1'});
 assert.equal(s.stack.length,2);resolve();resolve();
 assert.equal(x.field.filter(c=>c.name==='Toy token').length,2);assert.equal(E.pw(one),5);
}

// Eaten Alive must pay either the sacrifice or the full extra mana before the spell is cast.
for(const payMana of [false,true]){
 const s=table(),x=s.players[0],opponent=s.players[1];lands(s,0,swamp,payMana?5:1);
 const victim=put(s,0,elf('Sacrifice choice')),target=put(s,1,elf('Exile target'));
 const spell=put(s,0,{name:'Eaten Alive',type_line:'Sorcery',mana_cost:'{B}',oracle_text:
  'As an additional cost to cast this spell, sacrifice a creature or pay {3}{B}.\nExile target creature or planeswalker.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,target.id),/permitted additional cost/);
 assert.throws(()=>E.cast(s,0,spell.id,target.id,null,{extra:[victim.id]}),/permitted additional cost/);
 if(!payMana){
  assert.throws(()=>E.cast(s,0,spell.id,target.id,null,{extra:'pay-mana'}),/mana|lands/i);
  assert.equal(x.field.filter(c=>c.tapped).length,0);
 }
 E.cast(s,0,spell.id,target.id,null,{extra:payMana?'pay-mana':victim.id});both(s);
 assert.equal(x.graveyard.includes(victim),!payMana);assert.ok(opponent.exile.includes(target));
}

// A permanent tapped for the added casting cost cannot also fund the mana payment.
{
 const s=table(),x=s.players[0];lands(s,0,plains,2);
 const land=x.field[0],helpers=Array.from({length:4},(_,i)=>put(s,0,elf('Helper '+i)));
 const guardian=put(s,0,creature('Guardian of the Great Door','{W}{W}',4,4,
  'As an additional cost to cast this spell, tap four untapped artifacts, creatures, and/or lands you control.\nFlying'),'hand');
 assert.throws(()=>E.cast(s,0,guardian.id,null,null,{extra:[land.id,...helpers.slice(0,3).map(c=>c.id)]}),/mana|lands/i);
 assert.equal(x.field.filter(c=>c.tapped).length,0);
 E.cast(s,0,guardian.id,null,null,{extra:helpers.map(c=>c.id)});both(s);
 assert.equal(x.field.filter(c=>c.tapped).length,6);assert.ok(x.field.includes(guardian));
}

// Beholding reveals an eligible hand card without discarding it or paying the mana alternative.
{
 const s=table(),x=s.players[0];lands(s,0,island,1);
 const merfolk=put(s,0,creature('Merfolk to behold','{U}',2,2,'','Creature — Merfolk'),'hand');
 const elfCard=put(s,0,elf(),'hand');
 const mentor=put(s,0,{...creature('Silvergill Mentor','{U}',2,2,
  'As an additional cost to cast this spell, behold a Merfolk or pay {2}.\nWhen this creature enters, create a 1/1 white and blue Merfolk creature token.','Creature — Merfolk'),keywords:['Behold']},'hand');
 assert.deepEqual(E.extraChoices(s,0,mentor),[merfolk.id,'pay-mana']);
 assert.throws(()=>E.cast(s,0,mentor.id,null,null,{extra:elfCard.id}),/permitted additional cost/);
 E.cast(s,0,mentor.id,null,null,{extra:merfolk.id});both(s);
 assert.ok(x.hand.includes(merfolk)&&x.field.includes(mentor));
 assert.equal(x.field.filter(c=>c.name==='Merfolk token').length,1);
}

// Equipment preserves the printed stat bonus and gives the attack trigger to its bearer.
{
 const s=table(),x=s.players[0],bearer=put(s,0,elf('Equipped attacker'));
 const gear=put(s,0,{name:'Diamond Pick-Axe',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:
  'Equipped creature gets +1/+1 and has "Whenever this creature attacks, create a Treasure token."\nEquip {0}'},'field',{attachedTo:bearer.id});
 assert.equal(kind(gear),'permanent');E.check(s);assert.equal(E.pw(bearer),3);
 toCombat(s);E.attack(s,0,[bearer.id]);assert.equal(s.stack.length,1);
 both(s);assert.equal(x.field.filter(c=>c.name==='Treasure').length,1);
}

// An ability granted to a planeswalker pays loyalty and uses the stack even when it adds mana.
{
 const s=table(),x=s.players[0];
 const jace=put(s,0,{name:'Jace',type_line:'Planeswalker — Jace',loyalty:'3',oracle_text:'−1: Surveil 1.'},'field',{counters:{loyalty:3}});
 const opponent=put(s,1,{...jace,id:undefined},'field',{id:'other-walker'});
 const way=put(s,0,{name:'Way of the Pyromancer',layout:'normal',type_line:'Legendary Enchantment',mana_cost:'{0}',oracle_text:
  'Planeswalkers you control have "[+1]: Add {R}."'});
 E.check(s);assert.equal(kind(way),'permanent');assert.equal(E.support(opponent).abilities.length,1);
 const grant=E.support(jace).abilities.findIndex(a=>a.loyalty===1);assert.ok(grant>=0);
 E.activate(s,0,jace.id,grant);assert.equal(jace.counters.loyalty,4);
 assert.equal(s.stack.length,1);assert.equal((x.pool||[]).length,0);both(s);
 assert.equal(x.pool.length,1);assert.deepEqual(x.pool[0].cols,['R']);
 assert.throws(()=>E.activate(s,0,jace.id,0),/can.t be activated/);
}

// Forage pays with Food or three graveyard cards before a reflexive ability chooses a target.
for(const payment of ['food','graveyard']){
 const s=table(),x=s.players[0];
 const food=put(s,0,{name:'Food',type_line:'Token Artifact — Food',oracle_text:''},'field',{token:true});
 const returned=put(s,0,elf('Recover this permanent'),'graveyard');
 const others=Array.from({length:3},(_,i)=>put(s,0,elf('Material '+i),'graveyard'));
 const forager=put(s,0,{...creature('Curious Forager','{0}',3,2,
  'When this creature enters, you may forage. When you do, return target permanent card from your graveyard to your hand.'),keywords:['Forage']},'hand');
 E.cast(s,0,forager.id);both(s);assert.equal(s.stack.length,1);assert.ok(!s.pending);
 both(s);assert.equal(s.pending.mode,'effectChoice');
 E.lookDone(s,0,[payment==='food'?food.id:'graveyard']);
 if(payment==='graveyard'){
  assert.equal(s.pending.mode,'forageCards');
  assert.throws(()=>E.lookDone(s,0,[others[0].id]),/three different/);
  E.lookDone(s,0,others.map(c=>c.id));
  assert.deepEqual(x.exile,others);
 }
 assert.equal(x.field.includes(food),payment!=='food');
 assert.equal(s.pending.kind,'target');assert.ok(s.pending.ids.includes(returned.id));
 E.targetDone(s,0,returned.id);both(s);assert.ok(x.hand.includes(returned));
}

// Forage paid for a mana ability produces mana immediately and does not open a priority window.
{
 const s=table(),x=s.players[0];
 const forager=put(s,0,{...creature('Thornvault Forager','{0}',2,2,
  '{T}, Forage: Add two mana in any combination of colors.'),keywords:['Forage']});
 const foods=put(s,0,{name:'Food',type_line:'Token Artifact — Food',oracle_text:''},'field',{token:true});
 E.activate(s,0,forager.id,0,null,null,foods.id);
 assert.equal(s.stack.length,0);assert.ok(forager.tapped);assert.ok(!x.field.includes(foods));
 assert.equal(x.pool.length,2);
}

// The counted team buff uses the battlefield at resolution and includes the entrant.
{
 const s=table(),ally=put(s,0,elf());
 const hoof=put(s,0,creature('Craterhoof Behemoth','{0}',5,5,
  'Haste\nWhen this creature enters, creatures you control gain trample and get +X/+X until end of turn, where X is the number of creatures you control.'),'hand');
 E.cast(s,0,hoof.id);both(s);assert.equal(E.pw(ally),2);
 put(s,0,elf('Arrived before the trigger'));both(s);
 assert.equal(E.pw(ally),5);assert.equal(E.pw(hoof),8);assert.ok(E.has(ally,'trample'));
}

// Resolving connive puts a counter on the selected creature after it discards a nonland card.
{
 const s=table(),x=s.players[0],target=put(s,0,elf());
 const discard=put(s,0,elf('Nonland discard'),'hand');
 const lookout=put(s,0,creature('Mob Lookout','{0}',3,2,
  'When this creature enters, target creature you control connives.'),'hand');
 E.cast(s,0,lookout.id);both(s);E.targetDone(s,0,target.id);both(s);
 assert.equal(s.pending.mode,'discard');assert.ok(s.pending.ids.includes(discard.id));
 E.lookDone(s,0,[discard.id]);
 assert.equal(target.counters['+1/+1'],1);assert.ok(x.graveyard.includes(discard));
}

// Conditional flash grants permission only while the controller has the required permanent.
{
 const s=table(),x=s.players[0];s.phase='end';
 const spell=put(s,0,creature('Illusion Spinners','{0}',2,2,
  'You may cast this spell as though it had flash if you control a Faerie.'),'hand');
 assert.equal(E.canCastNow(s,0,spell),false);
 put(s,0,creature('Faerie ally','{0}',1,1,'','Creature — Faerie'));
 assert.equal(E.canCastNow(s,0,spell),true);E.cast(s,0,spell.id);both(s);assert.ok(x.field.includes(spell));
}

// The additional land permission stops applying when its condition becomes false.
{
 const s=table(),x=s.players[0];x.landPlays=0;
 put(s,0,creature("Thranduil's Company",'{0}',2,2,
  'As long as you control another Elf, you may play an additional land on each of your turns.'));
 E.check(s);assert.equal(E.landPlaysRemaining(x),1);
 const ally=put(s,0,elf('Other Elf'));E.check(s);assert.equal(E.landPlaysRemaining(x),2);
 const first=put(s,0,forest,'hand');E.land(s,0,first.id);
 const removal=put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,removal.id,ally.id);both(s);
 assert.equal(E.landPlaysRemaining(x),0);
}

// Dáin's conditional payment is checked when declaring attackers.
{
 const s=table(),attacker=put(s,0,elf());
 put(s,1,creature('Dáin, Lord of the Iron Hills','{0}',3,3,
  'As long as you have an enduring story, creatures can\'t attack you unless their controller pays {1} for each of those creatures.'));
 s.players[1].enduringStory=true;toCombat(s);
 assert.throws(()=>E.attack(s,0,[attacker.id]),/Attacking costs/);
 const mana=put(s,0,forest);E.attack(s,0,[attacker.id]);assert.equal(mana.tapped,true);
}

// A keyword choice applies during resolution and only to the original target.
{
 const s=table(),mouse=put(s,0,creature('Mouse ally','{0}',2,2,'','Creature — Mouse'));
 put(s,0,creature('Manifold Mouse','{0}',1,2,
  'At the beginning of combat on your turn, target Mouse you control gains your choice of double strike or trample until end of turn.','Creature — Mouse'));
 both(s);assert.equal(s.pending.kind,'target');E.targetDone(s,0,mouse.id);both(s);
 assert.deepEqual(s.pending.ids,['double strike','trample']);E.lookDone(s,0,['trample']);
 assert.ok(E.has(mouse,'trample'));assert.ok(!E.has(mouse,'double strike'));
}

// A death copy uses copiable values and does not restart the trigger when the copy dies.
{
 const s=table(),x=s.players[0];
 const original=put(s,0,creature('Sphinx of False Conclusions','{0}',4,4,
  'Flying\nWhen this creature dies, if it isn\'t a token, create a token that\'s a copy of it.','Creature — Sphinx'));
 original.counters={'+1/+1':2};
 const remove=()=>put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,remove().id,original.id);both(s);both(s);
 const copy=x.field.find(c=>c.token&&c.name===original.name);
 assert.ok(copy);assert.equal(E.pw(copy),4);assert.ok(E.has(copy,'flying'));
 E.cast(s,0,remove().id,copy.id);both(s);assert.equal(s.stack.length,0);
 assert.ok(!x.field.includes(copy));
}

// A conditional damage replacement deals exactly one amount.
for(const death of [false,true]){
 const s=table(),victim=put(s,1,elf('Bombardment target',2,5));
 if(death){
  const creature=put(s,0,elf('Other creature'));
  const remove=put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
  E.cast(s,0,remove.id,creature.id);both(s);
 }
 const spell=put(s,0,{name:'Planetary Bombardment',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Planetary Bombardment deals 2 damage to target creature. Planetary Bombardment deals 4 damage to that creature instead if a creature died this turn.'},'hand');
 E.cast(s,0,spell.id,victim.id);both(s);assert.equal(victim.damage,death?4:2);
}

// The exile replacement applies to opposing creatures that enter later in the same turn.
{
 const s=table(),x=s.players[0],opponent=s.players[1];
 const eclipse=put(s,0,{name:'Malicious Eclipse',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'All creatures get -2/-2 until end of turn. If a creature an opponent controls would die this turn, exile it instead.'},'hand');
 const friendly=put(s,0,elf('Friendly creature')),enemy=put(s,1,elf('Enemy creature'));
 E.cast(s,0,eclipse.id);both(s);
 assert.ok(x.graveyard.includes(friendly));assert.ok(opponent.exile.includes(enemy));
 const later=put(s,1,elf('Later creature'));
 const removal=put(s,0,{name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,removal.id,later.id);both(s);assert.ok(opponent.exile.includes(later));
}

// A saddled attack only targets creatures that paid its Saddle ability.
{
 const s=table(),rider=put(s,0,elf('Rider',4,4)),bystander=put(s,0,elf('Bystander',4,4));
 const mount=put(s,0,creature('Giant Beaver','{0}',4,4,
  'Whenever this creature attacks while saddled, put a +1/+1 counter on target creature that saddled it this turn.\nSaddle 3','Creature — Beaver Mount'));
 E.saddle(s,0,mount.id,[rider.id]);both(s);
 while(s.phase!=='attack')both(s);E.attack(s,0,[mount.id]);
 assert.deepEqual(s.pending.ids,[rider.id]);E.targetDone(s,0,rider.id);both(s);
 assert.equal(rider.counters['+1/+1'],1);assert.ok(!bystander.counters?.['+1/+1']);
}

// A Vehicle can become a creature through a different source without paying its crew cost.
{
 const s=table();lands(s,0,forest,2);
 const matrix=put(s,0,{name:'Guidelight Matrix',type_line:'Artifact',oracle_text:
  '{2}, {T}: Target Mount you control becomes saddled until end of turn. Activate only as a sorcery.\n{2}, {T}: Target Vehicle you control becomes an artifact creature until end of turn.'});
 const vehicle=put(s,0,{name:'Vehicle to animate',type_line:'Artifact — Vehicle',mana_cost:'{0}',power:'4',toughness:'5',oracle_text:'Crew 4'});
 assert.equal(kind(matrix),'permanent');assert.equal(E.isCreature(vehicle),false);
 E.activate(s,0,matrix.id,1,vehicle.id);both(s);assert.ok(E.isCreature(vehicle));assert.equal(E.pw(vehicle),4);
}

// Free casting waives only the mana cost and cannot choose a positive X.
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Omniscience',type_line:'Enchantment',oracle_text:'You may cast spells from your hand without paying their mana costs.'});
 const spell=put(s,0,{name:'Paid draw',type_line:'Sorcery',mana_cost:'{X}{U}',oracle_text:
  'As an additional cost to cast this spell, discard a card.\nDraw X cards.'},'hand');
 const discard=put(s,0,forest,'hand');
 assert.ok(E.canAlt(s,0,spell,'freeCast'));assert.equal(E.maxX(s,0,spell,null,{alt:'freeCast'}),0);
 assert.throws(()=>E.cast(s,0,spell.id,null,null,{alt:'freeCast'}),/discard/);
 E.cast(s,0,spell.id,null,null,{alt:'freeCast',extra:discard.id,x:4});
 assert.equal(s.stack.at(-1).x,0);both(s);assert.equal(x.hand.length,0);assert.ok(x.graveyard.includes(discard));
}

// Warped Space needs a separate permission to cast from exile and can waive the cost once.
{
 const s=table(),x=s.players[0];
 const building=put(s,0,room(['Charred Foyer','{0}',
  'At the beginning of your upkeep, exile the top card of your library. You may play it this turn.'],
  ['Warped Space','{0}','Once each turn, you may pay {0} rather than pay the mana cost for a spell you cast from exile.']),
  'field',{roomDoors:2});
 const offer={name:'Exiled spell',type_line:'Sorcery',mana_cost:'{9}',oracle_text:'Draw a card.'};
 const permitted=put(s,0,offer,'exile',{mayPlay:s.turn}),second=put(s,0,offer,'exile',{mayPlay:s.turn});
 const unavailable=put(s,0,offer,'exile');
 assert.equal(E.canAlt(s,0,unavailable,'freeCast'),false);assert.ok(E.canAlt(s,0,permitted,'freeCast'));
 E.cast(s,0,permitted.id,null,null,{alt:'freeCast'});both(s);
 assert.equal(building.freeCastUsedTurn,s.turn);assert.equal(E.canAlt(s,0,second,'freeCast'),false);
 assert.ok(x.graveyard.includes(permitted)&&x.exile.includes(second));
}

// Library searches enforce distinct names without excluding legal basic lands and Towns.
{
 const s=table(),x=s.players[0];x.library=[];
 const a=put(s,0,forest,'library'),b=put(s,0,forest,'library');
 const town=put(s,0,{name:'Town to find',type_line:'Land — Town',oracle_text:'{T}: Add {C}.'},'library');
 const other=put(s,0,{name:'Other land',type_line:'Land',oracle_text:'{T}: Add {C}.'},'library');
 const spell=put(s,0,{name:'Reach the Horizon',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Search your library for up to two basic land cards and/or Town cards with different names, put them onto the battlefield tapped, then shuffle.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.deepEqual(s.pending.ids,[a.id,b.id,town.id]);
 assert.throws(()=>E.lookDone(s,0,[a.id,b.id]),/different names/);
 E.lookDone(s,0,[b.id,town.id]);
 assert.ok(x.field.includes(b)&&b.tapped&&x.field.includes(town)&&town.tapped);
 assert.ok(x.library.includes(a)&&x.library.includes(other));
}

// A search can be declined. If accepted, only the specified mana values are eligible.
for(const accept of [false,true]){
 const s=table(),x=s.players[0];x.library=[];
 const artifact=(name,cmc)=>({name,type_line:'Artifact',mana_cost:'{'+cmc+'}',cmc,oracle_text:''});
 const three=put(s,0,artifact('Three',3),'library');
 const four=put(s,0,artifact('Four',4),'library'),five=put(s,0,artifact('Five',5),'library');
 const six=put(s,0,artifact('Six',6),'library');
 const mage=put(s,0,creature('Transit Mage','{0}',2,2,
  'When this creature enters, you may search your library for an artifact card with mana value 4 or 5, reveal it, put it into your hand, then shuffle.'),'hand');
 E.cast(s,0,mage.id);both(s);
 assert.deepEqual(s.pending.ids,['accept','decline']);
 E.lookDone(s,0,[accept?'accept':'decline']);
 if(accept){
  assert.deepEqual(s.pending.ids,[four.id,five.id]);
  E.lookDone(s,0,[five.id]);assert.ok(x.hand.includes(five));
 }else assert.deepEqual(x.library,[three,four,five,six]);
}

// Sacrifices happen before searching, and the search continues when fewer lands are available.
for(const landCount of [1,3]){
 const s=table(),x=s.players[0];x.library=[];
 const pay=Array.from({length:landCount},()=>put(s,0,forest));
 const found=Array.from({length:4},()=>put(s,0,mountain,'library'));
 const spell=put(s,0,{name:'Planar Engineering',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Sacrifice two lands. Search your library for four basic land cards, put them onto the battlefield tapped, then shuffle.'},'hand');
 E.cast(s,0,spell.id);both(s);
 if(landCount>2){
  assert.equal(s.pending.mode,'sacrificeGroup');E.lookDone(s,0,pay.slice(0,2).map(c=>c.id));
 }
 assert.equal(s.pending.mode,'search');assert.ok(pay.slice(0,2).every(c=>x.graveyard.includes(c)));
 E.lookDone(s,0,found.map(c=>c.id));assert.ok(found.every(c=>c.tapped&&x.field.includes(c)));
 assert.ok(landCount===1||x.field.includes(pay[2]));
}

// A conditional search moves the selected card directly to the proper zone.
for(const searchForLand of [false,true]){
 const s=table(),x=s.players[0];x.library=[];
 const searchedLand=put(s,0,forest,'library'),searchedCreature=put(s,0,elf('Searchable Elf'),'library');
 const charm=put(s,0,{name:"Archdruid's Charm",type_line:'Instant',mana_cost:'{0}',oracle_text:
  "Choose one —\n• Search your library for a creature or land card and reveal it. Put it onto the battlefield tapped if it's a land card. Otherwise, put it into your hand. Then shuffle.\n• Draw a card."},'hand');
 E.cast(s,0,charm.id,null,null,{mode:0});both(s);
 const selected=searchForLand?searchedLand:searchedCreature;E.lookDone(s,0,[selected.id]);
 assert.ok(searchForLand?x.field.includes(selected)&&selected.tapped:x.hand.includes(selected));
}

// Affinity counts only matching permanents you control and can reduce commander tax.
{
 const s=table(),cat=creature('Cat ally','{0}',2,2,'','Creature — Cat');
 put(s,0,cat);put(s,0,cat);put(s,1,cat);put(s,0,elf());
 const claws=put(s,0,{name:'Claws Out',type_line:'Instant',mana_cost:'{3}{W}{W}',oracle_text:
  'Affinity for Cats\nCreatures you control get +2/+2 until end of turn.'},'hand');
 assert.equal(E.costFor(s,0,claws),'{1}{W}{W}');
 assert.throws(()=>E.cast(s,0,claws.id),/Not enough/);
 lands(s,0,plains,3);E.cast(s,0,claws.id);both(s);
 assert.equal(E.pw(s.players[0].field[0]),4);
 const commander=put(s,0,{...cat,name:'Cat commander',type_line:'Legendary Creature — Cat',mana_cost:'{W}',oracle_text:'Affinity for Cats'},'commandZone',
  {isCommander:true,commandCasts:1});
 assert.equal(E.costFor(s,0,commander),'{W}');
}

// Affinity granted by a permanent adds to the spell's intrinsic discount.
{
 const s=table(),a={name:'Artifact ally',type_line:'Artifact',oracle_text:''};
 put(s,0,{name:'Sami, Wildcat Captain',mana_cost:'{0}',type_line:'Legendary Creature — Human',power:'4',toughness:'4',
  oracle_text:'Spells you cast have affinity for artifacts.'});
 put(s,0,a);put(s,0,a);put(s,1,a);
 const spell=put(s,0,{name:'Artifact with affinity',type_line:'Artifact',mana_cost:'{5}',oracle_text:'Affinity for artifacts'},'hand');
 assert.equal(E.costFor(s,0,spell),'{1}');lands(s,0,forest,1);E.cast(s,0,spell.id);both(s);
 assert.ok(s.players[0].field.includes(spell));
}

// Mill recovery puts all matching cards into hand and leaves the others in the graveyard.
{
 const s=table(),x=s.players[0];x.library=[];
 const a=put(s,0,elf('Milled Elf'),'library'),b=put(s,0,elf('Another milled Elf'),'library'),land=put(s,0,forest,'library');
 const keepers=put(s,0,creature('Cantankerous Keepers','{0}',3,3,
  'Affinity for Elves\nWhen this creature enters, mill four cards, then put all Elf cards from among them into your hand.'),'hand');
 E.cast(s,0,keepers.id);both(s);
 assert.ok(x.hand.includes(a)&&x.hand.includes(b)&&x.graveyard.includes(land));
}

// Counting different mana values includes zero and counts duplicates only once.
{
 const s=table(),x=s.players[0],hand=()=>x.hand.length;
 const permanent=(name,cmc)=>({name,type_line:'Artifact',mana_cost:'{'+cmc+'}',cmc,oracle_text:''});
 put(s,0,permanent('Zero',0));put(s,0,permanent('Two',2));put(s,0,permanent('Another two',2));
 put(s,0,forest);put(s,1,permanent('Opponent artifact',4));
 const spell=put(s,0,{name:'Lunar Insight',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Draw a card for each different mana value among nonland permanents you control.'},'hand');
 const before=hand();E.cast(s,0,spell.id);both(s);assert.equal(hand(),before+1);
}

// Creatures deal damage independently, with their own damage abilities.
{
 const s=table(),first=put(s,0,creature('Lifelink dealer','{0}',2,2,'Lifelink'));
 const second=put(s,0,elf('Second dealer',3,3)),victim=put(s,1,elf('Victim',1,9));
 const spell=put(s,0,{name:'Terrific Team-Up',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'One or two target creatures you control each get +1/+0 until end of turn. They each deal damage equal to their power to target creature an opponent controls.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,[first.id,first.id,victim.id]),/legal target/);
 E.cast(s,0,spell.id,[first.id,second.id,victim.id]);both(s);
 assert.equal(victim.damage,7);assert.equal(s.players[0].life,23);
}

// A sacrifice ability continues to use the former permanent's power.
{
 const s=table(),victim=put(s,1,elf('Damage target',1,9));
 const bomb=put(s,0,{...creature('Blazing Bomb','{0}',1,1,
  'Blow Up — {T}, Sacrifice this creature: It deals damage equal to its power to target creature. Activate only as a sorcery.'),keywords:['Blow Up']},
  'field',{counters:{'+1/+1':3}});
 assert.equal(kind(bomb),'creature');
 E.activate(s,0,bomb.id,0,victim.id);assert.ok(s.players[0].graveyard.includes(bomb));
 both(s);assert.equal(victim.damage,4);
}

// Waltz sees deaths caused by its own sweep after state-based actions.
{
 const s=table(),x=s.players[0],dealer=put(s,0,elf('Sweep dealer',3,4));
 const fallen=put(s,0,elf('Friendly creature')),foe=put(s,1,elf('Enemy creature')),top=x.library[0];
 const waltz=put(s,0,{name:'Waltz of Rage',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Target creature you control deals damage equal to its power to each other creature. Until end of turn, whenever a creature you control dies, exile the top card of your library. You may play it until the end of your next turn.'},'hand');
 E.cast(s,0,waltz.id,dealer.id);both(s);
 assert.ok(x.graveyard.includes(fallen)&&s.players[1].graveyard.includes(foe));
 assert.equal(s.stack.length,1);both(s);assert.ok(x.exile.includes(top));assert.ok(E.impulsePlayable(s,top,0));
}

// Tied players both investigate before their creatures are destroyed.
{
 const s=table(),a=put(s,0,elf()),b=put(s,1,elf());
 const spell=put(s,0,{name:'No Witnesses',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Each player who controls the most creatures investigates. Then destroy all creatures.'},'hand');
 E.cast(s,0,spell.id);both(s);
 for(const [p,fallen] of [a,b].entries()){
  assert.ok(s.players[p].graveyard.includes(fallen));
  const clue=s.players[p].field.find(c=>c.name==='Clue');
  assert.ok(clue?.token);assert.ok(E.support(clue).abilities.some(a=>a.effects.some(fx=>fx.t==='draw')));
 }
}

// The next-turn choice grants permission only to the chosen card and gives the target stun counters.
{
 const s=table(),x=s.players[0],target=put(s,1,elf('Creature to stun'));
 const [first,second]=x.library;
 const spell=put(s,0,{name:'Riverwheel Sweep',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Tap target creature. Put three stun counters on it.\nExile the top two cards of your library. Choose one of them. Until the end of your next turn, you may play that card.'},'hand');
 E.cast(s,0,spell.id,target.id);both(s);
 assert.ok(target.tapped);assert.equal(target.counters.stun,3);
 E.lookDone(s,0,[second.id]);assert.ok(x.exile.includes(first)&&x.exile.includes(second));
 assert.equal(E.impulsePlayable(s,first,0),false);assert.ok(E.impulsePlayable(s,second,0));
 s.turn++;s.active=0;x.turnsTaken++;assert.ok(E.impulsePlayable(s,second,0));
 s.turn++;s.active=1;assert.equal(E.impulsePlayable(s,second,0),false);
}

// Losing control ends a linked exile permission, even if the creature comes back under your control.
{
 const s=table(),x=s.players[0],card=x.library[0];
 const creatureCard=creature('Exile link','{0}',2,2,
  'When this creature enters, exile the top card of your library. You may play that card for as long as you control this creature.');
 const source=put(s,0,creatureCard,'hand');E.cast(s,0,source.id);both(s);
 assert.ok(x.exile.includes(card)&&E.impulsePlayable(s,card,0));
 const theft=put(s,1,{name:'Temporary theft',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Gain control of target creature until end of turn.'},'hand');
 s.priority=1;E.cast(s,1,theft.id,source.id);both(s);
 assert.ok(s.players[1].field.includes(source));assert.equal(E.impulsePlayable(s,card,0),false);
 s.phase='end';both(s);
 assert.ok(x.field.includes(source));assert.equal(E.impulsePlayable(s,card,0),false);
}

// Thor's targeted trigger uses the mana value of the noncreature spell on the stack.
{
 const s=table(),x=s.players[0],victim=put(s,1,elf('Trigger target',1,9));
 put(s,0,creature('Thor, God of Thunder','{0}',4,4,
  "Whenever you cast a noncreature spell, this creature deals damage equal to that spell's mana value to any target."));
 const spell=put(s,0,{name:'Variable spell',type_line:'Sorcery',mana_cost:'{X}',oracle_text:'Draw X cards.'},'hand');
 lands(s,0,forest,3);E.cast(s,0,spell.id,null,null,{x:3});
 assert.equal(s.pending.kind,'target');E.targetDone(s,0,victim.id);both(s);assert.equal(victim.damage,3);
 assert.equal(x.hand.length,0);both(s);assert.equal(x.hand.length,3);
}

// Conditional entry counters use the zone the spell was cast from.
{
 const s=table(),x=s.players[0],patched=put(s,0,creature('Patched Plaything','{0}',4,3,
  'Double strike\nThis creature enters with two -1/-1 counters on it if you cast it from your hand.'),'hand');
 E.cast(s,0,patched.id);both(s);assert.equal(E.pw(patched),2);
 const removal=put(s,0,{name:'Destroy it',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,removal.id,patched.id);both(s);assert.ok(x.graveyard.includes(patched));
 const raise=put(s,0,{name:'Reanimate it',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Return target creature card from your graveyard to the battlefield.'},'hand');
 E.cast(s,0,raise.id,patched.id);both(s);assert.equal(E.pw(patched),4);
}

// Entry rules apply to the arriving opponent's creature without tapping its controller's creatures.
{
 const s=table(),authority=put(s,1,{name:'Authority of the Consuls',type_line:'Enchantment',oracle_text:
  'Creatures your opponents control enter tapped.\nWhenever a creature an opponent controls enters, you gain 1 life.'});
 assert.equal(kind(authority),'permanent');
 const outsider=put(s,0,creature('Opposing arrival','{0}',2,2),'hand');
 E.cast(s,0,outsider.id);both(s);assert.ok(outsider.tapped);
 assert.equal(s.players[1].life,20);both(s);assert.equal(s.players[1].life,21);
}

// Giada's mana is restricted to Angels, and only Angels already controlled count for entry.
{
 const s=table(),giada=put(s,0,creature('Giada, Font of Hope','{0}',2,2,
  'Flying, vigilance\nEach other Angel you control enters with an additional +1/+1 counter on it for each Angel you already control.\n{T}: Add {W}. Spend this mana only to cast an Angel spell.',
  'Legendary Creature — Angel'));
 const human=put(s,0,creature('Human spell','{W}',2,2,'','Creature — Human'),'hand');
 assert.throws(()=>E.cast(s,0,human.id),/Not enough/);assert.equal(giada.tapped,false);
 const angel=put(s,0,creature('Angel spell','{W}',2,2,'','Creature — Angel'),'hand');
 E.cast(s,0,angel.id);both(s);assert.ok(giada.tapped);assert.equal(angel.counters['+1/+1'],1);
}

// Sacrificing Dauntless Dismantler destroys artifacts with exactly the chosen mana value.
{
 const s=table(),dismantler=put(s,0,creature('Dauntless Dismantler','{W}',1,4,
  'Artifacts your opponents control enter tapped.\n{X}{X}{W}, Sacrifice this creature: Destroy each artifact with mana value X.'));
 const artifact=cmc=>({name:'Artifact '+cmc,type_line:'Artifact',mana_cost:'{'+cmc+'}',cmc,oracle_text:''});
 const low=put(s,0,artifact(1)),hit=put(s,1,artifact(2)),high=put(s,1,artifact(3));
 lands(s,0,plains,5);E.activate(s,0,dismantler.id,0,null,null,null,2);both(s);
 assert.ok(s.players[0].graveyard.includes(dismantler)&&s.players[1].graveyard.includes(hit));
 assert.ok(s.players[0].field.includes(low)&&s.players[1].field.includes(high));
}

// A counter payment can be cancelled and can use more than one counter of the same kind.
{
 const s=table(),x=s.players[0],victim=put(s,1,elf('Stun target'));
 const mare=put(s,0,creature('Loch Mare','{0}',2,3,
  '{1}{U}, Remove a counter from this creature: Draw a card.\n{2}{U}, Remove two counters from this creature: Tap target creature. Put a stun counter on it.'),
  'field',{counters:{'+1/+1':2,stun:1}});
 lands(s,0,island,3);assert.equal(kind(mare),'creature');
 E.activate(s,0,mare.id,1,victim.id);
 assert.equal(s.pending.mode,'activationSelection');
 assert.throws(()=>E.lookDone(s,0,[s.pending.ids[0],s.pending.ids[0]]),/distinct counters/);
 E.lookDone(s,0,[]);
 assert.deepEqual(mare.counters,{'+1/+1':2,stun:1});assert.equal(x.field.filter(c=>c.tapped).length,0);
 E.activate(s,0,mare.id,1,victim.id);
 E.lookDone(s,0,s.pending.choices.filter(choice=>choice.label.includes('+1/+1')).map(choice=>choice.id));
 assert.deepEqual(mare.counters,{'+1/+1':0,stun:1});
 both(s);assert.ok(victim.tapped);assert.equal(victim.counters.stun,1);
}

// A team payment can draw from multiple friendly creatures and excludes opposing counters.
{
 const s=table(),x=s.players[0];
 const data=put(s,0,creature('Lieutenant Commander Data','{0}',2,3,
  '{1}, Remove three counters from among creatures you control: Draw a card.'),'field',{counters:{stun:1}});
 const elfAlly=put(s,0,elf('Ally'),'field',{counters:{'+1/+1':2,shield:1}});
 const elfEnemy=put(s,1,elf('Enemy'),'field',{counters:{'+1/+1':3}});
 lands(s,0,forest,1);E.activate(s,0,data.id,0);
 assert.ok(s.pending.choices.every(choice=>!choice.label.includes('Enemy')));
 E.lookDone(s,0,s.pending.choices.filter(choice=>!choice.label.includes('shield')).map(choice=>choice.id));
 assert.equal(data.counters.stun,0);assert.deepEqual(elfAlly.counters,{'+1/+1':0,shield:1});
 both(s);assert.equal(x.hand.length,1);assert.equal(elfEnemy.counters['+1/+1'],3);
}

// Both playing a land and casting a spell from exile trigger the same ability.
{
 const s=table(),ghost=put(s,0,creature('Ghost-Spider','{0}',2,3,
  'Whenever you play a land from exile or cast a spell from exile, put a +1/+1 counter on this creature.'));
 const exiled=put(s,0,forest,'exile',{mayPlay:s.turn});E.land(s,0,exiled.id);both(s);
 const spell=put(s,0,{name:'Exiled draw',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'exile',{mayPlay:s.turn});
 E.cast(s,0,spell.id);both(s);
 assert.equal(ghost.counters['+1/+1'],2);both(s);
}

// A resolving spell removes only the chosen counters and rejects repeated selections.
{
 const s=table(),victim=put(s,1,elf('Counters target',2,4),'field',{counters:{'+1/+1':2,stun:1,shield:1}});
 const act=put(s,0,{name:'Heartless Act',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Choose one —\n• Destroy target creature with no counters on it.\n• Remove up to three counters from target creature.'},'hand');
 E.cast(s,0,act.id,victim.id,null,{mode:1});both(s);
 assert.equal(s.pending.mode,'removeCounterEffect');
 const stun=s.pending.choices.find(choice=>choice.label.includes('stun')).id;
 const shield=s.pending.choices.find(choice=>choice.label.includes('shield')).id;
 assert.throws(()=>E.lookDone(s,0,[stun,stun]),/eligible counters/);
 E.lookDone(s,0,[stun,shield]);
 assert.deepEqual(victim.counters,{'+1/+1':2,stun:0,shield:0});
}

// A reflexive reward resolves only if a counter was actually removed.
for(const remove of [false,true]){
 const s=table(),x=s.players[0],ally=put(s,0,elf('Hydra ally'));
 const hydra=put(s,0,creature('Guiding Hydra','{0}',3,4,
  'At the beginning of combat on your turn, you may remove a +1/+1 counter from this creature. If you do, put a +1/+1 counter on each other creature you control.'),
  'field',{counters:{'+1/+1':1}});
 both(s);
 if(!s.pending)both(s);
 assert.equal(s.pending.mode,'removeCounterEffect');
 E.lookDone(s,0,remove?s.pending.ids:[]);
 assert.equal(hydra.counters['+1/+1'],remove?0:1);
 assert.equal(ally.counters?.['+1/+1']||0,remove?1:0);
 assert.ok(x.field.includes(ally));
}

// A variable activation may remove exactly the chosen number of counters.
{
 const s=table(),x=s.players[0];
 const ant=put(s,0,creature('The Astonishing Ant-Man','{0}',2,3,
  '{2}{G}, {T}, Remove any number of +1/+1 counters from this creature: Create that many 1/1 green Insect creature tokens.'),
  'field',{counters:{'+1/+1':3}});
 lands(s,0,forest,3);
 E.activate(s,0,ant.id,0,null,null,null,2);both(s);
 assert.equal(ant.counters['+1/+1'],1);
 assert.equal(x.field.filter(c=>c.token&&c.type_line.includes('Insect')).length,2);
}

// The player whose spell taps an opposing creature gets the trigger. Tapping it again does not.
{
 const s=table(),sentry=put(s,0,creature('Icewrought Sentry','{0}',2,2,
  'Whenever you tap an untapped creature an opponent controls, this creature gets +2/+1 until end of turn.'));
 const target=put(s,1,elf('Creature to tap'));
 function tap(){
  const spell=put(s,0,{name:'Tap it',type_line:'Instant',mana_cost:'{0}',oracle_text:'Tap target creature.'},'hand');
  E.cast(s,0,spell.id,target.id);both(s);
 }
 tap();assert.equal(s.stack.length,1);both(s);assert.equal(E.pw(sentry),4);
 tap();assert.equal(s.stack.length,0);assert.equal(E.pw(sentry),4);
}

// A linked untap restriction survives repeated attempts and ends when its source leaves.
{
 const s=table(),target=put(s,1,elf('Locked creature'));
 const spider=put(s,0,creature('Spider-Woman, Secret Agent','{0}',3,3,
  "When this creature enters, tap target creature an opponent controls. That creature can't become untapped for as long as you control this creature."),'hand');
 E.cast(s,0,spider.id);both(s);E.targetDone(s,0,target.id);both(s);assert.equal(target.tapped,true);
 function untap(){
  const spell=put(s,0,{name:'Untap it',type_line:'Instant',mana_cost:'{0}',oracle_text:'Untap target creature.'},'hand');
  E.cast(s,0,spell.id,target.id);both(s);
 }
 untap();assert.equal(target.tapped,true);
 const remove=put(s,0,{name:'Destroy it',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,remove.id,spider.id);both(s);
 untap();assert.equal(target.tapped,false);
}

// Interface Ace uses toughness to crew or saddle and untaps only on its first tap that turn.
{
 const s=table(),ace=put(s,0,creature('Interface Ace','{0}',1,4,
  'This creature saddles Mounts and crews Vehicles using its toughness rather than its power.\nWhenever this creature becomes tapped during your turn, untap it. This ability triggers only once each turn.'));
 const mount=put(s,0,creature('Mount to saddle','{0}',3,3,'Saddle 4','Creature — Horse Mount'));
 const vehicle=put(s,0,{name:'Vehicle to crew',type_line:'Artifact — Vehicle',mana_cost:'{0}',power:'4',toughness:'5',oracle_text:'Crew 4'});
 assert.deepEqual(E.saddlePick(s,0,mount),[ace.id]);E.saddle(s,0,mount.id,[ace.id]);
 assert.ok(ace.tapped);
 while(s.stack.length)both(s);
 assert.equal(ace.tapped,false);assert.deepEqual(E.crewPick(s,0,vehicle),[ace.id]);
 E.crew(s,0,vehicle.id,[ace.id]);
 assert.equal(ace.tapped,true);assert.equal(s.stack.length,0);
}

// An Aura's destruction trigger tracks the creature that was dealt damage.
{
 const s=table(),victim=put(s,1,elf('Enchanted creature',2,4));
 const aura=put(s,0,{name:'Cryoshatter',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:
  'Enchant creature\nWhen enchanted creature becomes tapped or is dealt damage, destroy it.'},'hand');
 E.cast(s,0,aura.id,victim.id);both(s);
 const fire=put(s,0,{name:'One damage',type_line:'Instant',mana_cost:'{0}',oracle_text:'One damage deals 1 damage to target creature.'},'hand');
 E.cast(s,0,fire.id,victim.id);both(s);assert.equal(victim.damage,1);assert.equal(s.stack.length,1);
 both(s);assert.ok(s.players[1].graveyard.includes(victim));
}

// A temporary death trigger counts nontoken creatures, even when a token dies at the same time.
{
 const s=table(),x=s.players[0],fallen=put(s,0,elf('Nontoken creature'));
 put(s,0,elf('Token creature'),'field',{token:true});
 const song=put(s,0,{name:'Gnawing Crescendo',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Creatures you control get +2/+0 until end of turn. Whenever a nontoken creature you control dies this turn, create a 1/1 black Rat creature token with "This token can\'t block."'},'hand');
 E.cast(s,0,song.id);both(s);
 const wipe=put(s,0,{name:'Board wipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');
 E.cast(s,0,wipe.id);both(s);assert.equal(s.stack.length,1);both(s);
 assert.ok(x.graveyard.includes(fallen));
 const rats=x.field.filter(card=>card.token&&card.type_line.includes('Rat'));
 assert.equal(rats.length,1);assert.ok(E.has(rats[0],'cant-block'));
}

// The temporary attack-alone trigger affects the attacking creature.
{
 const s=table(),attacker=put(s,0,elf('Lone attacker')),other=put(s,0,elf('Other creature'));
 const grant=put(s,0,{name:'The Last Ronin chapter effect',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Whenever a creature you control attacks alone this turn, put three +1/+1 counters on it. It gains trample, lifelink, and indestructible until end of turn.'},'hand');
 E.cast(s,0,grant.id);both(s);toCombat(s);E.attack(s,0,[attacker.id]);both(s);
 assert.equal(attacker.counters['+1/+1'],3);assert.ok(E.has(attacker,'lifelink'));
 assert.ok(!other.counters?.['+1/+1']);
}

// A delayed combat trigger tracks the chosen creature, even if an opponent controls it.
{
 const s=table(),x=s.players[0],enemy=put(s,1,elf('Chosen attacker',3,3));
 s.active=1;s.priority=0;
 const grant=put(s,0,{name:'The Inner Light chapter effect',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'Choose target creature. Whenever it deals combat damage to a player this turn, you draw that many cards.'},'hand');
 E.cast(s,0,grant.id,enemy.id);both(s);
 while(s.phase!=='attack')both(s);
 E.attack(s,1,[enemy.id]);both(s);E.block(s,0,{});
 for(let i=0;i<4&&x.life===20;i++)both(s);
 assert.equal(x.life,17);assert.equal(s.stack.length,1);both(s);
 assert.equal(x.hand.length,3);
}

// Saga creatures stay on the battlefield through their final chapter's resolution.
{
 const s=table(),x=s.players[0];
 const titan=put(s,0,{...creature('Summon: Titan','{0}',7,7,
  'I — Mill five cards.\nII — Return all land cards from your graveyard to the battlefield tapped.\nIII — Draw a card.',
  'Enchantment Creature — Saga Giant'),layout:'saga'},'hand');
 E.cast(s,0,titan.id);both(s);assert.ok(E.isCreature(titan));assert.equal(titan.counters.lore,1);both(s);
 const land=x.graveyard[0];assert.ok(E.isLand(land));
 s.phase='draw';both(s);assert.equal(titan.counters.lore,2);both(s);assert.ok(x.field.includes(land)&&land.tapped);
 s.phase='draw';both(s);assert.equal(titan.counters.lore,3);assert.ok(x.field.includes(titan));
 both(s);assert.ok(x.graveyard.includes(titan));assert.equal(x.hand.length,1);
}

// Fenrir's next-creature chapter waits for a creature spell and gives only it the entry counter.
{
 const s=table(),grant=put(s,0,{name:'Fenrir chapter effect',type_line:'Instant',mana_cost:'{0}',oracle_text:
  'When you next cast a creature spell this turn, that creature enters with an additional +1/+1 counter on it.'},'hand');
 E.cast(s,0,grant.id);both(s);
 const draw=put(s,0,{name:'Cantrip',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,draw.id);both(s);
 const first=put(s,0,creature('First creature spell','{0}',2,2),'hand'),second=put(s,0,creature('Second creature spell','{0}',2,2),'hand');
 E.cast(s,0,first.id);assert.equal(s.stack.length,2);both(s);both(s);
 assert.equal(first.counters['+1/+1'],1);
 E.cast(s,0,second.id);both(s);assert.ok(!second.counters?.['+1/+1']);
}

// The sacrifice and life loss clause does not affect the Saga's controller.
{
 const s=table(),own=put(s,0,elf('Friendly creature')),enemy=put(s,1,elf('Opposing creature'));
 const spell=put(s,0,{name:'Oblivion chapter effect',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  'Each opponent sacrifices a creature of their choice and loses 3 life.'},'hand');
 E.cast(s,0,spell.id);both(s);
 assert.ok(s.players[0].field.includes(own)&&s.players[1].graveyard.includes(enemy));
 assert.equal(s.players[0].life,20);assert.equal(s.players[1].life,17);
}

// A Saga creature's damage counts its controller's other permanents.
{
 const s=table(),x=s.players[0];
 const dragon=put(s,0,creature('Summon: Bahamut','{9}',9,9,
  'IV — Mega Flare — Summon: Bahamut deals damage equal to the total mana value of other permanents you control to each opponent.',
  'Enchantment Creature — Saga Dragon'),'field',{cmc:9,counters:{lore:3}});
 put(s,0,{name:'Artifact ally',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''});
 put(s,1,{name:'Opponent artifact',type_line:'Artifact',mana_cost:'{7}',cmc:7,oracle_text:''});
 s.phase='draw';both(s);assert.ok(x.field.includes(dragon));both(s);
 assert.equal(s.players[1].life,17);assert.ok(x.graveyard.includes(dragon));
}

// Sacrificing for an attack trigger uses the creature's power before it leaves.
{
 const s=table(),x=s.players[0],food=put(s,0,elf('Creature to sacrifice',3,3),'field',{counters:{'+1/+1':2}});
 const rampager=put(s,0,creature('Rhovanion Rampager','{0}',4,4,
  "Whenever this creature attacks, you may sacrifice another creature. If you do, put a number of +1/+1 counters on this creature equal to the sacrificed creature's power."));
 toCombat(s);E.attack(s,0,[rampager.id]);both(s);
 assert.equal(s.pending.mode,'offer');E.lookDone(s,0,[food.id]);
 assert.ok(x.graveyard.includes(food));assert.equal(rampager.counters['+1/+1'],5);
}

// Paying the attack trigger sacrifices the Equipment and leaves the attacking creature in combat.
{
 const s=table(),x=s.players[0],attacker=put(s,0,elf('Torch bearer'));
 const torch=put(s,0,{name:'Sunfire Torch',type_line:'Artifact — Equipment',mana_cost:'{0}',oracle_text:
  'Equipped creature gets +1/+0 and has "Whenever this creature attacks, you may sacrifice Sunfire Torch. When you do, this creature deals 2 damage to any target."\nEquip {1}'},
  'field',{attachedTo:attacker.id});
 E.check(s);toCombat(s);E.attack(s,0,[attacker.id]);both(s);
 assert.deepEqual(s.pending.ids,[torch.id]);E.lookDone(s,0,[torch.id]);
 assert.ok(x.graveyard.includes(torch));assert.ok(x.field.includes(attacker)&&s.attackers.includes(attacker.id));
 E.targetDone(s,0,'player1');both(s);assert.equal(s.players[1].life,18);
}

// An activation can use the source's charge counters even after sacrificing it.
{
 const s=table(),x=s.players[0];
 const explosives=put(s,0,{name:'Engineered Explosives',type_line:'Artifact',mana_cost:'{X}',oracle_text:
  'Sunburst\n{2}, Sacrifice this artifact: Destroy each nonland permanent with mana value equal to the number of charge counters on this artifact.'},
  'field',{counters:{charge:2}});
 const hit=put(s,1,{name:'Two mana artifact',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''});
 const live=put(s,1,{name:'One mana artifact',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 lands(s,0,forest,2);E.activate(s,0,explosives.id,0);both(s);
 assert.ok(x.graveyard.includes(explosives)&&s.players[1].graveyard.includes(hit)&&s.players[1].field.includes(live));
}

// Variable mana produces one unit per color, or one unit for each matching creature.
{
 const s=table(),x=s.players[0],tender=put(s,0,{...creature('Bloom Tender','{1}{G}',1,1,
  'Vivid — {T}: For each color among permanents you control, add one mana of that color.'),colors:['G']});
 put(s,0,{name:'White permanent',type_line:'Enchantment',mana_cost:'{W}',colors:['W'],oracle_text:''});
 const spell=put(s,0,{name:'Two-color draw',type_line:'Sorcery',mana_cost:'{G}{W}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,spell.id);both(s);assert.ok(tender.tapped);
 const archdruid=put(s,0,creature('Elvish Archdruid','{1}{G}{G}',2,2,
  'Other Elf creatures you control get +1/+1.\n{T}: Add {G} for each Elf you control.'));
 put(s,0,elf('Third Elf'));
 const draw=put(s,0,{name:'Three-green draw',type_line:'Sorcery',mana_cost:'{G}{G}{G}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,draw.id);both(s);assert.ok(archdruid.tapped);
}

// Count different card types across both graveyards and apply the toughness offset once.
{
 const s=table(),goyf=put(s,0,{...creature('Tarmogoyf','{1}{G}',0,0,
  "Tarmogoyf's power is equal to the number of card types among cards in all graveyards and its toughness is equal to that number plus 1."),
  power:'*',toughness:'1+*'});
 put(s,0,forest,'graveyard');put(s,1,elf('Dead Elf'),'graveyard');put(s,1,mountain,'graveyard');
 E.check(s);assert.equal(E.pw(goyf),2);assert.equal(E.tg(goyf),3);
}

// Bloodletter doubles life loss but leaves damage as its own event.
{
 const s=table(),x=s.players[0],opponent=s.players[1];
 put(s,0,creature('Bloodletter of Aclazotz','{0}',2,4,
  'If an opponent would lose life during your turn, they lose twice that much life instead.'));
 function bolt(){
  const spell=put(s,0,{name:'Two damage',type_line:'Instant',mana_cost:'{0}',oracle_text:'Two damage deals 2 damage to any target.'},'hand');
  E.cast(s,0,spell.id,'player1');both(s);
 }
 bolt();assert.equal(opponent.life,16);assert.equal(x.life,20);
 s.active=1;s.priority=0;bolt();assert.equal(opponent.life,14);
}

// Neriv doubles damage only from creatures that entered this turn.
{
 const s=table(),target=put(s,1,elf('Durable target',1,15));
 put(s,0,creature('Neriv, Heart of the Storm','{0}',4,4,
  'If a creature you control that entered this turn would deal damage, it deals twice that much damage instead.'));
 const older=put(s,0,elf('Older source',2,2)),newer=put(s,0,creature('New source','{0}',2,2),'hand');
 E.cast(s,0,newer.id);both(s);
 function hit(source){
  const spell=put(s,0,{name:'Creature strike',type_line:'Instant',mana_cost:'{0}',oracle_text:
   'Target creature you control deals damage equal to its power to target creature an opponent controls.'},'hand');
  E.cast(s,0,spell.id,[source.id,target.id]);both(s);
 }
 hit(older);assert.equal(target.damage,2);
 hit(newer);assert.equal(target.damage,6);
}

// The target controls which hand is counted after the caster discards their own.
{
 const s=table(),x=s.players[0];
 put(s,0,elf('Discard one'),'hand');put(s,1,elf('Opponent one'),'hand');put(s,1,elf('Opponent two'),'hand');
 const spell=put(s,0,{name:'Borrowed Knowledge count',type_line:'Sorcery',mana_cost:'{0}',oracle_text:
  "Discard your hand, then draw cards equal to the number of cards in target opponent's hand."},'hand');
 E.cast(s,0,spell.id,'player1');both(s);
 assert.equal(x.hand.length,2);assert.ok(x.graveyard.some(c=>c.name==='Discard one'));
}

// Each opponent has a separate optional target slot, including a seat with no legal target.
{
 const s=table();s.players.push({...E.clone(s.players[1]),field:[]},{...E.clone(s.players[1]),field:[]});
 const resolve=()=>{for(let i=0;i<s.players.length;i++)E.pass(s,s.priority);};
 const first=put(s,2,elf('Seat 3 target')),second=put(s,3,elf('Seat 4 target'));
 const hapatra=put(s,0,creature('Hapatra, the Desert Frost','{0}',2,2,
  'When this creature enters, for each opponent, tap up to one target creature that player controls. Put a stun counter on each of those creatures.'),'hand');
 E.cast(s,0,hapatra.id);resolve();
 assert.deepEqual(s.pending.picks,[null]);assert.deepEqual(s.pending.ids,[first.id]);
 assert.throws(()=>E.targetDone(s,0,second.id),/highlighted target/);
 E.targetDone(s,0,first.id);assert.deepEqual(s.pending.ids,[second.id]);
 E.targetDone(s,0,null);resolve();
 assert.ok(first.tapped);assert.equal(first.counters.stun,1);assert.ok(!second.tapped);
}

// Per-opponent selection can be declined without dropping the life-gain instruction.
{
 const s=table(),x=s.players[0],target=put(s,1,elf('Optional target'));
 put(s,0,{name:'Nonbasic mana source',type_line:'Land',oracle_text:'{T}: Add {C}.'});
 const omega=put(s,0,creature('Omega, Heartless Evolution','{0}',5,5,
  'When this creature enters, for each opponent, tap up to one target nonland permanent that opponent controls. Put X stun counters on each of those permanents and you gain X life, where X is the number of nonbasic lands you control.'),'hand');
 E.cast(s,0,omega.id);both(s);
 E.targetDone(s,0,null);both(s);assert.ok(!target.tapped);assert.equal(x.life,21);
}

// An exiled Aura returning with its owner can attach to a legal creature.
{
 const s=table(),opponent=s.players[1];
 s.mode='rules';
 const host=put(s,1,elf('Original host')),other=put(s,1,elf('New host'));
 const aura=put(s,1,{name:'Returning Aura',type_line:'Enchantment — Aura',mana_cost:'{0}',oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.'},'field',{attachedTo:host.id});
 const celebration=put(s,0,{name:'Celebrate the Mountain-king',type_line:'Enchantment',mana_cost:'{0}',oracle_text:
  'When this enchantment enters, for each opponent, exile up to one target nonland permanent that player controls until this enchantment leaves the battlefield.'},'hand');
 E.cast(s,0,celebration.id);both(s);E.targetDone(s,0,aura.id);both(s);
 assert.ok(opponent.exile.includes(aura));
 const remove=put(s,0,{name:'Remove celebration',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target enchantment.'},'hand');
 E.cast(s,0,remove.id,celebration.id);both(s);
 assert.equal(s.pending.controller,1);E.lookDone(s,1,[other.id]);assert.ok(opponent.field.includes(aura));
 assert.equal(aura.attachedTo,other.id);assert.equal(E.pw(other),3);
}

// The page strips the payment marker and offers graveyard lands.
new Function(deckLabClient);
assert.ok(deckLabClient.includes("replace(/\\{for:[^}]*\\}/,'')"));
assert.ok(deckLabClient.includes('Play land from graveyard'));
assert.ok(deckLabClient.includes('Cast prepared copy'));
console.log('deck-lab chosen/equipment/modal ok');
