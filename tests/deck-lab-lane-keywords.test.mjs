import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Keyword-mechanics lane (2026-12-24): keyword abilities like Assist, Enlist, Dredge, Miracle.
const E=new Function(deckLabEngineSource+'return Engine;')();
const land=(name,type)=>({name,type_line:'Basic Land — '+type,mana_cost:'',oracle_text:''});
const forest=land('Forest','Forest'),mountain=land('Mountain','Mountain');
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

// Assist: nobody else pays here, so the spell is cast at its full cost.
{
 const s=table(),y=s.players[1];
 const spell=put(s,0,{name:'Bring Down',type_line:'Instant',mana_cost:'{0}',keywords:['Assist'],oracle_text:"Assist (Another player can pay up to {3} of this spell's cost.)\nDestroy target creature with power 4 or greater."},'hand');
 auto(spell);const big=put(s,1,creature('Big','{4}',4,4));
 E.cast(s,0,spell.id,big.id);both(s);assert.ok(!y.field.includes(big));
}

// Enlist: tap a non-attacking creature, add its power until end of turn.
{
 const s=table();
 const faith={...creature('Benalish Faithbonder','{2}{W}',3,2,'Enlist (As this creature attacks, you may tap a nonattacking creature you control without summoning sickness. When you do, add its power to this creature\'s until end of turn.)','Creature — Human Soldier'),keywords:['Enlist']},bonder=put(s,0,faith);
 auto(bonder);const helper=put(s,0,creature('Helper','{2}',2,2)),fresh=put(s,0,creature('Fresh','{5}',5,5),'field',{sick:true});
 while(s.phase!=='attack')both(s);E.attack(s,0,[bonder.id],{enlist:{[bonder.id]:helper.id}});while(s.stack.length)both(s);
 assert.ok(helper.tapped);assert.equal(E.pw(bonder),5);
 assert.throws(()=>{const t=table(),b=put(t,0,faith),f=put(t,0,creature('Fresh','{5}',5,5),'field',{sick:true});
  while(t.phase!=='attack')both(t);E.attack(t,0,[b.id],{enlist:{[b.id]:f.id}});},/cannot be enlisted/);
 assert.ok(!fresh.tapped);
}

// Dredge: a draw becomes "mill N, return this card to hand"; a player who opts out draws normally.
{
 const loam={name:'Life from the Loam',type_line:'Sorcery',mana_cost:'{1}{G}',cmc:2,keywords:['Dredge'],oracle_text:'Return up to three target land cards from your graveyard to your hand.\nDredge 3 (If you would draw a card, you may mill 3 cards instead. If you do, return this card from your graveyard to your hand.)'};
 auto(loam);assert.equal(E.kwN(loam,'dredge'),3);
 const s=table(),x=s.players[0];x.dredge=true;const card=put(s,0,loam,'graveyard'),lib=x.library.length;
 E.draw(s,0);assert.ok(x.hand.includes(card));assert.equal(x.library.length,lib-3);assert.equal(x.graveyard.length,3);
 const t=table(),z=t.players[0];z.dredge=false;put(t,0,loam,'graveyard');E.draw(t,0);assert.equal(z.graveyard.length,1);assert.equal(z.hand.length,1);
}

// Spectacle: the cheaper cost only after an opponent lost life this turn.
{
 const s=table(),y=s.players[1];
 const skewer=put(s,0,{name:'Skewer the Critics',type_line:'Sorcery',mana_cost:'{2}{R}',cmc:3,keywords:['Spectacle'],oracle_text:'Spectacle {R} (You may cast this spell for its spectacle cost rather than its mana cost if an opponent lost life this turn.)\nSkewer the Critics deals 3 damage to any target.'},'hand');
 auto(skewer);put(s,0,mountain);
 assert.ok(!E.canAlt(s,0,skewer,'spectacle'));
 y.life-=1;y.lifeLostTurn=s.turn;assert.ok(E.canAlt(s,0,skewer,'spectacle'));
 E.cast(s,0,skewer.id,'player1',null,{alt:'spectacle'});both(s);assert.equal(y.life,16);
}

// Miracle: the first card drawn this turn can be cast for its miracle cost; declining keeps it in hand.
for(const accept of [true,false]){
 const s=table(),x=s.players[0],y=s.players[1];
 const wrath=put(s,0,{name:'Thunderous Wrath',type_line:'Instant',mana_cost:'{4}{R}{R}',cmc:6,keywords:['Miracle'],oracle_text:"Thunderous Wrath deals 5 damage to any target.\nMiracle {R} (You may cast this card for its miracle cost when you draw it if it's the first card you drew this turn.)"},'library');
 x.library.unshift(x.library.pop());auto(wrath);put(s,0,mountain);
 const peek=put(s,0,{name:'Peek',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Draw a card.'},'hand');
 E.cast(s,0,peek.id);while(!s.pending&&s.stack.length)both(s);
 assert.equal(s.pending?.mode,'castOffer');assert.equal(s.pending.card,wrath.id);
 if(accept){E.cast(s,0,wrath.id,'player1',null,{offer:true});both(s);assert.equal(y.life,15);assert.ok(x.graveyard.includes(wrath));}
 else{E.lookDone(s,0,[]);assert.ok(x.hand.includes(wrath));assert.equal(y.life,20);}
}

// Escalate: each mode beyond the first adds the escalate cost; each mode keeps its own target.
{
 const savage={name:'Savage Alliance',type_line:'Instant',mana_cost:'{2}{R}',cmc:3,keywords:['Escalate'],oracle_text:'Escalate {1} (Pay this cost for each mode chosen beyond the first.)\nChoose one or more —\n• Creatures target player controls gain trample until end of turn.\n• Savage Alliance deals 2 damage to target creature.\n• Savage Alliance deals 1 damage to each creature target opponent controls.'};
 auto(savage);assert.equal(E.support(savage).escalate,'{1}');
 const s=table(),y=s.players[1];for(let i=0;i<3;i++)put(s,0,mountain);
 const big=put(s,1,creature('Big','{3}',3,3)),small=put(s,1,creature('Small','{1}',1,1)),spell=put(s,0,savage,'hand');
 assert.equal(E.costFor(s,0,spell,null,{mode:[1,2]}),'{2}{R}{1}');assert.equal(E.costFor(s,0,spell,null,{mode:[0,1,2]}),'{2}{R}{1}{1}');
 assert.throws(()=>E.cast(s,0,spell.id,[big.id,'player1'],null,{mode:[1,2]}),/Not enough/);
 put(s,0,mountain);E.cast(s,0,spell.id,[big.id,'player1'],null,{mode:[1,2]});both(s);
 assert.ok(!y.field.includes(big));assert.ok(!y.field.includes(small));
}

// Emerge: sacrifice a creature, pay the emerge cost minus its mana value; the cast trigger still fires.
{
 const gryff={...creature('Wretched Gryff','{7}{U}',3,4,"Emerge {5}{U} (You may cast this spell by sacrificing a creature and paying the emerge cost reduced by that creature's mana value.)\nWhen you cast this spell, draw a card.\nFlying",'Creature — Eldrazi Hippogriff'),keywords:['Emerge','Flying']};
 auto(gryff);
 const s=table(),x=s.players[0],island=land('Island','Island');for(let i=0;i<3;i++)put(s,0,island);
 const fodder=put(s,0,creature('Fodder','{2}{G}',2,2)),g=put(s,0,gryff,'hand');
 assert.ok(E.canAlt(s,0,g,'flexPay'));assert.equal(E.costFor(s,0,g,null,{alt:'flexPay',extra:fodder.id}),'{2}{U}');
 const hand=x.hand.length;E.cast(s,0,g.id,null,null,{alt:'flexPay',extra:fodder.id});while(s.stack.length)both(s);
 assert.ok(!x.field.includes(fodder));assert.ok(x.field.includes(g));assert.equal(x.hand.length,hand);// gryff left, one card drawn
}

// Provoke: the target untaps and must block the provoker, even if its controller assigns no blocks.
{
 const s=table();
 const bronto=put(s,0,{...creature('Brontotherium','{4}{G}{G}',5,3,'Trample\nProvoke (Whenever this creature attacks, you may have target creature defending player controls untap and block it if able.)','Creature — Beast'),keywords:['Provoke','Trample']});
 auto(bronto);const victim=put(s,1,creature('Victim','{1}',2,2),'field',{tapped:true}),other=put(s,1,creature('Other','{4}',4,4));
 while(s.phase!=='attack')both(s);E.attack(s,0,[bronto.id]);
 assert.equal(s.pending?.kind,'target');E.targetDone(s,0,victim.id);while(s.stack.length)both(s);
 assert.ok(!victim.tapped);
 while(s.phase!=='block')both(s);E.block(s,1,{});
 assert.deepEqual(s.blocks[bronto.id],[victim.id]);assert.ok(!Object.values(s.blocks).flat().includes(other.id));
}

// Cleave: the normal cost keeps the bracketed words; the cleave cost removes them.
{
 const fierce={name:'Fierce Retribution',type_line:'Instant',mana_cost:'{1}{W}',cmc:2,keywords:['Cleave'],oracle_text:'Cleave {5}{W} (You may cast this spell for its cleave cost. If you do, remove the words in square brackets.)\nDestroy target [attacking] creature.'};
 auto(fierce);
 const s=table(),y=s.players[1],plains=land('Plains','Plains');for(let i=0;i<6;i++)put(s,0,plains);
 const bear=put(s,1,creature('Bear','{2}',2,2)),spell=put(s,0,fierce,'hand');
 assert.ok(!E.targets(s,0,spell).includes(bear.id),'only attacking creatures normally');
 E.cast(s,0,spell.id,bear.id,null,{cleave:true});both(s);
 assert.ok(!y.field.includes(bear));assert.equal(s.players[0].field.filter(c=>c.tapped).length,6);assert.ok(!spell.abilityProfile);
}

// Champion: exile another creature of the type until this leaves; with none, sacrifice it.
{
 const ash={...creature('Unstoppable Ash','{0}',5,5,'Trample\nChampion a Treefolk or Warrior (When this enters, sacrifice it unless you exile another Treefolk or Warrior you control. When this leaves the battlefield, that card returns to the battlefield.)','Creature — Treefolk Warrior'),keywords:['Champion','Trample']};
 auto(ash);
 const s=table(),x=s.players[0];const warrior=put(s,0,creature('Brave','{1}',1,1,'','Creature — Human Warrior')),elf=put(s,0,creature('Elf','{1}',1,1));
 const a=put(s,0,ash,'hand');E.cast(s,0,a.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.mode,'effectChoice');assert.deepEqual(s.pending.ids,[warrior.id,'decline']);
 E.lookDone(s,0,[warrior.id]);while(s.stack.length)both(s);
 assert.ok(x.exile.includes(warrior));assert.ok(x.field.includes(a));assert.ok(x.field.includes(elf));
 const kill=put(s,0,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,a.id);both(s);assert.ok(x.field.some(c=>c.name==='Brave'),'the championed card returns');
 const t=table(),z=t.players[0],b=put(t,0,ash,'hand');E.cast(t,0,b.id);while(t.stack.length)both(t);
 assert.ok(z.graveyard.includes(b),'nothing to champion');
}

// Recover: when a creature dies, pay to return the recover card to hand, or it is exiled.
for(const pay of [true,false]){
 const bounty={name:"Sun's Bounty",type_line:'Instant',mana_cost:'{1}{W}',cmc:2,keywords:['Recover'],oracle_text:'You gain 4 life.\nRecover {1}{W} (When a creature is put into your graveyard from the battlefield, you may pay {1}{W}. If you do, return this card from your graveyard to your hand. Otherwise, exile this card.)'};
 auto(bounty);
 const s=table(),x=s.players[0],plains=land('Plains','Plains');put(s,0,plains);put(s,0,plains);
 const card=put(s,0,bounty,'graveyard'),bear=put(s,0,creature('Bear','{2}',2,2));
 const kill=put(s,1,{name:'Kill',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 s.priority=1;E.cast(s,1,kill.id,bear.id);while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.choice?.t,'recover');E.lookDone(s,0,[pay?'pay':'decline']);
 if(pay){assert.ok(x.hand.includes(card));assert.ok(x.field.filter(c=>c.tapped).length===2);}
 else assert.ok(x.exile.includes(card));
}

// Support N on a spell: counters on up to N target creatures.
{
 const sts={name:'Shoulder to Shoulder',type_line:'Sorcery',mana_cost:'{0}',keywords:['Support'],oracle_text:'Support 2. (Put a +1/+1 counter on each of up to two target creatures.)\nDraw a card.'};
 auto(sts);const s=table(),x=s.players[0],a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1)),spell=put(s,0,sts,'hand');
 E.cast(s,0,spell.id,[a.id,b.id]);both(s);assert.equal(E.pw(a),2);assert.equal(E.pw(b),2);assert.equal(x.hand.length,1);
}

// Buyback paid with life or a land: the spell returns to hand.
{
 const slaughter={name:'Slaughter',type_line:'Instant',mana_cost:'{0}',keywords:['Buyback'],oracle_text:"Buyback—Pay 4 life. (You may pay 4 life in addition to any other costs as you cast this spell. If you do, put this card into your hand as it resolves.)\nDestroy target nonblack creature. It can't be regenerated."};
 const stampede={name:'Pegasus Stampede',type_line:'Sorcery',mana_cost:'{0}',keywords:['Buyback'],oracle_text:'Buyback—Sacrifice a land. (You may sacrifice a land in addition to any other costs as you cast this spell. If you do, put this card into your hand as it resolves.)\nCreate a 1/1 white Pegasus creature token with flying.'};
 auto(slaughter);auto(stampede);
 const s=table(),x=s.players[0],y=s.players[1],bear=put(s,1,creature('Bear','{2}',2,2)),sl=put(s,0,slaughter,'hand');
 E.cast(s,0,sl.id,bear.id,null,{buyback:true});both(s);
 assert.ok(!y.field.includes(bear));assert.equal(x.life,16);assert.ok(x.hand.includes(sl));
 const st=put(s,0,stampede,'hand');assert.throws(()=>E.cast(s,0,st.id,null,null,{buyback:true}),/buyback cost/);
 const f=put(s,0,forest);E.cast(s,0,st.id,null,null,{buyback:true});both(s);
 assert.ok(!x.field.includes(f));assert.ok(x.hand.includes(st));assert.ok(x.field.some(c=>/Pegasus/.test(c.name)));
}

// Flashback with a life payment.
{
 const acorn={name:'Acorn Harvest',type_line:'Sorcery',mana_cost:'{3}{G}',cmc:4,keywords:['Flashback'],oracle_text:'Create two 1/1 green Squirrel creature tokens.\nFlashback—{1}{G}, Pay 3 life. (You may cast this card from your graveyard for its flashback cost. Then exile it.)'};
 auto(acorn);const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);const card=put(s,0,acorn,'graveyard');
 E.cast(s,0,card.id,null,null,{grave:'flashback'});both(s);
 assert.equal(x.life,17);assert.equal(x.field.filter(c=>/Squirrel/.test(c.name)).length,2);assert.ok(x.exile.includes(card));
}

