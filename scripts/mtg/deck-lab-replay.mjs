// Deck Lab "Show me" judge replays (2026-12-23).
// A rules question played out slowly on a real table: the cards for both players are dealt, each action
// happens one step at a time, spells and abilities pile up as a physical stack in the middle (newest on top),
// and every step says what happened and why. The real Deck Lab engine plays every step, so what you see is
// what the rules engine does, not a drawing.
//
// A scenario is plain data:
//  {title, question, turn:'you'|'opponent',
//   you:{life, battlefield:[names], hand:[names]}, opponent:{...},
//   steps:[{who:'you'|'opponent', do:'cast'|'activate'|'attack'|'block'|'resolve'|'pass', card, target, targets, blockers, ability, note}]}
// It comes from the built-in examples below or from the judge (ByteRider_97) when an answer can be shown on a table.

export const replayCards={
 'Grizzly Bears':{name:'Grizzly Bears',type_line:'Creature — Bear',mana_cost:'{1}{G}',cmc:2,power:'2',toughness:'2',oracle_text:'',colors:['G']},
 'Hill Giant':{name:'Hill Giant',type_line:'Creature — Giant',mana_cost:'{3}{R}',cmc:4,power:'3',toughness:'3',oracle_text:'',colors:['R']},
 'Lightning Bolt':{name:'Lightning Bolt',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Lightning Bolt deals 3 damage to any target.',colors:['R']},
 'Shock':{name:'Shock',type_line:'Instant',mana_cost:'{R}',cmc:1,oracle_text:'Shock deals 2 damage to any target.',colors:['R']},
 'Giant Growth':{name:'Giant Growth',type_line:'Instant',mana_cost:'{G}',cmc:1,oracle_text:'Target creature gets +3/+3 until end of turn.',colors:['G']},
 'Youthful Knight':{name:'Youthful Knight',type_line:'Creature — Human Knight',mana_cost:'{1}{W}',cmc:2,power:'2',toughness:'1',oracle_text:'First strike',colors:['W']},
 'Typhoid Rats':{name:'Typhoid Rats',type_line:'Creature — Rat',mana_cost:'{B}',cmc:1,power:'1',toughness:'1',oracle_text:'Deathtouch',colors:['B']},
 'Ambush Viper':{name:'Ambush Viper',type_line:'Creature — Snake',mana_cost:'{1}{G}',cmc:2,power:'2',toughness:'1',oracle_text:'Flash\nDeathtouch',colors:['G']},
 'Counterspell':{name:'Counterspell',type_line:'Instant',mana_cost:'{U}{U}',cmc:2,oracle_text:'Counter target spell.',colors:['U']},
 'Plains':{name:'Plains',type_line:'Basic Land — Plains',mana_cost:'',cmc:0,oracle_text:''},
 'Island':{name:'Island',type_line:'Basic Land — Island',mana_cost:'',cmc:0,oracle_text:''},
 'Swamp':{name:'Swamp',type_line:'Basic Land — Swamp',mana_cost:'',cmc:0,oracle_text:''},
 'Mountain':{name:'Mountain',type_line:'Basic Land — Mountain',mana_cost:'',cmc:0,oracle_text:''},
 'Forest':{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',cmc:0,oracle_text:''}
};

export const replayExamples=[
 {id:'last-in-first-out',title:'Last in, first out',question:'They Lightning Bolt my Grizzly Bears and I respond with Giant Growth. Does my Bears survive?',turn:'you',
  you:{life:20,battlefield:['Grizzly Bears'],hand:['Giant Growth']},opponent:{life:20,battlefield:[],hand:['Lightning Bolt']},
  steps:[{who:'opponent',do:'cast',card:'Lightning Bolt',target:'Grizzly Bears',note:'Bolt would deal 3 damage to a 2/2, enough to kill it.'},
   {who:'you',do:'cast',card:'Giant Growth',target:'Grizzly Bears',note:'You answer while Bolt is still waiting on the stack.'},
   {who:'you',do:'resolve',note:'Giant Growth was cast last, so it is on top and resolves first. Bears becomes 5/5.'},
   {who:'you',do:'resolve',note:'Now Bolt resolves. 3 damage to a 5/5 is not enough, so Bears survives.'}]},
 {id:'fizzle',title:'Target gone: the spell does nothing',question:'I cast Giant Growth on my Grizzly Bears and they Shock it in response. What happens to Giant Growth?',turn:'you',
  you:{life:20,battlefield:['Grizzly Bears'],hand:['Giant Growth']},opponent:{life:20,battlefield:[],hand:['Shock']},
  steps:[{who:'you',do:'cast',card:'Giant Growth',target:'Grizzly Bears',note:'Giant Growth goes on the stack. Nothing has happened to Bears yet.'},
   {who:'opponent',do:'cast',card:'Shock',target:'Grizzly Bears',note:'They respond. Shock goes on top of Giant Growth.'},
   {who:'opponent',do:'resolve',note:'Shock resolves first: 2 damage kills the 2/2 Bears before it ever gets +3/+3.'},
   {who:'opponent',do:'resolve',note:'Giant Growth tries to resolve, but its only target is gone. A spell with no legal targets does nothing and goes to the graveyard.'}]},
 {id:'counter',title:'Countering a spell',question:'They cast Hill Giant and I have Counterspell. What happens?',turn:'opponent',
  you:{life:20,battlefield:[],hand:['Counterspell']},opponent:{life:20,battlefield:[],hand:['Hill Giant']},
  steps:[{who:'opponent',do:'cast',card:'Hill Giant',note:'A creature spell uses the stack too, so it can be answered before it lands.'},
   {who:'you',do:'cast',card:'Counterspell',target:'Hill Giant',note:'Counterspell targets the Hill Giant spell on the stack, not a creature on the battlefield.'},
   {who:'you',do:'resolve',note:'Counterspell resolves and counters Hill Giant. Hill Giant goes straight to the graveyard and never enters the battlefield.'}]},
 {id:'first-strike-deathtouch',title:'First strike beats deathtouch',question:'My Youthful Knight attacks and they block with Typhoid Rats. Who dies?',turn:'you',
  you:{life:20,battlefield:['Youthful Knight'],hand:[]},opponent:{life:20,battlefield:['Typhoid Rats'],hand:[]},
  steps:[{who:'you',do:'attack',card:'Youthful Knight',note:'Knight attacks.'},
   {who:'opponent',do:'block',card:'Typhoid Rats',blocks:'Youthful Knight',note:'Rats blocks. Any damage from a deathtouch creature is enough to destroy.'},
   {who:'you',do:'damage',note:'First strike damage happens in its own step before regular damage. Knight deals 2 to the 1/1 Rats and it dies right away.'},
   {who:'you',do:'damage',note:'In the regular damage step Rats is already gone, so it never deals its deathtouch damage. Knight survives.'}]},
 {id:'flash-blocker',title:'Flash in a surprise blocker',question:'They attack with Hill Giant. Can I flash in Ambush Viper and block with it?',turn:'opponent',
  you:{life:20,battlefield:[],hand:['Ambush Viper']},opponent:{life:20,battlefield:['Hill Giant'],hand:[]},
  steps:[{who:'opponent',do:'attack',card:'Hill Giant',note:'Hill Giant attacks you.'},
   {who:'you',do:'cast',card:'Ambush Viper',note:'After attackers are declared you get priority. Flash lets you cast a creature now, at instant speed.'},
   {who:'you',do:'resolve',note:'Viper resolves and enters the battlefield before blockers are chosen.'},
   {who:'you',do:'block',card:'Ambush Viper',blocks:'Hill Giant',note:'A creature can block the turn it enters. Summoning sickness only stops attacking and tap abilities.'},
   {who:'you',do:'damage',note:'Both deal damage at the same time. Deathtouch destroys the Giant; 3 damage destroys the 2/1 Viper.'}]}
];

// Engine-side runner: shared by the browser and the tests, so the replay you watch is the one that was tested.
export const replaySource=String.raw`
const Replay=(()=>{
 const SIDES={you:0,opponent:1},WHO=['You','Opponent'],LAND={W:'Plains',U:'Island',B:'Swamp',R:'Mountain',G:'Forest'};
 const low=s=>String(s||'').trim().toLowerCase();
 function names(sc){
  const out=new Set();
  for(const k of ['you','opponent'])for(const z of ['battlefield','hand'])for(const n of sc?.[k]?.[z]||[])out.add(typeof n==='string'?n:n?.name);
  for(const st of sc?.steps||[])for(const n of [st.card,st.target,...(st.targets||[]),st.blocks])if(n&&!['you','opponent','player','me'].includes(low(n)))out.add(n);
  return [...out].filter(Boolean);
 }
 function costSymbols(c){return [...String(c?.mana_cost||c?.card_faces?.[0]?.mana_cost||'').matchAll(/\{([^}]+)\}/g)].map(m=>m[1]);}
 // Enough untapped basics for each side to pay for what it does in the scenario, in its colors.
 function landsFor(sc,side,cards){
  const need={},casts=(sc.steps||[]).filter(st=>SIDES[low(st.who)]===side&&['cast','activate'].includes(low(st.do)));let generic=0,main='';
  for(const st of casts){const c=cards[low(st.card)];const syms=low(st.do)==='activate'?(st.cost?[...String(st.cost).matchAll(/\{([^}]+)\}/g)].map(m=>m[1]):[]):costSymbols(c);
   for(const s of syms){if(/^\d+$/.test(s))generic+=Number(s);else if(LAND[s[0]]){need[s[0]]=(need[s[0]]||0)+1;main||=s[0];}else if(s!=='X')generic++;}}
  const list=[];for(const [col,n] of Object.entries(need))for(let i=0;i<n;i++)list.push(LAND[col]);
  for(let i=0;i<generic;i++)list.push(LAND[main||'G']);
  return list.slice(0,14);
 }
 function findIn(list,name,used){const n=low(name);return list.find(c=>!used?.has(c.id)&&(low(c.name)===n||c.card_faces?.some(f=>low(f.name)===n)));}
 function targetId(s,st,actor){
  const one=t=>{const n=low(t);if(!n)return null;
   if(['you','me','yourself'].includes(n))return 'player0';if(['opponent','them','your opponent'].includes(n))return 'player1';
   if(n==='player'||n==='that player')return 'player'+(1-actor);
   const onStack=s.stack.find(it=>low(it.card?.name)===n);if(onStack)return onStack.card.id;
   const order=[1-actor,actor];for(const p of order){const c=findIn(s.players[p].field,t);if(c)return c.id;}
   for(const p of order){const c=findIn(s.players[p].graveyard,t);if(c)return c.id;}
   throw Error('The target '+t+' is not on the table.');};
  if(st.targets?.length)return st.targets.map(one);
  return st.target?one(st.target):null;
 }
 function build(Engine,sc,cards){
  const filler=[cards['forest']||{name:'Forest',type_line:'Basic Land — Forest',mana_cost:'',oracle_text:''}];
  const s=Engine.create([Array(40).fill(filler[0]),Array(40).fill(filler[0])],{mode:'manual',random:()=>.37});
  Engine.keep(s,0);Engine.keep(s,1);let n=0;
  const put=(p,name,zone)=>{const base=cards[low(name)];if(!base)throw Error('Card not found: '+name+'.');
   const c={...Engine.clone(base),id:'rp'+(++n),owner:p,tapped:false,sick:false,damage:0,boost:0};s.players[p][zone].push(c);return c;};
  for(const [key,p] of Object.entries(SIDES)){const x=s.players[p],side=sc[key]||{};
   x.hand=[];x.field=[];x.graveyard=[];x.library=x.library.slice(0,10);x.life=Number.isFinite(side.life)?side.life:20;
   for(const nm of side.battlefield||[])put(p,typeof nm==='string'?nm:nm.name,'field');
   for(const nm of landsFor(sc,p,cards))put(p,nm,'field');
   for(const nm of side.hand||[])put(p,nm,'hand');}
  const active=SIDES[low(sc.turn)]??0;s.active=active;s.priority=active;s.phase='main1';s.passes=0;s.turn=3;s.log=[];
  return s;
 }
 // Give priority to p without letting the stack resolve: the holder passes once.
 function priorityTo(Engine,s,p){let k=0;while(s.priority!==p&&k++<4){if(s.pending)throw Error('A choice is waiting.');Engine.pass(s,s.priority);}}
 function settle(Engine,s,st){
  let k=0;while(s.pending&&k++<6){const t=st?.target&&(()=>{try{return targetId(s,st,s.pending.player??s.priority);}catch{return null;}})();
   try{if(t)Engine.targetDone(s,s.pending.player??s.priority,t);else Engine.bot(s);}catch{Engine.bot(s);}}
 }
 function why(kind,st,s,before,item){
  const who=WHO[SIDES[low(st.who)]??0],name=st.card||item?.card?.name||'';
  if(kind==='cast')return before.stack.length?who+' cast '+name+' in response. It goes on top of the stack, so it will resolve before anything under it.':who+' cast '+name+'. It goes on the stack and waits. Nothing happens until both players pass priority.';
  if(kind==='activate')return who+' activated '+name+'. The ability goes on the stack like a spell and can be answered.';
  if(kind==='resolve')return 'Both players passed with '+(item?.card?.name||'the top item')+' on top, so it resolves now. Only the top of the stack resolves at a time.';
  if(kind==='attack')return who+' declared attackers. Attacking creatures tap (unless they have vigilance).';
  if(kind==='block')return who+' declared blockers.';
  if(kind==='damage')return 'Combat damage is dealt.';
  return '';
 }
 function run(Engine,sc,cards){
  const frames=[];let s;
  try{s=build(Engine,sc,cards);}catch(e){return {frames,error:e.message};}
  const snap=(title,note,judge,focus=[],kind='')=>{frames.push({state:Engine.clone(s),title,note,judge:judge||'',focus,kind,log:[]});};
  let logAt=0;const push=(title,note,judge,focus,kind)=>{snap(title,note,judge,focus,kind);frames.at(-1).log=s.log.slice(logAt).filter(t=>!/priority|^Turn \d|untaps/i.test(t));logAt=s.log.length;};
  push('The table','Here is the table before anything happens. '+(sc.question?'The question: '+sc.question:''),'',[],'start');
  try{
   for(const st of (sc.steps||[]).slice(0,16)){
    const kind=low(st.do),p=SIDES[low(st.who)]??0,before=Engine.clone(s),who=WHO[p];
    if(kind==='cast'||kind==='activate'){
     priorityTo(Engine,s,p);const zone=kind==='cast'?s.players[p].hand:s.players[p].field,c=findIn(zone,st.card);
     if(!c)throw Error(who+' has no '+st.card+' to '+(kind==='cast'?'cast':'activate')+'.');
     const t=targetId(s,st,p);
     if(kind==='cast')Engine.cast(s,p,c.id,t);else Engine.activate(s,p,c.id,Number(st.ability)||0,t);
     settle(Engine,s,st);
     push(who+(kind==='cast'?' cast ':' activated ')+c.name+(st.target?' targeting '+st.target:''),why(kind,st,s,before),st.note,[c.id,...[].concat(t||[])],kind);
    }else if(kind==='resolve'||kind==='pass'){
     if(!s.stack.length){push('Nothing left to resolve','The stack is empty.',st.note,[],kind);continue;}
     const top=s.stack.at(-1);let k=0;const size=s.stack.length;
     while(s.stack.length>=size&&s.stack.includes(top)&&k++<6){if(s.pending)settle(Engine,s,st);else Engine.pass(s,s.priority);}
     settle(Engine,s,st);
     push(top.card?.name+' resolves',why('resolve',st,s,before,top),st.note,[top.card?.id,...[].concat(top.target||[])].filter(Boolean),'resolve');
    }else if(kind==='attack'){
     if(s.stack.length)throw Error('The stack must be empty before combat.');
     const ids=[].concat(st.cards||st.card).map(n=>{const c=findIn(s.players[p].field,n);if(!c)throw Error(who+' has no '+n+' to attack with.');return c.id;});
     s.active=p;s.priority=p;s.phase='attack';Engine.attack(s,p,ids);settle(Engine,s,st);
     push(who+' attack'+(p?'s':'')+' with '+[].concat(st.cards||st.card).join(', '),why('attack',st,s,before),st.note,ids,'attack');
    }else if(kind==='block'){
     let k=0;while(s.phase!=='block'&&k++<8){if(s.pending)settle(Engine,s,st);else if(s.stack.length)Engine.pass(s,s.priority);else Engine.pass(s,s.priority);}
     if(s.phase!=='block')throw Error('Blockers could not be declared here.');
     const used=new Set(),map={};
     const pairs=st.blockers&&typeof st.blockers==='object'?Object.entries(st.blockers):[[st.blocks,[].concat(st.card)]];
     for(const [att,bl] of pairs){const a=findIn(s.players[1-p].field,att);if(!a)throw Error('No attacker named '+att+'.');map[a.id]=[].concat(bl).map(n=>{const b=findIn(s.players[p].field,n,used);if(!b)throw Error(who+' has no '+n+' to block with.');used.add(b.id);return b.id;});}
     Engine.block(s,p,map);settle(Engine,s,st);
     push(who+' block'+(p?'s':'')+' '+pairs.map(([a,b])=>a+' with '+[].concat(b).join(' and ')).join(', '),why('block',st,s,before),st.note,[...used],'block');
    }else if(kind==='damage'){
     const life=s.players.map(x=>x.life),grave=s.players.map(x=>x.graveyard.length),dmgLog=s.log.length;let k=0;
     while(k++<12&&!['main2','end'].includes(s.phase)&&s.log.length===dmgLog&&s.players.every((x,i)=>x.life===life[i]&&x.graveyard.length===grave[i])){if(s.pending)settle(Engine,s,st);else Engine.pass(s,s.priority);}
     push('Combat damage',why('damage',st,s,before),st.note,[],'damage');
    }else throw Error('Unknown step: '+st.do+'.');
   }
   let k=0;while(s.stack.length&&k++<8){const top=s.stack.at(-1),before=Engine.clone(s),size=s.stack.length;let j=0;while(s.stack.length>=size&&s.stack.includes(top)&&j++<6){if(s.pending)settle(Engine,s,null);else Engine.pass(s,s.priority);}push(top.card?.name+' resolves',why('resolve',{},s,before,top),'',[top.card?.id].filter(Boolean),'resolve');}
  }catch(e){push('The replay stopped here',e.message,'',[],'error');return {frames,error:e.message};}
  return {frames,error:null};
 }
 return {names,run,build,landsFor};
})();
`;

export const replayStyles=String.raw`
.dl-rp-dialog{max-width:980px;width:calc(100vw - 20px);padding:14px}
.dl-rp-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.dl-rp-head h2{margin:0;font-size:1.2rem}
.dl-rp-q{margin:6px 0 10px;color:var(--wo-text-sub,#c9d6da);font-style:italic}
.dl-rp-table{display:grid;grid-template-columns:1fr 150px;grid-template-areas:'opp stack' 'you stack';gap:8px 10px;align-items:stretch}
.dl-rp-table>.dl-rp-side:first-child{grid-area:opp}.dl-rp-table>.dl-rp-side:last-child{grid-area:you}.dl-rp-stack{grid-area:stack}
.dl-rp-side{border:1px solid #2b3d48;border-radius:12px;padding:8px;background:#0c171f}
.dl-rp-side.target{outline:3px dashed #ff8a7a}
.dl-rp-side h3{margin:0 0 6px;font-size:.95rem;display:flex;gap:10px;align-items:baseline}
.dl-rp-side h3 b{font-size:1.25rem;color:var(--dl-gold,#efc379)}
.dl-rp-row{display:flex;flex-wrap:wrap;gap:6px;min-height:40px;align-items:flex-end}
.dl-rp-row+.dl-rp-row{margin-top:6px}
.dl-rp-zone{font-size:.72rem;color:#8fa3ab;width:100%;margin:0}
.dl-rp-card{position:relative;width:74px;flex:none;transition:transform .45s,opacity .45s,filter .45s;animation:dl-rp-in .5s ease-out}
.dl-rp-card img,.dl-rp-card .txt{display:block;width:74px;height:103px;border-radius:6px;object-fit:cover;background:var(--wo-surface-alt,#20323e)}
.dl-rp-card .txt{font-size:9px;line-height:1.2;padding:4px;overflow:hidden;border:1px solid #3a4c57;color:#e7eef0}
.dl-rp-card .txt b{display:block;font-size:10px;margin-bottom:2px}
.dl-rp-card.tapped{transform:rotate(90deg) translateX(-8px);margin:0 14px}
.dl-rp-card.focus img,.dl-rp-card.focus .txt{outline:3px solid var(--wo-button,#efc379);outline-offset:2px}
.dl-rp-card.target img,.dl-rp-card.target .txt{outline:3px dashed #ff8a7a;outline-offset:2px}
.dl-rp-pt{position:absolute;right:2px;bottom:2px;background:#0b141aee;border-radius:5px;padding:0 4px;font-size:11px;font-weight:800}
.dl-rp-pt.up{color:#9ee1a6}.dl-rp-dmg{position:absolute;left:2px;top:2px;background:#b3261e;color:#fff;border-radius:999px;padding:0 5px;font-size:11px;font-weight:800}
.dl-rp-land{width:34px}.dl-rp-land img,.dl-rp-land .txt{width:34px;height:47px}.dl-rp-land.tapped{margin:0 6px}
.dl-rp-stack{border:2px solid #efc37955;border-radius:12px;background:#151f27;padding:8px;display:flex;flex-direction:column;align-items:center}
.dl-rp-stack h3{margin:0;font-size:.9rem;color:var(--dl-gold,#efc379)}
.dl-rp-stack small{color:#8fa3ab;font-size:.7rem;text-align:center}
.dl-rp-pile{position:relative;flex:1;width:100%;min-height:150px;margin-top:6px}
.dl-rp-pile .dl-rp-card{position:absolute;left:50%;margin-left:-37px;top:calc(18px + var(--i)*38px)}
.dl-rp-pile .dl-rp-card .lbl{position:absolute;left:-4px;right:-4px;top:-14px;text-align:center;font-size:10px;font-weight:800;color:var(--wo-button,#efc379)}
.dl-rp-empty{color:#6f828a;font-size:.8rem;margin-top:30px;text-align:center}
.dl-rp-say{border-radius:12px;background:#1d2c36;padding:10px 12px;margin-top:10px;min-height:96px}
.dl-rp-say h3{margin:0 0 4px;font-size:1.02rem}
.dl-rp-say p{margin:4px 0}.dl-rp-judge{color:#f5e9c9}.dl-rp-why{color:#d8e4e7}
.dl-rp-log{color:#8fa3ab;font-size:.8rem}
.dl-rp-bar{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}
.dl-rp-bar button{min-width:18px;min-height:18px;padding:0;border-radius:999px;border:0;background:#4a5a63}
.dl-rp-bar button.done{background:#7d8f98}.dl-rp-bar button.now{background:var(--wo-button,#efc379)}
.dl-rp-controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.dl-rp-controls button,.dl-rp-controls select{min-height:44px}
.dl-rp-list{display:grid;gap:8px;margin:10px 0}
.dl-rp-list button{text-align:left;min-height:48px;padding:8px 12px}
.dl-rp-list small{display:block;opacity:.8;font-weight:400}
.dl-rp-error{color:#ffb4a8}
@keyframes dl-rp-in{from{opacity:0;transform:translateY(-18px) scale(.94)}to{opacity:1}}
@media(max-width:640px){.dl-rp-table{grid-template-columns:1fr;grid-template-areas:'opp' 'stack' 'you'}.dl-rp-stack{padding:6px}.dl-rp-pile{min-height:112px!important}.dl-rp-pile .dl-rp-card{top:18px;left:calc(10px + var(--i)*34px);margin-left:0}.dl-rp-card,.dl-rp-card img,.dl-rp-card .txt{width:60px}.dl-rp-card img,.dl-rp-card .txt{height:84px}.dl-rp-pile .dl-rp-card{margin-left:-30px}.dl-rp-land,.dl-rp-land img,.dl-rp-land .txt{width:30px}.dl-rp-land img,.dl-rp-land .txt{height:42px}.dl-rp-say{position:sticky;bottom:0;z-index:5;box-shadow:0 -8px 18px #0008}.dl-rp-zone{margin:2px 0}}
@media(prefers-reduced-motion:reduce){.dl-rp-card{animation:none;transition:none}}
`;

export const replayButtonHtml=`<button id="dl-rp-open" type="button">Rules replays</button>`;
export const replayDialogHtml=`<dialog id="dl-rp" class="dl-dialog dl-rp-dialog" aria-label="Rules replay"><div class="dl-rp-head"><h2 id="dl-rp-title">Rules replays</h2><button id="dl-rp-close" type="button">Close</button></div><div id="dl-rp-body"></div></dialog>`;

export const replayClient=String.raw`
// ---- Rules replays ("Show me") -----------------------------------------------------------------------------
let rpFrames=[],rpIndex=0,rpTimer=null,rpPlaying=false,rpScenario=null,rpCards={};
const RP_SPEED={slow:7000,normal:4500,fast:2200};
function rpImg(name){return 'https://api.scryfall.com/cards/named?exact='+encodeURIComponent(name)+'&format=image&version=normal';}
async function rpLoad(names){
 const out={};const missing=[];
 for(const n of names){const k=n.toLowerCase(),c=cache[k]?.card;if(c)out[k]=c;else missing.push(n);}
 for(let i=0;i<missing.length;i+=75){
  try{const r=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({identifiers:missing.slice(i,i+75).map(name=>({name}))}),signal:AbortSignal.timeout(15000)});
   if(r.ok){const d=await r.json();for(const c of d.data||[]){out[c.name.toLowerCase()]=c;for(const f of c.card_faces||[])out[f.name.toLowerCase()]||=c;cache[c.name.toLowerCase()]={card:c,at:Date.now()};}cacheSave();}}catch{}
 }
 for(const [n,c] of Object.entries(REPLAY_CARDS))out[n.toLowerCase()]||=c;
 return out;
}
function rpCard(c,frame,{target=false,style='',label=''}={}){
 if(!c)return '';const land=Engine.isLand(c)&&!Engine.isCreature(c),focus=frame.focus.includes(c.id),creature=Engine.isCreature(c);
 const pic=image(c)||rpImg(c.name);
 let pt='';if(creature){const p=Engine.pw(c),t=Engine.tg(c),bp=Number(c.power),bt=Number(c.toughness);pt='<span class="dl-rp-pt'+(p>bp||t>bt?' up':'')+'">'+p+'/'+t+'</span>';}
 const dmg=c.damage?'<span class="dl-rp-dmg" aria-label="'+c.damage+' damage">'+c.damage+'</span>':'';
 const cls='dl-rp-card'+(land?' dl-rp-land':'')+(c.tapped?' tapped':'')+(focus?' focus':'')+(target?' target':'');
 return '<div class="'+cls+'"'+(style?' style="'+style+'"':'')+' title="'+esc(c.name+(c.oracle_text?' — '+c.oracle_text:''))+'"><img src="'+esc(pic)+'" alt="'+esc(c.name)+'" loading="lazy">'+pt+dmg+(label?'<span class="lbl">'+esc(label)+'</span>':'')+'</div>';
}
function rpTargets(frame){const out=new Set();for(const it of frame.state.stack)for(const t of [].concat(it.target||[]))out.add(t);return out;}
function rpSide(s,p,frame){
 const x=s.players[p],targets=rpTargets(frame),html=list=>list.map(c=>rpCard(c,frame,{target:targets.has(c.id)})).join('');
 const perms=x.field.filter(c=>!Engine.isLand(c)||Engine.isCreature(c)),lands=x.field.filter(c=>Engine.isLand(c)&&!Engine.isCreature(c));
 return '<div class="dl-rp-side'+(targets.has('player'+p)?' target':'')+'"><h3>'+(p?'Opponent':'You')+' <b>'+x.life+'</b> life'+(s.active===p?(p?' · their turn':' · your turn'):'')+'</h3>'+
  '<p class="dl-rp-zone">Battlefield</p><div class="dl-rp-row">'+(html(perms)||'<span class="dl-rp-zone">No creatures</span>')+'</div>'+
  (lands.length?'<div class="dl-rp-row">'+html(lands)+'</div>':'')+
  (x.hand.length?'<p class="dl-rp-zone">Hand</p><div class="dl-rp-row">'+html(x.hand)+'</div>':'')+
  (x.graveyard.length?'<p class="dl-rp-zone">Graveyard</p><div class="dl-rp-row">'+html(x.graveyard)+'</div>':'')+'</div>';
}
function rpStack(s,frame){
 const items=s.stack;
 if(!items.length)return '<div class="dl-rp-stack"><h3>The stack</h3><small>Spells and abilities wait here</small><div class="dl-rp-pile"><p class="dl-rp-empty">Empty</p></div></div>';
 const cards=items.map((it,i)=>rpCard({...(it.card||{}),tapped:false,damage:0},frame,{style:'--i:'+i+';z-index:'+(i+1),label:i===items.length-1?'TOP · next':''})).join('');
 return '<div class="dl-rp-stack"><h3>The stack</h3><small>Newest on top. The top resolves first.</small><div class="dl-rp-pile" style="min-height:'+(130+items.length*38)+'px">'+cards+'</div></div>';
}
function rpShow(){
 const f=rpFrames[rpIndex];if(!f){$('dl-rp-body').innerHTML='<p>No replay.</p>';return;}const s=f.state;
 $('dl-rp-title').textContent=rpScenario?.title||'Rules replay';
 $('dl-rp-body').innerHTML=(rpScenario?.question?'<p class="dl-rp-q">“'+esc(rpScenario.question)+'”</p>':'')+
  '<div class="dl-rp-table">'+rpSide(s,1,f)+rpStack(s,f)+rpSide(s,0,f)+'</div>'+
  '<div class="dl-rp-say" aria-live="polite"><h3'+(f.kind==='error'?' class="dl-rp-error"':'')+'>Step '+(rpIndex+1)+' of '+rpFrames.length+' · '+esc(f.title)+'</h3>'+
  (f.judge?'<p class="dl-rp-judge"><strong>Why:</strong> '+esc(f.judge)+'</p>':'')+'<p class="dl-rp-why">'+esc(f.note)+'</p>'+
  (f.log.length?'<p class="dl-rp-log">Game log: '+esc(f.log.join(' '))+'</p>':'')+'</div>'+
  '<div class="dl-rp-bar">'+rpFrames.map((_,i)=>'<button type="button" data-rp-step="'+i+'" class="'+(i===rpIndex?'now':i<rpIndex?'done':'')+'" aria-label="Step '+(i+1)+'"></button>').join('')+'</div>'+
  '<div class="dl-rp-controls"><button id="dl-rp-back" type="button"'+(rpIndex?'':' disabled')+'>Back</button><button id="dl-rp-play" type="button">'+(rpPlaying?'Pause':rpIndex>=rpFrames.length-1?'Replay':'Play')+'</button><button id="dl-rp-next" type="button"'+(rpIndex<rpFrames.length-1?'':' disabled')+'>Next step</button>'+
  '<label>Speed <select id="dl-rp-speed">'+Object.keys(RP_SPEED).map(k=>'<option value="'+k+'"'+(k===rpSpeed?' selected':'')+'>'+k[0].toUpperCase()+k.slice(1)+'</option>').join('')+'</select></label><button id="dl-rp-list" type="button">All replays</button></div>';
}
let rpSpeed='normal';
function rpTick(){clearTimeout(rpTimer);if(!rpPlaying||!$('dl-rp').open)return;rpTimer=setTimeout(()=>{if(rpIndex<rpFrames.length-1){rpIndex++;rpShow();rpTick();}else{rpPlaying=false;rpShow();}},RP_SPEED[rpSpeed]);}
function rpList(){
 rpPlaying=false;clearTimeout(rpTimer);$('dl-rp-title').textContent='Rules replays';
 $('dl-rp-body').innerHTML='<p class="dl-note">Pick a rules question. The cards are dealt and the rules engine plays it one step at a time, with the stack in the middle.</p><div class="dl-rp-list">'+REPLAY_EXAMPLES.map(e=>'<button type="button" data-rp-example="'+esc(e.id)+'"><strong>'+esc(e.title)+'</strong><small>'+esc(e.question)+'</small></button>').join('')+'</div>';
}
async function rpStart(sc){
 rpScenario=sc;rpPlaying=false;clearTimeout(rpTimer);if(!$('dl-rp').open)$('dl-rp').showModal();
 $('dl-rp-title').textContent=sc.title||'Rules replay';$('dl-rp-body').innerHTML='<p>Dealing the cards…</p>';
 const cards=await rpLoad(Replay.names(sc));const r=Replay.run(Engine,sc,cards);rpFrames=r.frames;rpIndex=0;rpPlaying=true;rpShow();rpTick();
}
$('dl-rp-open').onclick=()=>{$('dl-rp').showModal();rpList();};
$('dl-rp-close').onclick=()=>{rpPlaying=false;clearTimeout(rpTimer);$('dl-rp').close();};
$('dl-rp').addEventListener('click',e=>{
 const ex=e.target.closest('[data-rp-example]');if(ex){rpStart(REPLAY_EXAMPLES.find(x=>x.id===ex.dataset.rpExample));return;}
 const step=e.target.closest('[data-rp-step]');if(step){rpIndex=Number(step.dataset.rpStep);rpShow();rpTick();return;}
 const id=e.target.id;
 if(id==='dl-rp-back'){rpPlaying=false;rpIndex=Math.max(0,rpIndex-1);rpShow();}
 else if(id==='dl-rp-next'){rpPlaying=false;rpIndex=Math.min(rpFrames.length-1,rpIndex+1);rpShow();}
 else if(id==='dl-rp-play'){if(rpIndex>=rpFrames.length-1){rpIndex=0;}rpPlaying=!rpPlaying;rpShow();rpTick();}
 else if(id==='dl-rp-list')rpList();
});
// A picture that fails to load becomes a plain name card.
$('dl-rp').addEventListener('error',e=>{const im=e.target;if(im?.tagName!=='IMG')return;const d=document.createElement('div');d.className='txt';d.textContent=im.alt;im.replaceWith(d);},true);
$('dl-rp').addEventListener('change',e=>{if(e.target.id==='dl-rp-speed'){rpSpeed=e.target.value;rpTick();}});
`;
