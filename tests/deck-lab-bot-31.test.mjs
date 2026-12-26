import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 31: Kaya, Spirits' Justice; Oko, the Ringleader; Ugin, Eye of the Storms; Ashiok, Wicked Manipulator;
// Jace Reawakened; Kaito, Bane of Nightmares.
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
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const walker=(name,cost,type,loyalty,oracle_text)=>({name,type_line:'Legendary Planeswalker — '+type,mana_cost:cost,loyalty:String(loyalty),cmc:(cost.match(/\{/g)||[]).length,oracle_text});
const allAuto=c=>{auto(c);assert(E.support(c).abilities.every(a=>!a.byHand),c.name+': every loyalty ability is automated');};

const ugin=walker('Ugin, Eye of the Storms','{7}','Ugin',7,"When you cast this spell, exile up to one target permanent that's one or more colors.\nWhenever you cast a colorless spell, exile up to one target permanent that's one or more colors.\n+2: You gain 3 life and draw a card.\n0: Add {C}{C}{C}.\n−11: Search your library for any number of colorless nonland cards, exile them, then shuffle. Until end of turn, you may cast those cards without paying their mana costs.");
const kaito=walker('Kaito, Bane of Nightmares','{2}{U}{B}','Kaito',4,"Ninjutsu {1}{U}{B} ({1}{U}{B}, Return an unblocked attacker you control to hand: Put this card onto the battlefield from your hand tapped and attacking.)\nDuring your turn, as long as Kaito has one or more loyalty counters on him, he's a 3/4 Ninja creature and has hexproof.\n+1: You get an emblem with \"Ninjas you control get +1/+1.\"\n0: Surveil 2. Then draw a card for each opponent who lost life this turn.\n−2: Tap target creature. Put two stun counters on it.");
const oko=walker('Oko, the Ringleader','{2}{G}{U}','Oko',3,"At the beginning of combat on your turn, Oko becomes a copy of up to one target creature you control until end of turn, except he has hexproof.\n+1: Draw two cards. If you've committed a crime this turn, discard a card. Otherwise, discard two cards.\n−1: Create a 3/3 green Elk creature token.\n−5: For each other nonland permanent you control, create a token that's a copy of that permanent.");
const ashiok=walker('Ashiok, Wicked Manipulator','{3}{B}{B}','Ashiok',5,"If you would pay life while your library has at least that many cards in it, exile that many cards from the top of your library instead.\n+1: Look at the top two cards of your library. Exile one of them and put the other into your hand.\n−2: Create two 1/1 black Nightmare creature tokens with \"At the beginning of combat on your turn, if a card was put into exile this turn, put a +1/+1 counter on this token.\"\n−7: Target player exiles the top X cards of their library, where X is the total mana value of cards you own in exile.");
const jace=walker('Jace Reawakened','{U}{U}','Jace',3,"You can't cast Jace Reawakened during your first, second, or third turns of the game.\n+1: Draw a card, then discard a card.\n+1: You may exile a nonland card with mana value 3 or less from your hand. If you do, it becomes plotted.\n−6: Until end of turn, whenever you cast a spell, copy it. You may choose new targets for the copy.");
const kaya=walker("Kaya, Spirits' Justice",'{2}{W}{B}','Kaya',3,"Whenever one or more creatures you control and/or creature cards in your graveyard are put into exile, you may choose a creature card from among them. Until end of turn, target token you control becomes a copy of it, except it has flying.\n+2: Surveil 2, then exile a card from a graveyard.\n+1: Create a 1/1 white and black Spirit creature token with flying.\n−2: Exile target creature you control. For each other player, exile up to one target creature that player controls.");
for(const c of [ugin,kaito,oko,ashiok,jace,kaya])allAuto(c);
const run=(s,lim=20)=>{let n=0;while(s.stack.length&&n++<lim){if(s.pending)return;both(s);}};
const toCombat=s=>{for(let i=0;i<6&&s.phase==='main1';i++)E.pass(s,s.priority);};

// Ugin, Eye of the Storms: the cast trigger exiles a colored permanent (colorless ones can't be targeted); −11 exiles the
// colorless nonland cards from the library and lets them be cast free this turn.
{
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<7;i++)put(s,0,mountain);
 const bear=put(s,1,creature('Red Bear','{1}{R}',2,2,'','Creature — Bear'));put(s,1,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 const u=put(s,0,ugin,'hand');E.cast(s,0,u.id,null);
 assert.equal(s.pending?.kind,'target');assert.deepEqual(s.pending.ids,[bear.id],'only the colored permanent is a legal target');
 E.targetDone(s,0,bear.id);run(s);
 assert(y.exile.some(c=>c.id===bear.id),'the Bear is exiled');
 const me=x.field.find(c=>c.name===ugin.name);me.counters.loyalty=11;delete me.loyaltyTurn;
 const golem={...creature('Steel Golem','{3}',3,3,'','Artifact Creature — Golem'),cmc:3,colors:[]};
 x.library=[];const g=put(s,0,golem,'library');put(s,0,forest,'library');put(s,0,{...creature('Green Elf','{G}',1,1),colors:['G']},'library');
 E.activate(s,0,me.id,ab(me,/^−11/));run(s);
 assert.deepEqual(x.exile.map(c=>c.name),['Steel Golem']);assert.equal(x.library.length,2);
 assert(g.exilePermission?.freeMana,'the Golem may be cast free this turn');
}

// Kaito, Bane of Nightmares: a 3/4 hexproof Ninja creature during your turn while it has loyalty; the emblem pumps Ninjas.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const k=put(s,0,kaito,'field',{counters:{loyalty:4}});const ninja=put(s,0,creature('Ninja Guy','{1}{U}',2,2,'','Creature — Human Ninja'));const elf=put(s,0,creature('Elf','{G}',1,1));
 E.check(s);assert(E.isCreature(k)&&E.isWalker(k));assert.equal(E.pw(k),3);assert.equal(E.tg(k),4);assert(E.has(k,'hexproof'));
 assert(E.canAttack(k,y,s),'Kaito can attack on your turn');
 E.activate(s,0,k.id,ab(k,/emblem/));run(s);E.check(s);
 assert.equal(k.counters.loyalty,5);assert.equal(E.pw(k),4,'Kaito is a Ninja too');assert.equal(E.pw(ninja),3);assert.equal(E.pw(elf),1);
 s.active=1;E.check(s);assert(!E.isCreature(k),'not a creature on the opponent’s turn');assert(E.isWalker(k));
}