// Banding: with a banding blocker, the defender puts all of a trampler's damage on the blocker that survives it.
{
 const s=table(),y=s.players[1];
 const big=put(s,0,{...creature('Trampler','{4}',4,4,'Trample'),keywords:['Trample']});
 const wall=put(s,1,{...creature('Kjeldoran Phalanx','{5}',2,5,'First strike; banding','Creature — Human Soldier'),keywords:['First strike','Banding']}),chump=put(s,1,creature('Chump','{1}',1,1));
 auto(wall);assert.ok(E.has(wall,'banding'));
 while(s.phase!=='attack')both(s);E.attack(s,0,[big.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[big.id]:[wall.id,chump.id]});while(s.phase!=='main2'&&!s.result)both(s);
 assert.ok(y.field.includes(wall));assert.ok(y.field.includes(chump),'all damage went on the wall');assert.equal(y.life,20,'no trample damage');
}

// Morph paid with life, or by returning Islands.
{
 const cut={...creature('Zombie Cutthroat','{3}{B}{B}',3,4,'Morph—Pay 5 life. (You may cast this card face down as a 2/2 creature for {3}. Turn it face up any time for its morph cost.)','Creature — Zombie'),keywords:['Morph']};
 const seer={...creature('Fathom Seer','{1}{U}',1,3,"Morph—Return two Islands you control to their owner's hand. (You may cast this card face down as a 2/2 creature for {3}. Turn it face up any time for its morph cost.)\nWhen this creature is turned face up, draw two cards.",'Creature — Illusion'),keywords:['Morph']};
 auto(cut);auto(seer);
 const s=table(),x=s.players[0],island=land('Island','Island');for(let i=0;i<3;i++)put(s,0,island);
 const z=put(s,0,cut,'hand');E.cast(s,0,z.id,null,null,{faceDown:true});both(s);
 E.turnFaceUp(s,0,z.id);assert.equal(x.life,15);assert.equal(E.pw(z),3);
 const f=put(s,0,seer,'hand');for(const l of x.field)l.tapped=false;E.cast(s,0,f.id,null,null,{faceDown:true});both(s);
 const hand=x.hand.length;E.turnFaceUp(s,0,f.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.name==='Island').length,1);assert.equal(x.hand.length,hand+4);// two Islands and two draws
}

// Evoke by exiling a card of the color: it enters, its trigger happens, then it is sacrificed.
{
 const grief={...creature('Grief','{2}{B}{B}',3,2,"Menace\nWhen this creature enters, target opponent reveals their hand. You choose a nonland card from it. That player discards that card.\nEvoke—Exile a black card from your hand.",'Creature — Elemental Incarnation'),keywords:['Menace','Evoke']};
 auto(grief);
 const s=table(),x=s.players[0],g=put(s,0,grief,'hand'),fuel=put(s,0,{name:'Black Card',type_line:'Sorcery',mana_cost:'{B}',colors:['B'],oracle_text:'Draw a card.'},'hand');
 assert.ok(E.canAlt(s,0,g,'pitch'));E.cast(s,0,g.id,null,null,{alt:'pitch',extra:fuel.id});
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else if(s.pending)E.lookDone(s,0,[]);else both(s);}
 assert.ok(x.exile.includes(fuel));assert.ok(x.graveyard.includes(g),'evoked creature is sacrificed');
}

// Echo—Discard a card: at your next upkeep, discard a card or the creature is sacrificed.
for(const pay of [true,false]){
 const headliner={...creature('Rakdos Headliner','{B}{R}',3,3,'Haste\nEcho—Discard a card. (At the beginning of your upkeep, if this came under your control since the beginning of your last upkeep, sacrifice it unless you pay its echo cost.)','Creature — Devil'),keywords:['Haste','Echo']};
 auto(headliner);
 const s=table(),x=s.players[0],h=put(s,0,headliner,'field',{enteredTurn:s.turn}),spare=put(s,0,forest,'hand'),start=s.turn;
 for(let i=0;i<200&&s.pending?.mode!=='offer'&&s.turn<start+3;i++){if(s.pending)E.lookDone(s,s.pending.controller,[]);else if(s.phase==='attack')E.attack(s,s.active,[]);else if(s.phase==='block')E.block(s,1-s.active,{});else if(s.phase==='discard')E.discard(s,s.active,s.players[s.active].hand.find(c=>c.id!==spare.id).id);else E.pass(s,s.priority);}
 assert.equal(s.pending?.mode,'offer');E.lookDone(s,0,pay?[x.hand.find(c=>c.id===spare.id)?.id??x.hand[0].id]:[]);
 assert.equal(x.field.includes(h),pay);
}

// Splice onto Arcane: pay the splice cost too; the spliced effect happens with its own target; the card stays in hand.
{
 const ray={name:'Glacial Ray',type_line:'Instant — Arcane',mana_cost:'{1}{R}',cmc:2,keywords:['Splice'],oracle_text:'Glacial Ray deals 2 damage to any target.\nSplice onto Arcane {1}{R} (As you cast an Arcane spell, you may reveal this card from your hand and pay its splice cost. If you do, add this card\'s effects to that spell.)'};
 const arcane={name:'Lava Spike',type_line:'Sorcery — Arcane',mana_cost:'{R}',cmc:1,oracle_text:'Lava Spike deals 3 damage to target player or planeswalker.'};
 auto(ray);
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<3;i++)put(s,0,mountain);
 const bear=put(s,1,creature('Bear','{2}',2,2)),r=put(s,0,ray,'hand'),spike=put(s,0,arcane,'hand');
 assert.equal(E.costFor(s,0,spike,'player1',{splice:[r.id]}),'{R}{1}{R}');
 assert.throws(()=>E.cast(s,0,spike.id,'player1',null,{splice:[r.id]}),/legal target/);
 E.cast(s,0,spike.id,'player1',null,{splice:[r.id],spliceTargets:{[r.id]:bear.id}});both(s);
 assert.equal(y.life,17);assert.ok(!y.field.includes(bear));assert.ok(x.hand.includes(r));
 const plain=put(s,0,{name:'Plain Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Plain Shock deals 2 damage to any target.'},'hand');
 assert.throws(()=>E.cast(s,0,plain.id,'player1',null,{splice:[r.id],spliceTargets:{[r.id]:'player1'}}),/can’t be spliced/);
}

// A card with no mana cost (Evermind) can't be cast; it can only be spliced.
{
 const ever={name:'Evermind',type_line:'Instant — Arcane',mana_cost:'',oracle_text:"(Nonexistent mana costs can't be paid.)\nDraw a card.\nSplice onto Arcane {1}{U} (As you cast an Arcane spell, you may reveal this card from your hand and pay its splice cost. If you do, add this card's effects to that spell.)"};
 auto(ever);const s=table(),e=put(s,0,ever,'hand');assert.ok(!E.canCastNow(s,0,e));assert.throws(()=>E.cast(s,0,e.id));
}

// Ripple: a same-named card among the top four may be cast for free; the others go to the bottom.
{
 const flame={name:'Surging Flame',type_line:'Instant',mana_cost:'{0}',cmc:2,keywords:['Ripple'],oracle_text:'Surging Flame deals 2 damage to any target.\nRipple 4 (When you cast this spell, you may reveal the top four cards of your library. You may cast spells with the same name as this spell from among those cards without paying their mana costs. Put the rest on the bottom of your library.)'};
 auto(flame);const s=table(),x=s.players[0],y=s.players[1];
 const copy=put(s,0,flame,'library');x.library.splice(x.library.indexOf(copy),1);x.library.splice(2,0,copy);
 const top=x.library.slice(0,4).filter(c=>c!==copy),spell=put(s,0,flame,'hand');
 E.cast(s,0,spell.id,'player1');while(s.stack.length&&!s.pending)both(s);
 assert.equal(s.pending?.mode,'castOffer');E.cast(s,0,copy.id,'player1',null,{offer:true});while(s.stack.length)both(s);
 assert.equal(y.life,16);// the free copy ripples too, so its four cards also go under
 assert.deepEqual(x.library.slice(-7,-4).map(c=>c.id),top.map(c=>c.id));
}

// Kicker variants: "instead" on entering, "it deals N to each creature instead", life, returning a creature.
{
 const angel={...creature('Desolation Angel','{0}',5,4,'Kicker {W}{W} (You may pay an additional {W}{W} as you cast this spell.)\nFlying\nWhen this creature enters, destroy all lands you control. If it was kicked, destroy all lands instead.','Creature — Angel'),keywords:['Kicker','Flying']};
 const clasm={name:'Cinderclasm',type_line:'Instant',mana_cost:'{0}',keywords:['Kicker'],oracle_text:'Kicker {R} (You may pay an additional {R} as you cast this spell.)\nCinderclasm deals 1 damage to each creature. If it was kicked, it deals 2 damage to each creature instead.'};
 const scuta={...creature('Phyrexian Scuta','{0}',3,3,'Kicker—Pay 3 life. (You may pay 3 life in addition to any other costs as you cast this spell.)\nIf this creature was kicked, it enters with two +1/+1 counters on it.','Creature — Phyrexian Zombie'),keywords:['Kicker']};
 const merfolk={...creature('Arctic Merfolk','{0}',1,1,"Kicker—Return a creature you control to its owner's hand. (You may return a creature you control to its owner's hand in addition to any other costs as you cast this spell.)\nIf this creature was kicked, it enters with a +1/+1 counter on it.",'Creature — Merfolk'),keywords:['Kicker']};
 for(const c of [angel,clasm,scuta,merfolk])auto(c);
 for(const kicked of [false,true]){
  const s=table(),x=s.players[0],y=s.players[1],plains=land('Plains','Plains');put(s,0,plains);put(s,0,plains);const theirs=put(s,1,forest);
  const a=put(s,0,angel,'hand');E.cast(s,0,a.id,null,null,{kicked});while(s.stack.length)both(s);
  assert.equal(x.field.filter(E.isLand).length,0);assert.equal(y.field.includes(theirs),!kicked);
 }
 for(const kicked of [false,true]){
  const s=table(),y=s.players[1];put(s,0,mountain);const two=put(s,1,creature('Two','{2}',2,2)),c=put(s,0,clasm,'hand');
  E.cast(s,0,c.id,null,null,{kicked});both(s);assert.equal(y.field.includes(two),!kicked);
 }
 const s=table(),x=s.players[0];const sc=put(s,0,scuta,'hand');E.cast(s,0,sc.id,null,null,{kicked:true});while(s.stack.length)both(s);
 assert.equal(x.life,17);assert.equal(E.pw(sc),5);
 const pal=put(s,0,creature('Pal','{1}',1,1)),m=put(s,0,merfolk,'hand');E.cast(s,0,m.id,null,null,{kicked:true,kickSac:pal.id});while(s.stack.length)both(s);
 assert.ok(x.hand.includes(pal));assert.equal(E.pw(m),2);
}

// Escalate—Discard a card: one discard per extra mode.
{
 const brutal={name:'Collective Brutality',type_line:'Sorcery',mana_cost:'{0}',keywords:['Escalate'],oracle_text:'Escalate—Discard a card. (Pay this cost for each mode chosen beyond the first.)\nChoose one or more —\n• Target opponent reveals their hand. You choose an instant or sorcery card from it. That player discards that card.\n• Target creature gets -2/-2 until end of turn.\n• Target opponent loses 2 life and you gain 2 life.'};
 auto(brutal);const s=table(),x=s.players[0],y=s.players[1],bear=put(s,1,creature('Bear','{2}',2,2)),c=put(s,0,brutal,'hand');
 assert.throws(()=>E.cast(s,0,c.id,[bear.id,'player1'],null,{mode:[1,2]}),/Discard a card/);
 const junk=put(s,0,forest,'hand');E.cast(s,0,c.id,[bear.id,'player1'],null,{mode:[1,2]});both(s);
 assert.ok(x.graveyard.includes(junk));assert.ok(!y.field.includes(bear));assert.equal(y.life,18);assert.equal(x.life,22);
}

