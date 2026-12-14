import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { articleForItem, topicArticles, articleLinksHtml, articleSubject } from '../scripts/article-links.mjs';
import { renderArticleList } from '../scripts/comic-articles.mjs';
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const arts = [
  { slug:'pokemon-mega', title:'Mega Evolution: Lucario and Gardevoir Make a Pretty Good Entrance', publishedAt:'2026-10-01' },
  { slug:'pokemon-phantasmal', title:'Phantasmal Flames: Charizard Gets Your Attention. What Else Keeps It?', publishedAt:'2026-11-01' },
  { slug:'mtg-trek', title:'MTG Star Trek: Set Checklists, Products and the Treatments', publishedAt:'2026-12-01' },
  { slug:'pokemon-delta', title:'Pokémon Delta Reign: The English Card List', publishedAt:'2026-12-02' },
  { slug:'canary', title:'Absolute Black Canary #1: Dinah Goes to Bangkok', books:['Absolute Black Canary #1'], publishedAt:'2026-12-03' },
];
assert.equal(articleSubject(arts[2]), 'star trek');
assert.equal(articleSubject(arts[3]), 'delta reign');
assert.equal(articleForItem({ categorySlug:'pokemon', set:'Mega Evolution—Phantasmal Flames', name:'Charizard ex' }, arts)?.slug, 'pokemon-phantasmal', 'longest matching set wins');
assert.equal(articleForItem({ categorySlug:'pokemon', set:'Mega Evolution', name:'Mega Gardevoir ex' }, arts)?.slug, 'pokemon-mega');
assert.equal(articleForItem({ categorySlug:'mtg', set:'Star Trek', name:'Spock' }, arts)?.slug, 'mtg-trek');
assert.equal(articleForItem({ categorySlug:'pokemon', set:'Star Trek', name:'x' }, arts), null, 'topic must match');
assert.equal(articleForItem({ categorySlug:'comics', name:'Absolute Black Canary #1 Cover B' }, arts)?.slug, 'canary');
assert.equal(articleForItem({ categorySlug:'comics', name:'Absolute Black Canary #2' }, arts), null);
assert.equal(articleForItem({ categorySlug:'collectibles', name:'Star Trek mug' }, arts), null);
assert.deepEqual(topicArticles(arts, 'pokemon', 2).map(a => a.slug), ['pokemon-mega','pokemon-phantasmal']);
assert.deepEqual(topicArticles(arts, 'collectibles'), []);
const html = articleLinksHtml([arts[2]], esc, 'Read about this set');
assert.match(html, /href="\/articles\/mtg-trek"/); assert.match(html, /Read about this set/);
assert.equal(articleLinksHtml([], esc), '');
// Index: chips with counts, newest row, capped groups with see-all.
const many = Array.from({ length: 8 }, (_, i) => ({ slug:`pokemon-set-${i}`, title:`Pokémon Set ${i}: x`, publishedAt:`2026-1${i%3}-01` }));
const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { document: d } = parseHTML(renderArticleList(many, { esc, pageShell: p => p.bodyHtml }));
assert.equal(d.querySelectorAll('#articles-newest .mp-art-card').length, 3);
assert.equal(d.querySelectorAll('#articles-pokemon .mp-art-card').length, 6);
assert.ok(d.querySelector('#articles-pokemon a[href="/articles?topic=pokemon"]'));
assert.match(d.querySelector('.mp-index-chips a[aria-current]').textContent, /All\s*8/);
const worker = (await import('node:fs')).readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.match(worker, /articleForItem\(item,articles\)/);
assert.match(worker, /topicArticles\(articles,slug,3\)/);
console.log('article links ok');
