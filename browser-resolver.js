'use strict';

/**
 * 浏览器型解析器（抖音等强风控站点）
 *
 * 背景：抖音分享页已经不再内嵌 _ROUTER_DATA 视频数据，真实播放地址由页面 JS
 * 用 a_bogus 签名后异步拉取。签名算法持续对抗、随时会失效，逆向它不划算。
 *
 * 做法：在隐藏窗口里把页面完整跑一遍，让页面用自己的 JS 算出签名、发出请求，
 * 我们从网络层把真正的媒体地址截下来。不碰签名、不依赖任何第三方接口。
 *
 * 注意：抖音 PC 端用的是 DASH，视频流和音频流是分开的两条地址
 * （media-video-avc1 / media-audio-und-mp4a），所以这里会分别截取，
 * 下载后由 ffmpeg 无损合成。只下视频流会得到无声视频。
 */

const { BrowserWindow, session } = require('electron');

const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) '
  + 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// 不落盘的会话分区：只在内存里（原来 'persist:resolve' 会把 cookie/缓存写到 userData，越用越大）
// 同一次运行内「第二次解析更快」的效果还在，退出即清
const PARTITION = 'resolve';

/* ------------------------------------------------------------------ *
 * 候选地址识别
 * ------------------------------------------------------------------ */

function num(u, key) {
  const m = u.match(new RegExp('[?&]' + key + '=(-?\\d+)'));
  return m ? Number(m[1]) : 0;
}

/**
 * 给一条网络请求打分并判断它是视频流、音频流还是未知
 * @returns {{score:number, kind:'video'|'audio'|'', br:number}}
 */
function classify(url, resourceType) {
  const u = String(url || '');
  const none = { score: 0, kind: '', br: 0 };
  if (!/^https?:/i.test(u)) return none;

  const low = u.toLowerCase();
  if (/\.(jpe?g|png|webp|gif|svg|css|js|woff2?|ico|json)(\?|$)/.test(low)) return none;
  // 静态资源 CDN 上的 mp4 是页面装饰素材，不是作品流
  if (/douyinstatic\.com|douyinpic\.com|bytedance\.com\/obj\//.test(low)) return none;

  const isAudio = /media-audio|audio-und|\/audio\//.test(low);
  const isVideo = /media-video|video-avc|video-hevc|\/video\//.test(low);

  let score = 0;
  if (resourceType === 'media') score += 3;
  if (/mime_type=video/.test(low)) score += 6;
  if (/douyinvod\.com|byteicdn\.com|bytecdntp\.com|zjcdn\.com|bilivideo\.com/.test(low)) score += 3;
  if (/\/video\/tos\//.test(low)) score += 3;
  if (/\/aweme\/v1\/play\//.test(low)) score += 2;
  if (/\.mp4(\?|$)/.test(low)) score += 4;
  if (/\.m3u8(\?|$)/.test(low)) score += 1;

  if (score <= 0) return none;

  const br = num(u, 'br') || num(u, 'bt') || 0;

  // 音频单独一条流：标成 audio，避免被当成视频下走
  if (isAudio) return { score, kind: 'audio', br };
  if (isVideo) return { score, kind: 'video', br };
  // 看不出类型时按视频算（muxed 单文件多半如此）
  return { score, kind: 'video', br };
}

/* ------------------------------------------------------------------ *
 * 页面内动作
 * ------------------------------------------------------------------ */

const KICK_SCRIPT = `
(function () {
  try {
    var vs = document.querySelectorAll('video');
    for (var i = 0; i < vs.length; i++) {
      var v = vs[i];
      try { v.muted = true; } catch (e) {}
      try { v.play(); } catch (e) {}
    }
    var sels = ['[data-e2e="video-play"]', '.xgplayer', '.xgplayer-start',
                '.play-btn', '.video-play'];
    for (var j = 0; j < sels.length; j++) {
      var el = document.querySelector(sels[j]);
      if (el) { try { el.click(); } catch (e) {} }
    }
  } catch (e) {}
  return document.querySelectorAll('video').length;
})();
`;

const META_SCRIPT = `
(function () {
  var t = '', c = '';
  var mt = document.querySelector('meta[property="og:title"]');
  var mi = document.querySelector('meta[property="og:image"]');
  if (mt && mt.content) t = mt.content;
  else if (document.title) t = document.title;
  if (mi && mi.content) c = mi.content;

  // 抖音页面没有 og:image，退而取"播放器区域内、显示面积最大"的那张图。
  // 注意必须按显示面积排序：页面里有 1228×1228 的徽标，实际只渲染 11×11。
  if (!c) {
    var v = document.querySelector('video');
    if (v && v.poster) c = v.poster;
  }
  if (!c) {
    var imgs = document.querySelectorAll('img');
    var best = null, bestScore = 0;
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i];
      var src = im.currentSrc || im.src || '';
      if (!/douyinpic|byteimg|douyinstatic/.test(src)) continue;
      var b = im.getBoundingClientRect();
      if (b.width < 120 || b.height < 80) continue;
      var inPlayer = im.closest('[class*="player"],[class*="poster"],[data-e2e*="video"]');
      var score = b.width * b.height * (inPlayer ? 3 : 1);
      if (score > bestScore) { bestScore = score; best = im; }
    }
    if (best) c = best.currentSrc || best.src;
  }
  return { title: t || '', cover: c || '' };
})();
`;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Range 请求验一下地址真能下 */
async function probe(url, headers) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: Object.assign({ Range: 'bytes=0-1' }, headers || {}),
      redirect: 'follow',
    });
    const len = res.headers.get('content-range') || res.headers.get('content-length') || '';
    const type = res.headers.get('content-type') || '';
    try { if (res.body) res.body.cancel(); } catch (_) {}
    return { ok: res.ok || res.status === 206, status: res.status, len, type };
  } catch (e) {
    return { ok: false, status: 0, len: '', type: '', error: e.message };
  }
}