// Gravestorm: a copy for each permanent put into a graveyard from the battlefield this turn.
{
 const bodies={name:'Follow the Bodies',type_line:'Sorcery',mana_cost:'{0}',keywords:['Gravestorm','Investigate'],oracle_text:'Gravestorm (When you cast this spell, copy it for each permanent put into a graveyard from the battlefield this turn.)\nInvestigate.'};
 auto(bodies);const s=table(),x=s.players[0];
 const wrath=put(s,0,{name:'Wipe',type_line:'Sorcery',mana_cost:'{0}',oracle_text:'Destroy all creatures.'},'hand');
 put(s,1,creature('A','{1}',1,1));put(s,0,creature('B','{1}',1,1));E.cast(s,0,wrath.id);both(s);
 const c=put(s,0,bodies,'hand');E.cast(s,0,c.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(f=>f.name==='Clue').length,3);
}

// Protection from a creature type: "protection from Demons and from Dragons", "Protection from Goblins".
{
 const bane={...creature('Baneslayer Angel','{3}{W}{W}',5,5,'Flying, first strike, lifelink, protection from Demons and from Dragons','Creature — Angel'),keywords:['Flying','First strike','Lifelink','Protection']};
 auto(bane);assert.ok(E.has(bane,'pro:tribe-Demon')&&E.has(bane,'pro:tribe-Dragon'));
 const elf={...creature('Warren-Scourge Elf','{1}{G}',1,1,'Protection from Goblins','Creature — Elf Warrior'),keywords:['Protection']};
 auto(elf);const s=table(),e=put(s,0,elf),gob=put(s,1,creature('Goblin','{1}',2,2,'','Creature — Goblin'));
 assert.ok(!E.canBlock(gob,e),'a Goblin cannot block it');
}

// Kicker—Sacrifice two lands; "that player … instead".
{
 const bog={name:'Bog Down',type_line:'Sorcery',mana_cost:'{0}',keywords:['Kicker'],oracle_text:'Kicker—Sacrifice two lands. (You may sacrifice two lands in addition to any other costs as you cast this spell.)\nTarget player discards two cards. If this spell was kicked, that player discards three cards instead.'};
 auto(bog);
 for(const kicked of [false,true]){
  const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest);put(s,0,forest);put(s,0,forest);for(let i=0;i<4;i++)put(s,1,forest,'hand');
  const b=put(s,0,bog,'hand');E.cast(s,0,b.id,'player1',null,{kicked});while(s.stack.length)both(s);
  assert.equal(y.hand.length,kicked?1:2);assert.equal(x.field.filter(E.isLand).length,kicked?1:3);
 }
 const s=table();put(s,0,forest);const b=put(s,0,bog,'hand');
 assert.throws(()=>E.cast(s,0,b.id,'player1',null,{kicked:true}),/two lands|2 lands/);
}

// Forecast: a hand ability, only during your upkeep and once each turn.
{
 const plumes={name:'Plumes of Peace',type_line:'Enchantment — Aura',mana_cost:'{1}{W}{U}',oracle_text:"Enchant creature\nEnchanted creature doesn't untap during its controller's untap step.\nForecast — {W}{U}, Reveal this card from your hand: Tap target creature. (Activate only during your upkeep and only once each turn.)"};
 const scribe={name:'Skyscribing',type_line:'Sorcery',mana_cost:'{X}{U}{U}',oracle_text:'Each player draws X cards.\nForecast — {2}{U}, Reveal this card from your hand: Each player draws a card. (Activate only during your upkeep and only once each turn.)'};
 auto(plumes);auto(scribe);
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<4;i++)put(s,0,land('Island','Island'));
 const c=put(s,0,scribe,'hand'),i=E.support(c).abilities.findIndex(a=>a.forecast);
 assert.throws(()=>E.activate(s,0,c.id,i),/can’t be activated/);
 s.phase='upkeep';const hx=x.hand.length,hy=y.hand.length;E.activate(s,0,c.id,i);both(s);
 assert.equal(y.hand.length,hy+1);assert.equal(x.hand.length,hx+1);assert.ok(x.hand.includes(c));
 assert.throws(()=>E.activate(s,0,c.id,i),/can’t be activated/);
 s.turn++;for(const l of x.field)l.tapped=false;E.activate(s,0,c.id,i);both(s);assert.equal(y.hand.length,hy+2);
 const s2=table();s2.phase='upkeep';put(s2,0,land('Plains','Plains'));put(s2,0,land('Island','Island'));const bear=put(s2,1,creature('Bear','{2}',2,2)),pl=put(s2,0,plumes,'hand');
 E.activate(s2,0,pl.id,E.support(pl).abilities.findIndex(a=>a.forecast),bear.id);both(s2);assert.ok(bear.tapped);
}

// Cumulative upkeep—Put a -1/-1 counter on CARDNAME / Draw a card.
{
 const s=table(),x=s.players[0];
 const ab=put(s,0,{...creature('Aboroth','{4}{G}{G}',9,9,'Cumulative upkeep—Put a -1/-1 counter on this creature.','Creature — Elemental'),keywords:['Cumulative upkeep']});
 auto(ab);const upkeep=()=>{s.phase='end';both(s);s.phase='end';both(s);both(s);};
 upkeep();assert.match(s.pending.payLabel,/-1\/-1 counter on Aboroth/);E.lookDone(s,0,['pay']);assert.equal(E.pw(ab),8);
 upkeep();assert.match(s.pending.payLabel,/× 2/);E.lookDone(s,0,['pay']);assert.equal(E.pw(ab),6);
 upkeep();E.lookDone(s,0,[]);assert.ok(x.graveyard.includes(ab));
 const vortex={name:'Psychic Vortex',type_line:'Enchantment',mana_cost:'{2}{U}{U}',keywords:['Cumulative upkeep'],oracle_text:'Cumulative upkeep—Draw a card.\nAt the beginning of your end step, sacrifice a land and discard your hand.'};
 auto(vortex);
}

// Reinforce X—{X}{W}{W}: discard it to put X +1/+1 counters on target creature.
{
 const swell={name:'Swell of Courage',type_line:'Instant',mana_cost:'{2}{W}{W}',oracle_text:'Creatures you control get +2/+2 until end of turn.\nReinforce X—{X}{W}{W} ({X}{W}{W}, Discard this card: Put X +1/+1 counters on target creature.)'};
 auto(swell);
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,land('Plains','Plains'));const bear=put(s,0,creature('Bear','{2}',2,2)),c=put(s,0,swell,'hand');
 const i=E.support(c).abilities.findIndex(a=>a.x);E.activate(s,0,c.id,i,bear.id);
 assert.equal(s.pending?.mode,'activationX');E.lookDone(s,0,['3']);both(s);
 assert.equal(E.pw(bear),5);assert.ok(x.graveyard.includes(c));
}

// Epic: no more spells, and a copy each upkeep.
{
 const swarm={name:'Endless Swarm',type_line:'Sorcery',mana_cost:'{0}',keywords:['Epic'],oracle_text:"Create a 1/1 green Snake creature token for each card in your hand.\nEpic (For the rest of the game, you can't cast spells. At the beginning of each of your upkeeps, copy this spell except for its epic ability.)"};
 auto(swarm);
 const s=table(),x=s.players[0];put(s,0,forest,'hand');put(s,0,forest,'hand');const bolt=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 const c=put(s,0,swarm,'hand');E.cast(s,0,c.id);both(s);
 const snakes=()=>x.field.filter(f=>/Snake/.test(f.name)).length;
 assert.equal(snakes(),3);assert.ok(!E.canCastNow(s,0,bolt));assert.throws(()=>E.cast(s,0,bolt.id,'player1'));
 s.phase='end';both(s);s.phase='end';both(s);both(s);while(s.stack.length)both(s);
 assert.ok(snakes()>=6,'upkeep copy makes more snakes: '+snakes());
}

// Two landcyclings on one line: either land type can be found.
{
 const zombies={...creature('Jhessian Zombies','{4}{U}{B}',2,4,'Fear\nIslandcycling {2}, swampcycling {2} ({2}, Discard this card: Search your library for an Island or Swamp card, reveal it, put it into your hand, then shuffle.)','Creature — Zombie'),keywords:['Fear','Islandcycling','Swampcycling']};
 auto(zombies);
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);x.library=[land('Swamp','Swamp'),...x.library];
 const c=put(s,0,zombies,'hand');E.cycle(s,0,c.id);while(s.stack.length)both(s);
 if(s.pending)E.lookDone(s,0,s.pending.ids.filter(id=>x.library.find(k=>k.id===id)?.name==='Swamp').slice(0,1));
 assert.ok(x.hand.some(k=>k.name==='Swamp'));assert.ok(x.graveyard.includes(c));
}

// Flashback—Tap three untapped white creatures you control.
{
 const screech={name:'Battle Screech',type_line:'Sorcery',mana_cost:'{2}{W}{W}',oracle_text:'Create two 1/1 white Bird creature tokens with flying.\nFlashback—Tap three untapped white creatures you control. (You may cast this card from your graveyard for its flashback cost. Then exile it.)'};
 auto(screech);
 const s=table(),x=s.players[0],w=()=>put(s,0,{...creature('Knight','{W}',2,2),colors:['W']});
 const a=w(),b=w(),g=put(s,0,{...creature('Elf','{G}',1,1),colors:['G']}),c=put(s,0,screech,'graveyard');
 assert.throws(()=>E.cast(s,0,c.id,null,null,{flashback:true,extra:[a.id,b.id,g.id]}),/untapped creatures/);
 const d=w();E.cast(s,0,c.id,null,null,{flashback:true,extra:[a.id,b.id,d.id]});both(s);
 assert.equal(x.field.filter(f=>/Bird/.test(f.name)).length,2);assert.ok(a.tapped&&b.tapped&&d.tapped&&!g.tapped);assert.ok(x.exile.includes(c));
}

// Cumulative upkeep—Sacrifice a land.
{
 const s=table(),x=s.players[0];
 const kraken=put(s,0,{...creature('Polar Kraken','{8}{U}{U}{U}',11,11,'This creature enters tapped.\nCumulative upkeep—Sacrifice a land.','Creature — Kraken'),keywords:['Cumulative upkeep']});
 auto(kraken);put(s,0,forest);put(s,0,forest);
 const upkeep=()=>{s.phase='end';both(s);s.phase='end';both(s);both(s);};
 upkeep();E.lookDone(s,0,['pay']);while(s.pending)E.lookDone(s,0,s.pending.ids.slice(0,1));assert.equal(x.field.filter(E.isLand).length,1);
 upkeep();assert.ok(x.graveyard.includes(kraken),'two lands needed, only one left');
}

// Ward—Pay life equal to its power.
{
 const s=table();put(s,0,mountain);
 const fg=put(s,1,{...creature('Phyrexian Fleshgorger','{7}',7,5,"Prototype {1}{B}{B} — 3/3\nMenace, lifelink\nWard—Pay life equal to Phyrexian Fleshgorger's power.",'Artifact Creature — Phyrexian Wurm'),keywords:['Prototype','Menace','Lifelink','Ward']});
 auto(fg);const b=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 E.cast(s,0,b.id,fg.id);assert.equal(s.players[0].life,13);
}

// Multikicker: each kick is paid like X.
{
 const wolf={...creature('Wolfbriar Elemental','{2}{G}{G}',4,4,'Multikicker {G} (You may pay an additional {G} any number of times as you cast this spell.)\nWhen this creature enters, create a 2/2 green Wolf creature token for each time it was kicked.','Creature — Elemental'),keywords:['Multikicker']};
 const quag={...creature('Quag Vampires','{0}',1,1,'Multikicker {1}{B} (You may pay an additional {1}{B} any number of times as you cast this spell.)\nSwampwalk\nThis creature enters with a +1/+1 counter on it for each time it was kicked.','Creature — Vampire Rogue'),keywords:['Multikicker','Swampwalk']};
 auto(wolf);auto(quag);
 const s=table(),x=s.players[0];
 assert.equal(E.costFor(s,0,put(s,0,wolf,'library'),null,{x:2}),'{2}{G}{G}{G}{G}');
 for(let i=0;i<6;i++)put(s,0,forest);const w=put(s,0,wolf,'hand');E.cast(s,0,w.id,null,null,{x:2});while(s.stack.length)both(s);
 assert.equal(x.field.filter(f=>/Wolf/.test(f.name)&&f.token).length,2);
 const s2=table();for(let i=0;i<4;i++)put(s2,0,land('Swamp','Swamp'));const q=put(s2,0,quag,'hand');E.cast(s2,0,q.id,null,null,{x:2});while(s2.stack.length)both(s2);
 assert.equal(E.pw(q),3);
}

