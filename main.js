'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, protocol, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;
const crypto = require('node:crypto');
const { spawn, execFile, execFileSync } = require('node:child_process');
const { Readable } = require('node:stream');
const { resolve: resolveUrl, resolveViaCustom, setCustomEndpoint, getCustomEndpoint, expand: expandUrl, pickUrl } = require('./resolver');
const { resolveWithBrowser, canonicalPage } = require('./browser-resolver');
const { fetchToFile, humanSpeed } = require('./downloader');
const asr = require('./asr');
const ytdlp = require('./ytdlp');
const wb = require('./workbench');
const { Updater } = require('./updater');

// 解析完直接预览，不需要用户再点一次播放（必须在 app ready 之前设置）
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Chromium 磁盘缓存封顶（默认没有上限，越用越大）
app.commandLine.appendSwitch('disk-cache-size', String(50 * 1024 * 1024));
app.commandLine.appendSwitch('media-cache-size', String(20 * 1024 * 1024));

let win = null;
let FFMPEG = 'ffmpeg';
let FFPROBE = 'ffprobe';
let updater = null;

const tasks = new Map();
const downloads = new Map();

/* ------------------------------------------------------------------ *
 * 二进制定位：优先内置 bin/，其次系统 PATH
 * 打包后 bin/ 在 resources/ 下（不进 asar，外部进程读不到 asar）
 * ------------------------------------------------------------------ */
const ASSET_ROOT = process.defaultApp ? __dirname : process.resourcesPath;

function resolveBin(name) {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  const bundled = path.join(ASSET_ROOT, 'bin', exe);
  if (fs.existsSync(bundled)) return bundled;
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [name], {
      encoding: 'utf8',
      windowsHide: true,
    });
    const first = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)[0];
    if (first && fs.existsSync(first)) return first;
  } catch (_) { /* 未找到，回退到裸名 */ }
  return name;
}

/* ------------------------------------------------------------------ *
 * 临时目录清理（asr-* / video-extract-* / wb-auto-*）
 * 启动只清 24 小时前的残留（避免误删另一个正在运行的实例），退出时全清
 * ------------------------------------------------------------------ */
const TEMP_OWN_RE = /^(asr-|video-extract-|wb-auto-)/;

async function cleanupTempDirs(maxAgeMs = 0) {
  try {
    const tmp = app.getPath('temp');
    const names = await fsp.readdir(tmp);
    const now = Date.now();
    for (const n of names) {
      if (!TEMP_OWN_RE.test(n)) continue;
      const p = path.join(tmp, n);
      try {
        if (maxAgeMs > 0) {
          const st = await fsp.stat(p);
          if (now - st.mtimeMs < maxAgeMs) continue;
        }
        await fsp.rm(p, { recursive: true, force: true });
      } catch (_) { /* 单个失败不影响其它 */ }
    }
  } catch (_) { /* 忽略 */ }
}

function cleanupTempDirsSync() {
  try {
    const tmp = app.getPath('temp');
    for (const n of fs.readdirSync(tmp)) {
      if (!TEMP_OWN_RE.test(n)) continue;
      try { fs.rmSync(path.join(tmp, n), { recursive: true, force: true }); } catch (_) {}
    }
  } catch (_) { /* 忽略 */ }
}

/* ------------------------------------------------------------------ *
 * 媒体协议
 *   media://   本地文件，支持 Range
 *   stream://  远程地址代理，带 Referer/UA 并透传 Range
 *              抖音等站点的直链必须带 Referer 才给流，而 <video> 无法自定义请求头，
 *              所以由主进程代取再转给渲染层。
 * ------------------------------------------------------------------ */
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
  {
    scheme: 'stream',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true },
  },
]);

const MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska', '.webm': 'video/webm', '.avi': 'video/x-msvideo',
  '.flv': 'video/x-flv', '.wmv': 'video/x-ms-wmv', '.ts': 'video/mp2t',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac',
  '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
};

function registerMediaProtocol() {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url);
      const filePath = url.searchParams.get('p') || '';
      if (!filePath) return new Response('missing path', { status: 400 });

      const stat = await fsp.stat(filePath);
      const size = stat.size;
      const ext = path.extname(filePath).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';

      const rangeHeader = request.headers.get('Range');
      let start = 0;
      let end = size - 1;
      let status = 200;

      if (rangeHeader) {
        const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        if (m) {
          if (m[1]) start = parseInt(m[1], 10);
          if (m[2]) end = parseInt(m[2], 10);
          if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
          end = Math.min(end, size - 1);
          if (start > end) start = 0;
          status = 206;
        }
      }

      const stream = fs.createReadStream(filePath, { start, end });
      const headers = {
        'Content-Type': type,
        'Content-Length': String(end - start + 1),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      };
      if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;

      return new Response(Readable.toWeb(stream), { status, headers });
    } catch (err) {
      return new Response('not found: ' + err.message, { status: 404 });
    }
  });
}

/**
 * stream:// 远程代理
 * stream://media?u=<encodeURIComponent(直链)>&r=<Referer>&ua=<User-Agent>
 */
function registerStreamProtocol() {
  protocol.handle('stream', async (request) => {
    let target = '';
    try {
      const u = new URL(request.url);
      target = u.searchParams.get('u') || '';
      if (!target) return new Response('missing url', { status: 400 });

      const referer = u.searchParams.get('r') || '';
      const ua = u.searchParams.get('ua') || '';

      const headers = {};
      if (referer) headers.Referer = referer;
      if (ua) headers['User-Agent'] = ua;
      // 把播放器的 Range 原样透传，播放器才能拖动进度条
      const range = request.headers.get('Range');
      if (range) headers.Range = range;

      const res = await fetch(target, { headers, redirect: 'follow' });

      const out = { 'Access-Control-Allow-Origin': '*' };
      for (const k of ['content-type', 'content-length', 'content-range',
        'accept-ranges', 'last-modified', 'etag']) {
        const v = res.headers.get(k);
        if (v) out[k] = v;
      }
      if (!out['content-type']) out['content-type'] = 'video/mp4';

      return new Response(res.body, { status: res.status, headers: out });
    } catch (err) {
      console.error('[stream] ' + target.slice(0, 80) + ' → ' + err.message);
      return new Response('stream error: ' + err.message, { status: 502 });
    }
  });
}

/* ------------------------------------------------------------------ *
 * 窗口
 * ------------------------------------------------------------------ */
function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1020,
    minHeight: 680,
    backgroundColor: '#07070A',
    show: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#07070A', symbolColor: '#A9A6A0', height: 52 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    win.show();
    // 转码全靠 ffmpeg，缺了就直接说清楚，别让人以为程序坏了
    if (!hasFfmpeg()) {
      dialog.showMessageBox(win, {
        type: 'warning',
        title: '缺少 ffmpeg',
        message: '没有找到 ffmpeg，转码和文案提取都用不了',
        detail: '安装方式（任选其一）：\n'
          + '  1. 命令行执行：winget install Gyan.FFmpeg\n'
          + '  2. 从 https://www.gyan.dev/ffmpeg/builds/ 下载，把 bin 目录加入 PATH\n\n'
          + '装好后重新打开本程序，标题栏右侧会显示找到的 ffmpeg 路径。',
        buttons: ['知道了'],
        noLink: true,
      }).catch(() => {});
    }
  });
  win.on('closed', () => { win = null; });

  win.webContents.on('did-finish-load', () => {
    const f = fileFromArgv();
    if (f) win.webContents.send('app:open-file', f);

    const tool = toolFromArgv();
    if (tool) win.webContents.send('app:select-tool', tool);

    const pre = process.argv.find((a) => a.startsWith('--url='));
    if (pre) win.webContents.send('app:prefill-url', pre.slice(6));

    const outArg = process.argv.find((a) => a.startsWith('--out='));
    if (outArg) win.webContents.send('app:prefill-out', path.resolve(outArg.slice(6)));

    const autorun = process.argv.includes('--autorun');
    if (autorun) {
      setTimeout(() => {
        if (win && !win.isDestroyed()) win.webContents.send('app:autorun');
      }, 1600);
    }

    // 启动后自动检查一次更新（不阻塞界面；--shot 自检跳过）
    if (!shotPathFromArgv()) {
      setTimeout(() => autoCheckUpdate(), 3000);
    }

    const shot = shotPathFromArgv();
    if (shot) {
      const delayArg = process.argv.find((a) => a.startsWith('--shotdelay='));
      const delay = delayArg ? Number(delayArg.slice(12)) : (autorun ? 7000 : 2600);
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          await fsp.writeFile(shot, img.toPNG());
          console.log('[shot] saved ' + shot);
        } catch (e) {
          console.error('[shot] failed: ' + e.message);
        }
        app.quit();
      }, delay);
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
}

/**
 * 全局拦一下协议。
 *
 * 抖音页面里会调 window.open('bitbrowser://…') 这类私有协议（指纹浏览器），
 * 不拦的话 shell.openExternal 会把它交给系统，Windows 立刻弹
 * 「获取打开此『bitbrowser』链接的应用」——用户点错还会被带去装东西。
 * 只放行 http(s)，其余静默丢弃。
 */
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  contents.on('will-navigate', (e, url) => {
    // 主界面是 SPA，解析窗口只该在 http(s) 里跳；其它协议一律拦掉
    if (!/^(https?|file|about|devtools):/i.test(url)) e.preventDefault();
  });
});

const MEDIA_EXT = new Set(Object.keys(MIME));

