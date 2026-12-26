import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 36: N–Z Standard creatures.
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

// Webstrike Elite: "Cycling {X}{G}{G}" with "When you cycle this card, destroy up to one target artifact or enchantment with mana value X."
{
 const elite=creature('Webstrike Elite','{G}{G}',3,3,'Reach\nCycling {X}{G}{G} ({X}{G}{G}, Discard this card: Draw a card.)\nWhen you cycle this card, destroy up to one target artifact or enchantment with mana value X.','Creature — Insect Archer');
 auto(elite);
 const s=table(),x=s.players[0];for(let k=0;k<4;k++)put(s,0,forest);
 const two=put(s,1,{name:'Two Rock',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:''}),three=put(s,1,{name:'Three Rock',type_line:'Artifact',mana_cost:'{3}',cmc:3,oracle_text:''});
 const c=put(s,0,elite,'hand'),i=ab(c,/^Cycling/);assert(i>=0);
 assert.throws(()=>E.activate(s,0,c.id,i,[three.id],null,null,2),/legal/,'X=2 cannot target a mana value 3 artifact');
 E.activate(s,0,c.id,i,[two.id],null,null,2);while(s.stack.length)both(s);
 assert(s.players[1].graveyard.some(g=>g.id===two.id),'the mana value 2 artifact is destroyed');
 assert(s.players[1].field.includes(three));assert(x.graveyard.some(g=>g.id===c.id));assert.equal(x.hand.length,1,'cycling draws');
}

console.log('deck-lab bot 36 ok');
