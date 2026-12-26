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
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};
void [forest,mountain,island,creature,pool,toUpkeep,aura,gear,fight];

// (bot 26) Mirrormind Crown: the first token event of the turn becomes copies of the equipped creature; the second does not.
{
 const s=table(),x=s.players[0];
 const giant=put(s,0,creature('Hill Giant','{3}{R}',4,4,'','Creature — Giant'));
 const crown=put(s,0,{name:'Mirrormind Crown',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:'As long as this Equipment is attached to a creature, the first time you would create one or more tokens each turn, you may instead create that many tokens that are copies of equipped creature.\nEquip {2}'},'field',{attachedTo:giant.id});
 auto(crown);
 const maker=put(s,0,{name:'Soldier Maker',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{T}: Create a 1/1 white Soldier creature token.'});auto(maker);
 E.activate(s,0,maker.id,ab(maker,/Soldier/));while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&c.name==='Hill Giant').length,1,'the first tokens become a Hill Giant copy');
 assert.equal(x.field.filter(c=>c.token&&/Soldier/.test(c.name)).length,0);
 maker.tapped=false;E.activate(s,0,maker.id,ab(maker,/Soldier/));while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Soldier/.test(c.name)).length,1,'the second event this turn is unchanged');
 assert.equal(x.field.filter(c=>c.token&&c.name==='Hill Giant').length,1);
}
// (bot 26) Mirrormind Crown unattached does nothing.
{
 const s=table(),x=s.players[0];
 put(s,0,{name:'Mirrormind Crown',type_line:'Artifact — Equipment',mana_cost:'{4}',oracle_text:'As long as this Equipment is attached to a creature, the first time you would create one or more tokens each turn, you may instead create that many tokens that are copies of equipped creature.\nEquip {2}'});
 const maker=put(s,0,{name:'Soldier Maker',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{T}: Create a 1/1 white Soldier creature token.'});
 E.activate(s,0,maker.id,ab(maker,/Soldier/));while(s.stack.length)both(s);
 assert.equal(x.field.filter(c=>c.token&&/Soldier/.test(c.name)).length,1);
}
console.log('deck-lab bot 26 ok');