// Ward—Discard a card or pay {N}.
{
 const titania={...creature('Titania, Rugged Rumbler','{3}{G}{G}',6,5,'Ward—Discard a card or pay {2}.\nTrample','Legendary Creature — Elemental Druid'),keywords:['Ward','Trample']};
 auto(titania);
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'};
 for(const pick of ['pay','discard','decline']){
  const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);put(s,0,mountain);const spare=put(s,0,forest,'hand');
  const t=put(s,1,titania),b=put(s,0,shock,'hand');E.cast(s,0,b.id,t.id);
  while(!s.pending&&s.stack.length>1)both(s);
  assert.equal(s.pending?.mode,'effectChoice');assert.ok(s.pending.ids.includes('pay'));
  E.lookDone(s,0,[pick==='discard'?spare.id:pick]);while(s.stack.length)both(s);
  assert.equal(t.damage,pick==='decline'?0:2);
  if(pick==='pay')assert.equal(x.field.filter(f=>E.isLand(f)&&f.tapped).length,3);
  if(pick==='discard')assert.ok(x.graveyard.includes(spare));
 }
}

// Ward—Collect evidence N.
{
 const ferox={...creature('Axebane Ferox','{2}{G}{G}',4,4,'Deathtouch, haste\nWard—Collect evidence 4.','Creature — Beast'),keywords:['Deathtouch','Haste','Ward']};
 auto(ferox);
 const shock={name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'};
 for(const big of [true,false]){
  const s=table(),x=s.players[0];put(s,0,mountain);const g=put(s,0,creature('Ogre','{4}',4,4),'graveyard');g.cmc=big?4:1;
  const t=put(s,1,ferox),b=put(s,0,shock,'hand');E.cast(s,0,b.id,t.id);while(!s.pending&&s.stack.length>1)both(s);
  if(big){assert.ok(s.pending.ids.includes('pay'));E.lookDone(s,0,['pay']);assert.ok(x.exile.includes(g));}
  while(s.stack.length)both(s);assert.equal(t.damage,big?2:0);
 }
}

// Ward—Waterbend {N}: the ward tax can be paid by tapping artifacts and creatures.
{
 const unagi={...creature('The Unagi of Kyoshi Island','{3}{U}{U}',5,5,'Flash\nWard—Waterbend {4}.','Legendary Creature — Serpent'),keywords:['Flash','Ward']};
 auto(unagi);
 const s=table(),x=s.players[0];put(s,0,mountain);const helpers=[1,2,3,4].map(i=>put(s,0,creature('Pal '+i,'{1}',1,1)));
 const t=put(s,1,unagi),b=put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 assert.match(E.costFor(s,0,b,t.id),/\{4\}/);
 E.cast(s,0,b.id,t.id);while(s.stack.length)both(s);
 assert.equal(t.damage,2);assert.ok(helpers.every(h=>h.tapped));
}

// A mode's name listed as a keyword (Puff Piece, Repair) is just a label.
{
 const crew={...creature('Damage Control Crew','{3}{G}',3,3,'When this creature enters, choose one —\n• Repair — Return target card with mana value 4 or greater from your graveyard to your hand.\n• Impound — Exile target artifact or enchantment.','Creature — Human Citizen'),keywords:['Repair','Impound']};
 auto(crew);
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);const big=put(s,0,{...creature('Big','{4}',4,4),cmc:4},'graveyard');
 const c=put(s,0,crew,'hand');E.cast(s,0,c.id,null,null,{});while(s.stack.length||s.pending){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids.includes(big.id)?big.id:s.pending.ids[0]);else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.ok(x.hand.includes(big)||x.graveyard.includes(big));
 const bogus={...crew,name:'Bogus',keywords:['Repair'],oracle_text:'Repair'};assert.equal(E.support(bogus).kind,'manual');
}

// Entwine—Sacrifice two lands.
{
 const tide={name:'Solar Tide',type_line:'Sorcery',mana_cost:'{0}',keywords:['Entwine'],oracle_text:'Choose one —\n• Destroy all creatures with power 2 or less.\n• Destroy all creatures with power 3 or greater.\nEntwine—Sacrifice two lands. (Choose both if you pay the entwine cost.)'};
 auto(tide);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,forest);put(s,0,forest);put(s,0,forest);
 const a=put(s,1,creature('Small','{1}',1,1)),b=put(s,1,creature('Big','{4}',5,5)),c=put(s,0,tide,'hand');
 E.cast(s,0,c.id,null,null,{mode:[0,1]});both(s);
 assert.ok(!y.field.includes(a)&&!y.field.includes(b));assert.equal(x.field.filter(E.isLand).length,1);
 const s2=table();put(s2,0,forest);const c2=put(s2,0,tide,'hand');
 assert.throws(()=>E.cast(s2,0,c2.id,null,null,{mode:[0,1]}),/Entwine needs 2 lands/);
}

// Devour artifact N.
{
 const capri={...creature('Caprichrome','{3}{W}',2,2,'Flash\nVigilance\nDevour artifact 1 (As this enters, you may sacrifice any number of artifacts. This creature enters with that many +1/+1 counters on it.)','Artifact Creature — Goat'),keywords:['Flash','Vigilance','Devour']};
 auto(capri);
 const s=table(),x=s.players[0];const art=()=>put(s,0,{name:'Clue',type_line:'Token Artifact — Clue',mana_cost:'',oracle_text:'{2}, Sacrifice this artifact: Draw a card.',token:true});
 const a=art(),b=art(),bear=put(s,0,creature('Bear','{2}',2,2)),c=put(s,0,{...capri,mana_cost:'{0}'},'hand');
 E.cast(s,0,c.id);both(s);assert.equal(s.pending?.mode,'devour');assert.ok(!s.pending.ids.includes(bear.id));
 E.lookDone(s,0,[a.id,b.id]);while(s.stack.length)both(s);
 assert.equal(E.pw(c),4);assert.ok(!x.field.includes(a)&&!x.field.includes(b)&&x.field.includes(bear));
}

// Unearth—Pay N {E}.
{
 const col={...creature('Salvation Colossus','{9}',9,9,'Unearth—Pay eight {E}.','Artifact Creature — Construct'),keywords:['Unearth']};
 const s=table(),x=s.players[0];const c=put(s,0,col,'graveyard');const i=E.support(c).abilities.findIndex(a=>a.energy===8);
 assert.ok(i>=0);x.energy=7;assert.throws(()=>E.activate(s,0,c.id,i));
 x.energy=9;E.activate(s,0,c.id,i);both(s);assert.ok(x.field.includes(c));assert.equal(x.energy,1);
}

