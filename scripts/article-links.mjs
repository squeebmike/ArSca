// Links from shop pages to the collector articles that fit them.
import { articleTopics, sameComic } from './comic-articles.mjs';

const norm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// "MTG Star Trek: Set Checklists..." -> "star trek"; "Pokémon Delta Reign: ..." -> "delta reign".
export function articleSubject(article) {
  const head = String(article?.title || '').split(/:\s/)[0];
  return norm(head).replace(/^(?:mtg|pokemon|magic the gathering)\s+/, '');
}

const CATEGORY_TOPIC = { pokemon: 'pokemon', mtg: 'mtg', 'sports-cards': 'sports-cards', comics: 'comics' };

export function topicArticles(articles, categorySlug, limit = 3) {
  const topic = CATEGORY_TOPIC[categorySlug];
  if (!topic) return [];
  return (articles || []).filter(a => articleTopics(a).includes(topic)).slice(0, limit);
}

// The one article about this item's set (cards) or this book (comics), if any.
export function articleForItem(item, articles) {
  if (!item || !articles?.length) return null;
  if (item.categorySlug === 'comics') {
    return articles.find(a => (a.books || []).some(book => sameComic(book, item.name))) || null;
  }
  const topic = CATEGORY_TOPIC[item.categorySlug];
  if (!topic || topic === 'comics') return null;
  const text = ` ${norm(`${item.set || ''} ${item.year || ''} ${item.name || ''}`)} `;
  let best = null;
  for (const a of articles) {
    if (!articleTopics(a).includes(topic)) continue;
    const subject = articleSubject(a);
    if (subject.length < 5 || !text.includes(` ${subject} `)) continue;
    if (!best || subject.length > articleSubject(best).length) best = a;
  }
  return best;
}

export function articleLinksHtml(list, esc, heading = 'Read more') {
  if (!list?.length) return '';
  return `<section class="mp-article-links" style="margin:24px 0"><h2 style="font-size:20px;margin:0 0 8px">${esc(heading)}</h2><ul style="margin:0;padding-left:18px">${list.map(a => `<li style="margin:0 0 6px"><a href="/articles/${esc(a.slug)}">${esc(a.title)}</a></li>`).join('')}</ul><p style="margin:8px 0 0"><a href="/articles">All articles →</a></p></section>`;
}
