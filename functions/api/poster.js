import { DESKTOP_UA, isAllowedPosterHost } from './_lib.js';

function fallbackSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450"><rect width="300" height="450" fill="#181b22"/><text x="150" y="225" text-anchor="middle" fill="#6b7280" font-family="sans-serif" font-size="18">NO POSTER</text></svg>`;
}

export async function onRequestGet(context) {
  const urlObj = new URL(context.request.url);
  const targetUrl = (urlObj.searchParams.get('url') || '').trim();
  const fallbackUrl = (urlObj.searchParams.get('fallback') || '').trim();

  if (!targetUrl || !isAllowedPosterHost(targetUrl)) {
    return new Response('Invalid poster URL', { status: 400 });
  }

  const cache = caches.default;
  const cacheKey = new Request(context.request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const candidates = [targetUrl];
  if (targetUrl.includes('img3.doubanio.com')) {
    candidates.push(targetUrl.replace('img3.doubanio.com', 'img1.doubanio.com'));
    candidates.push(targetUrl.replace('img3.doubanio.com', 'img9.doubanio.com'));
  }
  if (fallbackUrl && isAllowedPosterHost(fallbackUrl) && !candidates.includes(fallbackUrl)) {
    candidates.push(fallbackUrl);
  }

  const headers = {
    'User-Agent': DESKTOP_UA,
    'Referer': 'https://movie.douban.com/',
    'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  };

  for (const candidate of candidates) {
    try {
      const upstream = await fetch(candidate, { headers });
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (upstream.ok && ct.startsWith('image/')) {
        const body = await upstream.arrayBuffer();
        if (body.byteLength > 500) {
          const resp = new Response(body, {
            status: 200,
            headers: {
              'Content-Type': ct,
              'Cache-Control': 'public, max-age=2592000',
              'Access-Control-Allow-Origin': '*',
            },
          });
          context.waitUntil(cache.put(cacheKey, resp.clone()));
          return resp;
        }
      }
    } catch {
      // try next mirror
    }
  }

  return new Response(fallbackSvg(), {
    status: 200,
    headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Access-Control-Allow-Origin': '*' },
  });
}
