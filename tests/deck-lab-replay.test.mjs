import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {replaySource,replayExamples,replayCards} from '../scripts/mtg/deck-lab-replay.mjs';
import {cleanScenario} from '../scripts/mtg-judge.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
// Rules replays (2026-12-23): every built-in example plays out on the real engine with the expected result.
const {Engine,Replay}=new Function(deckLabEngineSource+replaySource+'return {Engine,Replay};')();
const cards=Object.fromEntries(Object.entries(replayCards).map(([k,v])=>[k.toLowerCase(),v]));
const run=id=>{const r=Replay.run(Engine,replayExamples.find(e=>e.id===id),cards);assert.equal(r.error,null,id+': '+r.error);return r.frames;};
const names=(x,zone='field')=>x[zone].filter(c=>!Engine.isLand(c)).map(c=>c.name);
{// Last in, first out: Giant Growth resolves first, Bears survives Bolt.
 const f=run('last-in-first-out');assert.deepEqual(f[2].state.stack.map(i=>i.card.name),['Lightning Bolt','Giant Growth']);
 const end=f.at(-1).state;assert.deepEqual(names(end.players[0]),['Grizzly Bears']);assert.equal(end.players[0].field.find(c=>c.name==='Grizzly Bears').damage,3);
 assert.equal(f[3].title,'Giant Growth resolves');assert.equal(f[4].title,'Lightning Bolt resolves');
}
{// Fizzle: Bears dies, Giant Growth does not resolve.
 const f=run('fizzle'),end=f.at(-1).state;assert.ok(end.players[0].graveyard.some(c=>c.name==='Grizzly Bears'));assert.ok(f.at(-1).log.join(' ').includes('does not resolve'));
}
{// Counterspell: Hill Giant never enters.
 const end=run('counter').at(-1).state;assert.deepEqual(names(end.players[1]),[]);assert.ok(end.players[1].graveyard.some(c=>c.name==='Hill Giant'));
}
{// First strike kills the deathtouch blocker first.
 const f=run('first-strike-deathtouch'),end=f.at(-1).state;assert.deepEqual(names(end.players[0]),['Youthful Knight']);assert.ok(end.players[1].graveyard.some(c=>c.name==='Typhoid Rats'));
}
{// Flash blocker trades with the Giant.
 const end=run('flash-blocker').at(-1).state;assert.ok(end.players[0].graveyard.some(c=>c.name==='Ambush Viper'));assert.ok(end.players[1].graveyard.some(c=>c.name==='Hill Giant'));
}
{// Lands to pay are added in the right colors; a missing card stops the replay with a clear message.
 const ex=replayExamples.find(e=>e.id==='counter');assert.deepEqual(Replay.landsFor(ex,0,cards),['Island','Island']);
 const r=Replay.run(Engine,{turn:'you',you:{battlefield:[],hand:[]},opponent:{},steps:[{who:'you',do:'cast',card:'Giant Growth'}]},cards);assert.match(r.error,/no Giant Growth/);
 assert.ok(Replay.names(ex).includes('Counterspell'));
}
{// Judge scenarios are cleaned: bad steps or unsupplied rule numbers drop the scenario.
 const ok=cleanScenario({turn:'opponent',you:{hand:['Counterspell']},opponent:{hand:['Hill Giant']},steps:[{who:'opponent',do:'cast',card:'Hill Giant'},{who:'you',do:'cast',card:'Counterspell',target:'Hill Giant',note:'See 701.6a.'}]},new Set(['701.6a']));
 assert.equal(ok.turn,'opponent');assert.equal(ok.steps.length,2);
 assert.equal(cleanScenario({you:{hand:['A']},steps:[{who:'you',do:'cast',card:'A',note:'Rule 999.9 says so.'}]},new Set()),null);
 assert.equal(cleanScenario({you:{hand:['A']},steps:[{who:'you',do:'explode',card:'A'}]}),null);
 assert.equal(cleanScenario('nope'),null);
}
{// The page has the replay button, dialog and client.
 const body=deckLabBody();assert.ok(body.includes('id="dl-rp-open"')&&body.includes('id="dl-rp"'));
 assert.ok(deckLabClient.includes('const REPLAY_EXAMPLES=')&&deckLabClient.includes('function rpStart('));
}
console.log('deck-lab replay ok');
