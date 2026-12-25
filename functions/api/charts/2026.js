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

  // Fetch all 5 chart feeds IN PARALLEL (4-5x faster cold start than sequential!)
  const results = await Promise.allSettled(
    sources.map(async (url) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      try {
        const r = await fetch(url, { headers, signal: ctrl.signal });
        if (!r.ok) return [];
        const j = await r.json();
        return j.items || j.subject_collection_items || [];
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const collected = [];
  const seen = new Set();

  for (const res of results) {
    if (res.status !== 'fulfilled' || !Array.isArray(res.value)) continue;
    for (const item of res.value) {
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
        // Use l_ratio_poster HD posters with automatic m_ratio_poster fallback for crisp Retina hero slabs!
        poster: buildPosterProxyUrl(rawPic, { hd: true }),
      });
    }
    if (collected.length >= 64) break;
  }

  if (collected.length < 16) {
    for (const m of getDemoDataset().movies) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      collected.push({
        id: m.id,
        title: m.title,
        year: m.year,
        rating: m.doubanRating,
        poster: buildPosterProxyUrl(m.rawPoster || m.poster, { hd: true }),
      });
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
