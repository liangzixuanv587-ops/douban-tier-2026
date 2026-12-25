export const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';
export const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      ...extraHeaders,
    },
  });
}

export function parseDoubanUid(input) {
  if (!input) return '';
  let s = String(input).trim();
  const urlMatch = s.match(/douban\.com\/people\/([^/?#\s]+)/i);
  if (urlMatch && urlMatch[1]) {
    s = decodeURIComponent(urlMatch[1]);
  }
  s = s.replace(/^@+/, '').replace(/\/+$/, '').trim();
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(s)) return '';
  return s;
}

export function normalizeDoubanPosterUrl(rawUrl, hd = false) {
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
    return {
      primary: medUrl,
      fallback: s,
    };
  }
  return { primary: s, fallback: s };
}

export function buildPosterProxyUrl(rawUrl, opts = {}) {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/api/poster') || rawUrl.startsWith('data:')) return rawUrl;
  const hd = Boolean(opts && opts.hd);
  const { primary, fallback } = normalizeDoubanPosterUrl(rawUrl, hd);
  const params = new URLSearchParams({ url: primary });
  if (fallback && fallback !== primary) params.set('fallback', fallback);
  return `/api/poster?${params.toString()}`;
}

export function isAllowedPosterHost(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'doubanio.com' || host.endsWith('.doubanio.com') || host === 'douban.com' || host.endsWith('.douban.com');
  } catch {
    return false;
  }
}

export function normalizeInterestItem(item) {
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
    id: String(subj.id || item.id || Math.random().toString(36).slice(2)),
    title: subj.title || '未知影片',
    year: String(subj.year || ''),
    subtype: subtype === 'tv' ? 'tv' : 'movie',
    poster: buildPosterProxyUrl(rawPic),
    rawPoster: rawPic,
    watchDate: item.create_time || '',
    watchYear: (item.create_time || '').slice(0, 4),
    userRating: ratingVal,
    doubanRating,
    comment: (item.comment || '').trim(),
    tags: Array.isArray(item.tags) ? item.tags : [],
    genres,
    directors,
    subtitle: subj.card_subtitle || '',
    url: subj.url || (subj.id ? `https://movie.douban.com/subject/${subj.id}/` : ''),
  };
}

export function getDemoDataset() {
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
    profile: { uid: 'demo_2026', name: '2026 演示片单', avatar: '', totalDone: 12, isDemo: true },
    movies: [
      mk('1292225', '闪灵', '1980', 'p2928985187', 8.3, 5, '2026-01-30 21:40:00', '大银幕重映质感无敌，库布里克的对称构图和配乐把压迫感拉满。', '1980 / 美国 英国 / 剧情 恐怖 / 斯坦利·库布里克', 't2'),
      mk('34965089', '重返寂静岭', '2026', 'p2929227011', 4.6, 1, '2026-02-04 20:15:00', '游戏粉丝看了想连夜退票，节奏散架、特效廉价，纯纯拉完了。', '2026 / 法国 塞尔维亚 英国 / 悬疑 恐怖 / 克里斯多夫·甘斯', 't5'),
      mk('36808876', '奥德赛', '2026', 'p2933569626', 8.2, 5, '2026-07-19 19:30:00', '诺兰用 IMAX 胶片拍古希腊史诗，实景大海与神兽压迫感极强。', '2026 / 美国 英国 / 动作 奇幻 冒险 / 克里斯托弗·诺兰', 'pool'),
      mk('35010610', '挽救计划', '2026', 'p2931370692', 8.4, 5, '2026-03-22 15:10:00', '硬科幻与跨物种友情结合得太浪漫了，高司令独角戏撑起整艘飞船。', '2026 / 美国 / 科幻 冒险 / 瑞恩·高斯林', 'pool'),
      mk('37311135', '飞驰人生3', '2026', 'p2929427346', 7.1, 4, '2026-02-18 14:20:00', '春节档最稳的工业赛车喜剧，后半段拉力赛视听依旧热血。', '2026 / 中国大陆 / 剧情 喜剧 运动 / 韩寒', 'pool'),
      mk('36474027', '镖人：风起大漠', '2026', 'p2929760596', 7.4, 4, '2026-02-19 18:45:00', '袁和平宝刀未老，大漠冷兵器硬桥硬马打得过瘾。', '2026 / 中国大陆 / 动作 武侠 古装 / 袁和平', 'pool'),
      mk('35948919', '迈克尔·杰克逊：巨星之路', '2026', 'p2931063628', 7.4, 4, '2026-04-26 20:00:00', '舞台复刻和音画沉浸感极强，影院听响绝对值回票价。', '2026 / 美国 / 剧情 音乐 传记 / 安东尼·福奎阿', 'pool'),
      mk('36011202', '复仇者联盟5', '2026', 'p2936595686', 5.7, 2, '2026-12-19 19:50:00', '全明星大乱炖情怀拉满但剧本赶工痕迹太重。', '2026 / 美国 / 动作 科幻 冒险 / 罗素兄弟', 'pool'),
      mk('36246195', '蜘蛛侠：崭新之日', '2026', 'p2934276912', 7.7, 4, '2026-08-02 16:30:00', '终于回归街头小蜘蛛的孤勇感，动作戏编排干净利落。', '2026 / 美国 / 动作 科幻 冒险 / 汤姆·霍兰德', 'pool'),
      mk('37068446', '生化危机：爆发夜', '2026', 'p2936442661', 7.3, 4, '2026-09-20 22:10:00', '拍出了久违的密闭空间惊悚味，比前几部强太多。', '2026 / 德国 法国 美国 / 科幻 惊悚 恐怖 / 扎克·克雷格', 'pool'),
      mk('26817136', '疯狂动物城2', '2025', 'p2926605350', 8.3, 5, '2026-01-03 15:00:00', '跨年二刷依然笑点密集，迪士尼近几年最稳续集。', '2025 / 美国 / 喜剧 动画 悬疑 冒险', 'pool'),
      mk('5348089', '阿凡达：火与烬', '2025', 'p2925983114', 7.5, 4, '2026-01-10 19:00:00', '特效依然是业界天花板，IMAX 3D 体验无可替代。', '2025 / 美国 / 动作 科幻 冒险 / 詹姆斯·卡梅隆', 'pool'),
    ],
  };
}
