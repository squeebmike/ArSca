// DECK NEEDS + SUGGESTIONS + THEME STARTER (2026-12-27: "Say i need removal. It gives us the best options to choose
// from ... We give it theme ... It can tell you what your deck lacks. What it needs."). Three parts of the builder:
//  1. a report card: every card sorted into jobs (removal, ramp, card draw, ...), each job's count against what a deck
//     of this format wants, plus curve and flyer notes;
//  2. "Show me options" on any job: the best cards for it (Scryfall's play-rate order) in the deck's colors and format,
//     each marked when the game plays it by itself and when we have it in stock, those first;
//  3. a theme starter: pick colors and a theme and it builds a whole deck that covers every job, from cards the game
//     plays by itself, to tweak from there.
// No randomness anywhere: the same picks always build the same deck.

// The jobs a card does, from its rules text and type line. A card can do several.
export function cardRoles(c) {
  const faces = c.card_faces?.length ? c.card_faces : [c];
  const text = faces.map(f => f.oracle_text || '').join('\n').toLowerCase().replace(/\([^)]*\)/g, '');
  const type = String(c.type_line || faces[0]?.type_line || '');
  const front = type.split(' // ')[0];
  const roles = new Set();
  if (/\bLand\b/.test(front)) { roles.add('land'); return [...roles]; }
  if (/\bCreature\b/.test(front)) roles.add('creature');
  const wipe = /\b(destroy|exile) all (creatures|nonland permanents|other creatures|artifacts|enchantments)|\ball creatures get -\d|deals? \d+ damage to each (creature|other creature)|each player sacrifices (all|a creature)|return all (creatures|nonland permanents)/.test(text);
  if (wipe) roles.add('wipe');
  if (/\b(destroy|exile) (up to (one|two|three) )?(another )?target ([a-z]+ )?(creature|permanent|nonland permanent|artifact|enchantment|planeswalker|attacking|blocking|tapped|nonland|nontoken|opponent)|deals? (\d+|x|that much) damage to (any target|target creature|target (attacking|blocking|tapped)|up to (one|two) target|target planeswalker|another target)|target creature (an opponent controls )?gets -\d+\/-\d+|target creature gets -x\/-x|fights (target|up to one target|another target)|target (player|opponent) sacrifices|each opponent sacrifices|put target (creature|nonland permanent).{0,40}(on the bottom|on top) of its owner's library|return (up to one )?target (creature|nonland permanent)[^.]{0,40} to its owner's hand/.test(text)) roles.add('removal');
  if (/\bcounter target\b/.test(text)) roles.add('counter');
  if (/\badd (\{[wubrgc]\}|one mana|two mana|three mana|x mana|an amount of)|search your library for (a|up to (one|two|three)) (basic )?(land|plains|island|swamp|mountain|forest)/.test(text) && !/\bLand\b/.test(front)) roles.add('ramp');
  if (/\bdraws? (a|one|two|three|four|x|that many|cards equal) cards?|\bdraw (a|two|three|four|x) cards?|\binvestigate\b|connive|\bdiscover \d/.test(text)) roles.add('draw');
  if (!/\bCreature\b/.test(front) && /(target creature you control|target permanent you control|creatures you control|permanents you control|another target creature you control|equipped creature|enchanted creature)[^.]{0,40}\b(hexproof|indestructible|shroud|protection from)|\bphases? out\b/.test(text)) roles.add('protect');
  const pow = Number(c.power ?? faces[0]?.power);
  if (/\bPlaneswalker\b/.test(front) || /\byou win the game\b/.test(text) || /\bCreature\b/.test(front) && (pow >= 5 || pow >= 3 && /\b(flying|trample|menace|double strike)\b/.test(text))) roles.add('threat');
  return [...roles];
}