function hasFfmpeg() {
  try {
    execFileSync(FFMPEG, ['-version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    return true;
  } catch (_) { return false; }
}

function fileFromArgv() {
  for (const a of process.argv.slice(1)) {
    if (!a || a.startsWith('-')) continue;
    try {
      const p = path.resolve(a);
      if (!fs.statSync(p).isFile()) continue;
      // 只认媒体后缀：启动参数里可能混进脚本或目录
      if (!MEDIA_EXT.has(path.extname(p).toLowerCase())) continue;
      return p;
    } catch (_) { /* 不是有效路径 */ }
  }
  return null;
}

function shotPathFromArgv() {
  const hit = process.argv.find((a) => a.startsWith('--shot='));
  return hit ? path.resolve(hit.slice(7)) : null;
}

function toolFromArgv() {
  const hit = process.argv.find((a) => a.startsWith('--tool='));
  return hit ? hit.slice(7) : null;
}

app.whenReady().then(() => {
  // 原生控件（select 下拉列表、右键菜单、滚动条）跟系统走，
  // 系统是浅色时会在深色界面里弹出一块白，必须显式压成 dark。
  nativeTheme.themeSource = 'dark';

  if (process.platform === 'win32') app.setAppUserModelId('com.luofu125.frameglean');
  FFMPEG = resolveBin('ffmpeg');
  FFPROBE = resolveBin('ffprobe');

  // v2.2.0 改名：旧数据目录（视频提取 Studio）→ FrameGlean，首次启动迁移 config.json
  try {
    const newDir = app.getPath('userData');
    const oldDir = path.join(app.getPath('appData'), '视频提取 Studio');
    if (oldDir !== newDir && fs.existsSync(oldDir) && !fs.existsSync(path.join(newDir, 'config.json'))) {
      fs.mkdirSync(newDir, { recursive: true });
      const oldCfg = path.join(oldDir, 'config.json');
      if (fs.existsSync(oldCfg)) fs.copyFileSync(oldCfg, path.join(newDir, 'config.json'));
    }
  } catch (_) { /* 迁移失败不影响启动 */ }
  registerMediaProtocol();
  registerStreamProtocol();

  try {
    const c = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8'));
    if (c.customEndpoint) setCustomEndpoint(c.customEndpoint);
    // 内容工作台默认放在「文档」下，方便直接用 Obsidian / 资源管理器打开
    wb.setRoot(c.workbenchDir || path.join(app.getPath('documents'), '内容工作台'));
  } catch (_) {
    wb.setRoot(path.join(app.getPath('documents'), '内容工作台'));
  }

  updater = new Updater({ userDataDir: app.getPath('userData'), appVersion: app.getVersion() });
  updater.on('state', (s) => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed()) w.webContents.send('updater:state', s);
    }
  });
  updater.settle();

  // 启动清理：24 小时前的临时目录残留 + 预览转封装缓存封顶（2GB LRU）
  cleanupTempDirs(24 * 3600 * 1000).catch(() => {});
  prunePreviewCache().catch(() => {});

  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  for (const p of tasks.values()) { try { p.kill(); } catch (_) {} }
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  for (const s of asrSessions.values()) {
    if (s && s.tmpDir) { try { fs.rmSync(s.tmpDir, { recursive: true, force: true }); } catch (_) {} }
  }
  cleanupTempDirsSync();
});

/* ------------------------------------------------------------------ *
 * IPC
 * ------------------------------------------------------------------ */
let ffmpegVersionPromise = null;
function ffmpegVersion() {
  if (ffmpegVersionPromise) return ffmpegVersionPromise;
  ffmpegVersionPromise = new Promise((resolve) => {
    execFile(FFMPEG, ['-version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 }, (err, stdout) => {
      resolve(err ? '未检测到 ffmpeg' : String(stdout || '').split('\n')[0].trim());
    });
  });
  return ffmpegVersionPromise;
}

ipcMain.handle('app:info', async () => {
  const version = await ffmpegVersion();

  // 这里只做一次 existsSync，不跑子进程。
  // 版本号和站点数要起 yt-dlp（--list-extractors 约 3 秒），
  // 塞在这里会把整个界面初始化拖慢，改成前端按需再问。
  return {
    ffmpeg: FFMPEG,
    ffprobe: FFPROBE,
    version,
    ytdlp: !!ytdlp.findYtdlp(),
    platform: process.platform,
    appVersion: app.getVersion(),
  };
});

/** 慢查询单独开一条通道，前端渲染完再去问 */
ipcMain.handle('ytdlp:sites', async () => {
  if (!ytdlp.findYtdlp()) return { version: '', sites: 0 };
  const [version, sites] = await Promise.all([ytdlp.version(), ytdlp.siteCount()]);
  return { version, sites };
});

const MEDIA_FILTERS = [
  { name: '媒体文件', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'flv', 'wmv', 'm4v', 'ts', 'mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg'] },
  { name: '视频', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'flv', 'wmv', 'm4v', 'ts'] },
  { name: '音频', extensions: ['mp3', 'm4a', 'aac', 'wav', 'flac', 'ogg'] },
  { name: '全部文件', extensions: ['*'] },
];

ipcMain.handle('dialog:openMedia', async (_e, multi = false) => {
  const r = await dialog.showOpenDialog(win, {
    title: multi ? '选择媒体文件（可多选）' : '选择媒体文件',
    properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: MEDIA_FILTERS,
  });
  return r.canceled ? [] : r.filePaths;
});

ipcMain.handle('dialog:openDir', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '选择输出目录',
    properties: ['openDirectory', 'createDirectory'],
  });
  return r.canceled ? null : r.filePaths[0];
});

ipcMain.handle('dialog:saveFile', async (_e, defaultName) => {
  const name = defaultName || 'output.mp4';
  const base = path.isAbsolute(name) ? name : path.join(app.getPath('videos'), name);
  const r = await dialog.showSaveDialog(win, {
    title: '保存到',
    defaultPath: base,
  });
  return r.canceled ? null : r.filePath;
});

function probeFile(file) {
  return new Promise((resolve) => {
    const p = spawn(FFPROBE, [
      '-v', 'error',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      file,
    ], { windowsHide: true });

    let out = '';
    let err = '';
    p.stdout.on('data', (d) => { out += d.toString('utf8'); });
    p.stderr.on('data', (d) => { err += d.toString('utf8'); });
    p.on('close', (code) => {
      if (code !== 0) return resolve({ ok: false, error: err.trim() || 'ffprobe 解析失败' });
      try {
        const json = JSON.parse(out);
        resolve({ ok: true, data: normalizeProbe(json, file) });
      } catch (e) {
        resolve({ ok: false, error: '解析 JSON 失败: ' + e.message });
      }
    });
  });
}

/* 探测缓存：同一个文件（path+size+mtime 不变）只跑一次 ffprobe */
const probeCache = new Map();
const PROBE_CACHE_MAX = 100;
ipcMain.handle('probe:file', async (_e, file) => {
  try {
    const st = await fsp.stat(file);
    const key = `${file}|${st.size}|${st.mtimeMs}`;
    const hit = probeCache.get(key);
    if (hit) return hit;
    const r = await probeFile(file);
    probeCache.set(key, r);
    while (probeCache.size > PROBE_CACHE_MAX) probeCache.delete(probeCache.keys().next().value);
    return r;
  } catch (_) {
    return probeFile(file);
  }
});

function normalizeProbe(json, file) {
  const streams = json.streams || [];
  const fmt = json.format || {};
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');

  const num = (x) => (x === undefined || x === null ? 0 : Number(x));

  let fps = 0;
  if (v && v.avg_frame_rate && v.avg_frame_rate !== '0/0') {
    const [n, d] = v.avg_frame_rate.split('/').map(Number);
    if (d) fps = n / d;
  }

  return {
    path: file,
    name: path.basename(file),
    size: num(fmt.size),
    duration: num(fmt.duration),
    bitrate: num(fmt.bit_rate),
    formatName: fmt.format_long_name || fmt.format_name || '',
    video: v ? {
      codec: v.codec_name,
      profile: v.profile || '',
      width: num(v.width),
      height: num(v.height),
      fps,
      bitrate: num(v.bit_rate),
      pixFmt: v.pix_fmt || '',
      frames: num(v.nb_frames),
    } : null,
    audio: a ? {
      codec: a.codec_name,
      channels: num(a.channels),
      sampleRate: num(a.sample_rate),
      bitrate: num(a.bit_rate),
      channelLayout: a.channel_layout || '',
    } : null,
  };
}

