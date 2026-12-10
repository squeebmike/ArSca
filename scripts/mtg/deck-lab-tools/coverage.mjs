// How many cards in a list the engine plays, and why the rest are manual.
//   node scripts/mtg/deck-lab-tools/coverage.mjs standard          (add "quiet" to skip the top unread lines)
import {E,load} from './engine.mjs';
const cards=load(process.argv[2]||'standard'),by={},reasons={},lines=new Map();let ok=0;
for(const c of cards){const p=E.support(c);by[p.kind]=(by[p.kind]||0)+1;if(p.kind!=='manual'){ok++;continue;}reasons[p.reason]=(reasons[p.reason]||0)+1;
 for(const l of p.unknown||[p.line||p.reason]){const k=String(l).replace(/\d+/g,'N').replace(/\{[WUBRGC]\}/g,'{M}');lines.set(k,(lines.get(k)||0)+1);}}
console.log('cards',cards.length,'automated',ok,(100*ok/cards.length).toFixed(1)+'%',JSON.stringify(by));
console.log(JSON.stringify(reasons));
if(process.argv[3]!=='quiet'){console.log('--- most common unread lines');for(const [l,n] of [...lines].sort((a,b)=>b[1]-a[1]).slice(0,60))console.log(n,l);}
