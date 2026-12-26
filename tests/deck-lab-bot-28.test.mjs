import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Deck Lab bots: Standard card text, worker 28.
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
const settle=s=>{for(let i=0;i<20&&s.stack.length&&!s.pending;i++)both(s);};
const auto=c=>assert.notEqual(E.support(c).kind,'manual',c.name+' is automated');
const ab=(c,re)=>E.support(c).abilities.findIndex(a=>re.test(a.text));
const toUpkeep=(s,seat)=>{s.active=s.priority=1-seat;s.phase='end';s.passes=0;for(let k=0;k<40&&!(s.active===seat&&['draw','main1'].includes(s.phase))&&!s.pending&&!s.result;k++)both(s);};
const toEnd=s=>{s.phase='main2';both(s);settle(s);};
const talent=(name,cost,text)=>({name,type_line:'Enchantment — Class',layout:'class',mana_cost:cost,oracle_text:text});

// Innkeeper's Talent: at level 3, counters you put on your permanents are doubled; level 2 gives ward {1}.
{
 const inn=talent("Innkeeper's Talent",'{1}{G}',"(Gain the next level as a sorcery to add its ability.)\nAt the beginning of combat on your turn, put a +1/+1 counter on target creature you control.\n{G}: Level 2\nPermanents you control with counters on them have ward {1}.\n{3}{G}: Level 3\nIf you would put one or more counters on a permanent or player, put twice that many of each of those kinds of counters on that permanent or player instead.");
 auto(inn);
 const s=table(),x=s.players[0];put(s,0,inn,'field',{classLevel:3});
 const elf=put(s,0,creature('Pumper','{G}',1,1,'{T}: Put a +1/+1 counter on CARDNAME.'));
 E.activate(s,0,elf.id,ab(elf,/counter/));settle(s);
 assert.equal(elf.counters['+1/+1'],2,'one counter becomes two');
 assert.ok(E.has(elf,'ward:1')||E.support(x.field[0]).lords.some(l=>l.kw.includes('ward:1')),'ward for countered permanents');
 const t=table();put(t,0,inn,'field',{classLevel:2});const e2=put(t,0,creature('Pumper','{G}',1,1,'{T}: Put a +1/+1 counter on CARDNAME.'));
 E.activate(t,0,e2.id,ab(e2,/counter/));settle(t);assert.equal(e2.counters['+1/+1'],1,'level 2 does not double');
}

// Scavenger's Talent level 3: sacrifice three other nonland permanents to return a creature card with a finality counter.
{
 const sc=talent("Scavenger's Talent",'{B}',"(Gain the next level as a sorcery to add its ability.)\nWhenever one or more creatures you control die, create a Food token. This ability triggers only once each turn.\n{1}{B}: Level 2\nWhenever you sacrifice a permanent, target player mills two cards.\n{2}{B}: Level 3\nAt the beginning of your end step, you may sacrifice three other nonland permanents. If you do, return a creature card from your graveyard to the battlefield with a finality counter on it.");
 auto(sc);
 const s=table(),x=s.players[0];put(s,0,sc,'field',{classLevel:3});
 const a=put(s,0,creature('A','{1}',1,1)),b=put(s,0,creature('B','{1}',1,1)),c=put(s,0,creature('C','{1}',1,1));
 const big=put(s,0,creature('Big','{5}',6,6),'graveyard');
 toEnd(s);assert.equal(s.pending?.mode,'offer');assert.equal(s.pending.n,3);
 E.lookDone(s,0,[a.id,b.id,c.id]);
 for(let k=0;k<20&&(s.stack.length||s.pending);k++){if(s.pending&&(s.pending.kind==='target'||s.pending.mode==='target'))E.targetDone(s,0,s.pending.ids.includes(big.id)?big.id:'player1');else if(s.pending)break;else both(s);}
 const back=x.field.find(f=>f.name==='Big');assert.ok(back,'the creature card returns');assert.equal(back.counters?.finality,1);
 assert.ok(!x.field.includes(a)&&!x.field.includes(b)&&!x.field.includes(c));
 const t=table();put(t,0,sc,'field',{classLevel:3});put(t,0,creature('Lonely','{1}',1,1));toEnd(t);assert.notEqual(t.pending?.mode,'offer','two permanents are not enough');
}

