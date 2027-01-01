// TABLE POLISH (2026-12-04: "This should feel polished and play just like mtg Arena"): the things that make a
// digital table feel quick, in Deck Lab's own look --
//  * one tap casts: mana taps itself (AUTO-TAP MANA, on by default); a spell that needs a target casts the moment you
//    tap the target,
//  * the game moves on by itself through steps where you have nothing to do (AUTO-PASS, on by default; it stops
//    whenever you could play a card, attack or block -- an instant only stops it when a spell is on the stack, in
//    combat or in your main phase -- and Undo pauses it until you act again),
//  * hover a card (or press and hold on a phone) to see it big,
//  * drag a card from your hand up onto the battlefield to play it,
//  * cards fly in when they enter the battlefield, and a banner says whose turn it is.
// Only the automated table (vs the practice opponent) auto-passes; the freeform table is unchanged.

export const polishStyles = String.raw`
.dl-toggles{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}.dl-toggles label{display:flex!important;gap:6px;align-items:center;margin:0!important;font-weight:600!important;cursor:pointer}.dl-toggles input{width:18px!important;min-height:18px!important;height:18px;padding:0!important;accent-color:var(--wo-button,#efc379)}
#dl-zoom{position:fixed;z-index:2147483000;pointer-events:none;width:min(300px,62vw);opacity:0;transform:scale(.94);transition:opacity .12s,transform .12s;filter:drop-shadow(0 14px 30px #000c)}#dl-zoom.on{opacity:1;transform:none}#dl-zoom img{width:100%;border-radius:14px;display:block}#dl-zoom .dl-zoom-text{background:#152733;border:1px solid #6b8290;border-radius:14px;padding:14px;color:#fff;font-size:14px;line-height:1.45;white-space:pre-line}#dl-zoom .dl-zoom-text b{display:block;font-size:17px;margin-bottom:4px}
@media(hover:hover){.dl-match .dl-peek{opacity:0;transition:opacity .15s}.dl-match .dl-cardwrap:hover .dl-peek,.dl-match .dl-peek:focus-visible{opacity:1}}
.dl-hand-ghost{position:fixed;z-index:55;width:92px;pointer-events:none;transform:rotate(-4deg) scale(1.08);filter:drop-shadow(0 12px 22px #000b);opacity:.95}.dl-hand-ghost img{width:100%;border-radius:8px}.dl-drop-ready #dl-human .dl-creatures,.dl-drop-ready #dl-human .dl-lands{outline:2px dashed var(--wo-button,#efc379);outline-offset:-4px;border-radius:12px}
#dl-banner{position:fixed;left:50%;top:38%;z-index:58;transform:translate(-50%,-50%);pointer-events:none;font-weight:850;letter-spacing:.12em;text-transform:uppercase;font-size:clamp(22px,5vw,44px);color:var(--wo-on-button,#17232d);background:linear-gradient(90deg,transparent,#efc379 18%,#efc379 82%,transparent);padding:14px 22vw;white-space:nowrap;opacity:0}#dl-banner.them{background:linear-gradient(90deg,transparent,#9ec3d6 18%,#9ec3d6 82%,transparent)}#dl-banner.on{animation:dl-banner 1.4s ease forwards}
@keyframes dl-banner{0%{opacity:0;transform:translate(-50%,-50%) scaleX(.6)}15%{opacity:1;transform:translate(-50%,-50%) scaleX(1)}75%{opacity:1}100%{opacity:0}}
.dl-controls .dl-primary{min-height:52px!important;font-size:17px!important;letter-spacing:.02em}.dl-autopassing .dl-controls .dl-primary{animation:dl-pulse 1s ease infinite}@keyframes dl-pulse{50%{filter:brightness(1.2)}}
@media(prefers-reduced-motion:reduce){#dl-banner.on{animation:none}#dl-zoom{transition:none}}
`;

export const polishHtml = `<div class="dl-toggles" aria-label="Play options"><label><input type="checkbox" id="dl-autopay" checked> Auto-tap mana</label><label><input type="checkbox" id="dl-autopass" checked> Auto-pass when I can’t play</label><label><input type="checkbox" id="dl-stopend" checked> Stop at their end step if I can respond</label></div>`;