ipcMain.handle('fs:md5', async (_e, file) => {
  return new Promise((resolve) => {
    const h = crypto.createHash('md5');
    const s = fs.createReadStream(file);
    s.on('data', (d) => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', (e) => resolve('ERR: ' + e.message));
  });
});

ipcMain.handle('fs:stat', async (_e, file) => {
  try {
    const st = await fsp.stat(file);
    return { ok: true, size: st.size, mtime: st.mtimeMs };
  } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('shell:reveal', async (_e, file) => {
  try { shell.showItemInFolder(file); return true; } catch (_) { return false; }
});

ipcMain.handle('shell:open', async (_e, file) => {
  try {
    // 传进来的可能是网址，也可能真是本地文件。openPath 只认文件，
    // 网址要走 openExternal，而且只放行 http(s)。
    if (/^https?:\/\//i.test(file)) { await shell.openExternal(file); return true; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(file) && !/^file:/i.test(file)) return false;  // 其它协议一律不碰
    await shell.openPath(file);
    return true;
  } catch (_) { return false; }
});

/* ---------------- 任务执行 ---------------- */
ipcMain.handle('task:run', async (event, payload) => {
  const { id, args, duration } = payload;

  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(FFMPEG, args, { windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, code: -1, error: '启动 ffmpeg 失败: ' + e.message });
    }
    tasks.set(id, proc);

    let stderrBuf = '';
    let outBuf = '';

    const send = (ch, data) => {
      if (!event.sender.isDestroyed()) event.sender.send(ch, { id, ...data });
    };

    proc.stdout.on('data', (d) => {
      outBuf += d.toString('utf8');
      const lines = outBuf.split('\n');
      outBuf = lines.pop() || '';
      for (const line of lines) {
        const [k, val] = line.split('=');
        if (k === 'out_time_us' || k === 'out_time_ms') {
          const us = Number(val);
          if (duration > 0 && isFinite(us)) {
            send('task:progress', { percent: Math.max(0, Math.min(100, (us / 1e6) / duration * 100)) });
          }
        } else if (k === 'speed') {
          send('task:progress', { speed: val });
        } else if (k === 'frame') {
          send('task:progress', { frame: Number(val) });
        } else if (k === 'progress' && val.trim() === 'end') {
          send('task:progress', { percent: 100 });
        }
      }
    });

    proc.stderr.on('data', (d) => {
      const s = d.toString('utf8');
      stderrBuf += s;
      if (stderrBuf.length > 20000) stderrBuf = stderrBuf.slice(-16000);
      const tail = s.split('\n').filter(Boolean).slice(-1)[0];
      if (tail) send('task:log', { line: tail });
    });

    proc.on('error', (e) => {
      tasks.delete(id);
      resolve({ ok: false, code: -1, error: e.message });
    });

    proc.on('close', (code) => {
      tasks.delete(id);
      resolve({
        ok: code === 0,
        code,
        error: code === 0 ? '' : stderrBuf.trim().split('\n').slice(-25).join('\n'),
      });
    });
  });
});

ipcMain.handle('task:cancel', async (_e, id) => {
  const p = tasks.get(id);
  if (p) {
    try { p.kill(); } catch (_) { return false; }
    return true;
  }
  const ac = downloads.get(id);
  if (ac) {
    try { ac.abort(); } catch (_) { return false; }
    return true;
  }
  return false;
});

/* ------------------------------------------------------------------ *
 * 链接解析与下载
 * 四级链路（按站点性质换顺序，不是固定一条）：
 *   直链        → 内置（立刻识别，不走网络）
 *   抖音        → 页面截流 → yt-dlp → 自定义
 *   其他站点    → yt-dlp（1750+ 站点）→ 内置通用 → 页面截流 → 自定义
 * ------------------------------------------------------------------ */
const MEDIA_URL_RE = /\.(mp4|m4v|mov|webm|mkv|flv|ts|m3u8|mp3|m4a|aac|wav|flac|ogg)(\?|#|$)/i;

/* 解析结果缓存：同一链接短时间内再次解析直接命中
 * 直链 / 抖音 / 页面截流 / B 站的地址带签名时效 → 5 分钟；yt-dlp / 通用 / 自定义 → 6 小时 */
const resolveCache = new Map();
const RESOLVE_CACHE_MAX = 200;
const RESOLVE_TTL_SIGNED = 5 * 60 * 1000;
const RESOLVE_TTL_STABLE = 6 * 3600 * 1000;
const RESOLVE_SIGNED_KINDS = new Set(['direct', 'douyin', 'browser', 'bilibili']);
function cacheResolve(key, data) {
  if (!key || !data) return;
  const ttl = RESOLVE_SIGNED_KINDS.has(data.kind) ? RESOLVE_TTL_SIGNED : RESOLVE_TTL_STABLE;
  resolveCache.set(key, { data, expires: Date.now() + ttl });
  while (resolveCache.size > RESOLVE_CACHE_MAX) resolveCache.delete(resolveCache.keys().next().value);
}

ipcMain.handle('url:resolve', async (_e, text) => {
  const link = pickUrl(text) || String(text || '');

  // 同一链接（整段分享文案也归一成同一个链接）重复解析 / 预览 / 下载，直接返回上次结果
  const cacheKey = link.trim();
  if (cacheKey) {
    const c = resolveCache.get(cacheKey);
    if (c && c.expires > Date.now()) return { ok: true, data: c.data };
    if (c) resolveCache.delete(cacheKey);
  }
  const ok = (data) => { cacheResolve(cacheKey, data); return { ok: true, data }; };

  const host = (() => { try { return new URL(link).hostname; } catch (_) { return ''; } })();

  // 抖音的分享页已经彻底不给数据了，内置 HTTP 这条路只会白等 15 秒超时，
  // 直接跳到页面截流。
  const isDouyin = /douyin|iesdouyin/i.test(host);
  // 媒体直链：内置解析秒回，没必要让 yt-dlp 再跑一趟
  const isDirect = MEDIA_URL_RE.test(link);

  let ytdlpTried = false;
  let ytdlpError = '';
  const tryYtdlp = async () => {
    if (ytdlpTried) return null;
    ytdlpTried = true;
    try {
      const r = await ytdlp.resolve(link);
      if (r.ok) return r.data;
      ytdlpError = r.error;
    } catch (e) {
      ytdlpError = e.message || String(e);
    }
    return null;
  };

  let builtinError = '';
  const tryBuiltin = async () => {
    if (isDouyin) { builtinError = '抖音链接直接走页面截流'; return null; }
    try {
      return await resolveUrl(text);
    } catch (e) {
      builtinError = e.message || String(e);
      return null;
    }
  };

  // 直链 / 抖音之外：先让 yt-dlp 试，它给的标题、清晰度、Referer 都比通用抓取准
  if (!isDouyin && !isDirect) {
    const hit = await tryYtdlp();
    if (hit) return ok(hit);
  }

  const builtin = await tryBuiltin();
  if (builtin) return ok(builtin);

  // 页面内实时截流：让页面自己算签名，我们只负责在网络层截地址。
  // 抖音走这条路最先（yt-dlp 要 cookie，放后面兜底）；直链不加载页面。
  let pageError = '';
  if (!isDirect) {
    try {
      // 注意：这里必须先抠出链接。用户粘的是整段分享文案（带中文、emoji、时间戳），
      // 直接拼成 URL 会变成非法地址，页面加载失败。
      const page = await canonicalPage(link, expandUrl);
      if (!/^https?:\/\//i.test(page)) throw new Error('不是可加载的网页地址');
      const data = await resolveWithBrowser(page, {
        timeout: 45000,
        onLog: (m) => console.log('[page] ' + m),
      });
      return ok(data);
    } catch (e) {
      pageError = e.message || String(e);
    }
  }

  // yt-dlp 还没试过的情形（直链或抖音）补一次；抖音这时才轮到它
  if (!ytdlpTried) {
    const hit = await tryYtdlp();
    if (hit) return ok(hit);
  }

  const trail = [
    builtinError && `内置解析：${builtinError}`,
    ytdlpError && `yt-dlp：${ytdlpError}`,
    pageError && `页面内解析：${pageError}`,
  ].filter(Boolean).join('\n\n');

  if (getCustomEndpoint()) {
    try {
      const data = await resolveViaCustom(text);
      return ok(data);
    } catch (e2) {
      return { ok: false, error: `${trail}\n\n解析服务：${e2.message}` };
    }
  }

  return { ok: false, error: trail };
});

/* ------------------------------------------------------------------ *
 * 内容工作台
 * 数据落在「文档\内容工作台\」，state.json 是唯一数据源，
 * 其余是给人看的 Markdown 镜像（可直接用 Obsidian 打开）。
 * ------------------------------------------------------------------ */
ipcMain.handle('wb:state', async () => ({
  root: wb.getRoot(),
  state: wb.load(),
  platforms: wb.PLATFORMS,
  stages: wb.STAGES,
}));

/* 内容工作台的写入串行队列：load→改→save 必须排队，避免并发/长任务把旧快照整份写回 */
let wbQueue = Promise.resolve();
function wbSerialize(fn) {
  const run = wbQueue.then(fn, fn);
  wbQueue = run.then(() => {}, () => {});
  return run;
}

/** 所有写操作集中在这里，保证 id 分配和落盘只有一处 */
ipcMain.handle('wb:mutate', async (_e, { action, payload } = {}) => wbSerialize(async () => {
  const s = wb.load();
  const p = payload || {};
  const now = new Date().toISOString();

  switch (action) {
    case 'account.add': {
      const a = {
        id: wb.nextId(s, 'bm'),
        name: p.name || '未命名账号',
        platform: p.platform || s.settings.platform || 'douyin',
        home: p.home || '',
        fans: p.fans || '',
        why: p.why || '',
        status: p.status || 'monitoring',
        note: p.note || '',
        samples: [],
        createdAt: now,
      };
      s.accounts.push(a);
      break;
    }
    case 'account.update': {
      const a = s.accounts.find((x) => x.id === p.id);
      if (a) Object.assign(a, p.patch || {});
      break;
    }
    case 'account.remove':
      s.accounts = s.accounts.filter((x) => x.id !== p.id);
      break;

    case 'sample.add': {
      const a = s.accounts.find((x) => x.id === p.accountId);
      if (a) {
        a.samples = a.samples || [];
        a.samples.push({
          id: wb.nextId(s, 'sm'),
          title: p.title || '未命名',
          url: p.url || '',
          like: Number(p.like) || 0,
          comment: Number(p.comment) || 0,
          collect: Number(p.collect) || 0,
          share: Number(p.share) || 0,
          at: p.at || now.slice(0, 10),
        });
      }
      break;
    }
    case 'sample.remove': {
      const a = s.accounts.find((x) => x.id === p.accountId);
      if (a) a.samples = (a.samples || []).filter((x) => x.id !== p.sampleId);
      break;
    }

    case 'viral.add': {
      const v = {
        id: wb.nextId(s, 'vt'),
        title: p.title || '未命名',
        author: p.author || '',
        platform: p.platform || s.settings.platform || 'douyin',
        url: p.url || '',
        like: Number(p.like) || 0,
        comment: Number(p.comment) || 0,
        collect: Number(p.collect) || 0,
        share: Number(p.share) || 0,
        copyText: p.copyText || '',
        source: p.source || '',
        status: '待拆解',
        decompose: {},
        createdAt: now,
      };
      s.virals.unshift(v);
      break;
    }
    case 'viral.update': {
      const v = s.virals.find((x) => x.id === p.id);
      if (v) Object.assign(v, p.patch || {});
      break;
    }
    case 'viral.decompose': {
      const v = s.virals.find((x) => x.id === p.id);
      if (v) {
        v.decompose = { ...(v.decompose || {}), ...(p.decompose || {}) };
        v.status = '已拆解';
        v.decomposedAt = now;
      }
      break;
    }
    case 'viral.remove':
      s.virals = s.virals.filter((x) => x.id !== p.id);
      break;

    case 'draft.add': {
      const src = s.virals.find((x) => x.id === p.viralId);
      const text = p.text || '';
      const d = {
        id: wb.nextId(s, 'dr'),
        viralId: p.viralId || '',
        title: p.title || (src ? `${src.title} · 复刻` : '复刻稿'),
        angle: p.angle || '',
        text,
        chars: text.replace(/\s/g, '').length,
        srcChars: src ? String(src.copyText || '').replace(/\s/g, '').length : 0,
        ratio: src ? wb.similarity(text, src.copyText) : 0,
        model: p.model || '手工',
        createdAt: now,
      };
      s.drafts.unshift(d);
      break;
    }
    case 'draft.update': {
      const d = s.drafts.find((x) => x.id === p.id);
      if (d) {
        Object.assign(d, p.patch || {});
        if (typeof (p.patch || {}).text === 'string') {
          d.chars = d.text.replace(/\s/g, '').length;
          const src = s.virals.find((x) => x.id === d.viralId);
          if (src) d.ratio = wb.similarity(d.text, src.copyText);
        }
      }
      break;
    }
    case 'draft.remove':
      s.drafts = s.drafts.filter((x) => x.id !== p.id);
      break;

    case 'material.add': {
      const m = {
        id: wb.nextId(s, 'mt'),
        code: p.code || wb.nextMaterialCode(s),
        title: p.title || '未命名',
        text: p.text || '',
        stage: wb.STAGES.includes(p.stage) ? p.stage : '待拍摄',
        shotDate: p.shotDate || now.slice(0, 10),
        source: p.source || '',
        note: p.note || '',
        createdAt: now,
      };
      s.materials.unshift(m);
      break;
    }
    case 'material.update': {
      const m = s.materials.find((x) => x.id === p.id);
      if (m) Object.assign(m, p.patch || {});
      break;
    }
    case 'material.stage': {
      const m = s.materials.find((x) => x.id === p.id);
      if (m && wb.STAGES.includes(p.stage)) {
        m.stage = p.stage;
        if (p.stage === '已发布' && !m.publishedAt) m.publishedAt = now;
      }
      break;
    }
    case 'material.remove':
      s.materials = s.materials.filter((x) => x.id !== p.id);
      break;

    case 'settings.set':
      s.settings = { ...s.settings, ...(p.patch || {}) };
      break;

    default:
      return { ok: false, error: '未知操作：' + action };
  }

  await wb.save(s);
  return { ok: true, state: s };
}));

/** 提示词原文照抄，只替换占位符 */
ipcMain.handle('wb:prompt', async (_e, { kind, viralId, angle, identity } = {}) => {
  const s = wb.load();
  const v = s.virals.find((x) => x.id === viralId);
  if (!v) return { ok: false, error: '找不到这条爆款' };
  if (kind === 'decompose') return { ok: true, text: wb.promptDecompose(v) };
  if (kind === 'replicate') {
    return { ok: true, text: wb.promptReplicate(v, { angle, identity: identity || s.settings.author }) };
  }
  return { ok: false, error: '未知提示词类型' };
});

ipcMain.handle('wb:stats', async () => wb.stats(wb.load()));

ipcMain.handle('wb:open', async () => {
  const r = wb.getRoot();
  try { await fsp.mkdir(r, { recursive: true }); } catch (_) { /* 已有 */ }
  shell.openPath(r);
  return { ok: true, root: r };
});

ipcMain.handle('wb:pick', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '选择内容工作台文件夹',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  wb.setRoot(r.filePaths[0]);
  const c = readConfig();
  c.workbenchDir = r.filePaths[0];
  writeConfig(c);
  return { ok: true, root: r.filePaths[0], state: wb.load() };
});

/* ------------------------------------------------------------------ *
 * 在线能力：刷新爆款数据 / 升级 yt-dlp / 下载语音模型
 * ------------------------------------------------------------------ */

/**
 * 批量刷新爆款库的互动数据。
 *
 * 速度上的两个决定：
 * 1. 抖音直接跳过。互动数是登录态数据，拿不到；为了刷个标题要开一次隐藏窗口
 *    等 5 秒，而页面截流在同一个 session 上只能串行，8 条抖音就是 40 秒白等。
 * 2. 其余站点并发 4 路。yt-dlp 单条 5~25 秒，串行 8 条要两三分钟，并发后二十秒内完。
 */
ipcMain.handle('wb:refresh', async (event, { ids, auto, staleHours } = {}) => {
  const s = wb.load();
  const all = Array.isArray(ids) && ids.length;
  const targets = s.virals.filter((v) => v.url && (!all || ids.includes(v.id)));

  if (!targets.length) return { ok: false, error: '这些条目都没有填原文链接' };

  const send = (d) => { if (!event.sender.isDestroyed()) event.sender.send('wb:refresh', d); };

  // auto 模式只刷「过期」的，避免每次进页面都全量重跑
  const STALE = (Number(staleHours) || 6) * 3600 * 1000;
  const stale = (v) => !v.refreshedAt || (Date.now() - Date.parse(v.refreshedAt)) > STALE;
  const list = auto ? targets.filter(stale) : targets;

  if (!list.length) {
    return { ok: true, state: s, refreshed: 0, stats: 0, skipped: 0, failed: 0, nothing: true };
  }

  const urlOf = (v) => pickUrl(v.url) || v.url;
  const isDy = (u) => /douyin|iesdouyin/i.test(u);

  const dyItems = list.filter((v) => isDy(urlOf(v)));
  const rest = list.filter((v) => !isDy(urlOf(v)));

  let okCount = 0;
  let failCount = 0;
  let statCount = 0;
  let doneCount = 0;
  const errors = [];
  // 本次刷新实际改动的字段（结束时按 id 合并进最新 state，不整份覆盖）
  const patches = new Map();

  // 抖音：不请求，只标记一下，免得下次又白跑
  for (const v of dyItems) {
    v.refreshedAt = new Date().toISOString();
    v.refreshError = '抖音的点赞/收藏/转发是登录态数据，客户端读不到。互动数建议手动填一次；填过就不会被覆盖。';
    patches.set(v.id, { refreshedAt: v.refreshedAt, refreshError: v.refreshError });
    doneCount++;
    send({ index: doneCount, total: list.length, title: v.title, phase: 'skip' });
  }

  const CONC = 4;
  let cursor = 0;

  const worker = async () => {
    while (cursor < rest.length) {
      const v = rest[cursor++];
      const target = urlOf(v);
      send({ index: doneCount + 1, total: list.length, title: v.title, phase: 'start' });

      const r = await ytdlp.stats(target);
      doneCount++;

      if (r.ok) {
        const p = r.patch || {};
        const hasStat = ['like', 'comment', 'collect', 'share'].some((k) => typeof p[k] === 'number');
        Object.assign(v, p);
        // 顺手把「原文链接」洗成干净 URL，下次刷新就不用再抠一遍
        const urlChanged = target !== v.url;
        if (urlChanged) v.url = target;
        v.refreshedAt = new Date().toISOString();
        if (r.meta && r.meta.view) v.views = r.meta.view;
        v.refreshError = hasStat ? '' : '这个站点只给了标题/作者，没有互动数（不是所有平台都公开这些数据）';
        patches.set(v.id, {
          ...p,
          ...(urlChanged ? { url: target } : {}),
          ...(r.meta && r.meta.view ? { views: r.meta.view } : {}),
          refreshedAt: v.refreshedAt,
          refreshError: v.refreshError,
        });
        okCount++;
        if (hasStat) statCount++;
        send({ index: doneCount, total: list.length, title: v.title, phase: 'ok', stats: hasStat });
      } else {
        v.refreshError = r.error;
        patches.set(v.id, { refreshError: r.error });
        failCount++;
        errors.push(`${v.title}：${r.error}`);
        send({ index: doneCount, total: list.length, title: v.title, phase: 'fail', error: r.error });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONC, rest.length) }, worker));

  // 长任务（最多几十秒）期间用户可能改过别的条目：重新 load 最新 state，只按 id 合并本次刷新的字段
  const merged = await wbSerialize(async () => {
    const fresh = wb.load();
    const byId = new Map(fresh.virals.map((x) => [x.id, x]));
    for (const [id, patch] of patches) {
      const t = byId.get(id);
      if (t) Object.assign(t, patch);
    }
    await wb.save(fresh);
    return fresh;
  });

  return {
    ok: true,
    state: merged,
    refreshed: okCount,
    stats: statCount,
    skipped: dyItems.length,
    failed: failCount,
    errors,
  };
});

/** yt-dlp 自更新：官方 -U 会自己下载并替换，并校验完整性 */
ipcMain.handle('app:updateYtdlp', async () => {
  const exe = ytdlp.findYtdlp();
  if (!exe) return { ok: false, error: '未内置 yt-dlp' };

  const r = await new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(exe, ['-U'], { windowsHide: true });
    } catch (e) {
      return resolve({ code: -1, out: e.message });
    }
    let out = '';
    proc.stdout.on('data', (d) => { out += d.toString('utf8'); });
    proc.stderr.on('data', (d) => { out += d.toString('utf8'); });
    proc.on('error', (e) => resolve({ code: -1, out: e.message }));
    proc.on('close', (code) => resolve({ code, out }));
  });

  // 换过 exe 之后版本缓存要作废
  const ver = await ytdlp.version(true);
  return {
    ok: r.code === 0,
    code: r.code,
    log: r.out.trim(),
    version: ver,
    error: r.code === 0 ? '' : (r.out.trim().split('\n').pop() || `退出码 ${r.code}`),
  };
});

