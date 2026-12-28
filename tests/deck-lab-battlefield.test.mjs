import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
import {battlefieldHelpers} from '../scripts/mtg/deck-lab-battlefield.mjs';
import {deckLabClient,deckLabBody} from '../scripts/mtg/deck-lab-page.mjs';
const elements=new Map(),document={addEventListener(){},getElementById(id){if(!elements.has(id))elements.set(id,{dataset:{motion:'idle'},textContent:'',querySelector:()=>null,classList:{contains:()=>true}});return elements.get(id);}},window={addEventListener(){}};
const ui=new Function('document','window',deckLabEngineSource+`
const $=id=>document.getElementById(id);let state=null,attacks=[],bottom=[],blocking={},renders=0,inspected=null;
function render(){renders++;}function inspect(c){inspected=c.id;}function act(fn){fn();intent=null;pendingBlocker=null;}
`+battlefieldHelpers+`;return {Engine,set:s=>state=s,get:()=>({state,attacks,bottom,blocking,pendingBlocker,intent,renders,inspected}),click:interactCard,target:chooseTarget,confirm:confirmCast,canPlay,statValue,renderCasting,renderLook,targetsNow,cardActions};`)(document,window);
const forest={id:'f-hand',name:'Forest',type_line:'Basic Land — Forest',oracle_text:''},bear={id:'b-hand',name:'Grizzly Bears',type_line:'Creature — Bear',oracle_text:'',power:'2',toughness:'2',mana_cost:'{1}{G}',sick:false,boost:0,damage:0},growth={id:'g-hand',name:'Giant Growth',type_line:'Instant',mana_cost:'{G}',oracle_text:'Target creature gets +3/+3 until end of turn.'};
const s=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});s.phase='main1';s.priority=0;s.players[0].hand=[forest,bear,growth];s.players[0].field=[{...forest,id:'f1'},{...forest,id:'f2'},{...bear,id:'b-field'}];ui.set(s);
assert(ui.canPlay(forest));ui.click(forest,{p:0,zone:'hand'});assert(s.players[0].field.some(c=>c.id==='f-hand'));assert(!s.players[0].hand.some(c=>c.id==='f-hand'));assert.equal(ui.get().inspected,null);
ui.click(bear,{p:0,zone:'hand'});assert.equal(s.stack.length,0,'Preview does not cast or spend mana');assert(!s.players[0].field.find(c=>c.id==='f1').tapped);assert.deepEqual(ui.get().intent.payment,['f1','f2']);ui.click(s.players[0].field.find(c=>c.id==='f1'),{p:0,zone:'field'});ui.confirm();assert.equal(s.stack.length,0,'Incomplete manual payment stays in preview');ui.click(s.players[0].field.find(c=>c.id==='f-hand'),{p:0,zone:'field'});ui.confirm();assert.equal(s.stack.at(-1).card.id,'b-hand');assert(!s.players[0].field.find(c=>c.id==='f1').tapped,'Manually chosen payment preserves a different land');assert(s.players[0].field.find(c=>c.id==='f-hand').tapped);
ui.click(growth,{p:0,zone:'hand'});assert.equal(ui.get().intent.id,'g-hand');const before=s.stack.length;ui.target('player1');assert.equal(s.stack.length,before,'Giant Growth cannot target a player');assert(ui.get().intent);ui.target('b-field');assert.equal(s.stack.length,before,'Choosing a target still waits for payment confirmation');ui.confirm();assert.equal(s.stack.at(-1).target,'b-field');assert.equal(ui.get().intent,null);
s.stack=[];s.phase='attack';s.active=0;const blocker=s.players[0].field.find(c=>c.id==='b-field');ui.click(blocker,{p:0,zone:'field'});assert.deepEqual(ui.get().attacks,['b-field']);ui.click(blocker,{p:0,zone:'field'});assert.deepEqual(ui.get().attacks,[]);
s.phase='block';s.active=1;s.attackers=['op-bear'];s.players[1].field=[{...bear,id:'op-bear'}];ui.click(blocker,{p:0,zone:'field'});assert.equal(ui.get().pendingBlocker,'b-field');ui.click(s.players[1].field[0],{p:1,zone:'field'});assert.deepEqual(ui.get().blocking,{'op-bear':['b-field']});assert.equal(ui.get().pendingBlocker,null);
const opening=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});ui.set(opening);ui.click(opening.players[0].hand[0],{p:0,zone:'hand'});assert.equal(ui.get().bottom.length,0,'Inspecting a seven-card opening hand does not accidentally select a bottom card');
{
 const flood={id:'flood',name:'Into the Flood Maw',type_line:'Instant',mana_cost:'{U}',oracle_text:"Gift a tapped Fish\nReturn target creature an opponent controls to its owner's hand. If the gift was promised, instead return target nonland permanent an opponent controls to its owner's hand."};
 const rock={id:'rock',name:'Rock',type_line:'Artifact',mana_cost:'{1}'};
 const island={id:'island',name:'Island',type_line:'Basic Land — Island'};
 const state=ui.Engine.create([Array(60).fill(island),Array(60).fill(forest)],{mode:'bot',random:()=>.4});
 state.phase='main1';state.players[0].hand=[flood];state.players[0].field=[island];state.players[1].field=[rock];ui.set(state);
 assert.ok(ui.canPlay(flood),'the Gift cast is available with only an artifact to target');
 ui.click(flood,{p:0,zone:'hand'});assert.deepEqual(ui.targetsNow(),[]);
 const buttons=new Map();ui.renderCasting((label,click)=>buttons.set(label,click));
 buttons.get('Promise the gift · opponent gets a tapped Fish')();assert.deepEqual(ui.targetsNow(),[rock.id]);
 ui.target(rock.id);
 ui.renderCasting((label,click)=>buttons.set(label,click));buttons.get('Gift promised ✓ · tap to remove')();
 assert.equal(ui.get().intent.target,null,'removing Gift clears the now-illegal target');
 buttons.get('Promise the gift · opponent gets a tapped Fish')();ui.target(rock.id);ui.confirm();
 assert.equal(state.stack.at(-1)?.target,rock.id);assert.equal(state.stack.at(-1)?.kicked,true);
}
{
 const offered={...growth,id:'offered',owner:0},ally={...bear,id:'chosen'};
 const state=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});
 state.phase='main1';state.players[0].field=[ally];state.players[0].exile=[offered];
 state.pending={kind:'look',mode:'castOffer',controller:0,kindName:'cascade',name:'Cascade',ids:[],card:offered.id,cap:2,skipped:[],rest:[]};
 ui.set(state);
 const buttons=new Map();ui.renderLook((label,click)=>{document.getElementById('dl-controls').lastElementChild={};buttons.set(label,click);});
 buttons.get('Cast Giant Growth without paying its mana cost')();
 ui.click(ally,{p:0,zone:'field'});
 assert.equal(ui.get().intent.target,ally.id);
 ui.confirm();assert.equal(state.stack.at(-1).target,ally.id);assert.equal(state.pending,null);
}

