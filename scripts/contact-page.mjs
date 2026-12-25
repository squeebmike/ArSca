// /contact -- how to reach The Mana Pocket. Public facts only: the store
// phone and email already printed on item pages and in receipts, the town
// (no street address), and the social profiles in storeOrganization.
import { storeOrganization } from './storefront-seo.mjs';

export const CONTACT = {
  phone: '(360) 525-1996',
  tel: '+13605251996',
  email: 'hintline@themanapocket.com',
  town: 'Belfair, Washington',
};

function socialLinks() {
  return storeOrganization.sameAs.map(href => {
    const host = new URL(href).hostname;
    if (host.endsWith('facebook.com')) return { href, label: 'Facebook' };
    if (host.endsWith('instagram.com')) return { href, label: 'Instagram' };
    if (host.endsWith('twitch.tv')) return { href, label: 'Twitch (live streams)' };
    if (host.endsWith('whatnot.com')) return { href, label: 'Whatnot (live shows)' };
    return null;
  }).filter(Boolean);
}

export function contactJsonLd() {
  return {
    '@context': 'https://schema.org', '@type': 'ContactPage',
    name: 'Contact The Mana Pocket', url: 'https://www.themanapocket.com/contact',
    about: {
      '@id': storeOrganization['@id'], '@type': 'Organization', name: storeOrganization.name,
      telephone: storeOrganization.telephone, email: CONTACT.email,
      address: { '@type': 'PostalAddress', addressLocality: 'Belfair', addressRegion: 'WA', addressCountry: 'US' },
      sameAs: storeOrganization.sameAs,
    },
  };
}

export function contactPageBody(esc) {
  const card = (href, title, detail, extra = '') => `<a class="mp-contact-card" href="${esc(href)}"${extra}><strong>${esc(title)}</strong><span>${esc(detail)}</span></a>`;
  const socials = socialLinks().map(s => card(s.href, s.label, 'Follow the shop', ' target="_blank" rel="noopener"')).join('');
  return `<style>
.mp-contact{max-width:720px;margin:0 auto;padding:8px 0 40px}
.mp-contact-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:16px 0 24px}
.mp-contact-card{display:flex;flex-direction:column;gap:4px;padding:16px;border:1px solid currentColor;border-radius:12px;text-decoration:none;color:inherit;min-height:44px}
.mp-contact-card strong{font-size:18px}
.mp-contact-card span{font-size:14px;opacity:.85;overflow-wrap:anywhere}
.mp-contact h2{font-size:20px;margin:24px 0 8px}
</style>
<div class="mp-contact">
<div class="mp-crumb"><a href="/shop">← Shop</a></div>
<h1>Contact us</h1>
<p class="mp-sub">Questions about an order, a preorder, or a card or comic? Call, text, or email. We usually answer the same day.</p>
<div class="mp-contact-grid">
${card(`tel:${CONTACT.tel}`, 'Call', CONTACT.phone)}
${card(`sms:${CONTACT.tel}`, 'Text', CONTACT.phone)}
${card(`mailto:${CONTACT.email}`, 'Email', CONTACT.email)}
</div>
<h2>Where we are</h2>
<p class="mp-sub">Based in ${esc(CONTACT.town)}. We ship within the United States.</p>
<h2>Find us online</h2>
<div class="mp-contact-grid">${socials}</div>
<h2>Quick links</h2>
<p><a href="/faq">Ordering help (FAQ)</a> · <a href="/preorders">Comic preorders</a> · <a href="/preorders/pull-list">Pull list</a> · <a href="/shipping-and-returns">Shipping and return terms</a></p>
</div>`;
}
