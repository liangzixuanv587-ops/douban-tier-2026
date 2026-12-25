const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const DEFAULT_PORT = parseInt(process.env.PORT || process.argv[2] || '18430', 10);
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const POSTER_CACHE_DIR = path.join(DATA_DIR, 'cache', 'posters');
const USER_CACHE_DIR = path.join(DATA_DIR, 'cache', 'users');
const SAVES_DIR = path.join(DATA_DIR, 'saves');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const CHARTS_CACHE_FILE = path.join(DATA_DIR, 'cache', 'charts_2026_hd.json');

for (const dir of [POSTER_CACHE_DIR, USER_CACHE_DIR, SAVES_DIR, UPLOADS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

// In-memory search cache (10 min)
const searchCache = new Map();

// Concurrency limiter for upstream poster downloads so Douban CDN is never flooded
let activePosterFetches = 0;
const MAX_POSTER_CONCURRENCY = 6;
const posterWaitQueue = [];

function acquirePosterSlot() {
  if (activePosterFetches < MAX_POSTER_CONCURRENCY) {
    activePosterFetches++;
    return Promise.resolve();
  }
  return new Promise((resolve) => posterWaitQueue.push(resolve));
}

function releasePosterSlot() {
  activePosterFetches--;
  if (posterWaitQueue.length > 0 && activePosterFetches < MAX_POSTER_CONCURRENCY) {
    activePosterFetches++;
    const next = posterWaitQueue.shift();
    next();
  }
}

const inflightPosters = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha1(str) {
  return crypto.createHash('sha1').update(String(str)).digest('hex');
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON 格式无效'));
      }
    });
    req.on('error', reject);
  });
}

function httpGetBuffer(targetUrl, headers = {}, timeoutMs = 12000, redirects = 3) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      return reject(new Error('Invalid URL'));
    }
    const client = parsed.protocol === 'http:' ? http : https;
    const req = client.get(parsed, { headers }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        const nextUrl = new URL(res.headers.location, parsed).toString();
        res.resume();
        return resolve(httpGetBuffer(nextUrl, headers, timeoutMs, redirects - 1));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error('请求超时'));
    });
  });
}

