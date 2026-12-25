import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 17: mana-lane Standard card text.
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

const drain=s=>{for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.[0]??null);else if(s.pending)E.lookDone(s,s.pending.controller??0,s.pending.ids?.slice(0,s.pending.n||1)||[]);else both(s);}};
const art=(name,cost,text,type='Artifact',extra={})=>({name,type_line:type,mana_cost:cost,oracle_text:text,...extra});

// Deep Space 9: exile the top four; the permanent cards among them enter, the rest stay exiled.
{
 const ds9=art('Deep Space 9','{9}',"When Deep Space 9 enters and at the beginning of your upkeep, exile the top four cards of your library. Put all permanent cards exiled this way onto the battlefield.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery.)\n9+ | Creatures you control get +3/+3.",'Legendary Artifact — Spacecraft',{keywords:['Station']});
 auto(ds9);
 const s=table(),x=s.players[0];put(s,0,ds9);
 const bolt={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'};
 x.library=[E.clone(bolt),E.clone(creature('Bear','{1}{G}',2,2)),E.clone(forest),E.clone(art('Rock','{1}','')),E.clone(island)].map((c,i)=>({...c,id:'lib'+i,owner:0}));
 toUpkeep(s,0);
 assert(x.field.some(c=>c.name==='Bear')&&x.field.some(c=>c.name==='Forest')&&x.field.some(c=>c.name==='Rock'),'permanents enter');
 assert(x.exile.some(c=>c.name==='Shock'),'the instant stays exiled');
}

// U.S.S. Enterprise-D: only the first charge counters each turn exile a card to play.
{
 const ship=art('U.S.S. Enterprise-D, Galaxy-Class','{3}',"Whenever one or more charge counters are put on U.S.S. Enterprise-D for the first time each turn, exile the top card of your library. You may play that card this turn.\nStation (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 7+.)\n7+ | Flying, vigilance",'Legendary Artifact — Spacecraft',{keywords:['Station'],power:'4',toughness:'5'});
 auto(ship);
 const s=table(),x=s.players[0];const e=put(s,0,ship),a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1));
 const before=x.exile.length;
 E.station(s,0,e.id,a.id);while(s.stack.length)both(s);
 assert.equal(e.counters.charge,1);assert.equal(x.exile.length,before+1,'first counters exile a card');
 E.station(s,0,e.id,b.id);while(s.stack.length)both(s);
 assert.equal(e.counters.charge,2);assert.equal(x.exile.length,before+1,'not again this turn');
}

// Entropic Battlecruiser: each opponent discards; one who can't loses 3 life.
{
 const bc=art('Entropic Battlecruiser','{3}{B}',"Station (Tap another creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery. It's an artifact creature at 8+.)\n1+ | Whenever an opponent discards a card, they lose 3 life.\n8+ | Flying, deathtouch\nWhenever this Spacecraft attacks, each opponent discards a card. Each opponent who can't loses 3 life.",'Artifact — Spacecraft',{keywords:['Station'],power:'3',toughness:'10'});
 auto(bc);
 const s=table(),y=s.players[1];const ship=put(s,0,bc,'field',{counters:{charge:8}});
 fight(s,[ship.id]);settle(s);
 assert.equal(y.life,20-3-3,'no card to discard: 3 life, plus 3 combat damage');
 const t=table(),z=t.players[1];const ship2=put(t,0,bc,'field',{counters:{charge:8}});put(t,1,forest,'hand');
 fight(t,[ship2.id]);settle(t);
 assert.equal(z.hand.length,0);assert.equal(z.life,20-3-3,'discarding triggers the 1+ ability instead');
}

// Marina Vendrell's Grimoire: lose life, discard that many; an empty hand loses the game.
{
 const mg=art("Marina Vendrell's Grimoire",'{5}{U}',"When Marina Vendrell's Grimoire enters, if you cast it, draw five cards.\nYou have no maximum hand size and don't lose the game for having 0 or less life.\nWhenever you gain life, draw that many cards.\nWhenever you lose life, discard that many cards. Then if you have no cards in hand, you lose the game.",'Legendary Artifact — Book');
 auto(mg);
 const s=table(),x=s.players[0];put(s,0,mg);put(s,0,mountain);
 const pain=put(s,0,{name:'Pain',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'You lose 2 life.'},'hand');put(s,0,forest,'hand');put(s,0,island,'hand');put(s,0,island,'hand');
 E.cast(s,0,pain.id);drain(s);
 assert.equal(x.life,18);assert.equal(x.hand.length,1);assert(!s.result,'cards left in hand');
 x.life=1;const t2=put(s,0,{name:'Pain',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'You lose 2 life.'},'hand');
 E.cast(s,0,t2.id);drain(s);
 assert.equal(x.hand.length,0);assert.equal(s.result?.winner,1,'no cards in hand loses the game');
}

// Wishclaw Talisman: tutor, then an opponent gains control of it.
{
 const wt=art('Wishclaw Talisman','{1}{B}',"This artifact enters with three wish counters on it.\n{1}, {T}, Remove a wish counter from this artifact: Search your library for a card, put it into your hand, then shuffle. An opponent gains control of this artifact. Activate only during your turn.");
 auto(wt);
 const s=table(),x=s.players[0];put(s,0,mountain);const w=put(s,0,wt,'field',{counters:{wish:3}});
 const prize=E.clone(creature('Prize','{G}',1,1));prize.id='prize';prize.owner=0;x.library.push(prize);
 E.activate(s,0,w.id,ab(w,/wish counter/));
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes('prize')?['prize']:s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert(x.hand.some(c=>c.id==='prize'),'the card is found');
 assert.equal(w.counters.wish,2);assert(s.players[1].field.includes(w),'the opponent controls it');
}

