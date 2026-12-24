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

console.log('deck-lab lane keywords ok');
