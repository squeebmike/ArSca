// WEEKLY FOC EMAIL (store, 2026-12-13: "Do 2" -- a weekly email to the
// new-arrivals list about this week's FOC deadline).
//
// FOC (final order cutoff) is the last day to preorder a book at cover price.
// This email tells the store's new-arrivals list (customers.new_arrivals_email)
// when this week's deadline is and shows a few covers worth a look: #1 issues
// and new series first, then ratio covers. Nothing goes out unless the store
// presses SEND.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = cents => Number(cents) > 0 ? '$' + (Number(cents) / 100).toFixed(2) : '';
const MAX_PICKS = 8;

// "Prometheus Graft #2 Cover B Jane Doe -- Variant Title" -> drop the
// distributor's " -- Variant Title" tail.
export const cleanTitle = t => String(t || '').replace(/\s+--\s+.*$/, '').replace(/\s+/g, ' ').trim();

// The open week(s) whose customer cutoff is still ahead and within 8 days.
export function upcomingFocCycles(cycles = [], now = new Date()) {
  const t = new Date(now).getTime();
  return cycles.filter(c => c && c.status === 'open' && !c.cart_uploaded_at)
    .filter(c => { const cut = new Date(c.customer_cutoff_at).getTime(); return Number.isFinite(cut) && cut > t && cut - t <= 8 * 86400000; })
    .sort((a, b) => new Date(a.customer_cutoff_at) - new Date(b.customer_cutoff_at));
}

// Picks up to 8 covers, one per book: #1s / new series first, then ratio
// covers, then other variants. Only covers with an https image.
export function focWeekPicks(skus = []) {
  const score = s => {
    const f = s.flags || {};
    if (f.firstIssue) return 0;
    if (f.newSeries) return 1;
    if (s.is_incentive || f.incentive) return 2;
    if (f.foil || f.virgin || f.homage) return 3;
    return 9;
  };
  const seen = new Set(), picks = [];
  const ranked = skus.filter(s => s && /^https:\/\//i.test(String(s.cover_image_url || '')) && score(s) < 9)
    .sort((a, b) => score(a) - score(b) || cleanTitle(a.title).localeCompare(cleanTitle(b.title)));
  for (const s of ranked) {
    const book = s.family_id || cleanTitle(s.title).replace(/\s+(cover|cvr)\b.*$/i, '').toLowerCase();
    if (seen.has(book)) continue;
    seen.add(book);
    const f = s.flags || {};
    picks.push({
      name: cleanTitle(s.title),
      image: s.cover_image_url,
      price: s.is_incentive ? 0 : s.customer_price_cents,
      tag: f.firstIssue ? '#1 ISSUE' : f.newSeries ? 'NEW SERIES' : (s.is_incentive || f.incentive) ? (s.ratio_threshold ? `1:${s.ratio_threshold} RATIO` : 'RATIO COVER') : 'SPECIAL COVER',
    });
    if (picks.length >= MAX_PICKS) break;
  }
  return picks;
}

// Sunday, Dec 13 (store's local time, Pacific).
export function deadlineLabel(iso) {
  let d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  // A 12:01 AM cutoff reads as "11:59 PM" the night before.
  const [h, m] = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Los_Angeles' }).split(':').map(Number);
  if (h === 0 && m < 30) d = new Date(d.getTime() - (m + 1) * 60000);
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })
    + ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' });
}

// cutoffAt: ISO time; picks: focWeekPicks(); bookCount: covers on offer.
export function focWeekEmail({ cutoffAt, picks = [], bookCount = 0 }, { storeName = 'The Mana Pocket', site = 'https://www.themanapocket.com', location = '', firstName = '' } = {}) {
  const when = deadlineLabel(cutoffAt);
  const link = site + '/preorders';
  const hi = firstName ? `Hi ${firstName},` : 'Hi,';
  const subject = `Preorder deadline ${when.split(' at ')[0] || 'this week'}: ${bookCount ? bookCount + ' covers' : 'new comics'} at ${storeName}`;
  const intro = `This week's preorder deadline is ${when}. Preorder by then and we hold your copy at cover price.`;
  const text = [hi, '', intro, '', ...(picks.length ? ['A few worth a look:', '', ...picks.map(p => `- ${p.name} (${p.tag})${money(p.price) ? ' -- ' + money(p.price) : ''}`), ''] : []),
    `See every cover: ${link}`, '', `You're getting this because you asked ${storeName} for new-arrival emails. Reply "stop" and we'll take you off.`, location || ''].join('\n').trim();
  const cards = picks.map(p => `<td style="width:50%;padding:8px;vertical-align:top;text-align:center">`
    + `<a href="${esc(link)}"><img src="${esc(p.image)}" alt="${esc(p.name)}" width="200" style="width:200px;max-width:100%;border-radius:8px;border:3px solid #b4ff3a;display:block;margin:0 auto"></a>`
    + `<div style="display:inline-block;margin-top:8px;padding:3px 8px;background:#2a1450;border-radius:4px;font:900 11px Arial,sans-serif;color:#b4ff3a;letter-spacing:.5px">${esc(p.tag)}</div>`
    + `<div style="font:700 14px/1.3 Arial,sans-serif;color:#ffffff;margin-top:6px">${esc(p.name)}</div>`
    + (money(p.price) ? `<div style="font:900 15px Arial,sans-serif;color:#b4ff3a;margin-top:4px">${money(p.price)}</div>` : '')
    + `</td>`);
  const rows = []; for (let k = 0; k < cards.length; k += 2) rows.push(`<tr>${cards[k]}${cards[k + 1] || '<td></td>'}</tr>`);
  const html = `<div style="background:#0b0612;padding:20px 0"><table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#160a2b;border-radius:12px;border:2px solid #b4ff3a" cellpadding="0" cellspacing="0">`
    + `<tr><td style="padding:22px 20px 6px;text-align:center"><div style="font:900 italic 30px Arial,sans-serif;color:#ffffff">PREORDER <span style="color:#b4ff3a">DEADLINE</span></div>`
    + `<div style="font:900 18px Arial,sans-serif;color:#b4ff3a;margin-top:8px">${esc(when)}</div>`
    + `<div style="font:14px/1.5 Arial,sans-serif;color:#d9c4ff;margin-top:8px">${esc(hi)} preorder by then and we hold your copy at cover price.</div></td></tr>`
    + (rows.length ? `<tr><td style="padding:6px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table></td></tr>` : '')
    + `<tr><td style="padding:10px 20px 18px;text-align:center"><a href="${esc(link)}" style="display:inline-block;padding:12px 24px;background:#b4ff3a;color:#0b0612;font:900 14px Arial,sans-serif;text-decoration:none;border-radius:8px">SEE EVERY COVER</a></td></tr>`
    + `<tr><td style="padding:0 20px 18px;text-align:center;font:12px/1.5 Arial,sans-serif;color:#a99cc0">You're getting this because you asked ${esc(storeName)} for new-arrival emails. Reply "stop" and we'll take you off.${location ? '<br>' + esc(location) : ''}</td></tr>`
    + `</table></div>`;
  return { subject, text, html };
}

// Thursday, 10 AM hour, Pacific: when the hourly cron sends it by itself.
export function isFocWeekEmailHour(at = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: '2-digit', hour12: false, timeZone: 'America/Los_Angeles' }).formatToParts(new Date(at)).map(p => [p.type, p.value]));
  return parts.weekday === 'Thu' && Number(parts.hour) === 10;
}
