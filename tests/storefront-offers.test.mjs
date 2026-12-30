import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offerAllowed, offerAmountProblem, markOfferHeld, decideOffer, expireOffers, createRequest, offerCustomerEmail, OFFER_EXPIRE_DAYS, cleanQuote, sendQuote, loadQuote, publicQuote, quoteLine, markQuotePaid, QUOTE_DAYS } from '../scripts/storefront-offers.mjs';
import { artQuotePageBody } from '../scripts/art-quote-page.mjs';

// Store, 2026-12-13: Make Offer on everything except a new book at cover or below; requests/bundles on anything;
// the card is held and charged only when the store accepts.
const now = Date.parse('2026-12-13T12:00:00Z');
const book = (price, storeDate, coverPrice = 4.99) => ({ price, comic:{ coverPrice, storeDate } });
assert.ok(!offerAllowed(book(4.99, '2026-12-10'), now), 'new book at cover: no offers');
assert.ok(!offerAllowed(book(3.99, '2027-01-20'), now), 'new book below cover: no offers');
assert.ok(!offerAllowed(book(5.00, '2026-12-10', 4.99), now), 'a cent over cover is still at cover');
assert.ok(offerAllowed(book(12, '2026-12-10'), now), 'new book priced above cover: offers ok');
assert.ok(offerAllowed(book(4.99, '2024-01-10'), now), 'back issue at cover: offers ok');
assert.ok(offerAllowed({ price:25 }, now), 'anything that is not a comic: offers ok');
assert.ok(offerAllowed({ price:4.99, comic:{ storeDate:'2026-12-10' } }, now), 'unknown cover price: offers ok');
assert.equal(offerAmountProblem(50, 1000), 'Offers start at $1.00');
assert.match(offerAmountProblem(1000, 1000), /just buy it/);
assert.equal(offerAmountProblem(800, 1000), '');

function fakeDeps(offer, { available = true } = {}) {
  const calls = { db:[], stripe:[], store:[], customer:[], cancelled:[], settled:[] };
  const deps = {
    json:(body, status = 200) => ({ body, status }),
    db:async (path, opts) => { calls.db.push([path, opts?.method || 'GET', opts?.body]); if (path.startsWith('storefront_offers') && (!opts || opts.method === 'GET')) return { data:offer ? [offer] : [] }; if (opts?.method === 'PATCH') return { data:[{}] }; return { data:[{ id:'new' }] }; },
    stripe:async (mode, path, opts) => { calls.stripe.push([path, opts?.method]); if (path.endsWith('/capture')) return { status:'succeeded' }; return { status:'requires_capture' }; },
    loadItem:async () => ({ id:'item', name:'Thing', price:10, quantity:available ? 1 : 0 }),
    isAvailable:item => item.quantity > 0,
    notifyStore:async (...a) => calls.store.push(a),
    notifyCustomer:async (...a) => calls.customer.push(a),
    cancelSale:async (...a) => calls.cancelled.push(a),
    settle:async (...a) => calls.settled.push(a),
  };
  return { deps, calls };
}
const base = { id:'o1', store_id:'s', kind:'offer', item_id:'item', item_name:'Thing', offer_cents:800, list_price_cents:1000, sale_id:'sale1', stripe_payment_intent_id:'pi_1', stripe_mode:'live', customer_email:'a@b.co' };

