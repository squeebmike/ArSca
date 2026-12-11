// Cards that are ONE unread line away from working, grouped by that line. The best place to pick the next batch.
//   node scripts/mtg/deck-lab-tools/clusters.mjs standard 40
import {E,load} from './engine.mjs';
import {unsupportedCard} from './card-support.mjs';
const cl=new Map();let near=0,auto=0;const cards=load(process.argv[2]||'standard');
for(const c of cards){const issue=unsupportedCard(E,c);if(!issue){auto++;continue;}const u=issue.lines;if(u.length!==1)continue;near++;
 const k=String(u[0]).replace(/\d+/g,'N').replace(/\{[WUBRGC]\}/g,'{M}').replace(/\b(white|blue|black|red|green)\b/g,'COLOR');cl.set(k,[...(cl.get(k)||[]),c.name]);}
console.log('cards',cards.length,'auto',auto,(100*auto/cards.length).toFixed(1)+'%','one-line-away',near);
for(const [k,v] of [...cl].sort((a,b)=>b[1].length-a[1].length).slice(0,+process.argv[3]||40))console.log(v.length,k.slice(0,150),'::',v.slice(0,3).join('; '));
