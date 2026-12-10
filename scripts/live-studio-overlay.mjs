import {DEFAULT_STUDIO, COMBO_WINDOW_MS, EFFECT_LABELS, publicStats, emptyStats, marqueeLines, hypeNow, hypeAfterSale, HYPE_MOOD, HYPE_MAX} from './live-studio-model.mjs';
import {bossById, drawBoss} from './live-studio-bosses.mjs?v=7';
import {createByteRider} from './byterider.mjs';
import {roomById} from './live-studio-dungeon.mjs';
const $=id=>document.getElementById(id);
const sign=$('mana-sign'), text=$('mana-message'), effectEl=$('mana-effect'), coins=$('mana-coins');
const hud=$('mana-hud'), boss=$('mana-boss'), card=$('mana-card'), queue=$('mana-queue');
let settings={...DEFAULT_STUDIO}, stats=publicStats(emptyStats(),DEFAULT_STUDIO), stage={now:null,next:[]};
let drawnBoss='', socket, retry=0, effect=null, offset=0, audio, lastBeep=-1, played=new Set(), shownGross=null;
const params=new URLSearchParams(location.hash.slice(1));
const token=params.get('token'), store=params.get('store'), endpoint=params.get('worker');
const preview=params.get('preview')==='1';
// The fragment is never sent as a request URL or Referer. OBS retains its source URL for reloads.
const usd=n=>'$'+(Math.round((Number(n)||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:Number(n)%1?2:0,maximumFractionDigits:2});
// The sign's rising mana bubbles.
for(let i=0;i<12;i++){const b=document.createElement('i');b.style.left=(i*8)+'%';b.style.animationDelay=-(i%5)+'s';document.querySelector('.mana-bubbles')?.append(b);}
// ByteRider_97 lives in the overlay and reacts to the show (reactions below).
const mascotHost=$('byterider'), mascot=mascotHost?createByteRider(mascotHost,{onChange:e=>mascotSound(e)}):null;
// The hype meter (see HYPE_* in live-studio-model.mjs).
let hype={level:0,at:Date.now()};
let lastNowTitle=null, soldLine=0, lastPhase='';
// Polished-N64 3D (scripts/live-studio-3d.mjs): the boss and the coins. If
// WebGL or the module isn't there, the flat sprites and CSS coins stay.
let beasts3d=null, battle3d=false;
let gl=null, bossView=null, effectBoss=null, coinLayer=null, gl3d=null, fisterView=null, fisterCovers='', fisterFaceShown='';
import('./live-studio-3d.mjs?v=9').then(m=>{
  gl3d=m;fpBoss='';m.setHoliday?.(!!stats?.dungeon?.holiday); // HOLIDAY HAVOC: the bosses' 3D outfits
  try{
    const ps1=settings.bossStyle!=='n64';
    bossView=m.createBossView($('mana-boss-3d'),{size:280,ps1});
    effectBoss=m.createBossView($('mana-effect-boss'),{size:420,fov:28,ps1});
    coinLayer=m.createCoinLayer($('mana-coins-3d'));
    // MR FISTER's pop-up: his own smooth view (the stream's "PS2" look, not the PS1 one).
    fisterView=m.createBossView($('mana-fister'),{size:560,fov:24,ps1:false,lookY:0.35});fisterView.set('fister');fisterCovers='';setGauntlet();if(fisterFaceShown)m.setFisterFace(fisterFaceShown);
    gl=m;document.body.classList.add('mana-3d');drawnBoss='';apply(settings);bossView.start();
    // Read-only peek for tests: is 3D on, which boss, how many coins in the air.
    window.manaStudio3d=()=>({boss:bossView.id,coins:coinLayer.count,bossPixels:bossView.litPixels(),ps1:bossView.ps1,exploded:effectBoss.exploded});
  }catch(e){console.warn('[studio] 3D off:',e?.message||e);bossView=effectBoss=coinLayer=gl=null;document.body.classList.remove('mana-3d');}
}).catch(e=>console.warn('[studio] 3D off:',e?.message||e));
// The Shed Dungeon (scripts/live-studio-dungeon.mjs), when it's on.
const dg=()=>settings.gameMode!=='vending'&&settings.dungeonOn&&stats.dungeon?.on?stats.dungeon:null; // VENDING ONLY: no game on screen
// The game on screen: Beasts' own track while it's on, else the dungeon's.
const gd=()=>settings.gameMode==='beasts'?(stats.beasts||null):dg();
// The boss on screen: the dungeon floor's, or the show's boss bar.
function curBoss(){
  const d=dg();
  if(d)return {character:d.boss.character,name:d.boss.name,hp:d.boss.hp,pct:d.pct,defeated:false,show:settings.showBoss&&d.boss.active};
  const b=stats.boss||{};
  return {character:b.character||settings.bossCharacter,name:b.name||settings.bossName,hp:b.hp,pct:b.pct??100,defeated:!!b.defeated,show:settings.showBoss};
}
const place=(el,left,top,show=true)=>{el.style.left=left+'px';el.style.top=top+'px';el.classList.toggle('mana-hidden',!show);};

function apply(s) {
  settings={...DEFAULT_STUDIO,...s};
  // See-through panels (2026-11-11: "the score board etc. blocks a lot"): their backgrounds, not their text.
  document.body.style.setProperty('--pa',String(Math.max(0,Math.min(1,(Number.isFinite(Number(settings.panelAlpha))?Number(settings.panelAlpha):70)/100))));
  Object.assign(sign.style,{left:settings.x+'px',top:settings.y+'px',width:settings.width+'px',height:settings.height+'px'});
  sign.classList.toggle('mana-hidden',!settings.visible);
  sign.style.setProperty('--mana-speed',settings.speed+'s'); text.textContent=settings.message;
  // The scrolling text can be switched off (the sign and its bubbling mana stay).
  sign.querySelector('.mana-track').classList.toggle('mana-hidden',settings.marqueeOn===false||(settings.marqueeOwn===true&&!preview)); // on its own browser source (marquee-overlay.html) instead
  place(hud,40,settings.hudY,settings.showHud);
  // Big photo: over the bottom camera, full width.
  card.classList.toggle('big',!!settings.bigArt);
  if(settings.bigArt){place(card,40,settings.bigArtY);card.style.height=Math.max(420,Math.min(900,1900-settings.bigArtY))+'px';}
  else {place(card,settings.cardX,settings.cardY);card.style.height='';}
  // Next up beside the card, or above it when there's no room.
  const qx=settings.cardX+400<=760?settings.cardX+400:Math.max(0,settings.cardX), qy=settings.cardX+400<=760?settings.cardY+70:Math.max(0,settings.cardY-230);
  place(queue,qx,qy);
  // Center stage: the boss stands just above the sign's mana bar.
  $('mana-arena').style.top=Math.max(0,settings.y-330)+'px';$('mana-crawl').style.top=Math.max(0,settings.y-404)+'px';
  // Bursts are centered on the sign.
  const cx=settings.x+settings.width/2, cy=settings.y+settings.height/2;
  Object.assign(effectEl.style,{left:Math.max(0,Math.min(1080-900,cx-450))+'px',top:Math.max(0,Math.min(1920-640,cy-320))+'px',width:'900px',height:'640px'});
  // PS1 or N64 bosses.
  bossView?.style(settings.bossStyle!=='n64');effectBoss?.style(settings.bossStyle!=='n64');
  if(mascot){mascot.place({y:settings.mascotFaceY,scale:settings.mascotScale,border:settings.mascotBorder,idleFace:settings.mascotIdleFace});mascot.show(settings.mascotOn!==false);}
  paintStage();paintStats(stats,false);paintHype();
}
function paintStats(next,fromSale) {
  const before=shownGross;stats=next||stats;
  $('mana-gross').textContent=usd(stats.gross);$('mana-sold').textContent=String(stats.sold);$('mana-biggest').textContent=usd(stats.biggest);
  const b=curBoss(),d=gd();
  // The boss's sprite and catchphrase, redrawn when the boss changes.
  const hol=!!stats?.dungeon?.holiday;if(drawnBoss!==b.character+hol){drawnBoss=b.character+hol;gl3d?.setHoliday?.(hol);void drawBoss($('mana-boss-sprite'),b.character,{holiday:hol});bossView?.set(b.character);effectBoss?.set(b.character);}
  // The boss bar's boss stomps in when the flask fills.
  // BEASTS (2026-11-13: "are you crossing some things from the shed game across?"): the battle is the rival fight -- no dungeon boss card, intro, rage or K.O.
  const bm=beastMode()||settings.gameMode==='vending';boss.classList.toggle('mana-hidden',!b.show||bm);
  const phase=d?d.phase+d.floor:'';if(d&&d.phase==='boss'&&lastPhase&&lastPhase!==phase&&!bm){bossView?.enter();bossIntro(b,d);fp?.intro?.(bossById(b.character).move);front?.intro?.(bossById(b.character).move);}lastPhase=phase;
  if(!bm)bossRage(b,d);
  if(b.defeated&&!lastDefeated&&b.show&&!bm)bossKO();lastDefeated=!!b.defeated;
  paintDungeon(d);paintVote();
  $('mana-boss-name').textContent=b.name;
  $('mana-boss-hp').textContent=b.defeated?'DEFEATED':'HP '+usd(b.hp);
  const fill=$('mana-boss-fill');fill.style.width=Math.max(0,Math.min(100,b.pct??100))+'%';fill.classList.toggle('low',(b.pct??100)<=25);
  boss.classList.toggle('defeated',!!b.defeated);bossView?.defeat(!!b.defeated);
  $('mana-boss-taunt').textContent=b.defeated?'"I\'LL BE BACK NEXT SHOW..."':'"'+bossById(b.character).taunt+'"';
  if(fromSale && before!=null && stats.gross>before){
    for(const el of [$('mana-gross'),$('mana-sold')]){el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump');}
    // Coins pop out of the score, more for a bigger sale.
    if(coinLayer&&settings.showHud){const r=$('mana-gross').getBoundingClientRect();coinLayer.burst(r.left+r.width/2,r.top+r.height/2,Math.min(16,6+Math.round((stats.gross-before)/25)));}
    // In the dungeon, a sale before the boss shows up fills the flask.
    if(d&&!b.show){const m=document.createElement('b');m.textContent='+'+usd(stats.gross-before);$('mana-sign-hits').append(m);setTimeout(()=>m.remove(),1500);}
    if(b.show&&!beastMode()){
      boss.classList.remove('hit');void boss.offsetWidth;boss.classList.add('hit');bossView?.hit();
      const cr=$('mana-crawl');cr.classList.remove('hit');void cr.offsetWidth;cr.classList.add('hit');
      bossCombo();
      const dmg=document.createElement('b');const wpn=d?.weapon;dmg.textContent=(wpn?wpn.icon+' '+wpn.hit+' ':'')+'-'+usd(stats.gross-before);$('mana-boss-hits').append(dmg);setTimeout(()=>dmg.remove(),1500);
    }
  }
  shownGross=stats.gross;
}
// The flask sign + the floor badge on the score board.
function paintDungeon(d){
  sign.classList.toggle('dungeon',!!d);sign.classList.toggle('boss',!!d&&d.phase==='boss');sign.classList.toggle('full',!!d&&d.phase==='floor'&&d.pct>=90);
  $('mana-dungeon').classList.toggle('mana-hidden',!d);
  // CENTER STAGE (store, 2026-11-11: "mana bar in the center? bosses"): the
  // bubbling mana sign, bigger, across the middle, the floor's boss on top of it.
  const center=!!d&&settings.centerStage!==false&&settings.visible!==false, arena=$('mana-arena');
  document.body.classList.toggle('mana-center',center);
  if(center&&boss.parentElement!==arena)arena.append(boss);
  else if(!center&&boss.parentElement===arena)hud.insertBefore(boss,$('mana-dungeon'));
  arena.classList.toggle('mana-hidden',!(center&&d.phase==='boss'&&settings.showBoss!==false&&!beastMode()));
  paintCrawl(d,center);paintForeground(d,center);paintBeasts(d);
  paintMap(d);
  if(!d||beastMode()){sign.classList.remove('cbar');cbarLines=[];}
  if(!d){$('mana-title-text').textContent='THE MANA POCKET';sign.style.removeProperty('--fill');return;}
  sign.style.setProperty('--fill',String(Math.max(4,Math.min(100,d.pct))));
  // LONG BOX BEASTS, its own game (2026-11-13: "they should be totally separate games"): its route, its rival, its badges.
  if(beastMode()){
    const rv=d.rival||{name:'THE RIVAL',beast:'',hp:0},atRival=d.stage==='rival';
    $('mana-title-text').textContent='ROUTE '+d.route+' · LONG BOX BEASTS';
    $('mana-flask-meter').textContent=atRival?'RIVAL HP '+usd(rv.hp):usd(d.xp)+' / '+usd(d.goal);
    // Close to evolving: the countdown takes the bar (2026-11-13: "keep the viewers watching").
    const evoSoon=d.toEvo>0&&d.toEvo<=Math.max(60,(d.goal||100)*0.6);
    $('mana-cbar-sub').textContent=evoSoon?usd(d.toEvo)+' TO EVOLVE INTO '+d.nextForm+' -- STAY FOR IT!':atRival?(d.rematch?'REMATCH #'+(d.rematch+1)+'! ':'')+'EVERY SALE IS AN ATTACK ON '+rv.name+'\'S '+rv.beast+'!':d.gym?'GYM ROUTE! '+usd(Math.max(0,d.goal-d.xp))+' MORE TO CHALLENGE '+rv.name+'!':usd(Math.max(0,d.goal-d.xp))+' MORE TO BATTLE '+rv.name+'!'+(d.toGym?' · GYM IN '+d.toGym+' ROUTE'+(d.toGym>1?'S':''):'');
    $('mana-cbar-sub').classList.toggle('evo-soon',!!evoSoon);
    $('mana-dungeon-floor').textContent='ROUTE '+d.route;$('mana-dungeon-shed').textContent='LONG BOX BEASTS';
    $('mana-dungeon-stars').textContent=(d.form||'')+' LV '+(d.level||1)+(d.badges?' · BADGES '+d.badges:'')+(d.stamina?' · STAMINA '+(100+25*d.stamina)+'%':'');
    $('mana-dungeon-next').textContent=(d.toNext?d.toNext+' XP TO LV '+((d.level||1)+1):'MAX LEVEL')+(d.dex?' · BEASTDEX '+d.dex:'');
    return;
  }
  $('mana-title-text').textContent='FLOOR '+d.floor+' · '+(d.room?d.room.name:d.shed);
  const goal=Number(d.goal)||0,pct=goal?Math.min(100,Math.round((Number(d.mana)||0)/goal*100)):0;
  $('mana-flask-meter').textContent=d.phase==='boss'?'BOSS HP '+usd(d.boss.hp)+' / '+usd(d.boss.max):usd(d.mana)+' / '+usd(d.goal)+' · '+pct+'%';
  paintCenterBar(d,goal,pct);
  $('mana-dungeon-floor').textContent='FLOOR '+d.floor;$('mana-dungeon-shed').textContent=d.shed+(d.room?' · '+d.room.icon+' '+d.room.name:'')+(d.finale?' · FINALE':'');
  $('mana-dungeon-stars').textContent=d.stars?'STARS '+d.stars:'';
  const next=[d.reward?'FLOOR REWARD: '+d.reward:'',d.nextUnlock?'NEXT UNLOCK '+usd(d.nextUnlock.at)+': '+d.nextUnlock.text:''].filter(Boolean).join('  •  ');
  $('mana-dungeon-next').textContent=next;
}
// THE CENTER BAR, readable (store, 2026-11-24: "I want this type of thing easy to see for the viewers ... integrated into
// the marquee center bar"): the flask as a bar with the floor's 3 chests where they open (✓ once opened) and the boss
// at the end; the line under the title turns every 5 s (on the clock) between the $ to the boss, the next chest's prize
// and the $ to go, and the next show goal.
let cbarLines=[];
function paintCenterBar(d,goal,pct){
  const sign=$('mana-sign');sign.classList.add('cbar');let tr=$('mana-cbar-track');
  if(!tr){tr=document.createElement('div');tr.id='mana-cbar-track';tr.setAttribute('aria-hidden','true');sign.insertBefore(tr,$('mana-cbar-sub'));}
  const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
  const boss=d.phase==='boss',opened=d.opened||[],at=((d.plan||[])[0]||{}).chestAt||[];
  const fill=boss?Math.round(Math.max(0,Number(d.boss?.hp)||0)/(Number(d.boss?.max)||1)*100):pct;
  tr.innerHTML='<i style="width:'+fill+'%"></i>'+(boss?'':at.map((a,k)=>'<b class="cb-mark'+(opened.includes(k)?' open':'')+'" style="left:'+(goal?Math.min(100,a/goal*100):0)+'%">'+(opened.includes(k)?'✓':'🧰')+'</b>').join(''))+'<b class="cb-boss">'+(boss?'⚔':'👹')+'</b>';
  const next=d.nextChest;
  cbarLines=boss?['EVERY SALE HITS <b>'+esc(d.boss.name)+'</b>!']:[usd(Math.max(0,goal-(Number(d.mana)||0)))+' MORE TO SUMMON <b>'+esc(d.boss.name)+'</b>!'];
  if(!boss&&next)cbarLines.push('🧰 NEXT CHEST: <b>'+esc(next.what)+'</b> · <em>'+(next.need>0?usd(next.need)+' TO GO':'OPENS NOW!')+'</em>');
  if(d.nextUnlock)cbarLines.push('🎯 '+usd(d.nextUnlock.at)+' SHOW GOAL: <b>'+esc(d.nextUnlock.text)+'</b>');
  turnCenterLine();
}
function turnCenterLine(){const el=$('mana-cbar-sub');if(!el||!cbarLines.length||el.classList.contains('evo-soon')||beastMode())return;const h=cbarLines[Math.floor(Date.now()/5000)%cbarLines.length];if(el.innerHTML!==h)el.innerHTML=h;}
setInterval(turnCenterLine,1000);
// THE SHED CRAWL, first person (2026-11-11: "like doom visuals ... walking
// through halls, rooms ... looking for and through shit"): scripts/shed-crawl-fp.mjs.
// Mana walks you down the floor's hallways; it stops to rummage at fixed
// spots; the boss waits in the last room. The weapon chat picked is in hand.
let fp=null,fpBoss='',fpOn=false;const fpBossCanvas=document.createElement('canvas');
import('./shed-crawl-fp.mjs?v=33').then(m=>{fpLib=m;fp=m.createShedCrawl($('mana-fp'));
  // The 3D props (Duke Nukem style): photographed once from 8 angles.
  import('./prop-models.mjs?v=3').then(pm=>{baked=pm.bakeProps({size:64});if(baked){fp.setModels(baked);front?.setModels(baked);}}).catch(e=>console.warn('[studio] 3D props off:',e?.message||e));
  fp.onPeek(showPeek);
  fpOn=false;paintStats(stats,false);}).catch(e=>console.warn('[studio] crawl off:',e?.message||e));
// The flashlight battery (2026-11-11): it runs down when the show goes quiet
// (no sales, follows, shares or bookmarks) and is full again with the next one.
const BATTERY_DRAIN_MS=6*60000;
function batteryNow(d){const last=Math.max(Number(stats.lastSaleAt)||0,Number(d?.lastAt)||0);if(!last)return 1;return Math.max(0.15,Math.min(1,1-(Date.now()+offset-last)/BATTERY_DRAIN_MS));}
// Item photos for the crawl's walls: NEXT UP's photos through the Worker (CORS).
let fpPicKey='';
// (2026-11-24: "covers show in the dashboard but not in OBS") Our own Worker's pictures (the Lunar covers) load straight
// from it -- sent through the relay, the Worker would have to fetch itself, which Cloudflare refuses (they came back 404).
function studioImg(u){if(!u)return '';try{const w=endpoint?new URL(endpoint):null;if(w&&new URL(u).origin===w.origin)return u;return w?w.origin+'/public/studio-img?u='+encodeURIComponent(u):u;}catch{return u;}}
let shedPics=[];
function loadPictures(){if(!fp||!fpLib)return;const urls=[...new Set([stage.now,...(stage.next||[]),...shedPics].filter(x=>x&&x.image).map(x=>x.image))].slice(0,24),key=urls.join('|');if(key===fpPicKey)return;fpPicKey=key;const kinds=urls.map(u=>picKind(u));Promise.all(urls.map(u=>fpLib.loadPicture(studioImg(u)))).then(list=>fp?.setPictures(list,kinds));}
// What each photo is (comic / sealed / card), from the lineup or the shed photos.
function picKind(u){return [stage.now,...(stage.next||[]),...shedPics].find(x=>x&&x.image===u)?.kind||'card';}
let fpLib=null,peekPct=-1,peekFloor=0;
function paintCrawl(d,center){
  // The window over the top camera only when CRAWL WINDOW is on; otherwise the
  // crawl is the green-screen background (shed-background.html) and this is a slim bar.
  const el=$('mana-crawl'),show=!!d&&center&&!beastMode(),win=show&&settings.crawlWindow===true;
  el.classList.toggle('mana-hidden',!show);el.classList.toggle('bar',show&&!win);el.classList.toggle('boss',!!d&&d.phase==='boss');
  if(!win&&fpOn){fp?.stop();fpOn=false;}
  if(!show)return;
  const batt=batteryNow(d);
  if(win&&fp){
    fp.set({floor:fpLib.crawlKey(d.floor,d.wide),shed:d.shed,pct:d.pct,phase:d.phase,chests:[0,1,2].map(k=>(d.opened||[]).includes(k)),boxes:[0,1].map(k=>!!d.boxes?.[k]?.open),secret:d.secret?{frac:d.secret.frac,broken:d.secret.broken}:null,merchant:stats.vote?.kind==='merchant',day:fpLib.dayPhase(stats.startedAt,Date.now()+offset),weather:fpLib.shedWeather(d.shed)||fpLib.weatherFor(d.floor,Date.now()+offset),battery:batt,fork:d.fork||''});
    // The boss in the arena: the 3D model, moving (flat pixel art without WebGL).
    if(fpBoss!==d.boss.character){fpBoss=d.boss.character;let anim=null;if(fpBoss==='fister'){setGauntlet();setTimeout(()=>{if(fpBoss!=='fister')return;try{const a2=gl3d?.bakeBoss?.('fister',{size:96});if(a2)fp.setBoss(a2);}catch{}},4000);}/* HOLIDAY HAVOC: the 3D boss in its holiday outfit that week */gl3d?.setHoliday?.(!!d.holiday);try{anim=gl3d?.bakeBoss?.(fpBoss,{size:96});}catch{}if(anim)fp.setBoss(anim);else void drawBoss(fpBossCanvas,fpBoss,{size:48,holiday:!!d.holiday}).then(ok=>{if(ok)fp.setBoss(fpBossCanvas);});}
    if(!fpOn){fp.start();fpOn=true;}
    loadPictures();
  }
  // Without the window, the overlay calls out the rummaging spots itself.
  if(!win&&fpLib){const pk=fpLib.layoutFor(fpLib.crawlKey(d.floor,d.wide)).peeks,pct=d.phase==='boss'?100:d.pct;if(peekFloor!==d.floor){peekFloor=d.floor;peekPct=pct;}else{const hit=pk.find(p=>peekPct<p.at*100&&pct>=p.at*100);if(hit)showPeek(hit.label);peekPct=pct;}}
  const w=d.weapon;$('mana-crawl-weapon').textContent=(w?w.icon+' '+w.name+'  ·  ':'')+'FLOOR '+d.floor+' · '+(d.name?'"'+d.name+'"':d.shed)+(d.fork?' · '+(d.fork==='left'?'COLLECTOR SIDE':'BARGAIN SIDE'):'');
  $('mana-fp-hand').textContent=w?w.icon:'🔦';
  // The next treasure chest: locked until chat's goal, or how far ahead.
  const opened=d.opened||[],goals=d.chests||[],nextK=[0,1,2].find(k=>!opened.includes(k));
  const g=nextK==null?null:goals[nextK];
  // The next locked long box: chat's taps on this floor are its key.
  const bx=(d.boxes||[]).find(b=>!b.open),sw=d.secret;
  $('mana-fp-chest').textContent=(nextK==null?'🧰 ALL 3 CHESTS OPEN':g&&!g.open?'🔒 CHEST '+(nextK+1)+': '+g.have+'/'+g.n+' '+g.kind.toUpperCase()+'S':(d.nextChest&&d.nextChest.k===nextK?'🧰 NEXT CHEST: '+d.nextChest.what+(d.nextChest.need>0?' · $'+d.nextChest.need+' TO GO':' · OPENS NOW'):'🧰 CHEST '+(nextK+1)+' AHEAD'))+(bx?'  ·  '+(bx.unlocked?'🔓 LONG BOX '+(bx.k+1)+' UNLOCKED':'🔒 LONG BOX '+(bx.k+1)+': '+bx.have+'/'+bx.need+' TAPS'):'')+(sw&&!sw.open?'  ·  '+(sw.broken?'🧱 THE WALL IS DOWN!':'🧱 CRACKED WALL: '+sw.have+'/'+sw.need+' TAPS'):'');
  // The battery: bars, and a warning when it's low.
  const bars=Math.round(batt*5);$('mana-fp-batt').textContent='🔦 '+'▮'.repeat(bars)+'▯'.repeat(5-bars)+(batt<0.35?' FOLLOW/SHARE TO RECHARGE!':'');
  el.classList.toggle('lowbatt',batt<0.35);
}
// PROPS IN FRONT (2026-11-11: "some things in front of us ... some behind ...
// make it pseudo 3D"): with the hallway on the green screen BEHIND the hosts,
// big pixel props slide past IN FRONT of them as the crawl walks -- comic
// stacks, dollar bins, card boxes, figures -- and the floor's chests when the
// walk reaches one (open once it's opened). They grow and slide out to the
// sides like you're walking past them.
const FG_KINDS=['comics','pic','dollarbin','cardbox','pic','figure','pizza','pic','bucket','cardbox'];
// The store's own items pass by in front too, in top loaders (2026-11-11).
let fgImgs=[],fgUrls=[],baked=null;const fgShot=Object.assign(document.createElement('canvas'),{width:64,height:64});
// The gauntlet's stones: the store's ratio comics first, then foils, then any comic photo (through the image proxy).
function setGauntlet(){if(!gl3d?.setFisterCovers)return;const list=[...shedPics.filter(p=>p.tag==='ratio'),...shedPics.filter(p=>p.tag==='foil'),...shedPics.filter(p=>p.kind==='comic'&&!p.tag)].map(p=>p.image).filter(Boolean).slice(0,5),key=list.join('|');if(!list.length||key===fisterCovers)return;fisterCovers=key;gl3d.setFisterCovers(list.map(studioImg));}
function loadFgPics(){setGauntlet();const urls=[...new Set([stage.now,...(stage.next||[]),...shedPics].filter(x=>x&&x.image).map(x=>x.image))].slice(0,24);fgUrls=urls;fgImgs=urls.map(u=>{const im=new Image();im.crossOrigin='anonymous';im.src=studioImg(u);return im;});}
let fgShown=-1,fgTarget=0,fgFloor=0,fgOpened=[],fgBoxes=[],fgLast=0,fgIdx=0;
// ── Boss fights (2026-11-12: "the bosses are lame") ──────────────────────
// The entrance: lights flicker, a versus card slams in with the boss and its line.
let lastDefeated=false,comboN=0,comboAt=0,rageKey='',rageSeen=-1;
// The item the boss grabs (2026-11-12: "boss taunts with your products"): the priciest in NEXT UP.
function bossGrab(st){let best=null;for(const n of [st?.now,...(st?.next||[])])if(n&&n.title&&(!best||(Number(n.price)||0)>(Number(best.price)||0)))best=n;return best;}
const vsPhotos={};function vsPhoto(id){if(!gl3d?.bakeBoss)return null;if(!(id in vsPhotos)){try{vsPhotos[id]=gl3d.bakeBoss(id,{size:160,frames:1})?.frames?.[0]||null;}catch{vsPhotos[id]=null;}}return vsPhotos[id];}
function bossIntro(b,d){
  const el=$('mana-boss-intro');if(!el||!b)return;
  $('mana-vs-floor').textContent='FLOOR '+(d?.floor||'')+' BOSS';$('mana-vs-name').textContent=b.name;const grab=bossGrab(stage);$('mana-vs-taunt').textContent='"'+(grab?String(grab.title).toUpperCase().slice(0,48)+' IS MINE!':bossById(b.character).taunt)+'"';
  // THE 3D CAMEO on the card (2026-12-07: "why aren't we using the 3d cameos in those images?"): the model's photo, the flat art only without WebGL.
  const vs=$('mana-vs-art');Promise.resolve(drawBoss(vs,b.character)).then(()=>{const ph=vsPhoto(b.character);if(!ph)return;vs.width=vs.height=ph.w;vs.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(ph.data),ph.w,ph.h),0,0);}).catch(()=>{});
  // Its signature move under the name (next week's bosses have one, 2026-12-07); it pulls it 3 s in.
  const sig=$('mana-vs-sig'),sg=bossById(b.character).sig;if(sig){sig.textContent=sg?'SIGNATURE MOVE: '+sg+'!':'';sig.hidden=!sg;}
  if(sg){clearTimeout(bossIntro.m);bossIntro.m=setTimeout(()=>{document.body.classList.add('mana-shake');setTimeout(()=>document.body.classList.remove('mana-shake'),900);},3000);}
  el.classList.remove('mana-hidden');el.querySelectorAll('*').forEach(n=>{n.style.animation='none';void n.offsetWidth;n.style.animation='';});
  clearTimeout(bossIntro.t);bossIntro.t=setTimeout(()=>el.classList.add('mana-hidden'),3500);
}
// Hits within 25 seconds of each other chain into a combo.
function bossCombo(){
  const now=Date.now();comboN=now-comboAt<25000?comboN+1:1;comboAt=now;
  if(comboN<2)return;
  const el=$('mana-boss-combo');el.innerHTML='';const c=document.createElement('b');c.textContent=comboN+'-HIT COMBO!';el.append(c);
}
// At 2/3 and 1/3 of its HP the boss gets angry and pulls its move.
function bossRage(b,d){
  if(!b?.show||b.defeated||!d||d.phase!=='boss'){rageKey='';return;}
  const key=b.character+'|'+d.floor,pct=b.pct??100,stage=pct<=33.4?2:pct<=66.7?1:0;
  if(key!==rageKey){rageKey=key;rageSeen=stage;return;} // joining mid-fight: no replay
  if(stage>rageSeen){rageSeen=stage;bossMove(b,stage);}
}
function bossMove(b,stage){
  const box=$('mana-move');if(!box)return;box.innerHTML='';
  const say=document.createElement('div');say.className='mana-rage';say.textContent=b.name+(stage>1?' IS FURIOUS!':' IS ANGRY!');box.append(say);
  const move=bossById(b.character).move||'chomp',add=(cls,css={},text='')=>{const i=document.createElement('i');i.className=cls;Object.assign(i.style,css);if(text)i.textContent=text;box.append(i);return i;};
  if(move==='barrage')for(let k=0;k<12;k++)add('st',{top:(140+((k*137)%1500))+'px',left:'0',animationDelay:(k*0.11)+'s'},'$'+(9+((k*7)%90))+'.99');
  else if(move==='flood')add('water');
  else if(move==='curse')add('curse');
  else if(move==='fire'){add('fire');add('fire',{animationDelay:'.5s'});}
  else if(move==='trash'){for(let k=0;k<8;k++)add('junk',{left:(80+k*120)+'px',top:'0','--dx':((k%2?1:-1)*(40+k*12))+'px',animationDelay:(k*0.12)+'s',background:k%3?'#c98a3c':'#9ca3af'});document.body.classList.add('mana-shake');setTimeout(()=>document.body.classList.remove('mana-shake'),1100);}
  else if(move==='smash'){add('smash');document.body.classList.add('mana-shake');setTimeout(()=>document.body.classList.remove('mana-shake'),1100);}
  else if(move==='saber'){add('saber');add('saber',{animationDelay:'.6s',transform:'scaleX(-1)'});}
  else if(move==='snatch'){const card=$('mana-card');if(card){card.classList.add('snatched');setTimeout(()=>card.classList.remove('snatched'),3000);}}
  else{add('jaw top');add('jaw bottom');document.body.classList.add('mana-shake');setTimeout(()=>document.body.classList.remove('mana-shake'),1100);}
  fp?.attack?.(move); // the crawl window: the attack in the arena
  bossView?.hit();clearTimeout(bossMove.t);bossMove.t=setTimeout(()=>{box.innerHTML='';},3400);
}
// K.O.: the boss blows apart into comic pages and coins; K.O.! slams in.
function bossKO(){
  const el=$('mana-ko');if(!el)return;el.querySelectorAll('i').forEach(n=>n.remove());
  const r=$('mana-boss')?.getBoundingClientRect(),cx=r?r.left+r.width/2:540,cy=r?r.top+r.height/2:500;
  const COL=['#ef4444','#3b82f6','#facc15','#22c55e','#a855f7','#f97316'];
  for(let k=0;k<24;k++){const a=k/24*Math.PI*2,dist=380+((k*97)%300),i=document.createElement('i');Object.assign(i.style,{left:cx+'px',top:cy+'px',background:COL[k%COL.length],'--dx':Math.round(Math.cos(a)*dist)+'px','--dy':Math.round(Math.sin(a)*dist+260)+'px','--rot':(((k*53)%720)-360)+'deg',animationDelay:(k%4)*0.04+'s'});el.append(i);}
  el.classList.remove('on');void el.offsetWidth;el.classList.add('on');
  if(coinLayer)coinLayer.burst(cx,cy,40);
  clearTimeout(bossKO.t);bossKO.t=setTimeout(()=>el.classList.remove('on'),2800);
}
// Preview (the dashboard's): the fight moments on demand, to see them before a show.
if(preview)window.manaBossFx={intro:bossIntro,move:bossMove,ko:bossKO,combo:bossCombo};
// PROPS IN FRONT, IN THE SCENE (2026-11-13: "the props still look like they're
// on the screen and not in the dungeon as they pass us, and they move with the
// camera"): the green screen's own hall, same camera, same clock -- only the
// props close in front of you, drawn over the hosts and lined up with the
// background (its top 850 pixels). Old sliding stickers stay as the fallback.
let front=null,frontW=0,frontKey='',frontOn=false,frontHp=NaN;
// Soft footsteps while the crawl walks (2026-11-13 polish): a low thud every half second, quiet.
setInterval(()=>{if(frontOn&&front?.walking?.()&&!document.hidden)tone(70+(Date.now()/500|0)%2*12,.07,0,'triangle',.35);},480);
// LONG BOX BEASTS (2026-11-13): in BEASTS mode the green screen is the top-down
// route (shed-background.mjs) and the battle shows here, over the hosts, in four
// greens: your beast vs the wild one (or the rival's), chat's pick lit up, and
// every sale fires it.
let beastsLib=null,battle=null,beastsOn=false,rivalArt='';
import('./beasts.mjs?v=19').then(m=>{beastsLib=m;const d=gd();if(d)paintBeasts(d);}).catch(e=>console.warn('[studio] beasts off:',e?.message||e));
const beastMode=()=>settings.gameMode==='beasts';
// THE VENDING MACHINE, FULL SCREEN IN FRONT (2026-11-13): the remote's FULL SCREEN (IN FRONT) draws it here, over the hosts.
let vendDraw=null,machine=null;
import('./vending.mjs?v=7').then(v=>{vendDraw=v.createVending(document,{img:studioImg,where:'overlay'});if(machine)paintMachine(machine);}).catch(e=>console.warn('[studio] machine off:',e?.message||e));
function paintMachine(m){if(!m)return;machine=m;vendDraw?.(m,{theme:beastMode()?'gb':''});}
// THE FOC FLIPBOOK (2026-11-14): this week's books flipping by themselves, on the studio's clock (scripts/flipbook.mjs).
const CAMEOS_3D=['smashley','prettyhippie','squirrel','fisterclaws','fisterink'];
let regulars=null;import('./regulars.mjs?v=3').then(m=>{regulars=m.createRegulars(document,{now:()=>Date.now()+offset});}).catch(e=>console.warn('[studio] regulars off:',e?.message||e));
let flipDraw=null,flipState=null;
import('./flipbook.mjs?v=11').then(f=>{flipDraw=f.createFlipbook(document,{img:studioImg});if(flipState)paintFlip(flipState);}).catch(e=>console.warn('[studio] flipbook off:',e?.message||e));
// FOC SHOW MODE (store, 2026-11-19: "the top camera will just be the top camera ... the bottom camera is going to just
// flip through the books"): with BOOKS ONLY on, the overlay shows the books and nothing else -- no sign, game or mascot.
if(!document.getElementById('fb-only-css')){const st=document.createElement('style');st.id='fb-only-css';st.textContent='body.fb-only>*:not(.fb):not(script):not(style){visibility:hidden!important}';document.head.appendChild(st);}
// With the books on their own browser source (foc-overlay.html, 2026-11-30), this overlay leaves them out.
function paintFlip(f){flipState=f&&(!f.own||preview)?f:null; // the dashboard's preview still shows them
document.body.classList.toggle('fb-only',!!(flipState&&flipState.on&&flipState.only&&flipState.items?.length));flipDraw?.(flipState,{now:()=>Date.now()+offset});}
function beastMoves(){return beastsLib?beastsLib.movesFrom(settings.beastsMoves):[];}
let shownLevel=0,shelfKey='';
function paintBeasts(d){
  const cv=$('beast-battle');if(!cv)return;
  // The beastdex shelf (above the battle): the beasts beaten this week.
  let sh=$('beast-shelf');if(!sh&&beastsLib){sh=document.createElement('canvas');sh.id='beast-shelf';sh.className='mana-hidden';document.body.append(sh);}
  if(sh&&beastsLib){const on=beastMode()&&!!d&&(d.caught||[]).length>0&&settings.visible!==false;sh.classList.toggle('mana-hidden',!on);if(on){const k=(d.caught||[]).join(',')+'|'+d.dex;if(k!==shelfKey){shelfKey=k;beastsLib.drawShelf(sh,d.caught,{count:d.dex,scale:2});}sh.style.top=Math.max(0,Number(settings.y)-660)+'px';}}
  // A level up: the line in the battle box and a float on the sign.
  if(beastMode()&&d?.level){if(shownLevel&&d.level>shownLevel){battle?.levelUp?.(d.form||'',d.level);const m=document.createElement('b');m.textContent='LV '+d.level+'!';$('mana-sign-hits')?.append(m);setTimeout(()=>m.remove(),1800);}shownLevel=d.level;}
  const b=beastMode()&&settings.beastsBattle!=='green'&&beastsLib&&d?beastsLib.battleFrom(d,{battery:beastsLib.beastHpFrom?beastsLib.beastHpFrom(Math.max(Number(stats.lastSaleAt)||0,Number(d.lastAt)||0),Date.now()+offset,d.drainMs):batteryNow(d),bossName:d.boss?.name,starter:stats.beastStarter}):null;
  cv.classList.toggle('mana-hidden',!b);
  if(!b){if(beastsOn){battle?.stop();beastsOn=false;}return;}
  // 3DS: the battle in 3D (scripts/beasts-3d.mjs); the others: the pixel battle in their colours.
  const want3d=settings.beastsGfx==='3ds';if(battle&&battle3d!==want3d){battle.stop();battle=null;beastsOn=false;}
  if(!battle){if(want3d){if(!beasts3d){import('./beasts-3d.mjs?v=12').then(m=>{beasts3d=m;paintBeasts(d);}).catch(e=>console.warn('[studio] 3D beasts off:',e?.message||e));return;}battle=beasts3d.createBattle3D(cv,{scale:3});}else battle=beastsLib.createBattle(cv,{scale:3});battle3d=want3d;}
  battle.set(b,{moves:beastMoves(),pick:Number(stats.beastMove)||0,gfx:settings.beastsGfx||'gbc'});
  // The rival trainer: the boss's own art, in four greens.
  cv.style.top=Math.max(0,Number(settings.y)-560)+'px';
  if(!beastsOn){battle.start();beastsOn=true;}
}
const garage3dFloor=d=>!!d&&d.wide&&d.shed==='THE GARAGE'&&settings.garage3d!==false;
function paintFront(d,center){
  // THE GARAGE IN 3D (2026-12-07): that floor is drawn in 3D behind the hosts, so no flat props in front of them.
  const cv=$('mana-front'),on=!!(cv&&fpLib&&d&&center&&settings.sidePictures!==false&&settings.crawlWindow!==true&&!beastMode()&&!garage3dFloor(d));
  if(cv)cv.classList.toggle('mana-hidden',!on);
  if(!on){if(frontOn){front?.stop();frontOn=false;}return false;}
  const W=settings.crawlSharp===true?480:360;
  if(!front||frontW!==W){front?.stop();frontW=W;front=fpLib.createShedCrawl(cv,{w:W,h:Math.round(W*850/1080),fov:0.66,layer:'front'});if(baked)front.setModels(baked);frontKey='';frontOn=false;}
  front.setClock(offset);front.setBoost?.(settings.streamBoost!==false);
  const pics=fpLib.crawlPictures(stage,shedPics),key=pics.urls.join('|');
  if(key!==frontKey){frontKey=key;Promise.all(pics.urls.map(u=>fpLib.loadPicture(studioImg(u)))).then(list=>front?.setPictures(list,pics.kinds));}
  const st=fpLib.crawlStateFrom({stats,stage,urls:pics.urls,now:Date.now()+offset,hideNear:true,aside:settings.hostClear===true});if(st)front.set(st);
  // A sale landing on the boss: the flash over the hosts and the shake (the green screen shakes with it).
  const hp=d.phase==='boss'?Number(d.boss?.hp):NaN;if(hp<frontHp)front.hit();frontHp=hp;
  if(!frontOn){front.start();frontOn=true;}
  return true;
}
function paintForeground(d,center){
  const el=$('mana-fg'),on=!!d&&center&&settings.sidePictures!==false&&!!fpLib&&!beastMode()&&!paintFront(d,center)&&!garage3dFloor(d);
  el.classList.toggle('mana-hidden',!on);if(!on)return;
  const pct=d.phase==='boss'?1:Math.max(0,Math.min(1,d.pct/100));
  if(fgFloor!==fpLib.crawlKey(d.floor,d.wide)){fgFloor=fpLib.crawlKey(d.floor,d.wide);fgShown=pct;}
  fgTarget=pct;fgOpened=d.opened||[];fgBoxes=(d.boxes||[]).filter(b=>b.open).map(b=>b.k);
  el.style.top=Math.max(0,settings.y-62-350)+'px';
}
function fgSide(cv,phase,kind,side,open,idx=0){
  // phase 0..1: far and small near the middle -> close, big, sliding off the edge.
  const k=cv.getContext('2d');k.imageSmoothingEnabled=false;
  // The same item the hall shows for this prop (an item stand, a sealed box on the table, a comic).
  const it=kind!=='chest'&&kind!=='lockbox'&&fpLib?fpLib.itemFor({kind,idx},fgUrls.map(picKind)):null,im=it?fgImgs[it.i]:null,how=it?.how||'card';
  if(im&&im.complete&&im.naturalWidth)kind='pic';else if(kind==='pic')kind='comics';
  if(kind==='pic'){k.clearRect(0,0,160,160);k.imageSmoothingEnabled=true;
    // Same as in the hall: a comic leaning, a sealed box on a folding table, a card in a top loader.
    const w=how==='sealed'?120:96,h=how==='sealed'?92:how==='comic'?118:134,x0=(160-w)/2,y0=how==='sealed'?160-h-40:160-h;
    if(how==='card'){k.fillStyle='#e8f0f8';k.fillRect(x0-6,y0-6,w+12,h+6);}
    if(how==='sealed'){k.fillStyle='#78787e';k.fillRect(8,160-40,144,8);k.fillStyle='#46464c';k.fillRect(16,160-32,8,32);k.fillRect(136,160-32,8,32);}
    const sc=Math.min(w/im.naturalWidth,h/im.naturalHeight),iw=im.naturalWidth*sc,ih=im.naturalHeight*sc;try{k.drawImage(im,x0+(w-iw)/2,y0+(h-ih),iw,ih);}catch{}
    if(how==='card'){k.fillStyle='#ffffff55';k.fillRect(x0-6,y0-6,10,h+6);}}
  else if(baked&&baked[open?(kind==='chest'?'chestopen':kind==='lockbox'?'lockboxopen':kind):kind]){
    // The 3D prop turns as it passes: seen from the front far off, from the side right beside you.
    const shot=baked[open?(kind==='chest'?'chestopen':kind==='lockbox'?'lockboxopen':kind):kind].frames[0][side<0?Math.min(2,Math.floor(phase*3)):(8-Math.min(2,Math.floor(phase*3)))%8];
    k.clearRect(0,0,160,160);fgShot.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(shot.data),shot.w,shot.h),0,0);k.imageSmoothingEnabled=false;k.filter=`brightness(${0.55+0.45*phase})`;k.drawImage(fgShot,0,0,160,160);k.filter='none';}
  else fpLib.drawSprite(k,kind==='chest'&&open?'chestopen':kind,10,0.55+0.45*phase);
  const scale=0.6+phase*0.95,x=(side<0?-1:1)*(phase*190-60)+fgCam.x,y=-phase*6+fgCam.y;
  cv.style.transform=`translate(${x}px,${y}px) scale(${scale})`;cv.style.opacity=String(Math.min(1,phase*4,(1-phase)*5+0.15));
  cv.style.filter=`drop-shadow(8px 10px 0 #000a) brightness(${0.75+phase*0.35})`;
}
// 2026-11-11: "the foreground items need to come from the background items --
// pop up past us and then disappear". The same props the 3D shed draws (its
// floor, layout and eye), so whatever you walk past in the hall comes
// past you in front and is gone once you've passed it.
let fgCache={key:'',L:null,grid:null,props:[]},fgCam={x:0,y:0,hide:false};
function fgFrame(now){
  requestAnimationFrame(fgFrame);
  if(now-fgLast<50||$('mana-fg').classList.contains('mana-hidden'))return;const dt=Math.min(0.2,(now-(fgLast||now))/1000);fgLast=now;
  const ps=fp?.peekState?.();if(ps&&Number.isFinite(ps.shown)&&fp.floor?.()===fgFloor)fgShown=ps.shown;else if(fgShown<0)fgShown=fgTarget;else if(fgShown<fgTarget){const L0=fpLib.layoutFor(fgFloor),len=L0.len||fpLib.routeLength(L0);fgShown=Math.min(fgTarget,fgShown+dt*Math.max(1.6/len,(fgTarget-fgShown)/12));}else fgShown=fgTarget;
  const d=dg(),key=fgFloor+'|'+(d?.fork||'');
  if(fgCache.key!==key){const L=fpLib.layoutFor(fgFloor);fgCache={key,L,grid:fpLib.buildMap(fgFloor,d?.fork||'').grid,props:fpLib.propsFor(L,fgFloor,d?.shed||'').filter(p=>p.kind!=='eyes')};}
  // The camera (joystick, scout, look back, the idle glance): the props in front stay put in the hall, the camera moves past them.
  const cam=fp?.view?.()||{look:0,pitch:0,scout:0,fov:0.66},fpH=$('mana-fp')?.clientHeight||600;
  const eye=fpLib.eyePose(fgCache.L,fgCache.grid,Math.min(0.99,fgShown+cam.scout)),dx=Math.cos(eye.ang),dy=Math.sin(eye.ang);
  fgCam={x:Math.abs(cam.look)>1.2?0:-540*Math.tan(cam.look)/cam.fov,y:cam.pitch*fpH*0.28,hide:Math.abs(cam.look)>0.9};
  // Beside you and just ahead: fwd 0.15..1.6 cells, within a cell to the side.
  const near={'-1':null,'1':null};
  for(const p of fgCache.props){const rx=p.x-eye.x,ry=p.y-eye.y,fwd=rx*dx+ry*dy,side=rx*-dy+ry*dx,reach=p.kind==='chest'?fpLib.NEAR_CHEST:fpLib.NEAR_PROP;if(fwd<0.15||fwd>reach||Math.abs(side)>1.05)continue;const k=side<0?'-1':'1';if(!near[k]||fwd<near[k].fwd)near[k]={...p,fwd};}
  for(const k of ['-1','1']){const cv=$(k==='-1'?'mana-fg-l':'mana-fg-r'),p=near[k];
    if(!p||fgCam.hide){cv.style.opacity='0';continue;}
    fgSide(cv,Math.min(0.98,Math.max(0.02,1-(p.fwd-0.15)/((p.kind==='chest'?fpLib.NEAR_CHEST:fpLib.NEAR_PROP)-0.15))),p.kind,Number(k),p.kind==='chest'?fgOpened.includes(p.idx)&&fgShown>=fpLib.chestStopAt(fgCache.L,p.idx)-1e-6:p.kind==='lockbox'&&fgBoxes.includes(p.idx),p.idx);}
}
requestAnimationFrame(fgFrame);
function showPeek(t){const el=$('mana-fp-peek');el.textContent=t;el.classList.remove('on');void el.offsetWidth;el.classList.add('on');}
// Beasts: your beast's HP drains between sales (the foe hits back) -- the battle is refreshed every 5 seconds.
setInterval(()=>{if(beastMode()){const g=gd();if(g)paintBeasts(g);}},5000);
setInterval(()=>{const d=dg();if(d&&document.body.classList.contains('mana-center'))paintCrawl(d,true);if(d)paintFront(d,document.body.classList.contains('mana-center'));},5000);
// A revealed item (a chest, or where chat said to dig): its photo spins in 3D.
function revealItem(e){
  // A giveaway chest: the chest pops open, FREE GIVEAWAY rises out of it.
  const giveaway=e.kind==='chest'&&!e.item&&/GIVEAWAY/.test(e.chestText||'');
  const it=giveaway?{title:'FREE GIVEAWAY!'}:e.item;if(!it||!it.title)return;
  const el=$('mana-reveal'),img=$('mana-reveal-img');
  $('mana-reveal-label').textContent=e.kind==='found'?(e.spot==='THE MERCHANT'?'THE MERCHANT SELLS IT! UP NOW!':e.spot==='THE SECRET VAULT'?'TREASURE FROM THE SECRET VAULT!':'FOUND IT'+(e.spot?' IN '+e.spot:'')+'!'):'CHEST OPENED! '+(e.chestText||'LOW START!');
  $('mana-reveal-title').textContent=it.title;$('mana-reveal-price').textContent=e.kind==='chest'?'LOW START!':(it.price?'VALUE '+usd(it.price):'');
  img.hidden=!it.image;if(it.image)img.src=studioImg(it.image);
  // THE SPOTLIGHT (2026-11-14): NOW PLAYING, tilting slowly in 3D, its facts under it.
  const spot=e.kind==='spotlight';el.classList.toggle('spot-mode',spot);if(spot){$('mana-reveal-label').textContent='SPOTLIGHT';$('mana-reveal-price').textContent=[e.spot,it.price?'VALUE '+usd(it.price):''].filter(Boolean).join('  ·  ');}
  // ITEM GET (2026-11-11: "the chest opens and the item spins"): the chest
  // shows shut, the lid pops open in a burst of light, the item rises out of
  // it spinning and hangs there -- YOU GOT IT!
  const bm=beastMode(),isChest=e.kind==='chest'&&!bm,cv=$('mana-reveal-chest');el.classList.toggle('chest-mode',isChest);
  if(isChest){$('mana-reveal-label').textContent=giveaway?'CHEST OPENED!':'YOU GOT IT!';$('mana-reveal-price').textContent=giveaway?'FREE TO ENTER IN THE WHATNOT APP':(e.chestText&&e.chestText!=='LOW START!'?e.chestText+' · ':'')+'LOW START!';
    const k=cv.getContext('2d');k.imageSmoothingEnabled=false;if(fpLib){fpLib.drawSprite(k,'chest',10);clearTimeout(revealItem.lid);revealItem.lid=setTimeout(()=>fpLib.drawSprite(k,'chestopen',10),650);}}
  // In Beasts there's no chest or vault: you find it on the route.
  if(bm)$('mana-reveal-label').textContent=e.kind==='chest'?(giveaway?'A FREE GIVEAWAY ON THE ROUTE!':'ITEM GET! '+(e.chestText||'LOW START!')):e.spot==='THE MERCHANT'?'THE SHOPKEEPER SELLS IT! UP NOW!':'FOUND IT IN THE TALL GRASS!';
  el.style.top=Math.max(0,settings.y-(isChest?700:610))+'px';
  // OUT OF THE CHEST (2026-11-13: "and the thing inside spinning when it comes out -- is it in front of the hosts?"):
  // with the hall's front layer on, the item flies out of the real chest (or long box, or vault) where it stands in the room.
  const d0=dg(),src=front&&frontOn?(isChest?front.screenOf('chest',(d0?.opened||[]).slice(-1)[0]):e.lockbox?front.screenOf('lockbox',e.lockbox-1):e.spot==='THE SECRET VAULT'?front.screenOf('pedestal',950):null):null;
  el.classList.toggle('from-chest',!!src);
  if(src){const top=parseFloat(el.style.top)||0,cx=src.x*1080/src.w,cy=src.y*850/src.h;el.style.setProperty('--fx',(cx-540)+'px');el.style.setProperty('--fy',(cy-(top+(isChest?260:240)))+'px');}
  el.classList.remove('mana-hidden','on');void el.offsetWidth;el.classList.add('on');
  clearTimeout(revealItem.t);revealItem.t=setTimeout(()=>el.classList.add('mana-hidden'),12000); // longer on screen, more spins (2026-11-14)
}
// CHAT PICKS: the numbered choices chat votes on (the host taps the winner).
// An open door vote shows on its own.
function paintVote(){
  const v=stats.vote,d=beastMode()?null:dg(),el=$('mana-vote');
  const pl=r=>beastMode()&&beastsLib?beastsLib.placeFor(r):r,doors=!v&&d&&d.doors?{kind:'door',options:d.doors.map(r=>beastMode()?{label:pl(r).icon+' '+pl(r).name}:{label:r.icon+' '+(r.does||r.name),sub:r.name+(r.win?' · WIN: '+r.win:'')})}:null,show=v||doors;
  el.classList.toggle('mana-hidden',!show||settings.visible===false);
  if(!show)return;
  el.classList.toggle('trivia',show.kind==='trivia');el.style.top=Math.max(0,settings.y-330)+'px';
  el.querySelector('.mana-vote-foot').textContent=show.kind==='trivia'?'TYPE YOUR ANSWER IN CHAT':'TYPE THE NUMBER IN CHAT';
  el.querySelector('.mana-vote-head').textContent=show.kind==='trivia'?'BYTERIDER TRIVIA!':'CHAT PICKS!';
  if(beastMode()&&['door','fork','dig','merchant'].includes(show.kind)){$('mana-vote-title').textContent={door:'WHICH PATH?',fork:'A FORK IN THE ROUTE!',dig:'WHERE DO WE SEARCH?',merchant:'🏪 THE SHOPKEEPER HAS WARES!'}[show.kind];}
  else $('mana-vote-title').textContent=show.kind==='door'?'WHAT DO WE DO NEXT FLOOR?':show.kind==='weapon'?'PICK THE HERO\'S WEAPON':show.kind==='next'?'WHAT COMES UP NEXT?':show.kind==='dig'?'WHERE DO WE DIG?':show.kind==='fork'?'A FORK IN THE HALL!':show.kind==='trivia'?show.question:show.kind==='merchant'?'🧙 THE MERCHANT HAS WARES!':'PICK A DOOR';
  if(show.kind==='trivia'){$('mana-vote-list').replaceChildren();return;}
  el.classList.toggle('merchant',show.kind==='merchant');
  $('mana-vote-list').replaceChildren(...show.options.map((o,i)=>{const li=document.createElement('li');const n=document.createElement('b');n.textContent=String(i+1);li.append(n);if(o.image){const im=document.createElement('img');im.src=studioImg(o.image);im.alt='';li.append(im);}if(o.sub){const sp=document.createElement('span');sp.className='mana-vote-opt';sp.append(document.createTextNode(o.label));const sm=document.createElement('small');sm.textContent=o.sub;sp.append(sm);li.append(sp);}else li.append(document.createTextNode(o.label));return li;}));
  el.style.top=Math.max(0,settings.y-330)+'px';
}
// The map (floors this week, the next one dark), the doors chat is voting
// on, and the relic shelf.
let mapKey='';
function paintMap(d){
  const el=$('mana-map');el.classList.toggle('mana-hidden',!d||settings.showMap===false||beastMode()); // the dungeon's map stays out of Beasts
  if(!d||beastMode())return;
  // Center stage: the map moves under the sign, out of the crawl's way.
  const centered=document.body.classList.contains('mana-center');
  el.style.left=(centered?800:Number(settings.mapX)||0)+'px';el.style.top=(centered?settings.y+225:Number(settings.mapY)||0)+'px';
  const key=JSON.stringify([d.map,d.doors,d.relics]);if(key===mapKey)return;mapKey=key;
  const doors=$('mana-doors');doors.replaceChildren();
  if(d.doors){const b=document.createElement('b');b.textContent='CHAT: PICK A DOOR!';const row=document.createElement('div');
    d.doors.forEach((r,i)=>{const sp=document.createElement('span'),ic=document.createElement('i');ic.textContent=r.icon;sp.append(ic,document.createTextNode((i+1)+' · '+(r.does||r.name)));row.append(sp);});doors.append(b,row);}
  $('mana-map-list').replaceChildren(...d.map.map(m=>{const li=document.createElement('li');li.className=m.cleared?'cleared':m.current?'current':'dark';
    const n=document.createElement('b');n.textContent=m.floor;const em=document.createElement('em');
    if(m.dark){li.append(n,document.createTextNode('???'));return li;}
    em.textContent=m.shed;li.append(n,document.createTextNode((m.icon?m.icon+' ':'')+(m.room||(m.floor===1?'THE WAY IN':m.current&&d.doors?'DOOR VOTE…':'UNEXPLORED'))+(m.cleared?' ✓':'')),em);return li;}));
  $('mana-relics').replaceChildren(...d.relics.map(r=>{const i=document.createElement('i');i.textContent=r.icon;i.title=r.name;return i;}));
}
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function paintStage() {
  const now=stage.now;
  card.classList.toggle('has-art',!!now?.image);card.classList.toggle('has-price',!!now?.price);
  const insert=$('mana-card-insert');insert.innerHTML=now?'NO<br>PHOTO':'INSERT<br>COIN';insert.classList.toggle('still',!!now);
  const img=$('mana-card-img');if(now?.image){if(img.src!==now.image)img.src=now.image;}else img.removeAttribute('src');
  $('mana-card-title').textContent=now?.title||(settings.attract?'PLAYER SELECT':'');
  $('mana-card-detail').textContent=now?.detail||'';
  $('mana-card-price').innerHTML='';
  if(now?.price){const s=document.createElement('small');s.textContent='GUIDE';$('mana-card-price').append(s,document.createTextNode(usd(now.price)));}
  card.classList.toggle('mana-hidden',!settings.showCard||(!now&&!settings.attract));
  // THE CHASE COUNTDOWN: the priciest item lined up (at or over the host's minimum), counted down.
  { const el=$('mana-chase'),word=String(settings.chaseLabel||'CHASE').toUpperCase(),min=Number(settings.chaseMin)||0,nx=stage.next||[];let best=-1;nx.forEach((n,i)=>{if(Number(n.price)>=min&&(best<0||Number(n.price)>Number(nx[best].price)))best=i;});
    const upNow=now&&Number(now.price)>=min&&nx.every(n=>!(Number(n.price)>Number(now.price)))&&min>0;
    if(el){el.classList.toggle('mana-hidden',settings.chaseOn===false||(best<0&&!upNow));el.classList.toggle('now',!!upNow&&best<0);
      if(upNow&&best<0)el.innerHTML='<b>🔥 THE '+esc(word)+' IS UP NOW!</b><span>'+esc(now.title)+'</span>';
      else if(best>=0)el.innerHTML='<b>🔥 '+esc(word)+' IN '+(best+1)+'</b><span>'+esc(nx[best].title)+(nx[best].price?' · '+usd(nx[best].price):'')+'</span>';}}
  const list=$('mana-queue-list');list.replaceChildren(...(stage.next||[]).slice(0,3).map(n=>{const li=document.createElement('li');li.textContent=n.title+(n.price?' · '+usd(n.price):'');return li;}));
  queue.classList.toggle('mana-hidden',!settings.showQueue||settings.bigArt||!(stage.next||[]).length);
  // A new item up (NEXT ITEM, or auto-advance after an auction sells): ByteRider calls it.
  // Whatnot sends no "auction started" event; this is the closest real signal.
  const title=now?.title||'';
  if(lastNowTitle!==null&&title&&title!==lastNowTitle)mascot?.play('surprised',{text:'UP NEXT: '+(title.length>42?title.slice(0,40)+'…':title)});
  lastNowTitle=title;
}
// What ByteRider_97 does for each show event. Lines take turns (no chance involved).
const TAP_LINES={follow:'NEW FOLLOWER! WELCOME TO THE POCKET!',share:'THANKS FOR THE SHARE!',bookmark:'BOOKMARKED! SEE YOU NEXT SHOW!'};
const TAP_WORDS={follow:'FOLLOW',share:'SHARE',bookmark:'BOOKMARK'};
const SOLD_LINES=['SOLD!','KA-CHING!','ANOTHER ONE!','NICE PULL!','STRAIGHT TO THE PILE!','GG, COLLECTOR!'];
function react(e){
  if(!mascot)return;
  const amt=e.amount?' '+usd(e.amount):'';
  switch(e.kind){
    // A sale: a new hi-score floors him; a combo makes him dizzy; while the
    // boss stands, every other sale he taunts it; otherwise a happy line.
    case 'sold': {
      // Each sale fills the hype meter; his mood climbs with it.
      hype=hypeAfterSale(hype,{},Date.now());paintHype();
      const bossUp=settings.showBoss&&stats.boss&&!stats.boss.defeated, mood=HYPE_MOOD[hype.level];
      if(e.record)mascot.play('cool',{text:'NEW HI-SCORE. NATURALLY.'+amt});
      else if(hype.level>=HYPE_MAX)mascot.play('glitch',{text:'OVERDRIVE!!'+amt,ms:2200});
      else if(mood==='dizzy'||e.combo>=5)mascot.play('dizzy',{text:(e.combo>=3?e.combo+'× COMBO?! ':'')+'TOO FAST!'+amt});
      else if(mood==='excited'||e.combo>=3)mascot.play('excited',{text:(e.combo>=3?e.combo+'× COMBO!':'HYPE!')+amt});
      else if(bossUp&&soldLine%2)mascot.play('smug',{text:'TAKE THAT, '+String(stats.boss.name||settings.bossName).replace(/^THE /,'')+'!'+(e.amount?' -'+usd(e.amount):''),}),soldLine++;
      else mascot.play('happy',{text:SOLD_LINES[soldLine++%SOLD_LINES.length]+amt});
      break;
    }
    case 'jackpot': hype=hypeAfterSale(hype,{big:true},Date.now());paintHype();mascot.play('jackpot',{text:'BIG HIT!'+amt});break;
    case 'boss': hype=hypeAfterSale(hype,{big:true},Date.now());paintHype();mascot.play('shocked',{text:'WAIT-- WE BEAT IT?!',ms:1400});mascot.play('celebrating',{text:e.relic?'IT DROPPED THE '+e.relic+'!':e.nextFloor?'FLOOR '+e.nextFloor+' UNLOCKED!':'BOSS DOWN! GG!'});
      if(e.doors?.length===2){const [a,b]=e.doors.map(roomById);if(a&&b)setTimeout(()=>mascot.play('alert',{text:'TWO DOORS! CHAT, TYPE 1 FOR '+a.name+' OR 2 FOR '+b.name+'!',ms:5000}),6000);}break;
    case 'room': {const r=roomById(e.room);mascot.play('excited',{text:r?'INTO THE '+r.name+'!':'ONWARD!'});break;}
    case 'floor': mascot.play('alert',{text:'FLASK FULL! '+(e.bossName||'THE BOSS')+' INCOMING!',ms:1800});mascot.play('angry',{text:'GET HIM, CHAT!'});break;
    case 'unlock': mascot.play('celebrating',{text:'UNLOCKED: '+(e.unlockText||'')});break;
    case 'chest': mascot.play('jackpot',{text:'CHEST OPENED! '+(e.item?.title?'LOW START: '+e.item.title:/GIVEAWAY/.test(e.chestText||'')?'FREE GIVEAWAY! ENTER IN THE WHATNOT APP!':e.chestText||'')});break;
    case 'found': mascot.play('excited',{text:'FOUND IT! '+(e.item?.title||'')});break;
    case 'trivia': mascot.play('celebrating',{text:'CORRECT! IT WAS '+(e.answer||'')+'!'});break;
    case 'tap': mascot.play(e.tapKind==='follow'?'love':'happy',{text:TAP_LINES[e.tapKind]||'MANA!'});break;
    case 'countdown': mascot.play('countdown',{ms:Math.max(1000,e.endsAt-1200-e.startsAt)});mascot.play('surprised',{text:'GO GO GO!'});break;
    case 'ready': mascot.play('disappearing',{boot:true});mascot.play('loading',{ms:1500});mascot.play('talking',{text:"PLAYER 1 READY! LET'S GO!"});break;
    case 'gameover': mascot.play('sad',{text:"SHOW'S OVER?! ...SAME TIME NEXT SHOW?"});setTimeout(()=>mascot.play('sleeping'),5000);break;
    case 'giveaway': mascot.play('alert',{text:'FREE GIVEAWAY! ENTER IN THE WHATNOT APP!'});break;
    case 'winner': mascot.play('love',{text:e.buyer?'WINNER: @'+e.buyer+'!':'WE HAVE A WINNER!'});break;
    case 'coin': mascot.play('talking',{text:'INSERT COIN!'});break;
  }
}

