import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 22: Memory Vessel, Territory Forge, Borg Cube and more (mana lane).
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
const vessel={name:'Memory Vessel',type_line:'Artifact',mana_cost:'{3}{R}{R}',oracle_text:"{T}, Exile this artifact: Each player exiles the top seven cards of their library. Until your next turn, players may play cards they exiled this way, and they can't play cards from their hand. Activate only as a sorcery."};
const forge={name:'Territory Forge',type_line:'Artifact',mana_cost:'{4}{R}',oracle_text:'When this artifact enters, if you cast it, exile target artifact or land.\nThis artifact has all activated abilities of the exiled card.'};
const cube={name:'Borg Cube',type_line:'Artifact — Spacecraft',mana_cost:'{5}{W}{B}',power:'7',toughness:'7',oracle_text:"Affinity for artifact creatures\nWhenever this Spacecraft enters or attacks, assimilate a creature card exiled with it. If you can't, exile up to one target creature. (To assimilate a card, put it onto the battlefield under your control with a +1/+1 counter. It's a Borg artifact creature and loses all other creature types.)\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 12+.)\n12+ | Artifact creatures you control have flying."};

// Memory Vessel: each player exiles seven, may play them until your next turn, and can't play cards from hand.
{
 const s=table(),x=s.players[0],y=s.players[1];auto(vessel);
 const v=put(s,0,vessel);const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');const fl=put(s,0,forest,'hand');
 const yBear=put(s,1,creature('Cub','{G}',1,1),'hand'),yLand=put(s,1,forest,'hand');
 const lib0=x.library.slice(0,7).map(c=>c.id),lib1=y.library.slice(0,7).map(c=>c.id);
 E.activate(s,0,v.id,ab(v,/Each player exiles/));while(s.stack.length)both(s);
 assert(!x.field.includes(v),'the Vessel exiles itself');
 assert.deepEqual(lib0.filter(id=>x.exile.some(c=>c.id===id)).length,7);assert.equal(lib1.filter(id=>y.exile.some(c=>c.id===id)).length,7);
 assert.throws(()=>E.land(s,0,fl.id),/hand/,'no land from hand');
 const ex=x.exile.find(c=>lib0.includes(c.id));E.land(s,0,ex.id);assert(x.field.some(c=>c.id===ex.id),'an exiled land can be played');
 put(s,0,forest);put(s,0,forest);
 assert.throws(()=>E.cast(s,0,bear.id),'no spell from hand');
 // The opponent is locked through their turn; both locks end when you start your next turn.
 toUpkeep(s,1);assert.throws(()=>E.cast(s,1,yBear.id));
 assert(y.exile.some(c=>lib1.includes(c.id)&&E.support(c).kind==='land'&&c.exilePermission),'opponent still may play its exiled cards on its turn');
 toUpkeep(s,0);while(s.phase!=='main1')both(s);
 assert(y.hand.some(c=>c.id===yLand.id),'the bot did not play its hand land while locked');
 for(const f of x.field)f.tapped=false;
 E.cast(s,0,bear.id);while(s.stack.length)both(s);assert(x.field.some(c=>c.id===bear.id),'the lock is over on your next turn');
}

// Territory Forge: it exiles an artifact or land and has that card's activated and mana abilities.
{
 const s=table(),x=s.players[0],y=s.players[1];auto(forge);
 for(let k=0;k<5;k++)put(s,0,mountain);
 const rock=put(s,1,{name:'Draw Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: Add {U}.\n{2}, {T}: Draw a card.'});
 const f=put(s,0,forge,'hand');E.cast(s,0,f.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,rock.id);else both(s);}
 assert(y.exile.some(c=>c.id===rock.id),'the rock is exiled');
 E.check(s);const me=x.field.find(c=>c.id===f.id);
 const i=ab(me,/Draw a card/);assert(i>=0,'the Forge has the draw ability');
 assert(E.manaColors(me).includes('U'),'the Forge has the mana ability');
 for(let k=0;k<2;k++)put(s,0,mountain);
 const hand=x.hand.length;E.activate(s,0,me.id,i);while(s.stack.length)both(s);assert.equal(x.hand.length,hand+1);
}

