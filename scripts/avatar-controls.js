// 3D AVATARS controls (dashboard -> Whatnot tab, under Live Studio): the avatar links (the stage for OBS and one
// tracking page per host), the stage settings, canned moves, the gesture arm switch and the character select screen.
// Talks to the Live Studio room (/live-studio/avatar*), which passes everything on to the stage and the seats.
(function(){
  'use strict';
  const host=document.getElementById('mana-avatars');if(!host)return;
  const MOVES=[['wave','WAVE'],['celebrate','CELEBRATE'],['point','POINT'],['bow','BOW'],['slam','SLAM'],['shrug','SHRUG'],['thumbsUp','👍']];
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const btn='class="hbtn" type="button"';
  host.innerHTML=`<details class="panel" id="av-panel" style="margin-top:14px">
  <summary style="cursor:pointer;font-family:'Orbitron',monospace;color:var(--g);font-size:12px">🧍 3D AVATARS: STAGE, MOVES, CHARACTER SELECT</summary>
  <div id="av-status" style="font-family:var(--font-mono);font-size:10px;color:var(--dim);margin:8px 0">Open to connect.</div>
  <div class="av-box"><b>LINKS</b>
    <div style="display:flex;gap:6px;margin:6px 0"><button ${btn} id="av-link" style="flex:1">CREATE / REPLACE AVATAR LINKS</button><button ${btn} id="av-revoke">REVOKE</button></div>
    <label>Avatar stage: OBS Browser Source<input id="av-stage-url" readonly placeholder="tap CREATE"></label>
    <label>Tracking page, host 1 (open on their PC, with their webcam)<input id="av-seat0-url" readonly></label>
    <label>Tracking page, host 2<input id="av-seat1-url" readonly></label>
    <small>The links last a year. Paste them once. They can move the avatars on the show, so keep them private. CREATE again only if one gets out (the old ones stop working).</small></div>
  <div class="av-box"><b>STAGE</b>
    <div class="av-row"><label class="av-check"><input type="checkbox" id="av-on"> Show the avatars</label><label class="av-check"><input type="checkbox" id="av-tags"> Name plates</label><label class="av-check"><input type="checkbox" id="av-sfx"> Select-screen sounds</label></div>
    <div class="av-row"><label>Layout<select id="av-layout"><option value="duo">Both, side by side</option><option value="solo-a">Host 1 only</option><option value="solo-b">Host 2 only</option></select></label>
      <label>Turn toward each other (°)<input id="av-face" type="number" min="0" max="70"></label><label>Size (%)<input id="av-size" type="number" min="40" max="200"></label><label>Raise / lower<input id="av-lift" type="number" min="-100" max="100"></label></div>
    ${[0,1].map(i=>`<div class="av-row"><b style="align-self:end;color:${i?'#ff4fd8':'#18ffb4'}">HOST ${i+1}</b><label>Seat name (in their link)<input id="av-seat${i}" maxlength="30"></label><label>Name plate<input id="av-name${i}" maxlength="16"></label><label>Character<select id="av-char${i}"></select></label></div>`).join('')}
    <button ${btn} id="av-save" style="width:100%;color:var(--g)">SAVE STAGE</button></div>
  <div class="av-box"><b>MOVES</b>
    ${[0,1].map(i=>`<div class="av-row av-moves" data-slot="${i}"><b id="av-mname${i}" style="min-width:70px;color:${i?'#ff4fd8':'#18ffb4'}">HOST ${i+1}</b>${MOVES.map(([m,l])=>`<button ${btn} data-move="${m}">${l}</button>`).join('')}</div>`).join('')}
    <button ${btn} id="av-gestures" style="width:100%;margin-top:6px">GESTURES: OFF</button>
    <small>With gestures on, holding both hands up (or a thumbs-up) on camera for half a second plays CELEBRATE (or 👍). It needs to be held, then waits 4 seconds before it can fire again. Off, gestures do nothing.</small></div>
  <div class="av-box"><b>CHARACTER SELECT</b>
    <div class="av-row"><button ${btn} id="av-sel-open" style="color:var(--gold)">OPEN SELECT SCREEN</button><button ${btn} id="av-sel-close">CLOSE</button></div>
    ${[0,1].map(p=>`<div class="av-row"><b style="align-self:center;color:${p?'#ff4fd8':'#18ffb4'}">P${p+1}</b><button ${btn} data-sel="${p}" data-dir="-1">◀</button><button ${btn} data-sel="${p}" data-dir="1">▶</button><button ${btn} data-lock="${p}">LOCK IN</button></div>`).join('')}
    <small>Both locked: a VS splash, then each host wears their pick and does that character's intro move.</small></div>
  <div class="av-box"><b>PREVIEW</b> <small>(moves and the select screen; motion only shows on the real stage)</small><iframe id="av-preview" title="Avatar stage preview" src="about:blank" style="width:100%;height:340px;border:1px solid var(--border);border-radius:8px;background:#120a1e;margin-top:6px"></iframe></div>
</details>
<style>#mana-avatars .av-box{border:1px solid var(--border);border-radius:8px;padding:8px;margin:8px 0;font-family:var(--font-mono);font-size:11px}
#mana-avatars .av-box>b{color:var(--gold);letter-spacing:.06em}#mana-avatars label{display:block;font-size:10px;color:var(--dim);margin-top:4px}
#mana-avatars input,#mana-avatars select{width:100%;box-sizing:border-box}#mana-avatars .av-row{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
#mana-avatars .av-row>label{flex:1;min-width:110px}#mana-avatars .av-check{display:flex;gap:4px;align-items:center;color:var(--text)}#mana-avatars .av-check input{width:auto}
#mana-avatars .av-moves .hbtn{flex:1;min-width:60px;padding:8px 4px}#mana-avatars #av-gestures.armed{color:#120a1e;background:var(--gold)}</style>`;
  const $=id=>host.querySelector('#'+id),status=t=>{$('av-status').textContent=t;};
  let avatar=null,dirty=false,connected='';
  const store=()=>typeof getActiveStoreId==='function'?getActiveStoreId():'';
  async function api(path,body){
    if(typeof storeWorkerFetch!=='function')throw Error('Dashboard is still loading');
    const id=store();
    const res=await storeWorkerFetch('/live-studio/'+path+'?store_id='+encodeURIComponent(id),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const d=await res.json().catch(()=>({}));if(!res.ok||!d.ok)throw Error(d.error||'Live Studio unavailable');
    if(d.avatar)took(d.avatar);return d;
  }
  const run=fn=>Promise.resolve().then(fn).catch(e=>status(e.message));
  function took(a){avatar=a;connected=store();paint();preview({avatar:a});}
  function paint(){
    if(!avatar)return;
    for(const i of [0,1]){const sel=$('av-char'+i);const keep=dirty?sel.value:avatar.seats[i].character;sel.innerHTML=(avatar.characters||[]).map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.tag||'')}</option>`).join('');sel.value=keep;$('av-mname'+i).textContent=avatar.seats[i].name;}
    if(!dirty){$('av-on').checked=!!avatar.on;$('av-tags').checked=!!avatar.tags;$('av-sfx').checked=!!avatar.sfx;$('av-layout').value=avatar.layout;$('av-face').value=avatar.face;$('av-size').value=avatar.size;$('av-lift').value=avatar.lift;
      for(const i of [0,1]){$('av-seat'+i).value=avatar.seats[i].seat;$('av-name'+i).value=avatar.seats[i].name;}}
    const g=$('av-gestures');g.textContent=avatar.gestures?'✋ GESTURES: ON (tap to turn off)':'GESTURES: OFF (tap to turn on)';g.classList.toggle('armed',!!avatar.gestures);
    const sel=avatar.select;status((avatar.linked?'Avatar links are active.':'No avatar links yet -- tap CREATE.')+' Stage '+(avatar.on?'ON':'off')+'.'+(sel?(sel.phase==='versus'?' VS splash playing.':' Select screen open.'):''));
  }
  function preview(msg){const f=$('av-preview');if(f.src.startsWith('about:'))return;try{f.contentWindow?.postMessage({type:'mana-avatar-preview',...msg},location.origin);}catch{}}
  function links(token){
    const worker=typeof WORKER!=='undefined'?WORKER:'',h=new URLSearchParams({worker,store:connected||store(),token}).toString();
    const st=new URL('avatar-stage.html',location.href);st.hash=h;$('av-stage-url').value=st.href;
    for(const i of [0,1]){const u=new URL('avatar-studio.html',location.href);u.search='?seat='+encodeURIComponent(avatar?.seats?.[i]?.seat||('host'+(i+1)));u.hash=new URLSearchParams({worker,store:connected||store(),avatar:token}).toString();$('av-seat'+i+'-url').value=u.href;}
  }
  host.addEventListener('input',e=>{if(e.target.closest('.av-box')&&e.target.id&&!/url$/.test(e.target.id))dirty=true;});
  host.addEventListener('change',e=>{if(e.target.closest('.av-box')&&e.target.id&&!/url$/.test(e.target.id))dirty=true;});
  $('av-panel').addEventListener('toggle',()=>{if(!$('av-panel').open)return;const f=$('av-preview');if(f.src.startsWith('about:')){f.src='avatar-stage.html#preview=1';f.onload=()=>avatar&&preview({avatar});}if(connected!==store())run(()=>api('state'));});
  $('av-link').onclick=()=>run(async()=>{if(avatar?.linked&&!confirm('Make NEW avatar links? The stage and tracking pages using the old ones stop working until you paste the new ones.'))return;const d=await api('avatar-link',{});links(d.token);status('Avatar links ready -- paste the stage link into OBS and open each tracking link on that host\'s computer. They last until '+new Date(d.expiresAt).toLocaleDateString()+'.');});
  $('av-revoke').onclick=()=>run(async()=>{if(!confirm('Revoke the avatar links? The stage and tracking pages stop at once.'))return;await api('avatar-link',{revoke:true});for(const id of ['av-stage-url','av-seat0-url','av-seat1-url'])$(id).value='';status('Avatar links revoked.');});
  $('av-save').onclick=()=>run(async()=>{const a={on:$('av-on').checked,tags:$('av-tags').checked,sfx:$('av-sfx').checked,layout:$('av-layout').value,face:Number($('av-face').value),size:Number($('av-size').value),lift:Number($('av-lift').value),seats:[0,1].map(i=>({seat:$('av-seat'+i).value,name:$('av-name'+i).value,character:$('av-char'+i).value}))};dirty=false;await api('avatar',{action:'settings',avatar:a});status('Stage saved.');});
  $('av-gestures').onclick=()=>run(async()=>{await api('avatar',{action:'settings',avatar:{gestures:!avatar?.gestures}});});
  host.querySelectorAll('.av-moves').forEach(row=>row.addEventListener('click',e=>{const m=e.target.closest('[data-move]')?.dataset.move;if(!m)return;const slot=Number(row.dataset.slot);preview({move:{slot,move:m}});run(()=>api('avatar',{action:'move',seat:slot,move:m}));}));
  $('av-sel-open').onclick=()=>run(()=>api('avatar',{action:'select-open'}));
  $('av-sel-close').onclick=()=>run(()=>api('avatar',{action:'select-close'}));
  host.querySelectorAll('[data-sel]').forEach(b=>b.onclick=()=>run(()=>api('avatar',{action:'select-move',player:Number(b.dataset.sel),dir:Number(b.dataset.dir)})));
  host.querySelectorAll('[data-lock]').forEach(b=>b.onclick=()=>run(()=>api('avatar',{action:'select-lock',player:Number(b.dataset.lock)})));
  window.avatarControls={get avatar(){return avatar;},took};
})();
