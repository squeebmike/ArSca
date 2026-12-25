import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import {handleMonthlyBoxRequest,monthlyPeriod,previousMonthlyPeriod,runMonthlyBoxClose,settleMonthlyBoxSale} from '../scripts/monthly-pull-boxes.mjs';
import {monthlyBoxPageBody} from '../scripts/monthly-box-page.mjs';
import {buildOrdersBoard,holdOrders} from '../scripts/orders-board.mjs';
const STORE='0f9dd4bc-42a7-487e-a972-2905d24513e9',CUSTOMER='11111111-1111-4111-8111-111111111111',BOX='22222222-2222-4222-8222-222222222222',OTHER='33333333-3333-4333-8333-333333333333';
function fixture({signed=true,staff=true,status='invoiced',stripeStatus='requires_payment_method',quoteError=false}={}){
 const calls=[],payments=[],stripeCalls=[],rpc=[],settled=[];let box={id:BOX,store_id:STORE,customer_id:CUSTOMER,period:'2026-11-01',shipping_schedule:'month_end',status,items:[{itemId:'owned',title:'Our comic',quantity:2,unitCents:500,cost:2,image:'https://images.example/ours.jpg'}],subtotal_cents:1000,shipping_cents:0,fulfillment_method:'shipping'};
 const db=async(env,path,opt={})=>{calls.push({path,opt});if(path.startsWith('customers?'))return{data:[{id:CUSTOMER,name:'Reader',phone:'5550000000'}]};if(path.startsWith('monthly_pull_boxes?'))return{data:path.includes('id=eq.'+OTHER)||path.includes('sale_id=eq.ordinary')?[]:[box]};if(path.startsWith('monthly_pull_preferences?'))return{data:[{enabled:true,fulfillment_method:'shipping',shipping_schedule:'month_end'}]};if(path.startsWith('inventory_items?')&&path.includes('&id=in.'))return{data:[{id:'owned',data:{name:'Our comic',category:'Comic',monthlyBoxId:BOX}}]};if(path.startsWith('inventory_items?'))return{data:[{id:'own',created_at:'2026-12-01T12:00:00Z',data:{name:'Owned',quantity:1,salePrice:5,lifecycle:'hold',pullHold:{customerId:CUSTOMER},notes:'PRIVATE COST'}},{id:'other',data:{name:'Private other customer',quantity:1,lifecycle:'hold',pullHold:{customerId:OTHER}}}]};if(path.startsWith('pos_payments?')){if(opt.method==='POST'){const input=JSON.parse(opt.body)[0];if(!payments.length)payments.push(input);return{data:payments};}return{data:payments};}if(path.startsWith('storefront_orders?'))return{data:[{confirmation_number:'BOX-TEST',shipping_address:{line1:'Saved address',city:'Test',state:'WA',zip:'98000'}}]};if(path==='rpc/monthly_pull_box_action'){const input=JSON.parse(opt.body);rpc.push(input);if(input.p_action==='prepare')box={...box,status:'payment_pending',sale_id:'sale-1',order_id:OTHER,shipping_cents:input.p_payload.shippingCents,fulfillment_method:input.p_payload.method};return{data:box};}return{data:[]};};
 const deps={json:(body,status=200)=>({body,status}),supabaseAdminFetch:db,requireAuthenticatedUser:async()=>signed?{user:{id:'reader',email:'private@example.test'}}:{error:{status:401}},requireStoreUser:async()=>staff?{user:{id:'staff'}}:{error:{status:403}},readJsonWithLimit:async r=>({data:await r.json()}),enforceUsageLimit:async()=>null,stripeMode:()=> 'test',stripeConfig:()=>({secretKey:'server-only',publishableKey:'pk_test_fixture'}),quoteShipping:async()=>quoteError?{error:'Carrier quote unavailable',status:503}:{cents:650},stripeApi:async(env,mode,path,options)=>{stripeCalls.push({path,options});return{id:'pi_fixture',client_secret:'secret_fixture',status:stripeStatus,amount:box.subtotal_cents+box.shipping_cents,currency:'usd',metadata:{arsca_sale_id:'sale-1'}};},settlePayment:async(env,p)=>{settled.push(p);box.status='paid';}};
 const send=async(body=null,path='/public/monthly-box')=>{const url=new URL('https://x'+path+'?store_id='+STORE),r=new Request(url,{method:body?'POST':'GET',...(body?{body:JSON.stringify({storeId:STORE,...body})}:{})});return handleMonthlyBoxRequest(r,{},url,deps);};return{send,calls,payments,stripeCalls,rpc,settled,deps,get box(){return box;}};
}
assert.equal(monthlyPeriod(new Date('2027-01-01T02:00:00Z')),'2026-12');assert.equal(previousMonthlyPeriod(new Date('2027-01-01T02:00:00Z')),'2026-11');assert.equal(previousMonthlyPeriod(new Date('2027-01-02T12:00:00Z')),'2026-12');
{
 const f=fixture({signed:false});assert.equal((await f.send()).status,401);assert.equal(f.calls.length,0);
 const denied=fixture({staff:false});assert.equal((await denied.send(null,'/monthly-box/admin')).status,403);assert.equal(denied.calls.length,0);
}
{
 const f=fixture();const result=await f.send();assert.equal(result.body.current.length,1);assert.doesNotMatch(JSON.stringify(result.body),/PRIVATE|Private other customer|cost|server-only|secret_fixture/);assert.ok(f.calls.some(c=>c.path.includes('customer_id=eq.'+CUSTOMER)));assert.equal((await f.send({action:'checkout',boxId:OTHER})).status,404);assert.equal(f.stripeCalls.length,0);
}
{
 const f=fixture();const body={action:'checkout',boxId:BOX,amountCents:1,items:[{quantity:999,unitCents:1}],fulfillment:{method:'shipping',name:'Reader',phone:'5550000000',shippingAddress:{line1:'Test',city:'Test',state:'WA',zip:'98000'}}};
 const result=await f.send(body);assert.equal(result.status,200);assert.equal(result.body.amountCents,1650);assert.equal(result.body.shippingFeeCents,650);assert.equal(result.body.shippingAddress.line1,'Saved address');assert.equal(f.rpc[0].p_payload.shippingCents,650);assert.equal('items' in f.rpc[0].p_payload,false);
 await f.send(body);assert.equal(f.rpc.length,1,'retries resume a prepared invoice');assert.equal(f.stripeCalls.filter(c=>c.path==='payment_intents').length,1,'no duplicate payment intent');assert.equal(f.stripeCalls[0].options.idempotencyKey,'monthly-box:sale-1');assert.equal(f.payments.length,1);assert.equal((await f.send({action:'paid',boxId:BOX})).status,409);assert.equal(f.settled.length,0);
}
{
 const f=fixture({quoteError:true});const r=await f.send({action:'checkout',boxId:BOX,fulfillment:{method:'shipping',name:'Reader',phone:'555',shippingAddress:{line1:'Test',city:'Test',state:'WA',zip:'98000'}}});assert.equal(r.status,503);assert.equal(f.rpc.length,0);assert.equal(f.stripeCalls.length,0);
}
{
 const f=fixture({stripeStatus:'succeeded'});const r=await f.send({action:'checkout',boxId:BOX,fulfillment:{method:'pickup_fedway',name:'Reader',phone:'555'}});assert.equal(r.body.alreadyPaid,true);assert.equal(f.settled.length,1);assert.equal(f.box.status,'paid');
}
{
 const f=fixture({stripeStatus:'processing'});assert.equal((await f.send({action:'checkout',boxId:BOX,fulfillment:{method:'pickup_fedway',name:'Reader',phone:'555'}})).status,409);assert.equal(f.settled.length,0);
}
{
 const f=fixture();assert.equal((await f.send({action:'preferences',enabled:true,fulfillmentMethod:'shipping',shippingSchedule:'release'})).status,200);const saved=f.calls.find(c=>c.opt.method==='POST'&&c.path.startsWith('monthly_pull_preferences'));const row=JSON.parse(saved.opt.body)[0];assert.equal(row.customer_id,CUSTOMER);assert.equal(row.shipping_schedule,'release');assert.equal('payment_method' in row,false);
 assert.equal(await settleMonthlyBoxSale({},f.deps,'ordinary',STORE),false);
}
{
 const seen=[];const deps={supabaseAdminFetch:async(env,path,opt)=>{if(path.startsWith('monthly_pull_preferences'))return{data:[{store_id:STORE,customer_id:CUSTOMER,shipping_schedule:'month_end'},{store_id:STORE,customer_id:OTHER,shipping_schedule:'release'}]};seen.push(JSON.parse(opt.body));return{data:null};}};await runMonthlyBoxClose({},deps,new Date('2027-01-02T12:00:00Z'));assert.deepEqual(seen.map(r=>r.p_payload.period),['2026-12-01','2027-01-01']);
}
const page=monthlyBoxPageBody(STORE);new vm.Script(page.slice(page.indexOf('<script>')+8,page.lastIndexOf('</script>')));assert.match(page,/month_end/);assert.match(page,/release-focused/i);assert.match(page,/does not authorize automatic card charges/);assert.doesNotMatch(page,/service_role|setCart|off_session/);
const held={id:'held',status:'in_stock',data:{source:'foc_hold',lifecycle:'hold',qty:1,quantity:1,monthlyBoxId:BOX,pullHold:{customerId:CUSTOMER,subscriptionId:'subscription'}}};assert.equal(holdOrders([held]).length,0);
const board=buildOrdersBoard({today:'2026-12-23',storefrontOrders:[{id:'invoice',created_at:'2026-12-01',fulfillment_method:'shipping',fulfillment_status:'awaiting_payment',sale_id:'sale'}],storefrontLines:[]});assert.equal(board.channels.website[0].status,'waiting');assert.match(board.channels.website[0].reason,/payment/);
const worker=fs.readFileSync('cloudflare-worker-full.js','utf8');assert.match(worker,/resumeMonthlyBoxOrder\(request,env,monthlyBoxDeps\(\),order,auth.user\)/);assert.match(worker,/settleMonthlyBoxSale\(env,monthlyBoxDeps\(\),saleId,storeId\)/);
console.log('Comic boxes: ownership, private fields, real quote, retry idempotency, verified payment, delivery schedules and dashboard payment gates passed');
