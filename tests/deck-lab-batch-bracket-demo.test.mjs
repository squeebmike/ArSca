import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {deckLabBrainSource} from '../scripts/mtg/deck-lab-brain.mjs';
import {deckLabBatchSource,batchClient,batchHtml} from '../scripts/mtg/deck-lab-batch.mjs';
import {deckLabBracketSource} from '../scripts/mtg/deck-lab-bracket.mjs';
import {insightsClient} from '../scripts/mtg/deck-lab-insights.mjs';
import {demoHtml,demoClient} from '../scripts/mtg/deck-lab-demo.mjs';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
const {E,Batch,Bracket}=new Function(deckLabEngineSource+deckLabBrainSource+deckLabBatchSource+deckLabBracketSource+'return {E:Engine,Batch,Bracket};')();
assert(!/Math\.random/.test(batchClient+insightsClient+demoClient),'no unseeded randomness');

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

// Bracket check, rules as updated 2026-12-14 (Exhibition, Battlecruiser, Clash, High-Power, Unlimited).
const c=(name,extra={})=>({name,type_line:'Sorcery',oracle_text:'',...extra});
const basic=Array.from({length:30},(_,i)=>c('Plain card '+i));
const b=list=>Bracket.check([...basic,...list]);
assert.equal(b([]).bracket,2);assert.equal(b([]).name,'Battlecruiser');
assert.equal(b([c('Rhystic Study',{game_changer:true})]).bracket,3,'one Game Changer is Clash');
assert.equal(b([c('Demonic Tutor'),c('Vampiric Tutor'),c('Cyclonic Rift'),c('Smothering Tithe')]).bracket,4,'four Game Changers (fallback list) is High-Power');
assert.equal(b(['Demonic Tutor','Vampiric Tutor','Cyclonic Rift','Smothering Tithe','Rhystic Study','Necropotence','Force of Will'].map(n=>c(n))).bracket,5,'seven Game Changers is Unlimited');
assert.equal(b([c('Mana Vault')]).bracket,4,'a fast-mana Game Changer is past Clash');
assert.deepEqual(b([c('Mana Vault')]).fastMana,['Mana Vault']);
assert.equal(b([c('Some New Card',{game_changer:true})]).gameChangers[0],'Some New Card','the live Scryfall flag wins over the list');
assert.equal(b([c('Demonic Tutor',{game_changer:false})]).bracket,2,'a card Scryfall no longer flags does not count');
assert.equal(b([c('Armageddon')]).bracket,5,'mass land denial is Unlimited');
const combo=b([c('Exquisite Blood'),c('Sanguine Bond')]);assert.equal(combo.bracket,4,'two-card combos start at High-Power');assert.equal(combo.combos.length,1,'a combo is listed once');
assert.equal(b([c('Time Warp',{oracle_text:'Target player takes an extra turn after this one.'})]).bracket,2,'one extra-turn card is fine');
assert.equal(b([c('Time Warp',{oracle_text:'Target player takes an extra turn after this one.'}),c('Temporal Manipulation',{oracle_text:'Take an extra turn after this one.'})]).bracket,4);
assert.deepEqual(b([c('Rhystic Study',{game_changer:true})]).fits,[false,false,true,true,true]);

// Overview panel numbers.
const {Insights}=new Function(deckLabEngineSource+insightsClient.replace(/\(\(\)=>\{\n if\(typeof preview[\s\S]*$/,'')+'return {Insights};')();
const deck=[{name:'Cmd',type_line:'Legendary Creature — Elf',cmc:3,color_identity:['G'],deckSection:'commander'},...Array(37).fill({name:'Forest',type_line:'Basic Land — Forest',cmc:0,color_identity:['G'],deckSection:'main'}),...Array(62).fill({name:'Bear',type_line:'Creature — Bear',cmc:2,color_identity:['G'],deckSection:'main'})];
const st=Insights.stats(deck);assert.equal(st.total,100);assert.equal(st.lands,37);assert.equal(st.curve[2],62,'commander not in the curve');assert.equal(st.avg.toFixed(2),'2.00');assert.deepEqual(st.colors,['G']);
const html=Insights.overviewHtml(deck,100)+Insights.bracketHtml(deck);assert(html.includes('Mana curve')&&html.includes('Bracket 2 · Battlecruiser')&&html.includes('B5<small>Unlimited'));

// Page: demo at the top, test games after setup, bracket under each loaded Commander deck.
const body=deckLabBody();
assert(body.indexOf('id="dl-demo"')<body.indexOf('id="dl-quick"'),'the demo sits above quick play');
assert(body.includes(batchHtml)&&body.includes('id="dl-batch-run"')&&demoHtml.includes('Try the table'));
assert(deckLabClient.includes('const Batch=')&&deckLabClient.includes('const Bracket=')&&deckLabClient.includes("dl-insights-"));
new Function(deckLabClient);
console.log('Deck Lab test games, bracket check and table demo: passed');

// A creature that must attack (Toski, 2026-12-21) never stops a bot game: the bot adds it to the attack.
{
 const brute={name:'Eager Brute',type_line:'Creature — Ogre',power:'1',toughness:'1',oracle_text:'Eager Brute attacks each combat if able.',mana_cost:'{1}{G}',cmc:2};
 assert.notEqual(E.support(brute).kind,'manual','must-attack creature is automated');
 const eager=[...Array(24).fill(forest),...Array(36).fill(brute)],wall={name:'Big Bear',type_line:'Creature — Bear',power:'4',toughness:'4',oracle_text:'',mana_cost:'{1}{G}',cmc:2};
 const walls=[...Array(24).fill(forest),...Array(36).fill(wall)];
 for(const g of Batch.plan(6)){const r=Batch.game(eager,walls,g);assert.notEqual(r.outcome,'error',r.error);}
}
console.log('must-attack creatures: passed');
