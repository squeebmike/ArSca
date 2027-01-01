// Deck Lab test games (2026-12-21): play many seeded bot-vs-bot games between the two loaded decks
// and show the win rate with its range. Seat 1 goes first and plays the simpler policy; seat 2 is the
// engine bot. Each deck takes each seat in half the games, so neither one gets the better seat. No Math.random: game k always uses seed k.
export const deckLabBatchSource=String.raw`
const Batch=(()=>{
 const E=Engine;
 // Wilson 95% interval: the range the true win rate most likely sits in, given n games.
 function range(wins,n){
  if(!n)return {low:0,high:0};
  const z=1.96,p=wins/n,d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));
  return {low:Math.max(0,(c-m)/d),high:Math.min(1,(c+m)/d)};
 }
 // One game. mine is seated at 'seat' (0 or 1). Returns {outcome:'win'|'loss'|'draw'|'error', turns}.
 function game(myCards,theirCards,{seat=0,seed=1,format='casual',turnLimit=30,stepLimit=20000,inspect=null}={}){
  const fresh=list=>list.map(c=>({...structuredClone(c)}));
  const decks=seat===0?[fresh(myCards),fresh(theirCards)]:[fresh(theirCards),fresh(myCards)];
  let s;
  try{s=E.create(decks,{mode:'bot',skill:'regular',format,random:Brain.rng(seed*7919+seat)});s.rulesOnly=true;}
  catch(e){return {outcome:'error',turns:0,error:String(e.message||e)};}
  try{for(let i=0;i<stepLimit&&!s.result&&s.turn<=turnLimit;i++)if(!Brain.advance(s))break;}
  catch(e){return {outcome:'error',turns:s.turn,error:String(e.message||e)};}
  if(!s.result||s.result.winner==null)return {outcome:'draw',turns:s.turn};
  const won=s.result.winner===seat;
  // inspect(state, seat): the gauntlet's look at the board after a lost game (why it was lost).
  let why;if(!won&&typeof inspect==='function'){try{why=inspect(s,seat);}catch(_){}}
  return {outcome:won?'win':'loss',turns:s.turn,...(why?{why}:{})};
 }
 // Runs games one at a time; onGame(summary) after each so the page can update and stay responsive.
 function summary(results){
  const n=results.length,count=k=>results.filter(r=>r.outcome===k).length;
  const wins=count('win'),losses=count('loss'),draws=count('draw'),errors=count('error'),played=wins+losses+draws;
  const won=results.filter(r=>r.outcome==='win');
  const first=results.filter(r=>r.seat===0&&r.outcome!=='error'),second=results.filter(r=>r.seat===1&&r.outcome!=='error');
  const rate=list=>list.length?list.filter(r=>r.outcome==='win').length/list.length:null;
  return {games:n,played,wins,losses,draws,errors,winRate:played?wins/played:0,...range(wins,played),
   avgWinTurn:won.length?won.reduce((t,r)=>t+r.turns,0)/won.length:null,onPlay:rate(first),onDraw:rate(second),
   firstError:results.find(r=>r.outcome==='error')?.error||null};
 }
 function plan(n){return Array.from({length:n},(_,k)=>({seat:k%2,seed:Math.floor(k/2)+1}));}
 return {range,game,summary,plan};
})();
`;

export const batchStyles=String.raw`
.dl-batch{margin-top:16px}.dl-batch .dl-batch-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.dl-batch-meter{position:relative;height:18px;border-radius:9px;background:var(--wo-surface,#101d26);border:1px solid var(--wo-border-strong,#627681);overflow:hidden;margin:12px 0 6px}
.dl-batch-meter span{position:absolute;top:0;bottom:0}.dl-batch-meter .rng{background:rgba(239,195,121,.35)}.dl-batch-meter .pt{width:3px;background:var(--wo-button,#efc379)}
.dl-batch-meter .half{left:50%;width:1px;background:var(--wo-text-sub,#9fb0b8)}
.dl-batch-big{font-size:28px;font-weight:800;margin:6px 0 0}.dl-batch-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0;padding:0;list-style:none}
.dl-batch-facts li{background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#33454f);border-radius:10px;padding:8px 10px}.dl-batch-facts b{display:block;font-size:18px}
`;

