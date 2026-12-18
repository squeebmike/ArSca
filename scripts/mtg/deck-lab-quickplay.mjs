// Deck Lab quick play (2026-12-18): the whole setup in three taps, like a game client.
// 1. Standard or Commander. 2. Tap your deck. 3. Tap your opponent (four bot levels or a friend online). Play.
// Everything still runs through the normal load/start/room code, so every game is rules-checked.
// The detailed setup (paste a list, other formats, deck builder) stays available under "Use your own decklist".
import {houseDecks} from './deck-lab-house-decks.mjs';


export const quickPlayStyles=`
.dl .dl-quick{background:linear-gradient(160deg,#1c2e3a,#13202a);border:1px solid #2c4252;border-radius:18px;padding:18px;margin:18px 0}
.dl .dl-quick h2{font-size:17px;margin:0 0 10px;letter-spacing:.02em}
.dl .dl-q-step{margin-bottom:16px}
.dl .dl-seg{display:flex;gap:8px}
.dl .dl-seg button{flex:1;padding:10px 12px;font-weight:700;min-height:48px;border-radius:12px;border:1px solid #33505f;background:#182630;color:#eef4f4}
.dl .dl-q-tile{min-height:44px;border-radius:12px;border:1px solid #33505f;background:#182630;color:#eef4f4;cursor:pointer;text-align:left;padding:12px;display:flex;flex-direction:column;gap:4px;margin:0}
.dl .dl-seg button[aria-pressed="true"],.dl .dl-q-tile[aria-pressed="true"]{border-color:var(--dl-gold,#efc379);box-shadow:0 0 0 2px var(--dl-gold,#efc379) inset;background:#24384a}
.dl .dl-q-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}
.dl .dl-q-tile strong{font-size:15px}
.dl .dl-q-tile small{color:#b9c9cf;font-size:12.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dl .dl-q-meta{font-size:12px;color:#9ee1db}
.dl .dl-pip{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:3px;border:1px solid #0006;vertical-align:-1px}
.dl .dl-q-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px}
.dl .dl-q-row select{min-height:44px}
.dl .dl-q-play{display:block;width:100%;max-width:420px;min-height:58px;font-size:20px;font-weight:800;border-radius:14px;border:0;background:var(--dl-gold,#efc379);color:#1b1408;cursor:pointer;margin:6px auto 0;box-shadow:0 6px 18px #0008}
.dl .dl-q-play:disabled{opacity:.6;cursor:progress}
.dl .dl-q-invite{margin-top:12px;padding:12px;border-radius:12px;background:#0f1a22;border:1px dashed #3d5a6b}
.dl .dl-q-invite textarea{width:100%;min-height:60px}
.dl .dl-q-guest{padding:12px;border-radius:12px;background:#2a3a20;border:1px solid #4d6b3a;margin-bottom:12px}
.dl .dl-advanced{margin-top:10px}
.dl .dl-advanced>summary{cursor:pointer;font-weight:700;padding:12px 0;min-height:44px}
#dl-q-status:empty{display:none}
@media (max-width:640px){
 .dl .dl-quick{padding:14px}
 .dl #dl-q-decks{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:10px;padding-bottom:6px;margin:0 -14px;padding-left:14px;padding-right:14px}
 .dl #dl-q-decks .dl-q-tile{flex:0 0 72%;scroll-snap-align:start}
 .dl .dl-q-opp{grid-template-columns:1fr 1fr}
 .dl .dl-q-opp .dl-q-tile small{-webkit-line-clamp:2}
 .dl .dl-q-play{position:sticky;bottom:10px;z-index:5;max-width:none}
}
`;

