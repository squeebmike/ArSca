// Loads the current Deck Lab engine and the downloaded card lists (in .deck-lab-cards/, not committed).
import fs from 'node:fs';
const {deckLabEngineSource}=await import(new URL('../deck-lab-match.mjs?'+Date.now(),import.meta.url));
export const E=new Function(deckLabEngineSource+'return Engine;')();
export const DATA=new URL('../../../.deck-lab-cards/',import.meta.url);
export const load=f=>JSON.parse(fs.readFileSync(new URL(f.endsWith('.json')?f:f+'.json',DATA),'utf8'));
