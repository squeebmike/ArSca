import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 33: Windcrag Siege, Extraordinary Journey, Leyline of Transformation, Spider-Verse, Watertight Gondola, White Lotus Hideout.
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
const settle=s=>{for(let k=0;k<30&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,s.pending.controller??0,s.pending.ids[0]??null);else if(s.pending)E.lookDone(s,s.pending.controller??0,s.pending.ids.slice(0,1));else both(s);}};

// Windcrag Siege: Mardu doubles attack triggers; Jeskai makes a hasty lifelink Goblin each upkeep.
{
 const siege={name:'Windcrag Siege',type_line:'Enchantment',mana_cost:'{1}{R}{W}',oracle_text:'As this enchantment enters, choose Mardu or Jeskai.\n• Mardu — If a creature attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.\n• Jeskai — At the beginning of your upkeep, create a 1/1 red Goblin creature token. It gains lifelink and haste until end of turn.'};
 auto(siege);
 const s=table(),x=s.players[0];put(s,0,siege,'field',{siegeMode:0});
 const bear=put(s,0,creature('Bear','{2}',2,2,'Whenever CARDNAME attacks, you gain 1 life.'));const life=x.life;
 fight(s,[bear.id]);while(s.stack.length)both(s);
 assert.equal(x.life,life+2,'the attack trigger triggers twice');
 const t=table(),y=t.players[0];put(t,0,siege,'field',{siegeMode:0});
 const elf=put(t,0,creature('Elf','{0}',1,1,'When CARDNAME enters, you gain 1 life.'),'hand');const l2=y.life;E.cast(t,0,elf.id);settle(t);
 assert.equal(y.life,l2+1,'an enters trigger is not doubled');
 const u=table(),z=u.players[0];put(u,0,siege,'field',{siegeMode:1});toUpkeep(u,0);
 const gob=z.field.find(c=>c.token&&/^Goblin/.test(c.name));assert(gob,'a Goblin is created');assert(E.has(gob,'haste')&&E.has(gob,'lifelink'));
}

// Extraordinary Journey: up to X creatures are exiled, their owners may play them; a creature cast from exile draws a card once each turn.
{
 const journey={name:'Extraordinary Journey',type_line:'Enchantment',mana_cost:'{X}{X}{U}{U}',oracle_text:'When this enchantment enters, exile up to X target creatures. For each of those cards, its owner may play it for as long as it remains exiled.\nWhenever one or more nontoken creatures enter, if one or more of them entered from exile or was cast from exile, you draw a card. This ability triggers only once each turn.'};
 auto(journey);
 const s=table(),x=s.players[0],y=s.players[1];for(let k=0;k<6;k++)put(s,0,island);
 const bear=put(s,0,creature('Bear','{0}',2,2)),ogre=put(s,1,creature('Ogre','{2}',3,3)),elf=put(s,0,creature('Elf','{0}',1,1));
 const j=put(s,0,journey,'hand');E.cast(s,0,j.id,null,null,{x:2});
 const picks=[bear.id,ogre.id];
 for(let k=0;k<30&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){const pick=picks.find(id=>s.pending.ids.includes(id));if(pick)picks.splice(picks.indexOf(pick),1);E.targetDone(s,0,pick??null);}else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert(x.exile.some(c=>c.id===bear.id),'the Bear is exiled');assert(y.exile.some(c=>c.id===ogre.id),'the Ogre is exiled');assert(x.field.includes(elf),'the Elf stays');
 assert.equal(y.exile.find(c=>c.id===ogre.id).exilePermission.seat,1,'the Ogre’s owner may play it');
 const b=x.exile.find(c=>c.id===bear.id);assert(E.impulsePlayable(s,b,0));
 const n=x.hand.length;E.cast(s,0,bear.id);settle(s);
 assert(x.field.some(c=>c.id===bear.id),'the Bear is cast from exile');assert.equal(x.hand.length,n+1,'a card is drawn');
 const kid=put(s,0,creature('Kid','{0}',1,1),'exile',{exilePermission:{seat:0,duration:'indefinite',turn:s.turn}});
 assert(E.impulsePlayable(s,kid,0));E.cast(s,0,kid.id);settle(s);assert(x.field.some(c=>c.id===kid.id));assert.equal(x.hand.length,n+1,'only once each turn');
 const cub=put(s,0,creature('Cub','{0}',1,1),'hand');E.cast(s,0,cub.id);settle(s);assert.equal(x.hand.length,n+1,'cast from hand: no draw');
}

