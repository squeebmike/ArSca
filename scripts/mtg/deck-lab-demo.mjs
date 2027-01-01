// "Try the table" (2026-12-21): a one-turn puzzle at the top of Deck Lab, so a visitor sees how a turn
// plays before loading any deck. Scripted on purpose: three cards, two choices, no deck or login.
// Card pictures come from Scryfall like the rest of Deck Lab.
const img=n=>'https://api.scryfall.com/cards/named?exact='+encodeURIComponent(n)+'&format=image&version=normal';
export const demoCards={shock:{name:'Shock',img:img('Shock'),text:'Shock deals 2 damage to any target.'},giant:{name:'Hill Giant',img:img('Hill Giant'),text:'3/3 creature'},bears:{name:'Grizzly Bears',img:img('Grizzly Bears'),text:'2/2 creature'}};

export const demoStyles=String.raw`
.dl-demo{margin:18px 0;padding:16px;border:1px solid var(--wo-border,#33454f);border-radius:16px;background:linear-gradient(180deg,#152430,#101d26)}
.dl-demo h2{margin:0 0 4px}.dl-demo-goal{margin:0 0 12px;color:var(--wo-text-sub,#c9d6da)}
.dl-demo-table{display:grid;gap:10px}
.dl-demo-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px;border-radius:12px;background:#0c171f;border:1px solid #23343e}
.dl-demo-row .who{min-width:92px;font-weight:750}.dl-demo-row .life{font-size:22px;font-weight:800;color:var(--dl-gold,#efc379)}
.dl-demo-card{position:relative;width:92px;border:0;padding:0;background:none;border-radius:8px;transition:transform .25s,opacity .4s,filter .4s}
.dl-demo-card img{display:block;width:92px;height:128px;object-fit:cover;border-radius:7px;background:var(--wo-surface-alt,#20323e)}
.dl-demo-card small{display:block;text-align:center;font-size:11px;margin-top:3px;color:var(--wo-text-sub,#c9d6da)}
.dl-demo-card.pick{outline:3px solid var(--wo-button,#efc379);outline-offset:2px;cursor:pointer}.dl-demo-card.gone{opacity:.15;filter:grayscale(1)}
.dl-demo-card.swing{transform:translateY(-14px) rotate(-3deg)}
.dl-demo-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dl-demo-btns button{min-height:44px}
.dl-demo-say{min-height:48px;margin:10px 0 0;font-weight:650}
.dl-demo-win{color:#9ee1a6}.dl-demo-lose{color:#ffb4a8}
@media(max-width:520px){.dl-demo-card,.dl-demo-card img{width:72px}.dl-demo-card img{height:100px}.dl-demo-row .who{min-width:70px}}
@media(prefers-reduced-motion:reduce){.dl-demo-card{transition:none}}
`;

const card=(k,extra='')=>`<button type="button" class="dl-demo-card" data-demo-card="${k}" ${extra}><img src="${demoCards[k].img}" alt="${demoCards[k].name} — ${demoCards[k].text}" loading="lazy" width="92" height="128"><small>${demoCards[k].name}</small></button>`;
export const demoHtml=`<section id="dl-demo" class="dl-demo" aria-labelledby="dl-demo-title"><h2 id="dl-demo-title">Try the table</h2><p class="dl-demo-goal">Win this turn. They’re at 3 life with a 2/2 blocker. You have a 3/3 and Shock.</p>
<div class="dl-demo-table"><div class="dl-demo-row" aria-label="Opponent"><span class="who">Opponent</span><span class="life" id="dl-demo-life">3</span>${card('bears')}</div>
<div class="dl-demo-row" aria-label="Your board and hand"><span class="who">You</span>${card('giant')}${card('shock')}</div></div>
<p class="dl-demo-say" id="dl-demo-say" aria-live="polite">Tap Shock to cast it.</p><div class="dl-demo-btns" id="dl-demo-btns"></div></section>`;

export const demoClient=String.raw`
(()=>{
 const root=document.getElementById('dl-demo');if(!root)return;
 const q=k=>root.querySelector('[data-demo-card="'+k+'"]'),say=root.querySelector('#dl-demo-say'),btns=root.querySelector('#dl-demo-btns'),life=root.querySelector('#dl-demo-life');
 let st={};
 const buttons=list=>{btns.replaceChildren(...list.map(([t,f,primary])=>{const b=document.createElement('button');b.type='button';b.textContent=t;if(primary)b.className='primary';b.onclick=f;return b;}));};
 const text=(t,cls)=>{say.className='dl-demo-say'+(cls?' '+cls:'');say.textContent=t;};
 function reset(){st={shock:'hand',bears:'field',life:3};life.textContent='3';for(const k of ['shock','bears','giant'])q(k).className='dl-demo-card';q('shock').classList.add('pick');text('Tap Shock to cast it.');buttons([]);}
 function target(){if(st.shock!=='hand')return;st.shock='aim';q('shock').classList.remove('pick');q('bears').classList.add('pick');text('Shock: 2 damage to any target. Pick one.');
  buttons([['Grizzly Bears (their blocker)',()=>hit('bears'),true],['Their face (3 → 1 life)',()=>hit('face')]]);}
 function hit(t){st.shock='used';q('shock').classList.add('gone');q('bears').classList.remove('pick');
  if(t==='bears'){st.bears='dead';q('bears').classList.add('gone');text('Grizzly Bears dies. Nothing can block now.');}
  else{st.life=1;life.textContent='1';text('They drop to 1. But the Bears can still block.');}
  buttons([['Attack with Hill Giant',attack,true]]);}
 function attack(){q('giant').classList.add('swing');
  if(st.bears==='dead'){st.life=0;life.textContent='0';text('3 damage, no blocker. You win! Removing the blocker was the right play.','dl-demo-win');}
  else{text('They block with Grizzly Bears and stay at 1. Shocking the blocker first wins.','dl-demo-lose');}
  buttons([['Try again',reset,true],['Play a real game ↓',()=>document.getElementById('dl-quick')?.scrollIntoView({behavior:'smooth',block:'start'})]]);}
 root.addEventListener('click',e=>{const c=e.target.closest('[data-demo-card]');if(!c)return;const k=c.dataset.demoCard;
  if(k==='shock')target();else if(k==='bears'&&st.shock==='aim')hit('bears');});
 reset();
})();
`;
