import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "make preorders in the website stay open until I upload the cart info" -- then the ordered copies nobody
// has bought stay up (website + eBay), as before. And "Can we make these [OBS links] stay?"
const F = await import('../scripts/foc-preorders.mjs');
const cutoff = '2026-11-30T08:01:00Z', t = d => new Date(Date.parse(cutoff) + d * 3600000);
const week = { status: 'open', customer_cutoff_at: cutoff };
assert.equal(F.cycleOpen(week, t(-1)), true, 'before the deadline');
assert.equal(F.cycleOpen(week, t(5)), true, 'past it, no cart yet: still open');
assert.equal(F.cycleOpenPastDeadline(week, t(5)), true);
assert.equal(F.cycleOpen({ ...week, cart_uploaded_at: '2026-11-30T15:00:00Z' }, t(10)), false, 'the cart is in: closed');
assert.equal(F.cycleOpen({ ...week, cart_uploaded_at: '2026-11-28T15:00:00Z' }, t(-1)), true, 'a cart before the deadline keeps the normal deadline');
assert.equal(F.cycleOpen(week, t(24 * 7 + 1)), false, 'never more than 7 days past it');
assert.equal(F.cycleOpen({ status: 'closed', customer_cutoff_at: cutoff }, t(-1)), false);
assert.equal(F.afterFocCycle(week, t(5)), false, 'no ordered-copies limit while it is still open');
assert.equal(F.afterFocCycle({ ...week, cart_uploaded_at: '2026-11-30T15:00:00Z' }, t(10)), true, 'after the cart: only the ordered copies left');
const src = fs.readFileSync('scripts/foc-preorders.mjs', 'utf8');
assert.ok(!/foc_cycles\([^)]*customer_cutoff_at(?!,cart_uploaded_at)[^)]*\)/.test(src), 'every week read carries cart_uploaded_at');
assert.ok(src.includes("body:JSON.stringify({cart_uploaded_at:new Date().toISOString()})"), 'the cart upload marks the week');
assert.ok(src.includes("'Preorders open until we place our order'"));
assert.ok(fs.readFileSync('supabase/migrations/20261130170000_foc_cycles_cart_uploaded_at.sql', 'utf8').includes('add column if not exists cart_uploaded_at'));
assert.ok(fs.readFileSync('scripts/comic-search.mjs', 'utf8').includes("'foc_cycles.or': '(customer_cutoff_at.gt.\"'"));
assert.ok(fs.readFileSync('scripts/comic-articles.mjs', 'utf8').includes('cycleOpen(s.cycle, now)'));
// OBS links last a year.
const room = fs.readFileSync('scripts/live-studio-room.mjs', 'utf8');
assert.ok(room.includes('export const OVERLAY_LINK_DAYS = 365;') && room.includes('s.tokenExpires = Date.now() + OVERLAY_LINK_DAYS * 24 * 60 * 60 * 1000;'));
console.log('Preorders open until the cart is uploaded; OBS links last a year: passed');