/* ------------------------------------------------------------------ *
 * 主流程
 * ------------------------------------------------------------------ */

/**
 * @param {string} pageUrl 作品页地址（PC 域名为佳）
 * @param {{timeout?:number, onLog?:Function, ua?:string}} opts
 */
async function resolveWithBrowser(pageUrl, opts = {}) {
  // 同一个 session 上只能挂一个 webRequest 监听器，
  // 所以解析必须串行，否则两次解析会互相清掉监听。
  const run = () => resolveOnce(pageUrl, opts);
  const task = queue.then(run, run);
  queue = task.catch(() => {});
  return task;
}

let queue = Promise.resolve();

async function resolveOnce(pageUrl, opts = {}) {
  const timeout = opts.timeout || 40000;
  const onLog = opts.onLog || (() => {});
  const UA = opts.ua || UA_PC;

  const ses = session.fromPartition(PARTITION);
  ses.setUserAgent(UA);

  /** @type {{url:string, score:number, kind:string, br:number}[]} */
  const hits = [];
  const seen = new Set();

  const onReq = (details, callback) => {
    try {
      const c = classify(details.url, details.resourceType);
      if (c.score > 0 && !seen.has(details.url)) {
        seen.add(details.url);
        hits.push({ url: details.url, ...c });
        onLog(`捕获 ${c.kind || '?'}（${c.score} 分 br=${c.br}）：${details.url.slice(0, 90)}…`);
      }
    } catch (_) {}
    callback({});
  };

  ses.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, onReq);

  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 720,
    webPreferences: {
      partition: PARTITION,
      backgroundThrottling: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.webContents.setUserAgent(UA);

  let meta = { title: '', cover: '' };
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    try { ses.webRequest.onBeforeRequest(null); } catch (_) {}
    try { win.destroy(); } catch (_) {}
  };

  const bestOf = (kind) => hits
    .filter((h) => h.kind === kind)
    .sort((a, b) => (b.br - a.br) || (b.score - a.score))[0];

  try {
    onLog('加载页面：' + pageUrl);
    win.loadURL(pageUrl, {
      userAgent: UA,
      extraHeaders: 'Accept-Language: zh-CN,zh;q=0.9\n',
    }).catch(() => {});

    const t0 = Date.now();
    let lastKick = 0;
    let lastMeta = 0;
    let videoAt = 0;

    while (Date.now() - t0 < timeout) {
      await sleep(400);
      const elapsed = Date.now() - t0;

      const v = bestOf('video');
      if (v && !videoAt) videoAt = elapsed;

      // 拿到视频流后再多等 2.5 秒收音频流，齐了就收工
      if (v && bestOf('audio') && elapsed - videoAt > 800) break;
      if (v && elapsed - videoAt > 4000) break;

      if (elapsed - lastKick > 1200) {
        lastKick = elapsed;
        try { await win.webContents.executeJavaScript(KICK_SCRIPT, true); } catch (_) {}
      }
      // 标题/封面可能晚于首屏才写入，隔一会儿补抓一次
      if ((!meta.title || !meta.cover) && elapsed - lastMeta > 900) {
        lastMeta = elapsed;
        try {
          const m = await win.webContents.executeJavaScript(META_SCRIPT, true);
          if (m) meta = { title: meta.title || m.title || '', cover: meta.cover || m.cover || '' };
        } catch (_) {}
      }
    }

    if (!meta.title || !meta.cover) {
      try {
        const m = await win.webContents.executeJavaScript(META_SCRIPT, true);
        if (m) meta = { title: meta.title || m.title, cover: meta.cover || m.cover };
      } catch (_) {}
    }

    const v = bestOf('video');
    const a = bestOf('audio');

    if (!v) {
      throw new Error(
        '页面已加载但没截到视频流。可能是该作品需要登录、已删除，或页面有验证码。'
        + '可稍后重试，或改用「解析服务」。');
    }

    const headers = {
      'User-Agent': UA,
      Referer: 'https://www.douyin.com/',
    };

    const pv = await probe(v.url, headers);
    onLog(`视频流校验：HTTP ${pv.status} ${pv.type} ${pv.len}`);
    if (!pv.ok) {
      throw new Error(`截到地址但校验失败（HTTP ${pv.status}），链接可能已过期，请重试`);
    }

    let audioUrl = '';
    if (a) {
      const pa = await probe(a.url, headers);
      onLog(`音频流校验：HTTP ${pa.status} ${pa.type} ${pa.len}`);
      if (pa.ok) audioUrl = a.url;
    }

    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    return {
      kind: 'browser',
      title: String(meta.title || '').replace(/\s*[-|]\s*抖音.*$/, '').trim() || '抖音视频',
      videoUrl: v.url,
      audioUrl,
      cover: String(meta.cover || '').replace(/^http:\/\//i, 'https://'),
      headers,
      note: audioUrl
        ? `页面内实时截流：音视频分离流，下载后自动合成（${secs}s）`
        : `页面内实时截流（${secs}s）`,
    };
  } finally {
    cleanup();
  }
}

