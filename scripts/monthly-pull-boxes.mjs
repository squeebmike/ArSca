import { packageFor } from './shipping-package.mjs';
// Monthly invoices for copies already assigned by receiving. No browser prices or off-session charges.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const METHODS=new Set(['shipping','pickup_fedway','pickup_kitsap']);
const clean=(v,n=200)=>String(v??'').trim().slice(0,n);
const enc=encodeURIComponent;
const https=v=>{try{const u=new URL(v);return u.protocol==='https:'?u.href:'';}catch{return '';}};
export function monthlyPeriod(at=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit'}).format(at).slice(0,7);}
export function previousMonthlyPeriod(at=new Date()){const month=monthlyPeriod(at),d=new Date(month+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7);}
function dbFor(env,deps){return async(path,options)=>{const r=await deps.supabaseAdminFetch(env,path,options);if(r.response&&!r.response.ok)throw new Error('Monthly box could not be saved. Please retry or contact the shop.');return r.data;};}
function publicBox(b){return {id:b.id,period:String(b.period||'').slice(0,7),status:b.paymentReview?'payment_review':b.status,shippingSchedule:b.shipping_schedule,subtotalCents:b.subtotal_cents,shippingCents:b.shipping_cents,totalCents:Number(b.subtotal_cents)+Number(b.shipping_cents||0),fulfillmentMethod:b.fulfillment_method,createdAt:b.created_at,paidAt:b.paid_at,fulfilledAt:b.fulfilled_at,trackingUrl:https(b.tracking_url),trackingNumber:clean(b.tracking_number),orderId:b.order_id,items:(b.items||[]).map(i=>({itemId:i.itemId,title:clean(i.title,300),quantity:i.quantity,unitCents:i.unitCents,image:https(i.image),receivedAt:i.receivedAt,releaseDate:i.releaseDate||null}))};}
async function boxesForDisplay(db,boxes){
 const pending=boxes.filter(b=>b.status==='payment_pending'&&b.sale_id),paid=new Set();
 for(let i=0;i<pending.length;i+=50){const rows=await db(`pos_payments?store_id=eq.${enc(pending[i].store_id)}&sale_id=in.(${pending.slice(i,i+50).map(b=>enc(b.sale_id)).join(',')})&provider=eq.stripe&status=eq.succeeded&select=sale_id`);for(const row of rows||[])paid.add(row.sale_id);}
 return boxes.map(b=>({...b,paymentReview:b.status==='payment_pending'&&paid.has(b.sale_id)}));
}
async function customer(db,store,user){return (await db(`customers?store_id=eq.${enc(store)}&linked_user_id=eq.${enc(user.id)}&select=id,name,email,phone&limit=1`))?.[0]||null;}
async function action(db,name,store,customerId,boxId,payload={}){return db('rpc/monthly_pull_box_action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_action:name,p_store:store,p_customer:customerId,p_box:boxId||null,p_payload:payload})});}
async function ownBox(db,store,customerId,id){if(!UUID.test(id||''))return null;return (await db(`monthly_pull_boxes?id=eq.${enc(id)}&store_id=eq.${enc(store)}&customer_id=eq.${enc(customerId)}&select=*&limit=1`))?.[0]||null;}
export async function settleMonthlyBoxSale(env,deps,saleId,store){
 const db=dbFor(env,deps),b=(await db(`monthly_pull_boxes?store_id=eq.${enc(store)}&sale_id=eq.${enc(saleId)}&select=id,customer_id&limit=1`))?.[0];
 if(!b)return false;return action(db,'settle',store,b.customer_id,b.id);
}
async function payment(env,deps,db,b){
 if(!b.sale_id||b.status!=='payment_pending')throw Error('This box is not awaiting payment.');
 const mode=deps.stripeMode(env),cfg=deps.stripeConfig(env,mode);
 if(!cfg.secretKey||!cfg.publishableKey)throw Error('Secure online payment is not configured.');
 const payId='monthly:'+b.sale_id;
 let record=(await db(`pos_payments?id=eq.${enc(payId)}&store_id=eq.${enc(b.store_id)}&select=*&limit=1`))?.[0],intent;
 if(record?.stripe_payment_intent_id){intent=await deps.stripeApi(env,record.stripe_mode||mode,`payment_intents/${enc(record.stripe_payment_intent_id)}`,{method:'GET'});}
 else{
  const params=new URLSearchParams({amount:String(b.subtotal_cents+b.shipping_cents),currency:'usd','automatic_payment_methods[enabled]':'true','metadata[arsca_sale_id]':b.sale_id,'metadata[arsca_store_id]':b.store_id,'metadata[source]':'monthly_pull_box','metadata[monthly_box_id]':b.id});
  intent=await deps.stripeApi(env,mode,'payment_intents',{method:'POST',params,idempotencyKey:'monthly-box:'+b.sale_id});
  // One deterministic payment row and Stripe idempotency key across tabs/retries.
  const saved=await db('pos_payments?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify([{id:payId,sale_id:b.sale_id,store_id:b.store_id,method:'Stripe Card',amount:(b.subtotal_cents+b.shipping_cents)/100,status:intent.status,provider:'stripe',stripe_mode:mode,stripe_payment_intent_id:intent.id,currency:'usd',amount_cents:b.subtotal_cents+b.shipping_cents,processing_fee_paid_by:'platform_account'}])});
  record=saved?.[0]||(await db(`pos_payments?id=eq.${enc(payId)}&select=*&limit=1`))?.[0];
  if(!record||record.stripe_payment_intent_id!==intent.id)throw Error('Payment setup needs staff review.');
  intent=await deps.stripeApi(env,mode,`payment_intents/${enc(intent.id)}`,{method:'GET'});
 }
 if(Number(intent.amount)!==b.subtotal_cents+b.shipping_cents||intent.currency!=='usd'||intent.metadata?.arsca_sale_id!==b.sale_id)throw Error('Payment amount does not match this invoice. Contact the shop.');
 if(intent.status==='succeeded'){await deps.settlePayment(env,record);const saved=await ownBox(db,b.store_id,b.customer_id,b.id);if(!saved||!['paid','shipped','picked_up'].includes(saved.status))throw Error('Payment received. This box needs staff review; do not pay again.');return{ok:true,alreadyPaid:true};}
 if(!['requires_payment_method','requires_confirmation','requires_action'].includes(intent.status))throw Error(intent.status==='processing'?'Payment is processing. Please wait before trying again.':'Payment cannot be retried. Contact the shop.');
 const cfgForPayment=deps.stripeConfig(env,record.stripe_mode||mode);
 const order=(await db(`storefront_orders?id=eq.${enc(b.order_id)}&store_id=eq.${enc(b.store_id)}&select=confirmation_number,shipping_address&limit=1`))?.[0];
 return {ok:true,clientSecret:intent.client_secret,publishableKey:cfgForPayment.publishableKey,amountCents:b.subtotal_cents+b.shipping_cents,shippingFeeCents:b.shipping_cents,fulfillmentMethod:b.fulfillment_method,shippingAddress:order?.shipping_address||null,confirmationNumber:order?.confirmation_number||'Comic box',orderId:b.order_id,mode:record.stripe_mode||mode};
}
export async function resumeMonthlyBoxOrder(request,env,deps,order,user){
 const db=dbFor(env,deps),b=(await db(`monthly_pull_boxes?store_id=eq.${enc(order.store_id)}&order_id=eq.${enc(order.id)}&select=*&limit=1`))?.[0];
 if(!b)return null;
 const c=await customer(db,order.store_id,user);if(!c||c.id!==b.customer_id)return deps.json({ok:false,error:'This monthly box does not belong to your account'},403);
 try{return deps.json(await payment(env,deps,db,b));}catch{return deps.json({ok:false,error:'Monthly-box payment is not ready. Open My Comic Box or contact the shop.'},409);}
}
export async function runMonthlyBoxClose(env,deps,at=new Date()){
 const db=dbFor(env,deps),period=previousMonthlyPeriod(at);
 const prefs=await db('monthly_pull_preferences?enabled=eq.true&select=store_id,customer_id,shipping_schedule&order=store_id,customer_id&limit=1000');
 let prepared=0,failed=0;
 for(const p of prefs||[]){try{if(await action(db,'close',p.store_id,p.customer_id,null,{period:(p.shipping_schedule==='release'?monthlyPeriod(at):period)+'-01'}))prepared++;}catch{failed++;}}
 return {prepared,failed,period};
}
export async function handleMonthlyBoxRequest(request,env,url,deps){
 const admin=url.pathname.startsWith('/monthly-box/admin'),db=dbFor(env,deps);
 let body={};if(request.method==='POST'){const limited=await deps.readJsonWithLimit(request,12*1024);if(limited.error)return limited.error;body=limited.data||{};}
 const store=clean(body.storeId||url.searchParams.get('store_id'),80);
 if(!UUID.test(store))return deps.json({ok:false,error:'Valid store required'},400);
 const auth=admin?await deps.requireStoreUser(request,env,store,['owner','admin','manager']):await deps.requireAuthenticatedUser(request,env);
 if(auth.error)return auth.error;
 try{
  const c=admin?null:await customer(db,store,auth.user);
  if(!admin&&!c)return deps.json(request.method==='GET'?{ok:true,hasCustomer:false,preferences:null,boxes:[],current:[]}:{ok:false,error:'Add a pull-list series to link your customer record first'},request.method==='GET'?200:409);
  if(request.method==='GET'){
   if(admin){const [boxes,preferences]=await Promise.all([db(`monthly_pull_boxes?store_id=eq.${enc(store)}&select=*,customer:customers(name)&order=period.desc,created_at.desc&limit=150`),db(`monthly_pull_preferences?store_id=eq.${enc(store)}&enabled=eq.true&select=customer_id,fulfillment_method,shipping_schedule,enabled_at,customer:customers(name)&limit=500`)]);return deps.json({ok:true,boxes:(await boxesForDisplay(db,boxes||[])).map(b=>({...publicBox(b),customerId:b.customer_id,customerName:clean(b.customer?.name,160)})),customers:preferences||[],previousPeriod:previousMonthlyPeriod()});}
   const [boxes,prefs,rows]=await Promise.all([db(`monthly_pull_boxes?store_id=eq.${enc(store)}&customer_id=eq.${enc(c.id)}&select=*&order=period.desc&limit=36`),db(`monthly_pull_preferences?store_id=eq.${enc(store)}&customer_id=eq.${enc(c.id)}&select=enabled,fulfillment_method,shipping_schedule,enabled_at&limit=1`),db(`inventory_items?store_id=eq.${enc(store)}&status=eq.in_stock&data->>source=eq.foc_hold&data->pullHold->>customerId=eq.${enc(c.id)}&select=id,data,created_at&order=created_at.desc&limit=250`)]);
   const current=(rows||[]).filter(r=>r.data?.pullHold?.customerId===c.id&&r.data?.lifecycle==='hold'&&!r.data.monthlyBoxId&&Number(r.data.quantity??r.data.qty)>0).map(r=>({itemId:r.id,title:clean(r.data.name,300),image:https(r.data.image),quantity:Number(r.data.quantity??r.data.qty),unitCents:Math.round((Number(r.data.priceOverride)||Number(r.data.salePrice)||Number(r.data.market)||Number(r.data.coverPrice)||0)*100),receivedAt:r.created_at,period:monthlyPeriod(new Date(r.created_at))}));
   return deps.json({ok:true,hasCustomer:true,preferences:prefs?.[0]||null,boxes:(await boxesForDisplay(db,boxes||[])).map(publicBox),current,previousPeriod:previousMonthlyPeriod(),currentPeriod:monthlyPeriod()});
  }
  if(request.method!=='POST')return deps.json({ok:false,error:'Method not allowed'},405);
  const limited=await deps.enforceUsageLimit?.(env,`monthly-box:${store}:${auth.user?.id||'staff'}`,20,60);if(limited)return limited;
  if(admin){
   if(body.action==='close'){
    if(!/^\d{4}-\d{2}$/.test(body.period||''))return deps.json({ok:false,error:'Choose a completed month'},400);
    if(body.customerId){if(!UUID.test(body.customerId))return deps.json({ok:false,error:'Choose a customer'},400);const b=await action(db,'close',store,body.customerId,null,{period:body.period+'-01'});return deps.json({ok:true,box:b?publicBox(b):null});}
    const prefs=await db(`monthly_pull_preferences?store_id=eq.${enc(store)}&enabled=eq.true&select=customer_id&limit=1000`),results=[];
    for(const p of prefs||[]){try{const b=await action(db,'close',store,p.customer_id,null,{period:body.period+'-01'});results.push({customerId:p.customer_id,prepared:!!b});}catch(error){results.push({customerId:p.customer_id,error:error.message});}}
    return deps.json({ok:true,results});
   }
   const b=(await db(`monthly_pull_boxes?store_id=eq.${enc(store)}&id=eq.${enc(UUID.test(body.boxId||'')?body.boxId:'00000000-0000-4000-8000-000000000000')}&select=*&limit=1`))?.[0];if(!b)return deps.json({ok:false,error:'Box not found'},404);
   if(body.action==='verify'){if(!b.sale_id)throw Error('No payment has been started.');const result=await payment(env,deps,db,b);return deps.json({ok:true,paid:!!result.alreadyPaid});}
   if(body.action==='cancel'){
    if(!['invoiced','payment_pending'].includes(b.status))throw Error('Only an unpaid invoice can be cancelled.');
    let records=b.sale_id?await db(`pos_payments?sale_id=eq.${enc(b.sale_id)}&store_id=eq.${enc(store)}&provider=eq.stripe&select=*`):[];
    if(b.sale_id&&!records?.length){try{await payment(env,deps,db,b);}catch{}records=await db(`pos_payments?sale_id=eq.${enc(b.sale_id)}&store_id=eq.${enc(store)}&provider=eq.stripe&select=*`);if(!records?.length)throw Error('Payment setup is still being verified; the invoice remains locked. Try again shortly.');}
    for(const p of records||[]){let pi=await deps.stripeApi(env,p.stripe_mode,`payment_intents/${enc(p.stripe_payment_intent_id)}`,{method:'GET'});if(['processing','succeeded','requires_capture'].includes(pi.status))throw Error('This payment cannot be cancelled here.');if(pi.status!=='canceled')pi=await deps.stripeApi(env,p.stripe_mode,`payment_intents/${enc(pi.id)}/cancel`,{method:'POST',params:new URLSearchParams()});if(pi.status!=='canceled')throw Error('Stripe has not confirmed cancellation.');await db(`pos_payments?id=eq.${enc(p.id)}`,{method:'PATCH',body:JSON.stringify({status:'canceled'})});}
    return deps.json({ok:true,box:publicBox(await action(db,'cancel',store,b.customer_id,b.id))});
   }
   if(body.action==='fulfill')return deps.json({ok:true,box:publicBox(await action(db,'fulfill',store,b.customer_id,b.id,{trackingNumber:clean(body.trackingNumber,160),trackingUrl:https(body.trackingUrl)}))});
   return deps.json({ok:false,error:'Unknown action'},400);
  }
  if(body.action==='preferences'){
   if(typeof body.enabled!=='boolean'||!METHODS.has(body.fulfillmentMethod)||!['month_end','release'].includes(body.shippingSchedule))return deps.json({ok:false,error:'Choose monthly billing and delivery preferences'},400);
   const old=(await db(`monthly_pull_preferences?store_id=eq.${enc(store)}&customer_id=eq.${enc(c.id)}&select=enabled,enabled_at&limit=1`))?.[0];
   await db('monthly_pull_preferences?on_conflict=store_id,customer_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{store_id:store,customer_id:c.id,enabled:body.enabled,fulfillment_method:body.fulfillmentMethod,shipping_schedule:body.shippingSchedule,enabled_at:old?.enabled?old.enabled_at:new Date().toISOString(),updated_at:new Date().toISOString()}])});return deps.json({ok:true});
  }
  let b=await ownBox(db,store,c.id,body.boxId);if(!b)return deps.json({ok:false,error:'Box not found'},404);
  if(body.action==='checkout'){
   if(b.status==='payment_pending')return deps.json(await payment(env,deps,db,b));
   if(b.status!=='invoiced')throw Error('This box is not awaiting payment.');
   const f=body.fulfillment||{},method=clean(f.method,40);if(!METHODS.has(method))throw Error('Choose pickup or shipping.');
   const name=clean(f.name||c.name,160),phone=clean(f.phone||c.phone,40);if(!name||!phone)throw Error('Name and phone are required.');
   let address=null,fee=0;
   if(method==='shipping'){const a=f.shippingAddress||{};address=Object.fromEntries(['line1','line2','city','state','zip'].map(k=>[k,clean(a[k],k==='line1'||k==='line2'?200:120)]));if(['line1','city','state','zip'].some(k=>!address[k]))throw Error('Enter a complete shipping address.');const quantity=b.items.reduce((n,i)=>n+Number(i.quantity),0);const ids=b.items.map(i=>i.itemId);const rows=await db(`inventory_items?store_id=eq.${enc(store)}&id=in.(${ids.map(enc).join(',')})&select=id,data&limit=200`);let weight=0;for(const item of b.items){const row=(rows||[]).find(r=>r.id===item.itemId);if(!row||row.data?.monthlyBoxId!==b.id)throw Error('A held copy changed; contact the shop.');weight+=packageFor(row.data,item.unitCents/100).contentsOz*item.quantity;}const quote=await deps.quoteShipping(env,store,address,quantity,false,weight);if(quote.error)return deps.json({ok:false,error:quote.error},quote.status||503);fee=quote.cents;}
   b=await action(db,'prepare',store,c.id,b.id,{method,name,phone,email:auth.user.email||c.email||'',address,shippingCents:fee});
   return deps.json(await payment(env,deps,db,b));
  }
  if(body.action==='paid'){
   if(['paid','shipped','picked_up'].includes(b.status))return deps.json({ok:true,box:publicBox(b)});
   const result=await payment(env,deps,db,b);if(!result.alreadyPaid)return deps.json({ok:false,error:'Payment has not succeeded yet'},409);
   b=await ownBox(db,store,c.id,b.id);return deps.json({ok:true,box:publicBox(b)});
  }
  return deps.json({ok:false,error:'Unknown action'},400);
 }catch(error){return deps.json({ok:false,error:clean(error.message,300)||'Monthly box unavailable'},409);}
}
