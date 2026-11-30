// THE MARQUEE ON ITS OWN BROWSER SOURCE (store, 2026-11-30: "I'd also like a different browser source for like the
// marquee. So that way I can drag the marquee around elsewhere too"). The same read-only link as the overlay
// (#worker=…&store=…&token=…); this page is only the scrolling marquee -- its text, speed and ON/OFF follow the remote.
// With "Marquee on its own browser source" ticked, the sign on the main overlay leaves it out.
const params = new URLSearchParams(location.hash.slice(1));
const token = params.get('token'), store = params.get('store'), endpoint = params.get('worker');
const bar = document.getElementById('mq'), text = document.getElementById('mq-text');
let retry = 0;
function apply(s) {
  if (!s) return;
  if (typeof s.message === 'string' && text.textContent !== s.message) text.textContent = s.message;
  if (Number(s.speed) > 0) bar.style.setProperty('--mq-speed', Number(s.speed) + 's');
  bar.classList.toggle('off', s.marqueeOn === false);
}
function connect() {
  if (!endpoint || !store || !token) return;
  let url; try { url = new URL(endpoint); if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return; } catch { return; }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'; url.pathname = '/live-studio/socket'; url.search = '?store_id=' + encodeURIComponent(store); url.hash = '';
  const socket = new WebSocket(url);
  socket.onopen = () => socket.send(JSON.stringify({ token }));
  socket.onmessage = ev => { try { const m = JSON.parse(ev.data); retry = 0; if (m.settings) apply(m.settings); } catch {} };
  socket.onclose = ev => { if (ev.code === 1008) return; setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(retry++, 5))); };
}
connect();
