import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "Price sync on mobile I can't see.. won't scroll" -- on a phone the window scrolls, the buttons sit two to
// a row, and UPDATE SELECTED is pinned at the bottom of the screen (clear of the HELP bubble).
const html = fs.readFileSync('dashboard.html', 'utf8');
assert.ok(html.includes('<div class="psm-btns" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">'));
assert.ok(/#price-sync-modal \.modal\{display:block!important;max-height:calc\(100dvh - 16px\)!important;overflow-y:auto/.test(html));
assert.ok(html.includes('#price-sync-modal .psm-btns{display:grid!important;grid-template-columns:1fr 1fr;gap:6px}'));
assert.ok(html.includes('#price-sync-apply-btn{position:fixed;left:16px;right:104px;bottom:14px;'));
console.log('Price sync on a phone: scrolls, buttons fit, UPDATE SELECTED pinned: passed');
