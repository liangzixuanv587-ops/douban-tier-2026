import { MOBILE_UA, buildPosterProxyUrl, jsonResponse } from '../_lib.js';

export async function onRequestGet(context) {
  const q = (new URL(context.request.url).searchParams.get('q') || '').trim();
  if (!q) return jsonResponse({ items: [] });

  try {
    const r = await fetch(`https://m.douban.com/rexxar/api/v2/search/movie?q=${encodeURIComponent(q)}&start=0&count=10`, {
      headers: { 'User-Agent': MOBILE_UA, 'Referer': 'https://m.douban.com/search/', 'Accept-Language': 'zh-CN,zh;q=0.9' },
    });
    const j = await r.json();
    const items = [];
    if (Array.isArray(j.items)) {
      for (const entry of j.items) {
        if (entry.layout !== 'subject' && entry.target_type !== 'movie' && entry.target_type !== 'tv') continue;
        const t = entry.target;
        if (!t || !t.id || !t.title) continue;
        const rawPic = t.cover_url || (t.pic && (t.pic.large || t.pic.normal)) || '';
        items.push({
          id: String(t.id),
          title: t.title,
          year: String(t.year || ''),
          subtype: entry.target_type === 'tv' ? 'tv' : 'movie',
          poster: buildPosterProxyUrl(rawPic),
          rawPoster: rawPic,
          watchDate: new Date().toISOString().slice(0, 10),
          watchYear: String(new Date().getFullYear()),
          userRating: 0,
          doubanRating: t.rating && typeof t.rating.value === 'number' ? Number(t.rating.value.toFixed(1)) : 0,
          comment: '',
          tags: [],
          genres: [],
          directors: [],
          subtitle: t.card_subtitle || '',
          url: `https://movie.douban.com/subject/${t.id}/`,
        });
      }
    }
    return jsonResponse({ items }, 200, { 'Cache-Control': 'public, max-age=600' });
  } catch (err) {
    return jsonResponse({ error: `搜索豆瓣失败：${err.message}`, items: [] }, 502);
  }
}
