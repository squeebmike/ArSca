// PHONE TABLE (store, 2026-12-16: "How is the playability on mobile? ... How can we see multiple board states? What if we
// have 4 5 6 8 player games? Landscape? Portrait? ... Arena controls?"). The fixes, in Deck Lab's own look:
//  1. Your hand fans to fit the screen with no sideways scrolling. Touch a card and it lifts; slide your thumb along
//     the hand and the lift follows it; hold still and the big card shows at the top of the screen.
//  2. Every control is at least 44px to a thumb: small buttons get an invisible larger hit area, and the extra match
//     buttons (Decks & room, Log, New match, Export, play options) fold into one Menu on phones.
//  3. Landscape on a phone: opponent on top, your board in the middle, your hand peeking up along the bottom edge, the
//     Pass / action buttons in a column on the right.
//  4. Pods (three to eight players): a "Viewing" picker -- each opponent's commander picture, name, life and hand,
//     with a check on the one you're looking at -- opens that opponent's whole board full size. It follows the turn:
//     when an opponent's turn starts, you're shown their board. A target mark shows which seats you can target now.
//     On a computer a four-player pod still shows all three opponents side by side.
//  5. Online Commander rooms seat 3, 4, 5, 6 or 8 (see ROOM_SEATS in deck-lab-room-model.mjs).

