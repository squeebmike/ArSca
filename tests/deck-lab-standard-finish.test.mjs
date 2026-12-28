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

{
const fixtures=[{"name":"Infirmary Healer // Stream of Life","type_line":"Creature — Cat Cleric // Sorcery","mana_cost":"{1}{G} // {X}{G}","cmc":2,"power":"2","toughness":"3","layout":"prepare","color_identity":["G"],"keywords":["Prepared"],"card_faces":[{"name":"Infirmary Healer","mana_cost":"{1}{G}","type_line":"Creature — Cat Cleric","oracle_text":"This creature enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)","power":"2","toughness":"3"},{"name":"Stream of Life","mana_cost":"{X}{G}","type_line":"Sorcery","oracle_text":"Target player gains X life."}],"legalities":{"standard":"legal","commander":"legal"}},{"name":"Jadzi, Steward of Fate // Oracle's Gift","type_line":"Legendary Creature — Human Wizard // Sorcery","mana_cost":"{2}{U} // {X}{X}{U}","cmc":3,"power":"2","toughness":"4","layout":"prepare","color_identity":["U"],"keywords":["Prepared"],"card_faces":[{"name":"Jadzi, Steward of Fate","mana_cost":"{2}{U}","type_line":"Legendary Creature — Human Wizard","oracle_text":"Jadzi enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)\nWhen Jadzi enters, draw two cards, then discard two cards.","power":"2","toughness":"4"},{"name":"Oracle's Gift","mana_cost":"{X}{X}{U}","type_line":"Sorcery","oracle_text":"Create X 0/0 green and blue Fractal creature tokens, then put X +1/+1 counters on each Fractal you control."}],"legalities":{"standard":"legal","commander":"legal"}}];
for(const [i,fixture] of fixtures.entries()){
 const basic=i?{name:'Island',type_line:'Basic Land — Island',oracle_text:''}:land;
 const state=E.create([Array(60).fill(basic),Array(60).fill(basic)],{mode:'bot',random:()=>.4});E.keep(state,0);
 for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=0;state.priority=0;
 const x=state.players[0],source={...E.clone(fixture),id:'prepared-source',owner:0,prepared:true};x.field.push(source);
 assert.notEqual(E.support(source).kind,'manual');
 assert.throws(()=>E.cast(state,0,source.id,i?null:'player0',null,{prepared:true,x:2}),/mana|lands|pay/i);assert(source.prepared,'failed payment keeps preparation');assert.equal(x.hand.length,0,'failed copied cast leaves no phantom card');
 const n=i?5:3;for(let j=0;j<n;j++)x.field.push({...basic,id:'prep-mana'+j,owner:0,tapped:false});
 const before=x.life;const old={name:'Old Fractal',type_line:'Creature — Fractal',power:'1',toughness:'1',oracle_text:'',id:'old-fractal',owner:0,counters:{}};if(i)x.field.push(old);
 state.active=1;assert.throws(()=>E.cast(state,0,source.id,i?null:'player0',null,{prepared:true,x:2}),/timing|sorcery|turn|cast/i);assert(source.prepared);state.active=0;
 E.cast(state,0,source.id,i?null:'player0',null,{prepared:true,x:2});assert.equal(source.prepared,false);assert.equal(state.stack.at(-1).x,2);assert.equal(x.field.filter(c=>c.tapped).length,n,'each printed X is paid');
 assert.throws(()=>E.cast(state,0,source.id,null,null,{prepared:true,x:0}),/not prepared/);
 E.pass(state,state.priority);E.pass(state,state.priority);
 if(i){const fractals=x.field.filter(c=>c.token&&/Fractal/.test(c.type_line));assert.equal(fractals.length,2);assert(fractals.every(c=>E.pw(c)===2&&E.tg(c)===2));assert.equal(E.pw(old),3,'existing Fractals also get X counters');}
 else assert.equal(x.life,before+2);
 assert(x.field.includes(source),'prepared creature remains on battlefield');assert(!x.graveyard.some(c=>c.isPrepCopy),'spell copy disappears after resolving');
}
console.log('Prepared X: exact single/double-X costs, timing, failed-payment rollback, once-per-preparation, life and Fractal resolution passed');
}

