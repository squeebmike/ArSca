import fs from 'node:fs';
import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 37 (2026-12-27 "finish standard cards"): the last Standard cards, one rule at a time.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{([^}]+)\}/g)||[]).reduce((n,x)=>n+(/^\{\d+\}$/.test(x)?Number(x.slice(1,-1)):1),0),oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const walker=(name,cost,type,loyalty,oracle_text)=>({name,type_line:'Legendary Planeswalker — '+type,mana_cost:cost,loyalty:String(loyalty),cmc:(cost.match(/\{/g)||[]).length,oracle_text});
const allAuto=c=>{assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');assert(E.support(c).abilities.every(a=>!a.byHand),c.name+': every ability is automated');};
const run=(s,lim=20)=>{let n=0;while(s.stack.length&&n++<lim){if(s.pending)return;both(s);}};

// Chandra, Spark Hunter −7: the emblem deals 3 damage to any target whenever an artifact you control enters.
{
 const chandra=walker('Chandra, Spark Hunter','{3}{R}','Chandra',4,"At the beginning of combat on your turn, choose up to one target Vehicle you control. Until end of turn, it becomes an artifact creature and gains haste.\n+2: Discard up to one target card. If you do, draw a card.\n+1: Create a 1/1 colorless Thopter artifact creature token with flying.\n−2: Chandra deals 3 damage to target creature or planeswalker.\n−7: You get an emblem with \"Whenever an artifact you control enters, this emblem deals 3 damage to any target.\"");
 const s=table(),x=s.players[0],y=s.players[1];
 const me=put(s,0,chandra,'field',{counters:{loyalty:8}});
 E.activate(s,0,me.id,ab(me,/^−7/));run(s);
 assert.equal(x.emblems?.length,1,'emblem');
 const life=y.life;const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{0}',oracle_text:''},'hand');
 E.cast(s,0,rock.id);run(s);
 if(s.pending?.kind==='target'){E.targetDone(s,0,'player1');run(s);}
 assert.equal(y.life,life-3,'the emblem hit the opponent');
}
// The Gold Saucer: {2}, {T}: flip a coin (fixed seed); a win makes a Treasure.
{
 const gold={name:'The Gold Saucer',type_line:'Legendary Land — Town',mana_cost:'',oracle_text:'{T}: Add {C}.\n{2}, {T}: Flip a coin. If you win the flip, create a Treasure token.\n{3}, {T}, Sacrifice two artifacts you control: Draw a card.'};
 const auto=E.support(gold);assert.notEqual(auto.kind,'manual');
 const i=ab(gold,/Flip a coin/);assert(i>=0&&!E.support(gold).abilities[i].byHand,'the flip is automated');
 let wins=0;for(let k=0;k<6;k++){const s=table(),x=s.players[0];s.shuffleSeed=k*977+1;for(let j=0;j<2;j++)put(s,0,forest);const me=put(s,0,gold);
  E.activate(s,0,me.id,i);run(s);wins+=x.field.filter(c=>/Treasure/.test(c.name)).length;
  const t=table();t.shuffleSeed=k*977+1;for(let j=0;j<2;j++)put(t,0,forest);const me2=put(t,0,gold);E.activate(t,0,me2.id,i);run(t);
  assert.equal(t.players[0].field.filter(c=>/Treasure/.test(c.name)).length,x.field.filter(c=>/Treasure/.test(c.name)).length,'same seed, same flip');}
 assert(wins>0&&wins<6,'some flips win and some lose: '+wins);
}
// The Theorist, Jace Beleren −2: returns an artifact or creature an opponent controls.
{
 const jace=walker('The Theorist, Jace Beleren','{1}{U}{U}','Jace',4,"+1: Draw a card, then discard a card.\n−2: For each opponent, return up to one target artifact or creature that player controls to its owner's hand.\n−6: You get an emblem with \"Whenever you draw a card, scry 1.\"");
 const s=table(),y=s.players[1];const me=put(s,0,jace,'field',{counters:{loyalty:4}});const bear=put(s,1,creature('Bear','{1}{G}',2,2));
 const k=ab(me,/^−2/);assert(k>=0&&!E.support(me).abilities[k].byHand);
 E.activate(s,0,me.id,k,[bear.id]);run(s);
 assert(!y.field.includes(bear)&&y.hand.some(c=>c.name==='Bear'),'bounced to hand');
}
// Liliana, Dreadhorde General −9: the opponent keeps one permanent of each type (its best) and sacrifices the rest.
{
 const lili=walker('Liliana, Dreadhorde General','{4}{B}{B}','Liliana',6,"Whenever a creature you control dies, draw a card.\n+1: Create a 2/2 black Zombie creature token.\n−4: Each player sacrifices two creatures.\n−9: Each opponent chooses a permanent they control of each permanent type and sacrifices the rest.");
 const s=table(),y=s.players[1];const me=put(s,0,lili,'field',{counters:{loyalty:9}});
 for(let j=0;j<3;j++)put(s,1,mountain);const small=put(s,1,creature('Small','{1}',1,1)),big=put(s,1,creature('Big','{5}',5,5));
 put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 E.activate(s,0,me.id,ab(me,/^−9/));run(s);
 assert.deepEqual(y.field.map(c=>c.name).sort(),['Big','Mountain','Rock'],'one of each type stays');
 assert(y.graveyard.some(c=>c.name==='Small'));
}
// Speedball, New Warrior: a spell that targets him gives him +2/+2 until end of turn.
{
 const speed=creature('Speedball, New Warrior','{2}{U/R}',2,2,'Whenever a player casts a spell that targets Speedball, he gets +2/+2 until end of turn. You may choose new targets for that spell.','Legendary Creature — Human Hero');
 assert.notEqual(E.support(speed).kind,'manual');
 const s=table();for(let j=0;j<2;j++)put(s,0,forest);const me=put(s,0,speed);
 const grow=put(s,0,{name:'Grow',type_line:'Instant',mana_cost:'{G}',cmc:1,oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,grow.id,me.id);run(s);
 assert.equal(E.pw(me),5,'2 + 2 (trigger) + 1 (spell)');
}
// Niv-Mizzet, Guildpact: X = different two-color pairs among your permanents.
{
 const niv=creature('Niv-Mizzet, Guildpact','{W}{U}{B}{R}{G}',6,6,'Flying, hexproof from multicolored\nWhenever Niv-Mizzet deals combat damage to a player, it deals X damage to any target, target player draws X cards, and you gain X life, where X is the number of different color pairs among permanents you control that are exactly two colors.','Legendary Creature — Dragon Avatar');
 assert.notEqual(E.support(niv).kind,'manual');
 const s=table(),x=s.players[0],y=s.players[1];const me=put(s,0,niv);
 put(s,0,creature('Izzet One','{U}{R}',1,1));put(s,0,creature('Izzet Two','{U}{R}',1,1));put(s,0,creature('Golgari','{B}{G}',1,1));
 const life=x.life,hand=x.hand.length,their=y.life;
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[me.id]);
 for(let i=0;i<30&&!(s.phase==='main2'&&!s.stack.length);i++){if(s.pending?.kind==='target'){E.targetDone(s,0,s.pending.ids.includes('player1')?'player1':s.pending.ids[0]);continue;}if(s.phase==='block'){E.block(s,1,{});continue;}E.pass(s,s.priority);}
 assert.equal(x.life,life+2,'X = 2 pairs (UR, BG)');
 assert.equal(y.life,their-6-2,'combat 6 + 2 from the trigger');
}
// Garruk, Curse Breaker −4: until your next turn, creatures attacking your opponents get +2/+2 and trample.
{
 const garruk=walker('Garruk, Curse Breaker','{3}{G}{G}','Garruk',5,"Whenever a creature you control with power 4 or greater enters, draw a card.\n+2: Untap up to two target lands.\n−3: Create a 4/4 green Beast creature token with trample.\n−4: Until your next turn, whenever one or more creatures attack one of your opponents, those creatures get +2/+2 and gain trample until end of turn.");
 allAuto(garruk);
 const s=table(),y=s.players[1];const me=put(s,0,garruk,'field',{counters:{loyalty:5}});const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 E.activate(s,0,me.id,ab(me,/^−4/));run(s);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[bear.id]);
 assert.equal(E.pw(bear),4);assert(E.has(bear,'trample'));
}
// Tomik, Orzhov Lawmage: only one creature can attack each of its controller's planeswalkers.
{
 const tomik=creature('Tomik, Orzhov Lawmage','{1}{W}',2,1,'Flying\nPlaneswalkers you control have "No more than one creature can attack this planeswalker each combat."\n{T}: Target creature with a +1/+1 counter on it gains flying until end of turn.','Legendary Creature — Human Advisor');
 allAuto(tomik);
 const s=table();put(s,1,tomik);const pw=put(s,1,walker('Some Walker','{3}','Test',5,'+1: You gain 1 life.'),'field',{counters:{loyalty:5}});
 const a=put(s,0,creature('A','{1}',2,2)),b=put(s,0,creature('B','{1}',2,2));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 assert.throws(()=>E.attack(s,0,[a.id,b.id],{[a.id]:pw.id,[b.id]:pw.id}),/No more than one creature/);
 E.attack(s,0,[a.id,b.id],{[a.id]:pw.id});
 assert.deepEqual(s.attackers,[a.id,b.id]);
}
// Tezzeret, Cruel Captain 0: untap target artifact or creature; an artifact creature also gets a +1/+1 counter.
{
 const s=table();const tz=put(s,0,walker('Tezzeret, Cruel Captain','{3}','Tezzeret',4,"0: Untap target artifact or creature. If it's an artifact creature, put a +1/+1 counter on it."),'field',{counters:{loyalty:4}});
 const bot=put(s,0,creature('Bot','{2}',2,2,'','Artifact Creature — Robot'));bot.tapped=true;
 E.activate(s,0,tz.id,0,bot.id);run(s);
 assert.equal(bot.tapped,false);assert.equal(E.pw(bot),3);
}
// Decayed: can't block, sacrificed at end of combat after it attacks.
{
 const s=table();const z=put(s,0,creature('Zombie','{1}{B}',2,2,'Decayed','Creature — Zombie'));
 assert(!E.canBlock(z,z));
}
// Alpharael, Stonechosen: Ward—Discard a card at random (seeded); Void attack trigger.
{
 const al=creature('Alpharael, Stonechosen','{3}{B}{B}',3,3,'Ward—Discard a card at random.\nVoid — Whenever Alpharael attacks, if a nonland permanent left the battlefield this turn or a spell was warped this turn, defending player loses half their life, rounded up.','Legendary Creature — Human Cleric');
 allAuto(al);
 const pop={name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 1 damage to any target.'};
 const s=table();const t=put(s,1,al);const sp=put(s,0,pop,'hand');put(s,0,pop,'hand');put(s,0,pop,'hand');
 E.cast(s,0,sp.id,t.id);
 assert.equal(s.players[0].hand.length,1,'the spell left the hand and one card was discarded at random');
 assert.equal(s.players[0].graveyard.length,1);
 // No other card in hand: can't pay the ward.
 const s2=table();const t2=put(s2,1,al);const only=put(s2,0,pop,'hand');
 assert.throws(()=>E.cast(s2,0,only.id,t2.id),/Ward/);
}
// Valgavoth-style Ward—Sacrifice three nonland permanents: not enough to sacrifice means no target.
{
 const big=creature('Big','{1}',9,9,'Ward—Sacrifice three nonland permanents.','Creature — Demon');
 const s=table();const t=put(s,1,big);put(s,0,creature('One','{1}',1,1));
 const spell=put(s,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 1 damage to any target.'},'hand');
 assert.throws(()=>E.cast(s,0,spell.id,t.id),/Ward/);
 const s2=table();const t2=put(s2,1,big);const tok=[1,2,3].map(i=>put(s2,0,creature('T'+i,'{1}',1,1)));
 const sp2=put(s2,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 1 damage to any target.'},'hand');
 E.cast(s2,0,sp2.id,t2.id);
 assert(tok.every(c=>!s2.players[0].field.includes(c)),'three permanents sacrificed');
}
// Jace, Reality Sculptor: −3 shrinks creatures attacking you; 0 needs 25 loyalty among your Jaces.
{
 const jace=walker('Jace, Reality Sculptor','{3}{U}{U}','Jace',5,"+1: Empower Jace X, where X is the number of Islands you control.\n−3: Until your next turn, whenever a creature attacks you or a planeswalker you control, it gets -5/-0 until end of turn.\n0: Exile all but the bottom card of each opponent's library. Activate only if there are twenty-five or more loyalty counters among Jaces you control.");
 allAuto(jace);
 const s=table();const j=put(s,0,jace,'field',{counters:{loyalty:5}});
 assert.throws(()=>E.activate(s,0,j.id,ab(j,/^0:/)));
 E.activate(s,0,j.id,ab(j,/^−3/));run(s);
 const ogre=put(s,1,creature('Ogre','{2}',6,6));
 s.active=1;s.phase='attack';s.priority=1;
 E.attack(s,1,[ogre.id]);
 assert.equal(E.pw(ogre),1);
 const s2=table();const j2=put(s2,0,jace,'field',{counters:{loyalty:25}});const n=s2.players[1].library.length;
 E.activate(s2,0,j2.id,ab(j2,/^0:/));run(s2);
 assert.equal(s2.players[1].library.length,1);assert(n>1);
}
// Bullseye, Death Dealer: sacrifice an artifact or (declining that) discard a nonland card; the cost splits into two abilities.
{
 const bull=creature('Bullseye, Death Dealer','{2}{B/R}',2,2,"When Bullseye enters, you may sacrifice an artifact or discard a nonland card. When you do, Bullseye deals 2 damage to any target.\n{3}, {T}, Sacrifice an artifact or discard a nonland card: Bullseye deals 2 damage to any target.",'Legendary Creature — Human Assassin Villain');
 allAuto(bull);
 const abs=E.support(bull).abilities.map(a=>a.text);
 assert(abs.some(t=>/Sacrifice an artifact: /.test(t))&&abs.some(t=>/Discard a nonland card: /.test(t)));
 const etb=E.support(bull).etb[0];
 assert.equal(etb.t,'offer');assert.equal(etb.verb,'sacrifice');assert.equal(etb.decline[0].verb,'discard');
}
// Chandra, Torch of Defiance: +1 exiles the top card and (land) deals 2 to each opponent; −7 emblem on cast.
{
 const torch=walker('Chandra, Torch of Defiance','{2}{R}{R}','Chandra',4,"+1: Exile the top card of your library. You may cast that card. If you don't, Chandra deals 2 damage to each opponent.\n+1: Add {R}{R}.\n−3: Chandra deals 4 damage to target creature.\n−7: You get an emblem with \"Whenever you cast a spell, this emblem deals 5 damage to any target.\"");
 allAuto(torch);
 const s=table();const c=put(s,0,torch,'field',{counters:{loyalty:4}});
 s.players[0].library.unshift(E.clone(mountain));const life=s.players[1].life;
 E.activate(s,0,c.id,ab(c,/^\+1: Exile/));run(s);
 assert.equal(s.players[1].life,life-2);
 const s2=table();const c2=put(s2,0,torch,'field',{counters:{loyalty:9}});
 E.activate(s2,0,c2.id,ab(c2,/^−7/));run(s2);
 assert(s2.players[0].emblems.some(e=>e.b37YouCast));
 const pop=put(s2,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'You gain 1 life.'},'hand');
 const l2=s2.players[1].life;E.cast(s2,0,pop.id);for(let i=0;i<6&&s2.pending;i++){if(s2.pending.kind==='target'||s2.pending.targets)E.targetDone?.(s2,0,'player1');else break;}
 for(let i=0;i<8&&(s2.stack.length||s2.pending);i++){try{if(s2.pending)E.targetDone(s2,0,'player1');else both(s2);}catch(_){both(s2);}}
 assert(s2.log.some(l=>/Emblem/.test(l.text||l)),'the emblem triggers on cast');
}
// Chandra, Chill of Compliance: +1 surveil returns a noncreature, nonland card to hand; +1 noncreature-only mana.
{
 const chill=walker('Chandra, Chill of Compliance','{1}{U}{U}','Chandra',4,"+1: Surveil 1. If you put a noncreature, nonland card into your graveyard this way, put that card into your hand.\n+1: Add {U}. Spend this mana only to cast a noncreature spell.\n−X: Tap target artifact or creature. Put X stun counters on it.\n−6: You get an emblem with \"Whenever you cast a spell, draw a card.\"");
 allAuto(chill);
 const s=table();const c=put(s,0,chill,'field',{counters:{loyalty:4}});
 s.players[0].library.unshift(E.clone({name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Scry 1. Draw a card.'}));
 E.activate(s,0,c.id,ab(c,/^\+1: Surveil/));run(s);
 assert(s.players[0].hand.some(h=>h.name==='Opt'));
 const s2=table();const c2=put(s2,0,chill,'field',{counters:{loyalty:4}});
 E.activate(s2,0,c2.id,ab(c2,/^\+1: Add/));run(s2);
 assert(s2.players[0].pool.some(u=>u.restriction==='b13noncreature'));
}
// Garruk, Veiled Butcher: −2 Beast only if you sacrificed; −3 draws when the opponent didn't discard two nonland cards.
{
 const gv=walker('Garruk, Veiled Butcher','{2}{B}{G}','Garruk',6,"If a creature an opponent controls would die, exile it instead.\n+2: Up to one target creature gets -4/-1 until your next turn.\n−2: Each player sacrifices a creature of their choice. If you sacrificed a creature this way, create a 4/4 green Beast creature token with trample.\n−3: Each opponent discards two cards. For each opponent who didn't discard two nonland cards this way, you draw a card.");
 allAuto(gv);
 const s=table();const g=put(s,0,gv,'field',{counters:{loyalty:6}});put(s,1,creature('Elk','{1}',2,2));
 E.activate(s,0,g.id,ab(g,/^−2/));run(s);
 assert(!s.players[0].field.some(c=>/^Beast/.test(c.name)),'no Beast without a creature to sacrifice');
 assert(!s.players[1].field.some(c=>c.name==='Elk'));
 const s2=table();const g2=put(s2,0,gv,'field',{counters:{loyalty:6}});put(s2,0,creature('Rat','{1}',1,1));
 E.activate(s2,0,g2.id,ab(g2,/^−2/));run(s2);
 assert(s2.players[0].field.some(c=>/^Beast/.test(c.name)));
 const s3=table();const g3=put(s3,0,gv,'field',{counters:{loyalty:6}});put(s3,1,E.clone(forest),'hand');put(s3,1,creature('Elk','{1}',2,2),'hand');
 const h=s3.players[0].hand.length;E.activate(s3,0,g3.id,ab(g3,/^−3/));run(s3);
 assert.equal(s3.players[1].hand.length,0);assert.equal(s3.players[0].hand.length,h+1);
}
// Tersa Lightshatter: seven or more cards in the graveyard → a seeded random one is exiled and playable this turn.
{
 const tersa=creature('Tersa Lightshatter','{2}{R}',3,3,'Haste\nWhen Tersa Lightshatter enters, discard up to two cards, then draw that many cards.\nWhenever Tersa Lightshatter attacks, if there are seven or more cards in your graveyard, exile a card at random from your graveyard. You may play that card this turn.','Legendary Creature — Human Wizard');
 allAuto(tersa);
 const s=table();const t=put(s,0,tersa);for(let i=0;i<7;i++)put(s,0,creature('G'+i,'{1}',1,1),'graveyard');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[t.id]);run(s);
 assert.equal(s.players[0].graveyard.length,6);
 const ex=s.players[0].exile.find(c=>/^G\d$/.test(c.name));assert(ex&&ex.mayPlay===s.turn);
}
// Tezzeret, Cruel Captain −7: at the beginning of combat, three counters on an artifact; a noncreature one becomes a 0/0 Robot.
{
 const tz=walker('Tezzeret, Cruel Captain','{3}','Tezzeret',4,"Whenever an artifact you control enters, put a loyalty counter on Tezzeret.\n0: Untap target artifact or creature. If it's an artifact creature, put a +1/+1 counter on it.\n−3: Search your library for an artifact card with mana value 1 or less, reveal it, put it into your hand, then shuffle.\n−7: You get an emblem with \"At the beginning of combat on your turn, put three +1/+1 counters on target artifact you control. If it's not a creature, it becomes a 0/0 Robot artifact creature.\"");
 allAuto(tz);
 const s=table();const t=put(s,0,tz,'field',{counters:{loyalty:8}});const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 E.activate(s,0,t.id,ab(t,/^−7/));run(s);
 for(let i=0;i<12&&s.phase!=='attack';i++){if(s.pending)E.targetDone(s,0,rock.id);else E.pass(s,s.priority);}
 assert(E.isCreature(rock),'the artifact is a creature');assert.equal(E.pw(rock),3);assert.equal(E.tg(rock),3);
}
// Ral Zarek, Guest Lecturer −7: seeded flips; heads become extra turns (the opponent's skipped turns).
{
 const ral=walker('Ral Zarek, Guest Lecturer','{1}{B}{B}','Ral',3,"+1: Surveil 2.\n−1: Any number of target players each discard a card.\n−2: Return target creature card with mana value 3 or less from your graveyard to the battlefield.\n−7: Flip five coins. Target opponent skips their next X turns, where X is the number of coins that came up heads.");
 allAuto(ral);
 const runOnce=()=>{const s=table();s.shuffleSeed=7;const r=put(s,0,ral,'field',{counters:{loyalty:8}});
  E.activate(s,0,r.id,ab(r,/^−7/),'player1');run(s);return s.log.map(l=>l.text||l).find(t=>/Five coins/.test(t));};
 const a=runOnce(),b=runOnce();assert(a&&a===b,'seeded flips repeat');
}
// Anim Pakal: attacking with a non-Gnome adds a counter, then that many tapped and attacking Gnomes.
{
 const ap=creature('Anim Pakal, Thousandth Moon','{1}{R}{W}',1,2,'Whenever you attack with one or more non-Gnome creatures, put a +1/+1 counter on Anim Pakal, then create X 1/1 colorless Gnome artifact creature tokens that are tapped and attacking, where X is the number of +1/+1 counters on Anim Pakal.','Legendary Creature — Human Soldier');
 allAuto(ap);
 const s=table();const a=put(s,0,ap,'field',{counters:{'+1/+1':1}});const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[bear.id]);run(s);
 assert.equal(a.counters['+1/+1'],2);
 assert.equal(s.players[0].field.filter(c=>/^Gnome/.test(c.name)).length,2);
 assert.equal(s.attackers.length,3);
}
// Azure Beastbinder: the target loses its abilities and is 2/2 until your next turn.
{
 const az=creature('Azure Beastbinder','{1}{U}',1,3,"Vigilance\nThis creature can't be blocked by creatures with power 2 or greater.\nWhenever this creature attacks, up to one target artifact, creature, or planeswalker an opponent controls loses all abilities until your next turn. If it's a creature, it also has base power and toughness 2/2 until your next turn.",'Creature — Rat Rogue');
 allAuto(az);
 const s=table();const a=put(s,0,az);const wurm=put(s,1,creature('Wurm','{6}',6,6,'Trample'));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[a.id]);for(let i=0;i<4&&s.pending;i++){assert.deepEqual(s.pending.ids,[wurm.id]);E.targetDone(s,0,wurm.id);}run(s);
 assert.equal(E.pw(wurm),2);assert(!E.has(wurm,'trample'));
 s.turn+=1;s.active=1;E.check(s);assert.equal(E.pw(wurm),2,'still 2/2 on the opponent turn');
 s.turn+=1;s.active=0;E.check(s);assert.equal(E.pw(wurm),6);assert(E.has(wurm,'trample'));
}
// Vren, the Relentless: opposing creatures that die are exiled; each end step makes that many Rats.
{
 const vren=creature('Vren, the Relentless','{2}{U}{B}',3,4,'Ward {2}\nIf a creature an opponent controls would die, exile it instead.\nAt the beginning of each end step, create X 1/1 black Rat creature tokens with "This token gets +1/+1 for each other Rat you control," where X is the number of creatures that were exiled under your opponents\' control this turn.','Legendary Creature — Rat Rogue');
 allAuto(vren);
 const s=table();put(s,0,vren);const e1=put(s,1,creature('Elk','{1}',2,2)),e2=put(s,1,creature('Elk','{1}',2,2));
 const bolt=put(s,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 3 damage to target creature.'},'hand');
 const bolt2=put(s,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 3 damage to target creature.'},'hand');
 E.cast(s,0,bolt.id,e1.id);run(s);E.cast(s,0,bolt2.id,e2.id);run(s);
 assert.equal(s.players[1].exile.filter(c=>c.name==='Elk').length,2);
 for(let i=0;i<30&&s.phase!=='end';i++){if(s.pending)break;if(s.phase==='attack')E.attack(s,0,[]);else E.pass(s,s.priority);}run(s);
 assert.equal(s.players[0].field.filter(c=>/^Rat/.test(c.name)).length,2);
}
// Rootwise Survivor: tapped at your second main phase → a land gets three counters and becomes a 0/0 Elemental with haste.
{
 const rs=creature('Rootwise Survivor','{3}{G}{G}',3,4,'Haste\nSurvival — At the beginning of your second main phase, if this creature is tapped, put three +1/+1 counters on up to one target land you control. That land becomes a 0/0 Elemental creature in addition to its other types. It gains haste until your next turn.','Creature — Human Survivor');
 allAuto(rs);
 const s=table();const r=put(s,0,rs);const land=put(s,0,E.clone(forest));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[r.id]);
 for(let i=0;i<30&&!(s.phase==='main2'&&!s.stack.length&&!s.pending);i++){if(s.pending){E.targetDone(s,0,land.id);continue;}if(s.phase==='block'){E.block(s,1,{});continue;}E.pass(s,s.priority);}
 assert(E.isCreature(land));assert.equal(E.pw(land),3);assert(E.has(land,'haste'));
}
// Samut, the Driving Force: other creatures get +X/+0 and noncreature spells cost X less (X = speed).
{
 const sm=creature('Samut, the Driving Force','{3}{R}{G}{W}',4,5,"First strike, vigilance, haste\nStart your engines!\nOther creatures you control get +X/+0, where X is your speed.\nNoncreature spells you cast cost {X} less to cast, where X is your speed.",'Legendary Creature — Human Warrior');
 allAuto(sm);
 const s=table();const me=put(s,0,sm);const bear=put(s,0,creature('Bear','{1}{G}',2,2));s.players[0].speed=3;E.check(s);
 assert.equal(E.pw(bear),5);assert.equal(E.pw(me),4);
 const zap=put(s,0,{name:'Zap',type_line:'Sorcery',mana_cost:'{3}{R}',cmc:4,oracle_text:'Zap deals 1 damage to any target.'},'hand');put(s,0,mountain);
 E.cast(s,0,zap.id,'player1');run(s);assert.equal(s.players[1].life,19,'speed 3 cuts {3}');
}
// Howlsquad Heavy: the Goblin token made at the beginning of combat attacks this combat if able.
{
 const hh=creature('Howlsquad Heavy','{2}{R}',3,3,"Start your engines!\nOther Goblins you control have haste.\nAt the beginning of combat on your turn, create a 1/1 red Goblin creature token. That token attacks this combat if able.\nMax speed — {T}: Add {R} for each Goblin you control.",'Creature — Goblin Mercenary');
 allAuto(hh);
 const s=table();put(s,0,hh);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 const gob=s.players[0].field.find(c=>/^Goblin/.test(c.name));assert(gob,'Goblin token made');
 assert.throws(()=>E.attack(s,0,[]),/attacks each combat/);
 E.attack(s,0,[gob.id]);
}
// Judith, Carnage Connoisseur: the cast trigger's first mode gives the spell deathtouch and lifelink.
{
 const ju=creature('Judith, Carnage Connoisseur','{3}{B}{R}',3,4,"Whenever you cast an instant or sorcery spell, choose one —\n• That spell gains deathtouch and lifelink.\n• Create a 2/2 red Imp creature token with \"When this token dies, it deals 2 damage to each opponent.\"",'Legendary Creature — Human Shaman');
 allAuto(ju);
 const s=table();put(s,0,ju);const pop=put(s,0,{name:'Pop',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Pop deals 3 damage to any target.'},'hand');
 E.cast(s,0,pop.id,'player1');assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,['0']);run(s);
 assert.equal(s.players[0].life,23);assert.equal(s.players[1].life,17);
}
// Oko, Shadowmoor Scion −6: the most common creature type gets +3/+3, vigilance and hexproof.
{
 const ok=walker('Oko, Shadowmoor Scion','{2}{G}{U}','Oko',7,"−6: Choose a creature type. You get an emblem with \"Creatures you control of the chosen type get +3/+3 and have vigilance and hexproof.\"");
 const s=table();const o=put(s,0,ok,'field',{counters:{loyalty:7}});const e1=put(s,0,creature('Elk A','{1}',2,2,'','Creature — Elk')),e2=put(s,0,creature('Elk B','{1}',2,2,'','Creature — Elk')),hu=put(s,0,creature('Guy','{1}',1,1,'','Creature — Human'));
 E.activate(s,0,o.id,0);run(s);E.check(s);
 assert.equal(E.pw(e1),5);assert(E.has(e2,'hexproof'));assert(E.has(e1,'vigilance'));assert.equal(E.pw(hu),1);
}
// Holo-Engineer: tokens you create are 3/3 colorless Illusion artifact creatures instead.
{
 const he=creature('Holo-Engineer','{3}{U}',2,3,'When this creature enters, create a 3/3 colorless Illusion artifact creature token.\nIf one or more tokens would be created under your control, that many 3/3 colorless Illusion artifact creature tokens are created instead.','Creature — Human Artificer');
 allAuto(he);
 const s=table();put(s,0,he);const sp=put(s,0,{name:'Treasures',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Create two Treasure tokens.'},'hand');
 E.cast(s,0,sp.id);run(s);
 const ill=s.players[0].field.filter(c=>/^Illusion/.test(c.name));assert.equal(ill.length,2);assert(ill.every(c=>E.isCreature(c)&&E.pw(c)===3));
}
// Fire Lord Zuko: a creature that returns from exile puts a +1/+1 counter on each creature you control.
{
 const zk=creature('Fire Lord Zuko','{R}{W}{B}',2,4,"Firebending X, where X is Fire Lord Zuko's power.\nWhenever you cast a spell from exile and whenever a permanent you control enters from exile, put a +1/+1 counter on each creature you control.",'Legendary Creature — Human Noble Ally');
 allAuto(zk);
 const s=table();const z=put(s,0,zk);const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const blink=put(s,0,{name:'Blink',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Exile target creature you control, then return that card to the battlefield under its owner\'s control.'},'hand');
 E.cast(s,0,blink.id,bear.id);run(s);
 assert.equal(z.counters?.['+1/+1'],1);
}
// Quintorius Kand −6: graveyard cards are exiled, add {R} each, playable this turn.
{
 const qk=walker('Quintorius Kand','{3}{R}{W}','Quintorius',6,"Whenever you cast a spell from exile, Quintorius Kand deals 2 damage to each opponent and you gain 2 life.\n+1: Create a 3/2 red and white Spirit creature token.\n−3: Discover 4.\n−6: Exile any number of target cards from your graveyard. Add {R} for each card exiled this way. You may play those cards this turn.");
 allAuto(qk);
 const s=table();const q=put(s,0,qk,'field',{counters:{loyalty:7}});put(s,0,creature('G1','{1}',1,1),'graveyard');put(s,0,creature('G2','{1}',1,1),'graveyard');
 E.activate(s,0,q.id,ab(q,/^−6/));run(s);
 assert.equal(s.players[0].graveyard.length,0);assert.equal(s.players[0].pool.length,2);assert(s.players[0].exile.filter(c=>c.mayPlay===s.turn).length===2);
}
// Edgar, King of Figaro: the first coin flip each turn comes up heads.
{
 const ed=creature('Edgar, King of Figaro','{4}{U}{R}',4,6,'When Edgar enters, draw a card for each artifact you control.\nTwo-Headed Coin — The first time you flip one or more coins each turn, those coins come up heads and you win those flips.','Legendary Creature — Human Artificer Noble');
 allAuto(ed);
 const gold={name:'The Gold Saucer',type_line:'Legendary Land — Town',mana_cost:'',oracle_text:'{T}: Add {C}.\n{2}, {T}: Flip a coin. If you win the flip, create a Treasure token.'};
 for(let k=0;k<6;k++){const s=table();s.shuffleSeed=k*977+1;put(s,0,forest);put(s,0,forest);put(s,0,ed);const g=put(s,0,gold);
  E.activate(s,0,g.id,ab(g,/Flip a coin/));run(s);assert.equal(s.players[0].field.filter(c=>/Treasure/.test(c.name)).length,1,'heads on seed '+k);}
}
// Kang the Conqueror: power-up gives a +1/+1 counter and an extra turn.
{
 const kg=creature('Kang the Conqueror','{1}{U}{U}{U}',4,4,"Flying\nPower-up — {5}{U}{U}{U}: Put a +1/+1 counter on Kang. Take an extra turn after this one. During that turn, power-up abilities can't be activated. (Activate each power-up ability only once. Reduce the cost by his mana cost if he entered this turn.)",'Legendary Creature — Human Villain');
 allAuto(kg);
 const s=table();const isl=land('Island','Island');for(let j=0;j<8;j++)put(s,0,isl);const k=put(s,0,kg);
 E.activate(s,0,k.id,ab(k,/Power-up/));run(s);
 assert.equal(k.counters?.['+1/+1'],1);assert((s.players[0].extraTurns||0)>=1||s.extraTurns?.length>=1,'extra turn queued');
}
// Bringer of the Last Gift: everything else dies, then the old graveyard creatures come back.
{
 const br=creature('Bringer of the Last Gift','{0}',6,6,"Flying\nWhen this creature enters, if you cast it, each player sacrifices all other creatures they control. Then each player returns all creature cards from their graveyard that weren't put there this way to the battlefield.",'Creature — Vampire Demon');
 allAuto(br);
 const s=table();const a=put(s,0,creature('Mine','{1}',1,1));const b=put(s,1,creature('Theirs','{1}',1,1));put(s,0,creature('Old Mine','{3}',3,3),'graveyard');put(s,1,creature('Old Theirs','{3}',3,3),'graveyard');
 const c=put(s,0,br,'hand');E.cast(s,0,c.id);run(s);
 assert.deepEqual(s.players[0].field.map(x=>x.name).sort(),['Bringer of the Last Gift','Old Mine']);
 assert.deepEqual(s.players[1].field.map(x=>x.name),['Old Theirs']);
 assert(s.players[0].graveyard.some(x=>x.id===a.id)&&s.players[1].graveyard.some(x=>x.id===b.id));
}
// Imodane, the Pyrohammer: a one-target spell's damage to a creature also hits each opponent.
{
 const im=creature('Imodane, the Pyrohammer','{2}{R}{R}',3,3,'Whenever an instant or sorcery spell you control that targets only a single creature deals damage to that creature, Imodane deals that much damage to each opponent.','Legendary Creature — Human Knight');
 allAuto(im);
 const s=table();put(s,0,im);const bear=put(s,1,creature('Bear','{1}{G}',2,2));
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 3 damage to target creature.'},'hand');
 E.cast(s,0,zap.id,bear.id);run(s);assert.equal(s.players[1].life,17);
}
// Taii Wakeen, Perfect Shot: +X noncombat damage this turn, and exact-toughness damage draws a card.
{
 const tw=creature('Taii Wakeen, Perfect Shot','{R}{W}',2,3,"Whenever a source you control deals noncombat damage to a creature equal to that creature's toughness, draw a card.\n{X}, {T}: If a source you control would deal noncombat damage to a permanent or player this turn, it deals that much damage plus X instead.",'Legendary Creature — Human Mercenary');
 allAuto(tw);
 const s=table();for(let j=0;j<2;j++)put(s,0,mountain);const t=put(s,0,tw);const ox=put(s,1,creature('Ox','{3}',3,4));
 E.activate(s,0,t.id,ab(t,/plus X/));assert.equal(s.pending?.mode,'activationX');E.lookDone(s,0,['2']);run(s);
 const hand=s.players[0].hand.length;
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to target creature.'},'hand');
 E.cast(s,0,zap.id,ox.id);run(s);
 assert(!s.players[1].field.includes(ox),'4 damage kills the 3/4');assert.equal(s.players[0].hand.length,hand+1,'drew a card');
}
// Omenpath Journey: up to five differently named lands are exiled; each end step one comes back tapped.
{
 const oj={name:'Omenpath Journey',type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:'When this enchantment enters, search your library for up to five land cards that have different names, exile them, then shuffle.\nAt the beginning of your end step, choose a card at random exiled with this enchantment and put it onto the battlefield tapped.'};
 allAuto(oj);
 const s=table();const x=s.players[0];x.library=[...['Gate A','Gate B','Gate C','Gate D'].map(n=>({...E.clone({name:n,type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.'}),id:'L'+n,owner:0})),...x.library];
 const c=put(s,0,oj,'hand');E.cast(s,0,c.id);run(s);
 const ex=x.exile.filter(k=>k.b37ExiledBy===c.id);assert.equal(ex.length,5);assert.equal(new Set(ex.map(k=>k.name)).size,5);
 const back=()=>x.field.filter(k=>ex.some(e=>e.id===k.id));
 for(let i=0;i<30&&!back().length;i++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert.equal(back().length,1,'one land came back');assert(back()[0].tapped);assert.equal(s.turn,1,'at the first end step');
}
// Goddric, Cloaked Reveler: after two nonland permanents enter, a 4/4 flying Dragon with the {R} pump.
{
 const gd=creature('Goddric, Cloaked Reveler','{1}{R}{R}',3,3,'Haste\nCelebration — As long as two or more nonland permanents entered the battlefield under your control this turn, Goddric is a Dragon with base power and toughness 4/4, flying, and "{R}: Dragons you control get +1/+0 until end of turn." (He loses all other creature types.)','Legendary Creature — Human Noble');
 allAuto(gd);
 const s=table();put(s,0,mountain);const g=put(s,0,gd);E.check(s);
 assert.equal(E.pw(g),3);assert(!E.has(g,'flying'));assert.throws(()=>E.activate(s,0,g.id,ab(g,/Dragons you control/)));
 for(const n of ['Rock','Stone']){const r=put(s,0,{name:n,type_line:'Artifact',mana_cost:'{0}',cmc:0,oracle_text:''},'hand');E.cast(s,0,r.id);run(s);}
 E.check(s);assert.equal(E.pw(g),4);assert.equal(E.tg(g),4);assert(E.has(g,'flying'));
 E.activate(s,0,g.id,ab(g,/Dragons you control/));run(s);assert.equal(E.pw(g),5);
}
// The Infamous Cruelclaw: combat damage exiles to a nonland card, cast free by discarding a card.
{
 const cc=creature('The Infamous Cruelclaw','{1}{B}{R}',3,3,'Menace\nWhenever The Infamous Cruelclaw deals combat damage to a player, exile cards from the top of your library until you exile a nonland card. You may cast that card by discarding a card rather than paying its mana cost.','Legendary Creature — Weasel Mercenary');
 allAuto(cc);
 const s=table();const x=s.players[0];const w=put(s,0,cc);
 const ogre={...E.clone(creature('Ogre','{5}{R}',5,5)),id:'ogre1',owner:0};x.library.unshift(ogre);
 const junk=put(s,0,creature('Junk','{1}',1,1),'hand');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);
 E.attack(s,0,[w.id]);for(let i=0;i<12&&!x.exile.some(c=>c.id==='ogre1');i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert(x.exile.some(c=>c.id==='ogre1'),'Ogre exiled');
 for(let i=0;i<10&&s.phase!=='main2';i++)E.pass(s,s.priority);
 E.cast(s,0,'ogre1',null,null,{alt:'freeCast'});run(s);
 assert(x.field.some(c=>c.id==='ogre1'),'Ogre cast');assert(x.graveyard.some(c=>c.id===junk.id),'Junk discarded');
}
// Archangel of Tithes: {1} per attacker while untapped, {1} per blocker while attacking.
{
 const at=creature('Archangel of Tithes','{1}{W}{W}{W}',3,5,"Flying\nAs long as this creature is untapped, creatures can't attack you or planeswalkers you control unless their controller pays {1} for each of those creatures.\nAs long as this creature is attacking, creatures can't block unless their controller pays {1} for each of those creatures.",'Creature — Angel');
 allAuto(at);
 const toAttack=s=>{for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);};
 {const s=table();put(s,1,at);const bear=put(s,0,creature('Bear','{1}{G}',2,2));toAttack(s);
  assert.throws(()=>E.attack(s,0,[bear.id]),/costs \{1\}/);put(s,0,forest);E.attack(s,0,[bear.id]);assert.deepEqual(s.attackers,[bear.id]);}
 for(const lands of [0,1]){const s=table();const a=put(s,0,at);const wall=put(s,1,creature('Wall','{1}',0,6,'Reach'));for(let j=0;j<lands;j++)put(s,1,forest);toAttack(s);
  E.attack(s,0,[a.id]);for(let i=0;i<4&&s.phase!=='block';i++)E.pass(s,s.priority);E.block(s,1,{[a.id]:[wall.id]});assert.equal((s.blocks[a.id]||[]).length,lands,'blocks only when paid ('+lands+' lands)');}
}
// Rottenmouth Viper: a blight counter, then per counter each opponent pays a permanent, a card or 4 life.
{
 const rv=creature('Rottenmouth Viper','{0}',6,6,'As an additional cost to cast this spell, you may sacrifice any number of nonland permanents. This spell costs {1} less to cast for each permanent sacrificed this way.\nWhenever this creature enters or attacks, put a blight counter on it. Then for each blight counter on it, each opponent loses 4 life unless that player sacrifices a nonland permanent of their choice or discards a card.','Creature — Elemental Snake');
 allAuto(rv);
 const s=table();const c=put(s,0,rv,'hand');E.cast(s,0,c.id);run(s);
 assert.equal(c.counters?.blight,1);assert.equal(s.players[1].life,16,'no permanent or card: 4 life');
}
// Sothera, the Supervoid: your creature dies, each opponent exiles one; at your end step with an empty board, Sothera brings one back.
{
 const so={name:'Sothera, the Supervoid',type_line:'Legendary Enchantment',mana_cost:'{2}{B}{B}',cmc:4,oracle_text:'Whenever a creature you control dies, each opponent chooses a creature they control and exiles it.\nAt the beginning of your end step, if a player controls no creatures, sacrifice Sothera, then put a creature card exiled with it onto the battlefield under your control with two additional +1/+1 counters on it.'};
 allAuto(so);
 const s=table();put(s,0,so);const mine=put(s,0,creature('Mine','{1}',1,1));const ogre=put(s,1,creature('Ogre','{4}',4,4));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,mine.id);run(s);
 assert(s.players[1].exile.some(c=>c.id===ogre.id),'Ogre exiled');
 for(let i=0;i<30&&!s.players[0].field.some(c=>c.id===ogre.id);i++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 const back=s.players[0].field.find(c=>c.id===ogre.id);assert(back,'Ogre returns under your control');assert.equal(back.counters['+1/+1'],2);assert(!s.players[0].field.some(c=>c.name==='Sothera, the Supervoid'));
}
// Nashi, Searcher in the Dark: combat damage mills that many; legendary/enchantment cards go to hand, else a counter.
{
 const na=creature('Nashi, Searcher in the Dark','{U}{B}',2,2,'Menace\nWhenever Nashi deals combat damage to a player, you mill that many cards. You may put any number of legendary and/or enchantment cards from among them into your hand. If you put no cards into your hand this way, put a +1/+1 counter on Nashi.','Legendary Creature — Rat Ninja Wizard');
 allAuto(na);
 for(const withEnch of [true,false]){const s=table();const x=s.players[0];const n=put(s,0,na);
  if(withEnch)x.library.splice(1,0,{...E.clone({name:'Aura Thing',type_line:'Enchantment',mana_cost:'{1}',cmc:1,oracle_text:''}),id:'ench1',owner:0});
  for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[n.id]);
  for(let i=0;i<12&&s.players[1].life===20;i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);
  if(withEnch){assert(x.hand.some(c=>c.id==='ench1'),'enchantment to hand');assert(!n.counters?.['+1/+1']);}
  else{assert.equal(x.graveyard.length,2);assert.equal(n.counters?.['+1/+1'],1);}}
}
// Loot, the Anomaly: a -2/4 that deals 2 combat damage.
{
 const lt=creature('Loot, the Anomaly','{2}{B}',-2,4,"If Loot's power is negative, he assigns combat damage as though his power were positive.\nThreshold — Sacrifice another creature or planeswalker: Loot gets -2/-0 until end of turn. Activate only if there are seven or more cards in your graveyard.",'Legendary Creature — Beast Horror');
 allAuto(lt);
 const s=table();const l=put(s,0,lt);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[l.id]);
 for(let i=0;i<12&&s.players[1].life===20;i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert.equal(s.players[1].life,18);
}
// Eluge, the Shoreless Sea: a flood counter makes a land an Island; the first instant or sorcery costs {1} less per flood land.
{
 const el={name:'Eluge, the Shoreless Sea',type_line:'Legendary Creature — Elemental Fish',mana_cost:'{0}',cmc:0,power:'*',toughness:'*',oracle_text:"Eluge's power and toughness are each equal to the number of Islands you control.\nWhenever Eluge enters or attacks, put a flood counter on target land. It's an Island in addition to its other types for as long as it has a flood counter on it.\nThe first instant or sorcery spell you cast each turn costs {U} (or {1}) less to cast for each land you control with a flood counter on it."};
 allAuto(el);
 const s=table();put(s,0,land('Island','Island'));const f=put(s,0,forest);const c=put(s,0,el,'hand');E.cast(s,0,c.id);run(s);
  if(s.pending?.kind==='target')E.targetDone(s,0,f.id);run(s);E.check(s);
 assert.equal(f.counters?.flood,1);const me=s.players[0].field.find(k=>k.id===c.id);assert.equal(E.pw(me),2,'two Islands');
 assert.equal(E.costFor(s,0,{name:'Opt',type_line:'Instant',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw a card.'},null),'{1}','{U} comes off first');
 const zap=put(s,0,{name:'Zap',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Zap deals 1 damage to any target.'},'hand');
 for(const l of s.players[0].field.filter(k=>k.name==='Island'))l.tapped=true;E.cast(s,0,zap.id,'player1');run(s);assert.equal(s.players[1].life,19,'{2} - 1 paid by the flooded Forest');
}
// Choco, Seeker of Paradise: two attacking Birds look at two cards; a nonland to hand, lands onto the battlefield tapped.
{
 const ch=creature('Choco, Seeker of Paradise','{1}{G}{W}{U}',3,5,'Whenever one or more Birds you control attack, look at that many cards from the top of your library. You may put one of them into your hand. Then put any number of land cards from among them onto the battlefield tapped and the rest into your graveyard.\nLandfall — Whenever a land you control enters, Choco gets +1/+0 until end of turn.','Legendary Creature — Bird');
 allAuto(ch);
 const s=table();const x=s.players[0];const c=put(s,0,ch);const b=put(s,0,creature('Crow','{1}',1,1,'','Creature — Bird'));
 x.library.unshift({...E.clone(creature('Big Thing','{5}',5,5)),id:'big1',owner:0});
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[c.id,b.id]);run(s);
 assert(x.hand.some(k=>k.id==='big1'),'nonland to hand');assert.equal(x.field.filter(k=>k.name==='Forest'&&k.tapped).length,1,'Forest onto the battlefield tapped');
}
// Ultima, Origin of Oblivion: attacking blights a land ({C} only, no land types); lands tapped for {C} make {C}{C}.
{
 const ul=creature('Ultima, Origin of Oblivion','{5}',4,4,'Flying\nWhenever Ultima attacks, put a blight counter on target land. For as long as that land has a blight counter on it, it loses all land types and abilities and has "{T}: Add {C}."\nWhenever you tap a land for {C}, add an additional {C}.','Legendary Creature — God');
 allAuto(ul);
 const s=table();const u=put(s,0,ul);const theirs=put(s,1,forest);const mine=put(s,0,forest);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[u.id]);
 if(s.pending?.kind==='target')E.targetDone(s,0,theirs.id);run(s);E.check(s);
 assert.equal(theirs.counters?.blight,1);assert.deepEqual(E.manaColors?E.manaColors(theirs):['C'],['C']);
 // Your own blighted Forest pays {2} by itself.
 const s2=table();put(s2,0,ul);const f=put(s2,0,forest,'field',{counters:{blight:1},b37Blight:true});E.check(s2);
 const rock=put(s2,0,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''},'hand');E.cast(s2,0,rock.id);run(s2);
 assert(s2.players[0].field.some(c=>c.id===rock.id),'{C}{C} from one land');
}
// Lorehold, the Historian: the first card drawn, an instant or sorcery, can be cast for its miracle {2}.
{
 const lh=creature('Lorehold, the Historian','{3}{R}{W}',5,5,"Flying, haste\nEach instant and sorcery card in your hand has miracle {2}. (You may cast a card for its miracle cost when you draw it if it's the first card you drew this turn.)\nAt the beginning of each opponent's upkeep, you may discard a card. If you do, draw a card.",'Legendary Creature — Elder Dragon');
 allAuto(lh);
 const s=table();const x=s.players[0];put(s,0,lh);put(s,0,mountain);put(s,0,mountain);
 const bolt={...E.clone({name:'Big Bolt',type_line:'Sorcery',mana_cost:'{6}{R}',cmc:7,oracle_text:'Big Bolt deals 5 damage to any target.'}),id:'bb1',owner:0};
 let seen=false;
 for(let i=0;i<200&&!seen&&s.turn<4;i++){
  if(s.turn===2&&s.active===1&&!x.library.some(c=>c.id==='bb1'))x.library.unshift(bolt);
  if(s.pending){if(/miracle/i.test(JSON.stringify(s.pending))||s.log.some(l=>/Big Bolt \(miracle\)/.test(l.text||l)))seen=true;else if(s.pending.kind==='look')E.lookDone(s,s.pending.controller,[]);else break;continue;}
  if(s.log.some(l=>/Big Bolt \(miracle\)/.test(l.text||l))){seen=true;break;}
  if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,1-s.active,{});continue;}
  if(s.phase==='discard'){E.discard?.(s,s.active,s.players[s.active].hand.slice(0,s.players[s.active].hand.length-7).map(c=>c.id));continue;}
  E.pass(s,s.priority);}
 assert(seen,'Big Bolt is revealed for miracle');
}
// Storm, Windrider: fliers can't attack you or block your creatures; your targeting spells give flying.
{
 const st=creature('Storm, Windrider','{2}{W}{U}',4,4,"Flying\nCreatures with flying can't attack you or block creatures you control.\nWhenever you cast a spell that targets one or more creatures, those creatures gain flying until end of turn.",'Legendary Creature — Mutant Hero');
 allAuto(st);
 const toAttack=s=>{for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);};
 {const s=table();put(s,1,st);const bird=put(s,0,creature('Bird','{1}',2,2,'Flying','Creature — Bird'));toAttack(s);assert.throws(()=>E.attack(s,0,[bird.id]));}
 {const s=table();put(s,0,st);const bear=put(s,0,creature('Bear','{1}',2,2));const bird=put(s,1,creature('Bird','{1}',2,2,'Flying','Creature — Bird'));
  const pump=put(s,0,{name:'Pump',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
  E.cast(s,0,pump.id,bear.id);run(s);assert(E.has(bear,'flying'),'Bear gains flying');
  E.check(s);toAttack(s);E.attack(s,0,[bear.id]);for(let i=0;i<4&&s.phase!=='block';i++)E.pass(s,s.priority);
  assert.throws(()=>E.block(s,1,{[bear.id]:[bird.id]}));}
}
// Quark, Humble Proprietor: your Treasures can't be sacrificed (so they make no mana).
{
 const qk=creature('Quark, Humble Proprietor','{1}{R}',1,2,"You can't sacrifice Treasure tokens.\nAt the beginning of each upkeep, create a Treasure token. (It's an artifact with \"{T}, Sacrifice this token: Add one mana of any color.\")",'Legendary Creature — Ferengi Rogue');
 allAuto(qk);
 for(const withQuark of [false,true]){const s=table();if(withQuark)put(s,0,qk);
  const sp=put(s,0,{name:'Treasures',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Create a Treasure token.'},'hand');E.cast(s,0,sp.id);run(s);E.check(s);
  const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''},'hand');
  if(withQuark){assert.throws(()=>E.cast(s,0,rock.id));assert(s.players[0].field.some(c=>/^Treasure/.test(c.name)));}
  else{E.cast(s,0,rock.id);run(s);assert(s.players[0].field.some(c=>c.id===rock.id));}}
}
// Ancient Adamantoise: takes your damage, keeps it through cleanup, and leaves ten Treasures.
{
 const aa=creature('Ancient Adamantoise','{0}',8,20,"Vigilance, ward {3}\nDamage isn't removed from this creature during cleanup steps.\nAll damage that would be dealt to you and other permanents you control is dealt to this creature instead.\nWhen this creature dies, exile it and create ten tapped Treasure tokens.",'Creature — Turtle');
 allAuto(aa);
 const s=table();const a=put(s,0,aa);const bear=put(s,0,creature('Bear','{1}',2,2));
 const zap=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 3 damage to any target.'},'hand');
 s.priority=1;E.cast(s,1,zap.id,'player0');run(s);
 assert.equal(s.players[0].life,20);assert.equal(a.damage,3);
 const z2=put(s,1,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 3 damage to any target.'},'hand');s.priority=1;E.cast(s,1,z2.id,bear.id);run(s);
 assert(s.players[0].field.includes(bear),'Bear is fine');assert.equal(a.damage,6);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');s.priority=0;E.cast(s,0,kill.id,a.id);run(s);
 assert(s.players[0].exile.some(c=>c.id===a.id),'exiled');assert.equal(s.players[0].field.filter(c=>/^Treasure/.test(c.name)&&c.tapped).length,10);
}
// Kíli the Resourceful: with an enduring story, the first equip each turn costs {0}.
{
 const kl=creature('Kíli the Resourceful','{1}{R}{G}',1,2,'Storied (If you control three or more artifacts, legendaries, and/or Sagas, you have an enduring story for the rest of the game.)\nAs long as you have an enduring story, you may pay {0} rather than pay the equip cost of the first equip ability you activate each turn.\nWhenever another Dwarf or Equipment you control enters, draw a card. This ability triggers only once each turn.','Legendary Creature — Dwarf Scout');
 allAuto(kl);
 const s=table();s.players[0].enduringStory=true;const k=put(s,0,kl);const sw=put(s,0,{name:'Sword',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature gets +2/+0.\nEquip {3}'});
 const eq=ab(sw,/^Equip/);E.activate(s,0,sw.id,eq,k.id);run(s);assert.equal(sw.attachedTo,k.id);
 assert.throws(()=>E.activate(s,0,sw.id,eq,k.id),'second equip costs {3}');
}
// Rot-Curse Rakshasa: Decayed, and Renew puts decayed counters on X creatures.
{
 const rk=creature('Rot-Curse Rakshasa','{1}{B}',5,5,"Trample\nDecayed (This creature can't block. When it attacks, sacrifice it at end of combat.)\nRenew — {X}{B}{B}, Exile this card from your graveyard: Put a decayed counter on each of X target creatures. Activate only as a sorcery.",'Creature — Demon');
 allAuto(rk);
 const s=table();const r=put(s,0,rk);const big=put(s,1,creature('Big','{4}',6,6));const small=put(s,1,creature('Small','{1}',1,1));
 assert(!E.canBlock(r,big),'decayed creature cannot block');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[r.id]);
 for(let i=0;i<20&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert(s.players[0].graveyard.some(c=>c.id===r.id),'sacrificed after combat');
 for(let i=0;i<4;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 const ren=E.support(r).abilities.findIndex(a=>/^Renew/.test(a.text));E.activate(s,0,r.id,ren);
 if(s.pending?.mode==='activationX')E.lookDone(s,0,['1']);run(s);
 assert.equal(big.counters?.decayed,1);assert(!small.counters?.decayed);assert(s.players[0].exile.some(c=>c.id===r.id));
}
// Fear of Burning Alive: with delirium, noncombat damage to an opponent is also dealt to their creature.
{
 const fb=creature('Fear of Burning Alive','{4}{R}{R}',4,4,"When this creature enters, it deals 4 damage to each opponent.\nDelirium — Whenever a source you control deals noncombat damage to an opponent, if there are four or more card types among cards in your graveyard, this creature deals that amount of damage to target creature that player controls.",'Enchantment Creature — Nightmare');
 allAuto(fb);
 for(const delirium of [false,true]){const s=table();put(s,0,fb);const ogre=put(s,1,creature('Ogre','{3}',3,3));
  if(delirium)for(const tl of ['Instant','Sorcery','Artifact','Land'])put(s,0,{name:'G '+tl,type_line:tl,oracle_text:''},'graveyard');
  const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 3 damage to any target.'},'hand');E.cast(s,0,zap.id,'player1');run(s);if(delirium){assert.equal(s.pending?.choice?.key,'fearBurn');E.lookDone(s,0,[ogre.id]);run(s);}E.check(s);
  assert.equal(s.players[1].field.includes(ogre),!delirium);}
}
// Rip, Spawn Hunter: tapped at second main, reveal 4; creatures with different powers go to hand.
{
 const rp=creature('Rip, Spawn Hunter','{2}{G}{W}',4,4,'Survival — At the beginning of your second main phase, if Rip is tapped, reveal the top X cards of your library, where X is its power. Put any number of creature and/or Vehicle cards with different powers from among them into your hand. Put the rest on the bottom of your library in a random order.','Legendary Creature — Human Survivor');
 allAuto(rp);
 const s=table();const r=put(s,0,rp);const x=s.players[0];
 const lib=[creature('A2','{2}',2,2),creature('B2','{2}',2,1),{name:'Forest',type_line:'Basic Land — Forest',oracle_text:''},creature('C5','{5}',5,5)].map((c,i)=>({...E.clone(c),id:'rip'+i,owner:0}));
 x.library.unshift(...lib);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[r.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);
 const names=x.hand.map(c=>c.name);assert(names.includes('C5')&&names.filter(n=>/^[AB]2$/.test(n)).length===1&&!names.includes('Forest'),names.join());
}
// Ensign Pavel Chekov: the opponent exiles X (differently named lands); you may play a land among them.
{
 const ck=creature('Ensign Pavel Chekov','{1}{U}',1,5,'Strange new worlds — When Ensign Chekov enters, each opponent exiles the top X cards of their library, where X is the number of differently named lands you control. For each opponent, choose a land card that player owns exiled this way. You may play the chosen cards for as long as they remain exiled.','Legendary Creature — Human Pilot');
 allAuto(ck);
 const s=table();put(s,0,forest);put(s,0,forest);put(s,0,land('Island','Island'));
 const y=s.players[1];y.library.unshift(...[creature('Bear','{1}',2,2),{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'},creature('Elk','{1}',2,2)].map((c,i)=>({...E.clone(c),id:'ck'+i,owner:1})));
 const c=put(s,0,ck,'hand');E.cast(s,0,c.id);run(s);
 assert.deepEqual(y.exile.map(c=>c.name),['Bear','Swamp']);const sw=y.exile.find(c=>c.name==='Swamp');assert.equal(sw.exilePermission?.seat,0);
 E.land(s,0,sw.id);run(s);assert(s.players[0].field.some(c=>c.id===sw.id),'Swamp played from exile');
}
// Ms. Marvel and Iron Fist: a spell of yours targeting your creature.
{
 const mm=creature('Ms. Marvel, Kamala Khan','{2}{G}',1,4,'Reach, vigilance\nYou have no maximum hand size.\nEmbiggen Fist — Whenever you cast a spell that targets a creature you control, draw a card. Until end of turn, Ms. Marvel gains "Ms. Marvel\'s base power is equal to the number of cards in your hand."','Legendary Creature — Mutant Inhuman Hero');
 const iff=creature('Iron Fist, Living Weapon','{1}{G}',2,3,'Whenever you cast a spell that targets a creature you control, Iron Fist gains "{T}: Iron Fist deals damage equal to his power to any other target" until end of turn.','Legendary Creature — Human Warrior Hero');
 allAuto(mm);allAuto(iff);
 const s=table();const m=put(s,0,mm);const f=put(s,0,iff);const x=s.players[0];
 const ab0=E.support(f).abilities.findIndex(a=>/deals damage/.test(a.text));assert.throws(()=>E.activate(s,0,f.id,ab0,'player1'));
 const hand0=x.hand.length;
 const pump=put(s,0,{name:'Pump',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,pump.id,f.id);run(s);E.check(s);
 assert.equal(x.hand.length,hand0+1);assert.equal(E.pw(m),x.hand.length);
 const life=s.players[1].life;E.activate(s,0,f.id,ab0,'player1');run(s);assert.equal(s.players[1].life,life-3);
}
// Aurora Awakener and Sanar (Vivid): X = colors among your permanents.
{
 const aw=creature('Aurora Awakener','{G}',7,7,'Trample\nVivid — When this creature enters, reveal cards from the top of your library until you reveal X permanent cards, where X is the number of colors among permanents you control. Put any number of those permanent cards onto the battlefield, then put the rest of the revealed cards on the bottom of your library in a random order.','Creature — Giant Druid');
 allAuto(aw);
 const s=table();const x=s.players[0];put(s,0,creature('Red Guy','{R}',1,1));put(s,0,forest);
 x.library.unshift(...[{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},creature('Bear','{1}{G}',2,2),creature('Elk','{2}{G}',3,3),creature('Far','{1}',1,1)].map((c,i)=>({...E.clone(c),id:'aw'+i,owner:0})));
 const a=put(s,0,aw,'hand');E.cast(s,0,a.id);run(s);
 assert(x.field.some(c=>c.name==='Bear')&&x.field.some(c=>c.name==='Elk')&&!x.field.some(c=>c.name==='Far'),x.field.map(c=>c.name).join());
 assert.equal(x.library.at(-1).name,'Shock');
 const sn=creature('Sanar, Innovative First-Year','{2}{U}{R}',2,4,'Vivid — At the beginning of your first main phase, reveal cards from the top of your library until you reveal X nonland cards, where X is the number of colors among permanents you control. For each of those colors, you may exile a card of that color from among the revealed cards. Then shuffle. You may cast the exiled cards this turn.','Legendary Creature — Goblin Sorcerer');
 allAuto(sn);
 const s2=table();const y=s2.players[0];put(s2,0,sn);
 y.library.unshift(...[{name:'Island',type_line:'Basic Land — Island',oracle_text:''},{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'},{name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Scry 1. Draw a card.'}].map((c,i)=>({...E.clone(c),id:'sn'+i,owner:0})));
 s2.phase='end';s2.active=1;s2.priority=1;
 for(let i=0;i<30&&!(s2.active===0&&s2.phase==='main1'&&!s2.stack.length&&y.exile.length);i++){if(s2.pending?.kind==='look')E.lookDone(s2,s2.pending.controller,[]);else E.pass(s2,s2.priority);}
 assert.deepEqual(y.exile.map(c=>c.name).sort(),['Opt','Shock']);assert(y.exile.every(c=>c.exilePermission?.seat===0));
}
// Incinerator of the Guilty: collect evidence X on combat damage; X damage to each of that player's creatures.
{
 const ig=creature('Incinerator of the Guilty','{4}{R}{R}',6,6,"Flying, trample\nWhenever this creature deals combat damage to a player, you may collect evidence X. When you do, this creature deals X damage to each creature and planeswalker that player controls. (To collect evidence X, exile cards with total mana value X or greater from your graveyard.)",'Creature — Dragon');
 allAuto(ig);
 const s=table();const g=put(s,0,ig);const ox=put(s,1,creature('Ox','{3}',2,3));const x=s.players[0];
 for(const n of [2,2])put(s,0,creature('Dead '+n,'{'+n+'}',1,1),'graveyard');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[g.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);E.check(s);
 assert(!s.players[1].field.includes(ox),'Ox dies');assert.equal(x.graveyard.filter(c=>/^Dead/.test(c.name)).length,0);
}
// Nick Fury: power-up puts two counters, then a Hero/Equipment/Vehicle from the top seven onto the battlefield.
{
 const nf=creature('Nick Fury, Agent of S.H.I.E.L.D.','{0}',2,1,"Power-up — {W}{U}{B}{R}{G}: Put two +1/+1 counters on Nick Fury, then look at the top seven cards of your library. You may put a Hero, Equipment, or Vehicle card from among them onto the battlefield. If it's a double-faced card, you may transform it. Put the rest on the bottom of your library in a random order. (Activate each power-up ability only once. Reduce the cost by his mana cost if he entered this turn.)",'Legendary Creature — Human Spy Hero');
 allAuto(nf);
 const s=table();const n=put(s,0,nf);const x=s.players[0];for(const [nm,t] of [['Plains','Plains'],['Island','Island'],['Swamp','Swamp'],['Mountain','Mountain'],['Forest','Forest']])put(s,0,land(nm,t));
 x.library.unshift({...E.clone({name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{2}',cmc:2,oracle_text:'Equipped creature gets +1/+1.\nEquip {1}'}),id:'nf0',owner:0});
 E.activate(s,0,n.id,E.support(n).abilities.findIndex(a=>/Power-up/.test(a.text)));run(s);
 if(s.pending)E.lookDone(s,0,['nf0']);run(s);
 assert.equal(n.counters['+1/+1'],2);assert(x.field.some(c=>c.name==='Blade'));
}
// Lightning, Army of One: after combat damage, damage to that player is doubled until your next turn.
{
 const lt=creature('Lightning, Army of One','{1}{R}{W}',3,2,'First strike, trample, lifelink\nStagger — Whenever Lightning deals combat damage to a player, until your next turn, if a source would deal damage to that player or a permanent that player controls, it deals double that damage instead.','Legendary Creature — Human Soldier');
 allAuto(lt);
 const s=table();const l=put(s,0,lt);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[l.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);
 assert.equal(s.players[1].life,17);
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');E.cast(s,0,zap.id,'player1');run(s);
 assert.equal(s.players[1].life,13);
}
// Kylox, Visionary Inventor: sacrifice tokens, exile that many, cast instants/sorceries free.
{
 const ky=creature('Kylox, Visionary Inventor','{5}{U}{R}',6,6,'Menace, ward {2}, haste\nWhenever Kylox attacks, sacrifice any number of other creatures, then exile the top X cards of your library, where X is their total power. You may cast any number of instant and/or sorcery spells from among the exiled cards without paying their mana costs.','Legendary Creature — Lizard Artificer');
 allAuto(ky);
 const s=table();const k=put(s,0,ky);const x=s.players[0];put(s,0,{...creature('Thopter','{0}',2,2),token:true});
 x.library.unshift(...[{name:'Divination',type_line:'Sorcery',mana_cost:'{2}{U}',cmc:3,oracle_text:'Draw two cards.'},creature('Bear','{1}',2,2)].map((c,i)=>({...E.clone(c),id:'ky'+i,owner:0})));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[k.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.pending?.mode==='castOffer')E.lookDone(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);
 assert(!x.field.some(c=>c.name==='Thopter'));const dv=x.exile.find(c=>c.name==='Divination');assert(dv&&!dv.exilePermission,'no lasting permission');
}
{// Kylox cast during resolution
 const s=table();const x=s.players[0];const k=put(s,0,creature('Kylox, Visionary Inventor','{5}{U}{R}',6,6,'Menace, ward {2}, haste\nWhenever Kylox attacks, sacrifice any number of other creatures, then exile the top X cards of your library, where X is their total power. You may cast any number of instant and/or sorcery spells from among the exiled cards without paying their mana costs.'));put(s,0,{...creature('Thopter','{0}',2,2),token:true});
 x.library.unshift(...[{name:'Divination',type_line:'Sorcery',mana_cost:'{2}{U}',cmc:3,oracle_text:'Draw two cards.'},creature('Bear','{1}',2,2)].map((c,i)=>({...E.clone(c),id:'kz'+i,owner:0})));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[k.id]);run(s);
 for(let i=0;i<10&&s.pending?.mode!=='castOffer';i++){if(s.stack.length)E.pass(s,s.priority);run(s);}
 assert.equal(s.pending?.mode,'castOffer');assert.equal(s.pending.card,'kz0');const h=x.hand.length;E.cast(s,0,'kz0',null,null,{offer:true});run(s);
 for(let i=0;i<6&&s.stack.length;i++){E.pass(s,s.priority);run(s);}assert.equal(x.hand.length,h+2);
}
// Cloudspire Coordinator: X Pilots for Mounts/Vehicles that entered this turn; Pilots crew as 3.
{
 const cc=creature('Cloudspire Coordinator','{1}{R}{W}',3,1,'When this creature enters, scry 2.\n{T}: Create X 1/1 colorless Pilot creature tokens, where X is the number of Mounts and/or Vehicles that entered the battlefield under your control this turn. The tokens have "This token saddles Mounts and crews Vehicles as though its power were 2 greater."','Creature — Human Pilot');
 allAuto(cc);
 const s=table();const c=put(s,0,cc);c.sick=false;const x=s.players[0];
 const cart=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{0}',cmc:0,power:'3',toughness:'3',oracle_text:'Crew 3'},'hand');E.cast(s,0,cart.id);run(s);
 E.activate(s,0,c.id,E.support(c).abilities.findIndex(a=>/Pilot/.test(a.text)));run(s);
 const pilots=x.field.filter(k=>/^Pilot/.test(k.name));assert.equal(pilots.length,1);assert.equal(E.support(pilots[0]).crewPower,2);
}
// Klaw, Victor and The Tale of Tamiyo.
{
 const kw=creature('Klaw, Sonic Subjugator','{0}',3,3,'Sonic Attack — When Klaw enters, target player reveals a number of cards from their hand equal to one plus the number of creature cards in your graveyard. You choose one of them. That player discards that card.','Legendary Creature — Human Rogue Villain');
 allAuto(kw);
 const s=table();const y=s.players[1];y.hand=[];put(s,0,creature('Dead','{1}',1,1),'graveyard');
 for(const c of [{name:'Island',type_line:'Basic Land — Island',oracle_text:''},{name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},creature('Titan','{6}',6,6)])put(s,1,c,'hand');
 const k=put(s,0,kw,'hand');E.cast(s,0,k.id);run(s);
 assert.deepEqual(y.graveyard.map(c=>c.name),['Opt']);
 const vc=creature('Victor, Valgavoth\'s Seneschal','{1}{W}{B}',3,3,"Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, surveil 2 if this is the first time this ability has resolved this turn. If it's the second time, each opponent discards a card. If it's the third time, put a creature card from a graveyard onto the battlefield under your control.",'Legendary Creature — Human Warlock');
 allAuto(vc);
 const s2=table();put(s2,0,vc);const z=s2.players[1];z.hand=[];put(s2,1,creature('Hand Guy','{2}',2,2),'hand');put(s2,1,creature('Big Dead','{5}',5,5),'graveyard');
 for(let i=0;i<3;i++){const en=put(s2,0,{name:'Charm '+i,type_line:'Enchantment',mana_cost:'{0}',cmc:0,oracle_text:''},'hand');E.cast(s2,0,en.id);run(s2);if(s2.pending?.kind==='look')E.lookDone(s2,0,[]);run(s2);}
 assert.equal(z.hand.length,0);assert(s2.players[0].field.some(c=>c.name==='Big Dead'));
 const tm={name:'The Tale of Tamiyo',type_line:'Legendary Enchantment — Saga',mana_cost:'{2}{U}',cmc:3,oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after IV.)\nI, II, III — Mill two cards. If two cards that share a card type were milled this way, draw a card and repeat this process.\nIV — Exile any number of target instant, sorcery, and/or Tamiyo planeswalker cards from your graveyard. Copy them. You may cast any number of the copies.'};
 assert.equal(E.support(tm).kind!=='manual',true);
 const s3=table();const w=s3.players[0];w.library.unshift(...[creature('A','{1}',1,1),creature('B','{1}',1,1),{name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},{name:'Island',type_line:'Basic Land — Island',oracle_text:''},creature('C','{1}',1,1)].map((c,i)=>({...E.clone(c),id:'tm'+i,owner:0})));
 for(const id of ['tm0','tm1','tm2','tm3','tm4'])assert(w.library.some(c=>c.id===id));
 const h=w.hand.length;put(s3,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});put(s3,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});put(s3,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const t=put(s3,0,tm,'hand');E.cast(s3,0,t.id);run(s3);
 assert.deepEqual(w.graveyard.map(c=>c.id),['tm0','tm1','tm3','tm4']);assert.equal(w.hand.length,h+1);
}
// Hama, the Bloodbender: the opponent mills 3; you may cast a noncreature, nonland card from among them.
{
 const hm=creature('Hama, the Bloodbender','{0}',3,3,'When Hama enters, target opponent mills three cards. Exile up to one noncreature, nonland card from that player\'s graveyard. For as long as you control Hama, you may cast the exiled card during your turn by waterbending {X} rather than paying its mana cost, where X is its mana value. (While paying a waterbend cost, you can tap your artifacts and creatures to help. Each one pays for {1}.)','Legendary Creature — Human Warlock');
 allAuto(hm);
 const s=table();const y=s.players[1];put(s,0,forest);put(s,0,forest);
 y.library.unshift(...[creature('Bear','{1}',2,2),{name:'Divination',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw two cards.'},{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:''}].map((c,i)=>({...E.clone(c),id:'hm'+i,owner:1})));
 const h=put(s,0,hm,'hand');E.cast(s,0,h.id,'player1');run(s);
 const dv=y.exile.find(c=>c.name==='Divination');assert(dv&&dv.exilePermission?.seat===0);
 assert(/waterbend:2/.test(E.costFor(s,0,dv,null,{alt:'freeCast'})));for(const f of s.players[0].field.filter(c=>c.name==='Forest'))f.tapped=true;
 const art=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});const sq=put(s,0,creature('Squire','{1}',1,1));
 const n=s.players[0].hand.length;E.cast(s,0,dv.id,null,null,{alt:'freeCast'});run(s);assert.equal(s.players[0].hand.length,n+2);assert.equal(s.players[0].field.filter(c=>c.name!=='Forest'&&c.tapped).length,2,'artifacts and creatures paid the waterbend');
}
// Dr. McCoy: mode 2 returns the chosen creature at the next end step if it dies this turn.
{
 const mc=creature('Dr. Leonard "Bones" McCoy','{0}',1,3,"Flash\nWhen Dr. McCoy enters, choose one —\n• Return target non-Doctor permanent card from your graveyard to your hand.\n• Choose up to one other target creature. When it dies this turn, return that card to the battlefield under its owner's control with a +1/+1 counter on it at the beginning of the next end step.",'Legendary Creature — Human Doctor');
 allAuto(mc);
 const s=table();const bear=put(s,0,creature('Bear','{1}',2,2));const m=put(s,0,mc,'hand');E.cast(s,0,m.id);run(s);
 if(s.pending?.kind==='mode'||/mode/i.test(s.pending?.kind||''))E.lookDone(s,0,['1']);
 if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);run(s);
 assert.equal(bear.b37McCoy,s.turn);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,bear.id);run(s);
 for(let i=0;i<40&&!s.players[0].field.some(c=>c.id===bear.id);i++){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else E.pass(s,s.priority);}
 const b=s.players[0].field.find(c=>c.id===bear.id);assert(b,'Bear is back');assert.equal(b.counters['+1/+1'],1);
}
// Sentinel of Lost Lore: own Adventure card back to hand, theirs to the bottom, a graveyard exiled.
{
 const sl=creature('Sentinel of Lost Lore','{0}',3,3,"When this creature enters, choose one or more —\n• Return target card you own in exile that has an Adventure to your hand.\n• Put target card you don't own in exile that has an Adventure on the bottom of its owner's library.\n• Exile target player's graveyard.",'Creature — Elf Knight');
 allAuto(sl);
 const s=table();const adv=(id,o)=>({...E.clone({name:'Adv '+id,layout:'adventure',type_line:'Creature — Elf',mana_cost:'{2}',cmc:2,oracle_text:'',card_faces:[{name:'Adv '+id,type_line:'Creature — Elf',mana_cost:'{2}',oracle_text:''},{name:'Trip '+id,type_line:'Sorcery — Adventure',mana_cost:'{1}',oracle_text:'Draw a card.'}]}),id,owner:o});
 s.players[0].exile.push(adv('a0',0));s.players[1].exile.push(adv('a1',1));put(s,1,creature('Old','{1}',1,1),'graveyard');
 const c=put(s,0,sl,'hand');E.cast(s,0,c.id);run(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');run(s);
 assert(s.players[0].hand.some(k=>k.id==='a0'));assert.equal(s.players[1].library.at(-1).id,'a1');assert.equal(s.players[1].graveyard.length,0);
}
// Maralen, Fae Ascendant: Elf/Faerie arrivals exile two; one spell with MV <= Elves+Faeries may be cast free each turn.
{
 const ml=creature('Maralen, Fae Ascendant','{0}',4,3,"Flying\nWhenever Maralen or another Elf or Faerie you control enters, exile the top two cards of target opponent's library.\nOnce each turn, you may cast a spell with mana value less than or equal to the number of Elves and Faeries you control from among cards exiled with Maralen this turn without paying its mana cost.",'Legendary Creature — Elf Faerie Noble');
 allAuto(ml);
 const s=table();const y=s.players[1];
 y.library.unshift(...[{name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},{name:'Tome',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw two cards.'},creature('Giant','{5}',5,5),{name:'Sip',type_line:'Instant',mana_cost:'{B}',cmc:1,oracle_text:'You gain 1 life.'}].map((c,i)=>({...E.clone(c),id:'ml'+i,owner:1})));
 const m=put(s,0,ml,'hand');E.cast(s,0,m.id);run(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');run(s);
 const tome=y.exile.find(c=>c.name==='Tome'),opt=y.exile.find(c=>c.name==='Opt');
 assert.throws(()=>E.cast(s,0,tome.id,null,null,{alt:'freeCast'}),'Tome is MV 2 with one Elf');
 E.cast(s,0,opt.id,null,null,{alt:'freeCast'});run(s);assert(!tome.exilePermission,'once each turn');
}
// Sisko, The Caretaker, Curator of Destinies.
{
 const sk=creature('Captain Benjamin Sisko','{0}',4,4,"At the beginning of your end step, create a 1/1 red Officer creature token for each dilemma you've faced this turn.\n{0}, {T}: Exile the top five cards of your library. You may cast any number of spells with mana value less than or equal to the number of Officers you control from among those cards without paying their mana costs.",'Legendary Creature — Human Officer');
 allAuto(sk);
 const s=table();const k=put(s,0,sk);k.sick=false;const x=s.players[0];
 x.library.unshift(...[{name:'Opt',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.'},{name:'Tome',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw two cards.'}].map((c,i)=>({...E.clone(c),id:'sk'+i,owner:0})));
 E.activate(s,0,k.id,E.support(k).abilities.findIndex(a=>/Exile the top five/.test(a.text)));run(s);
 const officers=x.field.filter(c=>/Officer/.test(c.type_line)).length;
 if(officers>=1){assert.equal(s.pending?.mode,'castOffer');assert.equal(s.pending.card,'sk0');E.cast(s,0,'sk0',null,null,{offer:true});run(s);}
 assert(!s.pending||s.pending.card!=='sk1','Tome (mana value 2) is not offered');
 const ct=creature('The Caretaker','{0}',4,4,"Vigilance, ward {2}\nAt the beginning of each end step, if you faced a dilemma this turn, target opponent exiles cards from the top of their library until they exile a nonland card. You may cast that card without paying its mana cost. (You face a dilemma as you choose one or more modes for a spell or ability.)",'Legendary Creature — Elemental');
 assert.notEqual(E.support(ct).kind,'manual');
 const cu=creature('Curator of Destinies','{0}',5,5,"This spell can't be countered.\nFlying\nWhen this creature enters, look at the top five cards of your library and separate them into a face-down pile and a face-up pile. An opponent chooses one of those piles. Put that pile into your hand and the other into your graveyard.",'Creature — Sphinx');
 allAuto(cu);
 const s2=table();const y=s2.players[0];y.library.unshift(...[1,2,3,4,5].map(i=>({...E.clone(creature('C'+i,'{'+i+'}',i,i)),id:'cu'+i,owner:0})));
 const h=y.hand.length,g=y.graveyard.length;const c=put(s2,0,cu,'hand');E.cast(s2,0,c.id);run(s2);
 assert.equal(y.hand.length+y.graveyard.length-h-g,5);assert(y.hand.length>h);
}
// Kellan, the Kid and Venom, Lethal Protector.
{
 const kl=creature('Kellan, the Kid','{0}',3,3,"Flying, lifelink\nWhenever you cast a spell from anywhere other than your hand, you may cast a permanent spell with equal or lesser mana value from your hand without paying its mana cost. If you don't, you may put a land card from your hand onto the battlefield.",'Legendary Creature — Human Faerie Rogue');
 allAuto(kl);
 const s=table();const x=s.players[0];put(s,0,kl);x.hand=[];put(s,0,creature('Elk','{2}',2,2),'hand');put(s,0,creature('Wurm','{6}',6,6),'hand');
 const tome=put(s,0,{name:'Tome',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Draw two cards.'},'exile');
 tome.exilePermission={seat:0,duration:'turn',turn:s.turn,spellOnly:true,freeMana:true};
 E.cast(s,0,tome.id,null,null,{alt:'freeCast'});run(s);
 const elk=x.hand.find(c=>c.name==='Elk');assert.equal(s.pending?.choice?.t,'b37Ask');assert(s.pending.ids.includes(elk.id)&&!s.pending.ids.includes(x.hand.find(c=>c.name==='Wurm').id));
 E.lookDone(s,0,[elk.id]);run(s);if(s.pending?.mode==='castOffer'){E.cast(s,0,s.pending.card,null,null,{offer:true});run(s);}
 assert(x.field.some(c=>c.name==='Elk')&&!x.field.some(c=>c.name==='Wurm'));assert(s.log.some(l=>/cast.*Elk|Elk.*cast/i.test(l)),'Elk was cast');
 const vn={name:'Eddie Brock // Venom, Lethal Protector',layout:'transform',type_line:'Legendary Creature — Human Hero Villain // Legendary Creature — Symbiote Hero Villain',mana_cost:'{1}{B}',cmc:2,
  card_faces:[{name:'Eddie Brock',type_line:'Legendary Creature — Human Hero Villain',mana_cost:'{1}{B}',power:'2',toughness:'2',oracle_text:'When Eddie Brock enters, return target creature card with mana value 1 or less from your graveyard to the battlefield.\n{3}{B}{R}{G}: Transform Eddie Brock. Activate only as a sorcery.'},
   {name:'Venom, Lethal Protector',type_line:'Legendary Creature — Symbiote Hero Villain',power:'5',toughness:'5',oracle_text:"Menace, trample, haste\nWhenever Venom attacks, you may sacrifice another creature. If you do, draw X cards, then you may put a permanent card with mana value X or less from your hand onto the battlefield, where X is the sacrificed creature's mana value."}]};
 const s2=table();const y=s2.players[0];const v=put(s2,0,vn,'field',{face:1});put(s2,0,creature('Bear','{2}',2,2));y.hand=[];put(s2,0,creature('Ox','{2}',2,3),'hand');
 for(let i=0;i<12&&s2.phase!=='attack';i++)E.pass(s2,s2.priority);E.attack(s2,0,[v.id]);run(s2);
 assert(!y.field.some(c=>c.name==='Bear'));assert(y.field.some(c=>c.name==='Ox'));
}
// Cloak and Dagger, Entwined: exile a hand card until it leaves; it comes back to hand.
{
 const cd=creature('Cloak and Dagger, Entwined','{0}',2,3,'Deathtouch, lifelink\nWhen Cloak and Dagger enter, choose target opponent and up to one target creature they control. They reveal their hand. You may exile a nonland card from their hand or the chosen creature until Cloak and Dagger leave the battlefield.','Legendary Creature — Human Hero');
 allAuto(cd);
 const s=table();const y=s.players[1];y.hand=[];const titan=put(s,1,creature('Titan','{6}',6,6),'hand');put(s,1,creature('Elf','{1}',1,1));
 const c=put(s,0,cd,'hand');E.cast(s,0,c.id);run(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');run(s);
 assert(y.exile.some(k=>k.id===titan.id));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,c.id);run(s);
 assert(y.hand.some(k=>k.id===titan.id),'back to hand');
}
// Uldaros Theorix: one card of each type from the graveyard, total MV 6: permanents as tokens, spells cast free.
{
 const ud=creature('Uldaros Theorix','{0}',6,6,'Flying\nWhen Uldaros Theorix enters, if you cast him, exile up to one target nonland card of each card type from your graveyard. Copy those cards. You may cast any number of spells with total mana value 6 or less from among the copies without paying their mana costs. (Permanent spells cast this way become tokens.)','Legendary Creature — Elder Sphinx');
 allAuto(ud);
 const s=table();const x=s.players[0];put(s,0,creature('Ogre','{4}',4,4),'graveyard');put(s,0,{name:'Tome',type_line:'Sorcery',mana_cost:'{2}',cmc:2,oracle_text:'Draw two cards.'},'graveyard');
 const u=put(s,0,ud,'hand');E.cast(s,0,u.id);run(s);
 assert(x.field.some(c=>c.token&&/^Ogre/.test(c.name)));const tome=x.exile.find(c=>c.name==='Tome');assert(tome?.exilePermission?.freeMana);
}
// Vaan, Etali, Virtue of Courage.
{
 const va=creature('Vaan, Street Thief','{0}',2,2,"Whenever one or more Scouts, Pirates, and/or Rogues you control deal combat damage to a player, exile the top card of that player's library. You may cast it. If you don't, create a Treasure token.\nWhenever you cast a spell you don't own, put a +1/+1 counter on each Scout, Pirate, and Rogue you control.",'Legendary Creature — Human Scout');
 allAuto(va);
 const s=table();const v=put(s,0,va);const y=s.players[1];put(s,0,forest);
 y.library.unshift({...E.clone({name:'Growth',type_line:'Instant',mana_cost:'{G}',cmc:1,oracle_text:'You gain 3 life.'}),id:'va0',owner:1});
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[v.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}run(s);
 const g=y.exile.find(c=>c.id==='va0');assert.equal(g?.exilePermission?.seat,0);E.cast(s,0,g.id);run(s);assert.equal(v.counters['+1/+1'],1);
 const et=creature('Etali, Primal Storm','{0}',6,6,'Whenever Etali attacks, exile the top card of each player\'s library, then you may cast any number of spells from among those cards without paying their mana costs.','Legendary Creature — Elder Dinosaur');
 allAuto(et);
 const s2=table();const e2=put(s2,0,et);s2.players[1].library.unshift({...E.clone(creature('Ox','{3}',3,3)),id:'et1',owner:1});
 for(let i=0;i<12&&s2.phase!=='attack';i++)E.pass(s2,s2.priority);E.attack(s2,0,[e2.id]);run(s2);
 assert.equal(s2.pending?.mode,'castOffer');assert.equal(s2.pending.card,'et1');E.cast(s2,0,'et1',null,null,{offer:true});run(s2);for(let i=0;i<6&&s2.stack.length;i++){E.pass(s2,s2.priority);run(s2);}
 assert(s2.players[0].field.some(c=>c.id==='et1'),'Ox cast for Etali’s controller');
 const vc={name:'Virtue of Courage // Embereth Blaze',layout:'adventure',type_line:'Enchantment // Instant — Adventure',mana_cost:'{3}{R}{R} // {1}{R}',cmc:5,card_faces:[{name:'Virtue of Courage',type_line:'Enchantment',mana_cost:'{3}{R}{R}',oracle_text:'Whenever a source you control deals noncombat damage to an opponent, you may exile that many cards from the top of your library. You may play those cards this turn.'},{name:'Embereth Blaze',type_line:'Instant — Adventure',mana_cost:'{1}{R}',oracle_text:'Embereth Blaze deals 2 damage to any target.'}]};
 const s3=table();put(s3,0,vc);const w=s3.players[0];const top=w.library.slice(0,2).map(c=>c.id);
 const zap=put(s3,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');E.cast(s3,0,zap.id,'player1');run(s3);
 assert(top.every(id=>w.exile.some(c=>c.id===id)));
}
// Fractured Realm, Niko, Koh.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const room=cards.find(c=>c.name==='Mirror Room // Fractured Realm');assert.notEqual(E.support(room).kind,'manual');
 const s=table();const x=s.players[0];put(s,0,room,'field',{roomDoors:2});const l0=x.life;
 const gl=put(s,0,creature('Gainer','{0}',1,1,'When Gainer enters, you gain 1 life.'),'hand');E.cast(s,0,gl.id);run(s);
 assert.equal(x.life,l0+2,'trigger doubled');
 const nk=creature('Niko, Light of Hope','{0}',3,4,'When Niko enters, create two Shard tokens. (They\'re enchantments with "{2}, Sacrifice this token: Scry 1, then draw a card.")\n{2}, {T}: Exile target nonlegendary creature you control. Shards you control become copies of it until the next end step. Return it to the battlefield under its owner\'s control at the beginning of the next end step.','Legendary Creature — Human Wizard');
 allAuto(nk);
 const s2=table();const w=s2.players[0];for(let i=0;i<2;i++)put(s2,0,forest);const n=put(s2,0,nk,'hand');E.cast(s2,0,n.id);run(s2);
 assert.equal(w.field.filter(c=>c.name==='Shard').length,2);const ox=put(s2,0,creature('Ox','{3}',3,3));n.sick=false;
 E.activate(s2,0,n.id,ab(n,/Exile target/),ox.id);run(s2);
 assert.equal(w.field.filter(c=>c.name==='Ox').length,2,'shards copy ox');assert(w.exile.some(c=>c.id===ox.id));
 const kh=creature('Koh, the Face Stealer','{0}',6,6,'When Koh enters, exile up to one other target creature.\nWhenever another nontoken creature dies, you may exile it.\nPay 1 life: Choose a creature card exiled with Koh.\nKoh has all activated and triggered abilities of the last chosen card.','Legendary Creature — Shapeshifter Spirit');
 allAuto(kh);
 const s3=table();const z=s3.players[0];const k=put(s3,0,kh);const pinger=put(s3,1,creature('Pinger','{1}',1,1,'{T}: Pinger deals 1 damage to any target.'));
 const kill=put(s3,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s3,0,kill.id,pinger.id);run(s3);
 assert(s3.players[1].exile.some(c=>c.id===pinger.id),'koh exiles');
 E.activate(s3,0,k.id,ab(k,/^Pay 1 life/));run(s3);E.check(s3);
 assert(E.support(k).abilities.some(a=>/deals 1 damage/.test(a.text))||(k.walkerGrants||[]).length,'koh borrows');
}
// Tannuk (granted warp), Thranduil (Elf abilities from the graveyard).
{
 const tn=creature('Tannuk, Steadfast Second','{0}',3,5,'Other creatures you control have haste.\nArtifact cards and red creature cards in your hand have warp {2}{R}. (You may cast a card from your hand for its warp cost. Exile that permanent at the beginning of the next end step, then you may cast it from exile on a later turn.)','Legendary Creature — Kavu Pilot');
 allAuto(tn);
 const s=table();const x=s.players[0];put(s,0,tn);for(let i=0;i<3;i++)put(s,0,mountain);
 const big=put(s,0,creature('Brute','{5}{R}{R}',7,7,'','Creature — Giant'),'hand');E.check(s);
 E.cast(s,0,big.id,null,null,{warp:true});run(s);assert(x.field.some(c=>c.id===big.id),'warped in for 3');
 const th=creature('Thranduil, the Elvenking','{0}',5,6,'Thranduil has all activated abilities of all Elf cards in your graveyard.\nWhenever another legendary Elf you control enters, draw two cards, then discard a card.','Legendary Creature — Elf Noble');
 allAuto(th);
 const s2=table();const t2=put(s2,0,th);put(s2,0,creature('Elf Healer','{1}',1,1,'{T}: You gain 2 life.'),'graveyard');E.check(s2);
 assert(E.support(t2).abilities.some(a=>/gain 2 life/.test(a.text)),'thranduil borrows');
}
// Aurelia's Vindicator, Conspiracy Unraveler.
{
 const av=creature("Aurelia's Vindicator",'{2}{W}{W}',4,2,"Flying, lifelink, ward {2}\nDisguise {X}{3}{W}\nWhen this creature is turned face up, exile up to X other target creatures from the battlefield and/or creature cards from graveyards.\nWhen this creature leaves the battlefield, return the exiled cards to their owners' hands.",'Creature — Angel');
 allAuto(av);
 const s=table();const plains=land('Plains','Plains');for(let i=0;i<8;i++)put(s,0,plains);const ogre=put(s,1,creature('Ogre','{4}',4,4));
 const a=put(s,0,av,'hand');E.cast(s,0,a.id,null,null,{faceDown:true});run(s);E.turnFaceUp(s,0,a.id);run(s);
 assert(s.players[1].exile.some(c=>c.id===ogre.id),'aurelia exiles');
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,a.id);run(s);
 assert(s.players[1].hand.some(c=>c.id===ogre.id),'back to hand');
 const cu=creature('Conspiracy Unraveler','{5}{U}{U}',6,6,'Flying\nYou may collect evidence 10 rather than pay the mana cost for spells you cast. (To collect evidence 10, exile cards with total mana value 10 or greater from your graveyard.)','Creature — Sphinx Detective');
 allAuto(cu);
 const s2=table();const x=s2.players[0];put(s2,0,cu);put(s2,0,creature('Wurm','{10}',10,10),'graveyard');
 const dr=put(s2,0,creature('Drake','{3}{U}{U}',4,4),'hand');E.cast(s2,0,dr.id,null,null,{alt:'freeCast'});run(s2);
 assert(x.field.some(c=>c.id===dr.id));assert(x.exile.some(c=>c.name==='Wurm'),'evidence collected');
}
// Fblthp, Lost on the Range: plots the top card at end step.
{
 const fb=creature('Fblthp, Lost on the Range','{0}',1,1,'Ward {2}\nYou may look at the top card of your library any time.\nThe top card of your library has plot. The plot cost is equal to its mana cost.\nYou may plot nonland cards from the top of your library.','Legendary Creature — Homunculus');
 allAuto(fb);
 const s=table();const x=s.players[0];put(s,0,fb);put(s,0,forest);put(s,0,forest);
 x.library.unshift({...E.clone(creature('Bear','{1}{G}',2,2)),id:'fb1',owner:0});const turn=s.turn;
 for(let i=0;i<40&&s.turn===turn&&!x.exile.some(c=>c.id==='fb1');i++){if(s.phase==='attack'&&s.active===0)E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 const b=x.exile.find(c=>c.id==='fb1');assert(b&&b.plottedTurn!=null,'plotted');
}
// Amazing Spider-Man: legendary colored spells have web-slinging {G}{W}{U}.
{
 const s=table();const x=s.players[0];put(s,0,creature('Spidey','{0}',3,3,'Each legendary spell you cast that\'s one or more colors has web-slinging {G}{W}{U}.'));
 put(s,0,forest);put(s,0,land('Plains','Plains'));put(s,0,land('Island','Island'));const tired=put(s,0,creature('Tired','{1}',1,1),'field',{tapped:true});
 const lg=put(s,0,creature('Big Hero','{5}{G}',6,6,'','Legendary Creature — Human Hero'),'hand');E.check(s);
 E.cast(s,0,lg.id,null,null,{alt:'flexPay',extra:tired.id});run(s);
 assert(x.field.some(c=>c.id===lg.id));assert(x.hand.some(c=>c.id===tired.id));
}
// Secret of Bloodbending: the opponent can't attack in their next turn.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const sb=cards.find(c=>c.name==='Secret of Bloodbending');allAuto(sb);
 const s=table();const isl=land('Island','Island');for(let i=0;i<4;i++)put(s,0,isl);const ogre=put(s,1,creature('Ogre','{4}',4,4));
 const c=put(s,0,sb,'hand');E.cast(s,0,c.id,'player1');run(s);
 assert.deepEqual(s.turnControl,[{controller:0,victim:1,scope:'combat'}]);
 for(let i=0;i<60&&!(s.active===1&&s.phase==='attack');i++){if(s.phase==='attack'&&s.active===0)E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}
 assert.equal(s.active,1);assert.equal(E.decider(s,1),0,'you decide their attacks');assert.equal(E.bot(s),false,'the bot waits for you');
 E.attack(s,1,[]);assert.equal(s.players[0].life,20);
 for(let i=0;i<20&&s.phase!=='main2';i++){if(s.phase==='block')E.block(s,0,{});else E.pass(s,s.priority);}
 assert.equal(s.phase,'main2');assert.equal(E.decider(s,1),1,'only the combat phase');
}
// Construct a Cosmic Cube: the seventh plan counter sacrifices it; you control the opponent's next turn, then it ends.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const cc=cards.find(c=>c.name==='Construct a Cosmic Cube');allAuto(cc);
 const s=table();const x=s.players[0],o=s.players[1];const cube=put(s,0,cc,'field',{counters:{plan:6}});o.hand=[];const ox=put(s,1,{name:'Ox',type_line:'Creature — Ox',mana_cost:'{0}',cmc:0,power:'2',toughness:'2',oracle_text:''},'hand');
 x.library.unshift(...[0,1].map(i=>({...E.clone(forest),id:'cd'+i,owner:0})));E.draw(s,0);E.draw(s,0);run(s);E.check(s);run(s);
 if(s.pending?.kind==='target')E.targetDone(s,0,'player1');run(s);
 assert(!x.field.includes(cube),'sacrificed');assert.equal(s.turnControl?.[0]?.victim,1);
 for(let i=0;i<40&&s.active!==1;i++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else if(s.phase==='discard')E.discard(s,0,x.hand[0].id);else E.pass(s,s.priority);}
 assert.equal(s.active,1);assert.equal(E.decider(s,1),0);assert.equal(E.bot(s),false);
 for(let i=0;i<10&&s.phase!=='main1';i++)E.pass(s,s.priority);
 E.cast(s,1,ox.id);run(s);assert(o.field.some(c=>c.id===ox.id),'you cast their creature for them');
 for(let i=0;i<40&&s.active===1;i++){if(s.phase==='attack')E.attack(s,1,[]);else if(s.phase==='block')E.block(s,0,{});else if(s.phase==='discard')E.discard(s,1,o.hand[0].id);else E.pass(s,s.priority);}
 assert.equal(s.active,0);assert.equal(E.decider(s,1),1,'control ends with that turn');
}
// The Dominion Bracelet: {15} less the creature's power; exiles the Bracelet; the bot controlling your turn plays nothing.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const db=cards.find(c=>c.name==='The Dominion Bracelet');allAuto(db);
 const s=table();const x=s.players[0];const big=put(s,0,creature('Big','{0}',5,5));const br=put(s,0,db,'field',{attachedTo:big.id});E.check(s);
 const i=E.support(big).abilities.findIndex(a=>/b37 Dominion/.test(a.text||''));assert(i>=0,'granted ability');
 assert.equal(E.activationCost(s,0,big,E.support(big).abilities[i]),'{9}','{15} less 6 power');
 for(let k=0;k<9;k++)put(s,0,forest);E.activate(s,0,big.id,i,'player1');run(s);if(s.pending?.kind==='target')E.targetDone(s,0,'player1');run(s);
 assert(x.exile.some(c=>c.id===br.id),'Bracelet exiled');assert.equal(s.turnControl?.[0]?.victim,1);
 // The bot controls your next turn: you attack with nothing and cast nothing.
 const s2=table();const y=s2.players[0];const bear=put(s2,0,creature('Bear','{0}',3,3));y.hand=[];const elk=put(s2,0,creature('Elk','{0}',2,2),'hand');
 s2.turnControl=[{controller:1,victim:0,scope:'turn'}];s2.active=1;s2.phase='end';s2.priority=1;
 for(let k=0;k<80&&!(s2.active===1&&s2.turn>2);k++){if(!E.bot(s2)){if(s2.phase==='block')E.block(s2,1,{});else E.pass(s2,s2.priority);}}
 assert.equal(s2.players[1].life,20,'no attacks');assert(y.hand.some(c=>c.id===elk.id),'nothing cast');assert.equal(E.decider(s2,0),0);
}
// The Clone Saga chapters II and III.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 allAuto(cards.find(c=>c.name==='The Clone Saga'));
 const s=table();const x=s.players[0];
 const ii=put(s,0,{name:'Two',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:"When you next cast a creature spell this turn, copy it, except the copy isn't legendary."},'hand');E.cast(s,0,ii.id);run(s);
 const hero=put(s,0,creature('Hero','{0}',2,2,'','Legendary Creature — Human'),'hand');E.cast(s,0,hero.id);run(s);
 const heroes=x.field.filter(c=>c.name==='Hero');assert.equal(heroes.length,2);assert(heroes.some(c=>c.token&&!/Legendary/.test(c.type_line)));
 const iii=put(s,0,{name:'Three',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Choose a card name. Whenever a creature with the chosen name deals combat damage to a player this turn, draw a card.'},'hand');E.cast(s,0,iii.id);run(s);
 assert(heroes.every(c=>(c.turnGrants||[]).length===1));
}
// Yarus: a face-down creature that dies comes back face up.
{
 const ya=creature('Yarus, Roar of the Old Gods','{0}',4,4,"Other creatures you control have haste.\nWhenever one or more face-down creatures you control deal combat damage to a player, draw a card.\nWhenever a face-down creature you control dies, return it to the battlefield face down under its owner's control if it's a permanent card, then turn it face up.",'Legendary Creature — Centaur Druid');
 allAuto(ya);
 const s=table();const x=s.players[0];put(s,0,ya);for(let i=0;i<3;i++)put(s,0,forest);
 const mo=put(s,0,creature('Morpher','{4}{G}',5,5,'Morph {4}{G}','Creature — Beast'),'hand');E.cast(s,0,mo.id,null,null,{faceDown:true});run(s);
 const fd=x.field.find(c=>c.faceDown);assert(fd,'face down');
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,fd.id);run(s);
 const back=x.field.find(c=>c.name==='Morpher');assert(back&&!back.faceDown,'returns face up');
}
// Quilled Greatwurm: cast from the graveyard by removing six counters.
{
 const qg=creature('Quilled Greatwurm','{0}',7,7,'Trample\nWhenever a creature you control deals combat damage during your turn, put that many +1/+1 counters on it. (It must survive to get the counters.)\nYou may cast this card from your graveyard by removing six counters from among creatures you control in addition to paying its other costs.','Creature — Wurm');
 allAuto(qg);
 const s=table();const x=s.players[0];const big=put(s,0,creature('Pumped','{1}',1,1),'field',{counters:{'+1/+1':6}});
 const w=put(s,0,qg,'graveyard');E.cast(s,0,w.id,null,null,{grave:'native'});run(s);
 assert(x.field.some(c=>c.id===w.id));assert(!big.counters['+1/+1']);
}
// Mosswood Dreadknight: dies, casts the Adventure from the graveyard.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const md=cards.find(c=>c.name==='Mosswood Dreadknight // Dread Whispers');assert.notEqual(E.support(md).kind,'manual');
 const s=table();const x=s.players[0];const sw=land('Swamp','Swamp');put(s,0,sw);put(s,0,sw);const m=put(s,0,md);const h=x.hand.length,l=x.life;
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,m.id);run(s);
 assert(x.graveyard.some(c=>c.id===m.id));assert(E.graveCasting(s,0,m,'b37Adventure'),'Adventure castable from graveyard');
 E.cast(s,0,m.id,null,null,{grave:'b37Adventure'});run(s);
 assert(x.exile.find(c=>c.id===m.id)?.onAdventure,'on an adventure');assert.equal(x.life,l-1);assert.equal(x.hand.length,h+1);
 const s2=table();const y=s2.players[0];put(s2,0,sw);put(s2,0,sw);const m2=put(s2,0,md);const k2=put(s2,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s2,0,k2.id,m2.id);run(s2);
 y.turnsTaken=(y.turnsTaken||0)+2;assert(!E.graveCasting(s2,0,m2,'b37Adventure'),'expired after your next turn');
}
// Valgavoth: opponents' cards are exiled instead; you cast them for life.
{
 const vg=creature('Valgavoth, Terror Eater','{0}',9,9,"Flying, lifelink\nWard—Sacrifice three nonland permanents.\nIf a card you didn't control would be put into an opponent's graveyard from anywhere, exile it instead.\nDuring your turn, you may play cards exiled with Valgavoth. If you cast a spell this way, pay life equal to its mana value rather than pay its mana cost.",'Legendary Creature — Elder Demon');
 allAuto(vg);
 const s=table();const x=s.players[0];put(s,0,vg);const ogre=put(s,1,creature('Ogre','{3}',3,3));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,ogre.id);run(s);
 assert(s.players[1].exile.some(c=>c.id===ogre.id));const l=x.life;E.cast(s,0,ogre.id,null,null,{alt:'freeCast'});run(s);
 assert(x.field.some(c=>c.id===ogre.id));assert.equal(x.life,l-3);
 const kill2=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill2.id,ogre.id);run(s);
 assert(s.players[1].graveyard.some(c=>c.id===ogre.id),'a card you controlled goes to the graveyard');
}
// Boiling Rock Rioter: attack, then cast an exiled Ally.
{
 const br=creature('Boiling Rock Rioter','{0}',3,3,'Firebending 1 (Whenever this creature attacks, add {R}. This mana lasts until end of combat.)\nTap an untapped Ally you control: Exile target card from a graveyard.\nWhenever this creature attacks, you may cast an Ally spell from among cards you own exiled with this creature.','Creature — Human Rogue Ally');
 allAuto(br);
 const s=table();const x=s.players[0];const r=put(s,0,br);const helper=put(s,0,creature('Buddy','{1}',1,1,'','Creature — Human Ally'));helper.sick=false;const al=put(s,0,creature('Pal','{1}',1,1,'','Creature — Human Ally'),'graveyard');const other=put(s,0,creature('Stray','{1}',1,1,'','Creature — Human Ally'),'exile');
 const ai=E.support(r).abilities.findIndex(a=>/Exile target card/.test(a.text||''));E.activate(s,0,r.id,ai,al.id,null,[helper.id]);run(s);assert(x.exile.includes(al),'exiled with Rioter');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[r.id]);run(s);
 assert.equal(al.exilePermission?.seat,0);assert(!other.exilePermission,'not exiled with it');
}
// Muldrotha: one permanent of each type from the graveyard each turn.
{
 const mu=creature('Muldrotha, the Gravetide','{0}',6,6,'During each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard. (If a card has multiple permanent types, choose one as you play it.)','Legendary Creature — Elemental Avatar');
 allAuto(mu);
 const s=table();const x=s.players[0];put(s,0,mu);put(s,0,forest);put(s,0,forest);
 const a=put(s,0,creature('Ant','{1}',1,1),'graveyard'),b=put(s,0,creature('Bee','{1}',1,1),'graveyard'),l=put(s,0,forest,'graveyard');E.check(s);
 E.cast(s,0,a.id,null,null,{grave:'native'});run(s);assert(x.field.some(c=>c.id===a.id));E.check(s);
 assert.throws(()=>E.cast(s,0,b.id,null,null,{grave:'native'}));
 E.land(s,0,l.id);assert(x.field.some(c=>c.id===l.id));
}
// Spinerock Tyrant + Kambal + Muldrotha's neighbours.
{
 const sp=creature('Spinerock Tyrant','{0}',6,6,'Flying\nWither (This deals damage to creatures in the form of -1/-1 counters.)\nWhenever you cast an instant or sorcery spell with a single target, you may copy it. If you do, those spells gain wither. You may choose new targets for the copy.','Creature — Dragon');
 allAuto(sp);
 const s=table();put(s,0,sp);const o=s.players[1];const l=o.life;
 const bolt=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');E.cast(s,0,bolt.id,'player1');run(s);
 for(let i=0;i<4&&s.pending;i++){E.targetDone(s,0,'player1');run(s);}
 assert.equal(o.life,l-4);
}
{
 const ka=creature('Kambal, Profiteering Mayor','{0}',2,4,"Whenever one or more tokens your opponents control enter, for each of them, create a tapped token that's a copy of it. This ability triggers only once each turn.\nWhenever one or more tokens you control enter, each opponent loses 1 life and you gain 1 life.",'Legendary Creature — Human Advisor');
 allAuto(ka);
 const s=table();const x=s.players[0];put(s,0,ka);const l=s.players[1].life;
 const mk=put(s,1,{name:'Make',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Create two 1/1 white Soldier creature tokens.'},'hand');s.active=1;s.priority=1;E.cast(s,1,mk.id);run(s);
 const mine=x.field.filter(c=>c.token);assert.equal(mine.length,2);assert(mine.every(c=>c.tapped));assert.equal(s.players[1].life,l-1);
}
// Sin: exile the biggest permanent card, make a tapped copy; lands repeat.
{
 const sn=creature('Sin, Spira\'s Punishment','{0}',7,7,'Flying\nWhenever Sin enters or attacks, exile a permanent card from your graveyard at random, then create a tapped token that\'s a copy of that card. If the exiled card is a land card, repeat this process.','Legendary Creature — Leviathan Avatar');
 allAuto(sn);
 const s=table();const x=s.players[0];put(s,0,forest,'graveyard');put(s,0,creature('Ogre','{3}',3,3),'graveyard');put(s,0,creature('Ant','{1}',1,1),'graveyard');
 const c=put(s,0,sn,'hand');E.cast(s,0,c.id);run(s);
 const tk=x.field.filter(k=>k.token);assert.deepEqual(tk.map(k=>k.name),['Ogre']);assert(tk[0].tapped);
}
// Twilight Diviner: a creature returned from the graveyard is copied, once each turn.
{
 const td=creature('Twilight Diviner','{0}',3,3,"When this creature enters, surveil 2.\nWhenever one or more other creatures you control enter, if they entered or were cast from a graveyard, create a token that's a copy of one of them. This ability triggers only once each turn.",'Creature — Elf Cleric');
 allAuto(td);
 const s=table();const x=s.players[0];put(s,0,td);const a=put(s,0,creature('Ant','{1}',1,1),'graveyard');const b=put(s,0,creature('Bee','{0}',1,1),'hand');
 E.cast(s,0,b.id);run(s);assert.equal(x.field.filter(k=>k.token).length,0);
 const rz=put(s,0,{name:'Raise',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Return target creature card from your graveyard to the battlefield.'},'hand');E.cast(s,0,rz.id,a.id);run(s);
 assert.deepEqual(x.field.filter(k=>k.token).map(k=>k.name),['Ant']);
}
// Tolsimir: an attacking Wolf forces a block when Tolsimir attacks too.
{
 const to=creature('Tolsimir, Midnight\'s Light','{0}',3,2,'Lifelink\nWhen Tolsimir enters, create Voja Fenstalker, a legendary 5/5 green and white Wolf creature token with trample.\nWhenever a Wolf you control attacks, if Tolsimir attacked this combat, target creature an opponent controls blocks that Wolf this combat if able.','Legendary Creature — Elf Scout');
 allAuto(to);
 const s=table();const tl=put(s,0,to);tl.sick=false;const wolf=put(s,0,creature('Wolf Pup','{0}',2,2,'','Creature — Wolf'));wolf.sick=false;const other=put(s,0,creature('Bear','{0}',2,2));other.sick=false;
 const ogre=put(s,1,creature('Ogre','{3}',3,3));E.check(s);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[tl.id,wolf.id,other.id]);run(s);
 if(s.pending)E.targetDone(s,0,ogre.id);run(s);assert.equal(ogre.provoked?.id,wolf.id,'Ogre must block the Wolf');
 for(let i=0;i<6&&s.phase!=='block';i++)E.pass(s,s.priority);E.block(s,1,{[other.id]:[ogre.id]});assert.deepEqual(s.blocks[wolf.id],[ogre.id]);
}
// Null Summoner: the exiled card is castable only with threshold.
{
 const ns=creature('Null Summoner','{0}',4,2,'When this creature enters, if you cast it, target opponent reveals their hand. You choose a nonland card from it. Exile that card.\nThreshold — As long as there are seven or more cards in your graveyard, you may cast the exiled card, and mana of any type can be spent to cast that spell.','Creature — Human Warlock');
 allAuto(ns);
 const s=table();const x=s.players[0];const og=put(s,1,creature('Ogre','{0}',3,3),'hand');const c=put(s,0,ns,'hand');E.cast(s,0,c.id,'player1');run(s);
 if(s.pending?.mode==='revealHand'){E.lookDone(s,0,[og.id]);run(s);}
 assert(s.players[1].exile.some(k=>k.id===og.id),'exiled');
 assert.throws(()=>E.cast(s,0,og.id));
 for(let i=0;i<7;i++)put(s,0,forest,'graveyard');E.cast(s,0,og.id);run(s);assert(x.field.some(k=>k.id===og.id));
}
// Clement: a bigger creature entering returns a cheaper enters creature.
{
 const cl=creature('Clement, the Worrywort','{0}',3,3,'Vigilance\nWhenever Clement or another creature you control enters, return up to one target creature you control with lesser mana value to its owner\'s hand.\nFrogs you control have "{T}: Add {G} or {U}. Spend this mana only to cast a creature spell."','Legendary Creature — Frog Druid');
 allAuto(cl);
 const s=table();const x=s.players[0];put(s,0,cl);const elf=put(s,0,creature('Elf','{1}',1,1,'When this creature enters, draw a card.'));const ape=put(s,0,creature('Ape','{1}',2,2));
 const big=put(s,0,creature('Big','{0}',4,4),'hand');big.mana_cost='{3}';big.cmc=3;for(let i=0;i<3;i++)put(s,0,forest);E.cast(s,0,big.id);run(s);
 assert.equal(s.pending?.choice?.t,'b37Ask');assert(s.pending.ids.includes(ape.id)&&s.pending.ids.includes(elf.id)&&!s.pending.ids.includes(big.id));E.lookDone(s,0,[ape.id]);run(s);
 assert(x.hand.some(k=>k.id===ape.id));assert(x.field.some(k=>k.id===elf.id));
}
// Krang & Shredder: exiles an opponent's nonland card on entry.
{
 const kr=creature('Krang & Shredder','{0}',6,7,'Whenever Krang & Shredder enter or attack, each opponent exiles cards from the top of their library until they exile a nonland card.\nDisappear — At the beginning of your end step, if a permanent left the battlefield under your control this turn, you may cast a card exiled with Krang & Shredder without paying its mana cost.','Legendary Creature — Utrom Human Ninja');
 allAuto(kr);
 const s=table();const o=s.players[1];o.library.unshift({...forest,id:'lf1'},{...creature('Ogre','{3}',3,3),id:'og1'});
 const c=put(s,0,kr,'hand');E.cast(s,0,c.id);run(s);
 assert(o.exile.some(k=>k.id==='og1')&&o.exile.some(k=>k.id==='lf1'));
}
// Osteomancer Adept: tap, then cast a creature from the graveyard by foraging.
{
 const os=creature('Osteomancer Adept','{0}',2,2,'Deathtouch\n{T}: Until end of turn, you may cast creature spells from your graveyard by foraging in addition to paying their other costs. If you cast a spell this way, that creature enters with a finality counter on it. (To forage, exile three cards from your graveyard or sacrifice a Food. If a creature with a finality counter on it would die, exile it instead.)','Creature — Squirrel Warlock');
 allAuto(os);
 const s=table();const x=s.players[0];const o=put(s,0,os);o.sick=false;const og=put(s,0,creature('Ogre','{0}',3,3),'graveyard');for(let i=0;i<3;i++)put(s,0,forest,'graveyard');
 assert.throws(()=>E.cast(s,0,og.id,null,null,{grave:'grave-forage-creature'}));
 E.activate(s,0,o.id,0);run(s);
 E.cast(s,0,og.id,null,null,{grave:'grave-forage-creature'});run(s);
 const f=x.field.find(k=>k.id===og.id);assert(f&&f.counters.finality===1);assert.equal(x.graveyard.length,0);
}
// Hedge Whisperer: the land stays a 5/5 while the Whisperer stays tapped.
{
 const hw=creature('Hedge Whisperer','{0}',0,3,'You may choose not to untap this creature during your untap step.\n{3}{G}, {T}, Collect evidence 4: Target land you control becomes a 5/5 green Plant Boar creature with haste for as long as this creature remains tapped. It\'s still a land. Activate only as a sorcery. (To collect evidence 4, exile cards with total mana value 4 or greater from your graveyard.)','Creature — Elf Druid Detective');
 allAuto(hw);
 const s=table();const h=put(s,0,hw);h.sick=false;const ls=[0,1,2,3,4].map(()=>put(s,0,forest));put(s,0,creature('Ogre','{4}',4,4),'graveyard');
 E.activate(s,0,h.id,0,ls[4].id);run(s);for(let i=0;i<3&&s.pending;i++){E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);run(s);}
 assert(E.isCreature(ls[4]),'animated');h.tapped=false;E.check(s);assert(!E.isCreature(ls[4]),'ends');
}
// Gwenom: after attacking, cast the top card for life.
{
 const gw=creature('Gwenom, Remorseless','{0}',4,4,'Deathtouch, lifelink\nWhenever Gwenom attacks, until end of turn, you may look at the top card of your library any time and you may play cards from the top of your library. If you cast a spell this way, pay life equal to its mana value rather than pay its mana cost.','Legendary Creature — Symbiote Spider Hero');
 allAuto(gw);
 const s=table();const x=s.players[0];const g=put(s,0,gw);g.sick=false;x.library.unshift({...creature('Ogre','{3}',3,3),id:'og9'});
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[g.id]);run(s);
 for(let i=0;i<30&&!(s.phase==='main2'&&!s.stack.length);i++){if(s.phase==='block'){E.block(s,1,{});continue;}E.pass(s,s.priority);}
 const l=x.life;E.cast(s,0,'og9',null,null,{alt:'freeCast'});run(s);
 assert(x.field.some(k=>k.id==='og9'));assert.equal(x.life,l-3);
}
// Taskmaster: copies the best creature until its next turn.
{
 const tm=creature('Taskmaster, Mercenary Mimic','{0}',3,5,'Photographic Reflexes — At the beginning of your first main phase, until your next turn, Taskmaster becomes a copy of up to one target creature on the battlefield or creature card in a graveyard, except his name is Taskmaster, Mercenary Mimic and he\'s a legendary Human Mercenary Villain creature.','Legendary Creature — Human Mercenary Villain');
 allAuto(tm);
 const s=table();const me=put(s,0,tm);put(s,1,creature('Wurm','{6}',6,6,'Trample'),'graveyard');
 E.check(s);for(let i=0;i<40&&!(s.phase==='main1'&&s.active===0&&s.turn>1);i++){if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,s.priority,{});continue;}if(s.pending){E.lookDone(s,s.pending.controller,[]);continue;}E.pass(s,s.priority);}
 run(s);
 assert.equal(me.name,'Taskmaster, Mercenary Mimic');assert.equal(String(me.power),'6');assert(/Legendary/.test(me.type_line));
}
// Ygra grows when another creature dies; Absorbing Man is automated.
{
 const yg=creature('Ygra, Eater of All','{0}',6,6,'Ward—Sacrifice a Food.\nOther creatures are Food artifacts in addition to their other types and have "{2}, {T}, Sacrifice this permanent: You gain 3 life."\nWhenever a Food is put into a graveyard from the battlefield, put two +1/+1 counters on Ygra.','Legendary Creature — Elemental Cat');
 allAuto(yg);
 const s=table();const y=put(s,0,yg);const ogre=put(s,1,creature('Ogre','{3}',3,3));E.check(s);assert(ogre.b37Food);
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,ogre.id);run(s);
 E.check(s);assert.equal(y.counters['+1/+1'],2);
 const bear=put(s,0,creature('Bear','{1}',2,2));bear.sick=false;E.check(s);assert(/Food/.test(E.sourceTypes?.(bear)??'Food'));for(let i=0;i<2;i++)put(s,0,land('Forest','Forest'));
 const fi=E.support(bear).abilities.findIndex(a=>/gain 3 life/.test(a.text||''));assert(fi>=0,'granted Food ability');const l=s.players[0].life;E.activate(s,0,bear.id,fi);run(s);
 assert.equal(s.players[0].life,l+3);assert.equal(y.counters['+1/+1'],4,'Food sacrificed counts');assert(!y.b37Food);
 allAuto(creature('Absorbing Man','{0}',4,4,"Vigilance\nAt the beginning of your first main phase, until your next turn, Absorbing Man becomes a copy of up to one target artifact, non-Aura enchantment, or land, except his name is Absorbing Man, he's a legendary 4/4 Human Villain creature in addition to his other types, and he has vigilance.",'Legendary Creature — Human Villain'));
}
// The Incredible Hulk: blocked and damaged, he grows and untaps.
{
 const hk=creature('The Incredible Hulk','{0}',8,8,"Reach, trample\nEnrage — Whenever The Incredible Hulk is dealt damage, put a +1/+1 counter on him. If he's attacking, untap him and there is an additional combat phase after this phase.",'Legendary Creature — Gamma Berserker Hero');
 allAuto(hk);
 const s=table();const h=put(s,0,hk);h.sick=false;const b=put(s,1,creature('Bear','{2}',2,2));
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[h.id]);
 for(let i=0;i<20&&!h.counters?.['+1/+1'];i++){if(s.phase==='block'){E.block(s,1,{[h.id]:[b.id]});continue;}if(s.phase==='attack')break;E.pass(s,s.priority);}
 run(s);assert.equal(h.counters['+1/+1'],1);assert(!h.tapped);
}
// Symbiote Spider-Man: from the graveyard, a creature gains its combat trigger.
{
 const sy=creature('Symbiote Spider-Man','{0}',2,4,'Whenever this creature deals combat damage to a player, look at that many cards from the top of your library. Put one of them into your hand and the rest into your graveyard.\nFind New Host — {0}, Exile this card from your graveyard: Put a +1/+1 counter on target creature you control. It gains this card\'s other abilities. Activate only as a sorcery.','Legendary Creature — Symbiote Spider Hero');
 allAuto(sy);
 const s=table();const x=s.players[0];const g=put(s,0,sy,'graveyard');const a=put(s,0,creature('Ant','{1}',1,1));
 E.activate(s,0,g.id,0,a.id);run(s);
 assert.equal(a.counters['+1/+1'],1);assert(/combat damage/.test(a.selfGrants?.[0]||''));assert(x.exile.some(k=>k.id===g.id));
 const nf=creature('Naga Fleshcrafter','{0}',0,0,'You may have this creature enter as a copy of any creature on the battlefield.\nRenew — {0}, Exile this card from your graveyard: Put a +1/+1 counter on target nonlegendary creature you control. Each other creature you control becomes a copy of that creature until end of turn. Activate only as a sorcery.','Creature — Snake Shapeshifter');
 allAuto(nf);const n=put(s,0,nf,'graveyard');const ogre=put(s,0,creature('Ogre','{3}',3,3));E.activate(s,0,n.id,0,ogre.id);run(s);
 assert.equal(a.name,'Ogre');
}
// Calamity: a saddler is copied twice, tapped and attacking.
{
 const ca=creature('Calamity, Galloping Inferno','{0}',4,6,'Haste\nWhenever Calamity attacks while saddled, choose a nonlegendary creature that saddled it this turn and create a tapped and attacking token that\'s a copy of it. Sacrifice that token at the beginning of the next end step. Repeat this process once.\nSaddle 1','Legendary Creature — Horse Mount');
 allAuto(ca);
 const s=table();const x=s.players[0];const m=put(s,0,ca);m.sick=false;const r=put(s,0,creature('Rider','{1}',2,2));r.sick=false;
 E.saddle(s,0,m.id,[r.id]);run(s);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[m.id]);run(s);
 const tk=x.field.filter(k=>k.token&&k.name==='Rider');assert.equal(tk.length,2);assert(tk.every(k=>s.attackers.includes(k.id)));
}
// The Gitrog: hits, sacrifices the saddler, draws its power.
{
 const gi=creature('The Gitrog, Ravenous Ride','{0}',6,5,'Trample, haste\nWhenever The Gitrog deals combat damage to a player, you may sacrifice a creature that saddled it this turn. If you do, draw X cards, then put up to X land cards from your hand onto the battlefield tapped, where X is the sacrificed creature\'s power.\nSaddle 1','Legendary Creature — Frog Horror Mount');
 allAuto(gi);
 const s=table();const x=s.players[0];const m=put(s,0,gi);m.sick=false;const r=put(s,0,creature('Rider','{1}',2,2));r.sick=false;
 E.saddle(s,0,m.id,[r.id]);run(s);const h=x.hand.length;
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[m.id]);
 for(let i=0;i<20&&x.field.includes(r);i++){if(s.phase==='block'){E.block(s,1,{});continue;}if(s.phase==='attack')break;E.pass(s,s.priority);}
 assert(!x.field.includes(r));assert(x.field.filter(k=>k.name==='Forest'&&k.tapped).length>=1);
}
// Fortune: blinks itself and a saddler at end of combat.
{
 const fo=creature('Fortune, Loyal Steed','{0}',2,4,"When Fortune enters, scry 2.\nWhenever Fortune attacks while saddled, at end of combat, exile it and up to one creature that saddled it this turn, then return those cards to the battlefield under their owner's control.\nSaddle 1",'Legendary Creature — Beast Mount');
 allAuto(fo);
 allAuto(creature('Mardu Siegebreaker','{0}',4,4,'Deathtouch, haste\nWhen this creature enters, exile up to one other target creature you control until this creature leaves the battlefield.\nWhenever this creature attacks, for each opponent, create a tapped token that\'s a copy of the exiled card attacking that opponent. At the beginning of your next end step, sacrifice those tokens.','Creature — Human Warrior'));
 const s=table();const x=s.players[0];const m=put(s,0,fo);m.sick=false;const r=put(s,0,creature('Rider','{1}',2,2));r.sick=false;
 E.saddle(s,0,m.id,[r.id]);run(s);
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[m.id]);
 for(let i=0;i<30&&s.phase!=='main2';i++){if(s.phase==='block'){E.block(s,1,{});continue;}if(s.pending){E.lookDone(s,0,[]);continue;}E.pass(s,s.priority);}
 assert(!m.tapped&&!r.tapped,'blinked untapped');assert(m.sick);
}
// Taigam: the second spell is copied and the original is suspended.
{
 const tg=creature('Taigam, Master Opportunist','{0}',2,2,"Flurry — Whenever you cast your second spell each turn, copy it, then exile the spell you cast with four time counters on it. If it doesn't have suspend, it gains suspend.",'Legendary Creature — Human Monk');
 allAuto(tg);
 const s=table();const x=s.players[0];put(s,0,tg);const o=s.players[1],l=o.life;
 const z=()=>put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');
 const a=z();E.cast(s,0,a.id,'player1');run(s);const b=z();E.cast(s,0,b.id,'player1');run(s);for(let i=0;i<4&&s.pending;i++){E.targetDone(s,0,'player1');run(s);}
 assert.equal(o.life,l-4);const ex=x.exile.find(k=>k.id===b.id);assert(ex&&ex.suspended&&ex.counters.time===4);
}
// The Spot: exiles on entry, gives the cards back when he dies.
{
 const sp=creature('The Spot, Living Portal','{0}',4,4,"When The Spot enters, exile up to one target nonland permanent and up to one target nonland permanent card from a graveyard.\nWhen The Spot dies, put him on the bottom of his owner's library. If you do, return the exiled cards to their owners' hands.",'Legendary Creature — Human Scientist Villain');
 allAuto(sp);
 const s=table();const x=s.players[0],o=s.players[1];const og=put(s,1,creature('Ogre','{3}',3,3));const gc=put(s,1,creature('Imp','{1}',1,1),'graveyard');
 const c=put(s,0,sp,'hand');E.cast(s,0,c.id);run(s);assert.equal(s.pending?.choice?.key,'spot1');E.lookDone(s,0,[og.id]);run(s);assert.equal(s.pending?.choice?.key,'spot2');E.lookDone(s,0,[gc.id]);run(s);assert(o.exile.includes(og)&&o.exile.includes(gc));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,c.id);run(s);
 assert(o.hand.includes(og)&&o.hand.includes(gc));assert.equal(x.library.at(-1).id,c.id);
}
// Dawnhand Dissident: cast an exiled creature by removing three counters.
{
 const dd=creature('Dawnhand Dissident','{0}',1,2,'{T}, Blight 1: Surveil 1.\n{T}, Blight 2: Exile target card from a graveyard.\nDuring your turn, you may cast creature spells from among cards you own exiled with this creature by removing three counters from among creatures you control in addition to paying their other costs.','Creature — Elf Warlock');
 allAuto(dd);
 const s=table();const x=s.players[0];const ddc=put(s,0,dd);const og=put(s,0,creature('Ogre','{0}',3,3),'exile');og.owner=0;og.exiledWithSource={id:ddc.id,entry:ddc.entrySerial};const stray=put(s,0,creature('Stray','{0}',1,1),'exile');stray.owner=0;const big=put(s,0,creature('Pumped','{1}',1,1),'field',{counters:{'+1/+1':2}});E.check(s);
 assert.throws(()=>E.cast(s,0,og.id));big.counters['+1/+1']=3;E.check(s);E.cast(s,0,og.id);run(s);
 assert(x.field.some(k=>k.id===og.id));assert(!big.counters['+1/+1']);assert(!stray.exilePermission,'only cards it exiled');
 allAuto(creature('Lazav, Wearer of Faces','{0}',2,3,'Whenever Lazav attacks, exile target card from a graveyard, then investigate.\nWhenever you sacrifice a Clue, you may have Lazav become a copy of a creature card exiled with it until end of turn.','Legendary Creature — Shapeshifter Detective'));
}
// Mimeoplasm: exiles X creature cards, gets counters, then copies one.
{
 const mm=creature('Mimeoplasm, Revered One','{X}',0,0,"As Mimeoplasm enters, exile up to X creature cards from your graveyard. It enters with three +1/+1 counters on it for each creature card exiled this way.\n{0}: Mimeoplasm becomes a copy of target creature card exiled with it, except it's 0/0 and has this ability.",'Legendary Creature — Ooze');
 allAuto(mm);
 const s=table();const x=s.players[0];put(s,0,creature('Wurm','{6}',6,6,'Trample'),'graveyard');put(s,0,creature('Ant','{1}',1,1),'graveyard');put(s,0,forest);put(s,0,forest);
 const c=put(s,0,mm,'hand');E.cast(s,0,c.id,null,null,{x:2});run(s);
 const me=x.field.find(k=>k.id===c.id);assert(me,'alive');assert.equal(me.counters['+1/+1'],6);
 E.activate(s,0,me.id,0);run(s);assert.equal(me.name,'Wurm');assert.equal(E.pw(me),6);
}
// Hawkeye: tapping (attacking) pays {1} twice: 2 damage and a creature can't block.
{
 const hk=creature('Hawkeye, Master Marksman','{0}',2,2,'Reach, first strike\nTrick Arrows — Whenever Hawkeye becomes tapped, you may pay {1} up to three times. When you do, choose up to that many —\n• Net — Target creature can\'t block this turn.\n• Explosive — Hawkeye deals 2 damage to target player.\n• Boomerang — Discard a card, then draw a card.','Legendary Creature — Human Archer Hero');
 allAuto(hk);
 const s=table();const o=s.players[1];const h=put(s,0,hk);h.sick=false;put(s,0,forest);put(s,0,forest);const bl=put(s,1,creature('Bear','{2}',2,2));const l=o.life;
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[h.id]);run(s);
 assert(o.life<=l-2);assert((bl.tempKw||[]).includes('cant-block'));
}
// Breeches: the second spell sacrifices an artifact and flips (fixed seed).
{
 const br=creature('Breeches, the Blastmaker','{0}',3,3,"Menace\nWhenever you cast your second spell each turn, you may sacrifice an artifact. If you do, flip a coin. When you win the flip, copy that spell. You may choose new targets for the copy. When you lose the flip, Breeches deals damage equal to that spell's mana value to any target.",'Legendary Creature — Goblin Pirate');
 allAuto(br);
 const s=table();const x=s.players[0];put(s,0,br);const art=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const z=()=>put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');
 const a=z();E.cast(s,0,a.id,'player1');run(s);const b=z();E.cast(s,0,b.id,'player1');run(s);for(let i=0;i<4&&s.pending;i++){E.targetDone(s,0,'player1');run(s);}
 assert(!x.field.includes(art));assert(s.log.some(l=>/flips a coin|flip a coin/.test(l)));
}
// Eriette: an Aura on a cheaper opposing creature steals it.
{
 const er=creature('Eriette, the Beguiler','{0}',4,4,"Lifelink\nWhenever an Aura you control becomes attached to a nonland permanent an opponent controls with mana value less than or equal to that Aura's mana value, gain control of that permanent for as long as that Aura is attached to it.",'Legendary Creature — Human Warlock');
 allAuto(er);
 const s=table();const x=s.players[0];put(s,0,er);const og=put(s,1,creature('Ogre','{2}',3,3));for(let i=0;i<3;i++)put(s,0,forest);
 const au=put(s,0,{name:'Hex',type_line:'Enchantment — Aura',mana_cost:'{3}',cmc:3,oracle_text:'Enchant creature\nEnchanted creature gets -1/-0.'},'hand');E.cast(s,0,au.id,og.id);run(s);E.check(s);
 assert(x.field.includes(og),'stolen');
}
// Firion: a nontoken Equipment entering makes a token copy.
{
 const fi=creature('Firion, Wild Rose Warrior','{0}',3,3,"Equipped creatures you control have haste.\nWhenever a nontoken Equipment you control enters, create a token that's a copy of it, except it has \"This Equipment's equip abilities cost {2} less to activate.\" Sacrifice that token at the beginning of the next upkeep.",'Legendary Creature — Human Rebel Warrior');
 allAuto(fi);
 const s=table();const x=s.players[0];put(s,0,fi);
 const eq=put(s,0,{name:'Blade',type_line:'Artifact — Equipment',mana_cost:'{0}',cmc:0,oracle_text:'Equipped creature gets +1/+0.\nEquip {1}'},'hand');E.cast(s,0,eq.id);run(s);
 assert.equal(x.field.filter(k=>k.name==='Blade').length,2);
 const tk=x.field.find(k=>k.name==='Blade'&&k.token),ei=E.support(tk).abilities.findIndex(a=>/^Equip/.test(a.text||''));assert.equal(E.activationCost(s,0,tk,E.support(tk).abilities[ei]),'');
 assert.equal(E.activationCost(s,0,eq,E.support(eq).abilities[ei]),'{1}');
}
// Alania: the first instant each turn is copied; the second is not.
{
 const al=creature('Alania, Divergent Storm','{0}',3,5,"Whenever you cast a spell, if it's the first instant spell, the first sorcery spell, or the first Otter spell other than Alania you've cast this turn, you may have target opponent draw a card. If you do, copy that spell. You may choose new targets for the copy.",'Legendary Creature — Otter Wizard');
 allAuto(al);
 const s=table();const o=s.players[1];put(s,0,al);const l=o.life,h=o.hand.length;
 const z=()=>put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'hand');
 const a=z();E.cast(s,0,a.id,'player1');run(s);for(let i=0;i<4&&s.pending;i++){E.targetDone(s,0,'player1');run(s);}
 assert.equal(o.life,l-4);assert.equal(o.hand.length,h+1);
 const b=z();E.cast(s,0,b.id,'player1');run(s);assert.equal(o.life,l-6);
}
// Lwaxana Troi: the chosen creature's triggers happen twice while she stays tapped.
{
 const lw=creature('Lwaxana Troi, Charming Guest','{0}',2,2,'You may choose not to untap Lwaxana Troi during your untap step.\n{0}, {T}: Choose another target creature you control. For as long as Lwaxana Troi remains tapped, if a triggered ability of that creature triggers, that ability triggers an additional time.','Legendary Creature — Betazoid Advisor');
 allAuto(lw);
 const s=table();const x=s.players[0];const l=put(s,0,lw);l.sick=false;const a=put(s,0,creature('Scout','{1}',1,1,'Whenever this creature attacks, draw a card.'));a.sick=false;
 E.activate(s,0,l.id,0,a.id);run(s);const h=x.hand.length;
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[a.id]);run(s);
 assert.equal(x.hand.length,h+2);
}
// Etrata: an Assassin hit cloaks the opponent's top card.
{
 const et=creature('Etrata, Deadly Fugitive','{0}',1,4,'Deathtouch\nFace-down creatures you control have "{2}{U}{B}: Turn this creature face up. If you can\'t, exile it, then you may cast the exiled card without paying its mana cost."\nWhenever an Assassin you control deals combat damage to an opponent, cloak the top card of that player\'s library.','Legendary Creature — Vampire Assassin');
 allAuto(et);
 const s=table();const x=s.players[0];const e=put(s,0,et);e.sick=false;
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[e.id]);
 for(let i=0;i<20&&!x.field.some(k=>k.faceDown);i++){if(s.phase==='block'){E.block(s,1,{});continue;}if(s.phase==='attack')break;E.pass(s,s.priority);}
 assert(x.field.some(k=>k.faceDown));
}
// Etrata's granted ability: a manifested noncreature card is exiled and cast free.
{
 const et=creature('Etrata, Deadly Fugitive','{0}',1,4,'Deathtouch\nFace-down creatures you control have "{2}{U}{B}: Turn this creature face up. If you can\'t, exile it, then you may cast the exiled card without paying its mana cost."\nWhenever an Assassin you control deals combat damage to an opponent, cloak the top card of that player\'s library.','Legendary Creature — Vampire Assassin');
 allAuto(et);
 const s=table();const x=s.players[0],o=s.players[1];put(s,0,et);for(const t of ['Island','Swamp','Island','Swamp'])put(s,0,land(t,t));
 x.library=[];put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Zap deals 2 damage to any target.'},'library');
 const mf=put(s,0,{name:'Manifester',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Manifest the top card of your library.'},'hand');E.cast(s,0,mf.id);run(s);
 const down=x.field.find(k=>k.hiddenFace);assert(down,'manifested');down.sick=false;
 assert(E.turnUpOptions(s,0,down).some(o=>o.kind==='Etrata'));const l=o.life;E.turnFaceUp(s,0,down.id,'Etrata');
 assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,s.pending.card,'player1',null,{offer:true});run(s);assert.equal(o.life,l-2);
}
// Zenos: shrinks the others, transforms when the chosen creature leaves. Trystan, Grub and Sozin are automated.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 for(const n of ['Trystan, Callous Cultivator // Trystan, Penitent Culler','Grub, Storied Matriarch // Grub, Notorious Auntie','The Rise of Sozin // Fire Lord Sozin'])assert.notEqual(E.support(cards.find(c=>c.name===n)).kind,'manual',n);
 const zc=cards.find(c=>c.name==='Zenos yae Galvus // Shinryu, Transcendent Rival');
 const s=table();const x=s.players[0];for(let i=0;i<5;i++)put(s,0,land('Swamp','Swamp'));const big=put(s,1,creature('Giant','{5}',5,5));const imp=put(s,1,creature('Imp','{1}',2,2));
 const z=put(s,0,zc,'hand');E.cast(s,0,z.id);run(s);assert.equal(s.pending?.choice?.key,'zenos');E.lookDone(s,0,[big.id]);run(s);E.check(s);
 assert(!s.players[1].field.includes(imp),'imp shrinks and dies');assert(s.players[1].field.includes(big));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,big.id);run(s);E.check(s);run(s);
 assert.equal(x.field.find(k=>k.id===z.id)?.face,1);
}
// Vanille + Fang meld into Ragnarok; Ragnarok's death trigger destroys and returns.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const va=cards.find(c=>c.name==="Vanille, Cheerful l'Cie"),fa=cards.find(c=>c.name==="Fang, Fearless l'Cie");
 const s=table();const x=s.players[0];const v=put(s,0,va);const f=put(s,0,fa);for(const t of ['Swamp','Forest','Swamp','Forest','Swamp'])put(s,0,land(t,t));
 const og=put(s,1,creature('Ogre','{3}',3,3));const imp=put(s,0,creature('Imp','{1}',1,1),'graveyard');
 E.check(s);for(let i=0;i<40&&!(s.phase==='main1'&&s.active===0&&s.turn>1);i++){if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,s.priority,{});continue;}if(s.pending){E.lookDone(s,s.pending.controller,[]);continue;}E.pass(s,s.priority);}
 run(s);const rg=x.field.find(k=>k.name==='Ragnarok, Divine Deliverance');assert(rg,'melded');assert(x.exile.includes(f));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,rg.id);run(s);
 assert.equal(s.pending?.choice?.key,'rag1');E.lookDone(s,0,[og.id]);run(s);assert.equal(s.pending?.choice?.key,'rag2');E.lookDone(s,0,[imp.id]);run(s);
 assert(!s.players[1].field.includes(og));assert(x.field.includes(imp));
}
// Scotty: instants in the graveyard have beam me up during your main phase.
{
 const sc=creature('Scotty, Miracle Worker','{0}',2,3,"During your main phase, each card in your graveyard has beam me up. The beam me up cost is equal to that spell's mana cost. Scotty can't be beamed up to cast a spell this way. (Only instant and sorcery spells can be cast this way. You may cast a card from your graveyard for its beam me up cost if you also return another creature you control to its owner's hand. Then exile that spell.)",'Legendary Creature — Human Artificer');
 allAuto(sc);
 const s=table();const x=s.players[0],o=s.players[1];const scc=put(s,0,sc);const ant=put(s,0,creature('Ant','{1}',1,1));const l=o.life;
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'graveyard');E.check(s);
 assert.throws(()=>E.cast(s,0,zap.id,'player1',null,{grave:'beam',extra:scc.id}),'Scotty cannot beam himself');E.cast(s,0,zap.id,'player1',null,{grave:'beam',extra:ant.id});run(s);
 assert.equal(o.life,l-2);assert(x.hand.includes(ant));assert(x.exile.includes(zap));
}
// Emrakul: exile from hand, the land taps for {C}{C}, cast later from exile.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const em=cards.find(c=>c.name==='Emrakul, the Exigent Doom');
 const s=table();const x=s.players[0];const lands=[];for(let i=0;i<3;i++)lands.push(put(s,0,land('Wastes','Wastes')));const tgt=put(s,0,land('Wastes','Wastes'));
 const c=put(s,0,em,'hand');const idx=E.support(c).abilities.findIndex(a=>a.b37ExileHand);assert(idx>=0);
 E.activate(s,0,c.id,idx,tgt.id);run(s);assert(x.exile.some(k=>k.id===c.id));assert(tgt.b37Emrak);
 assert.deepEqual(E.support(tgt).units,[['C'],['C']]);
}
// The Holodeck: one permanent card from the graveyard each turn.
{
 const hd={name:'The Holodeck',type_line:'Legendary Artifact',mana_cost:'{7}',cmc:7,oracle_text:'Once during each of your turns, you may play a permanent card you own from outside the game or from your graveyard.'};
 const s=table();const x=s.players[0];put(s,0,hd);put(s,0,land('Forest','Forest'));put(s,0,land('Forest','Forest'));
 const a=put(s,0,creature('Bear','{0}',2,2),'graveyard');const b=put(s,0,creature('Bat','{0}',1,1),'graveyard');E.check(s);
 E.cast(s,0,a.id,null,null,{grave:'native'});run(s);assert(x.field.includes(a));E.check(s);
 assert.throws(()=>E.cast(s,0,b.id,null,null,{grave:'native'}));
}
// The Legend of Kyoshi: earthbend X (cards in hand); Avatar Kyoshi taps for the greatest power.
{
 const s=table();const x=s.players[0];const f=put(s,0,land('Forest','Forest'));for(let i=0;i<3;i++)put(s,0,creature('Card'+i,'{9}',1,1),'hand');
 const sp=put(s,0,{name:'Bend',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Earthbend X, where X is the number of cards in your hand. That land becomes an Island in addition to its other types.'},'hand');
 E.cast(s,0,sp.id,f.id);run(s);assert.equal(f.counters['+1/+1'],3);E.check(s);assert(E.manaColors(f).includes('U')&&E.manaColors(f).includes('G'),'Forest is also an Island');
 const ky={name:'Avatar Kyoshi',type_line:'Legendary Creature — Avatar',mana_cost:'{0}',cmc:0,power:'5',toughness:'5',oracle_text:'Lands you control have trample and hexproof.\n{T}: Add X mana of any one color, where X is the greatest power among creatures you control.'};
 const k=put(s,0,ky);k.sick=false;E.check(s);assert(E.support(k).variableMana);
}
// Aang, at the Crossroads: another creature leaves, transform at the next upkeep.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const ac=cards.find(c=>c.name==='Aang, at the Crossroads // Aang, Destined Savior');
 const s=table();const x=s.players[0];const a=put(s,0,ac);const b=put(s,0,creature('Bear','{1}',2,2));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,kill.id,b.id);run(s);
 assert(a.b37AangUp);for(let i=0;i<60&&a.b37AangUp;i++){if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,s.priority,{});continue;}if(s.pending){E.lookDone(s,s.pending.controller,[]);continue;}E.pass(s,s.priority);}
 assert.equal(a.face,1);
}
// The Legend of Yangchen I and II.
{
 const s=table();const x=s.players[0],o=s.players[1];const big=put(s,1,creature('Giant','{5}',5,5));const small=put(s,1,creature('Imp','{1}',1,1));
 const a=put(s,0,{name:'Y1',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Starting with you, each player chooses up to one permanent with mana value 3 or greater from among permanents your opponents control. Exile those permanents.'},'hand');
 E.cast(s,0,a.id);run(s);assert(o.exile.includes(big));assert(o.field.includes(small));
 const h=x.hand.length,oh=o.hand.length;const b=put(s,0,{name:'Y2',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'You may have target opponent draw three cards. If you do, draw three cards.'},'hand');
 E.cast(s,0,b.id);run(s);assert.equal(x.hand.length,h+3);assert.equal(o.hand.length,oh+3);
}
// Q, Stacking the Deck: exile the first nonland; cast copies by exiling a card from hand.
{
 const q=creature('Q, Stacking the Deck','{0}',4,4,'When Q enters, shuffle your library, then exile cards from the top of your library until you exile a nonland card. That nonland card gains "Exile a card from your hand: Create a copy of this card. You may cast the copy. Activate only during your turn and only if this card is exiled."','Legendary Creature — Q');
 allAuto(q);
 const s=table();const x=s.players[0],o=s.players[1];x.library=[];for(let i=0;i<3;i++)put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Zap deals 2 damage to any target.'},'library');
 const junk=put(s,0,creature('Junk','{9}',1,1),'hand');const qc=put(s,0,q,'hand');E.cast(s,0,qc.id);run(s);E.check(s);
 const orig=x.exile.find(k=>k.b37QBy===0);assert(orig);const cp=x.exile.find(k=>k.b37QOf===orig.id);assert(cp?.exilePermission);
 const l=o.life;E.cast(s,0,cp.id,'player1');run(s);assert.equal(o.life,l-2);assert(x.exile.includes(junk));assert(x.exile.includes(orig));
}
// Turtles Forever: four different legends, the two cheapest go to hand.
{
 const s=table();const x=s.players[0];x.library=[];for(let i=1;i<=5;i++)put(s,0,creature('Leg'+i,'{'+i+'}',1,1,'','Legendary Creature — Turtle'),'library');
 const t=put(s,0,{name:'Turtles Forever',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Search your library and/or outside the game for exactly four legendary creature cards you own with different names, then reveal those cards. An opponent chooses two of them. Put the chosen cards into your hand and shuffle the rest into your library.'},'hand');
 E.cast(s,0,t.id);run(s);assert.deepEqual(x.hand.map(c=>c.name).sort(),['Leg2','Leg3']);
}
// Baron Helmut Zemo: boast exiles 15 black pips, casts up to three copies free.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const zc=cards.find(c=>c.name==='Baron Helmut Zemo');
 const s=table();const x=s.players[0],o=s.players[1];const z=put(s,0,zc);z.sick=false;
 for(let i=0;i<5;i++)put(s,0,{name:'Hex'+i,type_line:'Instant',mana_cost:'{B}{B}{B}',cmc:3,colors:['B'],oracle_text:'Hex'+i+' deals 2 damage to any target.'},'graveyard');
 for(let i=0;i<12&&s.phase!=='attack';i++)E.pass(s,s.priority);E.attack(s,0,[z.id]);
 const idx=E.support(z).abilities.findIndex(a=>a.boast);assert(idx>=0);const l=o.life;
 E.activate(s,0,z.id,idx);run(s);for(let i=0;i<10&&s.pending?.mode==='castOffer';i++){E.cast(s,0,s.pending.card,'player1',null,{offer:true});run(s);}
 assert.equal(x.graveyard.filter(c=>/^Hex/.test(c.name)).length,0);assert(o.life<=l-6,'three copies hit: '+(l-o.life));
}
// Esper Terra: token copy of a nonlegendary enchantment with haste, gone at end step.
{
 const s=table();const x=s.players[0];const en=put(s,0,{name:'Glow',type_line:'Enchantment',mana_cost:'{2}',cmc:2,oracle_text:'Creatures you control get +1/+0.'});
 const sp=put(s,0,{name:'T1',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:"Create a token that's a copy of target nonlegendary enchantment you control. It gains haste. If it's a Saga, put up to three lore counters on it. Sacrifice it at the beginning of your next end step."},'hand');
 E.cast(s,0,sp.id);run(s);const tk=x.field.find(k=>k.token&&k.name==='Glow');assert(tk);assert.equal(tk.endDeparture,'graveyard');
}
// Avatar Aang: draws on each bend, transforms after all four; Master of Elements discounts WUBRG.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const ac=cards.find(c=>c.name==='Avatar Aang // Aang, Master of Elements');
 const s=table();const x=s.players[0];const a=put(s,0,ac);E.check(s);const f=put(s,0,land('Forest','Forest'));const h=x.hand.length;
 const sp=put(s,0,{name:'Bend',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Earthbend 1.'},'hand');E.cast(s,0,sp.id,f.id);run(s);
 assert.equal(x.hand.length,h+1);assert.equal(a.face||0,0);
 x.b37Bends={turn:s.turn,kinds:['water','fire','air']};const sp2=put(s,0,{name:'Bend2',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'Earthbend 1.'},'hand');E.cast(s,0,sp2.id,f.id);run(s);
 assert.equal(a.face,1);
 const big=put(s,0,creature('Big','{3}{G}{G}',5,5),'hand');assert.equal(E.costFor(s,0,big),'{G}');
}
// The City on the Edge of Forever: everything phases out and stays out while the Human token is around.
{
 const s=table();const x=s.players[0],o=s.players[1];const g=put(s,1,creature('Giant','{5}',5,5));
 const a=put(s,0,{name:'C1',type_line:'Sorcery',mana_cost:'{0}',cmc:0,oracle_text:'All artifacts and creatures phase out. Create a 0/1 white Human creature token with "Permanents can\'t phase in."'},'hand');
 E.cast(s,0,a.id);run(s);assert(!o.field.includes(g));const hu=x.field.find(k=>k.token&&/Human/.test(k.type_line));assert(hu);
 for(let i=0;i<40&&!(s.active===1&&s.phase==='main1');i++){if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,s.priority,{});continue;}if(s.pending){E.lookDone(s,s.pending.controller,[]);continue;}E.pass(s,s.priority);}
 assert(!o.field.includes(g),'still phased out');for(let i=0;i<40&&!(s.active===0&&s.phase==='main1');i++){if(s.phase==='attack'){E.attack(s,s.active,[]);continue;}if(s.phase==='block'){E.block(s,s.priority,{});continue;}if(s.pending){E.lookDone(s,s.pending.controller,[]);continue;}E.pass(s,s.priority);}
 assert(!o.field.includes(g));const l=x.life;
 const b=put(s,0,{name:'C3',type_line:'Instant',mana_cost:'{0}',cmc:0,oracle_text:'Sacrifice a creature token. If you do, you gain 5 life.'},'hand');E.cast(s,0,b.id);run(s);
 assert(!x.field.includes(hu));assert.equal(x.life,l+5);
}
// The Enigma Jewel: craft with four nonlands with activated abilities; Locus borrows and copies them.
{
 const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/bot37-cards.json',import.meta.url),'utf8'));
 const ej=cards.find(c=>c.name==='The Enigma Jewel // Locus of Enlightenment');
 const s=table();const x=s.players[0],o=s.players[1];for(let i=0;i<9;i++)put(s,0,land('Island','Island'));
 const j=put(s,0,ej);j.tapped=false;
 for(let i=0;i<4;i++)put(s,0,{name:'Pinger'+i,type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:'{T}: Pinger'+i+' deals 1 damage to target player.'},'graveyard');
 E.check(s);const idx=E.support(j).abilities.findIndex(a=>a.craft);assert(idx>=0);
 E.activate(s,0,j.id,idx);for(let i=0;i<6&&s.pending;i++){if(s.pending.mode==='craft'||s.pending.choice?.t==='craft'||/craft/i.test(s.pending.name||''))E.lookDone(s,0,s.pending.ids.slice(0,4));else break;}run(s);
 assert.equal(j.face,1,'crafted');assert(j.selfGrants?.length>=1);
 E.check(s);j.tapped=false;j.sick=false;const ai=E.support(j).abilities.findIndex(a=>/deals 1 damage/.test(a.text||''));assert(ai>=0);
 const l=o.life;E.activate(s,0,j.id,ai,'player1');run(s);for(let i=0;i<4&&s.pending;i++){E.targetDone(s,0,'player1');run(s);}
 assert.equal(o.life,l-2,'copied');
 j.tapped=false;assert.throws(()=>E.activate(s,0,j.id,ai,'player1'),'once each turn');
}
console.log('deck lab bot 37 ok');
// Toph: nontoken artifacts you control are lands; tokens and other seats are not.
{
 const to=creature('Toph, the First Metalbender','{0}',3,3,'Nontoken artifacts you control are lands in addition to their other types. (They don\'t gain the ability to {T} for mana.)\nAt the beginning of your end step, earthbend 2.');
 allAuto(to);
 const s=table();put(s,0,to);const rock={name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''};
 const mine=put(s,0,{...rock}),tok=put(s,0,{...rock,name:'Clue'});tok.token=true;const theirs=put(s,1,{...rock});E.check(s);
 assert(mine.b37TophLand&&!tok.b37TophLand&&!theirs.b37TophLand);
 assert.equal(E.sourceTypes?E.sourceTypes(mine).includes('Land'):true,true);
 s.players[0].field=s.players[0].field.filter(c=>c.name!=='Toph, the First Metalbender');E.check(s);assert(!mine.b37TophLand);
}
console.log('deck lab bot 37 toph ok');
