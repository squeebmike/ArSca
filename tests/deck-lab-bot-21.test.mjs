import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 21: mana-lane cards (artifacts, lands, Auras, Equipment).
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
const plains=land('Plains','Plains');
const dfc=(name,a,b)=>({name:a.name+' // '+b.name,layout:'transform',type_line:a.type_line+' // '+b.type_line,mana_cost:a.mana_cost,card_faces:[a,b],...(name||{})});

// Sunbird Effigy: one mana of each color among the exiled cards used to craft it.
{
 const s=table(),x=s.players[0];
 const sun=dfc(null,{name:'Sunbird Standard',type_line:'Artifact',mana_cost:'{3}',oracle_text:'{T}: Add one mana of any color.\nCraft with one or more {5}'},
  {name:'Sunbird Effigy',type_line:'Artifact Creature — Bird Construct',mana_cost:'',power:'0',toughness:'0',oracle_text:"Flying, vigilance, haste\nSunbird Effigy's power and toughness are each equal to the number of colors among the exiled cards used to craft it.\n{T}: For each color among the exiled cards used to craft this creature, add one mana of that color."});
 auto(sun);
 const c=put(s,0,sun,'field',{face:1,craftStats:{kw:[],power:0,colors:2,colorList:['W','U']}});
 const i=ab(c,/For each color among the exiled/);assert(i>=0);
 E.activate(s,0,c.id,i);assert.deepEqual(pool(x),['U','W']);
 E.check(s);assert.equal(E.pw(c),2);
}

// Avatar Destiny: when the enchanted creature dies, mill cards equal to its power, return the Aura to hand and up to one
// milled creature card to the battlefield.
{
 const s=table(),x=s.players[0];
 const big=creature('Big Elf','{3}{G}',4,4);
 x.library=[];for(const c of [forest,creature('Milled Bear','{1}{G}',2,2,'','Creature — Bear'),forest,forest,forest,forest])put(s,0,c,'library');
 const elf=put(s,0,big);
 const ad=put(s,0,{name:'Avatar Destiny',type_line:'Enchantment — Aura',mana_cost:'{2}{G}{G}',oracle_text:"Enchant creature you control\nEnchanted creature gets +1/+1 for each creature card in your graveyard and is an Avatar in addition to its other types.\nWhen enchanted creature dies, mill cards equal to its power. Return this card to its owner's hand and up to one creature card milled this way to the battlefield under your control."},'field',{attachedTo:elf.id});
 auto(ad);E.check(s);assert.equal(E.pw(elf),4);
 put(s,0,forest);const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{G}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,elf.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending){assert.equal(s.pending.mode,'recoverMilled');E.lookDone(s,0,s.pending.ids.slice(0,1));}else both(s);}
 assert(x.hand.some(c=>c.name==='Avatar Destiny'),'the Aura returns to hand');
 assert(x.field.some(c=>c.name==='Milled Bear'),'a milled creature card enters');
 assert.equal(x.library.length,2,'four cards (its power) are milled');
}

