// /preorders/reserve -- the comics that came in lately; a signed-in customer taps RESERVE and a copy goes on hold
// under their name. Nothing is charged: they pay when they pick it up (store, 2026-12-20: "send Sean the books we got
// in.. he can reserve them somehow without payment"). Same login as the preorders and pull-list pages; the API is
// /public/preorders/reserve (scripts/foc-preorders.mjs).
const RESERVE_API = 'https://still-resonance-4f87.swarnerauto.workers.dev';
const SUPABASE_URL = 'https://vroknjrxubsqyexngwus.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wbpX2nL8l-4NbXtZNG_bjA_nabSYaJ5';

const STYLE = `<style>
.mp-res{max-width:1040px;margin:0 auto;padding:28px 16px 48px}
.mp-res h1{font-size:30px;margin:0 0 8px}.mp-res h2{font-size:18px;margin:26px 0 8px}
.mp-res p{line-height:1.55;margin:0 0 10px;opacity:.85}
.mp-res a{color:var(--wo-accent,#8dff2a);text-decoration:underline}
.mp-res input{box-sizing:border-box;width:100%;padding:10px 12px;border-radius:8px;border:1px solid rgba(127,127,127,.45);background:transparent;color:inherit;font:inherit}
.mp-res-btn{cursor:pointer;border:0;border-radius:8px;padding:10px 14px;min-height:44px;font:inherit;font-weight:700;background:var(--wo-accent,#8dff2a);color:var(--wo-on-accent,#171717);white-space:nowrap}
.mp-res-btn.ghost{background:transparent;color:inherit;border:1px solid rgba(127,127,127,.5)}
.mp-res-btn[disabled]{opacity:.5;cursor:default}
.mp-res-box{border:1px solid rgba(127,127,127,.35);border-radius:12px;padding:14px 16px;margin:14px 0}
.mp-res-bar{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.mp-res-bar input{flex:1 1 220px;width:auto}
.mp-res-msg{min-height:1.4em;margin:8px 0;font-weight:600}.mp-res-msg.err{color:#ff4d6d}.mp-res-msg.ok{color:#2fbf71}
.mp-res-auth input{margin-top:8px}
.mp-res-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;margin-top:12px}
.mp-res-card{display:flex;flex-direction:column;gap:6px;border:1px solid rgba(127,127,127,.3);border-radius:10px;padding:8px}
.mp-res-card img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:6px;background:rgba(127,127,127,.15)}
.mp-res-card b{font-size:14px;line-height:1.3}.mp-res-card small{opacity:.7;font-size:12px}
.mp-res-card .mp-res-btn{margin-top:auto}
.mp-res-on{color:#2fbf71;font-weight:700;text-align:center;padding:10px 0}
.mp-res-row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.25)}
.mp-res-row img{width:40px;aspect-ratio:2/3;object-fit:cover;border-radius:4px}
.mp-res-row span{flex:1;min-width:0}
@media (max-width:480px){.mp-res-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}
</style>`;

