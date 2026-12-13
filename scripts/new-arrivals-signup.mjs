// Public sign-up for the Thursday FOC / new-arrivals email (/preorders page).
// Double opt-in: the form only sends a confirm link; the address joins the
// list (customers.new_arrivals_email) only after its owner clicks it, so no
// one can add someone else's email.

export const SIGNUP_TTL_SECONDS = 2 * 24 * 3600;

export function cleanSignup(body) {
  const email = String(body?.email || '').trim().toLowerCase().slice(0, 200);
  const name = String(body?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (String(body?.company || '').trim()) return { error: 'spam' }; // hidden field bots fill in
  if (body?.consent !== true) return { error: 'Tick the box to say it is OK to email you.' };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(email)) return { error: 'Enter a valid email address.' };
  return { email, name };
}

export function signupConfirmEmail({ storeName = 'The Mana Pocket', confirmUrl, address = '' }) {
  const subject = `Confirm your ${storeName} comic emails`;
  const text = [
    'Tap this link to get the Thursday email with the books whose preorder deadline is coming up:',
    '',
    confirmUrl,
    '',
    "If you didn't ask for this, ignore this email and nothing happens.",
    '',
    address ? `${storeName} · ${address}` : storeName,
  ].join('\n');
  return { subject, text };
}

export function signupPage(heading, body) {
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(heading)}</title><meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
    `<body style="font-family:-apple-system,sans-serif;background:#0b0d10;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center">` +
    `<div><h1 style="margin-bottom:8px">${esc(heading)}</h1><p style="opacity:.75">${esc(body)}</p><p><a style="color:#ffd84d" href="https://www.themanapocket.com/preorders">Back to comic preorders →</a></p></div></body></html>`;
}

// Articles that name a comic in their "books" lines, for the /preorders
// "Big books" strip. Only public fields.
export function articleBookIndex(articles) {
  return (articles || []).filter(a => a && a.slug && a.books && a.books.length)
    .map(a => ({ slug: a.slug, title: a.title, image: a.image || '', books: a.books.slice(0, 12) }))
    .slice(0, 200);
}