{
const fixture={"name":"Jadzi, Steward of Fate // Oracle's Gift","type_line":"Legendary Creature — Human Wizard // Sorcery","mana_cost":"{2}{U} // {X}{X}{U}","cmc":3,"power":"2","toughness":"4","layout":"prepare","color_identity":["U"],"keywords":["Prepared"],"card_faces":[{"name":"Jadzi, Steward of Fate","mana_cost":"{2}{U}","type_line":"Legendary Creature — Human Wizard","oracle_text":"Jadzi enters prepared. (While it's prepared, you may cast a copy of its spell. Doing so unprepares it.)\nWhen Jadzi enters, draw two cards, then discard two cards.","power":"2","toughness":"4"},{"name":"Oracle's Gift","mana_cost":"{X}{X}{U}","type_line":"Sorcery","oracle_text":"Create X 0/0 green and blue Fractal creature tokens, then put X +1/+1 counters on each Fractal you control."}],"legalities":{"standard":"legal","commander":"legal"}},island={name:'Island',type_line:'Basic Land — Island',oracle_text:''};
const state=E.create([Array(60).fill(island),Array(60).fill(island)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main2';state.active=1;state.priority=1;
state.players[1].field=[{...E.clone(fixture),id:'bot-jadzi',owner:1,prepared:true},...Array.from({length:5},(_,i)=>({...island,id:'bot-island'+i,owner:1,tapped:false}))];
E.bot(state);assert.equal(state.stack.at(-1)?.x,2,'opponent chooses affordable X accounting for both X symbols');assert.equal(state.players[1].field[0].prepared,false);assert.equal(state.players[1].field.filter(c=>c.tapped).length,5);
}

{
const shrieker={"name":"Hauntwoods Shrieker","type_line":"Creature — Beast Mutant","mana_cost":"{1}{G}{G}","cmc":3,"power":"3","toughness":"3","oracle_text":"Whenever this creature attacks, manifest dread. (Look at the top two cards of your library. Put one onto the battlefield face down as a 2/2 creature and the other into your graveyard. Turn it face up any time for its mana cost if it's a creature card.)\n{1}{G}: Reveal target face-down permanent. If it's a creature card, you may turn it face up.","layout":"normal","color_identity":["G"],"keywords":["Manifest","Manifest dread"],"legalities":{"standard":"legal","commander":"legal"}};
for(const scenario of ['own-creature','opponent-creature','decline','land','spell']){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=0;state.priority=0;
 const source={...E.clone(shrieker),id:'shrieker',owner:0};state.players[0].field.push(source,...Array.from({length:2},(_,i)=>({...land,id:'reveal-mana'+i,tapped:false,owner:0})));
 assert.notEqual(E.support(source).kind,'manual');const idx=E.support(source).abilities.findIndex(a=>a.effects?.some(e=>e.t==='revealOptionalFaceUp'));assert(idx>=0);
 const seat=scenario==='opponent-creature'?1:0,printed=scenario==='land'?land:scenario==='spell'?{name:'Hidden Spell',type_line:'Sorcery',mana_cost:'{9}',oracle_text:'Draw a card.'}:{name:'Hidden Giant',type_line:'Creature — Giant',mana_cost:'{9}{G}',power:'7',toughness:'7',oracle_text:'When this creature is turned face up, draw a card.'};
 const target={...E.faceDownView(printed,'manifest'),id:'revealed-target',owner:seat,tapped:true,sick:true,counters:{'+1/+1':1},entrySerial:77};state.players[seat].field.push(target);
 assert(!E.targets(state,0,{source:source.id,abilityProfile:{kind:'spell',target:'permanent-facedown',effects:[]}}).includes(source.id),'cannot target face-up permanents');
 E.activate(state,0,source.id,idx,target.id);assert.equal(state.players[0].field.filter(c=>c.tapped).length,seat===0?3:2);
 E.pass(state,state.priority);E.pass(state,state.priority);
 if(scenario==='land'||scenario==='spell'){assert(!state.pending,'noncreatures offer no turn-up choice');assert(target.faceDown);assert(state.log.some(l=>l.includes(printed.name)),'revealed identity is public in game log');continue;}
 assert.equal(state.pending.controller,0,'ability controller chooses even for an opponent permanent');assert(state.pending.choices.some(c=>c.label.includes('Hidden Giant')));
 const before=state.players[seat].hand.length;E.lookDone(state,0,[scenario==='decline'?'decline':'turn-up']);if(state.stack.length){E.pass(state,state.priority);E.pass(state,state.priority);}
 if(scenario==='decline'){assert(target.faceDown);assert.equal(state.players[seat].hand.length,before);}
 else {assert(!target.faceDown);assert.equal(target.name,'Hidden Giant');assert.equal(E.pw(target),8);assert(target.tapped&&target.sick,'turning face up preserves tapped state and summoning sickness');assert.equal(target.counters['+1/+1'],1);assert.equal(state.players[seat].hand.length,before+1,'face-up trigger resolves without an enter trigger');assert.equal(state.players[0].field.filter(c=>c.tapped&&/Land/.test(c.type_line)).length,2,'only activation mana is paid');}
}
console.log('Hauntwoods Shrieker: reveal, caster choice, own/opponent targets, decline, noncreature rejection and free turn-up triggers passed');
}

{
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main2';state.active=state.priority=1;
const source={...{"name":"Hauntwoods Shrieker","type_line":"Creature — Beast Mutant","mana_cost":"{1}{G}{G}","cmc":3,"power":"3","toughness":"3","oracle_text":"Whenever this creature attacks, manifest dread. (Look at the top two cards of your library. Put one onto the battlefield face down as a 2/2 creature and the other into your graveyard. Turn it face up any time for its mana cost if it's a creature card.)\n{1}{G}: Reveal target face-down permanent. If it's a creature card, you may turn it face up.","layout":"normal","color_identity":["G"],"keywords":["Manifest","Manifest dread"],"legalities":{"standard":"legal","commander":"legal"}},id:'bot-shrieker',owner:1},hidden={...E.faceDownView({name:'Bot Giant',type_line:'Creature — Giant',mana_cost:'{9}',power:'6',toughness:'6',oracle_text:''},'manifest'),id:'bot-hidden',owner:1};state.players[1].field=[source,hidden,...Array.from({length:2},(_,i)=>({...land,id:'bot-reveal-mana'+i,owner:1,tapped:false}))];
E.bot(state);assert.equal(state.stack.at(-1)?.target,hidden.id,'opponent selects its own eligible face-down creature');E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(hidden.name,'Bot Giant');assert(!hidden.faceDown);assert(!state.pending);
}

{
const sita={"name":"Sita Varma, Masked Racer","type_line":"Legendary Creature — Human Rogue","mana_cost":"{G}{U}","cmc":2,"power":"2","toughness":"3","oracle_text":"Exhaust — {X}{G}{G}{U}: Put X +1/+1 counters on Sita Varma. Then you may have the base power and toughness of each other creature you control become equal to Sita Varma's power until end of turn. (Activate each exhaust ability only once.)","layout":"normal","color_identity":["G","U"],"keywords":["Exhaust"],"legalities":{"standard":"legal","commander":"legal"}},island={name:'Island',type_line:'Basic Land — Island',oracle_text:''};
for(const scenario of ['accept','decline','source-removed','zero']){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=state.priority=0;
 const x=state.players[0],source={...E.clone(sita),id:'sita',owner:0,entrySerial:101,counters:{}},other={name:'Companion',type_line:'Creature — Bear',power:'1',toughness:'1',oracle_text:'',id:'companion',owner:0,entrySerial:102,counters:{'+1/+1':1}};x.field.push(source,other);
 const idx=E.support(source).abilities.findIndex(a=>a.exhaust);assert(idx>=0);assert.equal(E.canActivate(state,0,source,idx),false);
 for(let i=0;i<5;i++)x.field.push({...land,id:'sita-forest'+i,owner:0,tapped:false});x.field.push({...island,id:'sita-island',owner:0,tapped:false});
 E.activate(state,0,source.id,idx);assert.equal(state.pending.mode,'activationX');E.lookDone(state,0,[scenario==='zero'?'0':'2']);assert.equal(x.field.filter(c=>c.tapped).length,scenario==='zero'?3:5);assert.equal(E.canActivate(state,0,source,idx),false,'exhaust is consumed on activation');
 if(scenario==='source-removed'){E.pass(state,state.priority);const removal={name:'Removal',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.',id:'sita-removal',owner:1};state.players[1].hand.push(removal);E.cast(state,1,removal.id,source.id);E.pass(state,state.priority);E.pass(state,state.priority);assert(!x.field.includes(source));}
 E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(state.pending.mode,'payOffer');
 const expected=scenario==='source-removed'||scenario==='zero'?2:4;
 assert(state.pending.payLabel.includes(expected+'/'+expected));
 E.lookDone(state,0,scenario==='decline'?[]:['pay']);
 assert.equal(E.pw(other),scenario==='decline'?2:expected+1,'base-setting keeps the recipient’s own counters');assert.equal(E.tg(other),scenario==='decline'?2:expected+1);
 if(scenario!=='source-removed'){assert.equal(E.pw(source),expected,'source excluded from team base effect');assert.equal(source.counters['+1/+1']||0,scenario==='zero'?0:2);}
 state.phase='main2';const turn=state.turn;for(let i=0;i<30&&state.turn===turn&&!state.result;i++)E.pass(state,state.priority);assert.notEqual(state.turn,turn);assert.equal(E.pw(other),2,'team base setting expires at cleanup');
 if(x.field.includes(source)){for(const c of x.field)c.tapped=false;state.priority=0;assert.equal(E.canActivate(state,0,source,idx),false,'new turn does not reset exhaust');}
}
console.log('Sita Varma: X selection, colored payment, optional base setting, counters, last-known source power, cleanup and lifetime exhaust passed');
}

{
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main2';state.active=state.priority=1;
const source={...{"name":"Sita Varma, Masked Racer","type_line":"Legendary Creature — Human Rogue","mana_cost":"{G}{U}","cmc":2,"power":"2","toughness":"3","oracle_text":"Exhaust — {X}{G}{G}{U}: Put X +1/+1 counters on Sita Varma. Then you may have the base power and toughness of each other creature you control become equal to Sita Varma's power until end of turn. (Activate each exhaust ability only once.)","layout":"normal","color_identity":["G","U"],"keywords":["Exhaust"],"legalities":{"standard":"legal","commander":"legal"}},id:'bot-sita',owner:1,entrySerial:111,counters:{}},other={name:'Ally',type_line:'Creature — Bear',power:'1',toughness:'1',oracle_text:'',id:'bot-sita-other',owner:1};state.players[1].field=[source,other,...Array.from({length:5},(_,i)=>({...land,id:'bot-sita-forest'+i,owner:1,tapped:false})),{name:'Island',type_line:'Basic Land — Island',oracle_text:'',id:'bot-sita-island',owner:1,tapped:false}];
E.bot(state);assert.equal(state.stack.at(-1)?.card.source,source.id);E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(source.counters['+1/+1'],3);assert.equal(E.pw(other),5);assert(!state.pending);
}

{
const echo={"name":"Deepfathom Echo","type_line":"Creature — Merfolk Spirit","mana_cost":"{2}{G}{U}","cmc":4,"power":"4","toughness":"4","oracle_text":"At the beginning of combat on your turn, this creature explores. Then you may have it become a copy of another creature you control until end of turn. (To have this creature explore, reveal the top card of your library. Put that card into your hand if it's a land. Otherwise, put a +1/+1 counter on this creature, then put the card back or put it into your graveyard.)","layout":"normal","color_identity":["G","U"],"keywords":["Explore"],"legalities":{"standard":"legal","commander":"legal"}};
for(const scenario of ['land','nonland','decline','source-removed']){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=state.priority=0;
 const x=state.players[0],source={...E.clone(echo),id:'echo',owner:0,entrySerial:121,counters:{}},copy={name:'Shrouded Giant',type_line:'Creature — Giant',mana_cost:'{8}',power:'7',toughness:'8',oracle_text:'Shroud\nWhen this creature enters, draw a card.',id:'echo-copy',owner:0,entrySerial:122};x.field.push(source,copy);state.players[1].field.push({...copy,id:'foe-copy',owner:1});
 const top=scenario==='nonland'?{name:'Nonland',type_line:'Sorcery',mana_cost:'{9}',oracle_text:'Draw a card.',id:'echo-top'}:{...land,id:'echo-top'};x.library=[top,...x.library];
 E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(state.phase,'begin-combat');assert.equal(state.stack.length,1,'combat trigger uses the stack and permits responses');assert.equal(x.hand.length,0);
 if(scenario==='source-removed'){const removal={name:'Remove Echo',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.',id:'echo-removal',owner:0};x.hand.push(removal);E.cast(state,0,removal.id,source.id);E.pass(state,state.priority);E.pass(state,state.priority);assert(!x.field.includes(source));}
 E.pass(state,state.priority);E.pass(state,state.priority);
 if(scenario==='nonland'){assert.equal(state.pending.mode,'explore');assert.equal(source.counters['+1/+1'],1);E.lookDone(state,0,[top.id]);assert(x.graveyard.includes(top));}else assert(x.hand.includes(top),'land goes to hand before copy choice, even if source left');
 if(scenario==='source-removed'){assert(!state.pending,'missing source cannot become a copy');continue;}
 assert.equal(state.pending.mode,'effectChoice');assert(state.pending.ids.includes(copy.id),'copy choice does not target: shroud is allowed');assert(!state.pending.ids.includes(source.id));assert(!state.pending.ids.includes('foe-copy'));
 const hand=x.hand.length;E.lookDone(state,0,[scenario==='decline'?'decline':copy.id]);
 assert.equal(x.hand.length,hand,'becoming a copy does not trigger enters');
 if(scenario==='decline')assert.equal(source.name,'Deepfathom Echo');else {assert.equal(source.name,'Shrouded Giant');assert.equal(E.pw(source),scenario==='nonland'?8:7,'explore counters remain on the copied object');assert(E.has(source,'shroud'));}
 state.phase='main2';const turn=state.turn;for(let i=0;i<30&&state.turn===turn&&!state.result;i++)E.pass(state,state.priority);assert.equal(source.name,'Deepfathom Echo');assert.equal(E.pw(source),scenario==='nonland'?5:4,'copy effect expires but counters remain');
}
console.log('Deepfathom Echo: responding to trigger, explore ordering, optional non-target copying, retained counters, source removal and cleanup passed');
}

{
const kingpin={"name":"The Kingpin of Crime","type_line":"Legendary Creature — Human Villain","mana_cost":"{1}{W}{B}","cmc":3,"power":"1","toughness":"5","oracle_text":"Extort (Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain that much life.)\nWhenever you attack, you may pay 2 life. If you do, until end of turn, creatures you control with toughness greater than their power assign combat damage equal to their toughness rather than their power.","layout":"normal","color_identity":["B","W"],"keywords":["Extort"],"legalities":{"standard":"legal","commander":"legal"}};
for(const scenario of ['pay','decline','power-change','source-removed','low-life']){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='attack';state.active=state.priority=0;
 const x=state.players[0],source={...E.clone(kingpin),id:'kingpin',owner:0,sick:false},wall={name:'Attacking Wall',type_line:'Creature — Soldier',power:'1',toughness:'5',oracle_text:'',id:'kingpin-wall',owner:0,sick:false},brute={...wall,name:'Brute',id:'kingpin-brute',power:'6',toughness:'2'};x.field=[source,wall,brute];if(scenario==='low-life')x.life=1;
 E.attack(state,0,[wall.id,brute.id]);while(state.stack.length&&!state.pending){E.pass(state,state.priority);E.pass(state,state.priority);}
 if(scenario==='low-life'){assert(!state.pending,'cannot offer an unaffordable life payment');assert.equal(x.life,1);}
 else {assert.equal(state.pending.mode,'payOffer');assert.equal(state.pending.life,2);E.lookDone(state,0,scenario==='decline'?[]:['pay']);assert.equal(x.life,scenario==='decline'?20:18);}
 if(scenario==='power-change'){const pump={name:'Power Change',type_line:'Instant',mana_cost:'{0}',oracle_text:'Target creature gets +5/+0 until end of turn.',id:'kingpin-pump',owner:0};x.hand.push(pump);E.cast(state,0,pump.id,wall.id);E.pass(state,state.priority);E.pass(state,state.priority);}
 if(scenario==='source-removed'){const removal={name:'Remove Kingpin',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.',id:'kingpin-remove',owner:0};x.hand.push(removal);E.cast(state,0,removal.id,source.id);if(state.pending?.mode==='payOffer')E.lookDone(state,0,[]);while(state.stack.length){E.pass(state,state.priority);E.pass(state,state.priority);}assert(!x.field.includes(source));}
 for(let i=0;i<40&&state.phase!=='end'&&!state.result;i++){if(state.phase==='block')E.block(state,1,{});else {E.pass(state,state.priority);E.pass(state,state.priority);}}
 const damage=scenario==='decline'||scenario==='low-life'?7:scenario==='power-change'?12:11;assert.equal(state.players[1].life,20-damage,'combat uses current toughness only while it exceeds power, and survives source removal');
 const turn=state.turn;for(let i=0;i<12&&state.turn===turn&&!state.result;i++)E.pass(state,state.priority);assert.notEqual(state.turn,turn,'turn ends normally');assert.notEqual(x.kingpinCombatTurn,state.turn,'effect does not persist into later turns');
}
console.log('Kingpin: optional life payment, low-life rejection, current-stat combat damage, source independence and expiry passed');
}

{
const ghired={"name":"Ghired, Mirror of the Wilds","type_line":"Legendary Creature — Human Shaman","mana_cost":"{R}{G}{W}","cmc":3,"power":"3","toughness":"3","oracle_text":"Haste\nNontoken creatures you control have \"{T}: Create a token that's a copy of target token you control that entered this turn.\"","layout":"normal","color_identity":["G","R","W"],"keywords":["Haste"],"legalities":{"standard":"legal","commander":"legal"}};
for(const remove of [false,true]){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=state.priority=0;
 const x=state.players[0],source={...E.clone(ghired),id:'ghired',owner:0,sick:true,entrySerial:131},helper={name:'Helper',type_line:'Creature — Bear',power:'2',toughness:'2',oracle_text:'',id:'ghired-helper',owner:0,sick:true,entrySerial:132},token={name:'Goblin Token',type_line:'Creature — Goblin',power:'1',toughness:'1',oracle_text:'',id:'ghired-token',owner:0,token:true,sick:true,tapped:false,enteredTurn:state.turn,entrySerial:133};
 const old={...token,id:'old-token',enteredTurn:state.turn-1},foe={...token,id:'foe-token',owner:1};x.field=[source,helper,token,old];state.players[1].field=[foe];E.check(state);
 const ab=c=>E.support(c).abilities?.findIndex(a=>a.ghiredCopy)??-1;assert(ab(source)>=0&&ab(helper)>=0);assert.equal(ab(token),-1,'tokens do not gain the granted ability');assert(E.canActivate(state,0,source,ab(source)),'Ghired can tap immediately because of haste');assert.equal(E.canActivate(state,0,helper,ab(helper)),false,'ordinary summoning-sick creatures cannot tap');helper.sick=false;
 const view={source:helper.id,abilityProfile:{kind:'spell',target:'own-token-entered-turn',effects:[]}},legal=E.targets(state,0,view);assert(legal.includes(token.id));assert(!legal.includes(old.id));assert(!legal.includes(foe.id));assert(!legal.includes(helper.id));
 assert.throws(()=>E.activate(state,0,helper.id,ab(helper),old.id),/target|legal/i);assert(!helper.tapped,'invalid target spends no tap cost');
 E.activate(state,0,helper.id,ab(helper),token.id);assert(helper.tapped);assert.equal(E.canActivate(state,0,helper,ab(helper)),false);
 if(remove){const spell={name:'Remove Grant',type_line:'Instant',mana_cost:'{0}',oracle_text:'Destroy target creature.',id:'ghired-remove',owner:0};x.hand.push(spell);E.cast(state,0,spell.id,source.id);E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(ab(helper),-1,'grant ends immediately when Ghired leaves');}
 E.pass(state,state.priority);E.pass(state,state.priority);const copies=x.field.filter(c=>c.token&&c!==token&&c!==old);assert.equal(copies.length,1,'activated ability resolves even after grant source leaves');assert.equal(copies[0].enteredTurn,state.turn);assert.equal(E.pw(copies[0]),1);assert.equal(ab(copies[0]),-1,'new token copies are not granted the ability');
 if(!remove){source.sick=false;E.activate(state,0,source.id,ab(source),copies[0].id);E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(x.field.filter(c=>c.token).length,4,'a newly created copy is another legal target this turn');}
}
console.log('Ghired: continuous nontoken grants, haste/summoning sickness, exact token-entry targets, tap costs and source-independent resolution passed');
}

{
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main2';state.active=state.priority=1;
const source={...{"name":"Ghired, Mirror of the Wilds","type_line":"Legendary Creature — Human Shaman","mana_cost":"{R}{G}{W}","cmc":3,"power":"3","toughness":"3","oracle_text":"Haste\nNontoken creatures you control have \"{T}: Create a token that's a copy of target token you control that entered this turn.\"","layout":"normal","color_identity":["G","R","W"],"keywords":["Haste"],"legalities":{"standard":"legal","commander":"legal"}},id:'bot-ghired',owner:1,sick:true},token={name:'Treasure',type_line:'Artifact — Treasure',oracle_text:'{T}, Sacrifice this artifact: Add one mana of any color.',token:true,id:'ghired-treasure',owner:1,enteredTurn:state.turn};state.players[1].field=[source,token];E.check(state);E.bot(state);assert.equal(state.stack.at(-1)?.target,token.id,'opponent can copy a noncreature token');E.pass(state,state.priority);E.pass(state,state.priority);const copy=state.players[1].field.find(c=>c.token&&c!==token);assert(copy&&/Artifact/.test(copy.type_line));assert.deepEqual(E.manaColors(copy),['W','U','B','R','G'],'copied Treasure retains all mana choices');const spell={name:'Spend Copied Treasure',type_line:'Sorcery',mana_cost:'{G}',oracle_text:'Draw a card.',id:'treasure-spell',owner:1};state.players[1].hand.push(spell);E.cast(state,1,spell.id,null,[copy.id]);assert(!state.players[1].field.includes(copy),'copied Treasure can be sacrificed to pay for a spell');assert(state.players[1].field.includes(token),'selected payment preserves the original Treasure');
}

{
const ajani={"name":"Ajani, Outland Chaperone","type_line":"Legendary Planeswalker — Ajani","mana_cost":"{1}{W}{W}","cmc":3,"loyalty":"3","oracle_text":"+1: Create a 1/1 green and white Kithkin creature token.\n−2: Ajani deals 4 damage to target tapped creature.\n−8: Look at the top X cards of your library, where X is your life total. You may put any number of nonland permanent cards with mana value 3 or less from among them onto the battlefield. Then shuffle.","layout":"normal","color_identity":["W"],"keywords":[],"legalities":{"standard":"legal","commander":"legal"}};
for(const decline of [false,true]){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=state.priority=0;
 const x=state.players[0],source={...E.clone(ajani),id:'ultimate-ajani',owner:0,counters:{loyalty:3},entrySerial:141};x.field.push(source);const profile=E.support(source),idx=profile.abilities.findIndex(a=>a.loyalty===-8);assert(idx>=0&&profile.abilities.every(a=>!a.byHand));assert.equal(E.canActivate(state,0,source,idx),false,'eight loyalty required');source.counters.loyalty=8;
 const small={name:'Small',type_line:'Creature — Bear',power:'2',toughness:'2',mana_cost:'{2}{G}',cmc:3,oracle_text:'',id:'ajani-small',owner:0},artifact={name:'Artifact',type_line:'Artifact',mana_cost:'{2}',cmc:2,oracle_text:'',id:'ajani-artifact',owner:0},walker={name:'Visitor',type_line:'Planeswalker — Visitor',mana_cost:'{2}{U}',cmc:3,loyalty:'2',oracle_text:'+1: Draw a card.',id:'ajani-walker',owner:0},ground={...land,id:'ajani-land',cmc:0,owner:0},spell={name:'Instant',type_line:'Instant',mana_cost:'{U}',cmc:1,oracle_text:'Draw a card.',id:'ajani-instant',owner:0},large={...small,name:'Large',mana_cost:'{4}',cmc:4,id:'ajani-large'},hidden={...artifact,id:'ajani-beyond-look'};
 x.library=[small,ground,spell,artifact,large,walker,hidden];E.activate(state,0,source.id,idx);assert(!x.field.includes(source));assert(x.graveyard.includes(source),'zero-loyalty Ajani dies before ultimate resolves');x.life=6;
 E.pass(state,state.priority);E.pass(state,state.priority);assert.equal(state.pending.mode,'selectTop');assert.equal(state.pending.shown.length,6,'life total is read at resolution');assert.deepEqual(new Set(state.pending.ids),new Set([small.id,artifact.id,walker.id]));assert(!state.pending.ids.includes(hidden.id));
 assert.throws(()=>E.lookDone(state,0,[ground.id]),/choose|permitted|selection|legal/i);assert(!x.field.includes(ground),'invalid land selection changes no battlefield');
 E.lookDone(state,0,decline?[]:[small.id,artifact.id,walker.id]);
 assert.equal(x.field.length,decline?0:3);if(!decline){assert(x.field.every(c=>!c.tapped));assert.equal(walker.counters.loyalty,2,'selected planeswalker enters with normal loyalty');assert(small.sick);}
 const expected=decline?[small,ground,spell,artifact,large,walker,hidden]:[ground,spell,large,hidden];assert.deepEqual(x.library.map(c=>c.id).sort(),expected.map(c=>c.id).sort(),'all unselected and unseen cards remain in shuffled library');assert(!state.pending);
}
console.log('Ajani: loyalty cost, source death, life-at-resolution look, exact eligibility, optional subset, permanent entry and complete library conservation passed');
}

{
for(const hasHost of [false,true]){
 const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main1';state.active=state.priority=0;
 const x=state.players[0],source={...{"name":"Ajani, Outland Chaperone","type_line":"Legendary Planeswalker — Ajani","mana_cost":"{1}{W}{W}","cmc":3,"loyalty":"3","oracle_text":"+1: Create a 1/1 green and white Kithkin creature token.\n−2: Ajani deals 4 damage to target tapped creature.\n−8: Look at the top X cards of your library, where X is your life total. You may put any number of nonland permanent cards with mana value 3 or less from among them onto the battlefield. Then shuffle.","layout":"normal","color_identity":["W"],"keywords":[],"legalities":{"standard":"legal","commander":"legal"}},id:'aura-ajani',owner:0,counters:{loyalty:8}},host={name:'Shrouded Host',type_line:'Creature — Bear',oracle_text:'Shroud',power:'2',toughness:'2',id:'aura-host',owner:0};x.field=[source,...(hasHost?[host]:[])];x.life=2;
 const aura={name:'Library Aura',type_line:'Enchantment — Aura',mana_cost:'{G}',cmc:1,oracle_text:'Enchant creature\nEnchanted creature gets +1/+1.',id:'ajani-aura',owner:0},newCreature={name:'New Creature',type_line:'Creature — Bear',power:'2',toughness:'2',oracle_text:'',cmc:2,mana_cost:'{1}{G}',id:'ajani-new-creature',owner:0};x.library=[aura,newCreature];const idx=E.support(source).abilities.findIndex(a=>a.loyalty===-8);E.activate(state,0,source.id,idx);E.pass(state,state.priority);E.pass(state,state.priority);E.lookDone(state,0,[aura.id,newCreature.id]);
 if(hasHost){assert.equal(state.pending.mode,'effectChoice');assert(state.pending.ids.includes(host.id),'noncast Aura can enchant a shrouded host');assert(!state.pending.ids.includes(newCreature.id),'simultaneously entering creatures are not available as Aura hosts');E.lookDone(state,0,[host.id]);assert(x.field.includes(aura));assert.equal(aura.attachedTo,host.id);assert.equal(E.pw(host),3);}
 else {assert(!state.pending);assert(!x.field.includes(aura));assert(x.library.includes(aura),'Aura without a legal existing host stays in the library and is shuffled');}
 assert(x.field.includes(newCreature));
}
}

{
const state=E.create([Array(60).fill(land),Array(60).fill(land)],{mode:'bot',random:()=>.4});E.keep(state,0);for(const x of state.players){x.hand=[];x.field=[];}state.phase='main2';state.active=state.priority=1;const x=state.players[1],source={...{"name":"Ajani, Outland Chaperone","type_line":"Legendary Planeswalker — Ajani","mana_cost":"{1}{W}{W}","cmc":3,"loyalty":"3","oracle_text":"+1: Create a 1/1 green and white Kithkin creature token.\n−2: Ajani deals 4 damage to target tapped creature.\n−8: Look at the top X cards of your library, where X is your life total. You may put any number of nonland permanent cards with mana value 3 or less from among them onto the battlefield. Then shuffle.","layout":"normal","color_identity":["W"],"keywords":[],"legalities":{"standard":"legal","commander":"legal"}},id:'bot-ajani',owner:1,counters:{loyalty:8}};x.field=[source];x.life=3;
const small={name:'Bot Reward',type_line:'Creature — Bear',mana_cost:'{1}{G}',cmc:2,power:'2',toughness:'2',oracle_text:'',id:'bot-ajani-reward',owner:1};x.library=[small,{...land,id:'bot-ajani-land'}, {...land,id:'bot-ajani-land2'}];E.bot(state);assert(x.graveyard.includes(source),'opponent can choose the affordable ultimate');E.pass(state,state.priority);E.pass(state,state.priority);assert(x.field.includes(small));assert(!state.pending);
}
