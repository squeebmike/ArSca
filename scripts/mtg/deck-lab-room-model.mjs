import {createDeckLabServerEngine} from './deck-lab-server-engine.mjs';
export const roomEngine=createDeckLabServerEngine();
export const ROOM_TTL=4*60*60*1000;
// Seats a room can hold: 1v1 in any format, or a Commander pod of three to eight players.
export const ROOM_SEATS=[2,3,4,5,6,8];
export function secureRandom(){return crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;}
export function roomView(room,seat){
 const state=room.state?structuredClone(room.state):null;
 if(state){
  const ownChoice=state.pending?.controller===seat?state.pending:null;
  const visible=ownChoice?.kind==='look'?new Set(ownChoice.shown||ownChoice.ids):new Set();
  const top=roomEngine.visibleTop(state,seat);if(top)visible.add(top.id);
  const revealed=state.players.map((_,i)=>room.mode==='rules'?roomEngine.revealedTop(state,i)?.id:null);
  // Show only library cards the player's current effect lets them see.
  state.players.forEach((p,i)=>{if(i!==seat||!room.players[seat].searching)p.library=p.library.map((c,j)=>j===0&&revealed[i]&&c.id===revealed[i]||i===seat&&visible.has(c.id)?c:{hidden:true});if(i!==seat){if(!state.result)[...p.field,...(p.phased||[])].forEach(c=>delete c.hiddenFace);p.hand=p.hand.map(()=>({hidden:true}));p.sideboard=(p.sideboard||[]).map(()=>({hidden:true}));if(!state.result)p.exile=p.exile.map(c=>c.foretoldTurn!=null?{foretoldTurn:c.foretoldTurn}:c);}});
  const count=state.players.length,order=Array.from({length:count},(_,i)=>(seat+i)%count),relative=p=>(p-seat+count)%count;
  for(const p of state.players){
   if(!state.result)p.exile=p.exile.map(c=>c.hiddenExile||c.exilePermission?.hidden&&c.exilePermission.seat!==seat?{id:c.id,hiddenExile:true}:c);
   for(const zone of ['hand','field','library','graveyard','exile','commandZone'])
    for(const c of p[zone]||[])if(c.owner!=null)c.ownerSeat=relative(c.owner);
  }
  state.players=order.map(i=>state.players[i]);state.active=relative(state.active);state.priority=relative(state.priority);
  for(const p of state.players)for(const c of p.exile){
   if(c.mayPlayThrough)c.mayPlayThrough.seat=relative(c.mayPlayThrough.seat);
   if(c.exilePermission)c.exilePermission.seat=relative(c.exilePermission.seat);
  }
  const projectedTarget=id=>typeof id==='string'&&/^player\d+$/.test(id)?'player'+relative(Number(id.slice(6))):id;
  for(const p of state.players)for(const c of p.field)c.attachedTo=projectedTarget(c.attachedTo);
  (state.commanders||[]).forEach(c=>c.owner=relative(c.owner));state.stack.forEach(t=>{if(t.controller!==seat&&!state.result)delete t.card.hiddenFace;t.controller=relative(t.controller);t.target=Array.isArray(t.target)?t.target.map(projectedTarget):projectedTarget(t.target);});
  if(state.pending){
   const {controller,kind,name,text,mode,n,to,zone,zones,fallbackMove,optional,required,shuffle,ids,discardOffer,creatureAlternative,picks,shown,min,max,budget,destination,cost,life,payLabel,payUnit,onePermanent,revealed,exile,choices,card,cap,kindName,costOverride,canKeep}=state.pending;
   state.pending=ownChoice?{controller:0,kind,name,text,mode,n,to,zone,zones,fallbackMove,optional,required,shuffle,discardOffer,creatureAlternative,picks,shown,min,max,budget,destination,cost,life,payLabel,payUnit,onePermanent,revealed,exile,choices:choices?.map(c=>c.seat==null?{...c,id:projectedTarget(c.id)}:{id:c.id,text:"Attack "+(room.players[c.seat]?.name||c.text.replace(/^Attack /,""))}),card,cap,kindName,costOverride,canKeep,ids:ids?.map(id=>/^player\d+$/.test(id)?'player'+relative(Number(id.slice(6))):id)}:{controller:relative(controller),kind,ids:[],name:'Opponent is choosing'};
  }
  delete state.tapTriggers;
  delete state.trigQueue;
  delete state.castContinuations;
  if(state.attackedPlayers)state.attackedPlayers=state.attackedPlayers.map(relative);
  if(state.defOf)state.defOf=Object.fromEntries(Object.entries(state.defOf).map(([a,d])=>[a,relative(d)]));if(state.blockQueue)state.blockQueue=state.blockQueue.map(relative);
  const seatName=i=>room.players[i]?.name||'Seat '+(i+1);if(state.result&&state.result.winner!==null)state.result.winner=relative(state.result.winner);
  state.mode=room.mode==='rules'?'remote-rules':'remote-table';
  state.librarySearch=!!room.players[seat].searching;
  state.log=state.log.map(t=>t.replace(/\bSeat (\d)\b/g,(m,n)=>count>2?seatName(Number(n)-1):m).replace(/^You /,count>2?seatName(0)+' ':'Host ').replace(/^(Turn \d+: )you /,count>2?'$1'+seatName(0)+' ':'$1you ').replace(/^Opponent /,'Guest ').replace(/^(Turn \d+: )you /,'$1host ').replace(/^(Turn \d+: )opponent /,'$1guest '));
 }
 return {revision:room.revision,expiresAt:room.expiresAt,ended:!!room.ended,host:seat===0,seat,mode:room.mode,format:room.format||'casual',capacity:room.players.length,names:Array.from({length:room.players.length},(_,i)=>room.players[(seat+i)%room.players.length]?.name||'Waiting for player'),ready:room.players.map(p=>!!p?.cards),joined:room.players.filter(Boolean).length===room.players.length,joinedCount:room.players.filter(Boolean).length,state};
}
export function putRoomDeck(room,seat,cards,name,expected,random=secureRandom){
 if(room.ended)throw Error('This room was ended by the player who made it.');
 if(room.revision!==expected)throw Error('The room changed. Sync and try again.');
 if(room.state)throw Error('A match is already in progress.');
 const report=roomEngine.validateDeck(cards,room.format||'casual');if(report.errors.length)throw Error(report.errors.join(' '));
 // Rules rooms play like Arena: every card must be one the engine runs. Nothing is applied by hand.
 if(room.mode==='rules'){const bad=[...new Set(cards.filter(c=>roomEngine.support(c).kind==='manual').map(c=>c.name))];if(bad.length)throw Error('Not playable in rules games yet: '+bad.slice(0,8).join(', ')+(bad.length>8?' and '+(bad.length-8)+' more':'')+'. Swap them out to play online.');}
 const next=structuredClone(room);next.players[seat]={...next.players[seat],name:String(name||'Player').slice(0,60),cards};next.revision++;
 if(next.players.every(p=>p?.cards)){
  next.state=roomEngine.create(next.players.map(p=>p.cards),{mode:'manual',random,format:room.format||'casual'});
  next.state.log.push('Private online match. Host plays first. '+(room.mode==='rules'?'Server checks the supported rules.':'Freeform: both players apply card effects and rules manually.'));
  // Remove the pre-shuffle lists once the physical cards are in match zones.
  next.players.forEach(p=>{p.cards=null;});
 }
 return next;
}
export function applyRoomAction(room,seat,action,expected){
 if(room.revision!==expected)throw Error('The room changed. Sync and try again.');
 // The host (seat 0) can end the room for everyone, before or during a game. The room then closes in two minutes,
 // long enough for every player's screen to show why.
 if(action?.type==='end'){
  if(seat!==0)throw Error('Only the player who made the room can end it for everyone.');
  if(room.ended)return room;
  const next=structuredClone(room);next.ended=true;next.expiresAt=Math.min(next.expiresAt,Date.now()+120000);
  if(next.state&&!next.state.result){next.state.result={winner:null,reason:next.players[0].name+' ended the game',ended:true};next.state.log.push(next.players[0].name+' ended the game for everyone.');}
  next.revision++;return next;
 }
 if(!room.state)throw Error('Waiting for all players to load a deck.');
 const next=structuredClone(room),s=next.state;
 // Rules rooms: cards the engine can't run are not playable and nothing is applied by hand (older rooms included).
 s.rulesOnly=room.mode==='rules';
 if(s.result)throw Error('This match has ended. Create another room for a rematch.');
 const {type,args=[]}=action||{};if(s.players[seat].eliminated)throw Error('You are out of this game.');
 if(type==='concede'){if(s.players.length>2)roomEngine.eliminate(s,seat,'Last player remaining',room.mode==='rules');else s.result={winner:1-seat,reason:'Concession'};s.log.push(next.players[seat].name+' concedes.');}
 else if(type==='keep')roomEngine.keep(s,seat,args[1]||[],room.mode==='rules');
 else if(type==='mulligan')roomEngine.mulligan(s,seat,secureRandom);
 else if(room.mode==='rules'){
  if(!['land','cast','plot','suspend','foretell','unlock','station','crew','saddle','ninjutsu','turnFaceUp','activate','targetDone','lookDone','pass','attack','block','discard'].includes(type))throw Error('Action is not supported in a rules room.');
  // Actor comes from the bearer capability, never from the caller's player index.
  const params=args.slice(1),n=s.players.length,abs=v=>typeof v==='string'&&/^player\d+$/.test(v)?'player'+((Number(v.slice(6))+seat)%n):v;
  if(type==='cast')params[1]=Array.isArray(params[1])?params[1].map(abs):abs(params[1]);
  if(type==='activate')params[2]=Array.isArray(params[2])?params[2].map(abs):abs(params[2]);
  if(type==='targetDone')params[0]=abs(params[0]);
  if(type==='lookDone'&&Array.isArray(params[0]))params[0]=params[0].map(abs);
  if(type==='attack'&&params[1]&&typeof params[1]==='object')params[1]=Object.fromEntries(Object.entries(params[1]).map(([a,w])=>[a,abs(w)]));
  roomEngine[type](s,seat,...params);
 }else if(type==='manual'){
  if(s.phase==='opening')throw Error('Keep your opening hand first.');
  const data=args[0];if(!data||data.player!==0)throw Error('You can move only your own cards and adjust your own life.');
  const c=s.players[seat][data.from]?.find?.(c=>c.id===data.id),name=c?.name;
  // Freeform still keeps turn order: on someone else's turn you may only cast instants and flash cards.
  const intoPlay=c&&data.from==='hand'&&(['field','stack'].includes(data.to)||data.kind==='table-cast');
  if(intoPlay&&s.active!==seat&&!/\bInstant\b/.test(c.type_line||'')&&!roomEngine.has(c,'flash'))throw Error('It is not your turn. On an opponent\u2019s turn you can only cast instants and cards with flash.');
  if(intoPlay&&/\bLand\b/.test(c.type_line||'')&&s.players[seat].landPlayed)throw Error('You already played a land this turn.');
  if(intoPlay&&/\bLand\b/.test(c.type_line||'')&&data.to==='field')s.players[seat].landPlayed=true;
  roomEngine.manual(s,{...data,player:seat});
  s.log.push((seat?'Guest':'Host')+' '+(data.kind==='draw'?'draws a card.':data.kind==='life'?'changes their life by '+data.value+'.':data.to&&['field','graveyard','exile'].includes(data.to)?'moves '+name+' to '+data.to+'.':'updates a card.'));
 }else if(type==='search'){
  if(s.phase==='opening')throw Error('Keep your opening hand first.');next.players[seat].searching=true;s.log.push((seat?'Guest':'Host')+' searches their library.');
 }else if(type==='shuffle'){
  if(s.phase==='opening')throw Error('Keep your opening hand first.');s.players[seat].library=roomEngine.shuffled(s.players[seat].library,secureRandom);next.players[seat].searching=false;s.log.push((seat?'Guest':'Host')+' shuffles their library.');
 }else if(type==='turn'){
  if(s.phase==='opening'||s.active!==seat)throw Error('Only the active player can pass the turn.');if(s.stack.length)throw Error('Resolve the stack before passing the turn.');
  s.active=roomEngine.nextPlayer(s,s.active);s.priority=s.active;s.turn++;s.tableStep='upkeep';s.players[s.active].field.forEach(c=>c.tapped=false);s.players.forEach(x=>{x.landPlayed=false;});s.log.push('Turn passed. Untap applied; draw and other turn actions are manual.');
 }else throw Error('Unknown table action.');
 if(!s.result&&room.state.phase==='opening'&&s.phase==='main1'){
  if(room.mode==='rules'&&s.players.length>2){
   roomEngine.draw(s,s.active);
   s.log.push('Multiplayer: the starting player also draws. Precombat main phase.');
  }else if(type!=='concede')s.log[s.log.length-1]=s.players.length>2?'Multiplayer: the starting player also draws. Beginning steps are manual.':'Host plays first and skips the first draw. Precombat main phase.';
 }
 next.revision++;s.decisions++;return next;
}
export async function boundedJson(message,max=250000){
 const reader=message.body?.getReader();if(!reader)throw Error('JSON body required.');let size=0,out='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max)throw Error('Request is too large.');out+=decoder.decode(value,{stream:true});}return JSON.parse(out+decoder.decode());}finally{await reader.cancel().catch(()=>{});}
}
function thinCard(c){
 const uri=u=>{try{const x=new URL(u);return x.protocol==='https:'&&x.hostname==='cards.scryfall.io'?x.href:'';}catch{return '';}};
 const fields=['id','name','type_line','mana_cost','cmc','oracle_text','power','toughness','loyalty','layout','color_identity','legalities','keywords'];const out=Object.fromEntries(fields.filter(k=>c[k]!==undefined).map(k=>[k,c[k]]));out.image_uris={normal:uri(c.image_uris?.normal)};out.scryfall_uri='https://scryfall.com/card/'+encodeURIComponent(c.set)+'/'+encodeURIComponent(c.collector_number);
 if(c.card_faces)out.card_faces=c.card_faces.map(f=>({name:f.name,oracle_text:f.oracle_text,mana_cost:f.mana_cost,type_line:f.type_line,power:f.power,toughness:f.toughness,loyalty:f.loyalty,image_uris:{normal:uri(f.image_uris?.normal)}}));return out;
}
export async function verifiedRoomDeck(rows,fetcher=fetch){
 if(!Array.isArray(rows)||!rows.length||rows.length>150)throw Error('Send 1–150 unique card printings.');
 const merged=new Map();for(const r of rows){if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(r?.id)||!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>250||!['main','commander','sideboard'].includes(r.section||'main'))throw Error('Invalid card identifier, section or quantity.');const k=r.id+':'+(r.section||'main'),old=merged.get(k);merged.set(k,{id:r.id,section:r.section||'main',quantity:(old?.quantity||0)+r.quantity});}
 const total=[...merged.values()].reduce((a,b)=>a+b.quantity,0);if(total<7||total>250)throw Error('Deck must contain 7–250 cards including the supplied zones.');
 const ids=[...new Set([...merged.values()].map(r=>r.id))],found=new Map();
 for(let i=0;i<ids.length;i+=75){
  if(i)await new Promise(r=>setTimeout(r,150));
  const r=await fetcher('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json','User-Agent':'TheManaPocket/1.0 (private deck playtesting)'},body:JSON.stringify({identifiers:ids.slice(i,i+75).map(id=>({id}))}),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Card verification is unavailable (provider HTTP '+r.status+'). Try again later; your deck has not been submitted.');const data=await boundedJson(r,1500000);for(const c of data.data||[])if(ids.includes(c.id)&&typeof c.name==='string')found.set(c.id,thinCard(c));
 }
 if(ids.some(id=>!found.has(id)))throw Error('Some cards could not be verified. Reload your deck and try again.');
 return [...merged.values()].flatMap(r=>Array.from({length:r.quantity},()=>({...structuredClone(found.get(r.id)),deckSection:r.section})));
}