// Oko, the Ringleader: at the beginning of combat Oko becomes a copy of your creature with hexproof until end of turn; −5 copies
// each other nonland permanent.
{
 const s=table(),x=s.players[0];
 const o=put(s,0,oko,'field',{counters:{loyalty:3}});const big=put(s,0,creature('Big Elf','{3}{G}',5,5,'Trample','Creature — Elf Warrior'));
 toCombat(s);assert.equal(s.phase,'begin-combat');assert.equal(s.pending?.kind,'target');
 E.targetDone(s,0,big.id);run(s);
 assert.equal(o.name,'Big Elf');assert(E.isCreature(o)&&!E.isWalker(o));assert(E.has(o,'hexproof')&&E.has(o,'trample'));assert.equal(o.counters.loyalty,3);
 let n=0;while(s.active===0&&n++<60){if(s.pending)break;if(s.phase==='declare'||s.phase==='attack'){E.attack(s,0,[]);continue;}E.pass(s,s.priority);}
 assert.equal(o.name,oko.name,'Oko is himself again next turn');assert(E.isWalker(o));assert(!E.has(o,'hexproof'));
 const t=table(),x2=t.players[0];const o2=put(t,0,oko,'field',{counters:{loyalty:5}});put(t,0,forest);
 put(t,0,creature('Elf','{G}',1,1));put(t,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 E.activate(t,0,o2.id,ab(o2,/^−5/));run(t);
 assert.deepEqual(x2.field.filter(c=>c.token).map(c=>c.name).sort(),['Elf','Rock']);
}

// Ashiok, Wicked Manipulator: paying life exiles that many cards from the top of your library instead (a shock land and an
// ability's life cost); +1 keeps one of the top two and exiles the other; −2 Nightmares grow if a card was exiled this turn; −7
// mills by the mana value of cards you own in exile.
{
 const s=table(),x=s.players[0];const a=put(s,0,ashiok,'field',{counters:{loyalty:5}});
 const grave=put(s,0,{name:'Watery Grave',type_line:'Land — Island Swamp',mana_cost:'',oracle_text:"({T}: Add {U} or {B}.)\nAs Watery Grave enters, you may pay 2 life. If you don't, it enters tapped."},'hand');
 const lib=x.library.length;E.land(s,0,grave.id);run(s);
 assert.equal(x.life,20);assert.equal(x.library.length,lib-2);assert.equal(x.exile.length,2);assert(!grave.tapped);
 const art=put(s,0,{name:'Life Engine',type_line:'Artifact',mana_cost:'{1}',oracle_text:'Pay 3 life: Draw a card.'});
 E.activate(s,0,art.id,ab(art,/Pay 3 life/));run(s);
 assert.equal(x.life,20);assert.equal(x.exile.length,5);
 x.hand=[];x.library.unshift(put(s,0,creature('Top A','{1}',1,1),'hand'),put(s,0,creature('Top B','{5}',5,5),'hand'));x.hand=[];
 E.activate(s,0,a.id,ab(a,/^\+1/));run(s);
 assert.equal(s.pending?.mode,'selectTop');E.lookDone(s,0,[s.pending.ids[1]]);
 assert.deepEqual(x.hand.map(c=>c.name),['Top B']);assert(x.exile.some(c=>c.name==='Top A'));
 const t=table(),x2=t.players[0],y2=t.players[1];const a2=put(t,0,ashiok,'field',{counters:{loyalty:9}});
 E.activate(t,0,a2.id,ab(a2,/^−2/));run(t);
 const toks=x2.field.filter(c=>c.token);assert.equal(toks.length,2);
 put(t,0,{...creature('E1','{2}',1,1),cmc:2},'exile');put(t,1,{...creature('Mine','{1}',1,1),cmc:1},'exile',{owner:0});put(t,1,{...creature('Theirs','{5}',1,1),cmc:5},'exile');
 toCombat(t);run(t);assert.deepEqual(toks.map(c=>E.pw(c)),[2,2]);
 const u=table(),x3=u.players[0],y3=u.players[1];const a3=put(u,0,ashiok,'field',{counters:{loyalty:9}});
 put(u,0,{...creature('E1','{2}',1,1),cmc:2},'exile');put(u,1,{...creature('Mine','{1}',1,1),cmc:1},'exile',{owner:0});put(u,1,{...creature('Theirs','{5}',1,1),cmc:5},'exile');
 const l0=y3.library.length;E.activate(u,0,a3.id,ab(a3,/^−7/),'player1');run(u);
 assert.equal(y3.library.length,l0-3,'X is 2 + 1: only cards you own count');
}

// Jace Reawakened: +1 plots a card from your hand; −6 copies each spell you cast this turn.
{
 const s=table(),x=s.players[0];const j=put(s,0,jace,'field',{counters:{loyalty:3}});
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.'};
 const sh=put(s,0,shock,'hand');put(s,0,{...creature('Big','{4}',4,4),cmc:4},'hand');
 E.activate(s,0,j.id,ab(j,/plot it/));run(s);
 assert.equal(s.pending?.mode,'effectChoice');assert(!s.pending.ids.includes(x.hand.find(c=>c.name==='Big').id),'mana value 4 is too big');
 E.lookDone(s,0,[sh.id]);assert(x.exile.includes(sh)&&sh.plottedTurn===s.turn,'Shock is plotted');
 const t=table(),y2=t.players[1];const j2=put(t,0,jace,'field',{counters:{loyalty:6}});put(t,0,mountain);const sh2=put(t,0,shock,'hand');
 E.activate(t,0,j2.id,ab(j2,/^−6/));run(t);
 E.cast(t,0,sh2.id,'player1');let n=0;while((t.stack.length||t.pending)&&n++<20){if(t.pending){E.targetDone(t,0,'player1');continue;}both(t);}
 assert.equal(y2.life,16,'the Shock is copied');
}

// Kaya, Spirits' Justice: −2 exiles your creature (and one of theirs); the trigger turns a token into a copy of the exiled
// creature with flying. +2 surveils, then exiles a card from a graveyard, which can trigger Kaya too.
{
 const s=table(),x=s.players[0],y=s.players[1];const k=put(s,0,kaya,'field',{counters:{loyalty:5}});
 E.activate(s,0,k.id,ab(k,/^\+1/));run(s);
 const spirit=x.field.find(c=>c.token);assert(spirit&&E.has(spirit,'flying'));
 const dragon=put(s,0,{...creature('Big Dragon','{4}{R}',5,5,'','Creature — Dragon'),cmc:5});const foe=put(s,1,creature('Foe','{1}',2,2,'','Creature — Bear'));
 delete k.loyaltyTurn;E.activate(s,0,k.id,ab(k,/^−2/),[dragon.id,foe.id]);run(s);
 assert(x.exile.includes(dragon)&&y.exile.includes(foe));
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,spirit.id);run(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,[dragon.id]);run(s);
 assert.equal(spirit.name,'Big Dragon');assert.equal(E.pw(spirit),5);assert(E.has(spirit,'flying'));
 const t=table(),x2=t.players[0];const k2=put(t,0,kaya,'field',{counters:{loyalty:5}});const tok=put(t,0,creature('Spirit','',1,1,'Flying','Creature — Spirit'),'field',{token:true});
 const theirs=put(t,1,{...creature('Their Giant','{5}',6,6,'','Creature — Giant'),cmc:5},'graveyard');const mine=put(t,0,{...creature('My Wurm','{6}',7,7,'','Creature — Wurm'),cmc:6},'graveyard');
 E.activate(t,0,k2.id,ab(k2,/^\+2/));run(t);
 assert.equal(t.pending?.mode,'surveil');E.lookDone(t,0,[]);run(t);
 assert.equal(t.pending?.mode,'effectChoice');assert.deepEqual([...t.pending.ids].sort(),[mine.id,theirs.id].sort());
 E.lookDone(t,0,[mine.id]);run(t);
 assert.equal(t.pending?.kind,'target');E.targetDone(t,0,tok.id);run(t);
 E.lookDone(t,0,[mine.id]);run(t);
 assert.equal(tok.name,'My Wurm');assert.equal(E.pw(tok),7);
}
console.log('deck-lab bot 31 ok');
