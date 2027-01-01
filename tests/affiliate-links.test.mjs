import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ebaySearchAffiliateUrl, tcgMassEntryUrl, goTarget, goLink, handleGo } from '../scripts/affiliate-links.mjs';
// 2027-01-01: "Old pre sales we never got.. should be ebay affiliate link? Track the clicks? ... Build the Google feed,
// Deck Lab button. and alerts.. when a comic is out of stock. We can have an ebay listing there instead? How will this
// kill my api?" -- plain tagged links (no eBay/TCGplayer API calls), counted through /go.
const e = ebaySearchAffiliateUrl('Black Cat #18 Lupacchino 1:25');
assert.match(e, /^https:\/\/www\.ebay\.com\/sch\/i\.html\?_nkw=Black\+Cat\+%2318\+Lupacchino\+1%3A25&.*campid=5339046175/);
assert.equal(ebaySearchAffiliateUrl(''), '');
const t = tcgMassEntryUrl([{ name:'Lightning Bolt', qty:4 }, { name:'Counterspell', qty:2 }]);
assert.equal(t, 'https://partner.tcgplayer.com/k443Ov?u=' + encodeURIComponent('https://www.tcgplayer.com/massentry?productline=Magic&c=4 Lightning Bolt||2 Counterspell'));
// No open redirect: only our tagged eBay links and the TCGplayer partner host.
assert.equal(goTarget('ebay', e), e);
assert.equal(goTarget('ebay', 'https://www.ebay.com/sch/i.html?_nkw=x&campid=999'), '');
assert.equal(goTarget('ebay', 'https://evil.example/?campid=5339046175'), '');
assert.equal(goTarget('tcg', t), t);
assert.equal(goTarget('tcg', 'https://www.tcgplayer.com/product/1'), '');
assert.equal(goLink('ebay', e, 'item-sold-out'), '/go/ebay?to=' + encodeURIComponent(e) + '&src=item-sold-out');
{
  const posts = [];
  const res = await handleGo(new Request('https://www.themanapocket.com' + goLink('ebay', e, 'test'), { headers:{ 'User-Agent':'Mozilla/5.0 iPhone' } }), { SUPABASE_URL:'x', EBAY_PARTNER_CAMPAIGN_ID:'5339046175' }, { waitUntil:p => posts.push(p) }, { supabaseAdminFetch:async (env, path, o) => { posts.push([path, JSON.parse(o.body)]); return {}; }, storeId:'s' });
  assert.equal(res.status, 302); assert.equal(res.headers.get('location'), e);
  await Promise.all(posts.filter(p => p && p.then));
  const logged = posts.find(p => Array.isArray(p));
  assert.equal(logged[0], 'affiliate_clicks'); assert.equal(logged[1].network, 'ebay'); assert.equal(logged[1].source, 'test');
  const bot = []; await handleGo(new Request('https://www.themanapocket.com' + goLink('ebay', e), { headers:{ 'User-Agent':'Googlebot/2.1' } }), { SUPABASE_URL:'x' }, { waitUntil:p => bot.push(p) }, { supabaseAdminFetch:async () => bot.push('x'), storeId:'s' });
  assert.equal(bot.length, 0);
  const bad = await handleGo(new Request('https://www.themanapocket.com/go/ebay?to=' + encodeURIComponent('https://evil.example/')), {}, {}, {});
  assert.equal(bad.status, 404);
}
const w = fs.readFileSync(new URL('../cloudflare-worker-full.js', import.meta.url), 'utf8');
assert.match(w, /url\.pathname === '\/go\/ebay' \|\| url\.pathname === '\/go\/tcg'/);
assert.match(w, /item\.ebayAltUrl = goLink\('ebay', ebaySearchAffiliateUrl\(item\.name\), 'item-sold-out'\)/);
assert.match(fs.readFileSync(new URL('../wrangler.deploy.jsonc', import.meta.url), 'utf8'), /www\.themanapocket\.com\/go\/\*/);
assert.match(fs.readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8'), /scripts\/affiliate-links\.mjs/);
const foc = fs.readFileSync(new URL('../scripts/foc-preorders.mjs', import.meta.url), 'utf8');
assert.match(foc, /const ebayAlt = !canPreorder && !sku\.shopHref && !requestInfo \? goLink\('ebay'/);
const shop = fs.readFileSync(new URL('../scripts/product-shopping.mjs', import.meta.url), 'utf8');
assert.match(shop, /!available&&item\.ebayAltUrl\?/);
const dl = fs.readFileSync(new URL('../scripts/mtg/deck-lab-builder.mjs', import.meta.url), 'utf8');
assert.match(dl, /<button id="dlb-tcg">Buy on TCGplayer<\/button>/);
assert.match(dl, /'\/go\/tcg\?to='\+encodeURIComponent\('https:\/\/partner\.tcgplayer\.com\/k443Ov\?u='\+encodeURIComponent\(target\)\)\+'&src=deck-lab'/);
console.log('Affiliate links, /go click count, Deck Lab TCGplayer button, sold-out eBay links: passed');