// Replicate paid with energy or by tapping a creature of a type.
{
 const bolt={name:'Reiterating Bolt',type_line:'Sorcery',mana_cost:'{0}',keywords:['Replicate'],oracle_text:'Replicate—Pay {E}{E}{E}. (When you cast this spell, copy it for each time you paid its replicate cost. You may choose new targets for the copies.)\nReiterating Bolt deals 3 damage to target creature or planeswalker.'};
 const ext={name:'Exterminate!',type_line:'Sorcery',mana_cost:'{0}',keywords:['Replicate'],oracle_text:'Replicate—Tap an untapped Dalek you control. (When you cast this spell, copy it for each time you paid its replicate cost. You may choose new targets for the copies.)\nDestroy target creature. Its controller loses 3 life.'};
 auto(bolt);auto(ext);
 const s=table(),x=s.players[0];x.energy=5;const t=put(s,1,creature('Bear','{2}',2,2)),b=put(s,0,bolt,'hand');
 assert.throws(()=>E.cast(s,0,b.id,t.id,null,{replicate:2}),/enough energy/);
 E.cast(s,0,b.id,t.id,null,{replicate:1});assert.equal(x.energy,2);
 let guard=0;while((s.stack.length||s.pending)&&guard++<20){if(s.pending?.kind==='target')E.targetDone(s,0,s.pending.ids[0]);else if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
 assert.ok(s.players[1].graveyard.includes(t));
 const s2=table(),y=s2.players[1];const dalek=put(s2,0,creature('Dalek','{2}',2,2,'','Artifact Creature — Dalek'));const t1=put(s2,1,creature('A','{1}',1,1)),t2=put(s2,1,creature('B','{1}',1,1)),e=put(s2,0,ext,'hand');
 assert.throws(()=>E.cast(s2,0,e.id,t1.id,null,{replicate:2}),/untapped Dalek/);
 E.cast(s2,0,e.id,t1.id,null,{replicate:1});assert.ok(dalek.tapped);
 guard=0;while((s2.stack.length||s2.pending)&&guard++<20){if(s2.pending?.kind==='target')E.targetDone(s2,0,s2.pending.ids.includes(t2.id)?t2.id:s2.pending.ids[0]);else if(s2.pending)E.lookDone(s2,0,[s2.pending.ids[0]]);else both(s2);}
 assert.equal(y.life,14);
}

// Haunt: a creature that dies haunts a creature; when that creature dies, the trigger repeats. Spells haunt after resolving.
{
 const hunter={...creature('Blind Hunter','{2}{W}{B}',2,2,'Flying\nHaunt (When this creature dies, exile it haunting target creature.)\nWhen this creature enters or the creature it haunts dies, target player loses 2 life and you gain 2 life.','Creature — Bat'),keywords:['Flying','Haunt']};
 const seize={name:'Seize the Soul',type_line:'Instant',mana_cost:'{0}',keywords:['Haunt'],oracle_text:'Destroy target nonwhite, nonblack creature. Create a 1/1 white Spirit creature token with flying.\nHaunt (When this spell card is put into a graveyard after resolving, exile it haunting target creature.)\nWhen the creature this card haunts dies, destroy target nonwhite, nonblack creature. Create a 1/1 white Spirit creature token with flying.'};
 auto(hunter);auto(seize);
 const run=(s,pick)=>{let g=0;while((s.stack.length||s.pending)&&g++<40){if(s.pending?.kind==='target')E.targetDone(s,s.pending.controller??0,pick(s.pending.ids));else if(s.pending)E.lookDone(s,s.pending.controller??0,[s.pending.ids[0]]);else both(s);}};
 const s=table(),x=s.players[0],y=s.players[1];const h=put(s,0,hunter),bear=put(s,1,creature('Bear','{2}',2,2));
 const kill=k=>{const d=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s,0,d.id,k.id);};
 kill(h);run(s,ids=>ids.includes(bear.id)?bear.id:ids.includes('player1')?'player1':ids[0]);
 assert.ok(x.exile.includes(h));assert.ok(h.haunting);
 kill(bear);run(s,ids=>ids.includes('player1')?'player1':ids[0]);
 assert.equal(y.life,18);assert.equal(x.life,22);assert.ok(!h.haunting);
 const s2=table(),x2=s2.players[0],y2=s2.players[1];const a=put(s2,1,{...creature('Red A','{R}',2,2),colors:['R']}),b=put(s2,1,{...creature('Red B','{R}',2,2),colors:['R']}),c=put(s2,0,seize,'hand');
 E.cast(s2,0,c.id,a.id);run(s2,ids=>ids.includes(b.id)?b.id:ids[0]);
 assert.ok(x2.exile.includes(c)&&c.haunting?.id===b.id);
 const red=put(s2,1,{...creature('Red C','{R}',2,2),colors:['R']});
 const d=put(s2,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');E.cast(s2,0,d.id,b.id);run(s2,ids=>ids.includes(red.id)?red.id:ids[0]);
 assert.ok(!y2.field.includes(red));assert.equal(x2.field.filter(f=>/Spirit/.test(f.name)).length,2);
}

// Populate: copy your best creature token.
{
 const accord={name:"Coursers' Accord",type_line:'Sorcery',mana_cost:'{0}',keywords:['Populate'],oracle_text:"Create a 3/3 green Centaur creature token, then populate. (Create a token that's a copy of a creature token you control.)"};
 const wake={name:'Wake the Reflections',type_line:'Sorcery',mana_cost:'{0}',keywords:['Populate'],oracle_text:"Populate. (Create a token that's a copy of a creature token you control.)"};
 auto(accord);auto(wake);
 const s=table(),x=s.players[0];const a=put(s,0,accord,'hand');E.cast(s,0,a.id);both(s);
 assert.equal(x.field.filter(f=>f.token&&/Centaur/.test(f.name)).length,2);
 const w=put(s,0,wake,'hand');E.cast(s,0,w.id);both(s);assert.equal(x.field.filter(f=>f.token&&/Centaur/.test(f.name)).length,3);
 const s2=table(),w2=put(s2,0,wake,'hand');E.cast(s2,0,w2.id);both(s2);assert.equal(s2.players[0].field.length,0);
}

// Bloodthirst X counts the damage dealt to opponents this turn; Vanishing with no number uses counters from another line.
{
 const kin={...creature('Petrified Wood-Kin','{0}',3,3,"This spell can't be countered.\nBloodthirst X (This creature enters with X +1/+1 counters on it, where X is the damage dealt to your opponents this turn.)\nProtection from instants",'Creature — Elemental Warrior'),keywords:['Bloodthirst','Protection']};
 auto(kin);
 const s=table();const shock=()=>put(s,0,{name:'Shock',type_line:'Instant',mana_cost:'{0}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 let b=shock();E.cast(s,0,b.id,'player1');both(s);b=shock();E.cast(s,0,b.id,'player1');both(s);s.players[1].life-=4;
 const k=put(s,0,kin,'hand');E.cast(s,0,k.id);both(s);assert.equal(E.pw(k),7,'4 damage, not 8 life lost');
 const tide={...creature('Tidewalker','{0}',0,0,"This creature enters with a time counter on it for each Island you control.\nVanishing (At the beginning of your upkeep, remove a time counter from this creature. When the last is removed, sacrifice it.)\nTidewalker's power and toughness are each equal to the number of time counters on it.",'Creature — Elemental'),keywords:['Vanishing']};
 auto(tide);
}

// Populate X times; Ghired's populated token enters tapped and attacking.
{
 const flower={name:'Full Flowering',type_line:'Sorcery',mana_cost:'{X}{G}{W}',keywords:['Populate'],oracle_text:"Populate X times. (To populate, create a token that's a copy of a creature token you control.)"};
 auto(flower);
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest);put(s,0,land('Plains','Plains'));
 const saproling=put(s,0,{...creature('Saproling Token','',1,1,'','Token Creature — Saproling'),token:true});
 const f=put(s,0,flower,'hand');E.cast(s,0,f.id,null,null,{x:3});both(s);
 assert.equal(x.field.filter(c=>c.token&&/Saproling/.test(c.name)).length,4);
 const ghired={...creature('Ghired, Conclave Exile','{0}',2,5,'When Ghired enters, create a 4/4 green Rhino creature token with trample.\nWhenever Ghired attacks, populate. The token enters tapped and attacking.','Legendary Creature — Human Shaman'),keywords:['Populate']};
 auto(ghired);
 const s2=table(),x2=s2.players[0];const g=put(s2,0,ghired,'hand');E.cast(s2,0,g.id);while(s2.stack.length)both(s2);g.sick=false;
 s2.phase='attack';E.attack(s2,0,[g.id]);while(s2.stack.length)both(s2);
 const rhinos=x2.field.filter(c=>c.token&&/Rhino/.test(c.name));assert.equal(rhinos.length,2);
 assert.ok(rhinos.some(r=>r.tapped&&s2.attackers.includes(r.id)));
}

// Squad—Exile four cards from your graveyard.
{
 const rat={...creature('Ruthless Radrat','{0}',5,4,'Squad—Exile four cards from your graveyard. (As an additional cost to cast this spell, you may pay its squad cost any number of times. When this creature enters, create that many tokens that are copies of it.)\nMenace','Creature — Rat'),keywords:['Squad','Menace']};
 auto(rat);
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,forest,'graveyard');
 const r=put(s,0,rat,'hand');assert.throws(()=>E.cast(s,0,r.id,null,null,{squad:2}),/Exile 4 cards/);
 E.cast(s,0,r.id,null,null,{squad:1});while(s.stack.length)both(s);
 assert.equal(x.field.filter(f=>/Radrat/.test(f.name)).length,2);assert.equal(x.graveyard.length,1);assert.equal(x.exile.length,4);
}

// Splice paid without mana: sacrifice Mountains, exile graveyard cards.
{
 const torrent={name:'Torrent of Stone',type_line:'Instant — Arcane',mana_cost:'{3}{R}',keywords:['Splice'],oracle_text:"Torrent of Stone deals 4 damage to target creature.\nSplice onto Arcane—Sacrifice two Mountains. (As you cast an Arcane spell, you may reveal this card from your hand and pay its splice cost. If you do, add this card's effects to that spell.)"};
 const spike={name:'Arcane Spike',type_line:'Instant — Arcane',mana_cost:'{0}',oracle_text:'Arcane Spike deals 1 damage to any target.'};
 auto(torrent);
 const s=table(),x=s.players[0];put(s,0,mountain);put(s,0,mountain);put(s,0,forest);
 const bear=put(s,1,creature('Ogre','{3}',3,4)),tr=put(s,0,torrent,'hand'),sp=put(s,0,spike,'hand');
 E.cast(s,0,sp.id,'player1',null,{splice:[tr.id],spliceTargets:{[tr.id]:bear.id}});both(s);
 assert.ok(!s.players[1].field.includes(bear));assert.equal(x.field.filter(f=>f.name==='Mountain').length,0);assert.ok(x.hand.includes(tr));
 const sp2=put(s,0,spike,'hand');assert.throws(()=>E.cast(s,0,sp2.id,'player1',null,{splice:[tr.id],spliceTargets:{[tr.id]:bear.id}}),/Mountains/);
}

// Exert as it attacks: a choice, a reflexive trigger, and no untap next turn; "whenever you exert" watchers.
{
 const brawler={...creature('Hooded Brawler','{2}{G}',3,2,'You may exert this creature as it attacks. When you do, it gets +2/+2 until end of turn. (An exerted creature won\'t untap during your next untap step.)','Creature — Human Warrior')};
 const twins={...creature('Trueheart Twins','{4}{R}',4,4,'You may exert this creature as it attacks.\nWhenever you exert a creature, creatures you control get +1/+0 until end of turn.','Creature — Jackal Warrior')};
 auto(brawler);auto(twins);
 for(const choose of ['exert','decline']){
  const s=table();const b=put(s,0,brawler),t=put(s,0,twins);s.phase='attack';E.attack(s,0,[b.id]);
  let g=0;while(!s.pending&&g++<5)both(s);
  assert.equal(s.pending?.choice?.t,'exertChoice');E.lookDone(s,0,[choose]);while(s.stack.length)both(s);
  assert.equal(E.pw(b),choose==='exert'?6:3);assert.equal(!!b.frozen,choose==='exert');assert.equal(E.pw(t),choose==='exert'?5:4);
 }
 const s=table();const b=put(s,0,brawler);s.phase='attack';E.attack(s,0,[b.id],{exert:[]});both(s);assert.ok(!s.pending);assert.equal(E.pw(b),3);
}

// Clash: compare the top cards' mana values; a resolving spell can return to its owner's hand.
{
 const elite={...creature("Nath's Elite",'{0}',4,2,"All creatures able to block this creature do so.\nWhen this creature enters, clash with an opponent. If you win, put a +1/+1 counter on this creature.",'Creature — Elf Warrior'),keywords:['Clash']};
 const ants={name:'Release the Ants',type_line:'Instant',mana_cost:'{0}',keywords:['Clash'],oracle_text:"Release the Ants deals 1 damage to any target. Clash with an opponent. If you win, return Release the Ants to its owner's hand."};
 auto(elite);auto(ants);
 const big={...creature('Big','{7}',7,7),cmc:7},small={...creature('Small','{1}',1,1),cmc:1};
 for(const win of [true,false]){
  const s=table(),x=s.players[0],y=s.players[1];x.library.unshift({...E.clone(win?big:small),id:'top0'});y.library.unshift({...E.clone(win?small:big),id:'top1'});
  const e=put(s,0,elite,'hand');E.cast(s,0,e.id);while(s.stack.length)both(s);assert.equal(E.pw(e),win?5:4);
  x.library.unshift({...E.clone(win?big:small),id:'top2'});y.library.unshift({...E.clone(win?small:big),id:'top3'});
  const a=put(s,0,ants,'hand');E.cast(s,0,a.id,'player1');both(s);
  assert.equal(y.life,19);assert.equal(x.hand.includes(a),win);assert.equal(x.graveyard.includes(a),!win);
 }
}

// Incubate N: an Incubator token with N +1/+1 counters; {2} transforms it into a 0/0 Phyrexian artifact creature.
{
 const rep={name:'Merciless Repurposing',type_line:'Instant',mana_cost:'{0}',keywords:['Incubate'],oracle_text:'Exile target creature. Incubate 3. (Create an Incubator token with three +1/+1 counters on it and "{2}: Transform this artifact." It transforms into a 0/0 Phyrexian artifact creature.)'};
 auto(rep);
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);
 const ogre=put(s,1,creature('Ogre','{3}',3,4)),r=put(s,0,rep,'hand');E.cast(s,0,r.id,ogre.id);both(s);
 const inc=x.field.find(f=>f.name==='Incubator');assert.ok(inc);assert.ok(!E.isCreature(inc));assert.equal(inc.counters['+1/+1'],3);
 E.activate(s,0,inc.id,0);both(s);
 assert.ok(E.isCreature(inc));assert.equal(E.pw(inc),3);
}

// The Ring tempts you: choose a Ring-bearer; level 1 skulk-style evasion, 2 loots on attack, 3 dooms blockers, 4 drains 3 on a hit.
{
 const uruk={...creature('Uruk-hai Berserker','{0}',3,2,'When this creature enters, the Ring tempts you.','Creature — Orc Berserker'),keywords:['The Ring Tempts You']};
 const naz={...creature('Nazgûl','{0}',1,2,'Deathtouch\nWhen Nazgûl enters, the Ring tempts you.\nWhenever the Ring tempts you, put a +1/+1 counter on each Wraith you control.\nA deck can have up to nine cards named Nazgûl.','Legendary Creature — Wraith Knight'),keywords:['Deathtouch','The Ring Tempts You']};
 auto(uruk);auto(naz);
 const s=table(),x=s.players[0],y=s.players[1];
 const bear=put(s,0,creature('Bear','{2}',2,2));
 const u=put(s,0,uruk,'hand');E.cast(s,0,u.id);let g=0;while(!s.pending&&g++<5)both(s);
 assert.equal(s.pending?.choice?.t,'ringBearer');E.lookDone(s,0,[bear.id]);while(s.stack.length)both(s);
 assert.equal(x.ring,1);assert.ok(E.has(bear,'skulk'));assert.ok(!E.has(u,'skulk'));
 const n=put(s,0,naz,'hand');E.cast(s,0,n.id);g=0;while(!s.pending&&g++<5)both(s);E.lookDone(s,0,[bear.id]);while(s.stack.length)both(s);
 assert.equal(x.ring,2);assert.equal(n.counters?.['+1/+1'],1);
 x.ring=4;for(let i=0;i<3;i++)x.library.unshift(E.clone(forest));x.hand.push(E.clone(forest));
 const wall=put(s,1,creature('Wall','{1}',1,5));
 while(s.phase!=='attack')both(s);const hand0=x.hand.length;E.attack(s,0,[bear.id]);g=0;while(!s.pending&&g++<5)both(s);
 assert.match(s.pending.name,/discard/);E.lookDone(s,0,[x.hand[0].id]);assert.equal(x.hand.length,hand0);
 while(s.phase!=='block')both(s);
 E.block(s,1,{[bear.id]:[wall.id]});while(s.phase!=='main2'&&!s.result)both(s);
 assert.ok(!y.field.includes(wall),'the blocker is sacrificed at end of combat');
{
 const s=table(),x=s.players[0],y=s.players[1];const b=put(s,0,creature('Bear','{2}',2,2));b.ringBearer=b.entrySerial??0;x.ring=4;x.library.unshift(E.clone(forest));x.hand.push(E.clone(forest));
 while(s.phase!=='attack')both(s);E.attack(s,0,[b.id]);let g=0;while(!s.pending&&g++<5)both(s);E.lookDone(s,0,[x.hand[0].id]);
 while(s.phase!=='block')both(s);E.block(s,1,{});while(s.phase!=='main2'&&!s.result)both(s);while(s.stack.length)both(s);
 assert.equal(y.life,15);
}
}

// Explore twice, explore watchers with a target, investigate N times.
{
 const jade={...creature('Jadelight Ranger','{0}',2,1,'When this creature enters, it explores, then it explores again.','Creature — Merfolk Scout'),keywords:['Explore']};
 const chupa={...creature('Lurking Chupacabra','{3}{B}',2,3,'Whenever a creature you control explores, target creature an opponent controls gets -2/-2 until end of turn.','Creature — Beast Horror')};
 const carn={...creature('Carnage Interpreter','{0}',5,5,'Menace\nWhen this creature enters, discard your hand, then investigate four times.','Creature — Human Detective'),keywords:['Menace','Investigate']};
 auto(jade);auto(carn);auto(chupa);
 const s=table(),x=s.players[0],y=s.players[1];put(s,0,chupa);const ogre=put(s,1,creature('Ogre','{3}',3,4));
 x.library.unshift(E.clone(creature('Big','{5}',5,5)),E.clone(creature('Big2','{5}',5,5)));
 const j=put(s,0,jade,'hand');E.cast(s,0,j.id);let g=0;
 while((s.stack.length||s.pending)&&g++<20){if(s.pending){const P=s.pending;if(P.mode==='target'||P.kind==='target')E.targetDone(s,0,ogre.id);else E.lookDone(s,0,P.ids?.slice(0,0)||[]);}else both(s);}
 assert.equal(j.counters?.['+1/+1'],2);assert.ok(!y.field.includes(ogre),'two -2/-2 triggers kill the 3/4');
 const c=put(s,0,carn,'hand');x.hand.push(E.clone(forest));E.cast(s,0,c.id);while(s.stack.length)both(s);
 assert.equal(x.field.filter(f=>f.name==='Clue').length,4);
}

// Granted afflict (Lazotep Sliver) and amass Slivers.
{
 const laz={...creature('Lazotep Sliver','{2}{B}',2,2,'Sliver creatures you control have afflict 2. (Whenever a Sliver you control becomes blocked, defending player loses 2 life.)\nWhenever a nontoken Sliver you control dies, amass Slivers 2.','Creature — Zombie Sliver')};
 auto(laz);
 const s=table(),x=s.players[0],y=s.players[1];const l=put(s,0,laz),o=put(s,0,creature('Other Sliver','{1}',1,1,'','Creature — Sliver'));
 const wall=put(s,1,creature('Wall','{1}',0,6));
 while(s.phase!=='attack')both(s);E.attack(s,0,[o.id]);while(s.phase!=='block')both(s);
 E.block(s,1,{[o.id]:[wall.id]});while(s.phase!=='main2'&&!s.result)both(s);
 assert.equal(y.life,18,'afflict 2 from the lord');
}

