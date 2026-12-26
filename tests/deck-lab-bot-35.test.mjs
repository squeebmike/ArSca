import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bot 35: Standard creatures N–Z.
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
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase));k++)both(s);while(s.stack.length)both(s);};
const aura=(name,text,cost='{1}')=>({name,type_line:'Enchantment — Aura',mana_cost:cost,oracle_text:'Enchant creature\n'+text});
const gear=(name,text)=>({name,type_line:'Artifact — Equipment',mana_cost:'{1}',oracle_text:text+'\nEquip {1}'});
const fight=(s,ids)=>{while(s.phase!=='attack')both(s);E.attack(s,0,ids);for(let k=0;k<40&&s.phase!=='main2';k++){if(s.pending?.mode==='offer'||s.pending?.mode==='payOffer')break;if(s.phase==='block')E.block(s,1,{});else both(s);}};

const ragostCard=()=>({name:'Ragost, Deft Gastronaut',type_line:'Legendary Creature — Lobster Citizen',mana_cost:'{R}{W}',power:'2',toughness:'2',cmc:2,oracle_text:'Artifacts you control are Foods in addition to their other types and have "{2}, {T}, Sacrifice this artifact: You gain 3 life."\n{1}, {T}, Sacrifice a Food: Ragost deals 3 damage to each opponent.\nAt the beginning of each end step, if you gained life this turn, untap Ragost.'});

// Ragost, Deft Gastronaut: artifacts are Foods with the Food ability.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,mountain);
 const r=put(s,0,ragostCard());auto(r);
 const rock=put(s,0,{name:'Bauble',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 E.check?.(s);both(s);
 const i=ab(rock,/gain 3 life/);assert(i>=0,'the artifact has the Food ability');
 const life=x.life;E.activate(s,0,rock.id,i);both(s);
 assert.equal(x.life,life+3);assert(!x.field.includes(rock),'the artifact is sacrificed');
}
// Ragost: an artifact can be sacrificed as a Food for Ragost's ability.
{
 const s=table(),x=s.players[0];for(let i=0;i<4;i++)put(s,0,mountain);
 const r=put(s,0,ragostCard());const rock=put(s,0,{name:'Bauble',type_line:'Artifact',mana_cost:'{1}',cmc:1,oracle_text:''});
 E.check?.(s);const life=s.players[1].life,i=ab(r,/3 damage to each opponent/);assert(i>=0);
 E.activate(s,0,r.id,i,null,null,rock.id);both(s);
 assert.equal(s.players[1].life,life-3);assert(!x.field.includes(rock));
}

console.log('deck-lab bot 35 ok');