export const batchHtml=`<section id="dl-batch" class="dl-panel dl-batch" aria-labelledby="dl-batch-title"><h2 id="dl-batch-title">Test vs AI</h2><p class="dl-note">The bots play your deck against the opponent deck many times. Each deck plays half the games in each seat. You get a win rate and the range it most likely sits in.</p><div class="dl-batch-bar"><label style="margin:0">Games <select id="dl-batch-n"><option value="20">20 · quick</option><option value="50" selected>50</option><option value="100">100 · most exact</option></select></label><button id="dl-batch-run" class="primary">Run test games</button><button id="dl-batch-stop" hidden>Stop</button></div><div id="dl-batch-out" aria-live="polite"></div></section>`;

export const batchClient=deckLabBatchSource+String.raw`
(()=>{
 const out=$('dl-batch-out'),run=$('dl-batch-run'),stop=$('dl-batch-stop');if(!out||!run)return;
 let stopped=false;
 function show(sum,total,done){
  const left=Math.round(sum.low*100),right=Math.round(sum.high*100),mid=Math.round(sum.winRate*100);
  out.innerHTML='<p class="dl-batch-big">'+(sum.played?mid+'% wins':'Starting…')+'</p>'+
   (sum.played?'<p class="dl-note" style="margin:2px 0">Likely between '+left+'% and '+right+'% · '+sum.played+' game'+(sum.played===1?'':'s')+(done?'':' so far of '+total)+'</p><div class="dl-batch-meter" role="img" aria-label="Win rate '+mid+' percent, likely between '+left+' and '+right+' percent"><span class="half"></span><span class="rng" style="left:'+left+'%;width:'+Math.max(1,right-left)+'%"></span><span class="pt" style="left:calc('+mid+'% - 1px)"></span></div>':'')+
   '<ul class="dl-batch-facts"><li><b>'+sum.wins+'–'+sum.losses+(sum.draws?'–'+sum.draws:'')+'</b>wins–losses'+(sum.draws?'–no winner by turn 30':'')+'</li><li><b>'+(sum.avgWinTurn?'Turn '+sum.avgWinTurn.toFixed(1):'—')+'</b>average win</li></ul>'+
   (sum.errors?'<p class="dl-note">'+sum.errors+' game'+(sum.errors===1?'':'s')+' stopped on a rules error and '+(sum.errors===1?'isn’t':'aren’t')+' counted'+(sum.firstError?' ('+esc(sum.firstError.slice(0,140))+')':'')+'.</p>':'')+
   (done&&sum.played?'<p class="dl-note">'+(right<50?'The opponent deck is favoured in this matchup.':left>50?'Your deck is favoured in this matchup.':'Too close to call — run more games or try changes.')+' Bots play both decks the same way; real opponents will differ.</p>':'');
 }
 stop.onclick=()=>{stopped=true;};
 run.onclick=async()=>{
  if(decks.some((d,p)=>!d||d.input!==$('dl-list-'+p).value)){message('Load both decks first, then run test games.');out.textContent='Load both decks first.';return;}
  for(const p of [0,1]){const bad=[...new Set(decks[p].cards.filter(c=>Engine.support(c).kind==='manual').map(c=>c.name))];if(bad.length){out.textContent=(p?'The opponent deck':'Your deck')+' has cards the bots can’t play yet: '+bad.slice(0,6).join(', ')+(bad.length>6?' and '+(bad.length-6)+' more':'')+'.';return;}}
  {const f=selectedFormat();for(const p of [0,1]){const r=Engine.validateDeck(decks[p].cards,f);if(r.errors.length){out.textContent=(p?'Opponent deck: ':'Your deck: ')+r.errors.join(' ');return;}}}
  const n=Number($('dl-batch-n').value)||50,format=selectedFormat(),results=[];stopped=false;run.disabled=true;stop.hidden=false;
  const mine=decks[0].cards,theirs=decks[1].cards;show(Batch.summary(results),n,false);
  for(const g of Batch.plan(n)){
   if(stopped)break;
   await new Promise(r=>setTimeout(r,0));
   results.push({...Batch.game(mine,theirs,{seat:g.seat,seed:g.seed,format}),seat:g.seat});
   show(Batch.summary(results),n,false);
  }
  show(Batch.summary(results),n,true);run.disabled=false;stop.hidden=true;
 };
})();
`;