ipcMain.handle('asr:models', async () => ({
  ok: true,
  modelDir: asr.MODEL_DIR,
  models: asr.modelStatus(),
}));

ipcMain.handle('asr:downloadModel', async (event, { name } = {}) => {
  const send = (d) => { if (!event.sender.isDestroyed()) event.sender.send('asr:model-progress', d); };

  // 速度用最近 5 秒的滑动窗口算。
  // 用「累计字节 / 累计耗时」会在开头几秒严重低估（多线程刚建立连接），
  // 界面上就会显示「剩 48 分」，实际 20 秒就下完了。
  const WINDOW = 5000;
  const samples = [];

  const r = await asr.downloadModel(name, (pct, recv, total) => {
    const now = Date.now();
    samples.push({ t: now, b: recv });
    while (samples.length > 2 && now - samples[0].t > WINDOW) samples.shift();

    let bps = 0;
    const span = (now - samples[0].t) / 1000;
    if (samples.length >= 2 && span >= 1.5) {
      bps = (recv - samples[0].b) / span;
    }

    send({
      name,
      percent: pct,
      bytes: recv,
      total,
      speed: bps,
      // 样本不足 2.5 秒就别给 ETA，免得报个离谱数字吓人
      eta: bps > 0 && total && span >= 2.5 ? (total - recv) / bps : 0,
    });
  });

  if (r.ok) send({ name, percent: 100, done: true });
  return r;
});