// Beorn's Hospitality: landfall counter; the activated ability makes it a Bear whose size counts lands.
{
 const beorn={name:"Beorn's Hospitality",type_line:'Enchantment',mana_cost:'{1}{G}',oracle_text:"Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature you control.\n{5}{G}{G}: This enchantment becomes a Bear creature in addition to its other types and gains \"This creature's power and toughness are each equal to the number of lands you control.\" (This effect doesn't end.)"};
 auto(beorn);
 const s=table(),x=s.players[0],h=put(s,0,beorn);for(let i=0;i<7;i++)put(s,0,forest);
 E.activate(s,0,h.id,ab(h,/Bear/));settle(s);
 assert.ok(E.isCreature(h),'it is a creature');assert.equal(E.pw(h),7);assert.equal(E.tg(h),7);
 put(s,0,forest);E.check(s);both(s);assert.equal(E.pw(h),8,'it grows with lands');
}

// Call the Spirit Dragons: Dragons are indestructible; one counter per color spread over Dragons; five Dragons win.
{
 const call={name:'Call the Spirit Dragons',type_line:'Enchantment',mana_cost:'{W}{U}{B}{R}{G}',oracle_text:'Dragons you control have indestructible.\nAt the beginning of your upkeep, for each color, put a +1/+1 counter on a Dragon you control of that color. If you put +1/+1 counters on five Dragons this way, you win the game.'};
 auto(call);
 const drag=(n,col,cost)=>({...creature(n,cost,2,2,'Flying','Creature — Dragon'),colors:col});
 const s=table(),x=s.players[0];put(s,0,call);
 const wu=put(s,0,drag('WU',['W','U'],'{W}{U}')),w=put(s,0,drag('W',['W'],'{W}')),r=put(s,0,drag('R',['R'],'{R}'));
 E.check(s);assert.ok(E.has(w,'indestructible'));
 toUpkeep(s,0);
 assert.equal(w.counters?.['+1/+1'],1);assert.equal(wu.counters?.['+1/+1'],1,'blue goes to the WU Dragon, white to the mono-W one');assert.equal(r.counters?.['+1/+1'],1);
 assert.ok(!s.result);
 const t=table(),y=t.players[0];put(t,0,call);for(const k of ['W','U','B','R','G'])put(t,0,drag(k,[k],'{'+k+'}'));
 toUpkeep(t,0);assert.equal(t.result?.winner,0,'five Dragons got counters: you win');
}

// Food Fight: your artifacts gain "{2}, Sacrifice: damage equal to 1 plus the number of Food Fights you control."
{
 const ff={name:'Food Fight',type_line:'Enchantment',mana_cost:'{1}{R}',oracle_text:'Artifacts you control have "{2}, Sacrifice this artifact: It deals damage to any target equal to 1 plus the number of permanents named Food Fight you control."'};
 auto(ff);
 const s=table(),x=s.players[0];put(s,0,ff);put(s,0,ff);for(let i=0;i<2;i++)put(s,0,mountain);
 const rock=put(s,0,{name:'Rock',type_line:'Artifact',mana_cost:'{1}',oracle_text:''});
 E.check(s);both(s);
 const i=ab(rock,/named Food Fight/);assert.ok(i>=0,'the artifact has the granted ability');
 const life=s.players[1].life;E.activate(s,0,rock.id,i,'player1');settle(s);
 assert.equal(s.players[1].life,life-3,'1 plus two Food Fights');assert.ok(!x.field.includes(rock));
}
console.log('deck-lab bot 28 ok');
