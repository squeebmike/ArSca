export const battlefieldStyles=String.raw`
/* Card art already shows the name: no name strip over a card that has its picture (tap to read it). */#deck-lab .dl-card:has(img) .dl-caption,#deck-lab.dl-playing .dl-side .dl-creatures .dl-card:has(img) .dl-caption{display:none!important}
.dl-controlling #dl-priority{background:linear-gradient(90deg,#5b2a86,#2b3f8f);color:#fff;border-radius:999px;padding:3px 10px;box-shadow:0 0 0 2px #c9a447 inset}.dl-ctl-hand{outline:2px solid #8f6ad8;outline-offset:-2px;border-radius:12px;background:rgba(91,42,134,.18)}#dl-human>.dl-ctl-hand{position:relative}.dl-ctl-hand::before{content:"Their hand · you’re playing it";position:absolute;top:-9px;left:12px;z-index:6;font:700 10px/1.4 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;background:#5b2a86;color:#fff;padding:1px 8px;border-radius:999px;box-shadow:0 0 0 1px #c9a447}
.dl-adv-wrap{position:relative;display:contents}.dl-adv-wrap .dl-cardwrap{outline:2px dashed #c9a447;outline-offset:2px;border-radius:8px}.dl-adv-wrap .dl-cardwrap::after{content:'Adventure';position:absolute;left:50%;bottom:-2px;transform:translateX(-50%);padding:1px 6px;border-radius:8px;background:#c9a447;color:#1b1406;font-size:10px;font-weight:700;pointer-events:none}.dl-cardwrap{position:relative;flex:0 0 112px;width:112px;min-width:0}.dl-cardwrap .dl-card{width:100%;min-height:0!important;display:block}.dl-cardwrap img,.dl-cardwrap .dl-fallback{width:100%;height:auto}.dl-peek{position:absolute;top:2px;right:2px;z-index:3;min-height:28px!important;width:28px;padding:2px!important;border-radius:50%!important;background:#14252ee8!important;color:#fff;font-size:18px!important;line-height:1}.dl-cardwrap .dl-card:focus-visible{z-index:8;position:relative}.dl-card[data-playable="true"]{filter:drop-shadow(0 0 5px #67d6c8)}.dl-card[data-targetable="true"]{outline:3px dashed #93e8e2;border-radius:9px}.dl-card[data-payment="true"]{outline:3px solid var(--wo-button,#efc379);border-radius:9px;filter:drop-shadow(0 0 9px #efc379)}.dl-card[data-casting="true"]{outline:3px solid var(--wo-accent,#9ee1db);transform:translateY(-12px)}.dl-card[data-attacking="true"]{outline:3px solid #ee9861;border-radius:9px}.dl-card[data-blocker="true"]{outline:3px solid #91baff;border-radius:9px}.dl-card[data-sick="true"]:after{content:'NEW';position:absolute;top:22%;left:3px;background:#263c50e8;color:#d8e7ef;padding:1px 4px;border-radius:3px;font-size:10px}.dl-cardwrap .dl-card[data-tapped="true"] img{opacity:.65;transform:rotate(14deg)}
.dl-cardwrap:has(> [data-attached="true"]){margin-left:-80px;transform:translateY(-12px);z-index:0}.dl-cardwrap:has(+ .dl-cardwrap > [data-attached="true"]){z-index:2}.dl-poison{display:inline-block;margin-left:6px;padding:3px 8px;border-radius:12px;background:#3f5a26;color:#e5f5c8;font-size:12px;font-weight:700}.dl-look{flex-basis:100%;justify-content:center;flex-wrap:wrap;overflow:visible;gap:8px}.dl-look .dl-cardwrap{flex:0 0 84px;width:84px}.dl-look [data-selected="true"]{opacity:.45;transform:translateY(10px)}.dl-matchbar{display:flex;gap:12px;align-items:center;flex-wrap:wrap}.dl-matchbar h2{max-height:2.5em;overflow:hidden;margin:0;flex:1;font-size:18px}.dl-matchbar button{font-size:13px;min-height:36px;padding:6px 10px}.dl-phases{display:flex;gap:5px;align-items:center;justify-content:center;flex-wrap:wrap;padding:5px;font-size:12px}.dl-phases span{border:1px solid #435c67;border-radius:20px;padding:4px 12px;color:#9eafb9}.dl-phases [aria-current="step"]{background:#edc783;color:#16232b;border-color:#edc783;font-weight:750}.dl-priority{display:block;margin-bottom:4px;color:var(--wo-accent,#9ee1db);font-size:12px;letter-spacing:.05em;text-transform:uppercase}.dl-board{position:relative}.dl-side{min-width:0;position:relative}.dl-side-header{display:flex;justify-content:space-between;align-items:center;gap:12px;min-width:0}.dl-side-header strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dl-side-meta{font-size:11px;color:#b8c8d1;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.dl-side-meta details{position:relative}.dl-side-meta details[open]{background:var(--wo-surface,#142a35);border:1px solid #66858c;position:absolute;right:5px;top:45px;max-width:95%;z-index:15;padding:10px;border-radius:10px}.dl-life{border:2px solid #d9b574!important;border-radius:50%!important;width:48px!important;height:48px;min-height:48px!important;padding:2px!important;flex:0 0 48px;font-size:23px!important;background:#132934!important}.dl-life[data-targetable="true"]{outline:3px dashed var(--wo-accent,#9ee1db);outline-offset:3px}.dl-active-side .dl-life{box-shadow:0 0 18px #d9b57466}.dl-side-zone{min-width:0}.dl-side-zone h3{font-size:10px!important;text-transform:uppercase;letter-spacing:.12em;color:#b0c3ca}.dl-side-zone .dl-gallery{min-height:45px;align-items:center}.dl-lands .dl-cardwrap{flex-basis:52px;width:52px}.dl-lands .dl-caption{display:none}.dl-lands .dl-peek{min-height:22px!important;width:22px;font-size:13px!important}.dl-lands .dl-card[data-tapped="true"] img{transform:rotate(90deg);opacity:.65}.dl-lands h3{margin:0!important;line-height:1.1}.dl-lands .dl-gallery{padding:0 12px}.dl-creatures .dl-cardwrap{flex-basis:84px;width:84px}.dl-creatures .dl-caption{font-size:10px;line-height:1.1}.dl-creatures .dl-gallery:empty:before{content:'Battlefield';font-size:12px;color:#89a1ac66;text-transform:uppercase;letter-spacing:.22em;width:100%;text-align:center}.dl-own-hand{justify-content:safe center;height:155px;align-items:flex-end;padding:18px 32px 5px;overflow-y:hidden;gap:0}.dl-own-hand .dl-cardwrap{flex-basis:92px;width:92px;transform:translateY(var(--lift,0px)) rotate(var(--fan,0deg));transform-origin:center bottom;transition:transform .18s ease}.dl-own-hand .dl-cardwrap+.dl-cardwrap{margin-left:-26px}.dl-own-hand .dl-caption,.dl-own-hand .dl-stats{display:none}.dl-own-hand .dl-cardwrap:hover,.dl-own-hand .dl-cardwrap:focus-within{transform:translateY(-12px) rotate(0);z-index:10}.dl-own-hand .dl-peek{left:3px;right:auto;top:8px}.dl-own-hand .dl-card:hover{transform:none}.dl-back{width:22px;height:31px;flex-basis:22px}.dl-hidden-hand{gap:3px;max-width:240px}.dl-stack-zone{border:1px solid #a7814a;border-radius:12px;background:#142a35e8;padding:6px 12px}.dl-stack-zone h3{color:var(--wo-button,#efc379)}.dl-stack-zone .dl-cardwrap{flex-basis:65px;width:65px}.dl-stack-zone .dl-gallery{max-height:125px;padding:4px;align-items:flex-start}.dl-stack-zone .dl-note{font-size:10px;margin:2px}.dl-stack-zone .dl-caption{display:none}.dl-controls{position:relative;bottom:auto;min-width:0}.dl-controls>strong{font-size:15px}.dl-controls .dl-actions{margin:6px 0;justify-content:flex-end}.dl-controls .dl-actions button{min-height:40px;font-size:13px}.dl-controls #dl-feedback{font-size:12px;margin:4px 0;color:#b6cbd5}.dl-controls .dl-primary{background:linear-gradient(#f4dba4,#c79852);border-color:#f2d092;color:#14232e;font-weight:800;min-width:160px}.dl-controls .dl-subtle{font-size:11px!important;background:transparent;border-color:#4d626d}.dl-lines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;overflow:visible}.dl-lines path{fill:none;stroke:#a5e6e3;stroke-width:3;filter:drop-shadow(0 0 3px #000)}.dl-lines path.block{stroke:#a1baff}.dl-lines path.spell{stroke:#f6cf89}.dl-library-search{position:absolute;inset:0;background:var(--wo-surface,#142a35);z-index:18;padding:12px;overflow:auto}.dl-library-search .dl-gallery{flex-wrap:wrap}.dl-cardwrap .dl-card[data-selected="true"]{outline:3px solid var(--wo-button,#efc379)}.dl-playing .dl-match{position:fixed;inset:0;z-index:2147480000;margin:0;padding:12px 18px;background:radial-gradient(ellipse at 50% 45%,#223d44,#07131d 80%);display:flex;flex-direction:column;overflow:hidden}.dl-playing .dl-match>.dl-actions{margin:0 0 5px}.dl-playing #dl-turn{margin:2px 0;font-size:11px;color:#b9ccd3}.dl-playing .dl-board{flex:1;min-height:0;display:grid;grid-template-areas:'opponent' 'combat' 'stack' 'human' 'controls';grid-template-rows:minmax(130px,.8fr) auto auto minmax(260px,1.3fr) auto;gap:4px;padding:8px 20px;overflow:auto;border-color:#48636a;background:radial-gradient(ellipse at 50% 48%,#2a4245aa,#0c202bc9)}.dl-playing #dl-opponent{grid-area:opponent;display:grid;grid-template-rows:44px 65px minmax(60px,1fr);gap:2px}.dl-playing #dl-human{grid-area:human;display:grid;grid-template-rows:40px minmax(65px,1fr) 70px 155px;gap:2px}.dl-playing #dl-stack-zone{grid-area:stack}.dl-combat-zone{grid-area:combat;min-width:0;border:1px solid #a77f45;border-radius:10px;background:#392d1e40;padding:3px 12px}.dl-combat-zone h3{color:var(--wo-button,#efc379)}.dl-combat-zone .dl-gallery{justify-content:safe center;max-height:115px;min-height:0;padding:8px 3px;overflow-y:hidden;gap:12px}.dl-combat-zone .dl-cardwrap{width:58px;flex-basis:58px}.dl-combat-zone .dl-caption{display:none}.dl-combat-zone .dl-peek{min-height:21px!important;width:21px;font-size:12px!important}.dl-creatures .dl-gallery{justify-content:safe center}.dl-playing .dl-controls{grid-area:controls;z-index:20}.dl-playing .dl-side-meta{line-height:1.1}.dl-playing .dl-side-zone .dl-gallery{margin:0;padding-top:2px;padding-bottom:2px;height:100%}.dl-playing #dl-opponent .dl-creatures{align-self:stretch}.dl-playing .dl-match>details{display:none}.dl-match:not(:empty) #dl-focus{margin-left:auto}html:has(.dl-playing),body:has(.dl-playing){overflow:hidden!important}body:has(.dl-playing) #mp-chat-launcher,body:has(.dl-playing) #mp-floating-cart,body:has(.dl-playing) #byterider-site,body:has(.dl-playing) #byterider-return{visibility:hidden}.dl-playing .dl-match #dl-export{display:none}.dl-playing #dl-focus{display:none}.dl-match:not(:empty) .dl-card[data-targetable="true"]:after{content:'TARGET';position:absolute;bottom:4px;left:4px;font-size:10px;padding:2px 4px;background:#0c444c;color:#fff}.dl-playing [data-motion="moving"] .dl-cardwrap{pointer-events:none}.dl-hit{animation:dl-hit .45s ease}@keyframes dl-hit{40%{background:#8d3038;transform:scale(1.16)}}
@media(max-width:700px){.dl-playing .dl-match{padding:8px 6px}.dl-matchbar{gap:5px}.dl-matchbar h2{font-size:13px;max-width:55%;line-height:1.2}.dl-matchbar button{min-height:34px;padding:5px 7px;font-size:11px}.dl-playing .dl-match #dl-export,.dl-playing .dl-match #dl-rematch{display:none}.dl-phases{gap:3px;padding:3px}.dl-phases span{font-size:10px;padding:3px 7px}.dl-playing #dl-turn{font-size:9px}.dl-playing .dl-board{padding:5px;grid-template-rows:minmax(120px,.8fr) auto auto minmax(225px,1.3fr) auto;gap:3px}.dl-playing #dl-opponent{grid-template-rows:40px 43px minmax(45px,1fr)}.dl-playing #dl-human{grid-template-rows:35px minmax(50px,1fr) 44px 115px}.dl-life{width:37px!important;flex-basis:37px;height:37px;min-height:37px!important;font-size:19px!important}.dl-side-header{gap:5px}.dl-side-header strong{font-size:11px;max-width:130px}.dl-side-meta{font-size:9px;gap:6px}.dl-hidden-hand{max-width:120px}.dl-back{width:14px;flex-basis:14px;height:21px}.dl-creatures .dl-cardwrap{flex-basis:62px;width:62px}.dl-creatures .dl-caption{font-size:9px}.dl-lands .dl-cardwrap{flex-basis:34px;width:34px}.dl-lands .dl-peek{display:none}.dl-own-hand{height:115px;padding:12px 10px 2px}.dl-own-hand .dl-cardwrap{flex-basis:70px;width:70px}.dl-own-hand .dl-cardwrap+.dl-cardwrap{margin-left:-24px}.dl-own-hand .dl-peek{top:6px;left:0;right:auto;min-height:23px!important;width:23px;font-size:14px!important}.dl-controls{padding:7px 9px}.dl-controls>strong{font-size:12px}.dl-controls .dl-actions{gap:5px}.dl-controls .dl-actions button{min-height:36px;font-size:11px;padding:6px 9px}.dl-controls .dl-primary{min-width:115px}.dl-controls #dl-feedback{font-size:10px;max-height:28px;overflow:auto}.dl-stack-zone .dl-cardwrap{width:45px;flex-basis:45px}.dl-stack-zone .dl-gallery{max-height:100px;overflow-y:hidden}.dl-stack-zone .dl-peek{display:none}.dl-combat-zone .dl-cardwrap{width:43px;flex-basis:43px}.dl-combat-zone .dl-gallery{max-height:85px}.dl-combat-zone .dl-peek{display:none}.dl-side-zone h3{font-size:8px!important}.dl-priority{font-size:10px}}
@media(max-height:720px) and (min-width:701px){.dl-playing .dl-board{grid-template-rows:minmax(110px,.6fr) auto auto minmax(220px,1fr) auto}.dl-playing #dl-human{grid-template-rows:32px minmax(50px,1fr) 45px 115px}.dl-playing #dl-opponent{grid-template-rows:32px 45px minmax(50px,1fr)}.dl-own-hand{height:115px}.dl-own-hand .dl-cardwrap{width:72px;flex-basis:72px}.dl-creatures .dl-cardwrap{width:62px;flex-basis:62px}.dl-lands .dl-cardwrap{width:34px;flex-basis:34px}}
.dl-stats{position:absolute;bottom:2px;right:1px;font-size:12px;background:#102330ed;color:#fff;border:1px solid #9aaabd;border-radius:5px;padding:1px 4px;white-space:nowrap}.dl-creatures .dl-caption{display:none}.dl-playing .dl-side-zone{display:flex;flex-direction:column;min-height:0}.dl-playing .dl-side-zone .dl-gallery{height:auto;flex:1;min-height:0}.dl-playing .dl-creatures .dl-cardwrap,.dl-playing .dl-lands .dl-cardwrap{height:calc(100% - 4px);max-height:126px;width:auto;aspect-ratio:5/7;flex:0 0 auto}.dl-playing .dl-lands .dl-cardwrap{max-height:65px}.dl-playing .dl-creatures .dl-card,.dl-playing .dl-lands .dl-card{height:100%}.dl-playing .dl-creatures img,.dl-playing .dl-lands img{height:100%;width:100%;aspect-ratio:auto}.dl-playing .dl-creatures .dl-peek{min-height:23px!important;width:23px;font-size:14px!important}
@media(prefers-reduced-motion:reduce){.dl-own-hand .dl-cardwrap{transition:none}.dl-hit{animation:none}}
`;

