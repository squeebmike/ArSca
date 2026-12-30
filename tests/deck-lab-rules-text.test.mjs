import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
// STEP 3 (2026-12-04): cards run automatically from their rules text -- keywords, removal, tokens, card draw,
// counterspells -- and only when every line is understood.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island'),plains=land('Plains','Plains'),swamp=land('Swamp','Swamp');
const creature=(name,cost,p,t,text='')=>({name,type_line:'Creature — Test',mana_cost:cost,power:String(p),toughness:String(t),cmc:cost.match(/\{/g).length,oracle_text:text});
const spell=(name,cost,text,type='Instant')=>({name,type_line:type,mana_cost:cost,cmc:cost.match(/\{/g).length,oracle_text:text});
const kind=c=>E.support(c).kind;

// Reading cards.
assert.deepEqual(E.support(creature('Serra Angel','{3}{W}{W}',4,4,'Flying, vigilance')).kw,['flying','vigilance']);
assert.deepEqual(E.support(creature('Vampire Nighthawk','{1}{B}{B}',2,3,'Flying\nDeathtouch\nLifelink')).kw,['flying','deathtouch','lifelink']);
assert.deepEqual(E.support(creature('Elvish Visionary','{1}{G}',1,1,'When this creature enters, draw a card.')).etb,[{t:'draw',n:1}]);
assert.equal(kind(creature('Prodigal Pyromancer','{2}{R}',1,1,'{T}: Prodigal Pyromancer deals 1 damage to any target.')),'creature','an activated ability built from known effects is automated');
assert.equal(kind(creature('Tapper','{1}{W}',1,1,'{T}: Tap target creature.')),'creature','tapping is understood');
assert.equal(kind(creature('Exchange test','{1}{W}',1,1,'{T}: Exchange control of two target lands you don’t control.')),'manual','unknown ability effects are not guessed');
assert.equal(kind(creature('Knight','{1}{W}',2,2,'First strike (This creature deals combat damage before creatures without first strike.)')),'creature','reminder text is ignored');
assert.equal(kind(creature('Tarmogoyf','{1}{G}','*','1+*')),'manual');
assert.equal(kind(spell('Doom Blade','{1}{B}','Destroy target nonblack creature.')),'spell','color restrictions are understood');assert.equal(kind(spell('Odd Blade','{1}{B}','Destroy target creature with an even mana value.')),'manual','unknown restrictions stay manual');
assert.deepEqual(E.support(spell('Murder','{1}{B}{B}','Destroy target creature.')),{kind:'spell',instant:true,target:'creature',effects:[{t:'destroy'}],kw:[],abilities:[]});
assert.equal(E.support(spell('Removal','{1}{B}','Destroy target creature you don\'t control.')).target,'creature-opp');
assert.equal(E.support(spell('Divination','{2}{U}','Draw two cards.','Sorcery')).instant,false);
assert.deepEqual(E.support(spell('Raise the Alarm','{1}{W}','Create two 1/1 white Soldier creature tokens.')).effects[0],{t:'tokens',n:2,p:1,q:1,kw:[],name:'Soldier',color:'white'});
assert.equal(E.support(spell('Counterspell','{U}{U}','Counter target spell.')).target,'spell');
assert.deepEqual(E.support({name:'Breeding Pool',type_line:'Land — Forest Island',mana_cost:'',oracle_text:"({T}: Add {G} or {U}.)\nAs Breeding Pool enters, you may pay 2 life. If you don't, it enters tapped."}).colors.sort(),['G','U']);
assert.equal(E.support({name:'Thornwood Falls',type_line:'Land',mana_cost:'',oracle_text:'Thornwood Falls enters the battlefield tapped.\nWhen Thornwood Falls enters the battlefield, you gain 1 life.\n{T}: Add {G} or {U}.'}).tapped,true);
assert.equal(kind({name:'Misty Rainforest',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life, Sacrifice Misty Rainforest: Search your library for a Forest or Island card, put it onto the battlefield, then shuffle.'}),'land');

// A table with two players and nothing in play.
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
const fight=(s,att,blocks)=>{toCombat(s);E.attack(s,s.active,att.map(c=>c.id));both(s);E.block(s,1-s.active,blocks);both(s);if(s.phase==='first-strike-priority'&&!s.pending)both(s);};

// Flying, reach, menace, defender, haste, vigilance.
{const s=table();const angel=put(s,0,creature('Serra Angel','{3}{W}{W}',4,4,'Flying, vigilance')),bear=put(s,1,creature('Bear','{1}{G}',2,2)),spider=put(s,1,creature('Spider','{1}{G}',1,4,'Reach'));
 toCombat(s);E.attack(s,0,[angel.id]);assert.equal(angel.tapped,false,'vigilance');both(s);
 assert.throws(()=>E.block(s,1,{[angel.id]:bear.id}),/flying/);E.block(s,1,{[angel.id]:spider.id});both(s);assert.equal(s.players[1].life,20);assert(s.players[1].graveyard.some(c=>c.id===spider.id));}
{const s=table();const brute=put(s,0,creature('Brute','{1}{R}',3,3,'Menace')),a=put(s,1,creature('A','{G}',1,1)),b=put(s,1,creature('B','{G}',1,1));
 toCombat(s);E.attack(s,0,[brute.id]);both(s);assert.throws(()=>E.block(s,1,{[brute.id]:a.id}),/menace/);E.block(s,1,{[brute.id]:[a.id,b.id]});both(s);assert.equal(s.players[1].graveyard.length,2);}
{const s=table();const wall=put(s,0,creature('Wall','{1}{W}',0,5,'Defender')),hasty=put(s,0,creature('Raider','{R}',2,1,'Haste'),'field',{sick:true}),slow=put(s,0,creature('Slow','{R}',2,1),'field',{sick:true});
 assert.equal(E.canAttack(wall),false);assert.equal(E.canAttack(hasty),true);assert.equal(E.canAttack(slow),false);}

// First strike, double strike, trample, deathtouch, lifelink, indestructible.
{const s=table();const knight=put(s,0,creature('Knight','{1}{W}',2,2,'First strike')),bear=put(s,1,creature('Bear','{1}{G}',2,2));
 fight(s,[knight],{[knight.id]:bear.id});assert(s.players[0].field.includes(knight),'first strike kills the blocker before it deals damage');assert.equal(knight.damage,0);}
{const s=table();const ds=put(s,0,creature('Twin','{1}{R}',2,2,'Double strike'));fight(s,[ds],{});assert.equal(s.players[1].life,16);}
{const s=table();const t=put(s,0,creature('Trampler','{4}{G}',6,6,'Trample')),b=put(s,1,creature('Bear','{1}{G}',2,2));fight(s,[t],{[t.id]:b.id});assert.equal(s.players[1].life,16,'excess over lethal tramples over');}
{const s=table();const t=put(s,0,creature('Snake','{G}',1,1,'Deathtouch, trample')),b=put(s,1,creature('Giant','{4}{G}',5,5));t.boost=2;fight(s,[t],{[t.id]:b.id});assert.equal(s.players[1].life,18,'deathtouch + trample: 1 is lethal');assert(s.players[1].graveyard.some(c=>c.id===b.id));}
{const s=table();const v=put(s,0,creature('Nighthawk','{1}{B}{B}',2,3,'Flying\nLifelink'));fight(s,[v],{});assert.equal(s.players[0].life,22);assert.equal(s.players[1].life,18);}
{const s=table();const g=put(s,0,creature('Guardian','{3}{W}',2,2,'Indestructible')),b=put(s,1,creature('Ogre','{2}{R}',5,5));fight(s,[g],{[g.id]:b.id});assert(s.players[0].field.includes(g));}

// Spells: removal, pump with keywords, tokens, draw, counterspell, fizzle, hexproof, sorcery timing.
{const s=table();lands(s,0,swamp,3);const bear=put(s,1,creature('Bear','{1}{G}',2,2)),murder=put(s,0,spell('Murder','{1}{B}{B}','Destroy target creature.'),'hand');
 E.cast(s,0,murder.id,bear.id);both(s);assert(s.players[1].graveyard.some(c=>c.id===bear.id));assert(s.players[0].graveyard.some(c=>c.id===murder.id));}
{const s=table();lands(s,0,island,2);lands(s,1,island,2);const bear=put(s,1,creature('Hexbear','{1}{G}',2,2,'Hexproof')),bounce=put(s,0,spell('Unsummon','{U}','Return target creature to its owner\'s hand.'),'hand');
 assert.deepEqual(E.targets(s,0,bounce),[]);assert.throws(()=>E.cast(s,0,bounce.id,bear.id),/legal target/);}
{const s=table();lands(s,0,plains,2);const r=put(s,0,spell('Raise the Alarm','{1}{W}','Create two 1/1 white Soldier creature tokens.'),'hand');E.cast(s,0,r.id,null);both(s);
 const tokens=s.players[0].field.filter(c=>c.token);assert.equal(tokens.length,2);assert.equal(E.support(tokens[0]).kind,'creature');assert.equal(tokens[0].sick,true);}
{const s=table();lands(s,0,island,3);const d=put(s,0,spell('Divination','{2}{U}','Draw two cards.','Sorcery'),'hand');s.active=1;s.priority=0;assert.equal(E.canCastNow(s,0,d),false);s.active=0;E.cast(s,0,d.id,null);both(s);assert.equal(s.players[0].hand.length,2);}
{const s=table();lands(s,0,mountain,1);lands(s,1,island,2);const bear=put(s,1,creature('Bear','{1}{G}',2,2)),bolt=put(s,0,spell('Lightning Bolt','{R}','Lightning Bolt deals 3 damage to any target.'),'hand'),cs=put(s,1,spell('Counterspell','{U}{U}','Counter target spell.'),'hand');
 E.cast(s,0,bolt.id,bear.id);E.pass(s,0);assert.deepEqual(E.targets(s,1,cs),[bolt.id]);E.cast(s,1,cs.id,bolt.id);both(s);assert(s.players[0].graveyard.some(c=>c.id===bolt.id));assert.equal(bear.damage,0);assert.equal(s.stack.length,0);}
{const s=table();lands(s,0,forest,1);lands(s,1,island,1);const bear=put(s,0,creature('Bear','{1}{G}',2,2)),growth=put(s,0,spell('Giant Growth','{G}','Target creature gets +3/+3 until end of turn.'),'hand'),u=put(s,1,spell('Unsummon','{U}','Return target creature to its owner\'s hand.'),'hand');
 E.cast(s,0,growth.id,bear.id);E.pass(s,0);E.cast(s,1,u.id,bear.id);both(s);assert(s.players[0].hand.some(c=>c.id===bear.id));both(s);assert(/does not resolve/.test(s.log.join(' ')),'a spell whose target left fizzles');}
{const s=table();lands(s,0,forest,1);const bear=put(s,0,creature('Bear','{1}{G}',2,3)),p=put(s,0,spell('Pump','{G}','Target creature gets +2/+0 until end of turn and gains trample until end of turn.'),'hand');
 E.cast(s,0,p.id,bear.id);both(s);assert.equal(E.pw(bear),4);assert.equal(E.tg(bear),3);assert(E.has(bear,'trample'));while(s.active===0){if(s.phase==='attack')E.attack(s,0,[]);else both(s);}assert(!E.has(bear,'trample'),'until end of turn');assert.equal(E.pw(bear),2);}

// Dual lands pay either color; the search backs out of a bad first choice.
{const dual={name:'Grove',type_line:'Land — Forest Island',mana_cost:'',oracle_text:'({T}: Add {G} or {U}.)'};
 const x={field:[{...dual,id:'d',tapped:false},{...forest,id:'f',tapped:false}]};assert.deepEqual(E.payment(x,'{G}{U}').sort(),['d','f']);assert.equal(E.payment(x,'{U}{U}'),null);}

// A full automated game with keyword creatures and spells on both sides ends, and every card stays accounted for.
for(const skill of ['learner','regular','practiced']){
 let seed=97;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 const blue=[...Array(24).fill(island),...Array(16).fill(creature('Wind Drake','{2}{U}',2,2,'Flying')),...Array(8).fill(spell('Counterspell','{U}{U}','Counter target spell.')),...Array(6).fill(spell('Divination','{2}{U}','Draw two cards.','Sorcery')),...Array(6).fill(creature('Wall','{1}{U}',0,4,'Defender'))];
 const red=[...Array(24).fill(mountain),...Array(16).fill(creature('Raider','{1}{R}',2,1,'Haste')),...Array(8).fill(spell('Lightning Bolt','{R}','Lightning Bolt deals 3 damage to any target.')),...Array(6).fill(creature('Brute','{2}{R}',3,3,'Menace, trample')),...Array(6).fill(spell('Hordes','{2}{R}','Create two 1/1 red Goblin creature tokens with haste.','Sorcery'))];
 const m=E.create([blue,red],{mode:'bot',skill,random});E.keep(m,0);let steps=0;const cards=()=>m.players.flatMap(p=>['hand','library','field','graveyard','exile'].flatMap(z=>p[z])).concat(m.stack.map(t=>t.card)).filter(c=>!c.token);
 while(!m.result&&steps++<4000){
  if(E.bot(m))continue;const me=m.players[0];
  if(m.phase==='attack')E.attack(m,0,me.field.filter(c=>E.canAttack(c)).map(c=>c.id));
  else if(m.phase==='block')E.block(m,0,{});
  else if(m.phase==='discard')E.discard(m,0,me.hand[0].id);
  else{const l=me.hand.find(c=>kind(c)==='land'),c=me.hand.find(c=>kind(c)==='creature'&&E.payment(me,c.mana_cost));
   if(m.active===0&&['main1','main2'].includes(m.phase)&&!m.stack.length&&l&&!me.landPlayed)E.land(m,0,l.id);else if(m.active===0&&['main1','main2'].includes(m.phase)&&!m.stack.length&&c)E.cast(m,0,c.id);else E.pass(m,0);}
  assert.equal(cards().length,120);assert.equal(new Set(cards().map(c=>c.id)).size,120);
 }
 assert(m.result,skill+' keyword match ends');const log=m.log.join('\n');console.log(skill+': '+m.turn+' turns; '+m.result.reason);
}
// KEYWORD UPGRADE: prowess, ward, toxic, evasion lines, must-attack, can't be countered, mana creatures, any-color
// lands, landfall, and Scryfall's keyword list as a second check.
assert.equal(kind({...creature('Smith','{1}{W}',2,2,'Flying'),keywords:['Flying','Plot']}),'manual','a keyword Scryfall lists but we do not handle keeps the card manual');
assert.equal(E.support({...creature('Odd','{1}{W}',2,2,'Flying\nWhenever you gain life, open an Attraction.')}).line,'Whenever you gain life, open an Attraction.','the unread line is reported');
{const s=table();lands(s,0,mountain,2);const monk=put(s,0,creature('Monk','{1}{R}',1,2,'Prowess')),bolt=put(s,0,spell('Bolt','{R}','Bolt deals 3 damage to any target.'),'hand');E.cast(s,0,bolt.id,'player1');assert.equal(E.pw(monk),2);both(s);assert.equal(s.players[1].life,17);}
{const s=table();lands(s,0,mountain,2);const warded=put(s,1,creature('Warded','{2}{G}',2,2,'Ward {2}')),shock=put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand');
 assert.equal(E.costFor(s,0,shock,warded.id),'{R}{2}');assert.throws(()=>E.cast(s,0,shock.id,warded.id),/Ward/);lands(s,0,mountain,1);E.cast(s,0,shock.id,warded.id);both(s);assert(s.players[1].graveyard.some(c=>c.id===warded.id));}
{const s=table();const rat=put(s,0,creature('Rat','{B}',1,1,'Toxic 2'));for(let i=0;i<5;i++){fight(s,[rat],{});while(s.active===0&&!s.result){if(s.phase==='attack')E.attack(s,0,[]);else both(s);}while(s.active===1&&!s.result){if(s.phase==='attack')E.attack(s,1,[]);else if(s.phase==='block')E.block(s,0,{});else both(s);}}
 assert.equal(s.players[1].poison,10);assert.equal(s.result.reason,'Ten poison counters');}
{const s=table();const rogue=put(s,0,creature('Rogue','{1}{U}',2,1,"Rogue can't be blocked.")),lout=put(s,0,creature('Lout','{1}{R}',3,1,"Lout can't block.")),big=put(s,0,creature('Big','{2}{G}',3,3,"Big can't be blocked by creatures with power 2 or less.")),bear=put(s,1,creature('Bear','{1}{G}',2,2));
 assert.equal(E.canBlock(bear,rogue),false);assert.equal(E.canBlock(lout),false);assert.equal(E.canBlock(bear,big),false);}
{const s=table();const brute=put(s,0,creature('Brute','{1}{R}',3,1,'Brute attacks each combat if able.')),other=put(s,0,creature('Bear','{1}{G}',2,2));toCombat(s);assert.throws(()=>E.attack(s,0,[other.id]),/attacks each combat/);E.attack(s,0,[brute.id,other.id]);}
{const s=table();lands(s,0,island,2);lands(s,1,island,2);const ox=put(s,1,creature('Ox','{2}{G}',3,3,"This spell can't be countered.".replace('This spell','Ox')),'hand'),cs=put(s,0,spell('Counterspell','{U}{U}','Counter target spell.'),'hand');
 s.active=1;s.priority=1;lands(s,1,forest,3);E.cast(s,1,ox.id,null);E.pass(s,1);E.cast(s,0,cs.id,ox.id);both(s);assert.equal(s.stack.at(-1).card.id,ox.id,'still on the stack');both(s);assert(s.players[1].field.some(c=>c.id===ox.id));}
{const s=table();lands(s,0,forest,1);const elf=put(s,0,creature('Elves','{G}',1,1,'{T}: Add {G}.')),bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');assert.deepEqual(E.payment(s.players[0],'{1}{G}').sort(),[elf.id,s.players[0].field[0].id].sort());
 elf.sick=true;assert.equal(E.payment(s.players[0],'{1}{G}'),null,'summoning-sick creatures cannot tap for mana');}
assert.deepEqual(E.support({name:'Prism',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast creature spells.'}).kind,'manual','restricted mana stays manual');
assert.deepEqual(E.support({name:'City',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add one mana of any color.'}).colors,['W','U','B','R','G']);
{const s=table();const cat=put(s,0,creature('Cat','{1}{G}',2,2,'Landfall — Whenever a land you control enters, Cat gets +2/+2 until end of turn.')),f=put(s,0,forest,'hand');E.land(s,0,f.id);assert.equal(E.pw(cat),2,'landfall uses the stack');both(s);assert.equal(E.pw(cat),4);assert.equal(E.tg(cat),4);}
// KEYWORDS, BATCH 2: scry/surveil (pick screen), mill, cycling, activated abilities, flashback, dies triggers,
// "whenever you gain life" counters, enters with counters.
{const s=table();lands(s,0,island,1);for(let i=0;i<3;i++)put(s,0,{...forest,name:'Top'+i},'library');const opt=put(s,0,spell('Opt','{U}','Scry 1.\nDraw a card.'),'hand');const top=s.players[0].library[0];
 E.cast(s,0,opt.id,null);both(s);assert.equal(s.pending.kind,'look');assert.deepEqual(s.pending.ids,[top.id]);assert.throws(()=>E.pass(s,0),/by hand|first/);
 const before=s.players[0].hand.length;E.lookDone(s,0,[top.id]);assert.equal(s.players[0].library.at(-1).id,top.id,'scried to the bottom');assert.equal(s.players[0].hand.length,before+1,'then the rest of the spell (draw) happens');assert.equal(s.pending,null);}
{const s=table();s.active=1;s.priority=1;lands(s,1,island,2);const sv=put(s,1,spell('Peek','{1}{U}','Surveil 2.','Sorcery'),'hand');s.players[1].library=[];for(let i=0;i<2;i++)put(s,1,{...creature('Huge','{7}{G}',9,9),cmc:8},'library');
 E.cast(s,1,sv.id,null);E.pass(s,1);E.pass(s,0);assert(!s.pending,'the practice opponent chooses on its own');assert.equal(s.players[1].graveyard.filter(c=>c.name==='Huge').length,2);}
{const s=table();lands(s,0,island,2);for(let i=0;i<5;i++)put(s,1,forest,'library');const m=put(s,0,spell('Mill','{1}{U}','Target player mills three cards.','Sorcery'),'hand');E.cast(s,0,m.id,'player1');both(s);assert.equal(s.players[1].graveyard.length,3);}
{const s=table();lands(s,0,forest,2);put(s,0,forest,'library');const cy=put(s,0,{...creature('Big','{5}{G}',6,6,'Cycling {2}'),cmc:6},'hand');assert.equal(E.support(cy).kind,'creature');
 E.cycle(s,0,cy.id);assert(s.players[0].graveyard.some(c=>c.id===cy.id));assert.equal(s.players[0].hand.length,1);}
{const s=table();lands(s,0,forest,2);const pinger=put(s,0,creature('Pinger','{1}{R}',1,1,'{T}: Pinger deals 1 damage to any target.')),pumper=put(s,0,creature('Shade','{1}{B}',1,1,'{G}: Shade gets +1/+1 until end of turn.'));
 assert(E.canActivate(s,0,pinger,0));E.activate(s,0,pinger.id,0,'player1');assert(pinger.tapped);both(s);assert.equal(s.players[1].life,19);assert.equal(E.canActivate(s,0,pinger,0),false,'already tapped');
 E.activate(s,0,pumper.id,0);E.activate(s,0,pumper.id,0);both(s);both(s);assert.equal(E.pw(pumper),3);
 const sick=put(s,0,creature('New','{1}{R}',1,1,'{T}: New deals 1 damage to any target.'));sick.sick=true;assert.equal(E.canActivate(s,0,sick,0),false,'summoning sickness stops {T} abilities');}
{const s=table();lands(s,0,mountain,4);const fb=put(s,0,spell('Flame','{R}','Flame deals 2 damage to any target.\nFlashback {3}{R}'),'graveyard');assert.equal(E.support(fb).flashback,'{3}{R}');
 E.cast(s,0,fb.id,'player1',null,{flashback:true});both(s);assert.equal(s.players[1].life,18);assert(s.players[0].exile.some(c=>c.id===fb.id),'flashback exiles it');}
{const s=table();for(let i=0;i<3;i++)put(s,0,forest,'library');const d=put(s,0,creature('Thopter','{1}{U}',1,1,'When Thopter dies, draw a card.')),b=put(s,1,creature('Ogre','{2}{R}',3,3));
 toCombat(s);E.attack(s,0,[d.id]);both(s);E.block(s,1,{[d.id]:b.id});both(s);assert(s.players[0].graveyard.some(c=>c.id===d.id));assert.equal(s.players[0].hand.length,1);}
{const s=table();lands(s,0,plains,2);const cat=put(s,0,creature('Pridemate','{1}{W}',2,2,'Whenever you gain life, put a +1/+1 counter on Pridemate.')),h=put(s,0,spell('Heal','{1}{W}','You gain 3 life.'),'hand');E.cast(s,0,h.id,null);both(s);assert.equal(E.pw(cat),3);}
{const s=table();lands(s,0,forest,2);const g=put(s,0,creature('Grower','{1}{G}',0,0,'Grower enters with two +1/+1 counters on it.'),'hand');E.cast(s,0,g.id,null);both(s);assert(s.players[0].field.some(c=>c.id===g.id));assert.equal(E.tg(g),2);}
// FOUNDATIONS, BATCH 1: targeted "enters" triggers, lords and anthems, artifacts and enchantments, removal for other
// permanent types, "gets +N/+N and gains …", raid, "another creature enters" and attack triggers.
{const s=table();lands(s,0,island,3);const foe=put(s,1,creature('Ogre','{2}{R}',3,3));const w=put(s,0,creature('Waverider','{2}{U}',2,2,'When Waverider enters, return target creature an opponent controls to its owner\'s hand.'),'hand');
 assert.equal(kind(w),'creature');E.cast(s,0,w.id,null);both(s);assert.equal(s.pending.kind,'target');assert.deepEqual(s.pending.ids,[foe.id]);
 assert.throws(()=>E.pass(s,0),/first/);assert.throws(()=>E.targetDone(s,0,w.id),/highlighted/);E.targetDone(s,0,foe.id);assert.equal(s.stack.length,1);both(s);assert(s.players[1].hand.some(c=>c.id===foe.id),'bounced');}
{const s=table();lands(s,0,island,3);const w=put(s,0,creature('Waverider','{2}{U}',2,2,'When Waverider enters, return target creature an opponent controls to its owner\'s hand.'),'hand');E.cast(s,0,w.id,null);both(s);assert(!s.pending,'no legal target: nothing to choose');}
{const s=table();s.active=1;s.priority=1;lands(s,1,mountain,3);const mine=put(s,0,creature('Bear','{1}{G}',2,2));put(s,0,creature('Wall','{1}{G}',0,5));const pyro=put(s,1,creature('Pyro','{2}{R}',2,1,'When Pyro enters, Pyro deals 2 damage to any target.'),'hand');
 assert(E.bot(s));assert(E.bot(s));E.pass(s,0);assert.equal(s.stack.at(-1).target,mine.id,'the practice opponent aims at a creature it can kill');assert(E.bot(s));E.pass(s,0);assert(s.players[0].graveyard.some(c=>c.id===mine.id));}
{const s=table();lands(s,0,forest,2);const lord=put(s,0,creature('Elf Lord','{1}{G}',2,2,'Other Elf creatures you control get +1/+1.')),elf=put(s,0,{...creature('Elf','{G}',1,1),type_line:'Creature — Elf Warrior'},'hand'),bear=put(s,0,creature('Bear','{1}{G}',2,2));
 E.cast(s,0,elf.id,null);both(s);assert.equal(E.pw(elf),2);assert.equal(E.pw(lord),2,'"other": not itself');assert.equal(E.pw(bear),2,'not an Elf');
 const s2=table();lands(s2,0,plains,3);const b2=put(s2,0,creature('Bear','{1}{G}',2,2));const anthem=put(s2,0,{name:'Anthem',type_line:'Enchantment',mana_cost:'{2}{W}',cmc:3,oracle_text:'Creatures you control get +1/+1 and have vigilance.'},'hand');
 assert.equal(kind(anthem),'permanent');assert.equal(E.canCastNow(s2,0,anthem),true);E.cast(s2,0,anthem.id,null);both(s2);assert.equal(E.pw(b2),3);assert(E.has(b2,'vigilance'));}
{const s=table();lands(s,0,forest,2);const rock=put(s,0,{name:'Mind Stone',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'{T}: Add {C}.'},'hand');E.cast(s,0,rock.id,null);both(s);assert.deepEqual(E.manaColors(rock),['C'],'a mana rock taps right away');}
{const s=table();lands(s,0,plains,2);const ench=put(s,1,{name:'Shrine',type_line:'Enchantment',mana_cost:'{W}',cmc:1,oracle_text:''});const x=put(s,0,spell('Purge','{1}{W}','Exile target creature or enchantment.'),'hand');
 assert.deepEqual(E.targets(s,0,x),[ench.id]);E.cast(s,0,x.id,ench.id);both(s);assert(s.players[1].exile.some(c=>c.id===ench.id));}
{const s=table();lands(s,0,mountain,1);const b=put(s,0,creature('Bear','{1}{G}',2,2)),f=put(s,1,creature('Ogre','{2}{R}',3,3));const g=put(s,0,spell('Rush','{R}','Target creature you control gets +2/+0 and gains first strike until end of turn.'),'hand');
 assert.deepEqual(E.targets(s,0,g),[b.id]);E.cast(s,0,g.id,b.id);both(s);assert.equal(E.pw(b),4);assert(E.has(b,'first strike'));}
{const s=table();lands(s,0,forest,4);put(s,0,forest,'library');put(s,0,forest,'library');const r=creature('Raider','{1}{G}',2,2,'Raid — When Raider enters, if you attacked this turn, draw a card.');const a=put(s,0,creature('Bear','{1}{G}',2,2));
 const r1=put(s,0,r,'hand');E.cast(s,0,r1.id,null);both(s);assert.equal(s.players[0].hand.length,0,'no attack yet: no card');
 toCombat(s);E.attack(s,0,[a.id]);while(s.phase!=='main2'){if(s.phase==='block')E.block(s,1,{});else both(s);}const r2=put(s,0,r,'hand');E.cast(s,0,r2.id,null);both(s);assert(s.stack.at(-1)?.ability,'raid draw is respondable');both(s);assert.equal(s.players[0].hand.length,1,'raid');}
{const s=table();lands(s,0,plains,2);const cat=put(s,0,creature('Healer','{1}{W}',2,2,'Whenever another creature you control enters, you gain 1 life.'));const t=put(s,0,spell('Call','{1}{W}','Create two 1/1 white Soldier creature tokens.','Sorcery'),'hand');
 assert.equal(kind(cat),'creature');E.cast(s,0,t.id,null);both(s);assert.equal(s.players[0].life,22);}
{const s=table();const a=put(s,0,creature('Alesha','{2}{R}',3,2,'Whenever Alesha attacks, put a +1/+1 counter on it.'));toCombat(s);E.attack(s,0,[a.id]);assert.equal(E.pw(a),4);}
// FOUNDATIONS, BATCH 2: "Choose one —" (modal) spells, kicker, sweepers, team pumps.
{const abrade=spell('Abrade','{1}{R}','Choose one —\n• Abrade deals 3 damage to target creature.\n• Destroy target artifact.');const prof=E.support(abrade);assert.equal(prof.kind,'spell');assert.equal(prof.modes.length,2);
 const s=table();lands(s,0,mountain,4);const ogre=put(s,1,creature('Ogre','{2}{R}',3,3)),rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'{T}: Add {C}.'});const a1=put(s,0,abrade,'hand'),a2=put(s,0,abrade,'hand');
 assert.deepEqual(E.modesNow(s,0,a1),[0,1]);assert.throws(()=>E.cast(s,0,a1.id,ogre.id),/mode/);assert.throws(()=>E.cast(s,0,a1.id,ogre.id,null,{mode:1}),/legal target/);
 E.cast(s,0,a1.id,ogre.id,null,{mode:0});both(s);assert(s.players[1].graveyard.some(c=>c.id===ogre.id));E.cast(s,0,a2.id,rock.id,null,{mode:1});both(s);assert(s.players[1].graveyard.some(c=>c.id===rock.id));
 const s2=table();const a3=put(s2,0,abrade,'hand');assert.deepEqual(E.modesNow(s2,0,a3),[],'no targets for either mode');}
{const s=table();lands(s,0,mountain,5);const b=put(s,0,spell('Burst','{R}','Kicker {4}\nBurst deals 2 damage to any target. If this spell was kicked, it deals 4 damage instead.'),'hand');assert.equal(E.support(b).kicker,'{4}');
 assert.equal(E.costFor(s,0,b,'player1',{kicked:true}),'{R}{4}');E.cast(s,0,b.id,'player1',null,{kicked:true});assert.equal(s.players[0].field.filter(c=>c.tapped).length,5);both(s);assert.equal(s.players[1].life,16);
 const s2=table();lands(s2,0,mountain,1);const b2=put(s2,0,E.clone(b),'hand');E.cast(s2,0,b2.id,'player1');both(s2);assert.equal(s2.players[1].life,18,'not kicked');}
{const roil=spell('Roil','{1}{U}','Kicker {1}{U}\nReturn target nonland permanent to its owner\'s hand. If this spell was kicked, draw a card.');const s=table();lands(s,0,island,4);put(s,0,island,'library');const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'{T}: Add {C}.'});
 const r=put(s,0,roil,'hand');E.cast(s,0,r.id,rock.id,null,{kicked:true});both(s);assert(s.players[1].hand.some(c=>c.id===rock.id));assert.equal(s.players[0].hand.length,1,'kicked: draw');}
{const s=table();lands(s,0,mountain,3);const mine=put(s,0,creature('Bear','{1}{G}',2,2)),big=put(s,1,creature('Giant','{4}{R}',4,4)),small=put(s,1,creature('Elf','{G}',1,1));
 const storm=put(s,0,spell('Storm','{1}{R}{R}','Choose one —\n• Storm deals 3 damage to each creature.\n• Storm deals 3 damage to each player.','Sorcery'),'hand');E.cast(s,0,storm.id,null,null,{mode:0});both(s);
 assert(s.players[0].graveyard.some(c=>c.id===mine.id)&&s.players[1].graveyard.some(c=>c.id===small.id));assert(s.players[1].field.some(c=>c.id===big.id));}
{const s=table();lands(s,0,mountain,3);const a=put(s,0,creature('Bear','{1}{G}',2,2)),b=put(s,0,creature('Elf','{G}',1,1));const g=put(s,0,spell('Surprise','{2}{R}','Choose one —\n• Creatures you control get +2/+0 until end of turn.\n• Create two 1/1 red Goblin creature tokens.'),'hand');
 E.cast(s,0,g.id,null,null,{mode:0});both(s);assert.equal(E.pw(a),4);assert.equal(E.pw(b),3);}
// The practice opponent casts modal spells: it picks a mode it has a use for.
{const s=table();s.active=1;s.priority=1;lands(s,1,mountain,2);const mine=put(s,0,creature('Bear','{1}{G}',2,2));put(s,1,spell('Abrade','{1}{R}','Choose one —\n• Abrade deals 3 damage to target creature.\n• Destroy target artifact.'),'hand');
 assert(E.bot(s));assert.equal(s.stack.at(-1).mode,0);assert.equal(s.stack.at(-1).target,mine.id);}
// FOUNDATIONS, BATCH 3: Auras and Equipment, legendary short names.
const aura=(name,cost,text)=>({name,type_line:'Enchantment — Aura',mana_cost:cost,cmc:cost.match(/\{/g).length,oracle_text:'Enchant creature\n'+text});
{const s=table();lands(s,0,forest,4);const bear=put(s,0,creature('Bear','{1}{G}',2,2)),foe=put(s,1,creature('Ogre','{2}{R}',3,3));const cour=put(s,0,aura('Courage','{2}{G}','Enchanted creature gets +2/+2 and has trample and lifelink.'),'hand');
 assert.equal(kind(cour),'aura');assert.deepEqual(E.targets(s,0,cour).sort(),[bear.id,foe.id].sort());E.cast(s,0,cour.id,bear.id);both(s);assert.equal(cour.attachedTo,bear.id);assert.equal(E.pw(bear),4);assert(E.has(bear,'trample')&&E.has(bear,'lifelink'));
 const kill=put(s,0,spell('Murder','{1}{B}{B}','Destroy target creature.'),'hand');lands(s,0,swamp,3);E.cast(s,0,kill.id,bear.id);both(s);assert(s.players[0].graveyard.some(c=>c.id===cour.id),'the Aura follows its creature to the graveyard');}
{const s=table();lands(s,0,plains,2);const foe=put(s,1,creature('Ogre','{2}{R}',3,3));const pac=put(s,0,aura('Pacifism','{1}{W}','Enchanted creature can\'t attack or block.'),'hand');E.cast(s,0,pac.id,foe.id);both(s);
 assert.equal(E.canAttack(foe),false);assert.equal(E.canBlock(foe,null),false);}
{const s=table();lands(s,0,forest,3);const bear=put(s,0,creature('Bear','{1}{G}',2,2));const collar=put(s,0,{name:'Collar',type_line:'Artifact — Equipment',mana_cost:'{1}',cmc:1,oracle_text:'Equipped creature has deathtouch and lifelink.\nEquip {2}'},'hand');
 assert.equal(kind(collar),'permanent');E.cast(s,0,collar.id,null);both(s);assert(E.canActivate(s,0,collar,0));E.activate(s,0,collar.id,0,bear.id);both(s);assert.equal(collar.attachedTo,bear.id);assert(E.has(bear,'deathtouch'));
 s.phase='attack';assert.equal(E.canActivate(s,0,collar,0),false,'equip only at sorcery speed');}
{const alesha={...creature('Alesha, Who Laughs','{2}{R}',3,2,'Whenever Alesha attacks, put a +1/+1 counter on it.'),name:'Alesha, Who Laughs'};assert.equal(kind(alesha),'creature','short legendary names read as the card');}
// FOUNDATIONS, BATCH 4: discard, additional costs, Treasure and Food, "at the beginning of" and "whenever you cast"
// triggers, "as long as" boosts.
{const s=table();lands(s,0,swamp,2);for(const n of ['Big','Small','Mid'])put(s,1,{...creature(n,n==='Big'?'{6}':n==='Mid'?'{3}':'{1}',1,1),cmc:n==='Big'?6:n==='Mid'?3:1},'hand');
 const d=put(s,0,spell('Mind Rot','{1}{B}','Target opponent discards two cards.','Sorcery'),'hand');assert.deepEqual(E.targets(s,0,d),['player1']);E.cast(s,0,d.id,'player1');both(s);
 assert.deepEqual(s.players[1].hand.map(c=>c.name),['Small'],'the practice opponent keeps its cheapest card');}
{const s=table();s.active=1;s.priority=1;lands(s,1,swamp,2);const a=put(s,0,forest,'hand'),b=put(s,0,creature('Bear','{1}{G}',2,2),'hand');put(s,0,creature('Elf','{G}',1,1),'hand');put(s,1,spell('Rot','{1}{B}','Each opponent discards a card. You gain 2 life.','Sorcery'),'hand');
 assert(E.bot(s));assert(E.bot(s));E.pass(s,0);assert.equal(s.pending.kind,'look');assert.equal(s.pending.mode,'discard');assert.equal(s.pending.controller,0);assert.equal(s.players[1].life,20,'the rest waits for your choice');
 assert.throws(()=>E.lookDone(s,0,[a.id,b.id]),/Choose 1/);E.lookDone(s,0,[b.id]);assert(s.players[0].graveyard.some(c=>c.id===b.id));assert.equal(s.players[1].life,22);assert.equal(s.pending,null);}
{const s=table();lands(s,0,mountain,2);put(s,0,forest,'library');put(s,0,forest,'library');const junk=put(s,0,forest,'hand');const t=put(s,0,spell('Thrill','{1}{R}','As an additional cost to cast this spell, discard a card.\nDraw two cards.'),'hand');
 assert.equal(E.support(t).extraCost,'discard');assert.deepEqual(E.extraChoices(s,0,t),[junk.id]);assert.throws(()=>E.cast(s,0,t.id,null),/discard/);E.cast(s,0,t.id,null,null,{extra:junk.id});assert(s.players[0].graveyard.some(c=>c.id===junk.id));both(s);assert.equal(s.players[0].hand.length,2);
 const s2=table();lands(s2,0,mountain,2);const t2=put(s2,0,E.clone(t),'hand');assert.deepEqual(E.modesNow(s2,0,t2),[],'nothing to discard: not castable');}
{const s=table();lands(s,0,forest,1);const loot=put(s,0,spell('Loot','{G}','Create a Treasure token.','Sorcery'),'hand');E.cast(s,0,loot.id,null);both(s);const tr=s.players[0].field.find(c=>c.name==='Treasure');assert(tr);assert.equal(E.isCreature(tr),false);
 assert.deepEqual(E.manaColors(tr).sort(),['B','G','R','U','W']);const red=put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand');E.cast(s,0,red.id,'player1');assert(!s.players[0].field.includes(tr),'the Treasure is sacrificed for mana');both(s);assert.equal(s.players[1].life,18);}
{const s=table();lands(s,0,forest,2);const food=put(s,0,{name:'Food',type_line:'Token Artifact — Food',token:true,mana_cost:'',oracle_text:'{2}, {T}, Sacrifice this artifact: You gain 3 life.'});assert.equal(E.support(food).abilities[0].sac,true);
 E.activate(s,0,food.id,0);assert(!s.players[0].field.includes(food));both(s);assert.equal(s.players[0].life,23);}
{const s=table();for(let i=0;i<3;i++)put(s,0,forest,'library');const w=put(s,0,creature('Scholar','{1}{U}',1,1,'At the beginning of your upkeep, scry 1.\nAt the beginning of your end step, you gain 1 life.'));s.phase='main2';both(s);assert.equal(s.players[0].life,21,'end step trigger');
 while(!(s.active===0&&s.phase==='upkeep')){if(s.phase==='block')E.block(s,0,{});else if(s.phase==='attack')E.attack(s,1,[]);else if(s.pending)E.lookDone(s,s.pending.controller,[]);else both(s);}assert.equal(s.pending?.kind,'look','upkeep scry');}
{const s=table();lands(s,0,island,2);const sage=put(s,0,creature('Sage','{1}{U}',1,1,'Whenever you cast an instant or sorcery spell, CARDNAME gets +1/+1 until end of turn.'.replace('CARDNAME','Sage')));put(s,0,forest,'library');
 const o=put(s,0,spell('Peek','{U}','Draw a card.'),'hand');E.cast(s,0,o.id,null);assert.equal(E.pw(sage),2);}
{const s=table();const k=put(s,0,creature('Knight','{1}{W}',2,2,'Knight gets +1/+1 and has lifelink as long as you have 25 or more life.'));lands(s,0,plains,2);const h=put(s,0,spell('Heal','{1}{W}','You gain 5 life.'),'hand');
 assert.equal(kind(k),'creature');E.cast(s,0,h.id,null);both(s);assert.equal(E.pw(k),3);assert(E.has(k,'lifelink'));}
// FOUNDATIONS, BATCH 5: land search, graveyard returns, -N/-N on enters, "exile it instead", ward—pay life, morbid,
// threshold.
{const s=table();s.players[0].library=[];lands(s,0,forest,1);for(const l of [island,forest,forest,island])put(s,0,l,'library');put(s,0,creature('Bear','{1}{G}',2,2),'library');
 const r=put(s,0,spell('Reach','{G}','Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.','Sorcery'),'hand');assert.equal(kind(r),'spell');E.cast(s,0,r.id,null);both(s);
 assert.equal(s.pending.mode,'search');assert.deepEqual(s.pending.ids.map(id=>s.players[0].library.find(c=>c.id===id).name).sort(),['Forest','Island'],'one of each basic');
 const isl=s.pending.ids.find(id=>s.players[0].library.find(c=>c.id===id).name==='Island');E.lookDone(s,0,[isl]);const got=s.players[0].field.find(c=>c.id===isl);assert(got&&got.tapped);assert.equal(s.players[0].library.length,4);}
{const s=table();s.players[1].library=[];s.active=1;s.priority=1;lands(s,1,forest,1);put(s,1,island,'library');put(s,1,mountain,'library');put(s,1,creature('Goblin','{R}{R}',2,2),'hand');put(s,1,spell('Reach','{G}','Search your library for a basic land card, reveal it, put it into your hand, then shuffle.','Sorcery'),'hand');
 assert(E.bot(s));assert(E.bot(s));E.pass(s,0);assert(s.players[1].hand.some(c=>c.name==='Mountain'),'the practice opponent finds the color its hand needs');}
{const s=table();lands(s,0,swamp,2);const dead=put(s,0,creature('Ogre','{2}{R}',3,3),'graveyard');put(s,0,forest,'graveyard');const r=put(s,0,spell('Raise','{1}{B}','Return target creature card from your graveyard to your hand.','Sorcery'),'hand');
 assert.deepEqual(E.targets(s,0,r),[dead.id]);E.cast(s,0,r.id,dead.id);both(s);assert(s.players[0].hand.some(c=>c.id===dead.id));}
{const s=table();lands(s,0,swamp,3);const foe=put(s,1,creature('Ogre','{2}{R}',3,3));const w=put(s,0,creature('Witch','{2}{B}',2,2,'When Witch enters, target creature an opponent controls gets -2/-2 until end of turn.'),'hand');E.cast(s,0,w.id,null);both(s);E.targetDone(s,0,foe.id);both(s);assert.equal(E.tg(foe),1);}
{const s=table();lands(s,0,mountain,1);const foe=put(s,1,creature('Bear','{1}{G}',2,2));const f=put(s,0,spell('Fry','{R}','Fry deals 3 damage to target creature or planeswalker. If that creature or planeswalker would die this turn, exile it instead.'),'hand');
 assert.equal(kind(f),'spell');E.cast(s,0,f.id,foe.id);both(s);assert(s.players[1].exile.some(c=>c.id===foe.id));}
{const s=table();lands(s,0,mountain,1);const w=put(s,1,creature('Guard','{1}{W}',2,2,'Ward—Pay 2 life.'));const b=put(s,0,spell('Bolt','{R}','Bolt deals 3 damage to any target.'),'hand');E.cast(s,0,b.id,w.id);assert.equal(s.players[0].life,18,'ward: pay life');}
{const s=table();const g=put(s,0,creature('Ghoul','{1}{B}',1,1,'Threshold — Ghoul gets +2/+2 as long as there are seven or more cards in your graveyard.'));for(let i=0;i<7;i++)put(s,0,forest,'graveyard');lands(s,0,forest,1);const x=put(s,0,spell('Peek','{G}','You gain 1 life.'),'hand');E.cast(s,0,x.id,null);both(s);assert.equal(E.pw(g),3);}
// MOST-CARDS-FIRST, BATCH 1: convoke, "choose one or both" / "choose two", explore, counter-unless-pay, enters tapped,
// conditional tapped lands, "it" meaning the card itself, keyword lines on spells.
{const s=table();lands(s,0,plains,1);const a=put(s,0,creature('Squire','{W}',1,1)),b=put(s,0,creature('Elf','{G}',1,1));const call=put(s,0,spell('Call','{1}{W}{W}','Convoke\nCreate two 1/1 white Soldier creature tokens.','Sorcery'),'hand');
 assert.equal(E.support(call).convoke,true);assert(E.payment(s.players[0],E.costFor(s,0,call,null)),'two creatures and a land pay {1}{W}{W}: W from the white creature');
 assert.equal(E.payment(s.players[0],E.costOf(call)),null);E.cast(s,0,call.id,null);assert(a.tapped&&b.tapped);both(s);assert.equal(s.players[0].field.filter(c=>c.token).length,2);}
{const charm=spell('Charm','{1}{R}','Choose one or both —\n• Charm deals 2 damage to target creature.\n• Draw a card.');const prof=E.support(charm);assert.deepEqual(prof.pick,[1,2]);
 const s=table();lands(s,0,mountain,2);put(s,0,forest,'library');const foe=put(s,1,creature('Bear','{1}{G}',2,2));const c=put(s,0,charm,'hand');assert(E.modesOk(prof,[0,1]));assert.equal(E.modesOk(prof,[0,0]),false);
 E.cast(s,0,c.id,foe.id,null,{mode:[0,1]});both(s);assert(s.players[1].graveyard.some(x=>x.id===foe.id));assert.equal(s.players[0].hand.length,1);}
{const two=spell('Two','{1}{U}','Choose two —\n• Draw a card.\n• You gain 2 life.\n• Scry 1.');const s=table();lands(s,0,island,2);put(s,0,forest,'library');const c=put(s,0,two,'hand');assert.throws(()=>E.cast(s,0,c.id,null,null,{mode:[0]}),/two modes/);
 E.cast(s,0,c.id,null,null,{mode:[0,1]});both(s);assert.equal(s.players[0].life,22);assert.equal(s.players[0].hand.length,1);}
{const s=table();s.players[0].library=[];put(s,0,creature('Ogre','{2}{R}',3,3),'library');lands(s,0,forest,2);const ex=put(s,0,creature('Scout','{1}{G}',1,1,'When Scout enters, it explores.'),'hand');assert.equal(kind(ex),'creature');
 E.cast(s,0,ex.id,null);both(s);assert(s.stack.at(-1)?.ability);both(s);assert.equal(E.pw(ex),2,'nonland: +1/+1 counter');assert.equal(s.pending.mode,'explore');E.lookDone(s,0,[s.pending.ids[0]]);assert.equal(s.players[0].graveyard.length,1);}
{const s=table();lands(s,0,island,2);lands(s,1,mountain,1);s.active=1;s.priority=1;const bolt=put(s,1,spell('Bolt','{R}','Bolt deals 3 damage to any target.'),'hand');E.cast(s,1,bolt.id,'player0');s.priority=0;
 const ml=put(s,0,spell('Leak','{1}{U}','Counter target spell unless its controller pays {3}.'),'hand');E.cast(s,0,ml.id,bolt.id);E.pass(s,0);E.pass(s,1);assert(s.players[1].graveyard.some(c=>c.id===bolt.id),'can\'t pay: countered');}
{const s=table();lands(s,0,forest,3);const t=put(s,0,creature('Slow','{2}{G}',3,3,'Slow enters tapped.'),'hand');E.cast(s,0,t.id,null);both(s);assert(t.tapped);
 const check={name:'Woodland Cemetery',type_line:'Land',mana_cost:'',oracle_text:'Woodland Cemetery enters tapped unless you control a Swamp or a Forest.\n{T}: Add {B} or {G}.'};assert.equal(kind(check),'land');
 const c1=put(s,0,check,'hand');s.players[0].landPlayed=false;E.land(s,0,c1.id);assert.equal(c1.tapped,false,'you control a Forest');}
{assert.equal(kind(creature('Fire Imp','{2}{R}',2,1,'When this creature enters, it deals 2 damage to target creature.')),'creature','"it" is the card');
 assert.equal(kind(spell('Void Bolt','{1}{R}','Devoid\nVoid Bolt deals 3 damage to any target.')),'spell','keyword lines on spells');}
{const s=table();const desert={name:'Abraded Bluffs',type_line:'Land — Desert',mana_cost:'',oracle_text:'This land enters tapped.\nWhen this land enters, it deals 1 damage to target opponent.\n{T}: Add {R} or {W}.'};assert.equal(kind(desert),'land');
 const d=put(s,0,desert,'hand');E.land(s,0,d.id);assert(!s.pending,'one opponent: chosen for you');assert.equal(s.stack.length,1);both(s);assert.equal(s.players[1].life,19);}
// X SPELLS: pick X when casting; X in the text is what was paid.
{const s=table();lands(s,0,mountain,4);const fb=put(s,0,spell('Blaze','{X}{R}','Blaze deals X damage to any target.','Sorcery'),'hand');assert.equal(E.support(fb).x,true);assert.equal(E.simpleCost(fb),true);
 assert.equal(E.maxX(s,0,fb,'player1'),3);assert.equal(E.costFor(s,0,fb,'player1',{x:2}),'{2}{R}');E.cast(s,0,fb.id,'player1',null,{x:3});assert.equal(s.players[0].field.filter(c=>c.tapped).length,4);both(s);assert.equal(s.players[1].life,17);assert.equal(fb.xPaid,0);}
{const s=table();lands(s,0,forest,4);const h=put(s,0,creature('Hydra','{X}{G}{G}',0,0,'Trample\nThis creature enters with X +1/+1 counters on it.'),'hand');assert.equal(kind(h),'creature');
 E.cast(s,0,h.id,null,null,{x:2});both(s);assert(s.players[0].field.includes(h));assert.equal(E.pw(h),2);
 const h2=put(s,0,creature('Hydra','{X}{G}{G}',0,0,'This creature enters with X +1/+1 counters on it.'),'hand');s.players[0].field.forEach(c=>c.tapped=false);E.cast(s,0,h2.id,null,null,{x:0});both(s);assert(s.players[0].graveyard.some(c=>c.id===h2.id),'X = 0: a 0/0 dies');}
{const s=table();s.active=1;s.priority=1;lands(s,1,mountain,5);put(s,1,spell('Blaze','{X}{R}','Blaze deals X damage to any target.','Sorcery'),'hand');const big=put(s,0,creature('Giant','{4}{R}',4,4));
 assert(E.bot(s));assert.equal(s.stack.at(-1).x,4,'the practice opponent pays the most X it can');assert.equal(s.stack.at(-1).target,big.id);}
assert.equal(E.support({name:'Sphinx',type_line:'Sorcery',mana_cost:'{X}{U}',oracle_text:'Draw X cards. Then do something odd.'}).line.includes('X'),true,'unread text shows X, not the marker');
// ADVENTURES: cast the Adventure, it waits in exile, then cast the creature from there.
{const adv=(n='Bonecrusher')=>({name:n+' // Stomp',layout:'adventure',type_line:'Creature — Giant // Instant — Adventure',mana_cost:'{2}{R} // {1}{R}',card_faces:[{name:n,mana_cost:'{2}{R}',type_line:'Creature — Giant',oracle_text:'Trample',power:'4',toughness:'3'},{name:'Stomp',mana_cost:'{1}{R}',type_line:'Instant — Adventure',oracle_text:'Stomp deals 2 damage to any target.'}]});
 const s=table();lands(s,0,mountain,5);const c=put(s,0,adv(),'hand');assert.equal(kind(c),'creature');assert.equal(E.support(c).adventure.advName,'Stomp');assert.equal(E.costOf(c),'{2}{R}');
 E.cast(s,0,c.id,'player1',null,{adventure:true});assert.equal(s.players[0].field.filter(l=>l.tapped).length,2,'the Adventure costs {1}{R}');both(s);assert.equal(s.players[1].life,18);
 assert(s.players[0].exile.includes(c)&&c.onAdventure,'on an adventure in exile');assert(!c.abilityProfile);
 E.cast(s,0,c.id,null);both(s);assert(s.players[0].field.includes(c),'cast from exile');assert.equal(E.pw(c),4);assert(!c.onAdventure);
 assert.throws(()=>E.cast(s,0,put(s,0,creature('Bear','{1}{G}',2,2),'hand').id,null,null,{adventure:true}),/no Adventure/);
 // Countered: the card goes to the graveyard, not on an adventure.
 const s2=table();lands(s2,0,mountain,2);lands(s2,1,island,2);const c2=put(s2,0,adv(),'hand');const cs=put(s2,1,spell('Cancel','{U}{U}','Counter target spell.'),'hand');
 E.cast(s2,0,c2.id,'player1',null,{adventure:true});E.pass(s2,0);E.cast(s2,1,cs.id,c2.id);both(s2);
 assert(s2.players[0].graveyard.includes(c2));assert(!c2.abilityProfile&&!c2.onAdventure);assert.equal(s2.players[1].life,20);
 // The practice opponent goes on adventures too.
 const s3=table();s3.active=1;s3.priority=1;lands(s3,1,mountain,2);const c3=put(s3,1,adv(),'hand');assert(E.bot(s3));assert.equal(s3.stack.at(-1).card.id,c3.id);both(s3);assert(s3.players[1].exile.includes(c3));}
// DOUBLE-FACED CARDS: a modal card is played as either face; a transforming card turns over.
{const dfc=(layout,f0,f1)=>({name:f0.name+' // '+f1.name,layout,type_line:f0.type_line+' // '+f1.type_line,keywords:layout==='transform'?['Transform']:[],card_faces:[{mana_cost:'',...f0},{mana_cost:'',...f1}]});
 const mdfc=dfc('modal_dfc',{name:'Sky Spark',mana_cost:'{1}{R}',type_line:'Sorcery',oracle_text:'Sky Spark deals 3 damage to any target.'},{name:'Spark Peak',type_line:'Land',oracle_text:'Spark Peak enters tapped.\n{T}: Add {R}.'});
 assert.equal(kind(mdfc),'spell');assert.equal(E.support(mdfc).modal.kind,'land');assert.equal(E.costOf(mdfc),'{1}{R}');
 const s=table();lands(s,0,mountain,2);const a=put(s,0,mdfc,'hand'),b=put(s,0,mdfc,'hand');s.players[0].landPlayed=false;
 E.land(s,0,b.id,{face:1});assert(s.players[0].field.includes(b)&&b.face===1&&b.tapped,'played as its land face, tapped');assert.deepEqual(E.manaColors(b),['R']);
 assert.throws(()=>E.land(s,0,a.id),/not legal/,'the front is a sorcery, not a land');
 E.cast(s,0,a.id,'player1');both(s);assert.equal(s.players[1].life,17);assert(s.players[0].graveyard.includes(a)&&!a.face);
 const crit=dfc('modal_dfc',{name:'Bear Cub',mana_cost:'{G}',type_line:'Creature — Bear',oracle_text:'',power:'1',toughness:'1'},{name:'Bear Den',mana_cost:'{2}{G}',type_line:'Creature — Bear',oracle_text:'Trample',power:'3',toughness:'3'});
 const s2=table();lands(s2,0,forest,3);const c=put(s2,0,crit,'hand');E.cast(s2,0,c.id,null,null,{face:1});both(s2);assert.equal(E.pw(c),3);assert(E.has(c,'trample'));

 // A transforming card: an ability turns it over; leaving the battlefield turns it back.
 const tr=dfc('transform',{name:'Village Smith',mana_cost:'{1}{R}',type_line:'Creature — Human',oracle_text:'{2}{R}: Transform Village Smith. Activate only as a sorcery.',power:'1',toughness:'1'},{name:'Forge Beast',type_line:'Creature — Beast',oracle_text:'Haste',power:'4',toughness:'4'});
 assert.equal(kind(tr),'creature');assert(E.support(tr).transforms);
 const s3=table();lands(s3,0,mountain,5);const t=put(s3,0,tr,'hand');E.cast(s3,0,t.id,null);both(s3);t.sick=false;E.activate(s3,0,t.id,0);both(s3);
 assert.equal(t.face,1);assert.equal(E.pw(t),4);assert(E.has(t,'haste'));assert(s3.log.some(l=>/Village Smith transforms into Forge Beast/.test(l)));
 // Werewolves: no spells last turn → night side; two or more → back.
 const wolf=dfc('transform',{name:'Gatstaf Shepherd',mana_cost:'{1}{G}',type_line:'Creature — Human Werewolf',oracle_text:'At the beginning of each upkeep, if no spells were cast last turn, transform Gatstaf Shepherd.',power:'2',toughness:'2'},{name:'Gatstaf Howler',type_line:'Creature — Werewolf',oracle_text:'At the beginning of each upkeep, if a player cast two or more spells last turn, transform Gatstaf Howler.',power:'3',toughness:'3'});
 assert.equal(E.support({...wolf,face:1}).wolf,'day');
 const s4=table();const w=put(s4,0,{...wolf,card_faces:[wolf.card_faces[0],{...wolf.card_faces[1],oracle_text:'At the beginning of each upkeep, if a player cast two or more spells last turn, transform Gatstaf Howler.'}]});
 s4.phase='end';s4.stack=[];s4.spellsThisTurn=0;E.pass(s4,0);E.pass(s4,1);let guard=0;while(s4.active!==1&&guard++<10){E.pass(s4,s4.priority);}
 assert.equal(w.face,1,'nobody cast a spell: it transforms');
 // Daybound: day after it enters, night after a turn with no spells.
 const day=dfc('transform',{name:'Tavern Ruffian',mana_cost:'{3}{R}',type_line:'Creature — Human Werewolf',oracle_text:'Daybound',power:'2',toughness:'5'},{name:'Tavern Smasher',type_line:'Creature — Werewolf',oracle_text:'Nightbound',power:'6',toughness:'5'});
 day.keywords=['Daybound','Nightbound','Transform'];assert.equal(kind(day),'creature');
 const s5=table();lands(s5,0,mountain,4);const d=put(s5,0,day,'hand');E.cast(s5,0,d.id,null);both(s5);assert.equal(s5.day,'day');
 s5.lastActiveSpells=0;s5.activeSpellsThisTurn=0;s5.phase='end';guard=0;while(s5.active!==1&&guard++<20)E.pass(s5,s5.priority);
 assert.equal(s5.day,'night',"the turn's player cast no spells");assert.equal(d.face,1);assert.equal(E.pw(d),6);
 // Disturb: the back face from the graveyard; it's exiled instead of going back.
 const ghost=dfc('transform',{name:'Lone Pilgrim',mana_cost:'{1}{W}',type_line:'Creature — Spirit',oracle_text:'Flying\nDisturb {1}{W}',power:'2',toughness:'1'},{name:'Lone Spirit',type_line:'Creature — Spirit',oracle_text:'Flying\nIf Lone Spirit would be put into a graveyard from anywhere, exile it instead.',power:'1',toughness:'1'});
 ghost.keywords=['Flying','Disturb','Transform'];assert.equal(E.support(ghost).disturb,'{1}{W}');
 const s6=table();lands(s6,0,plains,2);const g=put(s6,0,ghost,'graveyard');E.cast(s6,0,g.id,null,null,{disturb:true});both(s6);
 assert(s6.players[0].field.includes(g)&&g.face===1,'cast transformed from the graveyard');assert.equal(E.pw(g),1);
 const bolt=put(s6,1,spell('Bolt','{R}','Bolt deals 3 damage to any target.'),'hand');lands(s6,1,mountain,1);s6.priority=1;E.cast(s6,1,bolt.id,g.id);both(s6);
 assert(s6.players[0].exile.includes(g),'exiled instead');assert(!g.face);}
// SAGAS: chapter I as it enters, the next chapter after each of your draw steps, sacrificed after the last.
{const saga={name:'Tale of Embers',layout:'saga',type_line:'Enchantment — Saga',mana_cost:'{1}{R}',keywords:[],oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — You gain 3 life.\nII — This Saga deals 2 damage to target creature an opponent controls.\nIII — Draw a card.'};
 assert.equal(kind(saga),'permanent');assert.equal(E.support(saga).saga.last,3);
 const s=table();lands(s,0,mountain,2);const g=put(s,0,saga,'hand'),bear=put(s,1,creature('Bear','{1}{G}',2,2));E.cast(s,0,g.id,null);both(s);
 assert.equal(s.players[0].life,23);assert.equal(g.counters.lore,1);
 const toMyMain=()=>{let n=0;const t0=s.turn;do{if(s.phase==="attack")E.attack(s,s.active,[]);else if(s.phase==="block")E.block(s,1-s.active,{});else E.pass(s,s.priority);}while(!s.pending&&!(s.turn>t0&&s.active===0&&s.phase==="main1")&&n++<80);};
 toMyMain();assert.equal(g.counters.lore,2);assert.equal(s.pending?.kind,'target');assert.deepEqual(s.pending.ids,[bear.id],'only the opponent\'s creature');
 E.targetDone(s,0,bear.id);both(s);assert(s.players[1].graveyard.includes(bear),'2 damage kills the Bear');
 const hand=s.players[0].hand.length;toMyMain();assert.equal(s.players[0].hand.length,hand+2,'draw step and chapter III');
 assert(s.players[0].graveyard.includes(g),'sacrificed after its last chapter');}
assert.equal(E.support(spell('Ember Bless','{1}{R}','Ember Bless deals 2 damage to each opponent and you gain 2 life.','Sorcery')).effects.length,2,'"and you gain" is a second effect');
assert.equal(E.support(spell('Shatter Theirs','{1}{R}','Destroy target artifact an opponent controls.','Sorcery')).target,'perm-opp:artifact');
// PLANESWALKERS: loyalty, one loyalty ability a turn, damage and attacks remove loyalty; unread abilities by hand.
{const walker={name:'Vera, Ember Sage',type_line:'Legendary Planeswalker — Vera',mana_cost:'{2}{R}',loyalty:'3',keywords:[],oracle_text:'+1: You gain 2 life.\n−2: Vera deals 3 damage to target creature.\n−7: You get an emblem with "Whenever you draw a card, this emblem deals 1 damage to each opponent."'};
 const prof=E.support(walker);assert.equal(prof.kind,'planeswalker');assert.deepEqual(prof.abilities.map(a=>[a.loyalty,!!a.byHand]),[[1,false],[-2,false],[-7,true]]);
 const s=table();lands(s,0,mountain,3);const v=put(s,0,walker,'hand'),bear=put(s,1,creature('Bear','{1}{G}',2,2));E.cast(s,0,v.id,null);both(s);assert.equal(v.counters.loyalty,3);
 assert(!E.canActivate(s,0,v,2),'not enough loyalty');E.activate(s,0,v.id,0);both(s);assert.equal(v.counters.loyalty,4);assert.equal(s.players[0].life,22);
 assert(!E.canActivate(s,0,v,1),'one loyalty ability a turn');
 s.turn++;E.activate(s,0,v.id,1,bear.id);both(s);assert.equal(v.counters.loyalty,2);assert(s.players[1].graveyard.includes(bear));
 // Burn at a planeswalker; at 0 loyalty it's gone.
 assert(E.targets(s,1,spell('Shock','{R}','Shock deals 2 damage to any target.')).includes(v.id));
 lands(s,1,mountain,1);const sh=put(s,1,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand');s.priority=1;E.cast(s,1,sh.id,v.id);both(s);assert(s.players[0].graveyard.includes(v),'out of loyalty');
 // By hand: the ultimate pauses with its text.
 const s2=table();const v2=put(s2,0,walker,'field',{counters:{loyalty:7}});E.activate(s2,0,v2.id,2);assert.equal(v2.counters.loyalty,0);assert(/emblem/.test(s2.pending.text));
 // Attacking a planeswalker.
 const s3=table();const w3=put(s3,1,walker,'field',{counters:{loyalty:3}}),ogre=put(s3,0,creature('Ogre','{2}{R}',3,3));s3.phase='attack';
 E.attack(s3,0,[ogre.id],{[ogre.id]:w3.id});let g=0;while(s3.phase!=='main2'&&g++<10)E.pass(s3,s3.priority),s3.phase==='block'&&E.block(s3,1,{});
 assert(s3.players[1].graveyard.includes(w3),'3 combat damage to a 3-loyalty planeswalker');assert.equal(s3.players[1].life,20);
 // The practice opponent uses its planeswalker and attacks yours.
 const s4=table();s4.active=1;s4.priority=1;const w4=put(s4,1,walker,'field',{counters:{loyalty:3}});assert(E.bot(s4));assert.equal(w4.counters.loyalty,4,'its +1');
 const s5=table();s5.active=1;s5.priority=1;s5.phase='attack';put(s5,0,walker,'field',{counters:{loyalty:2}});const brute=put(s5,1,creature('Brute','{2}{R}',3,3));E.bot(s5);assert.equal(s5.attackAt[brute.id]!==undefined,true);}
// VEHICLES: an artifact until crewed; crewing taps creatures with enough total power, for the turn.
{const cart={name:'Iron Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'4',toughness:'3',keywords:['Crew','Trample'],oracle_text:'Trample\nCrew 2 (Tap any number of creatures you control with total power 2 or more: This Vehicle becomes an artifact creature until end of turn.)'};
 const prof=E.support(cart);assert.equal(prof.kind,'permanent');assert.equal(prof.vehicle.crew,2);
 const s=table();const v=put(s,0,cart),elf=put(s,0,creature('Elf','{G}',1,1),'field',{sick:true}),bear=put(s,0,creature('Bear','{1}{G}',2,2));
 assert(!E.isCreature(v));assert(!E.canAttack(v));assert.deepEqual(E.crewPick(s,0,v),[bear.id],'one creature with enough power');
 assert.throws(()=>E.crew(s,0,v.id,[elf.id]),/total power 2/);E.crew(s,0,v.id,[bear.id]);assert(bear.tapped&&v.crewed&&E.isCreature(v)&&E.canAttack(v));
 s.phase='attack';E.attack(s,0,[v.id]);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[1].life,16);
 const s2=table();s2.active=1;s2.priority=1;s2.phase='begin-combat';const v2=put(s2,1,cart),c2=put(s2,1,creature('Bear','{1}{G}',2,2),'field',{sick:true});assert(E.bot(s2));assert(v2.crewed,'the opponent crews with a creature that can\'t attack anyway');}
// COMMON LINES (batch): kicked creatures, loot, -N/-N to all, "exile until it leaves", conditional first strike,
// blocking only fliers, Aura enter triggers, Equipment that attaches as it enters.
{const s=table();lands(s,0,island,5);const drake=put(s,0,creature('Kick Drake','{2}{U}',2,2,'Kicker {2}\nFlying\nIf this creature was kicked, it enters with two +1/+1 counters on it.'),'hand');
 assert.equal(kind(drake),'creature');E.cast(s,0,drake.id,null,null,{kicked:true});both(s);assert.equal(E.pw(drake),4);
 const s1=table();lands(s1,0,swamp,4);const grave=put(s1,0,creature('Bear','{1}{G}',2,2),'graveyard'),k=put(s1,0,creature('Raiser','{1}{B}',1,1,'Kicker {1}\nWhen this creature enters, if it was kicked, return target creature card from your graveyard to your hand.'),'hand');
 E.cast(s1,0,k.id,null,null,{kicked:true});both(s1);if(s1.pending)E.targetDone(s1,0,grave.id);both(s1);assert(s1.players[0].hand.includes(grave),'kicked trigger');
 const k2=put(s1,0,creature('Raiser','{1}{B}',1,1,'Kicker {1}\nWhen this creature enters, if it was kicked, return target creature card from your graveyard to your hand.'),'hand');s1.players[0].field.forEach(c=>c.tapped=false);const gl=s1.log.length;E.cast(s1,0,k2.id,null);both(s1);assert(!s1.log.slice(gl).some(l=>/kicked/.test(l)),'not kicked: no trigger');}
{const loot=spell('Quick Study','{U}','Draw a card, then discard a card.');assert.deepEqual(E.support(loot).effects.map(e=>e.t),['draw','discard']);
 const s=table();lands(s,0,island,1);const q=put(s,0,loot,'hand');put(s,0,forest,'hand');E.cast(s,0,q.id,null);both(s);assert.equal(s.pending?.mode,'discard');assert.equal(s.pending.controller,0);}
{const s=table();lands(s,0,swamp,3);const mine=put(s,0,creature('Bear','{1}{G}',2,2)),theirs=put(s,1,creature('Elf','{G}',1,1));
 const plague=put(s,0,spell('Night Fall','{2}{B}','All creatures get -1/-1 until end of turn.','Sorcery'),'hand');E.cast(s,0,plague.id,null);both(s);assert(s.players[1].graveyard.includes(theirs));assert.equal(E.pw(mine),1);}
{const ring={name:'Banish Ring',type_line:'Enchantment',mana_cost:'{2}{W}',keywords:[],oracle_text:'When this enchantment enters, exile target nonland permanent an opponent controls until this enchantment leaves the battlefield.'};assert.equal(kind(ring),'permanent');
 const s=table();lands(s,0,plains,3);const r=put(s,0,ring,'hand'),ogre=put(s,1,creature('Ogre','{2}{R}',3,3));E.cast(s,0,r.id,null);both(s);if(s.pending)E.targetDone(s,0,ogre.id);both(s);
 assert(s.players[1].exile.includes(ogre));lands(s,1,plains,2);const b2=put(s,1,spell('Disenchant','{1}{W}','Destroy target enchantment.'),'hand');s.priority=1;E.cast(s,1,b2.id,r.id);both(s);
 assert(s.players[1].field.includes(ogre),'it comes back when the enchantment leaves');}
{const s=table();const duelist=put(s,0,creature('Duelist','{1}{W}',2,1,'During your turn, this creature has first strike.'));E.check?.(s);assert.equal(kind(duelist),'creature');
 const wall=creature('Net Wall','{1}{G}',0,4,'Reach\nThis creature can block only creatures with flying.');const w=put(s,1,wall),bird=put(s,0,creature('Bird','{W}',1,1,'Flying')),bear=put(s,0,creature('Bear','{1}{G}',2,2));
 assert(E.canBlock(w,bird));assert(!E.canBlock(w,bear));}
{const gift={name:'Bright Gift',type_line:'Enchantment — Aura',mana_cost:'{1}{W}',keywords:[],oracle_text:'Enchant creature\nWhen this Aura enters, draw a card.\nEnchanted creature gets +1/+1.'};assert.equal(kind(gift),'aura');
 const s=table();lands(s,0,plains,2);const g=put(s,0,gift,'hand'),bear=put(s,0,creature('Bear','{1}{G}',2,2));const h=s.players[0].hand.length;E.cast(s,0,g.id,bear.id);both(s);assert(s.stack.at(-1)?.ability);both(s);assert.equal(s.players[0].hand.length,h,'cast one, drew one');
 const blade={name:'Quick Blade',type_line:'Artifact — Equipment',mana_cost:'{1}',keywords:[],oracle_text:'When this Equipment enters, attach it to target creature you control.\nEquipped creature gets +2/+0.\nEquip {3}'};assert.equal(kind(blade),'permanent');
 lands(s,0,plains,1);const q=put(s,0,blade,'hand');E.cast(s,0,q.id,null);both(s);if(s.pending)E.targetDone(s,0,bear.id);both(s);assert.equal(q.attachedTo,bear.id);}
// TRIGGERS: cast triggers by spell type (and targeted), combat damage to a player, targeted dies and attack triggers,
// "put into a graveyard from the battlefield", and a queue when two targeted triggers happen at once.
{const s=table();lands(s,0,forest,4);const sage=put(s,0,creature('Grove Sage','{1}{G}',1,1,'Whenever you cast a creature spell, you gain 1 life.')),bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand'),gro=put(s,0,spell('Grow','{G}','Target creature gets +1/+1 until end of turn.'),'hand');
 E.cast(s,0,bear.id,null);assert.equal(s.players[0].life,21);both(s);E.cast(s,0,gro.id,bear.id);assert.equal(s.players[0].life,21,'not for a noncreature spell');both(s);
 const s2=table();lands(s2,0,mountain,2);put(s2,0,creature('Spark Mage','{1}{R}',1,1,'Whenever you cast an instant or sorcery spell, Spark Mage deals 1 damage to any target.'));const bolt=put(s2,0,spell('Jolt','{R}','You gain 1 life.'),'hand');
 E.cast(s2,0,bolt.id,null);assert.equal(s2.pending?.kind,'target');E.targetDone(s2,0,'player1');both(s2);both(s2);assert.equal(s2.players[1].life,19);}
{const s=table();const thief=put(s,0,creature('Thief','{1}{U}',2,1,'Whenever this creature deals combat damage to a player, draw a card.'));s.phase='attack';const h=s.players[0].hand.length;
 E.attack(s,0,[thief.id]);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[0].hand.length,h+1);assert.equal(s.players[1].life,18);}
{const s=table();const a=put(s,0,creature('Bomb Imp','{1}{R}',1,1,'When this creature dies, it deals 2 damage to any target.')),b=put(s,0,creature('Bomb Imp','{1}{R}',1,1,'When this creature dies, it deals 2 damage to any target.'));
 lands(s,0,swamp,3);const wipe=put(s,0,spell('Night Fall','{2}{B}','All creatures get -1/-1 until end of turn.','Sorcery'),'hand');E.cast(s,0,wipe.id,null);both(s);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,'player1');assert.equal(s.pending?.kind,'target','the second trigger waits its turn');E.targetDone(s,0,'player1');let g=0;while(s.stack.length&&g++<8)both(s);assert.equal(s.players[1].life,16);}
{const s=table();const raider=put(s,0,creature('Raider','{2}{R}',3,2,'Whenever this creature attacks, it deals 1 damage to target creature defending player controls.')),elf=put(s,1,creature('Elf','{G}',1,1));
 assert(E.support(raider).attacksT);s.phase='attack';E.attack(s,0,[raider.id]);assert.deepEqual(s.pending?.ids,[elf.id]);E.targetDone(s,0,elf.id);both(s);assert(s.players[1].graveyard.includes(elf));}
{const s=table();lands(s,0,island,2);const ogre=put(s,1,creature('Ogre','{2}{R}',3,3));const fr=put(s,0,spell('Frost Grip','{1}{U}',"Tap target creature. It doesn't untap during its controller's next untap step."),'hand');
 assert.equal(kind(fr),'spell');E.cast(s,0,fr.id,ogre.id);both(s);assert(ogre.tapped&&ogre.frozen);s.phase='end';let g=0;while(s.active!==1&&g++<10)E.pass(s,s.priority);assert(ogre.tapped,'stays tapped through its untap step');}
{const s=table();const urn=put(s,0,{name:'Ash Urn',type_line:'Artifact',mana_cost:'{2}',keywords:[],oracle_text:'When this artifact is put into a graveyard from the battlefield, draw a card.'});assert.equal(kind(urn),'permanent');
 lands(s,1,mountain,2);const sm=put(s,1,spell('Smash','{1}{R}','Destroy target artifact.'),'hand');s.priority=1;const h=s.players[0].hand.length;E.cast(s,1,sm.id,urn.id);both(s);assert.equal(s.players[0].hand.length,h+1);}
// BATCH 2: landcycling, afterlife, skulk, fog, "with flying" targets, raid counters, target player draws and loses.
{const s=table();lands(s,0,forest,2);const lc=put(s,0,creature('Big Beast','{5}{G}',6,6,'Forestcycling {2}'),'hand');assert.equal(E.support(lc).landcycling,'Forest');
 const f=put(s,0,forest,'library');const h=s.players[0].hand.length;E.cycle(s,0,lc.id);const pick=s.pending.ids[0];E.lookDone(s,0,[pick]);
 assert(s.players[0].hand.some(c=>c.id===pick&&/Forest/.test(c.type_line)),'search for a Forest');assert(s.players[0].graveyard.includes(lc));}
{const s=table();const ghost=put(s,0,creature('Ghost Priest','{1}{W}',1,1,'Afterlife 2'));lands(s,1,swamp,2);const kill=put(s,1,spell('Slay','{1}{B}','Destroy target creature.'),'hand');s.priority=1;E.cast(s,1,kill.id,ghost.id);both(s);
 assert.equal(s.players[0].field.filter(c=>/Spirit/.test(c.name)).length,2);}
{const sneak=creature('Sneak','{1}{B}',2,1,'Skulk'),big=creature('Ogre','{2}{R}',3,3),small=creature('Elf','{G}',1,1);assert(!E.canBlock(big,sneak));assert(E.canBlock(small,sneak));}
{const s=table();lands(s,1,forest,1);const fog=put(s,1,spell('Mist','{G}','Prevent all combat damage that would be dealt this turn.'),'hand');const bear=put(s,0,creature('Bear','{1}{G}',2,2));s.phase='attack';
 E.attack(s,0,[bear.id]);s.priority=1;E.cast(s,1,fog.id,null);both(s);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[1].life,20);}
{const s=table();lands(s,0,forest,2);const bird=put(s,1,creature('Bird','{W}',1,1,'Flying')),bear=put(s,1,creature('Bear','{1}{G}',2,2));const net=put(s,0,spell('Net Shot','{1}{G}','Destroy target creature with flying.'),'hand');
 assert.equal(E.support(net).target,'creature-flying');assert.throws(()=>E.cast(s,0,net.id,bear.id));E.cast(s,0,net.id,bird.id);both(s);assert(s.players[1].graveyard.includes(bird));}
{const s=table();lands(s,0,mountain,3);const r=put(s,0,creature('Raid Brute','{2}{R}',2,2,'Raid — This creature enters with a +1/+1 counter on it if you attacked this turn.'),'hand');s.raid=s.turn;E.cast(s,0,r.id,null);both(s);assert.equal(E.pw(r),3);}
{const s=table();lands(s,0,swamp,2);const sp=put(s,0,spell('Dark Gift','{1}{B}','Target player draws two cards and loses 2 life.'),'hand');const h=s.players[1].hand.length;E.cast(s,0,sp.id,'player1');both(s);assert.equal(s.players[1].hand.length,h+2);assert.equal(s.players[1].life,18);}
// HYBRID MANA: {G/W} is paid with either color.
{const s=table();lands(s,0,plains,1);lands(s,0,forest,1);const h=put(s,0,creature('Hedge Knight','{G/W}{G/W}',2,2),'hand');assert.equal(kind(h),'creature');E.cast(s,0,h.id,null);both(s);assert(s.players[0].field.includes(h));
 const s2=table();lands(s2,0,island,2);const h2=put(s2,0,creature('Hedge Knight','{G/W}{G/W}',2,2),'hand');assert.throws(()=>E.cast(s2,0,h2.id,null));}
// */* CREATURES: power and toughness count something.
{const s=table();lands(s,0,forest,3);const g=put(s,0,creature('Land Golem','{2}{G}','*','*','Land Golem’s power and toughness are each equal to the number of lands you control.'));assert.equal(kind(g),'creature');
 E.check(s);assert.equal(E.pw(g),3);assert.equal(E.tg(g),3);const c=put(s,0,creature('Crowd','{1}{W}','*','2','Crowd’s power is equal to the number of creatures you control.'));E.check(s);assert.equal(E.pw(c),2);assert.equal(E.tg(c),2);
 const s2=table();const z=put(s2,0,creature('Grave Thing','{B}','*','*','Grave Thing’s power and toughness are each equal to the number of creature cards in your graveyard.'));E.check(s2);assert(s2.players[0].graveyard.includes(z),'0/0 dies');}
// BATCH 3: once-each-turn triggers and abilities, untap it, can't be blocked, lose life, drain a target, bounce self, proliferate, bolster.
{const s=table();lands(s,0,mountain,2);put(s,0,creature('Echo Mage','{1}{R}',1,1,'Whenever you cast a spell, you gain 2 life. This ability triggers only once each turn.'));
 const j1=put(s,0,spell('Jolt','{R}','You gain 1 life.'),'hand'),j2=put(s,0,spell('Jolt','{R}','You gain 1 life.'),'hand');E.cast(s,0,j1.id,null);both(s);E.cast(s,0,j2.id,null);both(s);assert.equal(s.players[0].life,24,'2+1+1, not 2 twice');}
{const s=table();lands(s,0,forest,2);const bear=put(s,0,creature('Bear','{1}{G}',2,2),'field',{tapped:true});const sp=put(s,0,spell('Second Wind','{1}{G}','Target creature gets +2/+2 until end of turn. Untap it.'),'hand');E.cast(s,0,sp.id,bear.id);both(s);assert.equal(bear.tapped,false);assert.equal(E.pw(bear),4);}
{const s=table();lands(s,0,swamp,2);const sp=put(s,0,spell('Drain','{1}{B}','Target opponent loses 2 life and you gain 2 life.'),'hand');assert.equal(kind(sp),'spell');E.cast(s,0,sp.id,'player1');both(s);assert.equal(s.players[1].life,18);assert.equal(s.players[0].life,22);}
{const s=table();lands(s,0,plains,3);const a=put(s,0,{name:'Lamp',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:'{1}: You gain 1 life. Activate only once each turn.'});assert.equal(kind(a),'permanent');
 assert(E.canActivate(s,0,a,0));E.activate(s,0,a.id,0);assert(!E.canActivate(s,0,a,0),'once each turn');}
{const s=table();const bear=put(s,0,creature('Bear','{1}{G}',2,2),'field',{counters:{'+1/+1':1}}),elf=put(s,1,creature('Elf','{G}',1,1),'field',{counters:{'+1/+1':1}});lands(s,0,island,2);
 const pr=put(s,0,spell('Spread','{1}{U}','Proliferate.'),'hand');E.cast(s,0,pr.id,null);both(s);assert.equal(bear.counters['+1/+1'],2);assert.equal(elf.counters['+1/+1'],1,'only your good counters');
 lands(s,0,plains,1);const bo=put(s,0,spell('Rally','{W}','Bolster 2.'),'hand');const tiny=put(s,0,creature('Elf','{G}',1,1));E.cast(s,0,bo.id,null);both(s);assert.equal(tiny.counters['+1/+1'],2);}
// BATCH 4: optional draw, gain and draw, self pumps with keywords, destroy land, stun, tutor, graveyard to bottom, regenerate, sacrifice an artifact.
{const s=table();lands(s,0,swamp,2);const tut=put(s,0,spell('Seek','{1}{B}','Search your library for a card, put that card into your hand, then shuffle.','Sorcery'),'hand');const gem=put(s,0,creature('Gem Beast','{3}',3,3),'library');
 E.cast(s,0,tut.id,null);both(s);assert.equal(s.pending?.mode,'search');assert(s.pending.ids.includes(gem.id));E.lookDone(s,0,[gem.id]);assert(s.players[0].hand.includes(gem));}
{const s=table();const troll=put(s,0,creature('Moss Troll','{1}{G}',2,2,'{G}: Regenerate this creature.'));lands(s,0,forest,1);E.activate(s,0,troll.id,0);both(s);
 lands(s,1,swamp,2);const kill=put(s,1,spell('Slay','{1}{B}','Destroy target creature.'),'hand');s.priority=1;E.cast(s,1,kill.id,troll.id);both(s);assert(s.players[0].field.includes(troll),'regenerated');assert.equal(troll.tapped,true);}
{const s=table();lands(s,0,island,2);const ogre=put(s,1,creature('Ogre','{2}{R}',3,3));const st=put(s,0,spell('Stun Bolt','{1}{U}','Tap target creature an opponent controls and put a stun counter on it.'),'hand');E.cast(s,0,st.id,ogre.id);both(s);assert(ogre.tapped&&ogre.counters.stun===1);}
{const s=table();lands(s,0,swamp,2);const art=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:''});const sp=put(s,0,spell('Fling Junk','{1}{B}','As an additional cost to cast this spell, sacrifice an artifact or creature.\nDraw two cards.'),'hand');
 assert.deepEqual(E.extraChoices(s,0,sp),[art.id]);const h=s.players[0].hand.length;E.cast(s,0,sp.id,null,null,{extra:art.id});both(s);assert(s.players[0].graveyard.includes(art));assert.equal(s.players[0].hand.length,h+1);}
{const s=table();const brute=put(s,0,creature('Brute','{2}{R}',3,3,'{R}: This creature gets +1/+0 and gains trample until end of turn.'));lands(s,0,mountain,1);E.activate(s,0,brute.id,0);both(s);assert.equal(E.pw(brute),4);assert(E.has(brute,'trample'));}
// DELVE AND IMPROVISE: graveyard cards and artifacts help pay the generic part.
{const s=table();lands(s,0,island,1);for(let i=0;i<3;i++)put(s,0,forest,'graveyard');const d=put(s,0,spell('Deep Study','{3}{U}','Delve\nDraw two cards.'),'hand');
 assert.equal(E.costFor(s,0,d,null),'{U}');const h=s.players[0].hand.length;E.cast(s,0,d.id,null);both(s);assert.equal(s.players[0].exile.length,3);assert.equal(s.players[0].graveyard.length,1);assert.equal(s.players[0].hand.length,h+1);}
{const s=table();lands(s,0,mountain,1);const a=put(s,0,{name:'Cog',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:''});const sp=put(s,0,spell('Gear Shot','{1}{R}','Improvise\nGear Shot deals 2 damage to any target.'),'hand');
 assert(E.payment(s.players[0],E.costFor(s,0,sp,null)));E.cast(s,0,sp.id,'player1');both(s);assert.equal(s.players[1].life,18);assert(a.tapped);}
// RENOWN, EVOLVE, MOBILIZE, CONNIVE.
{const s=table();const r=put(s,0,creature('Glory Knight','{1}{W}',2,2,'Renown 1'));s.phase='attack';E.attack(s,0,[r.id]);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(E.pw(r),3);assert(r.renowned);}
{const s=table();const ev=put(s,0,creature('Shifter','{G}',1,1,'Evolve'));lands(s,0,forest,2);const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');E.cast(s,0,bear.id,null);both(s);assert.equal(E.pw(ev),2);}
{const s=table();const m=put(s,0,creature('Horde Chief','{1}{R}',2,1,'Mobilize 2'));s.phase='attack';E.attack(s,0,[m.id]);assert.equal(s.attackers.length,3);
 let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[1].life,16);g=0;while(s.active===0&&g++<10)E.pass(s,s.priority);assert(!s.players[0].field.some(c=>c.name==='Warrior'),'sacrificed at the end step');}
{const s=table();lands(s,0,island,2);const sp=put(s,0,creature('Schemer','{1}{U}',1,1,'When this creature enters, it connives.'),'hand');const keep=put(s,0,creature('Elf','{G}',1,1),'hand');
 E.cast(s,0,sp.id,null);both(s);assert(s.stack.at(-1)?.ability);both(s);assert.equal(s.pending?.mode,'discard');E.lookDone(s,0,[keep.id]);assert.equal(E.pw(sp),2,'nonland discard: counter');}
// BATCH 7: cost reductions, regrow any card, adapt, amass, mill yourself, flying lords, one blocker only, heroic.
{const s=table();for(let i=0;i<3;i++)put(s,0,{name:'Cog',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:''});const g=creature('Cog Golem','{5}{U}',4,4,'Affinity for artifacts');assert.equal(kind(g),'creature');const gc=put(s,0,g,'hand');assert.equal(E.costFor(s,0,gc,null),'{2}{U}');
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3),'field',{tapped:true});const sh=put(s,0,spell('Cheap Shot','{3}{R}','This spell costs {2} less to cast if it targets a tapped creature.\nCheap Shot deals 4 damage to target creature.'),'hand');
 assert.equal(E.costFor(s,0,sh,ogre.id),'{1}{R}');put(s,0,creature('Teacher','{1}{U}',1,2,'Instant and sorcery spells you cast cost {1} less to cast.'));assert.equal(E.costFor(s,0,sh,ogre.id),'{R}');}
{const s=table();lands(s,0,island,2);const old=put(s,0,spell('Jolt','{R}','You gain 1 life.'),'graveyard');const r=put(s,0,spell('Recall','{1}{U}','Return target instant or sorcery card from your graveyard to your hand.'),'hand');E.cast(s,0,r.id,old.id);both(s);assert(s.players[0].hand.includes(old));}
{const s=table();const a=put(s,0,creature('Grower','{1}{G}',2,2,'{1}{G}: Adapt 2.'));lands(s,0,forest,4);E.activate(s,0,a.id,0);both(s);assert.equal(E.pw(a),4);E.activate(s,0,a.id,0);both(s);assert.equal(E.pw(a),4,'only without counters');}
{const s=table();lands(s,0,swamp,2);const am=put(s,0,spell('Rally Dead','{1}{B}','Amass Zombies 2.'),'hand');E.cast(s,0,am.id,null);both(s);const army=s.players[0].field.find(c=>/Army/.test(c.type_line));assert(army);E.check(s);assert.equal(E.pw(army),2);}
{const s=table();put(s,0,creature('Sky Lord','{2}{W}',2,2,'Other creatures you control with flying get +1/+1.'));const bird=put(s,0,creature('Bird','{W}',1,1,'Flying')),bear=put(s,0,creature('Bear','{1}{G}',2,2));E.check(s);assert.equal(E.pw(bird),2);assert.equal(E.pw(bear),2);}
{const s=table();const duel=put(s,0,creature('Duelist','{1}{R}',3,3,'This creature can’t be blocked by more than one creature.'));const b1=put(s,1,creature('Elf','{G}',1,1)),b2=put(s,1,creature('Elf','{G}',1,1));
 s.phase='attack';E.attack(s,0,[duel.id]);both(s);assert.throws(()=>E.block(s,1,{[duel.id]:[b1.id,b2.id]}),/more than one/);}
{const s=table();lands(s,0,plains,1);const h=put(s,0,creature('Brave Squire','{W}',1,1,'Heroic — Whenever you cast a spell that targets this creature, put a +1/+1 counter on this creature.'));const g=put(s,0,spell('Blessing','{W}','Target creature gets +1/+1 until end of turn.'),'hand');
 E.cast(s,0,g.id,h.id);assert.equal(s.stack.length,2,'heroic uses the stack');both(s);both(s);assert.equal(E.pw(h),3);}
// "X and Y": two readable effects joined by "and".
{const sp=spell('Lucky Find','{2}{R}','Draw two cards and create a Treasure token.','Sorcery');assert.deepEqual(E.support(sp).effects.map(e=>e.t),['draw','artifactTokens']);}
// SPREE: each chosen mode adds its cost.
{const sp=spell('Rail Blast','{R}','Spree (Choose one or more additional costs.)\n+ {2} — Rail Blast deals 4 damage to target creature.\n+ {1} — You gain 2 life.');const prof=E.support(sp);assert(prof.spree);assert.equal(prof.modes.length,2);
 const s=table();lands(s,0,mountain,4);const c=put(s,0,sp,'hand'),ogre=put(s,1,creature('Ogre','{2}{R}',3,3));assert.equal(E.costFor(s,0,c,null,{mode:[0,1]}),'{3}{R}');
 E.cast(s,0,c.id,ogre.id,null,{mode:[0,1]});both(s);assert(s.players[1].graveyard.includes(ogre));assert.equal(s.players[0].life,22);assert.equal(s.players[0].field.filter(f=>f.tapped).length,4);}
// BATCH 8: "it gets/gains" after a target, another creature you control, small unblockable, flier removal.
{const s=table();lands(s,0,plains,2);const bear=put(s,0,creature('Bear','{1}{G}',2,2));const g=put(s,0,spell('Bless','{1}{W}','Put a +1/+1 counter on target creature. It gains vigilance until end of turn.'),'hand');E.cast(s,0,g.id,bear.id);both(s);assert.equal(E.pw(bear),3);assert(E.has(bear,'vigilance'));}
{const s=table();const a=put(s,0,creature('Captain','{1}{W}',2,2,'When this creature enters, put a +1/+1 counter on another target creature you control.'));const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const card={...a,id:'zz'};assert.deepEqual(E.targets(s,0,{abilityProfile:{target:'creature-own-other'},source:a.id}),[bear.id]);}
{const s=table();lands(s,0,plains,2);const bird=put(s,1,creature('Bird','{W}',1,1,'Flying')),bear=put(s,1,creature('Bear','{1}{G}',2,2));const sp=put(s,0,spell('Sky Purge','{1}{W}','Destroy target artifact, enchantment, or creature with flying.'),'hand');
 assert(E.targets(s,0,sp).includes(bird.id));assert(!E.targets(s,0,sp).includes(bear.id));}
// BATCH 9: "that player", monstrosity, afflict, landfall effects, each player loses, top of library, extra land drop.
{const s=table();const r=put(s,0,creature('Ripper','{1}{R}',2,2,'Whenever this creature deals combat damage to a player, it deals 1 damage to that player.'));s.phase='attack';E.attack(s,0,[r.id]);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}g=0;while(s.stack.length&&g++<5)both(s);assert.equal(s.players[1].life,17);}
{const s=table();const m=put(s,0,creature('Brute','{2}{G}',3,3,'{3}{G}: Monstrosity 2.'));lands(s,0,forest,8);E.activate(s,0,m.id,0);both(s);assert.equal(E.pw(m),5);E.activate(s,0,m.id,0);both(s);assert.equal(E.pw(m),5);}
{const s=table();const a=put(s,0,creature('Tormentor','{2}{B}',3,2,'Afflict 2'));const w=put(s,1,creature('Wall','{1}{W}',0,5));s.phase='attack';E.attack(s,0,[a.id]);both(s);E.block(s,1,{[a.id]:[w.id]});assert.equal(s.players[1].life,18);}
{const s=table();put(s,0,creature('Gardener','{1}{G}',1,2,'Landfall — Whenever a land you control enters, you gain 1 life.'));const f=put(s,0,forest,'hand');E.land(s,0,f.id);both(s);assert.equal(s.players[0].life,21);}
{const s=table();lands(s,0,forest,1);const ex=put(s,0,spell('Explore Again','{G}','You may play an additional land this turn.\nDraw a card.','Sorcery'),'hand');const f1=put(s,0,forest,'hand'),f2=put(s,0,forest,'hand');E.land(s,0,f1.id);E.cast(s,0,ex.id,null);both(s);E.land(s,0,f2.id);assert(s.players[0].field.includes(f2));assert.throws(()=>E.land(s,0,put(s,0,forest,'hand').id));}
{const s=table();lands(s,0,island,3);const ogre=put(s,1,creature('Ogre','{2}{R}',3,3));const sp=put(s,0,spell('Lift Away','{2}{U}','Put target creature on top of its owner’s library.'),'hand');E.cast(s,0,sp.id,ogre.id);both(s);assert.equal(s.players[1].library[0],ogre);}
// COMMANDER POOL: kindred spells, artifact lands, infect, exalted, landwalk.
{assert.equal(kind(spell('Elf Call','{1}{G}','Draw a card.','Kindred Sorcery — Elf')),'spell');assert.equal(E.support(spell('Elf Snap','{G}','Draw a card.','Kindred Instant — Elf')).instant,true);
 assert.equal(kind({name:'Seat of Gears',type_line:'Artifact Land',mana_cost:'',oracle_text:'{T}: Add {U}.',keywords:[]}),'land');}
{const s=table();const rot=put(s,0,creature('Rot Fly','{1}{B}',2,2,'Flying\nInfect'));const bear=put(s,1,creature('Bear','{1}{G}',2,2));const fight2=E.support(rot).kw;assert(fight2.includes('infect'));
 s.phase='attack';E.attack(s,0,[rot.id]);let g=0;while(s.phase!=='main2'&&g++<10){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[1].poison,2);assert.equal(s.players[1].life,20);}
{const s=table();put(s,0,creature('Lone Knight','{1}{W}',2,2,'Exalted'));const a=put(s,0,creature('Bear','{1}{G}',2,2));s.phase='attack';E.attack(s,0,[a.id]);assert.equal(E.pw(a),3);}
{const s=table();const w=put(s,0,creature('Bog Stalker','{1}{B}',2,2,'Swampwalk'));lands(s,1,swamp,1);const b=put(s,1,creature('Bear','{1}{G}',2,2));s.phase='attack';E.attack(s,0,[w.id]);both(s);assert(!E.canBlock(b,w));}
// COMMANDER BATCH 2: protection, shroud, wither, undying, persist, bushido, horsemanship, split second, delayed draw, bloodthirst.
{const s=table();const pal=put(s,1,creature('White Knight','{W}{W}',2,2,'First strike\nProtection from black'));lands(s,0,swamp,2);const kill=put(s,0,spell('Slay','{1}{B}','Destroy target creature.'),'hand');assert(!E.targets(s,0,kill).includes(pal.id));
 const z=put(s,0,creature('Zombie','{1}{B}',2,2));assert(!E.canBlock(z,pal),'black creatures can’t block it');const sh=put(s,1,creature('Ghost','{2}{U}',2,2,'Shroud'));lands(s,1,island,2);assert(!E.targets(s,1,put(s,1,spell('Grow','{G}','Target creature gets +1/+1 until end of turn.'),'hand')).includes(sh.id));}
{const s=table();const w=put(s,0,creature('Wilt Rat','{1}{B}',2,2,'Wither'));const b=put(s,1,creature('Ogre','{2}{R}',3,3));s.phase='attack';E.attack(s,0,[w.id]);both(s);E.block(s,1,{[w.id]:[b.id]});let g=0;while(s.phase!=='main2'&&g++<10)E.pass(s,s.priority);assert.equal(b.counters['-1/-1'],2);assert.equal(E.pw(b),1);}
{const s=table();const u=put(s,0,creature('Undying Wolf','{1}{G}',2,2,'Undying'));lands(s,1,swamp,4);s.priority=1;const k1=put(s,1,spell('Slay','{1}{B}','Destroy target creature.'),'hand');E.cast(s,1,k1.id,u.id);both(s);
 assert(s.players[0].field.includes(u),'returns');assert.equal(E.pw(u),3);const k2=put(s,1,spell('Slay','{1}{B}','Destroy target creature.'),'hand');s.priority=1;E.cast(s,1,k2.id,u.id);both(s);assert(s.players[0].graveyard.includes(u),'not again with a counter');}
{const s=table();const sam=put(s,0,creature('Samurai','{1}{W}',2,2,'Bushido 1'));const b=put(s,1,creature('Bear','{1}{G}',2,2));s.phase='attack';E.attack(s,0,[sam.id]);both(s);E.block(s,1,{[sam.id]:[b.id]});assert.equal(E.pw(sam),3);}
{const s=table();lands(s,0,mountain,1);lands(s,1,island,2);const ss=put(s,0,spell('Quick Bolt','{R}','Split second\nQuick Bolt deals 2 damage to any target.'),'hand');const cs=put(s,1,spell('Counterspell','{U}{U}','Counter target spell.'),'hand');E.cast(s,0,ss.id,'player1');assert(!E.canCastNow(s,1,cs));}
{const s=table();lands(s,0,mountain,3);const gob=put(s,0,creature('Blood Goblin','{1}{R}',1,1,'Bloodthirst 2'),'hand');const sh=put(s,0,spell('Zap','{R}','Zap deals 1 damage to any target.'),'hand');E.cast(s,0,sh.id,'player1');both(s);E.cast(s,0,gob.id,null);both(s);assert.equal(E.pw(gob),3);}
// COMMANDER BATCH 3: painlands, sticky lands, multiplayer tapped lands, fear, flanking, buyback, commander lines.
{const pain={name:'Ember Grove',type_line:'Land',mana_cost:'',keywords:[],oracle_text:'{T}: Add {C}.\n{T}: Add {R} or {G}. Ember Grove deals 1 damage to you.'};assert.equal(kind(pain),'land');
 const s=table();put(s,0,pain);const sp=put(s,0,spell('Jolt','{R}','You gain 1 life.'),'hand');E.cast(s,0,sp.id,null);both(s);assert.equal(s.players[0].life,20,'took 1, gained 1');
 const s2=table();put(s2,0,pain);const art=put(s2,0,{name:'Cog',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:''},'hand');E.cast(s2,0,art.id,null);both(s2);assert.equal(s2.players[0].life,20,'colorless: no damage');}
{const s=table();const f=creature('Night Rider','{1}{B}',2,2,'Fear');const fr=put(s,0,f);const bear=put(s,1,creature('Bear','{1}{G}',2,2)),bat=put(s,1,creature('Bat','{B}',1,1));assert(!E.canBlock(bear,fr));assert(E.canBlock(bat,fr));}
{const s=table();const k=put(s,0,creature('Lancer','{1}{W}',2,2,'Flanking'));const b=put(s,1,creature('Bear','{1}{G}',2,2));s.phase='attack';E.attack(s,0,[k.id]);both(s);E.block(s,1,{[k.id]:[b.id]});assert.equal(E.pw(b),1);}
{const s=table();lands(s,0,mountain,4);const bb=put(s,0,spell('Again Bolt','{R}','Buyback {3}\nAgain Bolt deals 1 damage to any target.'),'hand');assert.equal(E.support(bb).buyback,'{3}');E.cast(s,0,bb.id,'player1',null,{buyback:true});both(s);assert(s.players[0].hand.includes(bb));assert.equal(s.players[1].life,19);}
{assert.equal(kind({name:'Walker Prime',type_line:'Legendary Planeswalker — Test',mana_cost:'{2}{W}',loyalty:'3',keywords:[],oracle_text:'+1: You gain 2 life.\n−2: Draw a card.\nWalker Prime can be your commander.'}),'planeswalker');
 assert.equal(kind({name:'Gilded Gate',type_line:'Land',mana_cost:'',keywords:[],oracle_text:'Gilded Gate enters tapped unless you have two or more opponents.\n{T}: Add {W} or {U}.'}),'land');}
// TWO-MANA SOURCES: Sol Ring pays {2} alone; a bounce land makes two colors.
{const s=table();const ring=put(s,0,{name:'Sun Ring',type_line:'Artifact',mana_cost:'{1}',keywords:[],oracle_text:'{T}: Add {C}{C}.'});assert.equal(kind(ring),'permanent');
 assert.deepEqual(E.payment(s.players[0],'{2}'),[ring.id]);const f=put(s,0,forest);assert.deepEqual(E.payment(s.players[0],'{1}{G}').sort(),[ring.id,f.id].sort());assert.deepEqual(E.payment(s.players[0],'{3}').length,2);assert.equal(E.payment(s.players[0],'{4}'),null);
 const s2=table();const k={name:'Sky Karoo',type_line:'Land',mana_cost:'',keywords:[],oracle_text:'Sky Karoo enters tapped.\n{T}: Add {W}{U}.'};assert.equal(kind(k),'land');const kk=put(s2,0,k);assert.deepEqual(E.payment(s2.players[0],'{W}{U}'),[kk.id]);assert.equal(E.payment(s2.players[0],'{W}{W}'),null);
 assert.equal(E.payment(s2.players[0],'{W}{U}',[kk.id]).length,1,'manual pick of one two-mana land');}
// Popular Commander cards: Signets, Talismans, bounce lands, Swords/Path/Beast Within, wraths, free spells, Reliquary Tower.
{const art=(name,text)=>({name,type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:text});
 const signet=art('Azorius Signet','{1}, {T}: Add {W}{U}.'),talis=art('Talisman of Progress','{T}: Add {C}.\n{T}: Add {W} or {U}. This artifact deals 1 damage to you.'.replace('This artifact','Talisman of Progress'));
 assert.equal(kind(signet),'permanent');assert.equal(kind(talis),'permanent');
 let s=table();put(s,0,forest);const sg=put(s,0,signet);
 assert.deepEqual(E.payment(s.players[0],'{W}{U}').sort(),[s.players[0].field[0].id,sg.id].sort(),'Forest pays the Signet: {W}{U}');
 assert.equal(E.payment(s.players[0],'{W}{U}{G}'),null,'two sources make at most two mana');
 s=table();put(s,0,signet);assert.equal(E.payment(s.players[0],'{W}'),null,'a Signet alone makes nothing');
 s=table();const t=put(s,0,talis);E.cast(s,0,put(s,0,creature('Hawk','{W}',1,1),'hand').id,null,[t.id]);assert.equal(s.players[0].life,19,'Talisman colored mana hurts');
 const bounce={name:'Azorius Chancery',type_line:'Land',mana_cost:'',oracle_text:"Azorius Chancery enters tapped.\nWhen Azorius Chancery enters, return a land you control to its owner's hand.\n{T}: Add {W}{U}."};
 assert.equal(kind(bounce),'land');s=table();const pl=put(s,0,plains,'field',{tapped:true});const ch=put(s,0,bounce,'hand');E.land(s,0,ch.id);assert(s.stack.at(-1)?.ability);both(s);assert(s.players[0].hand.some(c=>c.id===pl.id),'the tapped Plains returns to hand');assert(s.players[0].field.some(c=>c.id===ch.id));
 const swords=spell('Swords to Plowshares','{W}','Exile target creature. Its controller gains life equal to its power.');assert.equal(kind(swords),'spell');
 s=table();lands(s,0,plains,1);const ogre=put(s,1,creature('Ogre','{3}',3,3));E.cast(s,0,put(s,0,swords,'hand').id,ogre.id);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[1].life,23);assert(s.players[1].exile.some(c=>c.id===ogre.id));
 const path=spell('Path to Exile','{W}','Exile target creature. Its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle.');
 s=table();lands(s,0,plains,1);const elf=put(s,1,creature('Elf','{G}',1,1));const before=s.players[1].field.length;E.cast(s,0,put(s,0,path,'hand').id,elf.id);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[1].field.length,before,'Path gives a basic land');assert(s.players[1].field.some(c=>c.name==='Mountain'&&c.tapped));
 const beast=spell('Beast Within','{2}{G}','Destroy target permanent. Its controller creates a 3/3 green Beast creature token.');assert.equal(kind(beast),'spell');
 s=table();lands(s,0,forest,3);const rock=put(s,1,signet);E.cast(s,0,put(s,0,beast,'hand').id,rock.id);while(s.stack.length)E.pass(s,s.priority);assert(s.players[1].field.some(c=>/Beast/.test(c.name)));
 const wrath=spell('Wrath of God','{2}{W}{W}','Destroy all creatures. They can\'t be regenerated.','Sorcery');assert.deepEqual(E.support(wrath).effects,[{t:'mass',how:'destroy',ts:['creature'],noRegen:true}]);
 s=table();lands(s,0,plains,4);put(s,0,creature('Mine','{1}',1,1));put(s,1,creature('Theirs','{1}',2,2));put(s,1,creature('Wall','{1}',0,4,'Indestructible'));E.cast(s,0,put(s,0,wrath,'hand').id,null);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[0].field.filter(E.isCreature).length,0);assert.deepEqual(s.players[1].field.filter(E.isCreature).map(c=>c.name),['Wall']);
 const swat=spell('Deadly Rollick','{3}{B}','If you control a commander, you may cast this spell without paying its mana cost.\nExile target creature.'.replace('this spell','Deadly Rollick'));assert.equal(kind(swat),'spell');
 s=table();const v=put(s,1,creature('V','{1}',1,1)),dr=put(s,0,swat,'hand');assert.equal(E.costFor(s,0,dr,v.id),'{3}{B}');put(s,0,creature('Cmdr','{1}',1,1),'field',{isCommander:true});assert.equal(E.costFor(s,0,dr,v.id),'','free with a commander out');
 const tainted={name:'Tainted Wood',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{T}: Add {B} or {G}. Activate only if you control a Swamp.'};
 s=table();const tw=put(s,0,tainted);assert.equal(E.payment(s.players[0],'{G}'),null,'no Swamp: colorless only');put(s,0,swamp,'field',{tapped:true});assert.deepEqual(E.payment(s.players[0],'{G}'),[tw.id]);
 const cat={name:'Darkwater Catacombs',type_line:'Land',mana_cost:'',oracle_text:'{1}, {T}: Add {U}{B}.'},gate={name:'Mystic Gate',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{W/U}, {T}: Add {W}{W}, {W}{U}, or {U}{U}.'};
 s=table();put(s,0,mountain);put(s,0,cat);assert.equal(E.payment(s.players[0],'{U}{B}').length,2);
 s=table();put(s,0,mountain);put(s,0,gate);assert.equal(E.payment(s.players[0],'{W}{W}'),null,'Mystic Gate needs W or U to filter');s=table();put(s,0,plains);put(s,0,gate);assert.equal(E.payment(s.players[0],'{U}{U}').length,2);s=table();const mg=put(s,0,gate);assert.deepEqual(E.payment(s.players[0],'{1}'),[mg.id],'Mystic Gate still taps for {C}');
 const delta={name:'Polluted Delta',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life, Sacrifice this land: Search your library for an Island or Swamp card, put it onto the battlefield, then shuffle.'};
 assert.equal(kind(delta),'land');s=table();put(s,0,island,'library');const pd=put(s,0,delta);assert(E.canActivate(s,0,pd,0));E.activate(s,0,pd.id,0);assert.equal(s.players[0].life,19);while(s.stack.length&&!s.pending)E.pass(s,s.priority);
 if(s.pending?.kind==='look')E.lookDone(s,0,[s.pending.ids[0]]);assert(s.players[0].field.some(c=>c.name==='Island'&&!c.tapped),'the fetch puts an untapped Island onto the battlefield');assert(s.players[0].graveyard.some(c=>c.id===pd.id));
 const tower={name:'Reliquary Tower',type_line:'Land',mana_cost:'',oracle_text:'You have no maximum hand size.\n{T}: Add {C}.'};assert.equal(kind(tower),'land');
 const explo={name:'Exploration',type_line:'Enchantment',mana_cost:'{G}',cmc:1,oracle_text:'You may play an additional land on each of your turns.'};assert.equal(kind(explo),'permanent');
}
// Commander staples: combat-damage draw, life drain loops, death triggers, token doublers, Cultivate, Partner, Azusa, Mana Confluence.
{const ench=(name,text,cost='{2}')=>({name,type_line:'Enchantment',mana_cost:cost,cmc:2,oracle_text:text});
 let s=table();const bear=put(s,0,creature('Bear','{1}',2,2));put(s,0,ench('Mission','Whenever a creature you control deals combat damage to a player, draw a card.'));const hand=s.players[0].hand.length;
 s.phase='begin-combat';E.pass(s,0);while(s.phase!=='attack')E.pass(s,s.priority);E.attack(s,0,[bear.id]);while(!['end-combat','main2'].includes(s.phase)){if(s.phase==='block')E.block(s,1,{});else E.pass(s,s.priority);}assert.equal(s.players[0].hand.length,hand+1,'combat damage draws');
 s=table();put(s,0,ench('Sanguine Bond','Whenever you gain life, target opponent loses that much life.'));put(s,0,ench('Exquisite Blood','Whenever an opponent loses life, you gain that much life.'));lands(s,0,plains,1);E.cast(s,0,put(s,0,spell('Heal','{W}','You gain 3 life.'),'hand').id,null);while(s.stack.length)E.pass(s,s.priority);assert(s.result&&s.result.winner===0,'the Bond + Blood loop drains the opponent out');
 s=table();put(s,0,ench('Shelters','Whenever another creature you control dies, each opponent loses 1 life.'));const v=put(s,0,creature('V','{1}',1,1));lands(s,0,mountain,1);E.cast(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,v.id);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[1].life,19,'death trigger drains');
 s=table();put(s,0,ench('Anointed Procession','If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.'));lands(s,0,plains,2);E.cast(s,0,put(s,0,spell('Raise the Alarm','{1}{W}','Create two 1/1 white Soldier creature tokens.'),'hand').id,null);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[0].field.filter(c=>c.token).length,4);
 const cult=spell('Cultivate','{2}{G}','Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.','Sorcery');assert.equal(kind(cult),'spell');
 s=table();put(s,0,forest,'library');put(s,0,island,'library');lands(s,0,forest,3);E.cast(s,0,put(s,0,cult,'hand').id,null);while(s.stack.length&&!s.pending)E.pass(s,s.priority);E.lookDone(s,0,s.pending.ids.slice(0,2));assert.equal(s.players[0].field.filter(c=>E.isLand(c)&&c.tapped).length>=1,true);assert.equal(s.players[0].hand.filter(E.isLand).length,1,'one land to hand');
 assert.equal(kind(creature('Kodama','{2}{G}',2,2,'Reach\nPartner')),'creature','Partner is deck building only');
 const azusa=creature('Azusa','{2}{G}',0,1,'You may play two additional lands on each of your turns.');assert.equal(kind(azusa),'creature');
 s=table();put(s,0,azusa);s.phase='end';s.active=0;const t0=s.turn;while(s.turn<t0+2){if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='discard')E.discard(s,s.active,s.players[s.active].hand[0].id);else E.pass(s,s.priority);}assert.equal(E.landPlaysRemaining(s.players[0]),3);
 const conf={name:'Mana Confluence',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life: Add one mana of any color.'};assert.equal(kind(conf),'land');s=table();const mc=put(s,0,conf);E.cast(s,0,put(s,0,creature('Hawk','{U}',1,1),'hand').id,null,[mc.id]);assert.equal(s.players[0].life,19);
 const sheol=creature('Sheoldred','{2}{B}{B}',4,5,'Deathtouch\nWhenever you draw a card, you gain 2 life.\nWhenever an opponent draws a card, they lose 2 life.');assert.equal(kind(sheol),'creature');
}
// Propaganda, Exotic Orchard, Blasphemous Act, Medallions, Impact Tremors, Leyline of Anticipation and friends.
{const ench=(name,text,cost='{2}')=>({name,type_line:'Enchantment',mana_cost:cost,cmc:2,oracle_text:text});
 let s=table();put(s,1,ench('Propaganda',"Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you."));const a=put(s,0,creature('A','{1}',2,2)),b=put(s,0,creature('B','{1}',2,2));lands(s,0,forest,2);s.phase='attack';
 assert.throws(()=>E.attack(s,0,[a.id,b.id]),/costs \{4\}/);E.attack(s,0,[a.id]);assert.equal(s.players[0].field.filter(c=>E.isLand(c)&&c.tapped).length,2,'paid {2}');
 const orch={name:'Exotic Orchard',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add one mana of any color that a land an opponent controls could produce.'};assert.equal(kind(orch),'land');
 s=table();const eo=put(s,0,orch);put(s,1,island);E.check(s);assert.deepEqual(E.manaColors(eo),['U']);
 const act=spell('Blasphemous Act','{8}{R}','This spell costs {1} less to cast for each creature on the battlefield.\nBlasphemous Act deals 13 damage to each creature.'.replace('This spell','Blasphemous Act'),'Sorcery');assert.equal(kind(act),'spell');
 s=table();for(let i=0;i<5;i++)put(s,1,creature('C'+i,'{1}',1,1));assert.equal(E.costFor(s,0,put(s,0,act,'hand'),null),'{3}{R}');
 s=table();put(s,0,{name:'Ruby Medallion',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'Red spells you cast cost {1} less to cast.'});assert.equal(E.costFor(s,0,put(s,0,spell('Bolt2','{2}{R}','Bolt2 deals 3 damage to any target.'),'hand'),null),'{1}{R}');
 s=table();put(s,0,ench('Impact Tremors','Whenever a creature you control enters, Impact Tremors deals 1 damage to each opponent.'));lands(s,0,forest,1);E.cast(s,0,put(s,0,creature('Elf','{G}',1,1),'hand').id,null);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[1].life,19);
 s=table();put(s,0,ench('Leyline','You may cast spells as though they had flash.'));s.active=1;s.phase='upkeep';s.priority=0;lands(s,0,forest,2);E.cast(s,0,put(s,0,creature('Bear','{1}{G}',2,2),'hand').id,null);assert.equal(s.stack.length,1,'flash creature on the opponent turn');
 s=table();put(s,1,ench('Silence','Your opponents can\'t cast spells during your turn.'));s.active=1;s.phase='main1';s.priority=0;lands(s,0,mountain,1);assert.equal(E.canCastNow(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand')),false);
 s=table();put(s,0,ench('Boon Reflection','If you would gain life, you gain twice that much life instead.'));lands(s,0,plains,1);E.cast(s,0,put(s,0,spell('Heal','{W}','You gain 3 life.'),'hand').id,null);while(s.stack.length)E.pass(s,s.priority);assert.equal(s.players[0].life,26);
}
// Edicts, Annihilator, magecraft, draw triggers, black-creature enters, opponent upkeeps, big-creature discounts.
{const ench=(name,text,cost='{2}')=>({name,type_line:'Enchantment',mana_cost:cost,cmc:2,oracle_text:text});const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 let s=table();put(s,0,ench('Grave Pact','Whenever a creature you control dies, each other player sacrifices a creature.'));const v=put(s,0,creature('V','{1}',1,1));put(s,1,creature('Big','{4}',5,5));const small=put(s,1,creature('Small','{1}',1,1));lands(s,0,mountain,1);
 E.cast(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,v.id);res(s);assert(s.players[1].graveyard.some(c=>c.id===small.id),'Grave Pact takes the weakest creature');assert.equal(s.players[1].field.length,1);
 const edict=spell('Diabolic Edict','{1}{B}','Target player sacrifices a creature.');assert.equal(E.support(edict).target,'player');
 s=table();put(s,1,creature('X','{1}',2,2));lands(s,0,swamp,2);E.cast(s,0,put(s,0,edict,'hand').id,'player1');res(s);assert.equal(s.players[1].field.length,0);
 const crusher=creature("Crusher",'{8}',8,8,'Annihilator 2\nCrusher attacks each combat if able.'.split('\n')[0]);assert.equal(kind(crusher),'creature');
 s=table();const cr=put(s,0,crusher);lands(s,1,forest,3);s.phase='attack';E.attack(s,0,[cr.id]);res(s);assert.equal(s.players[1].field.length,1,'annihilator 2 sacrifices two permanents');
 const arch=creature('Archmage','{2}{U}',2,2,'Magecraft — Whenever you cast or copy an instant or sorcery spell, draw a card.');assert.equal(kind(arch),'creature');
 s=table();put(s,0,arch);lands(s,0,mountain,1);let h=s.players[0].hand.length;E.cast(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,'player1');res(s);assert.equal(s.players[0].hand.length,h+1,'magecraft draws');
 s=table();put(s,0,creature('Niv','{4}',5,5,'Whenever you draw a card, each opponent loses 1 life.'));E.draw(s,0);E.draw(s,0);assert.equal(s.players[1].life,18);
 const ayara={...creature('Ayara','{B}{B}{B}',2,3,'Whenever Ayara or another black creature you control enters, each opponent loses 1 life and you gain 1 life.')};assert.equal(kind(ayara),'creature');
 s=table();lands(s,0,swamp,4);E.cast(s,0,put(s,0,ayara,'hand').id,null);res(s);assert.equal(s.players[1].life,19,'Ayara counts itself');E.cast(s,0,put(s,0,creature('Rat','{B}',1,1),'hand').id,null);res(s);assert.equal(s.players[1].life,18);
 lands(s,0,forest,1);E.cast(s,0,put(s,0,creature('Elf','{G}',1,1),'hand').id,null);res(s);assert.equal(s.players[1].life,18,'green creatures do not count');
 const sw=creature('Whispering One','{5}{B}{B}',6,6,"Swampwalk\nAt the beginning of each opponent's upkeep, that player sacrifices a creature.".split('\n')[1]);assert.equal(kind(sw),'creature');
 s=table();put(s,0,sw);put(s,1,creature('Y','{1}',2,2));s.phase='end';s.active=0;const t0=s.turn;while(!(s.turn>t0&&s.phase!=='upkeep'&&s.phase!=='untap')){if(s.phase==='discard')E.discard(s,s.active,s.players[s.active].hand[0].id);else E.pass(s,s.priority);}assert.equal(s.players[1].field.length,0,'the opponent sacrifices on their upkeep');
 s=table();put(s,0,creature('Goreclaw','{3}{G}',4,3,'Creature spells you cast with power 4 or greater cost {2} less to cast.'));assert.equal(E.costFor(s,0,put(s,0,creature('Huge','{4}{G}{G}',6,6),'hand'),null),'{2}{G}{G}');assert.equal(E.costFor(s,0,put(s,0,creature('Tiny','{1}{G}',1,1),'hand'),null),'{1}{G}');
 s=table();put(s,0,creature('Danitha','{2}{W}',2,2,'Aura and Equipment spells you cast cost {1} less to cast.'));assert.equal(E.costFor(s,0,put(s,0,{name:'Sword',type_line:'Artifact — Equipment',mana_cost:'{3}',cmc:3,oracle_text:'Equipped creature gets +2/+2.\nEquip {2}'},'hand'),null),'{2}');
 assert.equal(kind(creature('Goreclaw2','{3}{G}',4,3,'Whenever Goreclaw2 attacks, each creature you control with power 4 or greater gets +1/+1 and gains trample until end of turn.')),'creature');
}
// COMMANDER STAPLES (2026-12-09): tutors, color/type removal, reanimation, draw by count, untapping lands, painful lands.
{const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 const art=(name,p,t)=>({name,type_line:'Artifact Creature — Golem',mana_cost:'{3}',cmc:3,power:String(p),toughness:String(t),oracle_text:''});
 let s=table();lands(s,0,swamp,2);const golem=put(s,1,art('Golem',3,3)),bear=put(s,1,creature('Bear','{1}{G}',2,2));const gftt=put(s,0,spell('Go for the Throat','{1}{B}','Destroy target nonartifact creature.'),'hand');
 assert.deepEqual(E.targets(s,0,gftt),[bear.id],'nonartifact only');E.cast(s,0,gftt.id,bear.id);res(s);assert.ok(s.players[1].graveyard.some(c=>c.id===bear.id));
 s=table();lands(s,0,swamp,2);const blk=put(s,1,creature('Knight','{B}',2,2));const wht=put(s,1,creature('Monk','{W}',2,2));assert.deepEqual(E.targets(s,0,put(s,0,spell('Doom Blade','{1}{B}','Destroy target nonblack creature.'),'hand')),[wht.id]);
 // Vampiric Tutor: the best card goes on top; Entomb: into the graveyard.
 s=table();lands(s,0,swamp,1);s.mode='bot';s.active=1;s.priority=1;s.phase='main1';s.players[1].library=[creature('Small','{1}',1,1),{...creature('Huge','{7}',7,7),cmc:7},forest].map((c,i)=>({...E.clone(c),id:'L'+i,owner:1}));lands(s,1,swamp,1);
 const vt=put(s,1,spell('Vampiric Tutor','{B}','Search your library for a card, then shuffle and put that card on top. You lose 2 life.'),'hand');assert.equal(kind(vt),'spell');E.cast(s,1,vt.id,null);res(s);assert.equal(s.players[1].library[0].name,'Huge');assert.equal(s.players[1].life,18);
 assert.equal(kind(spell('Entomb','{B}','Search your library for a card, put that card into your graveyard, then shuffle.')),'spell');
 assert.equal(kind(spell('Enlightened Tutor','{W}','Search your library for an artifact or enchantment card, reveal it, then shuffle and put that card on top.')),'spell');
 assert.equal(kind(spell('Buried Alive','{2}{B}','Search your library for up to three creature cards, put them into your graveyard, then shuffle.','Sorcery')),'spell');
 // Reanimate: from any graveyard, and you lose life equal to its mana value.
 s=table();lands(s,0,swamp,1);const dead=put(s,1,{...creature('Titan','{6}',6,6),cmc:6},'graveyard');const rean=put(s,0,spell('Reanimate','{B}','Put target creature card from a graveyard onto the battlefield under your control. You lose life equal to that card\'s mana value.','Sorcery'),'hand');
 E.cast(s,0,rean.id,dead.id);res(s);assert.ok(s.players[0].field.some(c=>c.id===dead.id));assert.equal(s.players[0].life,14);
 // Draw by count; untap lands.
 s=table();lands(s,0,forest,5);put(s,0,creature('A','{1}',1,1));put(s,0,creature('B','{1}',5,5));const h=s.players[0].hand.length;
 E.cast(s,0,put(s,0,spell("Rishkar's Expert","{4}{G}",'Draw cards equal to the greatest power among creatures you control.','Sorcery'),'hand').id,null);res(s);assert.equal(s.players[0].hand.length,h+5);
 assert.equal(kind(spell('Snap','{1}{U}','Return target creature to its owner\'s hand. Untap up to two lands.')),'spell');
 // Ancient Tomb, City of Brass, reveal lands, pay-3-life lands.
 const tomb=E.support({name:'Ancient Tomb',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}{C}. Ancient Tomb deals 2 damage to you.'});assert.equal(tomb.kind,'land');assert.equal(tomb.lifeTap,2);assert.deepEqual(tomb.units,[['C'],['C']]);
 assert.equal(E.support({name:'City of Brass',type_line:'Land',mana_cost:'',oracle_text:'Whenever City of Brass becomes tapped, it deals 1 damage to you.\n{T}: Add one mana of any color.'.replace('it deals','City of Brass deals')}).lifeTap,1);
 const choked={name:'Choked Estuary',type_line:'Land',mana_cost:'',oracle_text:"As Choked Estuary enters, you may reveal an Island or Swamp card from your hand. If you don't, Choked Estuary enters tapped.\n{T}: Add {U} or {B}."};
 s=table();let c1=put(s,0,choked,'hand');put(s,0,island,'hand');s.phase='main1';s.active=0;s.priority=0;E.land(s,0,c1.id);assert.equal(s.players[0].field.find(c=>c.id===c1.id).tapped,false,'revealed an Island');
 s=table();c1=put(s,0,choked,'hand');s.phase='main1';s.active=0;s.priority=0;E.land(s,0,c1.id);assert.equal(s.players[0].field.find(c=>c.id===c1.id).tapped,true,'nothing to reveal');
 // Nature's Claim: its controller gains 4 life. Reclamation Sage: may destroy on entering.
 s=table();lands(s,0,forest,1);const rock=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''});E.cast(s,0,put(s,0,spell("Nature's Claim",'{G}','Destroy target artifact or enchantment. Its controller gains 4 life.'),'hand').id,rock.id);res(s);assert.equal(s.players[1].life,24);
 assert.equal(kind(creature('Reclamation Sage','{2}{G}',2,1,'When Reclamation Sage enters, you may destroy target artifact or enchantment.')),'creature');
}
// TRIBAL (2026-12-09): "choose a creature type" cards pick the deck's most common type as they enter.
{const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 const elf=(n,p=1)=>({...creature(n,'{G}',p,p),type_line:'Creature — Elf'}),gob=n=>({...creature(n,'{R}',1,1),type_line:'Creature — Goblin'});
 const art=(name,cost,text)=>({name,type_line:'Artifact',mana_cost:cost,cmc:cost.match(/\{/g).length,oracle_text:text});
 let s=table();s.players[0].library=[elf('E1'),elf('E2'),elf('E3'),gob('G1')].map((c,i)=>({...E.clone(c),id:'lib'+i,owner:0}));lands(s,0,forest,4);
 const e1=put(s,0,elf('Llanowar')),g1=put(s,0,gob('Raider'));
 const banner=put(s,0,art('Patchwork Banner','{3}','As this artifact enters, choose a creature type.\nCreatures you control of the chosen type get +1/+1.\n{T}: Add one mana of any color.'),'hand');
 assert.equal(kind(banner),'permanent');E.cast(s,0,banner.id,null);res(s);const b=s.players[0].field.find(c=>c.id===banner.id);
 assert.equal(b.chosenType,'Elf');E.check(s);assert.equal(E.pw(e1),2,'Elves get +1/+1');assert.equal(E.pw(g1),1,'Goblins do not');
 // Urza's Incubator: Elf spells cost {2} less for everyone.
 const inc=put(s,0,art("Urza's Incubator",'{3}','As this artifact enters, choose a creature type.\nCreature spells of the chosen type cost {2} less to cast.'),'field',{chosenType:'Elf'});
 assert.equal(E.costFor(s,0,put(s,0,{...creature('Big Elf','{3}{G}',4,4),type_line:'Creature — Elf'},'hand'),null),'{1}{G}');
 assert.equal(E.costFor(s,1,put(s,1,{...creature('Big Elf','{3}{G}',4,4),type_line:'Creature — Elf'},'hand'),null),'{1}{G}','every player');
 assert.equal(E.costFor(s,0,put(s,0,{...creature('Big Gob','{3}{R}',4,4),type_line:'Creature — Goblin'},'hand'),null),'{3}{R}');
 // Metallic Mimic: other Elves enter with a +1/+1 counter.
 s=table();s.players[0].library=[elf('E1'),elf('E2')].map((c,i)=>({...E.clone(c),id:'lib'+i,owner:0}));lands(s,0,forest,3);
 const mimic=put(s,0,{name:'Metallic Mimic',type_line:'Artifact Creature — Shapeshifter',mana_cost:'{2}',cmc:2,power:'2',toughness:'1',oracle_text:'As this creature enters, choose a creature type.\nThis creature is the chosen type in addition to its other types.\nEach other creature you control of the chosen type enters with an additional +1/+1 counter on it.'},'hand');
 assert.equal(kind(mimic),'creature');E.cast(s,0,mimic.id,null);res(s);const m1=s.players[0].field.find(c=>c.id===mimic.id);assert.equal(m1.chosenType,'Elf');
 const e2=put(s,0,elf('Elvish Mystic'),'hand');E.cast(s,0,e2.id,null);res(s);assert.equal(s.players[0].field.find(c=>c.id===e2.id).counters['+1/+1'],1);
 // Herald's Horn: an Elf on top goes to hand at upkeep; Vanquisher's Banner draws on Elf spells.
 assert.equal(kind(art("Herald's Horn",'{3}',"As this artifact enters, choose a creature type.\nCreature spells you cast of the chosen type cost {1} less to cast.\nAt the beginning of your upkeep, look at the top card of your library. If it's a creature card of the chosen type, you may reveal it and put it into your hand.")),'permanent');
 assert.equal(kind(art("Vanquisher's Banner",'{5}','As this artifact enters, choose a creature type.\nCreatures you control of the chosen type get +1/+1.\nWhenever you cast a creature spell of the chosen type, draw a card.')),'permanent');
 // Kindred Dominance keeps your best type; Distant Melody counts it.
 s=table();lands(s,0,swamp,7);const k1=put(s,0,elf('Keep')),k2=put(s,0,elf('Keep2')),o1=put(s,1,gob('Gone')),o2=put(s,1,{...creature('Wall','{1}',0,4),type_line:'Creature — Wall'});
 E.cast(s,0,put(s,0,spell('Kindred Dominance','{5}{B}{B}',"Choose a creature type. Destroy all creatures that aren't of the chosen type.",'Sorcery'),'hand').id,null);res(s);
 assert.deepEqual(s.players[0].field.filter(c=>/Elf/.test(c.type_line)).map(c=>c.id),[k1.id,k2.id]);assert.equal(s.players[1].field.filter(c=>/Creature/.test(c.type_line)).length,0);
 s=table();lands(s,0,island,4);put(s,0,elf('A'));put(s,0,elf('B'));put(s,0,gob('C'));const hh=s.players[0].hand.length;
 E.cast(s,0,put(s,0,spell('Distant Melody','{3}{U}','Choose a creature type. Draw a card for each permanent you control of that type.','Sorcery'),'hand').id,null);res(s);assert.equal(s.players[0].hand.length,hh+2,'two Elves');
}
// BLUE STAPLES (2026-12-09): Gilded Lotus, Brainstorm, Ponder, Rhystic Study, Esper Sentinel, overload (Cyclonic Rift).
{const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 // Gilded Lotus: three mana, all one color.
 let s=table();const lotus=put(s,0,{name:'Gilded Lotus',type_line:'Artifact',mana_cost:'{5}',cmc:5,oracle_text:'{T}: Add three mana of any one color.'});assert.equal(kind(lotus),'permanent');
 assert.deepEqual(E.payment(s.players[0],'{U}{U}{1}'),[lotus.id]);assert.equal(E.payment(s.players[0],'{U}{B}'),null,'not two colors');assert.deepEqual(E.payment(s.players[0],'{2}{G}'),[lotus.id]);
 // Brainstorm: draw three, put two back; the first picked ends on top.
 s=table();lands(s,0,island,1);const bs=put(s,0,spell('Brainstorm','{U}','Draw three cards, then put two cards from your hand on top of your library in any order.'),'hand');const keepIt=put(s,0,forest,'hand');
 E.cast(s,0,bs.id,null);res(s);assert.equal(s.pending.mode,'putback');assert.equal(s.players[0].hand.length,4);const h=s.players[0].hand.slice();
 assert.throws(()=>E.lookDone(s,0,[h[0].id]),/Choose 2/);E.lookDone(s,0,[h[1].id,h[2].id]);assert.equal(s.players[0].hand.length,2);assert.equal(s.players[0].library[0].id,h[1].id);assert.equal(s.pending,null);
 // Ponder: pick the order, or none to shuffle; then draw.
 s=table();lands(s,0,island,1);const lib=s.players[0].library;['P0','P1','P2'].forEach((n,i)=>{lib[i]={...lib[i],name:n,id:'pon'+i};});
 const po=put(s,0,spell('Ponder','{U}','Look at the top three cards of your library, then put them back in any order. You may shuffle.\nDraw a card.','Sorcery'),'hand');assert.equal(kind(po),'spell');
 E.cast(s,0,po.id,null);res(s);assert.equal(s.pending.mode,'arrange');assert.throws(()=>E.lookDone(s,0,['pon2']),/Put all 3/);E.lookDone(s,0,['pon2','pon0','pon1']);
 assert.equal(s.players[0].hand.at(-1).id,'pon2','drew the one put on top');assert.deepEqual(s.players[0].library.slice(0,2).map(c=>c.id),['pon0','pon1']);
 // Rhystic Study: you get Pay / Don't pay; the practice opponent pays when it can.
 s=table();const rs=put(s,1,{name:'Rhystic Study',type_line:'Enchantment',mana_cost:'{2}{U}',cmc:3,oracle_text:'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.'});assert.equal(kind(rs),'permanent');
 lands(s,0,mountain,2);const opp=s.players[1].hand.length;E.cast(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,'player1');
 assert.equal(s.pending.mode,'tax');E.lookDone(s,0,[]);assert.equal(s.players[1].hand.length,opp+1,'did not pay: they draw');res(s);assert.equal(s.players[1].life,18);
 E.cast(s,0,put(s,0,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,'player1');assert.equal(s.pending,null,'no mana left to pay');assert.equal(s.players[1].hand.length,opp+2);
 s=table();put(s,0,{name:'Rhystic Study',type_line:'Enchantment',mana_cost:'{2}{U}',cmc:3,oracle_text:'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.'});lands(s,1,mountain,2);s.active=1;s.priority=1;
 const mine=s.players[0].hand.length;E.cast(s,1,put(s,1,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand').id,'player0');assert.equal(s.players[0].hand.length,mine,'the opponent paid');assert(s.players[1].field.every(l=>l.tapped));
 // Esper Sentinel: only the first noncreature spell each turn, X = its power.
 assert.equal(kind({...creature('Esper Sentinel','{W}',1,1,"Whenever an opponent casts their first noncreature spell each turn, draw a card unless that player pays {X}, where X is Esper Sentinel's power."),type_line:'Artifact Creature — Human Soldier'}),'creature');
 // Cyclonic Rift: one target, or overloaded, everything you don't control.
 s=table();lands(s,0,island,7);const mineRock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''}),a1=put(s,1,creature('Bear','{1}{G}',2,2)),a2=put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const rift=put(s,0,spell('Cyclonic Rift','{1}{U}',"Return target nonland permanent you don't control to its owner's hand.\nOverload {6}{U} (You may cast this spell for its overload cost. If you do, change its text by replacing all instances of \"target\" with \"each.\")"),'hand');
 assert.deepEqual(E.targets(s,0,rift).sort(),[a1.id,a2.id].sort());E.cast(s,0,rift.id,null,null,{overload:true});res(s);
 assert.equal(s.players[1].field.filter(c=>!/Land/.test(c.type_line)).length,0);assert(s.players[0].field.some(c=>c.id===mineRock.id),'yours stay');assert.equal(s.players[0].graveyard.at(-1).id,rift.id);assert.equal(s.players[0].graveyard.at(-1).abilityProfile,undefined);
}
// MORE STAPLES (2026-12-09): Urborg, Chromatic Lantern, Temple of the False God, Fabled Passage, Swan Song, Arcane Denial,
// Gray Merchant, Windfall, Growth Spiral, Command Beacon, Sensei's Top, Garruk's Uprising, Morbid Opportunist.
{const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 const land2=(name,text)=>({name,type_line:'Land',mana_cost:'',oracle_text:text});
 let s=table();lands(s,0,forest,1);put(s,1,land2('Urborg, Tomb of Yawgmoth','Each land is a Swamp in addition to its other land types.'));E.check(s);
 assert.ok(E.payment(s.players[0],'{B}'),'Urborg makes your Forest a Swamp too');
 s=table();lands(s,0,forest,1);put(s,0,{name:'Chromatic Lantern',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'Lands you control have "{T}: Add one mana of any color."\n{T}: Add one mana of any color.'},'field',{tapped:true});E.check(s);assert.ok(E.payment(s.players[0],'{U}'));
 s=table();const temple=put(s,0,land2('Temple of the False God','{T}: Add {C}{C}. Activate only if you control five or more lands.'));lands(s,0,forest,3);assert.equal(E.payment(s.players[0],'{5}'),null,'four lands: no mana from the Temple');put(s,0,forest);assert.ok(E.payment(s.players[0],'{6}'));
 // Fabled Passage: untaps the land when you have four.
 s=table();lands(s,0,forest,3);s.players[0].library.unshift({...E.clone(forest),id:'fp1',owner:0});const fp=put(s,0,land2('Fabled Passage','{T}, Sacrifice Fabled Passage: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. Then if you control four or more lands, untap that land.'));
 E.activate(s,0,fp.id,0);res(s);if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);const got=s.players[0].field.find(c=>c.id===s.lastFetched);assert.ok(got);assert.equal(got.tapped,false);
 // Swan Song: only enchantments, instants and sorceries; the caster gets a Bird.
 s=table();lands(s,1,mountain,1);lands(s,0,island,1);s.active=1;s.priority=1;const shock=put(s,1,spell('Shock','{R}','Shock deals 2 damage to any target.'),'hand');E.cast(s,1,shock.id,'player0');
 const swan=put(s,0,spell('Swan Song','{U}','Counter target enchantment, instant, or sorcery spell. Its controller creates a 2/2 blue Bird creature token with flying.'),'hand');assert.deepEqual(E.targets(s,0,swan),[shock.id]);
 E.pass(s,1);E.cast(s,0,swan.id,shock.id);res(s);assert.equal(s.players[0].life,20);assert.ok(s.players[1].field.some(c=>c.name==='Bird token'));
 // Arcane Denial: they draw two, you draw one, next upkeep.
 assert.equal(kind(spell('Arcane Denial','{1}{U}',"Counter target spell. Its controller may draw up to two cards at the beginning of the next turn's upkeep.\nYou draw a card at the beginning of the next turn's upkeep.")),'spell');
 // Gray Merchant: devotion to black.
 s=table();lands(s,0,swamp,5);put(s,0,{...creature('Knight','{B}{B}',2,2)});const gm=put(s,0,creature('Gray Merchant of Asphodel','{3}{B}{B}',2,4,'When Gray Merchant of Asphodel enters, each opponent loses X life, where X is your devotion to black. You gain life equal to the life lost this way.'),'hand');
 E.cast(s,0,gm.id,null);res(s);assert.equal(s.players[1].life,16);assert.equal(s.players[0].life,24);
 // Windfall.
 s=table();lands(s,0,island,3);for(let i=0;i<5;i++)put(s,1,forest,'hand');put(s,0,forest,'hand');E.cast(s,0,put(s,0,spell('Windfall','{2}{U}','Each player discards their hand, then draws cards equal to the greatest number of cards a player discarded this way.','Sorcery'),'hand').id,null);res(s);
 assert.equal(s.players[0].hand.length,5);assert.equal(s.players[1].hand.length,5);
 // Growth Spiral: pick a land from your hand.
 s=table();lands(s,0,forest,1);lands(s,0,island,1);const gl=put(s,0,island,'hand');E.cast(s,0,put(s,0,spell('Growth Spiral','{G}{U}','Draw a card. You may put a land card from your hand onto the battlefield.'),'hand').id,null);res(s);
 assert.equal(s.pending.mode,'handland');E.lookDone(s,0,[gl.id]);assert.ok(s.players[0].field.some(c=>c.id===gl.id));
 // Command Beacon.
 s=table();const cmdr=put(s,0,creature('Boss','{2}{G}',3,3),'commandZone');const cb=put(s,0,land2('Command Beacon','{T}: Add {C}.\n{T}, Sacrifice Command Beacon: Put your commander into your hand from the command zone.'));E.activate(s,0,cb.id,0);res(s);assert.ok(s.players[0].hand.some(c=>c.id===cmdr.id));
 // Sensei's Divining Top: draw, then it goes on top.
 s=table();lands(s,0,island,1);const top=put(s,0,{name:"Sensei's Divining Top",type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:"{1}: Look at the top three cards of your library, then put them back in any order.\n{T}: Draw a card, then put Sensei's Divining Top on top of its owner's library."});assert.equal(kind(top),'permanent');
 E.activate(s,0,top.id,1);res(s);assert.equal(s.players[0].library[0].id,top.id);
 // Garruk's Uprising: draws only with a big creature.
 s=table();lands(s,0,forest,3);put(s,0,creature('Beast','{4}',4,4));const hh=s.players[0].hand.length;E.cast(s,0,put(s,0,{name:"Garruk's Uprising",type_line:'Enchantment',mana_cost:'{2}{G}',cmc:3,oracle_text:"When Garruk's Uprising enters, if you control a creature with power 4 or greater, draw a card.\nCreatures you control have trample."},'hand').id,null);res(s);assert.equal(s.players[0].hand.length,hh+1);
 assert.equal(kind(creature('Morbid Opportunist','{2}{B}',1,3,'Whenever one or more other creatures die, draw a card. This ability triggers only once each turn.')),'creature');
}
// MANA POOL + SACRIFICE OUTLETS (2026-12-10): Dark Ritual, Ashnod's Altar, Phyrexian Altar, Viscera Seer, Goblin Bombardment.
{const res=s=>{while(s.stack.length&&!s.pending)E.pass(s,s.priority);};
 let s=table();lands(s,0,swamp,1);const dr=put(s,0,spell('Dark Ritual','{B}','Add {B}{B}{B}.'),'hand');E.cast(s,0,dr.id,null);res(s);
 assert.equal(s.players[0].pool.length,3,'three black floating');const big=put(s,0,creature('Horror','{1}{B}{B}',4,4),'hand');
 E.cast(s,0,big.id,null);assert.equal(s.players[0].pool.length,0,'pool spent first');res(s);assert.ok(s.players[0].field.some(c=>c.id===big.id));
 // Floating mana empties when the step ends.
 s=table();lands(s,0,swamp,1);E.cast(s,0,put(s,0,spell('Dark Ritual','{B}','Add {B}{B}{B}.'),'hand').id,null);res(s);assert.equal(s.players[0].pool.length,3);E.pass(s,0);E.pass(s,1);assert.equal(s.players[0].pool.length,0,'gone after the step');
 // Ashnod's Altar: pick the creature; mana right away (no stack).
 s=table();const altar=put(s,0,{name:"Ashnod's Altar",type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'Sacrifice a creature: Add {C}{C}.'});const tok=put(s,0,{...creature('Goblin','{R}',1,1),token:true});const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 assert.ok(E.canActivate(s,0,altar,0));E.activate(s,0,altar.id,0,null,null,bear.id);assert.equal(s.stack.length,0);assert.equal(s.players[0].pool.length,2);assert.ok(!s.players[0].field.some(c=>c.id===bear.id));assert.ok(s.players[0].field.some(c=>c.id===tok.id));
 assert.ok(E.payment(s.players[0],'{2}'),'altar mana pays');
 // Left to the engine, the token goes first.
 E.activate(s,0,altar.id,0);assert.ok(!s.players[0].field.some(c=>c.id===tok.id));assert.equal(E.canActivate(s,0,altar,0),false,'nothing left to sacrifice');
 // Phyrexian Altar: any color.
 s=table();const pa=put(s,0,{name:'Phyrexian Altar',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:'Sacrifice a creature: Add one mana of any color.'});put(s,0,creature('Elf','{G}',1,1));E.activate(s,0,pa.id,0);assert.ok(E.payment(s.players[0],'{U}'));
 // Viscera Seer: sacrifice, then scry.
 s=table();const vs=put(s,0,creature('Viscera Seer','{B}',1,1,'Sacrifice a creature: Scry 1.'));const fod=put(s,0,creature('Fodder','{1}',1,1));E.activate(s,0,vs.id,0);assert.ok(!s.players[0].field.some(c=>c.id===fod.id));res(s);
 // Goblin Bombardment: sacrifice + any target.
 s=table();const gb=put(s,0,{name:'Goblin Bombardment',type_line:'Enchantment',mana_cost:'{1}{R}',cmc:2,oracle_text:'Sacrifice a creature: Goblin Bombardment deals 1 damage to any target.'});put(s,0,creature('Fodder','{1}',1,1));E.activate(s,0,gb.id,0,'player1');res(s);assert.equal(s.players[1].life,19);
}
// The page wires the new rules in.
new Function(deckLabClient);
for(const s of ['Engine.targets(state,ME,c)','Engine.canAttack(c,null,state)','Engine.blockProblem(','intent.needsTarget','Engine.costFor(state,ME,c,intent.target,intent)','Engine.manaColors(c).length','dl-poison','renderLook(add)','Engine.lookDone(','Engine.cycle(state,ME,c.id)','Engine.activate(state,ME,c.id,i','flashback:true','renderTarget(add)','Engine.targetDone(state,ME,','chooseMode(c,i)','Engine.modesNow(state,ME,c)','kicked:intent.kicked','data-attached=','Engine.extraChoices(state,ME,c,intent)','extra:intent.extra','Engine.modesOk(prof,sel)','Engine.maxX(state,ME,c,','x:intent.x'])assert(deckLabClient.includes(s),s);
console.log('deck-lab rules text ok');
