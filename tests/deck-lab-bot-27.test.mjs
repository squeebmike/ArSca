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

// (bot 27) Ozai, the Phoenix King: mana that would empty becomes red instead (and stays); six or more unspent mana gives flying and indestructible.
{
 const ozai={name:'Ozai, the Phoenix King',type_line:'Legendary Creature — Human Noble',mana_cost:'{2}{B}{B}{R}{R}',power:'7',toughness:'7',cmc:6,
  oracle_text:'Trample, firebending 4, haste\nIf you would lose unspent mana, that mana becomes red instead.\nOzai has flying and indestructible as long as you have six or more unspent mana.'};
 auto(ozai);
 const s=table(),x=s.players[0],o=put(s,0,ozai);
 x.pool=[{id:'pool-a',cols:['G']},{id:'pool-b',cols:['U']}];
 assert(!E.has(o,'flying'));
 while(s.phase==='main1')both(s);
 assert.deepEqual(pool(x),['R','R'],'the lost mana becomes red');
 while(s.phase==='begin-combat')both(s);
 assert.deepEqual(pool(x),['R','R'],'the red mana keeps');
 x.pool.push(...['W','B','G','C'].map((c,i)=>({id:'pool-z'+i,cols:[c]})));E.check(s);
 assert(E.has(o,'flying')&&E.has(o,'indestructible'),'six unspent mana');
 const t=table(),y=t.players[0];y.pool=[{id:'pool-q',cols:['G']}];while(t.phase==='main1')both(t);assert.equal(y.pool.length,0,'without Ozai the mana empties');
}

// (bot 27) Moonlit Meditation: the first token creation each turn may instead make copies of the enchanted permanent.
{
 const moon={name:'Moonlit Meditation',type_line:'Enchantment — Aura',mana_cost:'{2}{U}',oracle_text:'Enchant artifact or creature you control\nThe first time you would create one or more tokens each turn, you may instead create that many tokens that are copies of enchanted permanent.'};
 auto(moon);
 const s=table(),x=s.players[0],bear=put(s,0,creature('Grizzly Bears','{1}{G}',2,2,'','Creature — Bear'));put(s,0,moon,'field',{attachedTo:bear.id});
 const maker=put(s,0,{name:'Soldier Factory',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{T}: Create two 1/1 white Soldier creature tokens.'});
 E.activate(s,0,maker.id,ab(maker,/Soldier/));for(let k=0;k<4&&s.stack.length&&!s.pending;k++)both(s);
 assert.equal(s.pending?.mode,'effectChoice');E.lookDone(s,0,['copy']);
 assert.equal(x.field.filter(c=>c.token&&c.name==='Grizzly Bears').length,2,'two token copies of the Bears');
 maker.tapped=false;E.activate(s,0,maker.id,ab(maker,/Soldier/));for(let k=0;k<4&&s.stack.length&&!s.pending;k++)both(s);
 assert(!s.pending,'only the first time each turn');assert.equal(x.field.filter(c=>c.token&&/Soldier/.test(c.name)).length,2);
 const t=table(),y=t.players[0],b2=put(t,0,creature('Grizzly Bears','{1}{G}',2,2,'','Creature — Bear'));put(t,0,moon,'field',{attachedTo:b2.id});
 const m2=put(t,0,{name:'Soldier Factory',type_line:'Artifact',mana_cost:'{2}',oracle_text:'{T}: Create two 1/1 white Soldier creature tokens.'});
 E.activate(t,0,m2.id,ab(m2,/Soldier/));for(let k=0;k<4&&t.stack.length&&!t.pending;k++)both(t);
 E.lookDone(t,0,['normal']);assert.equal(y.field.filter(c=>c.token&&/Soldier/.test(c.name)).length,2,'declining makes the normal tokens');
}

console.log('deck-lab bot 27 ok');
