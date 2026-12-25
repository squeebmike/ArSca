import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 8: more Standard card text.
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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};

// Sephiroth: the fourth resolution transforms it; the back face's emblem drains whenever a creature dies.
{
 const seph={name:'Sephiroth, Fabled SOLDIER // Sephiroth, One-Winged Angel',layout:'transform',type_line:'Legendary Creature — Human Avatar Soldier // Legendary Creature — Angel Nightmare Avatar',mana_cost:'{2}{B}',cmc:3,power:'3',toughness:'3',
  card_faces:[{name:'Sephiroth, Fabled SOLDIER',type_line:'Legendary Creature — Human Avatar Soldier',mana_cost:'{2}{B}',power:'3',toughness:'3',oracle_text:'Whenever Sephiroth enters or attacks, you may sacrifice another creature. If you do, draw a card.\nWhenever another creature dies, target opponent loses 1 life and you gain 1 life. If this is the fourth time this ability has resolved this turn, transform Sephiroth.'},
   {name:'Sephiroth, One-Winged Angel',type_line:'Legendary Creature — Angel Nightmare Avatar',mana_cost:'',power:'5',toughness:'5',oracle_text:'Flying\nSuper Nova — As this creature transforms into Sephiroth, One-Winged Angel, you get an emblem with "Whenever a creature dies, target opponent loses 1 life and you gain 1 life."\nWhenever Sephiroth attacks, you may sacrifice any number of other creatures. If you do, draw that many cards.'}]};
 auto(seph);
 const s=table(),x=s.players[0],o=s.players[1];const c=put(s,0,seph);
 for(let k=0;k<4;k++){const v=put(s,1,creature('Bear'+k,'{1}{G}',2,2));v.damage=5;E.check(s);while(s.stack.length)both(s);}
 assert.equal(o.life,16,'four drains');assert.equal(x.life,24);
 assert.equal(c.face,1,'transformed on the fourth resolution');
 assert((x.emblems||[]).some(e=>e.diesEffects),'gets the emblem');
 const v=put(s,1,creature('Late Bear','{1}{G}',2,2));v.damage=5;E.check(s);while(s.stack.length)both(s);
 assert.equal(o.life,15,'the emblem drains');
 // Attack: sacrifice two other creatures, draw two.
 const a=put(s,0,creature('Fodder A','{1}',1,1)),b=put(s,0,creature('Fodder B','{1}',1,1));c.sick=false;s.mode='human';
 const hand=x.hand.length;while(s.phase!=='attack')both(s);E.attack(s,0,[c.id]);
 for(let k=0;k<10&&!s.pending;k++)both(s);
 assert.equal(s.pending?.choice?.t,'sacAnyDraw');E.lookDone(s,0,[a.id]);E.lookDone(s,0,[b.id]);
 assert(!x.field.includes(a)&&!x.field.includes(b));assert.equal(x.hand.length,hand+2);
}

// Terrapact Intimidator: the targeted opponent picks Landers for you or counters on it (the bot lets you have the Landers).
{
 const ti={name:'Terrapact Intimidator',type_line:'Creature — Kavu Scout',mana_cost:'{1}{R}',cmc:2,power:'2',toughness:'2',oracle_text:'When this creature enters, target opponent may have you create two Lander tokens. If they don\'t, put two +1/+1 counters on this creature. (A Lander token is an artifact with "{2}, {T}, Sacrifice this token: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.")'};
 auto(ti);
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);const c=put(s,0,ti,'hand');
 E.cast(s,0,c.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.equal(x.field.filter(f=>/Lander/.test(f.name)).length,2,'two Landers');assert(!c.counters?.['+1/+1']);
 const t=table(),y=t.players[0];t.mode='human';put(t,0,mountain);put(t,0,mountain);const d=put(t,0,ti,'hand');
 E.cast(t,0,d.id);for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,'player1');else if(t.pending?.choice?.t==='opponentMay')E.lookDone(t,1,['no']);else both(t);}
 assert.equal(d.counters?.['+1/+1'],2,'counters instead');assert(!y.field.some(f=>/Lander/.test(f.name)));
}

