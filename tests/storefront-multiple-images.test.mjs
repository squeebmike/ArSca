import {merchantShippingWeight} from '../scripts/google-shopping-feed.mjs';
import {customerProductType} from '../scripts/storefront-presentation.mjs';
import {comicDisplayName} from '../scripts/comic-display-name.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync('cloudflare-worker-full.js','utf8');
const start=source.indexOf('function storefrontCleanText');
const end=source.indexOf('\nfunction json(',start);
assert.ok(start>=0&&end>start,'storefront shaping helpers must exist');
const context={merchantShippingWeight,customerProductType,comicDisplayName,offerAllowed:()=>false,roundUpToDollar:value=>Math.ceil(Number(value)||0),marketRulePrice:value=>Math.ceil(Number(value)||0)};
vm.runInNewContext(source.slice(start,end)+';this.shapeStorefrontItem=shapeStorefrontItem;',context);
const publisherCopy='<p>The &lsquo;Cats &amp; friends.</p><p>Read &#35;1 &mdash; now.</p><script>doNotRun()</script>';
assert.equal(context.storefrontDescriptionText(publisherCopy),'The ‘Cats & friends. Read #1 — now.');
assert.equal(context.storefrontDescriptionText('2 < 3 and &lt;special&gt;'),'2 < 3 and <special>');
assert.equal(context.storefrontDescriptionText('&#x110000;'),'&#x110000;');
assert.equal(context.shapeStorefrontItem({id:'weighted',data:{shipWeightOz:8}}).shippingWeight,'8 oz');
const originalDescription={description:publisherCopy};
assert.equal(context.shapeStorefrontItem({id:'description',data:originalDescription}).description,'The ‘Cats & friends. Read #1 — now.');
assert.equal(originalDescription.description,publisherCopy,'public text cleanup never edits source inventory');
assert.equal(context.shapeStorefrontItem({id:'internal-barcode',data:{barcode:'036000291452'}}).gtinCandidates.length,0,'a store-internal barcode is not a verified global product identifier');
assert.equal(context.shapeStorefrontItem({id:'supplier-upc',data:{upc:'036000291452'}}).gtinCandidates[0],'036000291452');

const primary='https://example.com/front.jpg';
const second='https://example.com/back.jpg';
const third='https://example.com/detail.jpg';
const item=context.shapeStorefrontItem({id:'multi-1',status:'in_stock',data:{name:'Multi-photo item',category:'Sports',quantity:1,thumbnail:primary,photos:[second,primary],images:[third,second]}});
assert.equal(context.shapeStorefrontItem({id:'secret-sealed',data:{category:'MTG',productType:'Secret Lair',variant:'Factory Sealed'}}).isSealed,true);
assert.equal(context.shapeStorefrontItem({id:'secret-single',data:{category:'MTG',productType:'Secret Lair',variant:'Foil'}}).isSealed,false,'the Secret Lair product type alone does not make a single sealed');
assert.equal(context.shapeStorefrontItem({id:'legacy-secret',data:{category:'MTG',itemType:'Secret Lair',finish:'Factory Sealed'}}).isSealed,true,'legacy product and finish fields use the same explicit sealed signal');
assert.equal(item.image,primary,'the selected primary image must remain first');
assert.deepEqual(Array.from(item.photos),[primary,second,third],'photos and images must merge in order without duplicates');

const imagesOnly=context.shapeStorefrontItem({id:'multi-2',status:'in_stock',data:{name:'Scout item',category:'Collectibles',quantity:1,images:[second,third]}});
assert.equal(imagesOnly.image,second,'an older images-only item must still receive a storefront primary image');
assert.deepEqual(Array.from(imagesOnly.photos),[second,third]);

console.log('Public storefront multi-image normalization checks passed.');

// List queries project only fields used by storefront shaping, preserving
// real price/photo/printing identity without downloading private raw payloads.
const projectionStart=source.indexOf('const STOREFRONT_DATA_KEYS=');
const projectionEnd=source.indexOf('async function fetchAllListableStorefrontItems(',projectionStart);
vm.runInNewContext(source.slice(projectionStart,projectionEnd)+';this.projectRow=storefrontProjectedRow;this.projectKeys=STOREFRONT_DATA_KEYS;this.publicSelect=STOREFRONT_SELECT;',context);
const full={id:'projection',status:'in_stock',data:{shipWeightOz:8,name:'Exact card',category:'Magic',set:'Secret Lair',quantity:2,priceOverride:17,photoDataUrl:'https://example.com/own.jpg',isSealed:true,onlineListed:true,raw:{scryfallId:'printing-id',tcgPlayerId:123,setCode:'sld',privateCost:999},privateCost:999}};
const projected={id:full.id,status:full.status,...Object.fromEntries(context.projectKeys.map(k=>['sf_'+k,full.data[k]??null])),sf_raw_scryfallId:'printing-id',sf_raw_tcgPlayerId:123,sf_raw_setCode:'sld'};
assert.deepEqual(JSON.parse(JSON.stringify(context.shapeStorefrontItem(context.projectRow(projected)))),JSON.parse(JSON.stringify(context.shapeStorefrontItem(full))));
assert.ok(!context.publicSelect.includes('privateCost')&&!context.publicSelect.includes(',data,'));
console.log('Public projection preserves listing identity, price, quantity and original photos');
