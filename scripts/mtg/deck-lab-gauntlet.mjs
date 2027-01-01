// GAUNTLET (2026-12-27: "Test it ... then you test it against other decks. Other random decks."): one tap plays your
// deck against every house deck of the format (and the uploaded ghost decks, when there are some), a few seeded games
// each, both seats. It shows the win rate against each, the worst matchup, and why the games were lost -- each reason
// with the builder job that fixes it. Same seeds, same results: no randomness.

// Why a lost game was lost, from the board at the end. s: final game state, seat: our seat.
export function lossReason(s, seat) {
  const me = s.players?.[seat], them = s.players?.[1 - seat];
  if (!me || !them) return 'race';
  const type = c => String(c?.type_line || c?.card_faces?.[0]?.type_line || '');
  const isLand = c => /\bLand\b/.test(type(c).split(' // ')[0]);
  const isCreature = c => /\bCreature\b/.test(type(c));
  const kw = (c, k) => (c?.keywords || []).some(x => String(x).toLowerCase() === k) || new RegExp('\\b' + k + '\\b', 'i').test(c?.oracle_text || '');
  const field = p => p.field || p.battlefield || [];
  const turn = Number(s.turn) || 0;
  const myLands = field(me).filter(isLand).length;
  const myCreatures = field(me).filter(isCreature), theirCreatures = field(them).filter(isCreature);
  if (/empty library/i.test(s.result?.reason || '')) return 'decked';
  if (turn <= 6) return 'fast';
  const fliers = theirCreatures.filter(c => kw(c, 'flying')).length;
  if (fliers >= 2 && !myCreatures.some(c => kw(c, 'flying') || kw(c, 'reach'))) return 'flyers';
  if (myLands < Math.min(5, Math.ceil(turn / 2))) return 'screw';
  if (myLands >= turn - 1 && (me.hand || []).length === 0 && myCreatures.length <= 1) return 'flood';
  if (theirCreatures.length >= myCreatures.length + 3) return 'wide';
  if (turn >= 12) return 'grind';
  return 'race';
}
// What each reason means, and the builder job that answers it.
export const LOSS_REASONS = Object.freeze({
  fast: { text: 'Beaten by a fast start', fix: 'Cheaper blockers and early removal', job: 'removal' },
  flyers: { text: 'Lost to flyers', fix: 'Removal, or creatures with flying or reach', job: 'removal' },
  screw: { text: 'Stuck on lands', fix: 'More lands or cheaper cards', job: 'land' },
  flood: { text: 'Drew too many lands', fix: 'Card draw or a few less lands', job: 'draw' },
  wide: { text: 'Outnumbered on the board', fix: 'A board wipe or more creatures', job: 'wipe' },
  grind: { text: 'Out of gas in a long game', fix: 'More card draw and finishers', job: 'draw' },
  decked: { text: 'Ran out of cards', fix: 'Fewer draw spells, or win sooner', job: 'threat' },
  race: { text: 'Lost the damage race', fix: 'Bigger threats or more removal', job: 'threat' },
});
// Totals per opponent and overall; reasons counted over lost games.
export function gauntletSummary(rows) {
  const per = rows.map(r => {
    const played = r.results.filter(x => x.outcome !== 'error');
    const wins = played.filter(x => x.outcome === 'win').length, losses = played.filter(x => x.outcome === 'loss').length;
    const why = {};
    for (const x of played) if (x.outcome === 'loss' && x.why) why[x.why] = (why[x.why] || 0) + 1;
    const top = Object.entries(why).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
    return { id: r.id, name: r.name, kind: r.kind || 'house', played: played.length, wins, losses, draws: played.length - wins - losses, errors: r.results.length - played.length, rate: played.length ? wins / played.length : null, why, top };
  });
  const played = per.reduce((t, p) => t + p.played, 0), wins = per.reduce((t, p) => t + p.wins, 0);
  const why = {};
  for (const p of per) for (const [k, n] of Object.entries(p.why)) why[k] = (why[k] || 0) + n;
  const reasons = Object.entries(why).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([id, n]) => ({ id, n, ...LOSS_REASONS[id] }));
  const ranked = per.filter(p => p.rate != null).sort((a, b) => a.rate - b.rate || a.name.localeCompare(b.name));
  return { per, played, wins, rate: played ? wins / played : 0, worst: ranked[0] || null, best: ranked[ranked.length - 1] || null, reasons };
}

