// Public shopping paths only. No prices, inventory claims, or private data.
export const shoppingDiscoveryPaths=['/preorders','/bcw','/toploader-size-guide','/comic-bags-boards-size-guide'];
export function shoppingDiscoveryHtml(path){
  const comics=path==='/preorders';
  const title=comics?'Comic preorders, exact covers & pull lists':'Find supplies for your collection';
  const text=comics?'Choose an issue and its specific cover before the listed order deadline. Preorders ship after the books arrive; check the release date and availability on each cover.':'Use the size guides to check your card or comic before choosing sleeves, holders, bags or boards. Review the dimensions and availability on the product page.';
  const links=comics?[
    ['/preorders/catalog','Browse currently orderable comic covers'],
    ['/category/peach-momoko-variant-covers','Shop Peach Momoko comics & variant covers'],
    ['/category/comics','Shop comics already in stock'],
    ['/articles/comic-preorders-foc-variant-cover-guide','How FOC and exact-cover preorders work']
  ]:[
    ['/bcw','Shop BCW supplies'],
    ['/category/supplies','Browse available collector supplies'],
    ['/toploader-size-guide','Toploader thickness & patch-card holder guide'],
    ['/comic-bags-boards-size-guide','Comic bags & boards size guide']
  ];
  return `<section id="mp-shopping-discovery" aria-labelledby="mp-shopping-discovery-title" style="box-sizing:border-box;max-width:1200px;margin:20px auto;padding:20px clamp(16px,4vw,36px);background:var(--wo-surface);color:var(--wo-text);border:1px solid var(--wo-border);border-radius:12px"><h2 id="mp-shopping-discovery-title" style="font:750 clamp(20px,3vw,28px)/1.2 system-ui;margin:0 0 10px;color:inherit">${title}</h2><p style="max-width:850px;line-height:1.5">${text}</p><nav aria-label="Related shopping pages" style="display:flex;flex-wrap:wrap;gap:12px 24px">${links.filter(([href])=>href!==path).map(([href,label])=>`<a href="${href}" style="color:var(--wo-accent);text-decoration:underline;min-height:44px;display:inline-flex;align-items:center">${label}</a>`).join('')}</nav></section>`;
}
export function matchesPeachMomoko(item){
  return item?.categorySlug==='comics' && /\bpeach\s+momoko\b/i.test([item.name,item.variant,item.comic?.coverArtist].filter(Boolean).join(' '));
}
