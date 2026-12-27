import assert from 'node:assert/strict';
import {deckLabEngineSource} from '../scripts/mtg/deck-lab-match.mjs';
const E=new Function(deckLabEngineSource+'return Engine;')();
const card={"name": "Captain Jean-Luc Picard", "type_line": "Legendary Creature — Human Officer", "mana_cost": "{2}{W}", "cmc": 3, "power": "2", "toughness": "3", "oracle_text": "Other creatures you control get +1/+1.\nWhenever you cast a creature or Spacecraft spell, create a 1/1 red Officer creature token.\nTap seven untapped Officers you control: Search your library for a Spacecraft card, put it onto the battlefield with seven charge counters on it, then shuffle.", "layout": "normal", "color_identity": ["W"], "keywords": [], "legalities": {"standard": "legal", "commander": "legal"}};
const land={name:'Forest',type_line:'Basic Land — Forest',oracle_text:'',mana_cost:''};
const s=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(s,0);
for(const x of s.players){x.hand=[];x.field=[];x.library=[];}s.phase='main1';s.active=0;s.priority=0;
let serial=0;const put=(p,c,zone='field')=>{const a={...E.clone(c),id:'finish'+(++serial),owner:p,tapped:false,sick:true,damage:0,boost:0};s.players[p][zone].push(a);return a;};
const me=put(0,card);const profile=E.support(me);assert.notEqual(profile.kind,'manual');assert(profile.abilities.every(a=>!a.byHand));
const idx=profile.abilities.findIndex(a=>a.selectionCost?.n===7);assert(idx>=0);
const officers=Array.from({length:7},()=>put(0,{name:'Officer',type_line:'Creature — Officer',power:'1',toughness:'1',oracle_text:''}));
const other=put(0,{name:'Other',type_line:'Creature — Human',power:'1',toughness:'1',oracle_text:''});
const ship=put(0,{name:'Ship',type_line:'Artifact — Spacecraft',oracle_text:'',mana_cost:'{5}'},'library');put(0,land,'library');
assert.throws(()=>E.activate(s,0,me.id,idx,null,null,[...officers.slice(0,6).map(c=>c.id),other.id]),/eligible/);
assert(officers.every(c=>!c.tapped),'invalid payment taps nothing');
E.activate(s,0,me.id,idx,null,null,officers.map(c=>c.id));assert(officers.every(c=>c.tapped),'all seven Officers pay, even summoning-sick Officers');
E.pass(s,s.priority);E.pass(s,s.priority);assert(s.pending?.ids.includes(ship.id));E.lookDone(s,0,[ship.id]);
assert(s.players[0].field.includes(ship));assert.equal(ship.counters.charge,7);assert.equal(s.players[0].library.length,1);
console.log('Picard: exact seven-Officer payment, illegal payment rejection, Spacecraft choice and seven entry counters passed');

{
const hades={"name": "Emet-Selch, Unsundered // Hades, Sorcerer of Eld", "type_line": "Legendary Creature — Elder Wizard // Legendary Creature — Avatar", "cmc": 3, "layout": "transform", "color_identity": ["B", "U"], "keywords": ["Vigilance", "Echo of the Lost", "Transform"], "card_faces": [{"name": "Emet-Selch, Unsundered", "mana_cost": "{1}{U}{B}", "type_line": "Legendary Creature — Elder Wizard", "oracle_text": "Vigilance\nWhenever Emet-Selch enters or attacks, draw a card, then discard a card.\nAt the beginning of your upkeep, if there are fourteen or more cards in your graveyard, you may transform Emet-Selch.", "power": "2", "toughness": "4"}, {"name": "Hades, Sorcerer of Eld", "mana_cost": "", "type_line": "Legendary Creature — Avatar", "oracle_text": "Vigilance\nEcho of the Lost — During your turn, you may play cards from your graveyard.\nIf a card or token would be put into your graveyard from anywhere, exile it instead.", "power": "6", "toughness": "6"}], "legalities": {"standard": "legal", "commander": "legal"}};
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);
for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=0;state.priority=0;
const x=state.players[0],source={...E.clone(hades),id:'hades',face:1,owner:0,tapped:false,sick:false};x.field.push(source);
assert.notEqual(E.support(source).kind,'manual');
const spell={name:'Free Peek',type_line:'Instant',oracle_text:'Draw a card.',mana_cost:'{0}',id:'gy-spell',owner:0};x.graveyard.push(spell);
assert(E.graveCasting(state,0,spell,'native'),'own-turn permission');
state.active=1;state.priority=0;assert.equal(E.graveCasting(state,0,spell,'native'),null,'no casting on opponent turn');state.active=0;
E.cast(state,0,spell.id,null,null,{grave:'native'});E.pass(state,state.priority);E.pass(state,state.priority);
assert(x.exile.includes(spell),'Hades exiles the resolved spell instead of returning it to the graveyard');
const forest={...land,id:'grave-land',owner:0};x.graveyard.push(forest);E.land(state,0,forest.id);assert(x.field.includes(forest));
const another={...land,id:'second-land',owner:0};x.graveyard.push(another);assert.throws(()=>E.land(state,0,another.id),/legal/,'no extra land plays');
const modal={name:'Study // Sanctuary',layout:'modal_dfc',id:'modal-land',owner:0,card_faces:[{name:'Study',type_line:'Sorcery',mana_cost:'{U}',oracle_text:'Draw a card.'},{name:'Sanctuary',type_line:'Land',mana_cost:'',oracle_text:'{T}: Add {U}.'}]};
x.graveyard.push(modal);x.landPlayed=false;x.landPlays=0;E.land(state,0,modal.id,{face:1});assert(x.field.includes(modal));assert.equal(modal.face,1,'back-face land can be played from the graveyard');
x.field=x.field.filter(c=>c!==source);assert.equal(E.graveCasting(state,0,another,'native'),null,'permission ends when source leaves');
console.log('Hades: own-turn grave casting, exile replacement, land limits and source removal passed');
}