async function httpGetJson(targetUrl, headers = {}, timeoutMs = 12000) {
  const res = await httpGetBuffer(targetUrl, headers, timeoutMs);
  const text = res.body.toString('utf8');
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

/**
 * Parse raw user input into a clean Douban UID.
 * Supports: "ahbei", "1000001", "https://www.douban.com/people/ahbei/",
 * "https://movie.douban.com/people/1000001/collect", etc.
 */
function parseDoubanUid(input) {
  if (!input) return '';
  let s = String(input).trim();
  // Match /people/<uid> in any Douban URL
  const urlMatch = s.match(/douban\.com\/people\/([^/?#\s]+)/i);
  if (urlMatch && urlMatch[1]) {
    s = decodeURIComponent(urlMatch[1]);
  }
  s = s.replace(/^@+/, '').replace(/\/+$/, '').trim();
  // Validate safe characters (Douban UIDs are letters, digits, underscore, hyphen, dot)
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(s)) {
    return '';
  }
  return s;
}

/**
 * Upgrade Douban low-res or expiring signed poster URLs to permanent HD poster URLs.
 */
function normalizeDoubanPosterUrl(rawUrl, hd = false) {
  if (!rawUrl) return { primary: '', fallback: '' };
  const s = String(rawUrl).trim();
  const pubMatch = s.match(/\/public\/(p\d+\.(?:jpg|jpeg|webp|png))/i);
  if (pubMatch && pubMatch[1]) {
    const filename = pubMatch[1].replace(/\.webp$/i, '.jpg');
    const medUrl = `https://img3.doubanio.com/view/photo/m_ratio_poster/public/${filename}`;
    if (hd) {
      return {
        primary: `https://img3.doubanio.com/view/photo/l_ratio_poster/public/${filename}`,
        fallback: medUrl,
      };
    }
    return { primary: medUrl, fallback: s };
  }
  return { primary: s, fallback: s };
}

function buildPosterProxyUrl(rawUrl, opts = {}) {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/uploads/') || rawUrl.startsWith('/api/poster')) return rawUrl;
  const hd = Boolean(opts && opts.hd);
  const { primary, fallback } = normalizeDoubanPosterUrl(rawUrl, hd);
  const params = new URLSearchParams({ url: primary });
  if (fallback && fallback !== primary) {
    params.set('fallback', fallback);
  }
  return `/api/poster?${params.toString()}`;
}

function isAllowedPosterHost(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'doubanio.com' || host.endsWith('.doubanio.com') || host === 'douban.com' || host.endsWith('.douban.com');
  } catch {
    return false;
  }
}

function normalizeInterestItem(item) {
  const subj = item.subject || {};
  const rawPic = (subj.pic && (subj.pic.large || subj.pic.normal)) || subj.cover_url || '';
  const ratingVal = item.rating && typeof item.rating.value === 'number' ? item.rating.value : 0;
  const doubanRating = subj.rating && typeof subj.rating.value === 'number' ? Number(subj.rating.value.toFixed(1)) : 0;
  const directors = Array.isArray(subj.directors)
    ? subj.directors.map((d) => (typeof d === 'string' ? d : d.name)).filter(Boolean)
    : [];
  const genres = Array.isArray(subj.genres) ? subj.genres : [];
  const subtype = subj.subtype || subj.type || 'movie';

  return {
    id: String(subj.id || item.id || sha1(subj.title || Math.random())),
    title: subj.title || '未知影片',
    year: String(subj.year || ''),
    subtype: subtype === 'tv' ? 'tv' : 'movie',
    poster: buildPosterProxyUrl(rawPic),
    rawPoster: rawPic,
    watchDate: item.create_time || '',
    watchYear: (item.create_time || '').slice(0, 4),
    userRating: ratingVal, // 0..5
    doubanRating, // 0..10
    comment: (item.comment || '').trim(),
    tags: Array.isArray(item.tags) ? item.tags : [],
    genres,
    directors,
    subtitle: subj.card_subtitle || '',
    url: subj.url || (subj.id ? `https://movie.douban.com/subject/${subj.id}/` : ''),
  };
}

function getDemoDataset() {
  const mk = (id, title, year, picId, doubanRating, userRating, watchDate, comment, subtitle, tier) => ({
    id,
    title,
    year,
    subtype: 'movie',
    poster: buildPosterProxyUrl(`https://img3.doubanio.com/view/photo/m_ratio_poster/public/${picId}.jpg`),
    rawPoster: `https://img3.doubanio.com/view/photo/m_ratio_poster/public/${picId}.jpg`,
    watchDate,
    watchYear: '2026',
    userRating,
    doubanRating,
    comment,
    tags: ['2026观影'],
    genres: [],
    directors: [],
    subtitle,
    url: `https://movie.douban.com/subject/${id}/`,
    demoTier: tier || 'pool',
  });

  return {
    profile: {
      uid: 'demo_2026',
      name: '2026 演示片单',
      avatar: '',
      totalDone: 12,
      isDemo: true,
    },
    movies: [
      mk('1292225', '闪灵', '1980', 'p2928985187', 8.3, 5, '2026-01-30 21:40:00', '大银幕重映质感无敌，库布里克的对称构图和配乐把压迫感拉满。', '1980 / 美国 英国 / 剧情 恐怖 / 斯坦利·库布里克 / 杰克·尼科尔森', 't2'),
      mk('34965089', '重返寂静岭', '2026', 'p2929227011', 4.6, 1, '2026-02-04 20:15:00', '游戏粉丝看了想连夜退票，节奏散架、特效廉价，纯纯拉完了。', '2026 / 法国 塞尔维亚 英国 / 悬疑 恐怖 / 克里斯多夫·甘斯', 't5'),
      mk('36808876', '奥德赛', '2026', 'p2933569626', 8.2, 5, '2026-07-19 19:30:00', '诺兰用 IMAX 胶片拍古希腊史诗，实景大海与神兽压迫感极强。', '2026 / 美国 英国 / 动作 奇幻 冒险 / 克里斯托弗·诺兰 / 马特·达蒙', 'pool'),
      mk('35010610', '挽救计划', '2026', 'p2931370692', 8.4, 5, '2026-03-22 15:10:00', '硬科幻与跨物种友情结合得太浪漫了，高司令独角戏撑起整艘飞船。', '2026 / 美国 / 科幻 冒险 / 菲尔·罗德 克里斯托弗·米勒 / 瑞恩·高斯林', 'pool'),
      mk('37311135', '飞驰人生3', '2026', 'p2929427346', 7.1, 4, '2026-02-18 14:20:00', '春节档最稳的工业赛车喜剧，后半段拉力赛视听依旧热血。', '2026 / 中国大陆 / 剧情 喜剧 运动 / 韩寒 / 沈腾 尹正', 'pool'),
      mk('36474027', '镖人：风起大漠', '2026', 'p2929760596', 7.4, 4, '2026-02-19 18:45:00', '袁和平宝刀未老，大漠冷兵器硬桥硬马打得过瘾，漫改还原度在线。', '2026 / 中国大陆 / 动作 武侠 古装 / 袁和平 / 吴京 谢霆锋', 'pool'),
      mk('35948919', '迈克尔·杰克逊：巨星之路', '2026', 'p2931063628', 7.4, 4, '2026-04-26 20:00:00', '舞台复刻和音画沉浸感极强，影院听响绝对值回票价。', '2026 / 美国 / 剧情 音乐 传记 / 安东尼·福奎阿 / 贾法尔·杰克逊', 'pool'),
      mk('36011202', '复仇者联盟5', '2026', 'p2936595686', 5.7, 2, '2026-12-19 19:50:00', '全明星大乱炖情怀拉满但剧本赶工痕迹太重，属于中规中矩爆米花。', '2026 / 美国 / 动作 科幻 冒险 / 安东尼·罗素 乔·罗素 / 小罗伯特·唐尼', 'pool'),
      mk('36246195', '蜘蛛侠：崭新之日', '2026', 'p2934276912', 7.7, 4, '2026-08-02 16:30:00', '终于回归街头小蜘蛛的孤勇感，动作戏编排干净利落。', '2026 / 美国 / 动作 科幻 冒险 / 德斯汀·丹尼尔·克雷顿 / 汤姆·霍兰德', 'pool'),
      mk('37068446', '生化危机：爆发夜', '2026', 'p2936442661', 7.3, 4, '2026-09-20 22:10:00', '扎克·克雷格拍出了久违的密闭空间惊悚味，比前几部强太多。', '2026 / 德国 法国 美国 / 科幻 惊悚 恐怖 / 扎克·克雷格', 'pool'),
      mk('26817136', '疯狂动物城2', '2025', 'p2926605350', 8.3, 5, '2026-01-03 15:00:00', '跨年二刷依然笑点密集，迪士尼近几年最稳的原创续集。', '2025 / 美国 / 喜剧 动画 悬疑 冒险 / 杰拉德·布什 拜伦·霍华德', 'pool'),
      mk('5348089', '阿凡达：火与烬', '2025', 'p2925983114', 7.5, 4, '2026-01-10 19:00:00', '特效依然是业界天花板，剧情虽然老套但 IMAX 3D 体验无可替代。', '2025 / 美国 / 动作 科幻 冒险 / 詹姆斯·卡梅隆', 'pool'),
    ],
  };
}

/**
 * Fetch 2026 Douban movie chart posters for the Act 1 standby showcase (disk-cached 6h)
 */
async function handleCharts2026(res) {
  // Check disk cache first (6h TTL)
  if (fs.existsSync(CHARTS_CACHE_FILE)) {
    try {
      const stat = fs.statSync(CHARTS_CACHE_FILE);
      if (Date.now() - stat.mtimeMs < 6 * 60 * 60 * 1000) {
        const cached = JSON.parse(fs.readFileSync(CHARTS_CACHE_FILE, 'utf8'));
        if (Array.isArray(cached.items) && cached.items.length >= 12) {
          return sendJson(res, 200, { ...cached, fromCache: true });
        }
      }
    } catch {
      // fall through to live fetch
    }
  }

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

  const results = await Promise.allSettled(
    sources.map((url) =>
      httpGetJson(url, headers, 5500)
        .then((r) => (r.json && (r.json.items || r.json.subject_collection_items)) || [])
        .catch(() => [])
    )
  );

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
        poster: buildPosterProxyUrl(rawPic, { hd: true }),
      });
    }
    if (collected.length >= 64) break;
  }

  // Fallback / top-up from verified 2026 demo list if fewer than 16
  if (collected.length < 16) {
    const demo = getDemoDataset();
    for (const m of demo.movies) {
      if (collected.length >= 20) break;
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      collected.push({
        id: m.id,
        title: m.title,
        year: m.year || '2026',
        rating: m.doubanRating || 0,
        poster: buildPosterProxyUrl(m.rawPoster || m.poster, { hd: true }),
      });
    }
  }

  const payload = {
    year: '2026',
    count: collected.length,
    updatedAt: new Date().toISOString(),
    items: collected,
  };

  try {
    fs.writeFileSync(CHARTS_CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // ignore cache error
  }

  return sendJson(res, 200, { ...payload, fromCache: false });
}

