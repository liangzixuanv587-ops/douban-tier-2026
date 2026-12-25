import { MOBILE_UA, buildPosterProxyUrl, getDemoDataset, jsonResponse } from '../_lib.js';

export async function onRequestGet(context) {
  const cache = caches.default;
  const cacheKey = new Request(context.request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const headers = {
    'User-Agent': MOBILE_UA,
    'Referer': 'https://m.douban.com/movie/',
    'Accept-Language': 'zh-CN,zh;q=0.9',
  };

  const sources = [
    'https://m.douban.com/rexxar/api/v2/movie/recommend?refresh=0&start=0&count=50&selected_categories=%7B%7D&uncollect=false&tags=2026',
    'https://m.douban.com/rexxar/api/v2/movie/recommend?refresh=0&start=50&count=30&selected_categories=%7B%7D&uncollect=false&tags=2026',
    'https://m.douban.com/rexxar/api/v2/subject_collection/movie_hot_gaia/items?start=0&count=40',
    'https://m.douban.com/rexxar/api/v2/subject_collection/movie_showing/items?start=0&count=30',
    'https://m.douban.com/rexxar/api/v2/subject_collection/movie_weekly_best/items?start=0&count=20',
  ];

  const collected = [];
  const seen = new Set();

  for (const url of sources) {
    if (collected.length >= 64) break;
    try {
      const r = await fetch(url, { headers });
      if (!r.ok) continue;
      const j = await r.json();
      const rawList = j.items || j.subject_collection_items || [];
      for (const item of rawList) {
        if (collected.length >= 64) break;
        const id = String(item.id || '');
        const title = item.title || '';
        const rawPic = (item.pic && (item.pic.large || item.pic.normal)) || (item.cover && item.cover.url) || item.cover_url || '';
        if (!id || !title || !rawPic || seen.has(id)) continue;
        seen.add(id);
        collected.push({
          id,
          title,
          year: String(item.year || '2026'),
          rating: item.rating && typeof item.rating.value === 'number' ? Number(item.rating.value.toFixed(1)) : 0,
          poster: buildPosterProxyUrl(rawPic),
        });
      }
    } catch {
      // continue
    }
  }

  if (collected.length < 16) {
    for (const m of getDemoDataset().movies) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      collected.push({ id: m.id, title: m.title, year: m.year, rating: m.doubanRating, poster: m.poster });
    }
  }

  const resp = jsonResponse(
    { year: '2026', count: collected.length, updatedAt: new Date().toISOString(), items: collected },
    200,
    { 'Cache-Control': 'public, max-age=21600' }
  );
  context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}