/* ------------------------------------------------------------------ *
 * AI（OpenAI 兼容接口）
 * 只要求 /chat/completions，所以智谱、DeepSeek、硅基流动、Ollama 都能接。
 * Key 只存在主进程的 config.json 里，不往渲染层回传。
 * ------------------------------------------------------------------ */
function aiConf() {
  const c = readConfig();
  return c.ai || {};
}

ipcMain.handle('ai:config', async (_e, patch) => {
  if (patch) {
    const c = readConfig();
    c.ai = { ...(c.ai || {}), ...patch };
    writeConfig(c);
  }
  const ai = aiConf();
  return {
    baseUrl: ai.baseUrl || '',
    model: ai.model || '',
    preset: ai.preset || '',
    hasKey: !!ai.apiKey,
    // 回传打码后的 Key，让用户知道自己填过
    keyHint: ai.apiKey ? ai.apiKey.slice(0, 4) + '••••' + ai.apiKey.slice(-4) : '',
  };
});

async function aiChat({ system, user, temperature, maxTokens, timeoutMs, override }) {
  // override 给「测试连通」用：拿表单里当前填的值去测，
  // 而不是拿已保存的配置——否则切了模型没保存，测试结果对不上界面。
  const ai = { ...aiConf(), ...(override || {}) };

  if (!ai.baseUrl || !ai.model) {
    return { ok: false, error: '还没配置 AI 接口，去「在线更新 → AI 拆解」填一下' };
  }

  const endpoint = ai.baseUrl.replace(/\/+$/, '') + '/chat/completions';

  // Key 常见脏东西：复制带进来的空格、换行、零宽字符、引号。
  // 智谱的 Key 是「id.secret」，少一个点就必然 401，所以先洗干净再发。
  const apiKey = String(ai.apiKey || '').replace(/[\s\u200b-\u200d\ufeff"'`]/g, '');

  const body = {
    model: ai.model,
    messages: [
      ...(system ? [{ role: 'system', content: system }] : []),
      { role: 'user', content: user },
    ],
    temperature: typeof temperature === 'number' ? temperature : 0.6,
    max_tokens: maxTokens || 3000,
    stream: false,
  };

  // 智谱的 Flash 系列默认带深度思考，思考内容进 reasoning_content、
  // 正文进 content，还多烧一倍 token。拆解这种任务不需要，直接关掉。
  // 其它家不认这个字段，所以只在 bigmodel 域名下加。
  if (/bigmodel\.cn/i.test(ai.baseUrl)) {
    body.thinking = { type: 'disabled' };
  }

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs || 180000),
    });
  } catch (e) {
    const timedOut = e.name === 'TimeoutError' || /abort/i.test(e.message || '');
    return { ok: false, error: timedOut ? '请求超时（3 分钟）' : ('连接失败：' + e.message) };
  }

  const raw = await res.text();
  if (!res.ok) {
    let msg = raw.slice(0, 300);
    try {
      const j = JSON.parse(raw);
      msg = (j.error && (j.error.message || j.error.code)) || j.message || msg;
    } catch (_) { /* 不是 JSON */ }

    // 401/403 基本只有三种原因，直接把排查方向写出来，别让用户猜
    let hint = '';
    if (res.status === 401 || res.status === 403) {
      const looksHalf = /bigmodel\.cn/i.test(ai.baseUrl) && apiKey && !apiKey.includes('.');
      hint = looksHalf
        ? '智谱的 Key 中间必须有一个英文句点（形如 xxxxxxxx.yyyyyyyy），你现在填的没有句点，大概率只复制了一半。'
        : '控制台里的 Key 是打码显示的，完整值只在创建时出现一次。看不到就重新建一个，创建后立刻复制。';
      hint += ' 另外确认复制时没带空格/换行。';
    } else if (res.status === 404 || /model.*(not|不存在|invalid)/i.test(msg)) {
      hint = /deepseek/i.test(ai.baseUrl)
        ? '模型名可能不对。DeepSeek 现在用 deepseek-flash（1M 上下文），要更强用 deepseek-v4-pro；deepseek-chat 是旧别名。'
        : '模型名可能不对。智谱现在可用的免费模型：glm-4.7-flash / glm-4.5-flash / glm-4-flash-250414。';
    }

    return { ok: false, error: `HTTP ${res.status}：${msg}`, hint };
  }

  let j;
  try { j = JSON.parse(raw); } catch (_) { return { ok: false, error: '返回不是 JSON' }; }

  const choice = (j.choices && j.choices[0]) || {};
  const msg = choice.message || {};
  // 有些推理模型把正文放 content、思考放 reasoning_content；万一 content 空，
  // 至少把 thinking 关掉后还能从 reasoning 里兜回来，别直接判失败。
  const text = (msg.content || choice.text || msg.reasoning_content || '').trim();
  if (!text) return { ok: false, error: '模型没有返回内容（可能是 max_tokens 太小，或该模型不支持对话接口）' };

  return {
    ok: true,
    text,
    usage: j.usage || null,
    model: j.model || ai.model,
    // length 表示被 max_tokens 截断，这时候五段通常只出来前两三段
    finish: choice.finish_reason || '',
  };
}

ipcMain.handle('ai:chat', async (_e, payload) => aiChat(payload || {}));

/** 把模型输出的 ①~⑤ 拆成五段 */
function parseFive(text) {
  const src = String(text || '');
  const marks = ['①', '②', '③', '④', '⑤'];
  const keys = ['conclusion', 'audience', 'scene', 'framework', 'style'];

  // markPos 用来切段边界，startPos 是正文起点（圆圈数字要 +1，编号列表要跳整段）
  const split = (markPos, startPos) => {
    const out = {};
    for (let i = 0; i < 5; i++) {
      if (markPos[i] < 0) continue;
      const from = startPos[i];
      const to = i < 4 && markPos[i + 1] > markPos[i] ? markPos[i + 1] : src.length;
      let seg = src.slice(from, to).trim();
      // 去掉「一句话结论：」这类小标题，只留正文
      seg = seg.replace(/^[\s*_]*[^\n：:]{1,14}[：:]\s*/, '');
      seg = seg.replace(/\*\*/g, '').trim();
      if (seg) out[keys[i]] = seg;
    }
    return out;
  };

  const mark1 = marks.map((m) => src.indexOf(m));
  const primary = split(mark1, mark1.map((p) => (p < 0 ? -1 : p + 1)));
  if (Object.keys(primary).length >= 3) return primary;

  // 模型没用圆圈数字时，退化成「1. 2. 3.」这种编号段落
  const mark2 = [];
  const start2 = [];
  for (let i = 1; i <= 5; i++) {
    const m = new RegExp(`(?:^|\\n)\\s*${i}\\s*[.、)）]\\s*`).exec(src);
    mark2.push(m ? m.index : -1);
    start2.push(m ? m.index + m[0].length : -1);
  }
  const second = split(mark2, start2);
  return Object.keys(primary).length >= Object.keys(second).length ? primary : second;
}

/**
 * 一键拆解：没有文案就先转录，再交给 AI，最后把五段写回条目。
 * 全程在主进程跑，渲染层只看进度事件。
 */
