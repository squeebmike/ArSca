import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabBrainSource} from '../scripts/mtg/deck-lab-brain.mjs';
import {deckLabBatchSource,batchClient,batchHtml} from '../scripts/mtg/deck-lab-batch.mjs';
import {deckLabBracketSource,bracketClient} from '../scripts/mtg/deck-lab-bracket.mjs';
import {demoHtml,demoClient} from '../scripts/mtg/deck-lab-demo.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
const {E,Batch,Bracket}=new Function(deckLabEngineSource+deckLabBrainSource+deckLabBatchSource+deckLabBracketSource+'return {E:Engine,Batch,Bracket};')();
assert(!/Math\.random/.test(batchClient+bracketClient+demoClient),'no unseeded randomness');

// Test games: a fixed seed replays the same game, each deck takes each seat, and the range brackets the rate.
const forest={name:'Forest',type_line:'Basic Land — Forest',oracle_text:'',mana_cost:'',cmc:0},bear={name:'Grizzly Bears',type_line:'Creature — Bear',power:'2',toughness:'2',oracle_text:'',mana_cost:'{1}{G}',cmc:2},giant={name:'Hill Giant',type_line:'Creature — Giant',power:'3',toughness:'3',oracle_text:'',mana_cost:'{3}{G}',cmc:4};
const big=[...Array(24).fill(forest),...Array(16).fill(bear),...Array(20).fill(giant)],small=[...Array(24).fill(forest),...Array(36).fill(bear)];
const g1=Batch.game(big,small,{seat:1,seed:5}),g2=Batch.game(big,small,{seat:1,seed:5});
assert.deepEqual(g1,g2,'same seed, same game');assert(['win','loss','draw'].includes(g1.outcome));
assert.deepEqual(Batch.plan(4),[{seat:0,seed:1},{seat:1,seed:1},{seat:0,seed:2},{seat:1,seed:2}]);
const results=Batch.plan(10).map(g=>({...Batch.game(big,small,g),seat:g.seat})),sum=Batch.summary(results);
assert.equal(sum.games,10);assert.equal(sum.wins+sum.losses+sum.draws+sum.errors,10);assert.equal(sum.errors,0,'plain decks play cleanly');
assert(sum.low<=sum.winRate&&sum.winRate<=sum.high);
const r=Batch.range(25,50);assert(r.low>0.36&&r.low<0.38&&r.high>0.62&&r.high<0.64,'Wilson range for 25 of 50');

// Bracket check.
const c=(name,extra={})=>({name,type_line:'Sorcery',oracle_text:'',...extra});
const basic=Array.from({length:30},(_,i)=>c('Plain card '+i));
assert.equal(Bracket.check(basic).bracket,2);
assert.equal(Bracket.check([...basic,c('Rhystic Study',{game_changer:true})]).bracket,3,'one Game Changer is Bracket 3');
assert.equal(Bracket.check([...basic,c('Demonic Tutor'),c('Vampiric Tutor'),c('Cyclonic Rift'),c('Smothering Tithe')]).bracket,4,'four Game Changers (fallback list) is Bracket 4');
assert.equal(Bracket.check([...basic,c('Some New Card',{game_changer:true})]).gameChangers[0],'Some New Card','the live Scryfall flag wins over the list');
assert.equal(Bracket.check([...basic,c('Demonic Tutor',{game_changer:false})]).bracket,2,'a card Scryfall no longer flags does not count');
assert.equal(Bracket.check([...basic,c('Armageddon')]).bracket,4,'mass land denial is Bracket 4');
const combo=Bracket.check([...basic,c('Exquisite Blood'),c('Sanguine Bond')]);assert.equal(combo.bracket,3);assert.equal(combo.combos.length,1,'a combo is listed once');
assert.equal(Bracket.check([...basic,c('Time Warp',{oracle_text:'Target player takes an extra turn after this one.'}),c('Temporal Manipulation',{oracle_text:'Take an extra turn after this one.'})]).bracket,3);

// Page: demo at the top, test games after setup, bracket under each loaded Commander deck.
const body=deckLabBody();
assert(body.indexOf('id="dl-demo"')<body.indexOf('id="dl-quick"'),'the demo sits above quick play');
assert(body.includes(batchHtml)&&body.includes('id="dl-batch-run"')&&demoHtml.includes('Try the table'));
assert(deckLabClient.includes('const Batch=')&&deckLabClient.includes('const Bracket=')&&deckLabClient.includes("dl-bracket-"));
new Function(deckLabClient);
console.log('Deck Lab test games, bracket check and table demo: passed');