// Unstable Glyphbridge: keep one creature with power 2 or less per player, destroy the rest.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let k=0;k<5;k++)put(s,0,plains);
 const gb=dfc(null,{name:'Unstable Glyphbridge',type_line:'Artifact',mana_cost:'{3}{W}{W}',oracle_text:'When this artifact enters, if you cast it, for each player, choose a creature with power 2 or less that player controls. Then destroy all creatures except creatures chosen this way.\nCraft with artifact {3}{W}{W}'},
  {name:'Sandswirl Wanderglyph',type_line:'Artifact Creature — Golem',mana_cost:'',power:'5',toughness:'3',oracle_text:"Flying\nWhenever an opponent casts a spell during their turn, they can't attack you or planeswalkers you control this turn.\nEach opponent who attacked you or a planeswalker you control this turn can't cast spells."});
 auto(gb);
 const a1=put(s,0,creature('Small A','{1}',1,1)),a2=put(s,0,creature('Small B','{1}',2,2)),a3=put(s,0,creature('Huge','{5}',5,5));
 const b1=put(s,1,creature('Opp Small','{1}',1,1)),b2=put(s,1,creature('Opp Huge','{4}',4,4));
 const c=put(s,0,gb,'hand');E.cast(s,0,c.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending){assert.equal(s.pending.mode,'effectChoice');E.lookDone(s,0,[a2.id]);}else both(s);}
 assert(x.field.includes(a2)&&!x.field.includes(a1)&&!x.field.includes(a3),'only the chosen creature of yours survives');
 assert(y.field.includes(b1)&&!y.field.includes(b2),'the only small opposing creature is kept');
}
// Sandswirl Wanderglyph: casting a spell on their turn stops an opponent attacking; attacking stops them casting.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const gb=dfc(null,{name:'Unstable Glyphbridge',type_line:'Artifact',mana_cost:'{3}{W}{W}',oracle_text:'Craft with artifact {3}{W}{W}'},
  {name:'Sandswirl Wanderglyph',type_line:'Artifact Creature — Golem',mana_cost:'',power:'5',toughness:'3',oracle_text:"Flying\nWhenever an opponent casts a spell during their turn, they can't attack you or planeswalkers you control this turn.\nEach opponent who attacked you or a planeswalker you control this turn can't cast spells."});
 put(s,1,gb,'field',{face:1});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2));put(s,0,forest);
 const spell=put(s,0,{name:'Grow',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'hand');
 E.cast(s,0,spell.id);while(s.stack.length)both(s);
 assert.equal(E.canAttack(bear,y,s),false,'the caster cannot attack the Wanderglyph player');
 const t=table(),z=t.players[1];put(t,1,gb,'field',{face:1});const b2=put(t,0,creature('Bear','{1}{G}',2,2));put(t,0,forest);
 const sp2=put(t,0,{name:'Grow',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 1 life.'},'hand');
 while(t.phase!=='attack')both(t);E.attack(t,0,[b2.id]);
 assert.throws(()=>E.cast(t,0,sp2.id),/limits/);
}

// Cosmic Cube: whenever you attack, cast a spell from the top six with mana value up to the greatest attacking power.
{
 const s=table(),x=s.players[0];
 const cube=put(s,0,{name:'Cosmic Cube',type_line:'Artifact',mana_cost:'{5}',oracle_text:'Ward {2}\nWhenever you attack, look at the top six cards of your library. You may cast a spell from among them with mana value less than or equal to the greatest power among attacking creatures you control without paying its mana cost. Put the rest on the bottom of your library in a random order.'});
 auto(cube);
 x.library=[];for(const c of [forest,{...creature('Big Wurm','{5}{G}',6,6,'','Creature — Wurm'),cmc:6},creature('Cub','{1}{G}',2,2,'','Creature — Cat'),forest,forest,forest,forest])put(s,0,c,'library');
 const bear=put(s,0,creature('Bear','{1}{G}',3,3,'','Creature — Bear'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);
 for(let k=0;k<8&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'selectTop');
 const cub=x.library.find(c=>c.name==='Cub'),wurm=x.library.find(c=>c.name==='Big Wurm');
 assert(s.pending.ids.includes(cub.id)&&!s.pending.ids.includes(wurm.id),'only spells with mana value 3 or less');
 E.lookDone(s,0,[cub.id]);
 assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,cub.id,null,null,{offer:true});
 while(s.stack.length)both(s);
 assert(x.field.some(c=>c.name==='Cub'),'the Cub is cast for free');
 assert.equal(x.library.at(-1)?.name==='Forest'||x.library.at(-1)?.name==='Big Wurm',true);
}

// The Aetherspark: attached, it can't be attacked, and the creature's combat damage on your turn adds that much loyalty.
{
 const s=table(),x=s.players[0];
 const sparkCard={name:'The Aetherspark',type_line:'Legendary Artifact Planeswalker — Equipment',mana_cost:'{4}',loyalty:'4',oracle_text:'As long as The Aetherspark is attached to a creature, The Aetherspark can\'t be attacked and has "Whenever equipped creature deals combat damage during your turn, put that many loyalty counters on The Aetherspark."\n+1: Attach The Aetherspark to up to one target creature you control. Put a +1/+1 counter on that creature.\n−5: Draw two cards.\n−10: Add ten mana of any one color.'};
 const sp=put(s,0,sparkCard,'field',{counters:{loyalty:4}});auto(sp);
 assert(E.support(sp).abilities.every(a=>!a.byHand),'every loyalty ability is automated');
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 E.activate(s,0,sp.id,ab(sp,/^\+1/),[bear.id]);while(s.stack.length)both(s);
 assert.equal(sp.attachedTo,bear.id);assert.equal(sp.counters.loyalty,5);assert.equal(E.pw(bear),3);
 fight(s,[bear.id]);while(s.stack.length)both(s);
 assert.equal(sp.counters.loyalty,8,'three combat damage adds three loyalty');
}

// Nexus of Becoming: draw, then exile an artifact or creature card from hand for a 3/3 Golem copy token.
{
 const s=table(),x=s.players[0];
 const nexus=put(s,0,{name:'Nexus of Becoming',type_line:'Artifact',mana_cost:'{6}',oracle_text:"At the beginning of combat on your turn, draw a card. Then you may exile an artifact or creature card from your hand. If you do, create a token that's a copy of the exiled card, except it's a 3/3 Golem artifact creature in addition to its other types."});
 auto(nexus);
 const dragon=put(s,0,{...creature('Fire Dragon','{6}{R}',7,7,'Flying','Creature — Dragon'),cmc:7},'hand');
 const hand=x.hand.length;
 for(let k=0;k<10&&!s.pending&&s.phase!=='attack';k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.equal(x.hand.length,hand+1,'a card is drawn');
 E.lookDone(s,0,[dragon.id]);
 const tok=x.field.find(c=>c.token&&c.name==='Fire Dragon');
 assert(tok,'a token copy is created');assert.equal(E.pw(tok),3);assert.equal(E.tg(tok),3);
 assert(/Golem/.test(tok.type_line)&&/Artifact/.test(tok.type_line)&&E.has(tok,'flying'));
 assert(x.exile.some(c=>c.id===dragon.id));
}

// Thousand Moons Smithy // Barracks of the Thousand.
{
 const smithy=dfc(null,{name:'Thousand Moons Smithy',type_line:'Legendary Artifact',mana_cost:'{2}{W}{W}',oracle_text:'When Thousand Moons Smithy enters, create a white Gnome Soldier artifact creature token with "This token\'s power and toughness are each equal to the number of artifacts and/or creatures you control."\nAt the beginning of your first main phase, you may tap five untapped artifacts and/or creatures you control. If you do, transform Thousand Moons Smithy.'},
  {name:'Barracks of the Thousand',type_line:'Legendary Artifact Land',mana_cost:'',oracle_text:'(Transforms from Thousand Moons Smithy.)\n{T}: Add {W}.\nWhenever you cast an artifact or creature spell using mana produced by Barracks of the Thousand, create a white Gnome Soldier artifact creature token with "This token\'s power and toughness are each equal to the number of artifacts and/or creatures you control."'});
 auto(smithy);
 const s=table(),x=s.players[0];for(let k=0;k<4;k++)put(s,0,plains);
 const c=put(s,0,smithy,'hand');E.cast(s,0,c.id);while(s.stack.length)both(s);
 const gnome=x.field.find(f=>f.token&&/Gnome Soldier/.test(f.name));assert(gnome,'a Gnome Soldier is created');
 E.check(s);assert.equal(E.pw(gnome),2,'two artifacts and/or creatures');
 // Barracks: a creature spell paid with its mana makes another Gnome.
 const t=table(),y=t.players[0];const bar=put(t,0,smithy,'field',{face:1});
 const bear=put(t,0,creature('Bear','{W}',1,1,'','Artifact Creature — Bear'),'hand');
 E.cast(t,0,bear.id);while(t.stack.length)both(t);
 assert(y.field.some(f=>f.token&&/Gnome Soldier/.test(f.name)),'Barracks mana makes a Gnome Soldier');
 // The Smithy transforms by tapping five artifacts and/or creatures in the first main phase.
 const u=table(),z=u.players[0];const sm=put(u,0,smithy);for(let k=0;k<5;k++)put(u,0,creature('Elf '+k,'{G}',1,1));
 toUpkeep(u,0);for(let k=0;k<10&&!u.pending&&u.phase!=='main1';k++)both(u);
 if(u.pending?.mode==='offer'||u.pending?.mode==='payOffer'||u.pending)E.lookDone(u,0,u.pending.ids.slice(0,5));
 while(u.stack.length)both(u);
 assert.equal(sm.face,1,'the Smithy transforms');
}

// Brass's Tunnel-Grinder: a bore counter each end step you descended; the third transforms it. Tecutlan discovers.
{
 const grinder=dfc(null,{name:"Brass's Tunnel-Grinder",type_line:'Legendary Artifact',mana_cost:'{2}{R}',oracle_text:"When Brass's Tunnel-Grinder enters, discard any number of cards, then draw that many cards plus one.\nAt the beginning of your end step, if you descended this turn, put a bore counter on Brass's Tunnel-Grinder. Then if there are three or more bore counters on it, remove those counters and transform it."},
  {name:'Tecutlan, the Searing Rift',type_line:'Legendary Land — Cave',mana_cost:'',oracle_text:"(Transforms from Brass's Tunnel-Grinder.)\n{T}: Add {R}.\nWhenever you cast a permanent spell using mana produced by Tecutlan, discover X, where X is that spell's mana value."});
 auto(grinder);
 const s=table(),x=s.players[0];const g=put(s,0,grinder,'field',{counters:{bore:2}});
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const kill=put(s,0,{name:'Shatter Self',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy target artifact.'},'hand');
 E.cast(s,0,kill.id,rock.id);while(s.stack.length)both(s);
 assert(x.graveyard.some(c=>c.name==='Rock'),'a permanent card went to the graveyard: you descended');
 for(let k=0;k<30&&g.face!==1&&s.active===0;k++){if(s.phase==='attack')E.attack(s,0,[]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(g.face,1,'the third bore counter transforms it');assert(!g.counters.bore);
 // Tecutlan: discover X for a permanent spell paid with its mana.
 const t=table(),y=t.players[0];put(t,0,grinder,'field',{face:1});
 y.library=[];for(const c of [forest,creature('Cheap Cat','{R}',1,1,'','Creature — Cat'),forest])put(t,0,c,'library');
 const imp=put(t,0,creature('Imp','{R}',1,1,'','Creature — Imp'),'hand');
 E.cast(t,0,imp.id);for(let k=0;k<10&&(t.stack.length||t.pending);k++){if(t.pending){if(t.pending.mode==='castOffer')E.cast(t,0,t.pending.card,null,null,{offer:true});else E.lookDone(t,0,t.pending.ids.slice(0,1));}else both(t);}
 assert(y.field.some(c=>c.name==='Cheap Cat'),'discover 1 casts the Cat');
}
console.log('deck-lab bot 21 ok');