ipcMain.handle('wb:autoDecompose', async (event, { viralId, model, lang } = {}) => {
  const send = (d) => { if (!event.sender.isDestroyed()) event.sender.send('wb:auto', d); };
  const s = wb.load();
  const v = s.virals.find((x) => x.id === viralId);
  if (!v) return { ok: false, error: '找不到这条爆款' };

  let tmpDir = '';
  let transcript = '';
  try {
    // 1) 没有口播原文就自己搞一份
    if (!String(v.copyText || '').trim()) {
      const target = pickUrl(v.url) || v.url;
      if (!target) return { ok: false, error: '这条没有原文链接，无法自动提取文案' };

      send({ stage: 'resolve', label: '解析链接…' });
      let mediaUrl = '';
      let headers = null;

      const isDy = /douyin|iesdouyin/i.test(target);
      let ytErr = '';
      let pageErr = '';

      if (!isDy) {
        // 普通站点先让 yt-dlp 来，元数据最全
        const yt = await ytdlp.resolve(target);
        if (yt.ok) {
          mediaUrl = yt.data.audioUrl || yt.data.videoUrl;
          headers = yt.data.headers || null;
        } else {
          ytErr = yt.error || '';
        }
      }

      // 抖音的 yt-dlp 提取器必须要 cookie，而且拿到了也不一定认，
      // 但页面内实时截流这条路是通的（链接提取里用的就是它），所以直接走这条。
      if (!mediaUrl) {
        try {
          const page = isDy ? await canonicalPage(target, expandUrl) : target;
          const d = isDy
            ? await resolveWithBrowser(page, { timeout: 45000, onLog: (m) => console.log('[page] ' + m) })
            : await resolveUrl(target);
          mediaUrl = d.audioUrl || d.videoUrl;
          headers = d.headers || null;
        } catch (e) {
          pageErr = e.message || String(e);
        }
      }

      if (!mediaUrl) {
        const why = [ytErr && `yt-dlp：${ytErr}`, pageErr && `页面解析：${pageErr}`].filter(Boolean).join('\n');
        return { ok: false, error: '拿不到视频地址\n' + (why || '未知原因') };
      }

      tmpDir = path.join(app.getPath('temp'), 'wb-auto-' + Date.now().toString(36));
      await fsp.mkdir(tmpDir, { recursive: true });
      const wav = path.join(tmpDir, 'audio.wav');

      send({ stage: 'audio', label: '提取音轨…' });
      // ffmpeg 能直接吃远程地址，不必先落盘整段视频
      const ex = await asr.extractAudio(FFMPEG, mediaUrl, wav, headers);
      if (!ex.ok) return { ok: false, error: '提取音轨失败：' + ex.error };

      send({ stage: 'asr', label: '转录中…' });
      const r = await asr.transcribe({
        audio: wav,
        model: model || 'small',
        lang: lang || 'zh',
        task: 'transcribe',
        duration: 0,
        outJson: path.join(tmpDir, 'result.json'),
        onProgress: (p) => send({ stage: 'asr', label: `转录中 ${Math.round(p)}%`, percent: p }),
      });
      if (!r.ok) return { ok: false, error: '转录失败：' + r.error };

      v.copyText = r.segments.map((x) => String(x.text || '').trim()).filter(Boolean).join('\n');
      if (!v.copyText) return { ok: false, error: '转录结果为空，可能这段视频没有人声' };
      transcript = v.copyText;
      send({ stage: 'asr', label: `转录完成 · ${r.segments.length} 段` });
    }

    // 2) 交给 AI 拆
    send({ stage: 'ai', label: 'AI 拆解中…' });
    const prompt = wb.promptDecompose(v);
    const ai = await aiChat({
      system: '你是短视频内容结构分析师，严格按用户要求的格式输出，不要寒暄、不要解释过程。',
      user: prompt,
      temperature: 0.5,
      maxTokens: 6000,
    });
    if (!ai.ok) return { ok: false, error: 'AI 调用失败：' + ai.error };

    // 3) 写回
    const five = parseFive(ai.text);
    const keys = ['conclusion', 'audience', 'scene', 'framework', 'style'];
    const got = Object.values(five).filter(Boolean).length;
    if (!got) return { ok: false, error: 'AI 输出里没找到 ①~⑤', raw: ai.text };

    const missing = keys.filter((k) => !five[k]);
    v.decompose = { ...(v.decompose || {}), ...five };
    v.status = '已拆解';
    v.decomposedAt = new Date().toISOString();
    v.decomposeModel = ai.model || '';

    // 长任务（下载+转录+AI）可能跑几分钟：不整份覆盖，重新 load 后只按 id 合并本次改的字段
    const merged = await wbSerialize(async () => {
      const fresh = wb.load();
      const t = fresh.virals.find((x) => x.id === viralId);
      if (t) {
        // 新转录的原文只在用户没手填的情况下写回（不覆盖此期间的编辑）
        if (transcript && !String(t.copyText || '').trim()) t.copyText = transcript;
        t.decompose = { ...(t.decompose || {}), ...five };
        t.status = '已拆解';
        t.decomposedAt = v.decomposedAt;
        t.decomposeModel = v.decomposeModel;
        await wb.save(fresh);
      }
      return fresh;
    });

    send({ stage: 'done', label: '完成' });
    return {
      ok: true,
      state: merged,
      filled: got,
      missing,
      // 被截断时五段往往只出来前两三段，得让用户知道是「模型说完了」还是「被砍了」
      truncated: ai.finish === 'length',
      usage: ai.usage,
      raw: ai.text,
      model: ai.model,
    };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  } finally {
    if (tmpDir) { try { await fsp.rm(tmpDir, { recursive: true, force: true }); } catch (_) { /* 忽略 */ } }
  }
});

/* 配置读写 */
const configPath = () => path.join(app.getPath('userData'), 'config.json');

function readConfig() {
  try { return JSON.parse(fs.readFileSync(configPath(), 'utf8')); } catch (_) { return {}; }
}

function writeConfig(c) {
  try {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify(c, null, 2), 'utf8');
    return true;
  } catch (_) { return false; }
}

ipcMain.handle('config:get', async () => {
  const c = readConfig();
  return { customEndpoint: c.customEndpoint || '', autoCheckUpdate: c.autoCheckUpdate !== false, language: c.language === 'en' ? 'en' : 'zh' };
});

ipcMain.handle('config:set', async (_e, patch) => {
  const c = { ...readConfig(), ...patch };
  const ok = writeConfig(c);
  setCustomEndpoint(c.customEndpoint || '');
  return { ok, customEndpoint: c.customEndpoint || '' };
});

/* ------------------------------------------------------------------ *
 * 应用更新（仿 FlClash：查 GitHub Releases → semver 比较 → 下载校验 → 静默安装）
 * ------------------------------------------------------------------ */
async function autoCheckUpdate() {
  if (!updater) return;
  try {
    const c = readConfig();
    if (c.autoCheckUpdate === false) return;
    const r = await updater.check();
    if (r.ok && r.release && r.release.newer && win && !win.isDestroyed()) {
      win.webContents.send('updater:found', { release: r.release, auto: true });
    }
  } catch (_) { /* 自动检查失败静默 */ }
}

ipcMain.handle('updater:check', async () => {
  if (!updater) return { ok: false, error: '更新模块未初始化' };
  return updater.check();
});

ipcMain.handle('updater:download', async () => {
  if (!updater) return { ok: false, error: '更新模块未初始化' };
  return updater.download();
});

ipcMain.handle('updater:cancel', async () => {
  if (!updater) return { ok: false };
  return updater.cancel();
});

ipcMain.handle('updater:install', async () => {
  if (!updater) return { ok: false, error: '更新模块未初始化' };
  const r = updater.install();
  if (r.ok) setTimeout(() => app.quit(), 400);
  return r;
});

ipcMain.handle('updater:state', async () => (updater ? updater.state : { status: 'idle' }));

ipcMain.handle('updater:open-release', async () => {
  const url = (updater && updater.release && updater.release.htmlUrl)
    || 'https://github.com/luofu125/frameglean/releases/latest';
  await shell.openExternal(url);
  return true;
});

/* ------------------------------------------------------------------ *
 * 保存位置：记一次当默认，随时可换
 * ------------------------------------------------------------------ */
const dirKey = (kind) => (kind === 'sub' ? 'subDir' : 'videoDir');

ipcMain.handle('path:getDirs', async () => {
  const c = readConfig();
  return {
    videoDir: c.videoDir || '',
    subDir: c.subDir || '',
    defaultVideo: app.getPath('videos'),
    defaultSub: app.getPath('documents'),
  };
});

ipcMain.handle('path:pickDir', async (_e, kind) => {
  const r = await dialog.showOpenDialog(win, {
    title: kind === 'sub' ? '选择字幕保存位置' : '选择视频保存位置',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const d = r.filePaths[0];
  writeConfig({ ...readConfig(), [dirKey(kind)]: d });
  return { ok: true, dir: d };
});

/** 有记住的目录就直接拼路径；没有才弹一次对话框，并把目录记下来 */
ipcMain.handle('path:saveTo', async (_e, { kind, name }) => {
  const c = readConfig();
  const remembered = c[dirKey(kind)] || '';

  if (remembered) {
    try {
      await fsp.mkdir(remembered, { recursive: true });
      return { ok: true, path: path.join(remembered, name), dir: remembered };
    } catch (_) { /* 目录失效，走对话框 */ }
  }

  const r = await dialog.showSaveDialog(win, {
    title: kind === 'sub' ? '保存字幕到' : '保存视频到',
    defaultPath: path.join(kind === 'sub' ? app.getPath('documents') : app.getPath('videos'), name),
  });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };

  const d = path.dirname(r.filePath);
  writeConfig({ ...readConfig(), [dirKey(kind)]: d });
  return { ok: true, path: r.filePath, dir: d };
});

/* ------------------------------------------------------------------ *
 * 转录结果缓存：同一素材第二次「解析文案」= 0 等待
 *   键：本地文件 path+size+mtime；远程下载后按内容 sha1；再拼 model+lang+task
 *   文件：userData/cache/asr/<sha1(key)>.json，总量 ≤ 200 MB（按 mtime 的 LRU）
 * ------------------------------------------------------------------ */
const ASR_CACHE_MAX = 200 * 1024 * 1024;

function asrCacheDir() { return path.join(app.getPath('userData'), 'cache', 'asr'); }
function asrCacheFile(key) {
  return path.join(asrCacheDir(), crypto.createHash('sha1').update(String(key)).digest('hex') + '.json');
}

function readAsrCache(key) {
  if (!key) return null;
  try {
    const f = asrCacheFile(key);
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!j || !Array.isArray(j.segments)) return null;
    try { const now = new Date(); fs.utimesSync(f, now, now); } catch (_) {}
    return j;
  } catch (_) { return null; }
}

