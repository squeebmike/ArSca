import assert from 'node:assert/strict';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
import {polishClient} from '../scripts/mtg/deck-lab-polish.mjs';
new Function(deckLabClient);
const html=deckLabBody();
for(const id of ['dl-autopay','dl-autopass','dl-zoom','dl-banner'])assert(html.includes('id="'+id+'"'),id);
assert(deckLabClient.endsWith(polishClient),'polish runs last, after the table tools');
// Auto-pass never acts on a real choice: it stops when a card is playable, and only runs vs the practice opponent.
assert.match(polishClient,/if\(mine\.hand\.some\(c=>canPlay\(c,0,'hand'\)\)\)return null;/);
assert.match(polishClient,/s\.mode!=='bot'/);
// Undo pauses auto-pass until the player acts again.
assert.match(polishClient,/#dl-undo'\)\)autoHold=true/);
// One-tap casting goes through the same confirmCast checks (payment, target, still playable).
assert.match(deckLabClient,/autoPayOn\(\)&&\(!\['damage','pump'\]\.includes\(intent\.kind\)\|\|target\)\)\{confirmCast\(\);return;\}/);
console.log('deck-lab polish ok');