export const mobileStyles = String.raw`
.dl-more{position:relative;display:none}.dl-more>summary{list-style:none;cursor:pointer;min-height:44px;min-width:44px;display:flex;align-items:center;gap:6px;padding:0 12px;border:1px solid var(--wo-border-strong,#627681);border-radius:10px;background:var(--wo-surface-alt,#20323e);color:#fff;font-size:14px;font-weight:650}.dl-more>summary::-webkit-details-marker{display:none}
.dl-more[open]>summary{background:#2c4655}.dl-more-list{position:absolute;left:0;top:calc(100% + 6px);z-index:40;display:grid;gap:6px;min-width:230px;padding:10px;background:var(--wo-surface,#142a35);border:1px solid #66858c;border-radius:12px;box-shadow:0 14px 30px #000a}.dl-more-list button{width:100%;text-align:left;min-height:44px!important;font-size:14px!important;padding:8px 12px!important}.dl-more-list .dl-toggles{flex-direction:column;align-items:flex-start;gap:4px;padding-top:4px;border-top:1px solid #36505c}.dl-more-list .dl-toggles label{min-height:44px}
#deck-lab #dl-end{border-color:#c96b5c;color:#ffd9d2}.dl-more-list #dl-end{font-weight:700}
#deck-lab .dl-end-sheet{max-width:min(92vw,420px);padding:20px;border:1px solid #66858c;border-radius:16px;background:var(--wo-surface,#142a35);color:#eef4f5;box-shadow:0 20px 50px #000c}
#deck-lab .dl-end-sheet::backdrop{background:#000a}
#deck-lab .dl-end-sheet h2{margin:0 0 6px;font-size:20px}#deck-lab .dl-end-sheet p{margin:0 0 14px;color:#c9d6dc;line-height:1.4}
#deck-lab .dl-end-choices{display:grid;gap:8px}#deck-lab .dl-end-choices button{min-height:48px;font-size:16px;width:100%}
#deck-lab .dl-end-choices .dl-danger{background:#8f3b2f;border-color:#c96b5c;color:#fff;font-weight:700}
.dl-phone .dl-more{display:block}
.dl-seatpick{position:relative;z-index:30;min-width:0;max-width:100%}.dl-pod-seat .dl-side-header>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}.dl-seatpick-btn{width:100%;display:flex!important;align-items:center;gap:10px;min-height:44px!important;padding:4px 12px 4px 6px!important;text-align:left;background:#14252e!important;border-color:#5d7a86!important;border-radius:10px!important}
.dl-seatpick-btn .dl-sp-label{color:#9eafb9;font-size:12px;white-space:nowrap}.dl-seatpick-btn .dl-sp-name{font-weight:750;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}.dl-seatpick-btn .dl-sp-chev{font-size:18px;line-height:1;transition:transform .15s}.dl-seatpick[data-open="true"] .dl-sp-chev{transform:rotate(180deg)}
.dl-sp-thumb{flex:0 0 auto;width:30px;height:42px;border-radius:4px;object-fit:cover;background:linear-gradient(160deg,#3b5867,#1a2c36);border:1px solid #4d6874;display:block}.dl-sp-life{font-weight:800;color:#f2cf88;font-size:14px;white-space:nowrap}
.dl-seatpick-list{position:fixed;z-index:70;margin:0;padding:4px 0;list-style:none;background:#f7f9fa;color:var(--wo-on-button,#17232d);border-radius:12px;box-shadow:0 16px 36px #000b;max-height:min(70dvh,480px);overflow:auto}
.dl-seatpick-list li{display:flex;align-items:center;gap:14px;min-height:56px;padding:6px 16px 6px 12px;cursor:pointer}.dl-seatpick-list li[aria-selected="true"]{background:#e9eef1}.dl-seatpick-list li:hover,.dl-seatpick-list li:focus-visible{background:#dde5ea;outline:none}
.dl-seatpick-list .dl-sp-thumb{width:40px;height:56px;border-color:#c8d3da}.dl-seatpick-list .dl-sp-text{flex:1;min-width:0}.dl-seatpick-list .dl-sp-text b{display:block;font-size:16px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dl-seatpick-list .dl-sp-text small{display:block;font-size:13px;color:#4f6370}
.dl-seatpick-list .dl-sp-check{width:22px;font-size:20px;text-align:center}.dl-sp-target{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:10px;background:#c2542f;color:#fff;font-size:11px;font-weight:750;vertical-align:middle}.dl-sp-out{opacity:.55}
.dl-pod-focus .dl-playing #dl-opponent,.dl-playing.dl-pod-focus #dl-opponent{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:minmax(0,1fr)!important;overflow:visible!important;gap:4px!important}
.dl-playing.dl-pod-focus .dl-pod-seat{grid-template-rows:auto minmax(0,1fr) minmax(0,1fr)}
.dl-playing.dl-pod-focus .dl-pod-seat{display:none}.dl-playing.dl-pod-focus .dl-pod-seat[data-viewing="true"]{display:grid}
.dl-own-hand .dl-cardwrap[data-touched="true"]{transform:translateY(-22px) scale(1.12) rotate(0)!important;z-index:20}
@media(max-width:700px) and (orientation:portrait),(orientation:landscape) and (max-height:600px){
 /* Battlefield at a glance on phones: lands become labeled chips, which frees height for bigger permanents
    with their names on them. Tap a card for its panel, hold it for the big view. */
 #deck-lab.dl-playing .dl-side .dl-creatures h3,#deck-lab.dl-playing .dl-side .dl-lands h3{display:none}
 #deck-lab.dl-playing .dl-creatures .dl-peek,#deck-lab.dl-playing .dl-lands .dl-peek{display:none}
 #deck-lab.dl-playing .dl-side .dl-creatures .dl-gallery{gap:5px!important;justify-content:flex-start!important;overflow-x:auto;overflow-y:hidden;flex-wrap:nowrap}
 #deck-lab.dl-playing .dl-side .dl-creatures .dl-cardwrap{max-height:none;height:calc(100% - 4px);aspect-ratio:5/7!important;width:auto!important;padding:0!important;margin:0!important}
 #deck-lab.dl-playing .dl-side .dl-creatures .dl-cardwrap:has(>[data-tapped="true"]){aspect-ratio:1/1!important}
 #deck-lab.dl-playing .dl-creatures .dl-card{position:relative}
 #deck-lab.dl-playing .dl-creatures .dl-caption{display:block!important;position:absolute;left:0;right:0;bottom:0;margin:0;padding:2px 3px;font-size:9px;line-height:1.15;font-weight:700;color:#fff;background:linear-gradient(transparent,#000d 30%);border-radius:0 0 5px 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;pointer-events:none}
 #deck-lab.dl-playing .dl-creatures .dl-stats{bottom:14px}
 #deck-lab.dl-playing .dl-side .dl-lands .dl-gallery{gap:4px;overflow-x:auto;overflow-y:hidden;flex-wrap:nowrap;align-items:center;height:100%}
 #deck-lab.dl-playing .dl-side .dl-lands .dl-cardwrap{height:26px!important;max-height:26px;width:auto!important;aspect-ratio:auto!important;flex:0 0 auto!important}
 #deck-lab.dl-playing .dl-lands .dl-card{height:26px;padding:0 9px 0 7px;display:flex;align-items:center;gap:5px;border-radius:13px!important;background:#12232c!important;border:1.5px solid #6d8792!important;box-shadow:none;transform:none!important}
 #deck-lab.dl-playing .dl-lands .dl-card img,#deck-lab.dl-playing .dl-lands .dl-fallback,#deck-lab.dl-playing .dl-lands .dl-stats{display:none!important}
 #deck-lab.dl-playing .dl-lands .dl-caption{display:block!important;position:static;font-size:11px;font-weight:700;line-height:1;color:#eef4f6;white-space:nowrap;background:none;padding:0;margin:0}
 #deck-lab.dl-playing .dl-lands .dl-card::before{content:'';width:9px;height:9px;border-radius:50%;background:var(--land,#b9b3a7);flex:0 0 auto}
 #deck-lab.dl-playing .dl-lands [data-mana^="W"]{--land:#f4ecc8;border-color:#d8cf9f!important}
 #deck-lab.dl-playing .dl-lands [data-mana^="U"]{--land:#4fa3e0;border-color:#3f83b5!important}
 #deck-lab.dl-playing .dl-lands [data-mana^="B"]{--land:#a98ab8;border-color:#7b6488!important}
 #deck-lab.dl-playing .dl-lands [data-mana^="R"]{--land:#ec6a4f;border-color:#b5513c!important}
 #deck-lab.dl-playing .dl-lands [data-mana^="G"]{--land:#55b874;border-color:#3f8b58!important}
 #deck-lab.dl-playing .dl-lands [data-tapped="true"]{opacity:.42;border-style:dashed!important}
 #deck-lab.dl-playing .dl-lands [data-tapped="true"] .dl-caption::after{content:' ⤵';font-weight:400}
 #deck-lab.dl-playing .dl-lands [data-payment="true"]{border-color:var(--wo-button,#efc379)!important;box-shadow:0 0 0 2px #efc37988}
 #deck-lab.dl-playing .dl-lands [data-targetable="true"]{box-shadow:0 0 0 2px #67d6c8}
}
@media(max-width:700px) and (orientation:portrait){
 #deck-lab.dl-playing .dl-board{grid-template-rows:minmax(150px,1fr) auto auto minmax(250px,1.55fr) auto}
 #deck-lab.dl-playing #dl-opponent{grid-template-rows:28px 30px minmax(60px,1fr)}
 #deck-lab.dl-playing #dl-human{grid-template-rows:28px minmax(60px,1fr) 30px 104px}
 #deck-lab.dl-playing #dl-turn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 #deck-lab.dl-playing .dl-side-header{min-height:0}
}
@media(orientation:landscape) and (max-height:600px){
 /* Landscape phones (how Arena plays): one-line player headers, both boards the same height, permanents
    across the full width and lands as a column of chips on the right. */
 #deck-lab.dl-playing .dl-board{grid-template-rows:minmax(0,1fr) minmax(0,1fr)!important}
 #deck-lab.dl-playing #dl-opponent:not(:has(.dl-pod-seat)),#deck-lab.dl-playing #dl-human{grid-template-columns:minmax(0,1fr) 112px!important;grid-template-rows:22px minmax(0,1fr)!important;gap:1px 6px!important}
 #deck-lab.dl-playing .dl-side>.dl-side-header{min-height:0;align-items:center}
 #deck-lab.dl-playing .dl-side>.dl-side-header>div:first-child{display:flex;flex-direction:row;align-items:baseline;gap:8px;min-width:0;white-space:nowrap;overflow:hidden}
 #deck-lab.dl-playing .dl-side>.dl-side-header strong{font-size:12px}
 #deck-lab.dl-playing .dl-side>.dl-side-header .dl-side-meta{font-size:10px}
 #deck-lab.dl-playing .dl-side .dl-life{width:28px!important;height:28px;min-height:28px!important;flex-basis:28px;font-size:15px!important}
 #deck-lab.dl-playing .dl-side .dl-resource-row{overflow:hidden}
 #deck-lab.dl-playing .dl-side .dl-lands{height:100%}
 #deck-lab.dl-playing .dl-side .dl-lands .dl-gallery{flex-wrap:wrap!important;align-content:flex-start;align-items:flex-start;overflow-y:auto;overflow-x:hidden;gap:3px;padding:2px 0}
 #deck-lab.dl-playing .dl-side .dl-lands .dl-cardwrap{height:22px!important;max-height:22px}
 #deck-lab.dl-playing .dl-lands .dl-card{height:22px;padding:0 5px 0 4px;gap:3px}
 #deck-lab.dl-playing .dl-lands .dl-caption{font-size:10px}
}
@media(pointer:coarse){
 .dl-playing .dl-own-hand{touch-action:none;overflow-x:visible!important;justify-content:center!important}
 .dl-playing .dl-own-hand .dl-cardwrap+.dl-cardwrap{margin-left:var(--dl-overlap,-24px)!important}
 .dl-playing #dl-match button:not(.dl-peek):not(.dl-life):not(.dl-cmd-track):not(.dl-hand-peek):not(.dl-card){min-height:44px!important}
 .dl-match .dl-life,.dl-match .dl-cmd-track,.dl-match .dl-hand-peek,.dl-match .dl-side-meta summary{position:relative}
 .dl-match .dl-peek::after{content:'';position:absolute;inset:-11px}.dl-match .dl-match .dl-cmd-track::after,.dl-match .dl-hand-peek::after,.dl-match .dl-side-meta summary::after{content:'';position:absolute;inset:-10px}
 .dl-playing .dl-own-hand .dl-peek{display:none}
 .dl-match .dl-life::after{content:'';position:absolute;inset:-8px;border-radius:50%}
 .dl-match .dl-side-meta summary{display:inline-block;padding:4px 2px;cursor:pointer}
 /* Press and hold: the card fills the middle of the screen over a dimmed table, big enough to read. */
 #dl-zoom{left:50%!important;top:50%!important;width:min(440px,92vw,calc((100dvh - 32px)/1.4));transform:translate(-50%,-50%) scale(.94)}#dl-zoom.on{transform:translate(-50%,-50%)}
 #dl-zoom img,#dl-zoom .dl-zoom-text{box-shadow:0 0 0 200vmax rgba(4,10,14,.72)}
 /* No phone "open image / save image" menu or text selection when you hold a card. */
 #dl-match img{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none;pointer-events:none}
 #dl-match [data-card]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
}
@media(pointer:coarse) and (orientation:landscape) and (max-height:600px){#dl-zoom{width:min(320px,calc((100dvh - 16px)/1.4))}}
@media(orientation:landscape) and (max-height:600px){
 .dl-playing .dl-match{padding:2px max(6px,env(safe-area-inset-right)) 0 max(6px,env(safe-area-inset-left))!important}
 .dl-playing .dl-matchbar{gap:6px;flex-wrap:nowrap;min-height:44px}.dl-playing .dl-matchbar h2,.dl-playing #dl-turn{display:none}
 .dl-playing .dl-match>.dl-actions{margin:0 0 2px}
 .dl-playing .dl-match>.dl-phases{align-self:flex-end;margin:-46px 0 2px;height:44px;align-items:center;position:relative;z-index:5;max-width:calc(100% - 230px)}
 .dl-playing #dl-opponent .dl-hidden-hand{display:none}
 .dl-playing .dl-phases{gap:3px;padding:0 0 2px;font-size:10px}.dl-playing .dl-phases span{padding:1px 8px}
 .dl-playing .dl-board{grid-template-areas:'opponent controls' 'human controls'!important;grid-template-columns:minmax(0,1fr) 168px!important;grid-template-rows:minmax(0,.85fr) minmax(0,1.15fr)!important;padding:3px 3px 82px!important;gap:4px!important;overflow:hidden!important}
 .dl-playing .dl-controls{grid-area:controls;align-self:stretch;max-height:none!important;margin-bottom:-79px;padding:6px!important;overflow:auto}
 .dl-playing .dl-controls button{min-height:44px!important;font-size:12px!important}.dl-playing .dl-controls .dl-primary{min-height:52px!important;font-size:15px!important}
 .dl-playing #dl-opponent:not(:has(.dl-pod-seat)),.dl-playing .dl-pod-seat,.dl-playing #dl-human{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)!important;grid-template-rows:32px minmax(0,1fr)!important;gap:2px 6px!important;min-height:0}
 .dl-playing #dl-opponent>.dl-side-header,.dl-playing .dl-pod-seat>.dl-side-header,.dl-playing #dl-human>.dl-side-header{grid-column:1/-1;grid-row:1}
 .dl-playing .dl-side .dl-creatures,.dl-playing .dl-pod-seat .dl-creatures{grid-column:1;grid-row:2;min-height:0}
 .dl-playing .dl-side .dl-resource-row,.dl-playing .dl-pod-seat .dl-resource-row{grid-column:2;grid-row:2;min-height:0}
 .dl-playing .dl-side .dl-creatures h3{display:none}
 .dl-playing .dl-side .dl-creatures .dl-gallery,.dl-playing .dl-side .dl-lands .dl-gallery{height:100%;padding:2px 0;align-items:center;overflow-y:hidden}
 .dl-playing .dl-side .dl-creatures .dl-cardwrap{flex:0 0 auto!important;height:calc(100% - 4px);max-height:112px;width:auto!important;aspect-ratio:5/7}
 .dl-playing .dl-side .dl-creatures .dl-cardwrap img{width:100%;height:100%;object-fit:contain}
 .dl-playing #dl-human>.dl-hand-zone{position:fixed;left:max(6px,env(safe-area-inset-left));right:calc(174px + env(safe-area-inset-right));bottom:0;height:80px;z-index:25;grid-column:auto;grid-row:auto;overflow:visible}
 .dl-playing .dl-own-hand{height:80px!important;padding:6px 8px 0!important;align-items:flex-start!important;overflow:visible!important}
 .dl-playing .dl-own-hand .dl-cardwrap{width:76px!important;flex-basis:76px!important}
 .dl-playing .dl-own-hand .dl-cardwrap[data-touched="true"]{transform:translateY(-118px) scale(1.7) rotate(0)!important;z-index:30}
 .dl-playing .dl-own-hand .dl-peek{display:none}
 .dl-playing .dl-life{width:34px!important;height:34px;min-height:34px!important;flex-basis:34px;font-size:17px!important}
 .dl-playing.dl-pod-focus .dl-pod-seat{grid-template-rows:46px minmax(0,1fr)!important;padding:2px 4px}
 .dl-playing .dl-pod-seat .dl-side-header>div:first-child{flex-direction:row;align-items:center;gap:8px}
 .dl-playing .dl-pod-seat .dl-seatpick-btn{min-width:200px;max-width:300px}
 .dl-playing .dl-seatpick-btn .dl-sp-thumb{width:24px;height:34px}
}
`;