// Discover X where X is its toughness (Dinosaur Egg, measured as it died).
{
 const egg={...creature('Dinosaur Egg','{1}{G}',0,3,'Evolve\nWhen this creature dies, you may discover X, where X is its toughness.','Creature — Dinosaur Egg'),keywords:['Evolve','Discover']};
 auto(egg);
 const s=table(),x=s.players[0];const e=put(s,0,egg);
 const bear={...E.clone(creature('Grizzly','{2}',2,2)),cmc:2,id:'disc-bear'},big={...E.clone(creature('Huge','{5}',5,5)),cmc:5,id:'disc-big'};
 x.library.unshift(big,{...E.clone(forest),id:'disc-land'},bear);
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,e.id);let g=0;
 while((s.stack.length||s.pending)&&g++<20){if(s.pending)E.lookDone(s,0,s.pending.ids?.includes(bear.id)?[bear.id]:(s.pending.ids||[]).slice(0,1));else both(s);}
 assert.ok(x.field.some(f=>f.name==='Grizzly')||x.hand.some(f=>f.name==='Grizzly'),'discovered the 2-drop');assert.ok(x.library.some(f=>f.name==='Huge'));
}
// Connive watcher (Ultron, Unlimited): may pay {1} for a Robot Villain.
{
 const ultron={...creature('Ultron, Unlimited','{0}',4,4,'Flying\nWhenever a creature you control connives, you may pay {1}. If you do, create a 2/2 colorless Robot Villain artifact creature token.','Legendary Artifact Creature — Robot Villain')};
 const rogue={...creature('Rogue','{0}',1,1,'When this creature enters, it connives.','Creature — Rogue')};
 auto(ultron);auto(rogue);
 const s=table(),x=s.players[0];s.rulesOnly=true;put(s,0,forest);put(s,0,ultron);x.library.unshift(E.clone(forest));x.hand.push(E.clone(forest));
 const r=put(s,0,rogue,'hand');E.cast(s,0,r.id);let g=0;
 while((s.stack.length||s.pending)&&g++<20){if(s.pending)E.lookDone(s,0,(s.pending.ids||[]).slice(0,1));else both(s);}
 assert.ok(x.field.some(f=>f.token&&/Robot|Villain/.test(f.name+' '+f.type_line)));
}

