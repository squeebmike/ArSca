import assert from 'node:assert/strict';
import fs from 'node:fs';
import { whatnotDesired, whatnotBlankBlocked, addItemsToWhatnotShow, WHATNOT_BLANK_ERROR } from '../scripts/whatnot-sync.mjs';

// Store, 2027-01-01: Avengers #1 blanks went on Whatnot by accident at $5.99
// with no artwork. "Pull the Avengers blanks and build the guard."
const row = (over = {}) => ({ id: 'a', status: 'in_stock', updated_at: 't', data: { name: 'AVENGERS #1 BLANK COVER VARIANT A', sellOnWhatnot: true, quantity: 3, ...over } });
const shape = r => ({ name: r.data.name, price: 5.99, categorySlug: 'comics', year: '2026', photos: [], category: 'Comic' });

assert.equal(whatnotBlankBlocked({ name: 'AVENGERS #1 BLANK COVER VARIANT A' }), true);
assert.equal(whatnotBlankBlocked({ name: 'Sabrina #1 Cvr F Blank Authentix' }), true);
assert.equal(whatnotBlankBlocked({ name: 'X-Men #41 Cover A' }), false, 'a regular comic lists');
assert.equal(whatnotBlankBlocked({ name: 'Blanket Fort #1' }), false, 'whole word only');
assert.equal(whatnotBlankBlocked({ name: 'Avengers #1 Blank', whatnotArtListing: true }), false, 'a blank sold with the store\u2019s art is the one exception');

assert.equal(whatnotDesired(row(), shape(row())).qty, 0, 'a checked blank goes to 0 on Whatnot (never created, existing listing zeroed)');
assert.equal(whatnotDesired(row({ whatnotArtListing: true }), shape(row({ whatnotArtListing: true }))).qty, 3, 'art listing keeps its count');
const comic = row({ name: 'Avengers #1 Cover A' });
assert.equal(whatnotDesired(comic, shape(comic)).qty, 3, 'regular comics unchanged');

// Adding a blank to a show is refused before anything reaches Whatnot.
const calls = [];
const deps = { storeId: 's', rows: async ids => ids.map(id => row()), kvGet: async () => null, kvPut: async () => {}, api: async (...a) => { calls.push(a); return { ok: true, data: {} }; }, shape };
const res = await addItemsToWhatnotShow(['a'], 'show-1', deps, {});
assert.equal(res.results?.[0]?.error || res[0]?.error, WHATNOT_BLANK_ERROR);
assert.equal(calls.length, 0, 'no Whatnot call for a blank');

// Dashboard: the checkbox, bulk actions and add-to-show skip blanks.
const dash = fs.readFileSync(new URL('../scripts/dashboard-app.js', import.meta.url), 'utf8');
assert.match(dash, /function whatnotBlankItem\(/);
assert.equal((dash.match(/whatnotModePatchFor\(document\.getElementById\('edit-whatnot-mode'\)\?\.value, /g) || []).length, 2, 'both edit screens pass the name');
assert.ok((dash.match(/blank cover\(s\) skipped: art requests only/g) || []).length >= 3, 'bulk Whatnot mode, bulk checkbox and add-to-show skip blanks');
console.log('whatnot-blank-guard: blanks never list on Whatnot without art passed');
