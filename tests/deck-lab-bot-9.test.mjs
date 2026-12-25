import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 9: Standard card text.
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
const settle=s=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.[0]??null);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}};

const swamp=land('Swamp','Swamp');

// Sharae of Numbing Depths: tapping an opposing creature draws a card, once each turn.
{
 const s=table(),x=s.players[0];
 const sh=put(s,0,creature('Sharae of Numbing Depths','{0}',3,3,"When Sharae of Numbing Depths enters, tap target creature an opponent controls and put a stun counter on it. (If a permanent with a stun counter would become untapped, remove one from it instead.)\nWhenever you tap one or more untapped creatures your opponents control, draw a card. This ability triggers only once each turn.",'Legendary Creature — Merfolk Wizard'),'hand');auto(sh);
 const ogre=put(s,1,creature('Ogre','{2}',3,3));
 const hand=x.hand.length;E.cast(s,0,sh.id);settle(s);
 assert.ok(ogre.tapped,'the Ogre is tapped');assert.equal(x.hand.length,hand-1+1,'Sharae left the hand and a card was drawn');
}

// Blood Spatter Analysis: a bloodstain counter per death batch; the fifth sacrifices it and returns a creature card.
{
 const s=table(),x=s.players[0];
 const bsa=put(s,0,{name:'Blood Spatter Analysis',type_line:'Enchantment',mana_cost:'{B}{R}',oracle_text:'When this enchantment enters, it deals 3 damage to target creature an opponent controls.\nWhenever one or more creatures die, mill a card and put a bloodstain counter on this enchantment. Then sacrifice it if it has five or more bloodstain counters on it. When you do, return target creature card from your graveyard to your hand.'},'field',{counters:{bloodstain:3}});auto(bsa);
 const ogre=put(s,1,creature('Ogre','{2}',3,3));const shock={name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'};
 const s1=put(s,0,shock,'hand');E.cast(s,0,s1.id,ogre.id);settle(s);
 assert.equal(bsa.counters.bloodstain,3,'nothing died yet');
 const s2=put(s,0,shock,'hand');E.cast(s,0,s2.id,ogre.id);settle(s);
 assert.equal(bsa.counters.bloodstain,4);assert.ok(x.field.includes(bsa));
 const bear=put(s,0,creature('Bear','{2}',2,2),'graveyard');const elf=put(s,1,creature('Elf','{1}',1,1));
 const s3=put(s,0,shock,'hand');E.cast(s,0,s3.id,elf.id);settle(s);
 assert.ok(!x.field.includes(bsa),'five counters: sacrificed');assert.ok(x.hand.some(c=>c.id===bear.id),'the Bear returns to hand');
}

// Ultimate Spider-Man: Camouflage pumps and grants hexproof; attacking doubles counters on Spiders and legends.
{
 const ms={name:'Ultimate Spider-Man',type_line:'Legendary Creature — Spider Human Hero',mana_cost:'',power:'4',toughness:'3',oracle_text:"First strike, haste\nCamouflage — {2}: Put a +1/+1 counter on Ultimate Spider-Man. He gains hexproof and becomes colorless until end of turn.\nWhenever you attack, double the number of each kind of counter on each Spider and legendary creature you control."};
 auto(ms);
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const sp=put(s,0,ms);const bear=put(s,0,creature('Bear','{2}',2,2),'field',{counters:{'+1/+1':1}});
 const leg=put(s,0,creature('Legend','{2}',2,2,'','Legendary Creature — Human'),'field',{counters:{'+1/+1':1,shield:1}});
 E.activate(s,0,sp.id,ab(sp,/Camouflage|hexproof/));settle(s);
 assert.equal(sp.counters['+1/+1'],1);assert.ok(E.support(sp).kind!=='manual');
 fight(s,[sp.id]);
 assert.equal(sp.counters['+1/+1'],2,'Spider counters doubled');assert.equal(leg.counters['+1/+1'],2);assert.equal(leg.counters.shield,2,'each kind doubles');
 assert.equal(bear.counters['+1/+1'],1,'a non-Spider nonlegend is untouched');
}

// Last Light of Durin's Day: Mountains add quest counters; the sixth fetches a Dragon.
{
 const LL={name:"Last Light of Durin's Day",type_line:'Enchantment',mana_cost:'{1}{R}',oracle_text:"Whenever a Mountain you control enters, put a quest counter on this enchantment. If it has six or more quest counters on it, sacrifice it. If you do, search your hand and/or library for a Dragon card and put it onto the battlefield. If you search your library this way, shuffle.\nMountaincycling {2} ({2}, Discard this card: Search your library for a Mountain card, reveal it, put it into your hand, then shuffle.)"};
 auto(LL);
 const run=(n,l)=>{const s=table(),x=s.players[0];const ll=put(s,0,LL,'field',{counters:{quest:n}});const drag=put(s,0,creature('Shivan Dragon','{4}{R}{R}',5,5,'Flying','Creature — Dragon'),'library');
  const c=put(s,0,l,'hand');E.land(s,0,c.id);settle(s);return {x,ll,drag};};
 let r=run(4,forest);assert.equal(r.ll.counters.quest,4,'a Forest does nothing');
 r=run(4,mountain);assert.equal(r.ll.counters.quest,5);assert.ok(r.x.field.includes(r.ll));
 r=run(5,mountain);assert.ok(!r.x.field.includes(r.ll),'six counters: sacrificed');assert.ok(r.x.field.some(c=>c.id===r.drag.id),'the Dragon enters');
}

// Emeritus of Ideation: attacking may exile eight graveyard cards to become prepared again.
{
 const em={name:'Emeritus of Ideation // Ancestral Recall',layout:'prepare',type_line:'Creature — Human Wizard // Instant',mana_cost:'{3}{U}{U} // {U}',cmc:5,
  card_faces:[{name:'Emeritus of Ideation',type_line:'Creature — Human Wizard',mana_cost:'{3}{U}{U}',power:'5',toughness:'5',oracle_text:'Flying, ward {2}\nThis creature enters prepared.\nWhenever this creature attacks, you may exile eight cards from your graveyard. If you do, this creature becomes prepared.'},
   {name:'Ancestral Recall',type_line:'Instant',mana_cost:'{U}',oracle_text:'Target player draws three cards.'}]};
 auto(em);
 const s=table(),x=s.players[0];const e=put(s,0,em,'field',{prepared:false});
 for(let k=0;k<9;k++)put(s,0,creature('Card '+k,'{1}',1,1),'graveyard');
 fight(s,[e.id]);settle(s);
 assert.ok(e.prepared,'Emeritus becomes prepared');assert.equal(x.graveyard.length,1,'eight cards were exiled');
}

// The Ancient One: Descend 8 combat restriction; the loot mills by the discarded card's mana value.
{
 const ao=creature('The Ancient One','{U}{B}',8,8,"Descend 8 — The Ancient One can't attack or block unless there are eight or more permanent cards in your graveyard.\n{2}{U}{B}: Draw a card, then discard a card. When you discard a card this way, target player mills cards equal to its mana value.",'Legendary Creature — Spirit God');
 auto(ao);
 const s=table(),x=s.players[0];const a=put(s,0,ao);
 assert.ok(!E.canAttack(a,null,s),'an empty graveyard: it can not attack');
 for(let k=0;k<8;k++)put(s,0,creature('Dead '+k,'{1}',1,1),'graveyard');assert.ok(E.canAttack(a,null,s),'eight permanent cards: it can attack');
 x.graveyard=[];
 for(let k=0;k<2;k++){put(s,0,island);put(s,0,swamp);}
 x.library.unshift(E.clone({...creature('Big','{5}',5,5),cmc:5}));
 x.hand=[];const lib1=s.players[1].library.length;
 E.activate(s,0,a.id,ab(a,/Draw a card/),'player1');settle(s);
 assert.equal(s.players[1].library.length,lib1-5,'the opponent mills five');
}

// Garnet, Princess of Alexandria: lore counters come off Sagas and become +1/+1 counters.
{
 const s=table(),x=s.players[0];
 const g=put(s,0,creature('Garnet, Princess of Alexandria','{G}{W}',2,2,'Lifelink\nWhenever Garnet attacks, you may remove a lore counter from each of any number of Sagas you control. Put a +1/+1 counter on Garnet for each lore counter removed this way.','Legendary Creature — Human Noble Cleric'));auto(g);
 const saga=t=>({name:t,type_line:'Enchantment — Saga',mana_cost:'{1}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — You gain 1 life.\nII — You gain 1 life.\nIII — You gain 1 life.'});
 const a=put(s,0,saga('Saga A'),'field',{counters:{lore:2}}),b=put(s,0,saga('Saga B'),'field',{counters:{lore:1}});
 fight(s,[g.id]);settle(s);
 assert.equal(g.counters['+1/+1'],2);assert.equal(a.counters.lore,1);assert.equal(b.counters.lore,0);
}

// Desecration Demon: an opponent sacrifices a token to tap it; the Demon gets a +1/+1 counter.
{
 const dd=creature('Desecration Demon','{2}{B}{B}',6,6,'Flying\nAt the beginning of each combat, any opponent may sacrifice a creature of their choice. If a player does, tap this creature and put a +1/+1 counter on it.','Creature — Demon');auto(dd);
 const s=table(),x=s.players[0];const d=put(s,0,dd);const tok=put(s,1,creature('Spirit','',1,1,'','Token Creature — Spirit'),'field',{token:true});const ogre=put(s,1,creature('Ogre','{2}',3,3));
 while(s.phase!=='attack'&&s.phase!=='main2')both(s);settle(s);
 assert.ok(!s.players[1].field.includes(tok),'the token is sacrificed');assert.ok(d.tapped);assert.equal(d.counters['+1/+1'],1);assert.ok(s.players[1].field.includes(ogre));
 const t=table();const d2=put(t,0,dd);put(t,1,creature('Ogre','{2}',3,3));
 while(t.phase!=='attack'&&t.phase!=='main2')both(t);settle(t);
 assert.ok(!d2.tapped,'no fodder: nothing is sacrificed');
}

// Torgal, A Fine Hound: the first Human creature spell each turn gets a counter per Dog and/or Wolf.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Torgal, A Fine Hound','{1}{G}',2,2,'Whenever you cast your first Human creature spell each turn, that creature enters with an additional +1/+1 counter on it for each Dog and/or Wolf you control.\n{T}: Add one mana of any color.','Legendary Creature — Wolf'));
 put(s,0,creature('Pup','{1}',1,1,'','Creature — Dog'));
 auto(x.field[0]);
 const h1=put(s,0,creature('Squire','{0}',1,1,'','Creature — Human Soldier'),'hand');E.cast(s,0,h1.id);settle(s);
 assert.equal(h1.counters?.['+1/+1'],2,'two counters for Torgal and the Dog');
 const h2=put(s,0,creature('Squire 2','{0}',1,1,'','Creature — Human Soldier'),'hand');E.cast(s,0,h2.id);settle(s);
 assert.ok(!(h2.counters?.['+1/+1']>0),'only the first Human each turn');
}

