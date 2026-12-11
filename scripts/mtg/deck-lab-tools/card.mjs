// Says whether named cards work, and the line that stops each one.
//   node scripts/mtg/deck-lab-tools/card.mjs "Archon's Glory" "Fortress Kin-Guard"
import {E,load} from './engine.mjs';
import {unsupportedCard} from './card-support.mjs';
const all=new Map();for(const f of ['standard','commander','top1000'])try{for(const c of load(f))if(!all.has(c.name))all.set(c.name,c);}catch(err){if(err.code!=='ENOENT')throw err;}
for(const n of process.argv.slice(2)){const c=all.get(n);if(!c){console.log('?? '+n+' (not in the downloaded lists)');continue;}const issue=unsupportedCard(E,c);console.log((issue?'MANUAL ':'ok     ')+n+(issue?' :: '+issue.lines.join(' | ').slice(0,200):''));}