/**
 * Fallback HTML scraper for movie.douban.com/people/{uid}/collect when Rexxar fails
 */
async function fetchViaWebHtml(uid, year, subtype, cookie, sendEvent) {
  const movies = [];
  const headers = {
    'User-Agent': DESKTOP_UA,
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Referer': `https://movie.douban.com/people/${uid}/`,
  };
  if (cookie) headers['Cookie'] = cookie;

  let start = 0;
  let page = 0;
  let total = 0;
  let latestDate = '';
  const maxPages = 35;

  while (page < maxPages) {
    page++;
    const url = `https://movie.douban.com/people/${encodeURIComponent(uid)}/collect?start=${start}&sort=time&rating=all&filter=all&mode=grid`;
    const res = await httpGetBuffer(url, headers, 12000);
    if (res.status !== 200) {
      if (page === 1) {
        throw new Error(`网页抓取返回 HTTP ${res.status}，可能遇到豆瓣反爬限制，请尝试填写 Cookie`);
      }
      break;
    }
    const html = res.body.toString('utf8');
    if (html.includes('sec.douban.com') || html.includes('检测到有异常请求')) {
      if (page === 1) {
        throw new Error('触发豆瓣风控验证，请在「高级选项」中填入您的豆瓣 Cookie 后重试');
      }
      break;
    }

    if (page === 1) {
      const totalMatch = html.match(/看过的影视\((\d+)\)/);
      if (totalMatch) total = parseInt(totalMatch[1], 10);
    }

    const itemBlocks = html.split('<div class="item comment-item"').slice(1);
    if (itemBlocks.length === 0) break;

    let oldestYearOnPage = null;
    for (const block of itemBlocks) {
      const idMatch = block.match(/movie\.douban\.com\/subject\/(\d+)\//);
      const titleMatch = block.match(/<em>([\s\S]*?)<\/em>/);
      const imgMatch = block.match(/<img[^>]+src="([^"]+)"/);
      const dateMatch = block.match(/<span class="date">(\d{4}-\d{2}-\d{2})<\/span>/);
      const ratingMatch = block.match(/class="rating(\d)-t"/);
      const commentMatch = block.match(/<span class="comment">([\s\S]*?)<\/span>/);

      const rawTitle = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '未知影片';
      const title = rawTitle.split('/')[0].trim() || rawTitle;
      const watchDate = dateMatch ? dateMatch[1] : '';
      const watchYear = watchDate.slice(0, 4);
      if (!latestDate && watchDate) latestDate = watchDate;
      if (watchYear) {
        const yNum = parseInt(watchYear, 10);
        if (oldestYearOnPage === null || yNum < oldestYearOnPage) oldestYearOnPage = yNum;
      }

      if (year !== 'all' && watchYear !== String(year)) continue;
      const rawPic = imgMatch ? imgMatch[1] : '';
      const id = idMatch ? idMatch[1] : sha1(title + watchDate);

      movies.push({
        id,
        title,
        year: '',
        subtype: 'movie',
        poster: buildPosterProxyUrl(rawPic),
        rawPoster: rawPic,
        watchDate,
        watchYear,
        userRating: ratingMatch ? parseInt(ratingMatch[1], 10) : 0,
        doubanRating: 0,
        comment: commentMatch ? commentMatch[1].replace(/<[^>]+>/g, '').trim() : '',
        tags: [],
        genres: [],
        directors: [],
        subtitle: '',
        url: idMatch ? `https://movie.douban.com/subject/${idMatch[1]}/` : '',
      });
    }

    sendEvent({
      type: 'progress',
      page,
      scanned: start + itemBlocks.length,
      matched: movies.length,
      total: total || start + itemBlocks.length,
      latestDate,
      source: 'web',
    });

    if (year !== 'all' && oldestYearOnPage !== null && oldestYearOnPage < parseInt(year, 10)) {
      break;
    }
    start += 15;
    if (total > 0 && start >= total) break;
    await sleep(500);
  }

  return { movies, total, latestDate };
}

