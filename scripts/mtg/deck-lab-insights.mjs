// Deck overview + bracket panel (2026-12-21). Shown under each loaded deck: stat tiles, mana curve,
// card types, and for Commander decks the bracket estimate with a Bracket 1-5 checklist.
import {deckLabBracketSource} from './deck-lab-bracket.mjs';

export const insightsStyles=String.raw`
.dli{margin:12px 0 4px;display:grid;gap:12px}
.dli-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.dli-tile{background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#2c3f4a);border-radius:12px;padding:10px 12px;min-width:0}
.dli-tile small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--wo-text-sub,#9fb0b8)}
.dli-tile b{font-size:24px;line-height:1.2}.dli-tile span{color:var(--wo-text-sub,#9fb0b8);font-size:13px;margin-left:4px}
.dli-pips{display:flex;gap:4px;margin-top:4px}.dli-pip{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:800 11px system-ui;color:var(--wo-on-button,#17232d);border:1px solid rgba(0,0,0,.35)}
.dli-pip.W{background:#f6f0d6}.dli-pip.U{background:#9cc7ea}.dli-pip.B{background:#5d5258;color:#fff}.dli-pip.R{background:#f1a07f}.dli-pip.G{background:#9fd3a5}.dli-pip.C{background:#cfd4d6}
.dli-cols{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.dli-box{background:var(--wo-surface,#101d26);border:1px solid var(--wo-border,#2c3f4a);border-radius:12px;padding:12px}
.dli-box h3{margin:0 0 2px;font-size:15px}.dli-box .dl-note{margin:0 0 8px;font-size:12px}
.dli-curve{display:flex;align-items:flex-end;gap:6px;height:120px;padding-top:16px}
.dli-curve div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:11px;color:var(--wo-text-sub,#c9d6da)}
.dli-curve i{display:block;width:100%;max-width:34px;border-radius:5px 5px 2px 2px;background:linear-gradient(#f3cf8c,#d79c45);min-height:2px}
.dli-curve em{font-style:normal;margin-bottom:3px;font-weight:700}.dli-curve u{text-decoration:none;margin-top:4px;color:var(--wo-text-sub,#9fb0b8)}
.dli-types{display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;align-items:center;font-size:13px}
.dli-types s{text-decoration:none;display:block;height:8px;border-radius:4px;background:#253742;overflow:hidden}.dli-types s i{display:block;height:100%;background:var(--wo-accent,#6fc3ba);border-radius:4px}
.dli-types b{text-align:right}
.dli-bracket{display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:start}
.dli-badge{width:54px;height:54px;border-radius:14px;display:grid;place-items:center;font:800 28px system-ui;color:var(--wo-on-button,#17232d);background:var(--dl-gold,#efc379)}
.dli-badge.b4{background:#f1a07f}.dli-badge.b5{background:#f17f8f}
.dli-bracket h3{margin:0;font-size:17px}.dli-bracket h3 span{font-weight:500;color:var(--wo-text-sub,#9fb0b8);font-size:13px}
.dli-bracket ul{margin:6px 0;padding-left:18px;font-size:14px;line-height:1.5}.dli-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.dli-chips span{font-size:12px;padding:3px 8px;border-radius:999px;background:#2a2230;border:1px solid #6b4f7a}
.dli-check{grid-column:1/-1}.dli-check summary{cursor:pointer;font-weight:650;min-height:44px;display:flex;align-items:center}
.dli-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
.dli-table{border-collapse:collapse;width:100%;font-size:13px}
.dli-table th,.dli-table td{padding:7px 6px;text-align:center;border-bottom:1px solid #23343e}
.dli-table td{white-space:nowrap}.dli-table th:first-child,.dli-table td:first-child{text-align:left;white-space:normal}
.dli-table th small{display:block;font-weight:500;color:var(--wo-text-sub,#9fb0b8);font-size:10px}
.dli-table .on{background:rgba(239,195,121,.12)}.dli-table th.on{color:var(--dl-gold,#efc379)}
.dli-table .over{color:#ff9f8f;font-weight:700}.dli-yes{color:#9ee1a6;font-weight:700}.dli-no{color:#ff9f8f;font-weight:700}
@media(max-width:640px){.dli-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.dli-cols{grid-template-columns:1fr}.dli-bracket{grid-template-columns:1fr}.dli-badge{width:46px;height:46px;font-size:24px}.dli-table{font-size:11px}.dli-table th,.dli-table td{padding:6px 2px}.dli-table th small{font-size:9px}}
`;