const levels=[['learner','Beginner','Simple, honest plays. Good for learning a deck.'],['regular','Medium','Trades creatures and uses removal.'],['practiced','Hard','Protects its threats and attacks smart.'],['elite','Elite','Thinks ahead in simulated games. Never sees your hand.']];
export const quickPlayHtml=`<section id="dl-quick" class="dl-quick" aria-label="Play a game">
<div id="dl-q-guest" class="dl-q-guest" hidden><strong>You’re invited to a game.</strong> Pick your deck below, then press Join game.</div>
<div class="dl-q-step"><h2>1 · Format</h2><div class="dl-seg" role="group" aria-label="Format"><button type="button" data-qformat="standard" aria-pressed="true">Standard · 60 cards</button><button type="button" data-qformat="commander" aria-pressed="false">Commander · 100 cards</button></div></div>
<div class="dl-q-step"><h2>2 · Your deck <small class="dl-note">swipe for more</small></h2><div id="dl-q-decks" class="dl-q-grid"></div></div>
<div class="dl-q-step" id="dl-q-opp-step"><h2>3 · Opponent</h2><div class="dl-q-grid dl-q-opp">${levels.map(([v,name,about])=>`<button type="button" class="dl-q-tile" data-qopp="${v}" aria-pressed="${v==='regular'}"><strong>${name}</strong><small>${about}</small></button>`).join('')}<button type="button" class="dl-q-tile" data-qopp="friend" aria-pressed="false"><strong>A friend online</strong><small>Get a link to text them. Each of you plays from your own phone.</small></button></div>
<div class="dl-q-row" id="dl-q-botdeck"><label>Their deck <select id="dl-q-oppdeck"></select></label></div>
<div class="dl-q-row" id="dl-q-pod" hidden><label>Players <select id="dl-q-players"><option value="2">2 players</option><option value="3">3 players</option><option value="4">4 players</option><option value="5">5 players</option><option value="6">6 players</option><option value="8">8 players</option></select></label></div></div>
<button type="button" id="dl-q-play" class="dl-q-play">Play</button>
<p id="dl-q-status" class="dl-status" role="status" aria-live="polite"></p>
<div id="dl-q-invite" class="dl-q-invite" hidden><strong>Send this link to your friend.</strong> The game starts as soon as they pick their deck. Keep this page open.<textarea id="dl-q-link" readonly></textarea><div class="dl-q-row"><button type="button" id="dl-q-share" class="primary">Share link</button><button type="button" id="dl-q-copy">Copy link</button></div></div>
<p class="dl-note">Every game follows the rules: mana, turns, priority and the stack, like Arena.</p>
</section>`;

