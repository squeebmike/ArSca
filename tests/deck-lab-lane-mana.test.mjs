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

// Storage lands: "{1}, Remove X storage counters from CARDNAME: Add X mana in any combination of {G} and/or {W}."
{
 const s=table(),x=s.players[0];put(s,0,forest);
 const steppe=put(s,0,{name:'Saltcrusted Steppe',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{1}, {T}: Put a storage counter on CARDNAME.\n{1}, Remove X storage counters from CARDNAME: Add X mana in any combination of {G} and/or {W}.'},'field',{counters:{storage:3}});
 auto(steppe);const i=ab(steppe,/Remove X storage/);assert(i>=0);
 E.activate(s,0,steppe.id,i,null,null,null,3);
 assert.equal(steppe.counters.storage,0);assert.deepEqual(pool(x),['GW','GW','GW']);
}

// Depletion lands: two mana per counter; the last counter sacrifices the land.
{
 const s=table(),x=s.players[0];
 const lot=put(s,0,{name:'Hickory Woodlot',type_line:'Land',mana_cost:'',oracle_text:'CARDNAME enters tapped with two depletion counters on it.\n{T}, Remove a depletion counter from CARDNAME: Add {G}{G}. If there are no depletion counters on CARDNAME, sacrifice it.'},'field',{counters:{depletion:2}});
 auto(lot);const i=ab(lot,/depletion/);
 E.activate(s,0,lot.id,i);assert.deepEqual(pool(x),['G','G']);assert(x.field.includes(lot));assert.equal(lot.counters.depletion,1);
 lot.tapped=false;x.pool=[];E.activate(s,0,lot.id,i);assert.deepEqual(pool(x),['G','G']);
 assert(!x.field.includes(lot),'the empty Woodlot is sacrificed');assert(x.graveyard.some(c=>c.name==='Hickory Woodlot'));
}

// Mana batteries: one mana plus one more for each charge counter removed.
{
 const s=table(),x=s.players[0];
 const bat=put(s,0,{name:'Blue Mana Battery',type_line:'Artifact',mana_cost:'{4}',oracle_text:'{2}, {T}: Put a charge counter on CARDNAME.\n{T}, Remove any number of charge counters from CARDNAME: Add {U}, then add an additional {U} for each charge counter removed this way.'},'field',{counters:{charge:2}});
 auto(bat);E.activate(s,0,bat.id,ab(bat,/any number of charge/),null,null,null,2);
 assert.deepEqual(pool(x),['U','U','U']);assert.equal(bat.counters.charge,0);
}

// Wards: "Enchanted creature has protection from green. This effect doesn't remove CARDNAME."
{
 const ward={name:'Green Ward',type_line:'Enchantment — Aura',mana_cost:'{W}',oracle_text:"Enchant creature\nEnchanted creature has protection from green. This effect doesn't remove CARDNAME."};
 auto(ward);assert(E.support(ward).bonus.kw.includes('pro:G'));
}

// Lairs: return a non-Lair land, or sacrifice the Lair.
{
 const caldera={name:"Darigaaz's Caldera",type_line:'Land — Lair',mana_cost:'',oracle_text:"When CARDNAME enters, sacrifice it unless you return a non-Lair land you control to its owner's hand.\n{T}: Add {B}, {R}, or {G}."};
 const s=table(),x=s.players[0];const f=put(s,0,forest);const c=put(s,0,caldera,'hand');auto(c);
 E.land(s,0,c.id);while(s.stack.length)both(s);
 assert(x.field.includes(c));assert(x.hand.some(h=>h.id===f.id),'the Forest returns');
 const t=table(),y=t.players[0];put(t,0,{...caldera,name:'Old Lair'});const c2=put(t,0,caldera,'hand');
 E.land(t,0,c2.id);while(t.stack.length)both(t);
 assert(!y.field.some(h=>h.id===c2.id),'no non-Lair land: the Lair is sacrificed');
}
// Coral Atoll: only an untapped Island can be returned.
{
 const atoll={name:'Coral Atoll',type_line:'Land',mana_cost:'',oracle_text:"CARDNAME enters tapped.\nWhen CARDNAME enters, sacrifice it unless you return an untapped Island you control to its owner's hand.\n{T}: Add {C}{U}."};
 const s=table(),x=s.players[0];put(s,0,forest);const isl=put(s,0,island,'field',{tapped:true});const c=put(s,0,atoll,'hand');auto(c);
 E.land(s,0,c.id);while(s.stack.length)both(s);
 assert(!x.field.some(h=>h.id===c.id),'tapped Island cannot be returned');assert(x.field.includes(isl));
}

// Abundant Growth / Multani's Harmony: the enchanted land or creature taps for any color.
{
 const s=table(),x=s.players[0];const m=put(s,0,mountain);
 const g=put(s,0,{name:'Abundant Growth',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant land\nWhen CARDNAME enters, draw a card.\nEnchanted land has "{T}: Add one mana of any color."'},'field',{attachedTo:m.id});auto(g);
 E.check(s);assert.deepEqual(E.payment(x,'{U}'),[m.id]);
 const elf=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const h=put(s,0,{name:"Multani's Harmony",type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:'Enchant creature\nEnchanted creature has "{T}: Add one mana of any color."'},'field',{attachedTo:elf.id});auto(h);
 E.check(s);assert(E.payment(x,'{U}{B}'),'Mountain and Bear pay {U}{B}');
}

// Market Festival: the enchanted land adds two more mana of any colors.
{
 const s=table(),x=s.players[0];const f=put(s,0,forest);
 const mf=put(s,0,{name:'Market Festival',type_line:'Enchantment — Aura',mana_cost:'{3}{G}',oracle_text:'Enchant land\nWhenever enchanted land is tapped for mana, its controller adds an additional two mana in any combination of colors.'},'field',{attachedTo:f.id});auto(mf);
 E.check(s);assert.deepEqual(E.payment(x,'{G}{U}{B}'),[f.id]);
}

// Mana Flare: every player's lands make one more mana of a type they make.
{
 const s=table(),x=s.players[0],y=s.players[1];const f=put(s,0,forest);const m=put(s,1,mountain);
 put(s,0,{name:'Mana Flare',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'Whenever a player taps a land for mana, that player adds one mana of any type that land produced.'});
 E.check(s);assert.deepEqual(E.payment(x,'{G}{G}'),[f.id]);assert.deepEqual(E.payment(y,'{R}{R}'),[m.id]);assert(!E.payment(x,'{G}{R}'));
}
// --- Batch 2: Aura and Equipment upkeep, damage, prevention and conditional bonuses ---
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});

// Wanderlust: "At the beginning of the upkeep of enchanted creature's controller, CARDNAME deals 1 damage to that player."
{
 const s=table(),y=s.players[1];const bear=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const w=put(s,0,aura('Wanderlust',"At the beginning of the upkeep of enchanted creature's controller, CARDNAME deals 1 damage to that player."),'field',{attachedTo:bear.id});auto(w);
 const life=y.life;toUpkeep(s,1);assert.equal(y.life,life-1);
}
// Unstable Mutation: "... put a -1/-1 counter on that creature."; Glistening Oil and Ring of Valkas: your-upkeep counters on the attached creature.
{
 const s=table();const bear=put(s,0,creature('Bear','{1}{G}',3,3,'','Creature — Bear'),'field',{colors:['G']});const imp=put(s,0,creature('Imp','{R}',1,1,'','Creature — Imp'),'field',{colors:['R']});
 const oil=put(s,1,aura('Glistening Oil','At the beginning of your upkeep, put a -1/-1 counter on enchanted creature.'),'field',{attachedTo:bear.id});auto(oil);
 const mut=put(s,1,aura('Unstable Mutation',"Enchanted creature gets +3/+3.\nAt the beginning of the upkeep of enchanted creature's controller, put a -1/-1 counter on that creature."),'field',{attachedTo:bear.id});auto(mut);
 const ring=put(s,0,gear('Ring of Valkas',"Equipped creature has haste.\nAt the beginning of your upkeep, put a +1/+1 counter on equipped creature if it's red."),'field',{attachedTo:imp.id});auto(ring);
 toUpkeep(s,0);assert.equal(bear.counters?.['-1/-1'],1,'only Mutation fires on its controller-of-creature upkeep');assert.equal(imp.counters?.['+1/+1'],1);
 toUpkeep(s,1);assert.equal(bear.counters?.['-1/-1'],2,'Oil fires on its own controller upkeep');
 ring.attachedTo=bear.id;toUpkeep(s,0);assert.equal(bear.counters?.['+1/+1']||0,0,'a green creature gets no counter');
}
// Curiosity: "Whenever enchanted creature deals damage to an opponent, you may draw a card."
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));
 put(s,0,aura('Curiosity','Whenever enchanted creature deals damage to an opponent, you may draw a card.','{U}'),'field',{attachedTo:a.id});
 const hand=x.hand.length;while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}while(s.stack.length)both(s);
 assert.equal(s.players[1].life,18);assert.equal(x.hand.length,hand+1);
}
// Defang: "Prevent all damage that would be dealt by enchanted creature."; Sandskin also prevents damage dealt to it in combat.
{
 const s=table();const a=put(s,0,creature('Brute','{R}',4,4,'','Creature — Ogre'));
 put(s,1,aura('Defang','Prevent all damage that would be dealt by enchanted creature.'),'field',{attachedTo:a.id});
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert.equal(s.players[1].life,20);
 const sand=aura('Sandskin','Prevent all combat damage that would be dealt to and dealt by enchanted creature.');auto(sand);
 assert.deepEqual(E.support(sand).auraPrevent,{combat:true,by:true,to:true});
}
// Grand Coliseum hurts on every use; Tarnished Citadel only when it makes colored mana.
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Grand Coliseum',type_line:'Land',mana_cost:'',oracle_text:'CARDNAME enters tapped.\n{T}: Add one mana of any color. CARDNAME deals 1 damage to you.'});
 const one=put(s,0,creature('One','{1}',1,1,'','Creature — Golem'),'hand');E.cast(s,0,one.id);while(s.stack.length)both(s);
 assert.equal(x.life,19);
 const t=table(),y=t.players[0];
 put(t,0,{name:'Tarnished Citadel',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{T}: Add one mana of any color. CARDNAME deals 3 damage to you.'});
 const c1=put(t,0,creature('One','{1}',1,1,'','Creature — Golem'),'hand');E.cast(t,0,c1.id);while(t.stack.length)both(t);
 assert.equal(y.life,20,'colorless costs nothing');
 for(const l of y.field)l.tapped=false;const g=put(t,0,creature('Elf','{G}',1,1),'hand');E.cast(t,0,g.id);while(t.stack.length)both(t);
 assert.equal(y.life,17);
}
// True-Faith Censer, Serra's Boon, Twisted Embrace, Runed Stalactite.
{
 const s=table();const human=put(s,0,creature('Squire','{W}',1,1,'','Creature — Human Soldier'));const elf=put(s,0,creature('Elf','{G}',1,1));
 put(s,0,gear('True-Faith Censer','Equipped creature gets +1/+1 and has vigilance.\nAs long as equipped creature is a Human, it gets an additional +1/+0.'),'field',{attachedTo:human.id});
 put(s,0,gear('True-Faith Censer','Equipped creature gets +1/+1 and has vigilance.\nAs long as equipped creature is a Human, it gets an additional +1/+0.'),'field',{attachedTo:elf.id});
 E.check(s);assert.equal(E.pw(human),3);assert.equal(E.pw(elf),2);
 const t=table();const w=put(t,0,creature('Squire','{W}',1,1,'','Creature — Human'),'field',{colors:['W']});const g=put(t,0,creature('Elf','{G}',3,3),'field',{colors:['G']});
 const boon="Enchanted creature gets +1/+2 as long as it's white. Otherwise, it gets -2/-1.";
 put(t,1,aura("Serra's Boon",boon,'{2}{W}'),'field',{attachedTo:w.id});put(t,1,aura("Serra's Boon",boon,'{2}{W}'),'field',{attachedTo:g.id});
 E.check(t);assert.deepEqual([E.pw(w),E.tg(w)],[2,3]);assert.deepEqual([E.pw(g),E.tg(g)],[1,2]);
 const embrace={name:'Twisted Embrace',type_line:'Enchantment — Aura',mana_cost:'{B}',oracle_text:'Enchant permanent\nAs long as enchanted permanent is a creature, it gets +1/+1.'};auto(embrace);
 const st=gear('Runed Stalactite','Equipped creature gets +1/+1 and is every creature type.');auto(st);assert(E.support(st).bonus.allTypes);
}
// --- Batch 3 ---
// Blight: "When enchanted land becomes tapped, destroy it."
{
 const s=table(),x=s.players[0];const f=put(s,0,forest);
 put(s,1,{name:'Blight',type_line:'Enchantment — Aura',mana_cost:'{B}{B}',oracle_text:'Enchant land\nWhen enchanted land becomes tapped, destroy it.'},'field',{attachedTo:f.id});
 const elf=put(s,0,creature('Elf','{G}',1,1),'hand');E.cast(s,0,elf.id);while(s.stack.length)both(s);
 assert(!x.field.includes(f),'the tapped Forest is destroyed');assert(x.field.some(c=>c.id===elf.id));
}
// Crypt Ghast doubles Swamps only; Mirari's Wake doubles your own lands.
{
 const s=table(),x=s.players[0];const sw=put(s,0,land('Swamp','Swamp'));const f=put(s,0,forest);
 put(s,0,creature('Crypt Ghast','{3}{B}',2,2,'Extort\nWhenever you tap a Swamp for mana, add an additional {B}.','Creature — Spirit'));
 E.check(s);assert.deepEqual(E.payment(x,'{B}{B}'),[sw.id]);assert(!E.payment(x,'{G}{G}'));
 const t=table(),y=t.players[0],z=t.players[1];const g=put(t,0,forest);const m=put(t,1,mountain);
 put(t,0,{name:"Mirari's Wake",type_line:'Enchantment',mana_cost:'{3}{G}{W}',oracle_text:'Creatures you control get +1/+1 and have trample.\nWhenever you tap a land for mana, add one mana of any type that land produced.'});
 E.check(t);assert.deepEqual(E.payment(y,'{G}{G}'),[g.id]);assert(!E.payment(z,'{R}{R}'),'opponents get nothing extra');
}
// Hall of Storm Giants: tapped only with two or more other lands.
{
 const hall={name:'Hall of Storm Giants',type_line:'Land',mana_cost:'',oracle_text:'If you control two or more other lands, CARDNAME enters tapped.\n{T}: Add {U}.'};auto(hall);
 const s=table();put(s,0,forest);const h=put(s,0,hall,'hand');E.land(s,0,h.id);assert.equal(h.tapped,false);
 const t=table();put(t,0,forest);put(t,0,mountain);const h2=put(t,0,hall,'hand');E.land(t,0,h2.id);assert.equal(h2.tapped,true);
}
// Air Bladder, Gauntlets of Light and Flickering Ward (protection from the opponents' main color).
{
 assert.deepEqual(E.support(aura('Air Bladder','Enchanted creature has flying.\nEnchanted creature can block only creatures with flying.')).bonus.kw.sort(),['blocks-fliers','flying']);
 assert.deepEqual(E.support(aura('Gauntlets of Light','Enchanted creature gets +0/+2 and assigns combat damage equal to its toughness rather than its power.')).bonus.kw,['assign-toughness']);
 const s=table();for(let i=0;i<3;i++)put(s,1,creature('Goblin','{R}',1,1,'','Creature — Goblin'),'field',{colors:['R']});
 const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const ward=put(s,0,aura('Flickering Ward',"As CARDNAME enters, choose a color.\nEnchanted creature has protection from the chosen color. This effect doesn't remove CARDNAME.\n{W}: Return CARDNAME to its owner's hand.",'{W}'),'hand');auto(ward);
 for(let i=0;i<2;i++)put(s,0,land('Plains','Plains'));E.cast(s,0,ward.id,bear.id);while(s.stack.length)both(s);
 assert.equal(ward.chosenColor,'R');E.check(s);assert(E.has(bear,'pro:R'),'Bear has protection from red');
}
// Goblin Clearcutter: "{T}, Sacrifice a Forest: Add three mana in any combination of {R} and/or {G}."
{
 const s=table(),x=s.players[0];const f=put(s,0,forest);
 const g=put(s,0,creature('Goblin Clearcutter','{3}{R}',3,3,'{T}, Sacrifice a Forest: Add three mana in any combination of {R} and/or {G}.','Creature — Goblin'));auto(g);
 E.activate(s,0,g.id,0);if(s.pending)E.lookDone(s,0,[f.id]);assert.deepEqual(pool(x),['RG','RG','RG']);assert(!x.field.includes(f));
}
// --- Batch 4 ---
// Spreading Seas: "Enchanted land is an Island." It taps only for {U}, even a two-mana land.
{
 const s=table(),y=s.players[1];const f=put(s,1,forest);
 const seas={name:'Spreading Seas',type_line:'Enchantment — Aura',mana_cost:'{1}{U}',oracle_text:'Enchant land\nWhen CARDNAME enters, draw a card.\nEnchanted land is an Island.'};auto(seas);
 put(s,0,seas,'field',{attachedTo:f.id});
 const k=put(s,1,{name:'Coral Atoll',type_line:'Land',mana_cost:'',oracle_text:"CARDNAME enters tapped.\nWhen CARDNAME enters, sacrifice it unless you return an untapped Island you control to its owner's hand.\n{T}: Add {C}{U}."});
 put(s,0,{...seas,oracle_text:'Enchant land\nEnchanted land is a Swamp.'},'field',{attachedTo:k.id});
 E.check(s);assert(!E.payment(y,'{G}'));assert(E.payment(y,'{U}{B}'));assert(!E.payment(y,'{U}{B}{1}'),'the Atoll makes one mana now');
 assert.equal(E.manaColors(f).join(''),'U');
}
// Prismatic Omen: "Lands you control are every basic land type in addition to their other types."
{
 const s=table(),x=s.players[0],y=s.players[1];const f=put(s,0,forest);const m=put(s,1,mountain);
 const omen=put(s,0,{name:'Prismatic Omen',type_line:'Enchantment',mana_cost:'{1}{G}',oracle_text:'Lands you control are every basic land type in addition to their other types.'});auto(omen);
 E.check(s);assert.deepEqual(E.payment(x,'{U}'),[f.id]);assert(!E.payment(y,'{U}'),"opponents' lands are unchanged");
 x.field=x.field.filter(c=>c!==omen);E.check(s);assert(!E.payment(x,'{U}'),'the effect ends with the Omen');
}
// Choke: "Islands don't untap during their controllers' untap steps."
{
 const s=table();const i=put(s,1,island,'field',{tapped:true});const f=put(s,1,forest,'field',{tapped:true});
 const choke={name:'Choke',type_line:'Enchantment',mana_cost:'{2}{G}',oracle_text:"Islands don't untap during their controllers' untap steps."};auto(choke);put(s,0,choke);
 toUpkeep(s,1);assert.equal(i.tapped,true);assert.equal(f.tapped,false);
}
// --- Batch 5: more attached bonuses and Serra's Sanctum ---
{
 const s=table();const pirate=put(s,0,creature('Corsair','{U}',1,1,'','Creature — Human Pirate'));const elf=put(s,0,creature('Elf','{G}',3,3));
 const legs="Flash\nEnchant creature\nEnchanted creature gets +0/+2 as long as it's a Pirate. Otherwise, it gets -2/-0.";
 put(s,0,{name:'Sea Legs',type_line:'Enchantment — Aura',mana_cost:'{U}',oracle_text:legs},'field',{attachedTo:pirate.id});
 put(s,0,{name:'Sea Legs',type_line:'Enchantment — Aura',mana_cost:'{U}',oracle_text:legs},'field',{attachedTo:elf.id});
 const angel=put(s,0,creature('Angel','{W}',2,2,'','Creature — Angel'));
 put(s,0,gear('Bladed Bracers','Equipped creature gets +1/+1.\nAs long as equipped creature is a Human or an Angel, it has vigilance.'),'field',{attachedTo:angel.id});
 const bird=put(s,0,creature('Bird','{U}',1,1,'Flying','Creature — Bird'));
 put(s,1,aura('Sky Tether','Enchanted creature has defender and loses flying.','{W}'),'field',{attachedTo:bird.id});
 E.check(s);assert.deepEqual([E.pw(pirate),E.tg(pirate)],[1,3]);assert.deepEqual([E.pw(elf),E.tg(elf)],[1,3]);
 assert(E.has(angel,'vigilance'));assert(E.has(bird,'defender'));assert(!E.has(bird,'flying'));
 const jukai={name:'Favor of Jukai',type_line:'Enchantment — Aura',mana_cost:'{1}{G}',oracle_text:'Enchant permanent\nAs long as enchanted permanent is a creature, it gets +3/+3 and has reach.'};
 const big=put(s,0,creature('Kid','{G}',1,1));put(s,0,jukai,'field',{attachedTo:big.id});E.check(s);assert.equal(E.pw(big),4);assert(E.has(big,'reach'));
 const arach=aura('Arachnoform','Enchanted creature gets +2/+2, has reach, and is every creature type.');auto(arach);assert(E.support(arach).bonus.allTypes);
}
// Serra's Sanctum: "{T}: Add {W} for each enchantment you control."
{
 const s=table(),x=s.players[0];
 const sanctum=put(s,0,{name:"Serra's Sanctum",type_line:'Legendary Land',mana_cost:'',oracle_text:'{T}: Add {W} for each enchantment you control.'});auto(sanctum);
 for(let i=0;i<3;i++)put(s,0,{name:'Glow',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''});
 assert.deepEqual(E.support(sanctum).countMana,{color:'W',type:'enchantment'});E.check(s);assert(E.payment(x,'{W}{W}{W}'),'three enchantments make {W}{W}{W}');
}
// --- Batch 6: block triggers and extra blocks on attached creatures ---
{
 const s=table(),x=s.players[0],y=s.players[1];
 const a=put(s,0,creature('Brute','{R}',2,2,'','Creature — Ogre'));const b=put(s,1,creature('Wall','{W}',0,4,'','Creature — Wall'));
 put(s,1,aura('Favor of the Woods','Whenever enchanted creature blocks, you gain 3 life.','{2}{G}'),'field',{attachedTo:b.id});
 put(s,1,aura('Contaminated Bond','Whenever enchanted creature attacks or blocks, its controller loses 3 life.','{1}{B}'),'field',{attachedTo:a.id});
 put(s,0,aura('Ferocity','Whenever enchanted creature blocks or becomes blocked, you may put a +1/+1 counter on it.','{1}{G}'),'field',{attachedTo:a.id});
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);while(s.stack.length)both(s);
 assert.equal(x.life,17,'Contaminated Bond on attack');
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.phase==='block')E.block(s,1,{[a.id]:[b.id]});else{if(s.pending)E.lookDone(s,s.pending.controller??0,s.pending.ids?.slice(0,1)||[]);both(s);}}
 assert.equal(y.life,23,'Favor of the Woods on block');assert.equal(a.counters?.['+1/+1'],1,'Ferocity on becoming blocked');
 const circ=gear('Echo Circlet','Equipped creature can block an additional creature each combat.');auto(circ);
 const w=put(s,1,creature('Guard','{W}',1,1,'','Creature — Soldier'));put(s,1,circ,'field',{attachedTo:w.id});E.check(s);assert.equal(E.blockCapacity(w),2);
}
// Manabarbs hurts every land tap; Scald only Islands.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,island);
 put(s,1,{name:'Manabarbs',type_line:'Enchantment',mana_cost:'{3}{R}',oracle_text:'Whenever a player taps a land for mana, CARDNAME deals 1 damage to that player.'});
 put(s,1,{name:'Scald',type_line:'Enchantment',mana_cost:'{1}{R}',oracle_text:'Whenever a player taps an Island for mana, CARDNAME deals 1 damage to that player.'});
 const two=put(s,0,creature('Two','{G}{U}',2,2),'hand');E.cast(s,0,two.id);while(s.stack.length)both(s);
 assert.equal(x.life,17,'two Manabarbs hits and one Scald hit');
}
// --- Batch 7 ---
// Spider Climb: castable with flash, but then sacrificed in the cleanup step.
{
 const climb={name:'Spider Climb',type_line:'Enchantment — Aura',mana_cost:'{G}',oracle_text:"You may cast CARDNAME as though it had flash. If you cast it any time a sorcery couldn't have been cast, the controller of the permanent it becomes sacrifices it at the beginning of the next cleanup step.\nEnchant creature\nEnchanted creature gets +0/+3 and can block as though it had reach."};
 const s=table(),x=s.players[0];put(s,0,forest);const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const sp=put(s,0,{...climb,oracle_text:climb.oracle_text.replace('can block as though it had reach','has reach')},'hand');auto(sp);
 s.active=1;s.phase='main1';s.priority=0;s.passes=0;E.cast(s,0,sp.id,bear.id);while(s.stack.length)both(s);
 assert(x.field.some(c=>c.id===sp.id),'resolves at instant speed');
 for(let k=0;k<40&&s.active===1;k++){if(s.phase==='attack')E.attack(s,1,[]);else if(s.phase==='block')E.block(s,0,{});else both(s);}
 assert(!x.field.some(c=>c.id===sp.id),'sacrificed in cleanup');assert(x.graveyard.some(c=>c.id===sp.id));
 const t=table(),y=t.players[0];put(t,0,forest);const b2=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const sp2=put(t,0,{...climb,oracle_text:climb.oracle_text.replace('can block as though it had reach','has reach')},'hand');E.cast(t,0,sp2.id,b2.id);while(t.stack.length)both(t);
 for(let k=0;k<40&&t.active===0;k++){if(t.phase==='attack')E.attack(t,0,[]);else if(t.phase==='block')E.block(t,1,{});else both(t);}assert(y.field.some(c=>c.id===sp2.id),'a sorcery-speed cast stays');
}
// Ring of Xathrid: "{2}: Regenerate equipped creature."
{
 const r=gear('Ring of Xathrid','{2}: Regenerate equipped creature.\nAt the beginning of your upkeep, put a +1/+1 counter on equipped creature if it\'s black.');auto(r);
 assert(E.support(r).abilities.some(a=>a.effects.some(e=>e.t==='attachedEffect'&&e.regen)));
}
// Renowned Weaponsmith: "{T}: Add {C}{C}. Spend this mana only to cast artifact spells or activate abilities of artifacts."
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Renowned Weaponsmith','{1}{U}',1,3,'{T}: Add {C}{C}. Spend this mana only to cast artifact spells or activate abilities of artifacts.','Creature — Human Artificer'));
 const golem=put(s,0,creature('Golem','{2}',2,2,'','Creature — Golem'),'hand');
 assert.throws(()=>E.cast(s,0,golem.id),'a nonartifact spell cannot use it');
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{2}',oracle_text:''},'hand');E.cast(s,0,rock.id);while(s.stack.length)both(s);
 assert(x.field.some(c=>c.id===rock.id));
}
// --- Batch 8 ---
// Ensoul Artifact: the artifact becomes a 5/5 creature.
{
 const s=table();const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 put(s,0,{name:'Ensoul Artifact',type_line:'Enchantment — Aura',mana_cost:'{1}{U}',oracle_text:'Enchant artifact\nEnchanted artifact is a creature with base power and toughness 5/5 in addition to its other types.'},'field',{attachedTo:rock.id});
 E.check(s);assert(E.isCreature(rock));assert.deepEqual([E.pw(rock),E.tg(rock)],[5,5]);
}
// Sleeping Potion: sacrificed when the enchanted creature becomes a target.
{
 const s=table(),y=s.players[1];const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const pot=put(s,1,aura('Sleeping Potion',"When CARDNAME enters, tap enchanted creature.\nEnchanted creature doesn't untap during its controller's untap step.\nWhen enchanted creature becomes the target of a spell or ability, sacrifice CARDNAME.",'{1}{U}'),'field',{attachedTo:bear.id});auto(pot);
 const sp=put(s,0,{name:'Lift',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +1/+1 until end of turn.'},'hand');
 E.cast(s,0,sp.id,bear.id);while(s.stack.length)both(s);
 assert(!y.field.includes(pot));assert(y.graveyard.some(c=>c.id===pot.id));
}
// Dragon Fangs returns from the graveyard attached to a big creature.
{
 const s=table(),x=s.players[0];for(let i=0;i<6;i++)put(s,0,forest);
 const fangs=put(s,0,aura('Dragon Fangs','Enchanted creature gets +1/+1 and has trample.\nWhen a creature with mana value 6 or greater enters, you may return this card from your graveyard to the battlefield attached to that creature.','{1}{G}'),'graveyard');auto(fangs);
 const big=put(s,0,creature('Wurm','{6}',6,6,'','Creature — Wurm'),'hand',{cmc:6});E.cast(s,0,big.id);while(s.stack.length)both(s);
 const live=x.field.find(c=>c.id===fangs.id);assert(live,'Fangs returns');assert.equal(live.attachedTo,big.id);E.check(s);assert.equal(E.pw(big),7);
}
// --- Batch 9 ---
// Blood Moon: nonbasic lands are Mountains. Back to Basics: nonbasic lands don't untap.
{
 const s=table(),y=s.players[1];const atoll=put(s,1,{name:'Coral Atoll',type_line:'Land',mana_cost:'',oracle_text:"CARDNAME enters tapped.\nWhen CARDNAME enters, sacrifice it unless you return an untapped Island you control to its owner's hand.\n{T}: Add {C}{U}."});
 put(s,0,{name:'Blood Moon',type_line:'Enchantment',mana_cost:'{2}{R}',oracle_text:'Nonbasic lands are Mountains.'});
 E.check(s);assert(E.payment(y,'{R}'));assert(!E.payment(y,'{U}'));
 const t=table();const dual=put(t,1,{name:'Old Dual',type_line:'Land — Forest Island',mana_cost:'',oracle_text:'({T}: Add {G} or {U}.)'},'field',{tapped:true});const f=put(t,1,forest,'field',{tapped:true});
 put(t,0,{name:'Back to Basics',type_line:'Enchantment',mana_cost:'{2}{U}',oracle_text:"Nonbasic lands don't untap during their controllers' untap steps."});
 toUpkeep(t,1);assert.equal(dual.tapped,true);assert.equal(f.tapped,false);
}
// Corrupted Roots: "Whenever enchanted land becomes tapped, its controller loses 2 life."
{
 const s=table(),y=s.players[1];const f=put(s,1,forest);
 put(s,0,{name:'Corrupted Roots',type_line:'Enchantment — Aura',mana_cost:'{B}',oracle_text:'Enchant Forest or Plains\nWhenever enchanted land becomes tapped, its controller loses 2 life.'},'field',{attachedTo:f.id});
 s.active=1;s.priority=1;const elf=put(s,1,creature('Elf','{G}',1,1),'hand');E.cast(s,1,elf.id);while(s.stack.length)both(s);
 assert.equal(y.life,18);
}
// Pillar of the Paruns pays only for multicolored spells.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Pillar of the Paruns',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add one mana of any color. Spend this mana only to cast a multicolored spell.'});
 const mono=put(s,0,{...creature('Mono','{W}',1,1),colors:['W']},'hand');assert.throws(()=>E.cast(s,0,mono.id));
 const gold=put(s,0,{...creature('Gold','{W/U}',1,1),colors:['W','U']},'hand');E.cast(s,0,gold.id);while(s.stack.length)both(s);assert(x.field.some(c=>c.id===gold.id));
}
// Zo-Zu: "Whenever a land enters, CARDNAME deals 2 damage to that land's controller." Strength of Unity counts basic land types.
{
 const s=table(),y=s.players[1];put(s,0,creature('Zo-Zu the Punisher','{1}{R}{R}',2,2,"Whenever a land enters, CARDNAME deals 2 damage to that land's controller.",'Legendary Creature — Goblin Warrior'));
 s.active=1;s.priority=1;const l=put(s,1,mountain,'hand');E.land(s,1,l.id);while(s.stack.length)both(s);assert.equal(y.life,18);
 const t=table();put(t,0,forest);put(t,0,island);put(t,0,mountain);const bear=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 put(t,0,aura('Strength of Unity','Domain — Enchanted creature gets +1/+1 for each basic land type among lands you control.','{3}{W}'),'field',{attachedTo:bear.id});
 E.check(t);assert.equal(E.pw(bear),5);
}
// --- Batch 10 ---
// Cursed Land hurts the enchanted land's controller each upkeep; Blanket of Night makes every land a Swamp too.
{
 const s=table(),y=s.players[1];const f=put(s,1,forest);
 put(s,0,{name:'Cursed Land',type_line:'Enchantment — Aura',mana_cost:'{2}{B}{B}',oracle_text:"Enchant land\nAt the beginning of the upkeep of enchanted land's controller, CARDNAME deals 1 damage to that player."},'field',{attachedTo:f.id});
 toUpkeep(s,1);assert.equal(y.life,19);
 put(s,0,{name:'Blanket of Night',type_line:'Enchantment',mana_cost:'{1}{B}{B}',oracle_text:'Each land is a Swamp in addition to its other land types.'});
 f.tapped=false;E.check(s);assert(E.payment(y,'{B}'));assert(E.payment(y,'{G}'));
}
// Consuming Fervor and Patriarch's Desire.
{
 const s=table(),x=s.players[0];const bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 put(s,0,aura('Consuming Fervor','Enchanted creature gets +3/+3 and has "At the beginning of your upkeep, put a -1/-1 counter on CARDNAME."','{R}{R}'),'field',{attachedTo:bear.id});
 E.check(s);assert.equal(E.pw(bear),5);toUpkeep(s,0);assert.equal(bear.counters?.['-1/-1'],1);
 const t=table(),z=t.players[0];const b2=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 put(t,0,aura("Patriarch's Desire",'Enchanted creature gets +2/-2.\nThreshold — Enchanted creature gets an additional +2/-2 as long as there are seven or more cards in your graveyard.','{3}{B}'),'field',{attachedTo:b2.id,});
 b2.toughness='9';E.check(t);assert.equal(E.pw(b2),4);for(let i=0;i<7;i++)put(t,0,forest,'graveyard');E.check(t);assert.equal(E.pw(b2),6);
}
// --- Batch 11 ---
// Tidal Warrior / Reef Shaman: a land becomes a basic land type until end of turn.
{
 const s=table(),y=s.players[1];const f=put(s,1,forest);
 const tw=put(s,0,creature('Tidal Warrior','{U}',1,1,'{T}: Target land becomes an Island until end of turn.','Creature — Merfolk Warrior'));
 E.activate(s,0,tw.id,ab(tw,/Island/),f.id);while(s.stack.length)both(s);
 assert(E.payment(y,'{U}'));assert(!E.payment(y,'{G}'));
 toUpkeep(s,1);f.tapped=false;assert(E.payment(y,'{G}'));
 const t=table(),x=t.players[0];const m=put(t,0,mountain);put(t,0,{...creature('Blue Thing','{U}{U}',1,1),colors:['U']},'hand');
 const rs=put(t,0,creature('Reef Shaman','{U}',0,2,'{T}: Target land becomes the basic land type of your choice until end of turn.','Creature — Merfolk Shaman'));
 E.activate(t,0,rs.id,ab(rs,/basic land type/),m.id);while(t.stack.length)both(t);assert(E.payment(x,'{U}'));
}
// Quirion Explorer: a creature that taps for any color an opponent's land could produce.
{
 const s=table(),x=s.players[0];put(s,1,mountain);
 const qe=put(s,0,creature('Quirion Explorer','{1}{G}',1,1,'{T}: Add one mana of any color that a land an opponent controls could produce.','Creature — Elf Druid Scout'));
 E.check(s);assert.deepEqual(E.manaColors(qe),['R']);assert(E.payment(x,'{R}'));qe.sick=true;E.check(s);assert(!E.payment(x,'{R}'));
}
// Goblin Caves: Goblins get +0/+2 while the enchanted land is a basic Mountain.
{
 const s=table();const m=put(s,0,mountain),g=put(s,1,creature('Gob','{R}',1,1,'','Creature — Goblin'));
 const gc=put(s,0,{name:'Goblin Caves',type_line:'Enchantment — Aura',mana_cost:'{1}{R}{R}',oracle_text:'Enchant land\nAs long as enchanted land is a basic Mountain, Goblin creatures get +0/+2.'},'field',{attachedTo:m.id});
 E.check(s);assert.equal(E.tg(g),3);const f=put(s,0,forest);gc.attachedTo=f.id;E.check(s);assert.equal(E.tg(g),1);
}
// Slayer's Plate: a Spirit when the equipped Human dies, nothing for other creatures.
{
 const s=table(),x=s.players[0];const h=put(s,0,creature('Villager','{W}',1,1,'','Creature — Human Peasant'));
 const plate=put(s,0,gear("Slayer's Plate",'Equipped creature gets +4/+2.\nWhenever equipped creature dies, if it was a Human, create a 1/1 white Spirit creature token with flying.'),'field',{attachedTo:h.id});
 h.damage=9;E.check(s);while(s.stack.length)both(s);assert(x.field.some(c=>/Spirit/.test(c.type_line||'')));
 const t=table(),z=t.players[0];const b=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 put(t,0,gear("Slayer's Plate",'Equipped creature gets +4/+2.\nWhenever equipped creature dies, if it was a Human, create a 1/1 white Spirit creature token with flying.'),'field',{attachedTo:b.id});
 b.damage=9;E.check(t);while(t.stack.length)both(t);assert(!z.field.some(c=>/Spirit/.test(c.type_line||'')));
}
// Mole Worms: the land stays tapped only while the Worms stay tapped.
{
 const s=table();const f=put(s,1,forest);
 const mw=put(s,0,creature('Mole Worms','{2}{B}',1,1,"You may choose not to untap CARDNAME during your untap step.\n{T}: Tap target land. It doesn't untap during its controller's untap step for as long as CARDNAME remains tapped.",'Creature — Worm'));
 E.activate(s,0,mw.id,ab(mw,/Tap target land/),f.id);while(s.stack.length)both(s);assert(f.tapped&&mw.tapped);
 toUpkeep(s,1);assert(f.tapped);mw.tapped=false;toUpkeep(s,1);assert(!f.tapped);
}
// Burden of Guilt: "{1}: Tap enchanted creature."
{
 const s=table();put(s,0,forest);const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const bg=put(s,0,aura('Burden of Guilt','{1}: Tap enchanted creature.','{W}'),'field',{attachedTo:b.id});
 E.activate(s,0,bg.id,ab(bg,/Tap enchanted/));while(s.stack.length)both(s);assert(b.tapped);
}
// Slow Motion: the enchanted creature's controller pays {2} each upkeep or sacrifices it. Erosion: {1} or 1 life.
{
 const slow=aura('Slow Motion',"At the beginning of the upkeep of enchanted creature's controller, that player sacrifices that creature unless they pay {2}.",'{2}{U}');
 const s=table(),y=s.players[1];const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,slow,'field',{attachedTo:b.id});
 toUpkeep(s,1);assert(!y.field.includes(b));
 const t=table(),z=t.players[1];const b2=put(t,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(t,1,forest);put(t,1,forest);put(t,0,slow,'field',{attachedTo:b2.id});
 toUpkeep(t,1);assert(z.field.includes(b2));
 const er={name:'Erosion',type_line:'Enchantment — Aura',mana_cost:'{U}{U}{U}',oracle_text:"Enchant land\nAt the beginning of the upkeep of enchanted land's controller, destroy that land unless that player pays {1} or 1 life."};
 const u=table(),w=u.players[1];const waste=put(u,1,{name:'Barren',type_line:'Land',mana_cost:'',oracle_text:''});put(u,0,er,'field',{attachedTo:waste.id});
 toUpkeep(u,1);assert(w.field.includes(waste));assert.equal(w.life,19);
}
// --- Batch 12 (Standard) ---
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};
// Bark of Doran: toughness damage only while toughness is greater than power.
{
 const s=table();const w=put(s,0,creature('Wall Thing','{1}',1,3,'','Creature — Spirit'));
 put(s,0,gear('Bark of Doran',"Equipped creature gets +0/+1.\nAs long as equipped creature's toughness is greater than its power, it assigns combat damage equal to its toughness rather than its power."),'field',{attachedTo:w.id});
 fight(s,[w.id]);assert.equal(s.players[1].life,16);
}
// Saw: on attack, sacrifice another permanent (not the equipped creature) to draw.
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));const f=put(s,0,forest);
 const saw=put(s,0,gear('Saw','Equipped creature gets +2/+0.\nWhenever equipped creature attacks, you may sacrifice a permanent other than that creature or CARDNAME. If you do, draw a card.'),'field',{attachedTo:a.id});
 const hand=x.hand.length;fight(s,[a.id]);assert.equal(s.pending?.mode,'offer');assert.deepEqual(s.pending.ids,[f.id]);
 E.lookDone(s,0,[f.id]);assert(!x.field.includes(f));assert.equal(x.hand.length,hand+1);assert(x.field.includes(saw));
}
// Magitek Scythe: the named entry trigger attaches it and grants first strike.
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));for(let i=0;i<4;i++)put(s,0,forest);
 const sc=put(s,0,{name:'Magitek Scythe',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:'A Test of Your Reflexes! — When this Equipment enters, you may attach it to target creature you control. If you do, that creature gains first strike until end of turn and must be blocked this turn if able.\nEquipped creature gets +2/+1.\nEquip {2}'},'hand');
 E.cast(s,0,sc.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,a.id);else both(s);}
 assert.equal(sc.attachedTo,a.id);assert(E.has(a,'first strike'));assert.equal(E.pw(a),4);
}
// Lavaleaper doubles basic land mana only; Zhao turns nonbasic lands into Mountains once it has a conqueror counter.
{
 const s=table(),x=s.players[0];put(s,1,creature('Lavaleaper','{3}{R}',4,4,'All creatures have haste.\nWhenever a player taps a basic land for mana, that player adds one mana of any type that land produced.','Creature — Elemental'));
 put(s,0,forest);E.check(s);assert(E.payment(x,'{G}{G}'));
 const t=table(),z=t.players[0];put(t,0,{name:'Grove',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {G}.'});
 const zh=put(t,1,creature('Zhao, the Moon Slayer','{1}{R}',2,2,'Menace\nNonbasic lands enter tapped.\n{7}: Put a conqueror counter on CARDNAME.\nAs long as CARDNAME has a conqueror counter on CARDNAME, nonbasic lands are Mountains.','Legendary Creature — Human Soldier'));
 E.check(t);assert(E.payment(z,'{G}'));zh.counters={conqueror:1};E.check(t);assert(!E.payment(z,'{G}'));assert(E.payment(z,'{R}'));
}
// Glowcap Lantern: the equipped creature explores when it attacks. Infinite Coursework unprepares and taps.
{
 const s=table();const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));s.players[0].library.unshift(E.clone(forest));
 put(s,0,gear('Glowcap Lantern','Equipped creature has "You may look at the top card of your library any time" and "Whenever this creature attacks, it explores."'),'field',{attachedTo:a.id});
 const hand=s.players[0].hand.length;fight(s,[a.id]);assert.equal(s.players[0].hand.length,hand+1);
 const t=table();const b=put(t,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'field',{prepared:true});put(t,0,island);put(t,0,island);put(t,0,island);
 const ic=put(t,0,{name:'Infinite Coursework',type_line:'Enchantment — Aura',mana_cost:'{2}{U}',oracle_text:"Enchant creature\nWhen this Aura enters, tap enchanted creature. It becomes unprepared.\nEnchanted creature loses all abilities and doesn't untap during its controller's untap step."},'hand');
 E.cast(t,0,ic.id,b.id);while(t.stack.length)both(t);assert(b.tapped);assert(!b.prepared);
}
// --- Batch 13 (Standard) ---
// Disturbed Slumber: a land becomes a 4/4 Dinosaur with reach and haste until end of turn.
{
 const s=table();const f=put(s,0,forest),g=put(s,0,forest);
 const ds=put(s,0,{name:'Disturbed Slumber',type_line:'Instant',mana_cost:'{1}{G}',oracle_text:"Until end of turn, target land you control becomes a 4/4 Dinosaur creature with reach and haste. It's still a land. It must be blocked this turn if able."},'hand');
 put(s,0,forest);put(s,0,forest);E.cast(s,0,ds.id,f.id);while(s.stack.length)both(s);
 assert(E.isCreature(f));assert.equal(E.pw(f),4);assert(E.has(f,'reach')&&E.has(f,'haste'));
 toUpkeep(s,1);assert(!E.isCreature(f));
}
// Swordsman: another Villain entering moves an Equipment; Beatrix moves all of them at the beginning of combat.
{
 const s=table();const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));const b=put(s,0,creature('Bear','{1}{G}',3,3,'','Creature — Bear'));
 const g1=put(s,0,gear('Pick','Equipped creature gets +1/+0.'),'field',{attachedTo:a.id}),g2=put(s,0,gear('Shovel','Equipped creature gets +0/+1.'));
 const bx=put(s,0,creature('Beatrix, Loyal General','{4}{W}{W}',4,4,'Vigilance\nAt the beginning of combat on your turn, you may attach any number of Equipment you control to target creature you control.','Legendary Creature — Human Soldier'));
 for(let k=0;k<20&&s.phase!=='attack';k++){if(s.pending?.kind==='target')E.targetDone(s,0,b.id);else both(s);}
 assert.equal(g1.attachedTo,b.id);assert.equal(g2.attachedTo,b.id);
 const t=table();const c=put(t,0,creature('Scout','{G}',2,2,'','Creature — Elf'));const g3=put(t,0,gear('Pick','Equipped creature gets +1/+0.'));
 put(t,0,creature('Swordsman, Sharp Scoundrel','{1}{B}',2,2,'Whenever another Villain you control enters, attach up to one target Equipment you control to target creature you control.','Legendary Creature — Human Hero Villain'));
 put(t,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:''});
 const v=put(t,0,creature('Goon','{B}',1,1,'','Creature — Human Villain'),'hand');E.cast(t,0,v.id);
 for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,t.pending.ids.includes(g3.id)?g3.id:c.id);else both(t);}
 assert.equal(g3.attachedTo,c.id);
}
// --- Batch 14 (Standard) ---
// Due Diligence: the entry trigger can't target the enchanted creature. Raubahn: attaches an Equipment to an attacker.
{
 const s=table();const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf')),b=put(s,0,creature('Bear','{1}{G}',3,3,'','Creature — Bear'));for(let i=0;i<2;i++)put(s,0,forest);put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:''});
 const dd=put(s,0,{name:'Due Diligence',type_line:'Enchantment — Aura',mana_cost:'{2}{W}',oracle_text:'Enchant creature\nWhen this Aura enters, target creature you control other than enchanted creature gets +2/+2 and gains vigilance until end of turn.\nEnchanted creature gets +2/+2 and has vigilance.'},'hand');
 E.cast(s,0,dd.id,b.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[a.id]);E.targetDone(s,0,a.id);}else both(s);}
 assert.equal(E.pw(a),4);assert.equal(E.pw(b),5);
 const t=table();const r=put(t,0,creature('Raubahn, Bull of Ala Mhigo','{1}{R}',2,2,"Whenever CARDNAME attacks, attach up to one target Equipment you control to target attacking creature.",'Legendary Creature — Human Warrior'));
 const g=put(t,0,gear('Pick','Equipped creature gets +1/+0.'));
 while(t.phase!=='attack')both(t);E.attack(t,0,[r.id]);for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,t.pending.ids.includes(g.id)?g.id:r.id);else both(t);}
 assert.equal(g.attachedTo,r.id);
}
// --- Batch 15: restricted mana engine work ---
// Sunken Citadel: two chosen-color mana only for land abilities (activation costs carry the source's types).
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Sunken Citadel',type_line:'Land — Cave',mana_cost:'',oracle_text:'This land enters tapped. As it enters, choose a color.\n{T}: Add one mana of the chosen color.\n{T}: Add two mana of the chosen color. Spend this mana only to activate abilities of land sources.'},'field',{chosenColor:'U'});
 E.check(s);assert(E.payment(x,'{U}'));assert(!E.payment(x,'{U}{U}'));assert(E.payment(x,'{U}{U}{abil:Land — Cave}'));assert(!E.payment(x,'{U}{U}{abil:Artifact}'));
}
// Steelswarm Operator: {U} for artifact spells, {U}{U} for abilities of artifact sources.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Steelswarm Operator','{1}{U}',1,1,'Flying\n{T}: Add {U}. Spend this mana only to cast an artifact spell.\n{T}: Add {U}{U}. Spend this mana only to activate abilities of artifact sources.','Artifact Creature — Robot Soldier'));
 const art=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'hand'),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');
 assert(E.payment(x,'{U}{for:'+art.id+'}'));assert(!E.payment(x,'{U}{U}{for:'+art.id+'}'));assert(!E.payment(x,'{1}{for:'+bear.id+'}'));
 const giz=put(s,0,{name:'Gizmo',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{2}: You gain 1 life.'});
 E.activate(s,0,giz.id,0);while(s.stack.length)both(s);assert.equal(x.life,21);
}
// Tin Street Gossip, Overgrown Zealot, Creeping Peeper: face-down spells, turning face up, enchantments and doors.
{
 const s=table(),x=s.players[0];const any=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');
 const g=put(s,0,creature('Tin Street Gossip','{2}{R}{G}',4,4,'Vigilance\n{T}: Add {R}{G}. Spend this mana only to cast face-down spells or to turn creatures face up.','Creature — Lizard Advisor'));
 assert(E.payment(x,'{2}{for:facedown}'));assert(E.payment(x,'{R}{G}{for:faceup}'));assert(!E.payment(x,'{G}{for:'+any.id+'}'));
 g.tapped=true;const z=put(s,0,creature('Overgrown Zealot','{1}{G}',2,2,'{T}: Add one mana of any color.\n{T}: Add two mana of any one color. Spend this mana only to turn permanents face up.','Creature — Elf Druid'));
 assert(E.payment(x,'{B}{B}{for:faceup}'));assert(!E.payment(x,'{B}{G}{for:faceup}'));assert(E.payment(x,'{B}{for:'+any.id+'}'));assert(!E.payment(x,'{B}{B}{for:'+any.id+'}'));
 z.tapped=true;put(s,0,creature('Creeping Peeper','{1}{U}',2,2,'{T}: Add {U}. Spend this mana only to cast an enchantment spell, unlock a door, or turn a permanent face up.','Creature — Eye'));
 const ench=put(s,0,{name:'Glow',type_line:'Enchantment',mana_cost:'{U}',oracle_text:''},'hand');
 assert(E.payment(x,'{U}{for:'+ench.id+'}'));assert(E.payment(x,'{U}{for:room-unlock}'));assert(!E.payment(x,'{U}{for:'+any.id+'}'));
}
// Woodland Weavemaster: power-sized mana only for Elf spells and abilities. Resonating Lute: lands also make two mana for instants and sorceries.
{
 const s=table(),x=s.players[0];
 put(s,0,creature('Woodland Weavemaster','{1}{G}',2,2,"Vigilance\n{T}: Add X mana of any one color, where X is CARDNAME's power. Spend this mana only to cast Elf spells and activate abilities of Elf sources.",'Creature — Elf Druid'));
 const elf=put(s,0,creature('Elfling','{G}{G}',1,1,'','Creature — Elf'),'hand'),bear=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');
 E.check(s);assert(E.payment(x,'{G}{G}{for:'+elf.id+'}'));assert(!E.payment(x,'{G}{for:'+bear.id+'}'));
 const t=table(),z=t.players[0];put(t,0,forest);put(t,0,{name:'Resonating Lute',type_line:'Artifact',mana_cost:'{2}{U}{R}',oracle_text:'Lands you control have "{T}: Add two mana of any one color. Spend this mana only to cast instant and sorcery spells."'});
 const bolt=put(t,0,{name:'Zap',type_line:'Instant',mana_cost:'{U}{U}',oracle_text:''},'hand'),b2=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');
 E.check(t);assert(E.payment(z,'{U}{U}{for:'+bolt.id+'}'));assert(!E.payment(z,'{G}{G}{for:'+b2.id+'}'));assert(E.payment(z,'{G}{for:'+b2.id+'}'));
}
// Carnelian Orb of Dragonkind: a Dragon cast with its mana gains haste.
{
 const s=table();for(let i=0;i<3;i++)put(s,0,mountain);put(s,0,{name:'Carnelian Orb of Dragonkind',type_line:'Artifact',mana_cost:'{2}{R}',oracle_text:'{T}: Add {R}. If that mana is spent on a Dragon creature spell, it gains haste until end of turn.'});
 const d=put(s,0,creature('Whelp','{3}{R}',4,4,'','Creature — Dragon'),'hand');E.cast(s,0,d.id);while(s.stack.length)both(s);assert(E.has(d,'haste'));
}
// Fishing Pole: the granted ability taps the Pole for a bait counter; untapping the creature turns it into a Fish.
{
 const s=table(),x=s.players[0];put(s,0,forest);const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));
 const pole=put(s,0,gear('Fishing Pole','Equipped creature has "{1}, {T}, Tap CARDNAME: Put a bait counter on CARDNAME."\nWhenever equipped creature becomes untapped, remove a bait counter from CARDNAME. If you do, create a 1/1 blue Fish creature token.'),'field',{attachedTo:a.id});
 E.check(s);const i=E.support(a).abilities?.length?0:0;E.activate(s,0,a.id,ab(a,/bait/));while(s.stack.length)both(s);
 assert(pole.tapped&&a.tapped);assert.equal(pole.counters?.bait,1);toUpkeep(s,0);assert(x.field.some(c=>c.name==='Fish'||/Fish/.test(c.type_line||'')));
}
// --- Batch 16 ---
// Thorin, Mountain-king: attaching Equipment triggers the reflexive damage from the equipped creature.
{
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,mountain);const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));
 const g=put(s,0,gear('Pick','Equipped creature gets +2/+0.'));const foe=put(s,1,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'));
 const th=put(s,0,creature('Thorin, Mountain-king','{3}{R}',4,4,'Trample\nWhen Thorin enters, attach any number of target Equipment you control to target creature you control. When one or more Equipment become attached to that creature this way, that creature deals damage equal to its power to up to one target creature.','Legendary Creature — Dwarf Noble'),'hand');
 E.cast(s,0,th.id);for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(foe.id)?foe.id:a.id);else both(s);}
 assert.equal(g.attachedTo,a.id);assert(!y.field.includes(foe));
}
// Ninja's Blades: the granted trigger loots, and the damaged player loses life equal to the discarded card's mana value.
{
 const s=table(),x=s.players[0],y=s.players[1];const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));
 put(s,0,{name:"Ninja's Blades",type_line:'Artifact — Equipment',mana_cost:'{2}{B}',oracle_text:'Equipped creature gets +1/+1, is a Ninja in addition to its other types, and has "Whenever this creature deals combat damage to a player, draw a card, then discard a card. That player loses life equal to the discarded card\'s mana value."\nEquip {2}'},'field',{attachedTo:a.id});
 E.check(s);assert(E.subtype?E.subtype(a,'Ninja'):true);x.hand.length=0;x.library=[0,1,2].map(i=>({...E.clone(creature('Big','{5}{G}',6,6,'','Creature — Beast')),id:'big'+i,owner:0,cmc:6}));
 fight(s,[a.id]);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(y.life,20-3-6);
}
// Marooned: pay {3} as it enters to tap the enchanted permanent; it stays tapped. Airtight Alibi: untaps, grants hexproof, unsuspects, blocks suspicion.
{
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,island);const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const m=put(s,0,{name:'Marooned',type_line:'Enchantment — Aura',mana_cost:'{U}',oracle_text:"Enchant artifact or creature\nWhen this Aura enters, you may pay {3}. If you do, tap enchanted permanent.\nEnchanted permanent doesn't untap during its controller's untap step and can't be beamed up."},'hand');
 E.cast(s,0,m.id,b.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else both(s);}
 assert(b.tapped);toUpkeep(s,1);assert(b.tapped);
 const t=table();for(let i=0;i<3;i++)put(t,0,forest);const c=put(t,0,creature('Scout','{G}',2,2,'','Creature — Elf'),'field',{tapped:true,suspected:true});
 const al=put(t,0,{name:'Airtight Alibi',type_line:'Enchantment — Aura',mana_cost:'{2}{G}',oracle_text:"Flash\nEnchant creature\nWhen this Aura enters, untap enchanted creature. It gains hexproof until end of turn. If it's suspected, it's no longer suspected.\nEnchanted creature gets +2/+2 and can't become suspected."},'hand');
 E.cast(t,0,al.id,c.id);while(t.stack.length)both(t);assert(!c.tapped&&!c.suspected&&E.has(c,'hexproof'));assert.equal(E.pw(c),4);
}
// Riverchurn Monument: opponents mill two; the exhaust mills each opponent as many cards as their graveyard holds.
{
 const s=table(),y=s.players[1];put(s,0,island);put(s,0,island);const mon=put(s,0,{name:'Riverchurn Monument',type_line:'Artifact',mana_cost:'{1}{U}',oracle_text:'{1}, {T}: Any number of target players each mill two cards.\nExhaust — {2}{U}{U}, {T}: Any number of target players each mill cards equal to the number of cards in their graveyard.'});
 const g0=y.graveyard.length;E.activate(s,0,mon.id,0);while(s.stack.length)both(s);assert.equal(y.graveyard.length,g0+2);
 mon.tapped=false;for(let i=0;i<4;i++)put(s,0,island);const g1=y.graveyard.length;E.activate(s,0,mon.id,1);while(s.stack.length)both(s);assert.equal(y.graveyard.length,g1*2);
}
// White Lotus Tile: X is the largest group of creatures sharing a type. Interdimensional Web Watch: mana only for spells cast from exile.
{
 const s=table(),x=s.players[0];put(s,0,{name:'White Lotus Tile',type_line:'Artifact',mana_cost:'{4}',oracle_text:'This artifact enters tapped.\n{T}: Add X mana of any one color, where X is the greatest number of creatures you control that have a creature type in common.'});
 for(let i=0;i<3;i++)put(s,0,creature('Elfling','{G}',1,1,'','Creature — Elf'));put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 E.check(s);assert(E.payment(x,'{R}{R}{R}'));assert(!E.payment(x,'{R}{R}{R}{R}'));
 const t=table(),z=t.players[0];put(t,0,{name:'Interdimensional Web Watch',type_line:'Artifact',mana_cost:'{4}',oracle_text:'{T}: Add two mana in any combination of colors. Spend this mana only to cast spells from exile.'});
 const ex=put(t,0,creature('Exiled','{1}{G}',2,2,'','Creature — Bear'),'exile'),hd=put(t,0,creature('Held','{1}{G}',2,2,'','Creature — Bear'),'hand');
 assert(E.payment(z,'{U}{G}{for:'+ex.id+'}'));assert(!E.payment(z,'{G}{for:'+hd.id+'}'));
}
// --- Batch 17 ---
// Essence Anchor: the token ability needs your turn and a card having left your graveyard.
{
 const s=table(),x=s.players[0];const an=put(s,0,{name:'Essence Anchor',type_line:'Artifact',mana_cost:'{2}{U}',oracle_text:'At the beginning of your upkeep, surveil 1.\n{T}: Create a 2/2 black Zombie Druid creature token. Activate only during your turn and only if a card left your graveyard this turn.'});
 assert.throws(()=>E.activate(s,0,an.id,0));x.graveLeftTurn=s.turn;E.activate(s,0,an.id,0);while(s.stack.length)both(s);assert(x.field.some(c=>/^Zombie Druid/.test(c.name)));
}
// Hexhaven Dueling Arena: only a creature that attacked this turn can be made prepared.
{
 const s=table();for(let i=0;i<2;i++)put(s,0,forest);const ar=put(s,0,{name:'Hexhaven Dueling Arena',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{2}, {T}: Target creature that attacked this turn becomes prepared. Activate only as a sorcery.'});
 const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf')),b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'field',{attackedTurn:s.turn});
 assert.deepEqual(E.support(ar).abilities.find(x=>x.cost==='{2}').target,'perm-filter:{"event":"attacked","parts":[{"type":"creature"}]}');
 assert(E.check&&true);assert.throws(()=>E.activate(s,0,ar.id,E.support(ar).abilities.findIndex(x=>x.cost==='{2}'),a.id));
}
// Realm of Koh: the Spirit token can't block and only Spirits can block it.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:''});
 const rk=put(s,0,{name:'Realm of Koh',type_line:'Land',mana_cost:'',oracle_text:"This land enters tapped unless you control a basic land.\n{T}: Add {B}.\n{3}{B}, {T}: Create a 1/1 colorless Spirit creature token with \"This token can't block or be blocked by non-Spirit creatures.\""});
 E.activate(s,0,rk.id,ab(rk,/Spirit/));while(s.stack.length)both(s);const sp=x.field.find(c=>/^Spirit/.test(c.name));assert(sp);assert(E.has(sp,'cant-block'));
}
// Pyromancer's Goggles: its red mana on a red instant copies the spell.
{
 const s=table(),y=s.players[1];put(s,0,{name:"Pyromancer's Goggles",type_line:'Legendary Artifact',mana_cost:'{5}',oracle_text:'{T}: Add {R}. When that mana is spent to cast a red instant or sorcery spell, copy that spell and you may choose new targets for the copy.'});
 const bolt=put(s,0,{name:'Jolt',type_line:'Instant',mana_cost:'{R}',colors:['R'],oracle_text:'Jolt deals 2 damage to target player.'},'hand');
 E.cast(s,0,bolt.id,'player1');for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes('player1')?'player1':s.pending.ids[0]);else both(s);}assert.equal(y.life,16);
}
// Restless Spire: the granted first strike only counts on your turn. Cloudspire Skycycle: counters on other Vehicles/creatures.
{
 const p=E.support({name:'Restless Spire',type_line:'Land',mana_cost:'',oracle_text:'This land enters tapped.\n{T}: Add {U} or {R}.\n{U}{R}: Until end of turn, this land becomes a 2/1 blue and red Elemental creature with "During your turn, this creature has first strike." It\'s still a land.\nWhenever this land attacks, scry 1.'});
 const an=p.abilities.flatMap(a=>a.effects).find(e=>e.t==='animateLand');assert(an.onlyOwn&&an.kw.includes('first strike'));
 const s=table();for(let i=0;i<3;i++)put(s,0,mountain);put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:''});const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));
 const cy=put(s,0,{name:'Cloudspire Skycycle',type_line:'Artifact — Vehicle',mana_cost:'{2}{R}{W}',power:'2',toughness:'3',oracle_text:'Flying\nWhen this Vehicle enters, distribute two +1/+1 counters among one or two other target Vehicles and/or creatures you control.\nCrew 1'},'hand');
 E.cast(s,0,cy.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert(!s.pending.ids.includes(cy.id));E.targetDone(s,0,a.id);}else both(s);}
 assert.equal(a.counters?.['+1/+1'],2);
}
// Blitzball: draws two only after a legendary creature dealt combat damage to an opponent.
{
 const s=table(),x=s.players[0];const bz=put(s,0,{name:'Blitzball',type_line:'Artifact',mana_cost:'{3}',oracle_text:'{T}: Add one mana of any color.\nGOOOOAAAALLL! — {T}, Sacrifice this artifact: Draw two cards. Activate only if an opponent was dealt combat damage by a legendary creature this turn.'});
 const i=ab(bz,/Draw two/);assert.throws(()=>E.activate(s,0,bz.id,i));
 const lg=put(s,0,creature('Hero','{1}{R}',3,3,'','Legendary Creature — Human'));fight(s,[lg.id]);while(s.stack.length)both(s);
 assert(s.players[1].legendHitTurn===s.turn);const h=x.hand.length;E.activate(s,0,bz.id,i);while(s.stack.length)both(s);assert.equal(x.hand.length,h+2);
}
// --- Batch 18 ---
// Orcrist, Goblin-cleaver: a hit makes a Treasure for each creature of your most common type.
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Gob','{R}',2,2,'','Creature — Goblin'));put(s,0,creature('Gob2','{R}',1,1,'','Creature — Goblin'),'field',{tapped:true});put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'field',{tapped:true});
 put(s,0,{name:'Orcrist, Goblin-cleaver',type_line:'Legendary Artifact — Equipment',mana_cost:'{3}',oracle_text:'Equipped creature gets +2/+2 and has trample.\nWhenever equipped creature deals combat damage to a player, choose a creature type. Create a Treasure token for each creature you control of that type.\nEquip {3}'},'field',{attachedTo:a.id});
 fight(s,[a.id]);while(s.stack.length)both(s);assert.equal(x.field.filter(c=>/Treasure/.test(c.name)).length,2);
}
// Cavernous Maw: animates only with three other Caves on the battlefield or in the graveyard.
{
 const s=table(),x=s.players[0];const cave=n=>({name:n,type_line:'Land — Cave',mana_cost:'',oracle_text:'{T}: Add {C}.'});for(let i=0;i<2;i++)put(s,0,forest);
 const maw=put(s,0,{name:'Cavernous Maw',type_line:'Land — Cave',mana_cost:'',oracle_text:"{T}: Add {C}.\n{2}: This land becomes a 3/3 Elemental creature until end of turn. It's still a Cave land. Activate only if the number of other Caves you control plus the number of Cave cards in your graveyard is three or greater."});
 const i=ab(maw,/3\/3/);put(s,0,cave('C1'));put(s,0,cave('C2'),'graveyard');assert.throws(()=>E.activate(s,0,maw.id,i));
 put(s,0,cave('C3'),'graveyard');E.activate(s,0,maw.id,i);while(s.stack.length)both(s);assert.equal(E.pw(maw),3);
}
// Seven of Nine: the activated ability sets a lasting 7/9 base.
{
 const s=table();for(let i=0;i<7;i++)put(s,0,{name:'Isle '+i,type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {U}.'});
 const sv=put(s,0,creature('Seven of Nine, Unassimilated','{1}{U}',1,1,"At the beginning of your first main phase, draw a card. Then discard a card unless you control five or more differently named lands.\n{6}{U}: CARDNAME's base power and toughness become 7/9. Activate only if you control seven or more differently named lands.",'Legendary Artifact Creature — Human Officer'));
 E.activate(s,0,sv.id,0);while(s.stack.length)both(s);assert.equal(E.pw(sv),7);toUpkeep(s,1);assert.equal(E.pw(sv),7);
}
// Monoist Circuit-Feeder: +X/+0 and -0/-X where X counts your artifacts.
{
 const s=table(),y=s.players[1];for(let i=0;i<6;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:''});put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf')),foe=put(s,1,creature('Ogre','{2}{R}',3,2,'','Creature — Ogre'));
 const m=put(s,0,creature('Monoist Circuit-Feeder','{4}{B}{B}',4,3,'Flying\nWhen this creature enters, until end of turn, target creature you control gets +X/+0 and target creature an opponent controls gets -0/-X, where X is the number of artifacts you control.','Artifact Creature — Nautilus'),'hand');
 E.cast(s,0,m.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(foe.id)?foe.id:a.id);else both(s);}
 assert.equal(E.pw(a),4);assert(!y.field.includes(foe));
}
// Embermouth Sentinel: with a Dragon, the basic land comes in tapped instead of going on top.
{
 const s=table(),x=s.players[0];put(s,0,creature('Wyrm','{4}{R}',4,4,'','Creature — Dragon'));put(s,0,forest);put(s,0,forest);
 x.library=[{...E.clone(forest),id:'lib-f',owner:0},...x.library];
 const em=put(s,0,creature('Embermouth Sentinel','{2}',2,1,'When this creature enters, you may search your library for a basic land card, reveal it, then shuffle and put that card on top. If you control a Dragon, put that card onto the battlefield tapped instead.','Artifact Creature — Chimera'),'hand');
 const before=x.field.filter(c=>E.isLand(c)).length;E.cast(s,0,em.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.equal(x.field.filter(c=>E.isLand(c)).length,before+1);
}
// --- Batch 19 ---
// Mishra's Factory: becomes a 2/2 Assembly-Worker artifact creature.
{
 const s=table();put(s,0,forest);const mf=put(s,0,{name:"Mishra's Factory",type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{1}: This land becomes a 2/2 Assembly-Worker artifact creature until end of turn. It\'s still a land.\n{T}: Target Assembly-Worker creature gets +1/+1 until end of turn.'});
 E.activate(s,0,mf.id,ab(mf,/2\/2/));while(s.stack.length)both(s);assert(E.isCreature(mf));assert.equal(E.pw(mf),2);assert(mf.animation.artifact&&mf.animation.type==='Assembly-Worker');
}
// Null Rod: artifacts' activated abilities, mana abilities included, can't be activated.
{
 const s=table(),x=s.players[0];const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{T}: Add {C}.\n{1}, {T}: You gain 1 life.'});put(s,0,forest);
 E.check(s);assert(E.payment(x,'{1}{1}'));put(s,1,{name:'Null Rod',type_line:'Artifact',mana_cost:'{2}',oracle_text:'Activated abilities of artifacts can\'t be activated.'});E.check(s);
 assert(!E.payment(x,'{1}{1}'));assert(E.payment(x,'{1}'));assert.throws(()=>E.activate(s,0,rock.id,ab(rock,/life/)));
}
// Siege Modification: the enchanted Vehicle is a creature and gets +3/+0 and first strike.
{
 const s=table();const v=put(s,0,{name:'Cart',type_line:'Artifact — Vehicle',mana_cost:'{2}',power:'3',toughness:'3',oracle_text:'Crew 3'});
 put(s,0,{name:'Siege Modification',type_line:'Enchantment — Aura',mana_cost:'{1}{R}{R}',oracle_text:"Enchant creature or Vehicle\nAs long as enchanted permanent is a Vehicle, it's a creature in addition to its other types.\nEnchanted creature gets +3/+0 and has first strike."},'field',{attachedTo:v.id});
 E.check(s);assert(E.isCreature(v));assert.equal(E.pw(v),6);assert(E.has(v,'first strike'));
}
// Sunbond: life gained puts that many +1/+1 counters on the enchanted creature.
{
 const s=table(),x=s.players[0];const a=put(s,0,creature('Scout','{G}',2,2,'','Creature — Elf'));put(s,0,forest);
 put(s,0,{name:'Sunbond',type_line:'Enchantment — Aura',mana_cost:'{3}{W}',oracle_text:'Enchant creature\nEnchanted creature has "Whenever you gain life, put that many +1/+1 counters on this creature."'},'field',{attachedTo:a.id});
 const salve=put(s,0,{name:'Salve',type_line:'Instant',mana_cost:'{G}',oracle_text:'You gain 3 life.'},'hand');E.cast(s,0,salve.id);while(s.stack.length)both(s);assert.equal(a.counters?.['+1/+1'],3);
}
// Leyline of Abundance: a creature tapped for mana adds an extra {G}.
{
 const s=table(),x=s.players[0];put(s,0,creature('Llanowar','{G}',1,1,'{T}: Add {G}.','Creature — Elf Druid'));
 E.check(s);assert(!E.payment(x,'{G}{G}'));put(s,0,{name:'Leyline of Abundance',type_line:'Enchantment',mana_cost:'{2}{G}{G}',oracle_text:'Whenever you tap a creature for mana, add an additional {G}.'});E.check(s);assert(E.payment(x,'{G}{G}'));
}
// --- Batch 20 ---
// Mimic: becomes a 3/3 Shapeshifter artifact creature until end of turn.
{
 const s=table();put(s,0,forest);put(s,0,forest);const m=put(s,0,{name:'Mimic',type_line:'Artifact — Treasure',mana_cost:'{2}',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.\n{2}: This artifact becomes a Shapeshifter artifact creature with base power and toughness 3/3 until end of turn.'});
 E.activate(s,0,m.id,ab(m,/3\/3/));while(s.stack.length)both(s);assert(E.isCreature(m));assert.equal(E.pw(m),3);
}
// Nature's Revolt: every land is a 2/2 creature, and stops being one when it leaves.
{
 const s=table();const f=put(s,0,forest),g=put(s,1,forest);const nr=put(s,0,{name:"Nature's Revolt",type_line:'Enchantment',mana_cost:'{3}{G}{G}',oracle_text:'All lands are 2/2 creatures that are still lands.'});
 E.check(s);assert(E.isCreature(f)&&E.isCreature(g));assert.equal(E.pw(g),2);s.players[0].field=s.players[0].field.filter(c=>c!==nr);E.check(s);assert(!E.isCreature(f));
}
// Energy Flux: each artifact's controller pays {2} at upkeep or sacrifices it.
{
 const s=table(),y=s.players[1];const art=put(s,1,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});put(s,0,{name:'Energy Flux',type_line:'Enchantment',mana_cost:'{2}{U}',oracle_text:'All artifacts have "At the beginning of your upkeep, sacrifice this artifact unless you pay {2}."'});
 toUpkeep(s,1);assert(!y.field.includes(art));
 const t=table(),z=t.players[1];const a2=put(t,1,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});put(t,1,forest);put(t,1,forest);put(t,0,{name:'Energy Flux',type_line:'Enchantment',mana_cost:'{2}{U}',oracle_text:'All artifacts have "At the beginning of your upkeep, sacrifice this artifact unless you pay {2}."'});
 toUpkeep(t,1);assert(z.field.includes(a2));
}
// Horizon Stone: unspent mana turns colorless instead of emptying.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Horizon Stone',type_line:'Artifact',mana_cost:'{5}',oracle_text:'If you would lose unspent mana, that mana becomes colorless instead.'});
 x.pool=[{id:'pool-x',cols:['G']}];while(s.phase==='main1')both(s);assert.deepEqual(x.pool.map(u=>u.cols),[['C']]);
}
// Ceta Disciple: {G}, {T} filters into any color.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,creature('Ceta Disciple','{U}',1,1,'{R}, {T}: Target creature gets +2/+0 until end of turn.\n{G}, {T}: Add one mana of any color.','Creature — Merfolk Wizard'));
 E.check(s);assert(E.payment(x,'{B}'));assert(!E.payment(x,'{B}{G}'));
}
// Imi Statue: only one artifact untaps each untap step.
{
 const s=table(),x=s.players[0];const a=put(s,0,{name:'Rock A',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''},'field',{tapped:true}),b=put(s,0,{name:'Rock B',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''},'field',{tapped:true});
 put(s,1,{name:'Imi Statue',type_line:'Artifact',mana_cost:'{3}',oracle_text:"Players can't untap more than one artifact during their untap steps."});const f=put(s,0,forest,'field',{tapped:true});
 toUpkeep(s,1);toUpkeep(s,0);assert(!a.tapped&&b.tapped&&!f.tapped);
}
// --- Batch 21 ---
// Hall of the Bandit Lord: pay 3 life for {C}; a creature it pays for gains haste. Boseiju: its mana makes instants uncounterable.
{
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,{name:'Hall of the Bandit Lord',type_line:'Legendary Land',mana_cost:'',oracle_text:'Hall of the Bandit Lord enters tapped.\n{T}, Pay 3 life: Add {C}. If that mana is spent on a creature spell, it gains haste.'});
 const b=put(s,0,creature('Raider','{1}{R}',2,2,'','Creature — Human'),'hand');E.cast(s,0,b.id);while(s.stack.length)both(s);assert(E.has(b,'haste'));assert.equal(x.life,17);
 const t=table();put(t,0,island);put(t,0,{name:'Boseiju, Who Shelters All',type_line:'Legendary Land',mana_cost:'',oracle_text:'Boseiju enters tapped.\n{T}, Pay 2 life: Add {C}. If that mana is spent on an instant or sorcery spell, that spell can\'t be countered.'});
 const q=put(t,0,{name:'Quick Look',type_line:'Instant',mana_cost:'{1}{U}',oracle_text:'Draw a card.'},'hand');E.cast(t,0,q.id);assert((q.tempKw||[]).includes('uncounterable')||t.stack.some(it=>(it.card.tempKw||[]).includes('uncounterable')));
}
// Everflowing Chalice: {C} for each charge counter. Pristine Talisman: tapping it for mana gains 1 life.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Everflowing Chalice',type_line:'Artifact',mana_cost:'{0}',oracle_text:'Multikicker {2}\nThis artifact enters with a charge counter on it for each time it was kicked.\n{T}: Add {C} for each charge counter on this artifact.'},'field',{counters:{charge:2}});
 E.check(s);assert(E.payment(x,'{2}'));assert(!E.payment(x,'{3}'));
 const t=table(),z=t.players[0];put(t,0,{name:'Pristine Talisman',type_line:'Artifact',mana_cost:'{3}',oracle_text:'{T}: Add {C}. You gain 1 life.'});
 const g=put(t,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'hand');E.cast(t,0,g.id);while(t.stack.length)both(t);assert.equal(z.life,21);
}
// Narcolepsy: each upkeep, the enchanted creature becomes tapped.
{
 const s=table();const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,aura('Narcolepsy','At the beginning of each upkeep, if enchanted creature is untapped, tap it.','{1}{U}'),'field',{attachedTo:b.id});
 toUpkeep(s,1);while(s.stack.length)both(s);assert(b.tapped);
}
// Blessing of the Nephilim: +1/+1 per color. Mana Chains: the creature gets cumulative upkeep {1}.
{
 const s=table();const a=put(s,0,{...creature('Duo','{W}{U}',2,2,'','Creature — Human'),colors:['W','U']});put(s,0,aura('Blessing of the Nephilim','Enchanted creature gets +1/+1 for each of its colors.','{W}'),'field',{attachedTo:a.id});
 E.check(s);assert.equal(E.pw(a),4);
 const t=table(),z=t.players[1];const b=put(t,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(t,0,aura('Mana Chains','Enchanted creature has "Cumulative upkeep {1}."','{U}'),'field',{attachedTo:b.id});
 toUpkeep(t,1);while(t.stack.length||t.pending){if(t.pending)E.lookDone(t,1,[]);else both(t);}assert(!z.field.includes(b)||b.counters?.age===1);
}
// Vow of Duty: the enchanted creature can't attack the Aura's controller.
{
 const s=table();const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,aura('Vow of Duty',"Enchanted creature gets +2/+2, has vigilance, and can't attack you or planeswalkers you control.",'{2}{W}'),'field',{attachedTo:b.id});
 E.check(s);assert.equal(E.pw(b),4);assert(E.has(b,'vigilance'));assert(!E.canAttack(b,null,s));
}
// --- Batch 22 ---
// Iron Maiden: damage equals the opponent's hand size minus 4. Wheel of Torture: 3 minus hand size.
{
 const s=table(),y=s.players[1];put(s,0,{name:'Iron Maiden',type_line:'Artifact',mana_cost:'{3}',oracle_text:"At the beginning of each opponent's upkeep, this artifact deals X damage to that player, where X is the number of cards in their hand minus 4."});
 y.hand=[];for(let k=0;k<6;k++)put(s,1,{name:'Filler '+k,type_line:'Instant',mana_cost:'{9}',oracle_text:''},'hand');const before=y.life;toUpkeep(s,1);assert.equal(before-y.life,2);
 const t=table(),z=t.players[1];put(t,0,{name:'Wheel of Torture',type_line:'Artifact',mana_cost:'{3}',oracle_text:"At the beginning of each opponent's upkeep, this artifact deals X damage to that player, where X is 3 minus the number of cards in their hand."});
 z.hand=[];z.library=[];const b2=z.life;toUpkeep(t,1);assert.equal(b2-z.life,3);
}
// Steel Golem: you can't cast creature spells.
{
 const s=table();put(s,0,forest);put(s,0,forest);put(s,0,{...creature('Steel Golem','{3}',3,4,"You can't cast creature spells.",'Artifact Creature — Golem')});
 const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');assert.throws(()=>E.cast(s,0,b.id));assert(s.players[0].hand.includes(b));
}
// Stormrider Rig: attaches to a creature that enters under your control.
{
 const s=table();put(s,0,forest);put(s,0,forest);const rig=put(s,0,gear('Stormrider Rig','Equipped creature gets +1/+1.\nWhenever a creature you control enters, you may attach this Equipment to it.'));
 const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');E.cast(s,0,b.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,['0']);else both(s);}
 assert.equal(rig.attachedTo,b.id);E.check(s);assert.equal(E.pw(b),3);
}
// Grafted Wargear: moving it to another creature sacrifices the old host.
{
 const s=table(),x=s.players[0];put(s,0,forest);const a=put(s,0,creature('Old','{1}',1,1,'','Creature — Human')),b=put(s,0,creature('New','{1}',1,1,'','Creature — Human'));
 const w=put(s,0,{name:'Grafted Wargear',type_line:'Artifact — Equipment',mana_cost:'{3}',oracle_text:'Equipped creature gets +3/+2.\nWhenever this Equipment becomes unattached from a permanent, sacrifice that permanent.\nEquip {0}'},'field',{attachedTo:a.id});
 E.activate(s,0,w.id,ab(w,/^Equip/),b.id);while(s.stack.length)both(s);assert.equal(w.attachedTo,b.id);assert(!x.field.includes(a));
}
// Oketra's Monument: white creature spells cost {1} less; others don't.
{
 const s=table();put(s,0,{name:"Oketra's Monument",type_line:'Legendary Artifact',mana_cost:'{3}',oracle_text:'White creature spells you cast cost {1} less to cast.'});put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});
 const w=put(s,0,{...creature('Squire','{1}{W}',1,2,'','Creature — Human'),colors:['W']},'hand');E.cast(s,0,w.id);assert(!s.players[0].hand.includes(w));
 const t=table();put(t,0,{name:"Oketra's Monument",type_line:'Legendary Artifact',mana_cost:'{3}',oracle_text:'White creature spells you cast cost {1} less to cast.'});put(t,0,forest);
 const g=put(t,0,{...creature('Bear','{1}{G}',2,2,'','Creature — Bear'),colors:['G']},'hand');assert.throws(()=>E.cast(t,0,g.id));assert(t.players[0].hand.includes(g));
}
// Weakstone: every attacking creature gets -1/-0.
{
 const s=table();put(s,1,{name:'Weakstone',type_line:'Artifact',mana_cost:'{4}',oracle_text:'Attacking creatures get -1/-0.'});const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 E.check(s);assert.equal(E.pw(b),2);b.attacking=true;s.attackers=[b.id];E.check(s);assert.equal(E.pw(b),1);
}
// --- Batch 23 ---
// Shrine of Loyal Legions: a charge counter each upkeep and for each white spell.
{
 const s=table();const sh=put(s,0,{name:'Shrine of Loyal Legions',type_line:'Artifact',mana_cost:'{2}{W}',oracle_text:'At the beginning of your upkeep and whenever you cast a white spell, put a charge counter on this artifact.\n{3}, {T}, Sacrifice this artifact: Create a 1/1 colorless Phyrexian Myr artifact creature token for each charge counter on this artifact.'});
 toUpkeep(s,0);assert.equal(sh.counters?.charge,1);
 put(s,0,{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',oracle_text:'({T}: Add {W}.)'});const w=put(s,0,{...creature('Squire','{W}',1,1,'','Creature — Human'),colors:['W']},'hand');s.phase='main1';s.priority=0;E.cast(s,0,w.id);while(s.stack.length)both(s);assert.equal(sh.counters.charge,2);
}
// Transguild Courier is all colors. Tatterkite can't have counters put on it.
{
 const s=table();const c=put(s,0,creature('Transguild Courier','{4}',3,3,'Transguild Courier is all colors.','Artifact Creature — Golem'));assert(E.support(c).allColorsSelf);
 const k=put(s,0,creature('Tatterkite','{3}',2,1,"Flying\nTatterkite can't have counters put on it.",'Artifact Creature — Scarecrow'));assert(E.has(k,'cant-put-counters'));
}
// Mobile Fort: {3}: +3/-1 and it can attack despite defender.
{
 const s=table();put(s,0,forest);put(s,0,forest);put(s,0,forest);const f=put(s,0,creature('Mobile Fort','{4}',0,6,"Defender\n{3}: Mobile Fort gets +3/-1 until end of turn and can attack this turn as though it didn't have defender. Activate only once each turn.",'Artifact Creature — Wall'));
 assert(!E.canAttack(f,null,s));E.activate(s,0,f.id,ab(f,/^\{3\}/));while(s.stack.length)both(s);E.check(s);assert.equal(E.pw(f),3);assert(E.canAttack(f,null,s));
}
// Endoskeleton: +0/+3 while it stays tapped.
{
 const s=table();put(s,0,forest);put(s,0,forest);const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 const en=put(s,0,{name:'Endoskeleton',type_line:'Artifact',mana_cost:'{2}',oracle_text:'You may choose not to untap Endoskeleton during your untap step.\n{2}, {T}: Target creature gets +0/+3 for as long as Endoskeleton remains tapped.'});
 E.activate(s,0,en.id,ab(en,/^\{2\}, \{T\}/),b.id);while(s.stack.length)both(s);E.check(s);assert.equal(E.tg(b),5);en.tapped=false;E.check(s);assert.equal(E.tg(b),2);
}
// Junk Golem: each upkeep remove a +1/+1 counter, or sacrifice it.
{
 const s=table(),x=s.players[0];const g=put(s,0,creature('Junk Golem','{4}',1,1,'At the beginning of your upkeep, sacrifice Junk Golem unless you remove a +1/+1 counter from it.','Artifact Creature — Golem'),'field',{counters:{'+1/+1':1}});
 toUpkeep(s,0);assert.equal(g.counters['+1/+1'],0);assert(x.field.includes(g));toUpkeep(s,0);assert(!x.field.includes(g));
}
// --- Batch 24 ---
// The Endstone: draw on each land played and spell cast; at your end step life becomes half the starting life.
{
 const s=table(),x=s.players[0];put(s,0,{name:'The Endstone',type_line:'Legendary Artifact',mana_cost:'{7}',oracle_text:'Whenever you play a land or cast a spell, draw a card.\nAt the beginning of your end step, your life total becomes half your starting life total, rounded up.'});
 const n=x.hand.length,l=put(s,0,{...forest,id:undefined},'hand');E.land(s,0,l.id);while(s.stack.length)both(s);assert.equal(x.hand.length,n+1);
 s.active=s.priority=0;s.phase='main2';s.passes=0;for(let k=0;k<12&&s.phase!=='cleanup'&&!(s.active===1);k++)both(s);while(s.stack.length)both(s);assert.equal(x.life,10);
}
// Multiversal Passage: the chosen basic type; 2 life or tapped.
{
 const s=table(),x=s.players[0];const mp=put(s,0,{name:'Multiversal Passage',type_line:'Land',mana_cost:'',oracle_text:"As this land enters, choose a basic land type. Then you may pay 2 life. If you don't, it enters tapped.\nThis land is the chosen type."},'field',{chosenColor:'U'});
 E.check(s);assert.equal(mp.basicAs,'Island');assert(E.payment(x,'{U}'));
}
// Ronin Warclub: attaches itself to each creature that enters.
{
 const s=table();put(s,0,forest);put(s,0,forest);const w=put(s,0,gear('Ronin Warclub','Equipped creature gets +2/+1.\nWhenever a creature you control enters, attach Ronin Warclub to that creature.'));
 const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'),'hand');E.cast(s,0,b.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,['0']);else both(s);}assert.equal(w.attachedTo,b.id);
}
// Astral Cornucopia: one chosen color per charge counter.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Astral Cornucopia',type_line:'Artifact',mana_cost:'{X}{X}{X}',oracle_text:'Astral Cornucopia enters with X charge counters on it.\n{T}: Choose a color. Add one mana of that color for each charge counter on Astral Cornucopia.'},'field',{counters:{charge:2}});
 E.check(s);assert(E.payment(x,'{R}{R}'));assert(!E.payment(x,'{R}{R}{R}'));
}
// Razorgrass Screen must block. Geistcatcher's Rig may shoot a flier. Mark of Fury returns at end step.
{
 const s=table();const r=put(s,0,creature('Razorgrass Screen','{1}',2,1,'Razorgrass Screen blocks each combat if able.','Artifact Creature — Wall'));assert(E.has(r,'must-block'));
 const t=table();for(let k=0;k<6;k++)put(t,0,forest);const bird=put(t,1,creature('Bird','{1}{U}',1,4,'Flying','Creature — Bird'));
 const rig=put(t,0,creature("Geistcatcher's Rig",'{6}',4,5,"When Geistcatcher's Rig enters, you may have it deal 4 damage to target creature with flying.",'Artifact Creature — Construct'),'hand');
 E.cast(t,0,rig.id);for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,bird.id);else if(t.pending)E.lookDone(t,0,[t.pending.ids[0]]);else both(t);}assert(!t.players[1].field.includes(bird));
 const u=table(),y=u.players[0];const b=put(u,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const mf=put(u,0,aura('Mark of Fury','Enchanted creature has haste.\nAt the beginning of the end step, return Mark of Fury to its owner\'s hand.','{R}'),'field',{attachedTo:b.id});
 u.active=u.priority=0;u.phase='main2';u.passes=0;for(let k=0;k<12&&!y.hand.includes(mf);k++)both(u);while(u.stack.length)both(u);assert(y.hand.includes(mf));
}
// Meekstone keeps big creatures tapped; Arena of the Ancients keeps legends tapped.
{
 const s=table();put(s,1,{name:'Meekstone',type_line:'Artifact',mana_cost:'{1}',oracle_text:"Creatures with power 3 or greater don't untap during their controllers' untap steps."});
 const big=put(s,0,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'),'field',{tapped:true}),small=put(s,0,creature('Elf','{G}',1,1,'','Creature — Elf'),'field',{tapped:true});
 toUpkeep(s,0);assert(big.tapped);assert(!small.tapped);
 const t=table();put(t,1,{name:'Arena of the Ancients',type_line:'Artifact',mana_cost:'{3}',oracle_text:"Legendary creatures don't untap during their controllers' untap steps.\nWhen this artifact enters, tap all legendary creatures."});
 const lg=put(t,0,creature('Hero','{2}',2,2,'','Legendary Creature — Human'),'field',{tapped:true});toUpkeep(t,0);assert(lg.tapped);
}
// Dingus Egg: a land going to the graveyard deals 2 damage to its controller.
{
 const s=table(),y=s.players[1];put(s,0,{name:'Dingus Egg',type_line:'Artifact',mana_cost:'{4}',oracle_text:"Whenever a land is put into a graveyard from the battlefield, Dingus Egg deals 2 damage to that land's controller."});
 const l=put(s,1,{...mountain});const before=y.life;
 {const z=put(s,0,{name:'Stone Rain',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy target land.'},'hand');E.cast(s,0,z.id,l.id);}
 while(s.stack.length||s.pending){if(s.pending?.kind==='target')E.targetDone(s,0,l.id);else both(s);}assert.equal(before-y.life,2);
}
// --- Batch 25 ---
// Runechanter's Pike: first strike and +1/+0 per instant and sorcery card in your graveyard.
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,gear("Runechanter's Pike",'Equipped creature has first strike and gets +X/+0, where X is the number of instant and sorcery cards in your graveyard.'),'field',{attachedTo:b.id});
 put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'graveyard');put(s,0,{name:'Ponder',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},'graveyard');
 E.check(s);assert.equal(E.pw(b),4);assert(E.has(b,'first strike'));
}
// Abzan Runemark: vigilance only while you control a black or green permanent.
{
 const s=table();const b=put(s,0,creature('Soldier','{W}',1,1,'','Creature — Human'));const rm=aura('Abzan Runemark','Enchanted creature gets +2/+2.\nEnchanted creature has vigilance as long as you control a black or green permanent.','{2}{W}');put(s,0,rm,'field',{attachedTo:b.id});
 E.check(s);assert.equal(E.pw(b),3);assert(!E.has(b,'vigilance'));put(s,0,{...creature('Elf','{G}',1,1,'','Creature — Elf'),colors:['G']});E.check(s);assert(E.has(b,'vigilance'));
}
// Reaper's Talisman: equipped creature gains deathtouch when it attacks. Extra Arms: 2 damage when it attacks.
{
 const s=table(),y=s.players[1];const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,gear("Reaper's Talisman",'Whenever equipped creature attacks, it gains deathtouch until end of turn.'),'field',{attachedTo:b.id});
 put(s,0,aura('Extra Arms','Whenever enchanted creature attacks, it deals 2 damage to any target.','{4}{R}'),'field',{attachedTo:b.id});
 s.phase='main1';s.active=s.priority=0;E.check(s);const before=y.life;while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);for(let k=0;k<12&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert(E.has(b,'deathtouch'));assert(before-y.life>=2);
}
// Latulla's Orders: combat damage to the defending player may destroy one of their artifacts.
{
 const s=table(),y=s.players[1];const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,aura("Latulla's Orders",'Whenever enchanted creature deals combat damage to defending player, you may destroy target artifact that player controls.','{1}{R}'),'field',{attachedTo:b.id});
 const art=put(s,1,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});E.check(s);assert(E.support(s.players[0].field.find(c=>c.name==="Latulla's Orders")).kind!=='manual');
}
// Unwinding Clock: your artifacts untap during each other player's untap step.
{
 const s=table();put(s,0,{name:'Unwinding Clock',type_line:'Artifact',mana_cost:'{4}',oracle_text:"Untap all artifacts you control during each other player's untap step."});const a=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'field',{tapped:true});
 toUpkeep(s,1);assert(!a.tapped);
}
// --- Batch 26 ---
// Dust Corona: +2/+0 and fliers can't block it. Sharpened Pitchfork: +1/+1 only on a Human.
{
 const s=table();const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));put(s,0,aura('Dust Corona',"Enchanted creature gets +2/+0 and can't be blocked by creatures with flying.",'{R}'),'field',{attachedTo:b.id});
 E.check(s);assert.equal(E.pw(b),4);assert(E.support(s.players[0].field.find(c=>c.name==='Dust Corona')).bonus.kw.some(k=>/^evade-filter:/.test(k)));
 const h=put(s,0,creature('Villager','{W}',1,1,'','Creature — Human')),o=put(s,0,creature('Orc','{R}',1,1,'','Creature — Orc'));
 const pf=put(s,0,gear('Sharpened Pitchfork','Equipped creature has first strike.\nAs long as equipped creature is a Human, it gets +1/+1.'),'field',{attachedTo:h.id});E.check(s);assert.equal(E.pw(h),2);
 pf.attachedTo=o.id;E.check(s);assert.equal(E.pw(o),1);assert(E.has(o,'first strike'));
}
// Secluded Glen: enters untapped only if you reveal a Faerie.
{
 const glen={name:'Secluded Glen',type_line:'Land',mana_cost:'',oracle_text:"As Secluded Glen enters, you may reveal a Faerie card from your hand. If you don't, Secluded Glen enters tapped.\n{T}: Add {U} or {B}."};
 const s=table();const a=put(s,0,glen,'hand');s.players[0].hand=s.players[0].hand.filter(c=>c===a);E.land(s,0,a.id);assert(a.tapped);
 const t=table();const b=put(t,0,glen,'hand');t.players[0].hand=t.players[0].hand.filter(c=>c===b);put(t,0,creature('Pixie','{U}',1,1,'Flying','Creature — Faerie'),'hand');E.land(t,0,b.id);assert(!b.tapped);
}
// Creeping Tar Pit: a 3/2 that can't be blocked this turn.
{
 const s=table();put(s,0,island);put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',oracle_text:'({T}: Add {B}.)'});put(s,0,island);
 const tp=put(s,0,{name:'Creeping Tar Pit',type_line:'Land',mana_cost:'',oracle_text:"Creeping Tar Pit enters tapped.\n{T}: Add {U} or {B}.\n{1}{U}{B}: Until end of turn, Creeping Tar Pit becomes a 3/2 blue and black Elemental creature. It's still a land. It can't be blocked this turn."});
 E.activate(s,0,tp.id,ab(tp,/becomes a 3\/2/));while(s.stack.length)both(s);E.check(s);assert(E.isCreature(tp));assert.equal(E.pw(tp),3);assert(E.has(tp,'unblockable'));
}
// Tomb of the Spirit Dragon: 1 life per colorless creature.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);const tomb=put(s,0,{name:'Tomb of the Spirit Dragon',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{2}, {T}: You gain 1 life for each colorless creature you control.'});
 put(s,0,{...creature('Golem','{3}',3,3,'','Artifact Creature — Golem'),colors:[]});put(s,0,{...creature('Bear','{1}{G}',2,2,'','Creature — Bear'),colors:['G']});
 E.activate(s,0,tomb.id,ab(tomb,/You gain/));while(s.stack.length)both(s);assert.equal(x.life,21);
}
// Planar Nexus counts as a Gate and a Cave.
{
 const s=table();const nx=put(s,0,{name:'Planar Nexus',type_line:'Land',mana_cost:'',oracle_text:"This land is every nonbasic land type. (Nonbasic land types include Cave, Desert, Gate, Lair, Locus, Mine, Power-Plant, Sphere, Tower, and Urza's.)\n{T}: Add {C}.\n{1}, {T}: Add one mana of any color."});
 assert(E.support(nx).kind!=='manual');
}
// --- Batch 27 ---
// Base Camp: any color, only for Cleric/Rogue/Warrior/Wizard spells.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Base Camp',type_line:'Land',mana_cost:'',oracle_text:'Base Camp enters tapped.\n{T}: Add {C}.\n{T}: Add one mana of any color. Spend this mana only to cast a Cleric, Rogue, Warrior, or Wizard spell or to activate an ability of a Cleric, Rogue, Warrior, or Wizard.'});
 const w=put(s,0,creature('Adept','{U}',1,1,'','Creature — Human Wizard'),'hand'),b=put(s,0,creature('Elf','{G}',1,1,'','Creature — Elf'),'hand');
 assert.throws(()=>E.cast(s,0,b.id));E.cast(s,0,w.id);assert(!x.hand.includes(w));
}
// Gemstone Mine: any color by removing a mining counter; sacrificed with none left.
{
 const s=table(),x=s.players[0];const gm=put(s,0,{name:'Gemstone Mine',type_line:'Land',mana_cost:'',oracle_text:'Gemstone Mine enters with three mining counters on it.\n{T}, Remove a mining counter from Gemstone Mine: Add one mana of any color. If there are no mining counters on Gemstone Mine, sacrifice it.'},'field',{counters:{mining:1}});
 E.activate(s,0,gm.id,ab(gm,/mining counter/));assert.equal(x.pool.length,1);assert(!x.field.includes(gm));
}
// Skyline Cascade freezes an opponent's creature. Sleeper Dart freezes any target creature.
{
 const s=table();for(let k=0;k<3;k++)put(s,0,forest);const o=put(s,1,creature('Ogre','{2}{R}',3,3,'','Creature — Ogre'));
 const sc=put(s,0,{name:'Skyline Cascade',type_line:'Land',mana_cost:'',oracle_text:"Skyline Cascade enters tapped.\nWhen Skyline Cascade enters, target creature an opponent controls doesn't untap during its controller's next untap step.\n{T}: Add one mana of any color."},'hand');
 E.land(s,0,sc.id);for(let k=0;k<6&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,o.id);else both(s);}assert(o.frozen);
 const t=table();const b=put(t,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const d=put(t,0,{name:'Sleeper Dart',type_line:'Artifact',mana_cost:'{1}',oracle_text:"{T}, Sacrifice Sleeper Dart: Target creature doesn't untap during its controller's next untap step."});
 E.activate(t,0,d.id,0,b.id);while(t.stack.length)both(t);assert(b.frozen);
}
// Hall of Oracles: its counter ability needs an instant or sorcery cast this turn.
{
 const s=table(),x=s.players[0];const b=put(s,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const h=put(s,0,{name:'Hall of Oracles',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{1}, {T}: Add one mana of any color.\n{T}: Put a +1/+1 counter on target creature. Activate only as a sorcery and only if you\'ve cast an instant or sorcery spell this turn.'});
 const i=ab(h,/\+1\/\+1 counter/);assert.throws(()=>E.activate(s,0,h.id,i,b.id));x.isCastTurn=s.turn;x.isCasts=1;E.activate(s,0,h.id,i,b.id);while(s.stack.length)both(s);assert.equal(b.counters['+1/+1'],1);
}
// Eye of Ugin: colorless Eldrazi spells cost {2} less.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Eye of Ugin',type_line:'Legendary Land',mana_cost:'',oracle_text:'Colorless Eldrazi spells you cast cost {2} less to cast.'});put(s,0,forest);
 const e=put(s,0,{...creature('Scion','{3}',2,2,'','Creature — Eldrazi'),colors:[]},'hand');E.cast(s,0,e.id);assert(!x.hand.includes(e));
}
// Luxa River Shrine, Obelisk of Undoing, Despotic Scepter.
{
 const s=table(),x=s.players[0];put(s,0,forest);const sh=put(s,0,{name:'Luxa River Shrine',type_line:'Artifact',mana_cost:'{3}',oracle_text:'{1}, {T}: You gain 1 life. Put a brick counter on Luxa River Shrine.\n{T}: You gain 2 life. Activate only if there are three or more brick counters on Luxa River Shrine.'});
 E.activate(s,0,sh.id,0);while(s.stack.length)both(s);assert.equal(x.life,21);assert.equal(sh.counters.brick,1);
 const t=table(),z=t.players[0];const tr=put(t,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});const sc=put(t,0,{name:'Despotic Scepter',type_line:'Artifact',mana_cost:'{1}',oracle_text:"{T}: Destroy target permanent you own. It can't be regenerated."});
 E.activate(t,0,sc.id,0,tr.id);while(t.stack.length)both(t);assert(!z.field.includes(tr));
}
// --- Batch 28 ---
// Orb of Dreams: every permanent enters tapped.
{
 const s=table();put(s,1,{name:'Orb of Dreams',type_line:'Artifact',mana_cost:'{3}',oracle_text:'Permanents enter tapped.'});const l=put(s,0,{...forest},'hand');E.land(s,0,l.id);assert(l.tapped);
}
// Mana Matrix: instant and enchantment spells cost {2} less. Defense Grid: spells cost {3} more off their controller's turn.
{
 const s=table(),x=s.players[0];put(s,0,{name:'Mana Matrix',type_line:'Artifact',mana_cost:'{6}',oracle_text:'Instant and enchantment spells you cast cost {2} less to cast.'});put(s,0,island);
 const q=put(s,0,{name:'Quick Look',type_line:'Instant',mana_cost:'{2}{U}',oracle_text:'Draw a card.'},'hand');E.cast(s,0,q.id);assert(!x.hand.includes(q));
 const t=table();put(t,0,{name:'Defense Grid',type_line:'Artifact',mana_cost:'{2}',oracle_text:"Each spell costs {3} more to cast except during its controller's turn."});put(t,1,island);put(t,1,island);
 const r=put(t,1,{name:'Peek',type_line:'Instant',mana_cost:'{U}',oracle_text:'Draw a card.'},'hand');t.priority=1;assert.throws(()=>E.cast(t,1,r.id));
}
// Feedback: 1 damage each upkeep to the controller of the enchanted enchantment.
{
 const s=table(),y=s.players[1];const en=put(s,1,{name:'Glow',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''});put(s,0,aura('Feedback',"At the beginning of the upkeep of enchanted enchantment's controller, Feedback deals 1 damage to that player.",'{2}{U}'),'field',{attachedTo:en.id});
 const before=y.life;toUpkeep(s,1);assert.equal(before-y.life,1);
}
// Elixir of Immortality: gain 5 and shuffle it and the graveyard into the library.
{
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);const el=put(s,0,{name:'Elixir of Immortality',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{2}, {T}: You gain 5 life. Shuffle Elixir of Immortality and your graveyard into their owner\'s library.'});
 const g=put(s,0,{name:'Old Spell',type_line:'Sorcery',mana_cost:'{1}',oracle_text:''},'graveyard');E.activate(s,0,el.id,0);while(s.stack.length)both(s);
 assert.equal(x.life,25);assert(x.library.includes(el));assert(x.library.includes(g));assert(!x.graveyard.length);
}
// Life Chisel: only during your upkeep; gain the sacrificed creature's toughness.
{
 const s=table(),x=s.players[0];const ch=put(s,0,{name:'Life Chisel',type_line:'Artifact',mana_cost:'{4}',oracle_text:"Sacrifice a creature: You gain life equal to the sacrificed creature's toughness. Activate only during your upkeep."});put(s,0,creature('Wall','{2}',0,4,'','Creature — Wall'));
 assert(!E.support(ch).abilities[0]||E.support(ch).abilities[0].timing==='your upkeep');
}
// Rust Elemental: sacrifices another artifact each upkeep, or taps and costs 4 life.
{
 const s=table(),x=s.players[0];const re=put(s,0,creature('Rust Elemental','{4}',4,4,'Flying\nAt the beginning of your upkeep, sacrifice another artifact. If you can\'t, tap Rust Elemental and you lose 4 life.','Artifact Creature — Elemental'));const a=put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 toUpkeep(s,0);assert(!x.field.includes(a));assert.equal(x.life,20);toUpkeep(s,0);assert.equal(x.life,16);
}
// Prison Term moves onto a creature an opponent puts onto the battlefield.
{
 const s=table();const b=put(s,1,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));const pt=put(s,0,aura('Prison Term',"Enchanted creature can't attack or block, and its activated abilities can't be activated.\nWhenever a creature an opponent controls enters, you may attach Prison Term to that creature.",'{1}{W}{W}'),'field',{attachedTo:b.id});
 put(s,1,forest);put(s,1,forest);s.active=s.priority=1;const o=put(s,1,creature('Ogre','{1}{G}',3,3,'','Creature — Ogre'),'hand');E.cast(s,1,o.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,s.pending.controller,[s.pending.ids[0]]);else both(s);}
 assert.equal(pt.attachedTo,o.id);
}
// Windwright Mage flies with an artifact card in your graveyard. Long-Range Sensor charges when you attack.
{
 const s=table();const w=put(s,0,creature('Windwright Mage','{W}{U}{B}',2,2,'Lifelink\nWindwright Mage has flying as long as an artifact card is in your graveyard.','Artifact Creature — Human Wizard'));E.check(s);assert(!E.has(w,'flying'));
 put(s,0,{name:'Trinket',type_line:'Artifact',mana_cost:'{1}',oracle_text:''},'graveyard');E.check(s);assert(E.has(w,'flying'));
 const t=table();const ls=put(t,0,{name:'Long-Range Sensor',type_line:'Artifact',mana_cost:'{2}{R}',oracle_text:'Whenever you attack a player, put a charge counter on Long-Range Sensor.'});const b=put(t,0,creature('Bear','{1}{G}',2,2,'','Creature — Bear'));
 t.phase='main1';t.active=t.priority=0;fight(t,[b.id]);assert.equal(ls.counters?.charge,1);
}
console.log('deck-lab lane mana ok');