// What a deck of this kind wants, per job: [low, good]. Commander decks are 100 cards with one copy each.
export const NEED_JOBS = Object.freeze([
  { id: 'land', label: 'Lands', q: 't:land -t:basic', tip: 'Enough lands to hit your drops on time.' },
  { id: 'creature', label: 'Creatures', q: 't:creature', tip: 'Bodies to attack and block.' },
  { id: 'removal', label: 'Removal', q: 'otag:removal -otag:board-wipe', tip: 'Answers to the other deck’s best creatures.' },
  { id: 'draw', label: 'Card draw', q: 'otag:draw', tip: 'Keeps your hand full in long games.' },
  { id: 'ramp', label: 'Ramp', q: 'otag:ramp -t:land', tip: 'Extra mana to cast big spells early.' },
  { id: 'threat', label: 'Finishers', q: '(t:creature pow>=5) or t:planeswalker', tip: 'Big threats that end the game.' },
  { id: 'wipe', label: 'Board wipes', q: 'otag:board-wipe', tip: 'A reset when you fall behind on the board.' },
  { id: 'counter', label: 'Counterspells', q: 'otag:counterspell', tip: 'Stop a spell before it lands (blue).' },
  { id: 'protect', label: 'Protection', q: 'otag:protection', tip: 'Keeps your key creature alive.' },
]);
export const NEED_TARGETS = Object.freeze({
  // 60-card decks (Standard, Pioneer, casual ...).
  sixty: { land: [22, 24], creature: [12, 16], removal: [4, 7], draw: [2, 4], ramp: [0, 0], threat: [2, 4], wipe: [0, 0], counter: [0, 0], protect: [0, 0] },
  // 100-card Commander.
  commander: { land: [34, 37], creature: [18, 25], removal: [6, 9], draw: [8, 10], ramp: [8, 10], threat: [4, 6], wipe: [2, 3], counter: [0, 0], protect: [2, 3] },
});

// The report card. rows: [{name, qty, section}], info(name) -> {roles, cmc, type, colors, kw}.
export function deckNeeds(rows, info, { commander = false } = {}) {
  const T = commander ? NEED_TARGETS.commander : NEED_TARGETS.sixty;
  const main = rows.filter(r => r.section !== 'sideboard');
  const count = {}, flyers = { answer: 0 };
  let spells = 0, mv = 0, twoDrops = 0, known = 0, total = 0;
  for (const r of main) {
    const c = info(r.name); total += r.qty;
    if (!c || !Array.isArray(c.roles)) continue;
    known += r.qty;
    for (const role of c.roles) count[role] = (count[role] || 0) + r.qty;
    if (!c.roles.includes('land') && r.section !== 'commander') { spells += r.qty; mv += (Number(c.cmc) || 0) * r.qty; if (Math.floor(c.cmc) === 2) twoDrops += r.qty; }
    if ((c.kw || []).some(k => k === 'flying' || k === 'reach')) flyers.answer += r.qty;
  }
  const blue = main.some(r => (info(r.name)?.colors || []).includes('U'));
  const jobs = NEED_JOBS.filter(j => j.id !== 'counter' || blue).map(j => {
    const have = count[j.id] || 0, [low, good] = T[j.id];
    const status = !good ? (have ? 'ok' : 'optional') : have < low ? 'low' : have < good ? 'fair' : j.id === 'land' && have > good + 3 ? 'high' : 'ok';
    return { ...j, have, low, good, status };
  });
  const avg = spells ? mv / spells : 0, notes = [];
  if (spells >= 10 && avg > (commander ? 3.8 : 3.3)) notes.push({ id: 'curve', text: 'Curve is high (average ' + avg.toFixed(1) + '). Swap a few 5+ drops for cheaper cards.', q: 'mv<=2' });
  if (!commander && spells >= 20 && twoDrops < 6) notes.push({ id: 'two', text: 'Only ' + twoDrops + ' two-drops. Most decks want 6 or more to play something on turn 2.', q: 'mv=2' });
  if (spells >= 15 && flyers.answer === 0 && (count.removal || 0) < 4) notes.push({ id: 'fly', text: 'Nothing that blocks flyers and little removal — a flying deck could run you over.', q: '(o:flying or o:reach) t:creature' });
  const lacks = jobs.filter(j => j.status === 'low' || j.status === 'fair');
  return { jobs, notes, avg, total, known, lacks };
}

