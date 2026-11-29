import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-29: "I can't see the bottom part where it says confirm" -- the Stripe QR window scrolls and keeps
// PAYMENT RECEIVED / CANCEL pinned at the bottom on a short screen.
const html = fs.readFileSync('dashboard.html', 'utf8');
assert.ok(/#stripe-qr-modal \{[^}]*overflow-y:auto/.test(html), 'the window scrolls');
assert.ok(/\.sqr-card \{[^}]*max-height:calc\(100dvh - 24px\)[^}]*overflow-y:auto/.test(html), 'the card fits the screen');
assert.ok(/\.sqr-btn-row \{[^}]*position:sticky; bottom:0/.test(html), 'the buttons stay pinned');
assert.ok(/\.sqr-qr-wrap \{ width:min\(260px, 38dvh\)/.test(html), 'the QR shrinks on short screens');
console.log('Stripe QR window: PAYMENT RECEIVED always reachable: passed');
