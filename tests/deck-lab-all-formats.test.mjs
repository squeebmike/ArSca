import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {moxfieldToDeck,archidektToDeck,DECK_FORMATS} from '../scripts/mtg/deck-lab-builder.mjs';
const E=new Function(deckLabEngineSource+'return Engine;')();
const leg=(o={})=>Object.fromEntries(Object.keys(E.FORMATS).filter(f=>f!=='casual').map(f=>[f,o[f]||'legal']));
const card=(name,type,extra={})=>({name,type_line:type,oracle_text:'',color_identity:extra.ci||[],legalities:leg(extra.leg),deckSection:extra.section||'main',...extra});
const many=(c,n)=>Array.from({length:n},()=>({...c}));
const forest=card('Forest','Basic Land — Forest');

// Every format the builder offers is one the rules engine knows, and the other way round.
assert.deepEqual(Object.keys(DECK_FORMATS).sort(),Object.keys(E.FORMATS).sort());

// 60-card formats: size, sideboard, 4 copies; banned per format; Vintage restricted = 1 copy.
const bolt=card('Lightning Bolt','Instant',{leg:{standard:'not_legal',pioneer:'not_legal',vintage:'legal'}});
let d=[...many(forest,56),...many(bolt,4)];
assert.deepEqual(E.validateDeck(d,'modern').errors,[]);
assert.match(E.validateDeck(d,'standard').errors.join(' '),/not legal in Standard/);
assert.match(E.validateDeck(d,'pioneer').errors.join(' '),/not legal in Pioneer/);
const lotus=card('Black Lotus','Artifact',{leg:{vintage:'restricted',legacy:'banned'}});
assert.deepEqual(E.validateDeck([...many(forest,59),lotus],'vintage').errors,[]);
assert.match(E.validateDeck([...many(forest,58),...many(lotus,2)],'vintage').errors.join(' '),/restricted in Vintage/);
assert.match(E.validateDeck([...many(forest,59),lotus],'legacy').errors.join(' '),/banned in Legacy/);
assert.match(E.validateDeck([...many(forest,30)],'pauper').errors.join(' '),/Pauper needs at least 60/);

// Commander-style formats: size, life, commander eligibility.
const cmdr=(name,type,extra={})=>card(name,type,{section:'commander',ci:['G'],...extra});
const singles=n=>Array.from({length:n},(_,i)=>card('Card '+i,'Creature',{ci:['G']}));
assert.deepEqual(E.validateDeck([cmdr('Omnath','Legendary Creature'),...many(forest,40),...singles(59)],'commander').errors,[]);
assert.match(E.validateDeck([cmdr('Omnath','Legendary Creature'),...many(forest,40),...singles(59)],'standardbrawl').errors.join(' '),/exactly 60/);
assert.deepEqual(E.validateDeck([cmdr('Vivien','Legendary Planeswalker — Vivien'),...many(forest,25),...singles(34)],'standardbrawl').errors,[]);
assert.match(E.validateDeck([cmdr('Vivien','Legendary Planeswalker — Vivien'),...many(forest,40),...singles(59)],'commander').errors.join(' '),/not recognized as an eligible commander/);
assert.deepEqual(E.validateDeck([cmdr('Mulldrifter','Creature — Elemental',{leg:{paupercommander:'restricted'}}),...many(forest,40),...singles(59)],'paupercommander').errors,[]);
assert.match(E.validateDeck([cmdr('Mulldrifter','Creature — Elemental',{leg:{paupercommander:'restricted'}}),...singles(1).map(c=>({...c,legalities:{...c.legalities,paupercommander:'restricted'}})),...many(forest,40),...singles(58)],'paupercommander').errors.join(' '),/restricted in Pauper Commander/);
assert.equal(E.isCommanderFormat('duel'),true);assert.equal(E.isCommanderFormat('modern'),false);
const opening=f=>E.create([[cmdr('Omnath','Legendary Creature'),...many(forest,40),...singles(59)],[cmdr('Omnath','Legendary Creature'),...many(forest,40),...singles(59)]],{mode:'manual',format:f,random:()=>0.5});
for(const [f,life] of [['commander',40],['duel',20],['brawl',25],['paupercommander',30]])assert.equal(opening(f).players[0].life,life,f);
assert.throws(()=>E.create([[...many(forest,60)],[...many(forest,60)],[...many(forest,60)],[...many(forest,60)]],{mode:'manual',format:'modern',random:()=>.5}),/Commander-style/);

// Imports carry the format across.
assert.equal(moxfieldToDeck({format:'duelCommander',boards:{}}).format,'duel');
assert.equal(moxfieldToDeck({format:'historicBrawl',boards:{}}).format,'brawl');
assert.equal(archidektToDeck({deckFormat:2,cards:[]}).format,'modern');
console.log('deck-lab all formats ok');
