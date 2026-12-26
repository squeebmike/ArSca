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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});

// (bot 34) Parker Luck: at your end step each player reveals their top card, loses life equal to the other's mana value, then draws it.
{
 const s=table(),x=s.players[0],y=s.players[1];
 const luck=put(s,0,{name:'Parker Luck',type_line:'Enchantment',mana_cost:'{2}{B}',cmc:3,oracle_text:'At the beginning of your end step, two target players each reveal the top card of their library. They each lose life equal to the mana value of the card revealed by the other player. Then they each put the card they revealed into their hand.'});
 auto(luck);
 const mine={...E.clone(creature('Big One','{4}{G}',5,5)),id:'pl1',owner:0,cmc:5},theirs={...E.clone(creature('Small One','{1}{R}',2,2)),id:'pl2',owner:1};
 x.library.unshift(mine);y.library.unshift(theirs);
 s.phase='main2';s.passes=0;for(let k=0;k<6&&!x.hand.includes(mine);k++)both(s);
 assert(x.hand.includes(mine)&&y.hand.includes(theirs),'both revealed cards go to hand');
 assert.equal(x.life,18,'you lose the opponent card mana value');assert.equal(y.life,15,'the opponent loses your card mana value');
}

// (bot 34) A Killer Among Us: three tokens, a prompted type choice, and a sacrifice ability that only helps an attacking token of that type.
const killer={name:'A Killer Among Us',type_line:'Enchantment',mana_cost:'{0}',oracle_text:'When CARDNAME enters, create a 1/1 white Human creature token, a 1/1 blue Merfolk creature token, and a 1/1 red Goblin creature token. Then secretly choose Human, Merfolk, or Goblin.\nSacrifice CARDNAME, Reveal the creature type you chose: If target attacking creature token is the chosen type, put three +1/+1 counters on it and it gains deathtouch until end of turn.'};
for(const pick of ['Merfolk','Goblin']){
 const s=table(),x=s.players[0];auto(killer);
 const k=put(s,0,killer,'hand');E.cast(s,0,k.id);
 for(let i=0;i<10&&s.stack.length&&!s.pending;i++)both(s);
 assert.equal(s.pending?.mode,'effectChoice','the controller is asked to choose a type');assert.deepEqual(s.pending.ids,['Human','Merfolk','Goblin']);
 E.lookDone(s,0,[pick]);while(s.stack.length)both(s);
 const toks=x.field.filter(c=>c.token);assert.equal(toks.length,3);
 const merfolk=toks.find(c=>/Merfolk/.test(c.type_line||c.name));for(const c of toks)c.sick=false;
 while(s.phase!=='attack')both(s);E.attack(s,0,[merfolk.id]);
 const me=x.field.find(c=>c.name==='A Killer Among Us');E.activate(s,0,me.id,ab(me,/Sacrifice/),merfolk.id);
 if(s.pending?.kind==='target')E.targetDone(s,0,merfolk.id);
 while(s.stack.length)both(s);
 assert(!x.field.includes(me),'the enchantment is sacrificed');
 if(pick==='Merfolk'){assert.equal(merfolk.counters?.['+1/+1'],3);assert(E.has(merfolk,'deathtouch'));}
 else{assert(!merfolk.counters?.['+1/+1'],'wrong type: nothing happens');assert(!E.has(merfolk,'deathtouch'));}
}

console.log('deck-lab bot 34 ok');
