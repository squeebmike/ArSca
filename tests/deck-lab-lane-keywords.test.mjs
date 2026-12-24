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

console.log('deck-lab lane keywords ok');
