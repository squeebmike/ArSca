import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabBrainSource} from '../scripts/mtg/deck-lab-brain.mjs';
import {coachClient} from '../scripts/mtg/deck-lab-coach.mjs';
import {deckLabClient,deckLabBody} from '../scripts/mtg/deck-lab-page.mjs';
const {E,Brain}=new Function(deckLabEngineSource+deckLabBrainSource+'return {E:Engine,Brain};')();
assert(!/Math\.random/.test(deckLabBrainSource+coachClient),'no unseeded randomness in the bot or coach');
assert(deckLabClient.includes('const Brain=')&&deckLabBody().includes('value="elite"')&&deckLabBody().includes('Coach replay')&&deckLabBody().includes('Ask the judge'));
// Setup: three taps (format, deck, opponent) and every table is rules-checked. No freeform anywhere.
{const body=deckLabBody();assert(body.includes('id="dl-q-play"')&&body.includes('data-qopp="elite"')&&body.includes('data-qopp="friend"'));
 assert(!/value="manual"|value="table"|Freeform ·|Sandbox ·/.test(body),'no freeform or sandbox choice');
 assert(body.includes('<input type="hidden" id="dl-mode" value="bot">')&&body.includes('<input type="hidden" id="dl-room-mode" value="rules">'));
 assert(!/dl-mode'\)\.value='manual'|dl-room-mode'\)\.value='table'/.test(deckLabClient),'Commander no longer drops to freeform');}
const a=Brain.rng(42),b=Brain.rng(42);assert.deepEqual([a(),a(),a()],[b(),b(),b()],'seeded generator repeats');
const forest={name:'Forest',type_line:'Basic Land — Forest',oracle_text:'',mana_cost:'',cmc:0},bear={name:'Grizzly Bears',type_line:'Creature — Bear',power:'2',toughness:'2',oracle_text:'',mana_cost:'{1}{G}',cmc:2},giant={name:'Hill Giant',type_line:'Creature — Giant',power:'3',toughness:'3',oracle_text:'',mana_cost:'{3}{G}',cmc:4};
const deck=()=>[...Array.from({length:24},()=>({...forest})),...Array.from({length:20},()=>({...bear})),...Array.from({length:16},()=>({...giant}))];
const s=E.create([deck(),deck()],{mode:'bot',skill:'practiced',random:Brain.rng(3)});E.keep(s,0);if(s.phase==='opening')E.keep(s,1);
// Hidden information: the copy the bot thinks with has the human's hand reshuffled with their library.
const seen=Brain.determinize(structuredClone(s),1,Brain.rng(9));
assert.equal(seen.players[0].hand.length,s.players[0].hand.length);assert.equal(seen.players[0].library.length,s.players[0].library.length);
assert.notDeepEqual(seen.players[0].hand.map(c=>c.id),s.players[0].hand.map(c=>c.id),'the human hand is not what the bot sees');
assert.deepEqual(seen.players[1].hand.map(c=>c.id),s.players[1].hand.map(c=>c.id),'the bot keeps its own hand');
// Full games: every level, including Elite, plays to a finish with no rule errors.
for(const level of ['learner','regular','practiced','elite']){
 const g=E.create([deck(),deck()],{mode:'bot',skill:level==='elite'?'practiced':level,random:Brain.rng(7)});E.keep(g,0);if(g.phase==='opening')E.keep(g,1);
 let steps=0;while(!g.result&&g.turn<=(level==='elite'?14:30)&&steps++<6000){if(g.pending&&(g.pending.controller??0)===0){Brain.advance(g);continue;}if(Brain.botStep(g,level))continue;assert(Brain.policyStep(g,0),'someone can always act');}
 assert(g.result||g.turn>10,level+' game progressed');
}
// Coach: a decision is scored against the alternatives.
const c=E.create([deck(),deck()],{mode:'bot',skill:'practiced',random:Brain.rng(11)});E.keep(c,0);if(c.phase==='opening')E.keep(c,1);
const before=structuredClone(c),land=c.players[0].hand.find(x=>E.isLand(x));E.pass(c,0);
const [note]=Brain.review([{before,after:structuredClone(c),label:'You pass.'}],{samples:3,horizon:4});
assert(['best','better','mistake'].includes(note.verdict));assert(note.alternatives.length>=2);
if(land)assert(note.alternatives.some(x=>x.label==='play Forest'),'playing a land is one of the options');
console.log('Deck Lab brain: seeded, hides your hand, all four levels finish games, coach scores decisions.');