// Specter of Mortality: exiles just enough creature cards to kill the opposing 2-toughness creatures.
{
 const s=table(),x=s.players[0];
 const sp=put(s,0,creature('Specter of Mortality','{0}',5,5,'Flying\nWhen this creature enters, you may exile one or more creature cards from your graveyard. When you do, each other creature gets -X/-X until end of turn, where X is the number of cards exiled this way.','Creature — Specter'),'hand');auto(sp);
 for(let k=0;k<4;k++)put(s,0,creature('Dead '+k,'{1}',1,1),'graveyard');
 const o1=put(s,1,creature('Bear','{2}',2,2)),o2=put(s,1,creature('Elf','{1}',1,1)),big=put(s,1,creature('Giant','{5}',6,6));
 const mine=put(s,0,creature('My Wall','{3}',0,3));
 E.cast(s,0,sp.id);settle(s);
 assert.ok(!s.players[1].field.includes(o1)&&!s.players[1].field.includes(o2),'the small creatures die');
 assert.ok(x.field.includes(mine),'X stops at 2 so the 3-toughness wall lives');assert.equal(x.graveyard.filter(c=>c.name.startsWith('Dead')).length,2);
 assert.ok(x.field.includes(sp)&&s.players[1].field.includes(big));
}

// Syr Vondam, Sunstar Exemplar: another creature dying or exiled grows it; leaving with power 4+ destroys a nonland permanent.
{
 const sv=creature('Syr Vondam, Sunstar Exemplar','{W}{B}',2,2,'Vigilance, menace\nWhenever another creature you control dies or is put into exile, put a +1/+1 counter on Syr Vondam and you gain 1 life.\nWhen Syr Vondam dies or is put into exile while its power is 4 or greater, destroy up to one target nonland permanent.','Legendary Creature — Human Knight');auto(sv);
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'};
 const exile={name:'Exile It',type_line:'Instant',mana_cost:'{0}',oracle_text:'Exile target creature.'};
 const s=table(),x=s.players[0];const v=put(s,0,sv);const a=put(s,0,creature('Bear','{2}',2,2)),b=put(s,0,creature('Elf','{1}',1,1));
 const life=x.life;
 let c=put(s,0,shock,'hand');E.cast(s,0,c.id,a.id);settle(s);assert.equal(v.counters['+1/+1'],1);assert.equal(x.life,life+1);
 c=put(s,0,exile,'hand');E.cast(s,0,c.id,b.id);settle(s);assert.equal(v.counters['+1/+1'],2,'exile counts too');
 const ogre=put(s,1,creature('Ogre','{2}',3,3));
 c=put(s,0,exile,'hand');E.cast(s,0,c.id,v.id);settle(s);
 assert.ok(!s.players[1].field.includes(ogre),'power 4: the Ogre is destroyed');
 const t=table();const v2=put(t,0,sv);const ogre2=put(t,1,creature('Ogre','{2}',3,3));
 c=put(t,0,exile,'hand');E.cast(t,0,c.id,v2.id);settle(t);assert.ok(t.players[1].field.includes(ogre2),'power 2: nothing happens');
}

