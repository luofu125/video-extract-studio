'use strict';

/**
 * 文案提取（语音转字幕）
 *
 * 用本机的 openai-whisper 做转录，全程离线。
 * 进度来源：whisper 在 verbose 模式下会逐段打印
 *   [00:00:02.580 --> 00:00:05.350]  文本
 * 我们解析段尾时间戳，除以音频总时长得到百分比——比解析 tqdm 进度条稳。
 */

const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const { fetchToFile } = require('./downloader');

/**
 * 资源根目录。
 * 打包后 bin/ 和 models/ 放在 resources/ 下（不塞进 asar——外部进程读不到 asar 里的文件）。
 */
const ASSET_ROOT = (!process.resourcesPath || process.defaultApp) ? __dirname : process.resourcesPath;
const CPP_DIR = path.join(ASSET_ROOT, 'bin', 'whisper');
const MODEL_DIR = path.join(ASSET_ROOT, 'models');

let cachedPython = null;
let probing = null;

/* ------------------------------------------------------------------ *
 * 后端一：内置 whisper.cpp（首选，不依赖 Python）
 * ------------------------------------------------------------------ */

function findWhisperCpp() {
  const exe = path.join(CPP_DIR, process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
  return fs.existsSync(exe) ? exe : '';
}

function listCppModels() {
  try {
    return fs.readdirSync(MODEL_DIR)
      .filter((f) => /\.bin$/i.test(f))
      .map((f) => f.replace(/^ggml-/i, '').replace(/\.bin$/i, ''))
      .sort();
  } catch (_) { return []; }
}

/** 按名字挑模型文件：先找 ggml-<name>.bin，再找 ggml-<name>-q5_1.bin 这种量化版 */
function pickCppModel(name) {
  let files = [];
  try { files = fs.readdirSync(MODEL_DIR).filter((f) => /\.bin$/i.test(f)); } catch (_) { return ''; }
  if (!files.length) return '';

  const want = String(name || 'small').toLowerCase();
  const exact = files.find((f) => f.toLowerCase() === `ggml-${want}.bin`);
  if (exact) return path.join(MODEL_DIR, exact);

  const prefixed = files.find((f) => f.toLowerCase().startsWith(`ggml-${want}-`))
    || files.find((f) => f.toLowerCase().startsWith(`ggml-${want}`));
  if (prefixed) return path.join(MODEL_DIR, prefixed);

  return path.join(MODEL_DIR, files[0]);
}

/* whisper.cpp 用窄字符 API 打开文件：路径里有中文就直接 abort（0xC0000409），
 * 连一行错误都来不及打。所以带中文的路径必须先中转到纯 ASCII 目录。 */

const isAscii = (s) => /^[\x20-\x7E]*$/.test(s);

let asciiWorkDir = null;
function getAsciiWorkDir() {
  if (asciiWorkDir !== null) return asciiWorkDir;
  asciiWorkDir = '';
  const cands = [
    path.join(os.tmpdir(), 'videoextract-asr'),
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Temp', 'videoextract-asr') : '',
    'C:\\Windows\\Temp\\videoextract-asr',
    '/tmp/videoextract-asr',
  ];
  for (const c of cands) {
    if (!c || !isAscii(c)) continue;
    try {
      fs.mkdirSync(c, { recursive: true });
      asciiWorkDir = c;
      break;
    } catch (_) { /* 换下一个 */ }
  }
  return asciiWorkDir;
}

const rnd = () => Math.random().toString(36).slice(2, 7);

/**
 * 把非 ASCII 路径搬到 ASCII 工作目录。
 * 模型按体积命名做缓存（190MB 只复制一次），音频每次复制一份。
 * @returns {{path:string, temp:boolean}}
 */
function toAsciiPath(file, kind) {
  if (isAscii(file)) return { path: file, temp: false };
  const dir = getAsciiWorkDir();
  if (!dir) return { path: file, temp: false };

  try {
    const st = fs.statSync(file);
    const ext = path.extname(file);
    const dst = kind === 'model'
      ? path.join(dir, `mdl-${st.size}${ext}`)
      : path.join(dir, `${kind}-${Date.now()}-${rnd()}${ext}`);

    let fresh = false;
    try { fresh = fs.statSync(dst).size === st.size; } catch (_) { /* 还没有 */ }
    if (!fresh) {
      // 同盘优先硬链接（零拷贝），跨盘再退回复制
      try { fs.linkSync(file, dst); } catch (_) { fs.copyFileSync(file, dst); }
    }
    return { path: dst, temp: true };
  } catch (_) {
    return { path: file, temp: false };
  }
}

/**
 * 跑 whisper-cli
 * -oj 输出 JSON（含 offsets 毫秒），--print-progress 让 stderr 打 `progress = N%`
 */
function runWhisperCpp(o) {
  const mdl = toAsciiPath(o.modelPath, 'model');
  const aud = toAsciiPath(o.audio, 'audio');

  // 结果文件也写进 ASCII 目录，否则中文路径同样写不出来
  let outJson = o.outJson;
  let outTemp = false;
  if (!isAscii(outJson)) {
    const dir = getAsciiWorkDir();
    if (dir) {
      outJson = path.join(dir, `out-${Date.now()}-${rnd()}.json`);
      outTemp = true;
    }
  }

  const base = outJson.replace(/\.json$/i, '');
  // whisper-cli 不会自己建目录，-of 的父目录必须事先存在
  try { fs.mkdirSync(path.dirname(outJson), { recursive: true }); } catch (_) { /* 已有 */ }
  const threads = Math.max(4, Math.min(16, (typeof os.availableParallelism === 'function' ? os.availableParallelism() : (os.cpus() || []).length) || 4));
  const args = [
    '-m', mdl.path,
    '-f', aud.path,
    '-oj', '-of', base,
    '--print-progress',
    '-np',
    '-t', String(threads),
  ];
  // whisper-cli 的 -l 默认是 en：不传 -l 时「自动识别」和翻译都会按英文解码，所以 auto 也必须显式传
  args.push('-l', (!o.lang || o.lang === 'auto') ? 'auto' : o.lang);
  if (o.task === 'translate') args.push('-tr');

  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(o.exe, args, { windowsHide: true, cwd: path.dirname(o.exe) });
    } catch (e) {
      return resolve({ ok: false, error: '启动 whisper-cli 失败: ' + e.message });
    }

    let err = '';
    let lastPct = -1;

    const scan = (s) => {
      const hits = s.match(/progress\s*=\s*(\d+)%/g);
      if (!hits) return;
      const pct = parseInt(hits[hits.length - 1].replace(/\D+/g, ''), 10);
      if (pct !== lastPct && pct < 100) {
        lastPct = pct;
        if (o.onProgress) o.onProgress(pct);
      }
    };

    proc.stdout.on('data', (d) => scan(d.toString('utf8')));
    proc.stderr.on('data', (d) => {
      const s = d.toString('utf8');
      err += s;
      scan(s);
    });

    proc.on('error', (e) => resolve({ ok: false, error: e.message }));

    proc.on('close', async (code) => {
      const cleanup = () => {
        if (aud.temp) { try { fs.unlinkSync(aud.path); } catch (_) {} }
      };
      if (code !== 0) {
        cleanup();
        if (outTemp) { try { fs.unlinkSync(outJson); } catch (_) {} }
        const tail = err.trim().split('\n').filter(Boolean).slice(-6).join('\n');
        return resolve({ ok: false, error: tail || `whisper-cli 退出码 ${code}` });
      }
      try {
        const j = JSON.parse(await fsp.readFile(outJson, 'utf8'));
        const segs = (j.transcription || [])
          .map((t) => ({
            start: ((t.offsets && t.offsets.from) || 0) / 1000,
            end: ((t.offsets && t.offsets.to) || 0) / 1000,
            text: String(t.text || '').trim(),
          }))
          .filter((s) => s.text);
        cleanup();
        if (outTemp) { try { fs.unlinkSync(outJson); } catch (_) {} }
        resolve({
          ok: true,
          segments: segs,
          language: (j.result && j.result.language) || o.lang || '',
        });
      } catch (e) {
        cleanup();
        if (outTemp) { try { fs.unlinkSync(outJson); } catch (_) {} }
        resolve({ ok: false, error: '读取转录结果失败: ' + e.message });
      }
    });
  });
}