export const gauntletStyles = String.raw`
.dl-gaunt{margin-top:16px}.dl-gaunt-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.dl-gaunt-table{width:100%;border-collapse:collapse;margin-top:12px;font-size:14px}
.dl-gaunt-table th,.dl-gaunt-table td{padding:8px 6px;border-bottom:1px solid #23343e;text-align:left;vertical-align:middle}
.dl-gaunt-table td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.dl-gaunt-meter{height:8px;border-radius:4px;background:#253742;overflow:hidden;min-width:60px}
.dl-gaunt-meter i{display:block;height:100%;border-radius:4px;background:var(--wo-accent,#6fc3ba);transition:width .5s ease}
.dl-gaunt-meter i.bad{background:#f17f8f}.dl-gaunt-meter i.mid{background:var(--wo-button,#efc379)}
.dl-gaunt-row.running td{opacity:.7}.dl-gaunt-row.running td:first-child::after{content:' · playing…';color:var(--wo-button,#efc379);font-size:12px}
.dl-gaunt-why{display:grid;gap:8px;margin-top:12px}
.dl-gaunt-why div{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 10px;border-radius:10px;background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#2c3f4a);font-size:14px}
.dl-gaunt-why small{display:block;color:var(--wo-text-sub,#9fb0b8)}
.dl-gaunt-head{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;margin-top:12px}
.dl-gaunt-head div{background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#33454f);border-radius:10px;padding:8px 10px}.dl-gaunt-head b{display:block;font-size:20px}
.dl-gaunt-tag{font-size:11px;padding:1px 6px;border-radius:999px;border:1px solid #6b4f7a;margin-left:6px;color:#d9c2e6}
`;

export const gauntletHtml = `<section id="dl-gauntlet" class="dl-panel dl-gaunt" aria-labelledby="dl-gaunt-title"><h2 id="dl-gaunt-title">Gauntlet</h2><p class="dl-note">Your deck (deck 1) plays every house deck in this format${'' /* ghosts join here */}, both seats. See your worst matchup and why you lose — then fix it in the builder.</p><div class="dl-gaunt-bar"><label style="margin:0">Games per opponent <select id="dl-gaunt-n"><option value="4" selected>4 · quick</option><option value="10">10</option><option value="20">20 · most exact</option></select></label><label style="margin:0"><input type="checkbox" id="dl-gaunt-ghosts" checked> Include ghost decks</label><button id="dl-gaunt-run" class="primary">Run the gauntlet</button><button id="dl-gaunt-stop" hidden>Stop</button></div><div id="dl-gaunt-out" aria-live="polite"></div></section>`;

