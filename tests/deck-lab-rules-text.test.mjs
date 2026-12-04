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
assert.equal(kind(creature('Prodigal Pyromancer','{2}{R}',1,1,'{T}: Prodigal Pyromancer deals 1 damage to any target.')),'manual','activated abilities are not guessed');
assert.equal(kind(creature('Knight','{1}{W}',2,2,'First strike (This creature deals combat damage before creatures without first strike.)')),'creature','reminder text is ignored');
assert.equal(kind(creature('Tarmogoyf','{1}{G}','*','1+*')),'manual');
assert.equal(kind(spell('Doom Blade','{1}{B}','Destroy target nonblack creature.')),'manual','unknown restrictions stay manual');
assert.deepEqual(E.support(spell('Murder','{1}{B}{B}','Destroy target creature.')),{kind:'spell',instant:true,target:'creature',effects:[{t:'destroy'}]});
assert.equal(E.support(spell('Removal','{1}{B}','Destroy target creature you don\'t control.')).target,'creature-opp');
assert.equal(E.support(spell('Divination','{2}{U}','Draw two cards.','Sorcery')).instant,false);
assert.deepEqual(E.support(spell('Raise the Alarm','{1}{W}','Create two 1/1 white Soldier creature tokens.')).effects[0],{t:'tokens',n:2,p:1,q:1,kw:[],name:'Soldier',color:'white'});
assert.equal(E.support(spell('Counterspell','{U}{U}','Counter target spell.')).target,'spell');
assert.deepEqual(E.support({name:'Breeding Pool',type_line:'Land — Forest Island',mana_cost:'',oracle_text:"({T}: Add {G} or {U}.)\nAs Breeding Pool enters, you may pay 2 life. If you don't, it enters tapped."}).colors.sort(),['G','U']);
assert.equal(E.support({name:'Thornwood Falls',type_line:'Land',mana_cost:'',oracle_text:'Thornwood Falls enters the battlefield tapped.\nWhen Thornwood Falls enters the battlefield, you gain 1 life.\n{T}: Add {G} or {U}.'}).tapped,true);
assert.equal(kind({name:'Misty Rainforest',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life, Sacrifice Misty Rainforest: Search your library for a Forest or Island card, put it onto the battlefield, then shuffle.'}),'manual');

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
const fight=(s,att,blocks)=>{toCombat(s);E.attack(s,s.active,att.map(c=>c.id));both(s);E.block(s,1-s.active,blocks);both(s);};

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
// The page wires the new rules in.
new Function(deckLabClient);
for(const s of ['Engine.targets(state,0,c)','Engine.canAttack(c)','Engine.blockProblem(','intent.needsTarget'])assert(deckLabClient.includes(s),s);
console.log('deck-lab rules text ok');
