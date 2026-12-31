// Deck Lab front page hub (store, 2026-12-31: "I need better ui... look how they did theirs").
import assert from 'node:assert/strict';
import { deckLabBody, deckLabClient } from '../scripts/mtg/deck-lab-page.mjs';
import { houseDecks } from '../scripts/mtg/deck-lab-house-decks.mjs';
import { HUB_ACTS, hubLead, hubArt } from '../scripts/mtg/deck-lab-hub.mjs';

const html = deckLabBody();
for (const id of ['dl-hub-solo', 'dl-hub-friend', 'dl-hub-packs', 'dl-hub-mylist', 'dl-hub-dlg', 'dl-hub-replays', 'dl-hub-judge', 'dl-hub-learn', 'dl-hub-tourney', 'dl-q-play', 'dl-q-opp-step', 'dl-q-oppdeck'])
  assert.ok(html.includes('id="' + id + '"'), id + ' is on the page');
assert.equal((html.match(/data-hub-act="/g) || []).length, 3, 'three ladder acts');
assert.ok(html.includes('data-qformat="standard"') && html.includes('data-qformat="commander"'), 'format chips drive quick play');
// Every house deck has a lead card for its art, and every ladder act names a real Standard house deck.
for (const d of houseDecks) assert.ok(hubLead(d), d.id + ' has a lead card');
for (const a of HUB_ACTS) assert.ok(houseDecks.some(d => d.id === a.deck && d.format === 'standard'), a.deck);
assert.match(hubArt("King T'Challa"), /^https:\/\/api\.scryfall\.com\/cards\/named\?format=image&version=art_crop&exact=King%20T'Challa$/);
// The hub runs after quick play and starts games only through quick play's own Play button.
assert.ok(deckLabClient.indexOf('dl-hub-solo') > deckLabClient.indexOf("$('dl-q-play').onclick"), 'hub after quick play');
assert.ok(!/Math\.random/.test(deckLabClient.slice(deckLabClient.indexOf('dl-hub-solo'))), 'no Math.random in the hub');
new Function(deckLabClient.replace(/^\s*import .*$/mg, ''));
console.log('Deck Lab hub checks passed');
