import assert from 'node:assert/strict';
import { cleanTitle, upcomingFocCycles, focWeekPicks, deadlineLabel, focWeekEmail } from '../scripts/foc-week-email.mjs';

assert.equal(cleanTitle('Prometheus Graft #2 Cover B Jane -- Variant Title'), 'Prometheus Graft #2 Cover B Jane');

const now = new Date('2026-12-13T18:00:00Z');
const cycles = [
  { id:'past', status:'open', customer_cutoff_at:'2026-12-07T08:01:00Z' },
  { id:'later', status:'open', customer_cutoff_at:'2026-12-21T08:01:00Z' },
  { id:'cart', status:'open', customer_cutoff_at:'2026-12-14T08:01:00Z', cart_uploaded_at:'2026-12-13T00:00:00Z' },
  { id:'this', status:'open', customer_cutoff_at:'2026-12-14T08:01:00Z' },
  { id:'closed', status:'closed', customer_cutoff_at:'2026-12-14T08:01:00Z' },
];
assert.deepEqual(upcomingFocCycles(cycles, now).map(c => c.id), ['this', 'later']);

// A 12:01 AM Monday cutoff reads as Sunday 11:59 PM.
assert.equal(deadlineLabel('2026-12-14T08:01:00+00:00'), 'Sunday, Dec 13 at 11:59 PM');
assert.equal(deadlineLabel('2026-12-14T20:00:00Z'), 'Monday, Dec 14 at 12:00 PM');

const img = 'https://example.com/c.jpg';
const skus = [
  { id:'1', family_id:'a', title:'Zed #1 Cover A', cover_image_url:img, flags:{ firstIssue:true, newSeries:true }, customer_price_cents:499 },
  { id:'2', family_id:'a', title:'Zed #1 Cover B', cover_image_url:img, flags:{ firstIssue:true, variant:true }, customer_price_cents:499 },
  { id:'3', family_id:'b', title:'Bolt #4 Cover C 1:25', cover_image_url:img, is_incentive:true, ratio_threshold:25, flags:{ incentive:true }, customer_price_cents:2500 },
  { id:'4', family_id:'c', title:'Plain #7 Cover A', cover_image_url:img, flags:{}, customer_price_cents:399 },
  { id:'5', family_id:'d', title:'Nopic #1', cover_image_url:'', flags:{ firstIssue:true } },
  { id:'6', family_id:'e', title:'Arc #1 Cover A -- Cover A', cover_image_url:img, flags:{ firstIssue:true }, customer_price_cents:599 },
];
const picks = focWeekPicks(skus);
assert.deepEqual(picks.map(p => p.name), ['Arc #1 Cover A', 'Zed #1 Cover A', 'Bolt #4 Cover C 1:25']);
assert.equal(picks[2].tag, '1:25 RATIO');
assert.equal(picks[2].price, 0, 'ratio covers show no price');
assert.equal(picks[0].tag, '#1 ISSUE');

const mail = focWeekEmail({ cutoffAt:'2026-12-14T08:01:00Z', picks, bookCount:225 }, { firstName:'Sam', location:'Somewhere' });
assert.equal(mail.subject, 'Preorder deadline Sunday, Dec 13: 225 covers at The Mana Pocket');
assert.match(mail.text, /Hi Sam,/);
assert.match(mail.text, /Sunday, Dec 13 at 11:59 PM/);
assert.match(mail.text, /https:\/\/www\.themanapocket\.com\/preorders/);
assert.match(mail.text, /reply "stop"/i);
assert.match(mail.html, /SEE EVERY COVER/);
assert.match(mail.html, /1:25 RATIO/);
assert.doesNotMatch(mail.html, /\$25\.00/);
assert.match(mail.html, /\$5\.99/);
// No picks: still a plain deadline email.
const bare = focWeekEmail({ cutoffAt:'2026-12-14T08:01:00Z', picks:[], bookCount:0 });
assert.match(bare.subject, /new comics/);
assert.doesNotMatch(bare.text, /A few worth/);
// Escapes HTML.
assert.doesNotMatch(focWeekEmail({ cutoffAt:'2026-12-14T08:01:00Z', picks:[{ name:'<b>x</b>', image:img, tag:'#1 ISSUE' }] }).html, /<b>x<\/b>/);
console.log('foc week email tests passed');
import { isFocWeekEmailHour } from '../scripts/foc-week-email.mjs';
assert.equal(isFocWeekEmailHour('2026-12-17T18:17:00Z'), true, 'Thursday 10:17 AM Pacific');
assert.equal(isFocWeekEmailHour('2026-12-17T17:17:00Z'), false, 'Thursday 9:17 AM');
assert.equal(isFocWeekEmailHour('2026-12-18T18:17:00Z'), false, 'Friday');
console.log('foc week email auto-send hour tests passed');
// CAN-SPAM footer: unsubscribe link + mailing address.
{
  const m = focWeekEmail({ cutoffAt:'2026-12-21T08:01:00Z', picks:[] }, { unsubscribeUrl:'https://u.example/x?token=1', address:'Shop, 1 Main St, Town, WA 98000' });
  assert.match(m.text, /Unsubscribe: https:\/\/u\.example\/x\?token=1/);
  assert.match(m.text, /1 Main St/);
  assert.match(m.html, /href="https:\/\/u\.example\/x\?token=1"[^>]*>Unsubscribe</);
  assert.match(m.html, /1 Main St/);
  const store = focWeekEmail({ cutoffAt:'2026-12-21T08:01:00Z', picks:[] }, { address:'Shop, 1 Main St' });
  assert.match(store.text, /Customers get their own unsubscribe link here/);
}
{
  const { newArrivalsEmail } = await import('../scripts/new-arrivals-email.mjs');
  const m = newArrivalsEmail([{ name:'A #1', price:4, url:'https://x/a' }], { unsubscribeUrl:'https://u.example/y', address:'Shop, 1 Main St' });
  assert.match(m.text, /Unsubscribe: https:\/\/u\.example\/y/);
  assert.match(m.html, /href="https:\/\/u\.example\/y"/);
  assert.match(m.html, /1 Main St/);
}
console.log('marketing email unsubscribe footer tests passed');
