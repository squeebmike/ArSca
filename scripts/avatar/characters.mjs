// The characters the stage, the character select and the dashboard can pick from. Plain data so the Worker (the
// Live Studio room) can check picks against it too.
// To add Shawn or Champ: put the .vrm in assets/avatars/ and add a line here, e.g.
//   { id: 'shawn', name: 'SHAWN', file: 'assets/avatars/shawn.vrm', color: '#ff4fd8', tag: 'THE COLLECTOR', intro: 'point' },
// `intro` is the move they do after the character select (scripts/avatar/moves.mjs).
export const CHARACTERS = [
  { id: 'blank', name: 'BLANK', file: 'assets/avatars/mana-blank.vrm', color: '#7c3aed', tag: 'TEST DUMMY #1', intro: 'celebrate' },
  { id: 'blank-teal', name: 'BLANK II', file: 'assets/avatars/mana-blank-teal.vrm', color: '#0fb5a0', tag: 'TEST DUMMY #2', intro: 'point' },
  { id: 'robo', name: 'ROBO', kind: 'mannequin', color: '#18ffb4', tag: 'THE JOINTED ONE', intro: 'wave' },
];
export const characterById = id => CHARACTERS.find(c => c.id === id) || null;