/**
 * 把各种抖音链接规范成 PC 作品页，短链会先展开
 * @param {string} raw
 * @param {Function} expand 外部传入的短链展开函数
 */
async function canonicalPage(raw, expand) {
  let url = String(raw || '').trim();

  // 传进来的可能是整段分享文案，先把里面的链接抠出来
  const hit = url.match(/https?:\/\/[^\s"'<>，。、；！？）】」》]+/i);
  if (hit) url = hit[0].replace(/[.,;)\]]+$/, '');
  else if (!/^https?:\/\//i.test(url)) url = 'https://' + url.replace(/^\/+/, '');

  let id = '';
  let m = url.match(/\/(?:video|note|slides)\/(\d{15,})/);
  if (m) id = m[1];
  if (!id) {
    m = url.match(/[?&](?:modal_id|aweme_id|item_ids)=(\d{15,})/);
    if (m) id = m[1];
  }
  if (!id) {
    m = url.match(/\/(\d{15,})/);
    if (m) id = m[1];
  }

  // 短链没有 id，先展开
  if (!id && typeof expand === 'function') {
    try {
      const fin = await expand(url);
      const m2 = fin.match(/\/(?:video|note|slides)\/(\d{15,})/) || fin.match(/\/(\d{15,})/);
      if (m2) id = m2[1];
      else url = fin;
    } catch (_) { /* 展开失败就按原地址加载 */ }
  }

  return id ? `https://www.douyin.com/video/${id}` : url;
}

module.exports = { resolveWithBrowser, canonicalPage, classify, UA_PC, UA_MOBILE };
