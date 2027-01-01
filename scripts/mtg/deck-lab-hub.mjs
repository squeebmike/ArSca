// Deck Lab front page hub (store, 2026-12-31: "I need better ui... look how they did theirs", a game-client home screen).
// Our own layout in Mana Pocket colours: three start tiles (Play a friend, Solo, Open packs), format chips, a swipe row
// of house decks shown with their lead card's art, a three-act ladder against the bot levels, and a row of smaller
// tiles (Rules replays, Ask the judge, Learn, Tournaments). Opponent skill moves into a pop-up after Solo.
// Every game still starts through quick play's own Play button, so loading, rules checks and rooms are unchanged.
import {houseDecks} from './deck-lab-house-decks.mjs';

// The card whose art fronts each deck: the commander, or the Standard deck's named star.
export const HUB_LEAD = {
 'bone-parade':'Death Baron','nut-squad':'Spider-Ham, Peter Porker','sunstone-host':'Ojer Taq, Deepest Foundation',
 'think-tank':'Thinking Cap','wakanda-council':"King T'Challa",'wild-menagerie':'Cactuar','floodtide':'Valley Floodcaller',
 'night-court':'Vampire Gourmand','cauldron-posse':'Agatha of the Vile Cauldron','buster-brigade':'Deconstruction Hammer',
};
export const hubLead = d => d.commander || HUB_LEAD[d.id] || (d.list.split('\n').find(l => /^\d+ /.test(l)) || '').replace(/^\d+ /, '');
export const hubArt = name => 'https://api.scryfall.com/cards/named?format=image&version=art_crop&exact=' + encodeURIComponent(name);
// The ladder: three acts, each a fixed house deck at a rising bot level. Beat one to open the next (kept on this device).
export const HUB_ACTS = [
 { act:'I', skill:'regular', deck:'bone-parade', title:'The Bone Parade' },
 { act:'II', skill:'practiced', deck:'night-court', title:'The Night Court' },
 { act:'III', skill:'elite', deck:'wakanda-council', title:'The Wakandan Throne' },
];

