import fs from 'node:fs';
import assert from 'node:assert/strict';
import { parseChestLoad, isGiveawayChest } from '../scripts/live-studio-dungeon.mjs';
import { cleanSetupPlan, setupSettings } from '../scripts/dungeon-setups.mjs';
// 2026-11-30: "givys loaded in the dungeon show -- do they take out of stock?" They didn't: a loaded chest only had the
// book's title. Now the chest keeps the book's inventory id, and a giveaway chest records it as a $0 giveaway when it opens.
const ID = 'e1743342-eac7-406c-a817-fc95a41f4864';
assert.ok(isGiveawayChest('FREE GIVEAWAY: JEAN GREY #1') && isGiveawayChest('Givy for followers') && isGiveawayChest('free book!'));
assert.ok(!isGiveawayChest('$1 START: ROBIN HOOD #1 1:7 RATIO'), 'a $1 start is a sale, not a giveaway');
const [c] = parseChestLoad(JSON.stringify([{ id: 'ab1', t: 'FREE GIVEAWAY: JEAN GREY #1', i: { title: 'Jean Grey #1', image: '', price: 4.99, id: ID } }]));
assert.equal(c.i.id, ID, 'the chest keeps its book');
assert.equal(parseChestLoad(JSON.stringify([{ id: 'ab1', t: 'x', i: { title: 'y', id: 'not-a-uuid' } }]))[0].i.id, undefined);
const plan = cleanSetupPlan({ floors: [{ floor: 2, chests: [{ t: 'FREE GIVEAWAY: JEAN GREY #1', i: { title: 'Jean Grey #1', price: 4.99, id: ID } }] }] });
assert.equal(plan.floors[0].chests[0].i.id, ID, 'a saved setup keeps the book');
assert.equal(JSON.parse(setupSettings(plan).chestLoad)[0].i.id, ID, 'LOAD carries it into the studio');
const room = fs.readFileSync('scripts/live-studio-room.mjs', 'utf8'), api = fs.readFileSync('scripts/live-studio-api.mjs', 'utf8'), wn = fs.readFileSync('scripts/whatnot-api.mjs', 'utf8'), w = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
assert.ok(room.includes('if (load.i?.id && isGiveawayChest(load.t)) this.chestGiveItem ='));
assert.ok(room.includes('...(gi ? { chestGiveItem: gi } : {})'));
assert.ok(api.includes('const withChest = async r => { await giveChest(r);'));
assert.ok(wn.includes('deps.chestGiveaway(storeId, r.chestGiveItem)'));
assert.ok(w.includes("salePrice: 0, quantitySold: 1, giveaway: true") && w.includes("externalRef: 'chest-giveaway:'"), 'once per chest per week');
assert.equal((w.match(/chestGiveaway: \(storeId, g\) => recordChestGiveaway\(env, ctx, storeId, g\)/g) || []).length, 2, 'both the remote and the Whatnot webhook');
console.log('Loaded giveaway chests come out of stock at $0: passed');
