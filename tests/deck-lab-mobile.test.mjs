import assert from 'node:assert/strict';
import {deckLabBody,deckLabClient} from '../scripts/mtg/deck-lab-page.mjs';
import {mobileStyles,mobileClient} from '../scripts/mtg/deck-lab-mobile.mjs';
import {polishClient,polishStyles} from '../scripts/mtg/deck-lab-polish.mjs';
import {feelStyles,feelHtml,feelClient} from '../scripts/mtg/deck-lab-feel.mjs';
new Function(deckLabClient);
const html=deckLabBody();
// The phone layer is on the page, and runs after the table tools but before polish (which stays last).
assert(html.includes(mobileStyles));assert(deckLabClient.includes(mobileClient));assert(deckLabClient.endsWith(polishClient));
assert(deckLabClient.indexOf(mobileClient)<deckLabClient.indexOf(polishClient));
// 1. The hand fits the screen (overlap computed from the card count) and lifts/scrubs under the thumb.
assert.match(mobileClient,/function fitHand\(\)/);assert.match(mobileStyles,/margin-left:var\(--dl-overlap/);
assert.match(mobileStyles,/\[data-touched="true"\]\{transform:translateY\(-22px\) scale\(1\.12\)/);
// Holding a card: big centered card, no browser image menu.
assert.match(mobileStyles,/#dl-zoom\{left:50%!important;top:50%!important;width:min\(440px,92vw/);assert.match(mobileStyles,/-webkit-touch-callout:none/);assert.match(polishStyles,/#dl-zoom\{position:fixed;z-index:2147483000;/,'the big card sits above the full-screen match');
// Phone portrait battlefield at a glance: names on permanents, lands as colored chips, no magnifier buttons, Play not floating.
assert.match(mobileStyles,/\.dl-creatures \.dl-caption\{display:block!important;position:absolute/);
assert.match(mobileStyles,/\.dl-lands \[data-mana\^="B"\]/);assert.match(mobileStyles,/\.dl-creatures \.dl-peek,#deck-lab\.dl-playing \.dl-lands \.dl-peek\{display:none\}/);
assert.match(deckLabClient,/data-mana="'/);
assert(mobileStyles.includes('@media(max-width:700px) and (orientation:portrait),(orientation:landscape) and (max-height:600px){'),'labels and land chips in portrait and landscape');assert.match(mobileStyles,/grid-template-columns:minmax\(0,1fr\) 112px!important/);
assert.match(mobileClient,/addEventListener\('contextmenu'/);
assert.match(mobileClient,/scrubbedAt=Date\.now\(\)/,'sliding to another card never plays it on release');
// 2. 44px to a thumb: buttons on coarse pointers, and a larger hit area around small controls.
assert.match(mobileStyles,/@media\(pointer:coarse\)\{[^]*min-height:44px!important/);
assert.match(mobileStyles,/\.dl-match \.dl-peek::after\{content:'';position:absolute;inset:-11px\}/);
assert.match(mobileClient,/moreIds=\['dl-end','dl-edit','dl-focus','dl-view-log','dl-rematch','dl-export'\]/);
// 3. Landscape phone: opponent top, you in the middle, hand along the bottom edge, actions in a right column.
assert.match(mobileStyles,/grid-template-areas:'opponent controls' 'human controls'!important/);
assert.match(mobileStyles,/#dl-human>\.dl-hand-zone\{position:fixed;left:max\(6px,env\(safe-area-inset-left\)\)/);
// 4. Pods: a picker with each opponent's picture, name, life and a check opens that board; it follows the turn.
assert.match(mobileClient,/<span class="dl-sp-label">Viewing:<\/span>/);
assert.match(mobileClient,/aria-selected="'\+\(p===podView\)/);assert.match(mobileClient,/\(p===podView\?'✓':''\)/);
assert.match(mobileClient,/if\(podFollow!==s\.active\)\{podFollow=s\.active;if\(s\.active>0&&!s\.players\[s\.active\]\.eliminated\)podView=s\.active;\}/);
assert.match(deckLabClient,/data-seat="'\+\(i\+1\)\+'"/);assert.match(deckLabClient,/classList\.toggle\('dl-pod',s\.players\.length>2\)/);
// 5. Room sizes offered on the page.
for(const n of [2,3,4,5,6,8])assert(html.includes('<option value="'+n+'">'+n+' players'),'room size '+n);
// Feel: opponent spotlight, life/damage pops, death flash, grave/exile viewer, turn buzz; runs before polish.
assert(html.includes(feelStyles)&&html.includes(feelHtml)&&deckLabClient.includes(feelClient));
assert(deckLabClient.indexOf(feelClient)<deckLabClient.indexOf(polishClient));
for(const id of ['dl-spot','dl-zones','dl-zones-strip','dl-zones-close'])assert(html.includes('id="'+id+'"'),id);
assert.match(feelClient,/t\.controller===0\|\|prev\.stack\.has\(key\)/,'spotlight only the other side');
assert.match(feelClient,/feelPop\(document\.querySelector\('#dl-match \.dl-life\[data-player="'\+p\+'"\]'\)/);
assert.match(feelClient,/className='dl-ghost'/);assert.match(feelStyles,/prefers-reduced-motion:reduce/);
assert.match(feelClient,/s\.mode==='bot'&&!s\.result&&navigator\.vibrate/);
assert.match(deckLabClient,/<summary data-zones="'\+p\+'">Grave /);assert.match(feelClient,/if\(found\)interactCard\(found\.c,found\)/);
assert(!/Math\.random/.test(feelClient),'no chance in the feel layer');
// Landscape hand: taller, wider cards, and the board leaves room for it.
assert.match(mobileStyles,/bottom:0;height:80px;z-index:25/);assert.match(mobileStyles,/\.dl-own-hand \.dl-cardwrap\{width:76px!important/);assert.match(mobileStyles,/padding:3px 3px 82px!important/);
console.log('deck-lab mobile ok');