// Turncoat Kunoichi: the creature returns when it leaves, unless its sneak cost was paid.
{
 const plains=land('Plains','Plains'),swamp=land('Swamp','Swamp');
 const tk={name:'Turncoat Kunoichi',type_line:'Creature — Mutant Ninja Fox',mana_cost:'{2}{W}',cmc:3,power:'3',toughness:'2',keywords:['Sneak'],oracle_text:"Sneak {2}{W}{B} (You may cast this spell for {2}{W}{B} if you also return an unblocked attacker you control to hand during the declare blockers step. It enters tapped and attacking.)\nWhen this creature enters, choose target creature an opponent controls. Exile that creature until this creature leaves the battlefield. If this creature's sneak cost was paid, instead exile the chosen creature."};
 auto(tk);
 const s=table(),o=s.players[1];for(const l of [plains,plains,plains])put(s,0,l);const v=put(s,1,creature('Victim','{2}',2,2));const c=put(s,0,tk,'hand');
 E.cast(s,0,c.id);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,v.id);else both(s);}
 assert(o.exile.includes(v),'exiled');assert.equal(v.heldBy,c.id);
 const t=table(),y=t.players[1];for(const l of [plains,plains,plains,swamp])put(t,0,l);
 const w=put(t,1,creature('Victim','{2}',2,2)),scout=put(t,0,creature('Scout','{1}',1,1)),d=put(t,0,tk,'hand');
 t.attackers=[scout.id];t.defOf={[scout.id]:1};t.blocks={};t.phase='block-priority';
 E.cast(t,0,d.id,null,null,{sneak:scout.id});for(let k=0;k<8&&(t.stack.length||t.pending);k++){if(t.pending?.kind==='target')E.targetDone(t,0,w.id);else both(t);}
 assert(y.exile.includes(w),'exiled for good');assert(!w.heldBy,'not linked to Kunoichi');
}

// Tom, Bert, and William: they die and come back as a noncreature artifact.
{
 const tbw={name:'Tom, Bert, and William',type_line:'Legendary Creature — Troll',mana_cost:'{3}{B}{G}',cmc:5,power:'6',toughness:'6',oracle_text:"{1}, Sacrifice another creature: Draw cards equal to the sacrificed creature's power, then discard a card.\nWhen Tom, Bert, and William die, if they were a creature, return them to the battlefield. They're an artifact. (They're no longer a creature.)"};
 auto(tbw);
 const s=table(),x=s.players[0];const c=put(s,0,tbw);c.damage=6;E.check(s);while(s.stack.length)both(s);
 assert(x.field.includes(c),'back on the battlefield');assert(!E.isCreature(c));assert(c.enduringArtifact,'it is an artifact');
}

// Maze's End: fetch a Gate (the land returns to hand as the ability resolves); ten different Gates win.
{
 const maze={name:"Maze's End",type_line:'Land',mana_cost:'',oracle_text:"This land enters tapped.\n{T}: Add {C}.\n{3}, {T}, Return this land to its owner's hand: Search your library for a Gate card, put it onto the battlefield, then shuffle. If you control ten or more Gates with different names, you win the game."};
 auto(maze);
 const gate=n=>({name:n+' Gate',type_line:'Land — Gate',mana_cost:'',oracle_text:'{T}: Add {C}.'});
 const s=table(),x=s.players[0];for(let k=0;k<3;k++)put(s,0,forest);const m=put(s,0,maze);
 for(let k=0;k<9;k++)put(s,0,gate('G'+k),'field',{tapped:true});put(s,0,gate('Last'),'library');
 E.activate(s,0,m.id,ab(m,/Gate card/));for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='look')E.lookDone(s,0,[s.pending.ids.find(id=>x.library.find(c=>c.id===id)?.name==='Last Gate')||s.pending.ids[0]]);else both(s);}
 assert(x.hand.includes(m),"Maze's End returns to hand");assert(x.field.some(c=>c.name==='Last Gate'));
 assert.equal(s.result?.winner,0,'ten Gates win');
}