// Spikeshell Harrier: bounce, and the speed leader slows by 1 (not below 1).
{
 const sh=creature('Spikeshell Harrier','{4}{U}',4,4,"When this creature enters, return target creature or Vehicle an opponent controls to its owner's hand. If that opponent's speed is greater than each other player's speed, reduce that opponent's speed by 1. This effect can't reduce their speed below 1.",'Artifact Creature — Robot Turtle');
 auto(sh);
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,island);
 const foe=put(s,1,creature('Foe','{1}',2,2));y.speed=3;x.speed=1;
 const h=put(s,0,sh,'hand');E.cast(s,0,h.id);settle(s);
 assert(y.hand.some(c=>c.id===foe.id),'bounced');assert.equal(y.speed,2);
 const t=table(),z=t.players[1];for(let i=0;i<5;i++)put(t,0,island);put(t,1,creature('Foe','{1}',2,2));z.speed=2;t.players[0].speed=2;
 const h2=put(t,0,sh,'hand');E.cast(t,0,h2.id);settle(t);assert.equal(z.speed,2,'tied speeds do not drop');
}

// Mendicant Core, Guidelight: at max speed, pay {1} to copy an artifact spell.
{
 const mc=creature('Mendicant Core, Guidelight','{W}{U}',0,3,"Mendicant Core's power is equal to the number of artifacts you control.\nStart your engines! (If you have no speed, it starts at 1. It increases once on each of your turns when an opponent loses life. Max speed is 4.)\nMax speed — Whenever you cast an artifact spell, you may pay {1}. If you do, copy it. (The copy becomes a token.)",'Legendary Artifact Creature — Robot');
 mc.power='*';mc.keywords=['Max speed','Start your engines!'];
 auto(mc);
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);x.speed=4;put(s,0,mc,'field',{controllerSpeed:4});
 const rock=put(s,0,art('Rock','{1}',''),'hand');E.cast(s,0,rock.id);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='payOffer')E.lookDone(s,0,['pay']);else if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 const rocks=x.field.filter(c=>c.name==='Rock');assert.equal(rocks.length,2);assert(rocks.some(c=>c.token),'the copy is a token');
}

// Chorale of the Void: steal an attacker from the defending player's graveyard; sacrificed at end step without void.
{
 const ch={name:'Chorale of the Void',type_line:'Enchantment — Aura',mana_cost:'{3}{B}',keywords:['Enchant','Void'],oracle_text:"Enchant creature you control\nWhenever enchanted creature attacks, put target creature card from defending player's graveyard onto the battlefield under your control tapped and attacking.\nVoid — At the beginning of your end step, sacrifice this Aura unless a nonland permanent left the battlefield this turn or a spell was warped this turn."};
 auto(ch);
 const s=table(),x=s.players[0],y=s.players[1];const a=put(s,0,creature('A','{1}',1,1));const au=put(s,0,ch,'field',{attachedTo:a.id});
 const ghost=put(s,1,creature('Ghost','{3}',3,3),'graveyard');
 while(s.phase!=='attack')both(s);E.attack(s,0,[a.id]);
 for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids?.includes(ghost.id)?ghost.id:s.pending.ids?.[0]);else if(s.phase==='block')E.block(s,1,{});else both(s);}
 assert(x.field.some(c=>c.id===ghost.id),'the creature joins the attack');assert.equal(y.life,20-1-3);
 for(let k=0;k<40&&s.active===0;k++){if(s.pending)E.lookDone(s,0,s.pending.ids?.slice(0,1)||[]);else both(s);}
 assert(!x.field.includes(au),'sacrificed at the end step');
}

// Combadge: casting it makes a token copy; the attack rule checks another creature with a Communicator.
{
 const cb={name:'Combadge',type_line:'Artifact — Communicator Equipment',mana_cost:'{3}',keywords:['Equip'],oracle_text:"When you cast this spell, copy it. (The copy becomes a token.)\nEquipped creature has \"Whenever this creature attacks while you control another creature with a Communicator attached to it, this creature can't be blocked this turn.\"\nEquip {2} ({2}: Attach to target creature you control. Equip only as a sorcery.)"};
 auto(cb);
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,mountain);
 const c=put(s,0,cb,'hand');E.cast(s,0,c.id);settle(s);
 const badges=x.field.filter(f=>f.name==='Combadge');assert.equal(badges.length,2);assert(badges.some(f=>f.token));
 const trig=E.support(cb).attachmentGrants[0].triggers[0];assert.equal(trig.effects[0].test.kind,'b17OtherAttached');
 const run=second=>{const t=table();const a=put(t,0,creature('A','{1}',2,2)),b=put(t,0,creature('B','{1}',2,2));
  put(t,0,cb,'field',{attachedTo:a.id});const blocker=put(t,1,creature('Wall','{1}',0,5));
  if(second)put(t,0,cb,'field',{attachedTo:b.id});
  while(t.phase!=='attack')both(t);E.attack(t,0,[a.id]);
  for(let k=0;k<40&&t.phase!=='main2';k++){if(t.phase==='block'){try{E.block(t,1,{[a.id]:[blocker.id]});}catch{E.block(t,1,{});}}else both(t);}
  return t.players[1].life;};
 assert.equal(run(true),18,'with another Communicator the attacker can\'t be blocked');
 assert.equal(run(false),20,'alone it is blocked');
}
console.log('deck-lab bot 17 ok');
