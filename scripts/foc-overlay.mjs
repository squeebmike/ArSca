// THE FOC BOOKS ON THEIR OWN BROWSER SOURCE (store, 2026-11-30: "I want to put the FOC on its own browser source URL
// because I need to adjust it and do some other shit that I don't want to attach to other things"). The same read-only
// link as the overlay (#worker=…&store=…&token=…), but this page shows only the FOC flipbook -- position, crop and
// filter it in OBS on its own. With "ON ITS OWN BROWSER SOURCE" ticked in the remote, the main overlay leaves the books
// out, so they never show twice.
import { createFlipbook } from './flipbook.mjs?v=10';

const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('token'), store = params.get('store'), endpoint = params.get('worker');
let offset = 0, retry = 0;
// Covers come through the Worker's image proxy (same as the overlay), so OBS never waits on a slow host.
function studioImg(u) { if (!u) return ''; try { const w = endpoint ? new URL(endpoint) : null; if (w && new URL(u).origin === w.origin) return u; return w ? w.origin + '/public/studio-img?u=' + encodeURIComponent(u) : u; } catch { return u; } }
const draw = createFlipbook(document, { img: studioImg });
const paint = f => draw(f && f.on ? f : null, { now: () => Date.now() + offset });
if (!token) document.body.classList.add('demo');

function connect() {
  if (!endpoint || !store || !token) return;
  let url; try { url = new URL(endpoint); if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return; } catch { return; }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.pathname = '/live-studio/socket'; url.search = '?store_id=' + encodeURIComponent(store); url.hash = '';
  const socket = new WebSocket(url);
  socket.onopen = () => socket.send(JSON.stringify({ token }));
  socket.onmessage = ev => { try { const m = JSON.parse(ev.data); if (Number.isFinite(m.serverNow)) offset = m.serverNow - Date.now(); retry = 0; if ('flip' in m) paint(m.flip); } catch {} };
  socket.onclose = ev => { if (ev.code === 1008) return; setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(retry++, 5))); };
}
connect();
