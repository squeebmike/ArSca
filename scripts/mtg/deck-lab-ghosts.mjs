// GHOST DECKS + LADDER (2026-12-27: "Even byild decks people can upload to play against. Think ghost playing ie ghost
// races on racing games.. or a pokemon league team you can play against in game ... run tournaments or see who can
// build the best deck win percent"). Players share a deck under a league name; anyone can:
//  - play it live (the bot pilots it as deck 2),
//  - meet it in the gauntlet (the ghosts join the house decks there),
//  - run the LADDER: a seeded round robin of every ghost and house deck in the format. Same decks, same seeds, same
//    table for everyone, so "who built the best deck" is settled by win percent, not by luck of the draw. The top deck
//    is the champ; one tap plays it live. No prizes, no randomness.

// Round robin standings. results: [{a, b, winsA, winsB, draws}] over decks [{id, name}]. Ties broken by head-to-head
// wins, then name, so the order never changes for the same games.
export function ladderTable(decks, results) {
  const row = Object.fromEntries(decks.map(d => [d.id, { id: d.id, name: d.name, kind: d.kind || 'house', owner: d.owner || '', wins: 0, losses: 0, draws: 0, played: 0, beat: {} }]));
  for (const r of results) {
    const A = row[r.a], B = row[r.b];
    if (!A || !B) continue;
    A.wins += r.winsA; A.losses += r.winsB; B.wins += r.winsB; B.losses += r.winsA; A.draws += r.draws; B.draws += r.draws;
    A.played += r.winsA + r.winsB + r.draws; B.played += r.winsA + r.winsB + r.draws;
    A.beat[r.b] = r.winsA - r.winsB; B.beat[r.a] = r.winsB - r.winsA;
  }
  const list = Object.values(row).map(x => ({ ...x, rate: x.played ? (x.wins + x.draws / 2) / x.played : 0 }));
  list.sort((x, y) => y.rate - x.rate || (y.beat[x.id] || 0) - (x.beat[y.id] || 0) || x.name.localeCompare(y.name));
  return list.map((x, i) => ({ ...x, rank: i + 1 }));
}
// Every pairing once, in a fixed order.
export function ladderPairs(n) {
  const out = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) out.push([i, j]);
  return out;
}

export const ghostStyles = String.raw`
.dl-ghosts{margin-top:16px}.dl-ghost-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin:10px 0}
.dl-gdeck{position:relative;padding:12px;border-radius:14px;background:linear-gradient(160deg,#16222d,#101a22);border:1px solid #33454f;overflow:hidden}
.dl-gdeck::before{content:'';position:absolute;inset:-40% -20% auto auto;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle,rgba(159,199,234,.18),transparent 70%);pointer-events:none;animation:dl-ghost-float 6s ease-in-out infinite}
@keyframes dl-ghost-float{0%,100%{transform:translateY(0)}50%{transform:translateY(14px)}}
.dl-gdeck>*{position:relative}.dl-gdeck h3{margin:0;font-size:16px}.dl-gdeck p{margin:2px 0 8px;font-size:12px;color:#9fb0b8}
.dl-gdeck .dl-actions{margin:0}.dl-gdeck button{min-height:38px;font-size:13px;padding:4px 10px}
.dl-gdeck.champ{border-color:#efc379;box-shadow:0 0 0 2px rgba(239,195,121,.25)}.dl-gdeck.champ h3::before{content:'👑 ';}
.dl-ghost-share{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-top:8px}
.dl-ladder{width:100%;border-collapse:collapse;font-size:14px;margin-top:10px}
.dl-ladder th,.dl-ladder td{padding:7px 6px;border-bottom:1px solid #23343e;text-align:left}.dl-ladder td.n{text-align:right;font-variant-numeric:tabular-nums}
.dl-ladder tr.top td{color:#f3d79f;font-weight:700}.dl-ladder tr.mine td{background:rgba(111,195,186,.08)}
@media(max-width:640px){.dl-ghost-share{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.dl-gdeck::before{animation:none}}
`;

export const ghostHtml = `<section id="dl-ghosts" class="dl-panel dl-ghosts" aria-labelledby="dl-ghosts-title"><h2 id="dl-ghosts-title">Ghost decks &amp; the ladder</h2><p class="dl-note">Decks other players shared, like a league team you can challenge. Play one live, meet them in the gauntlet, or run the ladder: every deck plays every other with the same seeds, so the best deck wins on win percent.</p>
<div id="dl-ghost-list" class="dl-ghost-list" aria-live="polite"><p class="dl-note">Loading ghost decks…</p></div>
<div class="dl-actions"><button id="dl-ladder-run" class="primary">Run the ladder</button><label style="margin:0">Games per pairing <select id="dl-ladder-n"><option value="2" selected>2 · quick</option><option value="6">6</option><option value="10">10</option></select></label><label style="margin:0"><input type="checkbox" id="dl-ladder-me" checked> Include deck 1</label><button id="dl-ladder-stop" hidden>Stop</button></div><div id="dl-ladder-out" aria-live="polite"></div>
<details class="dl-ghost-share-box"><summary>Share deck 1 as a ghost</summary><p class="dl-note">Others can play your deck and see it on the ladder under your league name. Log in first; you can share up to 5 and take them down any time.</p><div class="dl-ghost-share"><div><label for="dl-ghost-owner">League name</label><input id="dl-ghost-owner" maxlength="24" placeholder="e.g. Gym Leader Mike"></div><div><label for="dl-ghost-name">Deck name</label><input id="dl-ghost-name" maxlength="60"></div><button id="dl-ghost-share">Share</button></div><div id="dl-ghost-mine"></div></details></section>`;