{
const kuruk={"name":"The Legend of Kuruk // Avatar Kuruk","type_line":"Enchantment — Saga // Legendary Creature — Avatar","cmc":4,"layout":"transform","color_identity":["U"],"keywords":["Transform","Exhaust","Waterbend","Scry"],"card_faces":[{"name":"The Legend of Kuruk","mana_cost":"{2}{U}{U}","type_line":"Enchantment — Saga","oracle_text":"(As this Saga enters and after your draw step, add a lore counter.)\nI, II — Scry 2, then draw a card.\nIII — Exile this Saga, then return it to the battlefield transformed under your control."},{"name":"Avatar Kuruk","mana_cost":"","type_line":"Legendary Creature — Avatar","oracle_text":"Whenever you cast a spell, create a 1/1 colorless Spirit creature token with \"This token can't block or be blocked by non-Spirit creatures.\"\nExhaust — Waterbend {20}: Take an extra turn after this one. (While paying a waterbend cost, you can tap your artifacts and creatures to help. Each one pays for {1}. Activate each exhaust ability only once.)","power":"4","toughness":"3"}],"legalities":{"standard":"legal","commander":"legal"}};
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);
for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=0;state.priority=0;
const x=state.players[0],source={...E.clone(kuruk),id:'kuruk',face:1,owner:0,tapped:false,sick:true};x.field.push(source);
assert.notEqual(E.support(kuruk).kind,'manual','Saga recognizes its independently validated back-face keyword');
const bad=structuredClone(kuruk);bad.card_faces[1].oracle_text+='\nUnsupported made up ability.';assert.equal(E.support(bad).kind,'manual','unknown back-face rules still rejected');
const idx=E.support(source).abilities.findIndex(a=>a.exhaust);assert(idx>=0);
assert.equal(E.canActivate(state,0,source,idx),false,'waterbend cannot be activated without payment');
for(let i=0;i<19;i++)x.field.push({name:'Helper',type_line:'Artifact Creature — Construct',power:'1',toughness:'1',oracle_text:'',id:'water'+i,owner:0,tapped:false,sick:true});
assert(E.canActivate(state,0,source,idx),'twenty artifacts/creatures including the source can pay waterbend');
E.activate(state,0,source.id,idx);assert.equal(x.field.filter(c=>c.tapped).length,20,'waterbend taps twenty exact helpers, including summoning-sick creatures');
assert.equal(E.canActivate(state,0,source,idx),false,'exhaust unavailable while its first activation is on stack');
E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(state.extraTurns.length,1);assert.equal(state.extraTurns[0].seat,0);
for(const c of x.field)c.tapped=false;assert.equal(E.canActivate(state,0,source,idx),false,'untapping does not reset exhaust');
const spell={name:'Spark',type_line:'Instant',oracle_text:'Draw a card.',mana_cost:'{0}',id:'kuruk-spell',owner:0};x.hand.push(spell);
E.cast(state,0,spell.id);for(let i=0;i<4;i++)E.pass(state,state.priority);
const spirit=x.field.find(c=>c.token&&c.name==='Spirit token');assert(spirit,'casting a spell creates the printed Spirit token');
const outsider={name:'Outsider',type_line:'Creature — Human',power:'1',toughness:'1',oracle_text:''},kin={...outsider,name:'Kin',type_line:'Creature — Spirit'};
assert.equal(E.canBlock(spirit,outsider),false);assert.equal(E.canBlock(outsider,spirit),false);assert(E.canBlock(spirit,kin));assert(E.canBlock(kin,spirit));
console.log('Kuruk: independently validated faces, unknown-rule rejection, waterbend payment, extra turn and lifetime exhaust passed');
}