// Chiptune: square-wave notes.
function tone(freq,duration=.12,when=0,type='square',vol=1) {
  if(settings.muted || preview) return;
  try {
    audio ||= new AudioContext();
    if(audio.state==='suspended') {void audio.resume().catch(()=>{});return;}
    const t=audio.currentTime+when,o=audio.createOscillator(),g=audio.createGain(); o.type=type;o.frequency.setValueAtTime(freq,t);
    g.gain.setValueAtTime(settings.volume/100*.12*vol,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+duration);
  } catch {}
}
const tune=(notes,step=.11)=>notes.forEach((f,i)=>f&&tone(f,step*1.4,i*step));
// ByteRider's sounds: quieter than the show's, a beat after them, and only
// with "ByteRider sounds" on (the overlay's volume and mute still rule).
function noise(dur=.15,when=0,vol=.5){
  if(settings.muted||preview)return;
  try{audio||=new AudioContext();if(audio.state==='suspended')return;
    const n=Math.floor(audio.sampleRate*dur),buf=audio.createBuffer(1,n,audio.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=((i*7919)%1000/500-1)*(1-i/n);
    const src=audio.createBufferSource(),g=audio.createGain();src.buffer=buf;g.gain.value=settings.volume/100*.08*vol;
    src.connect(g).connect(audio.destination);src.start(audio.currentTime+when);}catch{}
}
const bt=(notes,step=.07,type='square',vol=.45,at=.3)=>notes.forEach((f,i)=>f&&tone(f,step*1.3,at+i*step,type,vol));
const BR_SOUNDS={
  happy:()=>bt([660,880]), excited:()=>bt([660,880,1047,1319],.05), laughing:()=>bt([880,660,880,660],.09),
  smug:()=>bt([392,523],.12,'triangle'), wink:()=>bt([1319],.08), cool:()=>{bt([98],.3,'sawtooth',.5);bt([392,494,587],.06,'square',.35,.45);},
  surprised:()=>bt([440,660,990],.04), shocked:()=>bt([330,660,1320],.05,'sawtooth'), sad:()=>bt([523,440,349],.16,'triangle'),
  angry:()=>bt([110,104],.18,'sawtooth',.6), love:()=>bt([784,1047],.16,'triangle'), alert:()=>bt([880,0,880],.1),
  thinking:()=>bt([523,0,587,0,659],.08,'triangle',.35), dizzy:()=>bt([600,500,700,450,750],.06,'triangle'),
  jackpot:()=>bt([988,1319,988,1319],.06), celebrating:()=>bt([523,659,784,1047],.08),
  glitch:()=>{noise(.18,.3);bt([1500,200],.03,'sawtooth',.3,.32);}, error:()=>{noise(.2,.3);bt([220,110],.12,'square');},
  disappearing:()=>noise(.35,.2,.7), remind:()=>{noise(.12,.3);bt([1319,1568,1319],.1,'triangle',.4,.45);},
  loading:()=>bt([880,0,880,0,880],.12,'square',.25), processing:()=>bt([660,660,660,880],.11,'square',.25),
  sleeping:()=>bt([196,175],.4,'triangle',.3),
};
function mascotSound({state,text,newState,newText}){
  if(settings.mascotSounds===false)return;
  // A line: a bloop per syllable-ish, pitched from his words.
  if(newText){const t=String(text).replace(/[^A-Za-z0-9]/g,'').slice(0,8);bt([...t].map(c=>260+(c.charCodeAt(0)*37)%420),.06,'square',.3,.25);}
  if(newState&&BR_SOUNDS[state])BR_SOUNDS[state]();
}
const SOUNDS={
  sold:()=>{tone(110,.18,0,'sawtooth',.8);tune([523,659,784,1047],.08);},
  jackpot:()=>tune([523,659,784,1047,0,784,1047,1319,1568],.1),
  boss:()=>{tone(80,.5,0,'sawtooth',1);tune([392,0,392,523,659,784,0,1047,1047,1319],.12);},
  coin:()=>tune([988,1319],.09),
  ready:()=>tune([523,523,784,1047],.13),
  gameover:()=>tune([784,659,523,392,330,262],.16),
  giveaway:()=>tune([659,784,988,1319,988,1319],.1),
  winner:()=>tune([784,988,1175,1568,0,1568],.11),
  floor:()=>{tone(70,.6,0,'sawtooth',1);tune([262,0,247,0,233,0,220,330,440],.12);},
  unlock:()=>tune([659,880,1175,1319],.09),
  room:()=>{noise(.3,0,.6);tune([196,262,330,392,523],.1);},
  tap:()=>tune([1047,1568],.06),
};
document.addEventListener('click',()=>{audio ||= new AudioContext();void audio.resume();});

// Coins scattered (a fixed spread -- the same every time).
function rain(n=24){if(coinLayer){coinLayer.rain(n>=36?40:26,n>=36?4200:3200);return;}coins.replaceChildren();for(let i=0;i<n;i++){const c=document.createElement('i');c.textContent='●';c.style.left=((i*37)%97)+'%';c.style.animationDelay=-((i*53)%23)/10+'s';c.style.animationDuration=(1.8+((i*29)%9)/10)+'s';coins.append(c);}}
function receiveEffect(e,initial=false) {
  if(!e || e.kind==='clear' || e.endsAt <= Date.now()+offset) {effect=null;coins.replaceChildren();if(e?.kind==='clear')coinLayer?.clear();return;}
  // Reconnect restores a running countdown without replaying a sale sound/celebration.
  if(initial && e.kind!=='countdown') return;
  if(played.has(e.id)) return;
  played.add(e.id);if(played.size>200) played.delete(played.values().next().value);
  // AUTO CAMEOS (2026-12-07): a regular bought -- their cameo pops up after the sale's own moment.
  if(e.cameo&&!initial&&e.kind!=='winner')setTimeout(()=>{const t=Date.now()+offset;receiveEffect({id:e.id+':cameo',kind:e.cameo,startsAt:t,endsAt:t+7500});},3200);
  // THE REGULARS (2026-11-24): a quick cameo, just them -- no burst, no banner.
  if(e.kind==='seen'||e.kind==='amos'){regulars?.play(e.kind,e.startsAt,e.endsAt);return;}
  // MR FISTER: he rises in, pumping the gauntlet (the line under him is the usual burst).
  // ICE BERG (2026-11-24): the same pop-up stage as Mr Fister -- he rises in, flexing the watch, the ice glinting.
  if(e.kind==='iceberg'&&fisterView){const c=$('mana-fister');fisterView.mode('goo',false);fisterView.set('iceberg');c.classList.add('ice');fisterView.enter();fisterView.start();c.classList.remove('on');void c.offsetWidth;c.classList.add('on');clearTimeout(receiveEffect.fx);receiveEffect.fx=setTimeout(()=>{c.classList.remove('on','ice');fisterView.stop();fisterView.set('fister');},7600);}
  // THE CAMEOS (2026-11-30): Hulk Smashley, PrettyHippie, Jedi Squirrel and the two new Mr Fisters -- the same
  // pop-up stage, each with its own glow (data-cameo).
  if(CAMEOS_3D.includes(e.kind)&&fisterView){const c=$('mana-fister');c.classList.remove('ice');c.dataset.cameo=e.kind;fisterView.mode('goo',false);fisterView.set(e.kind);fisterView.mode('play',true);if(e.kind.startsWith('fister'))setGauntlet();fisterView.enter();fisterView.start();c.classList.remove('on');void c.offsetWidth;c.classList.add('on');clearTimeout(receiveEffect.fx);receiveEffect.fx=setTimeout(()=>{c.classList.remove('on');delete c.dataset.cameo;fisterView.stop();fisterView.set('fister');},7600);}
  if((e.kind==='fister'||e.kind==='fistergoo')&&fisterView){const c=$('mana-fister');c.classList.remove('ice');delete c.dataset.cameo;fisterView.set('fister');setGauntlet();fisterView.mode('goo',e.kind==='fistergoo');fisterView.enter();fisterView.start();c.classList.remove('on');void c.offsetWidth;c.classList.add('on');clearTimeout(receiveEffect.fx);receiveEffect.fx=setTimeout(()=>{c.classList.remove('on');fisterView.mode('goo',false);fisterView.stop();},e.kind==='fistergoo'?9600:7600);}
  // A ByteRider reaction or line from the dashboard: just him, no burst.
  if(e.kind==='mascot'){mascot?.play(e.mascotState,{text:e.say||'',boot:e.mascotState==='disappearing'});return;}
  // BEASTS: chat picked an attack -- your beast uses it now.
  if(e.kind==='move'){if(beastsOn&&battle){battle.attack(e.move);if(!initial)tone(660,.06);}return;}
  if(e.kind==='beast'&&battle&&!initial){if(e.beastEvent==='evolve')battle.evolve?.(e.fromName,e.beastName);else if(e.beastEvent==='learn')battle.levelUp?.(e.beastName,e.level);}
  // A sale in a battle fires chat's attack.
  if(beastsOn&&battle&&['sold','jackpot','boss'].includes(e.kind)){const mv=beastMoves();battle.attack(mv[Number(stats.beastMove)||0]||mv[0]);}
  // A follow / share / bookmark: a float on the flask and a line, no burst.
  if(e.kind==='tap'){react(e);const m=document.createElement('b');m.textContent='+'+(e.mana||0)+' '+(TAP_WORDS[e.tapKind]||'MANA');$('mana-sign-hits').append(m);setTimeout(()=>m.remove(),1500);if(!initial)SOUNDS.tap();return;}
  // Beasts: a beast beaten / the rival / a badge -- the battle shows it too.
  react(e);revealItem(e);
  // A BIG SALE: in the crawl the long boxes burst and the comics fly out at you (both layers, 2026-12-07).
  if(e.kind==='jackpot'&&!initial){fp?.bigSale?.();front?.bigSale?.();}
  // A SALE (next week's sheds only): the courier brings it into THE GARAGE, elsewhere the book drops on the pile (the front layer and the crawl window, in step with the green screen).
  if((e.kind==='sold'||e.kind==='jackpot')&&!initial&&settings.deliveries!==false&&stats?.dungeon?.shed==='THE GARAGE'){const o={courier:true};/* the pile: the garage only (2026-12-07) */fp?.sale?.(-1,o);front?.sale?.(-1,o);}
  // HOLIDAY HAVOC (2026-12-16): each holiday shed reacts to a sale its own way, with the buyer's name.
  if((e.kind==='sold'||e.kind==='jackpot')&&!initial&&settings.deliveries!==false&&stats?.dungeon?.holiday){const b=e.buyer||'';fp?.holiday?.(b);front?.holiday?.(b);}
  effect=e;lastBeep=-1;coins.replaceChildren();
  if(['jackpot','boss','unlock','chest','found','trivia','beast'].includes(e.kind)) rain(e.kind==='boss'||(e.kind==='beast'&&e.beastEvent==='evolve')?40:24);
  if(!initial && e.kind!=='countdown') (SOUNDS[e.kind]||SOUNDS.coin)();
}
function words(e) {
  const thanks=e.buyer?'THANKS @'+e.buyer:'';
  const extras=[e.record?'NEW HI-SCORE!':'',settings.showCombo&&e.combo>=2?e.combo+'× COMBO!':'',thanks].filter(Boolean).join(' • ');
  switch(e.kind){
    case 'sold': return [e.word||'POW!',e.amount?usd(e.amount):'SOLD!',e.amount?['SOLD!',extras].filter(Boolean).join(' • '):extras];
    case 'jackpot': return ['BIG HIT!',e.amount?usd(e.amount):'',['SOLD!',extras].filter(Boolean).join(' • ')];
    case 'boss': if(e.dungeon)return [(e.bossName||'BOSS')+' DEFEATED!','FLOOR '+(e.nextFloor||'')+' UNLOCKED!',[e.reward?'REWARD: '+e.reward:'',e.relic?'RELIC: '+(e.relicIcon||'')+' '+e.relic:''].filter(Boolean).join(' • ')];
    case 'room': {const r=roomById(e.room);return [(r?r.icon+' ':'')+(r?r.name:'A NEW ROOM'),'FLOOR '+(e.floor||''),e.auto?'NO VOTE IN -- DOOR 1 IT IS!':(r?r.blurb.toUpperCase():'')];}
      return [(e.bossName||settings.bossName)+' DEFEATED!','K.O.!',e.reward||settings.bossReward];
    case 'floor': return ['FLOOR '+(e.floor||'')+' CLEARED!','BOSS APPEARS!','VS '+(e.bossName||'THE BOSS')];
    case 'unlock': return ['UNLOCKED!',e.unlockAt?usd(e.unlockAt):'',e.unlockText||''];
    case 'chest': if(!e.item&&/GIVEAWAY/.test(e.chestText||''))return ['FREE GIVEAWAY!',e.chestGoal?(/^CHAT HIT|^CHEST/.test(e.chestGoal)?e.chestGoal:'CHAT HIT '+e.chestGoal)+'!':'','FREE TO ENTER IN THE WHATNOT APP'];
    return ['CHEST OPENED!',e.chestGoal?(/^CHAT HIT|^CHEST/.test(e.chestGoal)?e.chestGoal:'CHAT HIT '+e.chestGoal)+'!':'',e.item?.title?(e.chestText||'LOW START')+': '+e.item.title:e.chestText||''];
    case 'found': return ['FOUND IT!',e.spot?'IN '+e.spot:'',e.item?.title||''];
    case 'trivia': return ['CORRECT!',e.answer||'',(e.who?'@'+e.who+' GOT IT · ':'')+(e.mana?'+'+usd(e.mana)+' MANA FOR EVERYONE':'NICE ONE, CHAT')];
    case 'giveaway': return ['FREE GIVEAWAY!','','FREE TO ENTER IN THE WHATNOT APP'];
    case 'winner': return ['WINNER!',e.buyer?'@'+e.buyer:'','GIVEAWAY WINNER — PICKED BY WHATNOT'];
    case 'gameover': return ['GAME OVER','','THANKS FOR PLAYING!'];
    // Show start: a boss-fight intro card.
    // Beasts' own moments.
    case 'spotlight': return ['','',''];
    case 'fister': return ['MR FISTER!',"IT'S FISTIN' TIME!",'THE GAUNTLET OF GRAILS'];
    case 'iceberg': return ['ICE BERG!','TOO ICED OUT TO MELT','#12 · BLINGED OUT'];
    case 'smashley': return ['HULK SMASHLEY!','SMASHLEY SMASH!','GREEN, MEAN & BUYING COMICS'];
    case 'prettyhippie': return ['PRETTYHIPPIE!','PEACE, LOVE & MR FISTER',"FISTER'S BETTER HALF ✌"];
    case 'squirrel': return ['JEDI SQUIRREL!','MAY THE ACORNS GUIDE YOU','GUARDIAN OF THE LONG BOX'];
    case 'fisterclaws': return ['CLAWED FISTER!','CLAWS OUT!','THE GAUNTLET GROWS CLAWS'];
    case 'fisterink': return ['INK & BLOSSOM FISTER!','PAINTED IN SOFT INK','A WATERCOLOR VARIANT'];
    case 'fistergoo': return ['SYMBIOTE FISTER!','THE GOO HAS TAKEN HOLD','GOO MODE: ACTIVATED'];
    case 'beast': if(e.beastEvent==='evolve')return ['WHAT?! '+(e.fromName||'YOUR BEAST')+' IS EVOLVING!','IT BECAME '+(e.beastName||'')+'!',e.reward?'FOR EVERYONE WATCHING: '+e.reward:'LV '+(e.level||'')+' -- THANKS FOR HANGING OUT!'];
      if(e.beastEvent==='learn')return [(e.beastName||'YOUR BEAST')+' HIT LV '+(e.level||'')+'!','IT CAN LEARN A NEW ATTACK','CHAT: NAME IT!'];
      return e.beastEvent==='badge'?[(e.gym?'GYM BADGE! ROUTE ':'ROUTE ')+(e.route||'')+(e.gym?'':' BADGE!'),'BEAT '+(e.trainer||'THE RIVAL'),'ROUTE '+((e.route||0)+1)+' OPENS · '+(e.badges||1)+' BADGE'+((e.badges||1)>1?'S':'')]:e.beastEvent==='rival'?[(e.trainer||'THE RIVAL')+' WANTS TO BATTLE!','SENDS OUT '+(e.beastName||''),'EVERY SALE IS AN ATTACK!']:['WILD '+(e.beastName||'BEAST')+' BEATEN!','ROUTE '+(e.route||''),'ON TO THE NEXT PATCH OF GRASS!'];
    case 'ready': {if(settings.gameMode==='vending')return ['WE\'RE LIVE!','THE MANA POCKET','STEP UP TO THE MACHINE!'];if(beastMode()&&stats.beasts){const bs=stats.beasts;return ['ROUTE '+bs.route,'LONG BOX BEASTS',bs.stage==='rival'?'RIVAL: '+bs.rival.name:'WALK THE ROUTE!'];}const d=dg();if(d)return ['FLOOR '+d.floor,d.shed,d.phase==='boss'?'BOSS FIGHT: '+d.boss.name:'FILL THE MANA FLASK!'];}
      if(!settings.showBoss)return ['PLAYER 1 READY','',''];
      return ['BOSS FIGHT!','VS',(settings.bossName||'')+' — "'+bossById(settings.bossCharacter).taunt+'"'];
    default: return [EFFECT_LABELS[e.kind]||'','',''];
  }
}
// FIT IN THE STAR (2026-12-06: "the star cutaway with the names of cameos are cutting off the words"): a long name
// (PRETTYHIPPIE!, INK & BLOSSOM FISTER!) shrinks until it fits inside the burst, on one line where it can.
function fitBurst(){for(const [id,max,min] of [['mana-effect-word',600,34],['mana-effect-main',640,26]]){const el=$(id);if(!el)continue;el.style.fontSize='';el.style.whiteSpace='nowrap';
  let px=parseFloat(getComputedStyle(el).fontSize)||80;const fit=()=>{el.style.fontSize=px+'px';};
  for(let n=0;n<30&&el.scrollWidth>max&&px>min;n++){px=Math.max(min,Math.floor(px*0.92));fit();}
  if(el.scrollWidth>max)el.style.whiteSpace='';}}
// THE BOSS'S LINE AT THE TOP, IN FRONT (KEEP THE MIDDLE CLEAR, 2026-12-06): the green screen's speech bubble sat behind
// the host; this one is over the hosts at the top of the screen -- the item it grabbed, then its own line, in turn.
const topTaunt=Object.assign(document.createElement('div'),{id:'mana-top-taunt'});document.body.append(topTaunt);
setInterval(()=>{const d=stats?.dungeon,on=settings.hostClear===true&&settings.gameMode!=='beasts'&&settings.gameMode!=='vending'&&d?.phase==='boss'&&!d.boss?.defeated;
  const now=Date.now()+offset,show=on&&(now/1000)%14<7;topTaunt.classList.toggle('on',show);if(!on)return;
  topTaunt.style.top=(settings.showHud!==false?Math.max(0,(Number(settings.hudY)||40)+210):24)+'px';
  const grab=bossGrab(stage),mine=grab&&Math.floor(now/14000)%2===0,line=mine?String(grab.title||'THIS GRAIL').toUpperCase().slice(0,48)+' IS MINE!':bossById(d.boss.character).taunt;
  topTaunt.replaceChildren(Object.assign(document.createElement('b'),{textContent:d.boss.name}),Object.assign(document.createElement('span'),{textContent:'"'+line+'"'}));},500);
let lastKind='';
function draw() {
  const now=Date.now()+offset;
  if(effect && effect.endsAt>now && effect.kind!=='seen' && effect.kind!=='amos') {
    if(lastKind!==effect.id){effectEl.className='active k-'+effect.kind+(effect.item?.title&&['chest','found'].includes(effect.kind)?' with-item':'');lastKind=effect.id;
      if(effect.kind==='boss'||effect.kind==='floor'||(effect.kind==='ready'&&settings.showBoss&&!dg()&&settings.gameMode!=='vending')){
        const who=effect.bossCharacter||settings.bossCharacter;
        if(effectBoss){effectBoss.set(who);effectBoss.defeat(false);if(effect.kind==='floor')effectBoss.enter();effectBoss.start();
          // Beaten: a beat of HP-zero, then it blows apart (PS1) or keels over.
          if(effect.kind==='boss'){const id=effect.id;setTimeout(()=>{if(effect?.id===id)effectBoss.defeat(true);},700);}}
        else{try{$('mana-effect-art').src=$('mana-boss-sprite').toDataURL();}catch{}}
      } else effectBoss?.stop();
      if(effect.kind!=='countdown'){const [w,m,s]=words(effect);$('mana-effect-word').textContent=w;$('mana-effect-main').textContent=m;$('mana-effect-sub').textContent=s;fitBurst();}}
    if(effect.kind==='countdown') {
      const n=Math.max(0,Math.ceil((effect.endsAt-1200-now)/1000));$('mana-effect-word').textContent=n||'GO!';$('mana-effect-main').textContent=n?'LAST CALL!':'';$('mana-effect-sub').textContent='';
      if(n!==lastBeep){lastBeep=n;tone(n?440:880,n?.1:.3);}
    }
  } else if(effect||lastKind){effectEl.className='';effect=null;lastKind='';coins.replaceChildren();effectBoss?.stop();}
  const combo=$('mana-combo'),on=settings.showCombo&&stats.combo>=2&&now-stats.lastSaleAt<COMBO_WINDOW_MS;
  if(on&&combo.textContent!==stats.combo+'× COMBO!')combo.textContent=stats.combo+'× COMBO!';
  combo.classList.toggle('on',on);
  requestAnimationFrame(draw);
}
// SHARE A SCREEN (store, 2026-11-14: "show my FOC screen while we do orders, so people can watch along"): the remote
// shares a window or tab; it arrives here straight from that computer (WebRTC, peer to peer) and shows in a framed box
// -- in the corner, on the right half, or full screen -- with what it is written on top. Only the handshake goes
// through the studio.
const SCR_ICE=[{urls:'stun:stun.cloudflare.com:3478'}];
let scrPc=null,scrBox=null;
function screenBox(){
  if(scrBox)return scrBox;
  const st=document.createElement('style');st.textContent=`#mana-screen{position:fixed;z-index:60;background:#0d0f14;border:6px solid #141018;border-radius:18px;box-shadow:0 0 0 4px #ffd84a,0 18px 50px #000a;overflow:hidden;display:flex;flex-direction:column;transition:all .5s cubic-bezier(.2,.9,.3,1.2)}#mana-screen[hidden]{display:none}#mana-screen.corner{right:2.5%;top:16%;width:44%;aspect-ratio:16/10.6}#mana-screen.half{right:1.2%;top:3%;width:48%;bottom:3%}#mana-screen.full{inset:2%}#mana-screen b{display:flex;align-items:center;gap:.6em;padding:.45em .8em;background:#ffd84a;color:#141018;font:900 clamp(14px,1.6vw,30px)/1 system-ui,sans-serif;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#mana-screen b i{font-style:normal;background:#e8213a;color:#fff;border-radius:6px;padding:.15em .45em;font-size:.75em;animation:mana-scr-live 1.4s infinite}#mana-screen video{flex:1;min-height:0;width:100%;object-fit:contain;background:#000}@keyframes mana-scr-live{50%{opacity:.45}}`;
  document.head.appendChild(st);scrBox=document.createElement('div');scrBox.id='mana-screen';scrBox.hidden=true;scrBox.innerHTML='<b><i>● LIVE</i><span></span></b><video autoplay muted playsinline></video>';document.body.appendChild(scrBox);return scrBox;
}
function screenLook(layout,title){const b=screenBox();b.className=['corner','half','full'].includes(layout)?layout:'corner';b.querySelector('span').textContent='📺 '+(title||'FOLLOW ALONG');}
function closeScreen(){if(scrPc){try{scrPc.close();}catch{}scrPc=null;}if(scrBox){scrBox.hidden=true;const v=scrBox.querySelector('video');v.srcObject=null;}}
function screenOffer(sc){
  closeScreen();if(!sc||typeof sc.offer!=='string'||typeof RTCPeerConnection!=='function')return;
  const pc=new RTCPeerConnection({iceServers:SCR_ICE});scrPc=pc;
  pc.ontrack=ev=>{if(scrPc!==pc)return;const b=screenBox();b.querySelector('video').srcObject=ev.streams[0]||new MediaStream([ev.track]);screenLook(sc.layout,sc.title);b.hidden=false;};
  pc.onconnectionstatechange=()=>{if(scrPc===pc&&['failed','closed','disconnected'].includes(pc.connectionState))setTimeout(()=>{if(scrPc===pc&&pc.connectionState!=='connected')closeScreen();},pc.connectionState==='disconnected'?5000:0);};
  (async()=>{await pc.setRemoteDescription({type:'offer',sdp:sc.offer});await pc.setLocalDescription(await pc.createAnswer());
    await new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(res,2500);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);res();}});});
    if(scrPc===pc&&socket?.readyState===1)socket.send(JSON.stringify({type:'screen-answer',id:sc.id,sdp:pc.localDescription.sdp}));})().catch(()=>{});
}
function connect() {
  if(!endpoint || !store || !token) return;
  let url;try {url=new URL(endpoint);if(url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1'].includes(url.hostname)))return;}catch{return;}
  url.protocol=url.protocol==='https:'?'wss:':'ws:';url.pathname='/live-studio/socket';url.search='?store_id='+encodeURIComponent(store);url.hash='';
  socket=new WebSocket(url);
  socket.onopen=()=>socket.send(JSON.stringify({token}));
  socket.onmessage=ev=>{try {const m=JSON.parse(ev.data);offset=m.serverNow-Date.now();retry=0;
    if(m.type==='camera'){fp?.setCamera?.(m.cam);front?.setCamera?.(m.cam);return;}
    if(m.type==='screen'){screenOffer(m.screen);return;}
    if(m.type==='screen-look'){if(scrBox&&!scrBox.hidden)screenLook(m.layout,m.title);return;}
    if(m.settings)apply(m.settings);
    if(m.stage){stage=m.stage;paintStage();loadFgPics();}
    if(Array.isArray(m.pics)){shedPics=m.pics;loadPictures();loadFgPics();}
    if(typeof m.fisterFace==='string'&&m.fisterFace!==fisterFaceShown){fisterFaceShown=m.fisterFace;gl3d?.setFisterFace?.(m.fisterFace);}
    if(m.machine||m.settings)paintMachine(m.machine||machine);
    if('flip' in m)paintFlip(m.flip);
    if(m.stats)paintStats(m.stats,m.type==='effect'||m.type==='stats');
    if(m.type==='effect'||m.type==='snapshot')receiveEffect(m.effect,m.type==='snapshot');}catch{}};
  socket.onclose=ev=>{if(ev.code===1008)return;setTimeout(connect,Math.min(30000,1000*2**Math.min(retry++,5)));};
}
// ByteRider says the marquee: its lines one at a time, every N seconds, in
// turn, when he isn't in the middle of a reaction (and not while he naps
// after the show).
// The hype meter: drains a notch every 20 quiet seconds.
function paintHype(){
  const el=$('mana-hype');if(!el)return;
  // With the dungeon on, the flask sign is the hype bar.
  el.classList.toggle('mana-hidden',settings.showHype===false||settings.mascotOn===false||!!settings.dungeonOn);
  const lv=hypeNow(hype).level;el.querySelectorAll('i').forEach((seg,i)=>seg.classList.toggle('on',i<lv));
  el.classList.toggle('max',lv>=HYPE_MAX);
}
setInterval(()=>{const before=hype.level;hype=hypeNow(hype);if(hype.level!==before)paintHype();},1000);
let marqueeLine=0,lastMarquee=Date.now();
setInterval(()=>{
  if(!mascot||!settings.mascotSaysMarquee||settings.mascotOn===false)return;
  if(Date.now()-lastMarquee<(Number(settings.mascotSayEvery)||45)*1000)return;
  if(mascot.machine.current.state!=='idle')return;
  const lines=marqueeLines(settings.message);if(!lines.length)return;
  lastMarquee=Date.now();mascot.say(lines[marqueeLine++%lines.length]);
},1000);
apply(settings);draw();connect();
// Local editor preview only; same-origin parent can show settings without network access.
if(preview) window.addEventListener('message',ev=>{if(ev.source!==parent || ev.origin!==location.origin)return;
  if(ev.data?.type==='mana-camera'){fp?.setCamera?.(ev.data.cam);front?.setCamera?.(ev.data.cam);return;}
  // The remote's TEST A BOSS ATTACK (preview only).
  if(ev.data?.type==='mana-attack'){const d=stats.dungeon,b=d?.boss?{name:d.boss.name,character:d.boss.character}:stats.boss;if(b)bossMove(b,2);return;}
  if(ev.data?.type==='mana-preview'){apply(ev.data.settings);if(Array.isArray(ev.data.pics)){shedPics=ev.data.pics;loadPictures();loadFgPics();}if(ev.data.stage){stage=ev.data.stage;paintStage();}if(ev.data.machine||ev.data.settings)paintMachine(ev.data.machine||machine);if('flip' in ev.data)paintFlip(ev.data.flip);if(ev.data.stats)paintStats(ev.data.stats,!!ev.data.effect);if(ev.data.effect)receiveEffect(ev.data.effect);}});
// SHED SOUNDS (2026-12-07): quiet sound under next week's sheds -- rain, wind, the 8-bit tune, the garage's street -- on
// the same clock as the 3D garage's street. The overlay's volume and mute rule, and SHED SOUNDS turns it off.
let shedSnd=null;import('./shed-sounds.mjs?v=1').then(m=>{shedSnd=m.createShedSounds(()=>(audio||=new AudioContext()));}).catch(()=>{});
setInterval(()=>{if(!shedSnd)return;const d=stats?.dungeon,fbOnly=document.body.classList.contains('fb-only'),on=!preview&&!settings.muted&&settings.shedSounds!==false&&settings.gameMode==='dungeon'&&!!d?.wide&&!fbOnly;shedSnd.tick(on?d.shed:'',on?Math.min(1,(Number(settings.volume)||0)/100)*.35:0,(Date.now()%3.6e6)/1000);},250);
