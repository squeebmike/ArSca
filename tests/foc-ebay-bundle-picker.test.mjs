// The FOC group listing's bundle option: covers picked with IN BUNDLE (ratio covers start unticked), a
// "Cover Bundle (A, B & D, 3 Books)" name, a price that follows the covers less DISCOUNT %, and a one-click image.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dash = fs.readFileSync('scripts/foc-dashboard.js', 'utf8');
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
const grab = (src, name) => {
  const start = src.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name + ' must exist');
  let depth = 0, i = src.indexOf('{', start);
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
};

const { focBundleLetter, focBundleLabelFor, focBundlePriceFor } = new Function(
  [grab(dash, 'focBundleLetter'), grab(dash, 'focBundleLabelFor'), grab(dash, 'focBundlePriceFor')].join('\n') +
  '\nreturn { focBundleLetter, focBundleLabelFor, focBundlePriceFor };')();

assert.equal(focBundleLetter('Cover A Mark Brooks'), 'A');
assert.equal(focBundleLabelFor([{ variantLabel: 'Cover A' }, { variantLabel: 'Cover B Variant' }, { variantLabel: 'Cover D 1:25' }]), 'Cover Bundle (A, B & D, 3 Books)');
assert.equal(focBundleLabelFor([{ variantLabel: 'Cover A' }, { variantLabel: 'Cover C' }]), 'Cover Bundle (A & C, 2 Books)');
assert.equal(focBundleLabelFor([{ variantLabel: 'Cover A' }, { variantLabel: 'Foil edition' }]), 'All Covers Bundle (2 Books)');

// 4 x $4.99 = $19.96, 10% off = $17.96 -> $17.99. No covers priced -> no price.
assert.equal(focBundlePriceFor([4.99, 4.99, 4.99, 4.99], 10), 17.99);
assert.equal(focBundlePriceFor([5.99, 6.99], 0), 12.99);
assert.equal(focBundlePriceFor([3.99, 4.99], 15), 7.99);
assert.equal(focBundlePriceFor([0, 0], 10), 0);
assert.equal(focBundlePriceFor([0.5, 0.4], 10), 0.81);

// Wiring: ratio covers start out of the bundle, the % is remembered, typing a price stops it following,
// and the inline handlers can reach the functions.
assert.match(dash, /data-eb-bundle-cb=/);
assert.match(dash, /localStorage\.setItem\('focBundleDiscountPct'/);
assert.match(dash, /id="foc-eb-grp-bundle-price"[^>]*oninput="this\.dataset\.edited=/);
assert.match(dash, /bundle=\{\s*included:true,\s*skuIds:focBundlePickedIds\(\)/);
for (const fn of ['makeFocBundleImage', 'focBundleRefreshLabel', 'focBundleRefreshPrice', 'focBundleSaveDiscount'])
  assert.match(dash, new RegExp('window\\.' + fn + '=' + fn + ';'), fn + ' must be on window for its inline handler');

// Worker: only listed covers can be in the bundle, two or more, else every listed cover.
assert.match(worker, /const memberSkuIds = pickedIds\.length >= 2 \? pickedIds : listedIds;/);
assert.match(worker, /focBundleSkuIds: v\.skuId \? undefined : \(v\.memberSkuIds \|\|/);
const { focBundleDefaultLabel } = new Function(grab(worker, 'focBundleDefaultLabel') + '\nreturn { focBundleDefaultLabel };')();
assert.equal(focBundleDefaultLabel(['Cover A', 'Cover B', 'Cover D']), 'Cover Bundle (A, B & D, 3 Books)');
// Lunar's labels say "Cvr A Nick Dragotta" (store, 2026-12-19): read as cover A, same as "Cover A".
assert.equal(focBundleLetter('Cvr A Nick Dragotta'), 'A');
assert.equal(focBundleLetter('Cvr D 1:25 Dike Ruan'), 'D');
assert.equal(focBundleLabelFor([{ variantLabel: 'Cvr A Nick Dragotta' }, { variantLabel: 'Cvr B Dike Ruan Card Stock' }, { variantLabel: 'Cvr E Nick Dragotta Foil' }]), 'Cover Bundle (A, B & E, 3 Books)');
assert.equal(focBundleDefaultLabel(['Cvr A Nick Dragotta', 'Cvr C Gabriele Dell Otto']), 'Cover Bundle (A & C, 2 Books)');
// Covers on our own server load straight (the relay can't fetch its own server); others go through the relay.
const { focBundleImageUrl } = new Function('WORKER', [grab(dash, 'focBundleOwnHost'), grab(dash, 'focBundleImageUrl')].join('\n') + '\nreturn { focBundleImageUrl };')('https://still-resonance-4f87.swarnerauto.workers.dev');
assert.equal(focBundleImageUrl('https://still-resonance-4f87.swarnerauto.workers.dev/foc/lunar-cover/1226DC0012.jpg'), 'https://still-resonance-4f87.swarnerauto.workers.dev/foc/lunar-cover/1226DC0012.jpg');
assert.match(focBundleImageUrl('https://images.penguinrandomhouse.com/cover/x'), /\/card-image\?url=https%3A%2F%2Fimages\.penguinrandomhouse\.com/);
assert.match(dash, /if\(!img&&first!==url&&\/\^https:\/i\.test\(url\)\)img=await focLoadOneImage\(url\);/, 'falls back to loading straight');
assert.match(dash, /focLoadCoverImage\(c\.imageUrl\|\|c\.comingSoonUrl\|\|focGenericComingSoonUrl\(\)\)/);
assert.match(dash, /function focGenericComingSoonUrl\(\)\{[^\n]*\/foc\/cover-coming-soon\.jpg/);
assert.match(dash, /while\(fs>18&&g\.measureText\(cap\)\.width>cw\)/, 'labels shrink to fit under their cover');
console.log('foc-ebay-bundle-picker ok');
