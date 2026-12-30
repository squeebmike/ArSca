// Safety check for generic readers: which cards' engine readings changed against a git revision (default HEAD).
// Lists already-automatic cards whose reading changed, so a broad new reader can't silently re-read them.
//   node scripts/mtg/deck-lab-tools/reading-diff.mjs [rev]   (SHOW="Card Name" prints both readings of one changed card)
import {execFileSync} from 'node:child_process';
import {load} from './engine.mjs';
import {deckLabEngineSource as NEW} from '../deck-lab-match.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const rev=process.argv[2]||'HEAD';
const old=execFileSync('git',['show',rev+':scripts/mtg/deck-lab-match.mjs'],{cwd:root,maxBuffer:1<<28}).toString();
const tmp=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dl-')),'old-engine.mjs');fs.writeFileSync(tmp,old);
const {deckLabEngineSource:OLD}=await import('file://'+tmp);
const En=new Function(NEW+'return Engine;')(),Eo=new Function(OLD+'return Engine;')();
const seen=new Set();// key order is ignored by comparing sorted JSON
const norm=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);let changed=0,newly=0;
for(const f of ['commander','standard'])for(const c of load(f)){if(seen.has(c.name))continue;seen.add(c.name);
 let a,b;try{a=norm(Eo.support(c));}catch(e){a='ERR';}try{b=norm(En.support(c));}catch(e){b='ERR '+e.message;}
 if(a===b)continue;const om=JSON.parse(a==='ERR'?'{}':a).kind==='manual';
 if(om){newly++;if(process.env.NEWLY)console.log("NEW",c.name);continue;}changed++;if(changed<=40)console.log('CHANGED',c.name);if(process.env.SHOW===c.name)console.log(' old',a,'\n new',b);}
console.log('newly read (were manual):',newly,'| changed readings of already-automatic cards:',changed);
