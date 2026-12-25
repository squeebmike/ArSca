import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bots: Standard card text, worker 5.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain'),island=land('Island','Island'),swamp=land('Swamp','Swamp'),plains=land('Plains','Plains');
const creature=(name,cost,p,t,text='',type='Creature — Elf')=>({name,type_line:type,mana_cost:cost,power:String(p),toughness:String(t),cmc:(cost.match(/\{/g)||[]).length,oracle_text:text});
function table(){
 const deck=l=>Array.from({length:60},()=>l);const s=E.create([deck(forest),deck(mountain)],{mode:'bot',random:()=>.4});E.keep(s,0);
 for(const x of s.players){x.hand=[];x.field=[];x.library=x.library.slice(0,20);}
 s.phase='main1';s.active=0;s.priority=0;return s;
}
let serial=0;
const put=(s,p,c,zone='field',extra={})=>{const card={...E.clone(c),id:'t'+(++serial),owner:p,tapped:false,sick:false,damage:0,boost:0,...extra};s.players[p][zone].push(card);return card;};
const both=s=>{E.pass(s,s.priority);E.pass(s,s.priority);};
const settle=s=>{for(let i=0;i<20&&s.stack.length&&!s.pending;i++)both(s);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const elf=(n='Elf',p=2,t=2)=>creature(n,'{1}{G}',p,t);
const toEnd=s=>{s.phase='main2';both(s);settle(s);};
const toUpkeep=s=>{s.active=s.priority=1;s.phase='end';both(s);if(!s.pending)both(s);settle(s);};
const toBeginCombat=s=>{both(s);settle(s);};

const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};

// Troyan, Gutsy Explorer: its {G}{U} pays only for spells with mana value 5 or more or with {X}.
{
 const troyan=creature('Troyan, Gutsy Explorer','{1}{G}{U}',1,3,'{T}: Add {G}{U}. Spend this mana only to cast spells with mana value 5 or greater or spells with {X} in their mana costs.\n{U}, {T}: Draw a card, then discard a card.','Legendary Creature — Vedalken Scout');
 auto(troyan);
 const s=table(),x=s.players[0];put(s,0,troyan);
 const big=put(s,0,{...creature('Big','{3}{G}{U}',5,5),cmc:5},'hand'),small=put(s,0,creature('Small','{G}{U}',2,2),'hand'),hydra=put(s,0,{...creature('Hydra','{X}{G}{U}',0,0),cmc:2},'hand');
 assert.ok(E.payment(x,'{G}{U}{for:'+big.id+'}'),'pays for a five-drop');
 assert.ok(E.payment(x,'{G}{U}{for:'+hydra.id+'}'),'pays for an X spell');
 assert.equal(E.payment(x,'{G}{U}{for:'+small.id+'}'),null,'not for a two-drop');
}

// Faunsbane Troll: sacrifice an Aura attached to it to fight; the loser is exiled.
{
 const troll=creature('Faunsbane Troll','{2}{B}{G}',4,4,"When CARDNAME enters, create a Monster Role token attached to it.\n{1}, Sacrifice an Aura attached to CARDNAME: CARDNAME fights target creature you don't control. If that creature would die this turn, exile it instead. Activate only as a sorcery.",'Creature — Troll');
 auto(troll);
 const s=table(),x=s.players[0],y=s.players[1];const t=put(s,0,troll);put(s,0,forest);
 const loose=put(s,0,aura('Loose Aura','Enchanted creature gets +1/+1.'));const foe=put(s,1,creature('Foe','{2}',3,3));
 const i=ab(t,/fights/);assert.ok(i>=0);
assert.throws(()=>E.activate(s,0,t.id,i,foe.id),'an Aura on nothing else is not a cost');
 const mine=put(s,0,aura('Monster Role','Enchanted creature gets +1/+1.'),'field',{attachedTo:t.id});
 E.activate(s,0,t.id,i,foe.id);assert.deepEqual(s.pending?.ids,[mine.id]);E.lookDone(s,0,[mine.id]);settle(s);
 assert.ok(!x.field.includes(mine),'the attached Aura is sacrificed');assert.ok(x.field.includes(loose));
 assert.ok(y.exile.some(c=>c.id===foe.id),'the Foe is exiled');assert.equal(t.damage,3);
}

// Winter, Cursed Rider: exhaust, exiling X artifact cards from the graveyard for -X/-X.
{
 const winter=creature('Winter, Cursed Rider','{U}{B}',3,2,'Ward—Pay 2 life.\nArtifacts you control have "Ward—Pay 2 life."\nExhaust — {2}{U}{B}, {T}, Exile X artifact cards from your graveyard: Each other nonartifact creature gets -X/-X until end of turn. (Activate each exhaust ability only once.)','Legendary Creature — Human Warlock');
 auto(winter);
 const s=table(),x=s.players[0],y=s.players[1];const w=put(s,0,winter);for(const l of [island,swamp,forest,forest])put(s,0,l);
 const relic={name:'Relic',type_line:'Artifact',mana_cost:'{1}',oracle_text:''};
 const r1=put(s,0,relic,'graveyard'),r2=put(s,0,relic,'graveyard');put(s,0,creature('Dead','{1}',1,1),'graveyard');put(s,0,relic,'graveyard');
 const foe=put(s,1,creature('Foe','{3}',3,3)),bot=put(s,0,{...creature('Bot','{2}',2,2,'','Artifact Creature — Robot')}),pal=put(s,0,creature('Pal','{1}',2,2));
 const i=ab(w,/Exhaust/);assert.ok(i>=0);
 E.activate(s,0,w.id,i,null,null,null,2);assert.equal(s.pending?.mode,'activationSelection');assert.equal(s.pending.n,2);assert.equal(s.pending.ids.length,3,'only artifact cards');
 E.lookDone(s,0,[r1.id,r2.id]);settle(s);
 assert.equal(x.graveyard.filter(c=>c.name==='Relic').length,1);assert.ok(x.exile.some(c=>c.id===r1.id));
 assert.equal(E.pw(foe),1);assert.ok(x.field.includes(bot),'artifact creatures are spared');assert.ok(!x.field.includes(pal),'the 2/2 dies');assert.equal(E.pw(w),3,'Winter is spared');
}

// Bioengineered Future: creatures enter with a counter for each land that entered this turn.
{
 const fut={name:'Bioengineered Future',type_line:'Enchantment',mana_cost:'{1}{G}{G}',oracle_text:'When CARDNAME enters, create a Lander token.\nEach creature you control enters with an additional +1/+1 counter on it for each land that entered the battlefield under your control this turn.'};
 auto(fut);
 const s=table(),x=s.players[0];put(s,0,fut);const f=put(s,0,forest,'hand');E.land(s,0,f.id);settle(s);
 put(s,0,forest);const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');E.cast(s,0,bear.id);settle(s);
 assert.equal(bear.counters?.['+1/+1'],1);
}

// Satoru, the Infiltrator: draw when a nontoken creature enters without being cast for mana.
{
 const satoru=creature('Satoru, the Infiltrator','{U}{B}',2,3,'Menace\nWhenever CARDNAME and/or one or more other nontoken creatures you control enter, if none of them were cast or no mana was spent to cast them, draw a card.','Legendary Creature — Human Ninja Rogue');
 auto(satoru);
 const s=table(),x=s.players[0];put(s,0,satoru);put(s,0,forest);put(s,0,forest);put(s,0,swamp);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');let hand=x.hand.length;
 E.cast(s,0,bear.id);settle(s);assert.equal(x.hand.length,hand-1,'a cast creature draws nothing');
 const ghost=put(s,0,creature('Ghost','{3}',1,1),'graveyard');hand=x.hand.length;
 const rez={name:'Rez',type_line:'Sorcery',mana_cost:'{B}',oracle_text:'Return target creature card from your graveyard to the battlefield.'};
 const r=put(s,0,rez,'hand');E.cast(s,0,r.id,ghost.id);settle(s);
 assert.ok(x.field.some(c=>c.id===ghost.id));assert.equal(x.hand.length,hand+1,'reanimating draws a card');assert.equal(x.graveyard.length,1);
}

// Secluded Starforge: tap X untapped artifacts for +X/+0.
{
 const forge={name:'Secluded Starforge',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {C}.\n{2}, {T}, Tap X untapped artifacts you control: Target creature gets +X/+0 until end of turn. Activate only as a sorcery.\n{5}, {T}: Create a 2/2 colorless Robot artifact creature token.'};
 auto(forge);
 const s=table(),x=s.players[0];const f=put(s,0,forge);put(s,0,forest);put(s,0,forest);
 const relic={name:'Relic',type_line:'Artifact',mana_cost:'{1}',oracle_text:''};
 const a1=put(s,0,relic),a2=put(s,0,relic);put(s,0,relic,'field',{tapped:true});const bear=put(s,0,creature('Bear','{1}{G}',2,2));
 const i=ab(f,/Tap X untapped/);assert.ok(i>=0);
 E.activate(s,0,f.id,i,bear.id,null,null,2);assert.equal(s.pending?.mode,'activationSelection');assert.equal(s.pending.ids.length,2);
 E.lookDone(s,0,[a1.id,a2.id]);settle(s);
 assert.ok(a1.tapped&&a2.tapped&&f.tapped);assert.equal(E.pw(bear),4);
}

// Elven Passage: the fetched land enters untapped when there is an Elf to behold.
{
 const passage={name:'Elven Passage',type_line:'Land',mana_cost:'',oracle_text:'{T}, Pay 1 life, Sacrifice CARDNAME: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. You may behold an Elf. If you do, untap that land. (To behold an Elf, choose an Elf you control or reveal an Elf card from your hand.)'};
 auto(passage);
 for(const elfThere of [true,false]){
  const s=table(),x=s.players[0];const pa=put(s,0,passage);if(elfThere)put(s,0,elf('Scout'),'hand');
  E.activate(s,0,pa.id,ab(pa,/Search/));settle(s);if(s.pending?.ids)E.lookDone(s,0,[s.pending.ids[0]]);settle(s);
  const fetched=x.field.filter(c=>c.name==='Forest');assert.equal(fetched.length,1);
  assert.equal(fetched[0].tapped,!elfThere,elfThere?'an Elf in hand untaps the land':'no Elf: it stays tapped');assert.equal(x.life,19);
 }
}

// Demonic Junker (approximation): destroys up to one creature an opponent controls.
{
 const junker={name:'Demonic Junker',type_line:'Artifact — Vehicle',mana_cost:'{6}{B}',power:'7',toughness:'7',oracle_text:'Affinity for artifacts\nWhen CARDNAME enters, for each player, destroy up to one target creature that player controls. If a creature you controlled was destroyed this way, put two +1/+1 counters on CARDNAME.\nCrew 2'};
 auto(junker);assert.match(String(JSON.stringify(E.support(junker))),/creature-opp/);
}

// Federation: Saavik and Starfleet Academy count creature types among non-Borg creatures you control.
{
 const saavik=creature('Saavik, Stoic Student','{4}{W}',3,3,'Flash\nFederation — When CARDNAME enters, she deals X damage to target attacking or blocking creature an opponent controls, where X is the number of creature types among non-Borg creatures you control.','Legendary Creature — Vulcan Advisor');
 auto(saavik);assert.match(JSON.stringify(E.support(saavik)),/federation-types/);assert.match(JSON.stringify(E.support(saavik)),/creature-combat/);
 const academy={name:'Starfleet Academy',type_line:'Legendary Land',mana_cost:'',oracle_text:'{T}: Add {C}.\nFederation — {5}, {T}: Choose a color. Add an amount of mana of that color equal to the number of creature types among non-Borg creatures you control.'};
 auto(academy);
 const s=table(),x=s.players[0];const ac=put(s,0,academy);for(let k=0;k<5;k++)put(s,0,forest);
 put(s,0,creature('Guard','{1}',1,1,'','Creature — Human Soldier'));put(s,0,creature('Sage','{1}',1,1,'','Creature — Elf Druid'));put(s,0,creature('Pal','{1}',1,1,'','Creature — Human'));put(s,0,creature('Drone','{1}',1,1,'','Creature — Borg Drone'));
 E.activate(s,0,ac.id,ab(ac,/Choose a color/));settle(s);if(s.pending?.ids)E.lookDone(s,0,['G']);settle(s);
 assert.equal((x.pool||[]).filter(u=>u.cols.join('')==='G').length,4,'Human, Soldier, Elf and Druid; the Borg Drone does not count');
}

// Rat King, Verminister: sacrifice three Rats to return a creature card and every card with its name, tapped.
{
 const king=creature('Rat King, Verminister','{1}{B}',2,2,'Disappear — At the beginning of your end step, if a permanent left the battlefield under your control this turn, create a 1/1 black Rat creature token and put a +1/+1 counter on CARDNAME.\n{T}, Sacrifice three Rats: Return target creature card and all other cards with the same name as that card from your graveyard to the battlefield tapped.','Legendary Creature — Rat Avatar');
 auto(king);
 const s=table(),x=s.players[0];const k=put(s,0,king);const rats=[1,2,3].map(n=>put(s,0,creature('Rat '+n,'{B}',1,1,'','Creature — Rat')));
 const g1=put(s,0,creature('Golem','{4}',4,4),'graveyard'),g2=put(s,0,creature('Golem','{4}',4,4),'graveyard'),other=put(s,0,creature('Other','{2}',2,2),'graveyard');
 E.activate(s,0,k.id,ab(k,/Sacrifice three Rats/),g1.id);if(s.pending?.mode==='activationSelection')E.lookDone(s,0,rats.map(r=>r.id));settle(s);
 assert.ok(x.field.some(c=>c.id===g1.id)&&x.field.some(c=>c.id===g2.id),'both Golems return');assert.ok(x.field.find(c=>c.id===g2.id).tapped);
 assert.ok(x.graveyard.some(c=>c.id===other.id),'other cards stay');assert.ok(rats.every(r=>!x.field.includes(r)));
}

// Powerful Broker: one more counter of each kind on the target.
{
 const broker=creature('Powerful Broker','{2}{G}',2,3,'{T}: For each kind of counter on target permanent or player, give that permanent or player another counter of that kind. Activate only as a sorcery.','Creature — Human Villain');
 auto(broker);
 const s=table();const b=put(s,0,broker);const pal=put(s,0,creature('Pal','{1}',1,1),'field',{counters:{'+1/+1':2,shield:1}});
 E.activate(s,0,b.id,ab(b,/each kind of counter/),pal.id);settle(s);
 assert.equal(pal.counters['+1/+1'],3);assert.equal(pal.counters.shield,2);
}

// Serah Farron: only the first legendary creature spell each turn costs {2} less.
{
 const serah=creature('Serah Farron','{1}{G}{W}',2,2,'The first legendary creature spell you cast each turn costs {2} less to cast.','Legendary Creature — Human Citizen');
 auto(serah);
 const s=table(),x=s.players[0];put(s,0,serah);for(let k=0;k<2;k++)put(s,0,forest);
 const plain=put(s,0,creature('Plain','{2}{G}',3,3),'hand'),hero=put(s,0,creature('Hero','{2}{G}',3,3,'','Legendary Creature — Elf'),'hand');
 assert.equal(E.costFor(s,0,plain),'{2}{G}');assert.equal(E.costFor(s,0,hero),'{G}');
 E.cast(s,0,hero.id);settle(s);const hero2=put(s,0,creature('Hero Two','{2}{G}',3,3,'','Legendary Creature — Elf'),'hand');
 assert.equal(E.costFor(s,0,hero2),'{2}{G}','the second one pays full');
}

// Bespoke Battlegarb: celebration attaches it at the beginning of combat.
{
 const garb={name:'Bespoke Battlegarb',type_line:'Artifact — Equipment',mana_cost:'{1}{R}',oracle_text:'Equipped creature gets +2/+0.\nCelebration — At the beginning of combat on your turn, if two or more nonland permanents entered the battlefield under your control this turn, attach CARDNAME to up to one target creature you control.\nEquip {2}'};
 auto(garb);
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,forest);put(s,0,forest);put(s,0,forest);const g=put(s,0,garb,'hand');E.cast(s,0,g.id);settle(s);
 const bear=put(s,0,creature('Bear','{1}{G}',2,2),'hand');E.cast(s,0,bear.id);settle(s);
 const gear=x.field.find(c=>c.name==='Bespoke Battlegarb');assert.ok(!gear.attachedTo);
 both(s);settle(s);if(s.pending?.ids)E.targetDone?.(s,0,bear.id);settle(s);
 assert.equal(gear.attachedTo,bear.id);assert.equal(E.pw(bear),4);
}

// Wildgrowth Archaic: creature spells enter with a counter per color spent.
{
 const arch=creature('Wildgrowth Archaic','{2/G}{2/G}',0,0,'Reach, trample\nConverge — CARDNAME enters with a +1/+1 counter on it for each color of mana spent to cast it.\nWhenever you cast a creature spell, that creature enters with X additional +1/+1 counters on it, where X is the number of colors of mana spent to cast it.','Creature — Avatar');
 auto(arch);
 const s=table();put(s,0,arch);put(s,0,forest);put(s,0,island);put(s,0,mountain);
 const duo=put(s,0,creature('Duo','{1}{G}{U}',2,2),'hand');E.cast(s,0,duo.id);settle(s);
 assert.equal(duo.counters?.['+1/+1'],3,'green, blue and red were spent');
}

console.log('deck-lab bot 5 ok');
