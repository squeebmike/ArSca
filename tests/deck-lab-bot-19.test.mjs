import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 19: mana-lane cards.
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

// Great Hall of the Biblioplex: colored mana costs 1 life and only casts instants and sorceries; {5} animates it for good.
{
 const hall={name:'Great Hall of the Biblioplex',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{T}, Pay 1 life: Add one mana of any color. Spend this mana only to cast an instant or sorcery spell.\n{5}: If this land isn\'t a creature, it becomes a 2/4 Wizard creature with "Whenever you cast an instant or sorcery spell, this creature gets +1/+0 until end of turn." It\'s still a land.'};
 const s=table(),x=s.players[0];const h=put(s,0,hall);auto(h);
 assert.equal(E.support(h).spendOnly,'cardtype:Instant|Sorcery');
 const bear=put(s,0,creature('Bear','{G}',2,2,'','Creature — Bear'),'hand');
 assert.throws(()=>E.cast(s,0,bear.id),'Great Hall cannot pay for a creature spell');
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 1 damage to any target.'},'hand');
 const life=x.life;E.cast(s,0,zap.id,'player1');while(s.stack.length)both(s);
 assert.equal(x.life,life-1,'1 life paid for the colored mana');assert(h.tapped);
 // Animation lasts beyond the turn; the cast trigger pumps it.
 for(let i=0;i<5;i++)put(s,0,{name:'Wastes',type_line:'Basic Land',mana_cost:'',oracle_text:'{T}: Add {C}.'});
 h.tapped=false;E.activate(s,0,h.id,ab(h,/^\{5\}/));while(s.stack.length)both(s);
 assert(E.isCreature(h));assert.equal(E.pw(h),2);assert.equal(E.tg(h),4);
 const zap2=put(s,0,{...zap,name:'Zap Two'},'hand');x.field.forEach(c=>c.tapped=false);
 E.cast(s,0,zap2.id,'player1');assert.equal(E.pw(h),3,'+1/+0 when an instant is cast');while(s.stack.length)both(s);
 toUpkeep(s,0);assert(E.isCreature(h),'still a creature next turn');assert.equal(E.pw(h),2);
}

// Radiant Lotus: sacrifice it (the cost) and one more artifact, then add three mana of one color per artifact.
{
 const lotus={name:'Radiant Lotus',type_line:'Artifact',mana_cost:'{6}',oracle_text:'{T}, Sacrifice one or more artifacts: Choose a color. Target player adds three mana of the chosen color for each artifact sacrificed this way. (Activate only as an instant.)'};
 const rock={name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''};
 const s=table(),x=s.players[0];const l=put(s,0,lotus);auto(l);const r1=put(s,0,rock),r2=put(s,0,{...rock,name:'Pebble'});
 E.activate(s,0,l.id,ab(l,/Sacrifice/),null,null,l.id);while(s.stack.length&&!s.pending)both(s);
 assert(!x.field.includes(l),'the Lotus is sacrificed as the cost');
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[r1.id]);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['decline']);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['G']);
 assert(!x.field.includes(r1)&&x.field.includes(r2));assert.deepEqual(pool(x),['G','G','G','G','G','G']);
}

