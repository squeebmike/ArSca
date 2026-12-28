import assert from 'node:assert/strict';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
import {polishClient} from '../scripts/mtg/deck-lab-polish.mjs';
new Function(deckLabClient);
const html=deckLabBody();
for(const id of ['dl-autopay','dl-autopass','dl-zoom','dl-banner'])assert(html.includes('id="'+id+'"'),id);
assert(deckLabClient.endsWith(polishClient),'polish runs last, after the table tools');
// Auto-pass never acts on a real choice: it stops when a card is playable (an instant only when a spell is on the
// stack, in combat or in your main phase), and only runs vs the practice opponent.
assert.match(polishClient,/const playable=mine\.hand\.filter\(c=>canPlay\(c,ME,'hand'\)\|\|Engine\.support\(c\)\.pitch&&canPlay\(c,ME,'hand',\{alt:'pitch'\}\)\);/);
assert.match(polishClient,/s\.stack\.length\|\|\['attack-priority','block-priority','first-strike-priority'\]\.includes\(s\.phase\)\|\|s\.active===ME&&\['main1','main2'\]\.includes\(s\.phase\)/);
assert.match(polishClient,/!\['bot','remote-rules'\]\.includes\(s\.mode\)/,'auto-pass vs the bot and in online rules rooms, never at the freeform table');
// Undo pauses auto-pass until the player acts again.
assert.match(polishClient,/#dl-undo'\)\)autoHold=true/);
// One-tap casting goes through the same confirmCast checks (payment, target, still playable).
assert.match(deckLabClient,/autoPayOn\(\)&&!intent\.byHand&&!intent\.needsMode&&!prof\.kicker&&!prof\.buyback&&!intent\.needsExtra&&!prof\.strive&&prof\.casualty==null&&!Engine\.replicateCost\(state,ME,c\)&&!prof\.squad&&Engine\.conspireChoices\(state,ME,c\)\.length<2&&!prof\.x&&\(!intent\.needsTarget\|\|target\)&&intent\.grave!=='harmonize'\)\{confirmCast\(\);return;\}/);
// Arena-style end-step stop: on the opponent's end step, auto-pass stops if you can respond (toggle, default on).
assert(html.includes('id="dl-stopend" checked'),'end-step stop toggle');
assert.match(polishClient,/if\(stopEndOn\(\)&&s\.active!==ME&&s\.phase==='end'&&!s\.stack\.length&&\(playable\.length\|\|mine\.field\.some\(c=>canUseAbility\(c\)\)\)\)return null;/);
assert.match(polishClient,/\['dl-stopend','stopend'\]/);
console.log('deck-lab polish ok');
