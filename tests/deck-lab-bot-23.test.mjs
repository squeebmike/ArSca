import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 23: mana-lane cards.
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

// Ashling, Rimebound: at the beginning of your first main phase, add two mana of any one color for spells with mana value 4 or greater.
{
 const s=table(),x=s.players[0];
 const ash=dfc(null,{name:'Ashling, Rekindled',type_line:'Legendary Creature — Elemental Sorcerer',mana_cost:'{1}{R}',power:'1',toughness:'3',oracle_text:'Whenever this creature enters or transforms into Ashling, Rekindled, you may discard a card. If you do, draw a card.\nAt the beginning of your first main phase, you may pay {U}. If you do, transform Ashling.'},
  {name:'Ashling, Rimebound',type_line:'Legendary Creature — Elemental Wizard',mana_cost:'',power:'1',toughness:'3',oracle_text:'Whenever this creature transforms into Ashling, Rimebound and at the beginning of your first main phase, add two mana of any one color. Spend this mana only to cast spells with mana value 4 or greater.\nAt the beginning of your first main phase, you may pay {R}. If you do, transform Ashling.'});
 auto(ash);auto({...ash,face:1});
 put(s,0,ash,'field',{face:1});
 const before=JSON.stringify(x.pool||[]);
 toUpkeep(s,0);for(let k=0;k<5&&s.phase!=='main1'&&!s.pending;k++)both(s);
 for(let k=0;k<10&&(s.pending||s.stack.length);k++){if(s.pending?.mode==='effectChoice'&&s.pending.choice?.t==='countedManaColor')E.lookDone(s,0,['G']);else if(s.pending)E.lookDone(s,0,['decline']);else both(s);}
 assert.deepEqual(pool(x),['G','G']);assert(x.pool.every(u=>u.restriction==='bigspell:4'));
 const small=put(s,0,creature('Small Elf','{G}{G}',2,2),'hand');assert.throws(()=>E.cast(s,0,small.id),/Not enough/,'the mana cannot pay for a two-mana spell');
 put(s,0,forest);put(s,0,forest);const big=put(s,0,{...creature('Big Elf','{2}{G}{G}',4,4),cmc:4},'hand');E.cast(s,0,big.id);while(s.stack.length)both(s);
 assert(x.field.includes(big),'it pays for a four-mana spell');
}

// Bat Colony: one Bat for each mana from a Cave spent to cast it.
{
 const s=table(),x=s.players[0];
 const cave={name:'Test Cave',type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {W}.'};
 put(s,0,cave);put(s,0,cave);put(s,0,plains);
 const bc=put(s,0,{name:'Bat Colony',type_line:'Enchantment',mana_cost:'{2}{W}',cmc:3,oracle_text:'When this enchantment enters, create a 1/1 black Bat creature token with flying for each mana from a Cave spent to cast it.\nWhenever a Cave you control enters, put a +1/+1 counter on target creature you control.'},'hand');
 auto(bc);E.cast(s,0,bc.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Bat/.test(c.name)).length,2,'two Caves paid for it');
 const t=table(),y=t.players[0];put(t,0,plains);put(t,0,plains);put(t,0,plains);
 const b2=put(t,0,bc,'hand');E.cast(t,0,b2.id);while(t.stack.length)both(t);
 assert(y.field.some(c=>c.name==='Bat Colony'));assert.equal(y.field.filter(c=>c.token).length,0,'no Cave mana, no Bats');
}