{
 const escape={...bear,id:'escape-bear',oracle_text:'Escape—{G}, Exile two other cards from your graveyard.'};
 const a={...bear,id:'escape-cost-a'},b={...bear,id:'escape-cost-b'},c={...bear,id:'escape-cost-c'};
 const state=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});
 state.phase='main1';state.players[0].field=[{...forest,id:'escape-mana',tapped:false}];state.players[0].graveyard=[escape,a,b,c];ui.set(state);
 const buttons=new Map();ui.cardActions(escape,'graveyard',(label,click,enabled)=>{if(enabled)buttons.set(label,click);});
 buttons.get('Escape {G}')();assert.deepEqual(ui.targetsNow(),[a.id,b.id,c.id]);
 ui.click(a,{p:0,zone:'graveyard'});ui.click(a,{p:0,zone:'graveyard'});
 ui.click(b,{p:0,zone:'graveyard'});ui.confirm();assert.equal(state.stack.length,0);
 ui.click(c,{p:0,zone:'graveyard'});ui.confirm();
 assert.equal(state.stack.at(-1)?.card,escape);assert.deepEqual(state.players[0].exile,[b,c]);
}
{
 const morph={...bear,id:'hand-morph',oracle_text:'Morph {G}',mana_cost:'{5}{G}'};
 const state=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});
 state.phase='main1';state.players[0].field=Array.from({length:3},(_,i)=>({...forest,id:'morph-test-'+i,tapped:false}));
 state.players[0].hand=[morph];ui.set(state);
 const actions=new Map();ui.cardActions(morph,'hand',(label,fn,enabled)=>{if(enabled)actions.set(label,fn);});
 actions.get('Cast face down {3} · morph')();assert.equal(morph.faceDown,undefined);
 ui.confirm();assert.ok(state.stack.at(-1)?.card.faceDown);
}
assert.equal(ui.statValue('*'),'*');assert.equal(ui.statValue('1+*'),'1+*');assert.equal(ui.statValue('2',3),5);
new Function(deckLabClient);const html=deckLabBody();assert(html.includes('id="dl-phases"'));assert(html.includes('id="dl-lines"'));assert(html.includes('id="dl-view-log"'));assert(deckLabClient.includes("add('End game',leaveGame)"),'match controls offer End game');assert(html.includes('id="dl-end"')&&html.includes('id="dl-end-sheet"'),'End game sits in the match bar with its sheet');assert(/function leaveRoomHere\(text\)\{[^\n]*dl-leave-room'\)\.click\(\)/.test(deckLabClient),'online leave disconnects the room');assert(deckLabClient.includes("choice('End game for everyone'")&&deckLabClient.includes("choice('Concede and leave'")&&deckLabClient.includes("choice('Leave, keep my seat'"),'online players can concede, step away, or (host) end it for everyone');
console.log('Battlefield interactions: land play, non-mutating cast preview, payment confirmation, exact targets, attack/block choices and browser parse passed');

{
 const healer={"name":"Infirmary Healer // Stream of Life","type_line":"Creature — Cat Cleric // Sorcery","mana_cost":"{1}{G} // {X}{G}","cmc":2,"power":"2","toughness":"3","layout":"prepare","color_identity":["G"],"keywords":["Prepared"],"card_faces":[{"name":"Infirmary Healer","mana_cost":"{1}{G}","type_line":"Creature — Cat Cleric","oracle_text":"This creature enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)","power":"2","toughness":"3"},{"name":"Stream of Life","mana_cost":"{X}{G}","type_line":"Sorcery","oracle_text":"Target player gains X life."}],"legalities":{"standard":"legal","commander":"legal"}};
 const state=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot',random:()=>.4});state.phase='main1';state.active=0;state.priority=0;
 const source={...healer,id:'ui-prepared',owner:0,prepared:true};state.players[0].hand=[];state.players[0].field=[source,...Array.from({length:4},(_,i)=>({...forest,id:'prep-forest'+i,tapped:false}))];ui.set(state);
 const actions=new Map();ui.cardActions(source,'field',(label,fn,enabled)=>{if(enabled)actions.set(label,fn);});const entry=[...actions].find(([label])=>label.startsWith('Choose X · Cast prepared'));assert(entry);entry[1]();
 assert.equal(ui.get().intent.prepared,true);assert.equal(ui.get().intent.x,3);assert(source.prepared,'preview does not consume preparation');assert.equal(state.stack.length,0);
 ui.target('player1');ui.confirm();assert.equal(state.stack.at(-1).x,3);assert.equal(state.stack.at(-1).target,'player1');assert.equal(source.prepared,false);assert.equal(state.players[0].field.filter(c=>c.tapped).length,4);
 ui.Engine.pass(state,state.priority);ui.Engine.pass(state,state.priority);assert.equal(state.players[1].life,23,'selected player receives the selected X life');
 source.prepared=true;for(const c of state.players[0].field)c.tapped=false;ui.set(state);const again=new Map();ui.cardActions(source,'field',(label,fn,enabled)=>{if(enabled)again.set(label,fn);});[...again].find(([label])=>label.startsWith('Choose X · Cast prepared'))[1]();state.players[0].field=state.players[0].field.filter(c=>c!==source);ui.confirm();assert.equal(state.stack.length,0,'source removal during preview prevents casting');assert(state.players[0].field.every(c=>!c.tapped),'source removal does not spend mana');
}

{
 const culler={"name":"Timeline Culler","type_line":"Creature — Drix Warlock","mana_cost":"{B}{B}","cmc":2,"power":"2","toughness":"2","oracle_text":"Haste\nYou may cast this card from your graveyard using its warp ability.\nWarp—{B}, Pay 2 life. (You may cast this card from your hand or graveyard for its warp cost. If you do, exile this creature at the beginning of the next end step, then you may cast it from exile on a later turn.)","layout":"normal","color_identity":["B"],"keywords":["Haste","Warp"],"legalities":{"standard":"legal","commander":"legal"}},swamp={name:'Swamp',type_line:'Basic Land — Swamp',oracle_text:'',id:'ui-culler-swamp'};
 const state=ui.Engine.create([Array(60).fill(forest),Array(60).fill(forest)],{mode:'bot'});state.phase='main1';state.active=state.priority=0;const card={...culler,id:'ui-culler',owner:0};state.players[0].hand=[];state.players[0].graveyard=[card];state.players[0].field=[swamp];ui.set(state);state.players[0].life=1;let enabled=new Map();ui.cardActions(card,'graveyard',(label,fn,ok)=>{if(ok)enabled.set(label,fn);});assert(![...enabled.keys()].some(label=>label.includes('Warp ')),'grave-warp button checks life payment');state.players[0].life=20;enabled=new Map();ui.cardActions(card,'graveyard',(label,fn,ok)=>{if(ok)enabled.set(label,fn);});const choice=[...enabled].find(([label])=>label.includes('Warp ')&&label.includes('2 life')&&label.includes('graveyard'));assert(choice);choice[1]();assert(state.stack.at(-1).warp);assert.equal(state.players[0].life,18);
}