// Teval, Arbiter of Virtue: your spells have delve; each spell costs life equal to its mana value.
{
 const tv=creature('Teval, Arbiter of Virtue','{2}{B}{G}{U}',6,6,'Flying, lifelink\nSpells you cast have delve. (Each card you exile from your graveyard while casting those spells pays for {1}.)\nWhenever you cast a spell, you lose life equal to its mana value.','Legendary Creature — Spirit Dragon');auto(tv);
 assert.ok(E.support(tv).teamDelve);
 const s=table(),x=s.players[0];put(s,0,tv);put(s,0,forest);
 for(let k=0;k<3;k++)put(s,0,creature('Dead '+k,'{1}',1,1),'graveyard');
 const ogre=put(s,0,{...creature('Ogre','{3}{G}',4,4),cmc:4},'hand');const life=x.life;
 E.cast(s,0,ogre.id);settle(s);
 assert.ok(x.field.includes(ogre),'one Forest and three delved cards pay for the Ogre');assert.equal(x.graveyard.length,0);assert.equal(x.life,life-4);
}

// De-evolve: -4/-0, can't block, a Salamander; with threshold the enchanted creature is exiled at the next upkeep.
{
 const de=aura('De-evolve','Enchanted creature gets -4/-0, can\'t block, and is a Salamander. (It loses all other creature types.)\nThreshold — At the beginning of each upkeep, if there are seven or more cards in your graveyard, exile enchanted creature.','{1}{B}');auto(de);
 const s=table(),x=s.players[0];const ogre=put(s,1,creature('Ogre','{2}',5,3,'','Creature — Ogre'));put(s,0,de,'field',{attachedTo:ogre.id});E.check(s);
 assert.ok(!E.canBlock(ogre,null),'it can not block');
 toUpkeep(s,1);assert.ok(s.players[1].field.includes(ogre),'no threshold yet');
 for(let k=0;k<7;k++)put(s,0,creature('Dead '+k,'{1}',1,1),'graveyard');
 toUpkeep(s,0);assert.ok(!s.players[1].field.includes(ogre),'threshold: exiled');assert.ok(s.players[1].exile.some(c=>c.id===ogre.id));
}
console.log('deck-lab bot 9 ok');
