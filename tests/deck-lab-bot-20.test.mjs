import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab lane: mana, lands, Auras and Equipment.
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

const plains=land('Plains','Plains'),swamp=land('Swamp','Swamp');
const lands=(s,p,list)=>list.forEach(l=>put(s,p,l));

// (bot 20) Valor's Flagship: Cycling {X}{2}{W} draws a card and creates X Pilot tokens.
{
 const flag={name:"Valor's Flagship",type_line:'Legendary Artifact — Vehicle',mana_cost:'{4}{W}{W}{W}',power:'6',toughness:'6',cmc:7,oracle_text:'Flying, first strike, lifelink\nCrew 3\nCycling {X}{2}{W} ({X}{2}{W}, Discard this card: Draw a card.)\nWhen you cycle this card, create X 1/1 colorless Pilot creature tokens with "This token saddles Mounts and crews Vehicles as though its power were 2 greater."'};
 auto(flag);
 const s=table(),x=s.players[0];lands(s,0,[plains,forest,forest,forest,forest]);
 const c=put(s,0,flag,'hand');const hand=x.hand.length,i=ab(c,/^Cycling/);assert(i>=0);
 E.activate(s,0,c.id,i,null,null,null,2);while(s.stack.length)both(s);
 const pilots=x.field.filter(f=>f.token&&f.name.startsWith('Pilot'));
 assert.equal(pilots.length,2,'two Pilot tokens');assert(x.graveyard.some(g=>g.name===flag.name),'the Flagship is discarded');
 assert.equal(x.hand.length,hand,'it draws a card for the discarded one');
 assert.equal(E.support(pilots[0]).crewPower,2,'Pilots crew as though 2 greater');
}

// (bot 20) Tarrian's Journal: discard your hand to transform; the Tomb lets one creature spell be cast from the graveyard with finality as a Vampire.
{
 const front={name:"Tarrian's Journal",type_line:'Legendary Artifact — Book',mana_cost:'{1}{B}',oracle_text:'{T}, Sacrifice another artifact or creature: Draw a card. Activate only as a sorcery.\n{2}, {T}, Discard your hand: Transform Tarrian\'s Journal.'};
 const back={name:'The Tomb of Aclazotz',type_line:'Legendary Land — Cave',mana_cost:'',oracle_text:'(Transforms from Tarrian\'s Journal.)\n{T}: Add {B}.\n{T}: You may cast a creature spell from your graveyard this turn. If you do, it enters with a finality counter on it and is a Vampire in addition to its other types. (If a creature with a finality counter on it would die, exile it instead.)'};
 const journal={name:"Tarrian's Journal // The Tomb of Aclazotz",layout:'transform',type_line:front.type_line+' // '+back.type_line,mana_cost:'{1}{B}',cmc:2,card_faces:[front,back]};
 auto(journal);auto({...journal,face:1});
 const s=table(),x=s.players[0];lands(s,0,[swamp,swamp,forest,forest]);
 const j=put(s,0,journal);put(s,0,forest,'hand');put(s,0,forest,'hand');
 E.activate(s,0,j.id,ab(j,/Discard your hand/));while(s.stack.length)both(s);
 assert.equal(x.hand.length,0,'the hand is discarded');assert.equal(j.face,1,'the Journal transforms');
 const bear=put(s,0,creature('Grizzly Bears','{1}{G}',2,2),'graveyard'),other=put(s,0,creature('Elvish Scout','{G}',1,1),'graveyard');
 assert(!E.canCastNow(s,0,bear)||!E.graveCasting(s,0,bear,'native'),'not castable before the Tomb');
 j.tapped=false;E.activate(s,0,j.id,ab({...journal,face:1},/You may cast a creature spell/));while(s.stack.length)both(s);
 assert(E.graveCasting(s,0,bear,'native'),'the Tomb allows a graveyard creature spell');
 E.cast(s,0,bear.id,null,null,{grave:'native'});while(s.stack.length)both(s);
 assert(x.field.includes(bear));assert.equal(bear.counters?.finality,1);assert((bear.permSubtypes||[]).includes('Vampire'));
 assert(!E.graveCasting(s,0,other,'native'),'only one creature spell');
}

