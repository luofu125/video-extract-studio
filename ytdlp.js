'use strict';

/**
 * yt-dlp 解析后端
 *
 * 覆盖 1700+ 站点，是这类工具的事实标准。我们只做三件事：
 *   1. 调 `-J` 拿完整元数据
 *   2. 从 formats 里挑一个「我们的下载器吃得下」的流
 *   3. 统一成 resolver.js 的返回结构
 *
 * 关键约束：downloader.js 只会 HTTP Range 拉单个文件，
 * 所以 m3u8 / dash 分片格式一律不用，只挑 http(s) 直链。
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const ASSET_ROOT = (!process.resourcesPath || process.defaultApp) ? __dirname : process.resourcesPath;

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let cachedExe = null;
let cachedVer = null;

function findYtdlp() {
  if (cachedExe !== null) return cachedExe;
  const exe = path.join(ASSET_ROOT, 'bin', process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
  cachedExe = fs.existsSync(exe) ? exe : '';
  return cachedExe;
}

/** 跑一次 yt-dlp，收集 stdout/stderr，超时杀掉 */
function run(exe, args, timeoutMs = 60000) {
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(exe, args, { windowsHide: true });
    } catch (e) {
      return resolve({ code: -1, stdout: '', stderr: e.message });
    }

    let out = '';
    let err = '';
    const timer = setTimeout(() => {
      try { proc.kill(); } catch (_) { /* 已退出 */ }
    }, timeoutMs);

    proc.stdout.on('data', (d) => { out += d.toString('utf8'); });
    proc.stderr.on('data', (d) => { err += d.toString('utf8'); });
    proc.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout: out, stderr: e.message });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: out, stderr: err });
    });
  });
}

