import { UPLOAD_ID, MAX_UPLOAD_BYTES, uploadKey, looksLikeVrm } from './avatar/avatar-room.mjs';
import { GEAR_ID, PROP_KINDS, MAX_GEAR_BYTES, gearKey } from './avatar/props-config.mjs';

// GET ?id=up-… streams the file; POST ?seat=&name= with the .vrm as the body saves it and puts that host in it.
async function avatarFile(request,env,deps,url,room,storeId) {
  const bucket=env.MTG_CATALOG_R2;
  if (!bucket) return deps.json({ok:false,error:'Avatar storage is not set up'},503);
  const token=String(request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');
  if (!await room.checkAvatarToken(token)) return deps.json({ok:false,error:'Expired or revoked avatar link'},403);
  if (request.method==='GET') {
    const id=String(url.searchParams.get('id')||'');
    // A hat / glove / mic model (avatar/props.mjs).
    if (GEAR_ID.test(id)) {
      if (!await room.hasAvatarGear(id)) return deps.json({ok:false,error:'Model not found'},404);
      const obj=await bucket.get(gearKey(storeId,id));
      if (!obj) return deps.json({ok:false,error:'Model not found'},404);
      return new Response(obj.body,{headers:{'Content-Type':'model/gltf-binary','Cache-Control':'private, max-age=31536000, immutable','Access-Control-Allow-Origin':'*'}});
    }
    if (!UPLOAD_ID.test(id) || !await room.hasAvatarUpload(id)) return deps.json({ok:false,error:'Avatar not found'},404);
    const obj=await bucket.get(uploadKey(storeId,id));
    if (!obj) return deps.json({ok:false,error:'Avatar not found'},404);
    // Each upload gets a new id, so a browser may keep its copy.
    return new Response(obj.body,{headers:{'Content-Type':'model/gltf-binary','Cache-Control':'private, max-age=31536000, immutable','Access-Control-Allow-Origin':'*'}});
  }
  if (request.method!=='POST') return deps.json({ok:false,error:'Not found'},404);
  if (url.searchParams.get('kind')==='gear') return gearUpload(request,deps,url,room,storeId,bucket);
  const size=Number(request.headers.get('Content-Length')||0);
  if (size>MAX_UPLOAD_BYTES) return deps.json({ok:false,error:'Avatar file is over 60 MB'},413);
  const bytes=new Uint8Array(await request.arrayBuffer());
  if (bytes.length>MAX_UPLOAD_BYTES) return deps.json({ok:false,error:'Avatar file is over 60 MB'},413);
  if (!looksLikeVrm(bytes)) return deps.json({ok:false,error:'That is not a .vrm file'},400);
  const id='up-'+[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
  await bucket.put(uploadKey(storeId,id),bytes,{httpMetadata:{contentType:'model/gltf-binary'}});
  try {
    const r=await room.addAvatarUpload({id,name:String(url.searchParams.get('name')||'').slice(0,40),seat:String(url.searchParams.get('seat')||'')});
    for (const old of r.dropped||[]) await bucket.delete(uploadKey(storeId,old)).catch(()=>{});
    return deps.json({ok:true,id,avatar:r.avatar});
  } catch (e) {
    await bucket.delete(uploadKey(storeId,id)).catch(()=>{});
    return deps.json({ok:false,error:/^Avatar/.test(String(e?.message))?e.message:'Could not save the avatar'},400);
  }
}

// A hat, glove or mic (.glb) from Avatar Studio: up to 20 MB, into the store's private folder, onto the props list.
async function gearUpload(request,deps,url,room,storeId,bucket) {
  const kind=String(url.searchParams.get('gear')||'');
  if (!PROP_KINDS.includes(kind)) return deps.json({ok:false,error:'Say what it is: hat, glove or mic'},400);
  if (Number(request.headers.get('Content-Length')||0)>MAX_GEAR_BYTES) return deps.json({ok:false,error:'Model file is over 20 MB'},413);
  const bytes=new Uint8Array(await request.arrayBuffer());
  if (bytes.length>MAX_GEAR_BYTES) return deps.json({ok:false,error:'Model file is over 20 MB'},413);
  if (!looksLikeVrm(bytes)) return deps.json({ok:false,error:'That is not a .glb model'},400);
  const id='gr-'+[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
  await bucket.put(gearKey(storeId,id),bytes,{httpMetadata:{contentType:'model/gltf-binary'}});
  try {
    const r=await room.addAvatarGear({id,name:String(url.searchParams.get('name')||'').slice(0,40),kind,fit:url.searchParams.get('fit')==='rig'?'rig':''});
    for (const old of r.dropped||[]) await bucket.delete(gearKey(storeId,old)).catch(()=>{});
    return deps.json({ok:true,id,avatar:r.avatar});
  } catch {
    await bucket.delete(gearKey(storeId,id)).catch(()=>{});
    return deps.json({ok:false,error:'Could not save the model'},400);
  }
}

export async function handleLiveStudio(request,env,deps,url) {
  const originalJson=deps.json;
  deps={...deps,json:(data,status=200)=>originalJson(data,status,{'Cache-Control':'no-store'})};
  if (!env.MANA_LIVE_STUDIO) return deps.json({ok:false,error:'Live Studio is not deployed yet'},503);
  const storeId=String(url.searchParams.get('store_id') || '');
  if (!/^[0-9a-f-]{36}$/i.test(storeId)) return deps.json({ok:false,error:'Valid store ID required'},400);
  const room=env.MANA_LIVE_STUDIO.getByName(storeId);
  // Avatar Studio: a host's own .vrm, uploaded and fetched on the avatar link (no dashboard login on that page).
  if (url.pathname==='/live-studio/avatar-file') return avatarFile(request,env,deps,url,room,storeId);
  // This socket accepts only an overlay credential as its first frame. It never accepts controls.
  if (url.pathname==='/live-studio/socket' && request.method==='GET') return room.fetch(request);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);
  if (auth.error) return auth.error;
  if (url.pathname==='/live-studio/state' && request.method==='GET') return deps.json({ok:true,...await room.snapshot()});
  // The live show, or the next scheduled one, to fill in the show ID.
  if (url.pathname==='/live-studio/current-show' && request.method==='GET') {
    if (!deps.currentShow) return deps.json({ok:false,error:'Whatnot is not connected'},503);
    try { return deps.json({ok:true,show:await deps.currentShow(storeId)}); } catch { return deps.json({ok:false,error:'Could not reach Whatnot'},502); }
  }
  if (request.method!=='POST') return deps.json({ok:false,error:'Not found'},404);
  // A prepped show's whole lineup (up to 60) fits. The settings too (2026-11-26: a 7-floor dungeon's chests, with
  // the marquee templates, ran past 8 KB and every save after loading it was turned away as too large).
  // A whole FOC week in the flipbook (every book, every cover, the synopses) is the big one.
  const parsed=await deps.readJsonWithLimit(request,url.pathname==='/live-studio/flip'?800*1024:['/live-studio/stage','/live-studio/pics','/live-studio/machine','/live-studio/fister-face','/live-studio/settings'].includes(url.pathname)?65536:8192);
  if (parsed.error) return parsed.error;
  const body=parsed.data || {};
  // A chest that opened: its item goes into the Whatnot show as a $1-start
  // auction (the host still taps start in the app -- Whatnot doesn't let
  // apps start an auction). Never holds up the reply.
  // A loaded giveaway chest's book: recorded as a $0 giveaway (out of stock) once -- the chest id is the reference.
  const giveChest = async r => { if (r?.chestGiveItem && deps.chestGiveaway) { const g = r.chestGiveItem; delete r.chestGiveItem; await deps.chestGiveaway(storeId, g).then(x => { r.chestGiveaway = x; }).catch(e => { r.chestGiveaway = { error: String(e?.message || e).slice(0, 120) }; }); } return r; };
  const withChest = async r => { await giveChest(r); if (r?.chestItem?.id && r.showId && deps.chestToWhatnot) await deps.chestToWhatnot(storeId, r.chestItem, r.showId).then(x => { r.chestWhatnot = x; }).catch(e => { r.chestWhatnot = { error: String(e?.message || e).slice(0, 120) }; }); return r; };
  try {
    if (url.pathname==='/live-studio/settings') {
      const result=await room.update(body.settings,body.revision);
      return deps.json({ok:!result.conflict,...result},result.conflict?409:200);
    }
    // A ByteRider_97 reaction: { kind:'mascot', state, text }.
    if (url.pathname==='/live-studio/effect') return deps.json({ok:true,...await room.trigger(body.kind, body.kind==='mascot'?{mascotState:String(body.state||''),say:String(body.text||'').slice(0,200)}:body.kind==='spotlight'?{spotlight:true}:{})});
    if (url.pathname==='/live-studio/overlay-link') return deps.json({ok:true,...await room.rotateOverlay()});
    if (url.pathname==='/live-studio/revoke') return deps.json(await room.revokeOverlay());
    // 3D avatars: the seat/stage link, and the stage controls (scripts/avatar/avatar-room.mjs).
    if (url.pathname==='/live-studio/avatar-link') return deps.json({ok:true,...await (body.revoke===true?room.revokeAvatarLink():room.rotateAvatarLink())});
    if (url.pathname==='/live-studio/avatar') return deps.json({ok:true,...await room.avatarControl(body)});
    if (url.pathname==='/live-studio/stage') return deps.json({ok:true,...await room.setStage(body.stage)});
    if (url.pathname==='/live-studio/pics') return deps.json({ok:true,...await room.setPics(body.pics)});
    if (url.pathname==='/live-studio/fister-face') return deps.json({ok:true,...await room.setFisterFace(body.face)});
    if (url.pathname==='/live-studio/beast-move') return deps.json({ok:true,...await room.pickMove(Number(body.index))});
    if (url.pathname==='/live-studio/flip') return deps.json({ok:true,...await room.setFlip(body)});
    if (url.pathname==='/live-studio/machine') return deps.json({ok:true,...await room.setMachine(body)});
    // The Shed Dungeon: a follow / share / bookmark tapped in, or a fix.
    // (2026-11-30: "joystick only works in preview, not the show") -- the room is a Durable Object: its calls return a
    // promise, and one that isn't awaited never reached the show's screens.
    if (url.pathname==='/live-studio/screen') return deps.json({ok:true,...await room.screen(body)});
    if (url.pathname==='/live-studio/camera') return deps.json({ok:true,...await room.camera(body)});
    if (url.pathname==='/live-studio/dungeon-tap') return deps.json({ok:true,...await withChest(await room.dungeonTap(String(body.kind||'')))});
    if (url.pathname==='/live-studio/dungeon-adjust') return deps.json({ok:true,...await withChest(await room.dungeonAdjust({...(body.mana!==undefined?{mana:body.mana}:{}),...(body.floor!==undefined?{floor:body.floor}:{}),...(body.door!==undefined?{door:body.door}:{}),...(typeof body.boss==='string'?{boss:body.boss.slice(0,20)}:{}),...(typeof body.room==='string'?{room:body.room.slice(0,20)}:{}),...(Number.isInteger(body.at)?{at:body.at}:{}),...(body.summon===true?{summon:true}:{}),resetWeek:body.resetWeek===true}))});
    // Chat picks: open a vote, tap the winner, or close it.
    if (url.pathname==='/live-studio/vote-open') return deps.json({ok:true,...await room.openVote(String(body.kind||''))});
    if (url.pathname==='/live-studio/vote-pick') return deps.json({ok:true,...await withChest(await room.pickVote(Number(body.index),String(body.who||'')))});
    if (url.pathname==='/live-studio/vote-close') return deps.json({ok:true,...await room.closeVote()});
    if (url.pathname==='/live-studio/trivia') return deps.json({ok:true,...await room.askTrivia({question:String(body.question||''),answer:String(body.answer||'')})});
    if (url.pathname==='/live-studio/floor-name') return deps.json({ok:true,...await room.nameFloor(String(body.name||''))});
    if (url.pathname==='/live-studio/stats-reset') return deps.json({ok:true,...await room.resetStats()});
    // Totals from Whatnot's own order list for the selected show.
    if (url.pathname==='/live-studio/stats-sync') {
      if (!deps.showOrders) return deps.json({ok:false,error:'Whatnot is not connected'},503);
      const state=await room.snapshot();
      if (!state.settings.showId) return deps.json({ok:false,error:'Pick the show first (USE LIVE / NEXT SHOW)'},400);
      const orders=await deps.showOrders(storeId,state.settings.showId);
      return deps.json({ok:true,...await withChest(await room.syncStats(orders))});
    }

  } catch (e) {
    // A setting the store can fix (a word Whatnot wouldn't allow, a sign off the screen) says what's wrong.
    const why=String(e?.message||'');
    return deps.json({ok:false,error:/^(Invalid|Unknown|Sign must|Use a three|A Whatnot show|"|Stage|Settings|Vote|Flipbook|No books|Avatar)/.test(why)?why:'Invalid control values or service unavailable'},400);
  }
  return deps.json({ok:false,error:'Not found'},404);
}