// Borg Cube: enters and exiles up to one creature; later it assimilates that card.
{
 const s=table(),x=s.players[0],y=s.players[1];auto(cube);
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'));
 for(let k=0;k<5;k++)put(s,0,plains);put(s,0,swamp);put(s,0,swamp);
 const c=put(s,0,cube,'hand');E.cast(s,0,c.id);
 for(let k=0;k<10&&!y.exile.some(e=>e.id===ogre.id);k++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else both(s);}
 assert(y.exile.some(e=>e.id===ogre.id),'the Ogre is exiled');
 // The linked card returns as a Borg on the next trigger.
 const me=x.field.find(f=>f.id===c.id);me.counters={...(me.counters||{}),charge:12};me.sick=false;E.check(s);
 const bear=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[me.id]);
 for(let k=0;k<10&&!x.field.some(f=>f.id===ogre.id);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 const o=x.field.find(f=>f.id===ogre.id);assert(o,'the Ogre is assimilated');
 assert.equal(o.counters['+1/+1'],1);assert(o.assimilated&&o.permSubtypes.includes('Borg'));
 assert(y.field.includes(bear),'the target is not exiled when a card was assimilated');
}
// Borg Cube with nothing exiled with it: a second Cube does not assimilate the first one's card.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ogre=put(s,1,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'));
 for(let k=0;k<5;k++)put(s,0,plains);put(s,0,swamp);put(s,0,swamp);
 const c=put(s,0,cube,'hand');E.cast(s,0,c.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,null);else both(s);}
 assert(y.field.includes(ogre),'up to one: no target chosen');
}

// Memory Vessel: a locked bot with only hand lands does not try to play them, and still plays an exiled land.
{
 const s=table(),y=s.players[1];
 const v=put(s,0,vessel);const yLand=put(s,1,forest,'hand');
 y.library=y.library.map(c=>({...c,type_line:'Sorcery',name:'Spell',oracle_text:'Draw a card.',mana_cost:'{9}'}));
 E.activate(s,0,v.id,ab(v,/Each player exiles/));while(s.stack.length)both(s);
 s.active=s.priority=1;s.phase='main1';
 for(let k=0;k<5&&E.bot(s);k++);
 assert(y.hand.some(c=>c.id===yLand.id),'hand land held');
 const ex=put(s,1,mountain,'exile');ex.exilePermission={...y.exile[0].exilePermission};
 s.priority=1;for(let k=0;k<5&&E.bot(s);k++);
 assert(y.field.some(c=>c.id===ex.id),'the exiled land is played');assert(y.hand.some(c=>c.id===yLand.id));
}

// Agatha's Soul Cauldron: exile a creature card, counter a creature, and that creature borrows the card's abilities (any color pays them).
{
 const cauldron={name:"Agatha's Soul Cauldron",type_line:'Legendary Artifact',mana_cost:'{2}',oracle_text:"You may spend mana as though it were mana of any color to activate abilities of creatures you control.\nCreatures you control with +1/+1 counters on them have all activated abilities of all creature cards exiled with Agatha's Soul Cauldron.\n{T}: Exile target card from a graveyard. When a creature card is exiled this way, put a +1/+1 counter on target creature you control."};
 const s=table(),x=s.players[0],y=s.players[1];auto(cauldron);
 const ag=put(s,0,cauldron),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear')),other=put(s,0,creature('Elk','{1}{G}',2,2,'','Creature — Elk'));
 const sage=put(s,1,creature('Sage','{1}{U}',1,1,'{U}, {T}: Draw a card.','Creature — Human'),'graveyard');
 const dork=put(s,1,creature('Dork','{G}',1,1,'{T}: Add {B}.','Creature — Elf'),'graveyard');
 E.activate(s,0,ag.id,ab(ag,/Exile target card/),sage.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert(y.exile.some(c=>c.id===sage.id),'the Sage is exiled');assert.equal(bear.counters?.['+1/+1'],1);
 E.check(s);const i=ab(bear,/Draw a card/);assert(i>=0,'the countered creature has the Sage ability');assert.equal(ab(other,/Draw a card/),-1);
 put(s,0,mountain);const hand=x.hand.length;E.activate(s,0,bear.id,i);while(s.stack.length)both(s);assert.equal(x.hand.length,hand+1,'a Mountain pays {U}');
 // A second creature card: its mana ability adds that color to the other countered creature.
 ag.tapped=false;E.activate(s,0,ag.id,ab(ag,/Exile target card/),dork.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,other.id);else both(s);}
 assert.equal(other.counters?.['+1/+1'],1);E.check(s);other.sick=false;assert(E.manaColors(other).includes('B'));
}

