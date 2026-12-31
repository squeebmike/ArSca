// DECK LAB TABS (store, 2026-12-28: "Decklab needs to be organized. There's so much on one page. I don't know how to use
// it or where to tap or click"). The page's sections go behind five tabs, one shown at a time, each with one line saying
// what it is for. Sections keep their ids, so every existing button still works: anything that scrolls to, focuses or
// opens something in another tab switches to that tab first.
export const tabsStyles = `
.dl .dl-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 12px}
.dl .dl-tabs::-webkit-scrollbar{display:none}
.dl .dl-tabs button{flex:0 0 auto;min-height:46px;padding:8px 14px;border-radius:999px;border:1px solid #39505b;background:#14232b;color:#dbe7e9;font-weight:700;font-size:15px;white-space:nowrap}
@media(max-width:600px){.dl .dl-tabs{display:grid;grid-template-columns:repeat(3,1fr)}.dl .dl-tabs button{padding:8px 6px;font-size:14px}}
.dl .dl-tabs button[aria-selected="true"]{background:var(--dl-gold);border-color:var(--dl-gold);color:#1a1408}
.dl .dl-tab-hint{margin:0 0 12px;color:#b9ccd3;font-size:15px}
.dl [data-dl-tab][hidden]{display:none!important}
.dl .dl-advanced.dl-in-tab>summary{display:none}
.dl.dl-playing .dl-tabs,.dl.dl-playing .dl-tab-hint{display:none}
`;

export const tabsClient = String.raw`
;(function(){
 const root=$('deck-lab');if(!root||$('dl-tabs'))return;
 const tabs=[
  {id:'play',label:'▶ Play',hint:'Pick a deck, then start Solo, play a friend, or take on the Climb.',parts:['dl-quick']},
  {id:'learn',label:'Learn',hint:'New to Magic? Try one turn, watch a rules question play out, or open a guide.',parts:['dl-demo','.dl-rp-promo','nav.dl-actions']},
  {id:'sets',label:'Set helper',hint:'Open sealed packs from a set, see its best decks, or paste the cards you opened.',parts:['dl-draft']},
  {id:'decks',label:'My decks',hint:'Paste your own list, build a deck, pick any format, test it against other decks.',parts:['dl-advanced']},
  {id:'online',label:'Online',hint:'Play a friend on another phone or computer with a private room link.',parts:['dl-online']},
 ];
 const find=p=>p.startsWith('.')||p.includes(' ')||p.includes('.')?root.querySelector(':scope > '+p):$(p);
 const bar=document.createElement('nav');bar.id='dl-tabs';bar.className='dl-tabs';bar.setAttribute('role','tablist');bar.setAttribute('aria-label','Deck Lab sections');
 const hint=document.createElement('p');hint.className='dl-tab-hint';hint.id='dl-tab-hint';
 const first=find('nav.dl-actions')||$('dl-demo');root.insertBefore(bar,first);root.insertBefore(hint,first);
 const panels={};
 let anchor=hint;
 for(const t of tabs){
  const panel=document.createElement('div');panel.id='dl-tab-'+t.id;panel.dataset.dlTab=t.id;panel.setAttribute('role','tabpanel');panel.hidden=true;
  for(const p of t.parts){const el=find(p);if(el)panel.appendChild(el);}
  anchor.after(panel);anchor=panel;panels[t.id]=panel;
  const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.tab=t.id;b.textContent=t.label;b.onclick=()=>show(t.id,true);bar.appendChild(b);
 }
 const adv=$('dl-advanced');if(adv){adv.open=true;adv.classList.add('dl-in-tab');adv.addEventListener('toggle',()=>{if(!adv.open)adv.open=true;});}
 let current='';
 function show(id,user){
  if(!panels[id])id='play';current=id;
  for(const t of tabs){panels[t.id].hidden=t.id!==id;bar.querySelector('[data-tab="'+t.id+'"]').setAttribute('aria-selected',String(t.id===id));}
  hint.textContent=tabs.find(t=>t.id===id).hint;
  try{sessionStorage.setItem('dl-tab',id);}catch(e){}
  if(user)bar.scrollIntoView({block:'start',behavior:'smooth'});
 }
 window.dlShowTab=show;
 // Something in a hidden tab asked to be seen (a button that scrolls to or focuses it): go to its tab first.
 const reveal=el=>{const p=el&&el.closest&&el.closest('[data-dl-tab]');if(p&&p.hidden)show(p.dataset.dlTab);};
 const sv=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...a){reveal(this);return sv.apply(this,a);};
 const fo=HTMLElement.prototype.focus;HTMLElement.prototype.focus=function(...a){reveal(this);return fo.apply(this,a);};
 const frag=new URLSearchParams(location.hash.slice(1));
 let start='play';try{start=sessionStorage.getItem('dl-tab')||'play';}catch(e){}
 if(frag.get('room')||frag.get('join'))start='online';
 show(start);
})();
`;
