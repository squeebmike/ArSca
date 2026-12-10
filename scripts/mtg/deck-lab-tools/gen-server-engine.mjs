// Rebuilds scripts/mtg/deck-lab-server-engine.mjs from deck-lab-match.mjs.
// Run after every change to deck-lab-match.mjs; tests/deck-lab-rooms.test.mjs checks they match.
import fs from 'node:fs';
const here=new URL('../',import.meta.url);
const {deckLabEngineSource:s}=await import(new URL('deck-lab-match.mjs?'+Date.now(),here));
const body=s.slice('const Engine=(()=>{'.length,-')();'.length-1);
fs.writeFileSync(new URL('deck-lab-server-engine.mjs',here),'// Generated from deck-lab-match.mjs; equality is checked in tests. No runtime eval.\nexport function createDeckLabServerEngine(){'+body+'}\n');
console.log('server engine rebuilt');