// THEMES for the starter deck and the suggestion filter: a Scryfall query piece each.
export const NEED_THEMES = Object.freeze([
  { id: '', label: 'Any theme', q: '' },
  { id: 'elves', label: 'Elves', q: '(t:elf or o:elf)' },
  { id: 'goblins', label: 'Goblins', q: '(t:goblin or o:goblin)' },
  { id: 'dragons', label: 'Dragons', q: '(t:dragon or o:dragon)' },
  { id: 'zombies', label: 'Zombies', q: '(t:zombie or o:zombie)' },
  { id: 'angels', label: 'Angels', q: '(t:angel or o:angel)' },
  { id: 'vampires', label: 'Vampires', q: '(t:vampire or o:vampire)' },
  { id: 'merfolk', label: 'Merfolk', q: '(t:merfolk or o:merfolk)' },
  { id: 'tokens', label: 'Tokens / go wide', q: 'o:"create" o:token' },
  { id: 'counters', label: '+1/+1 counters', q: 'o:"+1/+1 counter"' },
  { id: 'graveyard', label: 'Graveyard', q: '(o:graveyard or o:mill)' },
  { id: 'artifacts', label: 'Artifacts', q: '(t:artifact or o:artifact)' },
  { id: 'lifegain', label: 'Lifegain', q: 'o:"gain" o:life' },
  { id: 'spells', label: 'Spells matter', q: '(t:instant or t:sorcery or o:"instant or sorcery")' },
  { id: 'aggro', label: 'Fast aggro', q: 'mv<=3 (t:creature pow>=2 or o:haste)' },
]);

// The starter deck's shape: how many of each job, filled in this order (a card counts once, for the first job it
// fills). Lands are basics split by color pips plus a few on-color duals.
export const STARTER_PLAN = Object.freeze({
  sixty: { lands: 24, duals: 4, picks: [['removal', 7], ['draw', 4], ['two', 10], ['threat', 4], ['theme', 8], ['creature', 7]], copies: 2, size: 60 },
  commander: { lands: 37, duals: 8, picks: [['ramp', 10], ['draw', 9], ['removal', 8], ['wipe', 2], ['protect', 2], ['two', 8], ['threat', 5], ['theme', 16], ['creature', 4]], copies: 1, size: 100 },
});
// Fills a deck from candidate lists (best first, already filtered to cards the game plays). pools: {job: [card]},
// card: {name, colors}. Returns rows [{name, qty, section}]. Deterministic.
export function buildStarter(pools, { commander = null, colors = [], plan }) {
  const used = new Set(), rows = [];
  if (commander) { rows.push({ name: commander.name, qty: 1, section: 'commander' }); used.add(commander.name); }
  let spells = 0;
  const room = plan.size - plan.lands - (commander ? 1 : 0);
  for (const [job, want] of plan.picks) {
    let got = 0;
    for (const c of pools[job] || []) {
      if (got >= want || spells >= room) break;
      if (used.has(c.name)) continue;
      const qty = Math.min(plan.copies, want - got, room - spells);
      if (qty <= 0) break;
      used.add(c.name); rows.push({ name: c.name, qty, section: 'main' }); got += qty; spells += qty;
    }
  }
  // Short on spells (a narrow theme): top up from creatures, then anything left in the pools.
  for (const job of ['creature', 'theme', 'removal', 'draw', 'threat', 'ramp']) {
    for (const c of pools[job] || []) {
      if (spells >= room) break;
      if (used.has(c.name)) continue;
      const qty = Math.min(plan.copies, room - spells);
      used.add(c.name); rows.push({ name: c.name, qty, section: 'main' }); spells += qty;
    }
  }
  const basics = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const cols = colors.filter(c => basics[c]);
  let duals = 0;
  for (const c of pools.land || []) {
    if (duals >= plan.duals || cols.length < 2) break;
    if (used.has(c.name)) continue;
    const qty = Math.min(plan.copies, plan.duals - duals);
    used.add(c.name); rows.push({ name: c.name, qty, section: 'main' }); duals += qty;
  }
  const basicCount = plan.lands + (room - spells) - duals;
  const list = cols.length ? cols : ['C'];
  list.forEach((col, i) => {
    const n = Math.floor(basicCount / list.length) + (i < basicCount % list.length ? 1 : 0);
    if (n > 0) rows.push({ name: basics[col] || 'Wastes', qty: n, section: 'main' });
  });
  return rows;
}

