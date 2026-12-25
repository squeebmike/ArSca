import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 10: Standard card text.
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


// Wesley Crusher: "choose two" pairs two targeted modes that don't read as one text, each with its own target.
{
 const wes=creature('Wesley Crusher, Starfleet Cadet','{0}',2,2,"Flash\nWhen Wesley Crusher enters, choose two —\n• Counter target noncreature spell unless its controller pays {2}.\n• Return target creature with mana value 2 or less to its owner's hand.\n• Target creature can't be blocked this turn.\n• Target player draws two cards, then discards two cards.",'Legendary Creature — Human Officer');
 auto(wes);
 const modes=E.support(wes).modalHooks[0].r.modes,pair=modes.find(m=>/can't be blocked.*\+.*draws two/.test(m.text));
 assert.ok(pair,'a can\'t-be-blocked + loot pair');assert.equal(pair.target.length,2);
 assert.deepEqual(pair.effects.map(e=>e.slot),[0,1,1]);
}

// Glacierwood / Hollowmurk Siege: the chosen mode is the card's only ability.
{
 const glacier={name:'Glacierwood Siege',type_line:'Enchantment',mana_cost:'{0}',oracle_text:'As this enchantment enters, choose Temur or Sultai.\n• Temur — Whenever you cast an instant or sorcery spell, target player mills four cards.\n• Sultai — You may play lands from your graveyard.'};
 auto(glacier);
 const s=table(),x=s.players[0];const g=put(s,0,glacier,'hand');E.cast(s,0,g.id);settle(s);
 assert.equal(g.siegeMode,1,'a deck of lands picks Sultai');assert.ok(E.has(g,'gy-lands'));assert.ok(!E.support(g).onCast);
 const t=table(),y=t.players[0];for(let k=0;k<10;k++)put(t,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'library');
 const g2=put(t,0,glacier,'hand');E.cast(t,0,g2.id);settle(t);
 assert.equal(g2.siegeMode,0,'a spell deck picks Temur');assert.ok(E.support(g2).onCast);assert.ok(!E.has(g2,'gy-lands'));
 const holl={name:'Hollowmurk Siege',type_line:'Enchantment',mana_cost:'{0}',oracle_text:'As this enchantment enters, choose Sultai or Abzan.\n• Sultai — Whenever a counter is put on a creature you control, draw a card. This ability triggers only once each turn.\n• Abzan — Whenever you attack, put a +1/+1 counter on target attacking creature. It gains menace until end of turn.'};
 auto(holl);
 const u=table(),z=u.players[0];const h=put(u,0,holl,'hand');E.cast(u,0,h.id);settle(u);assert.equal(h.siegeMode,0);
 const bear=put(u,0,creature('Bear','{2}',2,2));
 const grow={name:'Grow',type_line:'Instant',mana_cost:'{0}',oracle_text:'Put a +1/+1 counter on target creature.'};
 const n=z.hand.length;const g3=put(u,0,grow,'hand');E.cast(u,0,g3.id,bear.id);settle(u);assert.equal(z.hand.length,n+1,'first counter draws');
 const g4=put(u,0,grow,'hand');E.cast(u,0,g4.id,bear.id);settle(u);assert.equal(z.hand.length,n+1,'only once each turn');
}

// Lost in the Maze: X target creatures are tapped; the ones you don't control get a stun counter.
{
 const maze={name:'Lost in the Maze',type_line:'Enchantment',mana_cost:'{X}{U}{U}',oracle_text:'Flash\nWhen this enchantment enters, tap X target creatures. Put a stun counter on each of those creatures you don\'t control. (If a permanent with a stun counter would become untapped, remove one from it instead.)\nTapped creatures you control have hexproof.'};
 auto(maze);
 const s=table();for(let k=0;k<4;k++)put(s,0,island);
 const mine=put(s,0,creature('Bear','{2}',2,2)),ogre=put(s,1,creature('Ogre','{2}',3,3));
 const m=put(s,0,maze,'hand');E.cast(s,0,m.id,null,null,{x:2});
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){const pick=[ogre.id,mine.id].find(id=>s.pending.ids.includes(id));E.targetDone(s,0,pick??null);}else if(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));else both(s);}
 assert.ok(ogre.tapped&&mine.tapped,'both creatures are tapped');
 assert.equal(ogre.counters?.stun,1,'the opposing creature is stunned');assert.ok(!mine.counters?.stun,'yours is not');
}

