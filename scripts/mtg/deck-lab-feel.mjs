// Deck Lab "feel" (2026-12-18): the Arena-style feedback a player reads at a glance.
//  1. Spotlight: when an opponent casts a spell (or a new permanent of theirs appears), the card shows big for a moment.
//  2. Damage and life pops: "-3" / "+2" float off life totals and creatures; a creature that dies flashes where it was.
//  3. Graveyard / exile viewer: tap "Grave N / Exile N" for big, swipeable cards (tap one to use or target it).
//  4. Turn buzz: in bot games the phone buzzes when your turn starts and when you're attacked.
// It hooks render() the same way the mobile module does and only reads state; it never changes the game.

export const feelStyles = `
#dl-spot{position:fixed;left:50%;top:50%;z-index:2147483100;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(.85);transition:opacity .18s,transform .18s;text-align:center}
#dl-spot.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
#dl-spot .dl-spot-label{display:inline-block;margin:0 0 8px;padding:5px 12px;border-radius:999px;background:#0b1820ee;border:1px solid #9ec3d6;color:#eef4f6;font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.02em;white-space:nowrap;max-width:88vw;overflow:hidden;text-overflow:ellipsis}
#dl-spot .dl-spot-card{height:min(56vh,420px);aspect-ratio:5/7;margin:0 auto;border-radius:4.5%;overflow:hidden;box-shadow:0 0 0 200vmax #040a0e8c,0 18px 50px #000;background:#1d2c35}
#dl-spot .dl-spot-card img{width:100%;height:100%;object-fit:cover;display:block}
#dl-spot .dl-spot-text{padding:12px;color:#eef4f6;font:13px/1.35 system-ui,sans-serif;text-align:left;white-space:pre-wrap;height:100%;overflow:hidden}
#dl-spot .dl-spot-text b{display:block;font-size:16px;margin:0 0 6px}
.dl-pop{position:fixed;z-index:2147483050;pointer-events:none;font:900 22px/1 system-ui,sans-serif;color:#ff6b5c;text-shadow:0 2px 0 #000,0 0 10px #000;transform:translate(-50%,-50%);animation:dl-pop 1.15s ease-out forwards}
.dl-pop.up{color:#7ee08f}
@keyframes dl-pop{0%{opacity:0;transform:translate(-50%,-30%) scale(.6)}15%{opacity:1;transform:translate(-50%,-60%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-180%) scale(1)}}
.dl-ghost{position:fixed;z-index:2147483040;pointer-events:none;border-radius:6px;box-shadow:0 0 0 3px #ff6b5c,0 0 24px 6px #ff6b5ccc;background:#ff6b5c33;animation:dl-ghost .7s ease-out forwards}
@keyframes dl-ghost{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.6) rotate(-8deg)}}
.dl-zones{width:min(560px,96vw);max-height:92dvh;padding:12px 0 14px;border:1px solid #48636a;border-radius:16px;background:#0f1d25;color:#eef4f6}
.dl-zones::backdrop{background:#040a0ecc}
.dl-zones header{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:0 14px 10px}
.dl-zones header strong{flex:1 1 100%;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dl-zones-close{margin-left:auto}
.dl-zones header button{min-height:40px;padding:6px 12px}
.dl-zones header button[aria-pressed="true"]{background:var(--wo-button,#efc379);color:#11181d;border-color:var(--wo-button,#efc379)}
.dl-zone-strip{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 14px 10px;min-height:120px;align-items:flex-start}
.dl-zone-strip button{flex:0 0 auto;width:min(62vw,250px,calc((92dvh - 130px) * .714));aspect-ratio:5/7;padding:0;border-radius:4.5%;overflow:hidden;scroll-snap-align:center;background:#1d2c35;border:1px solid #48636a;position:relative}
.dl-zone-strip button img{width:100%;height:100%;object-fit:cover;display:block}
.dl-zone-strip button span{position:absolute;left:0;right:0;bottom:0;padding:4px 6px;font:700 12px/1.2 system-ui,sans-serif;color:#fff;background:linear-gradient(transparent,#000d 35%);text-align:left}
.dl-zone-strip button[data-ok="true"]{box-shadow:0 0 0 3px #67d6c8}
.dl-zone-empty{padding:30px 14px;color:#89a1ac;text-align:center;width:100%}
.dl-zones p{margin:0;padding:0 14px;color:#89a1ac;font-size:12px}
@media(orientation:landscape) and (max-height:600px){.dl-zones p{display:none}.dl-zones header{flex-wrap:nowrap}.dl-zones header strong{flex:1 1 auto}}
@media(prefers-reduced-motion:reduce){#dl-spot{transition:none}.dl-pop,.dl-ghost{animation-duration:.01s}}
`;

