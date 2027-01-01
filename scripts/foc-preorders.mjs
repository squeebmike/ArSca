import { unorderedBacklistLines, markOrdered } from './supplier-orders.mjs';
import {comicDisplayName} from './comic-display-name.mjs';
import { loadWeekSummary } from './foc-week-summary.mjs';
import { renderBookAlertForm, alertBookTitle } from './book-alert-ui.mjs';
import { ebaySearchAffiliateUrl, goLink } from './affiliate-links.mjs';
import { comicFloor, comicIsIncentive } from './pricecharting-daily-sync.mjs';
import { cachedPublicCatalog } from './public-catalog-cache.mjs';
import { productFacts, storeOrganization, productIdentity, storePolicyHtml } from './storefront-seo.mjs';
import { CONTACT } from './contact-page.mjs';
// The Mana Pocket PRH + Lunar FOC preorder service.
//
// This module stays deliberately independent of the dashboard DOM. The Worker
// passes its existing Supabase/auth/Stripe helpers into handleFocRequest(), so
// checkout continues to use the production payment and tenant foundations.

import { awardWebOrderLoyalty, planWebRedemption, holdWebOrderPoints, releaseWebOrderPoints, recordWebPointsTender, pointsHoldActive } from './web-loyalty.mjs';

const PRH = 'PRH';
const LUNAR = 'Lunar';
const ORDERED_STATUSES = new Set(['paid','reserved','ready_for_pickup','shipped','completed']);
const CUSTOMER_STATUSES = new Set(['paid','reserved','ready_for_pickup','shipped','completed','cancelled','refunded','partially_refunded']);

// Windows-1252 (what actually produced this, not strict Latin-1/ISO-8859-1)
// assigns printable characters -- smart quotes, bullets, em dashes, € -- to
// the 0x80-0x9F byte range, which strict Latin-1 leaves as unprintable
// control codes. A UTF-8 multi-byte character (e.g. U+2019 ’ is bytes E2 80
// 99) reinterpreted through that codepage lands as separate codepoints like
// U+20AC (€) or U+2122 (™), not bytes 0x80-0xFF a plain codePointAt/Latin-1
// reversal can undo. This maps those Windows-1252-only codepoints back to
// their original byte value so the full byte sequence can be reconstructed
// and re-decoded as UTF-8 -- store report: "Fallbacksâ€™" (should be
// "Fallbacks’") and "â€¢" (should be "•") were passing straight through the
// old Latin-1-only version untouched.
const CP1252_HIGH_BYTES = {
  0x20AC:0x80, 0x201A:0x82, 0x0192:0x83, 0x201E:0x84, 0x2026:0x85, 0x2020:0x86, 0x2021:0x87,
  0x02C6:0x88, 0x2030:0x89, 0x0160:0x8A, 0x2039:0x8B, 0x0152:0x8C, 0x017D:0x8E,
  0x2018:0x91, 0x2019:0x92, 0x201C:0x93, 0x201D:0x94, 0x2022:0x95, 0x2013:0x96, 0x2014:0x97,
  0x02DC:0x98, 0x2122:0x99, 0x0161:0x9A, 0x203A:0x9B, 0x0153:0x9C, 0x017E:0x9E, 0x0178:0x9F,
};

function repairMojibakeOnce(input) {
  const bytes = [];
  for (const character of input) {
    const point = character.codePointAt(0);
    if (point <= 0xFF) bytes.push(point);
    else if (CP1252_HIGH_BYTES[point] != null) bytes.push(CP1252_HIGH_BYTES[point]);
    else return null; // not a plausible mis-decoded byte sequence -- leave it alone
  }
  try {
    return new TextDecoder('utf-8', { fatal:true }).decode(Uint8Array.from(bytes));
  } catch (_) {
    return null;
  }
}

// PRH's feed has shown up both single-mis-encoded ("FÃ¡bio Moon") and
// double-mis-encoded ("Fallbacksâ€™") text -- the latter went through this
// same UTF-8-as-Windows-1252 reinterpretation twice before we ever saw it.
// Repeats the repair while it keeps making progress (capped so genuinely
// clean text -- which stops matching the suspicious-character check after
// the first pass -- can never loop needlessly).
// One mis-decoded UTF-8 character: a lead byte (U+00C2-U+00F4 as Latin-1)
// followed by 1-3 continuation bytes, which show up either as C1 controls
// (U+0080-U+00BF, read as ISO-8859-1) or as their Windows-1252 look-alikes.
const MOJIBAKE_SEQUENCE = /[Â-ô](?:[\u0080-¿ŒœŠšŸŽžƒˆ˜–—‘-„†-•…‰‹›€™]){1,3}/g;

function repairMojibake(value) {
  let input = String(value == null ? '' : value);
  for (let pass = 0; pass < 3 && /[ÃÂâ]/.test(input); pass++) {
    const repaired = repairMojibakeOnce(input);
    if (!repaired || repaired === input) break;
    input = repaired;
  }
  // The whole-string repair above gives up if ANY character can't be a
  // mis-decoded byte -- so one genuine "—" next to a garbled "â\u0080\u0099"
  // left the whole description garbled. Repair each garbled sequence on its
  // own too, keeping it only when it decodes to real UTF-8.
  for (let pass = 0; pass < 2 && /[ÃÂâ]/.test(input); pass++) {
    const repaired = input.replace(MOJIBAKE_SEQUENCE, sequence => repairMojibakeOnce(sequence) ?? sequence);
    if (repaired === input) break;
    input = repaired;
  }
  return input;
}

export function text(value, max = 4000) {
  return repairMojibake(value).trim().slice(0, max);
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}

function moneyLabel(cents) {
  return new Intl.NumberFormat('en-US', { style:'currency', currency:'USD' }).format(Number(cents || 0) / 100);
}

function dateOnlyLabel(value) {
  if (!value) return 'TBA';
  return new Intl.DateTimeFormat('en-US', { timeZone:'UTC', month:'short', day:'numeric', year:'numeric' }).format(new Date(value + 'T12:00:00Z'));
}

export function exactIdentifier(value) {
  return text(value, 80).replace(/\.0+$/, '');
}

export function dateIso(value) {
  const raw = text(value, 40);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}` : null;
}

export function cents(value) {
  const number = Number(String(value == null ? '' : value).replace(/[$,]/g, ''));
  return Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : 0;
}

export function issueNumber(row) {
  const direct = text(row.SeriesNumber || row['Series Number'], 40);
  if (direct) return direct.replace(/^#/, '');
  return (text(row.Title, 500).match(/#([0-9]+(?:\.[0-9]+)?[A-Za-z]?)/) || [,''])[1];
}

export function titleWithoutVariant(row, series, issue) {
  if (series) return `${series}${issue ? ` #${issue}` : ''}`;
  return text(row.Title, 500).replace(/\s+(?:CVR|COVER|VARIANT|VAR)\b.*$/i, '').trim();
}

export function variantLabel(row, series, issue) {
  const full = text(row.Title, 800);
  const base = [series, issue ? `#${issue}` : ''].filter(Boolean).join(' ').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let label = base ? full.replace(new RegExp(`^${base}\\s*`, 'i'), '') : full;
  label = label.replace(/^[-–—:]+\s*/, '').trim();
  if (!label || label.toLowerCase() === full.toLowerCase()) {
    label = text(row.VariantType, 200) || text(row.CoverArtist, 200) || 'Cover A';
  }
  return label;
}

// Store report: a Lunar multi-cover eBay listing failed with "Duplicate
// VariationSpecifics trait value" -- Lunar's titles don't start with the
// series name the label code strips, so every cover fell back to its cover
// artist, and an artist with more than one cover (Robin Hood #1: Nakayama
// on B, G and M) gave identical "Cover" choices. The cover part of the
// title ("CVR K INC 1:10 PHIL HESTER VIRGIN VAR") names each one.
export function coverLabelFromTitle(title) {
  const m = text(title, 800).match(/\b(?:CVR|COVER)\s+([A-Z]{1,2})\b(.*)$/i);
  if (!m) return '';
  // A trailing rating or tie-in note -- "(MR)", "(BATMAN BAD SEEDS)" -- isn't
  // part of the cover's name; nor are Lunar's "INC" and closing "VAR".
  let rest = m[2].replace(/(\s*\([^()]*\))+\s*$/, '')
    .replace(/\bINC\b\.?/gi, ' ').replace(/\bVAR(?:IANT)?\b\.?\s*$/i, ' ').replace(/\s+/g, ' ').trim();
  if (!/[a-z]/.test(rest)) {
    rest = rest.toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase())
      // all-consonant abbreviations stay capitals: DC, NSFW, PTG, LTD
      .replace(/\b[bcdfghjklmnpqrstvwxz]{2,}\b/gi, w => w.toUpperCase());
  }
  let label = 'Cvr ' + m[1].toUpperCase() + (rest ? ' ' + rest : '');
  // eBay caps a Cover value at 65 characters, and a ratio cover gets
  // " Ratio" added (withRatioWord) -- cut at a word, 58 at most.
  if (label.length > 58) label = label.slice(0, 59).replace(/\s+\S*$/, '');
  return label.trim();
}
// eBay needs every "Cover" choice to be different. A label shared by more
// than one cover gets its title's cover part instead, then a number.
export function uniqueCoverLabels(rows) {
  const count = new Map();
  for (const r of rows) count.set(r.label, (count.get(r.label) || 0) + 1);
  const used = new Set();
  return rows.map(r => {
    let label = r.label;
    if (count.get(label) > 1) label = coverLabelFromTitle(r.title) || label;
    let out = label, n = 2;
    while (used.has(out.toLowerCase())) out = label + ' (' + (n++) + ')';
    used.add(out.toLowerCase());
    return out;
  });
}

// Store report: Lunar covers looked tiny on eBay. The spreadsheet's embedded
// thumbnail (thumb) is small; the Worker's /foc/lunar-cover/<item code>.jpg
// serves Lunar's large cover, falling back to that thumbnail. A cover URL the
// store pasted in by hand (anything that isn't one of those two) is kept.
export function lunarCoverImageUrl(origin, distributorSku, thumb, saved) {
  const isOurs = u => /\/inventory\/photo\/inventory-photos\/|\/foc\/lunar-cover\//.test(String(u || ''));
  if (saved && !isOurs(saved)) return saved;
  const code = String(distributorSku || '').trim().toUpperCase();
  if ((thumb || saved) && /^[0-9]{4}[A-Z]{2}[0-9]{3,5}$/.test(code) && origin) return `${origin}/foc/lunar-cover/${code}.jpg`;
  return thumb || saved || null;
}

function ratioThreshold(requirement) {
  const m = text(requirement, 100).match(/(?:^|\s)1\s*:\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

export function prhFlags(row, normalized) {
  const haystack = [row.Title, row.SubTitle, row.VariantType, row.ComicType, row.Description].join(' ').toLowerCase();
  return {
    firstIssue: normalized.issueNumber === '1',
    newSeries: normalized.issueNumber === '1' || /new series|premiere|debut/.test(haystack),
    variant: !/cover\s*a\b|cvr\s*a\b/i.test(normalized.variantLabel) && (/variant|\bcvr\s+[b-z]\b|\bcover\s+[b-z]\b/i.test(haystack) || normalized.isIncentive),
    coverA: /cover\s*a\b|cvr\s*a\b/i.test(haystack) || (!/variant|\bcvr\s+[b-z]\b|\bcover\s+[b-z]\b/i.test(haystack) && !normalized.isIncentive),
    foil: /\bfoil\b/i.test(haystack),
    virgin: /\bvirgin\b/i.test(haystack),
    homage: /\bhomage\b/i.test(haystack),
    blank: /\bblank\b/i.test(haystack),
    incentive: normalized.isIncentive,
    oneShot: /one[- ]shot/i.test(haystack) || /^one[- ]shot$/i.test(text(row.ComicType, 100)),
    collectedEdition: /trade paperback|hardcover|graphic novel|omnibus|collection/i.test([row.FormatName,row.ComicType].join(' ')),
  };
}

export function normalizePrhRow(row = {}) {
  const distributorSku = exactIdentifier(row.MainIdentifier || row.UPC || row.ISBN);
  const upc = exactIdentifier(row.UPC || row.MainIdentifier || row.ISBN);
  const familyId = text(row.TitleFamilyID, 100);
  const series = text(row.SeriesName, 300);
  const issue = issueNumber(row);
  const requirement = text(row.OrderRequirement, 200);
  const ratio = ratioThreshold(requirement);
  const focDate = dateIso(row.FOCDate || row['FOC Date']);
  const normalized = {
    distributorSku,
    upc,
    isbn:exactIdentifier(row.ISBN),
    distributorFamilyId:familyId || `${series || titleWithoutVariant(row, series, issue)}|${issue || 'one-shot'}`.toLowerCase(),
    title:titleWithoutVariant(row, series, issue),
    sourceTitle:text(row.Title, 800),
    subtitle:text(row.SubTitle, 500),
    seriesName:series,
    issueNumber:issue,
    publisher:text(row.PublisherName, 300),
    imprint:text(row.ImprintName, 300),
    comicType:text(row.ComicType, 100),
    variantType:text(row.VariantType, 200),
    orderRequirement:requirement,
    orderRequirementUpc:exactIdentifier(row.OrderRequirementUPC),
    ratioThreshold:ratio,
    isIncentive:!!ratio,
    writer:text(row.Writer, 1000),
    interiorArtist:text(row.Artist, 1000),
    coverArtist:text(row.CoverArtist, 1000),
    description:text(row.Description, 12000),
    coverImageUrl:/^https:\/\//i.test(text(row.CoverLink, 2000)) ? text(row.CoverLink, 2000) : '',
    coverAvailable:/^(y|yes|true|1)$/i.test(text(row.CoverAvailable, 20)),
    focDate,
    onSaleDate:dateIso(row.OnSaleDate || row['On-Sale Date']),
    msrpCents:cents(row.PriceUSD || row['Retail Price (US)']),
    maxOrderQuantity:text(row.MaxOrderQuantity, 100),
  };
  normalized.variantLabel = variantLabel(row, series, issue);
  if (/^primary title$/i.test(normalized.variantLabel)) normalized.variantLabel = 'Cover A';
  normalized.flags = prhFlags(row, normalized);
  return normalized;
}

// Lunar's weekly FOC export is a flat comics feed (ProductCode, Title,
// RetailCost, Publisher, InitialOrderDue, FinalOrderCutoff, InstoreDate,
// UPC/ISBN/EAN, Writer, Artist, CoverArtist, ...) -- one row per exact
// cover already, with no series/family id to group by, so every family
// here is derived from the title text the same way normalizePrhRow falls
// back to when PRH itself doesn't supply a TitleFamilyID. Reuses
// titleWithoutVariant/variantLabel/issueNumber since those already key off
// row.Title/CoverArtist generically rather than any PRH-only field.
//
// Unlike PRH, Lunar has no separate OrderRequirement column -- but ratio
// incentive covers are real here too (confirmed against real Lunar FOC
// files: dozens of rows per week), just encoded directly in the title
// text, e.g. "ABSOLUTE BATMAN #25 CVR K INC 1:25 LEWIS LAROSA CARD STOCK
// VAR". lunarRatioThreshold() below pulls the ratio out of that pattern.
function lunarRatioThreshold(title) {
  const m = text(title, 800).match(/\bINC\w*\.?\s*1\s*:\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}
export function normalizeLunarRow(row = {}) {
  const distributorSku = exactIdentifier(row.ProductCode);
  const issue = issueNumber(row);
  const title = titleWithoutVariant(row, '', issue);
  const ratio = lunarRatioThreshold(row.Title);
  const normalized = {
    distributorSku,
    upc:exactIdentifier(row.UPC || row.ISBN || row.EAN || row.ProductCode),
    isbn:exactIdentifier(row.ISBN),
    distributorFamilyId:`${title || 'untitled'}|${issue || 'one-shot'}`.toLowerCase(),
    title,
    sourceTitle:text(row.Title, 800),
    subtitle:'',
    seriesName:'',
    issueNumber:issue,
    publisher:text(row.Publisher, 300),
    imprint:'',
    comicType:text(row.CoverType, 100),
    variantType:'',
    orderRequirement:ratio ? `1:${ratio}` : '',
    orderRequirementUpc:'',
    ratioThreshold:ratio,
    isIncentive:!!ratio,
    writer:text(row.Writer, 1000),
    interiorArtist:text(row.Artist, 1000),
    coverArtist:text(row.CoverArtist, 1000),
    description:text(row.Description, 12000),
    // Lunar's own feed carries no cover-image data at all -- what shows up
    // here as row.CoverLink (same field name PRH's own real column uses)
    // is never something Lunar sent; it's a real https:// URL the client
    // already uploaded, stitched onto each row client-side after
    // extracting Lunar's embedded "picture in cell" covers straight out of
    // the uploaded XLSX file (see extractXlsxCellImages/
    // uploadExtractedCoverImages in foc-dashboard.js) -- SheetJS itself
    // can only ever read cell VALUES, never an anchored picture object, so
    // there was no column for this importer to read on its own.
    coverImageUrl:/^https:\/\//i.test(text(row.CoverLink, 2000)) ? text(row.CoverLink, 2000) : '',
    coverAvailable:false,
    focDate:dateIso(row.FinalOrderCutoff),
    onSaleDate:dateIso(row.InstoreDate),
    msrpCents:cents(row.RetailCost),
    maxOrderQuantity:'',
  };
  normalized.variantLabel = coverLabelFromTitle(row.Title) || variantLabel(row, '', issue);
  if (/^primary title$/i.test(normalized.variantLabel)) normalized.variantLabel = 'Cover A';
  normalized.flags = {
    mature:/^(y|yes|true|1)$/i.test(text(row.Mature, 20)),
    adult:/^(y|yes|true|1)$/i.test(text(row.Adult, 20)),
  };
  return normalized;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(typeof value === 'string' ? value : stableStringify(value)));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2,'0')).join('');
}

export function inFilter(values) {
  return `in.(${values.map(value => encodeURIComponent(String(value))).join(',')})`;
}

// ── Packing slip ──
// Store ask: "take a pic of the slip ... import the books I got and connect
// the amount I just received into stock, linked to the FOC info." A PRH
// invoice/packing list prints each book's full 17-digit barcode (UPC + the
// 5-digit issue/cover add-on), the quantity shipped and the net unit price;
// the barcode is exactly what each FOC cover already stores, so lines match
// by barcode, never by the slip's cut-off titles. One slip can carry books
// from several FOC weeks.
export function slipCode(value){ return String(value||'').replace(/\D/g,''); }
// Store ask: "here's the Lunar packing slip ... make sure intake works."
// Lunar's slip prints no barcode -- each line carries Lunar's own item code
// (e.g. 0826DC0141), the same ProductCode its FOC file has, saved on the
// cover as distributor_sku. Letters matter there, so only spaces/dashes go.
export function slipItemCode(value){ return String(value||'').toUpperCase().replace(/[^0-9A-Z]/g,''); }
function digitsOff(a,b){ if(a.length!==b.length)return 99; let n=0; for(let i=0;i<a.length;i++) if(a[i]!==b[i]) n++; return n; }
// Each slip line with its cover: the exact barcode, else a barcode one digit
// off (a misread photo) when exactly one cover is that close -- flagged
// 'close' so it gets a look. A barcode on several covers (same book in two
// FOC weeks) goes to the newest week.
export function matchSlipLines(lines,skus){
  const byCode=new Map(),byItem=new Map();
  for(const sku of skus||[]) for(const code of [slipCode(sku.upc),slipCode(sku.isbn)]) if(code){ if(!byCode.has(code))byCode.set(code,[]); byCode.get(code).push(sku); }
  for(const sku of skus||[]){ const item=slipItemCode(sku.distributor_sku); if(item){ if(!byItem.has(item))byItem.set(item,[]); byItem.get(item).push(sku); } }
  const newest=list=>list.slice().sort((a,b)=>String(b.foc_date||'').localeCompare(String(a.foc_date||'')))[0];
  return (lines||[]).map(line=>{
    const code=slipCode(line.code),itemCode=slipItemCode(line.itemCode);
    let sku=null,how='';
    if(code&&byCode.has(code)){ sku=newest(byCode.get(code)); how='exact'; }
    else if(itemCode&&byItem.has(itemCode)){ sku=newest(byItem.get(itemCode)); how='exact'; }
    else if(code.length>=12){
      const close=(skus||[]).filter(s=>[slipCode(s.upc),slipCode(s.isbn)].some(c=>c&&digitsOff(c,code)===1));
      if(close.length===1){ sku=close[0]; how='close'; }
    }
    if(!sku&&itemCode.length>=8){
      const close=(skus||[]).filter(s=>{ const c=slipItemCode(s.distributor_sku); return c&&digitsOff(c,itemCode)===1; });
      if(close.length===1){ sku=close[0]; how='close'; }
    }
    return { ...line, code, itemCode, sku, how };
  });
}
// The same line read twice (overlapping photos of one page) counts once.
export function mergeSlipLines(lines){
  const out=[];const seen=new Map();
  for(const line of lines||[]){
    const code=slipCode(line.code),itemCode=slipItemCode(line.itemCode); const qty=Math.max(0,Math.round(Number(line.qty)||0));
    const key=code||(itemCode?'item:'+itemCode:'');
    if(!key){ out.push({ ...line, code, itemCode, qty }); continue; }
    if(seen.has(key)){ const prev=seen.get(key); prev.qty=Math.max(prev.qty,qty); if(!(prev.netUnitPrice>0)) prev.netUnitPrice=Number(line.netUnitPrice)||0; continue; }
    const row={ code, itemCode, title:text(line.title,200), qty, netUnitPrice:Math.max(0,Number(line.netUnitPrice)||0) };
    seen.set(key,row); out.push(row);
  }
  return out;
}
const SLIP_SCHEMA={type:'object',additionalProperties:false,required:['invoice','onSaleDate','totalUnits','lines'],properties:{
  invoice:{type:'string'},onSaleDate:{type:'string'},totalUnits:{type:'integer'},
  lines:{type:'array',items:{type:'object',additionalProperties:false,required:['code','itemCode','title','qty','netUnitPrice'],properties:{code:{type:'string'},itemCode:{type:'string'},title:{type:'string'},qty:{type:'integer'},netUnitPrice:{type:'number'}}}}}};
const SLIP_PROMPT='These photos show a comic book distributor packing slip or invoice (for example Penguin Random House or Lunar), possibly several pages, or a carton label. Read every book line on them.\n\n'+
  'For each book line:\n- code: the barcode number exactly as printed in the "ISBN 13/EAN", "UPC" or "ISBN" column, digits only. Comic barcodes are usually 17 digits (a 12-digit UPC followed by a 5-digit add-on); copy every digit carefully, since this is what matches the book. "" if the line has no barcode.\n- itemCode: the distributor\'s own item code when one is printed, exactly as printed with its letters, e.g. Lunar\'s "0826DC0141" (a Lunar slip has no barcodes, only these). "" if none.\n- title: the title as printed.\n- qty: the quantity shipped.\n- netUnitPrice: the "NET UNIT PRICE" (what the store pays per copy), or 0 if the photo does not show one.\n\n'+
  'If two photos overlap and show the same line, list it once. Skip headers, addresses, totals and anything that is not a book line.\n'+
  'invoice: the invoice, delivery or packing slip number (Lunar prints one like "LUN895831" under its barcode), or "" if none. onSaleDate: any printed on-sale date as YYYY-MM-DD, or "". totalUnits: the printed "Total Units" or "Total Books", or 0 if none is visible.';
async function readSlipImages(env,images){
  const request={model:'claude-opus-5-5',max_tokens:16000,output_config:{effort:'high',format:{type:'json_schema',schema:SLIP_SCHEMA}},
    messages:[{role:'user',content:[...images.map(img=>({type:'image',source:{type:'base64',media_type:img.mediaType,data:img.data}})),{type:'text',text:SLIP_PROMPT}]}]};
  const headers={'x-api-key':env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01','content-type':'application/json'};
  // Server-side fallback: if the model declines, another model reads it in
  // the same call. An account without that option gets one plain retry.
  let res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{...headers,'anthropic-beta':'server-side-fallback-2026-07-01'},body:JSON.stringify({...request,fallbacks:'default'})});
  if(res.status===400)res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers,body:JSON.stringify(request)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new Error('Could not read the slip ('+res.status+')'+(data?.error?.message?': '+data.error.message:''));
  if(data.stop_reason==='refusal')throw new Error('The slip photo could not be read -- try another photo');
  if(data.stop_reason==='max_tokens')throw new Error('That slip is too long for one read -- scan fewer pages at a time');
  const block=(data.content||[]).find(b=>b.type==='text');
  let parsed;try{parsed=JSON.parse(block?.text||'');}catch(_){throw new Error('The slip reading came back unreadable -- try again');}
  return { invoice:text(parsed.invoice,60), onSaleDate:dateIso(parsed.onSaleDate)||'', totalUnits:Math.max(0,Number(parsed.totalUnits)||0), lines:Array.isArray(parsed.lines)?parsed.lines:[] };
}
const SLIP_SKU_FIELDS='id,cycle_id,upc,isbn,distributor_sku,publisher,title,variant_label,foc_date,store_quantity,secured_quantity,is_incentive,msrp_cents,customer_price_cents,cover_image_url';
async function readPackingSlip(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,24*1024*1024);if(limited.error)return limited.error;
  const body=limited.data||{};const storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  // Lines already read (another page, or a shipment CSV) need no photo reader.
  if(!Array.isArray(body.lines)&&!env.ANTHROPIC_API_KEY)return deps.json({ok:false,error:'Reading slip photos needs the ANTHROPIC_API_KEY secret on the Worker'},503);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let read=null;
  if(Array.isArray(body.lines)){
    // Re-match lines already read (after adding another page).
    read={ invoice:text(body.invoice,60), onSaleDate:dateIso(body.onSaleDate)||'', totalUnits:Math.max(0,Number(body.totalUnits)||0), lines:body.lines.slice(0,500) };
  } else {
    const images=(Array.isArray(body.images)?body.images:[]).slice(0,6).map(img=>({data:String(img?.data||'').replace(/^data:[^,]*,/,''),mediaType:/^image\/(jpeg|png|webp)$/.test(String(img?.mediaType||''))?img.mediaType:'image/jpeg'})).filter(img=>img.data.length>100);
    if(!images.length)return deps.json({ok:false,error:'Add a photo of the slip'},400);
    const limitError=deps.enforceUsageLimit?await deps.enforceUsageLimit(env,`foc-slip:${storeId}:${auth.user.id}`,40,3600):null;if(limitError)return limitError;
    try{read=await readSlipImages(env,images);}catch(e){return deps.json({ok:false,error:e.message},502);}
  }
  const lines=mergeSlipLines(read.lines);
  const codes=[...new Set(lines.map(l=>l.code).filter(c=>c.length>=10))];
  const itemCodes=[...new Set(lines.map(l=>l.itemCode).filter(c=>c&&c.length>=6))];
  const skuById=new Map();
  const addRows=rows=>{for(const row of rows||[])skuById.set(row.id,row);};
  for(let i=0;i<codes.length;i+=40){
    const chunk=codes.slice(i,i+40);
    addRows((await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&upc=${inFilter(chunk)}&select=${SLIP_SKU_FIELDS}`)).data);
    addRows((await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&isbn=${inFilter(chunk)}&select=${SLIP_SKU_FIELDS}`)).data);
  }
  for(let i=0;i<itemCodes.length;i+=40){
    addRows((await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&distributor_sku=${inFilter(itemCodes.slice(i,i+40))}&select=${SLIP_SKU_FIELDS}`)).data);
  }
  // A Lunar item code misread by one character: everything sharing its
  // month+publisher prefix (0826DC...).
  const foundItems=new Set([...skuById.values()].map(s=>slipItemCode(s.distributor_sku)));
  const itemPrefixes=[...new Set(itemCodes.filter(c=>!foundItems.has(c)&&/^\d{4}[A-Z]{2}/.test(c)).map(c=>c.slice(0,6)))];
  for(let i=0;i<itemPrefixes.length;i+=20){
    const or='('+itemPrefixes.slice(i,i+20).map(b=>'distributor_sku.like.'+b+'*').join(',')+')';
    addRows((await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&or=${encodeURIComponent(or)}&select=${SLIP_SKU_FIELDS}`)).data);
  }
  // Same book, one digit misread: everything sharing the 12-digit UPC.
  const matchedCodes=new Set([...skuById.values()].flatMap(s=>[slipCode(s.upc),slipCode(s.isbn)]));
  const bases=[...new Set(codes.filter(c=>!matchedCodes.has(c)&&c.length===17).map(c=>c.slice(0,12)))];
  for(let i=0;i<bases.length;i+=20){
    const or='('+bases.slice(i,i+20).map(b=>'upc.like.'+b+'*').join(',')+')';
    addRows((await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&or=${encodeURIComponent(or)}&select=${SLIP_SKU_FIELDS}`)).data);
  }
  const matched=matchSlipLines(lines,[...skuById.values()]);
  const cycleIds=[...new Set(matched.map(m=>m.sku?.cycle_id).filter(Boolean))];
  // Every ordered cover in those FOC weeks, what customers have paid for,
  // and what's already been received -- so the review shows short or
  // missing books and never receives a cover twice by accident.
  const cycleSkus=cycleIds.length?(await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&cycle_id=${inFilter(cycleIds)}&select=${SLIP_SKU_FIELDS}`)).data||[]:[];
  const committed=cycleIds.length?(await db(`foc_preorder_items?cycle_id=${inFilter(cycleIds)}&status=eq.committed&select=sku_id,quantity,order:foc_preorder_orders(status,fulfillment_method)`)).data||[]:[];
  // eBay presale copies already sold -- they need packing and shipping.
  const ebayPresold=cycleIds.length?await ebayPresoldBySku(db,storeId):new Map();
  const receivedRows=cycleIds.length?(await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>focCycleId=${inFilter(cycleIds)}&data->>source=eq.foc_receive&select=created_at,focSkuId:data->>focSkuId`)).data||[]:[];
  const { data:cycles }=cycleIds.length?await db(`foc_cycles?id=${inFilter(cycleIds)}&select=id,foc_date,distributor`):{data:[]};
  // The PRH order submitted from the dashboard, when there is one, is the
  // real order (website + eBay presales + store copies). A week ordered
  // straight with PRH has none, so its covers' order is unknown, not zero.
  const { data:submissions }=cycleIds.length?await db(`foc_prh_submissions?store_id=eq.${encodeURIComponent(storeId)}&cycle_id=${inFilter(cycleIds)}&select=cycle_id,line_items`):{data:[]};
  const submittedCycles=new Set();const submittedQty=new Map();
  for(const sub of submissions||[]){ submittedCycles.add(sub.cycle_id); for(const item of Array.isArray(sub.line_items)?sub.line_items:[]) if(item?.skuId) submittedQty.set(item.skuId,(submittedQty.get(item.skuId)||0)+Number(item.finalQty||0)); }
  // A week ordered on PRH's own site whose cart export was imported (FINAL
  // FOC REVIEW -> UPLOAD PRH CART): that import writes every cover's PRH
  // quantity to secured_quantity, which a regular (non-incentive) cover
  // gets from nowhere else.
  const cartCycles=new Set(cycleSkus.filter(sku=>!sku.is_incentive&&Number(sku.secured_quantity||0)>0).map(sku=>sku.cycle_id));
  // Paid website preorders, split by how each customer gets theirs.
  const customerQty=new Map(),shipQty=new Map();
  for(const item of committed){
    if(item.order&&item.order.status&&item.order.status!=='paid')continue;
    const n=Number(item.quantity||0);
    customerQty.set(item.sku_id,(customerQty.get(item.sku_id)||0)+n);
    if(item.order?.fulfillment_method&&item.order.fulfillment_method!=='pickup')shipQty.set(item.sku_id,(shipQty.get(item.sku_id)||0)+n);
  }
  const receivedAt=new Map();for(const row of receivedRows)if(row.focSkuId&&!receivedAt.has(row.focSkuId))receivedAt.set(row.focSkuId,row.created_at);
  const cover=sku=>({skuId:sku.id,cycleId:sku.cycle_id,focDate:sku.foc_date,title:sku.title,variantLabel:sku.variant_label||'',upc:sku.upc||'',isIncentive:sku.is_incentive===true,
    itemCode:sku.distributor_sku||'',publisher:sku.publisher||'',
    orderOnFile:submittedCycles.has(sku.cycle_id)||cartCycles.has(sku.cycle_id),
    coverImage:sku.cover_image_url||'',
    ebayPresold:Number(ebayPresold.get(sku.id)||0),customerShip:Number(shipQty.get(sku.id)||0),customerPickup:Math.max(0,Number(customerQty.get(sku.id)||0)-Number(shipQty.get(sku.id)||0)),
    orderedQty:submittedCycles.has(sku.cycle_id)?Number(submittedQty.get(sku.id)||0)
      :cartCycles.has(sku.cycle_id)?Number(sku.secured_quantity||0)
      :Number(sku.store_quantity||0)+Number(customerQty.get(sku.id)||0),customerQty:Number(customerQty.get(sku.id)||0),receivedAt:receivedAt.get(sku.id)||'',coverPrice:Number(sku.msrp_cents||0)/100,customerPrice:Number(sku.customer_price_cents||0)/100});
  const onSlip=new Set(matched.map(m=>m.sku?.id).filter(Boolean));
  const missing=cycleSkus.filter(sku=>!onSlip.has(sku.id)&&!receivedAt.has(sku.id)).map(cover).filter(c=>c.orderedQty>0);
  return deps.json({ok:true,invoice:read.invoice,onSaleDate:read.onSaleDate,totalUnits:read.totalUnits,unitsRead:lines.reduce((a,l)=>a+l.qty,0),
    lines:matched.map(m=>({code:m.code,itemCode:m.itemCode,title:m.title,qty:m.qty,netUnitPrice:m.netUnitPrice,how:m.how,cover:m.sku?cover(m.sku):null})),
    cycles:(cycles||[]).map(c=>({id:c.id,focDate:c.foc_date,distributor:c.distributor||'PRH',orderOnFile:submittedCycles.has(c.id)||cartCycles.has(c.id)})),missing});
}

// ── Connecting covers ──
// Store ask: "an easy to use connecting covers [tracker] in the FOC area ...
// covers I bought, covers I missed and upcoming covers that connect. Some go
// across multiple titles." A connecting cover is solicited as one variant of
// one issue, so the set only exists by reading the cover's own wording.
const CONNECTING_RE = /\bconnecting\b|\binterlock(?:ing|s)?\b|\bconnects? (?:with|to)\b[^.]{0,40}\b(?:cover|image|variant)s?\b|\bforms? (?:a|one) (?:larger|single|bigger) (?:image|picture)\b/i;
const NUMBER_WORDS = { two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, twelve:12 };
const toCount = value => Number(NUMBER_WORDS[String(value || '').toLowerCase()] || value) || 0;
export function connectingCoverInfo(sku = {}) {
  // Fields joined with a sentence break so a number at the end of one
  // (an issue "#30") never reads as the start of the next ("30 Part 2...").
  // Issue numbers ("#30") are dropped before any part-count matching.
  const clean = value => String(value || '').replace(/#\s*\d+[a-z]?/gi, ' ');
  const label = [sku.variant_label, sku.title, sku.subtitle].filter(Boolean).map(clean).join(' . ');
  const all = label + ' . ' + clean(sku.description);
  const isConnecting = CONNECTING_RE.test(all);
  let part = 0, partCount = 0;
  const NUM = '(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)';
  const partOf = all.match(new RegExp('\\bpart\\s*(\\d{1,2})\\s*(?:of|/)\\s*(?:a\\s+|the\\s+)?' + NUM + '\\b', 'i')) || label.match(/\b(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b/);
  if (partOf) { part = Number(partOf[1]); partCount = toCount(partOf[2]); }
  const nPart = all.match(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)[\s-]*(?:part|piece|panel|cover)s?\b(?=[^.]{0,40}connect|\s+connecting|\s+interlocking)/i)
    || all.match(/\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|twelve)[\s-]*(?:part|piece|panel)\b/i);
  if (!partCount && nPart) partCount = toCount(nPart[1]);
  if (!part) { const p = all.match(/\bpart\s*(\d{1,2})\b/i); if (p) part = Number(p[1]); }
  // "LEFT / MIDDLE / RIGHT CONNECTING" panels (a triptych): parts 1-3 of 3.
  if (isConnecting && !part) {
    const side = label.match(/\b(left|middle|center|centre|right)\b(?=[^.]{0,30}connect)/i);
    if (side) { part = { left:1, middle:2, center:2, centre:2, right:3 }[side[1].toLowerCase()]; if (!partCount) partCount = 3; }
  }
  if (partCount && part > partCount) part = 0;
  return { isConnecting, part, partCount };
}
const artistKey = value => String(value || '').toLowerCase().split(/\s*(?:,|&|\/| and )\s*/)[0].replace(/[^a-z ]+/g, '').trim();
// Same publisher + same cover artist + compatible part count, FOC within ~75
// days of the set's first cover -- deliberately NOT the title, since a
// connecting set often runs across several titles in the same event month.
export function groupConnectingCovers(covers = []) {
  const groups = [];
  const sorted = [...covers].sort((a, b) => String(a.foc_date || '').localeCompare(String(b.foc_date || '')));
  for (const cover of sorted) {
    const info = connectingCoverInfo(cover);
    const key = String(cover.publisher || '').toLowerCase().trim() + '|' + (artistKey(cover.cover_artist) || 'title:' + String(cover.title || '').toLowerCase().replace(/#.*$/, '').trim());
    const day = Date.parse((cover.foc_date || '') + 'T12:00:00Z') || 0;
    const group = groups.find(g => g.key === key && (!g.partCount || !info.partCount || g.partCount === info.partCount) && Math.abs(day - g.firstDay) <= 75 * 864e5);
    if (group) {
      group.skuIds.push(cover.id);
      if (!group.partCount && info.partCount) group.partCount = info.partCount;
    } else {
      groups.push({ key, firstDay:day, partCount:info.partCount, skuIds:[cover.id],
        name:[cover.cover_artist || cover.title || 'Connecting', info.partCount ? info.partCount + '-part connecting' : 'connecting covers', cover.publisher ? '(' + cover.publisher + ')' : ''].filter(Boolean).join(' ') });
    }
  }
  return groups.map(({ key, firstDay, ...g }) => ({ id:'auto:' + key + '|' + new Date(firstDay || 0).toISOString().slice(0, 10), ...g }));
}

export // Ratio covers say so in the title: "1:25" -> "1:25 Ratio" ("RATIO" in a
// mostly-capitals title), unless "ratio" already follows. Comic names only.
function withRatioWord(text){
  const s = String(text == null ? '' : text);
  if(!/\b1\s?:\s?\d{1,4}\b/.test(s)) return s;
  const letters = s.replace(/[^A-Za-z]/g, '');
  const capitals = letters.replace(/[^A-Z]/g, '').length;
  const word = letters && capitals / letters.length >= 0.7 ? 'RATIO' : 'Ratio';
  return s.replace(/\b1\s?:\s?(\d{1,4})\b(?!\s*ratio)/gi, '1:$1 ' + word);
}

// OPEN UNTIL THE CART IS UPLOADED (store, 2026-11-30: "make preorders in the website stay open until I upload the cart
// info"): a week keeps taking preorders past its deadline until its distributor cart / order is uploaded, or the order
// is submitted / locked (cart_uploaded_at, set by either) -- then only the ordered copies nobody has bought are offered (afterFoc, below). Never more than
// CART_GRACE_DAYS past the deadline, in case a cart never comes.
export const CART_GRACE_DAYS = 7;
export function cycleOpen(cycle, now = new Date()) {
  if (cycle?.status !== 'open') return false;
  const cutoff = new Date(cycle.customer_cutoff_at).getTime(), t = new Date(now).getTime();
  if (!Number.isFinite(cutoff)) return false;
  if (cutoff > t) return true;
  return !cycle.cart_uploaded_at && t < cutoff + CART_GRACE_DAYS * 86400000;
}
// Past the deadline but still open (waiting on the cart).
export function cycleOpenPastDeadline(cycle, now = new Date()) {
  return cycleOpen(cycle, now) && new Date(cycle.customer_cutoff_at).getTime() <= new Date(now).getTime();
}

// After FOC: the store's real order is placed (the uploaded PRH cart or
// Lunar order records each cover's secured_quantity), so the covers it
// ordered stay buyable on the website until they arrive -- but only the
// copies coming that nobody has bought yet, here or on eBay. Archived weeks
// never sell; turning a cover's customer toggle off stops it too.
export function afterFocCycle(cycle, now = new Date()) {
  if (!cycle || !['open', 'closed'].includes(cycle.status)) return false;
  if (cycleOpen(cycle, now)) return false; // still taking open preorders (no cart yet)
  const cutoff = new Date(cycle.customer_cutoff_at).getTime();
  return Number.isFinite(cutoff) && cutoff <= new Date(now).getTime();
}

// A non-incentive cover with secured_quantity is the cart upload's mark --
// before it, secured_quantity only ever holds hand-set incentive copies.
export function afterFocCartOnFile(skus) {
  return (skus || []).some(sku => !sku.is_incentive && Number(sku.secured_quantity || 0) > 0);
}

// Copies left per cover: ordered (secured_quantity) minus paid website
// preorders, eBay presale sales and checkouts still being paid for. Covers
// already on sale, already received, or switched off are not offered.
export function afterFocLeft({ skus, rows = [], websiteQty = new Map(), pendingQty = new Map(), today }) {
  const left = new Map();
  if (!afterFocCartOnFile(skus)) return left;
  const received = new Set(rows.filter(row => row.data?.focReceivedAt && row.data?.focSkuId).map(row => row.data.focSkuId));
  const ebay = ebayPresoldFromRows(rows.filter(row => ['presale', 'sold', 'in_stock'].includes(row.status)));
  for (const sku of skus || []) {
    const secured = Number(sku.secured_quantity || 0);
    if (secured <= 0 || sku.customer_enabled === false || received.has(sku.id)) continue;
    if (!(String(sku.on_sale_date || '').slice(0, 10) > today)) continue;
    left.set(sku.id, Math.max(0, secured - Number(websiteQty.get(sku.id) || 0) - Number(ebay.get(sku.id) || 0) - Number(pendingQty.get(sku.id) || 0)));
  }
  return left;
}

// Checkouts started in the last 30 minutes and not yet paid -- counted so
// two people can't both buy the last copy while one is still on the card form.
async function pendingQtyBySku(db, cycleId, now = new Date()) {
  const since = new Date(new Date(now).getTime() - 30 * 60 * 1000).toISOString();
  const { data:orders } = await db(`foc_preorder_orders?cycle_id=eq.${encodeURIComponent(cycleId)}&status=eq.payment_pending&created_at=gte.${encodeURIComponent(since)}&select=id`);
  const ids = (orders || []).map(order => order.id);
  const totals = new Map();
  if (!ids.length) return totals;
  const { data:items } = await db(`foc_preorder_items?order_id=${inFilter(ids)}&select=sku_id,quantity,status`);
  for (const item of items || []) if (item.status !== 'cancelled') totals.set(item.sku_id, (totals.get(item.sku_id) || 0) + Number(item.quantity || 0));
  return totals;
}

// The few item fields the FOC copy counts read, fetched on their own instead of the whole data record.
export const FOC_COUNT_SELECT = 'id,status,source:data->source,focSkuId:data->focSkuId,focBundleSkuIds:data->focBundleSkuIds,focPresaleOriginalQty:data->focPresaleOriginalQty,qty:data->qty,quantity:data->quantity,focReceivedAt:data->focReceivedAt';
export function slimRowsToData(rows) {
  return (rows || []).map(r => r && typeof r.data === 'object' && r.data !== null ? r : (({ id, status, ...d }) => ({ id, status, data: Object.fromEntries(Object.entries(d).filter(([, v]) => v !== null && v !== undefined)) }))(r || {}));
}

export async function afterFocAvailability(db, storeId, cycle, skus, { now = new Date(), websiteQty = null, includePending = false } = {}) {
  if (!afterFocCycle(cycle, now) || !afterFocCartOnFile(skus)) return new Map();
  const today = pacificDay(now);
  if (!(skus || []).some(sku => Number(sku.secured_quantity || 0) > 0 && String(sku.on_sale_date || '').slice(0, 10) > today)) return new Map();
  const [{ data:rows }, website, pending] = await Promise.all([
    // Only the fields the count reads (2026-11-21: this ran ~240 times a day per open FOC week, and the whole item record
    // each time was most of the Supabase egress over the plan).
    db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>focCycleId=eq.${encodeURIComponent(cycle.id)}&select=${FOC_COUNT_SELECT}`).then(r => ({ ...r, data: slimRowsToData(r?.data) })),
    websiteQty ? Promise.resolve(websiteQty) : orderedQtyBySku(db, cycle.id),
    includePending ? pendingQtyBySku(db, cycle.id, now) : Promise.resolve(new Map()),
  ]);
  return afterFocLeft({ skus, rows:rows || [], websiteQty:website, pendingQty:pending, today });
}

// PRH covers come full size (avg ~1.2 MB, some ~6 MB): pages of them never finished loading (2026-11-23). PRH's own
// smaller copies for pages: 'thumb' ~320x450, 'medium' ~450x675. Stored URLs (and eBay uploads) keep the full size.
export function prhCover(u, size = 'thumb') {
  const m = /^https:\/\/images\.penguinrandomhouse\.com\/cover\/d\/([A-Za-z0-9]+)(\?.*)?$/.exec(String(u || ''));
  if (!m) return u;
  return size === 'medium' ? `https://images.penguinrandomhouse.com/cover/d/${m[1]}?alt=x&width=1400&height=2100` : `https://images.penguinrandomhouse.com/cover/${m[1]}`;
}

function catalogCycleSelect() {
  return 'id,store_id,distributor,foc_date,customer_cutoff_at,cart_uploaded_at,status,preorder_mode,source_filename,source_row_count,import_report,imported_at,updated_at';
}

// RATIO COVERS (store, 2026-12-13): a ratio cover with no website price but a live eBay presale listing is sold on
// our own site at the eBay price -- the click goes to that copy's shop page (/item/<id>), where it can be bought or
// offered on. A website sale lowers the eBay listing, so the same unreceived copy never sells twice. Small query:
// only the listed copies' id, price and quantity. ebayItemLink stays for an affiliate link to an eBay listing.
export function ebayItemLink(listingId, campaignId) {
  if (!/^\d{9,15}$/.test(String(listingId || ''))) return '';
  const url = new URL('https://www.ebay.com/itm/' + listingId);
  if (/^\d{10}$/.test(String(campaignId || ''))) {
    url.searchParams.set('mkcid', '1'); url.searchParams.set('mkrid', '711-53200-19255-0'); url.searchParams.set('siteid', '0');
    url.searchParams.set('campid', String(campaignId)); url.searchParams.set('toolid', '10001'); url.searchParams.set('mkevt', '1');
    url.searchParams.set('customid', 'mana-ratio-cover');
  }
  return url.href;
}
export async function ratioShopCopies(db, storeId, skuIds, campaignId) {
  const offers = new Map();
  const ids = [...new Set((skuIds || []).filter(Boolean))].slice(0, 200);
  if (!ids.length) return offers;
  const { data } = await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=eq.foc_presale&data->>focSkuId=${inFilter(ids)}&status=in.(presale,in_stock)&data->>ebayListingId=not.is.null&data->>ebayWithdrawnAt=is.null&select=id,skuId:data->>focSkuId,listingId:data->>ebayListingId,price:data->>market,qty:data->>qty&limit=400`).catch(() => ({ data:[] }));
  for (const row of data || []) {
    const priceCents = Math.round(Number(row.price) * 100), href = /^[0-9a-f-]{36}$/i.test(String(row.id || '')) ? '/item/' + encodeURIComponent(row.id) : '';
    if (!href || !(priceCents > 0) || !(Number(row.qty) > 0)) continue;
    const prior = offers.get(row.skuId);
    if (!prior || priceCents < prior.priceCents) offers.set(row.skuId, { href, priceCents });
  }
  return offers;
}
function withShopCopy(sku, offer) {
  if (!offer || !sku.priceRequired) return sku;
  return Object.assign(sku, { shopHref:offer.href, shopPriceCents:offer.priceCents });
}

export function ratioRequestLinks(name, pageUrl) {
  const message = `Hi! I'd like info on ${name}. ${pageUrl}`;
  return {
    email:`mailto:${CONTACT.email}?subject=${encodeURIComponent('Ratio cover: ' + name)}&body=${encodeURIComponent(message)}`,
    text:`sms:${CONTACT.tel}?&body=${encodeURIComponent(message)}`,
  };
}

// What a website customer pays for a cover, or 0 when it can't be preordered yet (store, 2027-01-01: "They should
// if I have a price over cover on it. Means I added a price. Foils are fine at cover or if I put in a price"):
// a ratio cover sells only once its price is above cover; a foil sells at the price set, else at cover; any other
// cover sells at its set price.
export function preorderPriceCents(row) {
  const price = Number(row?.customer_price_cents || 0), cover = Number(row?.msrp_cents || 0);
  if (row?.is_incentive) return price > cover && price > 0 ? price : 0;
  if (price > 0) return price;
  return row?.flags?.foil === true && cover > 0 ? cover : 0;
}

function publicSku(row, customerQty = 0, afterFocCopies = null) {
  const securedRemaining = row.is_incentive ? Math.max(0, Number(row.secured_quantity || 0) - customerQty) : null;
  const customerPriceCents = preorderPriceCents(row);
  // A priced ratio cover can be preordered before the store secures copies; once copies are secured, those are the cap.
  const incentiveReady = !!row.is_incentive && customerPriceCents > 0 && (!(Number(row.secured_quantity || 0) > 0) || securedRemaining > 0);
  const priceRequired = customerPriceCents <= 0;
  const afterFoc = afterFocCopies !== null && afterFocCopies !== undefined ? {
    afterFoc:true, afterFocLeft:Number(afterFocCopies) || 0,
    canPreorder:row.customer_enabled !== false && !priceRequired && Number(afterFocCopies) > 0,
    waitlistOnly:false,
  } : {};
  return {
    id:row.id,
    familyId:row.family_id,
    distributor:row.distributor,
    sku:row.distributor_sku,
    upc:row.upc,
    title:text(row.title, 800),
    subtitle:text(row.subtitle, 500),
    variantLabel:withRatioWord(text(row.variant_label, 300)) || 'Cover A',
    variantType:text(row.variant_type, 200),
    orderRequirement:text(row.order_requirement, 200),
    ratioThreshold:Number(row.ratio_threshold || 0) || null,
    isIncentive:!!row.is_incentive,
    isFoil:!!row.flags?.foil,
    coverArtist:text(row.cover_artist, 1000),
    coverImageUrl:row.cover_image_url || '',
    writer:text(row.writer, 1000),
    interiorArtist:text(row.interior_artist, 1000),
    publisher:text(row.publisher, 300),
    imprint:text(row.imprint, 300),
    description:text(row.description, 12000),
    focDate:row.foc_date,
    onSaleDate:row.on_sale_date,
    msrpCents:Number(row.msrp_cents || 0),
    priceCents:customerPriceCents,
    priceRequired,
    customerQty,
    securedQuantity:Number(row.secured_quantity || 0),
    securedRemaining,
    canPreorder:row.customer_enabled !== false && !priceRequired && (!row.is_incentive || incentiveReady),
    waitlistOnly:!!row.is_incentive && !incentiveReady,
    flags:row.flags || {},
    ...afterFoc,
  };
}

// GET /preorder/{skuId}/{slug} -- a single comic preorder's real, permanent,
// crawlable page. The actual shopping UI (/preorders, /shop) is 100%
// client-rendered, so nothing here ever named an actual cover for Google or
// a link-preview scraper to read -- only one static page-level heading no
// matter which cover someone meant to find or share. This used to be a
// thin, workers.dev-canonical share card that self-redirected via JS the
// instant it loaded (built only for Facebook/iMessage unfurls, never meant
// to be indexed on its own) -- exactly backwards for actually ranking on a
// book's own name. This instead follows /book/{id}/{slug} and /item/{id}/
// {slug}: a real, permanent, content-ful page with no self-redirect, served
// directly under themanapocket.com (see the themanapocket.com/preorder*
// route in wrangler.deploy.jsonc) so Google indexes the page itself.
function preorderDetailSlug(name, deps) {
  return deps.mtgSlugify(name);
}

export function preorderListingHeading(sku, cycle = {}, fallbackName = '') {
  const name=withRatioWord(text(sku.title,800)) || fallbackName || text(sku.variantLabel || sku.variant_label,300) || 'Comic cover';
  const identifier=text(sku.sku || sku.distributor_sku || sku.id,100);
  return {name,reference:[text(sku.distributor,40),identifier?'SKU '+identifier:null,cycle.foc_date?'FOC '+cycle.foc_date:null].filter(Boolean).join(' · ')};
}

export function preorderDirectoryEntries(catalogs, deps, includeClosed = false) {
  const entries = new Map();
  for (const catalog of catalogs || []) for (const family of catalog.families || []) for (const sku of family.variants || []) {
    const orderable = catalog.cycle?.isOpen ? sku.canPreorder && !sku.waitlistOnly : sku.afterFoc && sku.canPreorder && sku.afterFocLeft > 0;
    if (!orderable && !includeClosed) continue;
    const canonicalName = (family.seriesName || family.title) + (family.issueNumber ? ' #' + family.issueNumber : '') + ' · ' + (sku.variantLabel || 'Cover A');
    const heading=preorderListingHeading(sku,catalog.cycle,canonicalName);
    entries.set(sku.id,{id:sku.id,name:heading.name,reference:heading.reference,url:'/preorder/'+encodeURIComponent(sku.id)+'/'+preorderDetailSlug(canonicalName,deps),image:sku.coverImageUrl||'',price:sku.priceCents/100,release:sku.onSaleDate||'',distributor:sku.distributor||'',orderable:!!orderable});
  }
  return [...entries.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}

const PREORDER_DIRECTORY_KV_KEY='public-catalog:preorder-directory-v3';
const PREORDER_DIRECTORY_FRESH_MS=3*3600*1000;
const PREORDER_DIRECTORY_STALE_MS=48*3600*1000;
async function preorderDirectory(env, deps, url) {
  const raw = url.searchParams.get('page') || '1';
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) return notFoundPreorderPage(deps);
  const includeClosed=url.searchParams.get('status')==='all';
  const page=Number(raw), key=new Request('https://internal.themanapocket.com/__cache/preorder-directory-v3');
  const cache=globalThis.caches?.default;
  let cached;try{cached=await cache?.match(key);}catch{}
  let entries;
  try {
    if(cached) entries=await cached.json();
    else {
      // Building this list reads every week's full catalog (all PRH and Lunar
      // weeks, ~1 MB each). With only a 60-second cache kept separately at
      // each Cloudflare location, crawlers paging through it rebuilt it every
      // few minutes -- most of the database's data transfer (2026-10-31,
      // Free Plan egress at 172%). One shared copy now lasts 3 hours; each
      // cover's own page and checkout still check it live. If a rebuild
      // fails, the last copy (up to 2 days old) is shown instead.
      let saved=null;try{saved=await env.LBA_KV?.get(PREORDER_DIRECTORY_KV_KEY,'json');}catch{}
      const age=saved&&Array.isArray(saved.entries)&&Number.isFinite(saved.at)?Date.now()-saved.at:Infinity;
      if(age<PREORDER_DIRECTORY_FRESH_MS)entries=saved.entries;
      else{
        try{
          const db=async(p,o)=>{const result=await deps.supabaseAdminFetch(env,p,o);if(result.response&&!result.response.ok)throw new Error('Preorder catalog unavailable');return result;};
          const catalogs=(await Promise.all([PRH,LUNAR].map(d=>loadAllCatalogs(db,deps.publicStoreId,false,d)))).flat();
          entries=preorderDirectoryEntries(catalogs,deps,true);
          try{await env.LBA_KV?.put(PREORDER_DIRECTORY_KV_KEY,JSON.stringify({at:Date.now(),entries}),{expirationTtl:Math.ceil(PREORDER_DIRECTORY_STALE_MS/1000)});}catch{}
        }catch(error){if(age<PREORDER_DIRECTORY_STALE_MS)entries=saved.entries;else throw error;}
      }
      if(cache)await cache.put(key,new Response(JSON.stringify(entries),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=600'}}));
    }
  } catch {return new Response('Comic preorders are temporarily unavailable.',{status:503,headers:{'Cache-Control':'no-store','Retry-After':'60'}});}
  if(!includeClosed)entries=entries.filter(entry=>entry.orderable);
  const pages=Math.max(1,Math.ceil(entries.length/60));
  if(!entries.length || page>pages)return notFoundPreorderPage(deps);
  const href=n=>'/preorders/catalog'+(includeClosed?'?status=all':'')+(n>1?(includeClosed?'&':'?')+'page='+n:'');
  if(url.searchParams.size!==((page>1?1:0)+(includeClosed?1:0)))return Response.redirect('https://www.themanapocket.com'+href(page),301);
  const shown=entries.slice((page-1)*60,page*60),esc=deps.mtgEscapeHtml;
  const heading=(includeClosed?'Comic cover catalog':'Comic preorders')+(page>1?' — Page '+page:'');
  const intro=includeClosed?'Current and historical public comic covers from PRH and Lunar. Closed covers are shown for reference; check each page for availability.':'These covers can currently be preordered through PRH or Lunar.';
  const cards=shown.map(e=>`<a class="mp-card" href="${esc(e.url)}">${e.image?`<img loading="lazy" width="240" height="320" style="object-fit:contain" src="${esc(prhCover(e.image))}" alt="${esc(e.name)}">`:''}<div class="mp-card-body"><h2 style="font-size:18px">${esc(e.name)}</h2><p>${e.price>0?'$'+e.price.toFixed(2)+' USD':'Price not set'} · ${e.orderable?'Preorder':'Not currently orderable'}</p><p>${esc(e.distributor)}${e.release?' · Release '+esc(e.release):''}</p></div></a>`).join('');
  const pagination=Array.from({length:pages},(_,i)=>i+1).map(n=>n===page?`<span aria-current="page">Page ${n}</span>`:`<a href="${esc(href(n))}">Page ${n}</a>`).join('');
  const html=deps.mtgPageShell({title:heading+' | The Mana Pocket',description:intro+' Preorders ship after the books arrive; they are not received shelf stock. Page '+page+' of '+pages+'.',canonicalPath:href(page),
    jsonLd:{'@context':'https://schema.org','@type':'CollectionPage',name:heading},
    bodyHtml:`<div class="mp-crumb"><a href="/shop">Shop</a> / <a href="/category">Categories</a> / <a href="/preorders">FOC cover wall</a></div><h1>${esc(heading)}</h1><p class="mp-sub">${esc(intro)} Preorders ship after we receive the books. Check each cover for its price, release date, and current availability.</p><p><a href="/articles/comic-preorders-foc-variant-cover-guide">How FOC and variant covers work</a></p><p><a href="/preorders/catalog">Currently orderable covers</a> · <a href="/preorders/catalog?status=all">Current and historical cover catalog</a></p><p>${entries.length} ${includeClosed?'public':'orderable'} covers · Page ${page} of ${pages}</p><div class="mp-grid">${cards}</div><nav aria-label="Preorder pages" style="display:flex;flex-wrap:wrap;gap:16px;margin-top:24px">${pagination}</nav>`});
  return new Response(html,{headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'public, max-age=60'}});
}

function notFoundPreorderPage(deps) {
  const html = deps.mtgPageShell({
    title: 'Not found | The Mana Pocket',
    description: 'That comic preorder is no longer available. Browse our current comic preorders for what you’re looking for.',
    canonicalPath: '/preorders',
    bodyHtml: `<div class="mp-crumb"><a href="/preorders">← Back to comic preorders</a></div><h1>Preorder not found</h1><p class="mp-sub">That cover may no longer be orderable. Browse current comic preorders for what you're looking for.</p>`,
  });
  return new Response(html, { status:404, headers:{ 'Content-Type':'text/html;charset=UTF-8' } });
}

function preorderSeoDb(env, deps) {
  return async (path, options) => {
    const result = await deps.supabaseAdminFetch(env, path, options);
    if (result.response && !result.response.ok) throw new Error('Preorder catalog unavailable');
    return result;
  };
}
function preorderUnavailablePage(deps, path) {
  const headers={'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store','Retry-After':'60'};
  if(path==='/sitemap-preorders.xml')return new Response('Preorder sitemap temporarily unavailable.',{status:503,headers:{...headers,'Content-Type':'text/plain;charset=UTF-8'}});
  return new Response(deps.mtgPageShell({title:'Comic cover temporarily unavailable | The Mana Pocket',description:'We could not load this comic cover right now. Please try again shortly.',canonicalPath:path,bodyHtml:'<h1>We could not load this cover right now</h1><p>Please try again shortly. This does not mean the cover is sold out or has been removed.</p><p><a href="/preorders">Comic preorders</a> · <a href="/category/comics">Shop received comics</a></p>'}),{status:503,headers});
}

async function preorderDetailPage(env, deps, skuId, providedSlug) {
  if (!/^[0-9a-f-]{36}$/i.test(skuId)) return notFoundPreorderPage(deps);
  const db = preorderSeoDb(env, deps);
  const { data:skuRows } = await db(`comic_skus?id=eq.${encodeURIComponent(skuId)}&store_id=eq.${encodeURIComponent(deps.publicStoreId)}&customer_enabled=eq.true&select=*&limit=1`);
  const skuRow = skuRows?.[0];
  if (!skuRow) return notFoundPreorderPage(deps);
  const [{ data:familyRows }, { data:cycleRows }] = await Promise.all([
    db(`comic_title_families?id=eq.${encodeURIComponent(skuRow.family_id)}&select=*&limit=1`),
    db(`foc_cycles?id=eq.${encodeURIComponent(skuRow.cycle_id)}&select=${catalogCycleSelect()}&limit=1`),
  ]);
  const familyRow = familyRows?.[0];
  const cycleRow = cycleRows?.[0];
  if (!familyRow || !cycleRow) return notFoundPreorderPage(deps);
  let afterFocCopies = null;
  if (!cycleOpen(cycleRow) && afterFocCycle(cycleRow)) {
    const { data:cycleSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleRow.id)}&select=id,is_incentive,secured_quantity,on_sale_date,customer_enabled`);
    const left = await afterFocAvailability(db, cycleRow.store_id, cycleRow, cycleSkus || []);
    if (left.has(skuId)) afterFocCopies = left.get(skuId);
  }
  const sku = publicSku(skuRow, 0, afterFocCopies);
  if (sku.priceRequired && skuRow.is_incentive) withShopCopy(sku, (await ratioShopCopies(db, cycleRow.store_id, [skuId], env.EBAY_PARTNER_CAMPAIGN_ID)).get(skuId));
  const seriesName = text(familyRow.series_name, 300) || text(familyRow.title, 800);
  const issueNumber = familyRow.issue_number || '';
  const publisher = [text(familyRow.publisher, 300), text(familyRow.imprint, 300)].filter(Boolean).join(' · ');
  const canonicalName = seriesName + (issueNumber ? ' #' + issueNumber : '') + ' · ' + (sku.variantLabel || 'Cover A');
  const {name,reference} = preorderListingHeading(skuRow,cycleRow,canonicalName);
  const canonicalSlug = preorderDetailSlug(canonicalName, deps);
  const canonicalPath = `/preorder/${encodeURIComponent(skuId)}/${canonicalSlug}`;
  // A retitled series or an old bare-ID share link must never 404 -- skuId is
  // the real lookup key, the slug is just a relevance/trust signal in the
  // URL (see itemDetailSlug's/backlistBookSlug's own comments for the same
  // reasoning on /item/{id}/{slug} and /book/{id}/{slug}).
  if (providedSlug !== canonicalSlug) return Response.redirect(`https://www.themanapocket.com${canonicalPath}`, 301);
  const priceText = sku.shopHref ? moneyLabel(sku.shopPriceCents) + ' · ships when it arrives' : sku.priceRequired ? (skuRow.is_incentive ? 'Request info' : 'Price coming soon') : moneyLabel(sku.priceCents);
  // RATIO COVERS: REQUEST INFO (store, 2026-12-15: "say request info on the ratio and do an email or text"): a ratio
  // cover with no website price asks the customer to reach out. Plain mailto: / sms: links the customer sends
  // themselves -- the store never texts first, so no SMS opt-in is collected or needed here.
  const requestInfo = !!skuRow.is_incentive && sku.priceRequired ? ratioRequestLinks(canonicalName, `https://www.themanapocket.com${canonicalPath}`) : null;
  const description = [
    priceText,
    sku.afterFoc ? (sku.afterFocLeft > 0 ? 'Ordered · ' + sku.afterFocLeft + ' left to preorder' : 'Ordered · all copies spoken for') : cycleOpenPastDeadline(cycleRow) ? 'Preorders open until we place our order' : 'Preorder deadline ' + dateOnlyLabel(cycleRow.foc_date),
    publisher || null,
    text(skuRow.description, 220) || text(familyRow.description, 220) || null,
  ].filter(Boolean).join(' · ');
  const title = `${name} — ${reference} | The Mana Pocket Comic Preorders`;
  const appUrl = `https://www.themanapocket.com/preorders?sku=${encodeURIComponent(skuId)}`;
  const image = sku.coverImageUrl || '';
  const canPreorder = (cycleOpen(cycleRow) || !!sku.afterFoc) && sku.canPreorder;
  // Can't be ordered here any more (FOC passed and not secured, sold out, or already out): a tagged eBay search for
  // the same cover instead, counted through /go (store, 2027-01-01). Plain search link, no eBay API call.
  const ebayWords = [seriesName + (issueNumber ? ' #' + issueNumber : ''), text(skuRow.cover_artist, 60).split(/[,&]/)[0], skuRow.is_incentive && sku.ratioThreshold ? '1:' + sku.ratioThreshold : ''].filter(Boolean).join(' ');
  const ebayAlt = !canPreorder && !sku.shopHref && !requestInfo ? goLink('ebay', ebaySearchAffiliateUrl(ebayWords, env.EBAY_PARTNER_CAMPAIGN_ID), 'preorder-unavailable') : '';
  const facts=productFacts({category:'Comics',variant:sku.variantLabel,comic:{publisher,seriesName,number:issueNumber,coverArtists:sku.coverArtist?[sku.coverArtist]:[],writers:sku.writer?[sku.writer]:[],artists:sku.interiorArtist?[sku.interiorArtist]:[],storeDate:sku.onSaleDate}});
  const html = deps.mtgPageShell({
    title, description, canonicalPath, ogImage: image || undefined,
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Product', name, sku: sku.sku || sku.upc || skuId,
      ...(image ? { image } : {}),
      ...(publisher ? { brand: { '@type': 'Organization', name: publisher } } : {}),
      ...productIdentity({brand:publisher,gtinCandidates:[sku.upc]}),
      description,
      additionalProperty:facts.map(fact=>({'@type':'PropertyValue',...fact})),
      ...(!sku.priceRequired ? { offers: {
        '@type': 'Offer', priceCurrency: 'USD',
        price: sku.priceCents / 100,
        availability: canPreorder ? 'https://schema.org/PreOrder' : 'https://schema.org/OutOfStock',
        url: `https://www.themanapocket.com${canonicalPath}`,
        seller:{'@id':storeOrganization['@id']},
      } } : {}),
    },
    bodyHtml: `<div class="mp-crumb"><a href="/preorders">← All comic preorders</a></div>` +
      `<div class="mp-detail">${image ? `<img src="${deps.mtgEscapeHtml(prhCover(image, 'medium'))}" alt="${deps.mtgEscapeHtml(name)}">` : ''}` +
      `<div><h1>${deps.mtgEscapeHtml(name)} <span style="display:block;font:500 14px/1.5 system-ui,sans-serif;margin-top:8px">${deps.mtgEscapeHtml(reference)}</span></h1>${publisher ? `<div class="mp-meta">${deps.mtgEscapeHtml(publisher)}</div>` : ''}` +
      `<div class="mp-meta">${sku.afterFoc?'FOC closed · limited ordered copies':cycleOpenPastDeadline(cycleRow)?'Preorders open until we place our order':'Preorder deadline '+deps.mtgEscapeHtml(dateOnlyLabel(cycleRow.foc_date))}</div>` +
      `<div class="mp-prices"><span class="mp-price-pill">${deps.mtgEscapeHtml(priceText)}</span></div>` +
      `${(text(skuRow.description, 600) || text(familyRow.description, 600)) ? `<p class="mp-sub">${deps.mtgEscapeHtml(text(skuRow.description, 600) || text(familyRow.description, 600))}</p>` : ''}` +
      `<h2>Cover details</h2><dl>${facts.map(f=>`<dt style="font-weight:700">${deps.mtgEscapeHtml(f.name)}</dt><dd style="margin:0 0 10px">${deps.mtgEscapeHtml(f.value)}</dd>`).join('')}</dl>` +
      `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">` +
      (sku.shopHref ? `<a class="mp-card" style="display:inline-block;padding:12px 20px" href="${deps.mtgEscapeHtml(sku.shopHref)}">Buy it now or make an offer →</a>` :
      `<a class="mp-card" style="display:inline-block;padding:12px 20px" href="${deps.mtgEscapeHtml(appUrl)}">${canPreorder ? 'Preorder this cover →' : 'View this cover →'}</a>`) +
      (ebayAlt ? `<a class="mp-card" style="display:inline-block;padding:12px 20px" href="${deps.mtgEscapeHtml(ebayAlt)}" target="_blank" rel="noopener sponsored">Find it on eBay →</a>` : '') +
      (requestInfo ? `<a class="mp-card" style="display:inline-block;padding:12px 20px" href="${deps.mtgEscapeHtml(requestInfo.email)}">Email us about this cover</a><a class="mp-card" style="display:inline-block;padding:12px 20px" href="${deps.mtgEscapeHtml(requestInfo.text)}">Text us about this cover</a>` : '') +
      `<button id="mp-share-btn" style="padding:12px 20px;border-radius:12px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;cursor:pointer;font:inherit" data-title="${deps.mtgEscapeHtml(name)}" data-text="${deps.mtgEscapeHtml(description)}">Share</button>` +
      `</div>` +
      (ebayAlt ? `<p class="mp-meta" style="margin-top:8px">No longer available here. We may earn a small commission if you buy through the eBay link.</p>` : '') +
      `</div></div>` +
      storePolicyHtml() +
      renderBookAlertForm([alertBookTitle(name)],deps.publicStoreId,deps.mtgEscapeHtml) +
      // Same navigator.share / clipboard-copy / window.prompt fallback chain
      // as /book/{id}/{slug}'s own share button -- kept identical rather than
      // inventing a second convention for the same interaction.
      `<script>(function(){var b=document.getElementById('mp-share-btn');if(!b)return;b.addEventListener('click',function(){` +
      `var url=location.href;` +
      `if(navigator.share){navigator.share({title:b.dataset.title+' | The Mana Pocket',text:b.dataset.text,url:url}).catch(function(){});return;}` +
      `if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(url).then(function(){var original=b.textContent;b.textContent='Link copied ✓';setTimeout(function(){b.textContent=original;},1400);}).catch(function(){window.prompt('Copy this link:',url);});return;}` +
      `window.prompt('Copy this link:',url);` +
      `});})();</script>`,
  });
  return new Response(html, { status:200, headers:{ 'Content-Type':'text/html;charset=UTF-8', 'Cache-Control':'public, max-age=300' } });
}

// Google Merchant feed rows for every comic cover a customer can preorder on the site right now (store, 2027-01-01:
// "make sure they show as Google merchant items for sale"; "Build the Google feed"). Only what we can really sell:
// - open week before the cutoff: any cover with a website price (ratio covers priced above cover; a ratio cover
//   with secured copies stops at that count);
// - after FOC ("If we secured them and they are still available for sale. They should pop up"): only covers on the
//   uploaded cart with copies nobody has bought yet (website, eBay, checkouts in progress), same count as the wall.
// Lean select (no descriptions) to keep database egress low; the feed itself is cached for hours.
// Each links to the cover's own /preorder page.
export const ratioPreorderFeedItems = (...args) => preorderFeedItems(...args);
export async function preorderFeedItems(env, deps, now = new Date()) {
  const db = preorderSeoDb(env, deps);
  const store = encodeURIComponent(deps.publicStoreId);
  const since = new Date(new Date(now).getTime() - 120 * 86400000).toISOString().slice(0, 10);
  const { data:cycles } = await db(`foc_cycles?store_id=eq.${store}&status=in.(open,closed)&foc_date=gte.${since}&select=id,store_id,status,customer_cutoff_at,foc_date&limit=300`);
  const openCycles = (cycles || []).filter(c => cycleOpen(c, now));
  const afterCycles = (cycles || []).filter(c => afterFocCycle(c, now));
  const live = [];
  const SKU_SELECT = 'id,cycle_id,family_id,title,variant_label,cover_image_url,publisher,on_sale_date,msrp_cents,customer_price_cents,secured_quantity,is_incentive,customer_enabled,flags';
  const page = async filter => { const out = []; for (let offset = 0; offset < 20000; offset += 1000) { const { data } = await db(`comic_skus?${filter}&select=${SKU_SELECT}&order=id.asc&limit=1000&offset=${offset}`); out.push(...(data || [])); if ((data || []).length < 1000) break; } return out; };
  const openIds = openCycles.map(c => c.id);
  for (let i = 0; i < openIds.length; i += 50) {
    const rows = (await page(`cycle_id=${inFilter(openIds.slice(i, i + 50))}&store_id=eq.${store}&customer_enabled=eq.true&cover_image_url=not.is.null`)).filter(row => preorderPriceCents(row) > 0);
    const orderedByCycle = new Map();
    for (const cycleId of new Set(rows.filter(row => row.is_incentive && Number(row.secured_quantity || 0) > 0).map(row => row.cycle_id))) orderedByCycle.set(cycleId, await orderedQtyBySku(db, cycleId));
    live.push(...rows.filter(row => !row.is_incentive || !(Number(row.secured_quantity || 0) > 0) || Number(row.secured_quantity) > (orderedByCycle.get(row.cycle_id)?.get(row.id) || 0)));
  }
  const today = pacificDay(now);
  for (const cycle of afterCycles) {
    const candidates = (await page(`cycle_id=eq.${encodeURIComponent(cycle.id)}&store_id=eq.${store}&customer_enabled=eq.true&secured_quantity=gt.0&on_sale_date=gt.${today}&cover_image_url=not.is.null`)).filter(row => preorderPriceCents(row) > 0);
    if (!candidates.length) continue;
    const { data:cycleSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&select=id,is_incentive,secured_quantity,on_sale_date,customer_enabled&limit=5000`);
    const left = await afterFocAvailability(db, cycle.store_id, cycle, cycleSkus || [], { now, includePending:true });
    live.push(...candidates.filter(row => Number(left.get(row.id) || 0) > 0));
  }
  if (!live.length) return [];
  const familyIds = [...new Set(live.map(row => row.family_id).filter(Boolean))];
  const familyById = {};
  for (let start = 0; start < familyIds.length; start += 100) {
    const { data:familyRows } = await db(`comic_title_families?id=${inFilter(familyIds.slice(start, start + 100))}&select=id,series_name,title,issue_number`);
    (familyRows || []).forEach(row => { familyById[row.id] = row; });
  }
  return live.map(row => {
    const family = familyById[row.family_id];
    const seriesName = text(family?.series_name, 300) || text(family?.title, 800) || text(row.title, 800);
    const issueNumber = family?.issue_number || '';
    const name = seriesName + (issueNumber ? ' #' + issueNumber : '') + ' · ' + (withRatioWord(text(row.variant_label,300)) || 'Cover A');
    return {
      id:'foc-' + row.id,
      title:withRatioWord(text(row.title, 800)) || name,
      link:`https://www.themanapocket.com/preorder/${encodeURIComponent(row.id)}/${preorderDetailSlug(name, deps)}`,
      image:row.cover_image_url || '',
      price:preorderPriceCents(row) / 100,
      onSaleDate:row.on_sale_date || '',
      publisher:text(row.publisher, 300),
      ratio:!!row.is_incentive,
    };
  });
}

// GET /sitemap-preorders.xml -- every currently customer-visible comic
// preorder's /preorder/{id}/{slug} URL, same reasoning as /sitemap-books.xml
// and /sitemap-items.xml: Google can't discover a page it has no link to,
// and /preorders never links to a single cover's own URL either (it's a
// client-rendered catalog, not a set of crawlable pages) -- submit this in
// Google Search Console's Sitemaps report alongside the others.
async function preorderSitemap(env, deps) {
  const db = preorderSeoDb(env, deps);
  const rows = [];
  let offset = 0;
  while (true) {
    const { data } = await db(`comic_skus?store_id=eq.${encodeURIComponent(deps.publicStoreId)}&customer_enabled=eq.true&select=id,title,variant_label,updated_at,family_id&order=updated_at.desc,id.asc&limit=1000&offset=${offset}`);
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < 1000) break;
    offset += 1000;
    if (offset >= 50000) break; // sitemap.xml URL cap safety net
  }
  const familyIds = [...new Set(rows.map(row => row.family_id).filter(Boolean))];
  const familyById = {};
  for (let start = 0; start < familyIds.length; start += 100) {
    const { data:familyRows } = await db(`comic_title_families?id=${inFilter(familyIds.slice(start, start + 100))}&select=id,series_name,title,issue_number`);
    (familyRows || []).forEach(row => { familyById[row.id] = row; });
  }
  const urls = [...new Map(rows.map(row => [row.id, row])).values()].map(row => {
    const family = familyById[row.family_id];
    const seriesName = text(family?.series_name, 300) || text(family?.title, 800) || text(row.title, 800);
    const issueNumber = family?.issue_number || '';
    const name = seriesName + (issueNumber ? ' #' + issueNumber : '') + ' · ' + (withRatioWord(text(row.variant_label,300)) || 'Cover A');
    const slug = preorderDetailSlug(name, deps);
    return `<url><loc>https://www.themanapocket.com/preorder/${deps.mtgEscapeHtml(row.id)}/${deps.mtgEscapeHtml(slug)}</loc>${row.updated_at ? `<lastmod>${deps.mtgEscapeHtml(String(row.updated_at).slice(0, 10))}</lastmod>` : ''}</url>`;
  }).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.themanapocket.com/preorders</loc></url>${urls}</urlset>`;
  return new Response(xml, { headers: { 'Content-Type':'application/xml;charset=UTF-8', 'Cache-Control':'public, max-age=180' } });
}

// GET /public/comics/new-releases -- built for two real uses: a quick
// lookup during a live Whatnot show ("what is this exact cover, who drew
// it, is it a ratio") and a real crawlable page. Distinct from /preorders:
// this shows books whose on_sale_date falls in a given week (what's
// actually shipping/available now), not what's still open for order.
// New comic book day is a national Wednesday street date anchored to
// Eastern time regardless of where a customer is -- computed by reading
// "now" as an Eastern calendar date, then doing plain date-string math
// from there, rather than juggling UTC offsets/DST directly.
const NEW_RELEASE_PERIODICAL_TYPES = new Set(['ONGOING', 'LIMITED', 'ONE-SHOT', 'TWICE MONTHLY']);
function easternCalendarDate(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit' }).format(date);
}
function addDaysToDateString(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function mondayOfWeekContaining(dateStr) {
  const day = new Date(dateStr + 'T00:00:00Z').getUTCDay(); // 0=Sun..6=Sat
  return addDaysToDateString(dateStr, day === 0 ? -6 : 1 - day);
}
export function currentReleaseWeekStart(now = new Date()) {
  return mondayOfWeekContaining(easternCalendarDate(now));
}

async function newReleasesCatalog(env, deps, url) {
  const storeId = text(url.searchParams.get('store_id'), 80);
  const distributor = url.searchParams.get('distributor') === LUNAR ? LUNAR : PRH;
  const requestedWeek = text(url.searchParams.get('week'), 20);
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(requestedWeek) ? mondayOfWeekContaining(requestedWeek) : currentReleaseWeekStart();
  const weekEndExclusive = addDaysToDateString(weekStart, 7);
  const db = (p, o) => deps.supabaseAdminFetch(env, p, o);

  const { data:skuRows } = await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.${encodeURIComponent(distributor)}&customer_enabled=eq.true&on_sale_date=gte.${weekStart}&on_sale_date=lt.${weekEndExclusive}&select=*&order=title.asc`);
  const familyIds = [...new Set((skuRows || []).map(row => row.family_id).filter(Boolean))];
  const { data:families } = familyIds.length ? await db(`comic_title_families?id=${inFilter(familyIds)}&select=*`) : { data:[] };
  const familyById = new Map((families || []).map(family => [family.id, family]));
  // Real single-issue periodicals only -- comic_skus also carries PRH's
  // full merch feed for this store (graphic novels/collections, apparel,
  // toys, oracle decks, etc.), which has no "cover"/ratio/artist to show
  // and isn't what a comic-show reference needs.
  //
  // PRH vs Lunar need different signals here. PRH's own comic_type field
  // genuinely means what it says (Ongoing/Limited/One-shot/... vs
  // Softcover/Hardcover collections). Lunar's feed has no equivalent field
  // -- normalizeLunarRow maps Lunar's CoverType into this same comic_type
  // column, but CoverType is a paper-stock attribute (every Lunar row is
  // just "SOFTCOVER" or "HARDCOVER" regardless of whether it's a single
  // issue or a collected edition), so it can't distinguish periodicals for
  // Lunar at all. issue_number does: it's parsed from a "#123"-style
  // pattern in the title (see issueNumber()), which real single issues
  // have and collections (titled "... TP VOL 01" / "... HC" etc.) don't --
  // verified against the live Lunar data (a clean ~75/25 split, not
  // guesswork).
  const filtered = (skuRows || []).filter(row => {
    const family = familyById.get(row.family_id);
    if (!family) return false;
    if (distributor === LUNAR) return !!family.issue_number;
    return !!family.comic_type && NEW_RELEASE_PERIODICAL_TYPES.has(String(family.comic_type).toUpperCase());
  });

  const upcs = [...new Set(filtered.map(row => row.upc).filter(Boolean))];
  const cycleIds = [...new Set(filtered.map(row => row.cycle_id).filter(Boolean))];
  const [{ data:cycles }, { data:invByUpc }, { data:invByBarcode }, { data:backlistByUpc }, { data:backlistByIsbn }] = await Promise.all([
    cycleIds.length ? db(`foc_cycles?id=${inFilter(cycleIds)}&select=id,status,customer_cutoff_at,cart_uploaded_at`) : Promise.resolve({ data:[] }),
    upcs.length ? db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>upc=${inFilter(upcs)}&select=id,data,status`) : Promise.resolve({ data:[] }),
    upcs.length ? db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>barcode=${inFilter(upcs)}&select=id,data,status`) : Promise.resolve({ data:[] }),
    upcs.length ? db(`backlist_skus?store_id=eq.${encodeURIComponent(storeId)}&is_published=eq.true&is_orderable=eq.true&customer_enabled=eq.true&upc=${inFilter(upcs)}&select=id,upc,isbn,title_id`) : Promise.resolve({ data:[] }),
    upcs.length ? db(`backlist_skus?store_id=eq.${encodeURIComponent(storeId)}&is_published=eq.true&is_orderable=eq.true&customer_enabled=eq.true&isbn=${inFilter(upcs)}&select=id,upc,isbn,title_id`) : Promise.resolve({ data:[] }),
  ]);
  const cycleById = new Map((cycles || []).map(cycle => [cycle.id, cycle]));
  const NOT_SELLABLE_STATUSES = new Set(['sold', 'archived', 'deleted', 'returned', 'lost_damaged']);
  const inventoryByCode = new Map();
  for (const row of [...(invByUpc || []), ...(invByBarcode || [])]) {
    const code = row.data?.upc || row.data?.barcode;
    if (code && !inventoryByCode.has(code) && !NOT_SELLABLE_STATUSES.has(row.status) && (!deps.inventoryDetailHref || deps.inventoryDetailHref(row))) inventoryByCode.set(code, row);
  }
  const backlistByCode = new Map();
  for (const row of [...(backlistByUpc || []), ...(backlistByIsbn || [])]) {
    if (row.upc) backlistByCode.set(row.upc, row);
    if (row.isbn) backlistByCode.set(row.isbn, row);
  }

  const covers = filtered.map(row => {
    const family = familyById.get(row.family_id) || {};
    const sku = publicSku(row, 0);
    const cycle = cycleById.get(row.cycle_id);
    const inv = inventoryByCode.get(row.upc);
    const backlist = backlistByCode.get(row.upc);
    let linkType = null, linkHref = null;
    if (cycle && cycleOpen(cycle)) { linkType = 'preorder'; linkHref = `/preorder/${encodeURIComponent(row.id)}`; }
    else if (inv) { linkType = 'shop'; linkHref = deps.inventoryDetailHref ? deps.inventoryDetailHref(inv) : `/item/${encodeURIComponent(inv.id)}`; }
    else if (backlist) { linkType = 'backlist'; linkHref = `/book/${encodeURIComponent(backlist.title_id)}`; }
    return {
      ...sku,
      seriesName:text(family.series_name, 300) || text(family.title, 800),
      issueNumber:family.issue_number || '',
      writer:text(family.writer, 1000),
      description:text(row.description, 4000) || text(family.description, 4000),
      onSaleDate:row.on_sale_date,
      linkType, linkHref, detailHref: `/preorder/${encodeURIComponent(row.id)}`,
    };
  }).sort((a, b) => a.seriesName.localeCompare(b.seriesName) || a.variantLabel.localeCompare(b.variantLabel));

  return deps.json({ ok:true, weekStart, weekEndExclusive, distributor, covers });
}

// eBay presale status per SKU for the admin FOC dashboard -- ELIGIBLE_NOW /
// TOO_EARLY use the on-sale date vs the configurable business-day buffer
// (same math /foc/ebay/create-presale enforces server-side, via
// deps.addBusinessDays / the safeBusinessDays value both share); LISTED /
// SOLD_OUT reflect an actual presale inventory_items row already existing;
// RELEASED means the on-sale date has passed, so presale semantics no
// longer apply (receiving/regular inventory takes over from here).
function ebayPresaleFields(row, presale, deps, safeBusinessDays) {
  const onSaleDate = row.on_sale_date ? new Date(String(row.on_sale_date).includes('T') ? row.on_sale_date : row.on_sale_date + 'T00:00:00Z') : null;
  const listed = !!presale && presale.originalQty > 0;
  const soldQty = listed ? Math.max(0, presale.originalQty - presale.remainingQty) : 0;
  const availableQty = listed ? presale.remainingQty : 0;
  // Only set for a multi-cover "group/variation" listing (single-cover
  // presale listings never get an inventory_item_group at all). Surfaced
  // so the Cover Wall's health panel can flag a live group listing that
  // has never had its per-cover photo binding repaired/verified -- see
  // repairFocEbayGroupPhotos in foc-dashboard.js and the recurring photo-
  // binding bug class it exists to catch.
  const groupKey = presale?.groupKey || '';
  const groupPhotosRepairedAt = presale?.groupPhotosRepairedAt || '';
  if (!onSaleDate || !Number.isFinite(onSaleDate.getTime())) {
    return { ebayPresaleStatus:'ACTION_REQUIRED', ebayPresaleNote:'No on-sale date on this SKU', ebayListed:listed, ebayPresold:soldQty, ebayAvailable:availableQty };
  }
  if (onSaleDate.getTime() <= Date.now()) {
    return { ebayPresaleStatus:'RELEASED', ebayListed:listed, ebayPresold:soldQty, ebayAvailable:availableQty };
  }
  if (listed) {
    return { ebayPresaleStatus:availableQty > 0 ? 'LISTED' : 'SOLD_OUT', ebayListed:true, ebayPresold:soldQty, ebayAvailable:availableQty, ebayInventoryItemGroupKey:groupKey, ebayGroupPhotosRepairedAt:groupPhotosRepairedAt,
      ebayTradingGroup:!!presale.tradingGroup, ebayCoverPending:!!presale.coverPending,
      ebayListingId:presale.listingId || '', ebayPrice:presale.price || 0, ebayListingCount:presale.listings || 0 };
  }
  const eligibleDate = deps.addBusinessDays(onSaleDate, -safeBusinessDays);
  return {
    ebayPresaleStatus:Date.now() >= eligibleDate.getTime() ? 'ELIGIBLE_NOW' : 'TOO_EARLY',
    ebayEligibleDate:eligibleDate.toISOString().slice(0, 10),
    ebayListed:false, ebayPresold:0, ebayAvailable:0,
  };
}

async function orderedQtyBySku(db, cycleId) {
  const { data:orders } = await db(`foc_preorder_orders?cycle_id=eq.${encodeURIComponent(cycleId)}&status=${inFilter([...ORDERED_STATUSES])}&select=id`);
  const orderIds = (orders || []).map(order => order.id);
  if (!orderIds.length) return new Map();
  const { data:items } = await db(`foc_preorder_items?order_id=${inFilter(orderIds)}&status=eq.committed&select=sku_id,quantity`);
  const totals = new Map();
  for (const item of items || []) totals.set(item.sku_id, (totals.get(item.sku_id) || 0) + Number(item.quantity || 0));
  return totals;
}

// Builds one cycle's full customer-facing catalog (families + variant SKUs).
// Split out from loadCatalog so the multi-week /public/preorders/weeks route
// can build several cycles' catalogs in parallel without duplicating this --
// each week needs its own qualification math (incentive ratios are scoped
// to that week's orders only, never blended across weeks).
async function buildCycleCatalog(db, cycle, includeAdmin = false, env, deps, storeId, page = null) {
  let familyRequest;
  let skuRequest;
  let skuIndex = null;
  let pageMeta = null;
  if (page && !includeAdmin) {
    const { data:indexRows } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&customer_enabled=eq.true&select=id,family_id,is_incentive,store_quantity,secured_quantity,on_sale_date,customer_enabled&order=title.asc`);
    skuIndex = indexRows || [];
    const offset = Math.max(0, Number(page.offset) || 0);
    const limit = Math.min(48, Math.max(1, Number(page.limit) || 8));
    const selected = skuIndex.slice(offset, offset + limit);
    const skuIds = selected.map(row => row.id);
    const familyIds = [...new Set(selected.map(row => row.family_id).filter(Boolean))];
    skuRequest = skuIds.length ? db(`comic_skus?id=${inFilter(skuIds)}&select=*&order=title.asc`) : Promise.resolve({ data:[] });
    familyRequest = familyIds.length ? db(`comic_title_families?id=${inFilter(familyIds)}&select=*&order=title.asc`) : Promise.resolve({ data:[] });
    const nextOffset = offset + selected.length;
    pageMeta = { offset, limit, totalVariants:skuIndex.length, hasMore:nextOffset < skuIndex.length, nextOffset:nextOffset < skuIndex.length ? nextOffset : null };
  } else {
    familyRequest = db(`comic_title_families?cycle_id=eq.${encodeURIComponent(cycle.id)}&select=*&order=title.asc`);
    skuRequest = db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&customer_enabled=eq.true&select=*&order=title.asc`);
  }
  const [{ data:families }, { data:skuRows }, qtyMap, requestRows, presaleRows] = await Promise.all([
    familyRequest,
    skuRequest,
    orderedQtyBySku(db, cycle.id),
    includeAdmin ? db(`foc_incentive_requests?cycle_id=eq.${encodeURIComponent(cycle.id)}&status=${inFilter(['waitlisted','offered'])}&select=sku_id,requested_quantity`) : Promise.resolve({ data:[] }),
    // eBay presale status is admin-only (dashboard control center), never
    // shown/needed on the public customer catalog -- skip this query there.
    // Store report: a real eBay sale against a presale listing (default
    // listed quantity is 10, see buildFocPresaleDefaults) made the FOC page
    // show "we never listed this" (CREATE EBAY PRESALE) right after a book
    // sold on eBay. /ebay/orders/sync only marks an item status:'sold' once
    // its qty hits 0 -- selling 1 of 10 leaves 9 remaining, so it flips to
    // status:'in_stock' instead (still listed, still selling on eBay, just
    // no longer tracked as presale-status inventory). /foc/ebay/convert-to-
    // instock does the same status flip once a book physically arrives.
    // Either way the row drops out of a presale/sold-only query even though
    // it is d.source==='foc_presale' with real presale sales on it -- must
    // include in_stock rows too so a partially-sold or since-arrived presale
    // listing still reports its original/remaining/sold counts correctly.
    includeAdmin && env && deps ? focPresaleRows(db,storeId).then(data=>({ data })) : Promise.resolve({ data:[] }),
  ]);
  // After FOC, ordered covers stay buyable up to the copies still unsold.
  const afterFocCopies = cycleOpen(cycle) ? new Map() : await afterFocAvailability(db, cycle.store_id || storeId, cycle, skuIndex || skuRows || [], { websiteQty:qtyMap });
  const requestQty = new Map();
  for (const row of requestRows?.data || []) requestQty.set(row.sku_id, (requestQty.get(row.sku_id) || 0) + Number(row.requested_quantity || 0));
  // Same source/focSkuId matching /foc/ebay/create-presale writes and
  // receiveShipment reads -- aggregated per SKU (a SKU could in principle
  // get more than one presale listing over time).
  const presaleBySkuId = new Map();
  for (const row of presaleRows?.data || []) {
    const d = row.data || {};
    // Store report: "what about eBay comic bundles?" -- a sold "All Covers
    // Bundle" unit (source:'foc_presale_bundle', focSkuId:null) was
    // invisible here, so both the dashboard's per-cover "N presold" badge
    // and ratio-incentive qualification progress (baseQualifying below)
    // silently ignored every bundle sale, undercounting each real cover it
    // bundles by however many bundles sold.
    const isBundle = d.source === 'foc_presale_bundle' && Array.isArray(d.focBundleSkuIds) && d.focBundleSkuIds.length;
    if (d.source !== 'foc_presale' && !isBundle) continue;
    if (!isBundle && !d.focSkuId) continue;
    const originalQty = Number(d.focPresaleOriginalQty || 0);
    const remainingQty = row.status === 'sold' ? 0 : Number(d.qty ?? d.quantity ?? 0);
    const skuIds = isBundle ? d.focBundleSkuIds : [d.focSkuId];
    for (const skuId of skuIds) {
      const prior = presaleBySkuId.get(skuId) || { originalQty:0, remainingQty:0, groupKey:'', groupPhotosRepairedAt:'', listings:0 };
      const ownListing = !isBundle && d.ebayListingId && !d.ebayWithdrawnAt;
      presaleBySkuId.set(skuId, {
        originalQty:prior.originalQty + originalQty, remainingQty:prior.remainingQty + remainingQty,
        groupKey:prior.groupKey || d.ebayInventoryItemGroupKey || '',
        groupPhotosRepairedAt:prior.groupPhotosRepairedAt || d.ebayGroupPhotosRepairedAt || '',
        // A live multi-cover (Trading API) listing can take more covers.
        tradingGroup:!!(prior.tradingGroup || (d.ebayApiSystem === 'trading' && d.ebayInventoryItemGroupKey && !d.ebayWithdrawnAt && row.status !== 'sold')),
        coverPending:!!(prior.coverPending || d.focCoverPending),
        // For editing the listing's price/quantity from the cover wall.
        listingId:prior.listingId || (ownListing ? String(d.ebayListingId) : ''),
        price:prior.price || (ownListing ? Number(d.salePrice || d.market || 0) : 0),
        listings:prior.listings + (ownListing ? 1 : 0),
      });
    }
  }
  const ebaySafeBusinessDays = includeAdmin && env && deps ? await deps.getEbayPresaleSafeBusinessDays(env, storeId) : 35;
  const ebayOffers = await ratioShopCopies(db, cycle.store_id || storeId, (skuRows || []).filter(row => row.is_incentive && !(preorderPriceCents(row) > 0)).map(row => row.id), env?.EBAY_PARTNER_CAMPAIGN_ID);
  const byFamily = new Map((families || []).map(family => [family.id, {
    id:family.id,
    distributorFamilyId:family.distributor_family_id,
    title:text(family.title, 800),
    seriesName:text(family.series_name, 300),
    issueNumber:family.issue_number || '',
    publisher:text(family.publisher, 300),
    imprint:text(family.imprint, 300),
    comicType:family.comic_type || '',
    description:text(family.description, 12000),
    writer:text(family.writer, 1000),
    interiorArtist:text(family.interior_artist, 1000),
    onSaleDate:family.on_sale_date,
    isFirstIssue:!!family.is_first_issue,
    isNewSeries:!!family.is_new_series,
    ...(includeAdmin ? { heat:family.heat, heatCategory:family.heat_category, adminNote:family.admin_note || '' } : {}),
    variants:[],
  }]));
  for (const row of skuRows || []) {
    const family = byFamily.get(row.family_id);
    if (!family) continue;
    const sku = withShopCopy(publicSku(row, qtyMap.get(row.id) || 0, afterFocCopies.has(row.id) ? afterFocCopies.get(row.id) : null), ebayOffers.get(row.id));
    if (includeAdmin) Object.assign(sku, {
      storeQuantity:Number(row.store_quantity || 0),
      safetyStockQty:Number(row.safety_stock_qty || 0),
      noEbay:!!(row.flags && row.flags.noEbay),
      qualificationOverrideTotal:row.qualification_override_total,
      qualificationNote:row.qualification_note || '',
      customerEnabled:row.customer_enabled !== false,
      waitlistRequests:requestQty.get(row.id) || 0,
      rawDistributorData:row.raw_distributor_data || {},
      ...ebayPresaleFields(row, presaleBySkuId.get(row.id), deps, ebaySafeBusinessDays),
    });
    family.variants.push(sku);
  }
  for (const family of byFamily.values()) {
    // Admin-only: eBay presold units count toward the ratio just like
    // website + store copies do -- the customer-facing waitlist view never
    // includes this (presaleBySkuId is only ever populated when
    // includeAdmin, see above), so public qualification math is unchanged.
    const qualifyingSources = skuIndex
      ? skuIndex.filter(row => row.family_id === family.id && !row.is_incentive)
      : family.variants.filter(sku => !sku.isIncentive).map(sku => (skuRows || []).find(row => row.id === sku.id)).filter(Boolean);
    const baseQualifying = qualifyingSources.reduce((sum, source) => {
      const presale = presaleBySkuId.get(source.id);
      const ebayQty = presale ? Math.max(0, presale.originalQty - presale.remainingQty) : 0;
      return sum + Number(qtyMap.get(source.id) || 0) + Number(source.store_quantity || 0) + ebayQty;
    }, 0);
    family.variants.forEach(sku => {
      if (!sku.isIncentive) return;
      const adminSku = (skuRows || []).find(row => row.id === sku.id);
      const total = adminSku?.qualification_override_total == null ? baseQualifying : Number(adminSku.qualification_override_total);
      sku.qualification = { total, threshold:sku.ratioThreshold || 0, needed:Math.max(0, (sku.ratioThreshold || 0) - total), qualified:!!sku.ratioThreshold && total >= sku.ratioThreshold };
    });
    family.variants.sort((a,b) => Number(a.isIncentive) - Number(b.isIncentive) || Number(a.ratioThreshold || 0) - Number(b.ratioThreshold || 0) || a.variantLabel.localeCompare(b.variantLabel));
  }
  const afterFocOpen = [...afterFocCopies.values()].some(left => left > 0);
  return { cycle:{ ...cycle, isOpen:cycleOpen(cycle), afterFocOpen, afterFocCovers:afterFocCopies.size, serverNow:new Date().toISOString() }, families:[...byFamily.values()], ...(pageMeta || {}) };
}

// distributor only scopes the two "which cycle is this?" lookups that would
// otherwise be ambiguous across PRH and Lunar (an explicit foc_date, or no
// cycle requested at all -- "give me the latest"). A direct cycle_id lookup
// (the admin dashboard opening a specific cycle it already knows the id of)
// already names an unambiguous row, so it's left unfiltered by distributor.
async function loadCatalog(db, storeId, requestedCycle, includeAdmin = false, env, deps, page = null, distributor = PRH) {
  let cycleQuery = `foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&select=${catalogCycleSelect()}`;
  if (!includeAdmin) cycleQuery += '&status=neq.archived';
  const key = text(requestedCycle, 80);
  const isIdLookup = key && !/^\d{4}-\d{2}-\d{2}$/.test(key);
  if (!isIdLookup) cycleQuery += `&distributor=eq.${encodeURIComponent(distributor)}`;
  if (key) cycleQuery += isIdLookup ? `&id=eq.${encodeURIComponent(key)}` : `&foc_date=eq.${key}`;
  cycleQuery += '&order=foc_date.desc&limit=1';
  let { data:cycles } = await db(cycleQuery);
  if (!cycles?.length && !requestedCycle) {
    ({ data:cycles } = await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.${encodeURIComponent(distributor)}&select=${catalogCycleSelect()}&order=foc_date.desc&limit=1`));
  }
  const cycle = cycles?.[0];
  if (!cycle) return null;
  return buildCycleCatalog(db, cycle, includeAdmin, env, deps, storeId, page);
}

// Keep the public response small enough for mobile connections while
// preserving each title family's metadata around the requested variants.
// Omitting limit retains the full response for existing account/admin users.
export function paginateCycleCatalog(catalog, requestedLimit, requestedOffset) {
  const parsedLimit = Number.parseInt(requestedLimit, 10);
  if (!catalog || !Number.isFinite(parsedLimit) || parsedLimit <= 0) return catalog;
  const limit = Math.min(48, parsedLimit);
  const offset = Math.max(0, Number.parseInt(requestedOffset, 10) || 0);
  const flat = [];
  for (const family of catalog.families || []) {
    for (const sku of family.variants || []) flat.push({ family, sku });
  }
  const selected = flat.slice(offset, offset + limit);
  const families = [];
  const byId = new Map();
  for (const entry of selected) {
    let family = byId.get(entry.family.id);
    if (!family) {
      family = { ...entry.family, variants:[] };
      byId.set(entry.family.id, family);
      families.push(family);
    }
    family.variants.push(entry.sku);
  }
  const nextOffset = offset + selected.length;
  return {
    ...catalog,
    families,
    offset,
    limit,
    totalVariants:flat.length,
    hasMore:nextOffset < flat.length,
    nextOffset:nextOffset < flat.length ? nextOffset : null,
  };
}

// Every open (or recently-closed) week at once, newest first -- this is
// what a customer-facing page needs to render one section per FOC week
// with its own countdown, instead of loadCatalog's single latest-week
// view silently hiding every prior week the moment a new one is imported.
// Archived cycles are the one explicit "hide this for good" state (set via
// the admin cycle PATCH) and are excluded; open and closed cycles both stay
// visible so customers can see a running history, not just what's still
// orderable.
export async function loadAllCatalogs(db, storeId, includeAdmin = false, distributor = PRH) {
  const { data:cycles } = await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.${encodeURIComponent(distributor)}&select=${catalogCycleSelect()}&status=neq.archived&order=foc_date.desc&limit=26`);
  if (!cycles?.length) return [];
  const sorted = cycles.slice().sort(compareCyclesForCustomer);
  return Promise.all(sorted.map(cycle => buildCycleCatalog(db, cycle, includeAdmin)));
}

// The customer page only needs this small index on first paint. Individual
// catalogs are fetched from /public/preorders?cycle=<id> when the visitor
// opens a week, preventing several megabytes of historical covers from being
// assembled and downloaded before the first useful FOC is visible.
export async function loadCycleSummaries(db, storeId, distributor = PRH, now = new Date()) {
  const { data:cycles } = await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.${encodeURIComponent(distributor)}&select=${catalogCycleSelect()}&status=neq.archived&order=foc_date.desc&limit=26`);
  // One light read marks closed weeks whose ordered covers are still
  // buyable (cart uploaded, not on sale yet); the week itself, once opened,
  // works out exactly how many copies each cover has left.
  const closedIds = (cycles || []).filter(cycle => afterFocCycle(cycle, now)).map(cycle => cycle.id);
  const afterFocIds = new Set();
  if (closedIds.length) {
    const { data:coming } = await db(`comic_skus?cycle_id=${inFilter(closedIds)}&secured_quantity=gt.0&customer_enabled=eq.true&on_sale_date=gt.${pacificDay(now)}&select=cycle_id,is_incentive`);
    for (const sku of coming || []) if (!sku.is_incentive) afterFocIds.add(sku.cycle_id);
  }
  return (cycles || []).map(cycle => ({
    ...cycle,
    isOpen:cycleOpen(cycle, now),
    afterFocOpen:afterFocIds.has(cycle.id),
    serverNow:new Date().toISOString(),
  })).sort(compareCyclesForCustomer);
}

// Open weeks first (closing soonest on top), then closed weeks that still
// have ordered copies to sell, then the rest (newest first).
function compareCyclesForCustomer(a, b) {
  const rank=cycle=>cycleOpen(cycle)?0:cycle.afterFocOpen?1:2;
  const aOpen=cycleOpen(a),bOpen=cycleOpen(b);
  if(rank(a)!==rank(b))return rank(a)-rank(b);
  const aCutoff=new Date(a.customer_cutoff_at).getTime()||0,bCutoff=new Date(b.customer_cutoff_at).getTime()||0;
  return aOpen?aCutoff-bCutoff:bCutoff-aCutoff;
}

// Store report: "When I upload a new FOC for Lunar it still shows old FOC
// books, i.e. Robin Hood for today." Importing a week only ever added and
// updated covers, so a cover the distributor dropped from that week's file
// (moved to another FOC date, cancelled) stayed on the wall forever. After
// each import, covers no longer in the file are removed -- unless anything
// hangs off them (a customer order or incentive request, store/secured
// quantities, received or presale stock, eBay presale tracking), which are
// kept and reported instead. Title families left with no covers go too.
export async function pruneCoversMissingFromFile(db, storeId, cycleId, fileSkuCodes) {
  const inFile = new Set([...fileSkuCodes].map(String));
  const { data:existing } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,distributor_sku,family_id,store_quantity,secured_quantity,title,variant_label`);
  const missing = (existing || []).filter(row => !inFile.has(String(row.distributor_sku)));
  if (!missing.length) return { removed:0, removedTitles:[], kept:[] };
  const busy = new Map();
  const mark = (id, why) => { if (!busy.has(id)) busy.set(id, why); };
  missing.forEach(row => { if (Number(row.store_quantity || 0) > 0 || Number(row.secured_quantity || 0) > 0) mark(row.id, 'has store/secured quantities'); });
  for (let i = 0; i < missing.length; i += 40) {
    const ids = missing.slice(i, i + 40).map(row => row.id);
    const [orders, requests, stock, ebay] = await Promise.all([
      db(`foc_preorder_items?sku_id=${inFilter(ids)}&select=sku_id`),
      db(`foc_incentive_requests?sku_id=${inFilter(ids)}&select=sku_id`),
      db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>focSkuId=${inFilter(ids)}&select=focSkuId:data->>focSkuId`),
      db(`foc_ebay_stock?sku_id=${inFilter(ids)}&select=sku_id`),
    ]);
    (orders.data || []).forEach(r => mark(r.sku_id, 'has customer preorders'));
    (requests.data || []).forEach(r => mark(r.sku_id, 'has incentive requests'));
    (stock.data || []).forEach(r => mark(r.focSkuId, 'has stock or an eBay presale'));
    (ebay.data || []).forEach(r => mark(r.sku_id, 'has eBay presale tracking'));
  }
  const removable = missing.filter(row => !busy.has(row.id));
  for (let i = 0; i < removable.length; i += 40) {
    await db(`comic_skus?id=${inFilter(removable.slice(i, i + 40).map(row => row.id))}&store_id=eq.${encodeURIComponent(storeId)}`, { method:'DELETE', headers:{ Prefer:'return=minimal' } });
  }
  if (removable.length) {
    const { data:left } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&select=family_id`);
    const used = new Set((left || []).map(row => row.family_id));
    const emptied = [...new Set(removable.map(row => row.family_id))].filter(id => id && !used.has(id));
    for (let i = 0; i < emptied.length; i += 40) {
      await db(`comic_title_families?id=${inFilter(emptied.slice(i, i + 40))}&cycle_id=eq.${encodeURIComponent(cycleId)}`, { method:'DELETE', headers:{ Prefer:'return=minimal' } });
    }
  }
  const label = row => [row.title, row.variant_label].filter(Boolean).join(' -- ');
  return { removed:removable.length, removedTitles:removable.slice(0, 30).map(label), kept:missing.filter(row => busy.has(row.id)).map(row => ({ skuId:row.id, title:label(row), reason:busy.get(row.id) })) };
}

async function importPrh(request, env, deps, storeId) {
  const auth = await deps.requireStoreUser(request, env, storeId, ['owner','admin','manager','employee']);
  if (auth.error) return auth.error;
  const limited = await deps.readJsonWithLimit(request, 2 * 1024 * 1024);
  if (limited.error) return limited.error;
  const body = limited.data || {};
  const sourceRows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
  if (!sourceRows.length) return deps.json({ ok:false, error:'No PRH rows were supplied' }, 400);
  const normalized = sourceRows.map((row, index) => ({ row, index:index + 2, parsed:normalizePrhRow(row) }));
  const errors = normalized.filter(entry => !entry.parsed.distributorSku || !entry.parsed.upc || !entry.parsed.focDate || !entry.parsed.title);
  if (errors.length) return deps.json({ ok:false, error:`${errors.length} row(s) are missing an exact identifier, title, or FOC date`, rows:errors.slice(0,20).map(entry => entry.index) }, 400);
  const focDates = [...new Set(normalized.map(entry => entry.parsed.focDate))];
  if (focDates.length !== 1) return deps.json({ ok:false, error:'A single import must contain exactly one FOC date', focDates }, 400);
  const focDate = focDates[0];
  const sourceSha256 = /^[a-f0-9]{64}$/i.test(text(body.sourceSha256, 64)) ? text(body.sourceSha256, 64).toLowerCase() : await sha256Hex(sourceRows);
  const db = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const { data:existingCycles } = await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.PRH&foc_date=eq.${focDate}&select=*&limit=1`);
  const existingCycle = existingCycles?.[0];
  if (existingCycle?.source_sha256 === sourceSha256) {
    // Same file again: still clear out covers that aren't in it.
    const pruned = await pruneCoversMissingFromFile(db, storeId, existingCycle.id, normalized.map(entry => entry.parsed.distributorSku));
    const report = { ...(existingCycle.import_report || { processed:sourceRows.length, newSkus:0, updatedSkus:0, unchanged:sourceRows.length, errors:0 }), removedSkus:pruned.removed, removedTitles:pruned.removedTitles, keptMissing:pruned.kept };
    return deps.json({ ok:true, duplicate:true, cycleId:existingCycle.id, focDate, report });
  }
  const cutoff = text(body.customerCutoffAt, 80) || existingCycle?.customer_cutoff_at || null;
  const cycleRow = {
    store_id:storeId, distributor:PRH, foc_date:focDate, customer_cutoff_at:cutoff,
    status:existingCycle?.status || 'open', preorder_mode:existingCycle?.preorder_mode || 'pay_now',
    source_filename:text(body.sourceFilename, 300) || null, source_sha256:sourceSha256,
    source_row_count:sourceRows.length, imported_by:auth.user.id, imported_at:new Date().toISOString(),
  };
  const { data:cycleRows } = await db('foc_cycles?on_conflict=store_id,distributor,foc_date', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=representation' }, body:JSON.stringify(cycleRow) });
  const cycle = cycleRows?.[0] || existingCycle;
  if (!cycle?.id) return deps.json({ ok:false, error:'The FOC cycle could not be created' }, 502);

  const familyMap = new Map();
  for (const entry of normalized) {
    const p = entry.parsed;
    if (!familyMap.has(p.distributorFamilyId)) familyMap.set(p.distributorFamilyId, {
      store_id:storeId, cycle_id:cycle.id, distributor_family_id:p.distributorFamilyId,
      title:p.title, series_name:p.seriesName || null, issue_number:p.issueNumber || null,
      publisher:p.publisher || null, imprint:p.imprint || null, comic_type:p.comicType || null,
      description:p.description || null, writer:p.writer || null, interior_artist:p.interiorArtist || null,
      on_sale_date:p.onSaleDate, is_first_issue:p.issueNumber === '1', is_new_series:!!p.flags.newSeries,
    });
  }
  const { data:familyRows } = await db('comic_title_families?on_conflict=cycle_id,distributor_family_id', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=representation' }, body:JSON.stringify([...familyMap.values()]) });
  const familyIds = new Map((familyRows || []).map(row => [row.distributor_family_id, row.id]));
  if (familyIds.size !== familyMap.size) return deps.json({ ok:false, error:'Some title families could not be grouped during import' }, 502);

  const { data:existingSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&select=id,distributor_sku,row_sha256,msrp_cents,customer_price_cents,cover_image_url`);
  const existingBySku = new Map((existingSkus || []).map(row => [row.distributor_sku, row]));
  let newSkus = 0, updatedSkus = 0, unchanged = 0;
  const skuRows = [];
  for (const entry of normalized) {
    const p = entry.parsed;
    const rowHash = await sha256Hex(entry.row);
    const before = existingBySku.get(p.distributorSku);
    if (!before) newSkus++;
    else if (before.row_sha256 === rowHash) unchanged++;
    else updatedSkus++;
    // PRH MSRP is a distributor reference, not a safe selling price for a
    // ratio incentive. Incentives start unpriced and request-only. For every
    // SKU, a price the store has deliberately changed is preserved on later
    // PRH imports instead of being reset to MSRP.
    // Foils sell at cover price (store, 2026-12-13); one an older import left at 0 is not a store-set price.
    const unpricedFoil = before && p.flags.foil && !p.isIncentive && Number(before.customer_price_cents || 0) === 0;
    const hadCustomPrice = before && !unpricedFoil && Number(before.customer_price_cents || 0) !== Number(before.msrp_cents || 0);
    const customerPriceCents = hadCustomPrice ? Number(before.customer_price_cents || 0) : (p.isIncentive ? 0 : p.msrpCents);
    // Store report: a re-import (a corrected file, or PRH's own feed
    // temporarily missing CoverLink for a row) wiped out a cover image the
    // store had already confirmed was showing -- this always overwrote
    // cover_image_url with whatever the new row had, including blank, with
    // no preservation of a value that was already there. A later import
    // with a real image still wins; only a genuinely blank new value falls
    // back to whatever was already saved instead of clobbering it.
    const coverImageUrl = p.coverImageUrl || before?.cover_image_url || null;
    skuRows.push({
      store_id:storeId, cycle_id:cycle.id, family_id:familyIds.get(p.distributorFamilyId), distributor:PRH,
      distributor_sku:p.distributorSku, upc:p.upc, isbn:p.isbn || null, title:p.sourceTitle || p.title,
      subtitle:p.subtitle || null, variant_label:p.variantLabel || null, variant_type:p.variantType || null,
      order_requirement:p.orderRequirement || null, order_requirement_upc:p.orderRequirementUpc || null,
      ratio_threshold:p.ratioThreshold, is_incentive:p.isIncentive, cover_artist:p.coverArtist || null,
      cover_image_url:coverImageUrl, cover_available:p.coverAvailable, writer:p.writer || null,
      interior_artist:p.interiorArtist || null, publisher:p.publisher || null, imprint:p.imprint || null,
      description:p.description || null, foc_date:p.focDate, on_sale_date:p.onSaleDate,
      msrp_cents:p.msrpCents, customer_price_cents:customerPriceCents, raw_distributor_data:entry.row,
      row_sha256:rowHash, flags:p.flags,
    });
  }
  await db('comic_skus?on_conflict=cycle_id,distributor_sku', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=minimal' }, body:JSON.stringify(skuRows) });
  const pruned = await pruneCoversMissingFromFile(db, storeId, cycle.id, skuRows.map(row => row.distributor_sku));
  const report = { processed:sourceRows.length, families:familyMap.size, newSkus, updatedSkus, unchanged, errors:0, incentives:skuRows.filter(row => row.is_incentive).length, removedSkus:pruned.removed, removedTitles:pruned.removedTitles, keptMissing:pruned.kept };
  await db(`foc_cycles?id=eq.${cycle.id}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ import_report:report }) });
  return deps.json({ ok:true, duplicate:false, cycleId:cycle.id, focDate, customerCutoffAt:cycle.customer_cutoff_at || cutoff, report });
}

// Kept as its own function rather than a shared PRH/Lunar importer: the two
// distributors' rows carry different columns and no ratio-incentive concept
// exists here, and importPrh's price-preservation logic already carries a
// lot of store-report-driven history (see hadCustomPrice above) that a
// merged code path would put at risk for a distributor that doesn't need it.
async function importLunar(request, env, deps, storeId) {
  let origin = '';
  try { origin = new URL(request.url).origin; } catch (_) {}
  const auth = await deps.requireStoreUser(request, env, storeId, ['owner','admin','manager','employee']);
  if (auth.error) return auth.error;
  const limited = await deps.readJsonWithLimit(request, 2 * 1024 * 1024);
  if (limited.error) return limited.error;
  const body = limited.data || {};
  const sourceRows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
  if (!sourceRows.length) return deps.json({ ok:false, error:'No Lunar rows were supplied' }, 400);
  const normalized = sourceRows.map((row, index) => ({ row, index:index + 2, parsed:normalizeLunarRow(row) }));
  const errors = normalized.filter(entry => !entry.parsed.distributorSku || !entry.parsed.upc || !entry.parsed.focDate || !entry.parsed.title);
  if (errors.length) return deps.json({ ok:false, error:`${errors.length} row(s) are missing an exact identifier, title, or FOC date`, rows:errors.slice(0,20).map(entry => entry.index) }, 400);
  const focDates = [...new Set(normalized.map(entry => entry.parsed.focDate))];
  if (focDates.length !== 1) return deps.json({ ok:false, error:'A single import must contain exactly one FOC date', focDates }, 400);
  const focDate = focDates[0];
  const sourceSha256 = /^[a-f0-9]{64}$/i.test(text(body.sourceSha256, 64)) ? text(body.sourceSha256, 64).toLowerCase() : await sha256Hex(sourceRows);
  const db = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const { data:existingCycles } = await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&distributor=eq.${LUNAR}&foc_date=eq.${focDate}&select=*&limit=1`);
  const existingCycle = existingCycles?.[0];
  if (existingCycle?.source_sha256 === sourceSha256) {
    // Same file again: still clear out covers that aren't in it.
    const pruned = await pruneCoversMissingFromFile(db, storeId, existingCycle.id, normalized.map(entry => entry.parsed.distributorSku));
    const report = { ...(existingCycle.import_report || { processed:sourceRows.length, newSkus:0, updatedSkus:0, unchanged:sourceRows.length, errors:0 }), removedSkus:pruned.removed, removedTitles:pruned.removedTitles, keptMissing:pruned.kept };
    return deps.json({ ok:true, duplicate:true, cycleId:existingCycle.id, focDate, report });
  }
  const cutoff = text(body.customerCutoffAt, 80) || existingCycle?.customer_cutoff_at || null;
  const cycleRow = {
    store_id:storeId, distributor:LUNAR, foc_date:focDate, customer_cutoff_at:cutoff,
    status:existingCycle?.status || 'open', preorder_mode:existingCycle?.preorder_mode || 'pay_now',
    source_filename:text(body.sourceFilename, 300) || null, source_sha256:sourceSha256,
    source_row_count:sourceRows.length, imported_by:auth.user.id, imported_at:new Date().toISOString(),
  };
  const { data:cycleRows } = await db('foc_cycles?on_conflict=store_id,distributor,foc_date', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=representation' }, body:JSON.stringify(cycleRow) });
  const cycle = cycleRows?.[0] || existingCycle;
  if (!cycle?.id) return deps.json({ ok:false, error:'The FOC cycle could not be created' }, 502);

  const familyMap = new Map();
  for (const entry of normalized) {
    const p = entry.parsed;
    if (!familyMap.has(p.distributorFamilyId)) familyMap.set(p.distributorFamilyId, {
      store_id:storeId, cycle_id:cycle.id, distributor_family_id:p.distributorFamilyId,
      title:p.title, series_name:p.seriesName || null, issue_number:p.issueNumber || null,
      publisher:p.publisher || null, imprint:p.imprint || null, comic_type:p.comicType || null,
      description:p.description || null, writer:p.writer || null, interior_artist:p.interiorArtist || null,
      on_sale_date:p.onSaleDate, is_first_issue:p.issueNumber === '1', is_new_series:false,
    });
  }
  const { data:familyRows } = await db('comic_title_families?on_conflict=cycle_id,distributor_family_id', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=representation' }, body:JSON.stringify([...familyMap.values()]) });
  const familyIds = new Map((familyRows || []).map(row => [row.distributor_family_id, row.id]));
  if (familyIds.size !== familyMap.size) return deps.json({ ok:false, error:'Some title families could not be grouped during import' }, 502);

  const { data:existingSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&select=id,distributor_sku,row_sha256,msrp_cents,customer_price_cents,cover_image_url`);
  const existingBySku = new Map((existingSkus || []).map(row => [row.distributor_sku, row]));
  let newSkus = 0, updatedSkus = 0, unchanged = 0;
  const skuRows = [];
  for (const entry of normalized) {
    const p = entry.parsed;
    const rowHash = await sha256Hex(entry.row);
    const before = existingBySku.get(p.distributorSku);
    if (!before) newSkus++;
    else if (before.row_sha256 === rowHash) unchanged++;
    else updatedSkus++;
    // Ratio incentives start unpriced/request-only, same as PRH -- a new
    // incentive cover must never auto-sell at MSRP the moment it's
    // imported, before the store has actually secured/priced it.
    const hadCustomPrice = before && Number(before.customer_price_cents || 0) !== Number(before.msrp_cents || 0);
    const customerPriceCents = hadCustomPrice ? Number(before.customer_price_cents || 0) : (p.isIncentive ? 0 : p.msrpCents);
    // Store report: "I imported the Lunar FOC and it didn't show images" --
    // Lunar's own feed carries no cover-image column at all (normalizeLunarRow
    // always sets coverImageUrl:''), so a re-import (an updated file for the
    // same cycle, or the store re-running the same file) always overwrote
    // cover_image_url back to null, silently erasing a cover the store had
    // already pasted in by hand via the per-cover COVER IMAGE URL field.
    // Same preservation rule as importPrh above: a blank new value falls
    // back to whatever was already saved instead of clobbering it.
    const coverImageUrl = lunarCoverImageUrl(origin, p.distributorSku, p.coverImageUrl, before?.cover_image_url);
    skuRows.push({
      store_id:storeId, cycle_id:cycle.id, family_id:familyIds.get(p.distributorFamilyId), distributor:LUNAR,
      distributor_sku:p.distributorSku, upc:p.upc, isbn:p.isbn || null, title:p.sourceTitle || p.title,
      subtitle:p.subtitle || null, variant_label:p.variantLabel || null, variant_type:p.variantType || null,
      order_requirement:p.orderRequirement || null, order_requirement_upc:p.orderRequirementUpc || null,
      ratio_threshold:p.ratioThreshold, is_incentive:p.isIncentive, cover_artist:p.coverArtist || null,
      cover_image_url:coverImageUrl, cover_available:p.coverAvailable, writer:p.writer || null,
      interior_artist:p.interiorArtist || null, publisher:p.publisher || null, imprint:p.imprint || null,
      description:p.description || null, foc_date:p.focDate, on_sale_date:p.onSaleDate,
      msrp_cents:p.msrpCents, customer_price_cents:customerPriceCents, raw_distributor_data:entry.row,
      row_sha256:rowHash, flags:p.flags,
    });
  }
  await db('comic_skus?on_conflict=cycle_id,distributor_sku', { method:'POST', headers:{ Prefer:'resolution=merge-duplicates,return=minimal' }, body:JSON.stringify(skuRows) });
  const pruned = await pruneCoversMissingFromFile(db, storeId, cycle.id, skuRows.map(row => row.distributor_sku));
  const report = { processed:sourceRows.length, families:familyMap.size, newSkus, updatedSkus, unchanged, errors:0, incentives:skuRows.filter(row => row.is_incentive).length, removedSkus:pruned.removed, removedTitles:pruned.removedTitles, keptMissing:pruned.kept };
  await db(`foc_cycles?id=eq.${cycle.id}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ import_report:report }) });
  return deps.json({ ok:true, duplicate:false, cycleId:cycle.id, focDate, customerCutoffAt:cycle.customer_cutoff_at || cutoff, report });
}

export async function requireShippingRate(env, deps, storeId, address, rateId) {
  if (!rateId || !env.LBA_KV) throw new Error('Choose a live carrier shipping rate');
  const cached = await env.LBA_KV.get(`shipping-rate:${rateId}`, 'json');
  if (!cached || cached.storeId !== storeId) throw new Error('That shipping quote expired; request a fresh rate');
  const fingerprint = await sha256Hex({ zip:text(address?.zip,20), state:text(address?.state,20), city:text(address?.city,120), line1:text(address?.line1,200) });
  if (cached.addressFingerprint !== fingerprint) throw new Error('The shipping address changed; request a fresh rate');
  return cached;
}

export async function shippingSettings(db, env, storeId) {
  const { data:rows } = await db(`store_settings?store_id=eq.${encodeURIComponent(storeId)}&select=payment_settings,receipt_settings&limit=1`);
  const settings = rows?.[0] || {};
  const shipping = settings.payment_settings?.shipping || {};
  const from = shipping.shipFrom || {};
  return {
    enabled:shipping.enabled === true,
    provider:shipping.provider || 'shippo',
    from:{
      name:text(from.name || settings.receipt_settings?.storeName || 'The Mana Pocket',120),
      street1:text(from.line1 || from.street1,200), street2:text(from.line2 || from.street2,200),
      city:text(from.city,120), state:text(from.state,20), zip:text(from.zip,20), country:'US',
      phone:text(from.phone || settings.receipt_settings?.phone,40), email:text(from.email || settings.receipt_settings?.email,200),
    },
    parcel:shipping.defaultParcel || { length:'12', width:'9', height:'1', distance_unit:'in', weight:'1', mass_unit:'lb' },
    tokenConfigured:!!env.SHIPPO_API_TOKEN,
  };
}

async function quoteShipping(request, env, deps) {
  const limited = await deps.readJsonWithLimit(request, 32 * 1024);
  if (limited.error) return limited.error;
  const body = limited.data || {};
  const storeId = text(body.storeId,80);
  const clientKey=text(request.headers.get('CF-Connecting-IP')||'unknown',80);
  const rateError=await deps.enforceUsageLimit(env,`foc-shipping:${storeId}:${clientKey}`,10,300);
  if(rateError)return rateError;
  const db = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const cfg = await shippingSettings(db, env, storeId);
  if (!cfg.enabled || cfg.provider !== 'shippo' || !cfg.tokenConfigured || !cfg.from.street1 || !cfg.from.city || !cfg.from.state || !cfg.from.zip) {
    return deps.json({ ok:false, setupRequired:true, error:'Live shipping is not configured yet. Choose pickup or finish Shippo setup in the dashboard.' }, 503);
  }
  const to = body.address || {};
  const address = { name:text(to.name,120), street1:text(to.line1,200), street2:text(to.line2,200), city:text(to.city,120), state:text(to.state,20).toUpperCase(), zip:text(to.zip,20), country:'US', phone:text(to.phone,40), email:text(to.email,200) };
  if (!address.name || !address.street1 || !address.city || !address.state || !address.zip) return deps.json({ ok:false, error:'A complete U.S. shipping address is required' }, 400);
  const quantity = Math.max(1, Math.min(100, Number(body.quantity || 1)));
  const parcel = { ...cfg.parcel };
  // Never quote a one-pound parcel for a stack of comics. The configured
  // value is the package minimum; four ounces per book plus eight ounces of
  // rigid packing is the conservative checkout weight as quantity grows.
  parcel.weight=String(Math.max(Number(parcel.weight)||0, (8 + quantity * 4) / 16));
  parcel.mass_unit='lb';
  const response = await fetch('https://api.goshippo.com/shipments/', {
    method:'POST',
    headers:{ Authorization:`ShippoToken ${env.SHIPPO_API_TOKEN}`, 'Content-Type':'application/json', 'SHIPPO-API-VERSION':'2018-02-08' },
    body:JSON.stringify({ address_from:cfg.from, address_to:address, parcels:[parcel], async:false, metadata:`Mana Pocket checkout ${storeId}`.slice(0,100) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return deps.json({ ok:false, error:data.detail || data.message || `Shipping provider returned ${response.status}` }, 502);
  const rates = (Array.isArray(data.rates) ? data.rates : []).filter(rate => rate.object_id && Number(rate.amount) >= 0).sort((a,b) => Number(a.amount) - Number(b.amount)).slice(0,8);
  const addressFingerprint = await sha256Hex({ zip:address.zip, state:address.state, city:address.city, line1:address.street1 });
  const shaped = [];
  for (const rate of rates) {
    const record = { storeId, addressFingerprint, provider:'shippo', rateId:rate.object_id, shipmentId:data.object_id, amountCents:Math.round(Number(rate.amount) * 100), carrier:text(rate.provider,80), service:text(rate.servicelevel?.name || rate.servicelevel?.token,120), estimatedDays:Number(rate.estimated_days || 0) || null, expiresAt:new Date(Date.now()+55*60*1000).toISOString() };
    if (env.LBA_KV) await env.LBA_KV.put(`shipping-rate:${record.rateId}`, JSON.stringify(record), { expirationTtl:3600 });
    shaped.push(record);
  }
  if (!shaped.length) return deps.json({ ok:false, error:'No carrier rates were returned for that address' }, 422);
  return deps.json({ ok:true, rates:shaped });
}

async function preorderCheckout(request, env, deps) {
  const auth = await deps.requireAuthenticatedUser(request, env);
  if (auth.error) return auth.error;
  const limited = await deps.readJsonWithLimit(request, 64 * 1024);
  if (limited.error) return limited.error;
  const body = limited.data || {};
  const storeId = text(body.storeId,80);
  const cycleId = text(body.cycleId,80);
  const requested = Array.isArray(body.items) ? body.items.slice(0,50) : [];
  if (!storeId || !cycleId || !requested.length) return deps.json({ ok:false, error:'Cycle and exact cover selections are required' }, 400);
  const db = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const { data:cycles } = await db(`foc_cycles?id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
  const cycle = cycles?.[0];
  const open = !!cycle && cycleOpen(cycle);
  if (!cycle || (!open && !afterFocCycle(cycle))) return deps.json({ ok:false, error:'FOC is closed for this cycle' }, 409);
  const ids = [...new Set(requested.map(item => text(item.skuId,80)).filter(id => /^[0-9a-f-]{36}$/i.test(id)))];
  if (ids.length !== requested.length) return deps.json({ ok:false, error:'An exact cover selection is invalid' }, 400);
  const { data:skuRows } = await db(`comic_skus?id=${inFilter(ids)}&cycle_id=eq.${encodeURIComponent(cycleId)}&customer_enabled=eq.true&select=*`);
  if ((skuRows || []).length !== ids.length) return deps.json({ ok:false, error:'One of those covers is no longer available' }, 409);
  const existingQty = await orderedQtyBySku(db, cycleId);
  // Past the cutoff only the copies the store ordered and hasn't sold yet
  // can be bought -- counting checkouts still on the card form.
  let afterFocCopies = null;
  if (!open) {
    const { data:cycleSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&select=id,is_incentive,secured_quantity,on_sale_date,customer_enabled`);
    afterFocCopies = await afterFocAvailability(db, storeId, cycle, cycleSkus || [], { websiteQty:existingQty, includePending:true });
    if (!afterFocCopies.size) return deps.json({ ok:false, error:'FOC is closed for this cycle' }, 409);
  }
  const lines = [];
  let subtotalCents = 0, totalQuantity = 0;
  for (const requestedItem of requested) {
    const sku = skuRows.find(row => row.id === requestedItem.skuId);
    const quantity = Math.max(1, Math.min(50, Number(requestedItem.quantity || 1)));
    const unitPriceCents = preorderPriceCents(sku);
    if (unitPriceCents <= 0) return deps.json({ ok:false, error:`${sku.title} ${sku.variant_label || ''} needs a confirmed selling price before checkout` }, 409);
    if (unitPriceCents < 50) return deps.json({ ok:false, error:`${sku.title} does not have a valid customer price yet` }, 409);
    if (afterFocCopies) {
      const left = afterFocCopies.get(sku.id) || 0;
      const name = `${sku.title} ${sku.variant_label || ''}`.trim();
      if (quantity > left) return deps.json({ ok:false, error:left > 0 ? `Only ${left} ${left === 1 ? 'copy' : 'copies'} of ${name} left -- lower the quantity and try again` : `${name} is sold out -- every copy we ordered is spoken for`, skuId:sku.id, left }, 409);
    } else if (sku.is_incentive && Number(sku.secured_quantity || 0) > 0 && Number(sku.secured_quantity || 0) < (existingQty.get(sku.id) || 0) + quantity) return deps.json({ ok:false, error:`${sku.title} ${sku.variant_label || ''} is waitlist-only until the store secures more copies` }, 409);
    subtotalCents += unitPriceCents * quantity;
    totalQuantity += quantity;
    lines.push({ sku, quantity, unitPriceCents });
  }
  const fulfillment = body.fulfillment || {};
  const method = fulfillment.method === 'shipping' ? 'shipping' : 'pickup';
  const customerName = text(fulfillment.name || auth.user.user_metadata?.full_name || auth.user.email?.split('@')[0],160);
  const customerEmail = text(auth.user.email,200);
  const customerPhone = text(fulfillment.phone,40);
  const shippingAddress = method === 'shipping' ? fulfillment.shippingAddress || null : null;
  let shipping = null;
  try { if (method === 'shipping') shipping = await requireShippingRate(env, deps, storeId, shippingAddress, text(fulfillment.shippingRateId,100)); }
  catch (error) { return deps.json({ ok:false, error:error.message }, 409); }
  const shippingCents = Number(shipping?.amountCents || 0);
  const orderCents = subtotalCents + shippingCents;
  const plan = await planWebRedemption(env, deps.supabaseAdminFetch, { storeId, userId:auth.user.id, requested:body.redeemPoints, merchandiseCents:subtotalCents, totalCents:orderCents });
  if (plan.error) return deps.json({ ok:false, error:plan.error }, 409);
  const pointsRedeemed = plan.points;
  // total_cents is what goes on the card; the points cover the rest.
  const totalCents = orderCents - pointsRedeemed;
  const orderId = crypto.randomUUID();
  const orderNumber = `FOC-${cycle.foc_date.replaceAll('-','')}-${orderId.slice(0,8).toUpperCase()}`;
  const mode = deps.stripeMode(env);
  const cfg = deps.stripeConfig(env, mode);
  if (!cfg.secretKey || !cfg.publishableKey) return deps.json({ ok:false, error:'Online preorder payments are not configured' }, 503);
  const orderRow = {
    id:orderId, order_number:orderNumber, store_id:storeId, cycle_id:cycleId, user_id:auth.user.id,
    status:'payment_pending', customer_name:customerName, customer_email:customerEmail, customer_phone:customerPhone || null,
    fulfillment_method:method, shipping_address:shippingAddress, shipping_provider:shipping?.provider || null,
    shipping_rate_id:shipping?.rateId || null, shipping_service:shipping ? [shipping.carrier,shipping.service].filter(Boolean).join(' ') : null,
    subtotal_cents:subtotalCents, shipping_cents:shippingCents, total_cents:totalCents, points_redeemed:pointsRedeemed, stripe_mode:mode,
  };
  await db('foc_preorder_orders', { method:'POST', headers:{ Prefer:'return=minimal' }, body:JSON.stringify(orderRow) });
  await db('foc_preorder_items', { method:'POST', headers:{ Prefer:'return=minimal' }, body:JSON.stringify(lines.map(line => ({
    order_id:orderId, store_id:storeId, cycle_id:cycleId, sku_id:line.sku.id, quantity:line.quantity,
    unit_price_cents:line.unitPriceCents, sku_snapshot:{ title:line.sku.title, variantLabel:line.sku.variant_label, coverArtist:line.sku.cover_artist, coverImageUrl:line.sku.cover_image_url, upc:line.sku.upc, onSaleDate:line.sku.on_sale_date, msrpCents:Number(line.sku.msrp_cents||0) },
  }))) });
  const orderRef = `foc:${orderId}`;
  if (pointsRedeemed) {
    try { await holdWebOrderPoints(env, deps.supabaseAdminFetch, { storeId, customerId:plan.customer.id, points:pointsRedeemed, orderRef }); }
    catch (error) {
      await db(`foc_preorder_orders?id=eq.${orderId}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ status:'cancelled', cancelled_at:new Date().toISOString(), admin_note:text(`Points hold failed: ${error.message}`,500) }) }).catch(() => {});
      return deps.json({ ok:false, error:/insufficient/i.test(error.message) ? 'Your points balance changed -- refresh and try again' : 'Could not apply your points' }, 409);
    }
  }
  try {
    const params = new URLSearchParams({ amount:String(totalCents), currency:'usd', 'automatic_payment_methods[enabled]':'true', 'receipt_email':customerEmail,
      'metadata[source]':'foc_preorder', 'metadata[foc_order_id]':orderId, 'metadata[foc_cycle_id]':cycleId, 'metadata[arsca_store_id]':storeId, 'metadata[order_number]':orderNumber, 'metadata[points_redeemed]':String(pointsRedeemed) });
    const intent = await deps.stripeApi(env, mode, 'payment_intents', { method:'POST', params, idempotencyKey:`arsca-foc-${mode}-${orderId}` });
    await db(`foc_preorder_orders?id=eq.${orderId}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ stripe_payment_intent_id:intent.id }) });
    return deps.json({ ok:true, orderId, orderNumber, clientSecret:intent.client_secret, paymentIntentId:intent.id, publishableKey:cfg.publishableKey, amountCents:totalCents, shippingCents, pointsRedeemed, mode, totalQuantity });
  } catch (error) {
    // No payment exists to finish this order; an order holding points is
    // over, so the points go back rather than sitting on a dead order.
    await db(`foc_preorder_orders?id=eq.${orderId}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ status:pointsRedeemed ? 'cancelled' : 'payment_failed', admin_note:text(error.message,500) }) }).catch(() => {});
    if (pointsRedeemed) await releaseWebOrderPoints(env, deps.supabaseAdminFetch, storeId, orderRef);
    return deps.json({ ok:false, error:`Payment setup failed: ${error.message}` }, 502);
  }
}

async function waitlist(request, env, deps) {
  const auth = await deps.requireAuthenticatedUser(request, env);
  if (auth.error) return auth.error;
  const limited = await deps.readJsonWithLimit(request, 16 * 1024);
  if (limited.error) return limited.error;
  const body = limited.data || {};
  const storeId=text(body.storeId,80), skuId=text(body.skuId,80);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const { data:skus } = await db(`comic_skus?id=eq.${encodeURIComponent(skuId)}&store_id=eq.${encodeURIComponent(storeId)}&is_incentive=eq.true&select=id,cycle_id,title,variant_label,cycle:foc_cycles(status,customer_cutoff_at,cart_uploaded_at)&limit=1`);
  const sku=skus?.[0]; if(!sku)return deps.json({ok:false,error:'That incentive cover was not found'},404);
  if(!cycleOpen(sku.cycle))return deps.json({ok:false,error:'Requests are closed for this FOC cycle'},409);
  const row={store_id:storeId,cycle_id:sku.cycle_id,sku_id:sku.id,user_id:auth.user.id,requested_quantity:Math.max(1,Math.min(10,Number(body.quantity||1))),status:'waitlisted',customer_note:text(body.note,500)||null};
  const { data:requests }=await db('foc_incentive_requests?on_conflict=user_id,sku_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(row)});
  return deps.json({ok:true,request:requests?.[0]||row,message:'Request saved. Incentive availability is not guaranteed and you have not been charged.'});
}

async function loadSavedPicks(db, storeId, userId) {
  const { data:lists } = await db(`foc_pick_lists?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(userId)}&select=*,cycle:foc_cycles(id,foc_date,customer_cutoff_at,cart_uploaded_at,status)&order=created_at.asc`);
  const listIds=(lists||[]).map(list=>list.id);let items=[];
  if(listIds.length){({data:items}=await db(`foc_pick_list_items?pick_list_id=${inFilter(listIds)}&select=id,pick_list_id,sku_id,quantity,sku:comic_skus(id,cycle_id,title,variant_label,cover_artist,cover_image_url,on_sale_date,upc,customer_price_cents,customer_enabled)`));}
  return (lists||[]).map(list=>({
    id:list.id,cycle:list.cycle,name:list.name,
    isOpen:cycleOpen(list.cycle),
    items:(items||[]).filter(item=>item.pick_list_id===list.id),
  })).sort((a,b)=>Number(b.isOpen)-Number(a.isOpen)||new Date(b.cycle?.foc_date||0)-new Date(a.cycle?.foc_date||0));
}

async function savedPicks(request, env, deps, url) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const storeId=text(url.searchParams.get('store_id'),80);if(!storeId)return deps.json({ok:false,error:'store_id is required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  return deps.json({ok:true,picks:await loadSavedPicks(db,storeId,auth.user.id)});
}

async function savePicks(request, env, deps) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,64*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),requested=Array.isArray(body.items)?body.items.slice(0,200):[];
  if(!storeId)return deps.json({ok:false,error:'storeId is required'},400);
  const normalized=[];
  for(const item of requested){
    const skuId=text(item?.skuId,80),quantity=Math.max(1,Math.min(50,Number(item?.quantity||1)));
    if(!/^[0-9a-f-]{36}$/i.test(skuId)||normalized.some(line=>line.skuId===skuId))return deps.json({ok:false,error:'Every saved pick must be one unique exact-cover SKU'},400);
    normalized.push({skuId,quantity});
  }
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:existing}=await db(`foc_pick_lists?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&select=id,cycle_id`);
  let skuRows=[];
  if(normalized.length){
    const ids=normalized.map(item=>item.skuId);
    ({data:skuRows}=await db(`comic_skus?id=${inFilter(ids)}&store_id=eq.${encodeURIComponent(storeId)}&customer_enabled=eq.true&select=id,cycle_id,cycle:foc_cycles(id,status,customer_cutoff_at,cart_uploaded_at)`));
    if((skuRows||[]).length!==ids.length)return deps.json({ok:false,error:'One of those covers is no longer available'},409);
    const closed=skuRows.find(sku=>!cycleOpen(sku.cycle));if(closed)return deps.json({ok:false,error:'One of those FOC weeks has already closed'},409);
  }
  const byCycle=new Map();
  for(const item of normalized){const sku=skuRows.find(row=>row.id===item.skuId);if(!byCycle.has(sku.cycle_id))byCycle.set(sku.cycle_id,[]);byCycle.get(sku.cycle_id).push(item);}
  for(const list of existing||[]){
    await db(`foc_pick_list_items?pick_list_id=eq.${encodeURIComponent(list.id)}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
  }
  for(const [cycleId,items] of byCycle){
    let list=(existing||[]).find(row=>row.cycle_id===cycleId);
    if(!list){const {data:created}=await db('foc_pick_lists',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({store_id:storeId,cycle_id:cycleId,user_id:auth.user.id,name:'My Comic Pulls'})});list=created?.[0];}
    if(!list?.id)return deps.json({ok:false,error:'Your comic pulls could not be saved'},502);
    await db('foc_pick_list_items',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(items.map(item=>({pick_list_id:list.id,sku_id:item.skuId,quantity:item.quantity})))});
  }
  return deps.json({ok:true,picks:await loadSavedPicks(db,storeId,auth.user.id),message:'Your comic pulls are saved. Add more anytime, then pay before each FOC deadline.'});
}

async function mutateSavedPicks(request, env, deps) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80);
  const requestedIds=Array.isArray(body.skuIds)?body.skuIds:[body.skuId];
  const skuIds=[...new Set(requestedIds.map(id=>text(id,80)).filter(Boolean))].slice(0,200);
  if(!storeId)return deps.json({ok:false,error:'storeId is required'},400);
  if(!skuIds.length||skuIds.some(id=>!/^[0-9a-f-]{36}$/i.test(id)))return deps.json({ok:false,error:'At least one valid exact-cover SKU is required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method==='DELETE'){
    const {data:lists}=await db(`foc_pick_lists?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&select=id`);
    const listIds=(lists||[]).map(list=>list.id);
    if(listIds.length)await db(`foc_pick_list_items?pick_list_id=${inFilter(listIds)}&sku_id=${inFilter(skuIds)}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
    return deps.json({ok:true,picks:await loadSavedPicks(db,storeId,auth.user.id),message:skuIds.length===1?'Comic removed from your saved pulls.':'Paid comics removed from your saved pulls.'});
  }
  if(skuIds.length!==1)return deps.json({ok:false,error:'Save one exact cover at a time'},400);
  const quantity=Math.max(1,Math.min(50,Number(body.quantity||1))),skuId=skuIds[0];
  const {data:skus}=await db(`comic_skus?id=eq.${encodeURIComponent(skuId)}&store_id=eq.${encodeURIComponent(storeId)}&customer_enabled=eq.true&select=id,cycle_id,cycle:foc_cycles(id,status,customer_cutoff_at,cart_uploaded_at)&limit=1`);
  const sku=skus?.[0];if(!sku)return deps.json({ok:false,error:'That exact cover is no longer available'},404);
  if(!cycleOpen(sku.cycle))return deps.json({ok:false,error:'That FOC week is already closed'},409);
  const {data:lists}=await db(`foc_pick_lists?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&cycle_id=eq.${encodeURIComponent(sku.cycle_id)}&select=id&limit=1`);
  let list=lists?.[0];
  if(!list){const {data:created}=await db('foc_pick_lists',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({store_id:storeId,cycle_id:sku.cycle_id,user_id:auth.user.id,name:'My Comic Pulls'})});list=created?.[0];}
  if(!list?.id)return deps.json({ok:false,error:'Your comic pull could not be saved'},502);
  await db('foc_pick_list_items?on_conflict=pick_list_id,sku_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({pick_list_id:list.id,sku_id:skuId,quantity})});
  return deps.json({ok:true,picks:await loadSavedPicks(db,storeId,auth.user.id),message:'Comic saved to My Pocket. Cart changes will not remove it.'});
}

export async function reconcileFocOrderPayment(env, order, deps) {
  if(!order?.stripe_payment_intent_id||!['payment_pending','payment_failed'].includes(order.status)||typeof deps.stripeApi!=='function')return {checked:false,status:order?.status};
  const mode=order.stripe_mode||deps.stripeMode(env);
  const intent=await deps.stripeApi(env,mode,`payment_intents/${encodeURIComponent(order.stripe_payment_intent_id)}`,{method:'GET'});
  const metadata=intent.metadata||{};
  if(metadata.source!=='foc_preorder'||metadata.foc_order_id!==order.id||metadata.arsca_store_id!==order.store_id)throw new Error('Stripe payment metadata does not match this comic preorder');
  if(String(intent.currency||'').toLowerCase()!==String(order.currency||'usd').toLowerCase()||Number(intent.amount)!==Number(order.total_cents))throw new Error('Stripe payment amount does not match this comic preorder');
  if(intent.status==='succeeded')await syncFocStripeEvent(env,{type:'payment_intent.succeeded',data:{object:intent}},deps);
  else if(intent.status==='canceled')await syncFocStripeEvent(env,{type:'payment_intent.canceled',data:{object:intent}},deps);
  else if(intent.status==='payment_failed')await syncFocStripeEvent(env,{type:'payment_intent.payment_failed',data:{object:intent}},deps);
  return {checked:true,status:intent.status};
}

async function reconcilePendingFocOrders(env,deps,orders,limit=20){
  for(const order of (orders||[]).filter(row=>['payment_pending','payment_failed'].includes(row.status)&&row.stripe_payment_intent_id).slice(0,limit)){
    try{await reconcileFocOrderPayment(env,order,deps);}
    catch(error){console.error(JSON.stringify({message:'FOC Stripe reconciliation failed',orderId:order.id,intentId:order.stripe_payment_intent_id,error:error.message}));}
  }
}

async function myPreorders(request, env, deps, url) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const storeId=text(url.searchParams.get('store_id'),80);const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let {data:orders}=await db(`foc_preorder_orders?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&status=${inFilter([...CUSTOMER_STATUSES,'payment_pending','payment_failed'])}&select=*,cycle:foc_cycles(foc_date,customer_cutoff_at,cart_uploaded_at)&order=created_at.desc&limit=200`);
  await reconcilePendingFocOrders(env,deps,orders,10);
  ({data:orders}=await db(`foc_preorder_orders?store_id=eq.${encodeURIComponent(storeId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&status=${inFilter([...CUSTOMER_STATUSES,'payment_pending','payment_failed'])}&select=*,cycle:foc_cycles(foc_date,customer_cutoff_at,cart_uploaded_at)&order=created_at.desc&limit=200`));
  const ids=(orders||[]).map(order=>order.id);let items=[];
  if(ids.length){({data:items}=await db(`foc_preorder_items?order_id=${inFilter(ids)}&select=*,sku:comic_skus(id,title,variant_label,cover_artist,cover_image_url,on_sale_date,upc)`));}
  const grouped=(orders||[]).map(order=>{
    // Unpaid preorders can still be paid while the week takes preorders -- past the deadline too, until the cart is uploaded (2026-11-30).
    const deadlineOpen=!!order.cycle&&cycleOpen({...order.cycle,status:'open'});
    const unpaid=['payment_pending','payment_failed'].includes(order.status);
    return {...order,items:(items||[]).filter(item=>item.order_id===order.id),canPay:deadlineOpen&&unpaid,canCancel:unpaid};
  });
  return deps.json({ok:true,orders:grouped,picks:await loadSavedPicks(db,storeId,auth.user.id)});
}

// ── Pull lists on the website ──
// Store ask: customers pick their pull-list series on the website
// themselves. Signed in with the same account as the preorders page; the
// subscription goes on their in-store customer record (the one linked to
// their login, else a new one with their name and email), so the FOC
// review, receiving and the ON HOLD list all see it like one staff added.
const PULL_REQUEST_LIMIT=5;
async function pullListCustomer(db,storeId,user){
  const {data}=await db(`customers?store_id=eq.${encodeURIComponent(storeId)}&linked_user_id=eq.${encodeURIComponent(user.id)}&select=id,name&order=created_at.asc&limit=1`);
  return data?.[0]||null;
}
async function pullListMine(db,storeId,customer,includeStopped=false){
  if(!customer)return [];
  const {data}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&customer_id=eq.${encodeURIComponent(customer.id)}${includeStopped?'':'&active=eq.true'}&select=id,series_id,active,created_at,series:pull_list_series(title,publisher,active)&order=created_at.asc`);
  return (data||[]).map(r=>({id:r.id,seriesId:r.series_id,title:text(r.series?.title,160),publisher:text(r.series?.publisher,80),requested:r.series?.active===false,active:r.active!==false}));
}
function pullPhoto(value){try{const u=new URL(String(value||''));return u.protocol==='https:'?u.href:'';}catch{return '';}}
// Observed catalog vocabularies for the same publisher; never bridge a prose-book imprint.
function pullPublisherKey(value){const key=String(value||'').trim().toLowerCase();return ({'marvel universe':'marvel','boom! studios':'boom entertainment'})[key]||key;}
// Read existing public FOC records; never create issues or infer a different cover.
async function pullCatalogUpcoming(db,storeId,series){
  if(!series.length)return [];
  const today=new Date().toISOString().slice(0,10),store=encodeURIComponent(storeId);
  const {data:skus,response}=await db(`comic_skus?store_id=eq.${store}&customer_enabled=eq.true&on_sale_date=gte.${today}&is_incentive=eq.false&or=(variant_label.ilike.*cover%20a*,variant_label.ilike.*cvr%20a*,variant_label.is.null,variant_label.eq.,variant_label.in.(Cover,Regular,Main,Standard))&select=id,family_id,title,variant_label,is_incentive,cover_image_url,on_sale_date,customer_enabled&order=on_sale_date.asc,id.asc&limit=600`);
  if(response&&!response.ok)throw Error('unavailable');
  const covers=(skus||[]).filter(s=>s.customer_enabled===true&&String(s.on_sale_date||'').slice(0,10)>=today&&isPullListCover(s));
  const ids=[...new Set(covers.map(s=>s.family_id).filter(Boolean))],families=[];
  for(let start=0;start<ids.length;start+=100){
    const {data,response}=await db(`comic_title_families?store_id=eq.${store}&id=${inFilter(ids.slice(start,start+100))}&select=id,series_name,title,issue_number,publisher`);
    if(response&&!response.ok)throw Error('unavailable');families.push(...data||[]);
  }
  const result=[],seen=new Set();
  for(const cover of covers){const family=families.find(f=>f.id===cover.family_id);if(!family||seen.has(family.id))continue;
    const matches=series.filter(s=>comicSeriesKey({series:s.title})===pullListSeriesKey(family)&&(!s.publisher||!family.publisher||pullPublisherKey(s.publisher)===pullPublisherKey(family.publisher)));
    if(matches.length!==1)continue;const sub=matches[0];seen.add(family.id);
    result.push({id:cover.id,seriesId:sub.seriesId||sub.id,title:text(sub.title,160),issue:text(family.issue_number,40),variant:text(cover.variant_label,120)||'Cover A',image:pullPhoto(cover.cover_image_url),releaseDate:cover.on_sale_date,cutoff:null});
  }
  return result;
}
async function pullListActivity(db,storeId,customer,subscriptions){
  const ids=subscriptions.filter(s=>s.active&&!s.requested).map(s=>s.seriesId),store=encodeURIComponent(storeId);
  const result={upcoming:[],holds:[],activityAvailable:true};
  if(!customer)return result;
  try{
    if(ids.length){
      const {data,response}=await db(`pull_list_items?store_id=eq.${store}&series_id=${inFilter(ids)}&status=eq.upcoming&select=id,series_id,issue_number,variant_label,cover_image_url,foc_date,street_date,status&order=street_date.asc.nullslast&limit=60`);
      if(response&&!response.ok)throw Error('unavailable');
      result.upcoming=(data||[]).filter(row=>ids.includes(row.series_id)&&row.status==='upcoming').map(row=>({id:row.id,seriesId:row.series_id,title:subscriptions.find(s=>s.seriesId===row.series_id)?.title||'Comic',issue:text(row.issue_number,40),variant:text(row.variant_label,120),image:pullPhoto(row.cover_image_url),cutoff:row.foc_date||null,releaseDate:row.street_date||null}));
    }
    const missing=subscriptions.filter(s=>s.active&&!s.requested&&!result.upcoming.some(p=>p.seriesId===s.seriesId));
    result.upcoming.push(...await pullCatalogUpcoming(db,storeId,missing));
    result.upcoming=result.upcoming.sort((a,b)=>String(a.releaseDate||'9999').localeCompare(String(b.releaseDate||'9999'))).slice(0,60);
    const {data,response}=await db(`inventory_items?store_id=eq.${store}&data->pullHold->>customerId=eq.${encodeURIComponent(customer.id)}&data->>lifecycle=eq.hold&select=id,status,data&order=created_at.desc&limit=100`);
    if(response&&!response.ok)throw Error('unavailable');
    result.holds=(data||[]).filter(row=>row.data?.pullHold?.customerId===customer.id&&row.data?.lifecycle==='hold'&&!row.data.monthlyBoxId&&Number(row.data?.quantity??row.data?.qty??1)>0&&row.status==='in_stock').map(row=>({id:row.id,title:text(row.data.name,240),image:pullPhoto(row.data.thumbnail?.url||row.data.thumbnail||row.data.image),quantity:Number(row.data.quantity??row.data.qty??1),heldAt:row.data.pullHold.heldAt||null}));
  }catch{result.activityAvailable=false;}
  return result;
}
async function publicPullListSeries(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  if(!UUID_RE.test(storeId))return deps.json({ok:false,error:'store_id required'},400);
  const {data}=await deps.supabaseAdminFetch(env,`pull_list_series?store_id=eq.${encodeURIComponent(storeId)}&active=eq.true&select=id,title,publisher&order=title.asc&limit=1000`);
  let previews=[];try{const rows=await deps.supabaseAdminFetch(env,`pull_list_items?store_id=eq.${encodeURIComponent(storeId)}&status=eq.upcoming&select=series_id,cover_image_url,issue_number,street_date,foc_date&order=street_date.asc.nullslast&limit=300`);previews=rows.data||[];}catch{}
  let catalog=[];try{catalog=await pullCatalogUpcoming((path)=>deps.supabaseAdminFetch(env,path),storeId,(data||[]).filter(r=>!previews.some(p=>p.series_id===r.id)));}catch{}
  const res=deps.json({ok:true,series:(data||[]).map(r=>{const saved=previews.find(p=>p.series_id===r.id),p=catalog.find(p=>p.seriesId===r.id);const next=saved||(p?{cover_image_url:p.image,issue_number:p.issue,street_date:p.releaseDate,foc_date:p.cutoff}:null);return{id:r.id,title:text(r.title,160),publisher:text(r.publisher,80),image:pullPhoto(next?.cover_image_url),nextIssue:text(next?.issue_number,40),releaseDate:next?.street_date||null,cutoff:next?.foc_date||null};})});
  try{res.headers?.set?.('Cache-Control','public, max-age=300');}catch(_){}
  return res;
}
async function myPullList(request,env,deps,url){
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const storeId=text(url.searchParams.get('store_id'),80);
  if(!UUID_RE.test(storeId))return deps.json({ok:false,error:'store_id required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const customer=await pullListCustomer(db,storeId,auth.user);
  const subscriptions=await pullListMine(db,storeId,customer,url.searchParams.get('include_stopped')==='1');
  return deps.json({ok:true,name:customer?.name||'',hasCustomer:!!customer,email:auth.user.email||'',subscriptions,...await pullListActivity(db,storeId,customer,subscriptions)});
}
async function savePullList(request,env,deps){
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80);
  if(!UUID_RE.test(storeId))return deps.json({ok:false,error:'storeId required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options),s=encodeURIComponent(storeId);
  let customer=await pullListCustomer(db,storeId,auth.user);
  const subscribe=body.subscribe!==false;
  if(!subscribe){
    const id=text(body.subscriptionId,80);
    if(!customer||!UUID_RE.test(id))return deps.json({ok:false,error:'Pull-list series not found'},404);
    await db(`pull_list_subscriptions?id=eq.${encodeURIComponent(id)}&store_id=eq.${s}&customer_id=eq.${encodeURIComponent(customer.id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({active:false})});
    return deps.json({ok:true,subscriptions:await pullListMine(db,storeId,customer)});
  }
  let seriesId=text(body.seriesId,80);
  const requestTitle=text(body.request,80).replace(/\s+/g,' ');
  if(!UUID_RE.test(seriesId)&&requestTitle.length<2)return deps.json({ok:false,error:'Pick a series, or type the name of one to ask for'},400);
  if(!customer){
    const name=text(body.name,80).replace(/\s+/g,' ');
    if(name.length<2)return deps.json({ok:false,error:'Enter your name so the shop knows whose books these are',needsName:true},400);
    const {data:made}=await db('customers',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([{store_id:storeId,name,email:auth.user.email||null,linked_user_id:auth.user.id,notes:'Signed up for a pull list on the website'}])});
    customer=made?.[0];if(!customer)return deps.json({ok:false,error:'Could not save your pull list -- try again'},502);
  }
  if(UUID_RE.test(seriesId)){
    const {data:found}=await db(`pull_list_series?id=eq.${encodeURIComponent(seriesId)}&store_id=eq.${s}&active=eq.true&select=id&limit=1`);
    if(!found?.[0])return deps.json({ok:false,error:'That series is no longer on the pull list'},404);
  } else {
    // A series the shop doesn't carry on pull lists yet: added for staff
    // to see (hidden from everyone else until they switch it on).
    const {data:same}=await db(`pull_list_series?store_id=eq.${s}&title=ilike.${encodeURIComponent(requestTitle.replace(/[%_*]/g,''))}&select=id,active&limit=1`);
    if(same?.[0])seriesId=same[0].id;
    else{
      const mine=await pullListMine(db,storeId,customer);
      if(mine.filter(m=>m.requested).length>=PULL_REQUEST_LIMIT)return deps.json({ok:false,error:'You have '+PULL_REQUEST_LIMIT+' series waiting for the shop to look at -- ask in store for more'},429);
      const {data:made}=await db('pull_list_series',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([{store_id:storeId,title:requestTitle,active:false,notes:'Asked for on the website by '+text(customer.name,80)}])});
      seriesId=made?.[0]?.id;if(!seriesId)return deps.json({ok:false,error:'Could not save that series -- try again'},502);
    }
  }
  const {data:existing}=await db(`pull_list_subscriptions?series_id=eq.${encodeURIComponent(seriesId)}&customer_id=eq.${encodeURIComponent(customer.id)}&select=id,active&limit=1`);
  if(existing?.[0])await db(`pull_list_subscriptions?id=eq.${existing[0].id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({active:true})});
  else await db('pull_list_subscriptions',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify([{store_id:storeId,series_id:seriesId,customer_id:customer.id,customer_name:text(customer.name,120)||'Customer',notes:'Signed up on the website',active:true}])});
  return deps.json({ok:true,name:customer.name||'',subscriptions:await pullListMine(db,storeId,customer)});
}

async function cancelPreorder(request, env, deps) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const orderId=text(limited.data?.orderId,80);const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&select=*,cycle:foc_cycles(customer_cutoff_at,cart_uploaded_at)&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Preorder not found'},404);
  if(['cancelled','refunded'].includes(order.status))return deps.json({ok:true,status:order.status});
  if(order.status==='payment_pending'||order.status==='payment_failed'){
    let intentDead=!order.stripe_payment_intent_id;
    if(order.stripe_payment_intent_id)intentDead=await deps.stripeApi(env,order.stripe_mode||deps.stripeMode(env),`payment_intents/${encodeURIComponent(order.stripe_payment_intent_id)}/cancel`,{method:'POST',params:new URLSearchParams()}).then(()=>true,()=>false);
    await db(`foc_preorder_orders?id=eq.${order.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'cancelled',cancelled_at:new Date().toISOString()})});
    // Points go back only once the payment provably can't complete; if the
    // cancel call failed, the payment_intent.canceled webhook (or the
    // abandoned-hold sweep) releases them instead.
    if(intentDead&&order.points_redeemed)await releaseWebOrderPoints(env,deps.supabaseAdminFetch,order.store_id,`foc:${order.id}`);
    return deps.json({ok:true,status:'cancelled'});
  }
  return deps.json({ok:false,error:'Paid comic preorders are final and cannot be cancelled online. Contact the store only if an exceptional correction is needed.'},409);
}

// preorderCheckout() only ever creates a brand-new order + PaymentIntent --
// there was never a way to pick payment back up on an order already sitting
// in payment_pending (customer closed the tab mid-checkout, network dropped,
// walked away). My Preorders could show that order forever with no action
// that could ever resolve it: checkout requires cart items it doesn't have,
// and cancel is the only other route touching payment_pending. This is the
// missing third option -- reuse the existing PaymentIntent if Stripe still
// considers it payable, or mint a fresh one for the same order otherwise,
// and hand back a client_secret the page can mount Stripe Elements with
// again, exactly like the original checkout did.
const RESUMABLE_INTENT_STATUSES = new Set(['requires_payment_method','requires_confirmation','requires_action']);
async function resumePreorderPayment(request, env, deps) {
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;
  const orderId=text(limited.data?.orderId,80);if(!orderId)return deps.json({ok:false,error:'orderId is required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${encodeURIComponent(auth.user.id)}&select=*,cycle:foc_cycles(status,customer_cutoff_at,cart_uploaded_at)&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Preorder not found'},404);
  if(!['payment_pending','payment_failed'].includes(order.status))return deps.json({ok:false,error:`This order is already ${order.status}; there is nothing to pay.`},409);
  if(!cycleOpen(order.cycle))return deps.json({ok:false,error:'This FOC is closed. Contact the store about payment options.'},409);
  const mode=order.stripe_mode||deps.stripeMode(env);
  const cfg=deps.stripeConfig(env,mode);
  if(!cfg.secretKey||!cfg.publishableKey)return deps.json({ok:false,error:'Online preorder payments are not configured'},503);
  let intent=null;
  // If this order's points were already given back, it's paid in full by card.
  if(order.points_redeemed&&!(await pointsHoldActive(env,deps.supabaseAdminFetch,order.store_id,`foc:${order.id}`))){
    const fullCents=Number(order.total_cents||0)+Number(order.points_redeemed||0);
    await db(`foc_preorder_orders?id=eq.${order.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({total_cents:fullCents,points_redeemed:0})});
    Object.assign(order,{total_cents:fullCents,points_redeemed:0});
  }
  if(order.stripe_payment_intent_id){
    try{
      let existing=await deps.stripeApi(env,mode,`payment_intents/${encodeURIComponent(order.stripe_payment_intent_id)}`,{method:'GET'});
      // Never leave a still-payable intent at an amount the order no longer owes.
      if(RESUMABLE_INTENT_STATUSES.has(existing.status)&&existing.amount!=null&&Number(existing.amount)!==Number(order.total_cents))existing=await deps.stripeApi(env,mode,`payment_intents/${encodeURIComponent(existing.id)}`,{method:'POST',params:new URLSearchParams({amount:String(order.total_cents)})});
      if(RESUMABLE_INTENT_STATUSES.has(existing.status))intent=existing;
    }catch(_){/* fall through to minting a fresh intent below */}
  }
  if(!intent){
    const params=new URLSearchParams({amount:String(order.total_cents),currency:'usd','automatic_payment_methods[enabled]':'true','receipt_email':order.customer_email||'',
      'metadata[source]':'foc_preorder','metadata[foc_order_id]':order.id,'metadata[foc_cycle_id]':order.cycle_id,'metadata[arsca_store_id]':order.store_id,'metadata[order_number]':order.order_number});
    intent=await deps.stripeApi(env,mode,'payment_intents',{method:'POST',params,idempotencyKey:`arsca-foc-resume-${mode}-${order.id}-${Date.now()}`});
    await db(`foc_preorder_orders?id=eq.${order.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({stripe_payment_intent_id:intent.id,status:'payment_pending'})});
  }
  return deps.json({ok:true,orderId:order.id,orderNumber:order.order_number,clientSecret:intent.client_secret,paymentIntentId:intent.id,publishableKey:cfg.publishableKey,amountCents:order.total_cents,mode});
}

function csvField(value){const s=String(value==null?'':value);return /[",\r\n]/.test(s)?`"${s.replaceAll('"','""')}"`:s;}

async function exportPrh(env,deps,url,request){
  const storeId=text(url.searchParams.get('store_id'),80);const cycleId=text(url.searchParams.get('cycle_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);const qty=await orderedQtyBySku(db,cycleId);
  const ebayPresold=await ebayPresoldBySku(db,storeId);
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&select=id,upc,title,variant_label,cover_artist,store_quantity&order=title.asc`);
  const lines=[['UPC','Quantity','Title','Variant','Cover Artist'].map(csvField).join(',')];
  // Paid Penguin backlist books not yet ordered ride this same order (scripts/supplier-orders.mjs); they're marked
  // ordered when this cycle's PRH order is submitted.
  const backlist=await unorderedBacklistLines(db,storeId).catch(()=>[]);
  for(const line of backlist)if(line.code)lines.push([line.code,line.quantity,'BACKLIST '+line.order+': '+line.title,'',''].map(csvField).join(','));
  for(const sku of skus||[]){const total=(qty.get(sku.id)||0)+Number(sku.store_quantity||0)+(ebayPresold.get(sku.id)||0);if(total<=0)continue;lines.push([sku.upc,total,sku.title,sku.variant_label||'',sku.cover_artist||''].map(csvField).join(','));}
  return new Response(lines.join('\r\n'),{status:200,headers:{...deps.CORS,'Content-Type':'text/csv;charset=utf-8','Content-Disposition':`attachment; filename="prh-foc-${cycleId}.csv"`,'Cache-Control':'no-store'}});
}

// FOC Intelligence 2.0 -- store idea: when a new PRH FOC file comes in,
// compare it against prior submitted orders, current presales, and recent
// comic sales to suggest ORDER / REDUCE / SKIP / SPEC per title instead of
// the store re-deriving all of that from memory every week. Also flags a
// book that was solicited (with real secured customer interest already
// attached) in an earlier PRH import but silently vanished from a more
// recently imported one before its own on-sale date ever passed -- the
// "He-Man situation": a wanted book quietly disappearing from FOC with
// nobody noticing until a customer asks where it went.
//
// Deliberately does NOT attempt "upcoming movies/events/signings" as a
// signal -- there's no real data source for that in this app, and
// fabricating one would be worse than not claiming it. Every signal below
// is real, queryable data this store already has: prior submitted PRH
// orders (foc_prh_submissions), current website/eBay/Whatnot/secured
// presales (the same helpers exportPrh/adminPrhSubmission already use),
// and actual POS comic sales history -- matched by a simple shared-
// significant-word title comparison (same explainable, non-fuzzy-AI
// approach as Inventory Opportunity Matching / Card Themes in
// dashboard.html, reimplemented here since this file doesn't share code
// with the client).
const FOC_INTEL_STOPWORDS=new Set(['the','and','of','vol','volume','tpb','hc','presents','annual','special','one','shot','issue','cover']);
function focIntelSignificantWords(text){
  return String(text||'').toLowerCase().replace(/#\d+.*/,'').replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>=4&&!FOC_INTEL_STOPWORDS.has(w));
}
function focIntelTitlesRelated(a,b){
  const wa=new Set(focIntelSignificantWords(a));
  return focIntelSignificantWords(b).some(w=>wa.has(w));
}
const FOC_INTEL_ACTION_ORDER={ORDER:0,SPEC:1,REDUCE:2,SKIP:3};
const CONNECTING_SKU_SELECT='id,cycle_id,family_id,distributor,title,subtitle,variant_label,cover_artist,cover_image_url,publisher,description,foc_date,on_sale_date,store_quantity,secured_quantity,is_incentive,ratio_threshold,upc,customer_price_cents';
// FIND A BOOK IN ANY FOC WEEK (store, 2026-11-25: "search for books across each FOC ... so I can find them and add
// them easier than looking through FOC weeks"): title, cover, artist or writer across every week from the last month
// on, soonest FOC first, with what's ordered -- the dashboard sets the quantity right there.
export async function adminFindBooks(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const q=text(url.searchParams.get('q'),80).replace(/[(),*]/g,' ').replace(/\s+/g,' ').trim();
  if(q.length<2)return deps.json({ok:true,books:[]});
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options),since=new Date(Date.now()-31*86400000).toISOString().slice(0,10);
  // Every word has to match somewhere (title, cover, artist, writer): "robin hood 1:10" finds the 1:10s of Robin Hood.
  const words=q.split(' ').filter(Boolean).slice(0,5),field=w=>`or(title.ilike.${encodeURIComponent('*'+w+'*')},variant_label.ilike.${encodeURIComponent('*'+w+'*')},cover_artist.ilike.${encodeURIComponent('*'+w+'*')},writer.ilike.${encodeURIComponent('*'+w+'*')})`;
  const {data}=await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&foc_date=gte.${since}&and=(${words.map(field).join(',')})&select=id,cycle_id,distributor,title,variant_label,cover_artist,cover_image_url,publisher,foc_date,on_sale_date,store_quantity,secured_quantity,is_incentive,ratio_threshold,customer_price_cents,msrp_cents&order=foc_date.asc,title.asc,variant_label.asc&limit=80`);
  return deps.json({ok:true,books:(data||[]).map(s=>({id:s.id,cycleId:s.cycle_id,distributor:s.distributor||'PRH',title:s.title||'',variant:s.variant_label||'',artist:s.cover_artist||'',image:s.cover_image_url||'',publisher:s.publisher||'',focDate:s.foc_date,onSale:s.on_sale_date,ordered:Number(s.store_quantity)||0,secured:Number(s.secured_quantity)||0,ratio:s.ratio_threshold||null,price:(Number(s.customer_price_cents)||Number(s.msrp_cents)||0)/100}))});
}
async function adminConnectingCovers(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const store=`store_id=eq.${encodeURIComponent(storeId)}`;
  // q: search any FOC cover by title/variant to add to a set by hand.
  const q=text(url.searchParams.get('q'),80).replace(/[(),*]/g,' ').trim();
  if(q){
    const like=encodeURIComponent(`*${q}*`);
    const {data}=await db(`comic_skus?${store}&or=(title.ilike.${like},variant_label.ilike.${like},cover_artist.ilike.${like})&select=${CONNECTING_SKU_SELECT}&order=foc_date.desc&limit=40`);
    return deps.json({ok:true,covers:await withOrderedQty(db,data||[])});
  }
  const ids=text(url.searchParams.get('ids'),4000).split(',').map(id=>id.trim()).filter(id=>/^[0-9a-f-]{36}$/i.test(id)).slice(0,200);
  const words=['connect','interlock'];
  const ors=words.flatMap(w=>['title','variant_label','description'].map(f=>`${f}.ilike.${encodeURIComponent('*'+w+'*')}`));
  const [{data:found},{data:pinned}]=await Promise.all([
    db(`comic_skus?${store}&or=(${ors.join(',')})&select=${CONNECTING_SKU_SELECT}&order=foc_date.desc&limit=1000`),
    ids.length?db(`comic_skus?${store}&id=${inFilter(ids)}&select=${CONNECTING_SKU_SELECT}`):Promise.resolve({data:[]}),
  ]);
  const byId=new Map();
  for(const sku of [...(found||[]).filter(s=>connectingCoverInfo(s).isConnecting),...(pinned||[])])byId.set(sku.id,sku);
  const {covers,aliases}=dedupeConnectingCovers(await withOrderedQty(db,[...byId.values()]));
  await addConnectingCoverStock(db,storeId,covers);
  return deps.json({ok:true,covers,aliases,suggestedSets:groupConnectingCovers(covers.filter(c=>connectingCoverInfo(c).isConnecting))});
}
// ── Comic sell-through ──
// How each series actually sells once it's on the shelf: copies received
// from the FOC (received, presold on eBay), copies sold (register sales
// linked to the item, eBay presales), and copies still on hand. Feeds the
// FOC order helper (how many to order of the next issue) and the slow-seller
// report (what's sitting, what always sells out).
export function comicSeriesKey(item={}){
  const d=item.data||item;
  const raw=String(d.series||d.seriesName||'').trim()||String(d.name||d.title||'').replace(/\s+-\s+PRESALE\s*$/i,'').replace(/#.*$/,'').replace(/\bVol\.?\s*\d.*$/i,'');
  return raw.toUpperCase().replace(/\(.*?\)/g,' ').replace(/[^A-Z0-9]+/g,' ').trim();
}
export function computeComicSellThrough(items=[],soldByItem=new Map(),now=Date.now()){
  const series=new Map(),slow=[];
  for(const row of items){
    const d=row.data||{},key=comicSeriesKey(row);if(!key)continue;
    const qty=Math.max(0,Number(d.qty??d.quantity??0));
    const isPresale=d.source==='foc_presale';
    const posSold=Number(soldByItem.get(row.id)||0);
    const presaleSold=isPresale?Math.max(0,Number(d.focPresaleOriginalQty||0)-(row.status==='sold'?0:qty)):0;
    const sold=posSold+presaleSold;
    const onHand=row.status==='in_stock'?qty:0;
    const received=isPresale?Math.max(Number(d.focPresaleOriginalQty||0),sold):onHand+sold;
    if(!received)continue;
    const at=Date.parse(row.created_at||'')||now;
    const s=series.get(key)||{series:key,issues:new Set(),received:0,sold:0,onHand:0,firstAt:at,lastAt:at};
    const issue=d.issue||(String(d.name||'').match(/#\s*(\d+)/)||[])[1];
    if(issue)s.issues.add(String(issue));
    s.received+=received;s.sold+=sold;s.onHand+=onHand;s.firstAt=Math.min(s.firstAt,at);s.lastAt=Math.max(s.lastAt,at);
    series.set(key,s);
    const days=Math.floor((now-at)/864e5);
    if(onHand>0&&!sold&&days>=21)slow.push({id:row.id,name:text(d.name,200),series:key,issue:d.issue||'',onHand,days,receivedAt:row.created_at,price:Number(d.salePrice||d.market||d.price||0)});
  }
  const list=[...series.values()].map(s=>{
    const issues=Math.max(1,s.issues.size);
    const sellThrough=s.received?Math.round(s.sold/s.received*100):0;
    return {series:s.series,issues:s.issues.size,received:s.received,sold:s.sold,onHand:s.onHand,sellThrough,perIssueSold:Math.round(s.sold/issues*10)/10,
      daysOnShelf:Math.floor((now-s.firstAt)/864e5),lastReceivedAt:new Date(s.lastAt).toISOString(),
      flag:s.received>=2&&sellThrough>=90?'sells-out':(sellThrough<35&&Math.floor((now-s.firstAt)/864e5)>=21?'slow':'')};
  }).sort((a,b)=>b.sold-a.sold||a.series.localeCompare(b.series));
  return {series:list,slowItems:slow.sort((a,b)=>b.days-a.days).slice(0,200)};
}
async function adminComicSellThrough(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const since=new Date(Date.now()-240*864e5).toISOString();
  const {data:items}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=in.(foc_receive,foc_presale)&status=in.(in_stock,sold,presale)&created_at=gte.${since}&select=id,status,created_at,data&order=created_at.desc&limit=5000`);
  const ids=(items||[]).map(i=>i.id),soldByItem=new Map();
  for(let i=0;i<ids.length;i+=150){
    const {data:lines}=await db(`pos_sale_lines?store_id=eq.${encodeURIComponent(storeId)}&item_id=${inFilter(ids.slice(i,i+150))}&select=item_id,quantity`);
    for(const l of lines||[])soldByItem.set(l.item_id,(soldByItem.get(l.item_id)||0)+Math.max(1,Number(l.quantity||1)));
  }
  // Active pull-list subscribers per series, keyed the same way as series.
  const pullLists={};
  try{
    const {data:subs}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&active=eq.true&select=series:pull_list_series(title)`);
    for(const sub of subs||[]){const k=comicSeriesKey({series:sub.series?.title});if(k)pullLists[k]=(pullLists[k]||0)+1;}
  }catch(e){}
  return deps.json({ok:true,...computeComicSellThrough(items||[],soldByItem),pullLists});
}

// COMIC DEMAND -- the facts behind the FOC wall's ordering pills (see
// scripts/comic-demand.js, which groups them): every comic sold in the last
// 180 days (register + eBay) and every comic on the shelf, each with its
// series, issue, cover and cover artist, plus the cover artists on recent
// FOC files so sale titles can be read for them.
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function comicArtistList(...values){
  for(const v of values){
    const list=(Array.isArray(v)?v:String(v||'').split(/\s*(?:,|;)\s*/)).map(a=>text(a,80)).filter(Boolean);
    if(list.length)return list.join(', ');
  }
  return '';
}
export function comicDemandFacts({lines=[],items=[],stock=[],skus=[],artistRows=[],today=new Date().toISOString().slice(0,10)}={}){
  const itemById=new Map(items.map(i=>[String(i.id),i])),skuById=new Map(skus.map(s=>[String(s.id),s]));
  const facts=it=>{
    const sku=it?skuById.get(String(it.focSkuId||'')):null;
    const fromFoc=/^foc_/.test(String(it?.source||''));
    return {series:text(it?.series,200),issue:text(it?.issue,20),cover:text(sku?.variant_label||(fromFoc?it?.variant:''),200),artist:comicArtistList(sku?.cover_artist,it?.detailArtists,it?.coverArtists),skuId:text(it?.focSkuId,80)};
  };
  const sold=lines.map(l=>{
    const it=itemById.get(String(l.item_id||''));
    return {title:text(l.title,240),...(it?facts(it):{}),qty:Math.max(1,Number(l.quantity||1)),price:Number(l.unit_price||0),saleId:l.sale_id||'',at:l.created_at,ebay:/^ebay:/.test(String(l.source_id||''))};
  });
  // An eBay presale for a book that isn't out yet is not on the shelf, even
  // if it was switched to in stock (the Cyberpunk 2077 #1 "40 in stock").
  const notOutYet=it=>/^foc_presale/.test(String(it.source||''))&&String(it.onSaleDate||'').slice(0,10)>today;
  const shelf=stock.filter(it=>!notOutYet(it)).map(it=>({name:text(it.name,240),...facts(it),qty:Math.max(0,Number(it.qty??it.quantity??0)||0),at:it.created_at}));
  const artists=[...new Set(artistRows.flatMap(r=>String(r.cover_artist||'').split(/\s*(?:,|;|&|\/)\s*/)).map(a=>text(a,80)).filter(a=>a&&a.split(/\s+/).length>=2))];
  return {sold,stock:shelf,artists};
}
async function adminComicDemand(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const s=encodeURIComponent(storeId),since=new Date(Date.now()-180*864e5).toISOString();
  const itemFields='id,created_at,source:data->>source,name:data->>name,series:data->>series,issue:data->>issue,variant:data->>variant,qty:data->>qty,quantity:data->>quantity,focSkuId:data->>focSkuId,onSaleDate:data->>onSaleDate,coverArtists:data->coverArtists,detailArtists:data->focComicDetail->coverArtists';
  const [{data:lines},{data:stock},{data:artistRows}]=await Promise.all([
    db(`pos_sale_lines?store_id=eq.${s}&category=ilike.*comic*&created_at=gte.${since}&select=sale_id,item_id,title,quantity,unit_price,source_id,created_at&order=created_at.desc&limit=5000`),
    db(`inventory_items?store_id=eq.${s}&status=eq.in_stock&data->>category=ilike.*comic*&select=${itemFields}&limit=5000`),
    db(`comic_skus?store_id=eq.${s}&foc_date=gte.${since.slice(0,10)}&cover_artist=not.is.null&select=cover_artist&limit=5000`),
  ]);
  const soldIds=[...new Set((lines||[]).map(l=>String(l.item_id||'')).filter(id=>UUID_RE.test(id)))];
  const items=[];
  for(let i=0;i<soldIds.length;i+=100){const {data}=await db(`inventory_items?id=${inFilter(soldIds.slice(i,i+100))}&select=${itemFields}`);items.push(...(data||[]));}
  const skuIds=[...new Set([...items,...(stock||[])].map(i=>String(i.focSkuId||'')).filter(id=>UUID_RE.test(id)))];
  const skus=[];
  for(let i=0;i<skuIds.length;i+=100){const {data}=await db(`comic_skus?id=${inFilter(skuIds.slice(i,i+100))}&select=id,cover_artist,variant_label`);skus.push(...(data||[]));}
  return deps.json({ok:true,...comicDemandFacts({lines:lines||[],items,stock:stock||[],skus,artistRows:artistRows||[]})});
}

// COVER MARKET -- what other eBay sellers ask for a cover right now (presale
// hype: how many are listed and the asking price vs cover price) and what
// it has sold for, for the FOC wall and pricing ratio books. eBay doesn't
// show other sellers' sold counts, so "listed" is the hype signal. Our own
// presale listings are left out. Cached 12 hours per search.
const MARKET_STOP=new Set(['THE','AND','OF','A','AN','VS','COVER','CVR','VARIANT','VAR']);
export function coverMarketQuery(cover={}){
  const series=text(cover.series,140).replace(/\(.*?\)|\[.*?\]/g,' ').replace(/\s+/g,' ').trim();
  const issue=text(cover.issue,12).replace(/^#/,'');
  const artistLast=text(cover.artist,80).split(/\s*(?:,|&|\/)\s*/)[0].split(/\s+/).filter(Boolean).pop()||'';
  const ratio=Number(cover.ratio||0)>0?'1:'+Number(cover.ratio):'';
  // Store, 2026-12-25 ("is it comparing the correct cover?"): the kind of
  // cover -- blind bag, blank sketch, virgin, foil -- has to match too, or a
  // $22 blind bag was compared with $5 Cover A copies.
  const label=text(cover.label,240);
  const kinds=coverKinds(label+(cover.virgin?' virgin':'')+(cover.foil?' foil':''));
  const letter=(label.match(/\b(?:cvr|cover|var|variant)\s*([A-Z])\b/i)||[])[1]?.toUpperCase()||'';
  const extra=[artistLast,ratio,...kinds.map(k=>COVER_KINDS[k].word)].filter(Boolean);
  // A lettered variant (Cover B, C...) only matches listings naming its
  // artist -- otherwise every Cover A listing counted as the variant. With
  // no artist on file, the cover letter has to be in the listing instead.
  return {q:[series,issue?'#'+issue:'',...extra].filter((x,i,a)=>x&&a.indexOf(x)===i).join(' ').slice(0,160),series,issue,artistLast,ratio:Number(cover.ratio||0)||0,
    variant:!!cover.variant&&!!artistLast,kinds:label||cover.virgin||cover.foil?kinds:undefined,letter:!!cover.variant&&!artistLast&&letter!=='A'?letter:''};
}
// Cover kinds a listing title must agree on: ours has it -> theirs must say
// so; ours doesn't -> theirs mustn't.
export const COVER_KINDS={
  blindbag:{word:'blind bag',re:/\bBLIND\s*BAG|\bMYSTERY\b|\bBLIND\s*BOX/},
  sketch:{word:'sketch',re:/\bBLANK\b|\bSKETCH\b/},
  virgin:{word:'virgin',re:/\bVIRGIN\b/},
  foil:{word:'foil',re:/\bFOIL\b/},
};
export function coverKinds(label){const t=' '+String(label||'').toUpperCase()+' ';return Object.keys(COVER_KINDS).filter(k=>COVER_KINDS[k].re.test(t));}
// Never the same thing as a new presale copy: graded or signed copies,
// remarks and sketched covers, lots and sets.
const NOT_A_COPY=/\b(?:CGC|CBCS|PGX|GRADED|SLAB(?:BED)?|SIGNED|SIGNATURE SERIES|AUTOGRAPH(?:ED)?|REMARK(?:ED|QUE)?|SKETCHED|ORIGINAL ART|COMMISSION|LOT|SET OF|COMPLETE SET|VARIANT SET|BUNDLE)\b/;
export function coverTitleMatches(title,query){
  {const up=' '+String(title||'').toUpperCase()+' ';
   if(NOT_A_COPY.test(up))return false;
   if(query.kinds){for(const k of Object.keys(COVER_KINDS))if(query.kinds.includes(k)!==COVER_KINDS[k].re.test(up))return false;}
   if(query.letter&&!new RegExp('\\b(?:CVR|COVER|VAR|VARIANT)\\.?\\s*'+query.letter+'\\b|\\('+query.letter+'\\)').test(up))return false;}
  const t=' '+String(title||'').toUpperCase().replace(/[^A-Z0-9:]+/g,' ')+' ';
  // Words without the colon kept for ratios ("TURTLES: HOLIDAY" is TURTLES).
  const w=' '+String(title||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ')+' ';
  const words=String(query.series||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').split(' ').filter(x=>x.length>=3&&!MARKET_STOP.has(x)).slice(0,4);
  if(!words.every(x=>w.includes(' '+x+' ')||w.includes(' '+x.replace(/S$/,'')+' ')))return false;
  if(query.issue&&!new RegExp('\\s0*'+query.issue.split('.')[0].replace(/[^0-9]/g,'')+'\\s').test(w))return false;
  // Sellers write a ratio as 1:25, 1 25, "1 in 25", RI (25) or "25 copy".
  if(query.ratio&&!new RegExp('1\\s?:\\s?'+query.ratio+'\\b|\\s1\\s(?:IN\\s)?'+query.ratio+'\\s|\\sRI\\s'+query.ratio+'\\s|\\s'+query.ratio+'\\s?(?:COPY|RATIO|INCENTIVE)').test(t))return false;
  if((query.ratio||query.variant)&&query.artistLast&&!t.includes(' '+query.artistLast.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()+' '))return false;
  return true;
}
// Other sellers' multi-cover listings name the issue but not the cover --
// the cover is a choice inside the listing. For a ratio or lettered
// variant: also search by series + issue, open each multi-cover listing
// that's this issue (up to 4), and add its variations with their cover
// choice in the title, so they match like any other listing. One search
// and one group read per issue/listing per request (caches).
export async function coverMarketListings(query,listings,deps,env,caches={broad:new Map(),groups:new Map()}){
  if(!(query.ratio||query.variant)||!deps?.ebayItemGroup)return listings;
  const base={...query,ratio:0,variant:false};
  const broadQ=[query.series,query.issue?'#'+query.issue:''].filter(Boolean).join(' ');
  if(!caches.broad.has(broadQ))caches.broad.set(broadQ,deps.ebayActiveListings(env,broadQ,{limit:50}).then(r=>r.listings||[]).catch(()=>[]));
  const broad=await caches.broad.get(broadQ);
  const groupIds=[...new Set([...listings,...broad].filter(l=>l.itemGroupId&&coverTitleMatches(l.title,base)).map(l=>l.itemGroupId))].slice(0,4);
  const out=listings.filter(l=>!l.itemGroupId||coverTitleMatches(l.title+' '+(l.variantText||''),query));
  const seen=new Set(out.map(l=>l.itemId));
  for(const id of groupIds){
    if(!caches.groups.has(id))caches.groups.set(id,deps.ebayItemGroup(env,id).then(r=>r.listings||[]).catch(()=>[]));
    for(const v of await caches.groups.get(id)){
      if(seen.has(v.itemId))continue;seen.add(v.itemId);
      out.push({...v,title:text(v.title,100)+(v.variantText?' -- '+text(v.variantText,60):'')});
    }
  }
  return out;
}
const median=values=>{const v=values.filter(n=>n>0).sort((a,b)=>a-b);if(!v.length)return null;const m=Math.floor(v.length/2);return Math.round((v.length%2?v[m]:(v[m-1]+v[m])/2)*100)/100;};
// What the cover card shows for each listing: picture, price + shipping,
// auction or Buy It Now, and the link.
const listingSample=l=>({title:text(l.title,120),price:Number(l.price||0),shipping:Number(l.shipping||0),url:l.url||'',imageUrl:l.imageUrl||'',auction:l.listingType==='Auction'});
export function summarizeCoverMarket(query,listings=[],comps=[],ownIds=new Set()){
  const own=id=>{const s=String(id||'');return ownIds.has(s)||ownIds.has(s.split('|')[1]||'');};
  const matching=listings.filter(l=>coverTitleMatches(l.title,query));
  const active=matching.filter(l=>!own(l.itemId));
  const sold=comps.filter(c=>Number(c.total||c.price||0)>0&&coverTitleMatches(c.title,query)).sort((a,b)=>(Date.parse(b.soldAt||'')||0)-(Date.parse(a.soldAt||'')||0));
  const ask=active.map(l=>Number(l.price||0)),paid=sold.map(c=>Number(c.total||c.price||0));
  return {query:query.q,
    ownListed:matching.length-active.length,
    active:{count:active.length,low:ask.length?Math.min(...ask):null,median:median(ask),high:ask.length?Math.max(...ask):null,presales:active.filter(l=>/pre-?sale|pre-?order/i.test(l.title||'')).length,sample:active.slice().sort((a,b)=>Number(a.price||0)-Number(b.price||0)).slice(0,8).map(listingSample),
      // Ours too, marked, so "only your listing is up" can show which.
      own:matching.filter(l=>own(l.itemId)).slice(0,2).map(listingSample)},
    sold:{count:sold.length,median:median(paid),low:paid.length?Math.min(...paid):null,high:paid.length?Math.max(...paid):null,last:sold[0]?{price:Number(sold[0].total||sold[0].price||0),soldAt:sold[0].soldAt||null,title:text(sold[0].title,120)}:null,
      sample:sold.slice(0,8).map(c=>({title:text(c.title,120),price:Number(c.total||c.price||0),soldAt:c.soldAt||null}))}};
}
async function adminCoverMarket(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,64*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(!deps.ebayActiveListings)return deps.json({ok:false,error:'eBay search is not set up on this Worker'},501);
  const covers=(Array.isArray(body.covers)?body.covers:[]).slice(0,12).filter(c=>c&&text(c.key,80)&&text(c.series,140));
  if(!covers.length)return deps.json({ok:false,error:'covers required (key, series, issue)'},400);
  const limitError=deps.enforceUsageLimit?await deps.enforceUsageLimit(env,`foc-market:${storeId}`,40,600):null;if(limitError)return limitError;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:ownRows}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=in.(foc_presale,foc_presale_bundle)&data->>ebayListingId=not.is.null&select=listingId:data->>ebayListingId&limit=3000`);
  const ownIds=new Set((ownRows||[]).map(r=>String(r.listingId||'')).filter(Boolean));
  const results={},groupCaches={broad:new Map(),groups:new Map()};
  for(const cover of covers){
    const query=coverMarketQuery(cover);
    const cacheKey='foc-cover-market:v4:'+query.q.toLowerCase()+(query.variant?':v':'');
    let hit=null;
    if(env.LBA_KV&&!body.refresh)try{hit=await env.LBA_KV.get(cacheKey,'json');}catch(_){}
    if(hit){results[cover.key]={...hit,cached:true};continue;}
    const warnings=[];
    const active=await deps.ebayActiveListings(env,query.q,{limit:50}).catch(e=>({listings:[],warning:e.message}));
    if(active.warning)warnings.push(active.warning);
    active.listings=await coverMarketListings(query,active.listings||[],deps,env,groupCaches);
    const sold=deps.ebaySoldComps?await deps.ebaySoldComps(env,query.q,40).catch(e=>({comps:[],warning:e.message})):{comps:[]};
    if(sold.warning&&!(sold.comps||[]).length)warnings.push(sold.warning);
    const result={...summarizeCoverMarket(query,active.listings||[],sold.comps||[],ownIds),at:new Date().toISOString(),warnings:warnings.slice(0,2)};
    if(env.LBA_KV&&!active.warning)try{await env.LBA_KV.put(cacheKey,JSON.stringify(result),{expirationTtl:43200});}catch(_){}
    results[cover.key]=result;
  }
  return deps.json({ok:true,results});
}

// ═══════════════════════════════════════════════════════
// RECEIVING DAY -- who each arriving book is for (pick list), "your books
// are in" texts, and presales whose on-sale date passed without the book.
// ═══════════════════════════════════════════════════════
function firstName(name){return text(name,60).split(/\s+/)[0]||'there';}
export function arrivalTitleList(titles=[]){
  const list=[...new Set(titles.filter(Boolean))];
  return list.length>3?list.slice(0,3).join(', ')+' and '+(list.length-3)+' more':list.join(', ');
}
export function arrivalMessage(kind,{name,orderNumber,titles,fulfillment}={}){
  const books=arrivalTitleList(titles);
  if(kind==='pull')return `Hi ${firstName(name)}, new books for your pull list are in at The Mana Pocket: ${books}. Come by and grab them! Reply STOP to opt out.`;
  const where=fulfillment==='pickup'?'It\'s ready for pickup at the shop.':'It will ship out soon.';
  return `Hi ${firstName(name)}, your Mana Pocket preorder${orderNumber?' #'+orderNumber:''} is in: ${books}. ${where} Reply STOP to opt out.`;
}
// Text if there's a phone that hasn't opted out, email if there's an email.
async function sendArrivalNotice(env,deps,storeId,{phone,email,message,staffUserId}){
  const sent={sms:false,email:false,errors:[]};
  if(phone&&deps.sendSms){
    try{
      const consent=deps.smsConsentStatus?await deps.smsConsentStatus(env,storeId,phone):{optedOut:false};
      if(consent.optedOut)sent.errors.push('opted out of texts');
      else{
        const result=await deps.sendSms(env,phone,message);sent.sms=true;
        if(deps.persistMessageRecord)await deps.persistMessageRecord(env,{store_id:storeId,message_sid:result?.sid||null,direction:'outbound',from_number:env.TWILIO_FROM_NUMBER||null,to_number:phone,body:message,customer_id:consent.customerId||null,staff_user_id:staffUserId||null,status:'sent'});
      }
    }catch(e){sent.errors.push('text: '+e.message);}
  }
  if(email&&deps.sendEmail){
    try{await deps.sendEmail(env,email,'Your books are in -- The Mana Pocket',message.replace(/ Reply STOP to opt out\.$/,''));sent.email=true;}
    catch(e){sent.errors.push('email: '+e.message);}
  }
  return sent;
}
async function notifyOrdersReady(env,deps,db,storeId,orderIds,staffUserId){
  if(!orderIds.length)return [];
  const {data:orders}=await db(`foc_preorder_orders?id=${inFilter(orderIds)}&select=id,order_number,customer_name,customer_phone,customer_email,fulfillment_method`);
  const {data:items}=await db(`foc_preorder_items?order_id=${inFilter(orderIds)}&select=order_id,sku:comic_skus(title,variant_label)`);
  const results=[];
  for(const o of orders||[]){
    const titles=(items||[]).filter(i=>i.order_id===o.id).map(i=>[i.sku?.title,i.sku?.variant_label&&!/^cover a$/i.test(i.sku.variant_label)?i.sku.variant_label:''].filter(Boolean).join(' '));
    const message=arrivalMessage('order',{name:o.customer_name,orderNumber:o.order_number,titles,fulfillment:o.fulfillment_method});
    const sent=await sendArrivalNotice(env,deps,storeId,{phone:o.customer_phone,email:o.customer_email,message,staffUserId});
    if(env.LBA_KV)try{await env.LBA_KV.put(`foc-arrival-notified:${o.id}`,JSON.stringify({at:new Date().toISOString(),...sent}),{expirationTtl:60*60*24*120});}catch(_){}
    results.push({orderId:o.id,orderNumber:o.order_number,name:o.customer_name,...sent});
  }
  return results;
}

// Everything owed out of one or more cycles' books, per cover: website
// preorders, eBay presale orders (grouped by eBay order, with the books in
// that order that aren't in this shipment), and pull-list customers.
export function buildPickList({skus=[],families=[],preorderItems=[],presaleRows=[],ebayLines=[],orderLines=[],labelled=new Set(),pullSubs=[],notified=new Set(),ebayBuyers=new Map()}){
  const famById=new Map(families.map(f=>[f.id,f]));
  const skuIds=new Set(skus.map(s=>s.id));
  const rowSku=new Map();
  for(const r of presaleRows){const d=r.data||{};rowSku.set(r.id,d.source==='foc_presale_bundle'?(d.focBundleSkuIds||[]).filter(id=>skuIds.has(id)):[d.focSkuId]);}
  const label=s=>[s.title,s.variant_label&&!/^cover a$/i.test(s.variant_label)?s.variant_label:''].filter(Boolean).join(' · ');
  const covers=new Map(skus.map(s=>[s.id,{skuId:s.id,title:label(s),familyId:s.family_id,onSaleDate:s.on_sale_date||'',website:[],ebay:[],pull:[]}]));
  for(const it of preorderItems){
    const c=covers.get(it.sku_id),o=it.order;if(!c||!o||!['paid','reserved','ready_for_pickup'].includes(o.status))continue;
    c.website.push({orderId:o.id,orderNumber:o.order_number,name:text(o.customer_name,80)||'Customer',phone:o.customer_phone||'',email:o.customer_email||'',qty:Number(it.quantity||1),method:o.fulfillment_method,status:o.status,notified:notified.has(o.id)});
  }
  const orderBooks=new Map();
  for(const l of orderLines){const id=String(l.source_id||'').replace(/^ebay:/,'');if(!id)continue;const list=orderBooks.get(id)||[];list.push({itemId:l.item_id,title:text(l.title,120).replace(/\s*-\s*PRESALE\s*$/i,'')});orderBooks.set(id,list);}
  const presaleIds=new Set(rowSku.keys());
  for(const l of ebayLines){
    const orderId=String(l.source_id||'').replace(/^ebay:/,'');if(!orderId)continue;
    for(const skuId of rowSku.get(l.item_id)||[]){
      const c=covers.get(skuId);if(!c)continue;
      const others=(orderBooks.get(orderId)||[]).filter(b=>b.itemId!==l.item_id);
      const waitingOn=others.filter(b=>!presaleIds.has(b.itemId)||!(rowSku.get(b.itemId)||[]).some(id=>skuIds.has(id))).map(b=>b.title);
      c.ebay.push({orderId,buyer:ebayBuyers.get(orderId)||'',qty:Math.max(1,Number(l.quantity||1)),soldAt:l.created_at,shipped:labelled.has(orderId),alsoInOrder:others.map(b=>b.title),waitingOn});
    }
  }
  const subsBySeries=new Map();
  for(const s of pullSubs){const k=comicSeriesKey({series:s.series?.title});if(!k)continue;const list=subsBySeries.get(k)||[];list.push({subscriptionId:s.id,name:text(s.customer_name||s.customer?.name,80)||'Customer',phone:s.customer?.phone||'',email:s.customer?.email||'',optedOut:!!s.customer?.sms_opted_out,notified:notified.has(s.id)});subsBySeries.set(k,list);}
  // Pull-list customers get Cover A of each issue: attach them to the
  // family's first regular cover only.
  const seenFamily=new Set();
  for(const c of [...covers.values()].sort((a,b)=>a.title.localeCompare(b.title))){
    if(!c.familyId||seenFamily.has(c.familyId))continue;
    const f=famById.get(c.familyId);if(!f)continue;
    const k=comicSeriesKey({series:f.series_name||String(f.title||'').replace(/#.*$/,'')});
    if(subsBySeries.has(k)){c.pull=subsBySeries.get(k);seenFamily.add(c.familyId);}
  }
  return [...covers.values()].filter(c=>c.website.length||c.ebay.length||c.pull.length).map(c=>({...c,
    totalOwed:c.website.reduce((n,w)=>n+w.qty,0)+c.ebay.filter(e=>!e.shipped).reduce((n,e)=>n+e.qty,0)+c.pull.length}))
    .sort((a,b)=>a.title.localeCompare(b.title));
}
async function adminPickList(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const cycleIds=String(url.searchParams.get('cycle_ids')||'').split(',').map(s=>s.trim()).filter(id=>/^[0-9a-f-]{36}$/i.test(id)).slice(0,10);
  if(!cycleIds.length)return deps.json({ok:false,error:'cycle_ids required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:skus}=await db(`comic_skus?store_id=eq.${encodeURIComponent(storeId)}&cycle_id=${inFilter(cycleIds)}&select=id,title,variant_label,family_id,on_sale_date,is_incentive&limit=2000`);
  const ids=(skus||[]).map(s=>s.id);
  if(!ids.length)return deps.json({ok:true,covers:[]});
  const familyIds=[...new Set((skus||[]).map(s=>s.family_id).filter(Boolean))];
  const {data:families}=familyIds.length?await db(`comic_title_families?id=${inFilter(familyIds)}&select=id,series_name,title`):{data:[]};
  const {data:preorderItems}=await db(`foc_preorder_items?cycle_id=${inFilter(cycleIds)}&select=sku_id,quantity,order:foc_preorder_orders(id,order_number,status,customer_name,customer_phone,customer_email,fulfillment_method)`);
  const {data:presaleRows}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=in.(foc_presale,foc_presale_bundle)&data->>focCycleId=${inFilter(cycleIds)}&select=id,data`);
  const rowIds=(presaleRows||[]).map(r=>r.id);let ebayLines=[];
  for(let i=0;i<rowIds.length;i+=150){const {data}=await db(`pos_sale_lines?store_id=eq.${encodeURIComponent(storeId)}&item_id=${inFilter(rowIds.slice(i,i+150))}&source_id=like.ebay*&select=item_id,quantity,source_id,title,created_at`);ebayLines=ebayLines.concat(data||[]);}
  const sources=[...new Set(ebayLines.map(l=>l.source_id))];let orderLines=[],labelled=new Set();
  if(sources.length){
    const quoted=sources.map(s=>'"'+String(s).replace(/"/g,'')+'"').join(',');
    ({data:orderLines}=await db(`pos_sale_lines?store_id=eq.${encodeURIComponent(storeId)}&source_id=in.(${quoted})&select=item_id,title,source_id`));
    const refs=sources.map(s=>'"'+String(s).replace(/^ebay:/,'').replace(/"/g,'')+'"').join(',');
    const {data:pays}=await db(`pos_payments?store_id=eq.${encodeURIComponent(storeId)}&provider=eq.ebay&reference=in.(${refs})&select=reference,provider_metadata`);
    for(const p of pays||[])if((p.provider_metadata?.labelTransactionIds||[]).length)labelled.add(String(p.reference));
  }
  let pullSubs=[];
  try{({data:pullSubs}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&active=eq.true&select=id,customer_name,series:pull_list_series(title),customer:customers(name,phone,email,sms_opted_out)`));}catch(_){}
  const notified=new Set();
  if(env.LBA_KV){
    const keys=[...new Set((preorderItems||[]).map(i=>i.order?.id).filter(Boolean))].map(id=>'foc-arrival-notified:'+id)
      .concat((pullSubs||[]).map(s=>`foc-arrival-notified:${s.id}:${cycleIds.join('+')}`));
    for(const k of keys.slice(0,200)){try{if(await env.LBA_KV.get(k))notified.add(k.split(':')[1]);}catch(_){}}
  }
  const ebayBuyers=await ebayBuyerNames(env,deps,sources.map(s=>String(s).replace(/^ebay:/,'')));
  return deps.json({ok:true,covers:buildPickList({skus:skus||[],families:families||[],preorderItems:preorderItems||[],presaleRows:presaleRows||[],ebayLines,orderLines:orderLines||[],labelled,pullSubs:pullSubs||[],notified,ebayBuyers})});
}
// Who each eBay order is going to (ship-to name, else their eBay user
// name). Sales only keep the order number, so ask eBay; best effort --
// without it the pick list just shows the order number as before.
async function ebayBuyerNames(env,deps,orderIds){
  const names=new Map();
  const ids=[...new Set(orderIds.filter(id=>/^[\w-]{5,40}$/.test(id)))];
  if(!ids.length||!deps.getEbayUserAccessToken)return names;
  let token='';try{token=await deps.getEbayUserAccessToken(env);}catch(_){}
  if(!token)return names;
  for(let i=0;i<ids.length&&i<200;i+=50){
    try{
      const res=await fetch('https://api.ebay.com/sell/fulfillment/v1/order?orderIds='+encodeURIComponent(ids.slice(i,i+50).join(',')),{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(6000)});
      if(!res.ok)break;
      const data=await res.json();
      for(const o of data.orders||[]){const n=text(o.fulfillmentStartInstructions?.[0]?.shippingStep?.shipTo?.fullName||o.buyer?.username,80);if(n)names.set(String(o.orderId),n);}
    }catch(_){break;}
  }
  return names;
}
// One-tap "your books are in" for pull-list customers (matched by series
// name, so staff confirm who gets it) or a website order to re-send.
async function adminNotifyArrivals(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;
  const body=limited.data||{};const storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const cycleKey=(Array.isArray(body.cycleIds)?body.cycleIds:[]).map(id=>text(id,80)).join('+');
  const results=[];
  const pulls=(Array.isArray(body.pull)?body.pull:[]).slice(0,100);
  const subIds=pulls.map(p=>text(p.subscriptionId,80)).filter(id=>/^[0-9a-f-]{36}$/i.test(id));
  if(subIds.length){
    const {data:subs}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&id=${inFilter(subIds)}&select=id,customer_name,customer:customers(name,phone,email)`);
    for(const s of subs||[]){
      const p=pulls.find(x=>x.subscriptionId===s.id)||{};
      const name=s.customer_name||s.customer?.name;
      const message=arrivalMessage('pull',{name,titles:(Array.isArray(p.titles)?p.titles:[]).map(t=>text(t,120))});
      const sent=await sendArrivalNotice(env,deps,storeId,{phone:s.customer?.phone,email:s.customer?.email,message,staffUserId:auth.user?.id});
      if(env.LBA_KV&&(sent.sms||sent.email))try{await env.LBA_KV.put(`foc-arrival-notified:${s.id}:${cycleKey}`,new Date().toISOString(),{expirationTtl:60*60*24*120});}catch(_){}
      results.push({subscriptionId:s.id,name,...sent});
    }
  }
  const orderIds=(Array.isArray(body.orderIds)?body.orderIds:[]).map(id=>text(id,80)).filter(id=>/^[0-9a-f-]{36}$/i.test(id)).slice(0,50);
  if(orderIds.length){
    const {data:own}=await db(`foc_preorder_orders?store_id=eq.${encodeURIComponent(storeId)}&id=${inFilter(orderIds)}&select=id`);
    results.push(...await notifyOrdersReady(env,deps,db,storeId,(own||[]).map(o=>o.id),auth.user?.id));
  }
  return deps.json({ok:true,results});
}

// Books people already paid for (eBay presale or website preorder) whose
// on-sale date has passed but that were never received.
export function findLateBooks({presaleRows=[],receivedSkuIds=new Set(),preorderItems=[],today}){
  const late=[];
  for(const r of presaleRows){
    const d=r.data||{};if(!d.onSaleDate||d.onSaleDate>=today||d.ebayPresaleConverted)continue;
    const sold=Math.max(0,Number(d.focPresaleOriginalQty||0)-Number(d.qty??d.quantity??0));
    if(!sold||receivedSkuIds.has(d.focSkuId))continue;
    late.push({kind:'ebay',title:text(d.name,200).replace(/\s*-\s*PRESALE\s*$/i,''),onSaleDate:d.onSaleDate,waiting:sold,cycleId:d.focCycleId||''});
  }
  const web=new Map();
  for(const it of preorderItems){
    const s=it.sku||{};if(!s.on_sale_date||s.on_sale_date>=today||it.order?.status!=='paid')continue;
    const k=it.sku_id;const prev=web.get(k)||{kind:'website',title:[s.title,s.variant_label].filter(Boolean).join(' · '),onSaleDate:s.on_sale_date,waiting:0,cycleId:it.cycle_id||''};
    prev.waiting+=Number(it.quantity||1);web.set(k,prev);
  }
  return late.concat([...web.values()]).sort((a,b)=>a.onSaleDate.localeCompare(b.onSaleDate));
}
async function adminLateBooks(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date());
  const {data:presaleRows}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&status=eq.presale&data->>source=eq.foc_presale&data->>onSaleDate=lt.${today}&select=id,data`);
  const skuIds=[...new Set((presaleRows||[]).map(r=>r.data?.focSkuId).filter(Boolean))];
  const receivedSkuIds=new Set();
  for(let i=0;i<skuIds.length;i+=150){const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=eq.foc_receive&data->>focSkuId=${inFilter(skuIds.slice(i,i+150))}&select=data`);for(const r of data||[])receivedSkuIds.add(r.data?.focSkuId);}
  const {data:preorderItems}=await db(`foc_preorder_items?status=eq.committed&select=sku_id,cycle_id,quantity,ord:foc_preorder_orders!inner(status,store_id),sku:comic_skus!inner(title,variant_label,on_sale_date)&ord.store_id=eq.${encodeURIComponent(storeId)}&ord.status=eq.paid&sku.on_sale_date=lt.${today}`);
  return deps.json({ok:true,today,late:findLateBooks({presaleRows:presaleRows||[],receivedSkuIds,preorderItems:(preorderItems||[]).map(it=>({...it,order:it.ord})),today})});
}

// Lunar lists the same cover again in later FOC weeks (same UPC, new row) --
// one cover, shown once: the copy that was actually ordered, else the latest
// listing. aliases maps every other row's id to it, so a set saved with an
// older id still finds the cover.
export function dedupeConnectingCovers(covers=[]){
  const keep=new Map(),aliases={};
  const rank=c=>[Number(c.orderedQty||0)>0?1:0,String(c.foc_date||'')];
  for(const c of covers){
    const key=c.upc?'upc:'+c.upc:'id:'+c.id;
    const prev=keep.get(key);
    if(!prev){keep.set(key,c);continue;}
    const [a,b]=[rank(c),rank(prev)];
    const better=a[0]!==b[0]?a[0]>b[0]:a[1]>b[1];
    const winner=better?c:prev,loser=better?prev:c;
    aliases[loser.id]=winner.id;
    winner.orderedQty=Math.max(Number(winner.orderedQty||0),Number(loser.orderedQty||0));
    keep.set(key,winner);
  }
  for(const [from,to] of Object.entries(aliases)){let t=to;while(aliases[t])t=aliases[t];aliases[from]=t;}
  return {covers:[...keep.values()],aliases};
}
// What the shop has of each cover now: copies in stock (received from the
// FOC, linked by focSkuId) and eBay presale copies already sold, plus who
// preordered it -- so the tracker can say who's collecting the set.
async function addConnectingCoverStock(db,storeId,covers){
  const ids=covers.map(c=>c.id);if(!ids.length)return;
  try{
    const {data:rows}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>focSkuId=${inFilter(ids)}&status=in.(in_stock,presale,sold)&select=status,data`);
    const stock=new Map(),sold=new Map();
    for(const row of rows||[]){const d=row.data||{},id=d.focSkuId,q=Math.max(0,Number(d.qty??d.quantity??1));
      if(row.status==='in_stock')stock.set(id,(stock.get(id)||0)+q);
      if(d.source==='foc_presale'){const orig=Number(d.focPresaleOriginalQty||0);sold.set(id,(sold.get(id)||0)+Math.max(0,orig-(row.status==='sold'?0:q)));}}
    const {data:items}=await db(`foc_preorder_items?sku_id=${inFilter(ids)}&status=eq.committed&select=sku_id,quantity,order_id`);
    const orderIds=[...new Set((items||[]).map(i=>i.order_id))];
    const {data:orders}=orderIds.length?await db(`foc_preorder_orders?id=${inFilter(orderIds)}&status=${inFilter([...ORDERED_STATUSES])}&select=id,customer_name`):{data:[]};
    const who=new Map((orders||[]).map(o=>[o.id,text(o.customer_name,60)||'Customer']));
    const customers=new Map();
    for(const it of items||[]){if(!who.has(it.order_id))continue;const list=customers.get(it.sku_id)||[];list.push(who.get(it.order_id)+(Number(it.quantity)>1?' ×'+it.quantity:''));customers.set(it.sku_id,list);}
    // Pull-list subscribers of a cover's series ("DNX #4 ..." -> series "DNX").
    const seriesKey=v=>String(v||'').toLowerCase().replace(/#.*$/,'').replace(/\(.*?\)/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
    const subscribers=new Map();
    try{
      const {data:subs}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&active=eq.true&select=customer_name,series:pull_list_series(title)`);
      for(const sub of subs||[]){const k=seriesKey(sub.series?.title);if(!k)continue;const list=subscribers.get(k)||[];list.push(text(sub.customer_name,60)||'Customer');subscribers.set(k,list);}
    }catch(e){}
    for(const c of covers){c.inStock=stock.get(c.id)||0;c.ebaySold=sold.get(c.id)||0;c.customers=customers.get(c.id)||[];c.pullSubscribers=subscribers.get(seriesKey(c.title))||[];}
  }catch(e){console.error('connecting covers: stock lookup failed',e);}
}
async function withOrderedQty(db,skus){
  const cycleIds=[...new Set(skus.map(s=>s.cycle_id).filter(Boolean))];
  const totals=new Map();
  for(const cycleId of cycleIds){for(const [skuId,qty] of await orderedQtyBySku(db,cycleId))totals.set(skuId,(totals.get(skuId)||0)+qty);}
  // Ordered = the real distributor order when one was uploaded (PRH cart /
  // Lunar order -> secured_quantity), else store copies + customer preorders.
  return skus.map(s=>{const info=connectingCoverInfo(s);const planned=Number(s.store_quantity||0)+(totals.get(s.id)||0);return {...s,description:String(s.description||'').slice(0,600),preorderQty:totals.get(s.id)||0,securedQty:Number(s.secured_quantity||0),orderedQty:Math.max(Number(s.secured_quantity||0),planned),part:info.part,partCount:info.partCount};});
}

async function focIntelligence(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const cycleId=text(url.searchParams.get('cycle_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(!cycleId)return deps.json({ok:false,error:'cycle_id is required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);

  const {data:families}=await db(`comic_title_families?cycle_id=eq.${encodeURIComponent(cycleId)}&select=id,distributor_family_id,title,publisher`);
  if(!families?.length)return deps.json({ok:true,recommendations:[],disappeared:[]});
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&select=id,family_id,title,store_quantity,secured_quantity`);

  const qty=await orderedQtyBySku(db,cycleId);
  const ebayPresold=await ebayPresoldBySku(db,storeId);

  // Prior submitted PRH orders across past cycles -- matched by title, not
  // distributor_family_id, since a recurring ongoing series gets a brand
  // new family id every single week's file.
  const {data:submissions}=await db(`foc_prh_submissions?store_id=eq.${encodeURIComponent(storeId)}&select=cycle_id,line_items&order=submitted_at.desc&limit=26`);
  const priorOrderedTitles=[];
  (submissions||[]).forEach(sub=>{
    if(sub.cycle_id===cycleId)return;
    (sub.line_items||[]).forEach(li=>{ if(Number(li.finalQty||0)>0)priorOrderedTitles.push(li.title||''); });
  });

  // Recent real comic sales (90 days) -- independent of whether it's ever
  // been on a PRH order, so a speculative title customers are already
  // buying (used copies, back issues, a hot creator's other work) shows up
  // as real signal too, not just habitual reordering.
  const cutoff=new Date(Date.now()-90*24*60*60*1000).toISOString();
  const {data:sales}=await db(`pos_sale_lines?store_id=eq.${encodeURIComponent(storeId)}&category=eq.Comic&created_at=gte.${cutoff}&select=title,quantity`);
  const recentSaleTitles=(sales||[]).map(s=>({title:s.title||'',qty:Number(s.quantity||1)}));

  const skusByFamily=new Map();
  (skus||[]).forEach(s=>{ if(!skusByFamily.has(s.family_id))skusByFamily.set(s.family_id,[]); skusByFamily.get(s.family_id).push(s); });

  const recommendations=families.map(fam=>{
    const famSkus=skusByFamily.get(fam.id)||[];
    const currentDemand=famSkus.reduce((sum,s)=>sum+(qty.get(s.id)||0)+(ebayPresold.get(s.id)||0)+Number(s.store_quantity||0)+Number(s.secured_quantity||0),0);
    const hasOrderHistory=priorOrderedTitles.some(t=>focIntelTitlesRelated(fam.title,t));
    const salesMatch=recentSaleTitles.filter(s=>focIntelTitlesRelated(fam.title,s.title));
    const recentSalesQty=salesMatch.reduce((s,x)=>s+x.qty,0);
    let action,reason;
    if(currentDemand>0){ action='ORDER'; reason=`${currentDemand} already presold/requested this cycle (website, eBay, Whatnot, or secured)`; }
    else if(hasOrderHistory&&recentSalesQty>0){ action='ORDER'; reason=`Regularly ordered, and ${recentSalesQty} sold in the last 90 days`; }
    else if(hasOrderHistory&&recentSalesQty===0){ action='REDUCE'; reason='Ordered before, but no related sales in the last 90 days -- consider a smaller order'; }
    else if(!hasOrderHistory&&recentSalesQty>0){ action='SPEC'; reason=`No order history for this title, but ${recentSalesQty} related sale(s) in the last 90 days`; }
    else { action='SKIP'; reason='No presales, no order history, and no recent related sales'; }
    return { familyId:fam.id, title:fam.title, publisher:fam.publisher, action, reason, currentDemand, recentSalesQty };
  }).sort((a,b)=>FOC_INTEL_ACTION_ORDER[a.action]-FOC_INTEL_ACTION_ORDER[b.action]);

  // Disappeared-book check: the two most recently IMPORTED cycles before
  // this one (by imported_at, not foc_date -- a store can import weeks out
  // of chronological order). A distributor_family_id present in the older
  // import with real secured interest and a still-future on-sale date at
  // the time of that import, but absent from the newer import, is worth a
  // flag -- a book that had already shipped by then rolling off the list
  // is normal and NOT flagged.
  const {data:priorCycles}=await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&id=neq.${encodeURIComponent(cycleId)}&select=id,imported_at&order=imported_at.desc&limit=2`);
  let disappeared=[];
  if(priorCycles?.length===2){
    const [newer,older]=priorCycles;
    const {data:olderFamilies}=await db(`comic_title_families?cycle_id=eq.${encodeURIComponent(older.id)}&select=id,distributor_family_id,title`);
    const {data:newerFamilies}=await db(`comic_title_families?cycle_id=eq.${encodeURIComponent(newer.id)}&select=distributor_family_id`);
    const newerIds=new Set((newerFamilies||[]).map(f=>f.distributor_family_id));
    const {data:olderSkus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(older.id)}&select=family_id,secured_quantity,on_sale_date`);
    const securedByFamily=new Map();
    (olderSkus||[]).forEach(s=>{
      if(Number(s.secured_quantity||0)<=0)return;
      if(s.on_sale_date&&new Date(s.on_sale_date).getTime()<=new Date(older.imported_at).getTime())return; // already past on-sale at import time -- normal roll-off, not a disappearance
      securedByFamily.set(s.family_id,(securedByFamily.get(s.family_id)||0)+Number(s.secured_quantity||0));
    });
    disappeared=(olderFamilies||[])
      .filter(f=>!newerIds.has(f.distributor_family_id)&&securedByFamily.has(f.id))
      .map(f=>({ title:f.title, securedQuantity:securedByFamily.get(f.id), lastSeenCycleImportedAt:older.imported_at }));
  }

  return deps.json({ ok:true, recommendations, disappeared });
}

// eBay presale sales (already sold, still needing physical fulfillment) per
// SKU -- shared by exportPrh (must be in the actual distributor order,
// otherwise eBay-sold copies never get physically ordered at all) and the
// PRH submission snapshot below. buildCycleCatalog and receiveShipment each
// compute this inline already (same underlying data, different immediate
// needs) rather than importing this, to avoid touching already-correct code.
async function ebayPresoldBySku(db,storeId){
  // Same in_stock gap as buildCycleCatalog's presale query above -- a
  // partial eBay sale (qty 1 of the usual 10) or a since-arrived presale
  // listing flips status to 'in_stock', and this function feeds the real
  // PRH distributor order (exportPrh, adminPrhSubmission): missing those
  // rows here doesn't just mis-report a dashboard badge, it silently
  // under-orders the distributor by the units already sold on eBay.
  return ebayPresoldFromRows(await focPresaleRows(db,storeId));
}

// Units sold per cover across eBay presale rows (single-cover listings and
// "All Covers" bundles) -- original listed quantity minus what's left.
function ebayPresoldFromRows(rows){
  const map=new Map();
  for(const row of rows||[]){
    const d=row.data||{};
    // Store report: "what about eBay comic bundles?" -- a sold "All Covers
    // Bundle" unit was invisible here (this loop only matched
    // source==='foc_presale' rows with a single focSkuId; a bundle row has
    // source:'foc_presale_bundle' and focSkuId:null, see the group-listing
    // create route). Every real cover bundled into it got silently
    // under-ordered from the distributor by however many bundles sold --
    // one bundle unit sold means one physical copy of EACH cover it
    // contains is now spoken for, same fulfillment obligation as a direct
    // single-cover sale, tracked here per underlying focBundleSkuIds entry.
    const isBundle=d.source==='foc_presale_bundle'&&Array.isArray(d.focBundleSkuIds)&&d.focBundleSkuIds.length;
    if(d.source!=='foc_presale'&&!isBundle)continue;
    if(!isBundle&&!d.focSkuId)continue;
    const originalQty=Number(d.focPresaleOriginalQty||0);
    const remainingQty=row.status==='sold'?0:Number(d.qty??d.quantity??0);
    const soldSoFar=Math.max(0,originalQty-remainingQty);
    if(soldSoFar<=0)continue;
    if(isBundle){for(const skuId of d.focBundleSkuIds)map.set(skuId,(map.get(skuId)||0)+soldSoFar);}
    else map.set(d.focSkuId,(map.get(d.focSkuId)||0)+soldSoFar);
  }
  return map;
}

// Locks a FOC cycle's final PRH order as an immutable snapshot -- later
// customer/eBay sales must never retroactively change what a submitted
// order asked for. The unique(cycle_id) constraint on foc_prh_submissions
// is the actual backstop against a double-submit race; the existence
// check below just gives a clean error instead of a raw constraint one.
async function adminPrhSubmission(request,env,deps,url){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method==='GET'){
    const storeId=text(url.searchParams.get('store_id'),80);const cycleId=text(url.searchParams.get('cycle_id'),80);
    const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
    if(!cycleId)return deps.json({ok:false,error:'cycle_id is required'},400);
    const {data:rows}=await db(`foc_prh_submissions?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
    return deps.json({ok:true,submission:rows?.[0]||null});
  }
  if(request.method!=='POST')return deps.json({ok:false,error:'GET or POST only'},405);
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const storeId=text(body.storeId,80);const cycleId=text(body.cycleId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;
  if(!cycleId)return deps.json({ok:false,error:'cycleId is required'},400);
  const {data:existing}=await db(`foc_prh_submissions?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id&limit=1`);
  if(existing?.length)return deps.json({ok:false,error:'This FOC cycle already has a submitted PRH order -- it cannot be re-submitted.'},409);
  const qty=await orderedQtyBySku(db,cycleId);
  const ebayPresold=await ebayPresoldBySku(db,storeId);
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&select=id,upc,title,variant_label,cover_artist,store_quantity,msrp_cents,is_incentive,secured_quantity&order=title.asc`);
  const lineItems=[];let totalUnits=0;let estimatedWholesaleCents=0;
  for(const sku of skus||[]){
    const websitePresold=qty.get(sku.id)||0;
    const ebayQty=ebayPresold.get(sku.id)||0;
    const whatnotStoreQty=Number(sku.store_quantity||0);
    const finalQty=websitePresold+ebayQty+whatnotStoreQty;
    if(finalQty<=0)continue;
    const costCents=Math.round(Number(sku.msrp_cents||0)*0.5);
    lineItems.push({skuId:sku.id,upc:sku.upc,title:sku.title,variantLabel:sku.variant_label||'',coverArtist:sku.cover_artist||'',msrpCents:Number(sku.msrp_cents||0),ourCostCents:costCents,websitePresold,ebayPresold:ebayQty,whatnotStoreQty,finalQty,isIncentive:!!sku.is_incentive});
    totalUnits+=finalQty;estimatedWholesaleCents+=costCents*finalQty;
  }
  const notes=text(body.notes,4000)||null;
  let inserted;
  try{
    const {data}=await db('foc_prh_submissions',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({store_id:storeId,cycle_id:cycleId,submitted_by:auth.user?.id||null,line_items:lineItems,total_skus:lineItems.length,total_units:totalUnits,estimated_wholesale_cents:estimatedWholesaleCents,notes})});
    inserted=data?.[0];
  }catch(e){
    if(/duplicate key|already exists|unique/i.test(String(e.message||'')))return deps.json({ok:false,error:'This FOC cycle already has a submitted PRH order -- it cannot be re-submitted.'},409);
    throw e;
  }
  // Submitting the PRH order is the decisive "we are/aren't ordering this"
  // moment -- a SKU with finalQty<=0 got skipped from lineItems above, so
  // nothing is coming from the distributor for it. Reconcile every live FOC
  // eBay presale listing in this cycle against that decision: end listings
  // for anything not ordered, and adjust still-live ordered-cover listings
  // down to the real total minus what's already sold. Best-effort and never
  // blocks the submission itself -- the submission above is the
  // authoritative distributor-order record regardless of whether eBay
  // cleanup succeeds.
  // SUBMIT PRH ORDER / LOCK LUNAR ORDER closes the week on the website too (store, 2026-12-13), same as uploading the
  // cart: once the deadline has passed, open preorders stop. Never moves an earlier upload's time.
  await db(`foc_cycles?id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&cart_uploaded_at=is.null`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({cart_uploaded_at:new Date().toISOString()})});
  const finalQtyBySku=new Map(lineItems.map(li=>[li.skuId,li.finalQty]));
  const {ebayWithdrawnSkuIds,ebayQuantityUpdatedSkuIds}=await syncFocEbayListingsToOrder(env,deps,db,storeId,cycleId,finalQtyBySku);
  // The backlist books the order file carried are on this PRH order now.
  let backlistOrdered=0;
  try{const bl=(await unorderedBacklistLines(db,storeId)).filter(l=>l.code);backlistOrdered=await markOrdered(db,storeId,bl.map(l=>l.key),true,auth.user?.id);}catch(_){}
  return deps.json({ok:true,submission:inserted,ebayWithdrawnCount:ebayWithdrawnSkuIds.length,ebayQuantityUpdatedCount:ebayQuantityUpdatedSkuIds.length});
}

// Reconciles every live FOC eBay presale listing in a cycle against a given
// per-sku "how many are actually coming from the distributor" map: ends
// listings for any sku no longer being ordered at all (not present in the
// map, or present with 0), and adjusts still-live ordered-cover listings
// down (or up) to the real total minus what's already sold. Deliberately
// does NOT create or touch any real inventory_items stock -- only the
// still-presale eBay listing's own available-to-buy count -- same "presale
// is a commitment, not physical stock" boundary receiveShipment draws;
// receiving the shipment and converting to in-stock is a separate, later
// step. Shared by adminPrhSubmission's own auto-sweep (driven by the
// store's own computed demand: website presales + eBay presold + whatnot
// store stock) and adminImportPrhCart (driven by the store's real,
// actually-placed PRH order, which can differ from computed demand --
// carton minimums, a judgment call to order a few extra, etc.).
async function syncFocEbayListingsToOrder(env,deps,db,storeId,cycleId,finalQtyBySku){
  let ebayWithdrawnSkuIds=[];
  // KEEP (safety_stock_qty) copies are the store's own or held for someone
  // who hasn't paid: they never go on eBay. DON'T LIST (flags.noEbay) keeps
  // the whole cover off eBay -- taken down here like an unordered cover.
  const keepBySku=new Map();const noEbaySkus=new Set();
  try{
    const {data:holdRows}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,safety_stock_qty,flags`);
    for(const r of holdRows||[]){keepBySku.set(r.id,Math.max(0,Number(r.safety_stock_qty)||0));if(r.flags&&r.flags.noEbay)noEbaySkus.add(r.id);}
  }catch(_){}
  try{
    const presaleRows=await focPresaleRows(db,storeId,'presale');
    const toWithdraw=(presaleRows||[]).filter(row=>{
      const d=row.data||{};
      // Trading-API-built group listings (ebayApiSystem:'trading') carry no
      // ebayOfferId at all -- see the matching (d.ebayOfferId||...) check
      // already used for the quantity-sync candidates below. Without this,
      // an unordered cover on a Trading-built listing never gets
      // auto-withdrawn here, staying live and purchasable on eBay for a
      // book the distributor was never actually asked to ship.
      const hasLiveEbayListing=d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku);
      const orderedTotal=finalQtyBySku.get(d.focSkuId);
      return d.source==='foc_presale'&&d.focCycleId===cycleId&&hasLiveEbayListing&&(!(orderedTotal>0)||noEbaySkus.has(d.focSkuId))&&Number(d.qty??d.quantity??0)>0;
    });
    if(toWithdraw.length&&deps.getEbayUserAccessToken&&deps.withdrawEbayOffer){
      let ebayToken='';
      try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(_){}
      if(ebayToken){
        const withdrawingIds=new Set(toWithdraw.map(r=>r.id));const endedGroups=new Set();
        for(const row of toWithdraw){
          try{
            await withdrawFocPresaleRow(env,deps,ebayToken,row,presaleRows,withdrawingIds,endedGroups);
            // A volume-discount promotion tied to this listing must not
            // outlive the listing itself -- best-effort, never blocks the
            // withdrawal it's paired with.
            if(row.data.ebayVolumeDiscountPromotionId&&deps.endEbayVolumeDiscount){
              try{await deps.endEbayVolumeDiscount(env,ebayToken,row.data.ebayVolumeDiscountPromotionId);}catch(_){}
            }
            // Zeroing qty here (ending the listing) must NOT be read later as
            // "the rest sold out" -- ebayPresoldBySku infers units sold from
            // (focPresaleOriginalQty - current qty), so pin originalQty down
            // to just what had genuinely sold before this withdrawal, or a
            // withdrawn/unsold listing silently reappears as a full-quantity
            // "order" in every later export and submission.
            const alreadySoldBeforeWithdraw=Math.max(0,Number(row.data.focPresaleOriginalQty||0)-Number(row.data.qty??row.data.quantity??0));
            await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,qty:0,quantity:0,focPresaleOriginalQty:alreadySoldBeforeWithdraw,ebayWithdrawnAt:new Date().toISOString(),ebayWithdrawnReason:'not_included_in_prh_order',...(noEbaySkus.has(row.data.focSkuId)?{ebayDontList:true}:{}),ebaySyncError:null}})});
            ebayWithdrawnSkuIds.push(row.data.focSkuId);
          }catch(e){
            console.error('FOC eBay sync: could not withdraw unordered eBay presale listing',row.id,e);
            // Store, 2026-11-03: two Robin Hood covers stayed at 10 with the
            // reason only in the Worker log. eBay saying the cover isn't on
            // the listing any more means it can't be bought -- the goal --
            // so it's marked 0; any other refusal is kept on the row.
            const msg=String(e?.message||e).slice(0,300);
            const gone=/(variation|sku)[^.]*(not (be )?found|does ?n[o']t exist|no longer|invalid)|item (has|was) ended|already (been )?(closed|ended)/i.test(msg);
            try{
              if(gone){
                const alreadySoldBeforeWithdraw=Math.max(0,Number(row.data.focPresaleOriginalQty||0)-Number(row.data.qty??row.data.quantity??0));
                await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,qty:0,quantity:0,focPresaleOriginalQty:alreadySoldBeforeWithdraw,ebayWithdrawnAt:new Date().toISOString(),ebayWithdrawnReason:'not_on_ebay_listing',ebaySyncError:null}})});
                ebayWithdrawnSkuIds.push(row.data.focSkuId);
              } else await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,ebaySyncError:{at:new Date().toISOString(),step:'withdraw',message:msg}}})});
            }catch(_){}
          }
        }
      }
    }
  }catch(e){console.error('FOC eBay sync: withdrawal sweep failed',e);}
  // alreadySold (this SKU's presale sales so far) is subtracted from the
  // new ordered total rather than just setting availableQuantity to it
  // outright, so a listing that's already sold some copies never shows
  // more available than what's actually left to sell.
  let ebayQuantityUpdatedSkuIds=[];
  try{
    const presaleRowsForQty=await focPresaleRows(db,storeId,'presale');
    const candidatesForQty=(presaleRowsForQty||[]).filter(row=>{
      const d=row.data||{};
      return d.source==='foc_presale'&&d.focCycleId===cycleId&&(d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku));
    });
    if(candidatesForQty.length&&deps.getEbayUserAccessToken&&deps.ebayReviseOfferQuantity){
      // Paid website preorders are in the ordered total too -- eBay must not
      // offer those copies again.
      const websiteQty=await orderedQtyBySku(db,cycleId);
      let ebayToken='';
      try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(_){}
      if(ebayToken){
        for(const row of candidatesForQty){
          const d=row.data||{};
          const orderedTotal=finalQtyBySku.get(d.focSkuId);
          if(!(orderedTotal>0)||noEbaySkus.has(d.focSkuId))continue; // not ordered / don't list -- the withdrawal sweep above handles it instead
          const currentAvailable=Number(d.qty??d.quantity??0);
          const alreadySold=Math.max(0,Number(d.focPresaleOriginalQty||currentAvailable)-currentAvailable);
          const newAvailable=Math.max(0,orderedTotal-alreadySold-Number(websiteQty.get(d.focSkuId)||0)-Number(keepBySku.get(d.focSkuId)||0));
          if(newAvailable===currentAvailable)continue;
          try{
            if(d.ebayApiSystem==='trading')await deps.ebayReviseVariationQuantityTrading(ebayToken,d.ebayListingId,d.ebaySku,newAvailable);
            else await deps.ebayReviseOfferQuantity(env,ebayToken,d.ebayOfferId,newAvailable);
            await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...d,qty:newAvailable,quantity:newAvailable,focPresaleOriginalQty:alreadySold+newAvailable,ebaySyncError:null}})});
            ebayQuantityUpdatedSkuIds.push(d.focSkuId);
          }catch(e){
            console.error('FOC eBay sync: could not update eBay presale listing quantity',row.id,e);
            try{await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...d,ebaySyncError:{at:new Date().toISOString(),step:'quantity',message:String(e?.message||e).slice(0,300)}}})});}catch(_){}
          }
        }
      }
    }
  }catch(e){console.error('FOC eBay sync: quantity sync sweep failed',e);}
  return {ebayWithdrawnSkuIds,ebayQuantityUpdatedSkuIds};
}

// Store report: after placing the real order on PRH's own ordering site
// (their cart export gives quantities that can differ from this store's own
// computed demand -- carton minimums, a judgment call to buy a few extra),
// getting that reality back into the dashboard meant clicking into every
// single cover and retyping its store-stock quantity by hand, one at a
// time -- the exact thing adminSku's storeQuantity field already supports,
// just with no bulk path in. This ingests PRH's own cart-export CSV
// (columns: "ISBN / UPC", "Quantity", ...) directly: matches each row to
// this cycle's comic_skus by UPC, records the real ordered total as
// secured_quantity (ground truth of what's coming, same field the
// disappeared-title/incentive-gating logic elsewhere already reads), and
// recomputes store_quantity as whatever's left over after subtracting
// committed demand (website presales + eBay presold) -- exactly what a
// staffer would have hand-typed. Then reuses syncFocEbayListingsToOrder
// (the same reconciliation adminPrhSubmission's own auto-sweep runs) so
// covers left out of the real order get their eBay listings ended, and
// covers that were ordered get their live listing's buyable quantity
// adjusted to match reality, in this one upload.
// MATCH EBAY TO ORDER (store, 2026-11-03, away from the PC: "can you fix
// it for me?"): the same eBay step an order upload runs, from the order
// already saved on the cycle (each cover's secured_quantity) -- no file. A
// cycle with nothing ordered yet is refused, so it can never end every
// listing before the order is in.
// BUNDLES COUNT AS COVER A (store, 2026-12-15, Dungeon Crawler Carl #1: 20 "BUNDLE OF 10" ordered = 200 Cover A, and
// the ratio covers were earned on those 200): an ordered "(BUNDLE OF n)" line adds n copies per bundle to the same
// issue's Cover A, and the bundle itself is never sold -- off the website and DON'T LIST ON EBAY.
export function bundleSize(title){const m=/\(\s*BUNDLE\s+OF\s+(\d{1,3})\s*\)/i.exec(String(title||''));return m?Number(m[1]):0;}
export function bundleCoverA(bundle,skus){
  const base=String(bundle.title||'').replace(/\(\s*BUNDLE\s+OF\s+\d{1,3}\s*\)/i,'').replace(/\(\s*NET\s*\)/i,'').replace(/\s+/g,' ').trim().toUpperCase();
  if(!base)return null;
  const pool=(skus||[]).filter(k=>k.id!==bundle.id&&!k.is_incentive&&!bundleSize(k.title));
  const t=k=>String(k.title||'').replace(/\s+/g,' ').trim().toUpperCase();
  return pool.find(k=>t(k).startsWith(base+' CVR A ')||t(k)===base+' CVR A'||t(k).startsWith(base+' COVER A'))||pool.find(k=>t(k)===base)||null;
}
// coverId -> extra Cover A copies, from each ordered bundle's quantity (qtyFor(bundleSku) = bundles ordered).
export function bundleCopiesByCover(skus,qtyFor){
  const extra=new Map();
  for(const sku of skus||[]){
    const size=bundleSize(sku.title),bundles=size?Math.max(0,Number(qtyFor(sku))||0):0;
    if(!bundles)continue;
    const cover=bundleCoverA(sku,skus);
    if(cover)extra.set(cover.id,(extra.get(cover.id)||0)+bundles*size);
  }
  return extra;
}

async function adminMatchEbayToOrder(request,env,deps){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const storeId=text(body.storeId,80);const cycleId=text(body.cycleId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!cycleId)return deps.json({ok:false,error:'cycleId is required'},400);
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,secured_quantity`);
  const finalQtyBySku=new Map((skus||[]).filter(k=>Number(k.secured_quantity)>0).map(k=>[k.id,Number(k.secured_quantity)]));
  if(!finalQtyBySku.size)return deps.json({ok:false,error:'No order is saved for this cycle yet -- upload the Lunar/PRH order first.'},400);
  const {ebayWithdrawnSkuIds,ebayQuantityUpdatedSkuIds}=await syncFocEbayListingsToOrder(env,deps,db,storeId,cycleId,finalQtyBySku);
  return deps.json({ok:true,orderedCovers:finalQtyBySku.size,ebayWithdrawnCount:ebayWithdrawnSkuIds.length,ebayQuantityUpdatedCount:ebayQuantityUpdatedSkuIds.length});
}

async function adminImportPrhCart(request,env,deps){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method!=='POST')return deps.json({ok:false,error:'POST only'},405);
  const limited=await deps.readJsonWithLimit(request,2*1024*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const storeId=text(body.storeId,80);const cycleId=text(body.cycleId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(!cycleId)return deps.json({ok:false,error:'cycleId is required'},400);
  const rows=(Array.isArray(body.rows)?body.rows:[]).slice(0,5000);
  if(!rows.length)return deps.json({ok:false,error:'No rows were supplied -- is this the right file?'},400);
  // A UPC can in principle repeat within one cart export (the same cover
  // added to the cart twice, or PRH itself splitting a large quantity across
  // rows) -- sum rather than overwrite, so the real total ordered is never
  // silently understated to whichever row happened to be read last.
  // Lunar's order export (Code, Title, Qty, ..., UPC) is accepted too: a row
  // matches by UPC, or by the distributor's own item code (Lunar's
  // "0926DC0056") when the UPC doesn't. Each row is keyed by whichever
  // identifier it has, preferring UPC.
  const orderedByUpc=new Map();const codeForUpc=new Map();const titleForKey=new Map();
  for(const row of rows){
    const upc=exactIdentifier(row?.upc);const code=exactIdentifier(row?.code).toUpperCase();const quantity=Math.max(0,Math.min(100000,Number(row?.quantity)||0));
    const key=upc||(code?'code:'+code:'');
    if(!key||!quantity)continue;
    orderedByUpc.set(key,(orderedByUpc.get(key)||0)+quantity);
    if(code)codeForUpc.set(key,code);
    if(row?.title)titleForKey.set(key,text(row.title,200));
  }
  if(!orderedByUpc.size)return deps.json({ok:false,error:'No row had both a UPC/ISBN (or item code) and a positive quantity -- is this the right file?'},400);
  // ADD TO MY EXISTING ORDER (store, 2026-11-23: a second PRH order for the same week -- its cart file lists only the new
  // books): each cover's quantity goes UP by the file's, and covers not in the file keep what they had (a normal upload
  // sets every cover to the file's count, so a file of add-ons alone would have wiped the first order).
  const addMode=body.mode==='add';
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,upc,distributor_sku,title,variant_label,is_incentive,secured_quantity,safety_stock_qty,flags`);
  const keyByCode=new Map([...codeForUpc.entries()].map(([key,code])=>[code,key]));
  const keyForSku=sku=>{const upc=exactIdentifier(sku.upc),code=exactIdentifier(sku.distributor_sku).toUpperCase();return upc&&orderedByUpc.has(upc)?upc:(code&&keyByCode.has(code)?keyByCode.get(code):'');};
  const bundleCopies=bundleCopiesByCover(skus||[],sku=>{const key=keyForSku(sku);return key?orderedByUpc.get(key)||0:0;});
  if(!skus?.length)return deps.json({ok:false,error:'FOC cycle not found, or it has no covers yet'},404);
  const customerQty=await orderedQtyBySku(db,cycleId);
  const ebayPresold=await ebayPresoldBySku(db,storeId);
  const matchedUpcs=new Set();
  const updated=[];const finalQtyBySku=new Map();
  for(const sku of skus){
    const key=keyForSku(sku);
    const fromBundles=bundleCopies.get(sku.id)||0;
    const isBundle=!!key&&bundleSize(sku.title)>0;
    const before=Math.max(0,Number(sku.secured_quantity)||0);
    const inFile=(key?(orderedByUpc.get(key)||0):0)+fromBundles;
    const orderedTotal=addMode?before+inFile:inFile;
    if(key)matchedUpcs.add(key);
    // Add mode: a cover not in the file is left exactly as it was (still counted, so its eBay listing stays).
    if(addMode&&!key&&!fromBundles){if(orderedTotal>0)finalQtyBySku.set(sku.id,orderedTotal);continue;}
    const committed=Number(customerQty.get(sku.id)||0)+Number(ebayPresold.get(sku.id)||0);
    const newStoreQuantity=Math.max(0,orderedTotal-committed);
    // A bundle line keeps its count as the record of what was ordered, but never sells: it stays out of the eBay
    // match (so any bundle listing ends) and off the website.
    if(orderedTotal>0&&!isBundle)finalQtyBySku.set(sku.id,orderedTotal);
    const patch={secured_quantity:orderedTotal,store_quantity:newStoreQuantity};
    if(isBundle){patch.customer_enabled=false;patch.flags={...(sku.flags||{}),noEbay:true};}
    else if(fromBundles)patch.flags={...(sku.flags||{}),bundleCopies:fromBundles};
    await db(`comic_skus?id=eq.${sku.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
    updated.push({skuId:sku.id,title:sku.title,variantLabel:sku.variant_label||'',orderedTotal,...(fromBundles?{fromBundles}:{}),...(isBundle?{bundle:true}:{}),keep:Math.max(0,Number(sku.safety_stock_qty)||0),noEbay:isBundle||!!(sku.flags&&sku.flags.noEbay),...(addMode?{added:orderedTotal-before}:{}),websitePresold:Number(customerQty.get(sku.id)||0),ebayPresold:Number(ebayPresold.get(sku.id)||0),storeQuantity:newStoreQuantity});
  }
  // Rows whose UPC matched nothing in this cycle's catalog -- almost always
  // non-comic lines PRH's own cart mixes in (posters, merchandise) that
  // never entered comic_skus to begin with, but surfaced rather than
  // silently dropped in case a real cover's UPC just doesn't match (a
  // reprint, a distributor UPC change) and needs a human look.
  const unmatchedRows=[...orderedByUpc.entries()].filter(([key])=>!matchedUpcs.has(key)).map(([key,quantity])=>({upc:key.startsWith('code:')?'':key,code:codeForUpc.get(key)||'',title:titleForKey.get(key)||'',quantity}));
  // Website-only records ordered copies without revising/ending any eBay
  // listing or changing its saved attribution. Default reconciliation is
  // preserved for the established upload workflow.
  const websiteOnly=body.websiteOnly===true;
  // The cart is on file: the week stops taking open preorders (2026-11-30).
  await db(`foc_cycles?id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({cart_uploaded_at:new Date().toISOString()})});
  const {ebayWithdrawnSkuIds,ebayQuantityUpdatedSkuIds}=websiteOnly
    ? {ebayWithdrawnSkuIds:[],ebayQuantityUpdatedSkuIds:[]}
    : await syncFocEbayListingsToOrder(env,deps,db,storeId,cycleId,finalQtyBySku);
  // Covers that were ordered and still have copies left to sell (after
  // committed demand) but have no live eBay presale listing at all yet --
  // informational only, never auto-created (listing a cover is its own
  // deliberate step elsewhere, complete with photos/description choices).
  const presaleRows=await focPresaleRows(db,storeId,'presale');
  const listedSkuIds=new Set((presaleRows||[]).filter(row=>{const d=row.data||{};return d.source==='foc_presale'&&d.focCycleId===cycleId&&(d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku));}).map(row=>row.data.focSkuId));
  const needsListing=updated.filter(item=>!item.noEbay&&item.storeQuantity-item.keep>0&&!listedSkuIds.has(item.skuId)).map(item=>({skuId:item.skuId,title:item.title,variantLabel:item.variantLabel,availableQty:item.storeQuantity-item.keep}));
  return deps.json({ok:true,websiteOnly,addMode,matchedCount:updated.filter(u=>u.orderedTotal>0).length,updated,unmatchedRows,ebayWithdrawnCount:ebayWithdrawnSkuIds.length,ebayQuantityUpdatedCount:ebayQuantityUpdatedSkuIds.length,needsListing});
}

// Manual, one-click sibling to the auto-sweep inside adminPrhSubmission
// above. That sweep only pulls listings for covers the shop ended up NOT
// ordering (finalQty<=0) -- covers that WERE ordered are deliberately left
// alone there, so their eBay listings stay live and purchasable with no
// cap, indefinitely, even after the distributor order is locked in. This
// is the tool for the shop owner to end those too, in bulk, whenever they
// decide demand has been captured (at/after FOC cutoff, once a listing's
// unsold quantity roughly matches what was ordered, or for any other
// reason) -- unlike the sweep, this is owner-triggered, not automatic, and
// it ends every still-live FOC presale listing for the cycle regardless of
// whether that SKU made it into the PRH order.
// Ends one FOC eBay presale row's live listing -- shared by the PRH-submit
// auto-sweep (adminPrhSubmission, for books the store ends up not ordering)
// and the manual bulk-end route (adminEndFocEbayListings) below. Handles a
// row that belongs to a multi-cover eBay variation listing (see
// createAndPublishEbayVariationListing/create-presale-group in
// cloudflare-worker-full.js, ebayInventoryItemGroupKey on the row's data)
// differently from a normal single-cover listing: withdrawing that row's
// own offer directly would take the WHOLE shared listing down for every
// other cover still available in it, not just this one. So a grouped row
// only gets its own offer's quantity zeroed (ebayReviseOfferQuantity,
// already used elsewhere in this file for the exact same "reduce
// availability without touching the rest of the listing" need) as long as
// at least one sibling cover in the same group is still live -- only once
// this is the LAST live cover in the group does the whole group listing
// actually get withdrawn, so a zero-quantity listing doesn't sit live on
// eBay forever after every cover in it has been ended.
// allPresaleRows must be the full store's presale rows (not pre-filtered to
// just what's being withdrawn) so sibling lookups see covers this same
// withdrawal batch isn't also ending; withdrawingIds names every row id
// being ended in THIS batch, so two siblings withdrawn together correctly
// fall through to a single group withdraw instead of each thinking the
// other is still live.
// endedGroups: group listings already ended in this sweep -- the rest of
// their covers are just marked here. Store, 2026-11-03: ending the
// Thundercats/Mega Man/... listings for the first unordered cover worked,
// then every other cover tried to end the same (already ended) listing,
// failed, and was left showing 10 in the dashboard.
async function withdrawFocPresaleRow(env,deps,ebayToken,row,allPresaleRows,withdrawingIds,endedGroups=new Set()){
  const groupKey=row.data.ebayInventoryItemGroupKey;
  if(groupKey&&endedGroups.has(groupKey))return;
  if(!groupKey||!deps.ebayReviseOfferQuantity||!deps.withdrawEbayOfferGroup){
    await deps.withdrawEbayOffer(env,ebayToken,row.data.ebayOfferId);
    return;
  }
  const siblingStillLive=(allPresaleRows||[]).some(r=>r.id!==row.id&&!withdrawingIds.has(r.id)&&(r.data||{}).ebayInventoryItemGroupKey===groupKey&&!r.data.ebayWithdrawnAt&&Number(r.data.qty??r.data.quantity??0)>0);
  // Listings built via eBay's older Trading API (ebayApiSystem:'trading'
  // on the row -- only NEW group listings opt into this, see
  // createAndPublishEbayVariationListingTrading in cloudflare-worker-full.js;
  // existing/already-live REST-created listings never carry this flag and
  // fall through to the offerId-keyed path below, completely untouched)
  // key their live listing by ItemID+SKU instead of an offerId, and have
  // no separate group-withdraw REST resource -- ending the ItemID ends
  // the whole group at once, same semantics as withdrawEbayOfferGroup.
  if(row.data.ebayApiSystem==='trading'){
    if(siblingStillLive)await deps.ebayReviseVariationQuantityTrading(ebayToken,row.data.ebayListingId,row.data.ebaySku,0);
    else {await deps.endEbayListingTrading(ebayToken,groupKey);endedGroups.add(groupKey);}
    return;
  }
  if(siblingStillLive)await deps.ebayReviseOfferQuantity(env,ebayToken,row.data.ebayOfferId,0);
  else {await deps.withdrawEbayOfferGroup(env,ebayToken,groupKey);endedGroups.add(groupKey);}
}

async function adminEndFocEbayListings(request,env,deps){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method!=='POST')return deps.json({ok:false,error:'POST only'},405);
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const storeId=text(body.storeId,80);const cycleId=text(body.cycleId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;
  if(!cycleId)return deps.json({ok:false,error:'cycleId is required'},400);
  // Optional allow-list: end only these specific covers' listings, so the
  // dealer can choose to keep some presales running past this action
  // instead of it always being every live listing in the cycle at once.
  // Omitted entirely (not just empty), it falls back to "end everything
  // still live" -- the original behavior.
  const focSkuIds=Array.isArray(body.focSkuIds)?new Set(body.focSkuIds.map(String)):null;
  const presaleRows=await focPresaleRows(db,storeId,'presale');
  const toWithdraw=(presaleRows||[]).filter(row=>{
    const d=row.data||{};
    // Same Trading-API-listing recognition as the auto-withdrawal sweep in
    // adminPrhSubmission above -- a Trading-built row's ebayOfferId is
    // always empty, so without this OR the manual bulk-end tool silently
    // does nothing for any listing built via the new Trading API path.
    const hasLiveEbayListing=d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku);
    if(!(d.source==='foc_presale'&&d.focCycleId===cycleId&&hasLiveEbayListing&&Number(d.qty??d.quantity??0)>0))return false;
    return focSkuIds?focSkuIds.has(String(d.focSkuId)):true;
  });
  if(!toWithdraw.length)return deps.json({ok:true,endedCount:0,failedCount:0});
  if(!deps.getEbayUserAccessToken||!deps.withdrawEbayOffer)return deps.json({ok:false,error:'eBay is not configured for this store'},503);
  let ebayToken='';
  try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(e){return deps.json({ok:false,error:'Could not get an eBay access token: '+e.message},502);}
  if(!ebayToken)return deps.json({ok:false,error:'eBay is not connected for this store'},503);
  let endedCount=0;const errors=[];
  const withdrawingIds=new Set(toWithdraw.map(r=>r.id));const endedGroups=new Set();
  for(const row of toWithdraw){
    try{
      await withdrawFocPresaleRow(env,deps,ebayToken,row,presaleRows,withdrawingIds,endedGroups);
      if(row.data.ebayVolumeDiscountPromotionId&&deps.endEbayVolumeDiscount){
        try{await deps.endEbayVolumeDiscount(env,ebayToken,row.data.ebayVolumeDiscountPromotionId);}catch(_){}
      }
      // Same fix as the auto-withdrawal sweep in adminPrhSubmission: pin
      // originalQty down to what had genuinely sold before ending this
      // listing, so ebayPresoldBySku doesn't later read the withdrawn,
      // never-sold remainder as sold-out demand.
      const alreadySoldBeforeWithdraw=Math.max(0,Number(row.data.focPresaleOriginalQty||0)-Number(row.data.qty??row.data.quantity??0));
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,qty:0,quantity:0,focPresaleOriginalQty:alreadySoldBeforeWithdraw,ebayWithdrawnAt:new Date().toISOString(),ebayWithdrawnReason:'manual_bulk_end'}})});
      endedCount++;
    }catch(e){
      console.error('FOC bulk eBay end: could not withdraw listing',row.id,e);
      errors.push({title:row.data.title||row.id,error:e.message});
    }
  }
  return deps.json({ok:true,endedCount,failedCount:errors.length,errors});
}

// Store, 2026-10-27: "I want them ended if they cant buy it ... if I do in
// the future I can list it again." A presale that sold every copy it listed
// stayed Active on eBay at "0 available" (eBay's out-of-stock option keeps
// a sold-out Good 'Til Cancelled listing up). Every 6 hours, after the eBay order
// sync: every presale listing with nothing left is ended. A cover on a
// multi-cover listing waits until every cover on it is sold out -- the
// others are still for sale. The row keeps its sold count
// (focPresaleOriginalQty), so the buyers' copies are still held at receiving.
export function soldOutPresaleListings(rows=[]){
  const live=r=>{const d=r.data||{};return d.source==='foc_presale'&&!d.ebayWithdrawnAt&&!!(d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku));};
  const left=r=>Number(r.data.qty??r.data.quantity??0);
  const listings=new Map();
  for(const row of rows.filter(live)){
    const d=row.data,key=d.ebayInventoryItemGroupKey?'group:'+d.ebayInventoryItemGroupKey:d.ebayApiSystem==='trading'?'item:'+d.ebayListingId:'offer:'+d.ebayOfferId;
    if(!listings.has(key))listings.set(key,[]);
    listings.get(key).push(row);
  }
  return [...listings.values()].filter(group=>group.every(r=>left(r)<=0));
}
async function endSoldOutFocPresales(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;
  const storeId=text(limited.data?.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const listings=soldOutPresaleListings(await focPresaleRows(db,storeId,'presale'));
  if(!listings.length)return deps.json({ok:true,ended:[],failed:[]});
  let token='';try{token=await deps.getEbayUserAccessToken(env);}catch(_){}
  if(!token)return deps.json({ok:false,needsToken:true,error:'Connect eBay first'},401);
  const ended=[],failed=[];
  for(const rows of listings){
    const d=rows[0].data,name=String(d.name||d.title||rows[0].id).replace(/\s*-\s*PRESALE\s*$/i,'');
    try{
      if(d.ebayApiSystem==='trading')await deps.endEbayListingTrading(token,d.ebayListingId);
      else if(d.ebayInventoryItemGroupKey)await deps.withdrawEbayOfferGroup(env,token,d.ebayInventoryItemGroupKey);
      else await deps.withdrawEbayOffer(env,token,d.ebayOfferId);
    }catch(e){
      // Already off eBay (ended by hand, or eBay ended it): just record it,
      // or this run would retry it every hour.
      if(!/already (been )?(ended|closed|withdrawn)|has been closed|not (in a )?published|not (currently )?(active|available)/i.test(String(e.message))){failed.push({listingId:d.ebayListingId||'',name,error:e.message});continue;}
    }
    for(const row of rows){
      if(row.data.ebayVolumeDiscountPromotionId&&deps.endEbayVolumeDiscount){try{await deps.endEbayVolumeDiscount(env,token,row.data.ebayVolumeDiscountPromotionId);}catch(_){}}
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,qty:0,quantity:0,ebayWithdrawnAt:new Date().toISOString(),ebayWithdrawnReason:'sold_out'}})});
    }
    ended.push({listingId:d.ebayListingId||'',name,covers:rows.length});
  }
  return deps.json({ok:true,ended,failed});
}

// Store report: an eBay presale listing for a cover that never got
// ordered stayed live indefinitely ("we didn't order any Shredder #13 --
// why is it still presale?"). Both the PRH cart import's auto-sweep
// (syncFocEbayListingsToOrder) and the manual END REMAINING EBAY LISTINGS
// button (adminEndFocEbayListings above) are deliberately scoped to
// whichever cycle is currently OPEN in the dashboard -- neither one has
// ever looked at a listing tied to an older, already-closed cycle, even
// one that predates this whole reconciliation feature. This scans every
// live FOC presale listing across EVERY cycle (not just the open one) and
// cross-checks each against that cycle's own locked PRH order
// (foc_prh_submissions.line_items, the same finalQty snapshot
// syncFocEbayListingsToOrder already trusts) to surface the ones nothing
// was actually ordered for, in one place, instead of requiring someone to
// reopen every old cycle by hand to find them.
async function adminScanOrphanedEbayListings(request,env,deps,url){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const {data:cycles}=await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&select=id,foc_date,status,customer_cutoff_at,cart_uploaded_at&order=foc_date.desc&limit=500`);
  const cycleById=new Map((cycles||[]).map(c=>[c.id,c]));
  const presaleRows=await focPresaleRows(db,storeId,'presale');
  const live=(presaleRows||[]).filter(row=>{
    const d=row.data||{};
    const hasLiveEbayListing=d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku);
    return (d.source==='foc_presale'||d.source==='foc_presale_bundle')&&d.focCycleId&&hasLiveEbayListing&&Number(d.qty??d.quantity??0)>0;
  });
  // Only cycles that are NOT the currently-open one -- a live listing in
  // the open cycle is already fully covered by the existing per-cycle
  // tools above, so it's not an orphan, just business as usual.
  const closedCycleIds=[...new Set(live.map(row=>row.data.focCycleId))].filter(id=>{const c=cycleById.get(id);return !c||!cycleOpen(c);});
  if(!closedCycleIds.length)return deps.json({ok:true,cycles:[],orphanedCount:0});
  const {data:submissions}=await db(`foc_prh_submissions?store_id=eq.${encodeURIComponent(storeId)}&cycle_id=in.(${closedCycleIds.map(id=>encodeURIComponent(id)).join(',')})&select=cycle_id,line_items,submitted_at`);
  const submissionByCycle=new Map((submissions||[]).map(s=>[s.cycle_id,s]));
  const groups=new Map();
  for(const row of live){
    const d=row.data;const cycleId=d.focCycleId;
    if(!closedCycleIds.includes(cycleId))continue;
    const sub=submissionByCycle.get(cycleId);
    const isBundle=d.source==='foc_presale_bundle';
    // 'unknown' (no submission on file for this cycle at all -- it closed
    // without ever running SUBMIT PRH ORDER) can't be definitively called
    // ordered or not from data alone, so it's surfaced but never
    // auto-selected for the bulk end action below; 'ordered'/'orphaned'
    // are both decided directly from the locked order snapshot, the same
    // ground truth syncFocEbayListingsToOrder already trusts.
    let reason='unknown',orderedFinalQty=null;
    if(sub){
      const lineItems=sub.line_items||[];
      if(isBundle){
        const bundleSkuIds=Array.isArray(d.focBundleSkuIds)?d.focBundleSkuIds:[];
        reason=lineItems.some(li=>bundleSkuIds.includes(li.skuId)&&Number(li.finalQty||0)>0)?'ordered':'orphaned';
      }else{
        const li=lineItems.find(x=>x.skuId===d.focSkuId);
        orderedFinalQty=li?Number(li.finalQty||0):0;
        reason=orderedFinalQty>0?'ordered':'orphaned';
      }
    }
    if(!groups.has(cycleId))groups.set(cycleId,[]);
    groups.get(cycleId).push({rowId:row.id,title:d.title||'',isBundle,focSkuId:d.focSkuId||null,qty:Number(d.qty??d.quantity??0),reason,orderedFinalQty});
  }
  const result=[...groups.entries()].map(([cycleId,listings])=>{
    const cycle=cycleById.get(cycleId);const sub=submissionByCycle.get(cycleId);
    return {cycleId,focDate:cycle?.foc_date||null,cycleStatus:cycle?.status||'unknown',hasSubmission:!!sub,submittedAt:sub?.submitted_at||null,listings};
  }).sort((a,b)=>String(b.focDate||'').localeCompare(String(a.focDate||'')));
  const orphanedCount=result.reduce((sum,c)=>sum+c.listings.filter(l=>l.reason==='orphaned').length,0);
  return deps.json({ok:true,cycles:result,orphanedCount});
}

// One-click end for whatever the dealer selected off the scan above --
// deliberately keyed by explicit inventory_items row ids (not a cycle +
// allow-list, like adminEndFocEbayListings) since these rows already span
// many different cycles and the dealer has already reviewed each one's
// reason on the scan screen before confirming.
async function adminEndOrphanedEbayListings(request,env,deps){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method!=='POST')return deps.json({ok:false,error:'POST only'},405);
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;
  const rowIds=Array.isArray(body.rowIds)?[...new Set(body.rowIds.map(String))].slice(0,500):[];
  if(!rowIds.length)return deps.json({ok:false,error:'rowIds is required'},400);
  const allPresaleRows=await focPresaleRows(db,storeId,'presale');
  const toWithdraw=(allPresaleRows||[]).filter(row=>rowIds.includes(row.id));
  if(!toWithdraw.length)return deps.json({ok:true,endedCount:0,failedCount:0});
  if(!deps.getEbayUserAccessToken||!deps.withdrawEbayOffer)return deps.json({ok:false,error:'eBay is not configured for this store'},503);
  let ebayToken='';
  try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(e){return deps.json({ok:false,error:'Could not get an eBay access token: '+e.message},502);}
  if(!ebayToken)return deps.json({ok:false,error:'eBay is not connected for this store'},503);
  let endedCount=0;const errors=[];
  const withdrawingIds=new Set(toWithdraw.map(r=>r.id));const endedGroups=new Set();
  for(const row of toWithdraw){
    try{
      await withdrawFocPresaleRow(env,deps,ebayToken,row,allPresaleRows,withdrawingIds,endedGroups);
      const alreadySoldBeforeWithdraw=Math.max(0,Number(row.data.focPresaleOriginalQty||0)-Number(row.data.qty??row.data.quantity??0));
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...row.data,qty:0,quantity:0,focPresaleOriginalQty:alreadySoldBeforeWithdraw,ebayWithdrawnAt:new Date().toISOString(),ebayWithdrawnReason:'orphaned_cycle_cleanup'}})});
      endedCount++;
    }catch(e){
      console.error('FOC orphaned eBay listing cleanup: could not withdraw listing',row.id,e);
      errors.push({title:row.data.title||row.id,error:e.message});
    }
  }
  return deps.json({ok:true,endedCount,failedCount:errors.length,errors});
}

async function adminCycle(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method==='GET'){
    const cycleId=text(url.searchParams.get('cycle_id'),80);
    if(cycleId){const catalog=await loadCatalog(db,storeId,cycleId,true,env,deps);return catalog?deps.json({ok:true,...catalog}):deps.json({ok:false,error:'FOC cycle not found'},404);}
    const {data:cycles}=await db(`foc_cycles?store_id=eq.${encodeURIComponent(storeId)}&select=${catalogCycleSelect()}&order=foc_date.desc&limit=100`);return deps.json({ok:true,cycles:(cycles||[]).map(cycle=>({...cycle,isOpen:cycleOpen(cycle)}))});
  }
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;const body=limited.data||{};
  const cycleId=text(body.cycleId,80);if(!cycleId)return deps.json({ok:false,error:'cycleId is required'},400);
  const patch={};if(['open','closed','archived'].includes(body.status))patch.status=body.status;if(['pay_now','reserve','both'].includes(body.preorderMode))patch.preorder_mode=body.preorderMode;if(body.customerCutoffAt&&Number.isFinite(Date.parse(body.customerCutoffAt)))patch.customer_cutoff_at=new Date(body.customerCutoffAt).toISOString();
  const {data:cycles}=await db(`foc_cycles?id=eq.${cycleId}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});return deps.json({ok:true,cycle:cycles?.[0]});
}

async function adminSku(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;const body=limited.data||{};const storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  // Bulk website-visibility toggle -- a weekly Lunar/PRH import can be
  // hundreds of covers, and flipping "SHOW TO CUSTOMERS" one at a time
  // (the only option before this) doesn't scale. Deliberately narrow: only
  // customer_enabled is bulk-editable, since price/quantity/heat are
  // per-cover judgment calls that shouldn't have a "set them all at once"
  // button.
  const skuIds=Array.isArray(body.skuIds)?body.skuIds.filter(id=>/^[0-9a-f-]{36}$/i.test(id)).slice(0,500):null;
  if(skuIds&&skuIds.length){
    if(body.customerEnabled===undefined)return deps.json({ok:false,error:'customerEnabled is required for a bulk update'},400);
    const {data:rows}=await db(`comic_skus?id=${inFilter(skuIds)}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({customer_enabled:!!body.customerEnabled})});
    return deps.json({ok:true,updated:(rows||[]).length});
  }
  const skuId=text(body.skuId,80),familyId=text(body.familyId,80);
  if(familyId){const patch={};if(body.heat===null||Number(body.heat)>=1&&Number(body.heat)<=5)patch.heat=body.heat===null?null:Number(body.heat);if(body.heatCategory===null||['dont_sleep','sleeper_watch','solid_stock','special_order','pass'].includes(body.heatCategory))patch.heat_category=body.heatCategory;if(body.adminNote!==undefined)patch.admin_note=text(body.adminNote,4000)||null;const {data:rows}=await db(`comic_title_families?id=eq.${familyId}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});return deps.json({ok:true,family:rows?.[0]});}
  if(!skuId)return deps.json({ok:false,error:'skuId or familyId is required'},400);
  const patch={};if(body.storeQuantity!==undefined)patch.store_quantity=Math.max(0,Math.min(10000,Number(body.storeQuantity)||0));if(body.securedQuantity!==undefined)patch.secured_quantity=Math.max(0,Math.min(1000,Number(body.securedQuantity)||0));if(body.customerPrice!==undefined)patch.customer_price_cents=Math.max(0,Math.round(Number(body.customerPrice)*100));if(body.customerEnabled!==undefined)patch.customer_enabled=!!body.customerEnabled;if(body.qualificationOverrideTotal===null||body.qualificationOverrideTotal!==undefined)patch.qualification_override_total=body.qualificationOverrideTotal===null?null:Math.max(0,Number(body.qualificationOverrideTotal)||0);if(body.qualificationNote!==undefined)patch.qualification_note=text(body.qualificationNote,2000)||null;if(body.safetyStockQty!==undefined)patch.safety_stock_qty=Math.max(0,Math.min(1000,Number(body.safetyStockQty)||0));
  // Manual cover-art fallback -- Lunar's FOC feed supplies no cover-image
  // column at all (unlike PRH's CoverLink), and this was previously a
  // write-once field set only at import time with no way to fix it after.
  // Staff can paste a URL grabbed from the publisher's own solicitation
  // page or Lunar's account portal. Empty clears it; anything else must be
  // a real https image URL, not an arbitrary string.
  if(body.coverImageUrl!==undefined){
    const url=text(body.coverImageUrl,2000);
    if(url&&!/^https:\/\//i.test(url))return deps.json({ok:false,error:'Cover image URL must start with https://'},400);
    patch.cover_image_url=url;
  }
  // DON'T LIST ON EBAY (store, 2026-12-15): a cover ordered for the store
  // owner or for someone who hasn't paid stays off eBay -- the cart upload
  // and MATCH EBAY TO ORDER take it off if it's already up.
  if(body.noEbay!==undefined){
    const {data:cur}=await db(`comic_skus?id=eq.${skuId}&store_id=eq.${encodeURIComponent(storeId)}&select=flags`);
    const flags={...((cur&&cur[0]&&cur[0].flags)||{})};
    if(body.noEbay)flags.noEbay=true;else delete flags.noEbay;
    patch.flags=flags;
  }
  const {data:rows}=await db(`comic_skus?id=eq.${skuId}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});return deps.json({ok:true,sku:rows?.[0]});
}

// Turns a physically-arrived FOC shipment into real inventory. Deliberately
// the ONLY place comic_skus ever become inventory_items -- importing a PRH
// file creates catalog rows for hundreds of covers a store will never
// actually order, and even placing the distributor order (exportPrh) is not
// proof the books arrive (short-ships, delays, and cancellations are routine
// in comics distribution). Creating inventory at either of those earlier
// points would give the store phantom stock for books it may never receive.
// Copies that match a paid customer preorder are reserved for that customer
// first (oldest order first) rather than being sold off the shelf twice.
// The comic's own details from the FOC catalog, saved on the inventory row
// a received copy becomes -- same shape (focComicDetail) as the worker's
// focPresaleComicDetail and Metron's comicMetadata, which the storefront,
// item pages, eBay and Whatnot descriptions all read. The cover row's own
// credits win; the title family fills in what the cover row doesn't carry.
export function focReceivedInventoryFields(sku,family){
  const detail=focReceivedComicDetail(sku,family);
  const release=detail.storeDate?String(detail.storeDate).slice(0,10):'';
  return {
    focComicDetail:detail,
    series:detail.seriesName,issue:detail.number,variant:sku?.variant_label||'',isbn:sku?.isbn||'',
    onSaleDate:release,release_date:release,year:release.slice(0,4),
  };
}
export function focReceivedComicDetail(sku,family){
  const s=sku||{},f=family||{};
  const names=value=>String(value||'').split(/\s*(?:,|;|&| and )\s*/i).map(n=>n.trim()).filter(Boolean);
  return {
    source:'foc',description:String(s.description||f.description||'').trim(),
    writers:names(s.writer||f.writer),artists:names(s.interior_artist||f.interior_artist),coverArtists:names(s.cover_artist),
    publisher:s.publisher||f.publisher||'',imprint:s.imprint||f.imprint||'',
    seriesName:f.series_name||'',number:f.issue_number||'',storeDate:s.on_sale_date||f.on_sale_date||'',upc:s.upc||'',
    ...(Number(s.msrp_cents)>0?{coverPrice:Number(s.msrp_cents)/100}:{}),
  };
}

// "Sean Vanoverbeke" -> "Sean V." for a hold label on the bag.
// Pull-list customers get the regular cover (Cover A) of each new issue:
// not a ratio/incentive cover, not a lettered variant.
export function isPullListCover(sku={}){
  if(sku.is_incentive)return false;
  const label=String(sku.variant_label||'').trim(),title=String(sku.title||'');
  if(/\b(?:cvr|cover)\s+a\b/i.test(label)||(!/\b(?:cvr|cover)\s+[b-z]\b/i.test(label)&&/\b(?:cvr|cover)\s+a\b/i.test(title)))return true;
  if(/\b(?:cvr|cover)\s+[a-z]\b|\b(?:var|variant|virgin|foil|incentive)\b|\d+\s*:\s*\d+/i.test(title+' '+label))return false;
  return !label||/^(?:cover|regular|main|standard)$/i.test(label);
}
export function pullListSeriesKey(family={}){return comicSeriesKey({series:family.series_name||String(family.title||'').replace(/#.*$/,'')});}
// Store ask: "the FOC should tell me what books I need to order for the
// pull lists." Each title in the week whose series someone subscribes to,
// with the cover they get (the same Cover A receiving sets aside) and who.
export function pullListNeeds({skus=[],families=[],subs=[]}={}){
  const bySeries=new Map();
  for(const sub of subs){const k=comicSeriesKey({series:sub.series?.title});if(!k)continue;const list=bySeries.get(k)||[];list.push(text(sub.customer_name||sub.customer?.name,120)||'Pull-list customer');bySeries.set(k,list);}
  const needs=[];
  for(const f of families){
    const names=bySeries.get(pullListSeriesKey(f));if(!names)continue;
    const own=skus.filter(s=>s.family_id===f.id);
    const cover=own.find(isPullListCover)||own.find(s=>!s.is_incentive);if(!cover)continue;
    needs.push({familyId:f.id,title:text(f.title,200),skuId:cover.id,coverLabel:text(cover.variant_label,120)||'Cover A',guessed:!own.some(isPullListCover),subscribers:names});
  }
  return needs.sort((a,b)=>b.subscribers.length-a.subscribers.length||a.title.localeCompare(b.title));
}
// Store ask: a heads-up when a pull-list series hasn't been on a FOC file
// for a while -- tell the customer, or check whether the series ended.
// Measured against the newest FOC week imported, not today, so a gap in
// importing doesn't flag everything.
export function pullListQuiet({subs=[],families=[],cycles=[],quietDays=42}={}){
  const focByCycle=new Map(cycles.map(c=>[c.id,String(c.foc_date||'').slice(0,10)]));
  const latest=[...focByCycle.values()].filter(Boolean).sort().pop()||'';
  if(!latest)return [];
  const lastSeen=new Map();
  for(const f of families){const k=pullListSeriesKey(f),d=focByCycle.get(f.cycle_id)||'';if(k&&d&&d>(lastSeen.get(k)||''))lastSeen.set(k,d);}
  const bySeries=new Map();
  for(const sub of subs){const k=comicSeriesKey({series:sub.series?.title});if(!k)continue;const e=bySeries.get(k)||{title:text(sub.series?.title,160),subscribers:0};e.subscribers++;bySeries.set(k,e);}
  const cut=new Date(Date.parse(latest+'T00:00:00Z')-quietDays*864e5).toISOString().slice(0,10);
  return [...bySeries.entries()].map(([k,e])=>({...e,lastFoc:lastSeen.get(k)||''})).filter(e=>!e.lastFoc||e.lastFoc<cut)
    .sort((a,b)=>b.subscribers-a.subscribers||(a.lastFoc?0:1)-(b.lastFoc?0:1)||String(a.lastFoc).localeCompare(String(b.lastFoc))||a.title.localeCompare(b.title));
}
async function adminPullListNeeds(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80),cycleId=text(url.searchParams.get('cycle_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(!UUID_RE.test(cycleId))return deps.json({ok:false,error:'cycle_id required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options),s=encodeURIComponent(storeId);
  const {data:subs}=await db(`pull_list_subscriptions?store_id=eq.${s}&active=eq.true&select=id,customer_name,created_at,series:pull_list_series(title),customer:customers(name)&order=created_at.asc&limit=5000`);
  if(!(subs||[]).length)return deps.json({ok:true,needs:[],subscribers:0});
  const {data:skus}=await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${s}&select=id,family_id,title,variant_label,is_incentive&limit=5000`);
  const familyIds=[...new Set((skus||[]).map(k=>k.family_id).filter(Boolean))];
  let families=[];
  for(let i=0;i<familyIds.length;i+=150){const {data}=await db(`comic_title_families?id=${inFilter(familyIds.slice(i,i+150))}&select=id,title,series_name`);families=families.concat(data||[]);}
  // Every FOC week's titles, for when each subscribed series last showed up.
  let quiet=[];
  try{
    const {data:cycles}=await db(`foc_cycles?store_id=eq.${s}&select=id,foc_date&limit=1000`);
    let all=[];
    for(let page=0;page<20;page++){const {data}=await db(`comic_title_families?store_id=eq.${s}&select=cycle_id,title,series_name&order=id.asc&limit=1000&offset=${page*1000}`);all=all.concat(data||[]);if((data||[]).length<1000)break;}
    quiet=pullListQuiet({subs:subs||[],families:all,cycles:cycles||[]});
  }catch(e){console.error('pull-list quiet series check failed',e);}
  return deps.json({ok:true,needs:pullListNeeds({skus:skus||[],families,subs:subs||[]}),quiet,subscribers:subs.length});
}
// Store ask: a weekly check of our live eBay presale prices against what
// other sellers ask -- flag only, never change a price. Under 70% or over
// 150% of the other sellers' typical ask (needs at least 2 of them).
export function priceWatchFlag(ours,{median=0,count=0}={}){
  ours=Number(ours||0);median=Number(median||0);count=Number(count||0);
  if(!(ours>0)||count<2||!(median>0))return {flag:'',ratio:0};
  const ratio=Math.round(ours/median*100)/100;
  return {flag:ratio<0.7?'under':ratio>1.5?'over':'',ratio};
}
// A price to consider: the other sellers' typical ask, ending in .99.
export function priceWatchSuggest(median){median=Number(median||0);return median>0?Math.max(0.99,Math.round(median)-0.01):null;}
// Store, 2026-12-25 ("a little confusing on what I should change"): each
// flag says yours, theirs (range and typical), what to change it to, which
// way, and the search it was compared with -- biggest gaps first.
export function priceWatchLines(flags=[],max=10){
  const money=n=>'$'+Number(n||0).toFixed(2),far=x=>Math.abs(Math.log(Number(x.ratio)||1));
  const sorted=flags.slice().sort((a,b)=>far(b)-far(a));
  return sorted.slice(0,max).flatMap(x=>{const sug=x.suggest??priceWatchSuggest(x.median);
    return [`- ${x.name}`,
      `    yours ${money(x.ours)} | others ${x.low!=null&&x.high!=null&&x.low!==x.high?money(x.low)+'-'+money(x.high)+', ':''}typically ${money(x.median)} (${x.count} listing${x.count===1?'':'s'})`,
      `    -> ${x.flag==='under'?'RAISE':'LOWER'} to about ${money(sug)}${x.query?'   (compared with eBay search "'+x.query+'")':''}`];})
    .concat(sorted.length>max?['  ...and '+(sorted.length-max)+' more in the dashboard']:[]);
}
// Store ask: one email before each FOC cutoff with what needs doing.
export function focDigestEmail({cycle={},today='',pullShort=[],needPrice=[],noArt=[],notOnEbay=0,queued=0,queue={},activity=[],priceFlags=[]}={}){
  const dist=cycle.distributor||'PRH',foc=String(cycle.foc_date||'').slice(0,10);
  const days=today&&foc?Math.round((Date.parse(foc+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5):null;
  const when=days===0?'today':days===1?'tomorrow':days!=null?'in '+days+' days':'';
  const L=[],list=(items,f,max=15)=>items.slice(0,max).map(f).concat(items.length>max?['  ...and '+(items.length-max)+' more']:[]);
  L.push(`${dist} FOC ${foc}${when?' -- '+when:''}.`,'');
  if(pullShort.length)L.push(`PULL LISTS SHORT (${pullShort.length}) -- order more before FOC:`,...list(pullShort,x=>`- ${x.title} ${x.coverLabel}: ${x.subscribers} on pull list, ordering ${x.store}${x.ebay?' ('+x.ebay+' sold on eBay)':''} -> ${x.short} short`),'');
  else L.push('Pull lists: covered.','');
  if(needPrice.length)L.push(`NEEDS YOUR PRICE (${needPrice.length}):`,...list(needPrice,x=>'- '+x),'');
  if(noArt.length)L.push(`NO COVER ART YET (${noArt.length}) -- multi-cover listings use the coming-soon picture until it arrives:`,...list(noArt,x=>'- '+x,10),'');
  L.push(`eBay: ${notOnEbay} ordered cover${notOnEbay===1?'':'s'} not listed yet${queued?', '+queued+' of them queued to list themselves':''}.`);
  if(queue.waiting)L.push(`Auto-list queue: ${queue.waiting} waiting${queue.next?', next on '+queue.next:''}.`);
  L.push('');
  if(activity.length)L.push('SINCE THE LAST EMAIL:',...list(activity,a=>'- '+a,20),'');
  if(priceFlags.length)L.push(`PRICE WATCH (${priceFlags.length}) -- your live eBay presales priced far from other sellers' copies of the same cover.`,
    'Nothing was changed. To change one: Dashboard -> Inventory -> SYNC PRICES -> PRESALE PRICE WATCH, check the price, tap APPLY TO EBAY.',...priceWatchLines(priceFlags,10),'');
  L.push('Open the dashboard: FOC -> this week -> FINAL FOC REVIEW / LIST WEEK ON EBAY.');
  const n=pullShort.length+needPrice.length;
  return {subject:`${dist} FOC ${foc}${when?' ('+when+')':''}: ${n?n+' thing'+(n===1?'':'s')+' to do':'ready'}${priceFlags.length?' · '+priceFlags.length+' price flag'+(priceFlags.length===1?'':'s'):''}`,body:L.join('\n')};
}
export function shortCustomerName(name){
  const parts=String(name||'').trim().split(/\s+/).filter(Boolean);
  if(!parts.length)return '';
  return parts.length===1?parts[0]:parts[0]+' '+parts[parts.length-1][0].toUpperCase()+'.';
}
// Every FOC presale row of the store (eBay presale listings and bundles).
async function focPresaleRows(db,storeId,status='presale,sold,in_stock'){
  const rows=[];
  for(let offset=0;offset<20000;offset+=1000){
    const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=in.(foc_presale,foc_presale_bundle)&status=in.(${status})&select=id,status,data&order=id.asc&limit=1000&offset=${offset}`);
    rows.push(...(data||[]));
    if(!data||data.length<1000)break;
  }
  return rows;
}
// PRESALE STOCK CHECK -- finds the damage from receiving switching presales
// to in stock too early (fixed above) and offers the repair:
//   early:   a presale switched to in stock whose book never came in -- goes
//            back to presale (here and on eBay).
//   doubles: a presale switched to in stock AND a received row for the same
//            cover -- the same copies counted twice (Sonic x Godzilla #3
//            Cover A showed 8 + 8 for 8 books). The received count is what's
//            really here; the eBay listing keeps what it can sell.
//   review:  anything it can't safely work out alone.
export function presaleStockCheck({presaleRows=[],receiveRows=[],skus=[],soldSince=new Map(),today=new Date().toISOString().slice(0,10)}={}){
  const skuById=new Map(skus.map(s=>[String(s.id),s]));
  const receivedBySku=new Map();
  for(const r of receiveRows){const k=String(r.data?.focSkuId||'');if(!k)continue;const list=receivedBySku.get(k)||[];list.push(r);receivedBySku.set(k,list);}
  const converted=presaleRows.filter(r=>r.status==='in_stock'&&r.data?.source==='foc_presale'&&r.data?.ebayPresaleConverted===true&&r.data?.focSkuId);
  const bySku=new Map();
  for(const r of converted){const list=bySku.get(r.data.focSkuId)||[];list.push(r);bySku.set(r.data.focSkuId,list);}
  const early=[],doubles=[],review=[];
  const label=r=>stripPresaleName(r.data?.name||'');
  for(const [skuId,rows] of bySku){
    const sku=skuById.get(skuId)||{};
    const onSale=String(rows[0].data.onSaleDate||sku.on_sale_date||'').slice(0,10);
    const received=receivedBySku.get(skuId)||[];
    if(rows.length>1){review.push({skuId,name:label(rows[0]),reason:rows.length+' eBay presale listings for this one cover -- '+rows.map(r=>Number(r.data.qty??r.data.quantity??0)+' left of '+Number(r.data.focPresaleOriginalQty||0)).join(', ')+'; '+received.reduce((a,r)=>a+Number(r.data.qty??r.data.quantity??0),0)+' received. Check the listings on eBay by hand.'});continue;}
    const p=rows[0],pQty=Number(p.data.qty??p.data.quantity??0);
    if(!received.length){
      if(p.data.focReceivedAt)continue;
      const ordered=Number(sku.store_quantity||0);
      early.push({rowId:p.id,skuId,name:label(p),onSaleDate:onSale,qty:pQty,ordered,released:!!onSale&&onSale<=today,
        reason:(onSale&&onSale>today?'comes out '+onSale+' -- ':'')+'switched to in stock but nothing was received',
        listedMoreThanOrdered:pQty>ordered});
      continue;
    }
    if(received.length>1){review.push({skuId,name:label(p),reason:received.length+' received rows plus the eBay presale row -- check the counts by hand.'});continue;}
    const r=received[0],rQty=Number(r.data.qty??r.data.quantity??0);
    // Receiving made the received row hold every copy that came in, so its
    // count (less anything sold off it since) is what's here -- minus copies
    // sold off the switched presale row since, which came out of the same books.
    const soldOffPresale=soldSince.get(p.id)||0;
    const real=Math.max(0,rQty-soldOffPresale);
    const fix=real>=pQty?{presaleQty:pQty,receivedQty:real-pQty}:{presaleQty:real,receivedQty:0};
    doubles.push({presaleRowId:p.id,receivedRowId:r.id,skuId,name:label(p),shows:pQty+rQty,real,presaleQty:pQty,receivedQty:rQty,fix,soldOffPresale});
  }
  return {early,doubles,review};
}
function stripPresaleName(name){return String(name||'').replace(/\s*-\s*PRESALE\s*$/i,'').trim();}
async function presaleStockFacts(db,storeId){
  const s=encodeURIComponent(storeId);
  const presaleRows=(await focPresaleRows(db,storeId,'in_stock')).filter(r=>r.data?.ebayPresaleConverted===true);
  const skuIds=[...new Set(presaleRows.map(r=>r.data?.focSkuId).filter(id=>UUID_RE.test(String(id||''))))];
  const receiveRows=[],skus=[];
  for(let i=0;i<skuIds.length;i+=100){
    const ids=skuIds.slice(i,i+100);
    const [{data:rec},{data:sk}]=await Promise.all([
      db(`inventory_items?store_id=eq.${s}&data->>source=eq.foc_receive&status=eq.in_stock&data->>focSkuId=in.(${ids.join(',')})&select=id,status,created_at,data`),
      db(`comic_skus?id=${inFilter(ids)}&select=id,store_quantity,on_sale_date,title,variant_label`),
    ]);
    receiveRows.push(...(rec||[]));skus.push(...(sk||[]));
  }
  // Copies sold off a switched presale row since it was switched.
  const soldSince=new Map();
  const ids=presaleRows.map(r=>r.id);
  const since=presaleRows.map(r=>r.data?.ebayConvertedAt).filter(Boolean).sort()[0]||new Date().toISOString();
  for(let i=0;i<ids.length;i+=100){
    const {data:lines}=await db(`pos_sale_lines?store_id=eq.${s}&item_id=${inFilter(ids.slice(i,i+100))}&created_at=gte.${encodeURIComponent(since)}&select=item_id,quantity`);
    for(const l of lines||[])soldSince.set(l.item_id,(soldSince.get(l.item_id)||0)+Math.max(1,Number(l.quantity||1)));
  }
  return {presaleRows,receiveRows,skus,soldSince};
}
// Store ask: "I need an easier way to re-price and change things for eBay
// here in FOC." Changes a cover's live eBay presale price and/or how many
// are still available -- on eBay first, then on the presale row (keeping
// what already sold, so presold counts and the PRH order stay right).
export function presaleEditPatch(d={},status,{price,available}={}){
  const oldQty=Number(d.qty??d.quantity??0),orig=Number(d.focPresaleOriginalQty||oldQty);
  const sold=status==='sold'?orig:Math.max(0,orig-oldQty);
  const next={...d};
  if(Number(price)>0){next.salePrice=Math.round(Number(price)*100)/100;next.market=next.salePrice;}
  let nextStatus=status;
  if(available!=null&&available!==''){
    const qty=Math.max(0,Math.floor(Number(available)));
    next.qty=qty;next.quantity=qty;next.focPresaleOriginalQty=sold+qty;
    if(status==='sold'&&qty>0)nextStatus=d.ebayPresaleConverted?'in_stock':'presale';
  }
  next.ebayEditedAt=new Date().toISOString();
  return {status:nextStatus,data:next,sold};
}
async function adminEbayPresaleEdit(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),skuId=text(body.skuId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!UUID_RE.test(skuId))return deps.json({ok:false,error:'skuId required'},400);
  const price=body.price==null||body.price===''?null:Number(body.price);
  const available=body.available==null||body.available===''?null:Number(body.available);
  if(price!=null&&!(price>0&&price<100000))return deps.json({ok:false,error:'Enter a price above $0'},400);
  if(available!=null&&!(Number.isInteger(available)&&available>=0&&available<=1000))return deps.json({ok:false,error:'Available must be a whole number, 0 or more'},400);
  if(price==null&&available==null)return deps.json({ok:false,error:'Nothing to change'},400);
  if(!deps.revisePresaleListing)return deps.json({ok:false,error:'eBay editing is not set up on this Worker'},501);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const rows=(await focPresaleRows(db,storeId)).filter(r=>r.data?.source==='foc_presale'&&r.data?.focSkuId===skuId&&r.data?.ebayListingId&&!r.data?.ebayWithdrawnAt);
  if(!rows.length)return deps.json({ok:false,error:'No live eBay presale listing for this cover'},404);
  if(rows.length>1)return deps.json({ok:false,error:rows.length+' eBay listings for this one cover -- change them on eBay directly'},409);
  const row=rows[0],d=row.data||{};
  let ebayToken='';
  try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(e){return deps.json({ok:false,needsToken:true,error:e.message},401);}
  if(!ebayToken)return deps.json({ok:false,needsToken:true,error:'Connect eBay first'},401);
  try{await deps.revisePresaleListing(env,ebayToken,d,{price,quantity:available});}
  catch(e){return deps.json({ok:false,error:e.message},502);}
  const patch=presaleEditPatch(d,row.status,{price,available});
  await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:patch.status,data:patch.data})});
  // The price watch shows the new price (and drops the flag when it's now close to market) without waiting for its next check.
  if(price!=null&&env.LBA_KV)try{const key='foc-price-watch:'+storeId,rep=await env.LBA_KV.get(key,'json'),it=rep?.items?.[row.id];
    if(it){const f=priceWatchFlag(price,{median:it.median,count:it.count});Object.assign(it,{ours:price,flag:f.flag,ratio:f.ratio,suggest:f.flag?priceWatchSuggest(it.median):null});await env.LBA_KV.put(key,JSON.stringify(rep),{expirationTtl:30*86400});}}catch(_){}
  return deps.json({ok:true,listingId:d.ebayListingId,price:patch.data.salePrice,available:Number(patch.data.qty),sold:patch.sold});
}
// ── eBay listings check ──
// Store ask: "Can you see all my eBay listings?" -- GetMyeBaySelling's
// ActiveList is every live listing on the account (single and multi-cover).
// Compared against the dashboard's rows that think they're live on eBay:
// live on eBay but unknown here, gone from eBay but still "live" here, and
// quantity mismatches.
function xmlTag(xml,tag){const m=String(xml||'').match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+tag+'>'));return m?m[1]:'';}
function xmlText(v){return String(v||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').trim();}
export function parseMyEbaySellingActive(xml){
  const active=xmlTag(xml,'ActiveList');
  const totalPages=Number(xmlTag(xmlTag(active,'PaginationResult'),'TotalNumberOfPages'))||1;
  const items=[];
  for(const m of active.matchAll(/<Item>([\s\S]*?)<\/Item>/g)){
    const raw=m[1];
    const varBlock=xmlTag(raw,'Variations');
    const top=raw.replace(/<Variations>[\s\S]*?<\/Variations>/,'');
    const quantity=Number(xmlTag(top,'Quantity'))||0;
    const sold=Number(xmlTag(xmlTag(top,'SellingStatus'),'QuantitySold'))||0;
    const qa=xmlTag(top,'QuantityAvailable');
    const variations=[...varBlock.matchAll(/<Variation>([\s\S]*?)<\/Variation>/g)].map(v=>{
      const vq=Number(xmlTag(v[1],'Quantity'))||0,vs=Number(xmlTag(xmlTag(v[1],'SellingStatus'),'QuantitySold'))||0;
      return {sku:xmlText(xmlTag(v[1],'SKU')),label:[...v[1].matchAll(/<Value>([\s\S]*?)<\/Value>/g)].map(x=>xmlText(x[1])).join(' / '),quantity:vq,sold:vs,available:Math.max(0,vq-vs),price:Number(xmlTag(v[1],'StartPrice'))||0};
    });
    items.push({itemId:xmlText(xmlTag(top,'ItemID')),title:xmlText(xmlTag(top,'Title')),sku:xmlText(xmlTag(top,'SKU')),
      price:Number(xmlTag(xmlTag(top,'SellingStatus'),'CurrentPrice'))||Number(xmlTag(top,'BuyItNowPrice'))||0,
      quantity,sold,available:qa!==''?Number(qa)||0:Math.max(0,quantity-sold),variations,
      photo:xmlText(xmlTag(xmlTag(top,'PictureDetails'),'GalleryURL')||xmlTag(xmlTag(top,'PictureDetails'),'PictureURL')),
      startTime:xmlText(xmlTag(xmlTag(top,'ListingDetails'),'StartTime')),watchers:Number(xmlTag(top,'WatchCount'))||0});
  }
  return {items,totalPages};
}
const EBAY_LIVE_STATUSES=new Set(['presale','in_stock','listed']);
export function compareEbayListings({active=[],rows=[]}){
  const byId=new Map(active.map(i=>[String(i.itemId),i]));
  const claimed=new Set();
  const goneFromEbay=[],qtyMismatch=[],endedStillCounted=[];let matched=0;
  for(const row of rows){
    const d=row.data||{},id=String(d.ebayListingId||'');
    if(!id||!EBAY_LIVE_STATUSES.has(row.status))continue;
    const presale=d.source==='foc_presale'||d.source==='foc_presale_bundle';
    const dashQty=Number(d.qty??d.quantity??0);
    // An eBay presale placeholder whose listing was ended but still counts
    // copies as stock (store report: Sonic RI 1:15 showed 5, really 1).
    if(d.ebayWithdrawnAt){
      if(presale&&dashQty>0&&!byId.has(id))endedStillCounted.push({rowId:row.id,name:stripPresaleName(d.name||d.title||''),listingId:id,dashQty,sold:Math.max(0,Number(d.focPresaleOriginalQty||0)-dashQty)});
      continue;
    }
    const item=byId.get(id);
    const name=stripPresaleName(d.name||d.title||'');
    if(!item){
      // A sold-out presale listing drops off eBay's active list -- not stale.
      if(presale&&dashQty<=0)continue;
      goneFromEbay.push({rowId:row.id,name,listingId:id,dashQty,presale});continue;
    }
    claimed.add(id);matched++;
    const variation=item.variations.length?item.variations.find(v=>v.sku&&v.sku===d.ebaySku):null;
    if(item.variations.length&&!variation)continue;
    const ebayQty=variation?variation.available:item.available;
    const ebaySold=variation?variation.sold:item.sold;
    if(presale&&ebayQty!==dashQty)qtyMismatch.push({rowId:row.id,name,listingId:id,label:variation?.label||'',dashQty,ebayQty,ebaySold});
  }
  const ebayOnly=active.filter(i=>!claimed.has(String(i.itemId))).map(i=>({listingId:i.itemId,title:i.title,available:i.available,price:i.price,covers:i.variations.length}));
  const listingsPerCover=new Map();
  for(const row of rows){const d=row.data||{};if(d.source!=='foc_presale'||!d.focSkuId||!d.ebayListingId||d.ebayWithdrawnAt||!EBAY_LIVE_STATUSES.has(row.status)||!byId.has(String(d.ebayListingId)))continue;const list=listingsPerCover.get(d.focSkuId)||[];list.push({rowId:row.id,listingId:d.ebayListingId,qty:Number(d.qty??d.quantity??0)});listingsPerCover.set(d.focSkuId,list);}
  const sameCoverTwice=[...listingsPerCover.values()].filter(l=>l.length>1).map(l=>({name:stripPresaleName((rows.find(r=>r.id===l[0].rowId)?.data||{}).name||''),listings:l}));
  return {activeCount:active.length,matched,ebayOnly,goneFromEbay,qtyMismatch,sameCoverTwice,endedStillCounted};
}
// Live eBay listings whose quantity isn't what the dashboard has: each
// listing (or each cover of a multi-cover listing) matched to exactly one
// row. A sold row counts as 0 -- the one-off sold on Whatnot whose eBay
// listing is still up. Store ask: "eBay stock amount should follow what the
// dashboard says we have" (after 247 Comics Spotlight #1 Cover K/L sold more
// on eBay than the dashboard had).
export function ebayQtyOffDashboard({active=[],rows=[]}){
  const byId=new Map(active.map(i=>[String(i.itemId),i]));
  const perListing=new Map();
  for(const row of rows){
    const d=row.data||{},id=String(d.ebayListingId||'');
    if(!id||d.ebayWithdrawnAt||d.source==='foc_presale_bundle'||!byId.has(id))continue;
    const list=perListing.get(id)||[];list.push(row);perListing.set(id,list);
  }
  const off=[];
  for(const [id,list] of perListing){
    const item=byId.get(id);
    for(const row of list){
      const d=row.data||{};let ebayQty,variation=null;
      if(item.variations.length){
        variation=item.variations.find(v=>v.sku&&v.sku===d.ebaySku)||null;
        if(!variation||list.filter(r=>r.data?.ebaySku===d.ebaySku).length>1)continue;
        ebayQty=variation.available;
      }else{
        if(list.length>1)continue;
        ebayQty=item.available;
      }
      const dashQty=row.status==='sold'?0:Math.max(0,Number(d.qty??d.quantity??0));
      if(ebayQty!==dashQty)off.push({rowId:row.id,name:stripPresaleName(d.name||d.title||item.title||''),listingId:id,sku:String(d.ebaySku||''),trading:d.ebayApiSystem==='trading',variation:!!variation,label:variation?.label||'',ebayQty,dashQty,presale:d.source==='foc_presale',offerId:String(d.ebayOfferId||''),raise:dashQty>ebayQty});
    }
  }
  return off;
}
async function ebayListingRows(db,storeId){
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>ebayListingId=not.is.null&status=in.(presale,in_stock,listed)&select=id,status,data`);
  return (data||[]).filter(r=>r.data?.ebayListingId);
}
async function ebayActiveForStore(env,deps){
  if(!deps.ebayMyListings)throw Object.assign(new Error('eBay listing lookup is not set up on this Worker'),{status:501});
  let token='';try{token=await deps.getEbayUserAccessToken(env);}catch(e){throw Object.assign(new Error(e.message),{status:401,needsToken:true});}
  if(!token)throw Object.assign(new Error('Connect eBay first'),{status:401,needsToken:true});
  return {token,active:await deps.ebayMyListings(env,token)};
}
async function adminEbayListingsCheck(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  try{
    const [{active},rows]=await Promise.all([ebayActiveForStore(env,deps),ebayListingRows(db,storeId)]);
    return deps.json({ok:true,...compareEbayListings({active,rows})});
  }catch(e){return deps.json({ok:false,needsToken:!!e.needsToken,error:e.message},e.status||502);}
}
// Rows whose listing isn't live on eBay any more: a presale row's eBay
// quantity goes to 0 (originalQty pinned so nothing reads as sold); a shelf
// item keeps its real stock and just stops counting as listed.
async function adminEbayListingsMarkEnded(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,64*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const ids=new Set((Array.isArray(body.rowIds)?body.rowIds:[]).map(id=>text(id,80)).filter(id=>UUID_RE.test(id)));
  if(!ids.size)return deps.json({ok:false,error:'Pick at least one'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let active;try{({active}=await ebayActiveForStore(env,deps));}catch(e){return deps.json({ok:false,needsToken:!!e.needsToken,error:e.message},e.status||502);}
  const live=new Set(active.map(i=>String(i.itemId)));
  const rows=(await ebayListingRows(db,storeId)).filter(r=>ids.has(r.id));
  const now=new Date().toISOString(),results=[];
  for(const row of rows){
    const d=row.data||{};
    if(live.has(String(d.ebayListingId))){results.push({rowId:row.id,ok:false,error:'still live on eBay -- left alone'});continue;}
    const presale=d.source==='foc_presale'||d.source==='foc_presale_bundle';
    const sold=Math.max(0,Number(d.focPresaleOriginalQty||0)-Number(d.qty??d.quantity??0));
    if(d.ebayWithdrawnAt&&!presale){results.push({rowId:row.id,ok:false,error:'already ended'});continue;}
    const next=presale?{...d,qty:0,quantity:0,focPresaleOriginalQty:sold,ebayWithdrawnAt:d.ebayWithdrawnAt||now,ebayWithdrawnReason:d.ebayWithdrawnReason||'not_on_ebay'}:{...d,ebayWithdrawnAt:now,ebayWithdrawnReason:'not_on_ebay'};
    // A presale row with nothing left and sales on it is sold, not stock.
    const status=presale&&sold>0&&row.status==='in_stock'?'sold':undefined;
    await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(status?{status,data:next}:{data:next})});
    results.push({rowId:row.id,ok:true,name:stripPresaleName(d.name||'')});
  }
  return deps.json({ok:true,results});
}
// One listing's eBay quantity (presale rows) -- works where the cover wall's
// SAVE TO EBAY can't, e.g. a cover with two listings.
async function adminEbayListingsSetQuantity(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),rowId=text(body.rowId,80),quantity=Number(body.quantity);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!UUID_RE.test(rowId))return deps.json({ok:false,error:'rowId required'},400);
  if(!(Number.isInteger(quantity)&&quantity>=0&&quantity<=1000))return deps.json({ok:false,error:'Quantity must be a whole number, 0 or more'},400);
  if(!deps.revisePresaleListing)return deps.json({ok:false,error:'eBay editing is not set up on this Worker'},501);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const row=(await ebayListingRows(db,storeId)).find(r=>r.id===rowId);
  const d=row?.data||{};
  if(!row||d.ebayWithdrawnAt)return deps.json({ok:false,error:'No live eBay listing on that row'},404);
  if(d.source!=='foc_presale')return deps.json({ok:false,error:'Only presale listings can be changed here'},409);
  let token='';try{token=await deps.getEbayUserAccessToken(env);}catch(e){return deps.json({ok:false,needsToken:true,error:e.message},401);}
  if(!token)return deps.json({ok:false,needsToken:true,error:'Connect eBay first'},401);
  try{await deps.revisePresaleListing(env,token,d,{quantity});}catch(e){return deps.json({ok:false,error:e.message},502);}
  const patch=presaleEditPatch(d,row.status,{available:quantity});
  await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:patch.status,data:patch.data})});
  return deps.json({ok:true,listingId:d.ebayListingId,available:quantity,sold:patch.sold});
}
// Keep eBay's numbers: the dashboard row takes the listing's real available
// count and its real sales (eBay sales the dashboard never heard about).
async function adminEbayListingsMatchEbay(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),rowId=text(body.rowId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!UUID_RE.test(rowId))return deps.json({ok:false,error:'rowId required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let active;try{({active}=await ebayActiveForStore(env,deps));}catch(e){return deps.json({ok:false,needsToken:!!e.needsToken,error:e.message},e.status||502);}
  const row=(await ebayListingRows(db,storeId)).find(r=>r.id===rowId);
  const d=row?.data||{};
  if(!row||d.ebayWithdrawnAt||d.source!=='foc_presale')return deps.json({ok:false,error:'No live presale listing on that row'},404);
  const item=active.find(i=>String(i.itemId)===String(d.ebayListingId));
  if(!item)return deps.json({ok:false,error:'That listing is not live on eBay'},409);
  const variation=item.variations.length?item.variations.find(v=>v.sku&&v.sku===d.ebaySku):null;
  if(item.variations.length&&!variation)return deps.json({ok:false,error:'Could not find this cover on the eBay listing'},409);
  const available=variation?variation.available:item.available,sold=variation?variation.sold:item.sold;
  const next={...d,qty:available,quantity:available,focPresaleOriginalQty:sold+available,ebayMatchedAt:new Date().toISOString()};
  const status=available<=0&&row.status==='in_stock'?'sold':row.status;
  await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status,data:next})});
  return deps.json({ok:true,available,sold});
}
// ── All eBay listings editor ──
// Store ask: "Easy way to edit the quantity of eBay listings? And prices?"
// Every live listing on the account -- dashboard-made and listed straight on
// eBay alike -- with its price and quantity editable, per cover on a
// multi-cover listing. deps.ebayReviseListing picks the right eBay API for
// the listing and confirms the new quantity took.
export function ebayItemFromGetItem(xml){
  const item=xmlTag(xml,'Item');
  return item?parseMyEbaySellingActive('<ActiveList><Item>'+item+'</Item></ActiveList>').items[0]||null:null;
}
async function adminEbayListings(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  try{
    const [{active},rows]=await Promise.all([ebayActiveForStore(env,deps),ebayListingRows(db,storeId)]);
    const byListing=new Map();
    for(const r of rows){const d=r.data||{};if(!d.ebayListingId||d.ebayWithdrawnAt)continue;const list=byListing.get(String(d.ebayListingId))||[];list.push(dashboardSide(r));byListing.set(String(d.ebayListingId),list);}
    // What the dashboard says next to what eBay says, per listing / cover.
    const listings=active.map(i=>{
      const linked=byListing.get(String(i.itemId))||[];
      const single=!i.variations.length?(linked.find(l=>!l.sku||l.sku===i.sku)||linked[0]||null):null;
      return {...i,linked:linked.length>0,dashboard:single,variations:i.variations.map(v=>{const dash=linked.find(l=>l.sku&&l.sku===v.sku)||null;return {...v,linked:!!dash,dashboard:dash};})};
    });
    return deps.json({ok:true,listings});
  }catch(e){return deps.json({ok:false,needsToken:!!e.needsToken,error:e.message},e.status||502);}
}
// The dashboard's price and count for a row linked to an eBay listing. A
// presale row's count IS its eBay quantity; a shelf item's is its stock.
function dashboardSide(row){
  const d=row.data||{};
  const price=Number(d.priceOverride)>0?Number(d.priceOverride):Number(d.salePrice||d.listPrice||d.displayPrice||d.market||0);
  return {rowId:row.id,sku:d.ebaySku||'',source:d.source||'',presale:d.source==='foc_presale'||d.source==='foc_presale_bundle',name:stripPresaleName(d.name||''),price:Math.round(price*100)/100,qty:Number(d.qty??d.quantity??0)};
}
// "Use eBay's" for a linked row: price into the dashboard's selling price;
// for a presale row also its count (and eBay's sales). A shelf item's stock
// count is never overwritten from eBay -- it's what's physically here.
async function adminEbayListingToDashboard(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),itemId=text(body.itemId,40),variationSku=text(body.variationSku,120);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!/^\d{6,20}$/.test(itemId))return deps.json({ok:false,error:'itemId required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let active;try{({active}=await ebayActiveForStore(env,deps));}catch(e){return deps.json({ok:false,needsToken:!!e.needsToken,error:e.message},e.status||502);}
  const item=active.find(i=>String(i.itemId)===itemId);
  if(!item)return deps.json({ok:false,error:'That listing is not live on eBay'},409);
  const v=variationSku?item.variations.find(x=>x.sku===variationSku):null;
  if(variationSku&&!v)return deps.json({ok:false,error:'Could not find this cover on the eBay listing'},409);
  const rows=(await ebayListingRows(db,storeId)).filter(r=>{const d=r.data||{};return String(d.ebayListingId)===itemId&&!d.ebayWithdrawnAt&&(!variationSku||d.ebaySku===variationSku);});
  if(rows.length!==1)return deps.json({ok:false,error:rows.length?'More than one dashboard item on this listing -- change it by hand':'Nothing in the dashboard is linked to this listing'},409);
  const row=rows[0],d=row.data||{},presale=d.source==='foc_presale'||d.source==='foc_presale_bundle';
  const ebayPrice=Number((v||item).price||0),available=Number((v||item).available||0),sold=Number((v||item).sold||0);
  const next={...d,ebayMatchedAt:new Date().toISOString()};
  if(ebayPrice>0){next.salePrice=ebayPrice;next.listPrice=ebayPrice;next.displayPrice=ebayPrice;if(Number(d.priceOverride)>0)next.priceOverride=ebayPrice;if(presale)next.market=ebayPrice;}
  let status=row.status;
  if(presale){next.qty=available;next.quantity=available;next.focPresaleOriginalQty=sold+available;if(available<=0&&row.status==='in_stock')status='sold';}
  await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status,data:next})});
  return deps.json({ok:true,price:ebayPrice,qty:presale?available:Number(d.qty??d.quantity??0),countUpdated:presale});
}
async function adminEbayListingRevise(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),itemId=text(body.itemId,40),itemSku=text(body.sku,120),variationSku=text(body.variationSku,120);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  if(!/^\d{6,20}$/.test(itemId))return deps.json({ok:false,error:'itemId required'},400);
  const price=body.price==null||body.price===''?null:Number(body.price);
  const quantity=body.quantity==null||body.quantity===''?null:Number(body.quantity);
  if(price!=null&&!(price>=0.99&&price<100000))return deps.json({ok:false,error:'Price must be at least $0.99'},400);
  if(quantity!=null&&!(Number.isInteger(quantity)&&quantity>=0&&quantity<=10000))return deps.json({ok:false,error:'Quantity must be a whole number, 0 or more'},400);
  if(price==null&&quantity==null)return deps.json({ok:false,error:'Nothing to change'},400);
  if(!deps.ebayReviseListing)return deps.json({ok:false,error:'eBay editing is not set up on this Worker'},501);
  let token='';try{token=await deps.getEbayUserAccessToken(env);}catch(e){return deps.json({ok:false,needsToken:true,error:e.message},401);}
  if(!token)return deps.json({ok:false,needsToken:true,error:'Connect eBay first'},401);
  let result;
  try{result=await deps.ebayReviseListing(env,token,{itemId,sku:itemSku,variationSku,price,quantity});}
  catch(e){return deps.json({ok:false,error:e.message},502);}
  // Keep a linked presale row in step (its qty is the eBay quantity).
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  let synced=0;
  try{
    const rows=(await ebayListingRows(db,storeId)).filter(r=>{const d=r.data||{};return String(d.ebayListingId)===itemId&&!d.ebayWithdrawnAt&&d.source==='foc_presale'&&(!variationSku||d.ebaySku===variationSku);});
    if(rows.length===1){
      const row=rows[0],patch=presaleEditPatch(row.data,row.status,{price,available:quantity});
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:patch.status,data:patch.data})});
      synced=1;
    }
  }catch(_){}
  return deps.json({ok:true,...(result||{}),synced});
}
async function adminPresaleStockCheck(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  return deps.json({ok:true,...presaleStockCheck(await presaleStockFacts(db,storeId))});
}
async function adminPresaleStockFix(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,64*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const s=encodeURIComponent(storeId);
  const check=presaleStockCheck(await presaleStockFacts(db,storeId));
  const wantEarly=new Set((body.early||[]).map(String)),wantDoubles=new Set((body.doubles||[]).map(String));
  const early=check.early.filter(e=>wantEarly.has(e.rowId)),doubles=check.doubles.filter(d=>wantDoubles.has(d.presaleRowId));
  if(!early.length&&!doubles.length)return deps.json({ok:false,error:'Nothing picked to fix (or it was already fixed)'},400);
  const rowById=new Map((await focPresaleRows(db,storeId,'in_stock')).map(r=>[r.id,r]));
  let ebayToken='';
  try{ebayToken=deps.getEbayUserAccessToken?await deps.getEbayUserAccessToken(env):'';}catch(_){}
  const {data:settingsRows}=await db(`store_settings?store_id=eq.${s}&select=receipt_settings&limit=1`);
  const basePolicyId=String(settingsRows?.[0]?.receipt_settings?.ebayNormalFulfillmentPolicyId||'').trim();
  const results=[],now=new Date().toISOString();
  for(const e of early){
    const row=rowById.get(e.rowId);if(!row){results.push({name:e.name,ok:false,error:'not found'});continue;}
    const d=row.data||{};
    try{
      if(d.ebayOfferId&&d.ebaySku&&d.ebayApiSystem!=='trading'&&!d.ebayWithdrawnAt){
        if(!ebayToken||!deps.revertEbayPresaleListing)throw new Error('Connect eBay first');
        await deps.revertEbayPresaleListing(env,ebayToken,{sku:d.ebaySku,offerId:d.ebayOfferId,groupKey:d.ebayInventoryItemGroupKey||'',onSaleDate:d.onSaleDate,basePolicyId});
      } else if(d.ebayApiSystem==='trading')throw new Error('multi-cover Trading listing -- switch it back on eBay by hand');
      const next={...d,status:'presale',name:stripPresaleName(d.name)+' - PRESALE',ebayPresaleConverted:false,ebayRevertedToPresaleAt:now};
      delete next.ebayConvertedAt;
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'presale',data:next})});
      results.push({name:e.name,ok:true,fixed:'back to presale'});
    }catch(err){results.push({name:e.name,ok:false,error:err.message});}
  }
  for(const dbl of doubles){
    const p=rowById.get(dbl.presaleRowId);if(!p){results.push({name:dbl.name,ok:false,error:'not found'});continue;}
    try{
      const pd=p.data||{};
      if(dbl.fix.presaleQty!==dbl.presaleQty){
        if(pd.ebayOfferId&&pd.ebayApiSystem!=='trading'&&!pd.ebayWithdrawnAt){
          if(!ebayToken||!deps.ebayReviseOfferQuantity)throw new Error('Connect eBay first');
          await deps.ebayReviseOfferQuantity(env,ebayToken,pd.ebayOfferId,dbl.fix.presaleQty);
        } else if(pd.ebayApiSystem==='trading'&&pd.ebayListingId&&pd.ebaySku&&deps.ebayReviseVariationQuantityTrading){
          await deps.ebayReviseVariationQuantityTrading(ebayToken,pd.ebayListingId,pd.ebaySku,dbl.fix.presaleQty);
        }
        await db(`inventory_items?id=eq.${p.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...pd,qty:dbl.fix.presaleQty,quantity:dbl.fix.presaleQty,focReceivedAt:pd.focReceivedAt||now}})});
      } else if(!pd.focReceivedAt){
        await db(`inventory_items?id=eq.${p.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...pd,focReceivedAt:now}})});
      }
      const {data:recRows}=await db(`inventory_items?id=eq.${dbl.receivedRowId}&store_id=eq.${s}&select=id,status,data`);
      const r=recRows?.[0];
      if(r){
        const rd=r.data||{};
        const patch=dbl.fix.receivedQty>0
          ?{data:{...rd,qty:dbl.fix.receivedQty,quantity:dbl.fix.receivedQty}}
          :{status:'archived',data:{...rd,qty:0,quantity:0,status:'archived',archivedAt:now,archiveReason:'Same copies as the eBay presale listing (counted twice when received)'}};
        await db(`inventory_items?id=eq.${r.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
      }
      results.push({name:dbl.name,ok:true,fixed:dbl.real+' copies (was showing '+dbl.shows+')'});
    }catch(err){results.push({name:dbl.name,ok:false,error:err.message});}
  }
  return deps.json({ok:true,results});
}
// ═══════════════════════════════════════════════════════
// STOCK HEALTH -- store ask: catch stock that's wrong before anyone sees a
// wrong number (this week: books "in stock" before they came out, covers
// counted twice, a paid preorder copy rung up for someone else, covers a
// slip never received, eBay listing more than was ordered). Runs on the
// Worker's 6-hourly cron and on demand; every read pages past 1,000 rows.
// ═══════════════════════════════════════════════════════
const plural=(n,one,many)=>n+' '+(n===1?one:(many||one+'s'));
export function stockHealthIssues({presale={early:[],doubles:[],review:[]},unheld=[],notReceived=[],overListed=[],staleHolds=[],zeroStock=[],staleSlabs=[]}={}){
  const issues=[];
  const add=(key,severity,title,fix,items)=>{if(items.length)issues.push({key,severity,title,fix,count:items.length,items:items.slice(0,40)});};
  const notOut=presale.early.filter(e=>!e.released),outAlready=presale.early.filter(e=>e.released);
  add('early','high',plural(notOut.length,'eBay presale shows','eBay presales show')+' in stock before the book came in','FOC → 🩺 PRESALE STOCK CHECK → FIX TICKED',notOut.map(e=>({name:e.name,note:'shows '+e.qty+' in stock · comes out '+e.onSaleDate})));
  add('doubles','high',plural(presale.doubles.length,'cover is','covers are')+' counted twice','FOC → 🩺 PRESALE STOCK CHECK → FIX TICKED',presale.doubles.map(d=>({name:d.name,note:'shows '+d.shows+', really '+d.real})));
  add('unheld','high',plural(unheld.length,'paid preorder copy','paid preorder copies')+' came in but '+(unheld.length===1?"isn't":"aren't")+' set aside','FOC → 📌 ON HOLD → SET ASIDE',unheld);
  add('early-out','medium',plural(outAlready.length,'presale was','presales were')+' switched to in stock with nothing received (already out -- maybe it came in another way)','FOC → 🩺 PRESALE STOCK CHECK',outAlready.map(e=>({name:e.name,note:'shows '+e.qty+' in stock · came out '+e.onSaleDate})));
  add('not-received','medium',plural(notReceived.length,'ordered cover','ordered covers')+' came out 3+ days ago but '+(notReceived.length===1?'was':'were')+' never received','Check the shelf: FOC week → + ADD TO INVENTORY on the cover. Not here? Ask PRH.',notReceived);
  add('over-listed','medium',plural(overListed.length,'eBay presale lists','eBay presales list')+' more copies than you ordered','FINAL FOC REVIEW → UPLOAD PRH CART, or AVAILABLE ON EBAY on the cover',overListed);
  add('review','medium',plural(presale.review.length,'presale to check','presales to check')+' by hand','FOC → 🩺 PRESALE STOCK CHECK',presale.review.map(r=>({name:r.name,note:r.reason})));
  add('stale-holds','low',plural(staleHolds.length,'preorder hold has','preorder holds have')+' waited 14+ days','FOC → 📌 ON HOLD -- remind the customer',staleHolds);
  add('stale-slabs','medium',plural(staleSlabs.length,'slab hasn\'t','slabs haven\'t')+' had a graded price in 7+ days','Inventory → open it → GET PRICES (link its PriceCharting page if it has none)',staleSlabs);
  add('zero-stock','low',plural(zeroStock.length,'item shows','items show')+' in stock with 0 copies','Inventory → fix the count or mark it sold',zeroStock);
  return {issues,high:issues.filter(i=>i.severity==='high').reduce((a,i)=>a+i.count,0),total:issues.reduce((a,i)=>a+i.count,0)};
}
// Store ask: slabs that aren't getting graded prices. A slab is a grader +
// grade, or a grade in the grade it was bought at / its name ("PSA 10",
// "BGS 9.5" -- same reading as inventoryGradingInfo on the dashboard).
const SLAB_GRADE_RE=/\b(PSA|BGS|BECKETT|CGC|SGC|TAG|HGA)\s*(?:GEM\s*(?:MINT|MT)\s*|MINT\s*|PRISTINE\s*)?(10|[1-9](?:\.5)?)(?![\d.])/i;
export function isSlabRow(r={}){
  if(/suppl|plush|figure|funko|apparel|toy/i.test(String(r.category||'')))return false;
  if(String(r.grader||'').trim()&&String(r.grade||'').trim())return true;
  return SLAB_GRADE_RE.test(String(r.selectedGrade||''))||SLAB_GRADE_RE.test(String(r.name||''));
}
export function staleSlabRows(rows=[],now=Date.now(),days=7){
  const cut=now-days*864e5;
  return (rows||[]).filter(isSlabRow).filter(r=>{const t=Date.parse(r.priceUpdatedAt||r.lastPriceUpdate||'');return !Number.isFinite(t)||t<cut;})
    .map(r=>{const t=Date.parse(r.priceUpdatedAt||r.lastPriceUpdate||'');return {name:text(r.name,160)||'Slab',note:Number.isFinite(t)?'last priced '+new Date(t).toISOString().slice(0,10):'never priced',itemId:r.id};});
}
function pacificDay(now=Date.now(),addDays=0){
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date(now));
  return addDays?new Date(Date.parse(today+'T12:00:00Z')+addDays*864e5).toISOString().slice(0,10):today;
}
export async function collectStockHealth(db,storeId,now=Date.now()){
  const s=encodeURIComponent(storeId),today=pacificDay(now);
  const presale=presaleStockCheck({...(await presaleStockFacts(db,storeId)),today});
  const presaleRows=await focPresaleRows(db,storeId);
  const {data:recvRows}=await db(`inventory_items?store_id=eq.${s}&data->>source=in.(foc_receive,foc_hold)&select=id,status,created_at,source:data->>source,sku:data->>focSkuId,name:data->>name,qty:data->>qty,hold:data->preorderHold,pull:data->pullHold&limit=100000`);
  const received=new Set((recvRows||[]).map(r=>r.sku).filter(Boolean));
  for(const r of presaleRows)if(r.data?.focReceivedAt&&r.data?.focSkuId)received.add(r.data.focSkuId);
  const switched=new Set(presaleRows.filter(r=>r.status==='in_stock'&&r.data?.ebayPresaleConverted).map(r=>r.data.focSkuId));
  const label=(t,v)=>[t,v&&!/^cover a$/i.test(v)?v:''].filter(Boolean).join(' · ');
  // Paid website preorder copies that came in but were never set aside.
  const {data:paidRaw}=await db(`foc_preorder_items?store_id=eq.${s}&status=eq.committed&select=id,sku_id,quantity,ord:foc_preorder_orders!inner(id,status,customer_name,order_number),sku:comic_skus(title,variant_label,on_sale_date)&ord.status=eq.paid&limit=100000`);
  const paidItems=(paidRaw||[]).map(i=>({...i,order:i.ord}));
  const unheld=(paidItems||[]).filter(i=>received.has(i.sku_id)).map(i=>({name:label(i.sku?.title,i.sku?.variant_label),note:Number(i.quantity||1)+' for '+(i.order?.customer_name||'a customer')+' ('+(i.order?.order_number||'')+')',preorderItemId:i.id,skuId:i.sku_id}));
  // Ordered covers out 3+ days (up to 45) with nothing received.
  const {data:due}=await db(`comic_skus?store_id=eq.${s}&on_sale_date=gte.${pacificDay(now,-45)}&on_sale_date=lte.${pacificDay(now,-3)}&or=(store_quantity.gt.0,secured_quantity.gt.0)&select=id,upc,title,variant_label,on_sale_date,store_quantity,secured_quantity&limit=100000`);
  const owed=new Map();for(const i of paidItems||[])owed.set(i.sku_id,(owed.get(i.sku_id)||0)+Number(i.quantity||1));
  const seenUpc=new Set(),notReceived=[];
  for(const k of (due||[]).sort((a,b)=>String(a.on_sale_date).localeCompare(String(b.on_sale_date)))){
    if(received.has(k.id)||switched.has(k.id))continue;
    if(k.upc){if(seenUpc.has(k.upc))continue;seenUpc.add(k.upc);}
    const qty=Number(k.store_quantity||0)+Number(k.secured_quantity||0);
    notReceived.push({name:label(k.title,k.variant_label),note:'ordered '+qty+(owed.get(k.id)?' (+'+owed.get(k.id)+' preordered)':'')+' · out '+k.on_sale_date,skuId:k.id});
  }
  // Live presale listings with more copies up than the store ordered, once
  // the order is in (the FOC date has passed).
  const live=presaleRows.filter(r=>r.status==='presale'&&r.data?.source==='foc_presale'&&r.data?.ebayListingId&&!r.data?.ebayWithdrawnAt&&Number(r.data?.qty??r.data?.quantity??0)>0);
  const liveSkuIds=[...new Set(live.map(r=>r.data.focSkuId).filter(id=>UUID_RE.test(String(id||''))))];
  const skuInfo=new Map();
  for(let i=0;i<liveSkuIds.length;i+=100){const {data}=await db(`comic_skus?id=${inFilter(liveSkuIds.slice(i,i+100))}&select=id,store_quantity,foc_date`);for(const k of data||[])skuInfo.set(k.id,k);}
  const overListed=live.filter(r=>{const k=skuInfo.get(r.data.focSkuId);return k&&String(k.foc_date||'')<today&&Number(r.data.qty??r.data.quantity??0)>Number(k.store_quantity||0);})
    .map(r=>({name:stripPresaleName(r.data.name),note:'eBay lists '+Number(r.data.qty??r.data.quantity??0)+', you ordered '+Number(skuInfo.get(r.data.focSkuId).store_quantity||0)+' for the shelf',skuId:r.data.focSkuId}));
  const staleCut=now-14*864e5;
  const staleHolds=(recvRows||[]).filter(r=>r.source==='foc_hold'&&r.status==='in_stock'&&Date.parse(r.hold?.heldAt||r.created_at||'')<staleCut)
    .map(r=>({name:text(r.name,160),note:(r.pull?.subscriptionId&&!r.hold?.orderId?'for '+(r.pull.customerName||'a customer')+'\'s pull list since '+String(r.pull.heldAt||r.created_at).slice(0,10)+' -- ring it up or put it back on the shelf from ON HOLD':'for '+(r.hold?.customerName||'a customer')+' since '+String(r.hold?.heldAt||r.created_at).slice(0,10))}));
  const {data:inStock}=await db(`inventory_items?store_id=eq.${s}&status=eq.in_stock&select=id,name:data->>name,qty:data->>qty,quantity:data->>quantity,isBundle:data->>isBundle,category:data->>category,grader:data->>grader,grade:data->>grade,selectedGrade:data->>selectedGrade,priceUpdatedAt:data->>priceUpdatedAt,lastPriceUpdate:data->>lastPriceUpdate&limit=100000`);
  const staleSlabs=staleSlabRows(inStock,now);
  const zeroStock=(inStock||[]).filter(r=>!(Number(r.qty??r.quantity??1)>0)&&r.isBundle!=='true').map(r=>({name:text(r.name,160)||'Item',note:'qty '+(r.qty??r.quantity??0),itemId:r.id}));
  return {at:new Date(now).toISOString(),today,storeId,checked:{inStock:(inStock||[]).length,presales:presaleRows.length,preorders:(paidItems||[]).length,dueCovers:(due||[]).length},
    ...stockHealthIssues({presale,unheld,notReceived,overListed,staleHolds,zeroStock,staleSlabs})};
}
const STOCK_HEALTH_KV=storeId=>'stock-health:'+storeId;
async function saveStockHealth(env,report){
  if(env?.LBA_KV)try{await env.LBA_KV.put(STOCK_HEALTH_KV(report.storeId),JSON.stringify(report),{expirationTtl:3*86400});}catch(_){}
}
export function stockHealthEmail(report){
  const lines=[];
  for(const i of report.issues.filter(x=>x.severity!=='low')){
    lines.push(`• ${i.title}\n  Fix: ${i.fix}`);
    for(const it of i.items.slice(0,8))lines.push(`   - ${it.name}${it.note?' ('+it.note+')':''}`);
    if(i.count>8)lines.push(`   - and ${i.count-8} more`);
  }
  return {subject:`Stock check: ${plural(report.high,'problem')} to fix`,
    body:`The dashboard's stock check found:\n\n${lines.join('\n')}\n\nOpen the dashboard → Alerts tab → STOCK HEALTH for the full list. You'll get this at most once a day while something needs fixing.`};
}
// Cron: every store, saved for the dashboard; one email a day (late
// morning Pacific on) when something serious needs fixing.
export async function runScheduledStockHealth(env,deps,now=Date.now()){
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:stores}=await db('store_settings?select=store_id,receipt_settings&limit=100000');
  for(const st of stores||[]){
    if(!st.store_id)continue;
    try{
      const report=await collectStockHealth(db,st.store_id,now);
      await saveStockHealth(env,report);
      if(!report.high||!env.LBA_KV||!deps.sendEmail||new Date(now).getUTCHours()<16)continue;
      const to=String(st.receipt_settings?.email||'').trim();
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to))continue;
      const key=`stock-health-email:${st.store_id}:${pacificDay(now)}`;
      if(await env.LBA_KV.get(key))continue;
      await env.LBA_KV.put(key,'1',{expirationTtl:2*86400});
      const {subject,body}=stockHealthEmail(report);
      try{await deps.sendEmail(env,to,subject,body,{storeId:st.store_id});}catch(e){await env.LBA_KV.delete(key).catch(()=>{});console.error('Stock health email failed',st.store_id,e.message);}
    }catch(e){console.error('Stock health check failed for store',st.store_id,e.message);}
  }
}
async function adminStockHealth(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(url.searchParams.get('run')!=='1'&&env?.LBA_KV){
    try{const saved=await env.LBA_KV.get(STOCK_HEALTH_KV(storeId),'json');if(saved)return deps.json({ok:true,report:saved,cached:true});}catch(_){}
  }
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const report=await collectStockHealth(db,storeId);
  await saveStockHealth(env,report);
  return deps.json({ok:true,report});
}
// A paid preorder copy that came in before holds existed (or wasn't caught):
// move it off the shelf row onto a hold for the customer.
async function adminSetAsideHold(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),itemId=text(body.preorderItemId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  if(!UUID_RE.test(itemId))return deps.json({ok:false,error:'preorderItemId required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options),s=encodeURIComponent(storeId);
  const {data:items}=await db(`foc_preorder_items?id=eq.${encodeURIComponent(itemId)}&store_id=eq.${s}&select=id,sku_id,quantity,status,order_id,order:foc_preorder_orders(id,status,customer_name,order_number,fulfillment_method)&limit=1`);
  const item=items?.[0];if(!item)return deps.json({ok:false,error:'Preorder item not found'},404);
  if(item.status!=='committed'||item.order?.status!=='paid')return deps.json({ok:false,error:'This preorder item is already set aside or done'},409);
  const need=Math.max(1,Number(item.quantity||1));
  const finishOrder=async()=>{
    const {data:all}=await db(`foc_preorder_items?order_id=eq.${item.order_id}&select=status`);
    if((all||[]).every(i=>['completed','shipped','cancelled','refunded'].includes(i.status)))await db(`foc_preorder_orders?id=eq.${item.order_id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'completed',fulfilled_at:new Date().toISOString()})});
    else if((all||[]).every(i=>['ready_for_pickup','shipped','completed','cancelled','refunded'].includes(i.status)))await db(`foc_preorder_orders?id=eq.${item.order_id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:item.order?.fulfillment_method==='pickup'?'ready_for_pickup':'reserved'})});
  };
  // The customer already has it (e.g. rung up at the register by mistake
  // and handed over): just mark this book done.
  if(body.handedOver===true){
    await db(`foc_preorder_items?id=eq.${item.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'completed'})});
    await finishOrder();
    return deps.json({ok:true,handedOver:true});
  }
  const {data:rows}=await db(`inventory_items?store_id=eq.${s}&status=eq.in_stock&data->>source=eq.foc_receive&data->>focSkuId=eq.${encodeURIComponent(item.sku_id)}&select=id,data&order=created_at.asc`);
  const from=(rows||[]).find(r=>Number(r.data?.qty??r.data?.quantity??0)>=need);
  if(!from)return deps.json({ok:false,error:'No copies of this cover on the shelf to set aside -- receive it first'},409);
  const d=from.data||{},left=Number(d.qty??d.quantity??0)-need,stamp=new Date().toISOString();
  await db(`inventory_items?id=eq.${from.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(left>0?{data:{...d,qty:left,quantity:left}}:{status:'sold',data:{...d,qty:0,quantity:0,status:'sold'}})});
  const {qty,quantity,source,lifecycle,preorderHold,...rest}=d;
  const {data:holdRows}=await db('inventory_items',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([{store_id:storeId,status:'in_stock',data:{...rest,qty:need,quantity:need,source:'foc_hold',lifecycle:'hold',
    preorderHold:{orderId:item.order_id,orderNumber:item.order?.order_number||'',customerName:text(item.order?.customer_name,120),fulfillment:item.order?.fulfillment_method||'',itemId:item.id,heldAt:stamp}}}])});
  await db(`foc_preorder_items?id=eq.${item.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'ready_for_pickup'})});
  await finishOrder();
  return deps.json({ok:true,holdRowId:holdRows?.[0]?.id||'',copies:need});
}
async function receiveShipment(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;
  const body=limited.data||{};const storeId=text(body.storeId,80),cycleId=text(body.cycleId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const lines=(Array.isArray(body.lines)?body.lines:[]).slice(0,500);
  if(!cycleId||!lines.length)return deps.json({ok:false,error:'cycleId and at least one line are required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const ids=[...new Set(lines.map(l=>text(l.skuId,80)).filter(id=>/^[0-9a-f-]{36}$/i.test(id)))];
  if(!ids.length)return deps.json({ok:false,error:'No valid cover selections were supplied'},400);
  const { data:skuRows }=await db(`comic_skus?id=${inFilter(ids)}&cycle_id=eq.${encodeURIComponent(cycleId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*`);
  const skuById=new Map((skuRows||[]).map(row=>[row.id,row]));
  const familyIds=[...new Set((skuRows||[]).map(row=>row.family_id).filter(Boolean))];
  const { data:familyRows }=familyIds.length?await db(`comic_title_families?id=${inFilter(familyIds)}&select=*`):{data:[]};
  const familyById=new Map((familyRows||[]).map(row=>[row.id,row]));
  const { data:paidItems }=await db(`foc_preorder_items?cycle_id=eq.${encodeURIComponent(cycleId)}&sku_id=${inFilter(ids)}&status=eq.committed&select=id,sku_id,order_id,quantity,created_at,order:foc_preorder_orders(id,status,fulfillment_method,customer_name,order_number)`);
  // eBay presale placeholder rows (created by /foc/ebay/create-presale)
  // that have already sold are a fulfillment obligation too, exactly like a
  // paid website preorder -- just tracked as a count on the placeholder row
  // (focPresaleOriginalQty - qty sold so far) rather than a status flip,
  // since a single presale listing can partially sell. Matched in JS after
  // a broad status-scoped fetch, same pattern /ebay/orders/sync already
  // uses for inventory_items -- no jsonb-path filtering precedent exists
  // elsewhere in this codebase to build on. in_stock is included alongside
  // presale/sold because /ebay/orders/sync only flips a row to 'sold' once
  // its qty hits 0 -- selling 1 of the usual 10-qty presale listing leaves
  // 9 remaining and flips it to 'in_stock' instead, which would otherwise
  // silently drop that already-sold unit from this fulfillment count.
  // Only presale rows, every page: an unfiltered read stopped at 1,000 of
  // the store's 1,700+ items, missed live presales, and received copies got
  // added on top of them (Uncanny X-Men #159 showed 10 + 2 for 2 copies).
  const presaleRows=await focPresaleRows(db,storeId);
  const presaleByskuId=new Map();
  // Store request: a physical copy that arrives must never be sellable
  // twice -- once as a freshly-created standalone inventory row (via POS/
  // storefront) AND again through the still-live FOC eBay presale listing
  // (via its own separate quantity counter). The live presale row's own
  // qty already represents copies this SKU's real eBay listing can still
  // sell (bumped to the locked PRH order total at submission time, see
  // adminPrhSubmission) -- so only the amount received BEYOND that gets
  // turned into new standalone rows; the rest is already spoken for by
  // that listing and becomes generally sellable (POS/storefront/eBay
  // alike) once /foc/ebay/convert-to-instock flips it to in_stock right
  // after this call returns. A short-ship (fewer copies arrived than the
  // listing still shows available) reduces the listing's quantity to what
  // actually came in -- both locally and on the live eBay offer -- so
  // eBay can never oversell a copy that never showed up.
  const livePresaleRowBySkuId=new Map();
  for(const row of presaleRows||[]){
    const d=row.data||{};
    // Store report: "what about eBay comic bundles?" -- a sold "All Covers
    // Bundle" unit (source:'foc_presale_bundle', focSkuId:null, see the
    // group-listing create route) never reserved anything here, meaning a
    // physical copy already sold through the bundle could get handed out
    // again as fresh standalone stock the moment this same shipment arrived.
    // One sold bundle unit reserves one copy of EACH real cover it bundles.
    // The bundle LISTING's own live eBay quantity is intentionally not
    // touched here on a short-ship the way a single-cover listing's is
    // (livePresaleRowBySkuId stays keyed by one real focSkuId) -- a
    // bundle's true sellable count depends on the minimum across every
    // cover it contains, which this per-cover receiving line can't resolve
    // alone; it may need a manual quantity check on eBay after a
    // bundle-covering short-ship.
    const isBundle=d.source==='foc_presale_bundle'&&Array.isArray(d.focBundleSkuIds)&&d.focBundleSkuIds.length;
    if(d.source!=='foc_presale'&&!isBundle)continue;
    if(!isBundle&&!d.focSkuId)continue;
    const originalQty=Number(d.focPresaleOriginalQty||0);
    const remainingQty=Number(d.qty??d.quantity??0);
    const soldSoFar=row.status==='sold'?originalQty:Math.max(0,originalQty-remainingQty);
    if(soldSoFar>0){
      if(isBundle){for(const skuId of d.focBundleSkuIds)presaleByskuId.set(skuId,(presaleByskuId.get(skuId)||0)+soldSoFar);}
      else presaleByskuId.set(d.focSkuId,(presaleByskuId.get(d.focSkuId)||0)+soldSoFar);
    }
    if(!isBundle&&row.status==='presale'&&(d.ebayOfferId||(d.ebayApiSystem==='trading'&&d.ebayListingId&&d.ebaySku))&&remainingQty>0)livePresaleRowBySkuId.set(d.focSkuId,row);
  }
  let ebayToken='';
  if(livePresaleRowBySkuId.size&&deps.getEbayUserAccessToken&&deps.ebayReviseOfferQuantity){
    try{ebayToken=await deps.getEbayUserAccessToken(env);}catch(_){}
  }
  // Store ask: pull-list regulars subscribe once and each new issue sets a
  // copy aside for them. Active subscribers by series, and the issues they
  // already had a copy held for (a second receive doesn't hold another).
  const pullSubsBySeries=new Map(),pullHeldBefore=new Set();
  if(familyIds.length){
    try{
      const {data:subs}=await db(`pull_list_subscriptions?store_id=eq.${encodeURIComponent(storeId)}&active=eq.true&select=id,customer_id,customer_name,created_at,series:pull_list_series(title),customer:customers(name)&order=created_at.asc`);
      for(const sub of subs||[]){const k=comicSeriesKey({series:sub.series?.title});if(!k)continue;const list=pullSubsBySeries.get(k)||[];list.push(sub);pullSubsBySeries.set(k,list);}
      if(pullSubsBySeries.size){
        const {data:held}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=in.(foc_hold,foc_receive)&data->pullHold->>familyId=${inFilter(familyIds)}&select=hold:data->pullHold`);
        for(const r of held||[])if(r.hold?.subscriptionId)pullHeldBefore.add(r.hold.subscriptionId+':'+r.hold.familyId);
      }
    }catch(e){console.error('FOC receive: pull lists unavailable',e);}
  }
  const pullFamiliesDone=new Set(),pullHeld=new Map();
  const created=[];const receivedSummary=[];
  // Store ask: "when I intake the comics with the slip, queue up labels for
  // all comics I just intook." Which inventory rows got shelf copies, and how
  // many -- copies set aside for website customers or eBay buyers don't need
  // a price sticker.
  const labelItems=[];
  const receiveWarnings=[];
  for(const line of lines){
    const sku=skuById.get(text(line.skuId,80));if(!sku)continue;
    const receivedQty=Math.max(0,Math.min(1000,Number(line.receivedQty||0)));if(!receivedQty)continue;
    const shelfPrice=Number(line.shelfPrice)>0&&Number(line.shelfPrice)<10000?Math.round(Number(line.shelfPrice)*100)/100:0;
    // The cover's customer price follows, so the FOC wall, the website and
    // copies received later all show the same price.
    if(shelfPrice&&Math.round(shelfPrice*100)!==Number(sku.customer_price_cents||0)){
      try{await db(`comic_skus?id=eq.${encodeURIComponent(sku.id)}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({customer_price_cents:Math.round(shelfPrice*100)})});sku.customer_price_cents=Math.round(shelfPrice*100);}
      catch(e){receiveWarnings.push('Could not save the new price for '+text(sku.title,80)+': '+e.message);}
    }
    const livePresale=livePresaleRowBySkuId.get(sku.id);
    const presaleAvailable=livePresale?Number(livePresale.data.qty??livePresale.data.quantity??0):0;
    const stamp=new Date().toISOString();
    // 1. Copies already owed to someone: paid website preorders first (oldest
    // order first; an item is only covered when its FULL quantity is here),
    // then eBay presale buyers. Store report: Sean's paid preorder copy came
    // in as plain shelf stock and was rung up at the register -- owed copies
    // never become sellable stock now.
    let reserveRemaining=receivedQty;
    const holds=[];
    const sortedPaid=(paidItems||[]).filter(item=>item.sku_id===sku.id&&item.order?.status==='paid').sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
    for(const item of sortedPaid){
      const need=Number(item.quantity||0);
      if(need<=0||need>reserveRemaining)continue;
      reserveRemaining-=need;
      holds.push({item,name:item.order?.customer_name||'',copies:need});
    }
    const reservedForEbay=Math.min(reserveRemaining,presaleByskuId.get(sku.id)||0);
    reserveRemaining-=reservedForEbay;
    // Then a Cover A for each pull-list subscriber of the series, oldest
    // subscription first, before anything goes on the shelf.
    const family=familyById.get(sku.family_id)||{};
    const pullHolds=[];let pullMissed=0;
    if(sku.family_id&&!pullFamiliesDone.has(sku.family_id)&&isPullListCover(sku)){
      const subs=(pullSubsBySeries.get(pullListSeriesKey(family))||[]).filter(sub=>!pullHeldBefore.has(sub.id+':'+sku.family_id));
      if(subs.length)pullFamiliesDone.add(sku.family_id);
      for(const sub of subs){
        if(reserveRemaining<=0){pullMissed++;continue;}
        reserveRemaining--;
        pullHolds.push({sub,name:text(sub.customer_name||sub.customer?.name,120)||'Pull-list customer'});
      }
      if(pullMissed)receiveWarnings.push('Not enough copies of '+text(sku.title,80)+' for every pull list: '+pullMissed+' subscriber'+(pullMissed===1?'':'s')+' didn\'t get one');
    }
    // 2. The rest is shelf stock. A live eBay presale listing already sells
    // some of it (its unsold copies) -- only what's beyond that becomes a new
    // row, so no copy is sellable twice. A short shipment pulls the listing
    // down to what actually arrived, on eBay too.
    const shelfQty=reserveRemaining;
    const presaleKeep=livePresale&&presaleAvailable>0?Math.min(presaleAvailable,shelfQty):0;
    const newStandaloneCount=Math.max(0,shelfQty-presaleKeep);
    if(livePresale&&presaleAvailable>0){
      const pd=livePresale.data;
      if(presaleKeep<presaleAvailable){
        if(ebayToken){
          try{
            if(pd.ebayApiSystem==='trading')await deps.ebayReviseVariationQuantityTrading(ebayToken,pd.ebayListingId,pd.ebaySku,presaleKeep);
            else await deps.ebayReviseOfferQuantity(env,ebayToken,pd.ebayOfferId,presaleKeep);
          }
          catch(e){console.error('FOC receive: could not reduce short-shipped eBay presale quantity',livePresale.id,e);receiveWarnings.push('Could not lower the eBay quantity for '+text(pd.name,120)+' -- set it to '+presaleKeep+' on eBay');}
        }
        await db(`inventory_items?id=eq.${livePresale.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...pd,qty:presaleKeep,quantity:presaleKeep,focReceivedAt:stamp}})});
      } else {
        // Marks this presale as arrived: /foc/ebay/convert-to-instock only
        // switches presales whose books actually came in.
        await db(`inventory_items?id=eq.${livePresale.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...pd,focReceivedAt:stamp}})});
      }
    }
    // Store report: receiving N copies of one cover used to create N rows of
    // qty 1 -- one row per SKU per batch now, like every other fungible item.
    const base={
      name:withRatioWord([sku.title,sku.variant_label&&sku.variant_label!=='Cover A'?sku.variant_label:''].filter(Boolean).join(' -- ')),
      // 'Comic' (singular) -- the eBay listing modal's category auto-select checks item.category==='Comic'.
      category:'Comic',publisher:sku.publisher||'',upc:sku.upc||'',
      // The invoice's net unit price when receiving from a scanned packing
      // slip; otherwise PRH's 50% of cover price, our real wholesale rate.
      cost:Number(line.unitCost)>0&&Number(line.unitCost)<1000?Math.round(Number(line.unitCost)*100)/100:Math.round(Number(sku.msrp_cents||0)*0.5)/100,
      market:Number(sku.customer_price_cents||0)/100,salePrice:Number(sku.customer_price_cents||0)/100,
      // Store ask: "I should be able to punch in my prices before going to
      // print labels" -- a shelf price typed on the slip screen is what the
      // copies sell (and print) at, locked.
      // (2026-12-05: "I don't want them locked. I want them floor at cover. If price goes up, I want the higher price")
      // A regular book's shelf price is where it starts, never a lock: the market sync can raise it, and its floor (the
      // cover price, below) keeps it from going lower. Only a ratio/incentive book's shelf price is locked.
      ...(shelfPrice?{market:shelfPrice,salePrice:shelfPrice,...(comicIsIncentive({name:sku.title,variant:sku.variant_label},sku)?{priceOverride:shelfPrice}:{})}:{}),
      image:sku.cover_image_url||'',focSkuId:sku.id,focCycleId:cycleId,focReceivedAt:stamp,
      // (2026-12-01: "The cover price was the retail that was set when we scanned the slip") The book keeps its cover
      // price, and its floor is set now -- the cover price for a regular book, the cost floor for a ratio book.
      ...(()=>{ const f=comicFloor({name:sku.title,variant:sku.variant_label,cost:Number(line.unitCost)>0&&Number(line.unitCost)<1000?Number(line.unitCost):Number(sku.msrp_cents||0)*0.5/100},sku); return {...(f.cover>0?{coverPrice:f.cover}:{}),...(f.floor>0?{autoFloor:f.floor}:{})}; })(),
      // Synopsis, writer/artist/cover artist, series, issue and release date.
      ...focReceivedInventoryFields(sku,familyById.get(sku.family_id)),
    };
    const rows=newStandaloneCount?[{store_id:storeId,status:'in_stock',data:{...base,qty:newStandaloneCount,quantity:newStandaloneCount,source:'foc_receive'}}]:[];
    const { data:inserted }=rows.length?await db('inventory_items',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(rows)}):{data:[]};
    // createdInventoryCount reports copies added to sellable stock, not rows.
    if((inserted||[]).length) for(let i=0;i<newStandaloneCount;i++) created.push(inserted[0].id);
    // 3. Website preorder copies go ON HOLD for their customer: their own row
    // (lifecycle 'hold' -- the register, storefront and eBay won't sell it),
    // named on the label, cleared when it's handed over (or shipped).
    for(const h of holds){
      const hold={store_id:storeId,status:'in_stock',data:{...base,qty:h.copies,quantity:h.copies,source:'foc_hold',lifecycle:'hold',
        preorderHold:{orderId:h.item.order_id,orderNumber:h.item.order?.order_number||'',customerName:text(h.name,120),fulfillment:h.item.order?.fulfillment_method||'',itemId:h.item.id,heldAt:stamp}}};
      try{
        const { data:holdRows }=await db('inventory_items',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([hold])});
        h.rowId=holdRows?.[0]?.id||'';
        // 'ready_for_pickup' = this item is in hand. Store report: the old
        // 'received' status isn't allowed by the database, so the update failed
        // and stopped receiving partway through the shipment (Oct 3).
        await db(`foc_preorder_items?id=eq.${h.item.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'ready_for_pickup'})});
        h.item.status='ready_for_pickup';
      }catch(e){console.error('FOC receive: could not hold a preorder copy',h.item.id,e);receiveWarnings.push('Could not set aside '+h.copies+' for '+(h.name||'a customer')+' ('+text(sku.title,80)+'): '+e.message);}
    }
    // Pull-list copies: on hold under the subscriber's name (the register
    // asks before ringing one up), paid for when they pick it up.
    for(const h of pullHolds){
      const hold={store_id:storeId,status:'in_stock',data:{...base,qty:1,quantity:1,source:'foc_hold',lifecycle:'hold',
        pullHold:{subscriptionId:h.sub.id,customerId:h.sub.customer_id||'',customerName:h.name,familyId:sku.family_id,heldAt:stamp}}};
      try{
        const { data:holdRows }=await db('inventory_items',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([hold])});
        h.rowId=holdRows?.[0]?.id||'';
        const p=pullHeld.get(h.sub.id)||{subscriptionId:h.sub.id,name:h.name,titles:[]};p.titles.push(text(sku.title,120));pullHeld.set(h.sub.id,p);
      }catch(e){console.error('FOC receive: could not hold a pull-list copy',h.sub.id,e);receiveWarnings.push('Could not set aside a copy for '+h.name+'\'s pull list ('+text(sku.title,80)+'): '+e.message);}
    }
    // Safety stock (damage/short-ship buffer, admin-set per SKU) -- counted
    // last, out of the shelf copies.
    const safetyHeld=Math.min(shelfQty,Number(sku.safety_stock_qty||0));
    const reservedForCustomers=holds.reduce((a,h)=>a+h.copies,0);
    const orderedTotal=Number(sku.store_quantity||0)+(paidItems||[]).filter(item=>item.sku_id===sku.id).reduce((sum,item)=>sum+Number(item.quantity||0),0);
    const shortShipped=Math.max(0,orderedTotal-receivedQty);
    const incentiveNotReceived=!!sku.is_incentive&&receivedQty<=0&&Number(sku.secured_quantity||0)>0;
    receivedSummary.push({
      skuId:sku.id,title:sku.title,variantLabel:sku.variant_label,receivedQty,orderedTotal,
      reservedForCustomers,heldFor:holds.map(h=>({name:h.name,copies:h.copies,orderNumber:h.item.order?.order_number||''})),
      reservedForEbayPresale:reservedForEbay,reservedForPullList:pullHolds.filter(h=>h.rowId).length,pullHeldFor:pullHolds.filter(h=>h.rowId).map(h=>h.name),
      safetyStockHeld:safetyHeld,availableAsNewStock:shelfQty-safetyHeld,
      shortShipped,incentiveNotReceived,
    });
    // Labels: shelf copies (the live listing's unsold copies, then the new
    // row), each preorder hold by name, and eBay buyers' copies flagged.
    if(presaleKeep)labelItems.push({itemId:livePresale.id,skuId:sku.id,copies:presaleKeep});
    if(inserted?.[0]?.id)labelItems.push({itemId:inserted[0].id,skuId:sku.id,copies:newStandaloneCount});
    for(const h of holds)if(h.rowId)labelItems.push({itemId:h.rowId,skuId:sku.id,copies:h.copies,flag:'HOLD · '+(shortCustomerName(h.name)||'WEBSITE PREORDER')});
    for(const h of pullHolds)if(h.rowId)labelItems.push({itemId:h.rowId,skuId:sku.id,copies:1,flag:'PULL · '+(shortCustomerName(h.name)||'PULL LIST')});
    const ebayFlagRowId=inserted?.[0]?.id||livePresale?.id||(presaleRows||[]).find(r=>r.data?.focSkuId===sku.id)?.id||'';
    if(reservedForEbay>0&&ebayFlagRowId)labelItems.push({itemId:ebayFlagRowId,skuId:sku.id,copies:reservedForEbay,flag:'SOLD · EBAY BUYER'});
  }
  // An order is ready to hand over once every item on it has arrived and
  // been reserved -- flips paid orders to ready_for_pickup (nothing further
  // needed) or reserved (still needs an outbound shipment) so My Preorders
  // and staff both see accurate status instead of a paid order sitting there
  // looking identical whether the books are in or still weeks away.
  const orderIds=[...new Set((paidItems||[]).map(item=>item.order_id))];
  const readyOrderIds=[];
  if(orderIds.length){
    const { data:allItems }=await db(`foc_preorder_items?order_id=${inFilter(orderIds)}&select=order_id,status`);
    const { data:orders }=await db(`foc_preorder_orders?id=${inFilter(orderIds)}&select=id,status,fulfillment_method`);
    for(const order of orders||[]){
      if(order.status!=='paid')continue;
      const items=(allItems||[]).filter(item=>item.order_id===order.id);
      // Every item in hand (or already done/cancelled), at least one in hand.
      if(!items.some(item=>item.status==='ready_for_pickup')||!items.every(item=>['ready_for_pickup','shipped','completed','cancelled','refunded'].includes(item.status)))continue;
      const nextStatus=order.fulfillment_method==='pickup'?'ready_for_pickup':'reserved';
      await db(`foc_preorder_orders?id=eq.${order.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:nextStatus})});
      readyOrderIds.push(order.id);
    }
  }
  // "Your books are in" -- each order is told once, the moment its last
  // book arrives (the paid -> ready flip above only ever happens once).
  let notified=[];
  try{notified=await notifyOrdersReady(env,deps,db,storeId,readyOrderIds,auth.user?.id);}catch(e){console.error('FOC receive: arrival notices failed',e);}
  return deps.json({ok:true,createdInventoryCount:created.length,heldCount:receivedSummary.reduce((a,r)=>a+Number(r.reservedForCustomers||0),0),receivedSummary,labelItems,notified,pullHeld:[...pullHeld.values()],warnings:receiveWarnings});
}

async function saveShippingSettings(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,32*1024);if(limited.error)return limited.error;const body=limited.data||{};const storeId=text(body.storeId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:rows}=await db(`store_settings?store_id=eq.${encodeURIComponent(storeId)}&select=id,payment_settings&limit=1`);const row=rows?.[0];if(!row)return deps.json({ok:false,error:'Store settings not found'},404);
  const shipFrom=body.shipFrom||{},parcel=body.defaultParcel||{};const shipping={enabled:body.enabled===true,provider:'shippo',shipFrom:{name:text(shipFrom.name,120),line1:text(shipFrom.line1,200),line2:text(shipFrom.line2,200),city:text(shipFrom.city,120),state:text(shipFrom.state,20).toUpperCase(),zip:text(shipFrom.zip,20),phone:text(shipFrom.phone,40),email:text(shipFrom.email,200)},defaultParcel:{length:text(parcel.length||'12',20),width:text(parcel.width||'9',20),height:text(parcel.height||'1',20),distance_unit:'in',weight:text(parcel.weight||'1',20),mass_unit:'lb'}};
  const payment_settings={...(row.payment_settings||{}),shipping};await db(`store_settings?id=eq.${row.id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({payment_settings})});return deps.json({ok:true,shipping:{...shipping,tokenConfigured:!!env.SHIPPO_API_TOKEN}});
}

async function getShippingSettings(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);const shipping=await shippingSettings(db,env,storeId);
  return deps.json({ok:true,shipping});
}

// ON HOLD -- copies received for paid website preorders sit in their own
// rows (source 'foc_hold', lifecycle 'hold') until the customer has them.
async function focHoldRows(db,storeId,orderId=''){
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=eq.foc_hold&status=eq.in_stock${orderId?`&data->preorderHold->>orderId=eq.${encodeURIComponent(orderId)}`:''}&select=id,created_at,data&order=created_at.asc&limit=1000`);
  return data||[];
}
// Handed over (or shipped): the held rows leave stock as archived -- the sale
// itself was the website order, so nothing new is counted as sold.
async function releaseOrderHolds(db,storeId,orderId,how){
  const rows=await focHoldRows(db,storeId,orderId),at=new Date().toISOString();
  for(const r of rows){
    const d=r.data||{};
    await db(`inventory_items?id=eq.${r.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'archived',data:{...d,qty:0,quantity:0,lifecycle:'',status:'archived',archivedAt:at,archiveReason:(how==='shipped'?'Shipped':'Handed over')+' to '+(d.preorderHold?.customerName||'the customer')+' (preorder '+(d.preorderHold?.orderNumber||'')+')',preorderHold:{...(d.preorderHold||{}),releasedAt:at,releasedHow:how}}})});
  }
  return rows.length;
}
export function holdGroups(rows=[],orders=[],items=[]){
  const byOrder=new Map();
  for(const r of rows){
    const h=r.data?.preorderHold||{};if(!h.orderId)continue;
    const g=byOrder.get(h.orderId)||{orderId:h.orderId,orderNumber:h.orderNumber||'',customerName:h.customerName||'Customer',fulfillment:h.fulfillment||'pickup',heldAt:h.heldAt||r.created_at,books:[]};
    g.books.push({id:r.id,name:text(comicDisplayName(r.data?.name),200),qty:Number(r.data?.qty??r.data?.quantity??0),image:r.data?.image||''});
    byOrder.set(h.orderId,g);
  }
  return [...byOrder.values()].map(g=>{
    const o=orders.find(x=>x.id===g.orderId)||{};
    const its=items.filter(i=>i.order_id===g.orderId);
    return {...g,orderStatus:o.status||'',phone:o.customer_phone||'',stillComing:its.filter(i=>i.status==='committed').map(i=>text(i.sku?.title||'',120)+(i.sku?.variant_label&&!/^cover a$/i.test(i.sku.variant_label)?' · '+text(i.sku.variant_label,80):''))};
  }).sort((a,b)=>String(a.heldAt).localeCompare(String(b.heldAt)));
}
// Pull-list copies on hold, per subscriber.
export function pullHoldGroups(rows=[]){
  const bySub=new Map();
  for(const r of rows){
    if(r.data?.monthlyBoxId)continue;const h=r.data?.pullHold||{};if(!h.subscriptionId||r.data?.preorderHold?.orderId)continue;
    const g=bySub.get(h.subscriptionId)||{subscriptionId:h.subscriptionId,customerName:h.customerName||'Pull-list customer',heldAt:h.heldAt||r.created_at,books:[]};
    g.books.push({id:r.id,name:text(r.data?.name,200),qty:Number(r.data?.qty??r.data?.quantity??0),price:Number(r.data?.priceOverride||r.data?.salePrice||0)});
    if(String(h.heldAt||'')<String(g.heldAt||''))g.heldAt=h.heldAt;
    bySub.set(h.subscriptionId,g);
  }
  return [...bySub.values()].sort((a,b)=>String(a.heldAt).localeCompare(String(b.heldAt)));
}
// A pull-list hold goes back to regular stock: rung up for the customer
// (scan it at the register) or put back on the shelf. The pullHold note
// stays, so receiving again never holds that issue a second time.
async function releasePullHolds(db,storeId,subscriptionId,how){
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=eq.foc_hold&status=eq.in_stock&data->pullHold->>subscriptionId=eq.${encodeURIComponent(subscriptionId)}&select=id,data&limit=200`);
  const at=new Date().toISOString();
  for(const r of (data||[]).filter(r=>!r.data?.monthlyBoxId)){
    const d=r.data||{};
    await db(`inventory_items?id=eq.${r.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...d,source:'foc_receive',lifecycle:'',pullHold:{...(d.pullHold||{}),releasedAt:at,releasedHow:how}}})});
  }
  return (data||[]).filter(r=>!r.data?.monthlyBoxId).length;
}

// ── RESERVE, PAY AT PICKUP (store, 2026-12-20: "send Sean the books we got in.. he can reserve them somehow without
// payment" -- "I want it to show up in the orders section for pull list also"). The comics received lately are on a
// page; a signed-in customer taps RESERVE and one copy goes ON HOLD under their name (its own inventory row, lifecycle
// 'hold', like a pull-list copy -- the register, storefront and eBay won't sell it). Nothing is charged: they pay when
// they pick it up. Staff ring it up (or put it back) from FOC -> ON HOLD or the Orders board.
export const RESERVE_DAYS=30, RESERVE_MAX=40;
const RESERVE_BLOCKED=new Set(['hold','archived','at_show','pulled_ebay','bundled','sold']);
// What a held copy keeps of the shelf row: what it is and its price -- never another row's listing ids or photos.
const RESERVE_KEEP=['name','category','publisher','upc','isbn','cost','market','salePrice','priceOverride','coverPrice','listPrice','image','focSkuId','focCycleId','focReceivedAt','series','issue','variant','onSaleDate','release_date','year','focComicDetail','description','autoFloor'];
export const reserveQty=d=>Math.max(0,Math.floor(Number(d?.qty??d?.quantity??0)||0));
export const reservePrice=d=>Math.round((Number(d?.priceOverride)||Number(d?.salePrice)||Number(d?.market)||Number(d?.coverPrice)||0)*100)/100;
// The dashboard's Status dropdown (Archived, On hold, At show...) saves to the shared status map in KV, not onto the row,
// so the reserve page reads that map too (store, 2026-12-21: archived Darkness blind bags still showed). Newest word wins: the map.
export async function reserveStatusMap(env,storeId){
  try{const raw=await env?.LBA_KV?.get(`lba:${String(storeId||'main').replace(/[^a-zA-Z0-9:_-]/g,'-').slice(0,80)}:inventory_lifecycle`);
    const m=JSON.parse(raw||'{}');return m&&typeof m==='object'&&!Array.isArray(m)?m:{};}catch(_){return {};}
}
export function reservableRow(r,statuses={}){const d=r?.data||{};return !!r&&r.status==='in_stock'&&d.source==='foc_receive'&&!RESERVE_BLOCKED.has(String(statuses?.[r.id]||d.lifecycle||''))&&d.dropship!==true&&d.ownershipType!=='supplier'&&reserveQty(d)>0;}
// The page's list: one entry per book (copies of one cover on several rows add up), A to Z.
export function reserveBooks(rows=[],statuses={}){
  const by=new Map();
  for(const r of rows){if(!reservableRow(r,statuses))continue;const d=r.data,key=String(d.focSkuId||d.name||r.id);
    const b=by.get(key)||{id:r.id,name:text(comicDisplayName(d.name),200),image:/^https:\/\//.test(String(d.image||''))?text(d.image,600):'',price:reservePrice(d),publisher:text(d.publisher,80),onSale:text(d.onSaleDate||d.release_date,10),qty:0,receivedAt:text(d.focReceivedAt||r.created_at,30)};
    b.qty+=reserveQty(d);if(reserveQty(d)>(by.get(key)?.top||0)){b.id=r.id;b.top=reserveQty(d);}by.set(key,b);}
  return [...by.values()].map(({top,...b})=>b).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'}));
}
// Held copies, one group per customer.
export function reserveHoldGroups(rows=[]){
  const by=new Map();
  for(const r of rows){const h=r.data?.reserveHold||{};if(!h.customerId||r.data?.preorderHold?.orderId||r.data?.pullHold?.subscriptionId)continue;
    const g=by.get(h.customerId)||{customerId:h.customerId,customerName:h.customerName||'Customer',heldAt:h.reservedAt||r.created_at,books:[]};
    g.books.push({id:r.id,name:text(r.data?.name,200),qty:reserveQty(r.data),price:reservePrice(r.data),image:text(r.data?.image,600),reservedAt:h.reservedAt||''});
    if(String(h.reservedAt||'')<String(g.heldAt||''))g.heldAt=h.reservedAt;by.set(h.customerId,g);}
  return [...by.values()].sort((a,b)=>String(a.heldAt).localeCompare(String(b.heldAt)));
}
async function reserveNewRows(db,storeId,days=RESERVE_DAYS){
  const since=new Date(Date.now()-days*864e5).toISOString();
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&status=eq.in_stock&data->>source=eq.foc_receive&created_at=gte.${encodeURIComponent(since)}&select=id,status,created_at,data&order=created_at.desc&limit=1500`);
  return data||[];
}
async function myReserveRows(db,storeId,customer){
  if(!customer)return [];
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&status=eq.in_stock&data->>source=eq.foc_hold&data->reserveHold->>customerId=eq.${encodeURIComponent(customer.id)}&select=id,created_at,data&order=created_at.asc&limit=200`);
  return data||[];
}
const reserveMine=rows=>rows.map(r=>({id:r.id,name:text(r.data?.name,200),image:text(r.data?.image,600),price:reservePrice(r.data),reservedAt:r.data?.reserveHold?.reservedAt||''}));
async function publicReserveBooks(request,env,deps,url){
  const storeId=text(url.searchParams.get('store_id'),80);
  if(!UUID_RE.test(storeId))return deps.json({ok:false,error:'store_id required'},400);
  const [rows,statuses]=await Promise.all([reserveNewRows((p,o)=>deps.supabaseAdminFetch(env,p,o),storeId),reserveStatusMap(env,storeId)]);
  const books=reserveBooks(rows,statuses);
  const res=deps.json({ok:true,days:RESERVE_DAYS,books});
  try{res.headers?.set?.('Cache-Control','public, max-age=60');}catch(_){}
  return res;
}
async function myReserves(request,env,deps,url){
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const storeId=text(url.searchParams.get('store_id'),80);
  if(!UUID_RE.test(storeId))return deps.json({ok:false,error:'store_id required'},400);
  const db=(p,o)=>deps.supabaseAdminFetch(env,p,o),customer=await pullListCustomer(db,storeId,auth.user);
  return deps.json({ok:true,name:customer?.name||'',hasCustomer:!!customer,reserved:reserveMine(await myReserveRows(db,storeId,customer))});
}
async function saveReserve(request,env,deps){
  const auth=await deps.requireAuthenticatedUser(request,env);if(auth.error)return auth.error;
  const limited=await deps.readJsonWithLimit(request,4*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),itemId=text(body.itemId,80);
  if(!UUID_RE.test(storeId)||!UUID_RE.test(itemId))return deps.json({ok:false,error:'Pick a book'},400);
  const db=(p,o)=>deps.supabaseAdminFetch(env,p,o),s=encodeURIComponent(storeId);
  let customer=await pullListCustomer(db,storeId,auth.user);
  const mine=await myReserveRows(db,storeId,customer);
  // Cancel: the copy goes back on the shelf (regular stock; the note stays so we can see it was reserved once).
  if(body.cancel===true){
    const r=mine.find(x=>x.id===itemId);if(!r)return deps.json({ok:false,error:'That book is not reserved for you'},404);
    const d=r.data||{};
    await db(`inventory_items?id=eq.${r.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...d,source:'foc_receive',lifecycle:'',reserveHold:{...(d.reserveHold||{}),releasedAt:new Date().toISOString(),releasedHow:'customer_cancelled'}}})});
    return deps.json({ok:true,reserved:reserveMine(mine.filter(x=>x.id!==r.id))});
  }
  if(mine.length>=RESERVE_MAX)return deps.json({ok:false,error:'That\'s '+RESERVE_MAX+' books on hold -- pick some up first, or call us'},409);
  if(!customer){
    const name=text(body.name,80).replace(/\s+/g,' ');
    if(name.length<2)return deps.json({ok:false,error:'Enter your name so the shop knows whose books these are',needsName:true},400);
    const {data:made}=await db('customers',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([{store_id:storeId,name,email:auth.user.email||null,linked_user_id:auth.user.id,notes:'Reserved books on the website'}])});
    customer=made?.[0];if(!customer)return deps.json({ok:false,error:'Could not save -- try again'},502);
  }
  const {data:found}=await db(`inventory_items?id=eq.${encodeURIComponent(itemId)}&store_id=eq.${s}&select=id,status,created_at,data&limit=1`);
  const row=found?.[0];if(!reservableRow(row,await reserveStatusMap(env,storeId)))return deps.json({ok:false,error:'Sorry -- that one just sold out'},409);
  const d=row.data,n=reserveQty(d),stamp=new Date().toISOString(),hold={customerId:customer.id,customerName:text(customer.name,120)||'Customer',email:text(auth.user.email,160),reservedAt:stamp};
  const qtyKey=d.qty!==undefined?'qty':'quantity',guard=`&data->>${qtyKey}=eq.${encodeURIComponent(String(d[qtyKey]))}&status=eq.in_stock`;
  let heldId='';
  if(n===1){
    // The last copy: the shelf row itself goes on hold (no empty row left behind).
    const {data:upd}=await db(`inventory_items?id=eq.${row.id}&store_id=eq.${s}${guard}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data:{...d,source:'foc_hold',lifecycle:'hold',reserveHold:hold}})});
    if(!upd?.length)return deps.json({ok:false,error:'Sorry -- that one just sold out'},409);heldId=row.id;
  }else{
    // One copy comes off the shelf row (only if nobody changed it meanwhile), onto its own held row.
    const {data:upd}=await db(`inventory_items?id=eq.${row.id}&store_id=eq.${s}${guard}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data:{...d,qty:n-1,quantity:n-1}})});
    if(!upd?.length)return deps.json({ok:false,error:'That book just changed -- tap RESERVE again'},409);
    const keep={};for(const k of RESERVE_KEEP)if(d[k]!==undefined)keep[k]=d[k];
    try{const {data:ins}=await db('inventory_items',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify([{store_id:storeId,status:'in_stock',data:{...keep,qty:1,quantity:1,source:'foc_hold',lifecycle:'hold',reserveHold:{...hold,fromItemId:row.id}}}])});heldId=ins?.[0]?.id||'';}
    catch(e){heldId='';}
    if(!heldId){await db(`inventory_items?id=eq.${row.id}&store_id=eq.${s}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...upd[0].data,qty:reserveQty(upd[0].data)+1,quantity:reserveQty(upd[0].data)+1}})});return deps.json({ok:false,error:'Could not reserve it -- try again'},502);}
  }
  return deps.json({ok:true,heldId,reserved:reserveMine(await myReserveRows(db,storeId,customer))});
}
// Staff: reserved copies go back to regular stock -- rung up (scan them at the register) or back on the shelf.
async function releaseReserveHolds(db,storeId,customerId,how){
  const {data}=await db(`inventory_items?store_id=eq.${encodeURIComponent(storeId)}&data->>source=eq.foc_hold&status=eq.in_stock&data->reserveHold->>customerId=eq.${encodeURIComponent(customerId)}&select=id,data&limit=200`);
  const at=new Date().toISOString();
  for(const r of data||[]){const d=r.data||{};await db(`inventory_items?id=eq.${r.id}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({data:{...d,source:'foc_receive',lifecycle:'',reserveHold:{...(d.reserveHold||{}),releasedAt:at,releasedHow:how}}})});}
  return (data||[]).length;
}
async function adminHolds(request,env,deps,url){
  if(request.method==='GET'){
    const storeId=text(url.searchParams.get('store_id'),80);
    const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
    const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
    const rows=await focHoldRows(db,storeId);
    const ids=[...new Set(rows.map(r=>r.data?.preorderHold?.orderId).filter(id=>UUID_RE.test(String(id||''))))];
    const [{data:orders},{data:items}]=ids.length?await Promise.all([
      db(`foc_preorder_orders?id=${inFilter(ids)}&select=id,status,customer_phone`),
      db(`foc_preorder_items?order_id=${inFilter(ids)}&select=order_id,status,sku:comic_skus(title,variant_label)`),
    ]):[{data:[]},{data:[]}];
    return deps.json({ok:true,holds:holdGroups(rows,orders||[],items||[]),pullHolds:pullHoldGroups(rows),reserveHolds:reserveHoldGroups(rows)});
  }
  const limited=await deps.readJsonWithLimit(request,8*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),orderId=text(body.orderId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const reserveCustomerId=text(body.reserveCustomerId,80);
  if(reserveCustomerId){
    if(!UUID_RE.test(reserveCustomerId))return deps.json({ok:false,error:'reserveCustomerId required'},400);
    const how=body.how==='shelf'?'shelf':'rung_up';
    const released=await releaseReserveHolds((path,options)=>deps.supabaseAdminFetch(env,path,options),storeId,reserveCustomerId,how);
    return deps.json({ok:true,released,how});
  }
  const pullSubscriptionId=text(body.pullSubscriptionId,80);
  if(pullSubscriptionId){
    if(!UUID_RE.test(pullSubscriptionId))return deps.json({ok:false,error:'pullSubscriptionId required'},400);
    const how=body.how==='shelf'?'shelf':'rung_up';
    const released=await releasePullHolds((path,options)=>deps.supabaseAdminFetch(env,path,options),storeId,pullSubscriptionId,how);
    return deps.json({ok:true,released,how});
  }
  if(!UUID_RE.test(orderId))return deps.json({ok:false,error:'orderId required'},400);
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,status,fulfillment_method&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Comic preorder not found'},404);
  const how=order.fulfillment_method==='shipping'?'shipped':'completed';
  const released=await releaseOrderHolds(db,storeId,orderId,how==='shipped'?'shipped':'handed_over');
  // The books handed over are done; anything still coming stays committed.
  await db(`foc_preorder_items?order_id=eq.${encodeURIComponent(orderId)}&status=eq.ready_for_pickup`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:how})});
  const {data:left}=await db(`foc_preorder_items?order_id=eq.${encodeURIComponent(orderId)}&select=status`);
  const allDone=(left||[]).length&&(left||[]).every(i=>['completed','shipped','cancelled','refunded'].includes(i.status));
  if(allDone)await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:how,fulfilled_at:new Date().toISOString()})});
  return deps.json({ok:true,released,orderDone:!!allDone,stillComing:(left||[]).filter(i=>i.status==='committed').length});
}
async function adminOrders(request,env,deps,url){
  let storeId=text(url.searchParams.get('store_id'),80),body=null;
  if(request.method==='PATCH'){
    const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
    body=limited.data||{};storeId=text(body.storeId,80);
  }
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  if(request.method==='GET'){
    let {data:orders}=await db(`foc_preorder_orders?store_id=eq.${encodeURIComponent(storeId)}&select=*,cycle:foc_cycles(id,foc_date,customer_cutoff_at,cart_uploaded_at,status)&order=created_at.desc&limit=200`);
    await reconcilePendingFocOrders(env,deps,orders,20);
    ({data:orders}=await db(`foc_preorder_orders?store_id=eq.${encodeURIComponent(storeId)}&select=*,cycle:foc_cycles(id,foc_date,customer_cutoff_at,cart_uploaded_at,status)&order=created_at.desc&limit=200`));
    const ids=(orders||[]).map(order=>order.id);let items=[];
    if(ids.length){({data:items}=await db(`foc_preorder_items?order_id=${inFilter(ids)}&select=*,sku:comic_skus(id,title,variant_label,cover_artist,cover_image_url,on_sale_date,upc)`));}
    return deps.json({ok:true,orders:(orders||[]).map(order=>({...order,items:(items||[]).filter(item=>item.order_id===order.id)}))});
  }
  const orderId=text(body.orderId,80),next=text(body.status,40);
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&store_id=eq.${encodeURIComponent(storeId)}&select=id,status,fulfillment_method&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Comic preorder not found'},404);
  // A paid or reserved order can be closed out by hand too: some books get
  // handed over as they come in, others never arrive, and the store knows
  // when the customer has everything (store, 2026-10-28: "this order is
  // complete" -- no button for an order that was never fully ready).
  const allowed={paid:['completed','shipped'],reserved:['shipped','completed'],ready_for_pickup:['completed'],shipped:['completed']};
  if(!(allowed[order.status]||[]).includes(next))return deps.json({ok:false,error:`A ${order.status.replaceAll('_',' ')} preorder cannot be changed to ${next.replaceAll('_',' ')} here.`},409);
  if(next==='shipped'&&order.fulfillment_method!=='shipping')return deps.json({ok:false,error:'Only shipping preorders can be marked shipped'},409);
  const patch={status:next,fulfilled_at:new Date().toISOString()};
  await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}&store_id=eq.${encodeURIComponent(storeId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
  // Cancelled and refunded books stay that way.
  await db(`foc_preorder_items?order_id=eq.${encodeURIComponent(order.id)}&status=not.in.(cancelled,refunded)`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:next})});
  // Picked up or shipped: its held copies leave stock.
  await releaseOrderHolds(db,storeId,order.id,next==='shipped'?'shipped':'handed_over');
  return deps.json({ok:true,status:next});
}

function focShippoError(data,status){
  const messages=Array.isArray(data?.messages)?data.messages.map(message=>message?.text||message?.message).filter(Boolean).join('; '):'';
  return text(messages||data?.detail||data?.message||`Shippo returned ${status}`,500);
}

function focShippingAddress(order){
  const address=order.shipping_address||{};
  return {
    name:text(order.customer_name||address.name,120),street1:text(address.line1||address.street1,200),street2:text(address.line2||address.street2,200),
    city:text(address.city,120),state:text(address.state,20).toUpperCase(),zip:text(address.zip||address.postal_code,20),country:'US',
    phone:text(order.customer_phone||address.phone,40),email:text(order.customer_email||address.email,200),
  };
}

function focLabelResult(order){
  return {transactionId:order.shipping_label_transaction_id||'',labelUrl:order.shipping_label_url||'',amountCents:Number(order.shipping_label_amount_cents||0),trackingNumber:order.shipping_tracking_number||'',trackingUrl:order.shipping_tracking_url||'',purchasedAt:order.shipping_label_purchased_at||''};
}

async function adminShippingLabel(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),orderId=text(body.orderId,80),action=text(body.action,20);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options),shippoFetch=deps.shippoFetch||fetch;
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Comic preorder not found'},404);
  if(order.fulfillment_method!=='shipping')return deps.json({ok:false,error:'Pickup preorders do not need a shipping label.'},409);
  if(order.shipping_label_transaction_id&&order.shipping_label_url)return deps.json({ok:true,alreadyPurchased:true,label:focLabelResult(order)});
  if(order.status!=='reserved')return deps.json({ok:false,error:'A label can be purchased after every comic has arrived and the shipping order is ready.'},409);
  if(!env.SHIPPO_API_TOKEN)return deps.json({ok:false,error:'Shippo is not configured on this Worker.'},503);

  if(action==='quote'){
    if(!env.LBA_KV)return deps.json({ok:false,error:'Temporary label quotes are unavailable.'},503);
    const cfg=await shippingSettings(db,env,storeId);if(!cfg.enabled||cfg.provider!=='shippo'||!cfg.from.street1||!cfg.from.city||!cfg.from.state||!cfg.from.zip)return deps.json({ok:false,error:'Finish the Shippo ship-from setup before buying a label.'},503);
    const to=focShippingAddress(order);if(!to.name||!to.street1||!to.city||!to.state||!to.zip)return deps.json({ok:false,error:'This preorder needs a complete shipping address before a label can be quoted.'},409);
    const {data:items}=await db(`foc_preorder_items?order_id=eq.${encodeURIComponent(order.id)}&select=quantity`);
    const quantity=Math.max(1,(items||[]).reduce((sum,item)=>sum+Number(item.quantity||0),0));
    const parcel={...cfg.parcel,weight:String(Math.max(Number(cfg.parcel?.weight)||0,(8+quantity*4)/16)),mass_unit:'lb'};
    const response=await shippoFetch('https://api.goshippo.com/shipments/',{method:'POST',headers:{Authorization:`ShippoToken ${env.SHIPPO_API_TOKEN}`,'Content-Type':'application/json','SHIPPO-API-VERSION':'2018-02-08'},body:JSON.stringify({address_from:cfg.from,address_to:to,parcels:[parcel],async:false,metadata:`FOC ${order.order_number}`.slice(0,100)})});
    const data=await response.json().catch(()=>({}));if(!response.ok)return deps.json({ok:false,error:focShippoError(data,response.status)},502);
    const rates=(Array.isArray(data.rates)?data.rates:[]).filter(rate=>rate.object_id&&Number(rate.amount)>=0).map(rate=>({rateId:rate.object_id,amountCents:Math.round(Number(rate.amount)*100),carrier:text(rate.provider,80),service:text(rate.servicelevel?.name||rate.servicelevel?.token,120),estimatedDays:Number(rate.estimated_days||0)||null})).sort((a,b)=>a.amountCents-b.amountCents).slice(0,8);
    if(!rates.length)return deps.json({ok:false,error:'Shippo returned no label rates for this address.'},422);
    const prior=text(order.shipping_service,200).toLowerCase().replace(/\s+/g,' ');
    const recommended=rates.find(rate=>`${rate.carrier} ${rate.service}`.toLowerCase().replace(/\s+/g,' ')===prior)||rates[0];
    for(const rate of rates)await env.LBA_KV.put(`foc-label-rate:${rate.rateId}`,JSON.stringify({...rate,storeId,orderId:order.id}),{expirationTtl:3600});
    return deps.json({ok:true,recommended,customerPaidCents:Number(order.shipping_cents||0),originalService:order.shipping_service||''});
  }

  if(action!=='purchase')return deps.json({ok:false,error:'Choose quote or purchase.'},400);
  if(!env.LBA_KV)return deps.json({ok:false,error:'Request a fresh Shippo label quote first.'},409);
  const rateId=text(body.rateId,120),quote=await env.LBA_KV.get(`foc-label-rate:${rateId}`,'json');
  if(!quote||quote.storeId!==storeId||quote.orderId!==order.id)return deps.json({ok:false,error:'That label quote expired; request a fresh one.'},409);
  const claimPath=`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}&store_id=eq.${encodeURIComponent(storeId)}&status=eq.reserved&fulfillment_method=eq.shipping&shipping_label_transaction_id=is.null&or=(shipping_label_status.is.null,shipping_label_status.eq.failed)&select=*`;
  const {data:claimed}=await db(claimPath,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({shipping_label_status:'purchasing',shipping_label_error:null})});
  if(!claimed?.length){
    const {data:fresh}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);const current=fresh?.[0];
    if(current?.shipping_label_transaction_id&&current?.shipping_label_url)return deps.json({ok:true,alreadyPurchased:true,label:focLabelResult(current)});
    return deps.json({ok:false,error:current?.shipping_label_status==='review_required'?'A prior purchase has an unknown outcome. Check Shippo before trying again.':'A label purchase is already in progress; refresh this order.'},409);
  }
  let response,data;
  try{response=await shippoFetch('https://api.goshippo.com/transactions/',{method:'POST',headers:{Authorization:`ShippoToken ${env.SHIPPO_API_TOKEN}`,'Content-Type':'application/json','SHIPPO-API-VERSION':'2018-02-08'},body:JSON.stringify({rate:rateId,label_file_type:'PDF_4x6',async:false})});data=await response.json().catch(()=>({}));}
  catch(error){await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({shipping_label_status:'review_required',shipping_label_error:text(`Shippo response unavailable: ${error.message}`,500)})});return deps.json({ok:false,error:'Shippo did not return a purchase result. Check Shippo before retrying so a duplicate label is not purchased.'},502);}
  if(!response.ok||data.status!=='SUCCESS'||!data.object_id||!data.label_url){const error=focShippoError(data,response.status);await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({shipping_label_status:'failed',shipping_label_error:error})});return deps.json({ok:false,error},502);}
  const patch={shipping_label_status:'purchased',shipping_label_transaction_id:text(data.object_id,160),shipping_label_url:text(data.label_url,1000),shipping_label_amount_cents:Number(quote.amountCents||0),shipping_tracking_number:text(data.tracking_number,200),shipping_tracking_url:text(data.tracking_url_provider,1000),shipping_label_purchased_at:new Date().toISOString(),shipping_label_error:null};
  await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}&shipping_label_status=eq.purchasing`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify(patch)});
  return deps.json({ok:true,label:focLabelResult(patch)});
}

async function resendAdminOrderEmail(request,env,deps){
  const limited=await deps.readJsonWithLimit(request,16*1024);if(limited.error)return limited.error;
  const body=limited.data||{},storeId=text(body.storeId,80),orderId=text(body.orderId,80);
  const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager']);if(auth.error)return auth.error;
  const db=(path,options)=>deps.supabaseAdminFetch(env,path,options);
  const {data:orders}=await db(`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&store_id=eq.${encodeURIComponent(storeId)}&select=*&limit=1`);
  const order=orders?.[0];if(!order)return deps.json({ok:false,error:'Comic preorder not found'},404);
  if(!['paid','reserved','ready_for_pickup','shipped','completed'].includes(order.status))return deps.json({ok:false,error:'Confirmation email is sent only after payment succeeds.'},409);
  const {data:items}=await db(`foc_preorder_items?order_id=eq.${encodeURIComponent(order.id)}&select=quantity,unit_price_cents,sku_snapshot`);
  const {subject,body:message}=focOrderConfirmationEmail(order,items);
  try{
    await deps.sendEmail(env,order.customer_email,subject,message);
    await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({confirmation_email_sent_at:new Date().toISOString(),confirmation_email_error:null})});
    return deps.json({ok:true,message:'Confirmation email sent.'});
  }catch(error){
    await db(`foc_preorder_orders?id=eq.${encodeURIComponent(order.id)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({confirmation_email_error:text(error.message,500)})}).catch(()=>{});
    return deps.json({ok:false,error:`Confirmation email failed: ${error.message}`},502);
  }
}

export function focOrderConfirmationEmail(order, items) {
  const lines = (items || []).map(item => {
    const snap = item.sku_snapshot || {};
    const label = [snap.title, snap.variantLabel && snap.variantLabel !== 'Cover A' ? snap.variantLabel : ''].filter(Boolean).join(' -- ');
    const release=snap.onSaleDate?` -- releases ${snap.onSaleDate}`:'';
    return `  ${item.quantity} x ${label}  ($${(Number(item.unit_price_cents || 0) / 100).toFixed(2)} each)${release}`;
  }).join('\n');
  const fulfillmentLine = order.fulfillment_method === 'shipping'
    ? `Shipping to: ${[order.shipping_address?.line1 || order.shipping_address?.street1, order.shipping_address?.line2 || order.shipping_address?.street2, order.shipping_address?.city, order.shipping_address?.state, order.shipping_address?.zip || order.shipping_address?.postal_code].filter(Boolean).join(', ')}`
    : 'Pickup in store';
  const body = `Thanks for your comic preorder, ${order.customer_name || ''}!\n\n`
    + `Order ${order.order_number}\n\n${lines}\n\n`
    + `Subtotal: $${(Number(order.subtotal_cents || 0) / 100).toFixed(2)}\n`
    + (order.shipping_cents ? `Shipping: $${(Number(order.shipping_cents) / 100).toFixed(2)}\n` : '')
    + (order.points_redeemed ? `Loyalty points used: ${order.points_redeemed} (-$${(Number(order.points_redeemed) / 100).toFixed(2)})\n` : '')
    + `Total charged: $${(Number(order.total_cents || 0) / 100).toFixed(2)}\n\n`
    + `${fulfillmentLine}\n\n`
    + `We'll be in touch when your comics arrive.`;
  return { subject:`Your comic preorder ${order.order_number} is confirmed`, body };
}

async function recordPaidFocSale(env, order, paymentIntent, deps) {
  const db=deps.supabaseAdminFetch;
  const {data:items}=await db(env,`foc_preorder_items?order_id=eq.${encodeURIComponent(order.id)}&select=id,sku_id,quantity,unit_price_cents,line_total_cents,sku_snapshot`);
  // Store report: comic preorder profit reporting was wrong -- worst on
  // incentive/ratio covers, which routinely get priced well above MSRP as
  // compensation for the order-ratio chase. Real PRH wholesale cost is 50%
  // of MSRP (the same documented rate used everywhere else in this app a
  // comic's cost gets computed -- receiveShipment, /foc/ebay/create-presale)
  // -- NOT 50% of whatever the customer was actually charged, which is what
  // this used to compute. A $20 incentive cover with a $4.99 MSRP was
  // costing out at $10 here instead of the real ~$2.50, understating profit
  // by a lot on exactly the highest-value lines. msrpCents is snapshotted
  // onto sku_snapshot at order-creation time now; orders placed before that
  // existed fall back to a live comic_skus lookup here (msrp practically
  // never changes post-FOC-import, so this stays accurate for old orders
  // too), and only as an absolute last resort (sku since deleted) to the
  // old customer-price-based guess.
  const missingMsrpSkuIds=[...new Set((items||[]).filter(item=>!(item.sku_snapshot||{}).msrpCents&&item.sku_id).map(item=>item.sku_id))];
  const msrpBySkuId=new Map();
  if(missingMsrpSkuIds.length){
    const {data:skuRows}=await db(env,`comic_skus?id=${inFilter(missingMsrpSkuIds)}&select=id,msrp_cents`);
    (skuRows||[]).forEach(row=>msrpBySkuId.set(row.id,Number(row.msrp_cents||0)));
  }
  const paidAt=order.paid_at||new Date().toISOString();
  // The sale total is the whole order; points are one tender, the card the other.
  const pointsCents=Math.max(0,Number(order.points_redeemed||0));
  await db(env,'pos_sales?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:order.id,store_id:order.store_id,subtotal:Number(order.subtotal_cents||0)/100,discount_total:0,tax_total:0,total:(Number(order.total_cents||0)+pointsCents)/100,status:'completed',payment_status:'paid',refundable_remaining_cents:Number(order.total_cents||0),created_by:order.user_id||null,created_at:order.created_at||paidAt,completed_at:paidAt})});
  const lines=(items||[]).map(item=>{
    const quantity=Math.max(1,Number(item.quantity||1));
    const unitPriceCents=Math.max(0,Number(item.unit_price_cents||0));
    const snapshot=item.sku_snapshot||{};
    const msrpCents=Number(snapshot.msrpCents||msrpBySkuId.get(item.sku_id)||0);
    const costCents=Math.round((msrpCents||unitPriceCents)*0.5);
    const extendedCents=Number(item.line_total_cents||unitPriceCents*quantity);
    return {id:`foc-line-${item.id}`,sale_id:order.id,store_id:order.store_id,item_id:item.sku_id||null,title:[snapshot.title,snapshot.variantLabel].filter(Boolean).join(' · ')||'Comic preorder',category:'Comic Preorder',quantity,unit_price:unitPriceCents/100,original_price:extendedCents/100,adjusted_price:extendedCents/100,discount_amount:0,cost_basis:costCents/100,profit:(extendedCents-costCents*quantity)/100,source_id:`foc:${order.order_number}`,image_url:snapshot.coverImageUrl||null};
  });
  const shippingCents=Math.max(0,Number(order.shipping_cents||0));
  if(shippingCents)lines.push({id:`foc-shipping-${order.id}`,sale_id:order.id,store_id:order.store_id,item_id:null,title:'Shipping',category:'Shipping',quantity:1,unit_price:shippingCents/100,original_price:shippingCents/100,adjusted_price:shippingCents/100,discount_amount:0,cost_basis:shippingCents/100,profit:0,source_id:`foc:${order.order_number}`});
  if(lines.length)await db(env,'pos_sale_lines?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(lines)});
  await db(env,'pos_payments?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({id:`foc-payment-${order.id}`,sale_id:order.id,store_id:order.store_id,method:'Website · Comic Preorder',amount:Number(order.total_cents||0)/100,status:'succeeded',provider:'stripe',stripe_mode:order.stripe_mode||null,stripe_payment_intent_id:paymentIntent.id,stripe_charge_id:paymentIntent.latest_charge||null,currency:paymentIntent.currency||order.currency||'usd',amount_cents:Number(order.total_cents||0),processing_fee_paid_by:'platform_account',confirmed_at:paidAt,created_at:order.created_at||paidAt})});
  await recordWebPointsTender(env,db,{storeId:order.store_id,orderRef:`foc:${order.id}`,saleId:order.id,paymentId:`foc-points-${order.id}`,points:pointsCents,at:paidAt});
  return items||[];
}

// A website copy sold after FOC comes out of the same unsold copies the eBay
// presale listing offers. Once paid: store_quantity becomes what's left, and
// any live eBay listing for that cover is brought down to it (with its
// original quantity lowered too, so the cut never reads as eBay sales).
export async function afterFocPaidSync(env, deps, order, skuIds, now = new Date()) {
  const result = { storeQuantity:{}, ebay:[], warnings:[] };
  const db = (path, options) => deps.supabaseAdminFetch(env, path, options);
  const ids = [...new Set(skuIds || [])].filter(Boolean);
  if (!order?.cycle_id || !ids.length) return result;
  const { data:cycles } = await db(`foc_cycles?id=eq.${encodeURIComponent(order.cycle_id)}&select=${catalogCycleSelect()}&limit=1`);
  const cycle = cycles?.[0];
  if (!cycle || !afterFocCycle(cycle, now)) return result;
  const storeId = cycle.store_id || order.store_id;
  const s = encodeURIComponent(storeId);
  const { data:cycleSkus } = await db(`comic_skus?cycle_id=eq.${encodeURIComponent(cycle.id)}&select=id,is_incentive,secured_quantity,on_sale_date,customer_enabled`);
  const left = await afterFocAvailability(db, storeId, cycle, cycleSkus || [], { now });
  const touched = ids.filter(id => left.has(id));
  if (!touched.length) return result;
  for (const id of touched) {
    try {
      await db(`comic_skus?id=eq.${encodeURIComponent(id)}&store_id=eq.${s}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ store_quantity:left.get(id) }) });
      result.storeQuantity[id] = left.get(id);
    } catch (error) { result.warnings.push('store quantity: ' + error.message); }
  }
  const { data:rows } = await db(`inventory_items?store_id=eq.${s}&data->>focCycleId=eq.${encodeURIComponent(cycle.id)}&data->>source=eq.foc_presale&status=in.(presale,in_stock)&select=id,status,data`);
  const live = (rows || []).filter(row => {
    const d = row.data || {};
    return touched.includes(d.focSkuId) && !d.ebayWithdrawnAt && !d.focReceivedAt && (d.ebayOfferId || (d.ebayApiSystem === 'trading' && d.ebayListingId && d.ebaySku)) && Number(d.qty ?? d.quantity ?? 0) > left.get(d.focSkuId);
  });
  if (!live.length) return result;
  let token = '';
  try { token = deps.getEbayUserAccessToken ? await deps.getEbayUserAccessToken(env) : ''; } catch (error) { result.warnings.push('eBay sign-in: ' + error.message); }
  if (!token) { result.warnings.push('eBay listing quantity not lowered -- no eBay connection'); return result; }
  for (const row of live) {
    const d = row.data;
    const current = Number(d.qty ?? d.quantity ?? 0);
    const target = left.get(d.focSkuId);
    const reviser = d.ebayApiSystem === 'trading' ? deps.ebayReviseVariationQuantityTrading : deps.ebayReviseOfferQuantity;
    if (typeof reviser !== 'function') { result.warnings.push('eBay listing ' + (d.ebayListingId || row.id) + ' still lists ' + current + ' -- lower it to ' + target); continue; }
    try {
      if (d.ebayApiSystem === 'trading') await deps.ebayReviseVariationQuantityTrading(token, d.ebayListingId, d.ebaySku, target);
      else await deps.ebayReviseOfferQuantity(env, token, d.ebayOfferId, target);
      const original = Math.max(target, Number(d.focPresaleOriginalQty || current) - (current - target));
      await db(`inventory_items?id=eq.${row.id}&store_id=eq.${s}`, { method:'PATCH', headers:{ Prefer:'return=minimal' }, body:JSON.stringify({ data:{ ...d, qty:target, quantity:target, focPresaleOriginalQty:original, afterFocWebsiteSyncAt:new Date(now).toISOString() } }) });
      result.ebay.push({ id:row.id, skuId:d.focSkuId, from:current, to:target });
    } catch (error) { result.warnings.push('eBay listing ' + (d.ebayListingId || row.id) + ': ' + error.message); }
  }
  return result;
}

export async function syncFocStripeEvent(env, event, deps) {
  const object=event.data?.object||{};if(!event.type.startsWith('payment_intent.')||object.metadata?.source!=='foc_preorder')return;
  const orderId=text(object.metadata?.foc_order_id,80);if(!orderId)return;
  let status=object.status;if(event.type==='payment_intent.succeeded')status='paid';else if(event.type==='payment_intent.payment_failed')status='payment_failed';else if(event.type==='payment_intent.canceled')status='cancelled';
  const paidAt=new Date().toISOString();const patch={status,stripe_charge_id:object.latest_charge||null};if(status==='paid')patch.paid_at=paidAt;if(status==='cancelled')patch.cancelled_at=paidAt;
  let paidItems=[];let paidOrder=null;
  if(status==='paid'){
    const {data:orders}=await deps.supabaseAdminFetch(env,`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&stripe_payment_intent_id=eq.${encodeURIComponent(object.id)}&select=*&limit=1`);
    const existingOrder=orders?.[0];paidOrder=existingOrder||null;
    if(existingOrder){
      paidItems=await recordPaidFocSale(env,{...existingOrder,paid_at:existingOrder.paid_at||paidAt},object,deps);
      // Points on the comics themselves, not shipping. recordPaidFocSale has
      // just written the pos_sales row (id = order id) the award hangs off.
      // Nothing is earned on the part paid with points.
      await awardWebOrderLoyalty(env,deps.supabaseAdminFetch,{storeId:existingOrder.store_id,saleId:existingOrder.id,amountDollars:Math.max(0,Number(existingOrder.subtotal_cents||0)-Number(existingOrder.points_redeemed||0))/100,userId:existingOrder.user_id,name:existingOrder.customer_name,email:existingOrder.customer_email,phone:existingOrder.customer_phone});
    }
  }
  // status=neq.paid on the paid transition doubles as the idempotency guard --
  // Stripe can and does redeliver the same webhook event more than once. If
  // the row was already 'paid' this update matches zero rows, so the
  // confirmation email below only ever fires on the genuine first transition,
  // never on a redelivered duplicate.
  const guard = status==='paid' ? '&status=neq.paid' : '';
  const { data:updated } = await deps.supabaseAdminFetch(env,`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}&stripe_payment_intent_id=eq.${encodeURIComponent(object.id)}${guard}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});
  const order = updated?.[0];
  // A cancelled PaymentIntent can never be paid, so held points go back.
  if(status==='cancelled'&&order?.points_redeemed)await releaseWebOrderPoints(env,deps.supabaseAdminFetch,order.store_id,`foc:${order.id}`);
  if(status==='paid'&&order){
    await deps.supabaseAdminFetch(env,`foc_preorder_items?order_id=eq.${encodeURIComponent(orderId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'committed'})});
    const skuIds=[...new Set((paidItems||[]).map(item=>item.sku_id).filter(Boolean))];
    if(skuIds.length&&order.user_id){
      const {data:lists}=await deps.supabaseAdminFetch(env,`foc_pick_lists?store_id=eq.${encodeURIComponent(order.store_id)}&user_id=eq.${encodeURIComponent(order.user_id)}&select=id`);
      const listIds=(lists||[]).map(list=>list.id);
      if(listIds.length)await deps.supabaseAdminFetch(env,`foc_pick_list_items?pick_list_id=${inFilter(listIds)}&sku_id=${inFilter(skuIds)}`,{method:'DELETE',headers:{Prefer:'return=minimal'}});
    }
  }
  // Runs on every paid delivery, not just the first: the Stripe webhook and
  // the customer's own confirm call both land here, and the sync is
  // idempotent (it recomputes what's left), so whichever has the eBay
  // connection finishes the job.
  if(status==='paid'&&paidOrder){
    try{
      const skuIds=[...new Set((paidItems||[]).map(item=>item.sku_id).filter(Boolean))];
      const synced=await afterFocPaidSync(env,deps,paidOrder,skuIds.length?skuIds:((await deps.supabaseAdminFetch(env,`foc_preorder_items?order_id=eq.${encodeURIComponent(orderId)}&select=sku_id`)).data||[]).map(item=>item.sku_id));
      if(synced.warnings.length)console.error('After-FOC sync:',synced.warnings.join('; '));
    }catch(error){console.error('After-FOC sync failed',error);}
  }
  if (status==='paid' && order?.customer_email && typeof deps.sendEmail === 'function') {
    try {
      const items=paidItems.length?paidItems:(await deps.supabaseAdminFetch(env,`foc_preorder_items?order_id=eq.${encodeURIComponent(orderId)}&select=quantity,unit_price_cents,sku_snapshot`)).data;
      const { subject, body } = focOrderConfirmationEmail(order, items);
      await deps.sendEmail(env, order.customer_email, subject, body);
      await deps.supabaseAdminFetch(env,`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({confirmation_email_sent_at:new Date().toISOString(),confirmation_email_error:null})});
    } catch (error) {
      await deps.supabaseAdminFetch(env,`foc_preorder_orders?id=eq.${encodeURIComponent(orderId)}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({confirmation_email_error:text(error.message,500)})}).catch(()=>{});
      console.error(JSON.stringify({ message:'FOC preorder confirmation email failed', error:error.message, orderId }));
    }
  }
}

// One whole FOC week for the /preorders page (~1 MB from the database).
// Every visitor opening a week used to read it fresh -- crawlers that run
// the page included -- which was much of the database's data transfer
// (2026-10-31, Free Plan egress at 172%). Visitors now share one copy per
// week for up to 3 minutes; checkout still checks stock and incentives live.
const isCacheableCycleId=id=>/^[0-9a-f-]{36}$/i.test(String(id||''));
export async function sharedCycleCatalog(env,storeId,distributor,cycleId,load){
  if(!env?.LBA_KV)return load();
  const items=await cachedPublicCatalog(env,null,'preorder-cycle:'+storeId+':'+distributor+':'+cycleId,async()=>{const catalog=await load();return catalog?[catalog]:[];},{freshMs:180000,maxAgeMs:180000,staleMs:3600000,timeoutMs:20000});
  return items[0]||null;
}

export async function handleFocRequest(request, env, url, deps) {
  const path=url.pathname;
  if(path==='/preorders/catalog'&&request.method==='GET')return preorderDirectory(env,deps,url);
  if(path.startsWith('/preorder/')&&request.method==='GET'){
    const rest=path.slice('/preorder/'.length).split('/');
    const skuId=decodeURIComponent(rest[0]||'');
    const providedSlug=rest[1]?decodeURIComponent(rest[1]):'';
    try{return skuId?await preorderDetailPage(env,deps,skuId,providedSlug):notFoundPreorderPage(deps);}catch{return preorderUnavailablePage(deps,path);}
  }
  if(path==='/sitemap-preorders.xml'&&request.method==='GET'){try{return await preorderSitemap(env,deps);}catch{return preorderUnavailablePage(deps,path);}}
  if(path==='/public/shipping/quotes'&&request.method==='POST')return quoteShipping(request,env,deps);
  if(path==='/public/preorders'&&request.method==='GET'){
    const storeId=text(url.searchParams.get('store_id'),80);const db=(p,o)=>deps.supabaseAdminFetch(env,p,o);const requestedLimit=Number.parseInt(url.searchParams.get('limit'),10);const requestedPage=Number.isFinite(requestedLimit)&&requestedLimit>0?{limit:requestedLimit,offset:Number.parseInt(url.searchParams.get('offset'),10)||0}:null;
    const distributor=url.searchParams.get('distributor')===LUNAR?LUNAR:PRH;
    const requestedCycle=url.searchParams.get('cycle')||'';
    const catalog=!requestedPage&&isCacheableCycleId(requestedCycle)
      ? await sharedCycleCatalog(env,storeId,distributor,requestedCycle,()=>loadCatalog(db,storeId,requestedCycle,false,undefined,undefined,null,distributor))
      : await loadCatalog(db,storeId,requestedCycle,false,undefined,undefined,requestedPage,distributor);
    return catalog?deps.json({ok:true,...catalog}):deps.json({ok:false,error:'No FOC catalog is published yet'},404);
  }
  if(path==='/public/comics/new-releases'&&request.method==='GET')return newReleasesCatalog(env,deps,url);
  if(path==='/public/preorders/weeks'&&request.method==='GET'){
    const storeId=text(url.searchParams.get('store_id'),80);const db=(p,o)=>deps.supabaseAdminFetch(env,p,o);
    const distributor=url.searchParams.get('distributor')===LUNAR?LUNAR:PRH;
    if(url.searchParams.get('summary')==='1'){const cycles=await loadCycleSummaries(db,storeId,distributor);return deps.json({ok:true,cycles});}
    const cycles=await loadAllCatalogs(db,storeId,false,distributor);return deps.json({ok:true,cycles});
  }
  if(path==='/public/preorders/checkout'&&request.method==='POST')return preorderCheckout(request,env,deps);
  if(path==='/public/preorders/picks'&&request.method==='GET')return savedPicks(request,env,deps,url);
  if(path==='/public/preorders/picks'&&request.method==='PUT')return savePicks(request,env,deps);
  if(path==='/public/preorders/picks'&&(request.method==='PATCH'||request.method==='DELETE'))return mutateSavedPicks(request,env,deps);
  if(path==='/public/preorders/waitlist'&&request.method==='POST')return waitlist(request,env,deps);
  if(path==='/public/preorders/my'&&request.method==='GET')return myPreorders(request,env,deps,url);
  if(path==='/public/preorders/reserve/books'&&request.method==='GET')return publicReserveBooks(request,env,deps,url);
  if(path==='/public/preorders/reserve'&&request.method==='GET')return myReserves(request,env,deps,url);
  if(path==='/public/preorders/reserve'&&request.method==='POST')return saveReserve(request,env,deps);
  if(path==='/public/preorders/pull-list/series'&&request.method==='GET')return publicPullListSeries(request,env,deps,url);
  if(path==='/public/preorders/pull-list'&&request.method==='GET')return myPullList(request,env,deps,url);
  if(path==='/public/preorders/pull-list'&&request.method==='POST')return savePullList(request,env,deps);
  if(path==='/public/preorders/cancel'&&request.method==='POST')return cancelPreorder(request,env,deps);
  if(path==='/public/preorders/resume'&&request.method==='POST')return resumePreorderPayment(request,env,deps);
  if(path==='/foc/admin/import'&&request.method==='POST'){
    const storeId=text(request.headers.get('X-Store-Id'),80);
    return url.searchParams.get('distributor')===LUNAR?importLunar(request,env,deps,storeId):importPrh(request,env,deps,storeId);
  }
  if(path==='/foc/admin/cycles'&&(request.method==='GET'||request.method==='PATCH'))return adminCycle(request,env,deps,url);
  if(path==='/foc/admin/week-summary'&&request.method==='GET'){
    const storeId=text(url.searchParams.get('store_id'),80);const auth=await deps.requireStoreUser(request,env,storeId,['owner','admin','manager','employee']);if(auth.error)return auth.error;
    const result=await loadWeekSummary((p,o)=>deps.supabaseAdminFetch(env,p,o),storeId,{week:url.searchParams.get('week')});
    return deps.json({ok:true,...result});
  }
  if(path==='/foc/admin/sku'&&request.method==='PATCH')return adminSku(request,env,deps);
  if(path==='/foc/admin/prh-submission'&&(request.method==='GET'||request.method==='POST'))return adminPrhSubmission(request,env,deps,url);
  if(path==='/foc/admin/end-ebay-listings'&&request.method==='POST')return adminEndFocEbayListings(request,env,deps);
  if(path==='/foc/admin/end-sold-out-ebay-presales'&&request.method==='POST')return endSoldOutFocPresales(request,env,deps);
  if(path==='/foc/admin/prh-cart-import'&&request.method==='POST')return adminImportPrhCart(request,env,deps);
  if(path==='/foc/admin/ebay-match-order'&&request.method==='POST')return adminMatchEbayToOrder(request,env,deps);
  if(path==='/foc/admin/orphaned-ebay-listings'&&request.method==='GET')return adminScanOrphanedEbayListings(request,env,deps,url);
  if(path==='/foc/admin/orphaned-ebay-listings/end'&&request.method==='POST')return adminEndOrphanedEbayListings(request,env,deps);
  if(path==='/foc/admin/export'&&request.method==='GET')return exportPrh(env,deps,url,request);
  if(path==='/foc/admin/intelligence'&&request.method==='GET')return focIntelligence(request,env,deps,url);
  if(path==='/foc/admin/find-books'&&request.method==='GET')return adminFindBooks(request,env,deps,url);
  if(path==='/foc/admin/connecting-covers'&&request.method==='GET')return adminConnectingCovers(request,env,deps,url);
  if(path==='/foc/admin/comic-sell-through'&&request.method==='GET')return adminComicSellThrough(request,env,deps,url);
  if(path==='/foc/admin/comic-demand'&&request.method==='GET')return adminComicDemand(request,env,deps,url);
  if(path==='/foc/admin/cover-market'&&request.method==='POST')return adminCoverMarket(request,env,deps);
  if(path==='/foc/admin/ebay-presale-edit'&&request.method==='POST')return adminEbayPresaleEdit(request,env,deps);
  if(path==='/foc/admin/presale-stock-check'&&request.method==='GET')return adminPresaleStockCheck(request,env,deps,url);
  if(path==='/foc/admin/ebay-listings-check'&&request.method==='GET')return adminEbayListingsCheck(request,env,deps,url);
  if(path==='/foc/admin/ebay-listings-check/mark-ended'&&request.method==='POST')return adminEbayListingsMarkEnded(request,env,deps);
  if(path==='/foc/admin/ebay-listings-check/set-quantity'&&request.method==='POST')return adminEbayListingsSetQuantity(request,env,deps);
  if(path==='/foc/admin/ebay-listings-check/match-ebay'&&request.method==='POST')return adminEbayListingsMatchEbay(request,env,deps);
  if(path==='/foc/admin/ebay-listings'&&request.method==='GET')return adminEbayListings(request,env,deps,url);
  if(path==='/foc/admin/ebay-listings/revise'&&request.method==='POST')return adminEbayListingRevise(request,env,deps);
  if(path==='/foc/admin/ebay-listings/to-dashboard'&&request.method==='POST')return adminEbayListingToDashboard(request,env,deps);
  if(path==='/foc/admin/presale-stock-fix'&&request.method==='POST')return adminPresaleStockFix(request,env,deps);
  if(path==='/foc/admin/pick-list'&&request.method==='GET')return adminPickList(request,env,deps,url);
  if(path==='/foc/admin/pull-list-needs'&&request.method==='GET')return adminPullListNeeds(request,env,deps,url);
  if(path==='/foc/admin/notify-arrivals'&&request.method==='POST')return adminNotifyArrivals(request,env,deps);
  if(path==='/foc/admin/late-books'&&request.method==='GET')return adminLateBooks(request,env,deps,url);
  if(path==='/foc/admin/holds'&&(request.method==='GET'||request.method==='POST'))return adminHolds(request,env,deps,url);
  if(path==='/foc/admin/holds/set-aside'&&request.method==='POST')return adminSetAsideHold(request,env,deps);
  if(path==='/foc/admin/stock-health'&&request.method==='GET')return adminStockHealth(request,env,deps,url);
  if(path==='/foc/admin/orders'&&(request.method==='GET'||request.method==='PATCH'))return adminOrders(request,env,deps,url);
  if(path==='/foc/admin/orders/email'&&request.method==='POST')return resendAdminOrderEmail(request,env,deps);
  if(path==='/foc/admin/orders/label'&&request.method==='POST')return adminShippingLabel(request,env,deps);
  if(path==='/foc/admin/receive'&&request.method==='POST')return receiveShipment(request,env,deps);
  if(path==='/foc/admin/read-slip'&&request.method==='POST')return readPackingSlip(request,env,deps);
  if(path==='/foc/admin/shipping-settings'&&request.method==='GET')return getShippingSettings(request,env,deps,url);
  if(path==='/foc/admin/shipping-settings'&&request.method==='PATCH')return saveShippingSettings(request,env,deps);
  return deps.json({ok:false,error:'FOC route not found'},404);
}