// (bot 20) Esoteric Duplicator: sacrificing an artifact and paying {2} makes a token copy at the next end step.
{
 const dup={name:'Esoteric Duplicator',type_line:'Artifact — Clue',mana_cost:'{2}{U}',cmc:3,oracle_text:'Whenever you sacrifice this artifact or another artifact, you may pay {2}. If you do, at the beginning of the next end step, create a token that\'s a copy of that artifact.\n{2}, Sacrifice this artifact: Draw a card.'};
 auto(dup);
 const s=table(),x=s.players[0];lands(s,0,[island,island,island,island]);
 const d=put(s,0,dup);
 E.activate(s,0,d.id,ab(d,/Draw a card/));
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else both(s);}
 assert(!x.field.some(f=>f.name===dup.name),'no copy yet');
 s.phase='main2';s.passes=0;for(let k=0;k<10&&s.phase!=='end';k++)both(s);
 for(let k=0;k<6&&s.stack.length;k++)both(s);
 const tok=x.field.find(f=>f.token&&f.name===dup.name);assert(tok,'a token copy of the Duplicator appears at the end step');
}

// (bot 20) Ultron: pay {2} to copy another nontoken artifact; a noncreature copy is a 2/2 Robot Villain creature.
{
 const ultron={name:'Ultron, Artificial Malevolence',type_line:'Legendary Artifact Creature — Robot Villain',mana_cost:'{3}',power:'3',toughness:'3',cmc:3,oracle_text:"Whenever another nontoken artifact you control enters, you may pay {2}. If you do, create a token that's a copy of it. If the token isn't a creature, it becomes a 2/2 Robot Villain creature in addition to its other types."};
 auto(ultron);
 const s=table(),x=s.players[0];lands(s,0,[island,island,island]);put(s,0,ultron);
 const rock=put(s,0,{name:'Mind Stone',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:'{T}: Add {C}.'},'hand');
 E.cast(s,0,rock.id,null);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else both(s);}
 const tok=x.field.find(f=>f.token&&f.name==='Mind Stone');assert(tok,'a token copy');
 assert(/\bCreature\b/.test(tok.type_line)&&/Robot Villain/.test(tok.type_line),tok.type_line);
 assert.equal(String(tok.power),'2');assert.equal(String(tok.toughness),'2');
}

// (bot 20) Summoner's Grimoire: the attack trigger puts a creature card from hand; an enchantment creature enters tapped and attacking.
{
 const grim={name:"Summoner's Grimoire",type_line:'Artifact — Book Equipment',mana_cost:'{3}{G}',cmc:4,oracle_text:'Job select\nEquipped creature is a Shaman in addition to its other types and has "Whenever this creature attacks, you may put a creature card from your hand onto the battlefield. If that card is an enchantment card, it enters tapped and attacking."\nAbraxas — Equip {3}'};
 auto(grim);
 const s=table(),x=s.players[0];const bear=put(s,0,creature('Grizzly Bears','{1}{G}',2,2));put(s,0,grim,'field',{attachedTo:bear.id});
 const ench=put(s,0,creature('Nyx Elk','{2}{G}',3,3,'','Enchantment Creature — Elk'),'hand');
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);
 for(let k=0;k<6&&!s.pending;k++)both(s);
 assert(s.pending,'the attack trigger offers a creature card');E.lookDone(s,0,[ench.id]);
 assert(x.field.includes(ench));assert(ench.tapped,'enters tapped');assert(s.attackers.includes(ench.id),'and attacking');
}

