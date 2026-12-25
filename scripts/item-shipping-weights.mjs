import {packageFor} from './shipping-package.mjs';
// Existing configured packages are estimates, not scale measurements. Do not guess
// unknown collectibles, incomplete bundles, or supplier selling units.
export function shippingWeightProposal(item={},price=0,now=new Date().toISOString()){
 if(Number(item.shipWeightOz)>0)return null;
 const supplier=item.dropship===true||item.ownershipType==='supplier';
 if(supplier){
  const unit=Number(item.supplierUnitWeightOz);
  if(String(item.vendor||'').toUpperCase()!=='BCW'||!(unit>0&&unit<=31998)||!/^https:\/\/www\.bcwsupplies\.com\//.test(item.supplierWeightSourceUrl||''))return null;
  return {shipWeightOz:Math.ceil((unit+2)*100)/100,shipContentsOz:unit,shipWeightSource:'bcw_catalog',shipWeightProfile:'BCW unit + 2 oz packing',shipWeightRecordedAt:now,shipWeightNeedsReview:true};
 }
 if(item.isBundle||item.bundleMemberIds?.length||/\b(omnibus|hardcover|trade paperback|graphic novel|compendium|collected edition|box set|lot)\b/i.test([item.name,item.productType,item.configuration].filter(Boolean).join(' '))||!/^(comic|comics|sports|sports cards|pokemon tcg|pokemon|magic: the gathering|magic|mtg|tcg|disney lorcana)$/i.test(String(item.category||'').trim()))return null;
 const pkg=packageFor({...item,shipWeightOz:0,shipWeightSource:''},price);
 if(/^TCGplayer Product #/i.test(item.name||'')||(pkg.kind==='box'&&!/\b(box|display|case|sealed)\b/i.test([item.name,item.productType,item.configuration].filter(Boolean).join(' '))))return null;
 return {shipWeightOz:pkg.weightOz,shipDims:item.shipDims||`${pkg.length} x ${pkg.width} x ${pkg.height}`,shipContentsOz:0,shipWeightSource:'package_profile',shipWeightProfile:pkg.kind,shipWeightRecordedAt:now,shipWeightNeedsReview:true};
}
export function parseShippingDimensions(value){
 const text=String(value||'').trim();if(!text)return '';
 const m=text.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)$/i);
 if(!m||m.slice(1).some(n=>!(Number(n)>0&&Number(n)<=200)))throw Error('Enter package dimensions as length x width x height in inches.');
 return m.slice(1).map(Number).join(' x ');
}