export const quickPlayClient=String.raw`
const qHouse=${JSON.stringify(houseDecks.map(d=>({id:d.id,format:d.format,name:d.name,colors:d.colors,commander:d.commander,flavor:d.flavor})))};
const qPip=c=>({W:'#f4ecd0',U:'#4f8fd6',B:'#5b4a5e',R:'#d9573f',G:'#3f9a5b'}[c]||'#999');
const qPips=colors=>[...String(colors||'')].map(c=>'<i class="dl-pip" style="background:'+qPip(c)+'" aria-hidden="true"></i>').join('');
const qText=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let qFormat='standard',qDeck=null,qOpp='regular';
function qRender(){
 document.querySelectorAll('[data-qformat]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.qformat===qFormat)));
 const list=qHouse.filter(d=>d.format===qFormat);if(!qDeck||qDeck!=='custom'&&!list.some(d=>d.id===qDeck))qDeck=list[0]?.id||'custom';
 $('dl-q-decks').innerHTML=list.map(d=>'<button type="button" class="dl-q-tile" data-qdeck="'+d.id+'" aria-pressed="'+(qDeck===d.id)+'"><strong>'+qPips(d.colors)+qText(d.name)+'</strong>'+(d.commander?'<span class="dl-q-meta">'+qText(d.commander)+'</span>':'')+'<small>'+qText(d.flavor)+'</small></button>').join('')
  +'<button type="button" class="dl-q-tile" data-qdeck="custom" aria-pressed="'+(qDeck==='custom')+'"><strong>My own decklist</strong><small>Paste a list or import from Arena, Moxfield or Archidekt below.</small></button>';
 const opp=$('dl-q-oppdeck'),keep=opp.value;opp.innerHTML='<option value="random">Random house deck</option>'+list.map(d=>'<option value="'+d.id+'">'+qText(d.name)+'</option>').join('');if([...opp.options].some(o=>o.value===keep))opp.value=keep;
 document.querySelectorAll('[data-qopp]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.qopp===qOpp)));
 $('dl-q-botdeck').hidden=qOpp==='friend';$('dl-q-pod').hidden=qOpp!=='friend'||qFormat!=='commander';
 qGuest();
}
// Invited players skip the opponent step; this only flips labels, so taps are never interrupted.
function qGuest(){const guest=typeof online!=='undefined'&&online&&online.seat>0&&!state;$('dl-q-guest').hidden=!guest;$('dl-q-opp-step').hidden=!!guest;$('dl-q-play').textContent=guest?'Join game':qOpp==='friend'?'Create game link':'Play';
 if(guest){const f=$('dl-format').value;if(f==='standard'||f==='commander'){if(qFormat!==f){qFormat=f;qRender();}}}}
function qStatus(t){$('dl-q-status').textContent=t;}
function qPick(){const list=qHouse.filter(d=>d.format===qFormat&&d.id!==qDeck),v=$('dl-q-oppdeck').value;if(v!=='random')return v;const n=new Uint32Array(1);crypto.getRandomValues(n);return list[n[0]%list.length].id;}
function qUse(p,id){$('dl-preset-'+p).value='house:'+id;document.querySelector('[data-preset="'+p+'"]').click();}
async function qLoad(p){await load(p);if(!decks[p])throw Error(($('dl-summary-'+p)?.textContent||'That deck could not be loaded.').trim());}
document.addEventListener('click',e=>{
 const f=e.target.closest('[data-qformat]');if(f){qFormat=f.dataset.qformat;qRender();return;}
 const d=e.target.closest('[data-qdeck]');if(d){qDeck=d.dataset.qdeck;qRender();if(qDeck==='custom'){$('dl-advanced').open=true;$('dl-list-0').scrollIntoView({behavior:'smooth',block:'center'});$('dl-list-0').focus({preventScroll:true});}return;}
 const o=e.target.closest('[data-qopp]');if(o){qOpp=o.dataset.qopp;qRender();}
});
$('dl-q-play').onclick=async()=>{
 const btn=$('dl-q-play');if(btn.disabled)return;btn.disabled=true;$('dl-q-invite').hidden=true;
 try{
  const guest=typeof online!=='undefined'&&online&&online.seat>0&&!state;
  if(!guest&&online)throw Error('You are already in an online room. Leave it first (Decks & room).');
  if(!guest&&$('dl-format').value!==qFormat){$('dl-format').value=qFormat;$('dl-format').dispatchEvent(new Event('change',{bubbles:true}));}
  if(qDeck==='custom'&&!$('dl-list-0').value.trim()){$('dl-advanced').open=true;$('dl-list-0').focus();throw Error('Paste your decklist first, then press Play.');}
  if(qDeck!=='custom')qUse(0,qDeck);
  qStatus('Loading your deck…');await qLoad(0);
  if(guest){qStatus('Joining…');$('dl-upload-room').click();qStatus('Joined. The game starts when everyone has picked a deck.');return;}
  if(qOpp==='friend'){
   $('dl-room-capacity').value=qFormat==='commander'?$('dl-q-players').value:'2';
   qStatus('Creating your game…');$('dl-create-room').click();
   for(let i=0;i<60&&!$('dl-invite-link').value;i++)await new Promise(r=>setTimeout(r,250));
   if(!$('dl-invite-link').value)throw Error($('dl-room-status').textContent||'Could not create the game. Are you signed in to My Pocket?');
   $('dl-q-link').value=$('dl-invite-link').value;$('dl-q-invite').hidden=false;$('dl-q-share').hidden=!navigator.share;qStatus('Game created. Waiting for your friend.');return;
  }
  qUse(1,qPick());qStatus('Loading their deck…');await qLoad(1);
  $('dl-skill').value=qOpp;$('dl-mode').value='bot';qStatus('');const was=state;start();if(state===was)qStatus($('dl-message').textContent);
 }catch(e){qStatus(e.message);}
 finally{btn.disabled=false;}
};
$('dl-q-share').onclick=()=>{navigator.share?.({title:'Play Magic with me',text:'Join my Deck Lab game:',url:$('dl-q-link').value.split('\n')[0]}).catch(()=>{});};
$('dl-q-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('dl-q-link').value);qStatus('Link copied.');}catch{$('dl-q-link').select();}};
qRender();setInterval(()=>{if(!document.hidden)qGuest();},1500);
`;