export const mobileClient = String.raw`
// PHONE TABLE: menu, fitted hand with lift-and-scrub, opponent picker for pods.
const phoneQuery=matchMedia('(max-width:900px),(orientation:landscape) and (max-height:600px)');
const moreMenu=document.createElement('details');moreMenu.className='dl-more';moreMenu.id='dl-more';moreMenu.innerHTML='<summary aria-label="Match menu">☰ Menu</summary><div class="dl-more-list"></div>';
const moreIds=['dl-end','dl-edit','dl-focus','dl-view-log','dl-rematch','dl-export'],moreHome=new Map();
function placeMatchMenu(){
 const bar=document.querySelector('#dl-match .dl-matchbar'),list=moreMenu.querySelector('.dl-more-list');if(!bar)return;
 const phone=phoneQuery.matches;$('deck-lab').classList.toggle('dl-phone',phone);
 const items=[...moreIds.map(id=>$(id)),bar.querySelector('.dl-toggles')||list.querySelector('.dl-toggles')].filter(Boolean);
 if(phone){if(!moreMenu.isConnected)bar.insertBefore(moreMenu,bar.querySelector('h2')?.nextSibling||bar.firstChild);for(const el of items){if(!moreHome.has(el)){const mark=document.createComment('dl-more');el.before(mark);moreHome.set(el,mark);}list.append(el);}}
 else{for(const [el,mark] of moreHome){mark.replaceWith(el);}moreHome.clear();moreMenu.open=false;moreMenu.remove();}
}
phoneQuery.addEventListener('change',()=>{placeMatchMenu();if(state)render();});placeMatchMenu();
moreMenu.addEventListener('click',e=>{if(e.target.closest('summary')){e.preventDefault();moreMenu.open=!moreMenu.open;}else if(e.target.closest('.dl-more-list button'))moreMenu.open=false;});
document.addEventListener('click',e=>{if(moreMenu.open&&!e.target.closest('#dl-more'))moreMenu.open=false;});

// Fit the hand: the overlap shrinks or grows so every card shows without scrolling sideways.
function fitHand(){
 const g=document.querySelector('#dl-human .dl-own-hand');if(!g)return;const cards=[...g.children].filter(el=>el.classList.contains('dl-cardwrap')||el.querySelector('.dl-cardwrap'));const n=cards.length;if(n<2){g.style.removeProperty('--dl-overlap');return;}
 const cs=getComputedStyle(g),room=g.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),w=cards[0].getBoundingClientRect().width/(cards[0].getBoundingClientRect().width?1:1)||70;
 const cardW=cards[0].offsetWidth||w;const gap=Math.max(-cardW*.78,Math.min(4,(room-n*cardW)/(n-1)));g.style.setProperty('--dl-overlap',Math.floor(gap)+'px');
}
addEventListener('resize',()=>requestAnimationFrame(fitHand));

// Touch a hand card and it lifts; slide along the hand and the lift follows; hold still for the big card.
// Holding a card on a phone shows our big card, never the browser's image menu.
document.addEventListener('contextmenu',e=>{if(e.target.closest?.('#dl-match')&&!e.target.closest('textarea,input'))e.preventDefault();});
let handTouch=null;
function handCardAt(node){const wrap=node?.closest?.('#dl-human .dl-own-hand .dl-cardwrap');return wrap?.querySelector('[data-card]')||null;}
function touchedCard(x,y){return handCardAt(document.elementFromPoint(x,y));}
function liftCard(el){document.querySelectorAll('#dl-human .dl-own-hand [data-touched]').forEach(w=>w.removeAttribute('data-touched'));const wrap=el?.closest('.dl-cardwrap');if(wrap)wrap.dataset.touched='true';}
document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;const el=handCardAt(e.target);if(!el||e.target.closest('[data-peek]'))return;handTouch={el,start:el,pointer:e.pointerId,timer:setTimeout(()=>{if(handTouch&&!handDrag?.ghost)showZoom(handTouch.el,e.clientX,e.clientY);},250)};liftCard(el);},true);
document.addEventListener('pointermove',e=>{const t=handTouch;if(!t||e.pointerId!==t.pointer)return;if(handDrag?.ghost){liftCard(null);return;}const el=touchedCard(e.clientX,e.clientY);if(!el||el===t.el)return;t.el=el;liftCard(el);clearTimeout(t.timer);if(zoom.classList.contains('on'))showZoom(el,e.clientX,e.clientY);else t.timer=setTimeout(()=>{if(handTouch&&!handDrag?.ghost)showZoom(handTouch.el,e.clientX,e.clientY);},300);});
function endHandTouch(e){const t=handTouch;if(!t||e.pointerId!==t.pointer)return;clearTimeout(t.timer);handTouch=null;liftCard(null);if(t.el!==t.start)scrubbedAt=Date.now();}
let scrubbedAt=0;
document.addEventListener('pointerup',endHandTouch,true);document.addEventListener('pointercancel',endHandTouch,true);
// Sliding to another card and letting go only looks at cards -- it never plays the card your thumb ended on.
document.addEventListener('click',e=>{if(Date.now()-scrubbedAt<450&&e.target.closest('#dl-human .dl-own-hand')){scrubbedAt=0;e.preventDefault();e.stopImmediatePropagation();}},true);

// OPPONENT PICKER for pods.
let podView=null,podFollow=null,podOpen=false;
function seatThumb(p){const x=state.players[p],c=x.commandZone?.[0]||x.field.find(c=>c.isCommander)||state.players.flatMap(y=>y.field).find(c=>c.isCommander&&c.owner===p)||state.players[p].graveyard.find(c=>c.isCommander);const src=c&&!c.hidden?image(c):'';return src?'<img class="dl-sp-thumb" src="'+esc(src)+'" alt="">':'<span class="dl-sp-thumb" aria-hidden="true"></span>';}
function seatTargets(p){if(!(intent||pendingTarget()))return false;const ids=targetsNow();return ids.includes('player'+p)||state.players[p].field.some(c=>ids.includes(c.id));}
function podPicker(){
 const s=state,host=$('dl-opponent');document.querySelector('#dl-opponent .dl-seatpick')?.remove();
 const pod=s.players.length>2,focus=pod&&(phoneQuery.matches||s.players.length>4);$('deck-lab').classList.toggle('dl-pod-focus',focus);if(!focus)return;
 const names=online?.names||[];const seats=s.players.map((x,p)=>p).filter(p=>p>0);
 if(podFollow!==s.active){podFollow=s.active;if(s.active>0&&!s.players[s.active].eliminated)podView=s.active;}
 if(!seats.includes(podView)||s.players[podView]?.eliminated&&seats.some(p=>!s.players[p].eliminated))podView=seats.find(p=>!s.players[p].eliminated)??seats[0];
 for(const el of host.querySelectorAll('.dl-pod-seat'))el.dataset.viewing=String(Number(el.dataset.seat)===podView);
 const nm=p=>names[p]||seatName(p),meta=p=>{const x=s.players[p];return x.eliminated?'Out of the game':'♥ '+x.life+' · Hand '+x.hand.length+(s.active===p?' · their turn':'');};
 const pick=document.createElement('div');pick.className='dl-seatpick';pick.dataset.open=String(podOpen);
 pick.innerHTML='<button type="button" class="dl-seatpick-btn" aria-haspopup="listbox" aria-expanded="'+podOpen+'"><span class="dl-sp-label">Viewing:</span>'+seatThumb(podView)+'<span class="dl-sp-name">'+esc(nm(podView))+'</span><span class="dl-sp-life">♥ '+s.players[podView].life+'</span>'+(seats.some(p=>p!==podView&&seatTargets(p))?'<span class="dl-sp-target">Target</span>':'')+'<span class="dl-sp-chev" aria-hidden="true">⌄</span></button>'+
  '<ul class="dl-seatpick-list" role="listbox" aria-label="Choose an opponent’s board"'+(podOpen?'':' hidden')+'>'+seats.map(p=>'<li role="option" tabindex="0" data-seat-pick="'+p+'" aria-selected="'+(p===podView)+'"'+(s.players[p].eliminated?' class="dl-sp-out"':'')+'>'+seatThumb(p)+'<span class="dl-sp-text"><b>'+esc(nm(p))+(seatTargets(p)?'<span class="dl-sp-target">Target</span>':'')+'</b><small>'+esc(meta(p))+'</small></span><span class="dl-sp-check" aria-hidden="true">'+(p===podView?'✓':'')+'</span></li>').join('')+'</ul>';
 const seatEl=host.querySelector('.dl-pod-seat[data-viewing="true"]'),nameEl=seatEl?.querySelector('.dl-side-header strong');if(nameEl){nameEl.hidden=true;nameEl.after(pick);}else host.prepend(pick);
 if(podOpen){const r=pick.querySelector('.dl-seatpick-btn').getBoundingClientRect(),list=pick.querySelector('.dl-seatpick-list'),w=Math.min(innerWidth-16,Math.max(r.width,320));list.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';list.style.width=w+'px';list.style.top=(r.bottom+4)+'px';list.style.maxHeight=Math.max(160,innerHeight-r.bottom-12)+'px';}
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('.dl-seatpick-btn');if(btn){podOpen=!podOpen;podPicker();return;}
 const li=e.target.closest('[data-seat-pick]');if(li){podView=Number(li.dataset.seatPick);podOpen=false;podPicker();requestAnimationFrame(drawBoardLines);return;}
 if(podOpen&&!e.target.closest('.dl-seatpick')){podOpen=false;podPicker();}
});
document.addEventListener('keydown',e=>{const li=e.target.closest?.('[data-seat-pick]');if(li&&(e.key==='Enter'||e.key===' ')){e.preventDefault();li.click();}if(e.key==='Escape'&&podOpen){podOpen=false;podPicker();}});
function mobileAfterRender(){if(!state)return;placeMatchMenu();podPicker();fitHand();}
const mobileBaseRender=render;render=function(){const out=mobileBaseRender.apply(this,arguments);mobileAfterRender();return out;};
`;
