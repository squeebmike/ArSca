import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 25: Hydro-Man, Marvin, Smaug, Vraska, Kitesail Larcenist (mana lane).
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
const treasure={name:'Treasure',type_line:'Token Artifact — Treasure',mana_cost:'',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.',token:true};
const settle=(s,pick)=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending&&pick&&pick(s.pending)!==undefined)continue;both(s);}};

// Hydro-Man: at your end step he untaps and is a land with "{T}: Add {U}" until your next turn.
{
 const hydro={name:'Hydro-Man, Fluid Felon',type_line:'Legendary Creature — Elemental Villain',mana_cost:'{U}{U}',power:'2',toughness:'2',
  oracle_text:"Whenever you cast a blue spell, if Hydro-Man is a creature, he gets +1/+1 until end of turn.\nAt the beginning of your end step, untap Hydro-Man. Until your next turn, he becomes a land and gains \"{T}: Add {U}.\" (He's not a creature during that time.)"};
 auto(hydro);
 const s=table(),x=s.players[0];const h=put(s,0,hydro,'field',{tapped:true});E.check(s);assert(E.isCreature(h));
 s.phase='main2';s.passes=0;for(let k=0;k<12&&s.phase!=='end';k++)both(s);while(s.stack.length)both(s);
 E.check(s);assert(!h.tapped,'he untaps');assert(!E.isCreature(h),'not a creature');assert(E.isLand(h),'a land');
 assert.deepEqual(E.manaColors(h),['U']);
 for(let k=0;k<12&&s.active!==1;k++)both(s);E.check(s);assert(!E.isCreature(h),'still a land on the opponent’s turn');
 toUpkeep(s,0);E.check(s);assert(E.isCreature(h),'a creature again on your next turn');
}

// Marvin, Murderous Mimic: has the activated abilities of your other creatures.
{
 const marvin={name:'Marvin, Murderous Mimic',type_line:'Legendary Artifact Creature — Toy',mana_cost:'{2}',power:'2',toughness:'2',oracle_text:"Marvin has all activated abilities of creatures you control that don't have the same name as this creature."};
 auto(marvin);
 const s=table(),x=s.players[0];for(let k=0;k<2;k++)put(s,0,forest);
 const m=put(s,0,marvin);put(s,0,creature('Pumper','{G}',1,1,'{1}: CARDNAME gets +1/+1 until end of turn.'));
 E.check(s);const i=ab(m,/gets \+1\/\+1/);assert(i>=0,'Marvin has the pump ability');
 E.activate(s,0,m.id,i);while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(m),3,'Marvin pumps himself');
 const t=table();const m2=put(t,0,marvin);E.check(t);assert.equal(ab(m2,/gets \+1\/\+1/),-1,'no other creatures, no abilities');
}

// Smaug, Wicked Worm: a spell paid with Treasure mana draws a card and costs 1 life.
{
 const smaug={name:'Smaug, Wicked Worm',type_line:'Legendary Creature — Dragon',mana_cost:'{3}{B}{R}',power:'6',toughness:'6',oracle_text:'Flying\nWhen Smaug enters, create X tapped Treasure tokens, where X is the number of artifacts your opponents control.\nWhenever you cast a spell, if mana from a Treasure was spent to cast it, you draw a card and lose 1 life.'};
 auto(smaug);
 const s=table(),x=s.players[0];put(s,0,smaug);const tr=put(s,0,treasure);put(s,0,forest);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');const hand=x.hand.length,life=x.life;
 E.cast(s,0,bear.id);settle(s);
 assert(!x.field.includes(tr),'the Treasure is spent');assert.equal(x.life,life-1);assert.equal(x.hand.length,hand-1+1,'draws a card');
 const t=table(),y=t.players[0];put(t,0,smaug);put(t,0,forest);put(t,0,forest);
 const b2=put(t,0,creature('Bear','{1}{G}',2,2),'hand');const life2=y.life;E.cast(t,0,b2.id);settle(t);assert.equal(y.life,life2,'no Treasure, no trigger');
}

// Vraska, the Silencer: pay {1} to return the opponent's dead creature tapped as a Treasure.
{
 const vraska={name:'Vraska, the Silencer',type_line:'Legendary Creature — Gorgon Assassin',mana_cost:'{1}{B}{G}',power:'3',toughness:'3',oracle_text:'Deathtouch\nWhenever a nontoken creature an opponent controls dies, you may pay {1}. If you do, return that card to the battlefield tapped under your control. It\'s a Treasure artifact with "{T}, Sacrifice this artifact: Add one mana of any color," and it loses all other card types.'};
 auto(vraska);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,vraska);put(s,0,swamp);put(s,0,swamp);
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'));
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{B}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,ogre.id);settle(s,p=>p.mode==='payOffer'?E.lookDone(s,0,['pay']):undefined);
 const back=x.field.find(c=>c.id===ogre.id);assert(back,'the Ogre returns under your control');
 E.check(s);assert(back.tapped);assert(!E.isCreature(back),'not a creature');assert.equal(back.attachmentForm?.typeLine,'Artifact — Treasure');
 back.tapped=false;for(const c of x.field)if(c!==back)c.tapped=true;E.check(s);assert.deepEqual(E.payment(x,'{U}'),[back.id],'it pays any color');
 const sip=put(s,0,{name:'Sip',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,sip.id);settle(s);
 assert(!x.field.includes(back),'sacrificed for mana');assert(y.graveyard.some(c=>c.id===ogre.id));
}

// Kitesail Larcenist: an opponent's creature becomes a Treasure while the Larcenist remains.
{
 const kite={name:'Kitesail Larcenist',type_line:'Creature — Human Pirate',mana_cost:'{2}{U}',power:'1',toughness:'1',oracle_text:'Flying, ward {1}\nWhen this creature enters, for each player, choose up to one other target artifact or creature that player controls. For as long as this creature remains on the battlefield, the chosen permanents become Treasure artifacts with "{T}, Sacrifice this artifact: Add one mana of any color" and lose all other abilities.'};
 auto(kite);
 const s=table(),x=s.players[0],y=s.players[1];for(let k=0;k<3;k++)put(s,0,island);
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3,'Trample','Creature — Ogre'));
 const k=put(s,0,kite,'hand');E.cast(s,0,k.id);
 for(let n=0;n<12&&(s.stack.length||s.pending);n++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else both(s);}
 E.check(s);assert(!E.isCreature(ogre),'the Ogre is a Treasure');assert.equal(ogre.attachmentForm?.typeLine,'Artifact — Treasure');
 assert(E.payment(y,'{G}')?.includes(ogre.id),'it makes any color for its controller');
 put(s,0,swamp);const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{B}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,k.id);settle(s);assert(!x.field.some(c=>c.id===k.id),'the Larcenist dies');E.check(s);assert(E.isCreature(ogre),'back to an Ogre when the Larcenist leaves');
}

console.log('deck-lab bot 25 ok');