// (bot 20) Electro: red mana stays as phases end; leaving the battlefield pays {X} for X damage to target player.
{
 const electro={name:'Electro, Assaulting Battery',type_line:'Legendary Creature — Human Villain',mana_cost:'{1}{R}{R}',power:'2',toughness:'3',cmc:3,oracle_text:"Flying\nYou don't lose unspent red mana as steps and phases end.\nWhenever you cast an instant or sorcery spell, add {R}.\nWhen Electro leaves the battlefield, you may pay {X}. When you do, he deals X damage to target player."};
 auto(electro);
 const s=table(),x=s.players[0],y=s.players[1];const e=put(s,0,electro);lands(s,0,[mountain,mountain]);
 x.pool=[{cols:['R']},{cols:['G']}];both(s);
 assert.deepEqual(pool(x),['R'],'red mana stays, green empties');
 x.pool=[];
 const bolt=put(s,0,{name:'Unsummon',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Return target creature to its owner\u2019s hand.'},'hand');
 put(s,0,island);E.cast(s,0,bolt.id,e.id);while(s.stack.length&&!s.pending)both(s);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){
  if(s.pending?.mode==='effectChoice')E.lookDone(s,0,[s.pending.ids.at(-1)]);else if(s.pending?.kind==='target'||s.pending?.mode==='target')E.targetDone(s,0,'player1');else both(s);}
 assert(x.hand.some(h=>h.id===e.id));assert(y.life<20,'Electro deals X damage (life '+y.life+')');
}

// (bot 20) Thanos, the Mad Titan: power-up, then the chosen parity destroys each other creature.
{
 const thanos={name:'Thanos, the Mad Titan',type_line:'Legendary Creature — Eternal Villain',mana_cost:'{R}{W}{B}',power:'4',toughness:'4',cmc:3,oracle_text:'Deathtouch, lifelink\nPower-up — {C}{W}{U}{B}{R}{G}: Put two +1/+1 counters on Thanos. Choose odd or even. Destroy each other creature with mana value of the chosen quality. (Activate each power-up ability only once. Reduce the cost by his mana cost if he entered this turn. Zero is even.)'};
 auto(thanos);
 const s=table(),x=s.players[0],y=s.players[1];const t=put(s,0,thanos);
 const wastes={name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'{T}: Add {C}.'};
 lands(s,0,[wastes,plains,island,swamp,mountain,forest]);
 const odd=put(s,1,creature('Scout','{G}',1,1)),even=put(s,1,creature('Grizzly Bears','{1}{G}',2,2));
 E.activate(s,0,t.id,ab(t,/Power-up|odd or even/));for(let k=0;k<4&&s.stack.length&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['odd']);
 assert(x.field.includes(t),'Thanos (mana value 3, odd) survives');assert.equal(t.counters['+1/+1'],2);
 assert(!y.field.includes(odd),'odd creature destroyed');assert(y.field.includes(even));
}

// (bot 20) Yue, the Moon Spirit: cast a noncreature spell from hand free.
{
 const yue={name:'Yue, the Moon Spirit',type_line:'Legendary Creature — Spirit Ally',mana_cost:'{3}{U}',power:'3',toughness:'3',cmc:4,oracle_text:'Flying, vigilance\nWaterbend {5}, {T}: You may cast a noncreature spell from your hand without paying its mana cost. (While paying a waterbend cost, you can tap your artifacts and creatures to help. Each one pays for {1}.)'};
 auto(yue);
 const s=table(),x=s.players[0];const yc=put(s,0,yue);lands(s,0,[island,island,island,island,island]);
 const draw={name:'Divination',type_line:'Sorcery',mana_cost:'{9}{U}',cmc:10,oracle_text:'Draw two cards.'};
 const d=put(s,0,draw,'hand');put(s,0,creature('Grizzly Bears','{1}{G}',2,2),'hand');
 E.activate(s,0,yc.id,ab(yc,/noncreature/),null,null,null,5);for(let k=0;k<4&&s.stack.length&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.equal(s.pending.choices.length,2,'only the noncreature card (plus none)');
 E.lookDone(s,0,[d.id]);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,d.id,null,null,{offer:true});else if(s.pending)break;else both(s);}
 assert(x.graveyard.some(g=>g.name==='Divination'),'Divination was cast for free ('+JSON.stringify(s.pending?.mode)+')');
}

console.log('deck-lab bot 20 ok');