/* ------------------------------------------------------------------ *
 * 后端二：Python openai-whisper（开发机兜底）
 * ------------------------------------------------------------------ */

/**
 * worker 脚本的可用路径。
 * 打包后 __dirname 指向 app.asar 内部——Node 能读，但外部 python 进程读不到，
 * 所以必须先把脚本落到磁盘上再交给 python。
 */
function resolveWorker() {
  const src = path.join(__dirname, 'asr_worker.py');
  if (!src.includes('.asar')) return src;

  const dir = path.join(os.tmpdir(), 'videoextract-asr');
  const dst = path.join(dir, 'asr_worker.py');
  try {
    fs.mkdirSync(dir, { recursive: true });
    const body = fs.readFileSync(src);
    // 内容没变就不重复写，避免多开时互相踩
    let same = false;
    try { same = fs.readFileSync(dst).equals(body); } catch (_) { /* 首次 */ }
    if (!same) fs.writeFileSync(dst, body);
    return dst;
  } catch (_) {
    return src;
  }
}

/** 跑一个短命令并拿 stdout —— 全程异步，不能阻塞主进程（否则界面会卡住几秒） */
function execCapture(exe, args, timeout = 60000) {
  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(exe, args, { windowsHide: true });
    } catch (e) {
      return resolve({ code: -1, stdout: '', stderr: e.message });
    }
    let out = '';
    let err = '';
    const timer = setTimeout(() => { try { proc.kill(); } catch (_) {} }, timeout);
    proc.stdout.on('data', (d) => { out += d.toString('utf8'); });
    proc.stderr.on('data', (d) => { err += d.toString('utf8'); });
    proc.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, stdout: out, stderr: e.message }); });
    proc.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: out, stderr: err }); });
  });
}