// Runs in the page script: uses Engine, Batch, Brain, decks, cache, selectedFormat, houseDecks, message, esc.
export const gauntletClient = [lossReason, gauntletSummary].map(f => f.toString()).join('\n') + `
const LOSS_REASONS=${JSON.stringify(LOSS_REASONS)};
` + String.raw`
// A decklist's cards, through the same Scryfall card cache the loader uses.
async function gauntletCards(list){
 const parsed=Engine.parse(list);if(parsed.errors.length)throw Error(parsed.errors[0]);
 const key=c=>(c.set&&c.collector?c.set+'/'+c.collector:c.name.toLowerCase()),unique=[...new Map(parsed.entries.map(c=>[key(c),c])).values()];
 const missing=unique.filter(c=>!cache[key(c)]);
 for(let i=0;i<missing.length;i+=75){if(i)await new Promise(r=>setTimeout(r,150));const chunk=missing.slice(i,i+75);
  const r=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({identifiers:chunk.map(c=>c.set&&c.collector?{set:c.set,collector_number:c.collector}:{name:c.name})})});
  if(!r.ok)throw Error('Card provider returned '+r.status);const data=await r.json();
  for(const row of chunk){const found=data.data?.find(c=>c.name.toLowerCase()===row.name.toLowerCase()||c.card_faces?.some(f=>f.name.toLowerCase()===row.name.toLowerCase())||row.set&&c.set===row.set&&c.collector_number===row.collector);if(found)cache[key(row)]={at:Date.now(),card:found};}}
 cacheSave();
 return parsed.entries.filter(c=>(c.section==='main'||c.section==='commander')&&cache[key(c)]).flatMap(c=>Array.from({length:c.quantity},()=>({...cache[key(c)].card,quantity:c.quantity,deckSection:c.section})));
}
// The opponents: house decks of this format's family, then ghost decks (window.DeckLabGhosts, filled by the ghost list).
function gauntletOpponents(format,withGhosts){
 const family=Engine.isCommanderFormat(format)?'commander':'standard';
 const list=houseDecks.filter(d=>d.format===family).map(d=>({id:'house:'+d.id,name:d.name,list:d.list,kind:'house'}));
 if(withGhosts)for(const g of (window.DeckLabGhosts||[]).filter(g=>g.family===family))list.push({id:'ghost:'+g.id,name:g.name+' · '+g.owner,list:g.list,kind:'ghost'});
 return list;
}
(()=>{
 const out=$('dl-gaunt-out'),run=$('dl-gaunt-run'),stop=$('dl-gaunt-stop');if(!out||!run)return;
 let stopped=false;
 const pct=x=>x==null?'—':Math.round(100*x)+'%',cls=x=>x==null?'':x<.4?'bad':x<.55?'mid':'';
 function show(rows,current,done){
  const sum=gauntletSummary(rows),R=LOSS_REASONS;
  out.innerHTML=(sum.played?'<div class="dl-gaunt-head"><div><b>'+pct(sum.rate)+'</b>overall win rate</div><div><b>'+sum.wins+'–'+(sum.played-sum.wins)+'</b>games won–lost/drawn</div>'+(sum.worst?'<div><b>'+esc(sum.worst.name)+'</b>worst matchup · '+pct(sum.worst.rate)+'</div>':'')+(sum.best&&done?'<div><b>'+esc(sum.best.name)+'</b>best matchup · '+pct(sum.best.rate)+'</div>':'')+'</div>':'')+
   '<table class="dl-gaunt-table"><thead><tr><th>Opponent</th><th class="n">W–L</th><th style="width:30%">Win rate</th><th>Lost mostly to</th></tr></thead><tbody>'+
   sum.per.map(p=>'<tr class="dl-gaunt-row'+(p.id===current?' running':'')+'"><td>'+esc(p.name)+(p.kind==='ghost'?'<span class="dl-gaunt-tag">ghost</span>':'')+'</td><td class="n">'+p.wins+'–'+p.losses+(p.draws?'–'+p.draws:'')+'</td><td><div class="dl-gaunt-meter"><i class="'+cls(p.rate)+'" style="width:'+(p.rate==null?0:Math.max(2,Math.round(100*p.rate)))+'%"></i></div></td><td>'+(p.top?esc(R[p.top].text):p.played?'—':'')+(p.errors?' <span class="dl-note">('+p.errors+' rules stop)</span>':'')+'</td></tr>').join('')+'</tbody></table>'+
   (done&&sum.reasons.length?'<h3 style="margin:14px 0 0;font-size:16px">Why you lose</h3><div class="dl-gaunt-why">'+sum.reasons.slice(0,4).map(r=>'<div><span>'+esc(r.text)+' · '+r.n+' game'+(r.n===1?'':'s')+'<small>Fix: '+esc(r.fix)+'</small></span><button data-gaunt-fix="'+r.job+'">Find cards</button></div>').join('')+'</div>':'')+
   (done?'<p class="dl-note">Bots play both decks the same way and every game uses a fixed seed, so a rerun gives the same results. Change the deck and run it again to compare.</p>':'');
 }
 stop.onclick=()=>{stopped=true;};
 out.addEventListener('click',e=>{const b=e.target.closest('[data-gaunt-fix]');if(!b)return;const btn=document.querySelector('[data-dln-job="'+b.dataset.gauntFix+'"]');if(btn){btn.closest('#dl-builder')?.scrollIntoView({behavior:'smooth',block:'start'});btn.click();}else message('Open the deck builder to find cards for this.');});
 run.onclick=async()=>{
  if(!decks[0]||decks[0].input!==$('dl-list-0').value){message('Load deck 1 first, then run the gauntlet.');out.textContent='Load deck 1 first (or build one and press Test this deck).';return;}
  const format=selectedFormat(),mine=decks[0].cards.filter(c=>c.deckSection!=='sideboard');
  const bad=[...new Set(mine.filter(c=>Engine.support(c).kind==='manual').map(c=>c.name))];
  if(bad.length){out.textContent='Your deck has cards the bots can’t play yet: '+bad.slice(0,6).join(', ')+(bad.length>6?' and '+(bad.length-6)+' more':'')+'.';return;}
  const check=Engine.validateDeck(decks[0].cards,format);if(check.errors.length){out.textContent='Your deck: '+check.errors.join(' ');return;}
  const opps=gauntletOpponents(format,$('dl-gaunt-ghosts')?.checked),n=Number($('dl-gaunt-n').value)||4;
  stopped=false;run.disabled=true;stop.hidden=false;
  const rows=opps.map(o=>({id:o.id,name:o.name,kind:o.kind,results:[]}));show(rows,opps[0]?.id,false);
  try{
   for(let i=0;i<opps.length&&!stopped;i++){
    let theirs;try{theirs=await gauntletCards(opps[i].list);}catch(e){rows[i].results.push({outcome:'error',error:e.message});continue;}
    if(theirs.some(c=>Engine.support(c).kind==='manual')){rows[i].results.push({outcome:'error',error:'has manual cards'});show(rows,opps[i+1]?.id,false);continue;}
    for(const g of Batch.plan(n)){if(stopped)break;await new Promise(r=>setTimeout(r,0));const r=Batch.game(mine,theirs,{seat:g.seat,seed:g.seed,format,inspect:lossReason});rows[i].results.push({...r,seat:g.seat});show(rows,opps[i].id,false);}
    show(rows,opps[i+1]?.id,false);
   }
  }finally{show(rows,null,true);run.disabled=false;stop.hidden=true;}
 };
})();
`;
