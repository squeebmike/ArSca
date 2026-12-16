// Compare distinct automated cards against an earlier Git revision.
//   node scripts/mtg/deck-lab-tools/coverage-delta.mjs 813f6c4
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {E,load} from './engine.mjs';
import {unsupportedCard} from './card-support.mjs';

const [revision,...lists]=process.argv.slice(2);
if(!revision||revision.startsWith('-')){
 console.error('Usage: node scripts/mtg/deck-lab-tools/coverage-delta.mjs <revision> [list ...]');
 process.exit(1);
}
const root=fileURLToPath(new URL('../../../',import.meta.url));
const oldSource=execFileSync('git',['show',revision+':scripts/mtg/deck-lab-match.mjs'],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
const {deckLabEngineSource}=await import('data:text/javascript;base64,'+Buffer.from(oldSource).toString('base64'));
const oldEngine=new Function(deckLabEngineSource+'return Engine;')();
const all=new Map();
for(const list of lists.length?lists:['standard','commander'])for(const card of load(list))all.set(card.name,card);
const added=[],lost=[];
let before=0,after=0;
for(const card of all.values()){
 const was=!unsupportedCard(oldEngine,card),is=!unsupportedCard(E,card);
 if(was)before++;
 if(is)after++;
 if(is&&!was)added.push(card.name);
 if(was&&!is)lost.push(card.name);
}
console.log(JSON.stringify({revision,cards:all.size,before,after,net:after-before,added:added.sort(),lost:lost.sort()},null,2));