function pruneAsrCache() {
  try {
    const dir = asrCacheDir();
    const files = fs.readdirSync(dir).map((n) => {
      const f = path.join(dir, n);
      try { const st = fs.statSync(f); return { f, size: st.size, mtime: st.mtimeMs }; } catch (_) { return null; }
    }).filter(Boolean).sort((a, b) => b.mtime - a.mtime);
    let total = 0;
    for (const x of files) {
      total += x.size;
      if (total > ASR_CACHE_MAX) { try { fs.unlinkSync(x.f); } catch (_) {} }
    }
  } catch (_) { /* 还没有缓存目录 */ }
}

function writeAsrCache(key, val) {
  if (!key) return;
  try {
    fs.mkdirSync(asrCacheDir(), { recursive: true });
    fs.writeFileSync(asrCacheFile(key), JSON.stringify(val), 'utf8');
    pruneAsrCache();
  } catch (_) { /* 缓存写失败不影响主流程 */ }
}

function hashFileSha1(file) {
  return new Promise((resolve) => {
    const h = crypto.createHash('sha1');
    const st = fs.createReadStream(file);
    st.on('data', (d) => h.update(d));
    st.on('end', () => resolve(h.digest('hex')));
    st.on('error', () => resolve(''));
  });
}

/* ------------------------------------------------------------------ *
 * 文案提取（whisper）
 * ------------------------------------------------------------------ */
const asrSessions = new Map();

ipcMain.handle('asr:env', async () => asr.checkEnv());

ipcMain.handle('asr:start', async (event, payload) => {
  const { id, src, remote, headers, model = 'small', lang = 'zh' } = payload;
  const send = (data) => {
    if (!event.sender.isDestroyed()) event.sender.send('asr:progress', { id, ...data });
  };

  // 缓存键：本地文件 = path+size+mtime；远程先用 URL 试一次，下载后再按内容 sha1 查
  const suffix = `|${model}|${lang}|transcribe`;
  let cacheKey = '';
  if (!remote) {
    try { const st = fs.statSync(src); cacheKey = `local:${src}|${st.size}|${st.mtimeMs}${suffix}`; } catch (_) { /* 没有缓存键 */ }
  } else {
    cacheKey = `url:${src}${suffix}`;
  }
  const cached = readAsrCache(cacheKey);
  if (cached) {
    const cSegs = cached.segments || [];
    asrSessions.set(id, { tmpDir: '', wav: '', duration: cached.duration || 0, segments: cSegs, cacheKey });
    send({ phase: 'done', percent: 100, total: cSegs.length, language: cached.language || lang });
    return { ok: true, segments: cSegs, language: cached.language || lang, duration: cached.duration || 0, cached: true };
  }

  const tmpDir = path.join(app.getPath('temp'), 'asr-' + id);
  await fsp.mkdir(tmpDir, { recursive: true }).catch(() => {});

  try {
    // 1) 远程链接先落到本地
    let localFile = src;
    if (remote) {
      send({ phase: 'download', percent: 0, label: '下载视频' });
      localFile = path.join(tmpDir, 'source.bin');
      let lastTick = 0;
      await fetchToFile(src, headers || {}, localFile, null, (rec, tot) => {
        const now = Date.now();
        if (now - lastTick < 220) return;
        lastTick = now;
        send({ phase: 'download', percent: tot ? (rec / tot) * 100 : 0, label: '下载视频' });
      });
      send({ phase: 'download', percent: 100, label: '下载视频' });

      // 下载后按内容 sha1 再查一次：换了一条链接、同一个视频也能命中
      const h = await hashFileSha1(localFile);
      if (h) {
        cacheKey = `sha1:${h}${suffix}`;
        const hit2 = readAsrCache(cacheKey);
        if (hit2) {
          const hSegs = hit2.segments || [];
          asrSessions.set(id, { tmpDir: '', wav: '', duration: hit2.duration || 0, segments: hSegs, cacheKey });
          await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
          send({ phase: 'done', percent: 100, total: hSegs.length, language: hit2.language || lang });
          return { ok: true, segments: hSegs, language: hit2.language || lang, duration: hit2.duration || 0, cached: true };
        }
      }
    }

    // 2) 时长（用来算转录进度）
    const pr = await probeFile(localFile);
    const duration = pr.ok ? (pr.data.duration || 0) : 0;

    // 3) 抽音轨
    send({ phase: 'prepare', percent: 0, label: '提取音轨' });
    const wav = path.join(tmpDir, 'audio.wav');
    const ex = await asr.extractAudio(FFMPEG, localFile, wav);
    if (!ex.ok) throw new Error('提取音轨失败：' + ex.error);
    send({ phase: 'prepare', percent: 100, label: '提取音轨' });

    // 4) 转录（内置 whisper.cpp 优先，没有才退回 Python）
    send({ phase: 'model', percent: 0, label: '加载模型' });

    const outJson = path.join(tmpDir, 'result.json');
    const r = await asr.transcribe({
      audio: wav,
      model,
      lang,
      task: 'transcribe',
      duration,
      outJson,
      onDownload: (pct) => send({ phase: 'download-model', percent: pct, label: '下载模型' }),
      onProgress: (pct) => send({ phase: 'transcribe', percent: pct, label: '转录中' }),
      onSegment: (s) => send({ phase: 'segment', segment: s }),
    });

    if (!r.ok) throw new Error(r.error);

    asrSessions.set(id, { tmpDir, wav, duration, segments: r.segments, cacheKey });
    writeAsrCache(cacheKey, { duration, language: r.language, segments: r.segments });

    send({ phase: 'done', percent: 100, total: r.segments.length, language: r.language });
    return { ok: true, segments: r.segments, language: r.language, duration };
  } catch (e) {
    send({ phase: 'error', error: e.message || String(e) });
    fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    return { ok: false, error: e.message || String(e) };
  }
});