// Carnage: the returned creature must attack and is sacrificed when it deals combat damage to a player.
{
 const carnage=creature('Carnage, Crimson Chaos','{0}',4,3,'Trample\nWhen Carnage enters, return target creature card with mana value 3 or less from your graveyard to the battlefield. It gains "This creature attacks each combat if able" and "When this creature deals combat damage to a player, sacrifice it."\nMayhem {B}{R}','Legendary Creature — Symbiote Villain');
 auto(carnage);
 const s=table(),x=s.players[0];const bear=put(s,0,creature('Bear','{2}',2,2),'graveyard');
 const c=put(s,0,carnage,'hand');E.cast(s,0,c.id);settle(s);
 const back=x.field.find(f=>f.id===bear.id);assert.ok(back,'the Bear returns');assert.ok(E.has(back,'must-attack'));
 back.sick=false;fight(s,[back.id]);while(s.stack.length)both(s);
 assert.ok(!x.field.some(f=>f.id===bear.id),'sacrificed after hitting');assert.ok(x.graveyard.some(f=>f.id===bear.id));
}

// Fblthp: an opponent dealt combat damage on your turn draws two; Fblthp shuffles into the library.
{
 const fb=creature('Fblthp, Impossibly Lost','{0}',1,1,"When one or more of your opponents are dealt combat damage during your turn, draw two cards. If your library has no cards in it, you win the game. Fblthp's owner shuffles him into their library. (If you draw from an empty library this way, you still win the game.)",'Legendary Creature — Homunculus');
 auto(fb);
 const s=table(),x=s.players[0];const f=put(s,0,fb);const bear=put(s,0,creature('Bear','{2}',2,2));
 const n=x.hand.length,lib=x.library.length;fight(s,[bear.id]);while(s.stack.length)both(s);
 assert.equal(x.hand.length,n+2);assert.ok(!x.field.includes(f));assert.equal(x.library.length,lib-2+1,'Fblthp is in the library');assert.ok(!s.result);
 const t=table(),y=t.players[0];y.library=y.library.slice(0,1);put(t,0,fb);const b2=put(t,0,creature('Bear','{2}',2,2));
 while(t.phase!=='attack')both(t);E.attack(t,0,[b2.id]);for(let k=0;k<40&&t.phase!=='main2'&&!t.result;k++){if(t.phase==='block')E.block(t,1,{});else both(t);}
 assert.equal(t.result?.winner,0,'an empty library wins');
}

// Orphans of the Wheat: tap creatures one at a time; it gets +1/+1 for each.
{
 const orph=creature('Orphans of the Wheat','{0}',2,1,'Whenever this creature attacks, tap any number of untapped creatures you control. This creature gets +1/+1 until end of turn for each creature tapped this way.','Creature — Human');
 auto(orph);
 const s=table();const o=put(s,0,orph);const a=put(s,0,creature('Elf','{1}',1,1)),b=put(s,0,creature('Elf','{1}',1,1));
 while(s.phase!=='attack')both(s);E.attack(s,0,[o.id]);
 for(let k=0;k<20&&s.stack.length&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[a.id]);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[b.id]);
 assert.ok(!s.pending,'no untapped creature is left to tap');
 assert.ok(a.tapped&&b.tapped);assert.equal(E.pw(o),4);assert.equal(E.tg(o),3);
}

