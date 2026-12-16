import assert from 'node:assert/strict';
import fs from 'node:fs';
import {extraComicAspects,comicCharacters,comicFormat} from '../scripts/ebay-comic-aspects.mjs';
// Character, Universe, Genre and Format come only from the book's own title, series and publisher.
assert.deepEqual(extraComicAspects({title:'The Amazing Spider-Man #1009',publisher:'Marvel',priceCents:499}),{Character:['Spider-Man'],Universe:'Marvel Universe',Genre:'Superheroes',Format:'Single Issue'});
assert.deepEqual(comicCharacters('Detective Comics #1100'),['Batman']);
assert.deepEqual(comicCharacters('Action Comics #1090'),['Superman']);
assert.deepEqual(comicCharacters('Star Wars: Darth Vader #5'),['Star Wars','Darth Vader']);
assert.equal(extraComicAspects({title:'Star Wars: Darth Vader #5',publisher:'Marvel',priceCents:499}).Genre,'Science Fiction');
assert.deepEqual(comicCharacters('Storm Watch #3'),[],'"Storm" inside a different title is not the X-Men character');
assert.deepEqual(comicCharacters('Something Else #2'),[]);
assert.equal(comicFormat('Adventure Time Compendium Vol. 4',4999),'Graphic Novel');
assert.equal(comicFormat('Batman Vol. 1 TP',1799),'Graphic Novel');
assert.equal(comicFormat('Absolute Batman Deluxe HC',4999),'Hardcover');
assert.deepEqual(extraComicAspects({title:'Nothing Known',publisher:'Indie'}),{});
// The FOC presale defaults send them alongside the existing item specifics; review-screen edits still win.
const worker=fs.readFileSync('cloudflare-worker-full.js','utf8');
assert.match(worker,/import \{ extraComicAspects \} from '\.\/scripts\/ebay-comic-aspects\.mjs';/);
assert.match(worker,/\.\.\.extraComicAspects\(\{ title: baseTitle, seriesTitle, publisher: sku\.publisher \|\| '', priceCents \}\),\n      \};/);
console.log('eBay comic aspects ok');