// Runs in the page script (decks, load, Batch, gauntletCards, houseDecks, selectedFormat, Engine, message, esc).
export const ghostClient = [ladderTable, ladderPairs].map(f => f.toString()).join('\n') + String.raw`
(()=>{
 const list=$('dl-ghost-list');if(!list)return;
 const SESSION='mp-foc-session-v1',SB='https://vroknjrxubsqyexngwus.supabase.co',SBK='sb_publishable_wbpX2nL8l-4NbXtZNG_bjA_nabSYaJ5';
 let ghosts=[],champ=null,family='';
 const famOf=()=>Engine.isCommanderFormat(selectedFormat())?'commander':'standard';
 async function token(){let s=null;try{s=JSON.parse(localStorage.getItem(SESSION)||'null');}catch(_){}if(!s?.access_token)return'';if(Number(s.expires_at||0)*1000>Date.now()+60000)return s.access_token;if(!s.refresh_token)return'';
  try{const r=await fetch(SB+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:SBK,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token})});const d=await r.json();if(!r.ok||!d.access_token)return'';localStorage.setItem(SESSION,JSON.stringify({...s,...d,expires_at:Math.floor(Date.now()/1000)+(d.expires_in||3600)}));return d.access_token;}catch(_){return'';}}
 function render(){
  const fam=famOf();
  list.innerHTML=ghosts.length?ghosts.map((g,i)=>'<div class="dl-gdeck'+(champ===g.id?' champ':'')+'"><h3>'+esc(g.name)+'</h3><p>'+esc(g.owner)+' · '+esc(g.format)+' · '+g.card_count+' cards</p><div class="dl-actions"><button data-ghost-play="'+i+'">Play live</button></div></div>').join(''):'<p class="dl-note">No '+(fam==='commander'?'Commander':'60-card')+' ghost decks yet. Share yours below and be the first on the ladder.</p>';
 }
 async function refresh(){
  const fam=famOf();if(fam===family&&ghosts.length)return render();family=fam;
  try{const r=await fetch('/deck-lab/api/ghosts?family='+fam);const d=await r.json();ghosts=(d.ok?d.ghosts:[]).map(g=>({...g,family:g.family||fam}));}catch(_){ghosts=[];}
  window.DeckLabGhosts=ghosts;render();
 }
 async function playLive(g){
  $('dl-list-1').value=g.list;if($('dl-name-1'))$('dl-name-1').value=g.name+' · '+g.owner;if($('dl-commander-1'))$('dl-commander-1').value='';
  if($('dl-mode'))$('dl-mode').value='bot';
  const adv=$('dl-advanced');if(adv)adv.open=true;
  await load(1);
  if(decks[1]){message('Ghost deck '+g.name+' is your opponent. Load your deck 1, then press Start.');($('dl-start')||list).scrollIntoView({behavior:'smooth',block:'center'});}
 }
 list.addEventListener('click',e=>{const b=e.target.closest('[data-ghost-play]');if(b)playLive(ghosts[Number(b.dataset.ghostPlay)]);});
 // Share.
 try{$('dl-ghost-owner').value=localStorage.getItem('mp-deck-lab-league')||'';}catch(_){}
 $('dl-ghost-share').onclick=async()=>{
  const out=$('dl-ghost-mine'),owner=$('dl-ghost-owner').value.trim(),name=($('dl-ghost-name').value||$('dl-name-0')?.value||'').trim();
  if(!decks[0]){out.textContent='Load deck 1 first.';return;}
  const t=await token();if(!t){out.innerHTML='<a href="/login?next=/deck-lab">Log in</a> to share a ghost deck.';return;}
  try{localStorage.setItem('mp-deck-lab-league',owner);}catch(_){}
  out.textContent='Sharing…';
  try{const r=await fetch('/deck-lab/api/ghosts',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({owner,name,format:selectedFormat(),list:$('dl-list-0').value})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Could not share.');
   out.textContent='Shared “'+d.ghost.name+'” as '+d.ghost.owner+'. It shows for everyone within a minute.';family='';ghosts=[];setTimeout(refresh,61000);mine();}
  catch(e){out.textContent=e.message;}
 };
 async function mine(){const out=$('dl-ghost-mine'),t=await token();if(!t)return;try{const r=await fetch('/deck-lab/api/ghosts?mine=1',{headers:{Authorization:'Bearer '+t}});const d=await r.json();if(!d.ok||!d.ghosts.length)return;
  out.insertAdjacentHTML('beforeend','<ul style="padding-left:18px">'+d.ghosts.map(g=>'<li>'+esc(g.name)+' <span class="dl-note">'+esc(g.format)+'</span> <button data-ghost-del="'+esc(g.id)+'">Take down</button></li>').join('')+'</ul>');}catch(_){}}
 $('dl-ghost-mine').addEventListener('click',async e=>{const b=e.target.closest('[data-ghost-del]');if(!b||!confirm('Take this ghost deck down?'))return;const t=await token();const r=await fetch('/deck-lab/api/ghosts?id='+encodeURIComponent(b.dataset.ghostDel),{method:'DELETE',headers:{Authorization:'Bearer '+t}});b.closest('li').textContent=r.ok?'Taken down.':'Could not take it down.';});
 document.querySelector('.dl-ghost-share-box')?.addEventListener('toggle',e=>{if(e.target.open&&!$('dl-ghost-mine').children.length)mine();});
 // LADDER: seeded round robin of house decks + ghosts (+ deck 1).
 let stopped=false;
 $('dl-ladder-stop').onclick=()=>{stopped=true;};
 $('dl-ladder-run').onclick=async()=>{
  const out=$('dl-ladder-out'),run=$('dl-ladder-run'),stop=$('dl-ladder-stop'),format=selectedFormat(),fam=famOf(),n=Number($('dl-ladder-n').value)||2;
  await refresh();
  const entries=houseDecks.filter(d=>d.format===fam).map(d=>({id:'house:'+d.id,name:d.name,list:d.list,kind:'house'})).concat(ghosts.map(g=>({id:'ghost:'+g.id,name:g.name,owner:g.owner,list:g.list,kind:'ghost'})));
  if($('dl-ladder-me').checked&&decks[0])entries.push({id:'me',name:($('dl-name-0')?.value||'Your deck')+' (you)',cards:decks[0].cards.filter(c=>c.deckSection!=='sideboard'),kind:'me'});
  stopped=false;run.disabled=true;stop.hidden=false;out.innerHTML='<p class="dl-note">Loading decks…</p>';
  const ready=[];for(const e of entries){try{const cards=e.cards||await gauntletCards(e.list);if(cards.some(c=>Engine.support(c).kind==='manual'))continue;ready.push({...e,cards});}catch(_){}}
  const pairs=ladderPairs(ready.length),results=[];
  const show=done=>{const t=ladderTable(ready,results);if(done)champ=t[0]?.kind==='ghost'?t[0].id.replace('ghost:',''):null;
   out.innerHTML='<p class="dl-note">'+results.length+' of '+pairs.length+' pairings'+(done?' · final':'…')+'</p><table class="dl-ladder"><thead><tr><th>#</th><th>Deck</th><th class="n">W–L</th><th class="n">Win %</th></tr></thead><tbody>'+
    t.map(x=>'<tr class="'+(x.rank===1?'top ':'')+(x.kind==='me'?'mine':'')+'"><td>'+(x.rank===1&&done?'👑':x.rank)+'</td><td>'+esc(x.name)+(x.owner?' <span class="dl-note">'+esc(x.owner)+'</span>':'')+(x.kind==='ghost'?' <span class="dl-gaunt-tag">ghost</span>':'')+'</td><td class="n">'+x.wins+'–'+x.losses+(x.draws?'–'+x.draws:'')+'</td><td class="n">'+(x.played?Math.round(100*x.rate)+'%':'—')+'</td></tr>').join('')+'</tbody></table>'+
    (done&&t[0]?'<div class="dl-actions"><button id="dl-ladder-champ" class="primary">Challenge the champ: '+esc(t[0].name)+'</button></div><p class="dl-note">Fixed seeds: anyone who runs this ladder with the same decks gets this table.</p>':'');
   if(done&&t[0]){const top=ready.find(r=>r.id===t[0].id);$('dl-ladder-champ').onclick=()=>{if(top.kind==='me'){message('You are the champ! Try a harder deck.');return;}playLive({name:top.name,owner:top.owner||'House',list:top.list});};}
   render();};
  try{for(const [i,j] of pairs){if(stopped)break;const r={a:ready[i].id,b:ready[j].id,winsA:0,winsB:0,draws:0};
    for(const g of Batch.plan(n)){await new Promise(x=>setTimeout(x,0));const res=Batch.game(ready[i].cards,ready[j].cards,{seat:g.seat,seed:g.seed,format});if(res.outcome==='win')r.winsA++;else if(res.outcome==='loss')r.winsB++;else if(res.outcome==='draw')r.draws++;}
    results.push(r);show(false);}}
  finally{show(true);run.disabled=false;stop.hidden=true;}
 };
 $('dl-format')?.addEventListener('change',()=>{champ=null;refresh();});
 refresh();
})();
`;
