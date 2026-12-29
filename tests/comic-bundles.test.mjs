import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-12-02: "Say if I want to do cover A, B, and C, will it actually say all the information on it?" -- received books
// keep their details in focComicDetail (404 of 460), which bundles never read; three covers of one issue were named
// "Series #25 (3-issue run)"; eBay listed only the books' raw names.
const app = fs.readFileSync('scripts/dashboard-app.js', 'utf8');
const grab = n => { const i = app.indexOf(n); assert.ok(i >= 0, n); return app.slice(i, app.indexOf('\n}\n', i) + 2); };
const fns = new Function('qplCategoryKey', ['function bundleComicDetail(', 'function comicBundleName(', 'function bundleCoverLabel(', 'function withBundleWord(', 'function comicBundleDescription(', 'function suggestBundleName(', 'function buildBundleComicMetadata('].map(grab).join('\n') + app.match(/const BUNDLE_COVER_FILLER = [^\n]*\n/)[0]
  + 'return { comicBundleName, comicBundleDescription, suggestBundleName, buildBundleComicMetadata, withBundleWord, bundleCoverLabel };')(c => /comic/i.test(c) ? 'comic' : 'other');
const foc = (letter, rest, coverArtist) => ({ category: 'Comic', name: `ABSOLUTE BATMAN #25 CVR ${letter} ${rest.toUpperCase()} -- Cvr ${letter} ${rest}`, variant: `Cvr ${letter} ${rest}`, issue: '25', publisher: 'DC Comics',
  raw: { focComicDetail: { number: '25', seriesName: '', publisher: 'DC Comics', writers: ['Scott Snyder'], artists: ['Nick Dragotta'], coverArtists: [coverArtist],
    description: 'ABSOLUTE BATMAN CELEBRATES 25 ISSUES! All the villains. All the heroes.' } } });
const abc = [foc('A', 'Nick Dragotta Gatefold Triptych', 'Nick Dragotta'), foc('B', 'J Scott Campbell Card Stock', 'J. Scott Campbell'), foc('C', 'Greg Capullo Card Stock', 'Greg Capullo')];