export const hubStyles = `
.dl .dl-hub{display:grid;grid-template-columns:1fr 1.5fr 1fr;gap:12px;margin:0 0 14px}
.dl .dl-hub-tile{position:relative;overflow:hidden;border-radius:16px;border:1px solid var(--wo-border,#33505f);min-height:170px;padding:18px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;text-align:center;gap:10px;background:var(--wo-surface,#13202a) center/cover no-repeat;isolation:isolate}
.dl .dl-hub-tile::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#0b141a33 0%,#0b141acc 70%,#0b141af2 100%)}
.dl .dl-hub-tile h2{margin:0;font-size:24px;letter-spacing:.02em;text-shadow:0 2px 8px #000}
.dl .dl-hub-tile p{margin:0;font-size:13.5px;color:#cfdde1;line-height:1.35}
.dl .dl-hub-tile button{min-height:46px;border-radius:12px;padding:10px 18px;font-weight:800;border:1px solid #6b8693;background:#0f1a22cc;color:var(--wo-text,#eef4f4);cursor:pointer}
.dl .dl-hub-solo{border-color:var(--dl-gold);box-shadow:0 0 0 1px var(--dl-gold) inset,0 10px 30px #0009}
.dl .dl-hub-solo button{background:var(--dl-gold);color:#1b1408;border:0;font-size:18px;padding:12px 26px}
.dl .dl-hub-chips{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 14px}
.dl .dl-hub-chips>span{font-size:12px;letter-spacing:.14em;color:#9fb4bb;font-weight:700;margin-right:4px}
.dl .dl-hub-chips button{min-height:44px;border-radius:999px;padding:8px 16px;border:1px solid #39505b;background:#14232b;color:#dbe7e9;font-weight:700}
.dl .dl-hub-chips button[aria-pressed="true"]{background:var(--dl-gold);border-color:var(--dl-gold);color:#1a1408}
.dl .dl-hub-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:4px 0 8px}
.dl .dl-hub-head h2{font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#9fb4bb;margin:0}
.dl #dl-q-decks.dl-hub-decks{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:10px;padding:2px 2px 8px}
.dl .dl-hub-decks .dl-q-tile{flex:0 0 230px;min-height:120px;scroll-snap-align:start;justify-content:flex-end;position:relative;overflow:hidden;isolation:isolate;background:var(--wo-surface,#13202a) center/cover no-repeat}
.dl .dl-hub-decks .dl-q-tile::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#0b141a10 0%,#0b141ad9 75%)}
.dl .dl-hub-decks .dl-q-tile small{-webkit-line-clamp:2;color:#dbe7e9}
.dl .dl-hub-decks .dl-q-tile strong{text-shadow:0 1px 4px #000}
.dl .dl-hub-ladder{display:grid;grid-template-columns:minmax(180px,1fr) 3fr;gap:14px;align-items:center;border:1px solid var(--wo-border,#33505f);border-radius:16px;padding:14px 16px;margin:14px 0;background:linear-gradient(120deg,#1c2e3a,#13202a)}
.dl .dl-hub-ladder h2{margin:0 0 6px;font-size:24px}
.dl .dl-hub-ladder p{margin:0;font-size:13px;color:var(--wo-text-sub,#b9c9cf)}
.dl .dl-hub-acts{display:flex;gap:10px;align-items:center}
.dl .dl-hub-act{flex:1;min-height:110px;border-radius:14px;border:1px solid #4a6270;background:var(--wo-surface,#13202a) center/cover no-repeat;color:var(--wo-text,#eef4f4);display:flex;flex-direction:column;justify-content:flex-end;padding:10px;position:relative;overflow:hidden;isolation:isolate;text-align:left;cursor:pointer}
.dl .dl-hub-act::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#0b141a22,#0b141ae6 80%)}
.dl .dl-hub-act b{font-size:11px;letter-spacing:.16em;color:var(--dl-gold)}
.dl .dl-hub-act span{font-weight:800;font-size:14px}
.dl .dl-hub-act small{font-size:12px;color:var(--wo-text-sub,#b9c9cf)}
.dl .dl-hub-act[data-done="true"]{border-color:#6fbf73}.dl .dl-hub-act[data-done="true"] b::after{content:" · beaten ✓";color:#8fd694}
.dl .dl-hub-act:disabled{filter:grayscale(.8) brightness(.6);cursor:not-allowed}
.dl .dl-hub-more{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0 4px}
.dl .dl-hub-more button{min-height:64px;border-radius:14px;border:1px solid var(--wo-border,#33505f);background:#14232b;color:var(--wo-text,#eef4f4);text-align:left;padding:10px 12px;display:flex;flex-direction:column;gap:2px}
.dl .dl-hub-more button small{color:#9fb4bb;font-size:12px}
.dl .dl-hub-dlg{border:1px solid var(--dl-gold);border-radius:18px;background:var(--wo-surface,#13202a);color:var(--wo-text,#eef4f4);max-width:560px;width:calc(100% - 24px);padding:18px}
.dl .dl-hub-dlg::backdrop{background:#000a}
.dl .dl-hub-dlg h2{margin:0 0 12px;font-size:20px}
.dl .dl-hub-dlg #dl-q-opp-step>h2{display:none}
.dl .dl-hub-dlg .dl-q-opp{grid-template-columns:1fr 1fr}
.dl .dl-hub-dlg .dl-hub-close{position:absolute;top:10px;right:12px;min-height:40px;background:none;border:0;color:var(--wo-text-sub,#b9c9cf);font-size:22px}
.dl .dl-hub-dlg .dl-q-play{margin-top:14px}
.dl .dl-quick.dl-hubbed>#dl-q-play{display:none}
.dl .dl-quick.dl-hubbed #dl-q-opp-step{display:none}
.dl .dl-quick.dl-hubbed.dl-hub-guest>#dl-q-play{display:block}
.dl .dl-hub-guest .dl-hub,.dl .dl-hub-guest .dl-hub-ladder,.dl .dl-hub-guest .dl-hub-more{display:none}
@media (max-width:760px){
 .dl .dl-hub{grid-template-columns:1fr 1fr}.dl .dl-hub-solo{grid-column:1/-1;order:-1;min-height:190px}
 .dl .dl-hub-tile{min-height:140px;padding:14px}.dl .dl-hub-tile h2{font-size:20px}
 .dl .dl-hub-ladder{grid-template-columns:1fr}.dl .dl-hub-acts{overflow-x:auto}.dl .dl-hub-act{flex:0 0 42%}
 .dl .dl-hub-more{grid-template-columns:1fr 1fr}
 .dl .dl-hub-decks .dl-q-tile{flex-basis:72%}
}
`;

