import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 1: Standard card text.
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


// Black Panther, Vanguard: a modal trigger on another nontoken Hero entering.
{
 const s=table(),x=s.players[0];
 const bp=put(s,0,creature('Black Panther, Vanguard','{2}{G}{W}',4,4,'Whenever another nontoken Hero you control enters, choose one —\n• Create a 1/1 white Soldier creature token.\n• Creatures you control get +1/+1 until end of turn.','Legendary Creature — Human Warrior Hero'));auto(bp);
 const hero=put(s,0,creature('Hero Kid','{0}',1,1,'','Creature — Human Hero'),'hand');
 E.cast(s,0,hero.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['0']);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='Soldier token').length,1,'the Soldier mode makes a token');
 const elf=put(s,0,creature('Elf Kid','{0}',1,1),'hand');E.cast(s,0,elf.id);both(s);assert.ok(!s.pending,'a non-Hero does not trigger');
}
// Cosmogrand Zenith: modal trigger on the second spell each turn.
{
 const s=table(),x=s.players[0];
 const cz=put(s,0,creature('Cosmogrand Zenith','{2}{W}',2,4,'Whenever you cast your second spell each turn, choose one —\n• Create two 1/1 white Human Soldier creature tokens.\n• Put a +1/+1 counter on each creature you control.','Creature — Human Soldier'));auto(cz);
 const a=put(s,0,creature('One','{0}',1,1),'hand'),b=put(s,0,creature('Two','{0}',1,1),'hand');
 E.cast(s,0,a.id);both(s);assert.ok(!s.pending);
 E.cast(s,0,b.id);assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['1']);while(s.stack.length)both(s);
 assert.equal(cz.counters?.['+1/+1'],1);assert.equal(a.counters?.['+1/+1'],1);
}
// Jadzia Dax: a counter at the first main phase, then {G} for each counter.
{
 const s=table(),x=s.players[0];
 const jd=put(s,0,creature('Jadzia Dax, Living Legacy','{1}{G}',1,1,'At the beginning of your first main phase, put a +1/+1 counter on Jadzia Dax, then add an amount of {G} equal to the number of counters on her.\nTransfer Symbiont — {2}{G}, Discard this card: Put two +1/+1 counters on target creature.','Legendary Creature — Trill Scientist'),'field',{counters:{'+1/+1':1}});auto(jd);
 const prof=E.support({...jd,oracle_text:jd.oracle_text.replace(/Jadzia Dax/g,'CARDNAME')});
 assert.ok(prof.at?.main1||prof.atT?.main1,'first main phase trigger');
 toUpkeep(s,0);for(let k=0;k<10&&s.phase!=='main1';k++)both(s);while(s.stack.length)both(s);
 assert.equal(jd.counters['+1/+1'],2);assert.deepEqual(pool(x),['G','G']);
}
// Specimen Freighter: "defending player mills four cards" on attack.
{
 const sf={name:'Specimen Freighter',type_line:'Artifact — Spacecraft',mana_cost:'{5}{U}',power:'8',toughness:'8',oracle_text:"When this Spacecraft enters, return up to two target non-Spacecraft creatures to their owners' hands.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 9+.)\n9+ | Flying\nWhenever this Spacecraft attacks, defending player mills four cards."};
 auto(sf);
 const s=table(),y=s.players[1];const ship=put(s,0,sf,'field',{counters:{charge:9}});E.check(s);
 const before=y.graveyard.length;fight(s,[ship.id]);
 assert.equal(y.graveyard.length,before+4,'defending player mills four');
}
// Oviya, Automech Artisan: attackers have trample; a Vehicle put from hand gets two counters.
{
 const s=table(),x=s.players[0];
 const ov=put(s,0,creature('Oviya, Automech Artisan','{3}{G}',1,3,"Each creature that's attacking one of your opponents has trample.\n{G}, {T}: You may put a creature or Vehicle card from your hand onto the battlefield. If you put an artifact onto the battlefield this way, put two +1/+1 counters on it.",'Legendary Creature — Human Artificer'));auto(ov);
 assert.ok(E.support(ov).lords.some(l=>l.type==='Attacking'&&l.kw.includes('trample')));
 put(s,0,forest);
 const car=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 1'},'hand');
 E.activate(s,0,ov.id,ab(ov,/Vehicle card/));settle(s);
 assert.ok(x.field.includes(car),'the Vehicle is put onto the battlefield');assert.equal(car.counters?.['+1/+1'],2);
}
// Possession Engine: control lasts while you control the Vehicle, and the creature can't attack or block.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const pe=put(s,0,{name:'Possession Engine',type_line:'Artifact — Vehicle',mana_cost:'{0}',power:'5',toughness:'5',oracle_text:"When this Vehicle enters, gain control of target creature an opponent controls for as long as you control this Vehicle. That creature can't attack or block for as long as you control this Vehicle.\nCrew 3"},'hand');auto(pe);
 E.cast(s,0,pe.id);both(s);settle(s);
 assert.ok(x.field.includes(bear),'you control the Bear');bear.sick=false;assert.ok(!E.canAttack(bear,null,s),'it can not attack');assert.ok(!E.canBlock(bear,null));
 const i=x.field.indexOf(pe);x.field.splice(i,1);x.graveyard.push(pe);E.check(s);
 assert.ok(y.field.includes(bear),'the Bear returns when the Engine leaves');assert.ok(E.canBlock(bear,null));
}
// Spider-Man, To the Rescue: "you may tap him. When you do, another target nonattacking creature you control gains indestructible."
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const sm=put(s,0,creature('Spider-Man, To the Rescue','{0}',3,3,'Flash\nReach, vigilance\nNo One Dies! — When Spider-Man enters, you may tap him. When you do, another target nonattacking creature you control gains indestructible until end of turn.','Legendary Creature — Spider Human Hero'),'hand');auto(sm);
 E.cast(s,0,sm.id);both(s);assert(s.stack.at(-1)?.ability,'entry offer waits on its trigger');both(s);
 assert.equal(s.pending?.mode,'payOffer');E.lookDone(s,0,['pay']);settle(s);
 assert.ok(sm.tapped,'Spider-Man taps');assert.ok(E.has(bear,'indestructible'),'the Bear is indestructible');
}
// Origin of Spider-Man II: "It becomes a legendary Spider Hero in addition to its other types."
{
 const s=table(),x=s.players[0];
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const sp=put(s,0,{name:'Spider Origin',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature you control. It becomes a legendary Spider Hero in addition to its other types.'},'hand');auto(sp);
 E.cast(s,0,sp.id,bear.id);both(s);
 assert.equal(bear.counters['+1/+1'],1);assert.ok(bear.madeLegendary&&bear.permSubtypes.includes('Spider'));
 const twin=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));twin.madeLegendary=true;E.check(s);
 assert.equal(s.pending?.mode,'legendKeep','two legendary Bears face the legend rule');
 const origin={name:'Origin of Spider-Man',type_line:'Enchantment — Saga',mana_cost:'{1}{W}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI — Create a 2/1 green Spider creature token with reach.\nII — Put a +1/+1 counter on target creature you control. It becomes a legendary Spider Hero in addition to its other types.\nIII — Target creature you control gains double strike until end of turn.'};auto(origin);
}
// Pain for All: the enchanted creature strikes on entry and echoes damage it is dealt.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const ogre=put(s,0,creature('Ogre','{2}{R}',4,4,'','Creature — Ogre'));
 const pain=put(s,0,aura('Pain for All','When this Aura enters, enchanted creature deals damage equal to its power to any other target.\nWhenever enchanted creature is dealt damage, it deals that much damage to each opponent.','{0}'),'hand');
 pain.oracle_text=pain.oracle_text.replace('Enchant creature','Enchant creature you control');auto(pain);
 E.cast(s,0,pain.id,ogre.id);both(s);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,'player1');while(s.stack.length)both(s);
 assert.equal(y.life,16,'the Ogre deals 4 to the opponent');
 const shock=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,shock.id,ogre.id);both(s);while(s.stack.length)both(s);
 assert.equal(y.life,14,'the 2 damage the Ogre is dealt echoes to the opponent');
}
// Elenda, Saint of Dusk: hexproof from instants; bigger above the starting life total.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const el=put(s,1,creature('Elenda, Saint of Dusk','{2}{W}{B}',4,4,'Lifelink, hexproof from instants\nAs long as your life total is greater than your starting life total, Elenda gets +1/+1 and has menace. Elenda gets an additional +5/+5 as long as your life total is at least 10 greater than your starting life total.','Legendary Creature — Vampire Knight'));auto(el);
 const shock=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 const sear=put(s,0,{name:'Sear',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Sear deals 2 damage to any target.'},'hand');
 assert.ok(!E.targets(s,0,shock).includes(el.id),'an instant can not target Elenda');assert.ok(E.targets(s,0,sear).includes(el.id),'a sorcery can');
 assert.equal(E.pw(el),4);y.life=21;E.check(s);assert.equal(E.pw(el),5);assert.ok(E.has(el,'menace'));y.life=30;E.check(s);assert.equal(E.pw(el),10);
}
// Flash Thompson, Spider-Fan: "choose one or both" with two targeted modes.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const foe=put(s,1,creature('Foe','{1}',2,2,'','Creature — Bear'));const mine=put(s,0,creature('Mine','{1}',2,2,'','Creature — Bear'),'field',{tapped:true});
 const ft=put(s,0,creature('Flash Thompson, Spider-Fan','{0}',2,2,'Flash\nWhen Flash Thompson enters, choose one or both —\n• Heckle — Tap target creature.\n• Hero Worship — Untap target creature.','Legendary Creature — Human Citizen'),'hand');auto(ft);
 E.cast(s,0,ft.id);both(s);
 assert.equal(s.pending?.mode,'effectChoice');const both2=s.pending.choices.findIndex(c=>/\+/.test(c.label));assert.ok(both2>=0,'a both-modes choice');
 E.lookDone(s,0,[s.pending.choices[both2].id]);
 for(let k=0;k<6&&s.pending?.kind==='target';k++)E.targetDone(s,0,k===0?foe.id:mine.id);
 while(s.stack.length)both(s);
 assert.ok(foe.tapped,'Heckle taps the foe');assert.ok(!mine.tapped,'Hero Worship untaps mine');
}
// Galuf's Final Act: when the creature dies this turn, its last power in counters on up to one target creature.
{
 const s=table(),x=s.players[0];
 const ogre=put(s,0,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre')),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const act=put(s,0,{name:"Galuf's Final Act",type_line:'Instant',mana_cost:'{0}',oracle_text:'Until end of turn, target creature gets +1/+0 and gains "When this creature dies, put a number of +1/+1 counters equal to its power on up to one target creature."'},'hand');auto(act);
 E.cast(s,0,act.id,ogre.id);both(s);assert.equal(E.pw(ogre),4);
 const bolt=put(s,0,{name:'Bolt',type_line:'Instant',mana_cost:'{0}',oracle_text:'Bolt deals 3 damage to any target.'},'hand');
 E.cast(s,0,bolt.id,ogre.id);both(s);
 for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,bear.id);else both(s);}
 assert.ok(x.graveyard.some(c=>c.name==='Ogre'));assert.equal(bear.counters?.['+1/+1'],4,'four counters from the 4-power Ogre');
}
// Azog, Moria's Ruin: the destroyed creature's controller amasses Goblins equal to its power; draw if it was yours.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const giant=put(s,1,creature('Giant','{4}',5,5,'','Creature — Giant'));
 const az=put(s,0,creature("Azog, Moria's Ruin",'{0}',3,3,"When Azog enters, destroy up to one other target creature. Its controller amasses Goblins X, where X is that creature's power. If you controlled that creature, draw a card.",'Legendary Creature — Goblin Soldier'),'hand');auto(az);
 const hand=x.hand.length;E.cast(s,0,az.id);both(s);
 for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,giant.id);else both(s);}
 assert.ok(y.graveyard.some(c=>c.name==='Giant'));const army=y.field.find(c=>/Army/.test(c.type_line));
 assert.ok(army,'the opponent gets an Army');assert.equal(army.counters['+1/+1'],5);assert.equal(x.hand.length,hand-1,'no draw for an opposing creature');
 const t=table(),me=t.players[0];const pal=put(t,0,creature('Pal','{1}',2,2,'','Creature — Bear'));
 const az2=put(t,0,{...az,id:undefined},'hand');const h2=me.hand.length;E.cast(t,0,az2.id);both(t);
 for(let k=0;k<6&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,pal.id);else both(t);}
 assert.equal(me.field.find(c=>/Army/.test(c.type_line))?.counters['+1/+1'],2);assert.equal(me.hand.length,h2,'cast Azog, then draw a card');
}
// Borrowed trigger heads for modal triggers: Elder Gargaroth (attacks or blocks), Dread Presence (a Swamp enters).
{
 const s=table(),x=s.players[0],y=s.players[1];
 const eg=put(s,0,creature('Elder Gargaroth','{3}{G}{G}',6,6,'Reach, vigilance, trample\nWhenever this creature attacks or blocks, choose one —\n• Create a 3/3 green Beast creature token.\n• You gain 3 life.\n• Draw a card.','Creature — Beast'));auto(eg);
 while(s.phase!=='attack')both(s);E.attack(s,0,[eg.id]);
 for(let k=0;k<10&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice','the attack trigger offers its modes');E.lookDone(s,0,['1']);while(s.stack.length)both(s);
 assert.equal(x.life,23);
 const t=table(),me=t.players[0];
 const dp=put(t,0,creature('Dread Presence','{3}{B}',3,3,'Whenever a Swamp you control enters, choose one —\n• You draw a card and you lose 1 life.\n• This creature deals 2 damage to any target and you gain 2 life.','Creature — Nightmare'));auto(dp);
 const sw=put(t,0,land('Swamp','Swamp'),'hand');const hand=me.hand.length;E.land(t,0,sw.id);
 for(let k=0;k<6&&!t.pending&&t.stack.length;k++)both(t);
 assert.equal(t.pending?.mode,'effectChoice');E.lookDone(t,0,['0']);while(t.stack.length)both(t);
 assert.equal(me.hand.length,hand,'played the Swamp, drew a card');assert.equal(me.life,19);
}
console.log('deck-lab bot 1 ok');
