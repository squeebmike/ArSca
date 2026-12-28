import fs from 'node:fs';
import assert from 'node:assert/strict';
import { pickerWhatnotShows } from '../scripts/whatnot-sync.mjs';
// 2026-12-01: "Why can't I add to a show that's live now? Whatnot limitation?" -- no: the picker asked Whatnot for
// scheduled shows only, and a live show isn't "scheduled" any more. Live Studio's USE LIVE and the treasure chest
// already add to a live show through the same addItemsToWhatnotShow.
const now = Date.parse('2026-12-01T23:00:00Z');
const api = async (_m, path) => path.includes('status=live')
  ? { ok: true, data: { data: [{ id: 'live-1', title: 'Live now', scheduled_start_at: '2026-12-01T22:12:00Z' }] } }
  : { ok: true, data: { data: [{ id: 'live-1', scheduled_start_at: '2026-12-01T22:12:00Z' }, { id: 'next-2', title: 'Fri', scheduled_start_at: '2026-12-04T00:20:00Z' }] } };
const shows = await pickerWhatnotShows(api, now);
assert.deepEqual(shows.map(s => [s.id, !!s.live]), [['live-1', true], ['next-2', false]], 'the live show first, once');
const none = await pickerWhatnotShows(async (_m, p) => p.includes('live') ? { ok: false } : { ok: true, data: { data: [{ id: 'n', scheduled_start_at: '2026-12-04T00:20:00Z' }] } }, now);
assert.deepEqual(none.map(s => s.id), ['n'], 'no live show: the scheduled ones, as before');
const w = fs.readFileSync('cloudflare-worker-full.js', 'utf8'), app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
assert.ok(w.includes('const shows = await pickerWhatnotShows(whatnotClient(env));') && w.includes("live: !!sh.live"));
assert.ok(app.includes(`(sh.live ? '<b style="color:#ff4d6d">🔴 LIVE NOW</b>' : escHtml(when(sh.startsAt)))`));
// 2026-12-28: "Add to show button is taking forever to show up": the box opens before Whatnot answers, the calls run
// together with a time limit, and a slow answer offers Retry instead of nothing.
{
  const start = app.indexOf('async function openWhatnotShowPicker'), body = app.slice(start, app.indexOf('\n}\n', start));
  assert.ok(body.indexOf('Getting your Whatnot shows') > -1 && body.indexOf('Getting your Whatnot shows') < body.indexOf("/whatnot/shows/upcoming"), 'the box opens first');
  assert.ok(body.includes('Promise.all([') && body.includes('AbortController') && body.includes('RETRY'));
  const order = []; let release;
  const slow = async (_m, path) => { order.push('start ' + path); if (path.includes('status=live')) await new Promise(r => { release = r; }); return { ok: true, data: { data: [] } }; };
  const p = pickerWhatnotShows(slow, now); await new Promise(r => setTimeout(r, 5));
  assert.equal(order.length, 2, 'live and scheduled shows are asked for at the same time'); release(); await p;
  assert.ok(fs.readFileSync(new URL('../scripts/whatnot-sync.mjs', import.meta.url), 'utf8').includes('signal: AbortSignal.timeout(20000)'), 'a hung Whatnot call ends');
}
// "not being able to take off and retry the books that failed": both, right in the picker.
assert.ok(app.includes("RETRY ' + n + ' FAILED") && app.includes("FAILED OFF THE SHOW") && app.includes("failedIds.add(String(x.id))") && app.includes("ids.slice(i, i + 25).forEach(id => failedIds.add(String(id)))"));
console.log('The live Whatnot show is in the add-to-show picker: passed');