{ // card authorized -> waiting on the store, who gets an email
  const { deps, calls } = fakeDeps({ ...base, status:'awaiting_card' });
  assert.deepEqual(await markOfferHeld({}, deps, { offerId:'o1' }), { ok:true, status:'pending' });
  assert.equal(calls.store.length, 1);
  assert.match(calls.store[0][2], /card is held/);
}
{ // accept -> capture, then the order completes
  const { deps, calls } = fakeDeps({ ...base, status:'pending' });
  const r = await decideOffer({}, deps, { storeId:'s', offerId:'o1', action:'accept' });
  assert.equal(r.body.status, 'accepted');
  assert.deepEqual(calls.stripe.map(c => c[0]), ['payment_intents/pi_1/capture']);
  assert.deepEqual(calls.settled, [['s', 'sale1', { status:'succeeded' }]]);
  assert.equal(calls.customer[0][1], 'accepted');
}
{ // accept after it sold elsewhere -> refused, nothing charged
  const { deps, calls } = fakeDeps({ ...base, status:'pending' }, { available:false });
  const r = await decideOffer({}, deps, { storeId:'s', offerId:'o1', action:'accept' });
  assert.equal(r.status, 409);
  assert.equal(calls.stripe.length, 0, 'never charges for an item that is gone');
}
{ // decline -> release the hold, cancel the order, tell the customer
  const { deps, calls } = fakeDeps({ ...base, status:'pending' });
  const r = await decideOffer({}, deps, { storeId:'s', offerId:'o1', action:'decline', note:'Can do $9' });
  assert.equal(r.body.status, 'declined');
  assert.deepEqual(calls.stripe.map(c => c[0]), ['payment_intents/pi_1/cancel']);
  assert.deepEqual(calls.cancelled, [['s', 'sale1']]);
  assert.deepEqual(calls.customer[0].slice(1), ['declined', 'Can do $9']);
}
{ // an answered offer can't be answered again
  const { deps } = fakeDeps({ ...base, status:'accepted' });
  assert.equal((await decideOffer({}, deps, { storeId:'s', offerId:'o1', action:'decline' })).status, 409);
}
{ // expiry: holds last ~7 days
  const { deps, calls } = fakeDeps({ ...base, status:'pending' });
  await expireOffers({}, deps, now);
  assert.ok(calls.db[0][0].includes('status=eq.pending&created_at=lt.' + encodeURIComponent(new Date(now - OFFER_EXPIRE_DAYS * 86400000).toISOString())));
  assert.ok(calls.stripe.some(c => c[0] === 'payment_intents/pi_1/cancel'));
}
{ // a bundle request is a message, no card
  const { deps, calls } = fakeDeps(null);
  const r = await createRequest({}, deps, { storeId:'s', name:'Al', email:'al@x.co', message:'All 5 covers for $40?' });
  assert.equal(r.body.ok, true);
  const posted = JSON.parse(calls.db.find(c => c[1] === 'POST')[2]);
  assert.equal(posted.kind, 'request');
  assert.equal(calls.stripe.length, 0);
  assert.equal((await createRequest({}, deps, { storeId:'s', name:'Al', message:'hi there' })).status, 400, 'needs a way to reach them');
}
assert.match(offerCustomerEmail(base, 'accepted').text, /charged/);

