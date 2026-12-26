import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 32: Momentum Breaker, Outpace Oblivion, Ninja Teen, Way of the Warlord, Firebender Ascension.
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
const swamp=land('Swamp','Swamp');
const run=(s,pick=()=>null)=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){const v=s.pending&&pick(s.pending);if(v!=null){if(s.pending.kind==='target')E.targetDone(s,s.pending.controller??0,v);else E.lookDone(s,s.pending.controller??0,v);}else both(s);}};

const swamps=(s,p,n)=>{for(let i=0;i<n;i++)put(s,p,swamp);};

// Momentum Breaker: each opponent sacrifices a creature or Vehicle; an opponent who can't discards a card.
{
 const mb={name:'Momentum Breaker',type_line:'Enchantment',mana_cost:'{1}{B}',cmc:2,oracle_text:"Start your engines! (If you have no speed, it starts at 1. It increases once on each of your turns when an opponent loses life. Max speed is 4.)\nWhen this enchantment enters, each opponent sacrifices a creature or Vehicle of their choice. Each opponent who can't discards a card.\n{2}, Sacrifice this enchantment: You gain life equal to your speed."};
 auto(mb);
 const s=table(),y=s.players[1];swamps(s,0,2);const v=put(s,1,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{1}',oracle_text:'Crew 1',power:'3',toughness:'3'});
 const c=put(s,0,mb,'hand');put(s,1,swamp,'hand');E.cast(s,0,c.id,null);run(s);
 assert(!y.field.includes(v),'the Vehicle is sacrificed');assert.equal(y.hand.length,1,'no discard when it could sacrifice');
 const t=table(),z=t.players[1];swamps(t,0,2);const c2=put(t,0,mb,'hand');put(t,1,swamp,'hand');E.cast(t,0,c2.id,null);run(t);
 assert.equal(z.hand.length,0,'an opponent with nothing to sacrifice discards');assert.equal(t.players[0].speed,1);
}

// Outpace Oblivion: "{2}, Sacrifice: It deals 2 damage to each player who doesn't have max speed."
{
 const oo={name:'Outpace Oblivion',type_line:'Enchantment',mana_cost:'{2}{R}',cmc:3,oracle_text:"Start your engines! (If you have no speed, it starts at 1. It increases once on each of your turns when an opponent loses life. Max speed is 4.)\nWhen this enchantment enters, it deals 5 damage to up to one target creature or planeswalker.\n{2}, Sacrifice this enchantment: It deals 2 damage to each player who doesn't have max speed."};
 auto(oo);
 const s=table(),[x,y]=s.players;put(s,0,mountain);put(s,0,mountain);const c=put(s,0,oo);x.speed=4;
 E.activate(s,0,c.id,ab(c,/Sacrifice/));run(s);
 assert.equal(x.life,20,'max speed is spared');assert.equal(y.life,18);assert(!x.field.includes(c));
}

// Way of the Warlord: planeswalkers get "[−4]: 2 damage to up to one target creature or planeswalker and 2 damage to target player."
{
 const ww={name:'Way of the Warlord',type_line:'Legendary Enchantment',mana_cost:'{2}{R}',cmc:3,oracle_text:'When Way of the Warlord enters, empower Jace 5. (Put five loyalty counters on a Jace token you control. If you don\'t control one, first create a blue Jace planeswalker token with "[−1]: Surveil 1" and "[−3]: Draw a card.")\nPlaneswalkers you control have "[−4]: This planeswalker deals 2 damage to up to one target creature or planeswalker and 2 damage to target player."'};
 auto(ww);const g=E.support(ww).walkerGrant?.[0]||E.support(ww).hooks?.find(h=>h.r?.loyalty);
 const r=E.support({name:'P',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 2 damage to up to one target creature or planeswalker and 2 damage to target player.'});
 assert.deepEqual(r.target,['?perm:creature,planeswalker','=player']);
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);put(s,0,mountain);const c=put(s,0,ww,'hand');E.cast(s,0,c.id,null);run(s);
 const jace=x.field.find(f=>/Jace/.test(f.name)&&f.id!==c.id);assert(jace,'a Jace token is created');assert.equal(jace.counters.loyalty,5);
 const i=ab(jace,/deals 2 damage/);assert(i>=0,'the Jace has the granted ability');
 const foe=put(s,1,creature('Foe','{1}',2,2));
 E.activate(s,0,jace.id,i,[foe.id,'player1']);run(s);
 assert(!s.players[1].field.includes(foe),'2 damage to the creature');assert.equal(s.players[1].life,18,'2 damage to the player');assert.equal(jace.counters.loyalty,1);
}

// Ninja Teen (level 3): creature cards in your graveyard can be cast for sneak {3}{B} by returning an unblocked attacker.
{
 const nt={name:'Ninja Teen',type_line:'Enchantment — Class',layout:'class',mana_cost:'{2}{B}',cmc:3,oracle_text:'(Gain the next level as a sorcery to add its ability.)\nWhenever a creature you control leaves the battlefield, each opponent loses 1 life.\n{1}{B}: Level 2\nCreatures you control get +1/+0 and have menace.\n{B}: Level 3\nCreature cards in your graveyard have sneak {3}{B}.\nYou may cast creature spells from your graveyard using their sneak abilities.'};
 auto(nt);
 const s=table(),[x,y]=s.players;swamps(s,0,4);const teen=put(s,0,nt,'field',{classLevel:3});
 const runner=put(s,0,creature('Runner','{1}',1,1));const big=put(s,0,creature('Big Ninja','{5}{B}',5,5),'graveyard');
 assert.equal(E.support(teen).hooks.filter(h=>h.on==='b32GraveSneak').length,1);
 while(s.phase!=='attack')both(s);E.attack(s,0,[runner.id]);
 for(let k=0;k<10&&s.phase!=='block-priority';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.phase,'block-priority');
 assert(E.graveCasting(s,0,big,'native'),'the graveyard card offers its sneak cast');
 assert.equal(E.costFor(s,0,big,null,{grave:'native'}),'{3}{B}');
 E.cast(s,0,big.id,null,null,{sneak:runner.id});
 assert(x.hand.some(c=>c.id===runner.id),'the attacker returns to hand');assert(!x.graveyard.includes(big));
 while(s.stack.length)both(s);
 assert(x.field.includes(big)&&big.tapped&&s.attackers.includes(big.id),'it enters tapped and attacking');
 assert.equal(y.life,19,'level 1: the returned creature leaving makes each opponent lose 1 life');
 // The graveyard button ({grave:'native'}) returns the weakest unblocked attacker.
 {const u=table(),ux=u.players[0];swamps(u,0,4);put(u,0,nt,'field',{classLevel:3});
  const a1=put(u,0,creature('Small','{1}',1,1)),a2=put(u,0,creature('Large','{3}',3,3)),g=put(u,0,creature('Grave Ninja','{4}',4,4),'graveyard');
  while(u.phase!=='attack')both(u);E.attack(u,0,[a1.id,a2.id]);for(let k=0;k<10&&u.phase!=='block-priority';k++){if(u.phase==='block')E.block(u,1,{});else both(u);}
  assert(E.canCastNow(u,0,g,{grave:'native'}));E.cast(u,0,g.id,null,null,{grave:'native'});
  assert(ux.hand.some(c=>c.id===a1.id)&&ux.field.includes(a2));while(u.stack.length)both(u);assert(u.attackers.includes(g.id));}
 // Below level 3 there is no graveyard sneak.
 const t=table();swamps(t,0,4);put(t,0,nt);const b2=put(t,0,creature('Other Ninja','{2}',3,3),'graveyard');
 assert(!E.graveCasting(t,0,b2,'native'));
}

// Firebender Ascension: an attacking creature's triggered ability adds a quest counter; at four or more, copy that ability.
{
 const fa={name:'Firebender Ascension',type_line:'Enchantment',mana_cost:'{1}{R}',cmc:2,oracle_text:'When this enchantment enters, create a 2/2 red Soldier creature token with firebending 1.\nWhenever a creature you control attacking causes a triggered ability of that creature to trigger, put a quest counter on this enchantment. Then if it has four or more quest counters on it, you may copy that ability. You may choose new targets for the copy.'};
 auto(fa);
 const s=table(),[x,y]=s.players;const asc=put(s,0,fa,'field',{counters:{quest:3}});
 const raider=put(s,0,creature('Raider','{1}{R}',2,2,'Whenever CARDNAME attacks, it deals 1 damage to each opponent.'));
 const plain=put(s,0,creature('Plain','{1}',1,1));
 while(s.phase!=='attack')both(s);E.attack(s,0,[raider.id,plain.id]);
 let asked=false;run(s,L=>L.mode==='payOffer'?(asked=true,['pay']):null);
 assert(asked,'the copy is optional for a human player');
 assert.equal(asc.counters.quest,4,'one counter for the one attack trigger');
 assert.equal(y.life,18,'the attack trigger and its copy each deal 1');
}

console.log('deck-lab bot 32 ok');
