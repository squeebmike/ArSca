// MAKE OFFER and REQUEST A BUNDLE on the website (store, 2026-12-13).
//
// "Make Offer" is on every product except a NEW book priced at cover price or below. The customer goes through the
// normal checkout (name, address, shipping) with their offer as the item's price; their card is AUTHORIZED, not
// charged (Stripe capture_method=manual). Every offer comes to the store (email + the dashboard's Offers list).
// ACCEPT captures the charge, and the order then completes like any website order (stock, eBay quantity, emails).
// DECLINE releases the hold. A card hold only lasts about 7 days, so an offer nobody answers expires after 6.
//
// "Request a bundle / ask" is on everything: a message with contact details, no card.

export const OFFER_NEW_BOOK_DAYS = 180;
export const OFFER_EXPIRE_DAYS = 6;

// A new book (store date within the last OFFER_NEW_BOOK_DAYS days, or still to come) priced at its cover price or
// below never takes offers. A cent or a nickel over cover is still "at cover".
export function offerAllowed(item, now = Date.now()) {
  if (!item) return false;
  const comic = item.comic || null;
  const cover = Number(comic?.coverPrice || 0);
  if (!(cover > 0)) return true;
  const date = Date.parse(String(comic?.storeDate || item.onSaleDate || '').slice(0, 10));
  const isNew = Number.isFinite(date) && date >= now - OFFER_NEW_BOOK_DAYS * 86400000;
  return !(isNew && Number(item.price || 0) <= cover + 0.05);
}

export function offerAmountProblem(offerCents, priceCents) {
  if (!Number.isInteger(offerCents) || offerCents < 100) return 'Offers start at $1.00';
  if (offerCents >= priceCents) return 'Your offer is at or above the price -- just buy it!';
  return '';
}

const usd = cents => '$' + (Math.round(Number(cents) || 0) / 100).toFixed(2);
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);

export function offerStoreEmail(offer) {
  const lines = offer.kind === 'request'
    ? [`New request from the website`, '', `About: ${offer.item_name || 'the shop'}${offer.list_price_cents ? ' (' + usd(offer.list_price_cents) + ')' : ''}`]
    : [`New offer: ${usd(offer.offer_cents)} for ${offer.item_name || 'an item'} (listed ${usd(offer.list_price_cents)})`, '',
       'Their card is held for this amount. Accept to charge it; decline to release it.',
       `It expires on its own in ${OFFER_EXPIRE_DAYS} days if nobody answers.`];
  return [...lines,
    `Customer: ${offer.customer_name || '—'}`,
    offer.customer_email ? `Email: ${offer.customer_email}` : null,
    offer.customer_phone ? `Phone: ${offer.customer_phone}` : null,
    offer.message ? `\nMessage: ${offer.message}` : null,
    '', 'Open the dashboard: MORE > ORDERS > OFFERS.'].filter(v => v !== null).join('\n');
}

// POST /public/storefront/request -- a message (bundle request, question). No card.
export async function createRequest(env, deps, body) {
  const storeId = clean(body.storeId, 80);
  const name = clean(body.name, 160), email = clean(body.email, 200), phone = clean(body.phone, 40), message = clean(body.message, 2000);
  if (!name || (!email && !phone)) return deps.json({ ok:false, error:'Your name and an email or phone are required' }, 400);
  if (!/^\S+@\S+\.\S+$/.test(email) && !phone) return deps.json({ ok:false, error:'Enter a valid email' }, 400);
  if (message.length < 3) return deps.json({ ok:false, error:'Tell us what you are looking for' }, 400);
  let item = null;
  if (/^[0-9a-f-]{36}$/i.test(String(body.itemId || ''))) item = await deps.loadItem(env, storeId, String(body.itemId));
  const row = { store_id:storeId, kind:'request', item_id:item?.id || null, item_name:item?.name || null, item_image:item?.image || null,
    list_price_cents:item ? Math.round(Number(item.price || 0) * 100) : null, message, customer_name:name, customer_email:email || null, customer_phone:phone || null, status:'new' };
  const { data } = await deps.db('storefront_offers', { method:'POST', headers:{ Prefer:'return=representation' }, body:JSON.stringify(row) });
  if(!data?.[0]?.id)return deps.json({ok:false,error:'Your request could not be saved. Please try again.'},502);
  await deps.notifyStore(storeId, 'Website request' + (item ? ': ' + item.name : ''), offerStoreEmail(row)).catch(() => {});
  return deps.json({ ok:true, id:data?.[0]?.id || null });
}

