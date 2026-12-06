// KEEP THE MIDDLE CLEAR (2026-12-06: "I'm usually in the center ... I'm blocking a lot of the shit from behind me"),
// cameo names that fit in the star, and the Jedi Squirrel's name.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DUNGEON_DEFAULTS } from '../scripts/live-studio-dungeon.mjs';
import * as fp from '../scripts/shed-crawl-fp.mjs';
const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), bg = fs.readFileSync('scripts/shed-background.mjs', 'utf8'), crawl = fs.readFileSync('scripts/shed-crawl-fp.mjs', 'utf8');
assert.equal(DUNGEON_DEFAULTS.hostClear, false, 'off until the host turns it on');
assert.equal(fp.crawlStateFrom({ stats: { dungeon: { floor: 1, pct: 0, phase: 'boss' } }, aside: true }).aside, true);
assert.equal(fp.crawlStateFrom({ stats: { dungeon: { floor: 1, pct: 0, phase: 'boss' } } }).aside, false);
assert.ok(fp.ASIDE > 0.2 && fp.ASIDE < 0.5, 'the boss lands in the right third');
assert.ok(crawl.includes('ang = asideAng(pose, pose.ang + look),'), 'the boss-fight camera turns so the boss is beside the host');
assert.ok(crawl.includes('if (state.aside) turn -= Math.sign(turn || 1) * ASIDE;'), 'an opening chest is beside the host');
assert.ok(bg.includes("settings0.hostClear !== true; bubble.classList.toggle('on'"), 'the green screen bubble is off (it was behind the host)');
assert.ok(ov.includes("id:'mana-top-taunt'") && ov.includes('settings.hostClear===true'), 'the boss line shows at the top, in front');
assert.ok(ov.includes('fitBurst();') && ov.includes('function fitBurst()'), 'long cameo names shrink to fit the star');
assert.ok(ov.includes("'JEDI SQUIRREL!'") && !/SQUIRREL KNIGHT/.test(ov + fs.readFileSync('scripts/live-studio-controls.js', 'utf8') + fs.readFileSync('scripts/live-studio-model.mjs', 'utf8')));
console.log('Live Studio keeps the middle clear, fits cameo names, and calls him Jedi Squirrel: passed');
