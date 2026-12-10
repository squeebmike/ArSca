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
 assert.ok(!/for:/.test(E.costFor(s,0,growth,null)),'non-creature costs are unchanged');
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
 const a=sp(),b=sp();E.cast(s,0,a.id,'player1');both(s);E.cast(s,0,b.id,'player1');both(s);const g=put(s,0,C.grapeshot,'hand');E.cast(s,0,g.id,'player1');assert.equal(s.stack.length,3,'original + 2 copies');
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

// The page strips the payment marker and offers graveyard lands.
new Function(deckLabClient);
assert.ok(deckLabClient.includes("replace(/\\{for:[^}]*\\}/,'')"));
assert.ok(deckLabClient.includes('Play land from graveyard'));
console.log('deck-lab chosen/equipment/modal ok');