// Secret Invasion: exile another creature until the Aura leaves; the enchanted creature is a copy of it meanwhile.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let k=0;k<3;k++)put(s,0,island);
 const elf=put(s,0,creature('Plain Elf','{G}',1,1));
 const ogre=put(s,1,creature('Big Ogre','{4}{R}',5,5,'Trample','Creature — Ogre'));
 const si=put(s,0,{name:'Secret Invasion',type_line:'Enchantment — Aura',mana_cost:'{1}{U}{U}',cmc:3,oracle_text:'Enchant creature you control\nWhen this Aura enters, exile up to one target creature other than enchanted creature until this Aura leaves the battlefield. Enchanted creature becomes a copy of that creature until this Aura leaves the battlefield.\nEnchanted creature has ward {2}.'},'hand');
 auto(si);E.cast(s,0,si.id,elf.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else if(s.pending)throw Error('unexpected '+s.pending.kind);else both(s);}
 assert.equal(elf.name,'Big Ogre');assert.equal(E.pw(elf),5);assert(y.exile.includes(ogre));
 put(s,0,island);const nat=put(s,0,{name:'Unmake Aura',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Destroy target enchantment.'},'hand');
 E.cast(s,0,nat.id,si.id);while(s.stack.length)both(s);
 assert(!x.field.includes(si));assert.equal(elf.name,'Plain Elf');assert.equal(E.pw(elf),1);
 assert(y.field.some(c=>c.name==='Big Ogre'),'the Ogre returns');
}

// The Myriad Pools: a permanent spell cast with its mana makes another permanent a copy of that spell until end of turn.
{
 const s=table(),x=s.players[0];
 const well=dfc(null,{name:'The Everflowing Well',type_line:'Legendary Artifact',mana_cost:'{2}{U}',oracle_text:'When The Everflowing Well enters, mill two cards, then draw two cards.\nDescend 8 — At the beginning of your upkeep, if there are eight or more permanent cards in your graveyard, transform The Everflowing Well.'},
  {name:'The Myriad Pools',type_line:'Legendary Artifact Land',mana_cost:'',oracle_text:'(Transforms from The Everflowing Well.)\n{T}: Add {U}.\nWhenever you cast a permanent spell using mana produced by The Myriad Pools, up to one other target permanent you control becomes a copy of that spell until end of turn.'});
 auto(well);auto({...well,face:1});
 const pools=put(s,0,well,'field',{face:1});
 const rock=put(s,0,{name:'Plain Rock',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 const sprite=put(s,0,creature('Blue Sprite','{U}',2,1,'Flying','Creature — Faerie'),'hand');
 E.cast(s,0,sprite.id);assert(pools.tapped,'the Pools paid');
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert(!s.pending.ids.includes(pools.id));E.targetDone(s,0,rock.id);}else both(s);}
 assert.equal(rock.name,'Blue Sprite');assert(E.isCreature(rock));
 assert(x.field.some(c=>c.id===sprite.id),'the spell still resolves');
 toUpkeep(s,1);assert.equal(rock.name,'Plain Rock','the copy ends with the turn');
}

// Codie, Ravenous Codex: a prepared spell is copied; its ability prepares each creature you control.
{
 const s=table(),x=s.players[0];
 const sage={name:'Book Sage // Quick Study',layout:'prepare',type_line:'Creature — Human Wizard // Sorcery',mana_cost:'{1}{U} // {U}',cmc:2,
  card_faces:[{name:'Book Sage',type_line:'Creature — Human Wizard',mana_cost:'{1}{U}',power:'1',toughness:'1',oracle_text:'This creature enters prepared.'},
   {name:'Quick Study',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'}]};
 const codie=put(s,0,{name:'Codie, Ravenous Codex',type_line:'Legendary Artifact Creature — Book Construct',mana_cost:'{3}',cmc:3,power:'1',toughness:'4',oracle_text:'Whenever you cast a prepared spell, copy it. You may choose new targets for the copy.\n{W}{U}{B}{R}{G}, {T}: Each creature you control becomes prepared. (Only creatures with prepare spells can become prepared.)'});
 auto(codie);
 const b=put(s,0,sage,'field',{prepared:false});
 for(const l of [plains,island,land('Swamp','Swamp'),mountain,forest,island])put(s,0,l);
 E.activate(s,0,codie.id,ab(codie,/becomes prepared/));while(s.stack.length)both(s);
 assert.equal(b.prepared,true,'Codie prepares the Sage');
 const hand=x.hand.length;E.cast(s,0,b.id,null,null,{prepared:true});while(s.stack.length||s.pending)both(s);
 assert.equal(x.hand.length,hand+2,'the prepared spell and its copy each draw');
}

// Roving Actuator: void — exile a cheap instant or sorcery card from your graveyard and cast a copy of it for free.
{
 const act={name:'Roving Actuator',type_line:'Artifact Creature — Robot',mana_cost:'{3}{R}',cmc:4,power:'3',toughness:'4',oracle_text:'Void — When this creature enters, if a nonland permanent left the battlefield this turn or a spell was warped this turn, exile up to one target instant or sorcery card with mana value 2 or less from your graveyard. Copy it. You may cast the copy without paying its mana cost.'};
 auto(act);
 const s=table(),x=s.players[0];for(let k=0;k<4;k++)put(s,0,mountain);
 const study=put(s,0,{name:'Quick Study',type_line:'Sorcery',mana_cost:'{1}{U}',cmc:2,oracle_text:'Draw two cards.'},'graveyard');
 put(s,0,{name:'Big Study',type_line:'Sorcery',mana_cost:'{3}{U}',cmc:4,oracle_text:'Draw four cards.'},'graveyard');
 s.nonlandLeftTurn=s.turn;
 const a=put(s,0,act,'hand');E.cast(s,0,a.id);
 const hand=x.hand.length;
 for(let k=0;k<12&&(s.stack.length||s.pending);k++){
  if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids.filter(id=>id!=='none'&&id!=='skip'),[study.id],'only the cheap card');E.targetDone(s,0,study.id);}
  else if(s.pending?.mode==='castOffer'){E.cast(s,0,s.pending.card,null,null,{offer:true});}
  else if(s.pending)throw Error('unexpected '+s.pending.kind+' '+s.pending.mode);else both(s);}
 assert.equal(x.hand.length,hand+2,'the free copy draws two');assert(x.exile.some(c=>c.id===study.id),'the card is exiled');
 const t=table(),y=t.players[0];for(let k=0;k<4;k++)put(t,0,mountain);const st2=put(t,0,study,'graveyard');
 const a2=put(t,0,act,'hand');E.cast(t,0,a2.id);for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending)throw Error('no void, no trigger');both(t);}
 assert(y.graveyard.some(c=>c.id===st2.id),'without void nothing happens');
}