export const needsStyles = String.raw`
.dln{margin-top:14px;background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#2c3f4a);border-radius:12px;padding:12px}
.dln h3{margin:0 0 4px;font-size:16px}.dln .dl-note{margin:0 0 8px;font-size:12px}
.dln-jobs{display:grid;gap:6px}
.dln-job{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;font-size:14px}
.dln-bar{grid-column:1/-1;height:6px;border-radius:3px;background:#253742;overflow:hidden;margin-top:-2px}
.dln-bar i{display:block;height:100%;border-radius:3px;background:var(--wo-accent,#6fc3ba);transition:width .4s ease}
.dln-job.low .dln-bar i{background:#f17f8f}.dln-job.fair .dln-bar i{background:var(--wo-button,#efc379)}.dln-job.high .dln-bar i{background:#9cc7ea}
.dln-job b{font-variant-numeric:tabular-nums}.dln-tag{font-size:11px;padding:2px 7px;border-radius:999px;border:1px solid #3a5260;color:var(--wo-text-sub,#c9d6da)}
.dln-job.low .dln-tag{border-color:#f17f8f;color:#ffb3bd}.dln-job.fair .dln-tag{border-color:var(--wo-button,#efc379);color:#f3d79f}
.dln-job button,.dln-note button{min-height:36px;padding:4px 10px;font-size:13px}
.dln-note{display:flex;gap:8px;align-items:center;justify-content:space-between;font-size:13px;margin-top:8px;padding:8px;border-radius:10px;background:#1a2a34}
.dln-theme{display:grid;gap:8px;margin:0 0 12px;padding:12px;border:1px solid var(--wo-border,#2c3f4a);border-radius:12px;background:#0d1a22}
.dln-theme h3{margin:0;font-size:16px}.dln-colors{display:flex;gap:6px;flex-wrap:wrap}
.dln-colors button{width:44px;height:44px;border-radius:50%;font:800 14px system-ui;color:var(--wo-on-button,#17232d);border:2px solid transparent;opacity:.45;padding:0}
.dln-colors button[aria-pressed=true]{opacity:1;border-color:#fff;box-shadow:0 0 0 3px rgba(239,195,121,.4)}
.dln-colors .W{background:#f6f0d6}.dln-colors .U{background:#9cc7ea}.dln-colors .B{background:#5d5258;color:#fff}.dln-colors .R{background:#f1a07f}.dln-colors .G{background:#9fd3a5}
.dln-theme .dlb-row select{flex:1 1 180px}
.dlb-hit .dln-ok,.dlb-hit .dln-stock{position:absolute;left:4px;font:700 10px system-ui;padding:2px 6px;border-radius:999px}
.dlb-hit .dln-ok{bottom:4px;background:rgba(16,29,38,.88);color:#9ee1a6;border:1px solid #4f8f5b}
.dlb-hit .dln-stock{top:4px;background:var(--wo-button,#efc379);color:var(--wo-on-button,#17232d)}
.dln-for{font-size:13px;margin:6px 0;color:#f3d79f}
`;

export const needsThemeHtml = `<div class="dln-theme" id="dln-theme"><h3>Start from a theme</h3><p class="dl-note" style="margin:0">Pick colors and a theme. We build a full deck that covers every job, from cards the game plays for you — then swap cards to make it yours.</p>
<div class="dln-colors" role="group" aria-label="Deck colors">${['W', 'U', 'B', 'R', 'G'].map(c => `<button type="button" class="${c}" data-dln-color="${c}" aria-pressed="false" aria-label="${({ W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' })[c]}">${c}</button>`).join('')}</div>
<div class="dlb-row"><select id="dln-theme-pick" aria-label="Theme">${NEED_THEMES.map(t => `<option value="${t.id}">${t.label}</option>`).join('')}</select><button id="dln-build" class="primary">Build starter deck</button></div></div>`;
export const needsPanelHtml = `<div class="dln" id="dln-needs" aria-live="polite"></div>`;