// After the customer authorizes their card: the offer is waiting on the store. Safe to call more than once
// (the browser after confirmPayment, and the Stripe webhook).
export async function markOfferHeld(env, deps, { intentId, offerId }) {
  const filter = offerId ? `id=eq.${encodeURIComponent(offerId)}` : `stripe_payment_intent_id=eq.${encodeURIComponent(intentId)}`;
  const { data:rows } = await deps.db(`storefront_offers?${filter}&kind=eq.offer&select=*&limit=1`);
  const offer = rows?.[0];
  if (!offer) return { ok:false, error:'Offer not found' };
  if (offer.status !== 'awaiting_card') return { ok:true, status:offer.status };
  const pi = await deps.stripe(offer.stripe_mode, `payment_intents/${encodeURIComponent(offer.stripe_payment_intent_id)}`, { method:'GET' });
  if (pi.status !== 'requires_capture') return { ok:true, status:offer.status, intentStatus:pi.status };
  const { data:updated } = await deps.db(`storefront_offers?id=eq.${encodeURIComponent(offer.id)}&status=eq.awaiting_card`, { method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify({ status:'pending', updated_at:new Date().toISOString() }) });
  if (updated?.length) await deps.notifyStore(offer.store_id, `Offer ${usd(offer.offer_cents)}: ${offer.item_name || 'an item'}`, offerStoreEmail(offer)).catch(() => {});
  return { ok:true, status:'pending' };
}

// Accept: charge the held card (the webhook / settle step then completes the order) -- only while the item is
// still there. Decline: release the hold and cancel the order.
export async function decideOffer(env, deps, { storeId, offerId, action, note }) {
  const { data:rows } = await deps.db(`storefront_offers?id=eq.${encodeURIComponent(offerId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
  const offer = rows?.[0];
  if (!offer) return { status:404, body:{ ok:false, error:'Offer not found' } };
  const at = new Date().toISOString();
  const patch = fields => deps.db(`storefront_offers?id=eq.${encodeURIComponent(offer.id)}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ ...fields, updated_at:at }) });
  if (offer.kind === 'request') {
    if (action !== 'close') return { status:400, body:{ ok:false, error:'A request can only be closed' } };
    await patch({ status:'closed', decided_at:at, store_note:clean(note, 1000) || null });
    return { status:200, body:{ ok:true, status:'closed' } };
  }
  if (offer.status !== 'pending') return { status:409, body:{ ok:false, error:`This offer is already ${offer.status}` } };
  if (action === 'accept') {
    const item = offer.item_id ? await deps.loadItem(env, storeId, offer.item_id) : null;
    if (!item || !deps.isAvailable(item)) return { status:409, body:{ ok:false, error:'That item is no longer available -- decline this offer to release their card.' } };
    let pi;
    try { pi = await deps.stripe(offer.stripe_mode, `payment_intents/${encodeURIComponent(offer.stripe_payment_intent_id)}/capture`, { method:'POST', params:new URLSearchParams() }); }
    catch (e) {
      await patch({ status:'failed', decided_at:at, store_note:clean('Charge failed: ' + e.message, 1000) });
      if (offer.sale_id) await deps.cancelSale(storeId, offer.sale_id).catch(() => {});
      return { status:502, body:{ ok:false, error:'The card could not be charged: ' + e.message } };
    }
    await patch({ status:'accepted', decided_at:at, store_note:clean(note, 1000) || null });
    await deps.settle(storeId, offer.sale_id, pi).catch(e => console.error('Offer settle failed:', offer.id, e.message));
    await deps.notifyCustomer(offer, 'accepted').catch(() => {});
    return { status:200, body:{ ok:true, status:'accepted' } };
  }
  if (action === 'decline') {
    try { await deps.stripe(offer.stripe_mode, `payment_intents/${encodeURIComponent(offer.stripe_payment_intent_id)}/cancel`, { method:'POST', params:new URLSearchParams() }); }
    catch (e) { if (!/canceled|cancelled/i.test(String(e.message))) return { status:502, body:{ ok:false, error:'Could not release the card hold: ' + e.message } }; }
    await patch({ status:'declined', decided_at:at, store_note:clean(note, 1000) || null });
    if (offer.sale_id) await deps.cancelSale(storeId, offer.sale_id).catch(() => {});
    await deps.notifyCustomer(offer, 'declined', clean(note, 1000)).catch(() => {});
    return { status:200, body:{ ok:true, status:'declined' } };
  }
  return { status:400, body:{ ok:false, error:'action must be accept or decline' } };
}