/**
 * Primary handler: POST /api/douban/fetch (NDJSON stream)
 */
async function handleDoubanFetch(req, res) {
  let body;
  try {
    body = await readJsonBody(req, 1024 * 1024);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const uid = parseDoubanUid(body.uid);
  if (!uid) {
    return sendJson(res, 400, { error: '请输入有效的豆瓣 ID 或个人主页链接（如 ahbei、1000001 或 https://www.douban.com/people/xxx/）' });
  }

  const year = String(body.year || '2026').trim();
  const subtype = ['all', 'movie', 'tv'].includes(body.subtype) ? body.subtype : 'all';
  const status = ['done', 'doing', 'mark'].includes(body.status) ? body.status : 'done';
  const cookie = typeof body.cookie === 'string' ? body.cookie.trim() : '';
  const forceRefresh = Boolean(body.forceRefresh);
  const maxItems = Math.min(Math.max(parseInt(body.maxItems || '600', 10) || 600, 50), 1200);

  res.writeHead(200, {
    'Content-Type': 'application/x-ndjson; charset=utf-8',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });

  const sendEvent = (obj) => {
    if (!res.writableEnded) {
      res.write(JSON.stringify(obj) + '\n');
    }
  };

  // Cache key (skip cache when user passes custom cookie or forceRefresh)
  const cacheFile = path.join(USER_CACHE_DIR, `${sha1(`${uid}_${status}_${year}_${subtype}`)}.json`);
  if (!forceRefresh && !cookie && fs.existsSync(cacheFile)) {
    try {
      const stat = fs.statSync(cacheFile);
      const ageMs = Date.now() - stat.mtimeMs;
      if (ageMs < 30 * 60 * 1000) {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        sendEvent({ type: 'profile', profile: cached.profile });
        sendEvent({ type: 'done', ...cached, fromCache: true });
        res.end();
        return;
      }
    } catch {
      // ignore corrupted cache
    }
  }

  const baseHeaders = {
    'User-Agent': MOBILE_UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Referer': `https://m.douban.com/people/${encodeURIComponent(uid)}/movie_collect`,
  };
  if (cookie) {
    baseHeaders['Cookie'] = cookie;
  }

  try {
    // 1. Fetch user profile
    let profile = { uid, name: uid, avatar: '', id: uid, totalDone: 0 };
    const profileRes = await httpGetJson(`https://m.douban.com/rexxar/api/v2/user/${encodeURIComponent(uid)}`, {
      ...baseHeaders,
      'Referer': `https://m.douban.com/people/${encodeURIComponent(uid)}/`,
    });

    if (profileRes.status === 404) {
      sendEvent({ type: 'error', message: `找不到豆瓣用户「${uid}」，请确认输入的是豆瓣 ID（主页网址 /people/ 后面的部分）而不是昵称。` });
      res.end();
      return;
    }
    if (profileRes.status === 200 && profileRes.json && profileRes.json.name) {
      profile = {
        uid: profileRes.json.uid || uid,
        id: profileRes.json.id || uid,
        name: profileRes.json.name,
        avatar: profileRes.json.avatar ? buildPosterProxyUrl(profileRes.json.avatar) : '',
        totalDone: 0,
      };
    }
    sendEvent({ type: 'profile', profile });

    // 2. Paginate interests via Rexxar API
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
    let useWebFallback = false;

    while (page < 40 && matchedMovies.length < maxItems) {
      page++;
      const url = `https://m.douban.com/rexxar/api/v2/user/${encodeURIComponent(uid)}/interests?type=movie&status=${encodeURIComponent(status)}&count=${pageSize}&start=${start}`;
      const r = await httpGetJson(url, baseHeaders, 15000);

      if (r.status === 404) {
        sendEvent({ type: 'error', message: `找不到用户「${uid}」的观影记录。` });
        res.end();
        return;
      }

      if (r.status !== 200 || !r.json || !Array.isArray(r.json.interests)) {
        const msg = (r.json && (r.json.localized_message || r.json.msg)) || `HTTP ${r.status}`;
        if (r.status === 403 && r.json && /privacy|private|隐私|无权/i.test(String(msg))) {
          sendEvent({
            type: 'error',
            message: `该账号的观影记录设为仅自己可见（${msg}）。如果这是你自己的账号，请在「高级选项」中填入豆瓣 Cookie 后重试。`,
          });
          res.end();
          return;
        }
        if (page === 1) {
          useWebFallback = true;
          break;
        } else {
          // Return partial data collected so far with a warning
          sendEvent({ type: 'warn', message: `第 ${page} 页拉取受限（${msg}），已保留前 ${matchedMovies.length} 部影片。` });
          break;
        }
      }

      total = typeof r.json.total === 'number' ? r.json.total : total;
      profile.totalDone = total;
      const items = r.json.interests;
      if (items.length === 0) break;

      scanned += items.length;
      let pageMinYear = null;

      for (const rawItem of items) {
        const m = normalizeInterestItem(rawItem);
        if (!latestDate && m.watchDate) latestDate = m.watchDate;
        if (m.watchDate) oldestSeenDate = m.watchDate;

        const itemYearNum = m.watchYear ? parseInt(m.watchYear, 10) : null;
        if (itemYearNum && (pageMinYear === null || itemYearNum < pageMinYear)) {
          pageMinYear = itemYearNum;
        }

        if (targetYearNum !== null && itemYearNum !== targetYearNum) {
          continue;
        }
        if (subtype !== 'all' && m.subtype !== subtype) {
          continue;
        }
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

      // Early stop: items are ordered newest -> oldest by create_time
      if (targetYearNum !== null && pageMinYear !== null && pageMinYear < targetYearNum) {
        break;
      }

      start += pageSize;
      if (total > 0 && start >= total) break;
      await sleep(320 + Math.floor(Math.random() * 180));
    }

    let finalMovies = matchedMovies;
    if (useWebFallback) {
      sendEvent({ type: 'warn', message: '移动端接口暂时不可用，自动切换至网页版抓取模式...' });
      const webResult = await fetchViaWebHtml(uid, year, subtype, cookie, sendEvent);
      finalMovies = webResult.movies;
      if (webResult.total) {
        total = webResult.total;
        profile.totalDone = total;
      }
      if (!latestDate) latestDate = webResult.latestDate;
    }

    const payload = {
      profile,
      movies: finalMovies,
      stats: {
        year,
        subtype,
        status,
        totalUserMovies: total,
        matchedCount: finalMovies.length,
        latestWatchDate: latestDate ? latestDate.slice(0, 10) : '',
        fetchedAt: new Date().toISOString(),
      },
    };

    // Save to cache only for public requests
    if (!cookie && total > 0) {
      try {
        fs.writeFileSync(cacheFile, JSON.stringify(payload, null, 2), 'utf8');
      } catch {
        // ignore cache write failure
      }
    }

    sendEvent({ type: 'done', ...payload, fromCache: false });
    res.end();
  } catch (err) {
    sendEvent({
      type: 'error',
      message: `拉取失败：${err.message || '网络异常'}。如遇豆瓣风控，可在「高级选项」填入 Cookie 或稍后再试。`,
    });
    res.end();
  }
}

/**
 * Search Douban movies for manual adding
 */
async function handleDoubanSearch(req, res, searchParams) {
  const q = (searchParams.get('q') || '').trim();
  if (!q) return sendJson(res, 200, { items: [] });

  const cacheKey = q.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
    return sendJson(res, 200, { items: cached.items, fromCache: true });
  }

  try {
    const url = `https://m.douban.com/rexxar/api/v2/search/movie?q=${encodeURIComponent(q)}&start=0&count=10`;
    const r = await httpGetJson(url, {
      'User-Agent': MOBILE_UA,
      'Referer': 'https://m.douban.com/search/',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    }, 10000);

    const items = [];
    if (r.status === 200 && r.json && Array.isArray(r.json.items)) {
      for (const entry of r.json.items) {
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

    searchCache.set(cacheKey, { ts: Date.now(), items });
    return sendJson(res, 200, { items });
  } catch (err) {
    return sendJson(res, 502, { error: `搜索豆瓣失败：${err.message}`, items: [] });
  }
}

/**
 * Fallback placeholder SVG if a poster truly cannot be fetched
 */
function makeFallbackSvg(label = 'NO POSTER') {
  const safe = String(label).replace(/[<>&"]/g, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450" viewBox="0 0 300 450">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#22252d"/>
        <stop offset="100%" stop-color="#111318"/>
      </linearGradient>
    </defs>
    <rect width="300" height="450" fill="url(#g)"/>
    <rect x="18" y="18" width="264" height="414" rx="12" fill="none" stroke="#303440" stroke-width="2" stroke-dasharray="8 6"/>
    <text x="150" y="220" text-anchor="middle" fill="#6b7280" font-family="sans-serif" font-size="18" font-weight="700">${safe}</text>
  </svg>`;
}

/**
 * Disk-cached poster proxy with Referer spoofing and CORS headers (enables clean Canvas PNG export!)
 */
async function handlePosterProxy(req, res, searchParams) {
  const targetUrl = (searchParams.get('url') || '').trim();
  const fallbackUrl = (searchParams.get('fallback') || '').trim();

  if (!targetUrl || !isAllowedPosterHost(targetUrl)) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Invalid poster URL');
    return;
  }

  const hash = sha1(targetUrl);
  const metaPath = path.join(POSTER_CACHE_DIR, `${hash}.meta.json`);
  const binPath = path.join(POSTER_CACHE_DIR, `${hash}.bin`);

  if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      res.writeHead(200, {
        'Content-Type': meta.contentType || 'image/jpeg',
        'Cache-Control': 'public, max-age=2592000',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(binPath).pipe(res);
      return;
    } catch {
      // re-fetch if corrupted
    }
  }

  // Deduplicate concurrent requests for the same poster
  let fetchPromise = inflightPosters.get(hash);
  if (!fetchPromise) {
    fetchPromise = (async () => {
      await acquirePosterSlot();
      try {
        const candidates = [targetUrl];
        // Add alternate Douban CDN mirrors for m_ratio_poster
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
            const imgRes = await httpGetBuffer(candidate, headers, 12000);
            const ct = (imgRes.headers['content-type'] || '').toLowerCase();
            if (imgRes.status === 200 && imgRes.body.length > 500 && ct.startsWith('image/')) {
              fs.writeFileSync(binPath, imgRes.body);
              fs.writeFileSync(metaPath, JSON.stringify({ contentType: ct, url: candidate }), 'utf8');
              return { contentType: ct, body: imgRes.body };
            }
          } catch {
            // try next candidate
          }
        }
        return null;
      } finally {
        releasePosterSlot();
        inflightPosters.delete(hash);
      }
    })();
    inflightPosters.set(hash, fetchPromise);
  }

  const result = await fetchPromise;
  if (result) {
    res.writeHead(200, {
      'Content-Type': result.contentType,
      'Cache-Control': 'public, max-age=2592000',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(result.body);
  } else {
    res.writeHead(200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(makeFallbackSvg('海报加载失败'));
  }
}

/**
 * Custom poster upload (base64 data URL)
 */
async function handleUploadPoster(req, res) {
  try {
    const body = await readJsonBody(req, 8 * 1024 * 1024);
    const dataUrl = String(body.dataUrl || '');
    const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
    if (!m) {
      return sendJson(res, 400, { error: '请上传有效的图片文件（PNG / JPG / WebP）' });
    }
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 6 * 1024 * 1024) {
      return sendJson(res, 400, { error: '图片体积不能超过 6MB' });
    }
    const filename = `custom_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, filename), buf);
    return sendJson(res, 200, { url: `/uploads/${filename}` });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

/**
 * Persistent save slots API
 */
function sanitizeSaveId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function handleListSaves(res) {
  try {
    const files = fs.readdirSync(SAVES_DIR).filter((f) => f.endsWith('.json'));
    const list = [];
    for (const f of files) {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(SAVES_DIR, f), 'utf8'));
        const rankedCount = Array.isArray(data.tiers)
          ? data.tiers.reduce((acc, t) => acc + (Array.isArray(t.movieIds) ? t.movieIds.length : 0), 0)
          : 0;
        const totalMovies = data.movies ? Object.keys(data.movies).length : 0;
        list.push({
          id: data.id || f.replace(/\.json$/, ''),
          name: data.name || '未命名段位表',
          updatedAt: data.updatedAt || '',
          profileName: data.profile?.name || '',
          year: data.year || '2026',
          rankedCount,
          totalMovies,
        });
      } catch {
        // skip invalid save
      }
    }
    list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return sendJson(res, 200, { saves: list });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
}

async function handleSaveBoard(req, res) {
  try {
    const body = await readJsonBody(req, 10 * 1024 * 1024);
    const id = sanitizeSaveId(body.id) || `board_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const payload = {
      ...body,
      id,
      name: String(body.name || '未命名段位表').trim().slice(0, 80),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(SAVES_DIR, `${id}.json`), JSON.stringify(payload, null, 2), 'utf8');
    return sendJson(res, 200, { id, name: payload.name, updatedAt: payload.updatedAt });
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
}

function handleGetSave(res, rawId) {
  const id = sanitizeSaveId(rawId);
  const filePath = path.join(SAVES_DIR, `${id}.json`);
  if (!id || !fs.existsSync(filePath)) {
    return sendJson(res, 404, { error: '找不到该存档' });
  }
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return sendJson(res, 200, data);
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
}

function getLanIPv4List() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(nets)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const lower = name.toLowerCase();
      const isVirtual = /vethernet|wsl|docker|vmware|virtualbox|hyper-v|tailscale|clash|meta|utun|loopback|tap|tun/.test(lower);
      candidates.push({ name, ip: addr.address, isVirtual });
    }
  }
  candidates.sort((a, b) => Number(a.isVirtual) - Number(b.isVirtual));
  return candidates;
}

function isLocalRequest(req) {
  const ra = (req.socket && req.socket.remoteAddress) || '';
  return ra === '127.0.0.1' || ra === '::1' || ra === '::ffff:127.0.0.1';
}

let activeListenPort = DEFAULT_PORT;

function handleDeleteSave(req, res, rawId) {
  if (!isLocalRequest(req)) {
    return sendJson(res, 403, { error: '为防止误删他人榜单，仅主机端可删除共享存档' });
  }
  const id = sanitizeSaveId(rawId);
  const filePath = path.join(SAVES_DIR, `${id}.json`);
  if (!id || !fs.existsSync(filePath)) {
    return sendJson(res, 404, { error: '找不到该存档' });
  }
  try {
    fs.unlinkSync(filePath);
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
}

function serveStaticFile(res, baseDir, relPath) {
  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(baseDir, normalized);
  if (!fullPath.startsWith(baseDir) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'Access-Control-Allow-Origin': '*',
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = parsedUrl.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  // API Routes
  if (pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'douban-tier-list', time: new Date().toISOString() });
  }
  if (pathname === '/api/server-info' && req.method === 'GET') {
    const lan = getLanIPv4List().map((item) => ({
      ...item,
      url: `http://${item.ip}:${activeListenPort}`,
    }));
    return sendJson(res, 200, {
      port: activeListenPort,
      localUrl: `http://127.0.0.1:${activeListenPort}`,
      lanUrls: lan,
      isLocalhost: isLocalRequest(req),
    });
  }
  if (pathname === '/api/demo' && req.method === 'GET') {
    return sendJson(res, 200, getDemoDataset());
  }
  if (pathname === '/api/charts/2026' && req.method === 'GET') {
    return handleCharts2026(res);
  }
  if (pathname === '/api/douban/fetch' && req.method === 'POST') {
    return handleDoubanFetch(req, res);
  }
  if (pathname === '/api/douban/search' && req.method === 'GET') {
    return handleDoubanSearch(req, res, parsedUrl.searchParams);
  }
  if (pathname === '/api/poster' && req.method === 'GET') {
    return handlePosterProxy(req, res, parsedUrl.searchParams);
  }
  if (pathname === '/api/upload-poster' && req.method === 'POST') {
    return handleUploadPoster(req, res);
  }
  if (pathname === '/api/saves' && req.method === 'GET') {
    return handleListSaves(res);
  }
  if (pathname === '/api/saves' && req.method === 'POST') {
    return handleSaveBoard(req, res);
  }
  if (pathname.startsWith('/api/saves/') && req.method === 'GET') {
    return handleGetSave(res, pathname.slice('/api/saves/'.length));
  }
  if (pathname.startsWith('/api/saves/') && req.method === 'DELETE') {
    return handleDeleteSave(req, res, pathname.slice('/api/saves/'.length));
  }

  // Uploaded custom posters
  if (pathname.startsWith('/uploads/') && req.method === 'GET') {
    const rel = pathname.slice('/uploads/'.length);
    if (serveStaticFile(res, UPLOADS_DIR, rel)) return;
  }

  // Static frontend assets
  if (req.method === 'GET') {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    if (serveStaticFile(res, PUBLIC_DIR, rel)) return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

function listenWithFallback(port, retries = 10) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && retries > 0) {
      listenWithFallback(port + 1, retries - 1);
    } else {
      console.error('Server failed to start:', err);
      process.exit(1);
    }
  });
  server.listen(port, '0.0.0.0', () => {
    activeListenPort = port;
    console.log(`DOUBAN_TIER_SERVER_READY http://127.0.0.1:${port}`);
    const lanList = getLanIPv4List();
    for (const item of lanList) {
      const tag = item.isVirtual ? '(虚拟网卡)' : '(局域网分享)';
      console.log(`LAN_URL http://${item.ip}:${port}  [${item.name}] ${tag}`);
    }
  });
}

listenWithFallback(DEFAULT_PORT);