export const polishClient = String.raw`
const polishPref=(k,d)=>{try{const v=localStorage.getItem('mp-deck-lab-'+k);return v==null?d:v==='1';}catch{return d;}};
const autoPayOn=()=>$('dl-autopay')?$('dl-autopay').checked:true,autoPassOn=()=>$('dl-autopass')?$('dl-autopass').checked:true,stopEndOn=()=>$('dl-stopend')?$('dl-stopend').checked:true;
for(const [id,k] of [['dl-autopay','autopay'],['dl-autopass','autopass'],['dl-stopend','stopend']]){const el=$(id);if(!el)continue;el.checked=polishPref(k,true);el.addEventListener('change',()=>{try{localStorage.setItem('mp-deck-lab-'+k,el.checked?'1':'0');}catch{}autoHold=false;if(state)render();});}
let autoTimer=0,autoHold=false,lastActiveSeen=null,polishVersion=0;
// AUTO-PASS: the one move that's forced, or null when the player has a real choice.
function autoStep(){
 const s=state;if(!s||!['bot','remote-rules'].includes(s.mode)||s.result||s.pending||intent||autoHold||!autoPassOn()||$('dl-inspect').open||$('dl-match').hidden)return null;
 const mine=s.players[ME];
 if(s.phase==='attack'&&s.active===ME)return mine.field.some(c=>s.players.some((y,j)=>j!==ME&&!y.eliminated&&Engine.canAttack(c,y,s)))?null:()=>Engine.attack(s,ME,[]);
 if(s.phase==='block'&&s.active!==ME&&s.players.length===2)return mine.field.some(c=>Engine.isCreature(c)&&!c.tapped&&state.attackers.some(id=>{const a=state.players[s.active].field.find(x=>x.id===id);return a&&Engine.canBlock(c,a);}))?null:()=>Engine.block(s,ME,{});
 if(s.priority!==ME||['opening','discard','attack','block'].includes(s.phase))return null;
 // Holding only instants doesn't stop every step: stop when a spell is on the stack, in combat, or in your main phase.
 if([...mine.hand,...mine.commandZone].some(c=>Engine.support(c).ninjutsu&&Engine.ninjutsuChoices(s,ME,c).length))return null;
 if([...mine.hand,...mine.commandZone,...mine.exile].some(c=>Engine.support(c).conceal&&Engine.canCastFaceDown(s,ME,c))||
   mine.field.some(c=>c.faceDown&&Engine.turnUpCost(s,ME,c)))return null;
 if(mine.graveyard.some(c=>graveCastLabels.some(([grave])=>{
  const view=Engine.graveCasting(s,ME,c,grave);return view&&canPlay(view,ME,'graveyard',{grave});
 })))return null;
 const playable=mine.hand.filter(c=>canPlay(c,ME,'hand')||Engine.support(c).pitch&&canPlay(c,ME,'hand',{alt:'pitch'}));
 if(playable.length&&(s.stack.length||['attack-priority','block-priority','first-strike-priority'].includes(s.phase)||s.active===ME&&['main1','main2'].includes(s.phase)||playable.some(c=>{const x=Engine.support(c);return x.kind==='land'||!x.instant&&!x.flash;})))return null;
 // Your main phase also stops for a usable ability (a planeswalker's loyalty ability, say) or a card on an adventure.
 if(s.active===ME&&['main1','main2'].includes(s.phase)&&!s.stack.length&&(mine.field.some(c=>(Engine.support(c).abilities||[]).some((a,i)=>Engine.canActivate(s,ME,c,i))||s.phase==='main1'&&Engine.support(c).vehicle&&Engine.canCrew(s,ME,c))||mine.exile.some(c=>c.onAdventure&&canPlay(c,ME,'exile'))))return null;
 // Like Arena's end-of-turn stop: on the opponent's end step, stop if you hold an instant or an ability you can use.
 if(stopEndOn()&&s.active!==ME&&s.phase==='end'&&!s.stack.length&&(playable.length||mine.field.some(c=>canUseAbility(c))))return null;
 return ()=>Engine.pass(s,ME);
}
function afterRender(){
 clearTimeout(autoTimer);const step=autoStep();$('deck-lab').classList.toggle('dl-autopassing',!!step);
 if(step){const v=++polishVersion;autoTimer=setTimeout(()=>{if(v===polishVersion&&autoStep())act(step);},520);}
 // Whose turn: a banner when it changes hands.
 if(state&&state.phase!=='opening'&&!state.result&&lastActiveSeen!==null&&lastActiveSeen!==state.active&&state.players.length===2){const b=$('dl-banner');b.textContent=state.active===0?'Your turn':'Opponent’s turn';b.className=state.active===0?'':'them';void b.offsetWidth;b.classList.add('on');}
 if(state)lastActiveSeen=state.phase==='opening'?null:state.active;
}
// Undo pauses auto-pass (or it would play the undone step again) until the player acts.
document.addEventListener('click',e=>{if(e.target.closest('#dl-undo'))autoHold=true;else if(e.target.closest('#dl-match'))autoHold=false;},true);

// ZOOM: hover (or press and hold on a phone) for the big card.
const zoom=$('dl-zoom');let zoomTimer=0,zoomFor=null,holdUntil=0;
function showZoom(el,x,y){const found=locate(el.dataset.card);if(!found)return;const c=found.c,img=image(c);zoom.innerHTML=img?'<img src="'+esc(img)+'" alt="">':'<div class="dl-zoom-text"><b>'+esc(c.name)+'</b>'+esc([c.mana_cost,c.type_line].filter(Boolean).join(' · '))+'\n\n'+esc(c.oracle_text||c.card_faces?.map(f=>f.oracle_text).join('\n')||'')+(c.power!=null?'\n\n'+esc(c.power+'/'+c.toughness):'')+'</div>';
 const w=zoom.offsetWidth||300,h=w*1.4,left=x+w+24<innerWidth?x+20:Math.max(8,x-w-20),top=Math.min(innerHeight-h-8,Math.max(8,y-h/2));zoom.style.left=left+'px';zoom.style.top=top+'px';zoom.classList.add('on');zoomFor=el;}
function hideZoom(){clearTimeout(zoomTimer);zoom.classList.remove('on');zoomFor=null;}
document.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const el=e.target.closest('#dl-match [data-card],#dl-stack [data-card]');if(!el){if(zoomFor)hideZoom();return;}if(el===zoomFor)return;clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>showZoom(el,e.clientX,e.clientY),280);});
document.addEventListener('pointerout',e=>{if(e.pointerType==='mouse'&&!e.relatedTarget?.closest?.('#dl-match [data-card]'))hideZoom();});
let touchAt=null;
document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;const el=e.target.closest('#dl-match [data-card]');if(!el)return;const x=e.clientX,y=e.clientY;touchAt={x,y};clearTimeout(zoomTimer);zoomTimer=setTimeout(()=>{if(handDrag?.ghost)return;showZoom(el,x,y);},300);});
document.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'&&touchAt&&Math.hypot(e.clientX-touchAt.x,e.clientY-touchAt.y)>10)clearTimeout(zoomTimer);});
document.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')return;touchAt=null;clearTimeout(zoomTimer);if(zoom.classList.contains('on'))holdUntil=Date.now()+400;hideZoom();});
document.addEventListener('pointercancel',hideZoom);
document.addEventListener('click',e=>{if(Date.now()<holdUntil){holdUntil=0;e.preventDefault();e.stopImmediatePropagation();}else holdUntil=0;},true);

// DRAG TO PLAY (the automated table; the freeform table has its own drag).
let handDrag=null;
document.addEventListener('pointerdown',e=>{if(e.button!==0||!rulesTable()||state?.result)return;const el=e.target.closest('#dl-human .dl-own-hand [data-card]');if(!el||e.target.closest('[data-peek]'))return;const found=locate(el.dataset.card);if(!found||found.p!==0||found.zone!=='hand'||!canPlay(found.c,0,'hand'))return;handDrag={el,found,x:e.clientX,y:e.clientY,pointer:e.pointerId};});
document.addEventListener('pointermove',e=>{const d=handDrag;if(!d||e.pointerId!==d.pointer)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.ghost){if(dy>-14||Math.abs(dy)<Math.abs(dx))return;hideZoom();d.ghost=document.createElement('div');d.ghost.className='dl-hand-ghost';const img=image(d.found.c);d.ghost.innerHTML=img?'<img src="'+esc(img)+'" alt="">':'<div class="dl-fallback">'+esc(d.found.c.name)+'</div>';document.body.append(d.ghost);$('deck-lab').classList.add('dl-drop-ready');}
 e.preventDefault();d.ghost.style.left=(e.clientX-46)+'px';d.ghost.style.top=(e.clientY-64)+'px';},{passive:false});
function endHandDrag(e,cancel){const d=handDrag;if(!d||e&&e.pointerId!==d.pointer)return;handDrag=null;$('deck-lab').classList.remove('dl-drop-ready');if(!d.ghost)return;d.ghost.remove();holdUntil=Date.now()+400;if(cancel)return;
 const hand=$('dl-human').querySelector('.dl-own-hand')?.getBoundingClientRect();if(hand&&e.clientY<hand.top-10){const found=locate(d.found.c.id);if(found&&canPlay(found.c,0,'hand'))interactCard(found.c,found);}}
document.addEventListener('pointerup',e=>endHandDrag(e,false));document.addEventListener('pointercancel',e=>endHandDrag(e,true));
`;
