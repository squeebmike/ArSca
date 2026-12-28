import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../scripts/mtg/deck-lab-draft.mjs';
import {deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Set helper (2026-12-28): open sealed packs (seeded), the best decks from a pool with notes and swaps,
// a set guide, and a pasted card list turned into decks.
const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/draft-tla.json',import.meta.url),'utf8'));
const by=n=>cards.find(c=>c.name===n);

// Grades: removal beats filler, basics are 0, slow card draw ranks below removal.
const lizard=D.draftRating(by('Mongoose Lizard'));
assert(lizard.score>D.draftRating(by('Pretending Poxbearers')).score&&lizard.why.includes('Removal'));
assert.equal(D.draftRating(by('Plains')).score,0);
assert(D.draftRating(by('Waterbending Scroll')).score<D.draftRating(by('Firebending Lesson')).score);
assert.equal(D.draftGrade(4.5),'A');assert.equal(D.draftGrade(1),'F');

// Sealed: N packs of 14, a rare or mythic in each, no repeats within a pack; same box number, same packs.
const a=D.sealedOpen(cards,5,6),b=D.sealedOpen(cards,5,6),c=D.sealedOpen(cards,6,6);
assert.equal(a.packs.length,6);assert(a.packs.every(p=>p.length===14));assert.equal(a.pool.length,84);
assert(a.packs.every(p=>p.some(x=>x.rarity==='rare'||x.rarity==='mythic')));
for(const p of a.packs){const names=p.filter(x=>!/Basic/.test(x.type_line)).map(x=>x.name);assert.equal(new Set(names).size,names.length);}
assert.deepEqual(a.pool.map(x=>x.name),b.pool.map(x=>x.name),'same box number, same packs');
assert.notDeepEqual(a.pool.map(x=>x.name),c.pool.map(x=>x.name));
assert.equal(D.sealedOpen(cards,1,3).pool.length,42);

// Best decks: three options, best first, each 23 spells + 17 lands in its colors, with notes, curve and swaps.
const opts=D.deckOptions(a.pool);
assert.equal(opts.length,3);assert(opts[0].score>=opts[1].score&&opts[1].score>=opts[2].score);
for(const d of opts){
 assert.equal(d.spells.length,23);assert.equal(d.lands.length+Object.values(d.basics).reduce((n,k)=>n+k,0),17);
 if(!d.short)assert(d.spells.every(x=>(x.colors||[]).every(k=>d.colors.includes(k))));
 assert(d.notes.length>=1&&/removal/i.test(d.notes.join(' ')));assert.equal(d.curve.reduce((n,k)=>n+k,0),23);
 assert(/^[A-F][+-]?$/.test(d.grade));assert(d.name.length);
 for(const s of d.swaps){assert(!d.spells.includes(s.in)&&d.spells.includes(s.out)&&s.note);}
}
assert.notDeepEqual(opts[0].colors,opts[1].colors);
// A deck list loads in Deck Lab with exact printings.
const E=new Function(deckLabEngineSource+'return Engine;')(),parsed=E.parse(D.draftDeckText(opts[0]));
assert.equal(parsed.errors.length,0);assert.equal(parsed.entries.reduce((n,x)=>n+x.quantity,0),40);assert(parsed.entries.some(x=>x.set==='tla'&&x.collector));

// Set guide: ranked color pairs with key commons/uncommons, best commons per color, bombs, instant-speed cards to watch.
const g=D.setGuide(cards);
assert.equal(g.pairs.length,10);assert(g.pairs[0].score>=g.pairs[9].score);assert(g.pairs.every(p=>p.key.length&&p.key.every(k=>k.rarity==='common'||k.rarity==='uncommon')));
for(const x of ['W','U','B','R','G'])assert(g.commons[x].length&&g.commons[x].every(k=>k.rarity==='common'&&k.colors.length===1&&k.colors[0]===x));
assert(g.bombs.length&&g.bombs.every(k=>k.rarity==='rare'||k.rarity==='mythic'));
assert(g.watch.length&&g.watch.every(w=>/Instant|Flash/.test(w.card.type_line+' '+(w.card.keywords||[]).join(' '))&&w.kind));

// Pasted cards: counts in either form, set codes ignored, unknown names reported.
const r=D.parsePool("2 Mongoose Lizard\nSokka's Haiku x2\n1 Firebending Lesson (TLA) 12\n\nSideboard\nNot A Card",cards);
assert.equal(r.pool.length,5);assert.deepEqual(r.missing,[{name:'Not A Card',n:1}]);
assert.equal(new Set(r.pool.map(x=>x.draftId)).size,5,'each copy is its own card');
const pasted=D.parsePool(a.pool.map(x=>'1 '+x.name).join('\n'),cards);assert.equal(pasted.pool.length,84);
assert.deepEqual(D.deckOptions(pasted.pool)[0].colors,opts[0].colors,'pasting the same cards finds the same best deck');

// No Math.random in the helper; the page carries the panel.
assert(!/Math\.random/.test(fs.readFileSync(new URL('../scripts/mtg/deck-lab-draft.mjs',import.meta.url),'utf8')));
for(const id of ['dl-draft-go','dl-draft-guide','dl-draft-find','dl-draft-paste','dl-draft-count'])assert(deckLabClient.includes(id),id);
assert(deckLabClient.includes('function setGuide')&&deckLabClient.includes('function sealedOpen'));
console.log('deck lab set helper ok');
