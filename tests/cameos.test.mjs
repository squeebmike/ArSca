import fs from 'node:fs';
import assert from 'node:assert/strict';
// 2026-11-30: "Hulk Smashley ... 3d and graphics as good if not better than Ice Berg. We need a jedi squirrel and
// fister's wife is prettyhippie ... New fister version? ... Build the avatars as cameos and their own section to trigger
// them." Three new 3D characters and two new Mr Fisters, on his pop-up stage, from their own CAMEOS section.
const THREE = await import('../assets/vendor/three-0.160.0.module.min.js');
const { CAMEOS } = await import('../scripts/cameos-3d.mjs');
const M = await import('../scripts/live-studio-model.mjs');
const NEW = ['smashley', 'prettyhippie', 'squirrel', 'fisterclaws', 'fisterink'];
for (const id of ['smashley', 'prettyhippie', 'squirrel']) {
  const root = new THREE.Group(), m = CAMEOS[id](root); let n = 0; root.traverse(o => { if (o.isMesh) n++; });
  assert.ok(n > 60, id + ' is a real model (' + n + ' meshes)');
  for (const t of [0, 0.4, 1.1, 2.9, 5.5, 7.4, 12]) m.tick(t); // every moment of its loop runs
  m.mode?.('play', true);
}
const src = fs.readFileSync('scripts/cameos-3d.mjs', 'utf8'), s3 = fs.readFileSync('scripts/live-studio-3d.mjs', 'utf8');
assert.ok(!/Math\.random/.test(src), 'nothing random -- every overlay shows the same moment');
assert.ok(s3.includes("import { CAMEOS } from './cameos-3d.mjs?v=1';") && s3.includes('  ...CAMEOS,') && s3.includes('  fisterclaws(root) {') && s3.includes('  fisterink(root) {'));
for (const k of NEW) { assert.ok(M.EFFECTS.includes(k), k); assert.equal(M.makeEffect(k, M.DEFAULT_STUDIO, 0).endsAt, 7500); assert.ok(M.EFFECT_LABELS[k]); }
const ov = fs.readFileSync('scripts/live-studio-overlay.mjs', 'utf8'), ctl = fs.readFileSync('scripts/live-studio-controls.js', 'utf8'), css = fs.readFileSync('assets/live-studio.css', 'utf8');
assert.ok(ov.includes("const CAMEOS_3D=['smashley','prettyhippie','squirrel','fisterclaws','fisterink'];") && ov.includes('if(CAMEOS_3D.includes(e.kind)&&fisterView){') && ov.includes("import('./live-studio-3d.mjs?v=8')"));
for (const k of NEW) { assert.ok(ov.includes("case '" + k + "': return ['"), k + ' has its words'); assert.ok(css.includes('#mana-fister[data-cameo=' + k + ']'), k + ' has its glow'); assert.ok(ctl.includes("['" + k + "','"), k + ' has a button'); }
assert.ok(ctl.includes('<h3>🎭 Cameos</h3>') && ctl.includes("host.querySelector('#mana-cameos').onclick=host.querySelector('#mana-effects').onclick;"));
console.log('Cameos: Hulk Smashley, PrettyHippie, the Squirrel Knight, Clawed + Ink & Blossom Fister: passed');