export const feelHtml = `<div id="dl-spot" aria-live="polite"></div><dialog id="dl-zones" class="dl-zones" aria-label="Graveyard and exile"><header><strong id="dl-zones-title">Graveyard</strong><button type="button" data-zone-tab="graveyard">Graveyard</button><button type="button" data-zone-tab="exile">Exile</button><button type="button" id="dl-zones-close">Close</button></header><div id="dl-zones-strip" class="dl-zone-strip"></div><p>Swipe through the cards. Tap one to use it or choose it as a target.</p></dialog>`;

export const feelClient = String.raw`
// ---- Feel: spotlight, pops, death flashes, zone viewer, turn buzz --------------------------------------------
let feelPrev=null,feelSpotQueue=[],feelSpotBusy=false,feelZone={p:0,zone:'graveyard'};
function feelName(p){if(p===0)return 'You';const n=(typeof online!=='undefined'&&online?.names)||[];return n[p]||(p===1&&$('dl-name-1')?.value)||'Opponent';}
function feelSnapshot(){
 const s=state;if(!s)return null;
 const rects={};document.querySelectorAll('#dl-match [data-card]').forEach(el=>{const r=el.getBoundingClientRect();if(r.width)rects[el.dataset.card]={x:r.left,y:r.top,w:r.width,h:r.height};});
 return {decisions:s.decisions||0,active:s.active,phase:s.phase,life:s.players.map(x=>x.life),
  field:new Map(s.players.flatMap((x,p)=>x.field.map(c=>[c.id,{p,damage:c.damage||0,land:Engine.isLand(c)}]))),
  stack:new Set(s.stack.map(t=>t.card?.id+'|'+(t.ability?'a':'s'))),rects};
}
function feelPop(el,text,up){if(!el)return;const r=el.getBoundingClientRect();if(!r.width)return;const d=document.createElement('div');d.className='dl-pop'+(up?' up':'');d.textContent=text;d.style.left=(r.left+r.width/2)+'px';d.style.top=(r.top+r.height/2)+'px';document.body.append(d);setTimeout(()=>d.remove(),1300);}
function feelSpotShow(){
 if(feelSpotBusy||!feelSpotQueue.length)return;feelSpotBusy=true;
 const {c,label}=feelSpotQueue.shift(),spot=$('dl-spot'),img=image(c);
 spot.innerHTML='<div class="dl-spot-label">'+esc(label)+'</div><div class="dl-spot-card">'+(img?'<img src="'+esc(img)+'" alt="'+esc(c.name)+'">':'<div class="dl-spot-text"><b>'+esc(c.name)+'</b>'+esc([c.mana_cost,c.type_line].filter(Boolean).join(' · '))+'\n\n'+esc(c.oracle_text||c.card_faces?.map(f=>f.oracle_text).join('\n')||'')+'</div>')+'</div>';
 void spot.offsetWidth;spot.classList.add('on');
 setTimeout(()=>{spot.classList.remove('on');setTimeout(()=>{feelSpotBusy=false;feelSpotShow();},220);},1500);
}
function feelAfter(){
 const s=state;
 if(!s||$('dl-match').hidden){feelPrev=null;return;}
 const prev=feelPrev,now=feelSnapshot();feelPrev=now;
 // A new game or an undo goes backwards: just remember the board.
 if(!prev||now.decisions<prev.decisions||s.phase==='opening')return;
 // 1. Spotlight what the other side just put on the stack (or straight onto the battlefield).
 const seen=new Set();
 s.stack.forEach(t=>{const key=t.card?.id+'|'+(t.ability?'a':'s');if(!t.card||t.controller===0||prev.stack.has(key))return;seen.add(t.card.id);
  feelSpotQueue.push({c:t.card,label:feelName(t.controller)+(t.ability?' · ability: ':' casts ')+t.card.name});});
 s.players.forEach((x,p)=>{if(p===0)return;x.field.forEach(c=>{if(prev.field.has(c.id)||seen.has(c.id)||Engine.isLand(c)||c.isToken)return;
  if([...prev.stack].some(k=>k.startsWith(c.id+'|')))return;feelSpotQueue.push({c,label:feelName(p)+' · '+c.name});});});
 if(feelSpotQueue.length>3)feelSpotQueue=feelSpotQueue.slice(-3);feelSpotShow();
 // 2. Life and damage pops.
 s.players.forEach((x,p)=>{const d=x.life-(prev.life[p]??x.life);if(d)feelPop(document.querySelector('#dl-match .dl-life[data-player="'+p+'"]'),(d>0?'+':'−')+Math.abs(d),d>0);});
 s.players.forEach(x=>x.field.forEach(c=>{const before=prev.field.get(c.id);const d=(c.damage||0)-(before?.damage||0);if(before&&d>0)feelPop(document.querySelector('#dl-match [data-card="'+c.id+'"]'),'−'+d,false);}));
 // 3. A permanent that left the battlefield for a graveyard or exile flashes where it stood.
 const onField=new Set(s.players.flatMap(x=>x.field.map(c=>c.id)));
 const gone=new Set(s.players.flatMap(x=>[...x.graveyard,...x.exile].map(c=>c.id)));
 prev.field.forEach((v,id)=>{if(onField.has(id)||!gone.has(id)||v.land)return;const r=prev.rects[id];if(!r)return;
  const g=document.createElement('div');g.className='dl-ghost';Object.assign(g.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});document.body.append(g);setTimeout(()=>g.remove(),800);});
 // 4. Turn buzz in bot games (online rooms already buzz on your move).
 if(s.mode==='bot'&&!s.result&&navigator.vibrate){
  try{if(prev.active!==0&&s.active===0)navigator.vibrate(45);else if(s.active!==0&&s.phase==='block'&&prev.phase!=='block'&&s.attackers?.length)navigator.vibrate([35,60,35]);}catch{}
 }
}
const feelBaseRender=render;
render=function(){const out=feelBaseRender.apply(this,arguments);try{feelAfter();}catch(e){}return out;};

// Graveyard / exile viewer.
function feelZones(){
 const x=state?.players?.[feelZone.p];if(!x)return;const list=x[feelZone.zone]||[];
 $('dl-zones-title').textContent=(feelZone.p===0?'Your':feelName(feelZone.p)+'’s')+' '+(feelZone.zone==='graveyard'?'graveyard':'exile')+' · '+list.length;
 document.querySelectorAll('[data-zone-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zoneTab===feelZone.zone)));
 $('dl-zones-strip').innerHTML=list.length?list.slice().reverse().map(c=>{const hidden=!state.result&&(c.hiddenExile||c.exilePermission?.hidden&&c.exilePermission.seat!==0);const shown=hidden?{name:'Face-down exiled card'}:c,img=hidden?null:image(c);
  const ok=!hidden&&((typeof targetsNow==='function'&&(intent||pendingTarget())&&targetsNow().includes(c.id))||feelZone.p===0&&canPlay(c,0,feelZone.zone));
  return '<button type="button" data-zone-card="'+esc(c.id)+'" data-ok="'+ok+'">'+(img?'<img loading="lazy" src="'+esc(img)+'" alt="">':'')+'<span>'+esc(shown.name)+'</span></button>';}).join(''):'<div class="dl-zone-empty">Nothing here yet.</div>';
}
document.addEventListener('click',e=>{
 const sum=e.target.closest('#dl-match .dl-side-meta summary[data-zones]');
 if(sum){e.preventDefault();e.stopPropagation();feelZone={p:Number(sum.dataset.zones)||0,zone:'graveyard'};const x=state?.players?.[feelZone.p];if(x&&!x.graveyard.length&&x.exile.length)feelZone.zone='exile';feelZones();if(!$('dl-zones').open)$('dl-zones').showModal();return;}
 const tab=e.target.closest('[data-zone-tab]');if(tab){feelZone.zone=tab.dataset.zoneTab;feelZones();return;}
 if(e.target.closest('#dl-zones-close')){$('dl-zones').close();return;}
 const card=e.target.closest('[data-zone-card]');
 if(card){const found=locate(card.dataset.zoneCard);$('dl-zones').close();if(found)interactCard(found.c,found);return;}
},true);
$('dl-zones').addEventListener('click',e=>{if(e.target===$('dl-zones'))$('dl-zones').close();});
`;