// Leyline of Mutation: pay {W}{U}{B}{R}{G} rather than a spell's mana cost.
{
 const leyline={name:'Leyline of Mutation',type_line:'Enchantment',mana_cost:'{2}{G}{G}',oracle_text:'If this card is in your opening hand, you may begin the game with it on the battlefield.\nYou may pay {W}{U}{B}{R}{G} rather than pay the mana cost for spells you cast.'};
 const s=table(),x=s.players[0];auto(leyline);
 put(s,0,leyline);for(const l of [plains,island,swamp,mountain,forest])put(s,0,l);
 const big=put(s,0,creature('Titan','{7}{G}{G}',9,9,'','Creature — Giant'),'hand');
 assert(E.canAlt(s,0,big,'freeCast'));assert.equal(E.costFor(s,0,big,null,{alt:'freeCast'}),'{W}{U}{B}{R}{G}');assert.equal(E.freeCastExtraCost(s,0,big),'{W}{U}{B}{R}{G}','the cast button names the WUBRG cost');
 E.cast(s,0,big.id,null,null,{alt:'freeCast'});while(s.stack.length)both(s);
 assert(x.field.some(c=>c.id===big.id),'the Titan is cast for WUBRG');assert(x.field.filter(E.isLand).every(c=>c.tapped));
 const t=table();put(t,0,{...leyline,name:'Other'});put(t,0,forest);const bear=put(t,0,creature('Bear','{1}{G}',2,2),'hand');
 assert.throws(()=>E.cast(t,0,bear.id,null,null,{alt:'freeCast'}),'one Forest cannot pay WUBRG');
}

// Coveted Falcon: turned face up, it gives away permanents one at a time and draws that many; attacking takes one back.
{
 const falcon={name:'Coveted Falcon',type_line:'Artifact Creature — Bird',mana_cost:'{1}{U}{U}',power:'1',toughness:'4',keywords:['Flying','Disguise'],oracle_text:"Flying\nWhenever this creature attacks, gain control of target permanent you own but don't control.\nDisguise {1}{U}\nWhen this creature is turned face up, target opponent gains control of any number of target permanents you control. Draw a card for each one they gained control of this way."};
 const s=table(),x=s.players[0],y=s.players[1];auto(falcon);
 const ls=[0,1,2,3,4].map(()=>put(s,0,island));const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const f=put(s,0,falcon,'hand');E.cast(s,0,f.id,null,null,{faceDown:true});both(s);
 const hand=x.hand.length;E.turnFaceUp(s,0,f.id);
 for(let k=0;k<6&&s.stack.length&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert(s.pending.ids.includes('decline'));
 E.lookDone(s,0,[rock.id]);E.check(s);assert(y.field.includes(rock),'the opponent controls the Rock');
 assert(s.pending&&!s.pending.ids.includes(rock.id));E.lookDone(s,0,['decline']);
 assert.equal(x.hand.length,hand+1,'one card for one permanent');
 // Attacking takes the Rock back.
 const me=x.field.find(c=>c.id===f.id);me.sick=false;
 while(s.phase!=='attack')both(s);E.attack(s,0,[me.id]);
 for(let k=0;k<10&&!x.field.includes(rock);k++){if(s.pending?.kind==='target')E.targetDone(s,0,rock.id);else both(s);}
 assert(x.field.includes(rock),'the Rock comes back');
}

console.log('deck-lab bot 22 ok');