const tileArt = name => ` style="background-image:url('${hubArt(name)}')"`;
export const hubHtml = `<div class="dl-hub" aria-label="Start">
<div class="dl-hub-tile"${tileArt('Spider-Ham, Peter Porker')}><h2>Play a friend</h2><p>Text a link. Each of you plays from your own phone.</p><button type="button" id="dl-hub-friend">Play a friend →</button></div>
<div class="dl-hub-tile dl-hub-solo"${tileArt('Niv-Mizzet, Parun')}><h2>Solo</h2><p>Your deck against the computer. Pick how tough it plays.</p><button type="button" id="dl-hub-solo">Start a game →</button></div>
<div class="dl-hub-tile"${tileArt('Ojer Taq, Deepest Foundation')}><h2>Open packs</h2><p>Crack sealed packs from a set and build from them.</p><button type="button" id="dl-hub-packs">Open packs →</button></div>
</div>
<div class="dl-hub-chips" role="group" aria-label="Format"><span>START IN</span><button type="button" data-qformat="standard" aria-pressed="true">Standard · 60</button><button type="button" data-qformat="commander" aria-pressed="false">Commander · 100</button><button type="button" id="dl-hub-mylist">My decklist</button></div>
<div class="dl-hub-head"><h2>Your deck</h2><small class="dl-note">swipe for more</small></div>`;

export const hubLadderHtml = `<section class="dl-hub-ladder" aria-labelledby="dl-hub-ladder-title"><div><h2 id="dl-hub-ladder-title">The Climb</h2><p id="dl-hub-ladder-note">Beat three house decks in a row, each one tougher. Your deck, their rules.</p></div><div class="dl-hub-acts">${HUB_ACTS.map((a, i) => { const d = houseDecks.find(x => x.id === a.deck); return `<button type="button" class="dl-hub-act" data-hub-act="${i}"${tileArt(hubLead(d))}><b>ACT ${a.act}</b><span>${a.title}</span><small>${{ regular:'Medium', practiced:'Hard', elite:'Elite' }[a.skill]} bot</small></button>`; }).join('')}</div></section>
<div class="dl-hub-more"><button type="button" id="dl-hub-replays"><strong>Rules replays</strong><small>Watch rulings play out</small></button><button type="button" id="dl-hub-judge"><strong>Ask the judge</strong><small>Any rules question</small></button><button type="button" id="dl-hub-learn"><strong>Learn</strong><small>Try one turn, guides</small></button><button type="button" id="dl-hub-tourney"><strong>Tournaments</strong><small>Ghost decks and brackets</small></button></div>`;

export const hubDialogHtml = `<dialog id="dl-hub-dlg" class="dl-hub-dlg" aria-labelledby="dl-hub-dlg-title"><button type="button" class="dl-hub-close" id="dl-hub-dlg-close" aria-label="Close">×</button><h2 id="dl-hub-dlg-title">Choose your opponent</h2><div id="dl-hub-dlg-body"></div></dialog>`;