// Page, Loose Leaf: Grandeur discards another Page, then digs to an instant or sorcery.
{
 const page={name:'Page, Loose Leaf',type_line:'Legendary Artifact Creature — Construct',mana_cost:'{2}',power:'0',toughness:'2',oracle_text:'{T}: Add {C}.\nGrandeur — Discard another card named Page, Loose Leaf: Reveal cards from the top of your library until you reveal an instant or sorcery card. Put that card into your hand and the rest on the bottom of your library in a random order.'};
 const s=table(),x=s.players[0];const pg=put(s,0,page);auto(pg);const spare=put(s,0,page,'hand');const bear=put(s,0,creature('Bear','{G}',2,2),'hand');
 x.library=[];put(s,0,forest,'library');put(s,0,mountain,'library');const bolt=put(s,0,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 3 damage to any target.'},'library');put(s,0,island,'library');
 const i=ab(pg,/^Grandeur/);assert(i>=0);
 assert.throws(()=>E.activate(s,0,pg.id,i,null,null,[bear.id]),'only a card named Page can be discarded');
 E.activate(s,0,pg.id,i,null,null,[spare.id]);while(s.stack.length)both(s);
 assert(x.graveyard.some(c=>c.id===spare.id),'the other Page is discarded');assert(x.hand.some(c=>c.id===bolt.id),'the instant goes to hand');
 assert.equal(x.library.length,3);assert.equal(x.library[0].name,'Island','the revealed lands go to the bottom');
 assert(!pg.tapped,'Grandeur does not tap Page');
}

// Requiem Monolith: the target draws its controller a card per damage dealt to it; the controller may have the Monolith ping it.
{
 const mono={name:'Requiem Monolith',type_line:'Artifact',mana_cost:'{2}{B}',oracle_text:'{T}: Until end of turn, target creature gains "Whenever this creature is dealt damage, you draw that many cards and lose that much life." That creature\'s controller may have this artifact deal 1 damage to it. Activate only as a sorcery.'};
 const s=table(),x=s.players[0];const m=put(s,0,mono);auto(m);const ox=put(s,0,creature('Ox','{3}',2,4,'','Creature — Ox'));
 const hand=x.hand.length,life=x.life;
 E.activate(s,0,m.id,ab(m,/Requiem|draw that many/),ox.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['ping']);while(s.stack.length)both(s);
 assert.equal(ox.damage,1);assert.equal(x.hand.length,hand+1);assert.equal(x.life,life-1);
 // More damage this turn draws again; next turn it doesn't.
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',oracle_text:'CARDNAME deals 2 damage to target creature.'},'hand');
 put(s,0,mountain);E.cast(s,0,zap.id,ox.id);while(s.stack.length)both(s);assert.equal(x.hand.length,hand+3,'two more cards (the Zap left the hand)');assert.equal(x.life,life-3);
}

// Sidequest: Play Blitzball: 6+ combat damage to a player transforms it into an Equipment attached to your creature.
{
 const quest={name:'Sidequest: Play Blitzball // World Champion, Celestial Weapon',layout:'transform',type_line:'Enchantment // Legendary Artifact — Equipment',mana_cost:'{2}{R}',
  card_faces:[{name:'Sidequest: Play Blitzball',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'At the beginning of combat on your turn, target creature you control gets +2/+0 until end of turn.\nAt the end of combat on your turn, if a player was dealt 6 or more combat damage this turn, transform this enchantment, then attach it to a creature you control.'},
   {name:'World Champion, Celestial Weapon',type_line:'Legendary Artifact — Equipment',mana_cost:'',oracle_text:'Double Overdrive — Equipped creature gets +2/+0 and has double strike.\nEquip {3} ({3}: Attach to target creature you control. Equip only as a sorcery.)'}]};
 const s=table(),y=s.players[1];const q=put(s,0,quest);auto(q);
 const ogre=put(s,0,creature('Ogre','{4}',4,4,'','Creature — Ogre'));
 const life=y.life;while(s.phase!=='begin-combat')both(s);for(let k=0;k<5&&(s.pending||s.stack.length);k++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else both(s);}
 fight(s,[ogre.id]);
 assert.equal(y.life,life-6,'the pumped Ogre deals 6');
 assert.equal(q.face,1,'transformed');assert.equal(q.attachedTo,ogre.id);assert(E.has(ogre,'double strike'));
 const t=table();const q2=put(t,0,quest);const elf=put(t,0,creature('Elf','{G}',1,1));while(t.phase!=='begin-combat')both(t);for(let k=0;k<5&&(t.pending||t.stack.length);k++){if(t.pending?.kind==='target')E.targetDone(t,0,elf.id);else both(t);}
 fight(t,[elf.id]);
 assert.equal(q2.face||0,0,'3 damage is not enough');
}

// Adagia, Windswept Bastion: at 12+ charge counters it copies an artifact you control, and the copy is legendary.
{
 const adagia={name:'Adagia, Windswept Bastion',type_line:'Land — Planet',mana_cost:'',oracle_text:"This land enters tapped.\n{T}: Add {W}.\nStation (Tap another creature you control: Put charge counters equal to its power on this Planet. Station only as a sorcery.)\n12+ | {3}{W}, {T}: Create a token that's a copy of target artifact or enchantment you control, except it's legendary. Activate only as a sorcery."};
 const s=table(),x=s.players[0];const a=put(s,0,adagia,'field',{counters:{charge:12}});auto(a);
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 put(s,0,land('Plains','Plains'));for(let k=0;k<3;k++)put(s,0,mountain);
 const i=ab(a,/copy of target artifact/);assert(i>=0);
 E.activate(s,0,a.id,i,rock.id);while(s.stack.length)both(s);
 const tok=x.field.find(c=>c.token&&c.name==='Rock');assert(tok,'a Rock token');assert(/^Legendary /.test(tok.type_line),'the copy is legendary');
 const t=table();const b=put(t,0,adagia,'field',{counters:{charge:3}});assert.equal(ab(b,/copy of target artifact/),-1,'not below 12 counters');
}

// Pit Automaton: the next exhaust ability you activate this turn is copied.
{
 const pit={name:'Pit Automaton',type_line:'Artifact Creature — Construct',mana_cost:'{2}',power:'0',toughness:'4',oracle_text:'Defender\n{T}: Add {C}{C}. Spend this mana only to activate abilities.\n{2}, {T}: When you next activate an exhaust ability that isn\'t a mana ability this turn, copy it. You may choose new targets for the copy.'};
 const engine={name:'Book Engine',type_line:'Artifact',mana_cost:'{1}',oracle_text:'Exhaust — {1}: Draw two cards. (Activate each exhaust ability only once.)'};
 const s=table(),x=s.players[0];const a=put(s,0,pit);auto(a);const b=put(s,0,engine);auto(b);for(let k=0;k<3;k++)put(s,0,mountain);
 E.activate(s,0,a.id,ab(a,/next activate/));while(s.stack.length)both(s);
 const hand=x.hand.length;E.activate(s,0,b.id,ab(b,/Exhaust/));while(s.stack.length||s.pending){if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert.equal(x.hand.length,hand+4,'the exhaust ability resolves twice');
}

// Mm'menon, the Right Hand: artifacts tap for {U}, but only for spells cast from somewhere other than the hand.
{
 const mm={name:"Mm'menon, the Right Hand",type_line:'Legendary Creature — Jellyfish Advisor',mana_cost:'{3}{U}{U}',power:'3',toughness:'4',oracle_text:'Flying\nYou may look at the top card of your library any time.\nYou may cast artifact spells from the top of your library.\nArtifacts you control have "{T}: Add {U}. Spend this mana only to cast a spell from anywhere other than your hand."'};
 const rock={name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''};
 const s=table(),x=s.players[0];put(s,0,mm);const r=put(s,0,rock);E.check(s);
 assert.deepEqual(r.grantCols,['U']);
 const fromHand=put(s,0,{name:'Hand Trinket',type_line:'Artifact',mana_cost:'{U}',oracle_text:''},'hand');
 assert.throws(()=>E.cast(s,0,fromHand.id),'the Rock\'s mana cannot pay for a spell from the hand');
 x.library=[];const top=put(s,0,{name:'Top Trinket',type_line:'Artifact',mana_cost:'{U}',oracle_text:''},'library');
 E.cast(s,0,top.id);while(s.stack.length)both(s);
 assert(x.field.some(c=>c.id===top.id),'cast from the top with the Rock');assert(r.tapped);
}
console.log('deck-lab bot 19 ok');