// Survey Mechan: 3 damage to any target, and the targeted player draws three and gains 3 life; cheaper per differently named land.
{
 const sm={name:'Survey Mechan',type_line:'Artifact Creature — Robot',mana_cost:'{4}',cmc:4,power:'1',toughness:'3',oracle_text:'Flying\nHexproof\n{10}, Sacrifice this creature: It deals 3 damage to any target. Target player draws three cards and gains 3 life. This ability costs {X} less to activate, where X is the number of differently named lands you control.'};
 auto(sm);
 const s=table(),x=s.players[0],o=s.players[1];for(let k=0;k<5;k++)put(s,0,{name:'Wild Field '+k,type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {G}.'});
 const c=put(s,0,sm);const hand=x.hand.length;
 E.activate(s,0,c.id,0,['player1','player0']);while(s.stack.length)both(s);
 assert.equal(o.life,17);assert.equal(x.life,23);assert.equal(x.hand.length,hand+3);assert(!x.field.includes(c));
}

// Memorial Vault: exile one plus the sacrificed artifact's mana value; those cards are playable this turn.
{
 const mv={name:'Memorial Vault',type_line:'Artifact',mana_cost:'{3}{R}',cmc:4,oracle_text:'{T}, Sacrifice another artifact: Exile the top X cards of your library, where X is one plus the mana value of the sacrificed artifact. You may play those cards this turn.'};
 auto(mv);
 const s=table(),x=s.players[0];const v=put(s,0,mv),rock=put(s,0,{name:'Old Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''});
 const lib=x.library.length;E.activate(s,0,v.id,0,null,null,rock.id);while(s.stack.length)both(s);
 assert(!x.field.includes(rock));assert.equal(x.library.length,lib-3,'three cards exiled');assert.equal(x.exile.length,3);
}

// Spinneret and Spiderling: dealing 4 or more damage at once exiles the top card to play; 3 damage does nothing.
{
 const sp={name:'Spinneret and Spiderling',type_line:'Legendary Creature — Spider Human Hero',mana_cost:'{R}',cmc:1,power:'1',toughness:'1',oracle_text:'Whenever you attack with two or more Spiders, put a +1/+1 counter on Spinneret and Spiderling.\nWhenever Spinneret and Spiderling deals 4 or more damage, exile the top card of your library. Until the end of your next turn, you may play that card.'};
 auto(sp);
 for(const [power,hit] of [[3,false],[4,true]]){
  const s=table(),x=s.players[0];const c=put(s,0,sp,'field',{counters:{'+1/+1':power-1}});
  fight(s,[c.id]);while(s.stack.length)both(s);
  assert.equal(s.players[1].life,20-power);assert.equal(x.exile.length,hit?1:0,power+' damage');
 }
}

// Subterranean Schooner: the creature that crewed it explores when it attacks.
{
 const sch={name:'Subterranean Schooner',type_line:'Artifact — Vehicle',mana_cost:'{1}{U}',cmc:2,power:'3',toughness:'4',oracle_text:'Whenever this Vehicle attacks, target creature that crewed it this turn explores. (Reveal the top card of your library. Put that card into your hand if it\'s a land. Otherwise, put a +1/+1 counter on that creature, then put the card back or put it into your graveyard.)\nCrew 1'};
 auto(sch);
 const s=table(),x=s.players[0];const v=put(s,0,sch),pilot=put(s,0,creature('Pilot','{1}',1,1)),other=put(s,0,creature('Other','{1}',1,1));
 x.library.unshift(put(s,0,creature('Top Bear','{1}{G}',2,2),'library'));x.library.pop();
 E.crew(s,0,v.id,[pilot.id]);while(s.phase!=="attack")both(s);E.attack(s,0,[v.id]);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert.deepEqual(s.pending.ids,[pilot.id],'only the crewer');E.targetDone(s,0,pilot.id);}else if(s.pending?.kind==='look')E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.equal(pilot.counters?.['+1/+1'],1,'the crewer explored');assert(!other.counters?.['+1/+1']);
}

// Dragonbroods' Relic: the all-colors Reliquary Dragon token has flying, lifelink and an enters trigger.
{
 const rel={name:"Dragonbroods' Relic",type_line:'Artifact',mana_cost:'{1}{G}',cmc:2,oracle_text:"{T}, Tap an untapped creature you control: Add one mana of any color.\n{3}{W}{U}{B}{R}{G}, Sacrifice this artifact: Create a 4/4 Dragon creature token named Reliquary Dragon that's all colors. It has flying, lifelink, and \"When this token enters, it deals 3 damage to any target.\" Activate only as a sorcery."};
 auto(rel);
 const s=table(),x=s.players[0];for(const l of [land('Plains','Plains'),island,land('Swamp','Swamp'),mountain,forest,forest,forest,forest])put(s,0,l);
 const r=put(s,0,rel);E.activate(s,0,r.id,ab(r,/Reliquary/));
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 const d=x.field.find(c=>c.name==='Reliquary Dragon');assert(d,'token made');assert(E.has(d,'flying')&&E.has(d,'lifelink'));
 assert.equal(s.players[1].life,17,'enters trigger');
}

// Rotisserie Elemental: a skewer counter on each hit; sacrifice it to exile that many cards to play this turn.
{
 const re={name:'Rotisserie Elemental',type_line:'Creature — Elemental',mana_cost:'{R}',cmc:1,power:'1',toughness:'1',oracle_text:'Menace\nWhenever this creature deals combat damage to a player, put a skewer counter on this creature. Then you may sacrifice it. If you do, exile the top X cards of your library, where X is the number of skewer counters on this creature. You may play those cards this turn.'};
 auto(re);
 const s=table(),x=s.players[0];s.mode='human';const c=put(s,0,re,'field',{counters:{skewer:2}});
 fight(s,[c.id]);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,[s.pending.ids.find(id=>id!=='decline')]);else both(s);}
 assert(!x.field.includes(c),'sacrificed');assert.equal(x.exile.length,3,'three skewer counters, three cards');
}

// Magmatic Galleon: excess noncombat damage to an opponent's creature makes a Treasure.
{
 const mg={name:'Magmatic Galleon',type_line:'Artifact — Vehicle',mana_cost:'{3}{R}{R}',cmc:5,power:'5',toughness:'5',oracle_text:'When this Vehicle enters, it deals 5 damage to target creature an opponent controls.\nWhenever one or more creatures your opponents control are dealt excess noncombat damage, create a Treasure token.\nCrew 2'};
 auto(mg);
 for(const [tough,treasure] of [[6,0],[2,1]]){
  const s=table(),x=s.players[0];for(let k=0;k<5;k++)put(s,0,mountain);const v=put(s,1,creature('Target','{2}',2,tough));const c=put(s,0,mg,'hand');
  E.cast(s,0,c.id);for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,v.id);else both(s);}
  assert.equal(x.field.filter(f=>f.name==='Treasure').length,treasure,'toughness '+tough);
 }
}

