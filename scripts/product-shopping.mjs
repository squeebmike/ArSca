import { isReferencePhoto, productPresentationStyles } from './storefront-presentation.mjs';
function productShoppingClient(){
  document.body.classList.add('mp-product-page');
  var image=document.getElementById('mp-product-image'),out=document.getElementById('mp-product-cart-status'),button=document.getElementById('mp-product-add');
  document.querySelectorAll('[data-product-photo]').forEach(function(link){link.addEventListener('click',function(event){if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button)return;event.preventDefault();if(!image)return;image.src=link.href;var full=document.getElementById('mp-product-full-image');if(full)full.href=link.href;document.querySelectorAll('[data-product-photo]').forEach(function(other){other.removeAttribute('aria-current');});link.setAttribute('aria-current','true');});});
  var viewCart=document.getElementById('mp-product-view-cart');
  if(viewCart)viewCart.addEventListener('click',function(event){if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button)return;if(window.WO&&typeof window.WO.openCart==='function'){event.preventDefault();window.WO.openCart();}});
  var offer=document.getElementById('mp-product-offer');
  if(offer)offer.addEventListener('click',function(event){
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button)return;
    var data;try{data=JSON.parse(document.getElementById('mp-product-cart-data').textContent);}catch(error){return;}
    if(!window.MPSFC||typeof window.MPSFC.openOffer!=='function')return;
    event.preventDefault();window.MPSFC.openOffer(data);
  });
  var ask=document.getElementById('mp-product-ask');
  if(ask)ask.addEventListener('submit',function(event){
    event.preventDefault();var status=document.getElementById('mp-product-ask-status'),send=ask.querySelector('button');
    var field=function(name){return(ask.elements[name]&&ask.elements[name].value||'').trim();};
    if(!field('name')||(!field('email')&&!field('phone'))){status.textContent='Add your name and an email or phone so we can reply.';return;}
    if(field('message').length<3){status.textContent='Tell us what you are looking for.';return;}
    send.disabled=true;status.textContent='Sending…';
    fetch(ask.getAttribute('action'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storeId:ask.dataset.store,itemId:ask.dataset.item,name:field('name'),email:field('email'),phone:field('phone'),message:field('message')})})
      .then(function(response){return response.json().catch(function(){return{};}).then(function(data){if(!response.ok||!data.ok)throw new Error(data.error||'That did not send. Please try again.');});})
      .then(function(){ask.reset();status.textContent='Sent! The shop will get back to you.';})
      .catch(function(error){status.textContent=error.message;})
      .then(function(){send.disabled=false;});
  });
  var rq=document.getElementById('mp-product-remarque');
  if(rq)rq.addEventListener('submit',function(event){
    event.preventDefault();var st=document.getElementById('mp-product-remarque-status'),btn=rq.querySelector('button'),f=function(n){return(rq.elements[n]&&rq.elements[n].value||'').trim();},min=Number(f('minimum')),max=Number(f('maximum'));
    if(max<min){st.textContent='Budget max must be at least the budget min.';return;}
    btn.disabled=true;st.textContent='Sending…';
    fetch('https://still-resonance-4f87.swarnerauto.workers.dev/public/storefront/request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storeId:rq.dataset.store,itemId:rq.dataset.item,name:f('name'),email:f('email'),message:'REMARQUE REQUEST · '+rq.dataset.name+'\nBudget: USD '+min+'–'+max+'\n'+f('message')})})
      .then(function(r){return r.json().catch(function(){return{};}).then(function(d){if(!r.ok||!d.ok)throw new Error(d.error||'That did not send. Please try again.');});})
      .then(function(){rq.reset();st.textContent='Sent! Shawn will email you a quote. Nothing has been charged.';})
      .catch(function(error){st.textContent=error.message;})
      .then(function(){btn.disabled=false;});
  });
  if(!button)return;
  var sticky=document.getElementById('mp-product-buybar'),stickyButton=sticky&&sticky.querySelector('button');
  if(stickyButton)stickyButton.addEventListener('click',function(){button.click();});
  if(sticky&&typeof IntersectionObserver==='function')new IntersectionObserver(function(entries){var hidden=entries[0].isIntersecting;sticky.hidden=hidden;document.body.classList.toggle('mp-product-buybar-visible',!hidden);},{threshold:0}).observe(button);

  if(typeof MutationObserver==='function')new MutationObserver(function(){
    if(!out||!out.textContent||!window.WO||typeof window.WO.getCart!=='function')return;
    var data;try{data=JSON.parse(document.getElementById('mp-product-cart-data').textContent);}catch(error){return;}
    var line=window.WO.getCart().find(function(row){return row.id===data.id;});
    if(!line||!line.qty){out.textContent='';if(viewCart)viewCart.hidden=true;}
  }).observe(document.body,{childList:true,subtree:true});
  button.addEventListener('click',function(event){
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button)return;
    var cart=window.WO;if(!cart||typeof cart.addToCart!=='function'||typeof cart.getCart!=='function')return;
    var data;try{data=JSON.parse(document.getElementById('mp-product-cart-data').textContent);}catch(error){return;}
    event.preventDefault();var before=(cart.getCart().find(function(line){return line.id===data.id;})||{}).qty||0;
    if(before>=data.available){if(viewCart)viewCart.hidden=false;out.textContent='You already have all available copies in your cart.';return;}
    cart.addToCart(data,button);
    var sign=document.getElementById('mp-product-sign');
    if(sign&&sign.checked){var addon=Number(sign.getAttribute('data-addon'))||0,lines=cart.getCart(),signLine=lines.find(function(line){return line.id===data.id;});
      if(signLine&&!signLine.signed&&addon>0){signLine.signed=true;signLine.signAddon=addon;signLine.price=Math.round((Number(signLine.price)+addon)*100)/100;signLine.name=String(signLine.name||data.name)+' + Shawn Warner signature';
        if(typeof cart.setCart==='function')cart.setCart(lines);else{try{localStorage.setItem('wo_cart_v1',JSON.stringify(lines));}catch(error){}if(typeof cart.refreshCart==='function')cart.refreshCart();}}}
    var after=(cart.getCart().find(function(line){return line.id===data.id;})||{}).qty||0;
    out.textContent=after>before?'Added to your cart. '+after+' in cart.':'This item could not be added. Please try the shop.';
    if(viewCart)viewCart.hidden=!(after>0);
  });
  // BUY NOW from an email (?buy=1): put it in the cart and open the cart, once
  // (the address loses ?buy=1, so a reload doesn't add another).
  if(typeof location!=='undefined'&&/[?&]buy=1\b/.test(location.search||'')){
    try{history.replaceState(null,'',location.pathname+location.search.replace(/([?&])buy=1\b&?/,'$1').replace(/[?&]$/,'')+location.hash);}catch(error){}
    var tries=0,timer=setInterval(function(){
      tries++;var cart=window.WO;
      if(cart&&typeof cart.addToCart==='function'&&typeof cart.getCart==='function'){
        clearInterval(timer);var data;try{data=JSON.parse(document.getElementById('mp-product-cart-data').textContent);}catch(error){return;}
        if(!((cart.getCart().find(function(line){return line.id===data.id;})||{}).qty>0))button.click();
        if(typeof cart.openCart==='function')setTimeout(function(){cart.openCart();},300);
      }else if(tries>40){clearInterval(timer);}
    },150);
  }
}
export const PRODUCT_API='https://still-resonance-4f87.swarnerauto.workers.dev';
export const PRODUCT_STORE_ID='0f9dd4bc-42a7-487e-a972-2905d24513e9';
export function productShoppingParts(item,available,esc){
  const photos=[...new Set([item.image,...(item.photos||[])].filter(Boolean))].slice(0,8);
  const gallery=photos.length?`<div class="mp-product-gallery"><a href="${esc(photos[0])}" id="mp-product-full-image" target="_blank" rel="noopener" aria-label="Open larger image of ${esc(item.name)}"><img id="mp-product-image" src="${esc(photos[0])}" alt="${esc(item.name)}" width="600" height="600" style="width:100%;height:auto;aspect-ratio:1/1;object-fit:contain;background:var(--wo-surface-alt)" fetchpriority="high"></a>${photos.length>1?`<nav class="mp-product-thumbs" aria-label="Product photos">${photos.map((src,i)=>`<a href="${esc(src)}" data-product-photo${i===0?' aria-current="true"':''} aria-label="View photo ${i+1} of ${photos.length}"><img src="${esc(src)}" alt="${esc(item.name)} — photo ${i+1}" width="64" height="64" loading="lazy"></a>`).join('')}</nav>`:''}<p class="mp-product-note">Tap the image to view it larger.</p>${isReferencePhoto(item.image)?'<p class="mp-product-photo-label">Reference image; ask for exact-copy photos when condition or grading matters.</p>':''}</div>`:'<div class="mp-product-no-photo">Photo not available yet.</div>';
  const qty=Math.max(0,Math.floor(Number(item.quantity)||0)),priced=Number.isFinite(Number(item.price))&&Number(item.price)>0;
  const supplier=item.dropship===true;
  const stock=supplier?'Available · Ships directly from our supplier':`${item.presaleShipsLater?'Presale · ships when it arrives':'In stock'} · ${qty===1?'Only 1 available':qty+' available'}`;
  const buy=`<div id="mp-buy" class="mp-product-buy"><p class="mp-product-stock">${available?stock:supplier?'Available by request':'Currently unavailable'}</p>${!available&&item.ebayAltUrl?`<p class="mp-product-ebay"><a class="mp-product-ebay-link" href="${esc(item.ebayAltUrl)}" target="_blank" rel="noopener sponsored">Find it on eBay →</a><span>Sold out here. We may earn a small commission if you buy through this link.</span></p>`:''}${available&&priced&&Number(item.signAddonPrice)>0?`<label class="mp-product-sign"><input type="checkbox" id="mp-product-sign" data-addon="${Number(item.signAddonPrice).toFixed(2)}"> Add Shawn Warner's signature <b>+$${Number(item.signAddonPrice).toFixed(2)}</b></label>`:''}${available&&priced?`<a id="mp-product-add" href="/shop?item=${encodeURIComponent(item.id)}" class="mp-product-add">Add to cart →</a>${item.makeOffer?`<a id="mp-product-offer" href="#mp-product-ask-box" class="mp-product-offer">Make an offer</a>`:''}<a class="mp-product-shop" href="/shop">Keep shopping</a><p id="mp-product-cart-status" role="status" aria-live="polite"></p><a id="mp-product-view-cart" class="mp-product-shop" href="/shop" hidden>View cart →</a><script id="mp-product-cart-data" type="application/json">${JSON.stringify({id:item.id,name:item.name,category:item.category||'',price:Number(item.price),image:item.image||'',available:qty,...(supplier?{dropship:true}:{})}).replace(/</g,'\\u003c')}</script>`:available?'<p>Price has not been confirmed. <a href="/links">Contact the shop</a> before buying.</p>':supplier?'<p>We\'re re-checking stock with our supplier before we take orders on this one. Ask below and we\'ll confirm it\'s available, then send you a link to buy.</p>':'<p>This listing is currently unavailable. Browse the category for available copies.</p>'}</div>`+
    (item.remarqueRequests?`<details id="mp-product-remarque-box" class="mp-product-ask"><summary>Request a remarque from Shawn</summary><form id="mp-product-remarque" data-store="${PRODUCT_STORE_ID}" data-item="${esc(item.id)}" data-name="${esc(item.name)}"><p>Shawn draws a small original sketch on your copy, signed. Tell him what you want and your budget. You get a quote by email and pay from that link. Nothing is charged before then.</p><label>Name<input name="name" autocomplete="name" maxlength="160" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="200" required></label><div class="mp-product-remarque-row"><label>Budget min ($)<input name="minimum" type="number" min="0" step="1" inputmode="numeric" required></label><label>Budget max ($)<input name="maximum" type="number" min="0" step="1" inputmode="numeric" required></label></div><label>What would you like drawn?<textarea name="message" rows="3" minlength="3" maxlength="1500" required></textarea></label><button type="submit">Send remarque request</button><p id="mp-product-remarque-status" role="status" aria-live="polite"></p></form></details>`:'')+
    `<details id="mp-product-ask-box" class="mp-product-ask"${supplier&&!available?' open':''}><summary>Ask about a bundle or this item</summary><form id="mp-product-ask" action="${PRODUCT_API}/public/storefront/request" data-store="${PRODUCT_STORE_ID}" data-item="${esc(item.id)}"><p>Want this with other items, a bundle price, or have a question? Send it to the shop.</p><label>Name<input name="name" autocomplete="name" maxlength="160" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="200"></label><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="40"></label><label>What are you looking for?<textarea name="message" rows="3" maxlength="2000" required></textarea></label><button type="submit">Send to the shop</button><p id="mp-product-ask-status" role="status" aria-live="polite"></p></form></details>`;
  const styles='<style>.mp-product-ebay{display:flex;flex-direction:column;gap:6px;margin:10px 0}.mp-product-ebay-link{display:inline-block;align-self:flex-start;padding:12px 18px;border-radius:10px;border:1px solid var(--wo-border-strong);font:700 15px/1.2 system-ui;text-decoration:none}.mp-product-ebay span{font-size:13px;opacity:.75}.mp-product-sign{display:flex;gap:10px;align-items:center;margin:10px 0;padding:12px;border:1px solid var(--wo-border-strong);border-radius:10px;font:600 15px/1.35 system-ui;cursor:pointer}.mp-product-sign input{width:22px;height:22px;accent-color:var(--wo-button)}.mp-product-remarque-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.mp-product-gallery{min-width:0}.mp-detail h2{font:800 20px/1.3 system-ui!important}.mp-detail dt{font:750 14px/1.5 system-ui!important}.mp-detail dd{font:400 14px/1.5 system-ui!important}.mp-product-thumbs{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.mp-product-thumbs a{display:block;width:64px;border:2px solid transparent;border-radius:8px}.mp-product-thumbs a[aria-current]{border-color:var(--wo-button)}.mp-detail .mp-product-thumbs img{width:60px;height:60px;object-fit:contain}.mp-product-note{font:13px/1.4 system-ui;color:var(--wo-text-sub)}.mp-product-stock{font:750 15px/1.5 system-ui;margin:0 0 12px}.mp-product-add{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 22px;background:var(--wo-button);color:var(--wo-on-button)!important;border-radius:10px;text-decoration:none;font:850 16px system-ui}.mp-product-offer{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 20px;margin-left:10px;border:2px solid var(--wo-button);color:var(--wo-button)!important;border-radius:10px;text-decoration:none;font:800 16px system-ui}.mp-product-ask{padding:14px 16px;border:1px solid var(--wo-border);border-radius:12px;background:var(--wo-surface);margin:0 0 18px;font:14px/1.5 system-ui}.mp-product-ask summary{cursor:pointer;font:750 15px system-ui;min-height:32px}.mp-product-ask label{display:block;margin:8px 0;font-weight:650}.mp-product-ask input,.mp-product-ask textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;border-radius:8px;border:1px solid var(--wo-border);background:var(--wo-surface-alt);color:var(--wo-text);font:15px system-ui}.mp-product-ask button{min-height:44px;padding:10px 18px;border:0;border-radius:10px;background:var(--wo-button);color:var(--wo-on-button);font:800 15px system-ui;cursor:pointer}.mp-product-offer:focus-visible,.mp-product-ask button:focus-visible{outline:3px solid var(--wo-text);outline-offset:3px}.mp-product-shop[hidden]{display:none!important}.mp-product-shop{display:inline-block;margin:12px;font:650 14px system-ui}.mp-product-buy{padding:16px;border:1px solid var(--wo-border);border-radius:12px;background:var(--wo-surface-alt);margin:12px 0 18px;scroll-margin-top:100px}.mp-product-buy [role=status]{font:14px/1.5 system-ui;min-height:20px;margin:8px 0 0}.mp-product-no-photo{min-height:180px;display:grid;place-items:center;background:var(--wo-surface);border-radius:12px}.mp-product-add:focus-visible,.mp-product-thumbs a:focus-visible{outline:3px solid var(--wo-text);outline-offset:3px}</style>';
  const mobileBar=available&&priced?'<div id="mp-product-buybar" class="mp-product-buybar" hidden><span>$'+Number(item.price).toFixed(2)+'</span><button type="button">Add to cart</button></div>':'';
  return {gallery,buy:buy+mobileBar,styles:styles+productPresentationStyles,script:'<script>('+productShoppingClient.toString()+')();</script>'};
}