// Card holds last ~7 days: release offers nobody answered in OFFER_EXPIRE_DAYS, and forget offers whose card was
// never entered after a day.
export async function expireOffers(env, deps, now = Date.now()) {
  const old = encodeURIComponent(new Date(now - OFFER_EXPIRE_DAYS * 86400000).toISOString());
  const stale = encodeURIComponent(new Date(now - 86400000).toISOString());
  const { data:pending } = await deps.db(`storefront_offers?kind=eq.offer&status=eq.pending&created_at=lt.${old}&select=*&limit=100`);
  for (const offer of pending || []) {
    try { await deps.stripe(offer.stripe_mode, `payment_intents/${encodeURIComponent(offer.stripe_payment_intent_id)}/cancel`, { method:'POST', params:new URLSearchParams() }); } catch (_) {}
    await deps.db(`storefront_offers?id=eq.${encodeURIComponent(offer.id)}&status=eq.pending`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ status:'expired', decided_at:new Date(now).toISOString(), updated_at:new Date(now).toISOString() }) });
    if (offer.sale_id) await deps.cancelSale(offer.store_id, offer.sale_id).catch(() => {});
    await deps.notifyCustomer(offer, 'expired').catch(() => {});
  }
  const { data:abandoned } = await deps.db(`storefront_offers?kind=eq.offer&status=eq.awaiting_card&created_at=lt.${stale}&select=id,store_id,sale_id,stripe_mode,stripe_payment_intent_id&limit=100`);
  for (const offer of abandoned || []) {
    // A card that did get authorized (no webhook, closed tab) is still a real offer.
    const held = await markOfferHeld(env, deps, { offerId:offer.id }).catch(() => null);
    if (held?.status === 'pending') continue;
    try { await deps.stripe(offer.stripe_mode, `payment_intents/${encodeURIComponent(offer.stripe_payment_intent_id)}/cancel`, { method:'POST', params:new URLSearchParams() }); } catch (_) {}
    await deps.db(`storefront_offers?id=eq.${encodeURIComponent(offer.id)}&status=eq.awaiting_card`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ status:'closed', updated_at:new Date(now).toISOString() }) });
    if (offer.sale_id) await deps.cancelSale(offer.store_id, offer.sale_id).catch(() => {});
  }
}

export function offerCustomerEmail(offer, outcome, note = '') {
  const what = `your ${usd(offer.offer_cents)} offer on ${offer.item_name || 'an item'}`;
  const text = outcome === 'accepted'
    ? `Good news! We accepted ${what}. Your card has been charged and your order is on its way to being packed.`
    : outcome === 'declined'
      ? `Thanks for ${what}. We can't do that one, so the hold on your card has been released.${note ? '\n\nFrom the store: ' + note : ''}`
      : `${what.charAt(0).toUpperCase() + what.slice(1)} expired before we could answer, so the hold on your card has been released. Sorry about that! Feel free to send another.`;
  return { subject: outcome === 'accepted' ? 'Offer accepted!' : outcome === 'declined' ? 'About your offer' : 'Your offer expired', text: text + '\n\nThe Mana Pocket' };
}