// Key to the Side-Door: the discard must share a name with a legendary permanent you control.
{
 const key={name:'Key to the Side-Door',type_line:'Artifact',mana_cost:'{1}',oracle_text:'{2}, {T}: Target creature can\'t be blocked this turn.\n{1}, {T}, Discard a legendary card with the same name as a legendary permanent you control: Draw two cards.'};
 auto(key);
 const s=table(),x=s.players[0];put(s,0,forest);const k=put(s,0,key);const i=ab(k,/Discard a legendary/);
 const leg=creature('Rhonas','{2}',2,2,'','Legendary Creature — God');const other=creature('Hazoret','{2}',2,2,'','Legendary Creature — God');
 put(s,0,leg);put(s,0,other,'hand');
 assert.ok(!E.canActivate(s,0,k,i),'no matching legendary card');
 const dup=put(s,0,leg,'hand');assert.ok(E.canActivate(s,0,k,i),'a second Rhonas can be discarded');
}

// Command the Stage: returns at an upkeep after an opponent was dealt noncombat damage the turn before.
{
 const cmd={name:'Command the Stage',type_line:'Sorcery',mana_cost:'{2}{R}',oracle_text:'Create a 2/2 colorless Wizard Soldier creature token named Cadet, then put a +1/+1 counter on each other Wizard token you control.\nAt the beginning of each upkeep, if an opponent was dealt noncombat damage last turn, return this card from your graveyard to your hand.'};
 auto(cmd);
 const s=table(),x=s.players[0];const c=put(s,0,cmd,'graveyard');
 toUpkeep(s,1);assert.ok(x.graveyard.includes(c),'no damage: stays');
 const t=table(),y=t.players[0];const c2=put(t,0,cmd,'graveyard');const shock=put(t,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(t,0,shock.id,'player1');settle(t);toUpkeep(t,1);
 assert.ok(y.hand.some(h=>h.id===c2.id),'returns to hand');
}

// The Skullspore Nexus: one token sized by the total power of the nontoken creatures that died together.
{
 const nexus={name:'The Skullspore Nexus',type_line:'Legendary Artifact',mana_cost:'{6}{G}{G}',oracle_text:"This spell costs {X} less to cast, where X is the greatest power among creatures you control.\nWhenever one or more nontoken creatures you control die, create a green Fungus Dinosaur creature token with base power and toughness each equal to the total power of those creatures.\n{2}, {T}: Double target creature's power until end of turn."};
 auto(nexus);
 const s=table(),x=s.players[0];put(s,0,nexus);put(s,0,creature('Bear','{2}',2,2));put(s,0,creature('Ogre','{3}',3,3));
 const wrath=put(s,0,{name:'Wrath',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');E.cast(s,0,wrath.id);settle(s);
 const tokens=x.field.filter(f=>f.token&&/Fungus/.test(f.name));
 assert.equal(tokens.length,1,'one token');assert.equal(E.pw(tokens[0]),5);assert.equal(E.tg(tokens[0]),5);
}

// Talion: the chosen number matches an opponent's spell by mana value, power or toughness.
{
 const tal=creature('Talion, the Kindly Lord','{0}',3,4,'Flying\nAs Talion enters, choose a number between 1 and 10.\nWhenever an opponent casts a spell with mana value, power, or toughness equal to the chosen number, that player loses 2 life and you draw a card.','Legendary Creature — Faerie Noble');
 auto(tal);
 const s=table(),x=s.players[0],o=s.players[1];put(s,1,{...creature('Ogre','{2}{R}',3,3),cmc:3},'graveyard');put(s,1,{...creature('Giant','{2}{R}',4,4),cmc:3});
 const t=put(s,0,tal,'hand');E.cast(s,0,t.id);settle(s);assert.equal(t.b10Number,3,'the most common opposing mana value');
 for(let k=0;k<3;k++)put(s,1,mountain);
 const n=x.hand.length,life=o.life;s.priority=1;const brute=put(s,1,creature('Brute','{1}',3,1,'Flash'),'hand');E.cast(s,1,brute.id);
 for(let k=0;k<10&&s.stack.length;k++)both(s);
 assert.equal(o.life,life-2,'power 3 matches');assert.equal(x.hand.length,n+1);
}

console.log('deck-lab bot 10 ok');
