// Deck Lab coach + judge (2026-12-18).
// Coach: every decision you make against the practice bot is recorded (the position before and after). After the
// game (or any time) "Coach replay" plays the game back on its own and, at each of your decisions, the brain tests
// the other moves you had in simulated games from that spot (the bot's hand is reshuffled, so it never peeks) and
// says whether yours was the best, a little worse, or a turning point.
// Judge: "Ask the judge" sends your question plus what you can see on the table (never the opponent's hand) to the
// MTG Judge service (ByteRider_97), which answers from the current rules and Oracle text.
export const coachStyles=`
.dl-coach-dialog{max-width:760px;width:calc(100vw - 32px)}
.dl-coach-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
.dl-coach-step{border:1px solid var(--dl-line,#3a3a4a);border-radius:12px;padding:12px;margin:10px 0}
.dl-coach-step h3{margin:0 0 6px;font-size:1rem}
.dl-coach-board{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:.88rem}
.dl-coach-board p{margin:2px 0}
.dl-coach-call{border-radius:10px;padding:10px 12px;margin-top:10px;font-weight:600}
.dl-coach-call.best{background:#173d2a;color:#c9f5dc}
.dl-coach-call.better{background:#3d3517;color:#f5e9c9}
.dl-coach-call.mistake{background:#4a1c1c;color:#ffd6d6}
.dl-coach-call.wait{background:#2a2a3a;color:#d8d8ea}
.dl-coach-call small{display:block;font-weight:400;margin-top:4px;opacity:.9}
.dl-coach-bar{display:flex;gap:3px;flex-wrap:wrap;margin:8px 0}
.dl-coach-bar button{min-width:14px;min-height:22px;padding:0;border-radius:4px;border:0;background:#555}
.dl-coach-bar button.best{background:#2e8b57}.dl-coach-bar button.better{background:#c9a227}.dl-coach-bar button.mistake{background:#d23b3b}
.dl-coach-bar button.now{outline:2px solid #fff}
.dl-judge-cards{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.dl-judge-cards label{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dl-line,#3a3a4a);border-radius:999px;padding:6px 12px;font-size:.85rem;min-height:36px}
.dl-judge-cards input{width:18px;height:18px;min-height:0;min-width:0;margin:0;padding:0;flex:none}
.dl-judge-dialog textarea{width:100%;min-height:90px;box-sizing:border-box}
.dl-judge-answer{white-space:pre-wrap;margin-top:10px}
@media (max-width:640px){.dl-coach-board{grid-template-columns:1fr}.dl-coach-bar button{min-width:18px;min-height:28px}}
`;
export const coachButtonsHtml=`<button id="dl-coach-open">Coach replay</button><button id="dl-judge-open">Ask the judge</button>`;
export const coachDialogsHtml=`<dialog id="dl-coach" class="dl-dialog dl-coach-dialog" aria-label="Coach replay"><div class="dl-coach-head"><h2 style="margin:0">Coach replay</h2><span class="dl-actions"><button id="dl-coach-play">Pause</button><button id="dl-coach-close">Close</button></span></div><p id="dl-coach-status" class="dl-note"></p><div id="dl-coach-bar" class="dl-coach-bar" aria-label="Your decisions"></div><div id="dl-coach-body"></div></dialog>
<dialog id="dl-judge" class="dl-dialog dl-judge-dialog" aria-label="Ask the judge"><h2 style="margin-top:0">Ask the judge · ByteRider_97</h2><p class="dl-note">ByteRider_97 sees what you see on this table (both battlefields, the stack, your hand and the last few plays, never your opponent’s hand) and answers from the current Comprehensive Rules. Pick up to four cards so it can read their exact Oracle text. Needs a free My Pocket sign-in.</p><label for="dl-judge-q">Your question</label><textarea id="dl-judge-q" maxlength="3000" placeholder="Example: Can I block their flyer with my Giant Spider, and does deathtouch still kill it?"></textarea><div id="dl-judge-cards" class="dl-judge-cards"></div><div class="dl-actions"><button id="dl-judge-ask" class="dl-primary">Ask</button><button id="dl-judge-close">Close</button></div><div id="dl-judge-answer" class="dl-judge-answer" aria-live="polite"></div></dialog>`;