// Jackdaw Savior: when a flyer of yours dies, return a creature card with lesser mana value.
{
 const js={name:'Jackdaw Savior',type_line:'Creature — Bird Cleric',mana_cost:'{2}{W}',cmc:3,power:'3',toughness:'1',oracle_text:'Flying\nWhenever this creature or another creature you control with flying dies, return another target creature card with lesser mana value from your graveyard to the battlefield.'};
 auto(js);
 const s=table(),x=s.players[0];put(s,0,js);const bird=put(s,0,{...creature('Big Bird','{3}{W}',2,2,'Flying','Creature — Bird'),cmc:4});
 const small=put(s,0,creature('Small','{1}{W}',1,1),'graveyard'),big=put(s,0,{...creature('Huge','{4}{W}{W}',5,5),cmc:6},'graveyard');
 bird.damage=2;E.check(s);for(let k=0;k<8&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target'){assert(!s.pending.ids.includes(big.id));E.targetDone(s,0,small.id);}else both(s);}
 assert(x.field.some(c=>c.name==='Small'),'returned');assert(x.graveyard.some(c=>c.name==='Huge'));
 const t=table(),y=t.players[0];put(t,0,js);const ground=put(t,0,creature('Walker','{3}',3,3));put(t,0,creature('Small','{1}',1,1),'graveyard');
 ground.damage=3;E.check(t);while(t.stack.length||t.pending){if(t.pending)break;both(t);}
 assert(!y.field.some(c=>c.name==='Small'),'no flying, no trigger');
}

console.log('deck-lab bot 8 ok');