export const battlefieldHelpers=String.raw`
// The seat you decide for: 0, or the opponent's seat while you control their turn.
let ME=0;
let intent=null,pendingBlocker=null,lastLife=[20,20],motionVersion=0;
const pendingTarget=()=>state?.pending?.kind==='target'&&state.pending.controller===ME;
const intentExile=()=>{const c=intent&&myCast(intent.id);return c&&Engine.exileCost(c,intent);};
const extraCount=()=>Engine.extraPickCount((intent&&myCast(intent.id))||{},intent);
const needsExtra=()=>!!intent?.needsExtra&&extraCount()>0&&(extraCount()>1||intentExile()?(intent.extra?.length||0)<extraCount():!intent.extra);
const castTargets=(c,picks=[])=>Engine.targets(state,ME,intent.x==null?c:{...c,targetX:intent.x},intent.mode,intent.kicked,picks);
const targetsNow=()=>{if(pendingTarget())return state.pending.ids;const c=intent&&myCast(intent.id);if(c&&needsExtra())return Engine.extraChoices(state,ME,c,intent)||[];return c&&intent.needsTarget&&!intent.target?castTargets(c,intent.picks):[];};
function statValue(value,boost=0){const n=Number(value);return Number.isFinite(n)?n+boost:String(value??'');}
const rulesTable=()=>state&&!['manual','remote-table'].includes(state.mode);
const advView=c=>({...c,abilityProfile:Engine.support(c).adventure});
function sideOk(c){if(!Engine.canCastNow(state,ME,c))return false;if(!Engine.simpleCost(c))return true;if(!Engine.payment(state.players[ME],Engine.costFor(state,ME,c,null)))return false;return Engine.modesNow(state,ME,c).length>0;}
const landOk=()=>state.active===ME&&['main1','main2'].includes(state.phase)&&!state.stack.length&&Engine.landPlaysRemaining(state.players[ME])>0;
// A modal double-faced card: each face, as a land drop or a spell.
function faceOk(c,i){const v={...c,face:i};return Engine.isLand(v)?landOk():sideOk(v);}
const iBlock=()=>state.phase==='block'&&(state.blockQueue?.length?state.blockQueue[0]===0:state.active!==ME);
const seatName=j=>(typeof online!=='undefined'&&online?.names?.[j])||(state.players.length>2?'Seat '+(j+1):j?'Opponent':'You');
let attackDef=1;
const physicalCast=id=>state.players[ME].hand.find(c=>c.id===id)||(state.players[ME].commandZone||[]).find(c=>c.id===id)||state.players.flatMap(p=>p.exile).find(c=>c.id===id&&(Engine.exileCastable(state,c,0)||state.players[ME].exile.includes(c)&&(c.airbent||state.pending?.mode==='castOffer'&&state.pending.card===id)))||
 (state.pending?.mode==='castOffer'&&state.pending.zone==='graveyard'&&state.pending.card===id?state.players.flatMap(p=>p.graveyard).find(c=>c.id===id):null)||
 (intent?.grave?Engine.graveCasting(state,ME,{id},intent.grave):null)||
 (state.players[ME].library[0]?.id===id&&Engine.topPermission(state,ME,state.players[ME].library[0])?state.players[ME].library[0]:null);
const preparedView=c=>{const pr=Engine.support(c).prepare;return pr?{...c,name:pr.advName,type_line:c.card_faces?.[1]?.type_line||'',mana_cost:pr.advCost,abilityProfile:pr}:null;};
const myCast=id=>{
 const c=intent?.prepared?state.players[ME].field.find(c=>c.id===id&&c.prepared):physicalCast(id);
 if(intent?.prepared)return c&&preparedView(c);
 if(!c)return c;
 if(intent?.alt==='freeCast'&&intent.adventure)return advView(c);
 if(intent?.alt==='freeCast'&&intent.face)return {...c,face:intent.face};
 if(intent?.fuse)return Engine.fusedView(c);
 if(intent?.faceDown)return Engine.faceDownView(c);
 if(intent?.alt==='prototype')return Engine.prototypeView(c);
 if(intent?.alt==='awaken')return Engine.awakenView(c);
 if(intent&&Engine.support(c).xTarget)return {...c,targetX:intent.x};
 return intent?.striveCount!=null?Engine.striveView(c,intent.striveCount):c;
};
const castZone=c=>state.players[ME].field.some(f=>f.id===c.id)?'field':state.players[ME].library[0]?.id===c.id?'library':state.players.some(p=>p.exile.some(g=>g.id===c.id))?'exile':state.players[ME].graveyard.some(g=>g.id===c.id)?'graveyard':'hand';
// A permanent of yours with a non-mana ability you can use right now glows like a playable card (tap it to choose).
function canUseAbility(c){if(!state||!rulesTable()||state.priority!==ME||state.pending||state.result)return false;return (Engine.support(c).abilities||[]).some((a,i)=>(a.zone||'field')==='field'&&!Engine.isManaAbility(a)&&Engine.canActivate(state,ME,c,i));}
function canPlay(c,p=ME,zone='hand',opts){
 if(zone==='hand'&&p!==ME)return false;// while you control the opponent, only their hand is yours to play
 if(state&&rulesTable()&&Engine.support(c).kind==='manual'&&(state.rulesOnly||state.mode==='remote-rules'))return false;
 if(opts?.alt==='awaken')c=Engine.awakenView(c);
 if(opts?.faceDown){const raw=physicalCast(c.id);return rulesTable()&&p===ME&&!!raw&&Engine.canCastFaceDown(state,ME,raw);}
 if(opts?.offer)return rulesTable()&&Engine.offerFaces(state,p,c).some(f=>f.face===(opts.face||0)&&!!f.adventure===!!opts.adventure&&f.alt===opts.alt)&&Engine.modesNow(state,p,c).length>0;
 if(zone==='exile'&&c.onAdventure&&opts?.alt!=='freeCast')return p===ME&&advReady(c);
 if(zone==='hand'&&p===ME&&!c.face&&!opts?.alt&&Engine.support(c).modal){if(!rulesTable()||state.priority!==ME||state.result||state.pending||['opening','attack','block','discard'].includes(state.phase))return false;return faceOk(c,0)||faceOk(c,1);}
 if(zone==='hand'&&p===ME&&!c.abilityProfile&&!opts?.alt&&Engine.support(c).adventure&&rulesTable()&&state.priority===ME&&!state.result&&!state.pending&&!['opening','attack','block','discard'].includes(state.phase)&&sideOk(advView(c)))return true;
 const extra=Engine.extraChoices(state,p,c,opts);
 if(extra&&extra.length<Engine.extraPickCount(c,opts))return false;
 const permitted=zone==='field'&&opts?.prepared&&state.players[p].field.some(f=>f.id===c.id&&f.prepared&&Engine.support(f).prepare)||zone==='hand'||zone==='commandZone'&&c.isCommander||zone==='exile'&&(Engine.exileCastable(state,c,p)||opts?.alt==='airbend'&&c.airbent)&&!Engine.isLand(c)||zone==='library'&&Engine.topPermission(state,p,state.players[p].library[0])||
  zone==='graveyard'&&Engine.graveCasting(state,p,c,opts?.grave);
 if(!rulesTable()||p!==ME||!permitted||state.priority!==ME||state.result||state.pending||['opening','attack','block','discard'].includes(state.phase))return false;
 if(Engine.isLand(c))return state.active===ME&&['main1','main2'].includes(state.phase)&&!state.stack.length&&Engine.landPlaysRemaining(state.players[ME])>0;
 if(opts?.alt&&!Engine.canAlt(state,ME,c,opts.alt))return false;
 if(!Engine.canCastNow(state,ME,c,opts))return false;
 // A cost the engine can't read is paid by hand (tap the lands yourself), so it is always castable at the right time.
 if(!opts?.alt&&!opts?.grave&&!Engine.simpleCost(c))return true;
 if(opts?.grave==='harmonize'&&opts.harmony===undefined)return Engine.harmonizePlan(state,ME,c,null,opts)!==undefined&&Engine.modesNow(state,ME,c).length>0;
 const me=Engine.payingPlayer(state,ME,c,opts),prof=Engine.support(c);
 if(opts?.kicked&&prof.teamwork!=null&&!Engine.teamworkPlan(state,ME,c,opts.team))return false;
 if(Engine.payment(me,Engine.costFor(state,ME,c,null,opts))&&Engine.modesNow(state,ME,c).length)return true;
 if(opts?.alt||opts?.grave||!prof.bargainDiscount&&!prof.blightFee&&prof.kickedTarget===undefined)return false;
 if(prof.evidenceN&&!Engine.evidencePlan(state,ME,c,prof.evidenceN))return false;
 if(['bargain','sacrifice','blight'].includes(prof.optCost)&&!Engine.kickerChoices(state,ME,c).length)return false;
 if(prof.teamwork!=null&&!Engine.teamworkPlan(state,ME,c))return false;
 return !!Engine.payment(Engine.payingPlayer(state,ME,c,{kicked:true}),Engine.costFor(state,ME,c,null,{kicked:true}))&&
  (!Engine.targetKind(c,null,true)||Engine.targets(state,ME,c,null,true).length>0);
}
function chooseTarget(target){
 if(!intent)return;const c=myCast(intent.id);if(!c){intent=null;render();return;}
 const kind=Engine.targetKind(c,intent.mode,intent.kicked),picks=intent.picks||[],optional=Array.isArray(kind)&&kind[picks.length]?.startsWith('?');
 const legal=castTargets(c,picks);
 if(!(target===null&&optional)&&!legal.includes(target)){$('dl-feedback').textContent='That is not a legal target for '+c.name+'. Choose a highlighted one.';return;}
 if(Array.isArray(kind)){
  intent.picks=[...picks,target];
  while(intent.picks.length<kind.length){
   if(!kind[intent.picks.length].startsWith('?')||castTargets(c,intent.picks).length){render();return;}
   intent.picks.push(null);
  }
  target=intent.picks;
 }
 intent.target=target;if(typeof autoPayOn==='function'&&autoPayOn()&&intent.grave!=='harmonize'&&!Engine.support(c).kicker&&!Engine.support(c).buyback&&Engine.casualtyOf(state,ME,c)==null&&!Engine.replicateCost(state,ME,c)&&!Engine.support(c).squad&&Engine.conspireChoices(state,ME,c).length<2&&!Engine.support(c).x&&Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,target,intent))){intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,target,intent));confirmCast();return;}render();
}
function beginCast(c,target=null,picked=false,opts={}){
 if(opts.prepared)c=preparedView(c);
 if(opts.fuse)c=Engine.fusedView(c);
 if(opts.faceDown)c=Engine.faceDownView(c);
 if(opts.alt==='prototype')c=Engine.prototypeView(c);
 if(opts.alt==='awaken')c=Engine.awakenView(c);
 if(!c)return;
 const zone=castZone(c);if(!canPlay(c,ME,zone,opts))return;
 if(zone!=='library'&&!picked&&!c.face&&Engine.support(c).modal){intent={id:c.id,name:c.name,needsSide:true,modal:true,payment:[],target:null};render();return;}
 if(zone==='hand'&&Engine.support(c).adventure&&!c.abilityProfile&&opts.alt!=='freeCast'&&!opts.creatureSide){const both=sideOk(c);intent={id:c.id,name:c.name,needsSide:true,creatureOk:both,payment:[],target:null};render();return;}
 if(opts.grave==='harmonize')opts={...opts,harmony:Engine.harmonizePlan(state,ME,c,target,opts)};
 const prof=Engine.support(c),striveCount=prof.strive?Math.min(1,Engine.striveTargets(state,ME,c).length):null;
 intent={striveCount,id:c.id,name:c.name,prepared:!!opts.prepared,fuse:opts.fuse,adventure:!!c.abilityProfile?.isAdventure,face:c.face||0,kind:prof.kind,needsMode:!!prof.modes,mode:null,kicked:false,sneak:opts.sneak,alt:opts.alt,behold:opts.behold,faceDown:opts.faceDown,offer:opts.offer,grave:opts.grave,harmony:opts.harmony,needsExtra:!!Engine.extraChoices(state,ME,c,opts),extra:null,x:prof.x?Engine.maxX(state,ME,c,target,opts):undefined,needsTarget:!!prof.target&&striveCount!==0,byHand:!opts.offer&&!opts.grave&&!opts.sneak&&!opts.alt&&!Engine.simpleCost(c),target,payment:[]};const view=myCast(intent.id)||c;if(prof.xTarget){intent.needsTarget=!!Engine.targetKind(view);intent.target=null;}intent.payment=!intent.byHand&&Engine.payment(Engine.payingPlayer(state,ME,view,intent),Engine.costFor(state,ME,view,null,intent))||[];
 // AUTO-TAP MANA: a spell with nothing to choose casts on the spot, lands tapped for it.
 if(Engine.casualtyOf(state,ME,c)==null&&typeof autoPayOn==='function'&&autoPayOn()&&!intent.byHand&&!intent.needsMode&&!prof.kicker&&!prof.buyback&&!intent.needsExtra&&!prof.strive&&prof.casualty==null&&!Engine.replicateCost(state,ME,c)&&!prof.squad&&Engine.conspireChoices(state,ME,c).length<2&&!prof.x&&(!intent.needsTarget||target)&&intent.grave!=='harmonize'){confirmCast();return;}
 render();
}
function confirmCast(){
 if(!intent)return;const c=myCast(intent.id);if(!c||!canPlay(c,ME,castZone(c),intent)){$('dl-feedback').textContent='This spell is no longer playable. Cancel and choose again.';return;}
 if(needsExtra()){$('dl-feedback').textContent='Choose the additional cost first.';return;}
 if(intent.conspire?.length%2){$('dl-feedback').textContent='Choose a pair of creatures for Conspire.';return;}
 if(intent.needsTarget&&!intent.target){$('dl-feedback').textContent='Choose a highlighted target first.';return;}
 const cost=Engine.costFor(state,ME,c,intent.target,intent);
 if(!intent.byHand&&!Engine.payment(Engine.payingPlayer(state,ME,c,intent),cost,intent.payment)){$('dl-feedback').textContent='Select untapped lands that pay '+(cost.replace(/\{for:[^}]*\}/,'').replace('{any-type}','')||'{0}')+'.';return;}
 act(()=>Engine.cast(state,ME,c.id,intent.target,intent.payment,{prepared:!!intent.prepared,mode:intent.mode,kicked:intent.kicked,sneak:intent.sneak,alt:intent.alt,behold:intent.behold,faceDown:!!intent.faceDown,kickSac:intent.kickSac,evidence:intent.evidence,casualty:intent.casualty,replicate:intent.replicate,squad:intent.squad,conspire:intent.conspire,team:intent.team,offer:!!intent.offer,grave:intent.grave,harmony:intent.harmony,buyback:!!intent.buyback,extra:intent.extra,x:intent.x,fuse:!!intent.fuse,adventure:!!intent.adventure,face:intent.face||0}));
}
// CHOOSE ONE: a button per mode that can be chosen now; then target and payment as usual.
function chooseMode(c,i){const prof=Engine.support(c);intent.mode=i;intent.needsMode=false;intent.needsTarget=[].concat(i).some(k=>prof.modes[k].target);intent.target=null;
 if(!intent.byHand)intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,null,intent))||[];
 if(typeof autoPayOn==='function'&&autoPayOn()&&!intent.byHand&&!prof.kicker&&!prof.buyback&&!prof.extraCost&&!intent.needsExtra&&!prof.x&&!intent.needsTarget){intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,null,intent))||[];confirmCast();return;}render();}
function renderCasting(add){
 const c=myCast(intent.id);if(!c){intent=null;return;}
 if(intent.needsSide&&intent.modal){$('dl-prompt').textContent='Play which face? · '+c.card_faces[0].name+' or '+c.card_faces[1].name;$('dl-feedback').textContent='';
  for(const i of [0,1]){const f=c.card_faces[i],v={...c,face:i},isL=Engine.isLand(v);
   add((isL?'Play ':'Cast ')+f.name+(isL?' (land)':' '+(f.mana_cost||'')),()=>{intent=null;if(isL){act(()=>Engine.land(state,ME,c.id,{face:i}));return;}c.face=i;beginCast(c,null,true);if(!intent)c.face=0;render();});
   const b=$('dl-controls').lastElementChild;if(b)b.disabled=!faceOk(c,i);}
  add('Cancel',()=>{intent=null;render();});return;}
 if(intent.needsSide){const prof=Engine.support(c),front=c.card_faces?.[0]?.name||c.name;$('dl-prompt').textContent='Cast which half? · '+c.name;$('dl-feedback').textContent='An Adventure goes to exile after it resolves; then you can cast '+front+' from there.';
  add('Cast '+front+' '+Engine.costOf(c),()=>{intent=null;beginCast(c,null,false,{creatureSide:true});});const b1=$('dl-controls').lastElementChild;if(b1)b1.disabled=!intent.creatureOk;
  add('Adventure · '+prof.adventure.advName+' '+prof.adventure.advCost,()=>{intent=null;c.abilityProfile=prof.adventure;beginCast(c);if(!intent){delete c.abilityProfile;render();}});const b2=$('dl-controls').lastElementChild;if(b2)b2.disabled=!sideOk(advView(c));
  add('Cancel casting',()=>{intent=null;render();});return;}
 if(intent.needsMode){const prof=Engine.support(c),ok=Engine.modesNow(state,ME,c);$('dl-prompt').textContent='Choose one · '+c.name;$('dl-feedback').textContent='';
  const lo=prof.pick?.[0]||1,hi=Engine.modeLimit(state,ME,c);
  if(prof.blightModes){
   prof.modes.forEach((m,i)=>{add(m.text,()=>{intent.kicked=false;intent.kickSac=null;chooseMode(c,i);});$('dl-controls').lastElementChild.disabled=!ok.includes(i);});
   const creatures=Engine.kickerChoices(state,ME,c),both=[0,1];
   add('Blight '+prof.blightN+' · choose both modes',()=>{intent.kicked=true;intent.kickSac=creatures[0].id;chooseMode(c,both);});
   $('dl-controls').lastElementChild.disabled=!creatures.length||!Engine.hasTargets(state,ME,c,both,true);
  }else if(prof.teamworkModes){
   prof.modes.forEach((m,i)=>{add(m.text,()=>{intent.kicked=false;intent.team=null;chooseMode(c,i);});$('dl-controls').lastElementChild.disabled=!ok.includes(i);});
   const team=Engine.teamworkPlan(state,ME,c),both=[0,1];
   add('Teamwork · choose both modes',()=>{intent.kicked=true;intent.team=team.map(f=>f.id);chooseMode(c,both);});
   $('dl-controls').lastElementChild.disabled=!team||!Engine.hasTargets(state,ME,c,both,true);
  }else if(hi===1)prof.modes.forEach((m,i)=>{add(m.text,()=>chooseMode(c,i));const b=$('dl-controls').lastElementChild;if(b)b.disabled=!ok.includes(i);});
  else if(prof.repeat){
   const sel=intent.modeSel||(intent.modeSel=[]),spent=sel.reduce((n,i)=>n+prof.modes[i].weight,0);
   $('dl-prompt').textContent=(prof.budget?'Choose modes · '+spent+' / '+prof.budget+' pawprints':(lo===hi?'Choose '+lo:'Choose up to '+hi)+' · '+sel.length+' selected')+' · '+c.name;
   prof.modes.forEach((m,i)=>{
    const count=sel.filter(j=>j===i).length;
    add((prof.budget?m.weight+' pawprint'+(m.weight===1?'':'s')+' · ':'')+(count?'×'+count+' · ':'')+m.text,()=>{sel.push(i);render();});
    $('dl-controls').lastElementChild.disabled=!ok.includes(i)||sel.length===hi||!!prof.budget&&spent+m.weight>prof.budget;
    if(count)add('Remove one selection for mode '+(i+1),()=>{sel.splice(sel.lastIndexOf(i),1);render();});
   });
   add('Confirm modes',()=>chooseMode(c,sel.slice().sort((a,b)=>a-b)));
   $('dl-controls').lastElementChild.disabled=!Engine.modesOk(prof,sel);
  }else{// Tap modes on and off, then confirm.
   const sel=intent.modeSel||(intent.modeSel=[]);$('dl-prompt').textContent=(prof.spree?'Spree · choose one or more (each adds its cost)':lo===2?'Choose two':lo===hi?'Choose '+lo:hi>2?'Choose one or more':'Choose one or both')+' · '+c.name;
   prof.modes.forEach((m,i)=>{add((sel.includes(i)?'✓ ':'')+m.text,()=>{intent.modeSel=sel.includes(i)?sel.filter(x=>x!==i):[...sel,i];render();});const b=$('dl-controls').lastElementChild;if(b)b.disabled=!ok.includes(i)&&!sel.includes(i);});
   add('Confirm '+sel.length+' mode'+(sel.length===1?'':'s'),()=>chooseMode(c,sel.slice().sort((a,b)=>a-b)));const b=$('dl-controls').lastElementChild;if(b)b.disabled=!Engine.modesOk(prof,sel,undefined,hi)||!!(prof.modeCondition||prof.dualModes||prof.spree)&&!Engine.hasTargets(state,ME,c,sel);}
  if(prof.entwine){
   const all=prof.modes.map((_,i)=>i);
   add('Entwine '+prof.entwine+' · Choose all modes',()=>chooseMode(c,all));
   $('dl-controls').lastElementChild.disabled=!Engine.hasTargets(state,ME,c,all)||
    !Engine.payment(Engine.payingPlayer(state,ME,c,{...intent,mode:all}),Engine.costFor(state,ME,c,null,{...intent,mode:all}));
  }
  add('Cancel casting',()=>{intent=null;render();});return;}
 const kicker=Engine.support(c).kicker;
 if(Engine.support(c).x){
  const top=Engine.maxX(state,ME,c,intent.target,intent),setX=v=>{
   const oldCount=extraCount();intent.x=Math.max(0,Math.min(top,v));
   if(Engine.support(c).xTarget){intent.needsTarget=intent.x>0;intent.target=null;intent.picks=[];}
   if(oldCount!==extraCount())intent.extra=null;
   const picked=intent.picks?.length?intent.picks:[].concat(intent.target||[]);
   if(picked.some((id,i)=>id&&!castTargets(c,picked.slice(0,i)).includes(id))){intent.target=null;intent.picks=[];}
   intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
  };
  if(intent.x>top){setX(top);return;}
  add('X − 1',()=>setX(intent.x-1));const lo=$('dl-controls').lastElementChild;if(lo)lo.disabled=intent.x<=0;
  add('X = '+intent.x+' · + 1',()=>setX(intent.x+1));const hi=$('dl-controls').lastElementChild;if(hi)hi.disabled=intent.x>=top;
 }
 if(needsExtra()){const rules=Engine.support(c),sac=rules.extraCost==='sacrifice'||intent.grave==='native'&&rules.graveCast?.extra==='sacrifice',exile=intentExile(),selection=rules.additionalSelection;$('dl-prompt').textContent=(intent.alt==='flexPay'?Engine.support(c).flexPay.label+(extraCount()>1?' ('+(intent.extra?.length||0)+' selected)':''):intent.alt==='pitch'?'Exile a '+Engine.support(c).pitch.label+' card from your hand':exile?'Exile '+extraCount()+' '+(exile.type?exile.type+' ':'')+'cards from your graveyard ('+(intent.extra?.length||0)+' selected)':rules.additionalPayment?(rules.additionalPayment.action==='sacrificeOrDiscard'?'Sacrifice an artifact or discard a card':rules.additionalPayment.action==='return'?'Return a '+rules.additionalPayment.noun+' to its owner’s hand':rules.additionalPayment.action==='tap'?'Tap '+extraCount()+' untapped '+rules.additionalPayment.noun:rules.additionalPayment.action==='life'?'Choose life or mana':rules.additionalPayment.action==='behold'?'Behold a '+rules.additionalPayment.noun:(rules.additionalPayment.action==='discard'?'Discard a ':'Sacrifice a ')+rules.additionalPayment.noun):selection?(sac?'Sacrifice ':'Discard ')+extraCount()+' '+selection.noun:sac&&intent.grave==='native'&&rules.graveCast?.extra==='sacrifice'?'Sacrifice an artifact or creature':sac?(({land:'Sacrifice a land',artifact:'Sacrifice an artifact or creature','artifact-only':'Sacrifice an artifact'}[Engine.support(c).extraSac]||'Sacrifice a creature')):intent.grave==='beam'?'Return a creature you control to its owner’s hand':intent.grave==='retrace'?'Discard a land card':'Discard a card')+' · additional cost for '+c.name;
  $('dl-feedback').textContent='Tap a glowing card.';
  if(Engine.extraChoices(state,ME,c,intent)?.includes('pay-mana'))
   add('Pay '+rules.additionalPayment.mana+' instead',()=>{
    intent.extra='pay-mana';intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
   });
  if(Engine.extraChoices(state,ME,c,intent)?.includes('pay-life'))
   add('Pay '+Engine.support(c).discardOrLife+' life',()=>{
    intent.extra='pay-life';intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
   });
  add('Cancel casting',()=>{intent=null;render();});return;}
 const needsTarget=intent.needsTarget&&!intent.target;
 $('dl-prompt').textContent=(needsTarget?'Choose a highlighted target · ':intent.byHand?'Pay by hand · tap the lands this cost needs, then confirm · ':'Review payment · ')+(intent.adventure?Engine.support(c).advName+' (Adventure)':c.name)+' '+((Engine.costFor(state,ME,c,intent.target,intent).replace(/\{for:[^}]*\}/,'')||'{0}').replace('{convoke}',' · convoke: your creatures can help pay').replace('{improvise}',' · improvise: your artifacts can help pay').replace(/\{waterbend:(\d+)\}/,' · Waterbend $1: your creatures and artifacts can help pay')+(Engine.support(c).delve&&state.players[ME].graveyard.length?' · delve: graveyard cards pay the generic part':''));
 const life=(Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent),intent.payment)?.lifePaid||0)+Engine.additionalLife(c,intent);
 $('dl-feedback').textContent=(life?'Pay '+life+' life. ':'')+'Glowing lands will tap when you confirm. Click your untapped lands to change payment.'+(intent.target?' Target: '+targetLabel(intent.target)+'.':'');
 if(intent.striveCount!=null){
  const count=intent.striveCount,max=Engine.striveTargets(state,ME,c).length;
  const change=n=>{
   intent.striveCount=n;intent.needsTarget=n>0;intent.target=null;intent.picks=[];
   const view=myCast(intent.id);intent.payment=Engine.payment(Engine.payingPlayer(state,ME,view,intent),Engine.costFor(state,ME,view,null,intent))||[];render();
  };
  add('Choose one fewer target · '+count+' total',()=>change(count-1));
  $('dl-controls').lastElementChild.disabled=count===0;
  add('Choose one more target · '+Engine.support(c).strive,()=>change(count+1));
  $('dl-controls').lastElementChild.disabled=count>=max;
 }
 if(intent.grave==='harmonize'){
  const setHelper=id=>{intent.harmony=id;intent.x=Math.min(intent.x||0,Engine.maxX(state,ME,c,intent.target,intent));
   intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();};
  if(intent.harmony)add('Pay Harmonize without tapping a creature',()=>setHelper(null));
  for(const helper of Engine.harmonizeChoices(state,ME))if(helper.id!==intent.harmony)add('Harmonize · tap '+helper.name,()=>setHelper(helper.id));
 }
 add('Auto-pay',()=>{intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();});
 add('Clear payment',()=>{intent.payment=[];render();});
 if(intent.target||intent.picks?.length)add('Change target selection',()=>{intent.target=null;intent.picks=[];render();});
 if(needsTarget&&Engine.support(c).xTarget?.optional)add('Done choosing targets',()=>{
  const picks=intent.picks||[];
  intent.target=[...picks,...Array(Math.max(0,intent.x-picks.length)).fill(null)];
  intent.picks=[];intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
 });
 if(needsTarget&&Array.isArray(Engine.targetKind(c,intent.mode,intent.kicked))&&
   Engine.targetKind(c,intent.mode,intent.kicked)[intent.picks?.length||0]?.startsWith('?'))add('Skip this target',()=>chooseTarget(null));
 if(intent.extra)add('Change '+(intent.alt==='pitch'||intentExile()?'exile selection':intent.extra==='pay-life'||Engine.support(c).additionalPayment?'additional cost':intent.alt==='flexPay'?'selected cards':Engine.support(c).extraCost==='sacrifice'?'sacrifice':'discard'),()=>{intent.extra=null;render();});
 // X: start at the most you can pay, step it down or up.
 if(Engine.casualtyOf(state,ME,c)!=null)for(const victim of Engine.casualtyChoices(state,ME,c)){
  const chosen=intent.casualty===victim.id;
  add((chosen?'✓ ':'')+'Casualty · sacrifice '+victim.name,()=>{
   intent.casualty=chosen?null:victim.id;
   intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
  });
 }
 const conspirators=Engine.conspireChoices(state,ME,c),limit=2*Engine.conspireCount(state,ME,c);
 if(conspirators.length>=2){
  const selected=intent.conspire||[];
  for(const ally of conspirators){
   const chosen=selected.includes(ally.id);
   add((chosen?'✓ ':'')+'Conspire · tap '+ally.name,()=>{
    intent.conspire=chosen?selected.filter(id=>id!==ally.id):[...selected,ally.id];
    intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
   });
   $('dl-controls').lastElementChild.disabled=!chosen&&(selected.length>=limit||intent.team?.includes(ally.id)||intent.harmony===ally.id||intent.sneak===ally.id);
  }
 }
 const repeatCosts=[['replicate','Replicate',Engine.replicateCost(state,ME,c)],['squad','Squad',Engine.support(c).squad]];
 for(const [key,label,cost] of repeatCosts)if(cost){
  const count=intent[key]||0;
  const change=n=>{
   intent[key]=n;intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
  };
  add('Remove one '+label+' payment · '+count+' selected',()=>change(count-1));
  $('dl-controls').lastElementChild.disabled=count===0;
  add(label+' · add '+cost,()=>change(count+1));
  $('dl-controls').lastElementChild.disabled=count>=30||!Engine.payment(Engine.payingPlayer(state,ME,c,intent),
   Engine.costFor(state,ME,c,intent.target,{...intent,[key]:count+1}));
 }
 const opt=Engine.support(c).optCost,ev=Engine.support(c).evidenceN,kname=opt==='waterbend'?['Waterbend selected','Waterbend {'+Engine.support(c).waterbend+'}']:opt==='evidence'?['Evidence selected','Collect evidence '+ev]:opt==='blight'?['Blight '+Engine.support(c).blightN,'Blight '+Engine.support(c).blightN+' · put counters on a creature you control']:opt==='bargain'?['Bargained','Bargain · sacrifice an artifact, enchantment or token']:opt==='sacrifice'?['Kicked','Kick it · sacrifice a permanent']:opt==='teamwork'?['Teamwork selected','Teamwork · total power '+Engine.support(c).teamwork]:opt?.startsWith('gift-')?['Gift promised','Promise the gift · opponent gets '+(opt==='gift-card'?'a card':opt==='gift-fish'?'a tapped Fish':'a '+opt[5].toUpperCase()+opt.slice(6))]:Engine.support(c).offspring?['Offspring paid','Offspring · +'+kicker]:['Kicked','Kick it · +'+kicker];
 const sacrifices=['bargain','sacrifice','blight'].includes(opt)?Engine.kickerChoices(state,ME,c):null;
 const team=opt==='teamwork'?Engine.teamworkPlan(state,ME,c):null;
 if(kicker&&!Engine.support(c).teamworkModes&&!Engine.support(c).blightModes&&(!sacrifices||sacrifices.length)&&(opt!=='teamwork'||team)&&(!ev||Engine.evidencePlan(state,ME,c,ev)))add(intent.kicked?kname[0]+' ✓ · tap to remove':kname[1],()=>{
  intent.kicked=!intent.kicked;intent.needsTarget=!!Engine.targetKind(c,intent.mode,intent.kicked);
  intent.kickSac=intent.kicked?sacrifices?.[0]?.id:null;
  if(ev)intent.evidence=intent.kicked?Engine.evidencePlan(state,ME,c,ev):null;
  intent.team=intent.kicked&&team?team.map(f=>f.id):null;
  if(intent.picks?.length||intent.target&&!castTargets(c).includes(intent.target)){intent.target=null;intent.picks=[];}
  intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();
 });
 if(intent.kicked&&ev){
  const selected=intent.evidence||[];
  add('Evidence · '+Engine.evidenceValue(state,ME,selected)+' / '+ev+' mana value',()=>{});
  $('dl-controls').lastElementChild.disabled=true;
  for(const card of Engine.evidenceCards(state,ME,c))add((selected.includes(card.id)?'✓ ':'')+card.name+' · '+(card.cmc??0),()=>{
   intent.evidence=selected.includes(card.id)?selected.filter(id=>id!==card.id):[...selected,card.id];render();
  });
 }
 if(intent.kicked&&team)for(const ally of Engine.teamworkChoices(state,ME)){
  add((intent.team.includes(ally.id)?'✓ ':'')+ally.name+' · '+Engine.pw(ally)+' power',()=>{
   intent.team=intent.team.includes(ally.id)?intent.team.filter(id=>id!==ally.id):[...intent.team,ally.id];
   intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];
   render();
  });
 }
 if(intent.kicked&&sacrifices?.length)for(const permanent of sacrifices){
  add((intent.kickSac===permanent.id?'✓ ':'')+(opt==='blight'?'Blight ':'Sacrifice ')+permanent.name,()=>{
   intent.kickSac=permanent.id;
   intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];
   render();
  });
 }
 {const bb=Engine.support(c).buyback;if(bb)add(intent.buyback?'Buyback ✓ · tap to remove':'Buyback · +'+bb,()=>{intent.buyback=!intent.buyback;intent.payment=Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent))||[];render();});}
 if(Engine.support(c).modes)add('Change mode',()=>{intent.needsMode=true;intent.mode=null;intent.modeSel=[];intent.target=null;intent.picks=[];if(Engine.support(c).teamworkModes||Engine.support(c).blightModes){intent.kicked=false;intent.team=null;intent.kickSac=null;}render();});
 add('Confirm payment & cast',confirmCast);
 const button=$('dl-controls').querySelector('.dl-primary');if(button)button.disabled=needsTarget||intent.kicked&&!!ev&&Engine.evidenceValue(state,ME,intent.evidence)<ev||!intent.byHand&&!Engine.payment(Engine.payingPlayer(state,ME,c,intent),Engine.costFor(state,ME,c,intent.target,intent),intent.payment)||!canPlay(c,ME,castZone(c),intent);
 add('Cancel casting',()=>{intent=null;render();});
}
function selectBlocker(id,attacker){
 const capacity=Engine.blockCapacity(state.players[ME].field.find(c=>c.id===id));
 const assigned=Object.keys(blocking).filter(key=>blocking[key].includes(id));
 if(capacity===1||assigned.includes(attacker)){
  for(const key of capacity===1?assigned:[attacker]){
   blocking[key]=blocking[key].filter(x=>x!==id);
   if(!blocking[key].length)delete blocking[key];
  }
  if(capacity>1){render();return;}
 }else if(assigned.length>=capacity){$('dl-feedback').textContent='This creature is already blocking as many attackers as it can.';return;}
 blocking[attacker]=[...(blocking[attacker]||[]),id];
 if(capacity===1)pendingBlocker=null;
 render();
}
function interactCard(c,context){
 if(!c)return;if(typeof coachThinking!=='undefined'&&coachThinking){$('dl-feedback').textContent='Elite opponent is thinking…';return;}
 if(!state||state.result||!context){inspect(c,context);return;}if($('dl-match').dataset.motion==='moving')return;
 const {p,zone}=context;
 if(rulesTable()&&state.pending&&!intent?.offer){if(pendingTarget()&&state.pending.ids.includes(c.id)){act(()=>Engine.targetDone(state,ME,c.id));return;}inspect(c,context);return;}
 if(needsExtra()){if(p===ME&&targetsNow().includes(c.id)){const picks=intent.extra||[];intent.extra=intentExile()||extraCount()>1?(picks.includes(c.id)?picks.filter(id=>id!==c.id):[...picks,c.id]):c.id;intent.payment=Engine.payment(Engine.payingPlayer(state,ME,myCast(intent.id),intent),Engine.costFor(state,ME,myCast(intent.id),intent.target,intent))||[];render();}else $('dl-feedback').textContent='Choose an eligible card.';return;}
 if(intent){if(intent.needsTarget&&!intent.target&&targetsNow().includes(c.id))chooseTarget(c.id);else if(p===ME&&zone==='field'&&(Engine.waterbendCost(myCast(intent.id)||{},intent)&&Engine.canWaterbend(c)||Engine.manaColors(c).length||Engine.hasConvoke(state,ME,myCast(intent.id)||{})&&Engine.isCreature(c)||Engine.support(myCast(intent.id)||{}).improvise&&/\bArtifact\b/.test(c.type_line||''))&&!c.tapped){intent.payment=intent.payment.includes(c.id)?intent.payment.filter(id=>id!==c.id):[...intent.payment,c.id];render();}else if(intent.needsTarget&&!intent.target)chooseTarget(c.id);return;}
 if(state.phase==='opening'&&zone==='hand'&&!state.players[p].kept&&(p===ME||state.mode==='manual')){if(!state.players[p].mulligans){inspect(c,context);return;}bottom=bottom.includes(c.id)?bottom.filter(id=>id!==c.id):[...bottom,c.id];render();return;}
 if(rulesTable()&&state.phase==='attack'&&state.active===ME&&p===ME&&zone==='field'&&Engine.canAttack(c,state.players[state.players.length>2?attackDef:1-ME],state)){attacks=attacks.includes(c.id)?attacks.filter(id=>id!==c.id):[...attacks,c.id];render();return;}
 if(rulesTable()&&iBlock()&&zone==='field'){
  if(p===ME&&!c.tapped&&Engine.isCreature(c)){pendingBlocker=pendingBlocker===c.id?null:c.id;render();return;}
  if(p===state.active&&pendingBlocker&&state.attackers.includes(c.id)&&(state.defOf?.[c.id]??0)===0){const why=Engine.blockProblem(state.players[ME].field.find(x=>x.id===pendingBlocker),c);if(why){$('dl-feedback').textContent=why;return;}selectBlocker(pendingBlocker,c.id);return;}
 }
 if(rulesTable()&&zone==='hand'&&p===ME&&state.phase==='discard'&&state.active===ME){act(()=>Engine.discard(state,ME,c.id));return;}
 if(canPlay(c,zone==='exile'?0:p,zone)){
  if(zone==='exile'&&c.onAdventure){act(()=>Engine.cast(state,ME,c.id,null));return;}
  if(zone==='hand'&&!c.face&&Engine.support(c).modal){beginCast(c);return;}
  if(Engine.isLand(c))act(()=>Engine.land(state,ME,c.id));else beginCast(c);return;
 }
 inspect(c,context);
}
function gameCard(c,p,zone,extra=''){
 if(!state.result&&(c.hiddenExile||c.exilePermission?.hidden&&c.exilePermission.seat!==0))return cardHtml({name:'Face-down exiled card'});
 if(p!==0&&c.foretoldTurn!=null&&!state.result)return cardHtml({name:'Foretold card'});
 const targetable=(!!intent||pendingTarget())&&(['field','stack','graveyard','exile'].includes(zone)||needsExtra()&&zone==='hand')&&targetsNow().includes(c.id);
 return cardHtml(c,'data-card="'+c.id+'"'+(zone==='field'&&Engine.isLand(c)?' data-mana="'+esc((c.produced_mana||[]).filter(x=>/^[WUBRGC]$/.test(x)).join('').slice(0,2)||'C')+'"':'')+' data-payment="'+!!(intent&&p===0&&zone==='field'&&intent.payment.includes(c.id))+'" data-casting="'+!!(intent&&intent.id===c.id)+'" data-playable="'+(canPlay(c,zone==='exile'?0:p,zone)||zone==='field'&&p===0&&canUseAbility(c))+'" data-selected="'+(bottom.includes(c.id)||attacks.includes(c.id)||pendingBlocker===c.id||!!(Array.isArray(intent?.extra)&&intent.extra.includes(c.id)))+'" data-targetable="'+targetable+'" data-attacking="'+(state.attackers.includes(c.id)&&/combat|attack|block/.test(state.phase)||attacks.includes(c.id))+'" data-blocker="'+[...Object.values(state.blocks).flat(),...Object.values(blocking).flat()].includes(c.id)+'" data-sick="'+(rulesTable()&&zone==='field'&&Engine.isCreature(c)&&!!c.sick&&!Engine.has(c,'haste'))+'" data-attached="'+(zone==='field'&&!!c.attachedTo&&!/^player\d+$/.test(c.attachedTo))+'"'+(zone==='field'&&c.attachedTo?' title="Attached to '+esc(/^player\d+$/.test(c.attachedTo)?seatName(Number(c.attachedTo.slice(6))):locate(c.attachedTo)?.c.name||'a permanent')+'"':''),extra);
}
// BY HAND (step 4): the game waits while you apply a card's text with the table tools.
function renderByHand(add){
 const x=state.pending;$('dl-prompt').textContent=x.id?'Resolve by hand · '+x.name+(x.controller?' (opponent’s card)':'')+(x.text?': '+x.text.replace(/\s*\n\s*/g,' '):''):'Apply an effect by hand';
 $('dl-feedback').textContent='Use the buttons, or tap any card to move it, add counters or deal damage. Tap Done when you’re finished.';
 add('Done · continue',()=>act(()=>Engine.byHandDone(state,ME)));
 for(const [p,who] of [[0,'You'],[1,'Opponent']]){for(const value of [-1,1])add(who+' '+(value>0?'+':'')+value+' life',()=>act(()=>Engine.manual(state,{player:p,kind:'life',value})));add(p?'Opponent draws':'You draw',()=>act(()=>Engine.manual(state,{player:p,kind:'draw'})));if(typeof tokenDialog==='function')add(p?'Opponent tokens':'Your tokens',()=>tokenDialog(p));}
 if(!state.librarySearch)add('Search your library',()=>act(()=>Engine.manual(state,{player:0,kind:'search'})));
}
// SCRY / SURVEIL pick screen: tap the cards that go to the bottom (or the graveyard), then confirm.
let lookAway=[];
// A trigger with a target ("When this enters, …target…"): the prompt names it; tap a glowing card or a life total.
function renderTarget(add){
 const T=state.pending;$('dl-prompt').textContent=T.controller===ME?'Choose a target · '+T.name.replace(/ · choose a target$/,''):'Opponent is choosing a target…';
 $('dl-feedback').textContent=T.text?T.text.replace(/\([^)]*\)/g,''):'';
 if(T.controller===ME&&['spellCopy','redirectMany'].includes(T.mode)){
  add('Keep all original targets',()=>act(()=>Engine.targetDone(state,ME,'keep-original')));
  if(T.canKeep)add('Keep this original target',()=>act(()=>Engine.targetDone(state,ME,'keep-this-target')));
 }
 if(T.controller===ME&&T.optional)add(T.picks?.length?'Skip this target':'Choose no target',()=>act(()=>Engine.targetDone(state,ME,null)));
}
function renderLook(add){
 const L=state.pending,x=state.players[L.controller];lookAway=lookAway.filter(id=>L.ids.includes(id));
 if(L.mode==='openingPermanent'){
  $('dl-prompt').textContent='You may begin with these cards on the battlefield.';
  $('dl-feedback').textContent='';
  add('Finish opening decisions',()=>act(()=>Engine.lookDone(state,L.controller,[])));
  for(const c of x.hand.filter(c=>L.ids.includes(c.id)))add('Begin with '+c.name,()=>act(()=>Engine.lookDone(state,L.controller,[c.id])));
  return;
 }
 if(L.mode==='castOffer'){
  if(intent?.offer){renderCasting(add);return;}
  const c=(L.zone==='graveyard'?state.players.flatMap(p=>p.graveyard):x.exile).find(c=>c.id===L.card);
  $('dl-prompt').textContent=L.name+' · '+(c?.name||'choose whether to cast');
  $('dl-feedback').textContent='';
  for(const option of Engine.offerFaces(state,L.controller,c)){
   const opts={offer:true,face:option.face,adventure:option.adventure,alt:option.alt};
   const label=option.adventure?Engine.support(option.card).advName:option.face?c.card_faces[1].name:c.card_faces?.[0]?.name||c.name;
   add('Cast '+label+(option.alt==='prototype'?' as a prototype':'')+(L.costOverride?' for '+L.costOverride:' without paying its mana cost'),()=>{
    c.face=option.face;c.abilityProfile=option.card.abilityProfile;
    beginCast(c,null,true,opts);
   });
   $('dl-controls').lastElementChild.disabled=!Engine.modesNow(state,L.controller,option.card).length;
  }
  add(['discover','first-nonland'].includes(L.kindName)?'Put into hand':'Decline',()=>{
   if(c){c.face=0;delete c.abilityProfile;}
   act(()=>Engine.lookDone(state,L.controller,[]));
  });
  return;
 }
 if(L.mode==='legendKeep'){
  $('dl-prompt').textContent='Choose which '+L.name+' to keep';
  $('dl-feedback').textContent='';
  const gallery=document.createElement('div');gallery.className='dl-gallery dl-look';
  gallery.innerHTML=x.field.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');
  $('dl-controls').append(gallery);
  add('Keep selected permanent',()=>{const ids=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));});
  $('dl-controls').lastElementChild.disabled=lookAway.length!==1;
  return;
 }
 if(L.mode==='encodeCipher'){
  $('dl-prompt').textContent=L.name+' · Choose a creature to encode';
  $('dl-feedback').textContent='';
  const finish=ids=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));};
  const gallery=document.createElement('div');gallery.className='dl-gallery dl-look';
  gallery.innerHTML=x.field.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');
  $('dl-controls').append(gallery);
  add('Encode on selected creature',()=>finish(lookAway));$('dl-controls').lastElementChild.disabled=lookAway.length!==1;
  add('Decline',()=>finish([]));return;
 }
 if(L.mode==='devour'){
  $('dl-prompt').textContent=L.name+' · Choose creatures to sacrifice';
  $('dl-feedback').textContent=lookAway.length+' selected';
  const selected=lookAway.slice();
  const list=document.createElement('div');list.className='dl-gallery dl-look';
  list.innerHTML=x.field.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+selected.includes(c.id)+'"')).join('');
  $('dl-controls').append(list);
  add(selected.length?'Sacrifice selected creatures':'Enter without sacrificing',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,selected));});
  return;
 }
 if(L.mode==='craft'){
  $('dl-prompt').textContent=L.name+' · Choose '+L.n+' craft material'+(L.n===1?'':'s');
  $('dl-feedback').textContent=lookAway.length+' selected';
  for(const choice of L.choices)add((lookAway.includes(choice.id)?'✓ ':'')+choice.label,()=>{
   if(lookAway.includes(choice.id))lookAway=lookAway.filter(id=>id!==choice.id);
   else if(L.n===1)lookAway=[choice.id];
   else if(lookAway.length<L.n)lookAway=[...lookAway,choice.id];
   render();
  });
  const finish=ids=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));};
  add('Exile materials and craft',()=>finish(lookAway));
  $('dl-controls').lastElementChild.disabled=lookAway.length!==L.n;
  add('Cancel crafting',()=>finish([]));
  return;
 }
 if(L.mode==='proliferate'){
  $('dl-prompt').textContent='Choose any number of permanents or players with counters.';
  $('dl-feedback').textContent='';
  for(const choice of L.choices){
   const seat=/^player\d+$/.test(choice.id)?Number(choice.id.slice(6)):null;
   const label=seat===null?choice.label:(seat===0?'You':state.players[seat].name||'Opponent')+choice.label.slice(choice.label.indexOf(' ('));
   add((lookAway.includes(choice.id)?'✓ ':'')+label,()=>{
    lookAway=lookAway.includes(choice.id)?lookAway.filter(id=>id!==choice.id):[...lookAway,choice.id];render();
   });
  }
  add('Confirm proliferate choices',()=>{const ids=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));});
  return;
 }
 if(L.mode==='rikuModes'){
  $('dl-prompt').textContent=L.name+' · '+lookAway.length+' selected';$('dl-feedback').textContent='Choose each mode at most once. You may choose none.';
  for(const choice of L.choices){const picked=lookAway.includes(choice.id);add((picked?'✓ ':'')+choice.label,()=>{lookAway=picked?lookAway.filter(id=>id!==choice.id):[...lookAway,choice.id];render();});$('dl-controls').lastElementChild.disabled=!picked&&lookAway.length>=L.n;}
  add('Confirm modes',()=>{const ids=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));});return;
 }
 if(L.mode==='chooseColors'){
  $('dl-prompt').textContent=L.name+' · '+(L.n===1?'Choose a color':'Choose one or more colors');
  $('dl-feedback').textContent='';
  for(const choice of L.choices)add((lookAway.includes(choice.id)?'✓ ':'')+choice.label,()=>{
   lookAway=lookAway.includes(choice.id)?lookAway.filter(id=>id!==choice.id):L.n===1?[choice.id]:[...lookAway,choice.id];render();
  });
  add('Confirm colors',()=>{const colors=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,colors));});
  $('dl-controls').lastElementChild.disabled=!lookAway.length;
  return;
 }
 if(L.mode==='effectChoice'||L.mode==='recruitAura'||L.mode==='entryChoice'){
  $('dl-prompt').textContent=L.name+' · choose one';
  $('dl-feedback').textContent='';
  for(const c of L.choices)add(c.label||c.text,()=>act(()=>Engine.lookDone(state,L.controller,[c.id])));
  if(L.revealed?.length){const gallery=document.createElement('div');gallery.className='dl-gallery dl-look';gallery.innerHTML=L.revealed.map(c=>cardHtml(c)).join('');$('dl-controls').prepend(gallery);}
  return;
 }
 if(L.mode==='viewHand'){
  $('dl-prompt').textContent=L.name+' · View the chosen player’s hand';$('dl-feedback').textContent=L.revealed.length?'':'The hand is empty.';
  add('Done',()=>act(()=>Engine.lookDone(state,L.controller,[])));
  const gallery=document.createElement('div');gallery.className='dl-gallery dl-look';
  gallery.innerHTML=L.revealed.map(c=>cardHtml(c)).join('');$('dl-controls').prepend(gallery);return;
 }
 if(L.mode==='revealHand'){
  const pick=lookAway.at(-1),verb=L.exile?'Exile':'Discard';
  $('dl-prompt').textContent=L.name+' · choose a revealed card to '+verb.toLowerCase()+'.';
  $('dl-feedback').textContent='';
  const finish=ids=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));};
  add(verb+' selected card',()=>finish([pick]));$('dl-controls').lastElementChild.disabled=!pick;
  if(L.optional)add('Choose no card',()=>finish([]));
  const gallery=document.createElement('div');gallery.className='dl-gallery dl-look';
  gallery.innerHTML=L.revealed.map(c=>cardHtml(c,L.ids.includes(c.id)?'data-look="'+c.id+'" data-selected="'+(c.id===pick)+'"':'')).join('');
  $('dl-controls').prepend(gallery);return;
 }
 if(L.mode==='payOffer'){
  $('dl-prompt').textContent=L.name+' · pay the optional cost?';$('dl-feedback').textContent='';
  add(L.payLabel||'Pay '+L.cost+(L.life?' and '+L.life+' life':''),()=>act(()=>Engine.lookDone(state,L.controller,['pay'])));
  add('Decline',()=>act(()=>Engine.lookDone(state,L.controller,[])));return;
 }
 if(L.mode==='selectTop'||L.mode==='orderTop'){
  const order=L.mode==='orderTop',cards=(order?L.ids:L.shown).map(id=>x.library.find(c=>c.id===id)).filter(Boolean);
  const chosen=lookAway.slice(),spent=chosen.reduce((n,id)=>n+Number(cards.find(c=>c.id===id)?.cmc||0),0);
  const valid=order?chosen.length===L.ids.length:chosen.length>=L.min&&chosen.length<=L.max&&(L.budget==null||spent<=L.budget);
  $('dl-prompt').textContent=L.name+' · '+(order?'Choose the order for the bottom of your library.':L.destination==='manifest'?'Choose a card to manifest.':L.destination==='cloak'?'Choose a card to cloak.':L.destination==='plot'?'Choose up to one card to plot.':L.fallbackMove?(L.destination==='gy'?'You may put this card into your graveyard.':'You may put this card on the bottom of your library.'):L.min===L.max?'Choose '+L.max+' '+(L.max===1?'card.':'cards.'):'Choose up to '+L.max+' '+(L.max===1?'card.':'cards.'));
  $('dl-feedback').textContent=order&&chosen.length?chosen.map(id=>cards.find(c=>c.id===id)?.name).join(' → '):L.budget!=null?'Total mana value '+spent+' of '+L.budget:'';
  add(order?'Use selected order':'Confirm selection',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,chosen));});
  const button=$('dl-controls').lastElementChild;if(button)button.disabled=!valid;
  if(order)add('Keep current order',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[]));});
  const g=document.createElement('div');g.className='dl-gallery dl-look';
  g.innerHTML=cards.map(c=>cardHtml(c,L.ids.includes(c.id)?'data-look="'+c.id+'" data-selected="'+chosen.includes(c.id)+'"':'')).join('');
  $('dl-controls').prepend(g);return;
 }
 if(L.mode==='offer'){
  const verb=L.payLabel||(L.discardOffer?'Discard':'Sacrifice'),chosen=lookAway.at(-1),cards=x[L.zone||(L.discardOffer?'hand':'field')];
  $('dl-prompt').textContent=L.name+' · '+verb.toLowerCase()+' one card or decline.';
  $('dl-feedback').textContent='';
  add(verb+' selected card',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[chosen]));});
  const confirm=$('dl-controls').lastElementChild;if(confirm)confirm.disabled=!chosen;
  add('Decline',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[]));});
  const g=document.createElement('div');g.className='dl-gallery dl-look';g.innerHTML=L.ids.map(id=>cards.find(c=>c.id===id)).filter(Boolean).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+(chosen===c.id)+'"')).join('');$('dl-controls').prepend(g);return;
 }
 const discard=L.mode==='discard',search=L.mode==='search',putback=L.mode==='putback',arrange=L.mode==='arrange',fromHand=discard||putback;
 if(L.mode==='activationX'){
  const n=lookAway.length?Number(lookAway[0]):L.n;
  $('dl-prompt').textContent=L.name;$('dl-feedback').textContent='X = '+n;
  add('X − 1',()=>{lookAway=[String(n-1)];render();});$('dl-controls').lastElementChild.disabled=n<=0;
  add('X + 1',()=>{lookAway=[String(n+1)];render();});$('dl-controls').lastElementChild.disabled=n>=L.n;
  add('Activate for X = '+n,()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[String(n)]));});
  add('Cancel activation',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[]));});return;
 }
 if(L.mode==='activationDiscard'){
  $('dl-prompt').textContent=L.name+' · Discard a card to activate';
  $('dl-feedback').textContent='';
  for(const card of x.hand.filter(c=>L.ids.includes(c.id)))
   add('Discard '+card.name,()=>act(()=>Engine.lookDone(state,L.controller,[card.id])));
  add('Cancel activation',()=>act(()=>Engine.lookDone(state,L.controller,[])));return;
 }
 if(L.mode==='reanimateBudget'){
  const value=Engine.evidenceValue(state,L.controller,lookAway);
  $('dl-prompt').textContent='Return up to '+L.n+' creature cards from your graveyard.';
  $('dl-feedback').textContent='Total mana value '+value+' of '+L.budget;
  add(lookAway.length?'Return selected creatures':'Return no creatures',()=>{const ids=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));});
  $('dl-controls').lastElementChild.disabled=lookAway.length>L.n||value>L.budget;
  const g=document.createElement('div');g.className='dl-gallery dl-look';
  g.innerHTML=x.graveyard.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');
  $('dl-controls').prepend(g);return;
 }
 if(L.mode==='evidence'){
  const value=Engine.evidenceValue(state,L.controller,lookAway);
  $('dl-prompt').textContent=L.name+' · Collect evidence '+L.n;
  $('dl-feedback').textContent=value+' mana value selected. Tap graveyard cards to change the selection.';
  const done=ids=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,ids));};
  add('Exile selected cards',()=>done(lookAway.slice()));$('dl-controls').lastElementChild.disabled=value<L.n;
  if(L.optional)add(L.kindName==='activation'?'Cancel activation':'Decline',()=>done([]));
  const g=document.createElement('div');g.className='dl-gallery dl-look';
  g.innerHTML=x.graveyard.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');
  $('dl-controls').prepend(g);return;
 }
 if(L.mode==='forageCards'){
  $('dl-prompt').textContent=L.name+' · Choose three graveyard cards to exile.';$('dl-feedback').textContent='';
  add('Exile three cards',()=>{const pick=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,pick));});
  $('dl-controls').lastElementChild.disabled=lookAway.length!==3;
  add('Decline',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[]));});
  const g=document.createElement('div');g.className='dl-gallery dl-look';
  g.innerHTML=x.graveyard.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');
  $('dl-controls').prepend(g);return;
 }
 if(L.mode==='recoverMilled'){
  $('dl-prompt').textContent=L.name+' · Choose '+(L.min?L.min:'up to '+L.n)+'.';$('dl-feedback').textContent='';
  add('Confirm · Move '+lookAway.length+(L.destination==='top'?' to top of library':' to hand'),()=>{const pick=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,pick));});
  $('dl-controls').lastElementChild.disabled=lookAway.length>L.n||lookAway.length<(L.min||0);
  const g=document.createElement('div');g.className='dl-gallery dl-look';g.innerHTML=x.graveyard.filter(c=>L.ids.includes(c.id)).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');$('dl-controls').prepend(g);return;
 }
 if(['untapGroup','untapOptional','sacrificeGroup','activationSelection','removeCounterEffect'].includes(L.mode)){
  const sacrifice=L.mode==='sacrificeGroup',activation=L.mode==='activationSelection',removing=L.mode==='removeCounterEffect';
  const counterLabel=L.n===1?' counter':' counters';
  $('dl-prompt').textContent=L.name+(activation?' · '+L.payLabel+' '+L.n+(L.payUnit?' '+L.payUnit:'')+' to activate.':
   removing?' · Remove '+(L.min===L.n?'':'up to ')+L.n+counterLabel+'.':sacrifice?' · Choose '+L.n+' to sacrifice.':
   L.mode==='untapOptional'?(L.text?' · '+L.text:''):' · Choose up to '+L.n+' to untap.');
  $('dl-feedback').textContent='';
  for(const {id,label} of L.choices){
   const otherPermanent=L.onePermanent&&lookAway.length&&JSON.parse(lookAway[0])[0]!==JSON.parse(id)[0];
   add((lookAway.includes(id)?'✓ ':'')+label,()=>{
    if(lookAway.includes(id))lookAway=lookAway.filter(k=>k!==id);
    else if(lookAway.length<L.n&&!otherPermanent)lookAway=[...lookAway,id];
    render();
   });
   if(otherPermanent)$('dl-controls').lastElementChild.disabled=true;
  }
  add('Confirm · '+lookAway.length,()=>{const picks=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,picks));});
  $('dl-controls').lastElementChild.disabled=removing?lookAway.length<L.min:(sacrifice||activation)&&lookAway.length!==L.n;
  if(activation)add('Cancel activation',()=>{lookAway=[];act(()=>Engine.lookDone(state,L.controller,[]));});
  return;
 }
 if(L.mode==='handland'){
  $('dl-prompt').textContent=L.name+' · Choose up to '+L.n+'.';$('dl-feedback').textContent='';
  add('Confirm · Put '+lookAway.length+' onto the battlefield',()=>{const pick=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,pick));});
  $('dl-controls').lastElementChild.disabled=lookAway.length>L.n;
  const g=document.createElement('div');g.className='dl-gallery dl-look';g.innerHTML=L.ids.map(id=>x.hand.find(c=>c.id===id)).filter(Boolean).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');$('dl-controls').prepend(g);return;
 }
 if(L.mode==='tax'){$('dl-prompt').textContent=L.name+'.';$('dl-feedback').textContent='';add('Pay {'+L.n+'}',()=>act(()=>Engine.lookDone(state,L.controller,['pay'])));add('Don’t pay',()=>act(()=>Engine.lookDone(state,L.controller,[])));return;}
 if(putback||arrange){$('dl-prompt').textContent=putback?L.name+' · tap '+L.n+' card'+(L.n>1?'s':'')+' from your hand to put '+(L.to==='bottom'?'on the bottom.':'on top, first card tapped first.'):L.name+' · tap the cards in the order you want them, top first.'+(L.shuffle?' Tap none to shuffle.':'');$('dl-feedback').textContent=lookAway.length?'Order: '+lookAway.map((id,i)=>(i+1)+'. '+(x.library.concat(x.hand).find(c=>c.id===id)?.name||'')).join(' · '):'';
  const ok=putback?lookAway.length===L.n:lookAway.length===L.n||!lookAway.length&&L.shuffle;
  add('Confirm · '+(putback?'put back '+lookAway.length+' of '+L.n:lookAway.length?'keep this order':'shuffle'),()=>{const away=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,away));});{const b=$('dl-controls').lastElementChild;if(b)b.disabled=!ok;}
  const g=document.createElement('div');g.className='dl-gallery dl-look';g.innerHTML=L.ids.map(id=>(fromHand?x.hand:x.library).find(c=>c.id===id)).filter(Boolean).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');$('dl-controls').prepend(g);return;}
 $('dl-prompt').textContent=search?L.name+' · choose up to '+L.n+' card'+(L.n>1?'s':'')+(L.to==='hand'?' to put into your hand':L.to==='handOrGraveyard'?' to put into your hand or graveyard':' to put onto the battlefield')+'.':discard&&(L.creatureAlternative||L.alternateIds?.length)?L.name+' · choose '+L.n+' cards or one '+(L.alternativeLabel||'creature')+' card.':discard?L.name+' · tap '+(L.optional?'up to ':'')+L.n+' card'+(L.n>1?'s':'')+' from your hand to discard.':L.name+' · tap cards to put them '+(L.mode==='scry'?'on the bottom of your library':'into your graveyard')+'; the rest stay on top.';
 $('dl-feedback').textContent='';
 add('Confirm · '+(search?(lookAway.length?'take '+lookAway.length:'find nothing')+(L.zones&&!L.zones.includes('library')?'':' · shuffle'):discard?'discard '+lookAway.length+' of '+L.n:lookAway.length+(L.mode==='scry'?' to the bottom':' to the graveyard')),()=>{const away=lookAway;lookAway=[];act(()=>Engine.lookDone(state,L.controller,away));});
 if(discard||search){const b=$('dl-controls').lastElementChild;if(b)b.disabled=discard?(L.optional?lookAway.length>L.n:lookAway.length!==L.n)&&!(lookAway.length===1&&(L.alternateIds?.includes(lookAway[0])||L.creatureAlternative&&x.hand.some(c=>c.id===lookAway[0]&&Engine.isCreature(c)))):lookAway.length>L.n;}
 const g=document.createElement('div');g.className='dl-gallery dl-look';g.innerHTML=L.ids.map(id=>(discard?x.hand:search&&L.zones?.includes('graveyard')?[...x.library,...x.graveyard]:x.library).find(c=>c.id===id)).filter(Boolean).map(c=>cardHtml(c,'data-look="'+c.id+'" data-selected="'+lookAway.includes(c.id)+'"')).join('');$('dl-controls').prepend(g);
}
document.addEventListener('click',e=>{const el=e.target.closest?.('[data-look]');if(!el||state?.pending?.kind!=='look')return;const id=el.dataset.look;lookAway=lookAway.includes(id)?lookAway.filter(x=>x!==id):[...lookAway,id];render();});
// Cycling, activated abilities and flashback, offered when you tap the card.
function advReady(c){const me=state.players[ME];return !!(c.onAdventure&&me.exile.includes(c)&&rulesTable()&&!state.result&&!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,c)&&!['attack','block','discard','opening'].includes(state.phase)&&Engine.payment(me,Engine.costFor(state,ME,c,null))&&!Engine.support(c).target);}
const graveCastLabels=[['b37Adventure','Adventure'],['retrace','Retrace'],['jumpstart','Jump-start'],['escape','Escape'],['aftermath','Aftermath'],['mayhem','Mayhem'],['granted-mayhem','Granted mayhem'],['harmonize','Harmonize'],['beam','Beam me up'],['flashback','Flashback'],['granted-flashback','Granted flashback'],['native','Cast from graveyard'],['grave-artifact-life','Cast from graveyard · pay 3 life'],['grave-instant-sorcery','Cast from graveyard · pay 1 life'],['grave-artifact-creature','Cast from graveyard · artifact creature'],['grave-small-creature','Cast from graveyard · small creature']];
function cardActions(c,zone,button){
 const prof=Engine.support(c),me=state.players[ME];
 if(zone==='graveyard')for(const [grave,label] of graveCastLabels){
  const view=Engine.graveCasting(state,ME,c,grave);
  if(!view||Engine.isLand(view))continue;
  const opts={grave},name=grave==='aftermath'?' · '+prof.aftermath.name:'';
  button(label+name+' '+(grave==='escape'?prof.escape.cost:grave==='mayhem'?prof.mayhem:grave==='harmonize'?prof.harmonize:grave==='beam'?prof.beam:grave==='flashback'?prof.flashback:grave==='b37Adventure'?prof.adventure.advName+' '+prof.adventure.advCost:Engine.costOf(view)),()=>beginCast(view,null,true,opts),canPlay(view,ME,zone,opts));
 }
 if(zone==='field'&&me.field.includes(c)&&prof.room)prof.room.doors.forEach((door,i)=>{
  if(!(c.roomDoors&(1<<i)))button('Unlock '+door.name+' '+door.cost,()=>act(()=>Engine.unlock(state,ME,c.id,i)),Engine.canUnlock(state,ME,c,i));
 });
 if((zone==='hand'||zone==='commandZone')&&prof.ninjutsu)for(const attacker of Engine.ninjutsuChoices(state,ME,c))
  button((prof.ninjutsu.command?'Commander ninjutsu':'Ninjutsu')+' '+prof.ninjutsu.cost+' · return '+attacker.name,()=>act(()=>Engine.ninjutsu(state,ME,c.id,attacker.id)),true);
 if(zone==='field'&&prof.station)for(const worker of Engine.stationChoices(state,ME,c)){
  button('Station · tap '+worker.name,()=>act(()=>Engine.station(state,ME,c.id,worker.id)),true);
 }
 if(zone==='hand'&&me.hand.includes(c)&&prof.fuse){
  const view=Engine.fusedView(c),opts={fuse:true};
  if(view)button('Fuse '+Engine.costOf(view),()=>beginCast(view,null,true,opts),canPlay(view,ME,zone,opts));
 }
 if(zone==='exile'&&c.airbent&&myCast(c.id)){
  const opts={alt:'airbend'};
  button('Cast airbent card {2}',()=>beginCast(c,null,true,opts),canPlay(c,ME,zone,opts));
 }
 if(prof.kind!=='manual'&&(zone==='hand'||zone==='exile'||zone==='commandZone'))for(const [alt,label] of [['awaken','Awaken'],['dash','Dash'],['blitz','Blitz'],['impending','Impending'],['evoke','Evoke'],['prowl','Prowl'],['freerunning','Freerunning'],['surge','Surge'],['spectacle','Spectacle']]){
  if(!prof[alt]||!myCast(c.id))continue;
  const opts={alt};button(label+' '+prof[alt],()=>beginCast(c,null,true,opts),canPlay(c,ME,castZone(c),opts));
 }
 if((prof.behold||prof.revealCost)&&myCast(c.id))for(const dragon of Engine.beholdChoices(state,ME,c)){
  const opts={behold:dragon.id};
  button((me.hand.includes(dragon)?'Reveal ':'Choose ')+dragon.name+(prof.revealCost?' · Pay additional cost':' · Behold a Dragon'),()=>beginCast(c,null,true,opts),canPlay(c,ME,castZone(c),opts));
 }
 if(zone==='hand'&&prof.sneak&&me.hand.includes(c))for(const attacker of Engine.sneakAttackers(state,ME)){
  const opts={sneak:attacker.id};
  button('Sneak '+prof.sneak+' · return '+attacker.name,()=>beginCast(c,null,true,opts),canPlay(c,ME,'hand',opts));
 }
 if(zone==='hand'&&prof.plot&&prof.kind!=='manual')button('Plot '+prof.plot,()=>act(()=>Engine.plot(state,ME,c.id)),Engine.canPlot(state,ME,c));
 if(zone==='hand'&&prof.suspend&&prof.kind!=='manual')button('Suspend '+prof.suspend.n+' · '+prof.suspend.cost,()=>act(()=>Engine.suspend(state,ME,c.id)),Engine.canSuspend(state,ME,c));
 if(prof.conceal&&myCast(c.id)&&['hand','exile','library','commandZone'].includes(zone))
  button('Cast face down {3} · '+prof.conceal.kind,()=>beginCast(c,null,true,{faceDown:true}),Engine.canCastFaceDown(state,ME,c));
 if(zone==='field'&&c.hiddenFace)for(const {kind,cost,upCost:up} of Engine.turnUpOptions(state,ME,c))
  button('Turn face up '+(up?up.life?'· pay '+up.life+' life':up.reveal?'· reveal a card':up.discard?'· discard a card':'· return '+up.n+' '+up.bounce+(up.n>1?'s':''):cost)+' · '+(kind==='mana'?'mana cost':kind),()=>act(()=>Engine.turnFaceUp(state,ME,c.id,kind)),!!Engine.turnUpCost(state,ME,c,kind));
 if(['hand','exile','library','commandZone'].includes(zone)&&myCast(c.id)){
  const opts={alt:'freeCast'},views=[{card:c,label:c.card_faces?.[0]?.name}];
  if(prof.modal&&(zone==='hand'||prof.room))views.push({card:{...c,face:1},label:c.card_faces[1].name});
  if(prof.adventure&&zone==='hand')views.push({card:advView(c),label:prof.adventure.advName});
  for(const {card,label} of views)if(Engine.canAlt(state,ME,card,'freeCast'))
   button('Cast '+(label?label+' ':'')+(Engine.freeCastExtraCost?.(state,ME,card)?'for '+Engine.freeCastExtraCost(state,ME,card)+' instead of its mana cost':'without paying mana cost'),()=>beginCast(card,null,true,opts),canPlay(card,ME,zone,opts));
 }
 if(prof.flexPay&&['hand','exile','library','commandZone'].includes(zone)&&myCast(c.id)){
  const opts={alt:'flexPay'};button('Cast · '+prof.flexPay.label,()=>beginCast(c,null,true,opts),canPlay(c,ME,zone,opts));
 }
 if(prof.pitch&&['hand','exile','library','commandZone'].includes(zone)&&myCast(c.id)){
  const opts={alt:'pitch'};button('Cast by exiling a '+prof.pitch.label+' card',()=>beginCast(c,null,true,opts),canPlay(c,ME,zone,opts));
 }
 if(prof.prototypeCost&&['hand','exile','library','commandZone'].includes(zone)&&myCast(c.id)){
  const opts={alt:'prototype'};button('Prototype '+prof.prototypeCost.mana_cost+' · '+prof.prototypeCost.power+'/'+prof.prototypeCost.toughness,
   ()=>beginCast(c,null,true,opts),canPlay(Engine.prototypeView(c),0,zone,opts));
 }
 if(zone==='hand'&&prof.foretell&&prof.kind!=='manual')button('Foretell {2} · cast later for '+prof.foretell,()=>act(()=>Engine.foretell(state,ME,c.id)),Engine.canForetell(state,ME,c));
 if(prof.warp&&prof.kind!=='manual'&&(zone==='hand'&&me.hand.includes(c)||zone==='graveyard'&&Engine.graveCasting(state,ME,c,'warp'))){
  const opts={warp:true,...(zone==='graveyard'?{grave:'warp'}:{})},life=Engine.additionalLife(c,opts);
  const ready=!state.pending&&state.priority===ME&&!state.result&&Engine.canCastNow(state,ME,c)&&!['attack','block','discard','opening'].includes(state.phase);
  const targets=prof.target?Engine.targets(state,ME,c):[null];
  for(const target of targets)button('Warp '+prof.warp+(life?' · pay '+life+' life':'')+(zone==='graveyard'?' from graveyard':'')+(target?' → '+targetLabel(target):''),()=>act(()=>Engine.cast(state,ME,c.id,target,null,opts)),ready&&me.life>=life&&!!Engine.payment(me,Engine.costFor(state,ME,c,target,opts)));
 }
 if(c.onAdventure&&me.exile.includes(c)){const ok=advReady(c);
  button('Cast '+(c.card_faces?.[0]?.name||c.name)+' from exile '+Engine.costOf(c),()=>act(()=>Engine.cast(state,ME,c.id,null)),ok);}
 const name=id=>id==='player0'?'You':id==='player1'?'Opponent':(locate(id)?.c.name||'target');
 // KICKER A AND/OR B: one button for each set of kickers.
 if(zone==='hand'&&prof.doubleKicker&&!c.abilityProfile&&me.hand.includes(c)&&!prof.x)for(const [K,pr] of Object.entries(prof.doubleKicker.variants)){const v={...c,abilityProfile:pr},ok=!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,v)&&!['attack','block','discard','opening'].includes(state.phase);
  const ts=pr.kind==='spell'&&pr.target?Engine.targets(state,ME,v,null,true):[null];
  for(const t of ts)button('Kicked '+pr.kicker+(t?' → '+name(t):''),()=>act(()=>Engine.cast(state,ME,c.id,t,null,{kicks:K})),ok&&!!Engine.payment(me,Engine.costFor(state,ME,v,t,{kicked:true})));}
 // BESTOW: cast it as an Aura on a creature for its bestow cost.
 if(zone==='hand'&&prof.bestow&&prof.kind!=='manual'&&me.hand.includes(c)){const v={...c,type_line:'Enchantment — Aura',abilityProfile:{...prof.bestow.profile,advCost:prof.bestow.cost}},ok=!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,v)&&!['attack','block','discard','opening'].includes(state.phase);
  for(const t of Engine.targets(state,ME,v))button('Bestow '+prof.bestow.cost+' → '+name(t),()=>act(()=>Engine.cast(state,ME,c.id,t,null,{bestow:true})),ok&&!!Engine.payment(me,Engine.costFor(state,ME,v,t)));}
 if(zone==='hand'&&prof.overload&&me.hand.includes(c)){const v={...c,abilityProfile:{...prof,target:null,effects:prof.overload.effects,advCost:prof.overload.cost,isOverload:true,overload:null}};
  button('Overload '+prof.overload.cost+' · hits every one you don’t control',()=>act(()=>Engine.cast(state,ME,c.id,null,null,{overload:true})),!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,v)&&!['attack','block','discard','opening'].includes(state.phase)&&!!Engine.payment(me,Engine.costFor(state,ME,v,null)));}
 // PREPARED: cast a copy of the creature's spell.
 if(zone==='field'&&c.prepared&&prof.prepare&&me.field.includes(c)){const pr=prof.prepare,v={id:'prep-view',name:pr.advName,type_line:c.card_faces?.[1]?.type_line||'',mana_cost:pr.advCost,abilityProfile:pr},ok=!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,v)&&!['attack','block','discard','opening'].includes(state.phase);
  if(pr.x)button('Choose X · Cast prepared '+v.name+' '+v.mana_cost,()=>beginCast(c,null,true,{prepared:true}),ok&&!!Engine.payment(me,Engine.costFor(state,ME,v,null,{x:0})));
  else if(!pr.target)button('Cast prepared copy · '+v.name+' '+v.mana_cost,()=>act(()=>Engine.cast(state,ME,c.id,null,null,{prepared:true})),ok&&!!Engine.payment(me,Engine.costFor(state,ME,v,null)));
  else for(const t of Engine.targets(state,ME,v))button('Cast prepared '+v.name+' '+v.mana_cost+' → '+name(t),()=>act(()=>Engine.cast(state,ME,c.id,t,null,{prepared:true})),ok&&!!Engine.payment(me,Engine.costFor(state,ME,v,t)));}
 if(zone==='hand'&&prof.cycling)button('Cycle '+prof.cycling+' · discard it, draw a card',()=>act(()=>Engine.cycle(state,ME,c.id)),!state.pending&&state.priority===ME&&!!Engine.payment(me,prof.cycling));
 if(zone==='field'&&prof.vehicle?.crew!=null&&me.field.includes(c)){const ids=Engine.crewPick(state,ME,c)||[],names=ids.map(id=>locate(id)?.c.name).filter(Boolean);
  button(c.crewed?'Crewed · it’s a creature this turn':'Crew '+prof.vehicle.crew+(names.length?' · tap '+names.join(', '):' · not enough creature power'),()=>act(()=>Engine.crew(state,ME,c.id,ids)),!c.crewed&&Engine.canCrew(state,ME,c));}
 if(zone==='field'&&prof.saddle!=null&&me.field.includes(c)){
  const ids=Engine.saddlePick(state,ME,c)||[],names=ids.map(id=>locate(id)?.c.name).filter(Boolean);
  const label=(c.saddledTurn===state.turn?'Saddle again ':'Saddle ')+prof.saddle+(names.length?' · tap '+names.join(', '):'');
  button(label,()=>act(()=>Engine.saddle(state,ME,c.id,ids)),Engine.canSaddle(state,ME,c));
 }
 if(['field','graveyard','hand'].includes(zone))(prof.abilities||[]).forEach((a,i)=>{if((a.zone||'field')!==zone)return;const cost=Engine.activationCost(state,ME,c,a),text=(a.powerUp?'Power-up '+(cost||'{0}')+a.text.slice(a.text.indexOf(':')):a.legendaryDiscount?a.text.replace(a.cost,cost||'{0}').split('. This ability costs ')[0]+'.':a.text).replace(/CARDNAME/g,c.name),ok=Engine.canActivate(state,ME,c,i);
  if(Array.isArray(a.target))button('Activate · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i)),ok);
  else if(!a.target&&a.discardCost){for(const h of me.hand)button('Discard '+h.name+' · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i,null,null,h.id)),ok);}
  else if(a.tapHelper){const helpers=Engine.tapHelpers(me,c);if(!helpers.length)button('Activate · '+text,()=>{},false);else for(const h of helpers)button('Tap '+h.name+' · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i,null,null,h.id)),ok);}
  else if(!a.target&&a.sacKind){const vs=Engine.sacCandidates(me,c,a);if(!vs.length)button('Activate · '+text,()=>{},false);else vs.slice(0,8).forEach(v=>button('Sacrifice '+v.name+' · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i,null,null,v.id)),ok));}
  else if(!a.target)button('Activate · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i)),ok);
  else for(const t of Engine.targets(state,ME,{...c,source:c.id,abilityProfile:{target:a.target}}))button('Activate → '+name(t)+' · '+text,()=>act(()=>Engine.activate(state,ME,c.id,i,t)),ok);});
 // Disturb: cast the back face from your graveyard.
 if(zone==='graveyard'&&c.layout==='transform'&&prof.disturb&&me.graveyard.includes(c)){const back={...c,face:1},bp=Engine.support(back),ok=!state.pending&&state.priority===ME&&Engine.canCastNow(state,ME,back)&&!['attack','block','discard','opening'].includes(state.phase)&&!!Engine.payment(me,prof.disturb),bn=c.card_faces[1].name;
  if(!bp.target)button('Disturb '+prof.disturb+' · cast '+bn,()=>act(()=>Engine.cast(state,ME,c.id,null,null,{disturb:true})),ok);
  else for(const t of Engine.targets(state,ME,back))button('Disturb '+prof.disturb+' · '+bn+' → '+name(t),()=>act(()=>Engine.cast(state,ME,c.id,t,null,{disturb:true})),ok);}
 // Crucible of Worlds and friends: lands can be played from the graveyard.
 if(zone==='exile'&&(Engine.isLand(c)||prof.modal?.kind==='land')&&!c.exilePermission?.spellOnly&&Engine.impulsePlayable(state,c,0)){const ok=!state.pending&&state.priority===ME&&state.active===ME&&['main1','main2'].includes(state.phase)&&!state.stack.length&&Engine.landPlaysRemaining(me)>0;button('Play land from exile',()=>act(()=>Engine.land(state,ME,c.id,prof.modal?.kind==='land'?{face:1}:{})),ok);}
 if(zone==='graveyard'&&(Engine.isLand(c)||prof.modal?.kind==='land')&&me.graveyard.includes(c)&&(me.field.some(f=>Engine.has(f,'gy-lands'))||Engine.graveCasting(state,ME,c,'mayhem')||Engine.graveCasting(state,ME,c,'native'))){const ok=!state.pending&&state.priority===ME&&state.active===ME&&['main1','main2'].includes(state.phase)&&!state.stack.length&&Engine.landPlaysRemaining(me)>0;button('Play land from graveyard',()=>act(()=>Engine.land(state,ME,c.id,prof.modal?.kind==='land'?{face:1}:{})),ok);}
}
function combatVisible(){return state&&/^(attack-priority|block|block-priority|end-combat)$/.test(state.phase)&&state.attackers.length>0;}
function renderCombat(){const cards=combatVisible()?state.players[state.active].field.filter(c=>state.attackers.includes(c.id)):[];$('dl-combat-zone').hidden=!cards.length;$('dl-combat-cards').innerHTML=cards.map(c=>gameCard(c,state.active,'field')).join('');$('dl-combat-title').textContent=state.active===ME?'Your attackers':'Opponent attackers';}
function playerBattlefield(p,names){
 const s=state,x=s.players[p],ctlAll=typeof humanControls==='function'&&humanControls(),ctl=p===0&&ctlAll,hx=ctl?s.players[1]:x,hp=ctl?1:p,hidden=p!==0&&s.mode!=='manual'&&!ctlAll;// while you control the opponent, their hand sits in your hand spot
 const shown=x.field.filter(c=>(!Engine.isLand(c)||Engine.isCreature(c))&&!(combatVisible()&&s.active===p&&s.attackers.includes(c.id))),onIt=id=>s.players.flatMap(y=>y.field).filter(a=>a.attachedTo===id);
 const creatures=shown.filter(c=>!c.attachedTo||!s.players.some(y=>y.field.some(h=>h.id===c.attachedTo))).flatMap(c=>[c,...onIt(c.id)]),lands=x.field.filter(c=>Engine.isLand(c)&&!Engine.isCreature(c));
 const cmdTrack=Engine.isCommanderFormat(s.format)?'<button class="dl-cmd-track" data-cmd-view="'+p+'">Commander damage · '+Math.max(0,...Object.values(x.commanderDamage||{}))+'</button>':'';
 const header='<div class="dl-side-header"><div><strong>'+esc(names[p])+'</strong><div class="dl-side-meta"><span>Library '+x.library.length+' · Hand '+x.hand.length+'</span>'+(x.monarch?'<span>Monarch</span>':'')+(x.cityBlessing?'<span>City’s blessing</span>':'')+(x.enduringStory?'<span>Enduring story</span>':'')+(x.speed?'<span>Speed '+x.speed+' / 4</span>':'')+(['energy','experience','rad'].filter(key=>x[key]).map(key=>'<span>'+key[0].toUpperCase()+key.slice(1)+' '+x[key]+'</span>').join(''))+(x.pool?.length?'<span class="dl-poison" title="Floating mana: spent first, empties when the step ends">Floating '+x.pool.map(u=>u.cols.length>1?'{any}':'{'+u.cols[0]+'}').join('')+'</span>':'')+'<details'+(x.graveyard.some(g=>(intent||pendingTarget())&&targetsNow().includes(g.id))?' open':'')+'><summary data-zones="'+p+'">Grave '+x.graveyard.length+' / Exile '+x.exile.length+'</summary><div class="dl-gallery">'+x.graveyard.map(c=>gameCard(c,p,'graveyard')).concat(x.exile.map(c=>gameCard(c,p,'exile'))).join('')+'</div></details>'+cmdTrack+'</div></div>'+(p===1&&s.mode==='manual'?'<button data-show-hand="1" class="dl-hand-peek">Opponent hand · '+x.hand.length+'</button>':hidden?'<div class="dl-hidden-hand" aria-label="Hidden opponent hand">'+x.hand.map(()=>'<span class="dl-back" aria-label="Hidden opponent card"></span>').join('')+'</div>':'')+'<button class="dl-life '+(x.life<lastLife[p]?'dl-hit':'')+'" data-player="'+p+'" data-targetable="'+targetsNow().includes('player'+p)+'" aria-label="'+(p?'Opponent':'Your')+' life: '+x.life+'">'+x.life+'</button>'+(x.poison?'<span class="dl-poison" title="Poison counters: ten loses the game">Poison '+x.poison+'</span>':'')+'</div>';
 const field='<section class="dl-side-zone dl-creatures" aria-label="'+(p?'Opponent':'Your')+' creatures"><h3>'+(rulesTable()?'Creatures':'Permanents')+(p&&s.attackers.length&&s.active===1?' · attacking':'')+'</h3><div class="dl-gallery">'+creatures.map(c=>gameCard(c,p,'field')).join('')+'</div></section>';
 const mana='<section class="dl-side-zone dl-lands" aria-label="'+(p?'Opponent':'Your')+' lands"><h3>Lands · '+lands.filter(c=>!c.tapped).length+' untapped</h3><div class="dl-gallery">'+lands.map(c=>gameCard(c,p,'field')).join('')+'</div></section>';
 const top=rulesTable()?(p===0?Engine.visibleTop(s,p):Engine.revealedTop(s,p)):null;
 const hand=p!==0?'':'<section class="dl-side-zone dl-hand-zone'+(ctl?' dl-ctl-hand':'')+'" aria-label="'+(ctl?'Opponent hand: you are playing it':'Your hand')+'"><div class="dl-gallery dl-own-hand">'+hx.hand.map((c,i)=>gameCard(c,hp,'hand','--fan:'+Math.max(-9,Math.min(9,(i-(hx.hand.length-1)/2)*2))+'deg;--lift:'+Math.min(12,Math.abs(i-(hx.hand.length-1)/2)*2)+'px')).join('')+(ctl?[]:x.exile.filter(c=>c.onAdventure)).map(c=>'<div class="dl-adv-wrap" title="On an adventure: cast it from exile">'+gameCard(c,p,'exile')+'</div>').join('')+(top&&!ctl?'<div class="dl-top-card" title="Top of your library">'+gameCard(top,p,'library')+'</div>':'')+'</div></section>';
 const search=p===0&&s.librarySearch?'<section class="dl-library-search"><h3>Your private library · shuffle when finished</h3><div class="dl-gallery">'+x.library.map(c=>gameCard(c,p,'library')).join('')+'</div></section>':'';
 const revealed=p&&top?'<div class="dl-top-card" title="Revealed top card">'+gameCard(top,p,'library')+'</div>':'';
 const resources='<div class="dl-resource-row">'+mana+commandZoneHtml(p)+revealed+'</div>';
 const phased=x.phased?.length?'<details><summary>Phased out · '+x.phased.length+'</summary><div class="dl-gallery">'+x.phased.map(c=>gameCard(c,p,'phased')).join('')+'</div></details>':'';
 return header+(p?resources+field+hand:field+resources+hand)+phased+search;
}
function drawBoardLines(){
 const svg=$('dl-lines'),board=svg?.parentElement;if(!svg||!board||!state)return;const rect=board.getBoundingClientRect();
 const point=(id,player=false)=>{const e=board.querySelector(player?'[data-player="'+id+'"]':'[data-card="'+CSS.escape(id)+'"]');if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2-rect.left+board.scrollLeft,y:r.top+r.height/2-rect.top+board.scrollTop};};
 const paths=[],line=(from,to,kind)=>{if(!from||!to)return;const bend=Math.max(30,Math.abs(from.y-to.y)*.4);paths.push('<path class="'+kind+'" d="M '+from.x+' '+from.y+' C '+from.x+' '+(from.y-bend)+', '+to.x+' '+(to.y+bend)+', '+to.x+' '+to.y+'" marker-end="url(#dl-arrow-'+kind+')"/>');};
 if(/combat|attack|block/.test(state.phase))for(const [attacker,bs] of Object.entries({...state.blocks,...blocking}))for(const blocker of bs)line(point(blocker),point(attacker),'block');
 for(const spell of state.stack)for(const target of [].concat(spell.target||[]).filter(Boolean))line(point(spell.card.id),target.startsWith('player')?point(target.slice(-1),true):point(target),'spell');
 svg.setAttribute('viewBox','0 0 '+board.scrollWidth+' '+board.scrollHeight);svg.innerHTML='<defs>'+['block','spell'].map(k=>'<marker id="dl-arrow-'+k+'" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" style="fill:'+(k==='block'?'#a1baff':'#f6cf89')+';stroke:none"/></marker>').join('')+'</defs>'+paths.join('');
}
function targetLabel(target){if(Array.isArray(target))return target.filter(Boolean).map(targetLabel).join(' and ');if(!target)return 'none';if(target==='player0')return 'You';if(target==='player1')return 'Opponent';for(let p=0;p<2;p++){const c=state.players[p].field.find(c=>c.id===target);if(c)return (p?'Opponent’s ':'Your ')+c.name;}return 'Target left the battlefield';}
function phaseLabel(value){return ({opening:'Opening hands',upkeep:'Upkeep',draw:'Draw step',main1:'Precombat main',main2:'Postcombat main','begin-combat':'Beginning combat',attack:'Declare attackers','attack-priority':'Attackers declared',block:'Declare blockers','block-priority':'Blockers declared','end-combat':'End of combat',end:'End step',discard:'Cleanup discard'})[value]||value;}
function phaseRail(){const shown=!rulesTable()&&state.phase!=='opening'?{...state,phase:state.tableStep||'main1'}:state;const phases=[['opening','Opening'],['beginning','Beginning'],['main1','Main 1'],['combat','Combat'],['main2','Main 2'],['end','Ending']],active=shown.phase==='opening'?'opening':['upkeep','draw'].includes(shown.phase)?'beginning':/combat|attack|block|first-strike/.test(shown.phase)?'combat':['discard','end','cleanup-priority'].includes(shown.phase)?'end':shown.phase;$('dl-phases').innerHTML=phases.map(([id,label])=>'<span '+(active===id?'aria-current="step"':'')+'>'+label+'</span>').join('');}
window.addEventListener('resize',()=>requestAnimationFrame(drawBoardLines));
document.addEventListener('keydown',e=>{if(!state||$('dl-inspect').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||!$('deck-lab').classList.contains('dl-playing'))return;if(e.key==='Escape'&&(intent||pendingBlocker)){intent=null;pendingBlocker=null;render();}if(e.code==='Space'&&!intent&&!/BUTTON|A|SUMMARY/.test(e.target.tagName)){const next=$('dl-controls').querySelector('.dl-primary');if(next&&!next.disabled){e.preventDefault();next.click();}}});
`;
