// CARD ANIMATIONS (2026-12-27: "We need Better visuals and card animations."). After each table render this compares
// the new state with the last one and plays: a fly-in for each drawn card, a lunge for each new attacker, a shake when
// a player takes damage, a crumble where a creature died, and a foil shine on rare and mythic cards. Moving cards and
// the cast zoom are done by the page's render. Everything is skipped when the device asks for reduced motion.

// What changed between two snapshots; pure so it can be tested.
export function fxSnapshot(s) {
  return {
    hand: s.players.map(p => (p.hand || []).map(c => c.id)),
    field: s.players.map(p => (p.field || []).map(c => c.id)),
    grave: s.players.map(p => (p.graveyard || []).map(c => c.id)),
    life: s.players.map(p => p.life),
    attackers: [...(s.attackers || [])],
  };
}
export function fxChanges(prev, next) {
  const out = { drawn: [], attacking: [], hurt: [], died: [] };
  if (!prev || prev.life.length !== next.life.length) return out;
  next.hand.forEach((ids, p) => { const was = new Set([...prev.hand[p], ...prev.field[p]]); for (const id of ids) if (!was.has(id)) out.drawn.push({ id, p }); });
  const was = new Set(prev.attackers);
  for (const id of next.attackers) if (!was.has(id)) out.attacking.push(id);
  next.life.forEach((l, p) => { if (l < prev.life[p]) out.hurt.push({ p, by: prev.life[p] - l }); });
  next.grave.forEach((ids, p) => { const onField = new Set(prev.field.flat()), before = new Set(prev.grave[p]); for (const id of ids) if (!before.has(id) && onField.has(id)) out.died.push({ id, p }); });
  return out;
}

export const fxStyles = String.raw`
.dl-card.dl-foil{overflow:hidden}
.dl-shine{position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.0) 38%,rgba(255,240,200,.38) 46%,rgba(160,220,255,.3) 52%,rgba(255,255,255,0) 60%,transparent 70%);background-size:250% 100%;background-position:120% 0;mix-blend-mode:screen;animation:dl-shine 4.5s ease-in-out infinite}
.dl-card.dl-foil.mythic .dl-shine{background-image:linear-gradient(115deg,transparent 30%,rgba(255,170,90,.35) 44%,rgba(255,230,140,.42) 50%,rgba(255,120,80,.3) 56%,transparent 70%)}
@keyframes dl-shine{0%,55%{background-position:120% 0}100%{background-position:-120% 0}}
.dl-crumble{position:fixed;z-index:2147483000;pointer-events:none;border-radius:6px;background-size:cover;background-position:center;box-shadow:0 0 18px rgba(255,90,60,.5)}
.dl-crumble i{position:absolute;width:25%;height:25%;background-repeat:no-repeat}
.dl-dmg{position:fixed;z-index:2147483001;pointer-events:none;font:900 28px/1 system-ui,sans-serif;color:#ff6b5c;text-shadow:0 2px 0 #000,0 0 12px rgba(255,80,60,.8)}
@media(prefers-reduced-motion:reduce){.dl-shine{animation:none;background-position:50% 0;opacity:.5}}
`;