/** 双语：对同一段音轨再跑一次 translate，产出英文 */
ipcMain.handle('asr:translate', async (event, { id, model = 'small' }) => {
  const send = (data) => {
    if (!event.sender.isDestroyed()) event.sender.send('asr:progress', { id, ...data });
  };
  const s = asrSessions.get(id);
  if (!s) return { ok: false, error: '会话已失效，请重新解析' };

  const tKey = s.cacheKey ? `${s.cacheKey}|${model}|translate` : '';
  const tHit = readAsrCache(tKey);
  if (tHit) return { ok: true, segments: tHit.segments || [], cached: true };
  if (!s.wav) return { ok: false, error: '这条字幕来自缓存（未保留音轨），要先重新点「解析文案」才能做双语' };

  try {
    send({ phase: 'translate', percent: 0, label: '翻译中' });
    const outJson = path.join(s.tmpDir, 'translate.json');
    const r = await asr.transcribe({
      audio: s.wav,
      model,
      lang: '',
      task: 'translate',
      duration: s.duration,
      outJson,
      onProgress: (pct) => send({ phase: 'translate', percent: pct, label: '翻译中' }),
    });
    if (!r.ok) throw new Error(r.error);
    writeAsrCache(tKey, { segments: r.segments });
    return { ok: true, segments: r.segments };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});

ipcMain.handle('asr:dispose', async (_e, id) => {
  const s = asrSessions.get(id);
  if (!s) return false;
  asrSessions.delete(id);
  if (s.tmpDir) fsp.rm(s.tmpDir, { recursive: true, force: true }).catch(() => {});
  return true;
});

/** 把字幕写成文件（与 E:\字幕 里的样例同格式） */
ipcMain.handle('asr:save', async (_e, { kind, name, segments, trans }) => {
  const saved = await new Promise((resolve) => {
    // 复用 path:saveTo 的逻辑
    const c = readConfig();
    const remembered = c[dirKey(kind)] || '';
    if (remembered) {
      fsp.mkdir(remembered, { recursive: true })
        .then(() => resolve({ ok: true, path: path.join(remembered, name), dir: remembered }))
        .catch(() => resolve({ ok: false }));
      return;
    }
    resolve({ ok: false });
  });

  let target = saved;
  if (!target.ok) {
    const r = await dialog.showSaveDialog(win, {
      title: kind === 'sub' ? '保存字幕到' : '保存到',
      defaultPath: path.join(kind === 'sub' ? app.getPath('documents') : app.getPath('videos'), name),
    });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    writeConfig({ ...readConfig(), [dirKey(kind)]: path.dirname(r.filePath) });
    target = { ok: true, path: r.filePath, dir: path.dirname(r.filePath) };
  }

  const content = /\.srt$/i.test(target.path)
    ? asr.toSrt(segments)
    : asr.toPlainText(segments, trans);

  await fsp.writeFile(target.path, content, 'utf8');
  return { ok: true, path: target.path, dir: target.dir };
});

/** 用 ffmpeg 把视频流和音频流无损合成 */
/**
 * HLS（m3u8）→ 本地 mp4。
 * m3u8 是播放列表不是文件：Range 下载只能拿到几 KB 的文本，
 * <video> 也不认 HLS，所以必须让 ffmpeg 把分片拉下来重新封装。
 * -c copy 不转码，66 分钟的片子也就几十秒。
 */
function hlsToFile(src, headers, outPath, duration, onProgress, id) {
  return new Promise((resolve) => {
    const h = headers || {};
    const args = ['-hide_banner', '-nostats', '-y', '-loglevel', 'error', '-progress', 'pipe:1'];
    if (h['User-Agent']) args.push('-user_agent', h['User-Agent']);
    const extra = [];
    if (h.Referer) extra.push('Referer: ' + h.Referer);
    if (extra.length) args.push('-headers', extra.join('\r\n') + '\r\n');
    // 网络流容错：HLS 分片偶发失败，别整条任务直接挂。
    // 注意 -reconnect 只对 http(s) 生效，本地文件加了会直接报错。
    if (/^https?:/i.test(src)) {
      args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    }
    // 不加 -bsf:a aac_adtstoasc：TS 源 ffmpeg 会自动插入，fMP4 源加了反而报错
    args.push('-i', src, '-c', 'copy', '-movflags', '+faststart', outPath);

    let proc;
    try {
      proc = spawn(FFMPEG, args, { windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: '启动 ffmpeg 失败: ' + e.message });
    }

    if (id) tasks.set(id, proc);

    let errBuf = '';
    let outBuf = '';

    proc.stdout.on('data', (d) => {
      outBuf += d.toString('utf8');
      const lines = outBuf.split('\n');
      outBuf = lines.pop() || '';
      for (const line of lines) {
        const [k, val] = line.split('=');
        if (k === 'out_time_us' || k === 'out_time_ms') {
          const us = Number(val);
          if (isFinite(us) && us > 0 && duration > 0 && onProgress) {
            onProgress(Math.max(0, Math.min(99, (us / 1e6 / duration) * 100)));
          }
        }
      }
    });
    proc.stderr.on('data', (d) => { errBuf += d.toString('utf8'); });
    proc.on('error', (e) => resolve({ ok: false, error: e.message }));
    proc.on('close', (code) => {
      if (id) tasks.delete(id);
      resolve({
        ok: code === 0,
        error: code === 0 ? '' : (errBuf.trim().split('\n').slice(-5).join('\n') || `ffmpeg 退出码 ${code}`),
      });
    });
  });
}

function muxStreams(id, videoPath, audioPath, outPath, onProgress) {
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(FFMPEG, [
        '-hide_banner', '-nostats', '-y', '-progress', 'pipe:1', '-loglevel', 'error',
        '-i', videoPath,
        '-i', audioPath,
        '-map', '0:v:0', '-map', '1:a:0',
        '-c', 'copy',
        '-movflags', '+faststart',
        outPath,
      ], { windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: '启动 ffmpeg 失败: ' + e.message });
    }

    tasks.set(id, proc);

    let errBuf = '';
    let outBuf = '';

    proc.stdout.on('data', (d) => {
      outBuf += d.toString('utf8');
      const lines = outBuf.split('\n');
      outBuf = lines.pop() || '';
      for (const line of lines) {
        const [k, val] = line.split('=');
        if (k === 'out_time_us' || k === 'out_time_ms') {
          const us = Number(val);
          if (isFinite(us) && us > 0 && onProgress) onProgress(us);
        }
      }
    });
    proc.stderr.on('data', (d) => { errBuf += d.toString('utf8'); });

    proc.on('error', (e) => {
      tasks.delete(id);
      resolve({ ok: false, error: e.message });
    });

    proc.on('close', (code) => {
      tasks.delete(id);
      resolve({
        ok: code === 0,
        error: code === 0 ? '' : (errBuf.trim().split('\n').slice(-8).join('\n') || `ffmpeg 退出码 ${code}`),
      });
    });
  });
}

ipcMain.handle('url:download', async (event, { id, url, audioUrl, headers, out, hls, duration }) => {
  const ac = new AbortController();
  downloads.set(id, ac);

  const send = (ch, data) => {
    if (!event.sender.isDestroyed()) event.sender.send(ch, { id, ...data });
  };

  // 分段进度：有音频流时 0-62 下视频、62-78 下音频、78-100 合成
  const span = audioUrl ? { v: 62, a: 16 } : { v: 100, a: 0 };

  let lastTick = Date.now();
  let lastBytes = 0;

  const reporter = (base, width, label) => (received, total) => {
    const now = Date.now();
    if (now - lastTick < 220) return;
    const bps = (received - lastBytes) / ((now - lastTick) / 1000);
    lastTick = now;
    lastBytes = received;
    send('task:progress', {
      percent: base + (total ? (received / total) * width : 0),
      speed: humanSpeed(bps),
      bytes: received,
      total,
      phase: label,
    });
  };

  const resetPhase = () => {
    lastTick = Date.now();
    lastBytes = 0;
  };

  const tmpDir = path.join(app.getPath('temp'), 'video-extract-' + id);
  const t0 = Date.now();
  const cleanupTmp = async () => {
    try { await fsp.rm(tmpDir, { recursive: true, force: true }); } catch (_) {}
  };

  try {
    resetPhase();
    let size = 0;

    if (hls) {
      // m3u8 走 ffmpeg 边拉分片边封装，进度用 out_time 对总时长算
      send('task:progress', { percent: 0, phase: '下载 HLS 流' });
      const r = await hlsToFile(url, headers, out, Number(duration) || 0, (pct) => {
        send('task:progress', { percent: pct, phase: '下载 HLS 流' });
      }, id);
      if (!r.ok) throw new Error(r.error || 'HLS 下载失败');
      size = (await fsp.stat(out)).size;
    } else if (!audioUrl) {
      const r = await fetchToFile(url, headers, out, ac.signal, reporter(0, 100, ''));
      size = r.size;
    } else {
      await fsp.mkdir(tmpDir, { recursive: true });
      const vPath = path.join(tmpDir, 'video.m4s');
      const aPath = path.join(tmpDir, 'audio.m4s');

      send('task:progress', { percent: 0, phase: '下载视频流' });
      const rv = await fetchToFile(url, headers, vPath, ac.signal, reporter(0, span.v, '下载视频流'));

      resetPhase();
      send('task:progress', { percent: span.v, phase: '下载音频流' });
      await fetchToFile(audioUrl, headers, aPath, ac.signal, reporter(span.v, span.a, '下载音频流'));

      if (ac.signal.aborted) throw new Error('已取消');

      send('task:progress', { percent: span.v + span.a, phase: '合成音视频' });
      const muxBase = span.v + span.a;

      const m = await muxStreams(id, vPath, aPath, out, (us) => {
        // 用视频流时长估算合成进度，剩余 22% 均分
        const pct = Math.min(99, muxBase + Math.min(21, (us / 1e6) * 0.6));
        send('task:progress', { percent: pct, phase: '合成音视频' });
      });

      if (!m.ok) throw new Error('合成失败：' + m.error);
      size = rv.size;
      send('task:progress', { percent: 100, phase: '完成' });
      await cleanupTmp();
    }

    send('task:progress', { percent: 100 });
    const secs = (Date.now() - t0) / 1000;
    console.log(`[dl] 完成 ${(size / 1048576).toFixed(1)}MB 用时 ${secs.toFixed(1)}s 均速 ${humanSpeed(size / secs)}`);
    return { ok: true, size };
  } catch (e) {
    const aborted = ac.signal.aborted;
    if (!aborted) {
      try { await fsp.unlink(out); } catch (_) { /* 清理半成品 */ }
    }
    await cleanupTmp();
    return { ok: false, error: aborted ? '已取消' : (e.message || String(e)) };
  } finally {
    downloads.delete(id);
  }
});

/* 预览转封装缓存（%TEMP%\videoextract-preview）：只留最近用的，总量封顶 2 GB */
const PREVIEW_CACHE_MAX = 2 * 1024 * 1024 * 1024;

async function prunePreviewCache(keepFile) {
  const dir = path.join(app.getPath('temp'), 'videoextract-preview');
  let names = [];
  try { names = await fsp.readdir(dir); } catch (_) { return; }
  const files = [];
  for (const n of names) {
    if (!/\.mp4$/i.test(n)) continue;
    const f = path.join(dir, n);
    try { const st = await fsp.stat(f); files.push({ f, size: st.size, mtime: st.mtimeMs }); } catch (_) {}
  }
  files.sort((a, b) => b.mtime - a.mtime);
  let total = 0;
  for (const x of files) {
    total += x.size;
    if (total > PREVIEW_CACHE_MAX && x.f !== keepFile) {
      try { await fsp.unlink(x.f); } catch (_) {}
    }
  }
}

/**
 * 预览用：把 HLS 转成本地 mp4 再交给 <video>。
 * 放在 temp 下，同一个链接只转一次（按 URL 哈希命名），切来切去不用重复等。
 */
ipcMain.handle('media:remux', async (_e, { url, headers, duration } = {}) => {
  if (!url) return { ok: false, error: '缺少地址' };

  const dir = path.join(app.getPath('temp'), 'videoextract-preview');
  try { await fsp.mkdir(dir, { recursive: true }); } catch (_) { /* 已有 */ }

  const key = crypto.createHash('md5').update(String(url)).digest('hex').slice(0, 16);
  const out = path.join(dir, key + '.mp4');

  try {
    const st = await fsp.stat(out);
    if (st.size > 1024) {
      try { const now = new Date(); await fsp.utimes(out, now, now); } catch (_) {}   // 命中就续期（LRU）
      return { ok: true, path: out, cached: true };
    }
  } catch (_) { /* 还没转 */ }

  const r = await hlsToFile(url, headers, out, Number(duration) || 0, null, null);
  if (!r.ok) {
    try { await fsp.unlink(out); } catch (_) { /* 清理 */ }
    return { ok: false, error: r.error };
  }
  await prunePreviewCache(out).catch(() => {});
  return { ok: true, path: out };
});
