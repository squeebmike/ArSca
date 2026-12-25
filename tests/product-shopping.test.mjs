import assert from 'node:assert/strict';
import vm from 'node:vm';
import {parseHTML} from 'linkedom';
import {productShoppingParts} from '../scripts/product-shopping.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const item={id:'exact-copy',name:'Card </script><script>bad</script>',category:'Sports',price:20,quantity:1,image:'https://images.test/front.jpg',photos:['https://images.test/front.jpg','https://images.test/back.jpg'],cost:4,customerEmail:'private@test'};
const parts=productShoppingParts(item,true,esc);
const {document,window}=parseHTML('<html><body>'+parts.gallery+parts.buy+'</body></html>');
assert.equal(document.querySelectorAll('[data-product-photo]').length,2,'deduplicate saved photos');
assert.equal(document.querySelector('#mp-product-add').getAttribute('href'),'/shop?item=exact-copy','no-JS path remains usable');
assert.doesNotMatch(parts.buy,/private@test|"cost"|<script>bad/);
let calls=0,lines=[],observer;window.WO={getCart:()=>lines,addToCart:data=>{calls++;lines.push({...data,qty:1});}};
vm.runInNewContext(parts.script.slice('<script>'.length,-'</script>'.length),{window,document,MutationObserver:class{constructor(callback){observer=callback;}observe(){}}});
const button=document.getElementById('mp-product-add');
const click=()=>new window.Event('click',{bubbles:true,cancelable:true});
let event=click();button.dispatchEvent(event);assert.equal(event.defaultPrevented,true);assert.equal(calls,1);assert.equal(lines[0].id,'exact-copy');
assert.match(document.getElementById('mp-product-cart-status').textContent,/Added to your cart/);
button.dispatchEvent(click());assert.equal(calls,1,'do not add beyond real stock');assert.match(document.getElementById('mp-product-cart-status').textContent,/all available copies/);
lines=[];observer();assert.equal(document.getElementById('mp-product-cart-status').textContent,'','removing the cart item clears stale confirmation');
const photo=document.querySelectorAll('[data-product-photo]')[1];photo.dispatchEvent(click());
assert.equal(document.getElementById('mp-product-image').getAttribute('src'),'https://images.test/back.jpg');assert.equal(photo.getAttribute('aria-current'),'true');
assert.equal(document.getElementById('mp-product-full-image').getAttribute('href'),'https://images.test/back.jpg');
event=click();event.ctrlKey=true;button.dispatchEvent(event);assert.equal(event.defaultPrevented,false,'modified clicks retain normal link behavior');
window.WO=null;event=click();button.dispatchEvent(event);assert.equal(event.defaultPrevented,false,'missing cart runtime preserves the existing shop fallback');
assert.doesNotMatch(productShoppingParts({...item,price:0},true,esc).buy,/id="mp-product-add"/);
assert.match(productShoppingParts({...item,price:0},true,esc).buy,/Price has not been confirmed/);
assert.doesNotMatch(productShoppingParts(item,false,esc).buy,/id="mp-product-add"/);
assert.match(productShoppingParts({...item,image:'',photos:[]},true,esc).gallery,/Photo not available/);
console.log('Product gallery, exact cart payload, stock cap, live feedback, modifier/no-JS fallback and unpriced/unavailable gating passed');
{
  const offerParts=productShoppingParts({...item,makeOffer:true,presaleShipsLater:true},true,esc);
  assert.match(offerParts.buy,/id="mp-product-offer"/,'offerable items show Make an offer');
  assert.match(offerParts.buy,/Presale · ships when it arrives/);
  assert.doesNotMatch(parts.buy,/id="mp-product-offer"/,'no offer button unless the server allows it');
  assert.match(parts.buy,/id="mp-product-ask"[^>]*action="https:\/\/still-resonance-4f87\.swarnerauto\.workers\.dev\/public\/storefront\/request"/,'every item can ask about a bundle');
  assert.match(productShoppingParts(item,false,esc).buy,/id="mp-product-ask"/,'even unavailable items can be asked about');
  const page=parseHTML('<html><body>'+offerParts.gallery+offerParts.buy+'</body></html>');
  let opened=null;page.window.MPSFC={openOffer:data=>{opened=data;}};
  vm.runInNewContext(offerParts.script.slice('<script>'.length,-'</script>'.length),{window:page.window,document:page.document,MutationObserver:class{observe(){}}});
  const ev=new page.window.Event('click',{bubbles:true,cancelable:true});page.document.getElementById('mp-product-offer').dispatchEvent(ev);
  assert.equal(ev.defaultPrevented,true);assert.equal(opened.id,'exact-copy');
}
console.log('Make an offer and ask-the-shop parts passed');

{
  const page=parseHTML('<html><body>'+parts.gallery+parts.buy+'</body></html>');
  let visibility,adds=0;page.window.WO={getCart:()=>[],addToCart:()=>{adds++;}};
  vm.runInNewContext(parts.script.slice(8,-9),{window:page.window,document:page.document,IntersectionObserver:class{constructor(fn){visibility=fn;}observe(){}},MutationObserver:class{observe(){}}});
  visibility([{isIntersecting:false}]);
  assert.equal(page.document.getElementById('mp-product-buybar').hidden,false);
  assert.ok(page.document.body.classList.contains('mp-product-buybar-visible'));
  page.document.querySelector('#mp-product-buybar button').click();assert.equal(adds,1,'mobile control forwards to the existing exact-copy cart handler');
  visibility([{isIntersecting:true}]);assert.equal(page.document.getElementById('mp-product-buybar').hidden,true);
}

{
  const supplierParts=productShoppingParts({...item,id:'supplier-pack',name:'Exact BCW pack',category:'Supplies',quantity:999999,dropship:true},true,esc);
  assert.match(supplierParts.buy,/Available · Ships directly from our supplier/);
  assert.doesNotMatch(supplierParts.buy,/999999 available|In stock/,'supplier sentinel quantities are never advertised as physical stock');
  const page=parseHTML('<html><body>'+supplierParts.gallery+supplierParts.buy+'</body></html>');
  const view=page.document.getElementById('mp-product-view-cart');let lines=[],opens=0;
  page.window.WO={getCart:()=>lines,addToCart:()=>{},openCart:()=>{opens++;}};
  vm.runInNewContext(supplierParts.script.slice(8,-9),{window:page.window,document:page.document,MutationObserver:class{observe(){}}});
  page.document.getElementById('mp-product-add').click();
  assert.match(page.document.getElementById('mp-product-cart-status').textContent,/could not be added/);
  assert.equal(view.hidden,true,'a rejected cart add never claims success');
  page.window.WO.addToCart=data=>{lines=[{...data,qty:1}];};
  page.document.getElementById('mp-product-add').click();
  assert.equal(lines[0].id,'supplier-pack');assert.equal(lines[0].dropship,true);assert.equal(lines[0].price,20);
  assert.equal(view.hidden,false);view.click();assert.equal(opens,1);
}