export function reservePageBody(storeId) {
  const cfg = JSON.stringify({ api: RESERVE_API, sb: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY, store: storeId }).replace(/</g, '\\u003c');
  return STYLE + `<main class="mp-res" id="mp-res">
<h1>Reserve New Comics</h1>
<p>These are the comics that came in lately. Tap <b>Reserve</b> and we set a copy aside under your name. Nothing is charged now -- you pay when you pick it up.</p>
<div class="mp-res-msg" data-msg role="status"></div>
<section class="mp-res-box" data-mine-box><h2 style="margin-top:0">My reserved books</h2><div data-mine><p>Sign in to reserve books and see what you have on hold.</p></div><div class="mp-res-bar" data-signin-bar><button class="mp-res-btn" type="button" data-signin>Sign in</button></div></section>
<h2>Just came in</h2>
<input type="search" data-search placeholder="Search titles or publishers" aria-label="Search new comics">
<div class="mp-res-grid" data-list><p>Loading the new books…</p></div>
<p style="margin-top:18px">Want every new issue of a series? Add it to your <a href="/preorders/pull-list">pull list</a>. Looking for something that isn't out yet? <a href="/preorders">Preorder it</a>.</p>
</main>
<script>(function(){var C=${cfg},SK='mp-foc-session-v1',root=document.getElementById('mp-res'),books=[],mine=[],signedIn=false,pending=null;
function $(s){return root.querySelector(s);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function money(n){n=Number(n)||0;return n>0?'$'+n.toFixed(2):'';}
function read(){try{return JSON.parse(localStorage.getItem(SK)||'null')}catch(e){return null}}
function write(v){try{v?localStorage.setItem(SK,JSON.stringify(v)):localStorage.removeItem(SK)}catch(e){}}
function auth(path,body){return fetch(C.sb+'/auth/v1/'+path,{method:'POST',headers:{apikey:C.key,'Content-Type':'application/json'},body:JSON.stringify(body)}).then(function(r){return r.json().catch(function(){return{}}).then(function(d){if(!r.ok)throw new Error(d.error_description||d.msg||d.message||'Sign in failed');return d;});});}
function session(){var s=read();if(!s||!s.access_token)return Promise.resolve(null);if(!s.expires_at||s.expires_at*1000>Date.now()+60000)return Promise.resolve(s);
return auth('token?grant_type=refresh_token',{refresh_token:s.refresh_token}).then(function(n){if(!n.access_token)throw 0;write(n);return n;}).catch(function(){write(null);return null;});}
function msg(t,k){var m=$('[data-msg]');m.className='mp-res-msg'+(k?' '+k:'');m.textContent=t||'';}
function call(method,path,body){return session().then(function(s){if(!s)throw new Error('SIGNIN');return fetch(C.api+path,{method:method,headers:Object.assign({Authorization:'Bearer '+s.access_token},body?{'Content-Type':'application/json'}:{}),body:body?JSON.stringify(body):undefined}).then(function(r){return r.json().catch(function(){return{}}).then(function(d){if(r.status===401){write(null);throw new Error('SIGNIN');}if(!r.ok||d.ok===false){var e=new Error(d.error||'Something went wrong -- try again');e.needsName=!!d.needsName;throw e;}return d;});});});}
function drawMine(){var box=$('[data-mine]');$('[data-signin-bar]').style.display=signedIn?'none':'';
if(!signedIn){box.innerHTML='<p>Sign in to reserve books and see what you have on hold.</p>';return;}
var total=mine.reduce(function(a,m){return a+(Number(m.price)||0);},0);
box.innerHTML=mine.length?mine.map(function(m){return '<div class="mp-res-row">'+(m.image?'<img src="'+esc(m.image)+'" alt="" loading="lazy">':'')+'<span><b>'+esc(m.name)+'</b>'+(m.price?'<br><small>'+money(m.price)+' at pickup</small>':'')+'</span><button class="mp-res-btn ghost" type="button" data-cancel="'+esc(m.id)+'">Cancel</button></div>';}).join('')+(total?'<p style="margin-top:10px"><b>'+mine.length+' book'+(mine.length===1?'':'s')+' · about '+money(total)+' when you pick up</b></p>':''):'<p>Nothing reserved yet -- tap Reserve on a book below.</p>';}
function drawList(){var q=$('[data-search]').value.trim().toLowerCase(),rows=books.filter(function(b){return !q||(b.name+' '+b.publisher).toLowerCase().indexOf(q)>-1;});
$('[data-list]').innerHTML=rows.length?rows.map(function(b){return '<div class="mp-res-card">'+(b.image?'<img src="'+esc(b.image)+'" alt="'+esc(b.name)+'" loading="lazy">':'')+'<b>'+esc(b.name)+'</b><small>'+[b.publisher,money(b.price),b.qty>1?b.qty+' in stock':'last one'].filter(Boolean).map(esc).join(' · ')+'</small><button class="mp-res-btn" type="button" data-res="'+esc(b.id)+'">Reserve</button></div>';}).join(''):'<p>'+(books.length?'No new books match that search.':'Nothing new in right now -- check back soon.')+'</p>';}
function draw(){drawMine();drawList();}
function signIn(){if(root.querySelector('.mp-res-auth'))return;var f=document.createElement('form');f.className='mp-res-box mp-res-auth';
f.innerHTML='<b>Sign in</b><p>Same account as the preorders page. New here? Create one in a second.</p><input name="email" type="email" autocomplete="email" placeholder="Email" required><input name="password" type="password" autocomplete="current-password" minlength="8" placeholder="Password · 8+ characters" required><div class="mp-res-bar"><button class="mp-res-btn" type="submit">Sign in</button><button class="mp-res-btn ghost" type="button" data-signup>Create account</button></div>';
$('[data-mine-box]').appendChild(f);f.querySelector('input').focus();
function go(kind){var email=f.email.value.trim(),pw=f.password.value;if(!email||pw.length<8){msg('Enter your email and a password with at least 8 characters.','err');return;}msg(kind==='signup'?'Creating your account…':'Signing in…');
(kind==='signup'?auth('signup',{email:email,password:pw}):auth('token?grant_type=password',{email:email,password:pw})).then(function(s){if(!s.access_token){msg('Check your email to confirm your account, then sign in here.','ok');return;}write(s);f.remove();msg('');load().then(function(){if(pending){var p=pending;pending=null;save(p);}});}).catch(function(e){msg(e.message,'err');});}
f.addEventListener('submit',function(e){e.preventDefault();go('signin');});f.querySelector('[data-signup]').addEventListener('click',function(){go('signup');});}
function askName(then){if(root.querySelector('.mp-res-name'))return;var f=document.createElement('form');f.className='mp-res-box mp-res-name';
f.innerHTML='<b>Your name</b><p>So the shop knows whose books these are.</p><input name="name" autocomplete="name" maxlength="80" placeholder="First and last name" required><div class="mp-res-bar"><button class="mp-res-btn" type="submit">Save</button></div>';
$('[data-mine-box]').appendChild(f);f.querySelector('input').focus();
f.addEventListener('submit',function(e){e.preventDefault();var n=f.name.value.trim();if(n.length<2){msg('Enter your name.','err');return;}f.remove();then(n);});}
function loadBooks(){return fetch(C.api+'/public/preorders/reserve/books?store_id='+encodeURIComponent(C.store)+'&t='+Date.now()).then(function(r){return r.json();}).then(function(d){books=d.books||[];drawList();}).catch(function(){$('[data-list]').innerHTML='<p>Could not load the new books -- refresh to try again.</p>';});}
function save(p){msg(p.cancel?'Cancelling…':'Reserving…');call('POST','/public/preorders/reserve',Object.assign({storeId:C.store},p)).then(function(d){mine=d.reserved||[];drawMine();msg(p.cancel?'Cancelled -- it\\'s back on the shelf.':'Reserved! We\\'ll set it aside under your name -- pay when you pick it up.','ok');loadBooks();})
.catch(function(e){if(e.message==='SIGNIN'){pending=p;signedIn=false;draw();msg('Sign in to reserve -- it takes a second.');signIn();return;}if(e.needsName){msg('');askName(function(n){save(Object.assign({},p,{name:n}));});return;}msg(e.message,'err');loadBooks();});}
function load(){return call('GET','/public/preorders/reserve?store_id='+encodeURIComponent(C.store)).then(function(d){signedIn=true;mine=d.reserved||[];drawMine();}).catch(function(e){signedIn=false;drawMine();if(e.message!=='SIGNIN')msg(e.message,'err');});}
root.addEventListener('click',function(e){var t=e.target.closest('button');if(!t||!root.contains(t))return;
if(t.hasAttribute('data-signin')){signIn();return;}
if(t.hasAttribute('data-res')){t.disabled=true;save({itemId:t.getAttribute('data-res')});return;}
if(t.hasAttribute('data-cancel')){if(confirm('Cancel this reservation? The book goes back on the shelf.'))save({itemId:t.getAttribute('data-cancel'),cancel:true});}});
$('[data-search]').addEventListener('input',drawList);
loadBooks();load();})();</script>`;
}
