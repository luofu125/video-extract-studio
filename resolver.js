'use strict';

/**
 * 链接解析模块
 * 把分享文案 / 短链 / 直链 解析成可下载的视频直链。
 * 全程在本地完成，不经过任何第三方解析服务。
 */

const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) '
  + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';

const MEDIA_EXT = /\.(mp4|m4v|mov|mkv|webm|flv|ts|m3u8|mp3|m4a|aac|wav)$/i;

/* ------------------------------------------------------------------ */

/** 从一段文本里抠出第一个链接 */
function pickUrl(text) {
  if (!text) return null;
  const s = String(text).trim();
  const m = s.match(/https?:\/\/[^\s"'<>，。、；！？）】」》]+/i);
  if (m) return m[0].replace(/[.,;)\]]+$/, '');
  // 没有协议头的情况，如 v.douyin.com/xxx
  const m2 = s.match(/(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?\/[^\s"'<>]*)/i);
  if (m2) return 'https://' + m2[1];
  return null;
}

function normalize(url) {
  if (!url) return null;
  return /^https?:\/\//i.test(url) ? url : 'https://' + url;
}

function baseName(url) {
  try {
    const u = new URL(url);
    const seg = u.pathname.split('/').filter(Boolean).pop() || 'video';
    return decodeURIComponent(seg);
  } catch (_) {
    return 'video';
  }
}

async function req(url, { headers = {}, timeout = 15000, method = 'GET' } = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeout);
  try {
    return await fetch(url, {
      method,
      redirect: 'follow',
      signal: ac.signal,
      headers: {
        'User-Agent': UA_PC,
        'Accept-Language': 'zh-CN,zh;q=0.9',
        ...headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getText(url, headers) {
  const r = await req(url, { headers });
  if (!r.ok) throw new Error(`请求失败 HTTP ${r.status}`);
  return await r.text();
}

async function getJson(url, headers) {
  const r = await req(url, { headers });
  if (!r.ok) throw new Error(`请求失败 HTTP ${r.status}`);
  return await r.json();
}

/** 跟随跳转，返回最终地址 */
async function expand(url) {
  const r = await req(url, { headers: { 'User-Agent': UA_MOBILE } });
  // 不消费 body，直接丢弃
  try { await r.body?.cancel(); } catch (_) { /* ignore */ }
  return r.url || url;
}

/* ------------------------------------------------------------------ *
 * 平台解析
 * ------------------------------------------------------------------ */

/** 抖音：从分享页 HTML 里取 _ROUTER_DATA */
async function parseDouyin(url) {
  const finalUrl = await expand(url);

  const idm = finalUrl.match(/\/(?:video|note|slides)\/(\d+)/)
    || finalUrl.match(/[?&](?:modal_id|aweme_id|item_ids)=(\d+)/)
    || url.match(/\/(\d{15,})/);
  const id = idm && idm[1];
  if (!id) throw new Error('未能从链接中识别视频 ID，请确认是单条作品链接');

  const shareUrl = `https://www.iesdouyin.com/share/video/${id}/`;
  const html = await getText(shareUrl, {
    'User-Agent': UA_MOBILE,
    Referer: 'https://www.douyin.com/',
  });

  const m = html.match(/window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/);
  if (!m) {
    throw new Error('分享页结构已变化，无法解析（平台风控或页面改版）');
  }

  let data;
  try {
    data = JSON.parse(m[1]);
  } catch (_) {
    throw new Error('分享页数据解析失败');
  }

  const ld = data.loaderData || data;
  const item = deepFindVideoItem(ld);
  if (!item) {
    throw new Error('分享页未内嵌视频数据（平台已改为签名接口异步拉取）');
  }

  const video = item.video || {};
  // play_addr 为无水印源；兼容 camelCase
  const play = video.play_addr || video.playAddr || {};
  const urlList = play.url_list || play.urlList || [];
  let videoUrl = urlList[0] || null;

  if (!videoUrl && play.uri) {
    videoUrl = `https://www.douyin.com/aweme/v1/play/?video_id=${play.uri}&ratio=1080p&line=0`;
  }
  if (!videoUrl) throw new Error('未取到播放地址');

  const coverObj = video.cover || video.origin_cover || video.originCover || {};
  const coverList = coverObj.url_list || coverObj.urlList || [];

  return {
    kind: 'douyin',
    title: String(item.desc || `douyin_${id}`).slice(0, 80),
    videoUrl,
    cover: httpsCover(coverList[0]),
    headers: {
      'User-Agent': UA_MOBILE,
      Referer: 'https://www.douyin.com/',
    },
    note: '取的是 play_addr（无水印源）',
  };
}

/** 在任意嵌套结构里找第一个像"视频作品"的对象 */
function deepFindVideoItem(root, depth = 0) {
  if (!root || typeof root !== 'object' || depth > 8) return null;

  if (Array.isArray(root)) {
    for (const it of root) {
      const hit = deepFindVideoItem(it, depth + 1);
      if (hit) return hit;
    }
    return null;
  }

  const v = root.video;
  if (v && typeof v === 'object' && (v.play_addr || v.playAddr || v.play_url)) {
    return root;
  }

  for (const k of Object.keys(root)) {
    const hit = deepFindVideoItem(root[k], depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** B 站：公开接口取 durl */
async function parseBilibili(url) {
  const bv = (url.match(/BV[0-9A-Za-z]{10}/) || [])[0];
  const av = (url.match(/\/av(\d+)/i) || [])[1];
  if (!bv && !av) throw new Error('链接中未找到 BV 号或 av 号');

  const h = { Referer: 'https://www.bilibili.com/', 'User-Agent': UA_PC };
  const q = bv ? `bvid=${bv}` : `aid=${av}`;
  const view = await getJson(`https://api.bilibili.com/x/web-interface/view?${q}`, h);

  if (view.code !== 0) throw new Error(`接口返回：${view.message || view.code}`);
  const d = view.data;
  const cid = d.cid;

  const pu = await getJson(
    `https://api.bilibili.com/x/player/playurl?${q}&cid=${cid}&qn=64&fnval=0&fourk=0`, h);

  if (pu.code !== 0) throw new Error(`取流失败：${pu.message || pu.code}`);
  const durl = pu.data && pu.data.durl;
  if (!durl || !durl.length) throw new Error('未取到视频流（可能是充电专属或地区限制）');

  const qn = pu.data.quality;
  const qmap = { 16: '360P', 32: '480P', 64: '720P', 80: '1080P' };

  return {
    kind: 'bilibili',
    title: (d.title || bv).slice(0, 80),
    videoUrl: durl[0].url,
    cover: httpsCover(d.pic),
    headers: h,
    note: `清晰度 ${qmap[qn] || qn + 'P'} · 直链约 2 小时过期，请立即下载`,
  };
}

/** 通用：从网页里找 og:video / video 标签 / 裸 mp4 链接 */
async function parseGeneric(url) {
  const html = await getText(url, { 'User-Agent': UA_PC });

  const cands = [];

  const og = html.match(/<meta[^>]+property=["']og:video(?::url|:secure_url)?["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video/i);
  if (og) cands.push(og[1]);

  const vtag = html.match(/<video[^>]+src=["']([^"']+)["']/i);
  if (vtag) cands.push(vtag[1]);

  const src = html.match(/<source[^>]+src=["']([^"']+\.(?:mp4|m3u8)[^"']*)["']/i);
  if (src) cands.push(src[1]);

  const bare = html.match(/https?:\/\/[^\s"'<>\\)]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\)]*)?/gi) || [];
  cands.push(...bare.slice(0, 6));

  const title = (html.match(/<title[^>]*>([^<]{1,120})<\/title>/i) || [])[1] || baseName(url);

  const seen = new Set();
  for (let c of cands) {
    if (!c) continue;
    c = c.replace(/&amp;/g, '&').replace(/\\\//g, '/');
    if (c.startsWith('//')) c = 'https:' + c;
    else if (c.startsWith('/')) { try { c = new URL(c, url).toString(); } catch (_) { continue; } }
    if (!/^https?:/i.test(c) || seen.has(c)) continue;
    seen.add(c);
    return {
      kind: 'generic',
      title: decodeHtml(title).slice(0, 80),
      videoUrl: c,
      cover: '',
      headers: { 'User-Agent': UA_PC, Referer: url },
      note: '从网页中提取的媒体地址，如无法播放请改用直链',
    };
  }

  throw new Error('该页面未找到可直接下载的视频地址，可尝试粘贴视频直链');
}

function decodeHtml(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
}

/** 封面统一走 https，避免被渲染层 CSP 拦截 */
function httpsCover(u) {
  return u ? String(u).replace(/^http:\/\//i, 'https://') : '';
}

/* ------------------------------------------------------------------ *
 * 对外入口
 * ------------------------------------------------------------------ */
async function resolve(raw) {
  const picked = pickUrl(raw);
  if (!picked) throw new Error('没有识别到链接，请粘贴分享文案或视频地址');

  const url = normalize(picked);

  // 1. 直接是媒体文件
  if (MEDIA_EXT.test(new URL(url).pathname)) {
    return {
      kind: 'direct',
      title: baseName(url),
      videoUrl: url,
      cover: '',
      headers: { 'User-Agent': UA_PC, Referer: url },
      note: '识别为媒体直链，直接下载',
    };
  }

  // 2. 平台分派（先用短链展开判断真实域名）
  const host = (() => { try { return new URL(url).hostname; } catch (_) { return ''; } })();

  if (/douyin|iesdouyin/.test(host)) return parseDouyin(url);
  if (/bilibili|b23\.tv/.test(host)) return parseBilibili(url);

  const finalUrl = await expand(url);
  const fhost = (() => { try { return new URL(finalUrl).hostname; } catch (_) { return host; } })();

  if (/douyin|iesdouyin/.test(fhost)) return parseDouyin(finalUrl);
  if (/bilibili/.test(fhost)) return parseBilibili(finalUrl);
  if (MEDIA_EXT.test(new URL(finalUrl).pathname)) {
    return {
      kind: 'direct',
      title: baseName(finalUrl),
      videoUrl: finalUrl,
      cover: '',
      headers: { 'User-Agent': UA_PC, Referer: finalUrl },
      note: '短链展开后为媒体直链',
    };
  }

  return parseGeneric(finalUrl);
}

/* ------------------------------------------------------------------ *
 * 自定义解析服务
 * 客户端只负责下载，解析交给服务端。
 * 契约：GET {endpoint}?url=<encodeURIComponent(原始链接)>
 * 响应：JSON（任意嵌套，自动找直链）或纯文本（含 URL 即可）
 * ------------------------------------------------------------------ */
let customEndpoint = '';

function setCustomEndpoint(u) { customEndpoint = (u || '').trim(); }
function getCustomEndpoint() { return customEndpoint; }

function pickDirectUrl(obj, depth = 0, best = { score: 0, url: '' }) {
  if (!obj || depth > 8) return best;
  if (typeof obj === 'string') {
    if (/^https?:\/\//i.test(obj)) {
      let score = 1;
      if (/\.mp4(\?|$)/i.test(obj)) score = 5;
      if (/douyinvod|aweme\/v1\/play|\.m3u8/i.test(obj)) score = 6;
      if (score > best.score) { best.score = score; best.url = obj; }
    }
    return best;
  }
  if (Array.isArray(obj)) {
    for (const it of obj) pickDirectUrl(it, depth + 1, best);
    return best;
  }
  if (typeof obj === 'object') {
    for (const k of Object.keys(obj)) pickDirectUrl(obj[k], depth + 1, best);
  }
  return best;
}

function pickTitle(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 6) return '';
  for (const k of ['title', 'desc', 'aweme_title', 'name', 'text']) {
    if (typeof obj[k] === 'string' && obj[k].trim() && obj[k].length < 120) return obj[k].trim();
  }
  for (const k of Object.keys(obj)) {
    const t = pickTitle(obj[k], depth + 1);
    if (t) return t;
  }
  return '';
}

async function resolveViaCustom(text) {
  if (!customEndpoint) throw new Error('未配置解析服务');

  const sep = customEndpoint.includes('?') ? '&' : '?';
  const target = customEndpoint + sep + 'url=' + encodeURIComponent(text);

  const r = await req(target, {
    headers: { Accept: 'application/json, text/plain, */*' },
    timeout: 25000,
  });

  if (!r.ok) throw new Error(`解析服务返回 HTTP ${r.status}`);

  const ct = (r.headers.get('content-type') || '').toLowerCase();
  const body = await r.text();
  const trimmed = body.trim();

  let direct = '';
  let title = '';

  if (ct.includes('json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let j;
    try { j = JSON.parse(trimmed); } catch (_) { throw new Error('解析服务返回的 JSON 无法解析'); }
    const hit = pickDirectUrl(j);
    direct = hit.url;
    title = pickTitle(j);
  } else {
    direct = (trimmed.match(/https?:\/\/[^\s"']+/) || [])[0] || '';
  }

  if (!direct) throw new Error('解析服务未返回可用的视频直链');

  return {
    kind: 'custom',
    title: title || baseName(direct),
    videoUrl: direct,
    cover: '',
    headers: { 'User-Agent': UA_PC, Referer: direct },
    note: '由自定义解析服务返回',
  };
}

module.exports = {
  resolve, pickUrl, UA_PC, UA_MOBILE, expand,
  setCustomEndpoint, getCustomEndpoint, resolveViaCustom,
};