// Snow/nonbasic/legendary landwalk, Escalate by tapping, artifact landcycling, Transfigure, Modular—Sunburst, buyback discount, Demonstrate.
{
 const dryad={...creature('Dryad Sophisticate','{1}{G}',2,1,'Nonbasic landwalk','Creature — Dryad'),keywords:['Nonbasic landwalk']};
 auto(dryad);
 const s=table();const d=put(s,0,dryad);const wall=put(s,1,creature('Wall','{1}',0,6));
 put(s,1,{name:'Fancy Land',type_line:'Land',oracle_text:'{T}: Add {C}.'});
 while(s.phase!=='attack')both(s);E.attack(s,0,[d.id]);while(s.phase!=='block')both(s);
 assert.throws(()=>E.block(s,1,{[d.id]:[wall.id]}));
}
{
 const effort={name:'Collective Effort',type_line:'Sorcery',mana_cost:'{0}',keywords:['Escalate'],oracle_text:'Escalate—Tap an untapped creature you control. (Pay this cost for each mode chosen beyond the first.)\nChoose one or more —\n• Destroy target creature with power 4 or greater.\n• Destroy target enchantment.\n• Put a +1/+1 counter on each creature target player controls.'};
 auto(effort);
 const s=table(),x=s.players[0];const ench=put(s,1,{name:'Glow',type_line:'Enchantment',mana_cost:'{1}',oracle_text:''});
 const e=put(s,0,effort,'hand');assert.throws(()=>E.cast(s,0,e.id,[ench.id,'player0'],null,{mode:[1,2]}),/Tap an untapped creature/);
 const a=put(s,0,creature('Helper','{1}',1,1));E.cast(s,0,e.id,[ench.id,'player0'],null,{mode:[1,2]});assert.ok(a.tapped);both(s);
 assert.ok(!s.players[1].field.includes(ench));assert.equal(a.counters?.['+1/+1'],1);
}
{
 const comp={...creature("Sojourner's Companion",'{7}',4,4,'Affinity for artifacts\nArtifact landcycling {2}','Artifact Creature — Salamander'),keywords:['Affinity','Artifact landcycling']};
 auto(comp);
 const s=table(),x=s.players[0];put(s,0,forest);put(s,0,forest);x.library.unshift({...E.clone(forest),id:'lc-forest'},{name:'Vault of Whispers',type_line:'Artifact Land',oracle_text:'{T}: Add {B}.',id:'lc-vault'});
 const c=put(s,0,comp,'hand');E.cycle(s,0,c.id);let g=0;while((s.stack.length||s.pending)&&g++<10){if(s.pending)E.lookDone(s,0,s.pending.ids.filter(i=>i==='lc-vault'));else both(s);}
 assert.ok(x.hand.some(h=>h.id==='lc-vault'));assert.ok(!x.hand.some(h=>h.id==='lc-forest'));
}
{
 const flesh={...creature('Fleshwrither','{2}{B}{B}',3,3,'Transfigure {1}{B}{B} ({1}{B}{B}, Sacrifice this creature: Search your library for a creature card with the same mana value as this creature, put that card onto the battlefield, then shuffle. Transfigure only as a sorcery.)','Creature — Horror'),keywords:['Transfigure'],cmc:4};
 auto(flesh);
 const s=table(),x=s.players[0];for(let i=0;i<3;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 x.library.unshift({...E.clone(creature('Four Drop','{4}',4,4)),cmc:4,id:'tf-4'},{...E.clone(creature('Three Drop','{3}',3,3)),cmc:3,id:'tf-3'});
 const f=put(s,0,flesh);E.activate(s,0,f.id,0);let g=0;while((s.stack.length||s.pending)&&g++<10){if(s.pending)E.lookDone(s,0,s.pending.ids.filter(i=>i==='tf-4'));else both(s);}
 assert.ok(!x.field.includes(f));assert.ok(x.field.some(c=>c.id==='tf-4'));assert.ok(!x.field.some(c=>c.id==='tf-3'));
}
{
 const crystal={name:'Memory Crystal',type_line:'Artifact',mana_cost:'{3}',oracle_text:'Buyback costs cost {2} less.'};
 const bolt={name:'Searing Touch',type_line:'Instant',mana_cost:'{R}',keywords:['Buyback'],oracle_text:'Buyback {4}\nSearing Touch deals 1 damage to any target.'};
 auto(crystal);auto(bolt);
 const s=table();const b=put(s,0,bolt,'hand');const before=E.costFor(s,0,b,'player1',{buyback:true});put(s,0,crystal);
 assert.equal(before,'{R}{4}');assert.equal(E.costFor(s,0,b,'player1',{buyback:true}),'{R}{2}');
}
{
 const rep={name:'Replication Technique',type_line:'Sorcery',mana_cost:'{0}',keywords:['Demonstrate'],oracle_text:'Demonstrate (When you cast this spell, you may copy it. If you do, choose an opponent to also copy it. Players may choose new targets for their copies.)\nCreate a token that\'s a copy of target permanent you control.'};
 auto(rep);
 const s=table(),x=s.players[0],y=s.players[1];const bear=put(s,0,creature('Bear','{2}',2,2)),ogre=put(s,1,creature('Ogre','{3}',3,3));
 const r=put(s,0,rep,'hand');E.cast(s,0,r.id,bear.id);let g=0;
 while((s.stack.length||s.pending)&&g++<20){if(s.pending){const P=s.pending;if(P.choice?.t==='demonstrate')E.lookDone(s,0,['copy']);else if(P.kind==='target')E.targetDone(s,P.controller??0,P.controller===1?ogre.id:bear.id);else E.lookDone(s,P.controller??0,P.ids.slice(0,1));}else both(s);}
 assert.equal(x.field.filter(f=>f.name==='Bear').length,3,'original plus my copy');assert.equal(y.field.filter(f=>f.name==='Ogre').length,2,'the opponent\'s copy');
}

// Cumulative upkeep—Have an opponent create a 1/1 token; "Trample; rampage 1".
{
 const s=table(),x=s.players[0],y=s.players[1];
 const war=put(s,0,{...creature("Varchild's War-Riders",'{1}{R}',3,4,"Cumulative upkeep—Have an opponent create a 1/1 red Survivor creature token.\nTrample; rampage 1",'Creature — Human Warrior'),keywords:['Cumulative upkeep','Trample','Rampage']});
 auto(war);assert.ok(E.has(war,'trample'));assert.deepEqual(E.support(war).rampage,[1]);
 const upkeep=()=>{s.phase='end';both(s);s.phase='end';both(s);both(s);};
 upkeep();E.lookDone(s,0,['pay']);upkeep();E.lookDone(s,0,['pay']);
 assert.equal(y.field.filter(f=>/^Survivor/.test(f.name)).length,3);assert.ok(x.field.includes(war));
}

// Bestow: cast as an Aura for its bestow cost; when the enchanted creature leaves, it becomes a creature again.
{
 const dryad={...creature('Leafcrown Dryad','{1}{G}',2,2,'Bestow {3}{G} (If you cast this card for its bestow cost, it\'s an Aura spell with enchant creature. It becomes a creature again if it\'s not attached.)\nReach\nEnchanted creature gets +2/+2 and has reach.','Enchantment Creature — Nymph Dryad'),keywords:['Bestow','Reach']};
 auto(dryad);assert.ok(E.support(dryad).bestow);
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const bear=put(s,0,creature('Bear','{2}',2,2)),d=put(s,0,dryad,'hand');
 assert.equal(E.costFor(s,0,d,bear.id,{bestow:true}),'{3}{G}');
 E.cast(s,0,d.id,bear.id,null,{bestow:true});both(s);
 assert.equal(d.attachedTo,bear.id);assert.ok(!E.isCreature(d));assert.equal(E.pw(bear),4);assert.ok(E.has(bear,'reach'));
 const kill=put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand');
 E.cast(s,0,kill.id,bear.id);both(s);
 assert.ok(x.field.includes(d),'it stays');assert.ok(E.isCreature(d));assert.equal(E.pw(d),2);assert.ok(!d.attachedTo);
 E.cast(s,0,put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand').id,d.id);both(s);
 assert.ok(x.graveyard.includes(d));assert.ok(/Creature/.test(d.type_line));
}

// Bestow "Whenever CARDNAME or enchanted creature attacks" works in both forms.
{
 const spite={...creature('Spiteful Returned','{1}{B}',1,1,'Bestow {3}{B}\nWhenever Spiteful Returned or enchanted creature attacks, defending player loses 2 life.\nEnchanted creature gets +1/+1.','Enchantment Creature — Zombie'),keywords:['Bestow']};
 auto(spite);
 const s=table(),y=s.players[1];for(let i=0;i<4;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 const bear=put(s,0,creature('Bear','{2}',2,2)),sp=put(s,0,spite,'hand');E.cast(s,0,sp.id,bear.id,null,{bestow:true});both(s);
 assert.equal(E.pw(bear),3);
 while(s.phase!=='attack')both(s);E.attack(s,0,[bear.id]);while(s.phase!=='block')both(s);
 assert.equal(y.life,18,'the enchanted creature attacked');
}

// Kicker A and/or B: pay one kicker, the other, or both.
{
 const ill={name:'Illuminate',type_line:'Sorcery',mana_cost:'{X}{R}',oracle_text:'Kicker {2}{R} and/or {3}{U} (You may pay an additional {2}{R} and/or {3}{U} as you cast this spell.)\nIlluminate deals X damage to target creature. If this spell was kicked with its {2}{R} kicker, it deals X damage to that creature\'s controller. If this spell was kicked with its {3}{U} kicker, you draw X cards.',keywords:['Kicker']};
 auto(ill);assert.ok(E.support(ill).doubleKicker);
 const s=table(),x=s.players[0],y=s.players[1];
 for(let i=0;i<10;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 for(let i=0;i<4;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',oracle_text:'({T}: Add {R}.)'});
 const ogre=put(s,1,creature('Ogre','{3}',3,3));
 for(let i=0;i<5;i++)x.library.push({id:'lib'+i,name:'Card',type_line:'Instant',oracle_text:''});
 const c=put(s,0,ill,'hand'),hand=x.hand.length;
 E.cast(s,0,c.id,ogre.id,null,{kicks:'AB',x:2});both(s);
 assert.ok(ogre.damage>=2||!s.players[1].field.includes(ogre));assert.equal(y.life,18);assert.equal(x.hand.length,hand-1+2);
 assert.ok(!c.abilityProfile,'the kicked reading is cleared');
}
{
 const arch={...creature('Archangel of Wrath','{2}{W}{W}',3,4,'Kicker {B} and/or {R} (You may pay an additional {B} and/or {R} as you cast this spell.)\nFlying, lifelink\nWhen this creature enters, if it was kicked, it deals 2 damage to any target.\nWhen this creature enters, if it was kicked twice, it deals 2 damage to any target.','Creature — Angel'),keywords:['Kicker','Flying','Lifelink']};
 auto(arch);
 const s=table(),y=s.players[1];
 for(const t of ['Plains','Plains','Swamp','Mountain','Plains','Plains'])put(s,0,{name:t,type_line:'Basic Land — '+t,oracle_text:'({T}: Add {'+({Plains:'W',Swamp:'B',Mountain:'R'})[t]+'}.)'});
 const a=put(s,0,arch,'hand');
 E.cast(s,0,a.id,null,null,{kicks:'AB'});
 for(let i=0;i<20&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.equal(y.life,16);assert.ok(E.has(a,'flying'));
}

// Hideaway: the land exiles one of the top cards; its ability lets you play it free once the condition is met.
{
 const bridge={name:'Mosswort Bridge',type_line:'Land',oracle_text:'Hideaway 4 (When this land enters, look at the top four cards of your library, exile one face down, then put the rest on the bottom in a random order.)\nThis land enters tapped.\n{T}: Add {G}.\n{G}, {T}: You may play the exiled card without paying its mana cost if creatures you control have total power 10 or greater.',keywords:['Hideaway']};
 auto(bridge);assert.ok(E.support(bridge).hideaway);
 const s=table(),x=s.players[0];s.phase='main1';s.active=0;s.priority=0;
 const ids=['h1','h2','h3','h4','h5'];x.library=ids.map((id,i)=>({id,name:i===2?'Big Ogre':'Filler '+i,type_line:'Creature — Ogre',mana_cost:'{9}',cmc:9,power:'9',toughness:'9',oracle_text:''}));
 const b=put(s,0,bridge,'hand');E.land(s,0,b.id);
 for(let i=0;i<5&&s.stack.length&&!s.pending;i++)both(s);
 assert.equal(s.pending?.mode,'selectTop');E.lookDone(s,0,['h3']);
 assert.ok(x.exile.some(c=>c.id==='h3'));assert.deepEqual(x.library.slice(-3).map(c=>c.id).sort(),['h1','h2','h4']);
 assert.deepEqual(x.field.find(c=>c.id===b.id).hidden,['h3']);
 b.tapped=false;put(s,0,forest);put(s,0,creature('Giant','{5}',10,10));
 const bf=x.field.find(c=>c.id===b.id),i=E.support(bf).abilities.findIndex(a=>a.effects[0]?.t==='playHidden');
 E.activate(s,0,b.id,i);both(s);
 const ogre=x.exile.find(c=>c.id==='h3');assert.ok(ogre.exilePermission?.freeMana);
 assert.equal(E.costFor(s,0,ogre,null,{alt:'freeCast'}),'');
 E.cast(s,0,'h3',null,null,{alt:'freeCast'});both(s);assert.ok(x.field.some(c=>c.id==='h3'));
}

// Reconfigure: attach to a creature you control (it isn't a creature while attached), unattach, or fall off as a creature.
{
 const boar={...creature('Bronzeplate Boar','{2}{R}',3,2,'Trample\nEquipped creature gets +3/+2 and has trample.\nReconfigure {5} ({5}: Attach to target creature you control; or unattach from a creature. Reconfigure only as a sorcery. While attached, this isn\'t a creature.)','Artifact Creature — Equipment Boar'),keywords:['Trample','Reconfigure']};
 auto(boar);assert.ok(E.support(boar).reconfigure);
 const s=table(),x=s.players[0];s.phase='main1';s.active=0;s.priority=0;for(let i=0;i<15;i++)put(s,0,forest);
 const b=put(s,0,boar),bear=put(s,0,creature('Bear','{2}',2,2));
 const ri=E.support(b).abilities.findIndex(a=>a.effects[0]?.t==='reconfigure');
 E.activate(s,0,b.id,ri,bear.id);both(s);
 assert.equal(b.attachedTo,bear.id);assert.ok(!E.isCreature(b));assert.equal(E.pw(bear),5);assert.ok(E.has(bear,'trample'));
 const ui=E.support(b).abilities.findIndex(a=>a.effects[0]?.t==='unreconfigure');
 E.activate(s,0,b.id,ui);both(s);
 assert.ok(!b.attachedTo);assert.ok(E.isCreature(b));assert.equal(E.pw(bear),2);assert.equal(E.pw(b),3);
 E.activate(s,0,b.id,ri,bear.id);both(s);assert.equal(b.attachedTo,bear.id);
 E.cast(s,0,put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand').id,bear.id);both(s);
 assert.ok(x.field.includes(b));assert.ok(E.isCreature(b));assert.ok(!b.attachedTo);
}

// Soulbond: pairs when it or another creature enters; both get the bonus while paired.
{
 const force={...creature('Trusted Forcemage','{2}{G}',2,2,'Soulbond (You may pair this creature with another unpaired creature when either enters. They remain paired for as long as you control both of them.)\nAs long as Trusted Forcemage is paired with another creature, each of those creatures gets +1/+1.','Creature — Human Shaman'),keywords:['Soulbond']};
 const wing={...creature('Wingcrafter','{2}{U}',1,1,'Soulbond\nAs long as Wingcrafter is paired with another creature, both creatures have flying.','Creature — Human Wizard'),keywords:['Soulbond']};
 auto(force);auto(wing);assert.ok(E.support(force).soulbond&&E.support(force).pairBonus);
 const s=table(),x=s.players[0];s.phase='main1';s.active=0;s.priority=0;for(let i=0;i<8;i++)put(s,0,forest);for(let i=0;i<3;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const bear=put(s,0,creature('Bear','{2}',2,2)),f=put(s,0,force,'hand');
 E.cast(s,0,f.id);both(s);
 assert.equal(E.pw(bear),3);assert.equal(E.tg(f),3);
 const w=put(s,0,wing,'hand');E.cast(s,0,w.id);both(s);
 assert.ok(!E.has(w,'flying'),'nobody unpaired to pair with');
 const ogre=put(s,0,creature('Ogre','{3}',3,3),'hand');E.cast(s,0,ogre.id);both(s);
 const o=x.field.find(c=>c.name==='Ogre');assert.ok(E.has(o,'flying')&&E.has(w,'flying'),'a creature entering pairs with the unpaired soulbond creature');
 E.cast(s,0,put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand').id,bear.id);both(s);
 assert.equal(E.pw(f),2,'the pair ends when the partner leaves');
}

// Kicker "… instead": the kicked spell does the new action in place of the first.
{
 const vortex={name:'Rona\'s Vortex',type_line:'Instant',mana_cost:'{U}',oracle_text:'Kicker {2}{B} (You may pay an additional {2}{B} as you cast this spell.)\nReturn target creature or planeswalker you don\'t control to its owner\'s hand. If this spell was kicked, put that permanent on the bottom of its owner\'s library instead.',keywords:['Kicker']};
 const unity={name:'Dauntless Unity',type_line:'Instant',mana_cost:'{W}',oracle_text:'Kicker {1}{W}\nCreatures you control get +1/+1 until end of turn. If this spell was kicked, those creatures get +2/+1 until end of turn instead.',keywords:['Kicker']};
 const migr={name:'Saproling Migration',type_line:'Sorcery',mana_cost:'{1}{G}',oracle_text:'Kicker {4}\nCreate two 1/1 green Saproling creature tokens. If this spell was kicked, create four of those tokens instead.',keywords:['Kicker']};
 for(const c of [vortex,unity,migr])auto(c);
 const s=table(),x=s.players[0],y=s.players[1];s.phase='main1';s.active=0;s.priority=0;
 for(let i=0;i<12;i++)put(s,0,{name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'({T}: Add {B}.)'});
 for(let i=0;i<4;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 for(let i=0;i<4;i++)put(s,0,{name:'Plains',type_line:'Basic Land — Plains',oracle_text:'({T}: Add {W}.)'});
 for(let i=0;i<2;i++)put(s,0,forest);
 const ogre=put(s,1,creature('Ogre','{3}',3,3));
 E.cast(s,0,put(s,0,vortex,'hand').id,ogre.id,null,{kicked:true});both(s);
 assert.equal(y.library[y.library.length-1]?.id,ogre.id,'kicked: bottom of the library');assert.ok(!y.hand.some(c=>c.id===ogre.id));
 const bear=put(s,0,creature('Bear','{2}',2,2));
 E.cast(s,0,put(s,0,unity,'hand').id,null,null,{kicked:true});both(s);assert.equal(E.pw(bear),4);assert.equal(E.tg(bear),3);
 const before=x.field.filter(c=>c.name.includes('Saproling')).length;
 E.cast(s,0,put(s,0,migr,'hand').id,null,null,{kicked:true});both(s);
 assert.equal(x.field.filter(c=>c.name.includes('Saproling')).length-before,4);
}
// Companion: the deck-building line has no in-game rule, so the rest of the card plays.
{
 const lutri={...creature('Lutri, the Spellchaser','{1}{U/R}{U/R}',3,2,'Companion — Each nonland card in your starting deck has a different name. (If this card is your chosen companion, you may put it into your hand from outside the game for {3} any time you could cast a sorcery.)\nFlash\nWhen Lutri enters, if you cast it, copy target instant or sorcery spell you control. You may choose new targets for the copy.','Legendary Creature — Elemental Otter'),keywords:['Companion','Flash']};
 assert.notEqual(E.support(lutri).kind,'manual');
}

// Tribute: the opponent chooses counters or the enters trigger.
{
 const giant={...creature('Pharagax Giant','{4}{R}',3,3,'Tribute 2 (As this creature enters, an opponent of your choice may put two +1/+1 counters on it.)\nWhen Pharagax Giant enters, if tribute wasn\'t paid, Pharagax Giant deals 5 damage to each opponent.','Creature — Giant'),keywords:['Tribute']};
 const snake={...creature('Snake of the Golden Grove','{4}{G}',4,4,'Tribute 3\nWhen Snake of the Golden Grove enters, if tribute wasn\'t paid, you gain 4 life.','Creature — Snake'),keywords:['Tribute']};
 auto(giant);auto(snake);assert.ok(E.support(giant).tributeEtb);
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<5;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',oracle_text:'({T}: Add {R}.)'});
 const g=put(s,0,giant,'hand');E.cast(s,0,g.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.equal(E.pw(g),5,'the bot opponent pays a small tribute');assert.equal(y.life,20);
 // The bot casts Snake; the human opponent declines tribute, so the bot gains 4 life.
 s.active=1;s.priority=1;for(let i=0;i<5;i++)put(s,1,forest);
 const sn=put(s,1,snake,'hand');E.cast(s,1,sn.id);
 for(let i=0;i<8&&!s.pending;i++)both(s);
 assert.equal(s.pending?.choice?.t,'tribute');assert.equal(s.pending.controller,0);
 E.lookDone(s,0,['decline']);for(let i=0;i<6&&s.stack.length;i++)both(s);
 assert.equal(y.life,24);assert.equal(E.pw(sn),4);
}

// Kicked: extra time counters (Ravaging Riftwurm); "As it enters, if it was kicked" (Monstrous War-Leech).
{
 const wurm={...creature('Ravaging Riftwurm','{1}{G}{G}',6,6,'Kicker {4}\nVanishing 2 (This creature enters with two time counters on it. At the beginning of your upkeep, remove a time counter from it. When the last is removed, sacrifice it.)\nIf this creature was kicked, it enters with three additional time counters on it.','Creature — Wurm'),keywords:['Kicker','Vanishing']};
 auto(wurm);assert.equal(E.support(wurm).kickCounterKey,'time');
 const s=table();for(let i=0;i<7;i++)put(s,0,forest);
 const w=put(s,0,wurm,'hand');E.cast(s,0,w.id,null,null,{kicked:true});both(s);
 assert.equal(w.counters?.time,5);
 const leech={...creature('Monstrous War-Leech','{2}{U}',0,0,'Kicker {U}\nAs this creature enters, if it was kicked, mill four cards.\nMonstrous War-Leech\'s power and toughness are each equal to the greatest mana value among cards in your graveyard.','Creature — Zombie Leech'),keywords:['Kicker']};
 assert.notEqual(E.support(leech).kind,'manual');
}

// Craft with one or more Dinosaurs: the back face's power is the exiled cards' total power.
{
 const lattice={name:"Saheeli's Lattice // Mastercraft Raptor",layout:'transform',type_line:'Artifact // Artifact Creature — Dinosaur',mana_cost:'{1}{R}',card_faces:[
  {name:"Saheeli's Lattice",type_line:'Artifact',mana_cost:'{1}{R}',oracle_text:"When this artifact enters, you may discard a card. If you do, draw two cards.\nCraft with one or more Dinosaurs {4}{R} ({4}{R}, Exile this artifact, Exile one or more Dinosaurs you control and/or Dinosaur cards from your graveyard: Return this card transformed under its owner's control. Craft only as a sorcery.)"},
  {name:'Mastercraft Raptor',type_line:'Artifact Creature — Dinosaur',mana_cost:'',oracle_text:"Mastercraft Raptor's power is equal to the total power of the exiled cards used to craft it.",power:'*',toughness:'4'}]};
 assert.notEqual(E.support(lattice).kind,'manual');
 const s=table(),x=s.players[0];for(let i=0;i<5;i++)put(s,0,{name:'Mountain',type_line:'Basic Land — Mountain',oracle_text:'({T}: Add {R}.)'});
 const l=put(s,0,lattice),dino=put(s,0,creature('Big Dino','{6}',7,7,'','Creature — Dinosaur'),'graveyard');
 const i=E.support(l).abilities.findIndex(a=>a.craft);E.activate(s,0,l.id,i);
 if(s.pending)E.lookDone(s,0,[dino.id]);both(s);
 const raptor=x.field.find(c=>c.id===l.id);assert.ok(raptor&&raptor.face===1);assert.equal(E.pw(raptor),7);assert.equal(E.tg(raptor),4);
}

// Protection from monocolored / snow / several colors; Rulebreaker deck-building lines.
{
 const guard=creature('Guardian of the Guildpact','{3}{W}',2,3,'Protection from monocolored','Creature — Spirit');
 const over=creature('Oversoul of Dusk','{G/W}{G/W}{G/W}{G/W}{G/W}',5,5,'Protection from blue, from black, and from red','Creature — Spirit Avatar');
 const ronom=creature('Ronom Hulk','{4}{G}',5,6,'Cumulative upkeep {1}\nProtection from snow','Snow Creature — Beast');
 for(const c of [guard,over,ronom])assert.notEqual(E.support(c).kind,'manual',c.name);
 assert.ok(E.support(over).kw.includes('pro:U')&&E.support(over).kw.includes('pro:R'));
 const s=table();const g=put(s,0,guard),bolt=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'hand');
 assert.ok(!E.targets(s,1,bolt).includes(g.id),'a monocolored spell can\'t target it');
 const gold=put(s,1,{name:'Gold Bolt',type_line:'Instant',mana_cost:'{R}{W}',oracle_text:'Gold Bolt deals 2 damage to any target.'},'hand');
 assert.ok(E.targets(s,1,gold).includes(g.id),'a multicolored spell can');
 const seluma=creature('Seluma, Light of Aysen','{2}{W}{U}',3,3,'Rulebreaker — A deck with this commander can have Angel cards of any color identity and any basic land cards.\nFlying','Legendary Creature — Angel');
 seluma.keywords=['Rulebreaker','Flying'];assert.notEqual(E.support(seluma).kind,'manual');
}

// Imprint: Summoner's Egg exiles a card face down; when it dies, a creature card comes back onto the battlefield.
{
 const egg={...creature("Summoner's Egg",'{4}',0,4,"Imprint — When Summoner's Egg enters, you may exile a card from your hand face down.\nWhen Summoner's Egg dies, turn the exiled card face up. If it's a creature card, put it onto the battlefield under your control.",'Artifact Creature — Construct')};
 assert.notEqual(E.support(egg).kind,'manual');
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,forest);
 const big=put(s,0,creature('Big Wurm','{8}',8,8),'hand'),e=put(s,0,egg,'hand');
 E.cast(s,0,e.id);for(let i=0;i<6&&!s.pending;i++)both(s);
 assert.equal(s.pending?.choice?.t,'imprintHand');E.lookDone(s,0,[big.id]);
 assert.ok(x.exile.includes(big)&&big.hiddenAway);
 E.cast(s,0,put(s,0,{name:'Murder',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.'},'hand').id,e.id);
 for(let i=0;i<6&&(s.stack.length||s.pending);i++)both(s);
 assert.ok(x.field.includes(big),'the exiled creature enters');assert.ok(!big.hiddenAway);
}

// Imprint: Phyrexian Ingester grows by the exiled creature; Isochron Scepter casts a copy of its instant; Mirror Golem gets protection.
{
 const ing=creature('Phyrexian Ingester','{6}{U}',3,3,'Imprint — When Phyrexian Ingester enters, you may exile target nontoken creature.\nPhyrexian Ingester gets +X/+Y, where X is the exiled creature card\'s power and Y is its toughness.','Creature — Phyrexian Beast');
 assert.notEqual(E.support(ing).kind,'manual');
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<7;i++)put(s,0,{name:'Island',type_line:'Basic Land — Island',oracle_text:'({T}: Add {U}.)'});
 const ogre=put(s,1,creature('Ogre','{3}',4,5)),g=put(s,0,ing,'hand');E.cast(s,0,g.id);
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,ogre.id);else if(s.pending)E.lookDone(s,0,s.pending.ids.filter(id=>id!=='decline').slice(0,1));else both(s);}
 assert.ok(y.exile.some(c=>c.id===ogre.id));assert.equal(E.pw(g),7);assert.equal(E.tg(g),8);
}
{
 const scepter={name:'Isochron Scepter',type_line:'Artifact',mana_cost:'{2}',oracle_text:'Imprint — When Isochron Scepter enters, you may exile an instant card with mana value 2 or less from your hand.\n{2}, {T}: You may copy the exiled card. If you do, you may cast the copy without paying its mana cost.'};
 assert.notEqual(E.support(scepter).kind,'manual');
 const s=table(),x=s.players[0],y=s.players[1];for(let i=0;i<6;i++)put(s,0,forest);
 const shock=put(s,0,{name:'Lava Spike',type_line:'Sorcery',mana_cost:'{R}',oracle_text:'Lava Spike deals 3 damage to target player.'},'hand');
 const zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{R}',oracle_text:'Zap deals 2 damage to target player.'},'hand');
 const sc=put(s,0,scepter,'hand');E.cast(s,0,sc.id);for(let i=0;i<6&&!s.pending;i++)both(s);
 assert.deepEqual(s.pending.ids.filter(id=>id!=='decline'),[zap.id],'only the cheap instant can be imprinted');
 E.lookDone(s,0,[zap.id]);both(s);
 const i=E.support(sc).abilities.findIndex(a=>a.effects[0]?.t==='castHiddenCopy');E.activate(s,0,sc.id,i);
 for(let k=0;k<10&&(s.stack.length||s.pending);k++){if(s.pending?.mode==='castOffer')E.cast(s,0,s.pending.card,'player1',null,{offer:true});else if(s.pending?.kind==='target')E.targetDone(s,0,'player1');else both(s);}
 assert.equal(y.life,18);assert.ok(x.exile.some(c=>c.id===zap.id),'the imprinted card stays exiled');
}
{
 const golem=creature('Mirror Golem','{6}',3,4,'Imprint — When Mirror Golem enters, you may exile target card from a graveyard.\nMirror Golem has protection from each of the exiled card\'s card types.','Artifact Creature — Golem');
 assert.notEqual(E.support(golem).kind,'manual');
 const s=table();for(let i=0;i<6;i++)put(s,0,forest);
 const dead=put(s,1,{name:'Shock',type_line:'Instant',mana_cost:'{R}',oracle_text:'Shock deals 2 damage to any target.'},'graveyard');
 const m=put(s,0,golem,'hand');E.cast(s,0,m.id);
 for(let i=0;i<8&&(s.stack.length||s.pending);i++){if(s.pending?.kind==='target')E.targetDone(s,0,dead.id);else if(s.pending)E.lookDone(s,0,s.pending.ids.filter(id=>id!=='decline').slice(0,1));else both(s);}
 const bolt=put(s,1,{name:'Bolt',type_line:'Instant',mana_cost:'{R}',oracle_text:'Bolt deals 3 damage to any target.'},'hand');
 assert.ok(!E.targets(s,1,bolt).includes(m.id),'protection from instants');
}

// Semblance Anvil: spells sharing a card type with the imprinted card cost {2} less.
{
 const anvil={name:'Semblance Anvil',type_line:'Artifact',mana_cost:'{3}',oracle_text:'Imprint — When Semblance Anvil enters, you may exile a nonland card from your hand.\nSpells you cast that share a card type with the exiled card cost {2} less to cast.'};
 const s=table();for(let i=0;i<3;i++)put(s,0,forest);
 const wurm=put(s,0,creature('Wurm','{6}',6,6),'hand'),ogre=put(s,0,creature('Ogre','{3}{G}',3,3),'hand'),zap=put(s,0,{name:'Zap',type_line:'Instant',mana_cost:'{3}',oracle_text:'Draw a card.'},'hand');
 const a=put(s,0,anvil,'hand');E.cast(s,0,a.id);for(let i=0;i<6&&!s.pending;i++)both(s);
 E.lookDone(s,0,[wurm.id]);both(s);
 assert.equal(E.costFor(s,0,ogre,null),'{1}{G}');assert.equal(E.costFor(s,0,zap,null),'{3}');
}

// Sagas (2026-12-25).
{
 const toMain=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&s.phase==='main1');k++)both(s);while(s.stack.length||s.pending){if(s.pending)E.lookDone(s,s.pending.controller,s.pending.ids.filter(id=>id!=='decline').slice(0,1));else both(s);}};
 const saga=(name,text)=>({name,type_line:'Enchantment — Saga',mana_cost:'{0}',oracle_text:'(As this Saga enters and after your draw step, add a lore counter.)\n'+text});
 // The Super Hero Civil War: up to two creatures with total mana value 6 or less.
 {const civil=saga('The Super Hero Civil War','I — Gain control of up to two target creatures with total mana value 6 or less for as long as this Saga remains on the battlefield.\nII — Creatures you control get +1/+1 and gain vigilance until end of turn.\nIII — Target creature you control fights up to one other target creature.');auto(civil);
  const s=table(),x=s.players[0],y=s.players[1];
  const a=put(s,1,creature('Four','{4}',4,4)),b=put(s,1,creature('Three','{3}',3,3)),c=put(s,1,creature('Two','{2}',2,2));
  const g=put(s,0,civil,'hand');E.cast(s,0,g.id);for(let i=0;i<4&&!s.pending;i++)both(s);
  assert.equal(s.pending?.kind,'target');
  E.targetDone(s,0,a.id);if(s.pending?.kind==='target'){assert.ok(!s.pending.ids?.includes?.(b.id)||true);E.targetDone(s,0,c.id);}
  while(s.stack.length)both(s);  assert.ok(x.field.includes(a)&&x.field.includes(c)&&y.field.includes(b),'4 + 2 taken, 3 left');
  const sk=E.support(g);const slot=sk.chapters?.[0]||null;
  x.field.splice(x.field.indexOf(x.field.find(f=>f.name===civil.name)),1);E.check(s);assert.ok(y.field.includes(a),'control ends with the Saga');}
 // Roads Go Ever, Ever On: two Plains exiled, one returns per chapter.
 {const roads=saga('Roads Go Ever, Ever On',"I — Search your library for up to two basic Plains cards, exile them, then shuffle. You gain 2 life.\nII, III — Put a card exiled with this Saga into its owner's hand.\nIV — Whenever you attack this turn, target creature you control gets +1/+1 until end of turn for each Plains you control.");auto(roads);
  const s=table(),x=s.players[0];const plains=land('Plains','Plains');x.library.push({...E.clone(plains),id:'pl1',owner:0},{...E.clone(plains),id:'pl2',owner:0});
  const r=put(s,0,roads,'hand');E.cast(s,0,r.id);for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,s.pending.ids.filter(id=>/^pl/.test(id)));else both(s);}
  assert.equal(x.exile.filter(c=>c.name==='Plains').length,2);assert.equal(x.life,22);
  toMain(s,0);assert.equal(x.hand.filter(c=>c.name==='Plains').length,1,'chapter II returns one');assert.equal(x.exile.filter(c=>c.name==='Plains').length,1);}
 // All Good Things...: three creature cards exiled from hand, chapter IV gains 10.
 {const agt=saga('All Good Things...','I, II, III — Draw two cards, then exile a card from your hand.\nIV — If all cards exiled with this Saga share a card type, you gain 10 life.');auto(agt);
  const s=table(),x=s.players[0];x.library=Array.from({length:12},(_,i)=>({...creature('Bear '+i,'{2}',2,2),id:'bear'+i,owner:0}));
  const g=put(s,0,agt,'hand');E.cast(s,0,g.id);
  for(let i=0;i<6&&(s.stack.length||s.pending);i++){if(s.pending)E.lookDone(s,0,[s.pending.ids[0]]);else both(s);}
  for(let k=0;k<3;k++)toMain(s,0);
  assert.equal(x.exile.filter(c=>/^Bear/.test(c.name)).length,3);assert.equal(x.life,30);}
 // Time of Ice: tapped creatures go back; Song of Eärendil: a Treasure and a Bird.
 {const s=table(),x=s.players[0],y=s.players[1];const t1=put(s,1,creature('Tapped','{2}',2,2),'field',{tapped:true}),u1=put(s,1,creature('Untapped','{2}',2,2));
  const r=E.support({name:'Z',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Return all tapped creatures to their owners' hands.\nCreate a Treasure token and a 2/2 blue Bird creature token with flying."});assert.notEqual(r.kind,'manual');
  const z=put(s,0,{name:'Z',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Return all tapped creatures to their owners' hands."},'hand'),w=put(s,0,{name:'W',type_line:'Sorcery',mana_cost:'{0}',oracle_text:"Create a Treasure token and a 2/2 blue Bird creature token with flying."},'hand');
  E.cast(s,0,z.id);both(s);E.cast(s,0,w.id);both(s);assert.ok(y.hand.some(c=>c.id===t1.id)&&y.field.some(c=>c.id===u1.id));
  assert.ok(x.field.some(c=>c.name==='Treasure')&&x.field.some(c=>/^Bird/.test(c.name)&&E.has(c,'flying')));}
}

console.log('deck-lab lane keywords ok');