// Kylox's Voltstrider: its collected evidence stays exiled with it; attacking casts one instant or sorcery from among those cards
// (paying for it), and that spell goes to the bottom of the library instead of the graveyard.
{
 const volt={name:"Kylox's Voltstrider",type_line:'Artifact — Vehicle',mana_cost:'{1}{U}{R}',cmc:3,power:'6',toughness:'6',oracle_text:"Collect evidence 6: This Vehicle becomes an artifact creature until end of turn.\nWhenever this Vehicle attacks, you may cast an instant or sorcery spell from among cards exiled with it. If that spell would be put into a graveyard, put it on the bottom of its owner's library instead.\nCrew 2"};
 auto(volt);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,mountain);
 const v=put(s,0,volt);
 const bolt=put(s,0,{name:'Test Bolt',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Test Bolt deals 3 damage to any target.'},'graveyard');
 const filler=put(s,0,{...creature('Old Bear','{4}{G}',5,5,'','Creature — Bear'),cmc:5},'graveyard');
 E.activate(s,0,v.id,ab(v,/Collect evidence/));
 assert.equal(s.pending?.mode,'evidence');E.lookDone(s,0,[bolt.id,filler.id]);
 while(s.stack.length)both(s);
 assert(E.isCreature(v));assert(x.exile.includes(bolt));
 const life=y.life;
 while(s.phase!=='attack')both(s);E.attack(s,0,[v.id]);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){
  if(s.pending?.mode==='effectChoice'){assert(s.pending.ids.includes(bolt.id));assert(!s.pending.ids.includes(filler.id),'only instants and sorceries');E.lookDone(s,0,[bolt.id]);}
  else if(s.pending?.mode==='castOffer')E.cast(s,0,bolt.id,'player1',null,{offer:true});
  else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');
  else if(s.pending)throw Error('unexpected '+s.pending.kind+' '+s.pending.mode);else both(s);}
 assert.equal(y.life,life-3,'the Bolt was cast');
 assert.equal(x.library[x.library.length-1]?.id,bolt.id,'it went to the bottom of the library');assert(!x.graveyard.includes(bolt));
}
console.log('deck-lab bot 23 ok');
