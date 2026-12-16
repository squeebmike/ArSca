// A book with no cover art yet gets its own "cover art coming soon" picture (title, cover letter, ratio and artist),
// saved on the book; listings use it until the real art arrives, and the cover swap then puts the art on eBay.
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

const { focSoonParts, focSoonMissing } = new Function(grab(dash, 'focSoonParts') + grab(dash, 'focSoonMissing') + '\nreturn { focSoonParts, focSoonMissing };')();
assert.deepEqual(focSoonParts('Ultimate Spider-Man', '24', 'CVR D INC 1:100 Mark Spears Virgin', 'Mark Spears'),
  { title: 'Ultimate Spider-Man #24', letter: 'D', detail: '1:100 Mark Spears Virgin' });
assert.deepEqual(focSoonParts('Absolute Batman #3', '3', 'CVR B Jim Lee Var', 'Jim Lee'),
  { title: 'Absolute Batman #3', letter: 'B', detail: 'Jim Lee Variant' });
assert.deepEqual(focSoonParts('Saga', '', 'Foil edition', 'Fiona Staples'), { title: 'Saga', letter: '', detail: 'Foil edition Fiona Staples' });
assert.deepEqual(focSoonMissing([{ eligible: true, imageUrl: '' }, { eligible: true, imageUrl: 'x' }, { eligible: true, comingSoonUrl: 'y' }, { eligible: false }]).length, 1);
for (const fn of ['makeFocComingSoonForGroup', 'makeFocComingSoonForSingle'])
  assert.match(dash, new RegExp('window\\.' + fn + '=' + fn + ';'), fn + ' must be on window for its button');
assert.match(dash, /var thumbUrl=c\.imageUrl\|\|c\.comingSoonUrl\|\|/, 'the book\'s own picture shows before another cover\'s art');

// Worker: only this store's own uploads are accepted, and the save is read back.
const save = worker.slice(worker.indexOf("url.pathname === '/foc/ebay/coming-soon-image'"), worker.indexOf("url.pathname === '/foc/ebay/rebuild-listing'"));
assert.match(save, /requireStoreUser\(request, env, storeId, \['owner','admin'\]\)/);
assert.match(save, /imageUrl\.startsWith\(`\$\{url\.origin\}\/inventory\/photo\/inventory-photos\/\$\{storeId\}\/`\)/);
assert.match(save, /if \(back !== imageUrl\)/);
const { focBookComingSoonImage } = new Function(grab(worker, 'focBookComingSoonImage') + '\nreturn { focBookComingSoonImage };')();
assert.equal(focBookComingSoonImage({ flags: { comingSoonImageUrl: 'https://w.example/inventory/photo/inventory-photos/s/1.jpg' } }), 'https://w.example/inventory/photo/inventory-photos/s/1.jpg');
assert.equal(focBookComingSoonImage({ flags: { comingSoonImageUrl: 'https://evil.example/x.jpg' } }), '');
assert.equal(focBookComingSoonImage({}), '');

// Every way a book gets listed uses it when there is no art, and marks it for the swap.
assert.match(worker, /v\.imageUrl = bySkuId\.get\(v\.skuId\)\?\.comingSoonUrl \|\| FOC_COVER_COMING_SOON_URL; v\.coverPending = true;/);
assert.match(worker, /imageUrl: sku\.cover_image_url \|\| focBookComingSoonImage\(sku\) \|\| undefined,/);
assert.match(worker, /!sku\.cover_image_url && focBookComingSoonImage\(sku\) \? \{ focCoverPending: true \}/);
assert.match(worker, /const image = sku\.cover_image_url \|\| focBookComingSoonImage\(sku\) \|\| FOC_COVER_COMING_SOON_URL;/);
// The swap puts real art on single listings too, not only on multi-cover ones.
assert.match(worker, /else if \(rest\.ebaySku && rest\.ebayApiSystem !== 'trading'\) singles\.push/);
assert.match(grab(worker, 'focSwapSingleListingPhoto'), /imageUrls: \[imageUrl\]/);
// The store's green and purple, with the logo on top (served by the Worker with open CORS so the canvas can upload).
const draw = grab(dash, 'drawFocComingSoon');
assert.match(draw, /lime='#b4f03c',purple='#9b1fd1'/);
assert.match(draw, /ctx\.drawImage\(logo,/);
assert.match(dash, /img\.crossOrigin='anonymous';[^\n]*\/foc\/mana-pocket-logo\.webp/);
assert.match(worker, /url\.pathname === '\/foc\/mana-pocket-logo\.webp'[\s\S]{0,300}'Access-Control-Allow-Origin': '\*'/);
const { MANA_POCKET_LOGO_WEBP_BASE64 } = await import('../scripts/mana-pocket-logo.mjs');
assert.equal(Buffer.from(MANA_POCKET_LOGO_WEBP_BASE64, 'base64').subarray(8, 12).toString(), 'WEBP');
console.log('foc-coming-soon-picture ok');