assert.equal(fns.suggestBundleName(abc), 'ABSOLUTE BATMAN #25 BUNDLE -- CVR A DRAGOTTA, CVR B CAMPBELL, CVR C CAPULLO (3 COVERS)', 'says BUNDLE, and every cover by letter and artist (2026-12-03)');
// No cover artist on record: the artist from the name; foil / ratio kept.
const noArt = [{ category: 'Comic', name: 'ABSOLUTE BATMAN #25 CVR L CLAY MANN & NICK DRAGOTTA FOIL VAR -- Cvr L', issue: '25' }, { category: 'Comic', name: 'ABSOLUTE BATMAN #25 CVR J INC 1:25 RATIO RICCARDI CARD STOCK VAR', issue: '25' }];
assert.equal(fns.suggestBundleName(noArt), 'ABSOLUTE BATMAN #25 BUNDLE -- CVR J RICCARDI 1:25, CVR L DRAGOTTA FOIL (2 COVERS)');
assert.equal(fns.withBundleWord('ABSOLUTE BATMAN #25 NICK DRAGOTTA CONNECTING -- COMPLETE 3-COVER SET'), 'ABSOLUTE BATMAN #25 NICK DRAGOTTA CONNECTING BUNDLE -- COMPLETE 3-COVER SET', 'BUNDLE early, so a cut-short title still says it');
assert.equal(fns.withBundleWord('Spider-Man Lot'), 'Spider-Man Lot BUNDLE');
assert.equal(fns.withBundleWord('Venom #1-#3 BUNDLE (3-issue run)'), 'Venom #1-#3 BUNDLE (3-issue run)', 'never twice');
const text = fns.comicBundleDescription(abc);
assert.match(text, /^3 books in this bundle \(ABSOLUTE BATMAN #25\):/, 'the phrase Whatnot looks for, so the books aren\'t listed twice');
assert.match(text, /- ABSOLUTE BATMAN #25 CVR A NICK DRAGOTTA GATEFOLD TRIPTYCH\n- ABSOLUTE BATMAN #25 CVR B J SCOTT CAMPBELL CARD STOCK\n- ABSOLUTE BATMAN #25 CVR C GREG CAPULLO CARD STOCK/, 'every book, its clean name');
assert.match(text, /Covers by Nick Dragotta, J\. Scott Campbell, Greg Capullo\. Written by Scott Snyder\. Art by Nick Dragotta\. Published by DC Comics\./);
assert.equal(text.split('CELEBRATES 25 ISSUES').length, 2, 'the story once, not three times');
assert.match(text, /All 3 books ship together\.$/);
const meta = fns.buildBundleComicMetadata(abc);
assert.equal(meta.seriesName, 'ABSOLUTE BATMAN'); assert.equal(meta.number, '25');
assert.deepEqual(meta.coverArtists, ['Nick Dragotta', 'J. Scott Campbell', 'Greg Capullo']);
assert.deepEqual(meta.writers, ['Scott Snyder']);
assert.equal(meta.description.split('CELEBRATES').length, 2, 'the website shows the synopsis once');
// A run of issues still reads as a run, with a story for each.
const run = [1, 2, 3].map(n => ({ category: 'Comic', name: `VENOM #${n}`, comicMetadata: { series: 'Venom', issueNumber: String(n), description: 'Story ' + n } }));
assert.equal(fns.suggestBundleName(run), 'Venom #1–#3 BUNDLE (3-issue run)');
assert.match(fns.comicBundleDescription(run), /VENOM #1: Story 1\n\nVENOM #2: Story 2/);
// Mixed bundle: the old name.
assert.equal(fns.suggestBundleName([abc[0], { category: 'Pokemon', name: 'Pikachu' }]), 'Bundle of 2 Items');

// Every comic bundle gets that description; REFRESH BUNDLE INFO writes it on an older one; eBay lists it.
assert.equal(app.split("const description = extra.description || (").length, 3, 'both bundle makers');
assert.ok(app.includes("const description = !String(container.description || '').trim() && members.every(i => qplCategoryKey(i.category) === 'comic') ? comicBundleDescription(members) : '';"));
assert.ok(app.includes("? (bundleText ? bundleText + (/ship together/i.test(bundleText) ? '' : '\\n\\nAll items in this lot ship together.')"));
// Every bundle maker puts BUNDLE in the name; several of the same bundle at once; inventory cards can be ticked.
assert.equal(app.split('  name = withBundleWord(name);').length, 3, 'both bundle makers');
assert.ok(app.includes('<input id="bb-count" class="tsi" type="number" min="1"') && app.includes('const containerId = await createInventoryBundleSets(sets, name, price);'));
assert.ok(app.includes(`onchange="invBulkCheckboxChanged(this);this.closest('.inv-card')?.classList.toggle('inv-selected',this.checked)"`), 'card view checkboxes');
const html = fs.readFileSync('dashboard.html', 'utf8');
assert.ok(html.includes('#inv-bulk-bar{display:flex;position:fixed;left:0;right:0;bottom:0;'), 'the bulk bar stays on screen');
// Show picker: auction at the item's own price.
assert.ok(app.includes('value="full"') && app.includes('...(bin ? { bin:true } : startAt ? { startAt } : full ? { full:true } : {})'));
assert.ok(html.includes("onclick=\"addSelectedToWhatnotShowPicker('full')\""));
assert.ok(fs.readFileSync('cloudflare-worker-full.js', 'utf8').includes(": parsed.data?.full === true ? { percent: 100, min: 1 } : auctionRuleFrom(deps.listingSettings)"));
console.log('Comic bundles (covers A, B, C) say every cover, who drew it, the creators and the story: passed');
