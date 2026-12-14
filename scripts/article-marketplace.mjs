import {tcgplayerAffiliateUrl,marketplaceDisclosureHtml,marketplaceReferenceHtml} from './catalog-inventory.mjs';
import {baseballSets} from './topps/baseball-seed.mjs';
import {footballSets} from './topps/football-seed.mjs';
const fold=s=>String(s||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ');
const httpsHost=(value,host)=>{try{const u=new URL(value);return u.protocol==='https:'&&(u.hostname===host||u.hostname.endsWith('.'+host));}catch{return false;}};
const articleRefreshes=new Map();
export function tcgImageAffiliateUrl(image){
 if(!httpsHost(image,'tcgplayer.com'))return null;
 const id=new URL(image).pathname.match(/\/(\d+)(?:_[^/]*)?\.(?:jpg|png|webp)$/i)?.[1];
 return id?tcgplayerAffiliateUrl({tcgPlayerId:id}):null;
}
export function affiliateTcgImages(body,esc){
 return body.replace(/<a\b[^>]*>[\s\S]*?<\/a>|<img\b[^>]*>/gi,markup=>{
  const image=markup.match(/<img\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
  const href=image&&tcgImageAffiliateUrl(image);if(!href)return markup;
  const attrs=' href="'+esc(href)+'" target="_blank" rel="noopener sponsored"';
  if(/^<a\b/i.test(markup))return markup.replace(/^<a\b([^>]*)>/i,(_,old)=>'<a'+old.replace(/\s+(?:href|target|rel)\s*=\s*(?:"[^"]*"|'[^']*')/gi,'')+attrs+'>');
  return '<a'+attrs+'>'+markup+'</a>';
 });
}
export function ebayAffiliateListingUrl(value,campaign){
 if(!/^\d{10}$/.test(String(campaign||''))||!httpsHost(value,'ebay.com'))return null;
 const url=new URL(value);return url.searchParams.get('campid')===String(campaign)?url.href:null;
}
export function sportsArticleSet(article){
 return [...baseballSets,...footballSets].filter(s=>article.slug===s.id||article.slug.startsWith(s.id+'-')).sort((a,b)=>b.id.length-a.id.length)[0]||null;
}
export function listingMatchesRelease(title,set){
 const text=fold(title),release=fold(set.displayName),words=new Set(text.split(' '));
 if(!words.has(String(set.year)))return false;
 if(release.includes('football')&&(!/\b(?:football|nfl)\b/.test(text)||words.has('baseball')))return false;
 if(release.includes('baseball')&&/\b(?:football|nfl)\b/.test(text))return false;
 const series=release.match(/\bseries (\d+)\b/);
 if(series&&!text.includes('series '+series[1]))return false;
 if(!release.includes('chrome')&&words.has('chrome'))return false;
 // These are distinct releases, not interchangeable finishes of the parent.
 for(const edition of ['sapphire','logofractor','sonic','ben baller','chrome black','chrome platinum','update'])if(text.includes(edition)&&!release.includes(edition))return false;
 return release.split(' ').filter(w=>w&&!['baseball','football','cards','s','series'].includes(w)&&!/^\d+$/.test(w)).every(w=>text.includes(w));
}
// Card names a news article talks about: bold names, plus "Added: A, B and C" lists.
export function namedCardsIn(html){
 const names=new Set(),add=t=>{t=String(t).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&#39;|&rsquo;|’/g,"'").replace(/[.:;]+$/,'').trim();if(t.length>=3&&t.length<=60&&/^[A-Z]/.test(t))names.add(t);};
 for(const m of String(html||'').matchAll(/<strong>([\s\S]*?)<\/strong>/gi))if(!/:\s*$/.test(m[1]))add(m[1]);
 for(const m of String(html||'').matchAll(/<p>\s*<strong>[^<]*:\s*<\/strong>([\s\S]*?)<\/p>/gi))for(const part of m[1].split(/,\s*|\s+and\s+/))add(part);
 return [...names].slice(0,60);
}
export function chooseArticleCards(cards,article,max=6,order=null){
 const text=fold(article.bodyHtml.replace(/<[^>]*>/g,' ')),seen=new Set(),names=new Set();
 return cards.filter(c=>c.name&&/^[1-9]\d*$/.test(String(c.tcgPlayerId||c.tcgplayer_id||'')))
  .map(c=>({...c,tcgPlayerId:String(c.tcgPlayerId||c.tcgplayer_id),mentioned:text.includes(fold(c.name))}))
  .sort((a,b)=>order?order(a)-order(b):Number(b.mentioned)-Number(a.mentioned)||Number(b.prices?.usd||b.prices?.market||b.marketPrice||0)-Number(a.prices?.usd||a.prices?.market||a.marketPrice||0))
  .filter(c=>{if(seen.has(c.tcgPlayerId)||names.has(fold(c.name)))return false;seen.add(c.tcgPlayerId);names.add(fold(c.name));return true;}).slice(0,max)
  .map(c=>({prices:c.prices,marketPrice:c.marketPrice,priceCheckedAt:Date.now(),kind:'tcgplayer',id:c.tcgPlayerId,name:c.name,number:c.collector_number||c.collectorNumber||c.cardNumber||'',set:c.set_name||c.setName||'',image:'https://product-images.tcgplayer.com/fit-in/437x437/'+c.tcgPlayerId+'.jpg',href:tcgplayerAffiliateUrl(c)}));
}
// Public marketplace references only. Cold/expired reads enqueue refresh and
// return immediately; no marketplace API request blocks article rendering.
export async function articleMarketplace(env,ctx,article,guide,deps){
 const set=sportsArticleSet(article),tcg=['mtg','pokemon'].includes(guide?.game);
 // A Magic news piece (no set guide): the cards it names, from TCGplayer.
 const news=!set&&!tcg&&deps.newsGame==='mtg'&&typeof deps.loadNamedCards==='function';
 if(!set&&!tcg&&!news)return null;
 const campaign=String(env.EBAY_PARTNER_CAMPAIGN_ID||'');
 if(set&&!/^\d{10}$/.test(campaign))return null;
 if(!env.LBA_KV||!ctx?.waitUntil)return null;
 const key='article-marketplace:'+(set?'v5':news?'news1':'v3')+':'+article.slug+':'+String(article.updatedAt||'')+':'+(set?campaign:'tcg');
 const now=Date.now(),ttl=set?3*60*60*1000:6*60*60*1000,retain=set?(6*60-5)*60*1000:ttl;
 let cached;try{cached=await env.LBA_KV.get(key,'json');}catch{}
 const fresh=cached&&Number(cached.checkedAt)<=now&&now-Number(cached.checkedAt)<ttl;
 const displayable=cached&&Number(cached.checkedAt)<=now&&now-Number(cached.checkedAt)<retain;
 const refresh=async()=>{
  try{
   let cards=[],sourceAt=Date.now();
   if(tcg)cards=chooseArticleCards(await deps.loadCards(guide),article);
   else if(news){const names=namedCardsIn(article.bodyHtml).map(fold),at=c=>{const i=names.indexOf(fold(c.name));return i<0?99:i;};cards=chooseArticleCards(await deps.loadNamedCards(namedCardsIn(article.bodyHtml)),{...article,bodyHtml:''},12,at);}
   else{
    const pause=await env.LBA_KV.get('sports-ebay-photo-pause','json');
    if(Number(pause?.until)>Date.now())return;
    const text=fold(article.bodyHtml),insert=text.includes('heavy lumber')?'Heavy Lumber':'insert';
    const autoPlayer=['Roki Sasaki','Juan Soto','Shohei Ohtani','Paul Skenes','Aaron Judge'].find(name=>text.includes(fold(name)));
    const insertPlayer=insert==='Heavy Lumber'&&text.includes('manny machado')?'Manny Machado':'';
    const groups=[['Autographs','autograph',autoPlayer||''],[insert==='insert'?'Inserts':'Heavy Lumber',insert,insertPlayer]];
    const seen=new Set();
    // Sequential requests keep eBay traffic bounded for each known article.
    for(const [label,term,mention] of groups){
     const result=await deps.searchEbay(set.displayName+' '+(mention?mention+' ':'')+term,campaign);
     sourceAt=Math.min(sourceAt,Number(result.checkedAt)||Date.now());
     if(result.warning){
      if(/Browse API 429/.test(result.warning)){
       const reset=Date.parse(result.rateLimit?.retryAt),now=Date.now(),until=Number.isFinite(reset)&&reset>now&&reset<=now+86405000?Math.max(now+300000,reset):now+300000;
       await env.LBA_KV.put('sports-ebay-photo-pause',JSON.stringify({until,quotaExhausted:result.rateLimit?.exhausted===true}),{expirationTtl:Math.ceil((until-now)/1000)});
      }
      throw Error('Article marketplace unavailable');
     }
     for(const listing of result.listings||[]){
      const href=ebayAffiliateListingUrl(listing.affiliateUrl,campaign),title=fold(listing.title);
      if(!href||!httpsHost(listing.imageUrl,'ebayimg.com')||seen.has(listing.itemId)||!listingMatchesRelease(listing.title,set)||/\b(?:break|digital|reprint|lot|replica|box|boxes|pack|packs|case|cases|sealed)\b/.test(title))continue;
      if(/you pick|choose your|complete set|set of/.test(title))continue;
      if(term==='autograph'&&!/\b(?:auto|autograph|autographs|signed)\b/.test(title))continue;
      if(term==='Heavy Lumber'&&!title.includes('heavy lumber'))continue;
      if(mention&&!title.includes(fold(mention)))continue;
      if(term==='insert'&&!/\binsert\b/.test(title))continue;
      if(listing.endTime&&Date.parse(listing.endTime)<=Date.now())continue;
      seen.add(listing.itemId);cards.push({kind:'ebay',id:listing.itemId,name:listing.title,image:listing.imageUrl,href,label,mention,price:listing.currency==='USD'?listing.price:null,endTime:listing.endTime});
      if(cards.filter(c=>c.label===label).length>=3)break;
     }
    }
   }
   await env.LBA_KV.put(key,JSON.stringify({checkedAt:sourceAt,cards}),{expirationTtl:Math.max(60,Math.ceil((retain-(Date.now()-sourceAt))/1000))});
  }catch{console.warn('Article marketplace refresh unavailable',{slug:article.slug});}
 };
 if((!fresh||now-Number(cached.checkedAt)>ttl*.8)&&!articleRefreshes.has(key)){const task=refresh().finally(()=>articleRefreshes.delete(key));articleRefreshes.set(key,task);ctx.waitUntil(task);}
 return displayable?{...cached,cards:(cached.cards||[]).filter(c=>!c.endTime||Date.parse(c.endTime)>now)}:null;
}
export const articleMarketplaceStyles=`<style>.mp-market-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:18px;margin:18px 0 28px}.mp-market-card{padding:14px;border:1px solid var(--wo-border,rgba(255,255,255,.2));border-radius:14px;background:var(--wo-surface,transparent);min-width:0}.mp-market-card img{display:block;width:100%;height:240px;object-fit:contain;border-radius:8px;background:var(--wo-bg,transparent)}.mp-market-card h3{font-size:16px;line-height:1.5;margin:12px 0 8px}.mp-market-card p{font-size:13px;line-height:1.6;margin:8px 0}.mp-market-card a{color:var(--wo-accent,inherit)}.mp-market-card>a:last-child{display:inline-flex;align-items:center;min-height:44px;font:700 14px/1.5 system-ui}.mp-market-inline{max-width:320px;margin:22px auto}</style>`;
function cardHtml(c,esc){
 const label=c.kind==='ebay'?'View listing on eBay':'View sellers on TCGplayer';
 const price=c.kind==='tcgplayer'?marketplaceReferenceHtml(c,esc):(Number.isFinite(Number(c.price))&&Number(c.price)>0?'<p><strong>eBay asking price: $'+Number(c.price).toFixed(2)+' USD</strong> · check shipping with the seller</p>':'<p>eBay price unavailable · check the listing.</p>');
 return '<article class="mp-market-card"><a href="'+esc(c.href)+'" target="_blank" rel="noopener sponsored" aria-label="'+esc(c.name+' — '+label)+'"><img src="'+esc(c.image)+'" alt="'+esc(c.name+(c.number?' #'+c.number:''))+'" width="300" height="420" loading="lazy" decoding="async"></a><h3>'+esc(c.name)+'</h3><p>'+esc(c.kind==='ebay'?(c.label+' · Seller listing photo'):[c.set,c.number&&'#'+c.number,'Product reference image'].filter(Boolean).join(' · '))+'</p>'+price+'<a href="'+esc(c.href)+'" target="_blank" rel="noopener sponsored">'+label+' →</a></article>';
}
export function renderArticleMarketplace(data,body,esc){
 if(!data?.cards?.length)return {body,after:''};
 const remaining=new Set(data.cards);
 let inlineCount=0;
 const mixed=body.replace(/<p\b[^>]*>[\s\S]*?<\/p>/gi,p=>{
  if(inlineCount>=2)return p;
  const text=fold(p.replace(/<[^>]*>/g,' '));
  const found=[...remaining].find(c=>c.kind==='tcgplayer'?text.includes(fold(c.name)):c.label==='Heavy Lumber'&&c.mention&&text.includes(fold(c.mention))&&text.includes('heavy lumber'));
  if(!found)return p;remaining.delete(found);inlineCount++;
  return p+'<aside class="mp-market-inline" aria-label="Affiliate marketplace card">'+cardHtml(found,esc)+'<p class="mp-meta">Affiliate link \u00b7 Check the exact printing and seller.</p></aside>';
 });
 const stamp=new Date(data.checkedAt).toISOString().replace('T',' ').slice(0,16)+' UTC';
 const after=articleMarketplaceStyles+'<section class="mp-article-marketplace"><h2>More cards to explore</h2>'+marketplaceDisclosureHtml+'<p class="mp-meta">Marketplace data checked '+esc(stamp)+'. Listings can sell or change. These are third-party sellers, separate from our stock. Cards shown are selected from this set, not a live popularity ranking.</p>'+(remaining.size?'<div class="mp-market-grid">'+[...remaining].map(c=>cardHtml(c,esc)).join('')+'</div>':'')+'</section>';
 return {body:mixed,after};
}
