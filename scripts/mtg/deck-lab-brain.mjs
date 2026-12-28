// Deck Lab brain (2026-12-18): bot difficulty levels and the after-game coach.
//
// The engine's own bot plays seat 1 at three levels (learner / regular / practiced). This adds:
// - a simple policy that can play EITHER seat (used to imagine the human's replies),
// - Elite: before each real decision it tries every sensible move many times in copies of the game and
//   keeps the one that wins most. It never looks at hidden cards: in every copy the opponent's hand and
//   library are reshuffled together and redealt, and its own library is reshuffled too.
// - the coach: after a game it replays the human's decisions, scores each against the alternatives the
//   same way, and marks the turning points.
// Randomness is a seeded generator (no Math.random), so the same game always gets the same advice.
export const deckLabBrainSource=String.raw`
const Brain=(()=>{
 const E=Engine;
 function rng(seed){let a=(seed>>>0)||1;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
 const copy=s=>structuredClone(s);
 const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
 const other=p=>p?0:1;
 const isMain=s=>s.phase==='main1'||s.phase==='main2';
 const text=c=>String(c?.oracle_text||'');
 function shuffleInPlace(a,r){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

 // ---- How good a position is for one seat --------------------------------------------------------
 function permValue(c){
  if(E.isLand(c))return 1.4;
  if(E.isCreature(c)){const k=text(c);return 1.5+Math.max(0,E.pw(c))*1.1+Math.max(0,E.tg(c))*0.55+(/Flying|Trample|Lifelink|Deathtouch|Menace/.test(k)?1:0)+(c.tapped?0:0.3);}
  if(E.isWalker&&E.isWalker(c))return 3+(c.counters?.loyalty||0)*0.8;
  return 1.5+Number(c.cmc||0)*0.6;
 }
 function lifeTerm(n){return n<=0?-40:n<=5?n*2.2:n<=10?11+(n-5)*1.4:18+(n-10)*0.7;}
 function evaluate(s,seat){
  if(s.result)return s.result.winner===seat?1:s.result.winner==null?0:-1;
  const me=s.players[seat],op=s.players[other(seat)];
  const side=x=>lifeTerm(x.life)+x.field.reduce((n,c)=>n+permValue(c),0)+x.hand.length*0.9+Math.min(x.library.length,8)*0.05;
  return Math.tanh((side(me)-side(op))/25);
 }
 const winPct=score=>Math.round((score+1)*50);

 // ---- Hidden information: what this seat cannot see is reshuffled --------------------------------
 function determinize(s,seat,r){
  const op=s.players[other(seat)],me=s.players[seat];
  const pool=shuffleInPlace([...op.hand,...op.library],r),n=op.hand.length;
  op.hand=pool.slice(0,n);op.library=pool.slice(n);
  shuffleInPlace(me.library,r);
  return s;
 }

 // ---- A plain policy that can play either seat ---------------------------------------------------
 const harmful=c=>/destroy|exile target|deals? \d+ damage|deals? damage|gets -|-\d+\/-\d+|return target [^.]* to (?:its|their) owner|tap target|fights?/i.test(text(c));
 function bestTarget(s,p,c,opts){
  if(!opts.length)return null;
  const bad=harmful(c),foe=other(p);
  const score=id=>{
   if(id==='player'+foe)return bad?2.5:-9;if(id==='player'+p)return bad?-9:2;
   for(const [seat,x] of s.players.entries()){const f=x.field.find(z=>z.id===id);if(f)return (seat===foe?1:-1)*(bad?1:-1)*permValue(f);}
   return 0;
  };
  return [...opts].sort((a,b)=>score(b)-score(a))[0];
 }
 function castable(s,p){
  const x=s.players[p];
  return x.hand.filter(c=>!E.isLand(c)&&!E.support(c).modes&&!/\{X\}/.test(String(c.mana_cost||''))).filter(c=>{
   try{return E.canCastNow(s,p,c)&&!!E.payment(x,E.costFor(s,p,c,null));}catch{return false;}
  });
 }
 // [null] when the spell needs no target; [] when it needs one it cannot get or several (left to the engine bot).
 function castOptions(s,p,c){
  let kind=null;try{kind=E.targetKind(c);}catch{return [];}
  if(!kind)return [null];
  if(Array.isArray(kind))return kind.every(k=>k.startsWith('?'))?[null]:[];
  try{return E.targets(s,p,c).filter(t=>t!=null);}catch{return [];}
 }
 function playableLands(s,p){const x=s.players[p];if(!(E.landPlaysRemaining(x)>0))return [];return x.hand.filter(c=>E.isLand(c));}
 function attackersFor(s,p){const op=s.players[other(p)];return s.players[p].field.filter(c=>{try{return E.canAttack(c,op,s);}catch{return false;}});}
 function sensibleAttack(s,p){
  const op=s.players[other(p)],ready=attackersFor(s,p),blockers=op.field.filter(c=>E.isCreature(c)&&!c.tapped);
  const total=ready.reduce((n,c)=>n+Math.max(0,E.pw(c)),0);
  if(total>=op.life)return ready.map(c=>c.id);
  return ready.filter(a=>E.pw(a)>0&&!blockers.some(b=>{try{return E.canBlock(b,a)&&E.pw(b)>=E.tg(a)&&E.tg(b)>E.pw(a);}catch{return false;}})).map(c=>c.id);
 }
 // Declare the planned attack; if a creature must attack (Toski, "attacks each combat if able"), add it and
 // try again, then fall back to no attack and finally to everything that can attack (2026-12-21).
 function legalAttack(s,p,plan){
  let ids=[...plan];const ready=attackersFor(s,p);
  for(let i=0;i<=ready.length;i++){
   try{E.attack(s,p,ids);return true;}catch(e){
    const name=String(e.message||'').match(/^(.+?) (?:must attack|attacks each combat if able)/)?.[1];
    const add=name&&ready.find(c=>c.name===name&&!ids.includes(c.id));
    if(!add)break;ids.push(add.id);
   }
  }
  for(const tryIds of [[],ready.map(c=>c.id)]){try{E.attack(s,p,tryIds);return true;}catch{}}
  throw Error('No legal attack found.');
 }
 function sensibleBlocks(s,p){
  const me=s.players[p],foe=s.players[s.active],atk=(s.attackers||[]).map(id=>foe.field.find(c=>c.id===id)).filter(Boolean);
  const free=me.field.filter(c=>E.isCreature(c)&&!c.tapped),plan={};
  let incoming=atk.reduce((n,a)=>n+Math.max(0,E.pw(a)),0);
  for(const a of [...atk].sort((x,y)=>E.pw(y)-E.pw(x))){
   const can=free.filter(b=>{try{return E.canBlock(b,a);}catch{return false;}});
   const good=can.find(b=>E.tg(b)>E.pw(a))||can.find(b=>E.pw(b)>=E.tg(a)&&permValue(a)>=permValue(b));
   const chump=incoming>=me.life?can.sort((x,y)=>permValue(x)-permValue(y))[0]:null;
   const b=good||chump;if(!b)continue;
   plan[a.id]=[b.id];free.splice(free.indexOf(b),1);incoming-=Math.max(0,E.pw(a));
  }
  return plan;
 }
 // Answer an open prompt (target, look at cards, choose) with a reasonable pick. Tries a few legal shapes.
 function resolvePending(s){
  const P=s.pending,who=P.controller??P.player??0;
  if(s.mode==='bot'&&who===1&&E.bot(s))return true;
  const tries=[];
  if(P.kind==='target'){
   const ids=P.ids||[];const src={oracle_text:P.text||'',name:P.name||''};
   if(['spellCopy','redirectMany'].includes(P.mode))tries.push('keep-original');
   if(ids.length)tries.push(bestTarget(s,who,src,ids),...ids.slice(0,3));
   if(P.optional||!ids.length)tries.push(null);
   for(const t of tries){try{E.targetDone(s,who,t);return true;}catch{}}
  }else if(P.kind==='look'){
   const ids=P.ids||[],n=Math.max(1,P.n||P.min||1);
   for(const away of [ids.slice(0,n),[],ids.slice(0,1),ids,ids.slice(-n)]){try{E.lookDone(s,who,away);return true;}catch{}}
  }else{try{E.byHandDone(s,who);return true;}catch{}}
  throw Error('Brain could not answer a '+(P.kind||'by-hand')+' prompt.');
 }
 // One action by the policy for seat p, if p is the one to act. Returns false when p has nothing to do.
 function policyStep(s,p){
  if(s.phase==='discard'&&s.active===p){const h=[...s.players[p].hand].sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0));E.discard(s,p,h[0].id);return true;}
  if(s.phase==='attack'&&s.active===p&&s.priority===p&&!s.stack.length&&!s.attackDeclared){legalAttack(s,p,sensibleAttack(s,p));return true;}
  if(s.phase==='block'&&s.active!==p&&(!s.blockQueue?.length||s.blockQueue[0]===p)){try{E.block(s,p,sensibleBlocks(s,p));}catch{E.block(s,p,{});}return true;}
  if(s.priority!==p)return false;
  if(isMain(s)&&s.active===p&&!s.stack.length){
   const land=playableLands(s,p)[0];if(land){try{E.land(s,p,land.id);return true;}catch{}}
   for(const c of castable(s,p).sort((a,b)=>Number(b.cmc||0)-Number(a.cmc||0))){
    const opts=castOptions(s,p,c);if(!opts.length)continue;
    const t=opts[0]===null?null:bestTarget(s,p,c,opts);
    try{E.cast(s,p,c.id,t);return true;}catch{}
   }
  }
  E.pass(s,p);return true;
 }
 // Advance a copy of the game by one action: seat 1 uses the engine bot, seat 0 the policy.
 function advance(s){
  if(s.pending)return resolvePending(s);
  if(s.phase==='opening'){for(const p of [0,1])if(!s.players[p].kept)E.keep(s,p);return true;}
  if(s.mode==='bot'&&E.bot(s))return true;
  if(policyStep(s,0))return true;
  if(E.decider(s,1)===0&&s.phase==='attack'&&s.active===1&&!s.attackDeclared){E.attack(s,1,[]);return true;}// seat 0 controls this turn: no attacks
  if(s.priority===1){E.pass(s,1);return true;}
  if(s.phase==='attack'&&s.active===1){legalAttack(s,1,sensibleAttack(s,1));return true;}
  if(s.phase==='block'&&s.active===0){try{E.block(s,1,sensibleBlocks(s,1));}catch{E.block(s,1,{});}return true;}
  if(s.phase==='discard'&&s.active===1){policyStep(s,1);return true;}
  return false;
 }
 // Play a copy forward until the turn limit or the end of the game. Null if the copy hits a rules error.
 function rollout(s,turnLimit,stepLimit=2500){
  s.skill='practiced';s.log=[];
  try{for(let i=0;i<stepLimit&&!s.result&&s.turn<turnLimit;i++)if(!advance(s))break;}catch{return null;}
  return s;
 }

 // ---- Candidate moves at a decision point --------------------------------------------------------
 function candidates(s,p){
  const out=[],foe=other(p);
  const add=(label,run,kind)=>out.push({label,run,kind});
  if(p===1&&s.mode==='bot')add('engine bot',t=>{if(!E.bot(t))E.pass(t,1);},'bot');
  if(s.phase==='attack'&&s.active===p&&!s.stack.length){
   const ready=attackersFor(s,p),seen=new Set(),addSet=(ids,label)=>{const k=[...ids].sort().join(',');if(seen.has(k))return;seen.add(k);add(label,t=>E.attack(t,p,ids),'attack');};
   const name=id=>ready.find(c=>c.id===id)?.name;
   addSet(sensibleAttack(s,p),'attack with '+(sensibleAttack(s,p).map(name).join(', ')||'nothing'));
   addSet([],'attack with nothing');addSet(ready.map(c=>c.id),'attack with everything');
   for(const c of ready.slice(0,5))addSet([c.id],'attack with '+c.name+' only');
   for(const c of ready.slice(0,5))if(ready.length>2)addSet(ready.filter(x=>x!==c).map(x=>x.id),'attack with everything except '+c.name);
   return out;
  }
  if(s.phase==='block'&&s.active!==p){
   const plan=sensibleBlocks(s,p),me=s.players[p],foeF=s.players[s.active].field;
   const describe=a=>Object.entries(a).map(([at,bs])=>bs.map(b=>me.field.find(c=>c.id===b)?.name).join('+')+' blocks '+foeF.find(c=>c.id===at)?.name).join('; ')||'no blocks';
   add(describe(plan),t=>E.block(t,p,plan),'block');
   if(Object.keys(plan).length)add('no blocks',t=>E.block(t,p,{}),'block');
   for(const id of (s.attackers||[]).slice(0,4)){const a=foeF.find(c=>c.id===id);for(const b of me.field.filter(c=>E.isCreature(c)&&!c.tapped).slice(0,4)){let ok=false;try{ok=E.canBlock(b,a);}catch{}
    if(ok&&plan[id]?.[0]!==b.id)add(b.name+' blocks '+a.name,t=>E.block(t,p,{[id]:[b.id]}),'block');}}
   return out;
  }
  if(isMain(s)&&s.active===p&&s.priority===p&&!s.stack.length){
   for(const l of playableLands(s,p).filter((c,i,a)=>a.findIndex(x=>x.name===c.name)===i))add('play '+l.name,t=>E.land(t,p,l.id),'land');
   const seen=new Set();
   for(const c of castable(s,p)){if(seen.has(c.name))continue;seen.add(c.name);
    const opts=castOptions(s,p,c);if(!opts.length)continue;
    const picks=opts[0]===null?[null]:[...new Set([bestTarget(s,p,c,opts),...opts.slice(0,2)])];
    for(const t of picks.slice(0,3)){const tn=t==null?'':t==='player'+foe?' at your opponent':t==='player'+p?' on yourself':' on '+(s.players.flatMap(x=>x.field).find(z=>z.id===t)?.name||'a target');
     add('cast '+c.name+tn,u=>E.cast(u,p,c.id,t),'cast');}
   }
   add(s.phase==='main1'?'move to combat':'end the turn',t=>E.pass(t,p),'pass');
   return out;
  }
  return out;
 }

 // ---- Search: try each candidate in many reshuffled copies ---------------------------------------
 // Common random numbers: copy k uses the same reshuffle for every candidate, so they are compared fairly.
 // Successive halving: every move gets a few simulated games, then the weaker half is dropped and the
 // survivors get more, so the thinking time goes to the moves that matter. The engine's own play always
 // stays in the comparison. Copy k uses the same reshuffle for every move, so they are compared fairly.
 function search(s,p,{samples=8,horizon=4,budgetMs=1500,seed=1,keep='bot'}={}){
  const list=candidates(s,p);if(list.length<2)return {best:list[0]||null,scored:list.map(c=>({...c,score:0,n:0}))};
  const started=now(),limit=s.turn+horizon,scored=list.map(c=>({...c,total:0,n:0,bad:0}));
  let alive=scored,k=0;const round=Math.max(2,Math.ceil(samples/3));
  const play=(c,k)=>{const r=rng(seed*7919+k*104729+s.turn),t=determinize(copy(s),p,r);try{c.run(t);}catch{c.bad++;return;}const done=rollout(t,limit);if(!done){c.bad++;return;}c.total+=evaluate(done,p);c.n++;};
  while(alive.length&&k<samples*3){
   for(let j=0;j<round;j++,k++)for(const c of alive)play(c,k);
   for(const c of alive)c.score=c.n?c.total/c.n:-2;
   if(now()-started>budgetMs||alive.length<=2&&k>=samples)break;
   const sorted=[...alive].filter(c=>c.n>0).sort((a,b)=>b.score-a.score),half=sorted.slice(0,Math.max(2,Math.ceil(sorted.length/2)));
   const base=alive.find(c=>c.kind===keep);if(base&&!half.includes(base))half.push(base);
   alive=half;
  }
  for(const c of scored)if(c.score==null)c.score=c.n?c.total/c.n:-2;
  // Compare on equal footing: a move dropped early is ranked by what it showed before it was dropped.
  const valid=scored.filter(c=>c.n>0).sort((a,b)=>b.score-a.score);
  return {best:valid[0]||null,scored:valid};
 }
 // Elite: is this a moment worth thinking about?
 function eliteMoment(s){
  if(s.result||s.pending||s.mode!=='bot'||s.phase==='opening')return false;
  if(s.phase==='attack'&&s.active===1&&!s.stack.length&&s.priority===1)return attackersFor(s,1).length>0;
  if(s.phase==='block'&&s.active===0&&(!s.blockQueue?.length||s.blockQueue[0]===1))return (s.attackers||[]).length>0&&s.players[1].field.some(c=>E.isCreature(c)&&!c.tapped);
  return isMain(s)&&s.active===1&&s.priority===1&&!s.stack.length&&E.decider(s,1)===1&&E.decider(s,0)===0&&(castable(s,1).length+playableLands(s,1).length)>0;
 }
 // One bot action at the chosen level. "elite" searches; the other levels are the engine bot.
 function botStep(s,level){
  if(level!=='elite'||!eliteMoment(s))return E.bot(s);
  const seed=(s.turn*131+(s.decisions||0)*17+s.players[1].hand.length)>>>0;
  const {best,scored}=search(s,1,{samples:12,horizon:5,budgetMs:1800,seed});
  // Keep the engine's own play unless another move is clearly better across the simulated games.
  const base=scored.find(c=>c.kind==='bot');
  if(!best||best.kind==='bot'||base&&best.score-base.score<0.06)return E.bot(s);
  const before=JSON.stringify([s.phase,s.priority,s.stack.length,s.players[1].hand.length,s.players[1].field.length,s.attackDeclared]);
  try{best.run(s);}catch{return E.bot(s);}
  return before!==JSON.stringify([s.phase,s.priority,s.stack.length,s.players[1].hand.length,s.players[1].field.length,s.attackDeclared])||E.bot(s);
 }

 // ---- Coach --------------------------------------------------------------------------------------
 // moments: [{before, after, label}] recorded around each human (seat 0) decision.
 // Returns one note per moment: chosen win %, best alternative and its win %, and a verdict.
 function review(moments,{samples=10,horizon=8,seed=7}={}){
  return moments.map((m,i)=>{
   const p=0,before=m.before,limit=before.turn+horizon;
   const list=candidates(before,p);
   if(!list.length)return {i,label:m.label,turn:before.turn,phase:before.phase,verdict:'forced'};
   let chosen=0,n=0;
   for(let k=0;k<samples;k++){const r=rng(seed*7919+k*104729+before.turn);const t=rollout(determinize(copy(m.after),p,r),limit);if(t){chosen+=evaluate(t,p);n++;}}
   chosen=n?chosen/n:0;
   const {scored}=search(before,p,{samples,horizon,budgetMs:1e9,seed});
   const best=scored[0];
   const gap=best?best.score-chosen:0;
   const verdict=!best?'forced':gap>0.25?'mistake':gap>0.1?'better':'best';
   return {i,label:m.label,turn:before.turn,phase:before.phase,chosenPct:winPct(chosen),best:best&&verdict!=='best'?best.label:null,bestPct:best?winPct(best.score):null,verdict,
    alternatives:scored.slice(0,3).map(c=>({label:c.label,pct:winPct(c.score)}))};
  });
 }
 return {rng,evaluate,determinize,policyStep,advance,rollout,candidates,search,botStep,eliteMoment,review,winPct};
})();
`;