// Worker wiring.
const worker = fs.readFileSync('cloudflare-worker-full.js', 'utf8');
assert.match(worker, /if \(offer\) params\.set\('capture_method', 'manual'\);/, 'an offer only holds the card');
assert.match(worker, /status:offer \? 'offer' : 'pending'/, 'an offer is not a pending order');
assert.match(worker, /requested:offer \|\| quote \? 0 : body\.redeemPoints/, 'no points on offers or quotes');
assert.match(worker, /payment_intent\.amount_capturable_updated'&&object\.metadata\?\.source==='storefront_offer'/);
assert.match(worker, /await expireOffers\(env, offerDeps\(env\)\)/);
assert.match(worker, /item\.makeOffer = offerAllowed\(item\);/);
assert.match(worker, /'\/store\/storefront-offers\/decide'[\s\S]{0,400}\['owner','admin','manager'\]/, 'staff only');
// QUOTES (store, 2026-12-30): a remarque or commission request gets priced choices; the customer picks one and pays.
assert.deepEqual(cleanQuote({ options:[{ label:' Signed remarque ', cents:7500 }, { label:'', cents:0 }], note:'Thanks!' }), { options:[{ label:'Signed remarque', cents:7500 }], note:'Thanks!' });
assert.match(cleanQuote({ options:[] }).error, /at least one/);
assert.match(cleanQuote({ options:[{ label:'x', cents:50 }] }).error, /\$1\.00/);
assert.match(cleanQuote({ options:[{ label:'', cents:500 }] }).error, /description/);
assert.match(cleanQuote({ options:Array.from({ length:5 }, (_, i) => ({ label:'o' + i, cents:500 })) }).error, /Up to 4/);
const req = { id:'11111111-2222-3333-4444-555555555555', store_id:'s', kind:'request', item_id:'blank1', item_name:'Avengers #1 Blank', status:'new', customer_name:'Pat', customer_email:'pat@x.co' };
function quoteDeps(row) {
  const calls = { db:[], mail:[], store:[] };
  return { calls, deps:{
    db:async (path, opts) => { calls.db.push([path, opts?.method || 'GET', opts?.body && JSON.parse(opts.body)]); if (!opts || opts.method === 'GET') return { data:row ? [row] : [] }; return { data:[{ ...row, status:'paid' }] }; },
    token:() => 'ab'.repeat(24), quoteUrl:(id, t) => `https://shop/art-quote?q=${id}&k=${t}`,
    sendEmail:async (...a) => calls.mail.push(a), notifyStore:async (...a) => calls.store.push(a) } };
}
{ // send: saved with a token, 14 days, and emailed with the link and every choice
  const { deps, calls } = quoteDeps(req);
  const r = await sendQuote({}, deps, { storeId:'s', offerId:req.id, quote:{ options:[{ label:'Full cover painting', cents:30000 }, { label:'Pencil sketch', cents:12000 }] }, now });
  assert.equal(r.status, 200);
  const patch = calls.db.find(c => c[1] === 'PATCH')[2];
  assert.equal(patch.status, 'quoted'); assert.equal(patch.quote_token, 'ab'.repeat(24));
  assert.equal(Date.parse(patch.quote.expiresAt) - now, QUOTE_DAYS * 86400000);
  assert.equal(calls.mail[0][0], 'pat@x.co');
  assert.match(calls.mail[0][2], /Full cover painting -- \$300\.00[\s\S]*Pencil sketch -- \$120\.00[\s\S]*art-quote\?q=/);
  assert.match(calls.mail[0][2], /Nothing is charged until you pay/);
}
{ // only requests; not once paid; needs an email
  assert.equal((await sendQuote({}, quoteDeps({ ...req, kind:'offer' }).deps, { storeId:'s', offerId:req.id, quote:{ options:[{ label:'a', cents:500 }] } })).status, 400);
  assert.equal((await sendQuote({}, quoteDeps({ ...req, status:'paid' }).deps, { storeId:'s', offerId:req.id, quote:{ options:[{ label:'a', cents:500 }] } })).status, 409);
  assert.equal((await sendQuote({}, quoteDeps({ ...req, customer_email:null }).deps, { storeId:'s', offerId:req.id, quote:{ options:[{ label:'a', cents:500 }] } })).status, 400);
}
{ // the link: right token only; expired quotes say so; the public view leaves out contact details
  const quoted = { ...req, status:'quoted', quote_token:'cd'.repeat(24), quote:{ options:[{ label:'Sketch', cents:12000 }], note:'', expiresAt:new Date(now + 86400000).toISOString() } };
  const { deps } = quoteDeps(quoted);
  assert.equal((await loadQuote(deps, req.id, 'ef'.repeat(24), now)).status, 404, 'wrong token');
  assert.equal((await loadQuote(deps, req.id, 'cd', now)).status, 404, 'short token');
  const ok = await loadQuote(deps, req.id, 'cd'.repeat(24), now);
  assert.equal(ok.expired, false);
  assert.equal((await loadQuote(deps, req.id, 'cd'.repeat(24), now + 2 * 86400000)).expired, true);
  const pub = publicQuote(ok.row);
  assert.deepEqual(pub.options, [{ label:'Sketch', cents:12000 }]);
  assert.ok(!JSON.stringify(pub).includes('pat@x.co'), 'no email in the public view');
  assert.equal((await loadQuote(quoteDeps({ ...quoted, status:'new' }).deps, req.id, 'cd'.repeat(24), now)).status, 404, 'a request with no quote has no page');
  assert.deepEqual(quoteLine(quoted, quoted.quote.options[0], { id:'blank1' }), { itemId:'blank1', quantity:1, unitPrice:120, title:'Avengers #1 Blank · Sketch' });
}
{ // paid: only from quoted; the store hears
  const { deps, calls } = quoteDeps({ ...req, status:'quoted' });
  assert.deepEqual(await markQuotePaid(deps, { quoteId:req.id, saleId:'sale9', now }), { ok:true, paid:true });
  assert.match(calls.db[0][0], /status=eq\.quoted/); assert.equal(calls.db[0][2].status, 'paid');
  assert.match(calls.store[0][2], /Storefront Orders/);
  const { deps:d2 } = fakeDeps({ ...req, status:'paid' });
  assert.equal((await decideOffer({}, d2, { storeId:'s', offerId:req.id, action:'close' })).status, 409, 'a paid quote is not closed by mistake');
}
{ // worker + page wiring
  assert.match(worker, /'\/store\/storefront-offers\/quote'[\s\S]{0,400}\['owner','admin','manager'\]/, 'staff only');
  assert.match(worker, /if \(quote\) params\.set\('metadata\[arsca_quote_id\]', quote\.row\.id\)/);
  assert.match(worker, /object\.metadata\?\.arsca_quote_id\)await markQuotePaid/);
  assert.match(worker, /quote \? await loadQuoteCart\(env, storeId, quote\.row, quote\.option\) : await loadCartForShipping/);
  const page = artQuotePageBody('s');
  assert.match(page, /quote:\{id:ID,token:TOKEN,option:Number\(d\.get\('option'\)\)\}/);
  assert.match(page, /Nothing is charged until you pay/);
}
console.log('Make Offer, bundle requests and art quotes: passed');