export const insightsClient=deckLabBracketSource+String.raw`
const Insights=(()=>{
 const isLand=c=>/\bLand\b/.test(String(c.type_line||'').split(' // ')[0]);
 const TYPES=['Land','Creature','Instant','Sorcery','Artifact','Enchantment','Planeswalker','Battle'];
 function stats(cards){
  const main=cards.filter(c=>c.deckSection!=='sideboard'),nonCmd=main.filter(c=>c.deckSection!=='commander');
  const lands=main.filter(isLand).length,spells=nonCmd.filter(c=>!isLand(c));
  const curve=[0,0,0,0,0,0,0,0];for(const c of spells)curve[Math.min(7,Math.max(0,Math.floor(Number(c.cmc)||0)))]++;
  const avg=spells.length?spells.reduce((t,c)=>t+(Number(c.cmc)||0),0)/spells.length:0;
  const types=TYPES.map(t=>[t,main.filter(c=>new RegExp('\\b'+t+'\\b').test(String(c.type_line||'').split(' // ')[0].split(' — ')[0])).length]).filter(x=>x[1]);
  const ci=[...new Set(main.flatMap(c=>c.color_identity||[]))];const colors=['W','U','B','R','G'].filter(x=>ci.includes(x));
  return {total:main.length,lands,avg,curve,types,colors:colors.length?colors:['C']};
 }
 const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function overviewHtml(cards,size){
  const s=stats(cards),top=Math.max(1,...s.curve),most=Math.max(1,...s.types.map(t=>t[1]));
  return '<div class="dli-tiles"><div class="dli-tile"><small>Cards</small><b>'+s.total+'</b>'+(size?'<span>/ '+size+'</span>':'')+'</div>'+
   '<div class="dli-tile"><small>Lands</small><b>'+s.lands+'</b><span>'+(s.total?Math.round(100*s.lands/s.total):0)+'%</span></div>'+
   '<div class="dli-tile"><small>Avg mana value</small><b>'+s.avg.toFixed(2)+'</b><span>nonland</span></div>'+
   '<div class="dli-tile"><small>Colors</small><div class="dli-pips">'+s.colors.map(c=>'<span class="dli-pip '+c+'">'+c+'</span>').join('')+'</div></div></div>'+
   '<div class="dli-cols"><div class="dli-box"><h3>Mana curve</h3><p class="dl-note">Nonland cards'+(cards.some(c=>c.deckSection==='commander')?', commander not counted':'')+'</p><div class="dli-curve" role="img" aria-label="Mana curve: '+s.curve.map((n,i)=>(i===7?'7 or more':i)+' mana '+n).join(', ')+'">'+
   s.curve.map((n,i)=>'<div><em>'+(n||'')+'</em><i style="height:'+Math.round(100*n/top)+'%"></i><u>'+(i===7?'7+':i)+'</u></div>').join('')+'</div></div>'+
   '<div class="dli-box"><h3>Card types</h3><p class="dl-note">A card can count as two types</p><div class="dli-types">'+
   s.types.map(([t,n])=>'<span>'+(t==='Sorcery'?'Sorceries':t+'s')+'</span><s><i style="width:'+Math.round(100*n/most)+'%"></i></s><b>'+n+'</b>').join('')+'</div></div></div>';
 }
 function bracketHtml(cards){
  const r=Bracket.check(cards),L=Bracket.LIMITS,lim=v=>v===Infinity?'any':v;
  const rows=[['gameChangers','Game Changers'],['fastMana','Fast-mana Game Changers'],['combos','Two-card combos'],['extraTurns','Extra-turn cards'],['landDenial','Mass land denial']];
  const head='<tr><th>Limit</th>'+[1,2,3,4,5].map(b=>'<th class="'+(b===r.bracket?'on':'')+'">B'+b+'<small>'+Bracket.NAMES[b]+'</small></th>').join('')+'</tr>';
  const body=rows.map(([k,label])=>'<tr><td>'+label+'</td>'+[1,2,3,4,5].map(b=>{const over=r.counts[k]>L[k][b-1];return '<td class="'+(b===r.bracket?'on ':'')+(over?'over':'')+'">'+r.counts[k]+' / '+lim(L[k][b-1])+'</td>';}).join('')+'</tr>').join('')+
   '<tr><td><b>Fits</b></td>'+r.fits.map((ok,i)=>'<td class="'+(i+1===r.bracket?'on':'')+'"><span class="'+(ok?'dli-yes">Yes':'dli-no">No')+'</span></td>').join('')+'</tr>';
  return '<div class="dli-box dli-bracket"><div class="dli-badge b'+r.bracket+'" aria-hidden="true">'+r.bracket+'</div><div><h3>'+e(r.label)+' <span>estimated</span></h3>'+
   '<p class="dl-note" style="margin:2px 0">'+(r.turns?'Games at this bracket usually last about '+r.turns+' turns. ':'')+(r.bracket===2?'A theme deck with no upgrades can also call itself Bracket 1 · Exhibition. ':'')+'Rules as updated Dec 14, 2026.</p>'+
   '<ul>'+r.reasons.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>'+
   (r.gameChangers.length?'<div class="dli-chips" aria-label="Game Changers">'+r.gameChangers.map(n=>'<span>'+e(n)+'</span>').join('')+'</div>':'')+
   (r.tutors.length>3?'<p class="dl-note">'+r.tutors.length+' tutors — lots of tutors makes a deck play like a higher bracket.</p>':'')+'</div>'+
   '<details class="dli-check"><summary>Bracket checklist</summary><div class="dli-scroll"><table class="dli-table">'+head+body+'</table></div><p class="dl-note">Counts from this list. Talk it over with your table; how you play matters too.</p></details></div>';
 }
 return {stats,overviewHtml,bracketHtml};
})();
(()=>{
 if(typeof preview!=='function')return;
 const base=preview;
 preview=function(p){
  base(p);
  const box=$('dl-summary-'+p);if(!box||!decks[p])return;
  let el=document.getElementById('dl-insights-'+p);
  if(!el){el=document.createElement('section');el.id='dl-insights-'+p;el.className='dli';el.setAttribute('aria-label','Deck overview');box.after(el);}
  const format=selectedFormat(),cmd=Engine.isCommanderFormat(format),size=cmd?(Engine.FORMATS?.[format]?.size||(format==='standardbrawl'?60:100)):(format==='casual'?0:60);
  el.innerHTML=Insights.overviewHtml(decks[p].cards,size)+(cmd?Insights.bracketHtml(decks[p].cards):'');
 };
})();
`;