export const fxClient = [fxSnapshot, fxChanges].map(f => f.toString()).join('\n') + String.raw`
let fxPrev=null,fxGame=null;
function deckLabFx(s,oldRects){
 if(!s?.players)return;
 const find=id=>{for(const p of s.players)for(const z of ['field','hand','graveyard','exile'])for(const c of p[z]||[])if(c.id===id)return c;return null;};
 // Foil shine on rares and mythics (static when motion is reduced).
 for(const el of document.querySelectorAll('#dl-match .dl-card[data-card]')){const c=find(el.dataset.card),r=c?.rarity||'';if(/^(rare|mythic)$/.test(r)&&!el.querySelector('.dl-shine')){el.classList.add('dl-foil');if(r==='mythic')el.classList.add('mythic');el.insertAdjacentHTML('beforeend','<i class="dl-shine" aria-hidden="true"></i>');}}
 const snap=fxSnapshot(s),same=fxGame===state;fxGame=state;
 const ch=same?fxChanges(fxPrev,snap):fxChanges(null,snap);fxPrev=snap;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const el=id=>document.querySelector('#dl-match [data-card="'+CSS.escape(id)+'"]');
 // Draw: the card flies in from the library side, one after another.
 ch.drawn.filter(d=>!oldRects.has(d.id)).forEach((d,i)=>{const e=el(d.id);if(!e)return;e.animate([{transform:'translate('+(d.p?-140:160)+'px,'+(d.p?-120:-180)+'px) rotate('+(d.p?-14:18)+'deg) scale(.5)',opacity:0},{offset:.7,transform:'translate(0,-10px) rotate(-2deg) scale(1.04)',opacity:1},{transform:'none',opacity:1}],{duration:520,delay:i*110,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});});
 // Attack: each new attacker lunges toward the other side and back.
 ch.attacking.forEach((id,i)=>{const e=el(id);if(!e)return;const mine=s.players[0].field.some(c=>c.id===id),dy=mine?-34:34;e.animate([{transform:'none'},{offset:.45,transform:'translateY('+dy+'px) scale(1.1) rotate('+(mine?-3:3)+'deg)',filter:'drop-shadow(0 0 10px rgba(255,120,80,.9))'},{transform:'none'}],{duration:480,delay:i*70,easing:'ease-in-out'});});
 // Damage: the life total shakes and the number floats up.
 for(const h of ch.hurt){const life=document.querySelector('#dl-match .dl-life[data-player="'+h.p+'"]');if(!life)continue;const side=life.closest('[data-zones]')||life.closest('.dl-side-header')||life.parentElement;
  side.animate([{transform:'none'},{transform:'translateX(-7px)'},{transform:'translateX(6px)'},{transform:'translateX(-4px)'},{transform:'translateX(2px)'},{transform:'none'}],{duration:380,easing:'ease-out'});
  const r=life.getBoundingClientRect(),n=document.createElement('div');n.className='dl-dmg';n.textContent='−'+h.by;n.style.left=(r.left+r.width/2-14)+'px';n.style.top=(r.top-6)+'px';document.body.appendChild(n);
  n.animate([{transform:'translateY(0) scale(.6)',opacity:0},{offset:.2,transform:'translateY(-10px) scale(1.2)',opacity:1},{transform:'translateY(-46px) scale(1)',opacity:0}],{duration:900,easing:'ease-out'}).finished.then(()=>n.remove(),()=>n.remove());}
 // Death: where the creature stood, it cracks into pieces that fall and fade.
 for(const d of ch.died){const r=oldRects.get(d.id),c=find(d.id);if(!r||!c||r.width<10)continue;const url=typeof image==='function'?image(c):'';const box=document.createElement('div');box.className='dl-crumble';Object.assign(box.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',backgroundColor:'#2a2f36'});
  document.body.appendChild(box);box.style.backgroundColor='transparent';
  const parts=[];for(let y=0;y<4;y++)for(let x=0;x<4;x++){const i=document.createElement('i');Object.assign(i.style,{left:x*25+'%',top:y*25+'%',backgroundImage:url?'url("'+url.replace(/"/g,'')+'")':'none',backgroundColor:url?'transparent':'#3a414b',backgroundPosition:(x*100/3)+'% '+(y*100/3)+'%',backgroundSize:'400% 400%'});box.appendChild(i);
   const k=x*7+y*13;parts.push(i.animate([{transform:'none',opacity:1},{offset:.25,transform:'translate('+((x-1.5)*3)+'px,'+((y-1.5)*3)+'px)',opacity:1,filter:'brightness(1.6) sepia(.6)'},{transform:'translate('+((x-1.5)*(10+k%9))+'px,'+(50+y*14+k%23)+'px) rotate('+((k%2?1:-1)*(20+k%40))+'deg) scale(.6)',opacity:0}],{duration:900,delay:(3-y)*40,easing:'cubic-bezier(.4,0,.8,.6)',fill:'forwards'}));}
  Promise.allSettled(parts.map(a=>a.finished)).then(()=>box.remove());setTimeout(()=>box.remove(),1600);}
}
`;
