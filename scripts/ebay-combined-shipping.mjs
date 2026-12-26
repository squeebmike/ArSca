// eBay combined shipping (store, 2026-12-26: a buyer ordering 4 books was charged $27.40 shipping -- 4 x $6.85, full
// shipping on every book). eBay only combines shipping across separate listings when the shipping policy carries a
// combined-shipping (shipping discount) rule; without one every listing charges its full shipping in the cart.
// These helpers read a fulfillment policy (eBay Account API) and say whether it combines, for the dashboard to warn.

const money = v => (v && v.value != null && Number.isFinite(Number(v.value)) ? Number(v.value) : null);

// One fulfillment policy -> { combines, firstItem, eachAdditional, discountRule, free, why }.
export function combinedShippingSummary(policy = {}) {
  const domestic = (policy.shippingOptions || []).find(o => o.optionType === 'DOMESTIC') || (policy.shippingOptions || [])[0] || {};
  const svc = (domestic.shippingServices || []).slice().sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))[0] || {};
  const free = svc.freeShipping === true;
  const firstItem = free ? 0 : money(svc.shippingCost);
  const eachAdditional = free ? 0 : money(svc.additionalShippingCost);
  const discountRule = !!domestic.shippingDiscountProfileId && domestic.shippingDiscountProfileId !== '0';
  const calculated = domestic.costType === 'CALCULATED';
  const combines = free || discountRule;
  let why = '';
  if (free) why = 'Free shipping';
  else if (discountRule) why = 'A combined-shipping rule is attached';
  else if (calculated) why = 'Calculated shipping with no combined-shipping rule attached: every book in a cart is charged its own shipping';
  else why = 'No combined-shipping rule attached: every book in a cart is charged its full ' + (firstItem != null ? '$' + firstItem.toFixed(2) : '') + ' shipping';
  return { combines, firstItem, eachAdditional, discountRule, free, calculated, why };
}

// What a presale copy of a policy has to match: the shipping itself. A change here (a combined-shipping rule added, a
// new price) means the copies need updating.
export function shippingFingerprint(policy = {}) {
  return JSON.stringify([policy.shippingOptions || [], policy.shipToLocations || null, policy.globalShipping ?? null, policy.localPickup ?? null, policy.pickupDropOff ?? null, policy.freightShipping ?? null]);
}