function pythonCandidates() {
  return [
    process.env.VIDEOEXTRACT_PYTHON,
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Python', 'Python312', 'python.exe'),
    'python',
    'python3',
  ].filter(Boolean);
}

/** 找一个装了 whisper 的 Python（异步，结果缓存） */
function findPython(force = false) {
  if (cachedPython && !force) return Promise.resolve(cachedPython);
  if (probing && !force) return probing;

  const p = (async () => {
    for (const exe of pythonCandidates()) {
      const r = await execCapture(exe, ['-c', 'import whisper,sys;sys.stdout.write("OK")']);
      if (r.code === 0 && /OK/.test(r.stdout || '')) {
        cachedPython = exe;
        return exe;
      }
    }
    return null;
  })();

  probing = p;
  // 没找到就别把失败的结论缓存住，下次还能重试
  p.then((r) => { if (!r && probing === p) probing = null; });
  return p;
}

/** 环境自检：Python / whisper / 已下载的模型 */
async function checkEnv() {
  // 内置引擎优先：装了就是零依赖
  const cpp = findWhisperCpp();
  if (cpp) {
    return {
      ok: true,
      backend: 'cpp',
      engine: 'whisper.cpp',
      models: listCppModels(),
      modelDir: MODEL_DIR,
    };
  }

  const python = await findPython();
  if (!python) {
    return {
      ok: false,
      backend: '',
      engine: '',
      models: [],
      error: '缺少转录引擎',
    };
  }

  let whisper = '';
  let models = [];
  const r = await execCapture(python, ['-c',
    'import whisper,os,json;' +
    'd=os.path.expanduser("~/.cache/whisper");' +
    'ms=sorted([f[:-3] for f in os.listdir(d) if f.endswith(".pt")]) if os.path.isdir(d) else [];' +
    'print(json.dumps({"v":getattr(whisper,"__version__","?"),"m":ms}))',
  ]);
  if (r.code === 0) {
    try {
      const j = JSON.parse((r.stdout || '{}').trim());
      whisper = j.v || '';
      models = j.m || [];
    } catch (_) { /* 忽略 */ }
  }

  return {
    ok: true,
    backend: 'python',
    engine: 'openai-whisper ' + (whisper || '?'),
    models,
    python,
  };
}

/** 统一的转录入口：有内置 whisper-cli 就用它，否则退回 Python */
async function transcribe(o) {
  const cpp = findWhisperCpp();
  if (cpp) {
    const modelPath = pickCppModel(o.model);
    if (!modelPath) {
      return {
        ok: false,
        error: `找不到语音模型。请确认 ${MODEL_DIR} 下有 ggml-*.bin 文件。`,
      };
    }
    return runWhisperCpp({ ...o, exe: cpp, modelPath });
  }

  const python = await findPython();
  if (!python) {
    return {
      ok: false,
      error: '没有可用的转录引擎：既没有内置 whisper-cli，也没找到装了 whisper 的 Python。',
    };
  }
  return runWhisper({ ...o, python });
}