// Runs in the page script after quick play: uses $, qFormat, qDeck, qOpp, qRender, qHouse, state, dlShowTab.
export const hubClient = `const HUB_LEAD=${JSON.stringify(Object.fromEntries(houseDecks.map(d => [d.id, hubLead(d)])))};const HUB_ACTS=${JSON.stringify(HUB_ACTS)};` + String.raw`
;(function(){
 const quick=$('dl-quick');if(!quick||$('dl-hub-solo')===null)return;
 quick.classList.add('dl-hubbed');
 const art=n=>'https://api.scryfall.com/cards/named?format=image&version=art_crop&exact='+encodeURIComponent(n);
 const grid=$('dl-q-decks');grid.classList.add('dl-hub-decks');
 const step=$('dl-q-opp-step'),dlg=$('dl-hub-dlg'),body=$('dl-hub-dlg-body'),play=$('dl-q-play');
 // The opponent step and the Play button live in the pop-up while it is open, and go back after.
 const home=document.createComment('dl-opp-home');step.before(home);
 let climb=null;
 function paint(){
  grid.querySelectorAll('[data-qdeck]').forEach(b=>{const n=HUB_LEAD[b.dataset.qdeck];if(n&&!b.style.backgroundImage)b.style.backgroundImage="url('"+art(n)+"')";});
  quick.classList.toggle('dl-hub-guest',!!(typeof online!=='undefined'&&online&&online.seat>0&&!state));
  let done=[];try{done=JSON.parse(localStorage.getItem('dl-climb')||'[]');}catch(e){}
  document.querySelectorAll('[data-hub-act]').forEach(b=>{const i=+b.dataset.hubAct;b.dataset.done=String(done.includes(i));b.disabled=i>0&&!done.includes(i-1);});
  const left=HUB_ACTS.findIndex((a,i)=>!done.includes(i));$('dl-hub-ladder-note').textContent=left<0?'You beat all three acts. Run it back with a new deck.':done.length?'Act '+HUB_ACTS[left].act+' is next. Same deck, tougher bot.':'Beat three house decks in a row, each one tougher. Your deck, their rules.';
 }
 const _render=qRender;qRender=function(){_render();paint();};
 function open(mode){
  body.replaceChildren(step,play);step.hidden=false;
  step.querySelector('h2').textContent=mode==='friend'?'Players':'Opponent';
  step.querySelectorAll('[data-qopp]').forEach(b=>b.hidden=mode==='friend'?b.dataset.qopp!=='friend':b.dataset.qopp==='friend');
  if(mode==='friend'){qOpp='friend';}else if(qOpp==='friend')qOpp='regular';
  qRender();$('dl-hub-dlg-title').textContent=mode==='friend'?'Play a friend':'Choose your opponent';
  if(!dlg.open)dlg.showModal();
 }
 function close(){if(dlg.open)dlg.close();}
 dlg.addEventListener('close',()=>{home.after(step);step.after(play);step.querySelectorAll('[data-qopp]').forEach(b=>b.hidden=false);step.hidden=false;});
 $('dl-hub-dlg-close').onclick=close;
 $('dl-hub-solo').onclick=()=>{climb=null;open('solo');};
 $('dl-hub-friend').onclick=()=>{climb=null;if(qFormat==='commander')open('friend');else{qOpp='friend';qRender();open('friend');}};
 $('dl-hub-packs').onclick=()=>window.dlShowTab&&dlShowTab('sets',true);
 $('dl-hub-mylist').onclick=()=>{qDeck='custom';qRender();window.dlShowTab&&dlShowTab('decks',true);setTimeout(()=>$('dl-list-0')?.focus(),60);};
 $('dl-hub-replays').onclick=()=>$('dl-rp-open')?.click();
 $('dl-hub-judge').onclick=()=>$('dl-judge-open')?.click();
 $('dl-hub-learn').onclick=()=>window.dlShowTab&&dlShowTab('learn',true);
 $('dl-hub-tourney').onclick=()=>{window.dlShowTab&&dlShowTab('decks',true);setTimeout(()=>$('dl-ghosts')?.scrollIntoView({behavior:'smooth',block:'start'}),60);};
 // A ladder act: same flow as Solo with the act's deck and level filled in. Playing starts at once.
 document.addEventListener('click',e=>{const a=e.target.closest('[data-hub-act]');if(!a||a.disabled)return;const act=HUB_ACTS[+a.dataset.hubAct];
  if(qFormat!=='standard'){qFormat='standard';}if(qDeck===act.deck||qDeck==='custom'&&!$('dl-list-0').value.trim())qDeck=qHouse.find(d=>d.format==='standard'&&d.id!==act.deck).id;
  qOpp=act.skill;qRender();const sel=$('dl-q-oppdeck');sel.value=act.deck;climb={i:+a.dataset.hubAct,deck:act.deck};play.click();});
 // Starting from the pop-up closes it once the table opens.
 play.addEventListener('click',()=>{const wait=setInterval(()=>{if(state||!play.disabled){clearInterval(wait);if(state)close();}},200);});
 // A finished bot game that was a ladder act, won by you, opens the next act.
 let seen=null;setInterval(()=>{if(!climb||!state||state===seen||!state.result)return;seen=state;if(state.mode==='bot'&&state.result.winner===0){let done=[];try{done=JSON.parse(localStorage.getItem('dl-climb')||'[]');}catch(e){}if(!done.includes(climb.i))done.push(climb.i);try{localStorage.setItem('dl-climb',JSON.stringify(done));}catch(e){}}climb=null;paint();},1000);
 qRender();setInterval(()=>{if(!document.hidden)paint();},2000);
})();
`;
