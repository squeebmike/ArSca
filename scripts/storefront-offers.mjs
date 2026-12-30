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
    if (offer.status === 'paid') return { status:409, body:{ ok:false, error:'This quote is paid -- its order is in Storefront Orders' } };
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

// ── QUOTES (store, 2026-12-30): "request the remark or buy a signed one ... list all blanks ... request a cover done
// and budget. No prices and cant be bought until I approve it and they pick what they want. Then they pay.. then they
// ship out." A remarque or commission request comes in with no price. The store sends a quote with one to
// QUOTE_MAX_OPTIONS priced choices; the customer gets a private link, picks one, and pays through the normal website
// checkout (charged right away). The paid order then ships or is picked up like any website order.
export const QUOTE_DAYS = 14;
export const QUOTE_MAX_OPTIONS = 4;

export function cleanQuote(input) {
  const options = (Array.isArray(input?.options) ? input.options : []).map(o => ({ label:clean(o?.label, 80), cents:Math.round(Number(o?.cents)) }))
    .filter(o => o.label || o.cents);
  if (!options.length) return { error:'Add at least one choice with a price' };
  if (options.length > QUOTE_MAX_OPTIONS) return { error:`Up to ${QUOTE_MAX_OPTIONS} choices` };
  for (const o of options) {
    if (!o.label) return { error:'Every choice needs a description' };
    if (!Number.isInteger(o.cents) || o.cents < 100 || o.cents > 1000000) return { error:'Prices are $1.00 to $10,000.00' };
  }
  return { options, note:clean(input?.note, 1000) };
}

const sameText = (a, b) => { a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export function quoteCustomerEmail(row, url) {
  const q = row.quote || {};
  const lines = [`Hi ${row.customer_name || 'there'},`, '',
    `Here is your quote for ${row.item_name || 'your art request'}:`, '',
    ...(q.options || []).map((o, i) => `${i + 1}. ${o.label} -- ${usd(o.cents)}`),
    q.note ? '\nFrom Shawn: ' + q.note : null, '',
    'Pick the one you want and pay here (shipping or pickup is chosen at checkout):', url, '',
    `This quote is good until ${String(q.expiresAt || '').slice(0, 10)}. Nothing is charged until you pay.`, '', 'The Mana Pocket'];
  return { subject:'Your art quote from The Mana Pocket', text:lines.filter(v => v !== null).join('\n') };
}

// Dashboard: send (or resend with new prices) a quote on a request.
export async function sendQuote(env, deps, { storeId, offerId, quote, now = Date.now() }) {
  const q = cleanQuote(quote);
  if (q.error) return { status:400, body:{ ok:false, error:q.error } };
  const { data:rows } = await deps.db(`storefront_offers?id=eq.${encodeURIComponent(offerId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
  const row = rows?.[0];
  if (!row) return { status:404, body:{ ok:false, error:'Request not found' } };
  if (row.kind !== 'request') return { status:400, body:{ ok:false, error:'Only requests get quotes' } };
  if (!['new', 'quoted'].includes(row.status)) return { status:409, body:{ ok:false, error:`This request is already ${row.status}` } };
  if (!row.customer_email) return { status:400, body:{ ok:false, error:'This request has no email to send the quote to' } };
  const token = row.status === 'quoted' && row.quote_token ? row.quote_token : deps.token();
  const at = new Date(now).toISOString();
  const saved = { options:q.options, note:q.note, sentAt:at, expiresAt:new Date(now + QUOTE_DAYS * 86400000).toISOString() };
  await deps.db(`storefront_offers?id=eq.${encodeURIComponent(row.id)}&status=in.(new,quoted)`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ status:'quoted', quote:saved, quote_token:token, updated_at:at }) });
  const url = deps.quoteUrl(row.id, token);
  const m = quoteCustomerEmail({ ...row, quote:saved }, url);
  try { await deps.sendEmail(row.customer_email, m.subject, m.text); }
  catch (e) { return { status:502, body:{ ok:false, error:'Quote saved, but the email did not send: ' + e.message, url } }; }
  return { status:200, body:{ ok:true, status:'quoted', url } };
}

// The customer's link: id + token. Paid quotes still open (to show they're paid); expired ones don't take payment.
export async function loadQuote(deps, id, token, now = Date.now()) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || '')) || !/^[0-9a-f]{32,64}$/i.test(String(token || ''))) return { status:404, error:'Quote not found' };
  const { data:rows } = await deps.db(`storefront_offers?id=eq.${encodeURIComponent(id)}&kind=eq.request&select=*&limit=1`);
  const row = rows?.[0];
  if (!row || !sameText(row.quote_token, token) || !['quoted', 'paid'].includes(row.status)) return { status:404, error:'Quote not found' };
  const expired = row.status === 'quoted' && Date.parse(row.quote?.expiresAt || '') < now;
  return { row, expired };
}

export function publicQuote(row, expired = false) {
  const q = row.quote || {};
  return { id:row.id, status:expired ? 'expired' : row.status, itemName:row.item_name || 'Art request', itemImage:/^https:\/\//i.test(String(row.item_image || '')) ? row.item_image : '',
    options:(q.options || []).map(o => ({ label:o.label, cents:o.cents })), note:q.note || '', expiresAt:q.expiresAt || '', name:row.customer_name || '' };
}

// The quote line for checkout: the blank (or book) it's on, at the chosen price.
export function quoteLine(row, option, item) {
  return { itemId:item?.id || null, quantity:1, unitPrice:option.cents / 100, title:`${row.item_name || 'Art commission'} · ${option.label}`.slice(0, 240) };
}

// Payment went through (webhook or the page): the quote is paid; the store hears about it.
export async function markQuotePaid(deps, { quoteId, saleId, now = Date.now() }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(quoteId || ''))) return { ok:false };
  const at = new Date(now).toISOString();
  const { data:updated } = await deps.db(`storefront_offers?id=eq.${encodeURIComponent(quoteId)}&status=eq.quoted`, { method:'PATCH', headers:{ Prefer:'return=representation' }, body:JSON.stringify({ status:'paid', sale_id:saleId || null, decided_at:at, updated_at:at }) });
  const row = updated?.[0];
  if (row) await deps.notifyStore(row.store_id, 'Quote paid: ' + (row.item_name || 'art request'), [`${row.customer_name || 'A customer'} paid their quote for ${row.item_name || 'an art request'}.`, '', 'The order is in Storefront Orders, ready to make and ship or hand over.', '', 'Open the dashboard: MORE > ORDERS.'].join('\n')).catch(() => {});
  return { ok:true, paid:!!row };
}