// Runs inside the builder's script (it uses deck, cards, add, render, status, search's results grid).
export const needsClient = [cardRoles, deckNeeds, buildStarter].map(f => f.toString()).join('\n') + `
const NEED_JOBS=${JSON.stringify(NEED_JOBS)},NEED_TARGETS=${JSON.stringify(NEED_TARGETS)},NEED_THEMES=${JSON.stringify(NEED_THEMES)},STARTER_PLAN=${JSON.stringify(STARTER_PLAN)};
` + String.raw`
let needsFor=null,themeColors=[];
const isCmdFormat=()=>!!FMT[selectedFormat()]?.cmd;
// The deck's colors: the commander's identity, else every color in the deck, else the theme picker's.
function deckColors(){const cmd=deck.rows.find(r=>r.section==='commander'),c=cmd&&cards[cmd.name.toLowerCase()];if(c&&c.colors?.length)return c.colors;const s=new Set();for(const r of deck.rows){for(const x of (cards[r.name.toLowerCase()]?.colors||[]))s.add(x);}return s.size?['W','U','B','R','G'].filter(x=>s.has(x)):themeColors;}
// The game plays it by itself (the same check the house decks pass), when the engine is on the page.
function playsItself(c){const E=window.DeckLabEngine;if(!E||typeof E.support!=='function')return null;try{const s=E.support(c);if(s.kind==='manual')return false;return !(s.abilities||[]).some(a=>a.byHand);}catch(_){return false;}}
function renderNeeds(){
 const box=$('dln-needs');if(!box)return;
 if(!deck.rows.length){box.innerHTML='<h3>What your deck needs</h3><p class="dl-note" style="margin:0">Add cards (or build from a theme above) and we’ll show what the deck has and what it’s missing.</p>';return;}
 const r=deckNeeds(deck.rows,n=>cards[n.toLowerCase()],{commander:isCmdFormat()});
 const label={low:'Low',fair:'Close',ok:'Good',high:'A lot',optional:'Optional'};
 box.innerHTML='<h3>What your deck needs</h3><p class="dl-note">'+(r.lacks.length?'Short on: '+r.lacks.map(j=>j.label.toLowerCase()).join(', ')+'.':'Every job is covered.')+(r.known<r.total?' Still reading '+(r.total-r.known)+' cards…':'')+'</p><div class="dln-jobs">'+
  r.jobs.map(j=>{const want=j.good||Math.max(1,j.have);return '<div class="dln-job '+j.status+'"><span>'+esc(j.label)+' <span class="dln-tag">'+label[j.status]+'</span></span><b>'+j.have+(j.good?' / '+j.good:'')+'</b><button data-dln-job="'+j.id+'" title="'+esc(j.tip)+'">Show options</button><div class="dln-bar"><i style="width:'+Math.min(100,Math.round(100*j.have/want))+'%"></i></div></div>';}).join('')+'</div>'+
  r.notes.map(n=>'<div class="dln-note"><span>'+esc(n.text)+'</span><button data-dln-note="'+n.id+'" data-q="'+esc(n.q)+'">Show options</button></div>').join('');
}
// "Show options": the best cards for a job in this deck's colors and format, in the results grid.
function showOptions(q,label,job){const cols=deckColors(),theme=NEED_THEMES.find(t=>t.id===$('dln-theme-pick')?.value);const parts=['('+q+')'];if(cols.length)parts.push('id<='+cols.join('').toLowerCase());if(theme&&theme.q&&(job==='creature'||job==='two'))parts.push(theme.q);needsFor=label||'';$('dlb-q').value=parts.join(' ');browsing=false;search({immediate:true});$('dlb-results')?.scrollIntoView({behavior:'smooth',block:'nearest'});}
// Marks on the result tiles: plays by itself; in stock (one stock check per page of results).
let stockSeq=0;
async function markResults(){const list=$('dlb-results')._cards||[];if(!list.length)return;const tiles=[...$('dlb-results').querySelectorAll('[data-dlb-add]')];
 const note=$('dlb-search-note');if(needsFor&&note&&!note.querySelector('.dln-for'))note.insertAdjacentHTML('afterbegin','<div class="dln-for">Best '+esc(needsFor.toLowerCase())+' for your deck — ✓ = the game plays it for you, IN STOCK = buy it from us.</div>');
 tiles.forEach(t=>{const c=list[Number(t.dataset.dlbAdd)];if(!c||t.querySelector('.dln-ok'))return;t.style.position='relative';if(playsItself(c))t.insertAdjacentHTML('beforeend','<span class="dln-ok">✓ plays itself</span>');});
 const seq=++stockSeq;try{const r=await fetch('/deck-lab/api/stock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({names:list.map(c=>c.name).slice(0,175)})});const d=await r.json();if(seq!==stockSeq||!d.ok)return;
  tiles.forEach(t=>{const c=list[Number(t.dataset.dlbAdd)];const s=c&&d.stock?.[c.name];if(s&&s.some(x=>x.available>0)&&!t.querySelector('.dln-stock'))t.insertAdjacentHTML('beforeend','<span class="dln-stock">IN STOCK</span>');});}catch(_){}}
// THEME STARTER: one Scryfall search per job (best first), keep cards the game plays, fill the plan.
async function scry(q,format){const filter=format==='casual'?'game:paper':'legal:'+format;const url=new URL('https://api.scryfall.com/cards/search');url.search=new URLSearchParams({unique:'cards',order:'edhrec',q:'('+q+') '+filter});const r=await fetch(url,{headers:{Accept:'application/json'}});if(r.status===404)return[];const d=await r.json();if(!r.ok)throw Error(d.details||'Search failed.');return d.data||[];}
async function buildFromTheme(){
 const cols=themeColors.slice(),format=selectedFormat(),cmd=isCmdFormat(),theme=NEED_THEMES.find(t=>t.id===$('dln-theme-pick').value)||NEED_THEMES[0];
 if(!cols.length){status('Pick at least one color first.');return;}
 if(deck.rows.length&&!confirm('Replace the deck you’re building with a new '+(theme.id?theme.label+' ':'')+'starter deck?'))return;
 const btn=$('dln-build');btn.disabled=true;status('Building your '+(theme.id?theme.label+' ':'')+'deck…');
 try{
  const id='id<='+cols.join('').toLowerCase(),exact=cols.length?'id='+cols.join('').toLowerCase():'';
  const plays=c=>playsItself(c)!==false,pick=(list,n)=>list.filter(plays).slice(0,n);
  let commander=null;
  if(cmd){const leaders=await scry('is:commander '+exact+(theme.q?' '+theme.q:''),format);commander=leaders.find(plays)||null;
   if(!commander){const any=await scry('is:commander '+exact,format);commander=any.find(plays)||null;}
   if(!commander)throw Error('No commander in exactly these colors plays by itself yet. Try other colors.');}
  const plan=cmd?STARTER_PLAN.commander:STARTER_PLAN.sixty,pools={},jobQ=Object.fromEntries(NEED_JOBS.map(j=>[j.id,j.q]));
  const want=['removal','draw','threat','creature','land',...(cmd?['ramp','wipe','protect']:[])];
  const cap=cmd?'':' mv<=4';
  for(const job of want){await new Promise(r=>setTimeout(r,120));const q='('+jobQ[job]+') '+id+(job==='land'?'':' -t:land')+(job==='threat'?(cmd?'':' mv<=6'):job==='creature'||job==='draw'||job==='removal'?cap:'');pools[job]=pick(await scry(q,format),40);}
  pools.two=pick(await scry('t:creature mv<=2 '+id+(theme.q?' '+theme.q:''),format),30);if(pools.two.length<8)pools.two=pools.two.concat(pick(await scry('t:creature mv<=2 '+id,format),30));
  pools.theme=theme.q?pick(await scry('('+theme.q+') '+id+' -t:land'+cap,format),60):[];
  const rows=buildStarter(pools,{commander,colors:cols,plan});
  for(const list of Object.values(pools))for(const c of list){const info=slim(c);cards[info.name.toLowerCase()]=info;}
  if(commander){const info=slim(commander);cards[info.name.toLowerCase()]=info;}
  deck={name:(theme.id?theme.label:cols.join(''))+' starter',rows,sourceUrl:''};stock=null;persist();await lookup(rows.map(r=>r.name));persist();render();
  status('Built a '+rows.reduce((s,r)=>s+r.qty,0)+'-card '+(theme.id?theme.label+' ':'')+'deck'+(commander?' led by '+commander.name:'')+'. Test it, then swap cards from the options below.');
 }catch(e){status(e.message||'Could not build that deck.');}finally{btn.disabled=false;}
}
// Called first by the builder's click handler; true when it was one of these buttons.
function needsClick(t){
 if(t.dataset.dlnColor){const c=t.dataset.dlnColor,on=t.getAttribute('aria-pressed')!=='true';t.setAttribute('aria-pressed',String(on));themeColors=['W','U','B','R','G'].filter(x=>x===c?on:themeColors.includes(x));return true;}
 if(t.id==='dln-build'){buildFromTheme();return true;}
 if(t.dataset.dlnJob){const j=NEED_JOBS.find(x=>x.id===t.dataset.dlnJob);if(j)showOptions(j.q,j.label,j.id);return true;}
 if(t.dataset.dlnNote){showOptions(t.dataset.q+(t.dataset.dlnNote==='two'?' t:creature':'')+' -t:land',t.closest('.dln-note')?.querySelector('span')?.textContent.split('.')[0]||'cards');return true;}
 return false;
}
$('dlb-q').addEventListener('input',()=>{needsFor=null;});
if(typeof MutationObserver==='function'&&$('dlb-results'))new MutationObserver(()=>markResults()).observe($('dlb-results'),{childList:true});
`;