/** stderr 里挑最有信息量的一行，别把整屏 traceback 甩给用户 */
function shortErr(stderr) {
  const lines = String(stderr || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    // 这几类是「没有可用格式」的噪音，单独处理
    .filter((s) => !/^\[download\]/.test(s));
  const err = lines.filter((s) => /^ERROR:/.test(s)).pop();
  if (err) return err.replace(/^ERROR:\s*/, '').slice(0, 200);
  return (lines[lines.length - 1] || 'yt-dlp 未返回结果').slice(0, 200);
}

function version(force) {
  if (cachedVer !== null && !force) return Promise.resolve(cachedVer);
  const exe = findYtdlp();
  if (!exe) return Promise.resolve((cachedVer = ''));
  return run(exe, ['--version'], 15000).then((r) => {
    cachedVer = r.code === 0 ? r.stdout.trim() : '';
    return cachedVer;
  });
}

/** 站点数量（只用于界面展示，取一次就缓存） */
let cachedSites = null;
function siteCount() {
  if (cachedSites !== null) return Promise.resolve(cachedSites);
  const exe = findYtdlp();
  if (!exe) return Promise.resolve((cachedSites = 0));
  return run(exe, ['--list-extractors'], 40000).then((r) => {
    cachedSites = r.code === 0 ? r.stdout.split(/\r?\n/).filter(Boolean).length : 0;
    return cachedSites;
  });
}

const isHttp = (u) => /^https?:\/\//i.test(String(u || ''));

/** 我们的下载器只会拉单个 HTTP 文件，m3u8 / dash 分片一律排除 */
function isSingleFile(f) {
  if (!f || !isHttp(f.url)) return false;
  const proto = String(f.protocol || '');
  if (proto.includes('m3u8') || proto.includes('dash') || proto.includes('ism')) return false;
  if (f.fragments && f.fragments.length) return false;
  return true;
}

const height = (f) => Number(f.height) || 0;
const tbr = (f) => Number(f.tbr) || Number(f.vbr) || 0;
const abr = (f) => Number(f.abr) || Number(f.tbr) || 0;

const isHlsUrl = (f) => {
  const proto = String((f && f.protocol) || '');
  if (proto.includes('m3u8')) return true;
  const u = String((f && f.url) || '');
  return /\.m3u8(\?|#|$)/i.test(u);
};

/** 从 yt-dlp 的 formats 里挑流 */
function pickStreams(info) {
  const formats = (info.formats || []).filter(isSingleFile);

  const hasVideo = (f) => f.vcodec && f.vcodec !== 'none';
  const hasAudio = (f) => f.acodec && f.acodec !== 'none';

  // 1) 优先「音视频同轨」的单文件，不用二次合成，最快也最稳
  const progressive = formats.filter((f) => hasVideo(f) && hasAudio(f));
  if (progressive.length) {
    progressive.sort((a, b) => {
      const dm = (b.ext === 'mp4') - (a.ext === 'mp4');
      if (dm) return dm;
      if (height(b) !== height(a)) return height(b) - height(a);
      return tbr(b) - tbr(a);
    });
    const f = progressive[0];
    return {
      videoUrl: f.url,
      audioUrl: '',
      hls: isHlsUrl(f),
      quality: f.height ? `${f.height}p` : (f.format_note || f.ext || ''),
    };
  }

  // 2) 退而求其次：视频轨 + 音频轨分开下，交给主进程用 ffmpeg 合
  const vs = formats.filter((f) => hasVideo(f) && !hasAudio(f)).sort((a, b) => height(b) - height(a) || tbr(b) - tbr(a));
  const as = formats.filter((f) => !hasVideo(f) && hasAudio(f)).sort((a, b) => abr(b) - abr(a));

  if (vs.length) {
    const v = vs[0];
    return {
      videoUrl: v.url,
      audioUrl: as.length ? as[0].url : '',
      hls: isHlsUrl(v),
      quality: v.height ? `${v.height}p` : (v.format_note || ''),
    };
  }

  // 3) 最后兜底：顶层 url（-J 在只命中一个格式时会直接给）
  if (isHttp(info.url)) {
    return {
      videoUrl: info.url,
      audioUrl: '',
      hls: isHlsUrl(info),
      quality: info.format_note || '',
    };
  }
  return null;
}

/** 只透传下载真正需要的头，yt-dlp 给的 Accept-Encoding 之类会把 fetch 搞坏 */
function pickHeaders(info, pageUrl) {
  const src = info.http_headers || {};
  const out = { 'User-Agent': src['User-Agent'] || src['User-agent'] || UA };
  for (const k of ['Referer', 'Origin', 'Cookie']) {
    if (src[k]) out[k] = src[k];
  }
  if (!out.Referer && pageUrl) {
    try { out.Referer = new URL(pageUrl).origin + '/'; } catch (_) { /* 非法 URL */ }
  }
  return out;
}

/**
 * 解析一个链接
 * @returns {Promise<{ok:true,data:object}|{ok:false,error:string}>}
 */
async function resolve(url) {
  const exe = findYtdlp();
  if (!exe) return { ok: false, error: '未内置 yt-dlp' };

  const cacheDir = path.join(os.tmpdir(), 'videoextract-ytdlp');
  try { fs.mkdirSync(cacheDir, { recursive: true }); } catch (_) { /* 已有 */ }

  const r = await run(exe, [
    '-J',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout', '15',
    '--retries', '2',
    '--cache-dir', cacheDir,
    '--', url,
  ], 75000);

  if (r.code !== 0) return { ok: false, error: shortErr(r.stderr) };

  let info;
  try {
    info = JSON.parse(r.stdout);
  } catch (_) {
    return { ok: false, error: 'yt-dlp 输出无法解析' };
  }

  // 万一是播放列表/合集，取第一条
  if (info && info._type === 'playlist' && Array.isArray(info.entries) && info.entries.length) {
    info = info.entries.find(Boolean) || info;
  }

  const picked = pickStreams(info);
  if (!picked) return { ok: false, error: '该链接没有可直接下载的单文件流' };

  const site = info.extractor_key || info.extractor || 'yt-dlp';
  const title = String(info.title || info.id || '视频').slice(0, 80);

  return {
    ok: true,
    data: {
      kind: 'ytdlp',
      title,
      videoUrl: picked.videoUrl,
      audioUrl: picked.audioUrl,
      // HLS（m3u8）不能直接塞给 <video>，也不能用 Range 单文件下载，
      // 必须交给 ffmpeg 转封装。前端据此走另一条路。
      hls: !!picked.hls,
      duration: Number(info.duration) || 0,
      cover: isHttp(info.thumbnail) ? info.thumbnail : '',
      headers: pickHeaders(info, url),
      note: [
        `yt-dlp · ${site}`,
        picked.quality,
        picked.hls ? 'HLS 流，下载/预览时自动转封装' : '',
        picked.audioUrl ? '音视频分离流，下载后自动合成' : '',
        info.duration ? `${Math.round(info.duration)}s` : '',
      ].filter(Boolean).join(' · '),
    },
  };
}

module.exports = { findYtdlp, version, siteCount, resolve, stats };

/**
 * 只取元数据与互动数，不解析播放地址。
 * 用于「刷新数据」：把爆款库里的点赞/评论/收藏换回线上的真实值。
 */
async function stats(url) {
  const exe = findYtdlp();
  if (!exe) return { ok: false, error: '未内置 yt-dlp' };

  const cacheDir = path.join(os.tmpdir(), 'videoextract-ytdlp');
  try { fs.mkdirSync(cacheDir, { recursive: true }); } catch (_) { /* 已有 */ }

  const r = await run(exe, [
    '-J',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout', '15',
    '--retries', '1',
    '--cache-dir', cacheDir,
    '--', url,
  ], 60000);

  if (r.code !== 0) return { ok: false, error: shortErr(r.stderr) };

  let j;
  try {
    j = JSON.parse(r.stdout);
  } catch (_) {
    return { ok: false, error: 'yt-dlp 输出无法解析' };
  }
  if (j && j._type === 'playlist' && Array.isArray(j.entries) && j.entries.length) {
    j = j.entries.find(Boolean) || j;
  }

  const n = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
  const patch = {};
  // 只有拿到正数才覆盖，别把用户手填的 0 冲掉
  const like = n(j.like_count);
  const comment = n(j.comment_count);
  const collect = n(j.favorite_count);
  const share = n(j.repost_count);
  if (like > 0) patch.like = like;
  if (comment > 0) patch.comment = comment;
  if (collect > 0) patch.collect = collect;
  if (share > 0) patch.share = share;
  if (j.title) patch.title = String(j.title).slice(0, 120);
  if (j.uploader) patch.author = String(j.uploader).slice(0, 60);

  return {
    ok: true,
    patch,
    meta: {
      view: n(j.view_count),
      duration: n(j.duration),
      extractor: j.extractor_key || j.extractor || '',
    },
    empty: Object.keys(patch).length === 0,
  };
}

