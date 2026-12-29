import assert from 'node:assert/strict';
import {tabsStyles,tabsClient} from '../scripts/mtg/deck-lab-tabs.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
// "There's so much on one page. I don't know how to use it or where to tap": five tabs, one shown at a time.
for(const id of ['dl-quick','dl-demo','dl-draft','dl-advanced','dl-online'])assert.ok(tabsClient.includes("'"+id+"'"),id+' is in a tab');
for(const label of ['▶ Play','Learn','Set helper','My decks','Online'])assert.ok(tabsClient.includes(label));
assert.ok(deckLabClient.includes(tabsClient),'tabs run on the page');
assert.ok(deckLabBody().includes('.dl-tabs'),'tab styles are on the page');
assert.ok(/scrollIntoView=function/.test(tabsClient)&&/focus=function/.test(tabsClient),'a jump to a hidden section opens its tab');
assert.ok(tabsClient.includes("frag.get('room')||frag.get('join')"),'room links open the Online tab');
assert.ok(tabsStyles.includes('.dl.dl-playing .dl-tabs'),'tabs hide during a match');
assert.ok(!tabsClient.includes('Math.random'));
console.log('deck lab tabs ok');
