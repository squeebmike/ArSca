import assert from 'node:assert/strict';
import { cardRoles, deckNeeds, buildStarter, STARTER_PLAN, NEED_JOBS, needsClient } from '../scripts/mtg/deck-lab-needs.mjs';
import { builderClient, builderHtml, builderStyles } from '../scripts/mtg/deck-lab-builder.mjs';

// Store, 2026-12-27: "Say i need removal. It gives us the best options to choose from ... It can tell you what your
// deck lacks. What it needs."
const card = (name, type_line, oracle_text, extra = {}) => ({ name, type_line, oracle_text, ...extra });
const roles = c => cardRoles(c).sort().join(',');
assert.equal(roles(card('Lightning Bolt', 'Instant', 'Lightning Bolt deals 3 damage to any target.')), 'removal');
assert.equal(roles(card('Go for the Throat', 'Instant', 'Destroy target nonartifact creature.')), 'removal');
assert.equal(roles(card('Wrath of God', 'Sorcery', "Destroy all creatures. They can't be regenerated.")), 'wipe');
assert.equal(roles(card('Llanowar Elves', 'Creature — Elf Druid', '{T}: Add {G}.', { power: '1' })), 'creature,ramp');
assert.equal(roles(card('Cultivate', 'Sorcery', 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.')), 'ramp');
assert.equal(roles(card('Divination', 'Sorcery', 'Draw two cards.')), 'draw');
assert.equal(roles(card('Counterspell', 'Instant', 'Counter target spell.')), 'counter');
assert.equal(roles(card('Heroic Intervention', 'Instant', 'Permanents you control gain hexproof and indestructible until end of turn.')), 'protect');
assert.equal(roles(card('Lightning Greaves', 'Artifact — Equipment', "Equipped creature has haste and shroud. (It can't be the target of spells or abilities.)\nEquip {0}")), 'protect');
assert.equal(roles(card('Shivan Dragon', 'Creature — Dragon', 'Flying\n{R}: Shivan Dragon gets +1/+0 until end of turn.', { power: '5' })), 'creature,threat');
assert.equal(roles(card('Grizzly Bears', 'Creature — Bear', '', { power: '2' })), 'creature');
assert.equal(roles(card('Command Tower', 'Land', '{T}: Add one mana of any color in your commander\'s color identity.')), 'land', 'a land is only a land, even with mana text');
assert.equal(roles(card('Unsummon', 'Instant', "Return target creature to its owner's hand.")), 'removal');

// The report card: a 60-card deck with too little removal and draw, and a note about flyers.
const info = { Forest: { roles: ['land'], cmc: 0, colors: [] }, Bear: { roles: ['creature'], cmc: 2, colors: ['G'] }, Bolt: { roles: ['removal'], cmc: 1, colors: ['R'] }, Giant: { roles: ['creature', 'threat'], cmc: 6, colors: ['G'] } };
const rows = [{ name: 'Forest', qty: 24, section: 'main' }, { name: 'Bear', qty: 28, section: 'main' }, { name: 'Bolt', qty: 2, section: 'main' }, { name: 'Giant', qty: 6, section: 'main' }];
const r = deckNeeds(rows, n => info[n]);
const job = id => r.jobs.find(j => j.id === id);
assert.equal(job('land').status, 'ok');
assert.equal(job('removal').have, 2); assert.equal(job('removal').status, 'low');
assert.equal(job('draw').status, 'low');
assert.equal(job('threat').status, 'ok');
assert.ok(!r.jobs.some(j => j.id === 'counter'), 'counterspells only come up for blue decks');
assert.ok(r.notes.some(n => n.id === 'fly'), 'no flyer answers and little removal');
assert.deepEqual(r.lacks.map(j => j.id), ['removal', 'draw']);
// Commander targets are bigger.
const c = deckNeeds([{ name: 'Forest', qty: 36, section: 'main' }], n => info[n], { commander: true });
assert.equal(c.jobs.find(j => j.id === 'ramp').status, 'low');

// The starter deck: fills each job in order, one card per name, lands split by color; always the same deck.
const pool = (p, n) => Array.from({ length: n }, (_, i) => ({ name: p + i }));
const pools = { removal: pool('R', 20), draw: pool('D', 20), two: pool('T', 20), threat: pool('X', 20), theme: pool('E', 30), creature: pool('C', 30), land: pool('L', 10) };
const deck = buildStarter(pools, { colors: ['G', 'B'], plan: STARTER_PLAN.sixty });
const total = deck.reduce((s, x) => s + x.qty, 0);
assert.equal(total, 60);
assert.equal(new Set(deck.map(x => x.name)).size, deck.length, 'no name twice');
assert.ok(deck.every(x => x.qty <= 4 || /^(Forest|Swamp)$/.test(x.name)));
assert.equal(deck.filter(x => x.name.startsWith('R')).reduce((s, x) => s + x.qty, 0), 7, 'seven removal spells');
assert.equal(deck.filter(x => /^(Forest|Swamp|L\d)/.test(x.name)).reduce((s, x) => s + x.qty, 0), 24, '24 lands');
assert.deepEqual(buildStarter(pools, { colors: ['G', 'B'], plan: STARTER_PLAN.sixty }), deck, 'same picks, same deck');
const cmd = buildStarter(pools, { commander: { name: 'Leader' }, colors: ['G'], plan: STARTER_PLAN.commander });
assert.equal(cmd.reduce((s, x) => s + x.qty, 0), 100);
assert.equal(cmd[0].section, 'commander');
assert.ok(cmd.every(x => x.qty === 1 || x.name === 'Forest'), 'Commander: one of each');
// A narrow theme still makes a full deck (basics fill the rest).
assert.equal(buildStarter({ removal: pool('R', 2) }, { colors: ['R'], plan: STARTER_PLAN.sixty }).reduce((s, x) => s + x.qty, 0), 60);

// Wired into the builder page.
assert.ok(builderHtml.includes('id="dln-theme"') && builderHtml.includes('id="dln-needs"'));
assert.ok(builderStyles.includes('.dln-job'));
assert.ok(builderClient.includes('renderNeeds();') && builderClient.includes(needsClient.slice(0, 80)));
assert.ok(NEED_JOBS.every(j => j.q && j.label));
new Function(builderClient);
assert.ok(!/Math\.random/.test(needsClient), 'no randomness');
console.log('deck lab needs ok');