// Leyline of Transformation: creatures you control and creature cards you own elsewhere are the chosen type.
{
 const ley={name:'Leyline of Transformation',type_line:'Enchantment',mana_cost:'{2}{U}{U}',oracle_text:'If this card is in your opening hand, you may begin the game with it on the battlefield.\nAs this enchantment enters, choose a creature type.\nCreatures you control are the chosen type in addition to their other types. The same is true for creature spells you control and creature cards you own that aren\'t on the battlefield.'};
 auto(ley);
 const s=table(),x=s.players[0];const L=put(s,0,ley,'field',{chosenType:'Dragon'});
 const bear=put(s,0,creature('Bear','{2}',2,2)),inHand=put(s,0,creature('Elf','{1}',1,1),'hand'),theirs=put(s,1,creature('Ogre','{2}',3,3));
 const lord={name:'Dragon Lord',type_line:'Enchantment',mana_cost:'{1}',oracle_text:'Dragon creatures you control get +1/+1.'};put(s,0,lord);
 E.check(s);
 assert((bear.attachedSubtypes||[]).includes('Dragon'),'the Bear is a Dragon');assert((inHand.attachedSubtypes||[]).includes('Dragon'),'a creature card in hand is a Dragon');
 assert(!(theirs.attachedSubtypes||[]).includes('Dragon'),'an opposing creature is not');
 x.field.splice(x.field.indexOf(L),1);E.check(s);
 assert(!(inHand.attachedSubtypes||[]).includes('Dragon'),'the type goes away with the Leyline');assert(!(bear.attachedSubtypes||[]).includes('Dragon'));
}

// Spider-Verse: a spell cast from outside your hand may be copied once each turn; a permanent copy gains haste.
{
 const sv={name:'Spider-Verse',type_line:'Enchantment',mana_cost:'{3}{R}{R}',oracle_text:'The "legend rule" doesn\'t apply to Spiders you control.\nWhenever you cast a spell from anywhere other than your hand, you may copy it. If you do, you may choose new targets for the copy. If the copy is a permanent spell, it gains haste. Do this only once each turn.'};
 auto(sv);
 const s=table(),x=s.players[0];put(s,0,sv);
 const bear=put(s,0,creature('Bear','{0}',2,2),'graveyard');
 const gy={name:'Grave Bear',type_line:'Creature — Bear',mana_cost:'{0}',power:'2',toughness:'2',cmc:0,oracle_text:'You may cast this card from your graveyard.'};
 const g=put(s,0,gy,'graveyard');
 let asked=0;
 const go=()=>{for(let k=0;k<30&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer'){asked++;E.lookDone(s,0,['pay']);}else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}};
 const before=x.field.length;E.cast(s,0,g.id,null,null,{grave:'native'});go();
 assert.equal(asked,1,'you are asked to copy');
 const copy=x.field.find(c=>c.token&&c.name==='Grave Bear');assert(copy,'a token copy enters');assert(E.has(copy,'haste'),'the copy has haste');
 assert(x.field.some(c=>c.id===g.id&&!c.token),'the original resolves');
 const g2=put(s,0,gy,'graveyard');E.cast(s,0,g2.id,null,null,{grave:'native'});go();
 assert.equal(asked,1,'only once each turn');assert(x.field.some(c=>c.id===g2.id));
 const hand=put(s,0,creature('Elf','{0}',1,1),'hand');s.turn++;E.cast(s,0,hand.id);go();assert.equal(asked,1,'a spell cast from hand is not copied');
 void bear;void before;
}

// Watertight Gondola: the Descend 8 label on the back face.
{
 const hulk={name:'Waterlogged Hulk // Watertight Gondola',layout:'transform',type_line:'Artifact // Artifact — Vehicle',mana_cost:'{U}',keywords:['Craft','Vigilance','Transform','Descend','Crew','Mill'],
  card_faces:[{name:'Waterlogged Hulk',type_line:'Artifact',mana_cost:'{U}',oracle_text:"{T}: Mill a card. (Put the top card of your library into your graveyard.)\nCraft with Island {3}{U} ({3}{U}, Exile this artifact, Exile an Island you control or an Island card from your graveyard: Return this card transformed under its owner's control. Craft only as a sorcery.)"},
   {name:'Watertight Gondola',type_line:'Artifact — Vehicle',mana_cost:'',power:'4',toughness:'4',oracle_text:"Vigilance\nDescend 8 — This Vehicle can't be blocked as long as there are eight or more permanent cards in your graveyard.\nCrew 1 (Tap any number of creatures you control with total power 1 or more: This Vehicle becomes an artifact creature until end of turn.)"}]};
 hulk.oracle_text=undefined;auto(hulk);
 const back=E.support({...hulk,face:1});assert(back.conditionalStats?.some(r=>r.cond.kind==='graveCount'&&r.cond.n===8&&r.kw.includes('unblockable')));
}

// White Lotus Hideout: {C}; any color only for a Lesson or Shrine spell; {1},{T}: any color.
{
 const hide={name:'White Lotus Hideout',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a Lesson or Shrine spell.\n{1}, {T}: Add one mana of any color.'};
 auto(hide);
 const s=table(),x=s.players[0];const h=put(s,0,hide);
 const lesson=put(s,0,{name:'Study',type_line:'Sorcery — Lesson',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 const plain=put(s,0,{name:'Think',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');
 assert(!E.payment(x,'{U}'),'no blue for an ordinary cost');assert(E.payment(x,'{C}'));
 const n=x.hand.length;E.cast(s,0,lesson.id);settle(s);assert(x.graveyard.some(c=>c.id===lesson.id),'the Lesson is cast with the Hideout');assert(h.tapped);
 h.tapped=false;assert.throws(()=>E.cast(s,0,plain.id),'an ordinary blue spell cannot use it alone');
 put(s,0,forest);E.cast(s,0,plain.id);settle(s);assert(x.graveyard.some(c=>c.id===plain.id),'{1},{T} filters into blue');
 void n;
}

console.log('deck-lab bot 33 ok');