/** 抽音轨：16k 单声道 wav，whisper 只吃这个规格最省事 */
function extractAudio(ffmpeg, src, outWav, headers) {
  return new Promise((resolve) => {
    const h = headers || {};
    const args = ['-hide_banner', '-nostats', '-y', '-loglevel', 'error'];

    // src 可能是远程地址（HLS 直链之类），这时必须带上站点要求的头
    if (/^https?:/i.test(src)) {
      if (h['User-Agent']) args.push('-user_agent', h['User-Agent']);
      const extra = [];
      if (h.Referer) extra.push('Referer: ' + h.Referer);
      if (extra.length) args.push('-headers', extra.join('\r\n') + '\r\n');
      args.push('-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5');
    }

    args.push('-i', src, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', outWav);

    let proc;
    try {
      proc = spawn(ffmpeg, args, { windowsHide: true });
    } catch (e) {
      return resolve({ ok: false, error: '启动 ffmpeg 失败: ' + e.message });
    }
    let err = '';
    proc.stderr.on('data', (d) => { err += d.toString('utf8'); });
    proc.on('error', (e) => resolve({ ok: false, error: e.message }));
    proc.on('close', (code) => resolve({
      ok: code === 0,
      error: code === 0 ? '' : (err.trim().split('\n').slice(-6).join('\n') || `ffmpeg 退出码 ${code}`),
    }));
  });
}

function tsToSec(t) {
  // whisper 打的是 MM:SS.mmm，超过一小时才是 HH:MM:SS.mmm
  const parts = String(t).trim().replace(',', '.').split(':').map(Number);
  while (parts.length < 3) parts.unshift(0);
  const [h, m, s] = parts;
  return (h || 0) * 3600 + (m || 0) * 60 + (s || 0);
}

/**
 * 跑 whisper
 * @param {{python:string, audio:string, model:string, lang:string, task:string,
 *          duration:number, onProgress:Function, onSegment:Function}} o
 */
function runWhisper(o) {
  const worker = resolveWorker();

  return new Promise((resolve) => {
    let proc;
    try {
      proc = spawn(o.python, [
        '-u', worker,
        o.audio,
        o.model,
        o.lang || 'auto',
        o.task || 'transcribe',
        o.outJson,
      ], { windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    } catch (e) {
      return resolve({ ok: false, error: '启动 whisper 失败: ' + e.message });
    }

    let buf = '';
    let errBuf = '';
    let lastPct = -1;
    let dlPct = -1;
    let sawSegment = false;

    const handleLine = (raw) => {
      // Windows 上 python 的输出是 CRLF，尾部 \r 会让 $ 匹配不上
      const line = String(raw).replace(/\r$/, '');
      // [00:02.580 --> 00:05.350] 文本  或  [00:00:02.580 --> 00:00:05.350] 文本
      const m = line.match(/\[(\d+(?::\d+)*[.,]\d+)\s*-->\s*(\d+(?::\d+)*[.,]\d+)\]\s*(.*)$/);
      if (!m) return;
      const start = tsToSec(m[1]);
      const end = tsToSec(m[2]);
      const text = m[3].trim();
      sawSegment = true;
      if (o.onSegment) o.onSegment({ start, end, text });
      if (o.duration > 0) {
        const pct = Math.max(0, Math.min(99, (end / o.duration) * 100));
        if (pct - lastPct >= 1) {
          lastPct = pct;
          if (o.onProgress) o.onProgress(pct);
        }
      }
    };

    proc.stdout.on('data', (d) => {
      buf += d.toString('utf8');
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) handleLine(line);
    });

    // stderr 上跑着两种 tqdm 进度条，靠单位区分：
    //   转录   45.0/96.0  （秒）      → 平滑的转录进度
    //   下载   338M/461M  （字节）    → 首次使用下载模型
    proc.stderr.on('data', (d) => {
      errBuf += d.toString('utf8');
      const tail = errBuf.slice(-600);

      const secs = tail.match(/(\d+)%\|[^|]*\|\s*[\d.]+\/[\d.]+\s*\[/g);
      if (secs && o.onProgress) {
        const pct = parseInt(secs[secs.length - 1], 10);
        if (pct > lastPct && pct < 100) {
          lastPct = pct;
          o.onProgress(pct);
        }
      }

      if (sawSegment || !o.onDownload) return;
      const bytes = tail.match(/(\d+)%\|[^|]*\|\s*[\d.]+[MG]\/[\d.]+[MG]/g);
      if (!bytes) return;
      const pct = parseInt(bytes[bytes.length - 1], 10);
      if (pct !== dlPct) {
        dlPct = pct;
        o.onDownload(pct);
      }
    });

    proc.on('error', (e) => resolve({ ok: false, error: e.message }));

    proc.on('close', async (code) => {
      // 最后一行可能没有换行符，收尾时补处理一次
      if (buf.trim()) {
        handleLine(buf);
        buf = '';
      }
      if (code !== 0) {
        const tail = errBuf.trim().split('\n').filter(Boolean).slice(-6).join('\n');
        return resolve({ ok: false, error: tail || `whisper 退出码 ${code}` });
      }
      try {
        const raw = await fsp.readFile(o.outJson, 'utf8');
        const j = JSON.parse(raw);
        resolve({ ok: true, segments: j.segments || [], language: j.language || '' });
      } catch (e) {
        resolve({ ok: false, error: '读取转录结果失败: ' + e.message });
      }
    });
  });
}

/** 毫秒 → 00:00:00,000（和 E:\字幕 里的样例格式一致） */
function fmtTs(sec) {  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const f = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(f, 3)}`;
}

/** 生成与 E:\字幕 样例完全一致的纯文本 */
function toPlainText(segments, trans) {
  return segments.map((s, i) => {
    const head = `【${fmtTs(s.start)} - ${fmtTs(s.end)}】`;
    const body = (s.text || '').trim();
    const en = trans && trans[i] ? String(trans[i]).trim() : '';
    return en ? `${head}\n${body}\n${en}` : `${head}\n${body}`;
  }).join('\n\n') + '\n';
}

/** 标准 SRT */
function toSrt(segments) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const t = (sec) => {
    const ms = Math.round(sec * 1000);
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
  };
  return segments.map((s, i) => `${i + 1}\n${t(s.start)} --> ${t(s.end)}\n${(s.text || '').trim()}\n`).join('\n');
}

/* ------------------------------------------------------------------ *
 * 在线模型：列表 / 下载
 * 只从 hf-mirror 拿，国内直连 HuggingFace 基本不通。
 * ------------------------------------------------------------------ */

const HF_BASE = 'https://hf-mirror.com/ggerganov/whisper.cpp/resolve/main/';

const ONLINE_MODELS = [
  { name: 'tiny-q5_1', file: 'ggml-tiny-q5_1.bin', mb: 32, note: '最快，错字明显' },
  { name: 'base-q5_1', file: 'ggml-base-q5_1.bin', mb: 60, note: '快，中文一般' },
  { name: 'small-q5_1', file: 'ggml-small-q5_1.bin', mb: 181, note: '默认，中文够用' },
  { name: 'medium-q5_0', file: 'ggml-medium-q5_0.bin', mb: 514, note: '更准，慢约 3 倍' },
  { name: 'large-v3-turbo-q5_0', file: 'ggml-large-v3-turbo-q5_0.bin', mb: 547, note: '最准，慢约 5 倍' },
];

/** 本地已有哪些、多大 */
function modelStatus() {
  return ONLINE_MODELS.map((m) => {
    const p = path.join(MODEL_DIR, m.file);
    let size = 0;
    try { size = fs.statSync(p).size; } catch (_) { size = 0; }
    return { ...m, installed: size > 0, sizeBytes: size };
  });
}

/**
 * 下载一个模型到 models/。
 *
 * 走 downloader.fetchToFile 的多线程分片：hf-mirror 单连接只有 200~250 KB/s，
 * 8 条并发能到 900 KB/s 以上（实测 3.8 倍）。先写 .part，完成后再改名，
 * 中途断了不会留下一个能被误用的半截模型。
 */
async function downloadModel(name, onProgress) {
  const m = ONLINE_MODELS.find((x) => x.name === name);
  if (!m) return { ok: false, error: '未知模型：' + name };

  const dst = path.join(MODEL_DIR, m.file);
  if (fs.existsSync(dst)) return { ok: true, path: dst, skipped: true };

  try {
    fs.mkdirSync(MODEL_DIR, { recursive: true });
  } catch (e) {
    return { ok: false, error: '模型目录不可写：' + MODEL_DIR };
  }

  const part = dst + '.part';

  // hf-mirror 会 302 到 xet CDN，那边按 IP 限速，偶发 429。
  // 带浏览器 UA 是必须的，裸 Node UA 会被直接 429。
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
    + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  let lastErr = '';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetchToFile(
        HF_BASE + m.file,
        { 'User-Agent': UA, Accept: '*/*' },
        part,
        undefined,
        (recv, total) => {
          if (onProgress) onProgress(total ? (recv / total) * 100 : 0, recv, total);
        },
      );
      try {
        fs.renameSync(part, dst);
      } catch (e) {
        return { ok: false, error: '改名失败：' + e.message };
      }
      return { ok: true, path: dst, size: r.size };
    } catch (e) {
      lastErr = e.message || String(e);
      try { fs.unlinkSync(part); } catch (_) { /* 没生成 */ }
      if (attempt < 2) await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    }
  }

  return { ok: false, error: `下载失败（${lastErr}），稍后重试或换个网络` };
}

module.exports = {
  findPython, checkEnv, extractAudio, runWhisper, transcribe,
  findWhisperCpp, listCppModels, pickCppModel,
  modelStatus, downloadModel, ONLINE_MODELS,
  fmtTs, toPlainText, toSrt,
  ASSET_ROOT, MODEL_DIR,
};
