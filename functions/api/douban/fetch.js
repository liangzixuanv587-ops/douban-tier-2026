import { MOBILE_UA, buildPosterProxyUrl, jsonResponse, normalizeInterestItem, parseDoubanUid } from '../_lib.js';

export async function onRequestPost(context) {
  let body;
  try {
    body = await context.request.json();
  } catch {
    return jsonResponse({ error: 'JSON 格式无效' }, 400);
  }

  const uid = parseDoubanUid(body.uid);
  if (!uid) {
    return jsonResponse({ error: '请输入有效的豆瓣 ID 或个人主页链接' }, 400);
  }

  const year = String(body.year || '2026').trim();
  const subtype = ['all', 'movie', 'tv'].includes(body.subtype) ? body.subtype : 'all';
  const status = ['done', 'doing', 'mark'].includes(body.status) ? body.status : 'done';
  const cookie = typeof body.cookie === 'string' ? body.cookie.trim() : '';
  const maxItems = 600;

  const baseHeaders = {
    'User-Agent': MOBILE_UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Referer': `https://m.douban.com/people/${encodeURIComponent(uid)}/movie_collect`,
  };
  if (cookie) baseHeaders['Cookie'] = cookie;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (obj) => controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'));

      try {
        let profile = { uid, name: uid, avatar: '', id: uid, totalDone: 0 };
        const pRes = await fetch(`https://m.douban.com/rexxar/api/v2/user/${encodeURIComponent(uid)}`, {
          headers: { ...baseHeaders, 'Referer': `https://m.douban.com/people/${encodeURIComponent(uid)}/` },
        });
        if (pRes.status === 404) {
          sendEvent({ type: 'error', message: `找不到豆瓣用户「${uid}」，请确认输入的是豆瓣 ID 而不是昵称。` });
          controller.close();
          return;
        }
        if (pRes.ok) {
          const pj = await pRes.json();
          if (pj && pj.name) {
            profile = {
              uid: pj.uid || uid,
              id: pj.id || uid,
              name: pj.name,
              avatar: pj.avatar ? buildPosterProxyUrl(pj.avatar) : '',
              totalDone: 0,
            };
          }
        }
        sendEvent({ type: 'profile', profile });

        const matchedMovies = [];
        const seenIds = new Set();
        let start = 0;
        const pageSize = 50;
        let total = 0;
        let page = 0;
        let scanned = 0;
        let latestDate = '';
        let oldestSeenDate = '';
        const targetYearNum = year !== 'all' ? parseInt(year, 10) : null;

        while (page < 20 && matchedMovies.length < maxItems) {
          page++;
          const url = `https://m.douban.com/rexxar/api/v2/user/${encodeURIComponent(uid)}/interests?type=movie&status=${encodeURIComponent(status)}&count=${pageSize}&start=${start}`;
          const r = await fetch(url, { headers: baseHeaders });

          if (r.status === 404) {
            sendEvent({ type: 'error', message: `找不到用户「${uid}」的观影记录。` });
            controller.close();
            return;
          }

          let j = null;
          try { j = await r.json(); } catch { j = null; }
          if (!r.ok || !j || !Array.isArray(j.interests)) {
            const msg = (j && (j.localized_message || j.msg)) || `HTTP ${r.status}`;
            if (page === 1) {
              sendEvent({ type: 'error', message: `豆瓣拉取受限（${msg}），若为私密账号或临时风控请在「高级」中填入豆瓣 Cookie 重试。` });
              controller.close();
              return;
            }
            sendEvent({ type: 'warn', message: `第 ${page} 页拉取受限（${msg}），已保留前 ${matchedMovies.length} 部影片。` });
            break;
          }

          total = typeof j.total === 'number' ? j.total : total;
          profile.totalDone = total;
          const items = j.interests;
          if (items.length === 0) break;

          scanned += items.length;
          let pageMinYear = null;

          for (const rawItem of items) {
            const m = normalizeInterestItem(rawItem);
            if (!latestDate && m.watchDate) latestDate = m.watchDate;
            if (m.watchDate) oldestSeenDate = m.watchDate;
            const itemYearNum = m.watchYear ? parseInt(m.watchYear, 10) : null;
            if (itemYearNum && (pageMinYear === null || itemYearNum < pageMinYear)) pageMinYear = itemYearNum;
            if (targetYearNum !== null && itemYearNum !== targetYearNum) continue;
            if (subtype !== 'all' && m.subtype !== subtype) continue;
            if (seenIds.has(m.id)) continue;
            seenIds.add(m.id);
            matchedMovies.push(m);
          }

          sendEvent({
            type: 'progress',
            page,
            scanned,
            matched: matchedMovies.length,
            total,
            latestDate: oldestSeenDate || latestDate,
            source: 'rexxar',
          });

          if (targetYearNum !== null && pageMinYear !== null && pageMinYear < targetYearNum) break;
          start += pageSize;
          if (total > 0 && start >= total) break;
          await new Promise((res) => setTimeout(res, 220));
        }

        sendEvent({
          type: 'done',
          profile,
          movies: matchedMovies,
          stats: {
            year,
            subtype,
            status,
            totalUserMovies: total,
            matchedCount: matchedMovies.length,
            latestWatchDate: latestDate ? latestDate.slice(0, 10) : '',
            fetchedAt: new Date().toISOString(),
          },
          fromCache: false,
        });
      } catch (err) {
        sendEvent({ type: 'error', message: `拉取异常：${err.message || '网络错误'}` });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
