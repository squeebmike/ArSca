import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../scripts/mtg/deck-lab-draft.mjs';
import {deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
// Draft helper (2026-12-28): seeded packs, grades with reasons, bot drafters, and a 40-card deck from the picks.
const cards=JSON.parse(fs.readFileSync(new URL('./fixtures/mtg/draft-tla.json',import.meta.url),'utf8'));
const by=n=>cards.find(c=>c.name===n);

// Grades: removal beats filler, basics are 0, reasons come with the grade.
const lizard=D.draftRating(by('Mongoose Lizard')),poxbearers=D.draftRating(by('Pretending Poxbearers'));
assert(lizard.score>poxbearers.score&&lizard.why.includes('Removal'));
assert.equal(D.draftRating(by('Plains')).score,0);
assert.equal(D.draftGrade(4.5),'A');assert.equal(D.draftGrade(1),'F');

// Packs: 14 cards, one rare or mythic, no repeated card except by chance in the land slot; same seed, same packs.
const run=seed=>{const d=D.draftNew(cards,seed);D.draftOpenRound(d);return d;};
const a=run(5),b=run(5),c=run(6);
assert.equal(a.packs.length,8);assert(a.packs.every(p=>p.length===14));
assert(a.packs.every(p=>p.filter(x=>x.rarity==='rare'||x.rarity==='mythic').length>=1));
assert.deepEqual(a.packs.map(p=>p.map(x=>x.name)),b.packs.map(p=>p.map(x=>x.name)),'same draft number, same packs');
assert.notDeepEqual(a.packs[0].map(x=>x.name),c.packs[0].map(x=>x.name));
for(const p of a.packs){const names=p.filter(x=>!/Basic/.test(x.type_line)).map(x=>x.name);assert.equal(new Set(names).size,names.length,'no duplicates in a pack');}

// A whole draft: 42 picks each, passing; taking a card not in your pack is refused.
assert.throws(()=>D.draftTake(a,'nope'),/not in your pack/);
let picks=0;while(true){const best=a.packs[0].map(x=>({x,s:D.draftPickScore(x,a.pools[0])})).sort((p,q)=>q.s.score-p.s.score)[0];picks++;if(!D.draftTake(a,best.x.draftId))break;}
assert.equal(picks,42);assert(D.draftDone(a));assert(a.pools.every(p=>p.length===42));
// Packs really pass: the 2nd pick of pack 1 comes from the seat on your right (pack 1 passes left).
{const d=run(9),second=d.packs[7].map(x=>x.draftId);D.draftTake(d,d.packs[0][0].draftId);assert(d.packs[0].every(x=>second.includes(x.draftId)));}

// Colors settle: late picks favor your two colors.
const {top}=D.draftColors(a.pools[0]);assert.equal(top.length,2);
const lastPicks=a.pools[0].slice(28).filter(x=>!/Land/.test(x.type_line)&&(x.colors||[]).length);
assert(lastPicks.filter(x=>x.colors.every(k=>top.includes(k))).length>=lastPicks.length*0.6,'late picks stay in your colors');

// The deck: 23 spells in at most two colors, 17 lands, at least 13 creatures, list loads in Deck Lab.
const deck=D.draftBuild(a.pools[0]);
assert.equal(deck.spells.length,23);assert(deck.colors.length<=2);
assert(deck.spells.every(x=>(x.colors||[]).every(k=>deck.colors.includes(k))));
assert.equal(deck.lands.length+Object.values(deck.basics).reduce((n,k)=>n+k,0),17);
{const inColor=a.pools[0].filter(x=>/Creature/.test(x.type_line)&&(x.colors||[]).every(k=>deck.colors.includes(k))).length;assert(deck.spells.filter(x=>/Creature/.test(x.type_line)).length>=Math.min(13,inColor),'as many creatures as the colors allow, up to 13');}
assert(D.draftRating(by('Waterbending Scroll')).score<D.draftRating(by('Firebending Lesson')).score,'slow draw ranks below removal');
const text=D.draftDeckText(deck),E=new Function(deckLabEngineSource+'return Engine;')();
const parsed=E.parse(text);assert.equal(parsed.errors.length,0);assert.equal(parsed.entries.reduce((n,x)=>n+x.quantity,0),40);
assert(parsed.entries.some(x=>x.set==='tla'&&x.collector),'exact printings');
// Bots build decks too, in different colors.
assert(new Set(a.pools.slice(1).map(p=>D.draftBuild(p).colors.join(''))).size>=3);
// No Math.random in the draft code; the page carries the draft panel.
assert(!/Math\.random/.test(fs.readFileSync(new URL('../scripts/mtg/deck-lab-draft.mjs',import.meta.url),'utf8')));
assert(deckLabClient.includes('dl-draft-go')&&deckLabClient.includes('function draftTake'));
console.log('deck lab draft ok');