export const coachClient=String.raw`
// ---- Bot level ------------------------------------------------------------------------------------------
let coachMoments=[],coachThinking=false;
function botLevel(){return state?.level||'regular';}
function coachReset(){coachMoments=[];coachNotes=[];coachReviewRun++;}
// Elite thinks for about a second per big decision; yield to the page first so "thinking…" shows.
function driveBots(){
 let steps=0;
 while(state.mode==='bot'&&!state.result&&steps++<(state.controlling?240:60)){
  if(botLevel()==='elite'&&Brain.eliteMoment(state)){
   if(!coachThinking){coachThinking=true;setTimeout(eliteThink,30);}
   return;
  }
  if(!Brain.botStep(state,botLevel()))return;
 }
 if(steps>=60)throw Error('Opponent stopped at the action safety limit. Undo to review.');
}
function eliteThink(){
 if(!state){coachThinking=false;return;}
 try{Brain.botStep(state,'elite');state.decisions++;}catch(e){try{Engine.bot(state);}catch{}}
 coachThinking=false;
 try{driveBots();}catch(e){$('dl-feedback').textContent=e.message;}
 render();if(coachThinking)$('dl-feedback').textContent='Elite opponent is thinking…';
}

// ---- Recording your decisions ----------------------------------------------------------------------------
function coachBefore(){
 if(!state||state.mode!=='bot'||state.result||state.phase==='opening'||state.pending)return null;
 return Engine.clone(state);
}
function coachRecord(before){
 if(!before)return;
 const fresh=state.log.slice(before.log.length).filter(t=>!/^Turn \d+:|priority|untaps/i.test(t));
 // Only real choices: your main phase with an empty stack, attacks, blocks, or anything that used a card.
 const usedCard=state.players[0].hand.length<before.players[0].hand.length||state.stack.length>before.stack.length;
 if(!decisionMoment({before})&&!usedCard)return;
 coachMoments.push({before,after:Engine.clone(state),label:fresh.slice(0,3).join(' ')||'You pass.',decisions:before.decisions});
 if(coachMoments.length>160)coachMoments.shift();
}
function coachUndo(){coachMoments=coachMoments.filter(m=>m.decisions<state.decisions);}

// ---- Review: runs in small slices so the page stays responsive -----------------------------------------
let coachNotes=[],coachReviewRun=0,coachIndex=0,coachTimer=null,coachPlaying=true;
function decisionMoment(m){const b=m.before;return b.phase==='attack'&&b.active===0||b.phase==='block'&&b.active===1||(b.phase==='main1'||b.phase==='main2')&&b.active===0&&!b.stack.length;}
async function coachReview(){
 const run=++coachReviewRun;coachNotes=coachMoments.map(()=>null);
 for(let i=0;i<coachMoments.length;i++){
  if(run!==coachReviewRun)return;
  await new Promise(r=>setTimeout(r,0));
  const m=coachMoments[i];
  try{coachNotes[i]=decisionMoment(m)?Brain.review([m],{samples:6,horizon:6,seed:i+1})[0]:{verdict:'forced'};}catch{coachNotes[i]={verdict:'forced'};}
  if(run===coachReviewRun){coachStatus();coachBar();if(i===coachIndex)coachShow();}
 }
}
function coachStatus(){
 const done=coachNotes.filter(Boolean),best=done.filter(n=>n.verdict==='best').length,better=done.filter(n=>n.verdict==='better').length,bad=done.filter(n=>n.verdict==='mistake').length;
 $('dl-coach-status').textContent=(done.length<coachNotes.length?'Reviewing '+done.length+' of '+coachNotes.length+' decisions… ':'Review done. ')+best+' best move'+(best===1?'':'s')+' · '+better+' slightly better option'+(better===1?'':'s')+' · '+bad+' turning point'+(bad===1?'':'s')+'.';
}
function coachBar(){
 $('dl-coach-bar').innerHTML=coachMoments.map((m,i)=>{const n=coachNotes[i];return '<button type="button" data-coach-step="'+i+'" class="'+(n&&n.verdict!=='forced'?n.verdict:'')+(i===coachIndex?' now':'')+'" aria-label="Decision '+(i+1)+(n?' · '+n.verdict:'')+'"></button>';}).join('');
}
function coachSide(x,label){
 return '<div><p><strong>'+esc(label)+'</strong> · '+x.life+' life · '+x.hand.length+' in hand</p><p class="dl-note">'+(esc(x.field.filter(c=>!Engine.isLand(c)).map(c=>c.name+(Engine.isCreature(c)?' '+Engine.pw(c)+'/'+Engine.tg(c):'')).join(', '))||'No creatures or other permanents')+' · '+x.field.filter(c=>Engine.isLand(c)).length+' lands</p></div>';
}
function coachShow(){
 const m=coachMoments[coachIndex];if(!m){$('dl-coach-body').innerHTML='<p>No decisions recorded yet. Play a match against the practice opponent first.</p>';return;}
 const b=m.before,n=coachNotes[coachIndex],phase={main1:'first main phase',main2:'second main phase',attack:'declare attackers',block:'declare blockers'}[b.phase]||b.phase;
 let call='<div class="dl-coach-call wait">The coach is still thinking about this one…</div>';
 if(n&&n.verdict==='forced')call='';
 else if(n&&n.verdict==='best')call='<div class="dl-coach-call best">Best move. In simulated games from here this did as well as anything you had ('+n.chosenPct+'% win chance).</div>';
 else if(n&&n.verdict==='better')call='<div class="dl-coach-call better">A little better: '+esc(n.best)+'<small>About '+n.bestPct+'% to win instead of '+n.chosenPct+'% in simulated games from here.</small></div>';
 else if(n&&n.verdict==='mistake')call='<div class="dl-coach-call mistake">Turning point. Better: '+esc(n.best)+'<small>About '+n.bestPct+'% to win instead of '+n.chosenPct+'%. Other options: '+esc((n.alternatives||[]).map(a=>a.label+' '+a.pct+'%').join(' · '))+'</small></div>';
 $('dl-coach-body').innerHTML='<div class="dl-coach-step"><h3>Decision '+(coachIndex+1)+' of '+coachMoments.length+' · Turn '+b.turn+' · '+esc(phase)+'</h3><div class="dl-coach-board">'+coachSide(b.players[0],'You')+coachSide(b.players[1],'Opponent')+'</div><p><strong>You:</strong> '+esc(m.label)+'</p>'+call+'</div>';
 coachBar();
}
function coachNext(){
 clearTimeout(coachTimer);if(!coachPlaying||!$('dl-coach').open)return;
 const n=coachNotes[coachIndex],wait=!n?900:n.verdict==='mistake'?7000:n.verdict==='better'?5000:n.verdict==='best'?2600:1400;
 coachTimer=setTimeout(()=>{if(!coachNotes[coachIndex]){coachNext();return;}if(coachIndex<coachMoments.length-1){coachIndex++;coachShow();coachNext();}else{coachPlaying=false;$('dl-coach-play').textContent='Replay';}},wait);
}
$('dl-coach-open').onclick=()=>{
 if(!state||state.mode!=='bot'){message('The coach reviews games against the practice opponent. Start one with “Automated practice opponent”.');return;}
 coachIndex=0;coachPlaying=true;$('dl-coach-play').textContent='Pause';$('dl-coach').showModal();coachShow();coachStatus();coachBar();coachReview();coachNext();
};
$('dl-coach-play').onclick=()=>{coachPlaying=!coachPlaying;if(coachPlaying&&coachIndex>=coachMoments.length-1){coachIndex=0;coachShow();}$('dl-coach-play').textContent=coachPlaying?'Pause':'Play';coachNext();};
$('dl-coach-close').onclick=()=>{clearTimeout(coachTimer);coachReviewRun++;$('dl-coach').close();};
$('dl-coach-bar').addEventListener('click',e=>{const b=e.target.closest('[data-coach-step]');if(!b)return;coachIndex=Number(b.dataset.coachStep);coachShow();coachNext();});

// ---- Ask the judge --------------------------------------------------------------------------------------
const JUDGE_SESSION='mp-foc-session-v1';
async function judgeToken(){let s=null;try{s=JSON.parse(localStorage.getItem(JUDGE_SESSION)||'null');}catch(_){}if(!s||!s.access_token)return '';if(Number(s.expires_at||0)*1000>Date.now()+60000)return s.access_token;if(!s.refresh_token)return '';
 try{const r=await fetch('https://vroknjrxubsqyexngwus.supabase.co/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:'sb_publishable_wbpX2nL8l-4NbXtZNG_bjA_nabSYaJ5','Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});const n=await r.json().catch(()=>({}));if(!r.ok||!n.access_token)return '';if(!n.expires_at)n.expires_at=Math.floor(Date.now()/1000)+Number(n.expires_in||3600);try{localStorage.setItem(JUDGE_SESSION,JSON.stringify(n));}catch(_){}return n.access_token;}catch(_){return '';}}
// What the asker can see: never the opponent's hand or either library.
function judgeSnapshot(){
 const s=state;if(!s)return null;
 const side=(x,mine)=>({life:x.life,battlefield:x.field.map(c=>c.name+(c.tapped?' (tapped)':'')+(Engine.isCreature(c)?' '+Engine.pw(c)+'/'+Engine.tg(c)+((c.damage||0)?' with '+c.damage+' damage':''):'')),graveyard:x.graveyard.slice(-20).map(c=>c.name),handCount:x.hand.length,libraryCount:x.library.length,...(mine?{hand:x.hand.map(c=>c.name)}:{})});
 return {turn:s.turn,phase:String(s.phase||''),whoseTurn:s.active===0?'yours':'opponent',you:side(s.players[0],true),opponent:side(s.players[1],false),stack:s.stack.map(t=>t.card.name),recentLog:s.log.slice(-12)};
}
function judgeCardNames(){
 const s=state;if(!s)return [];
 const names=[...s.stack.map(t=>t.card),...s.players.flatMap(x=>x.field),...s.players[0].hand].map(c=>c.name).filter(n=>!/ token$/i.test(n));
 return [...new Set(names)].slice(0,40);
}
function judgeRenderCards(){
 const q=$('dl-judge-q').value.toLowerCase(),names=judgeCardNames(),stack=new Set((state?.stack||[]).map(t=>t.card.name));
 const pre=names.filter(n=>q.includes(n.toLowerCase().split(' // ')[0])||stack.has(n)).slice(0,4);
 $('dl-judge-cards').innerHTML=names.map(n=>'<label><input type="checkbox" value="'+esc(n)+'"'+(pre.includes(n)?' checked':'')+'> '+esc(n)+'</label>').join('')||'<p class="dl-note">No cards on the table yet.</p>';
}
$('dl-judge-open').onclick=()=>{$('dl-judge-answer').textContent='';judgeRenderCards();$('dl-judge').showModal();$('dl-judge-q').focus();};
$('dl-judge-close').onclick=()=>$('dl-judge').close();
let judgeScenario=null;
$('dl-judge-answer').addEventListener('click',e=>{if(e.target.id==='dl-judge-show'&&judgeScenario){$('dl-judge').close();rpStart(judgeScenario);}});
$('dl-judge-q').addEventListener('input',()=>{clearTimeout(judgeTyping);judgeTyping=setTimeout(judgeRenderCards,400);});let judgeTyping=null;
$('dl-judge-cards').addEventListener('change',e=>{const on=[...$('dl-judge-cards').querySelectorAll('input:checked')];if(on.length>4){e.target.checked=false;$('dl-judge-answer').textContent='Pick up to four cards.';}});
$('dl-judge-ask').onclick=async()=>{
 const out=$('dl-judge-answer'),question=$('dl-judge-q').value.trim(),cards=[...$('dl-judge-cards').querySelectorAll('input:checked')].map(i=>i.value).slice(0,4);
 if(question.length<15){out.textContent='Write your question in a sentence or two (at least 15 characters).';return;}
 const token=await judgeToken();
 if(!token){out.innerHTML='Sign in to My Pocket first: <a href="/login">sign in</a>, then come back. Your match stays here.';return;}
 $('dl-judge-ask').disabled=true;out.textContent='ByteRider_97 is checking the rules…';
 try{
  const r=await fetch('/mtg-judge/ask',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({question,cards,format:String(state?.format||'casual'),game:judgeSnapshot()}),signal:AbortSignal.timeout(45000)});
  const a=await r.json().catch(()=>({}));
  if(!r.ok||a.error){out.textContent=a.error||'The judge could not answer right now.';return;}
  out.innerHTML='<p>'+esc(a.answer||'')+'</p>'+(a.steps?.length?'<ol>'+a.steps.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>':'')+(a.needed?.length?'<p class="dl-note">To be sure, ByteRider_97 needs: '+esc(a.needed.join('; '))+'</p>':'')+(a.sources?.length?'<p class="dl-note">Rules: '+esc(a.sources.map(s=>s.id).join(', '))+(a.rulesDate?' · Comprehensive Rules of '+esc(a.rulesDate):'')+'</p>':'')+'<p class="dl-note">An educational explanation, not an official judge ruling.</p>';
  // Rules replay (2026-12-23): when the answer can be shown on a table, offer to play it out step by step.
  judgeScenario=a.scenario&&typeof a.scenario==='object'?{...a.scenario,question}:null;
  if(judgeScenario)out.insertAdjacentHTML('beforeend','<p><button type="button" id="dl-judge-show">Show me on the table</button></p>');
 }catch{out.textContent='The judge could not answer right now. Try again in a minute.';}
 finally{$('dl-judge-ask').disabled=false;}
};
`;
