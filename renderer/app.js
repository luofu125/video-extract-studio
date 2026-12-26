'use strict';

/* ==================================================================
 * 路径与格式化工具（渲染进程无 Node API，自行实现）
 * ================================================================== */
const isWin = navigator.userAgent.includes('Windows');

function splitPath(p) {
  const s = p.replace(/[\\/]+$/, '');
  const idx = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
  const dir = idx >= 0 ? s.slice(0, idx) : '';
  const file = idx >= 0 ? s.slice(idx + 1) : s;
  const dot = file.lastIndexOf('.');
  const base = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot + 1) : '';
  return { dir, file, base, ext };
}

function joinPath(dir, name) {
  if (!dir) return name;
  const sep = dir.includes('\\') ? '\\' : '/';
  return dir.replace(/[\\/]+$/, '') + sep + name;
}

function fmtSize(n) {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return v.toFixed(v >= 100 || i === 0 ? 0 : 1) + ' ' + u[i];
}

function fmtDur(sec) {
  if (!sec || !isFinite(sec)) return '—';
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  const h = Math.floor(sec / 3600);
  const p = (x) => String(x).padStart(2, '0');
  return (h > 0 ? h + ':' + p(m) : m) + ':' + p(s);
}

function fmtBitrate(bps) {
  if (!bps) return '—';
  return (bps / 1000).toFixed(0) + ' kbps';
}

function escFilterText(s) {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%')
    .replace(/\n/g, '\\n');
}

/* ==================================================================
 * 图标
 * ================================================================== */
const I = {
  link: '<path d="M9.5 14.5l5-5"/><path d="M12.5 6.2l1.6-1.6a3.6 3.6 0 0 1 5.1 5.1l-1.6 1.6"/><path d="M11.5 17.8l-1.6 1.6a3.6 3.6 0 0 1-5.1-5.1l1.6-1.6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
  about: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 10h6M9 14h4"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/>',
  audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/>',
  frame: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 10h5M3 14h5M16 10h5M16 14h5"/>',
  cover: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.4"/><path d="M4 17l4.5-4 3.5 3 3-2.5L20 17"/>',
  compress: '<path d="M9 3v6H3M15 21v-6h6"/><path d="M3 9l6-6M21 15l-6 6"/>',
  convert: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  trim: '<circle cx="6" cy="6" r="2.4"/><circle cx="6" cy="18" r="2.4"/><path d="M8 7.6L20 18M8 16.4L20 6"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M2 6h14a2 2 0 0 1 2 2v14"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.5 6"/><path d="M20 4v7h-7"/>',
  speed: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4.5-5"/>',
  erase: '<path d="M8 20H5l-2-2 9-9 6 6-4 4"/><path d="M12 9l6-6 4 4-6 6"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  music: '<path d="M4 12v2M8 8v10M12 5v14M16 9v8M20 12v2"/>',
  gif: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M10 10.5H7.5a1.5 1.5 0 0 0-1.5 1.5v1a1.5 1.5 0 0 0 1.5 1.5H10V13M12.5 10.5v4M15 14.5v-4h3M15 12.6h2.4"/>',
  hash: '<path d="M9 3L7 21M17 3l-2 18M4 8.5h16M3 15.5h16"/>',
  pip: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/>',
  subtitle: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M6.5 14.5h4M13 14.5h4.5M6.5 11h2.5M11.5 11h6"/>',
  fire: '<path d="M12 3s4.5 4 4.5 8a4.5 4.5 0 0 1-9 0c0-1.6.7-2.9 1.5-3.8.3 1 .9 1.8 1.6 2 .6-2.4-.4-4.6 1.4-6.2z"/><path d="M8 17c1 2 2.3 3 4 3s3-1 4-3"/>',
  cloud: '<path d="M7.4 18.5a4 4 0 0 1-.4-7.98A5.5 5.5 0 0 1 17.7 11a3.5 3.5 0 0 1-.7 7.5z"/><path d="M12 10.5v6.2m0 0l-2.1-2.1M12 16.7l2.1-2.1"/>',
  board: '<rect x="3" y="4.5" width="5" height="15" rx="1.6"/><rect x="9.5" y="4.5" width="5" height="10" rx="1.6"/><rect x="16" y="4.5" width="5" height="13" rx="1.6"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  chart: '<path d="M4 20V4"/><path d="M4 20h16"/><rect x="7" y="12" width="3" height="5" rx="1"/><rect x="12" y="8" width="3" height="9" rx="1"/><rect x="17" y="14" width="3" height="3" rx="1"/>',
};

function svg(path, cls) {
  return `<svg class="${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}

/* ==================================================================
 * 工具定义
 * ================================================================== */
const NEEDS_VIDEO = (i) => !!(i && i.video);
const NEEDS_ANY = (i) => !!i;

const TOOLS = [
  /* ---------------- 链接 ---------------- */
  {
    id: 'url-extract',
    name: '链接提取',
    group: '链接',
    icon: 'link',
    desc: '粘贴分享链接或整段文案，解析出视频并下载',
    fields: [],
    custom: true,
  },

  /* ---------------- 分析 ---------------- */
  {
    id: 'online',
    name: '在线更新',
    group: '分析',
    icon: 'cloud',
    desc: '升级 yt-dlp 解析引擎、下载语音模型',
    fields: [],
    custom: true,
  },
  {
    id: 'info',
    name: '媒体信息',
    group: '分析',
    icon: 'info',
    desc: '读取容器、编码与音视频流参数，可计算 MD5',
    fields: [],
    custom: true,
  },
  {
    id: 'md5',
    name: 'MD5 校验',
    group: '分析',
    icon: 'hash',
    desc: '计算文件 MD5，用于比对传输完整性',
    fields: [],
    custom: true,
  },

  /* ---------------- 提取 ---------------- */
  {
    id: 'subtitle',
    name: '文案提取',
    group: '提取',
    icon: 'subtitle',
    desc: '把视频里的说话内容转成带时间轴的字幕文案',
    fields: [],
    custom: true,
  },
  {
    id: 'extract-audio',
    name: '提取音频',
    group: '提取',
    icon: 'audio',
    desc: '把视频中的音轨单独导出，可选无损复制',
    available: NEEDS_ANY,
    fields: [
      {
        key: 'format', label: '输出格式', type: 'select', default: 'mp3',
        options: [
          { v: 'mp3', t: 'MP3（通用）' },
          { v: 'm4a', t: 'M4A / AAC（体积小）' },
          { v: 'wav', t: 'WAV（无损 PCM）' },
          { v: 'flac', t: 'FLAC（无损压缩）' },
          { v: 'copy', t: '原样复制音轨（不转码）' },
        ],
      },
      {
        key: 'bitrate', label: '码率', type: 'select', default: '192k',
        options: [
          { v: '128k', t: '128 kbps' },
          { v: '192k', t: '192 kbps（推荐）' },
          { v: '256k', t: '256 kbps' },
          { v: '320k', t: '320 kbps' },
        ],
        visible: (v) => ['mp3', 'm4a'].includes(v.format),
      },
    ],
    build: ({ file, values }) => {
      const codecMap = {
        mp3: ['libmp3lame', 'mp3'],
        m4a: ['aac', 'm4a'],
        wav: ['pcm_s16le', 'wav'],
        flac: ['flac', 'flac'],
      };
      let args;
      let ext;
      if (values.format === 'copy') {
        args = ['-vn', '-c:a', 'copy'];
        ext = 'mka';
      } else {
        const [codec, e] = codecMap[values.format];
        ext = e;
        args = ['-vn', '-c:a', codec];
        if (['mp3', 'm4a'].includes(values.format)) args.push('-b:a', values.bitrate);
      }
      return { args, ext, suffix: '_audio' };
    },
  },
  {
    id: 'extract-frames',
    name: '提取帧',
    group: '提取',
    icon: 'frame',
    desc: '按间隔、数量或指定时间点导出画面',
    available: NEEDS_VIDEO,
    fields: [
      {
        key: 'mode', label: '提取方式', type: 'seg', default: 'interval',
        options: [
          { v: 'interval', t: '按间隔' },
          { v: 'count', t: '按数量' },
          { v: 'at', t: '指定时间' },
        ],
      },
      {
        key: 'interval', label: '每多少秒取一帧', type: 'number', default: 1,
        min: 0.1, step: 0.5, suffix: '秒', visible: (v) => v.mode === 'interval',
      },
      {
        key: 'count', label: '均匀提取帧数', type: 'number', default: 10,
        min: 1, step: 1, suffix: '帧', visible: (v) => v.mode === 'count',
      },
      {
        key: 'at', label: '时间点', type: 'number', default: 0,
        min: 0, step: 0.1, suffix: '秒', visible: (v) => v.mode === 'at',
      },
      {
        key: 'fmt', label: '图片格式', type: 'select', default: 'jpg',
        options: [{ v: 'jpg', t: 'JPG' }, { v: 'png', t: 'PNG（无损）' }],
      },
      {
        key: 'quality', label: '画质', type: 'range', default: 2, min: 1, max: 10, step: 1,
        visible: (v) => v.fmt === 'jpg',
        hint: '数值越小画质越高',
      },
    ],
    build: ({ file, values, info }) => {
      const ext = values.fmt;
      let vf;
      let suffix;
      if (values.mode === 'interval') {
        vf = `fps=1/${Math.max(0.1, values.interval)}`;
        suffix = '_frame_%04d';
      } else if (values.mode === 'count') {
        const n = Math.max(1, values.count);
        const dur = info.duration || 1;
        vf = `fps=${(n / dur).toFixed(6)}`;
        suffix = '_frame_%04d';
      } else {
        return {
          pre: ['-ss', String(values.at)],
          args: ['-frames:v', '1'],
          ext, suffix: `_${values.at}s`, single: true,
          qualityArgs: ext === 'jpg' ? ['-q:v', String(values.quality)] : [],
        };
      }
      return {
        args: ['-vf', vf],
        ext, suffix,
        qualityArgs: ext === 'jpg' ? ['-q:v', String(values.quality)] : [],
      };
    },
  },
  {
    id: 'extract-cover',
    name: '提取封面',
    group: '提取',
    icon: 'cover',
    desc: '导出指定时间点的一帧作为封面图',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'at', label: '时间点', type: 'number', default: 0, min: 0, step: 0.1, suffix: '秒' },
      { key: 'fmt', label: '格式', type: 'select', default: 'jpg', options: [{ v: 'jpg', t: 'JPG' }, { v: 'png', t: 'PNG' }] },
    ],
    build: ({ values }) => ({
      pre: ['-ss', String(values.at)],
      args: ['-frames:v', '1', '-q:v', '2'],
      ext: values.fmt,
      suffix: '_cover',
      single: true,
    }),
  },

  /* ---------------- 转换 ---------------- */
  {
    id: 'compress',
    name: '视频压缩',
    group: '转换',
    icon: 'compress',
    desc: '按 CRF 或分辨率压缩，显著减小体积',
    available: NEEDS_VIDEO,
    fields: [
      {
        key: 'preset', label: '压缩档位', type: 'seg', default: 'medium',
        options: [
          { v: 'high', t: '高画质' },
          { v: 'medium', t: '均衡' },
          { v: 'low', t: '小体积' },
        ],
      },
      {
        key: 'height', label: '输出分辨率', type: 'select', default: 'keep',
        options: [
          { v: 'keep', t: '保持原分辨率' },
          { v: '1080', t: '1080p' },
          { v: '720', t: '720p' },
          { v: '480', t: '480p' },
          { v: '360', t: '360p' },
        ],
      },
      {
        key: 'codec', label: '编码器', type: 'select', default: 'h264',
        options: [
          { v: 'h264', t: 'H.264（兼容性最好）' },
          { v: 'h265', t: 'H.265 / HEVC（体积更小）' },
        ],
      },
      {
        key: 'crf', label: 'CRF 画质系数', type: 'range', default: 23, min: 16, max: 34, step: 1,
        hint: '越小越清晰、体积越大',
      },
      {
        key: 'ab', label: '音频码率', type: 'select', default: '128k',
        options: [{ v: '96k', t: '96 kbps' }, { v: '128k', t: '128 kbps' }, { v: '192k', t: '192 kbps' }],
      },
    ],
    build: ({ values }) => {
      const crfPreset = { high: 20, medium: 23, low: 28 }[values.preset];
      const crf = values.preset === 'medium' && values.crf !== 23 ? values.crf : crfPreset;
      const vcodec = values.codec === 'h265' ? 'libx265' : 'libx264';
      const args = ['-c:v', vcodec, '-crf', String(crf), '-preset', 'medium'];
      if (values.height !== 'keep') {
        args.push('-vf', `scale=-2:${values.height}`);
      }
      if (values.codec === 'h265') args.push('-tag:v', 'hvc1');
      args.push('-c:a', 'aac', '-b:a', values.ab, '-movflags', '+faststart');
      return { args, ext: 'mp4', suffix: '_compressed' };
    },
  },
  {
    id: 'convert',
    name: '格式转换',
    group: '转换',
    icon: 'convert',
    desc: '在常见容器与编码之间转换',
    available: NEEDS_ANY,
    fields: [
      {
        key: 'target', label: '目标格式', type: 'select', default: 'mp4',
        options: [
          { v: 'mp4', t: 'MP4（H.264 + AAC）' },
          { v: 'mkv', t: 'MKV（H.264 + AAC）' },
          { v: 'webm', t: 'WebM（VP9 + Opus）' },
          { v: 'mov', t: 'MOV（H.264 + AAC）' },
          { v: 'avi', t: 'AVI（MPEG-4 + MP3）' },
          { v: 'mp3', t: '仅导出 MP3 音频' },
        ],
      },
      {
        key: 'remux', label: '仅换容器（不重新编码）', type: 'check', default: false,
        hint: '速度极快，但源编码需与目标容器兼容',
        visible: (v) => ['mp4', 'mkv', 'mov'].includes(v.target),
      },
    ],
    build: ({ values }) => {
      const t = values.target;
      if (t === 'mp3') {
        return { args: ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k'], ext: 'mp3', suffix: '_audio' };
      }
      if (values.remux) {
        return { args: ['-c', 'copy'], ext: t, suffix: '_remux' };
      }
      if (t === 'webm') {
        return {
          args: ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-c:a', 'libopus', '-b:a', '128k'],
          ext: 'webm', suffix: '_webm',
        };
      }
      if (t === 'avi') {
        return {
          args: ['-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'libmp3lame', '-b:a', '192k'],
          ext: 'avi', suffix: '_avi',
        };
      }
      return {
        args: ['-c:v', 'libx264', '-crf', '21', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k'],
        ext: t, suffix: '_' + t,
      };
    },
  },
  {
    id: 'gif',
    name: '转 GIF',
    group: '转换',
    icon: 'gif',
    desc: '用调色板两遍法生成高质量动图',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'start', label: '开始时间', type: 'number', default: 0, min: 0, step: 0.1, suffix: '秒' },
      { key: 'dur', label: '持续时长', type: 'number', default: 3, min: 0.1, step: 0.5, suffix: '秒' },
      {
        key: 'fps', label: '帧率', type: 'select', default: '12',
        options: [{ v: '8', t: '8 fps' }, { v: '12', t: '12 fps' }, { v: '15', t: '15 fps' }, { v: '20', t: '20 fps' }],
      },
      {
        key: 'width', label: '宽度', type: 'select', default: '480',
        options: [
          { v: '320', t: '320 px' }, { v: '480', t: '480 px' },
          { v: '640', t: '640 px' }, { v: '720', t: '720 px' },
        ],
      },
    ],
    build: ({ values }) => {
      const vf = `fps=${values.fps},scale=${values.width}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`;
      return {
        pre: ['-ss', String(values.start)],
        args: ['-t', String(values.dur), '-vf', vf, '-loop', '0'],
        ext: 'gif', suffix: '_anim', expect: Number(values.dur),
      };
    },
  },

  /* ---------------- 画面 ---------------- */
  {
    id: 'crop',
    name: '画面裁剪',
    group: '画面',
    icon: 'crop',
    desc: '按比例或自定义尺寸裁掉画面边缘',
    available: NEEDS_VIDEO,
    fields: [
      {
        key: 'mode', label: '裁剪方式', type: 'seg', default: 'ratio',
        options: [{ v: 'ratio', t: '按比例' }, { v: 'manual', t: '自定义' }],
      },
      {
        key: 'ratio', label: '目标比例', type: 'select', default: '1:1',
        options: [
          { v: '1:1', t: '1:1 正方形' }, { v: '16:9', t: '16:9 横屏' },
          { v: '9:16', t: '9:16 竖屏' }, { v: '4:3', t: '4:3' }, { v: '3:4', t: '3:4' },
        ],
        visible: (v) => v.mode === 'ratio',
      },
      { key: 'w', label: '宽度', type: 'number', default: 1080, min: 2, step: 2, suffix: 'px', visible: (v) => v.mode === 'manual' },
      { key: 'h', label: '高度', type: 'number', default: 1080, min: 2, step: 2, suffix: 'px', visible: (v) => v.mode === 'manual' },
      { key: 'x', label: '起点 X', type: 'number', default: 0, min: 0, step: 2, suffix: 'px', visible: (v) => v.mode === 'manual' },
      { key: 'y', label: '起点 Y', type: 'number', default: 0, min: 0, step: 2, suffix: 'px', visible: (v) => v.mode === 'manual' },
    ],
    build: ({ values, info }) => {
      if (values.mode === 'manual') {
        return { args: ['-vf', `crop=${values.w}:${values.h}:${values.x}:${values.y}`], ext: 'mp4', suffix: '_crop' };
      }
      const [rw, rh] = values.ratio.split(':').map(Number);
      const vw = info.video.width;
      const vh = info.video.height;
      const target = rw / rh;
      const cur = vw / vh;
      let cw;
      let ch;
      if (cur > target) { ch = vh; cw = Math.round(vh * target); }
      else { cw = vw; ch = Math.round(vw / target); }
      cw -= cw % 2; ch -= ch % 2;
      const x = Math.round((vw - cw) / 2);
      const y = Math.round((vh - ch) / 2);
      return { args: ['-vf', `crop=${cw}:${ch}:${x}:${y}`], ext: 'mp4', suffix: '_crop' };
    },
  },
  {
    id: 'rotate',
    name: '旋转镜像',
    group: '画面',
    icon: 'rotate',
    desc: '旋转 90/180/270 度，或水平、垂直翻转',
    available: NEEDS_VIDEO,
    fields: [
      {
        key: 'rot', label: '旋转', type: 'seg', default: '0',
        options: [{ v: '0', t: '不旋转' }, { v: '90', t: '顺时针 90°' }, { v: '180', t: '180°' }, { v: '270', t: '逆时针 90°' }],
      },
      { key: 'flipH', label: '水平镜像', type: 'check', default: false },
      { key: 'flipV', label: '垂直翻转', type: 'check', default: false },
    ],
    build: ({ values }) => {
      const f = [];
      if (values.rot === '90') f.push('transpose=1');
      else if (values.rot === '180') f.push('transpose=1', 'transpose=1');
      else if (values.rot === '270') f.push('transpose=2');
      if (values.flipH) f.push('hflip');
      if (values.flipV) f.push('vflip');
      const args = f.length ? ['-vf', f.join(',')] : [];
      return { args: [...args, '-c:a', 'copy'], ext: 'mp4', suffix: '_rot' };
    },
  },
  {
    id: 'delogo',
    name: '去水印 / 去台标',
    group: '画面',
    icon: 'erase',
    desc: '在画面上框选区域，用 delogo 插值抹除',
    available: NEEDS_VIDEO,
    fields: [{ key: 'region', label: '去除区域', type: 'region', default: null }],
    build: ({ values }) => {
      const r = values.region;
      if (!r || r.w < 2 || r.h < 2) throw new Error('请先在预览画面上框选要抹除的区域');
      const x = Math.max(0, Math.round(r.x));
      const y = Math.max(0, Math.round(r.y));
      const w = Math.max(2, Math.round(r.w) - (Math.round(r.w) % 2));
      const h = Math.max(2, Math.round(r.h) - (Math.round(r.h) % 2));
      return {
        args: ['-vf', `delogo=x=${x}:y=${y}:w=${w}:h=${h}`, '-c:a', 'copy'],
        ext: 'mp4', suffix: '_delogo',
      };
    },
  },
  {
    id: 'text',
    name: '添加文字',
    group: '画面',
    icon: 'text',
    desc: '在画面固定位置叠加文字水印',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'content', label: '文字内容', type: 'text', default: '', placeholder: '输入要叠加的文字' },
      { key: 'size', label: '字号', type: 'number', default: 36, min: 8, max: 200, step: 2, suffix: 'px' },
      {
        key: 'color', label: '颜色', type: 'select', default: 'white',
        options: [
          { v: 'white', t: '白色' }, { v: 'black', t: '黑色' },
          { v: 'yellow', t: '黄色' }, { v: 'red', t: '红色' }, { v: 'cyan', t: '青色' },
        ],
      },
      {
        key: 'pos', label: '位置', type: 'select', default: 'bl',
        options: [
          { v: 'tl', t: '左上' }, { v: 'tc', t: '顶部居中' }, { v: 'tr', t: '右上' },
          { v: 'bl', t: '左下' }, { v: 'bc', t: '底部居中' }, { v: 'br', t: '右下' },
        ],
      },
      { key: 'margin', label: '边距', type: 'number', default: 24, min: 0, max: 400, step: 2, suffix: 'px' },
    ],
    build: ({ values }) => {
      if (!values.content || !values.content.trim()) throw new Error('请填写文字内容');
      const m = values.margin;
      const posMap = {
        tl: `x=${m}:y=${m}`,
        tc: `x=(w-text_w)/2:y=${m}`,
        tr: `x=w-text_w-${m}:y=${m}`,
        bl: `x=${m}:y=h-text_h-${m}`,
        bc: `x=(w-text_w)/2:y=h-text_h-${m}`,
        br: `x=w-text_w-${m}:y=h-text_h-${m}`,
      };
      const font = isWin ? "fontfile='C\\:/Windows/Fonts/msyh.ttc'" : "fontfile='/System/Library/Fonts/PingFang.ttc'";
      const vf = `drawtext=${font}:text='${escFilterText(values.content)}':${posMap[values.pos]}`
        + `:fontsize=${values.size}:fontcolor=${values.color}`
        + ':shadowcolor=black@0.6:shadowx=1:shadowy=1';
      return { args: ['-vf', vf, '-c:a', 'copy'], ext: 'mp4', suffix: '_text' };
    },
  },
  {
    id: 'pip',
    name: '画中画 / 叠加',
    group: '画面',
    icon: 'pip',
    desc: '把另一段视频叠加到当前画面的角落',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'overlay', label: '叠加的视频', type: 'file', default: null, filters: 'video' },
      {
        key: 'pos', label: '位置', type: 'select', default: 'br',
        options: [
          { v: 'tl', t: '左上' }, { v: 'tr', t: '右上' },
          { v: 'bl', t: '左下' }, { v: 'br', t: '右下' }, { v: 'c', t: '居中' },
        ],
      },
      { key: 'scale', label: '叠加画面宽度占比', type: 'range', default: 30, min: 10, max: 60, step: 1, hint: '相对主画面宽度的百分比' },
    ],
    build: ({ values }) => {
      if (!values.overlay) throw new Error('请选择要叠加的视频');
      const m = 16;
      const posMap = {
        tl: `${m}:${m}`, tr: `W-w-${m}:${m}`,
        bl: `${m}:H-h-${m}`, br: `W-w-${m}:H-h-${m}`,
        c: '(W-w)/2:(H-h)/2',
      };
      const fc = `[1:v]scale=iw*${(values.scale / 100).toFixed(2)}:-2[ov];`
        + `[0:v][ov]overlay=${posMap[values.pos]}:shortest=1[v]`;
      return {
        args: ['-i', values.overlay, '-filter_complex', fc, '-map', '[v]', '-map', '0:a?', '-c:a', 'aac'],
        ext: 'mp4', suffix: '_pip',
      };
    },
  },

  /* ---------------- 时间 ---------------- */
  {
    id: 'trim',
    name: '剪辑片段',
    group: '时间',
    icon: 'trim',
    desc: '截取指定时间区间，可无损切割',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'range', label: '时间区间', type: 'timerange', default: { start: 0, end: 0 } },
      { key: 'copy', label: '无损切割（不重新编码）', type: 'check', default: false, hint: '仅能在关键帧处切分，可能前后差几帧' },
    ],
    build: ({ values }) => {
      const { start, end } = values.range;
      const dur = Math.max(0.1, end - start);
      const args = ['-t', String(dur)];
      if (values.copy) args.push('-c', 'copy');
      else args.push('-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k');
      return { pre: ['-ss', String(start)], args, ext: 'mp4', suffix: '_clip', expect: dur };
    },
  },
  {
    id: 'speed',
    name: '变速',
    group: '时间',
    icon: 'speed',
    desc: '加速或慢放，音调保持不变',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'speed', label: '速度倍率', type: 'range', default: 2, min: 0.25, max: 4, step: 0.25, hint: '0.25x 慢放 · 4x 加速' },
    ],
    build: ({ values, info }) => {
      const s = Number(values.speed);
      const chains = [`[0:v]setpts=PTS/${s}[v]`];
      const maps = ['-map', '[v]'];
      if (info.audio) {
        const parts = [];
        let rest = s;
        while (rest > 2) { parts.push('atempo=2'); rest /= 2; }
        while (rest < 0.5) { parts.push('atempo=0.5'); rest /= 0.5; }
        parts.push(`atempo=${rest.toFixed(4)}`);
        chains.push(`[0:a]${parts.join(',')}[a]`);
        maps.push('-map', '[a]');
      }
      return {
        args: ['-filter_complex', chains.join(';'), ...maps,
          '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-c:a', 'aac'],
        ext: 'mp4', suffix: `_${s}x`,
        expect: (info.duration || 0) / s,
      };
    },
  },
  {
    id: 'audio-mix',
    name: '配乐 / 混音',
    group: '时间',
    icon: 'music',
    desc: '替换原音轨，或与背景音乐混合',
    available: NEEDS_VIDEO,
    fields: [
      { key: 'audio', label: '音频文件', type: 'file', default: null, filters: 'audio' },
      {
        key: 'mode', label: '处理方式', type: 'seg', default: 'mix',
        options: [{ v: 'mix', t: '与原声混合' }, { v: 'replace', t: '替换原声' }],
      },
      { key: 'bgVol', label: '音乐音量', type: 'range', default: 60, min: 0, max: 200, step: 5, suffix: '%' },
      { key: 'oriVol', label: '原声音量', type: 'range', default: 100, min: 0, max: 200, step: 5, suffix: '%', visible: (v) => v.mode === 'mix' },
    ],
    build: ({ values, info }) => {
      if (!values.audio) throw new Error('请选择音频文件');
      const bg = (values.bgVol / 100).toFixed(2);
      let fc;
      if (values.mode === 'mix' && info.audio) {
        const ori = (values.oriVol / 100).toFixed(2);
        fc = `[0:a]volume=${ori}[a0];[1:a]volume=${bg}[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=0[a]`;
      } else {
        fc = `[1:a]volume=${bg}[a]`;
      }
      return {
        args: ['-i', values.audio, '-filter_complex', fc, '-map', '0:v', '-map', '[a]',
          '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest'],
        ext: 'mp4', suffix: '_audio',
      };
    },
  },
  /* ---------------- 内容工作台 ---------------- */
  {
    id: 'wb-viral',
    name: '爆款库',
    group: '内容',
    icon: 'fire',
    desc: '存爆款、拆结构、复刻文案',
    fields: [],
    custom: true,
  },
  {
    id: 'wb-material',
    name: '素材管理',
    group: '内容',
    icon: 'board',
    desc: '待拍摄 → 待剪辑 → 待发布 → 已发布',
    fields: [],
    custom: true,
  },
  {
    id: 'wb-bench',
    name: '对标账号',
    group: '内容',
    icon: 'target',
    desc: '5-15 个同赛道账号，每天只看增量',
    fields: [],
    custom: true,
  },
  {
    id: 'wb-review',
    name: '数据复盘',
    group: '内容',
    icon: 'chart',
    desc: '拆解覆盖率、平均点赞、素材积压',
    fields: [],
    custom: true,
  },
  /* ---------------- 关于 ---------------- */
  {
    id: 'about',
    name: '关于',
    group: '关于',
    icon: 'about',
    desc: '版本信息、开源许可与免责声明',
    fields: [],
    custom: true,
  },
];

// 内容工作台放最前：它是日常入口，视频工具是它上游的取材环节
const GROUPS = ['内容', '链接', '分析', '提取', '转换', '画面', '时间', '关于'];

/* ==================================================================
 * 状态
 * ================================================================== */
const state = {
  files: [],
  info: null,
  tool: 'info',
  values: {},
  outDir: null,
  tasks: [],
  taskSeq: 0,
  running: false,
  urlInput: '',
  urlResult: null,
  urlBusy: false,
  urlOut: null,
  sub: null,
};

const $ = (id) => document.getElementById(id);
const el = {
  nav: $('toolNav'),
  fileCard: $('fileCard'),
  stage: $('stage'),
  stageEmpty: $('stageEmpty'),
  stageMedia: $('stageMedia'),
  player: $('player'),
  playerAudio: $('playerAudio'),
  metaBar: $('metaBar'),
  regionLayer: $('regionLayer'),
  regionBox: $('regionBox'),
  regionTip: $('regionTip'),
  toolTitle: $('toolTitle'),
  toolDesc: $('toolDesc'),
  form: $('formPane'),
  outPath: $('outPath'),
  runBtn: $('runBtn'),
  runLabel: $('runLabel'),
  taskList: $('taskList'),
  dockEmpty: $('dockEmpty'),
  dockCount: $('dockCount'),
  dock: $('dock'),
  dropVeil: $('dropVeil'),
  ffVersion: $('ffVersion'),
  envInfo: $('envInfo'),
  runbar: $('runbar'),
};

/* ==================================================================
 * 初始化
 * ================================================================== */
function boot() {
  // 先同步注册监听，避免与主进程启动时下发的消息竞争
  window.api.onProgress(({ id, percent, speed, frame, phase }) => {
    const t = state.tasks.find((x) => x.id === id);
    if (!t) return;
    if (percent !== undefined) t.percent = percent;
    if (speed) t.speed = speed;
    if (frame !== undefined) t.frame = frame;
    if (phase !== undefined) t.phase = phase;
    paintTask(t);
  });
  window.api.onAsrProgress(onAsrProgress);
  window.api.onModelProgress(onModelProgress);
  window.api.onWbRefresh(onWbRefresh);
  window.api.onWbAuto(onWbAuto);
  window.api.onOpenFile((p) => loadFiles([p]));
  window.api.onSelectTool((id) => {
    if (TOOLS.some((t) => t.id === id)) selectTool(id);
  });
  window.api.onPrefillUrl((u) => {
    state.urlInput = u;
    if (state.tool !== 'url-extract') selectTool('url-extract');
    else renderForm();
  });

  window.api.onPrefillOut((p) => { state.urlOut = p; });

  window.api.onAutorun(() => {
    if (state.tool === 'url-extract') doParseUrl().then(() => {
      if (state.urlOut && state.urlResult) downloadResolved();
    });
    else run();
  });

  init();
}

async function init() {
  const info = await window.api.info();
  state.appInfo = info;
  // 界面语言：config.json 的 language（'zh' | 'en'），默认中文
  try {
    const cfg = await window.api.getConfig();
    if (window.i18n) window.i18n.setLang(cfg && cfg.language === 'en' ? 'en' : 'zh');
  } catch (_) { /* 读不到就默认中文 */ }
  const ver = (info.version || '').replace(/\s+/g, ' ').replace(/^ffmpeg\s+version\s+/i, '');
  el.ffVersion.textContent = 'ffmpeg ' + ver.slice(0, 44);
  el.envInfo.textContent = info.ffmpeg;
  // 标题栏版本胶囊跟随 app 版本（package.json）
  const verPill = $('verPill');
  if (verPill && info.appVersion) verPill.textContent = 'v' + info.appVersion;

  renderNav();
  // --tool=xxx（主进程 did-finish-load 下发）可能已经先切过工具，别被默认的 info 覆盖回去
  if (state.tool === 'info') selectTool('info');
  renderOutPath();

  // 底部保存位置行的「更改」按钮只挂一次
  const fp = $('footPick');
  if (fp) {
    fp.onclick = async () => {
      if (!footKind) return;
      const r = await window.api.pickDir(footKind);
      if (!r.ok) return;
      await syncDirLabel(footKind);
      if (footKind === 'sub') setSubTip('字幕保存位置：' + r.dir);
      else setUrlStatus('视频保存位置：' + r.dir);
    };
  }

  bindSubView();
  bindUpdater();

  // --tool=about 直接启动时，关于页可能在 appInfo 就绪前就渲染了（版本号回落成默认值），补一次重渲染
  if (state.tool === 'about') renderAbout();
}

/* ==================================================================
 * 侧栏
 * ================================================================== */
function renderNav() {
  el.nav.innerHTML = '';
  for (const g of GROUPS) {
    const tools = TOOLS.filter((t) => t.group === g);
    if (!tools.length) continue;
    const h = document.createElement('div');
    h.className = 'nav-group';
    h.textContent = g;
    el.nav.appendChild(h);
    for (const t of tools) {
      const b = document.createElement('button');
      b.className = 'nav-item' + (t.id === state.tool ? ' active' : '');
      b.type = 'button';
      b.dataset.id = t.id;
      b.innerHTML = svg(I[t.icon]) + `<span>${t.name}</span>`;
      b.onclick = () => selectTool(t.id);
      el.nav.appendChild(b);
    }
  }
}

function selectTool(id) {
  state.tool = id;
  const tool = TOOLS.find((t) => t.id === id);
  document.querySelectorAll('.nav-item').forEach((n) => {
    const on = n.dataset.id === id;
    n.classList.toggle('active', on);
    if (on) n.scrollIntoView({ block: 'nearest' });
  });
  el.toolTitle.textContent = tool.name;
  el.toolDesc.textContent = tool.desc;

  // 切工具一律回到常规工作区（文案提取视图由「解析文案」单独推进）
  showSubView(false);
  // 文案提取与内容工作台不需要预览舞台，把纵向空间留给表单
  el.stage.hidden = id === 'subtitle' || tool.group === '内容' || tool.group === '关于';

  state.values = {};
  for (const f of tool.fields) state.values[f.key] = clone(f.default);

  renderForm();
  updateRegionLayer();
  updateRunBtn();
}

function clone(v) {
  return v === null || v === undefined ? v : JSON.parse(JSON.stringify(v));
}

/* ==================================================================
 * 表单渲染
 * ================================================================== */
function renderForm() {
  const tool = TOOLS.find((t) => t.id === state.tool);
  stopInlineVideo();          // 换页时把内嵌播放器停掉，别让声音留在后台
  el.form.innerHTML = '';
  clearFormFoot();

  if (tool.custom) {
    renderCustom(tool);
    return;
  }

  if (!state.files.length) {
    el.form.innerHTML = '<div class="empty-hint">请先在左上角载入媒体文件。</div>';
    return;
  }

  for (const f of tool.fields) {
    if (f.visible && !f.visible(state.values)) continue;
    el.form.appendChild(renderField(f));
  }
}

/* ==================================================================
 * 关于
 * ================================================================== */
const ABOUT_LINKS = [
  { name: '项目', url: 'https://github.com/luofu125/frameglean', icon: 'about' },
  { name: 'ffmpeg / ffprobe', url: 'https://ffmpeg.org/', icon: 'frame' },
  { name: 'yt-dlp', url: 'https://github.com/yt-dlp/yt-dlp', icon: 'cloud' },
  { name: 'whisper.cpp', url: 'https://github.com/ggml-org/whisper.cpp', icon: 'subtitle' },
  { name: 'Electron', url: 'https://www.electronjs.org/', icon: 'pip' },
  { name: '设计语言 · FlClash / prism_ui', url: 'https://github.com/concord-net/FlClash', icon: 'cover' },
];

const DISCLAIMER = [
  ['软件性质',
    '本软件是一款本地视频处理桌面工具，仅提供链接提取、文案提取、转码剪辑与内容工作台等本地工具功能，不提供任何视频托管、下载代理或内容服务。'],
  ['使用说明',
    '任何人基于本软件开展的商业活动，包括付费分发、捆绑销售或作为商业服务的组成部分，均与本软件的开发者无关，开发者不为其提供背书、支持或担保。\n\n你须自行遵守所在国家或地区的法律法规，因违法使用本软件产生的后果由你自行承担。'],
  ['用户责任',
    '你应自行确认使用本软件在你所在国家或地区是合法的，并对使用本软件的全部行为及其后果独立承担法律责任。\n\n你通过本软件下载、处理、发布的任何内容，其版权、授权与合规性由你自行负责；请勿用于侵犯他人著作权或其他合法权益的用途。'],
  ['第三方内容',
    '通过本软件访问的第三方网站、平台接口、链接、媒体内容及外部资源均由第三方提供，开发者无法也不会对其合法性、准确性、安全性和可用性进行审查或担保。\n\n因使用第三方内容导致的数据泄露、财产损失、账号封禁或其他任何损失，由你与第三方自行解决，开发者不承担任何责任。'],
  ['无担保声明',
    '本软件按“现状”和“可用”的原则提供，不附带任何明示或默示的担保，包括但不限于适销性、特定用途适用性、不侵权以及持续可用、无错误、无安全漏洞的担保。\n\n开发者不保证本软件能满足你的需求，也不保证本软件的运行不会中断或不会出现错误。'],
  ['责任限制',
    '在适用法律允许的最大范围内，开发者及所有贡献者均不对因使用或无法使用本软件而产生的任何直接、间接、偶然、特殊、惩罚性或后果性损害承担责任，包括但不限于数据丢失、设备损坏、业务中断、利润损失或因此引起的任何法律纠纷，即使已被告知发生此类损害的可能性。'],
  ['数据收集与隐私',
    '本软件不会收集或上传你的文件、链接、字幕、工作台数据、配置或日志，这些数据仅保存在你的设备本地，开发者无法获取。\n\n本软件只会在你使用相应功能时访问外部网络，例如解析链接时访问对应平台、更新 yt-dlp 时访问 GitHub、下载语音模型时访问模型镜像，或使用 AI 拆解时访问你配置的服务。\n\n本软件未集成任何数据统计或崩溃上报服务。'],
  ['开源协议',
    '本软件以 GPL-3.0 协议开源，并附有署名要求：你可以依该协议运行、研究、修改和分发本软件；分发本软件或其修改版本时，须标明原仓库地址 https://github.com/luofu125/frameglean ，并同样以 GPL-3.0 协议提供源代码。\n\n本软件包含的第三方组件（ffmpeg、ffprobe、yt-dlp、whisper.cpp、Electron 等）分别遵循其各自的开源协议。'],
  ['声明变更',
    '本声明可能随版本更新而修订，以每个版本附带的内容为准。'],
  ['与开源协议的关系',
    '本声明是对软件性质、风险与责任的说明，不是 GPL-3.0 之外的附加条款（署名要求除外），也不限制该协议授予你的运行、复制、修改和分发等任何权利；两者不一致时，以 GPL-3.0 为准。'],
];

function renderAbout() {
  const ver = (state.appInfo && state.appInfo.appVersion) || '2.0.0';
  const rows = ABOUT_LINKS.map((it) => `
    <button class="about-row" type="button" data-url="${escapeHtml(it.url)}">
      <span class="about-ic">${svg(I[it.icon])}</span>
      <span class="about-txt">
        <b>${escapeHtml(it.name)}</b>
        <em>${escapeHtml(it.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</em>
      </span>
      <svg class="about-ext" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </button>`).join('');

  const terms = DISCLAIMER.map(([title, body]) => `
    <div class="about-term">
      <b>${escapeHtml(title)}</b>
      ${body.split('\n\n').map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
    </div>`).join('');

  el.form.innerHTML = `
    <div class="about">
      <div class="about-hero">
        <img class="about-icon" src="../assets/icon.png" alt="" draggable="false">
        <div class="about-name">拾帧 FrameGlean</div>
        <div class="about-badges">
          <span class="about-badge ver">v${escapeHtml(ver)}</span>
          <span class="about-badge lic">GPL-3.0</span>
        </div>
        <p class="about-tagline">面向 Windows 的本地视频处理桌面工具，简单易用。</p>
        <button class="about-check" id="aboutCheck" type="button">
          ${svg(I.refresh)}<span id="aboutCheckLabel">检查更新</span>
        </button>
        <div class="about-check-msg" id="aboutCheckMsg" hidden></div>
      </div>

      <div class="about-sec-title">更新</div>
      <div class="about-group">
        <div class="about-row about-row-static">
          <span class="about-ic">${svg(I.refresh)}</span>
          <span class="about-txt"><b>自动检查更新</b><em>启动时检查一次，发现新版本会提示</em></span>
          <label class="switch" title="自动检查更新">
            <input type="checkbox" id="autoUpd">
            <span class="sw-track"><span class="sw-thumb"></span></span>
          </label>
        </div>
      </div>

      <div class="about-sec-title">语言 / Language</div>
      <div class="about-group">
        <div class="about-row about-row-static">
          <span class="about-ic">${svg(I.text)}</span>
          <span class="about-txt"><b>界面语言</b><em>中文 · English</em></span>
          <div class="langseg" id="langSeg">
            <button type="button" data-lang="zh">中文</button>
            <button type="button" data-lang="en">English</button>
          </div>
        </div>
      </div>

      <div class="about-sec-title">更多</div>
      <div class="about-group">${rows}</div>

      <div class="about-sec-title">免责声明</div>
      <div class="about-group about-disc">${terms}</div>
    </div>`;

  el.form.querySelectorAll('.about-row[data-url]').forEach((b) => {
    b.onclick = () => window.api.openPath(b.dataset.url);
  });

  const chk = $('aboutCheck');
  if (chk) chk.onclick = onCheckUpdateClick;
  const sw = $('autoUpd');
  if (sw) {
    window.api.getConfig().then((c) => { sw.checked = c.autoCheckUpdate !== false; }).catch(() => {});
    sw.onchange = () => window.api.setConfig({ autoCheckUpdate: sw.checked });
  }
  const seg = $('langSeg');
  if (seg) {
    const cur = (window.i18n && window.i18n.getLang()) || 'zh';
    seg.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === cur);
      b.onclick = () => setLanguage(b.dataset.lang);
    });
  }
  updSyncAbout();
}

/** 切换界面语言：立即生效 + 存 config.json + 重渲染侧栏与当前页 */
async function setLanguage(lang) {
  const l = lang === 'en' ? 'en' : 'zh';
  if (window.i18n) window.i18n.setLang(l);
  try { await window.api.setConfig({ language: l }); } catch (_) { /* ignore */ }
  renderNav();
  selectTool(state.tool);
}

/* ---------- 更新状态与对话框 ---------- */
const upd = { state: { status: 'idle' }, release: null, auto: false, dialog: null, msgTimer: 0 };

function updStatusLabel() {
  const s = upd.state.status;
  if (s === 'checking') return '检查中…';
  if (s === 'downloading') return `下载中 ${Math.floor(((upd.state.received || 0) / Math.max(1, upd.state.total || 1)) * 100)}%`;
  if (s === 'verifying') return '校验中…';
  if (s === 'ready') return '更新已就绪';
  if (s === 'installing') return '正在安装…';
  return '检查更新';
}

function updSyncAbout() {
  const label = $('aboutCheckLabel');
  const btn = $('aboutCheck');
  if (!btn || !label) return;
  const busy = ['checking', 'downloading', 'verifying', 'installing'].includes(upd.state.status);
  label.textContent = updStatusLabel();
  btn.disabled = busy;
  btn.classList.toggle('busy', busy);
}

function updShowMsg(text, isErr) {
  const m = $('aboutCheckMsg');
  if (!m) return;
  m.textContent = text;
  m.hidden = !text;
  m.classList.toggle('err', !!isErr);
  clearTimeout(upd.msgTimer);
  if (text) upd.msgTimer = setTimeout(() => { m.hidden = true; }, 5000);
}

async function onCheckUpdateClick() {
  upd.auto = false;
  const r = await window.api.updaterCheck();
  if (!r || !r.ok) {
    if (r && r.busy) return;
    updShowMsg('检查失败：' + ((r && r.error) || '网络异常'), true);
    return;
  }
  if (r.release && r.release.newer) {
    upd.release = r.release;
    updOpenDialog();
  } else {
    updShowMsg('已是最新版本 v' + ((r.release && r.release.current) || ''));
  }
}

function updOpenDialog() {
  updCloseDialog();
  const mask = document.createElement('div');
  mask.className = 'wb-mask';
  mask.id = 'updMask';
  mask.innerHTML = '<div class="wb-dialog upd-dialog" id="updDialog"></div>';
  document.body.appendChild(mask);
  upd.dialog = mask;
  updRenderDialog();
}

function updCloseDialog() {
  if (upd.dialog) { upd.dialog.remove(); upd.dialog = null; }
}

function updRenderDialog() {
  if (!upd.dialog) return;
  const box = $('updDialog');
  if (!box) return;
  const rel = upd.release || {};
  const s = upd.state;
  const st = s.status;
  const fmtMB = (n) => ((n || 0) / 1048576).toFixed(1) + ' MB';
  const pct = s.total ? Math.min(100, Math.floor(((s.received || 0) / s.total) * 100)) : 0;
  let html = '';

  if (st === 'available' || st === 'idle' || st === 'latest') {
    const notes = (rel.notes || '').trim();
    html = `
      <div class="upd-title">发现新版本 ${escapeHtml(rel.tag || rel.latest || '')}</div>
      ${notes ? `<div class="upd-notes">${escapeHtml(notes)}</div>` : ''}
      <div class="upd-meta">当前 v${escapeHtml(rel.current || '')} → 新版本 v${escapeHtml(rel.latest || '')}${rel.setupSize ? ' · 安装包 ' + fmtMB(rel.setupSize) : ''}</div>
      <div class="wb-dialog-acts">
        <button class="ghost upd-btn" data-act="later" type="button">稍后</button>
        ${rel.canSelfUpdate
          ? '<button class="primary upd-btn" data-act="download" type="button">立即更新</button>'
          : '<button class="primary upd-btn" data-act="open" type="button">前往下载</button>'}
      </div>`;
  } else if (st === 'downloading') {
    html = `
      <div class="upd-title">正在下载更新 ${escapeHtml(rel.tag || '')}</div>
      <div class="upd-bar"><i style="width:${pct}%"></i></div>
      <div class="upd-meta">${pct}% · ${fmtMB(s.received)} / ${fmtMB(s.total || rel.setupSize)}</div>
      <div class="wb-dialog-acts">
        <button class="ghost upd-btn" data-act="cancel" type="button">取消</button>
      </div>`;
  } else if (st === 'verifying') {
    html = `
      <div class="upd-title">正在校验安装包…</div>
      <div class="upd-bar"><i style="width:100%"></i></div>
      <div class="upd-meta">${escapeHtml(s.message || '')}</div>`;
  } else if (st === 'ready') {
    html = `
      <div class="upd-title">更新已就绪</div>
      <div class="upd-meta">v${escapeHtml(s.version || rel.latest || '')} 已下载并通过 SHA-256 校验。点击立即安装，应用会退出并自动重启。</div>
      <div class="wb-dialog-acts">
        <button class="ghost upd-btn" data-act="later" type="button">稍后</button>
        <button class="primary upd-btn" data-act="install" type="button">立即安装</button>
      </div>`;
  } else if (st === 'installing') {
    html = `
      <div class="upd-title">正在安装更新…</div>
      <div class="upd-meta">应用即将退出，安装完成后会自动启动新版本。</div>`;
  } else if (st === 'error') {
    html = `
      <div class="upd-title">更新失败</div>
      <div class="upd-meta err">${escapeHtml(s.message || '未知错误')}</div>
      <div class="wb-dialog-acts">
        <button class="ghost upd-btn" data-act="open" type="button">前往下载</button>
        <button class="ghost upd-btn" data-act="close" type="button">关闭</button>
        <button class="primary upd-btn" data-act="retry" type="button">重试</button>
      </div>`;
  } else {
    html = '<div class="wb-dialog-acts"><button class="ghost upd-btn" data-act="close" type="button">关闭</button></div>';
  }

  box.innerHTML = html;
  box.querySelectorAll('.upd-btn').forEach((b) => {
    b.onclick = () => onUpdDialogAct(b.dataset.act);
  });
}

async function onUpdDialogAct(act) {
  if (act === 'later' || act === 'close') {
    if (act === 'later' && upd.auto) {
      // 自动检查时点「稍后」视为不再提醒：关掉自动检查开关
      await window.api.setConfig({ autoCheckUpdate: false });
      const sw = $('autoUpd');
      if (sw) sw.checked = false;
    }
    updCloseDialog();
    return;
  }
  if (act === 'download' || act === 'retry') {
    upd.auto = false;
    window.api.updaterDownload();
    return;
  }
  if (act === 'cancel') {
    window.api.updaterCancel();
    return;
  }
  if (act === 'install') {
    window.api.updaterInstall();
    return;
  }
  if (act === 'open') {
    window.api.updaterOpenRelease();
  }
}

function bindUpdater() {
  window.api.onUpdaterState((s) => {
    upd.state = s || { status: 'idle' };
    updSyncAbout();
    if (upd.dialog) updRenderDialog();
  });
  window.api.onUpdaterFound((r) => {
    if (!r || !r.release || !r.release.newer) return;
    upd.release = r.release;
    upd.auto = !!r.auto;
    updOpenDialog();
  });
}

function renderCustom(tool) {
  if (tool.id === 'about') {
    renderAbout();
    return;
  }

  if (tool.id === 'url-extract') {
    renderUrlTool();
    return;
  }

  if (tool.id === 'subtitle') {
    renderSubtitleTool();
    return;
  }

  if (tool.group === '内容') {
    renderWorkbench(tool);
    return;
  }

  if (tool.id === 'online') {
    renderOnlineTool();
    return;
  }

  if (tool.id === 'info') {
    if (!state.info) {
      el.form.innerHTML = '<div class="empty-hint">载入文件后显示容器、编码与流参数。</div>';
      return;
    }
    const i = state.info;
    const v = i.video;
    const a = i.audio;
    let html = '<div class="section-title">文件</div><div class="infogrid">';
    html += infoItem('文件名', i.name);
    html += infoItem('体积', fmtSize(i.size));
    html += infoItem('时长', fmtDur(i.duration));
    html += infoItem('总码率', fmtBitrate(i.bitrate));
    html += infoItem('容器', i.formatName);
    html += '</div>';

    if (v) {
      html += '<div class="section-title">视频流</div><div class="infogrid">';
      html += infoItem('编码', v.codec + (v.profile ? ' · ' + v.profile : ''));
      html += infoItem('分辨率', `${v.width} × ${v.height}`);
      html += infoItem('帧率', v.fps ? v.fps.toFixed(2) + ' fps' : '—');
      html += infoItem('码率', fmtBitrate(v.bitrate));
      html += infoItem('像素格式', v.pixFmt || '—');
      html += infoItem('总帧数', v.frames ? String(v.frames) : '—');
      html += '</div>';
    }

    if (a) {
      html += '<div class="section-title">音频流</div><div class="infogrid">';
      html += infoItem('编码', a.codec);
      html += infoItem('声道', a.channels ? String(a.channels) : '—');
      html += infoItem('采样率', a.sampleRate ? a.sampleRate + ' Hz' : '—');
      html += infoItem('码率', fmtBitrate(a.bitrate));
      html += '</div>';
    } else {
      html += '<div class="section-title">音频流</div><div class="empty-hint">该文件不含音频轨</div>';
    }
    el.form.innerHTML = html;
    return;
  }

  if (tool.id === 'md5') {
    el.form.innerHTML = `
      <div class="field">
        <div class="field-label">文件 MD5</div>
        <div class="filerow">
          <span class="fr-name" id="md5Out">点击下方按钮计算</span>
        </div>
        <div class="field-desc">大文件计算需要几秒到几十秒，期间界面可继续操作。</div>
      </div>
      <div><button class="ghost" id="md5Btn" type="button">计算 MD5</button></div>`;
    $('md5Btn').onclick = async () => {
      if (!state.files.length) return;
      const out = $('md5Out');
      out.textContent = '计算中…';
      const h = await window.api.md5(state.files[0]);
      out.textContent = h;
    };
    return;
  }
}

/* ---------------- 链接提取 ---------------- */
function renderUrlTool() {
  const info = state.appInfo || {};
  const ytHint = info.ytdlp
    ? '内置 yt-dlp 通用解析已启用'
    : '未内置 yt-dlp，仅支持内置规则';

  el.form.innerHTML = `
    <div class="field">
      <div class="field-label">分享链接或文案
        <span class="hint">抖音 / B站 / 媒体直链；其他站点走 yt-dlp 通用解析</span>
      </div>
      <textarea id="urlInput" spellcheck="false"
        placeholder="把整段分享文案粘进来也可以，例如：&#10;7.43 复制打开抖音，看看【某某】的作品 https://v.douyin.com/xxxxx/">${escapeHtml(state.urlInput)}</textarea>
      <div class="urlhint" id="ytHint">${ytHint}</div>
    </div>
    <div class="urlactions">
      <button class="ghost" id="urlParseBtn" type="button">解析链接</button>
      <button class="linkbtn" id="urlPasteBtn" type="button">从剪贴板粘贴</button>
      <span class="urlstatus" id="urlStatus"></span>
    </div>
    <details class="svcbox" id="svcBox">
      <summary>解析服务设置<span class="svcflag" id="svcFlag"></span></summary>
      <div class="svcbody">
        <div class="field-label">解析接口地址
          <span class="hint">可选兜底，留空也能用</span>
        </div>
        <input id="svcEndpoint" type="text" spellcheck="false" placeholder="https://your-server.com/parse">
        <div class="svchint">
          默认链路：内置 HTTP 解析 → yt-dlp（1700+ 站点）→ 页面内实时截流（抖音走这条）→ 本解析接口。<br>
          契约：<code>GET {endpoint}?url=&lt;链接&gt;</code>，返回 JSON（自动查找直链）或纯文本直链。
        </div>
        <button class="ghost" id="svcSave" type="button">保存</button>
      </div>
    </details>
    <div id="urlResult"></div>`;

  const input = $('urlInput');
  input.oninput = () => { state.urlInput = input.value; };

  // 站点数要起 yt-dlp 数一遍（约 3 秒），别卡在首屏，渲染完再补
  if (info.ytdlp) {
    window.api.ytdlpSites().then((r) => {
      const h = $('ytHint');
      if (!h || !h.isConnected || !r || !r.sites) return;
      h.innerHTML = `内置 yt-dlp 支持 <b>${r.sites}</b> 个站点`
        + (r.version ? `（${escapeHtml(r.version)}）` : '');
    }).catch(() => { /* 数不出来就保持原文案 */ });
  }

  $('urlParseBtn').onclick = doParseUrl;

  $('urlPasteBtn').onclick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) { input.value = t; state.urlInput = t; }
    } catch (_) {
      setUrlStatus('无法读取剪贴板，请手动粘贴', true);
    }
  };

  // 解析服务配置
  window.api.getConfig().then((c) => {
    const ep = $('svcEndpoint');
    if (ep) ep.value = c.customEndpoint || '';
    const flag = $('svcFlag');
    if (flag) flag.textContent = c.customEndpoint ? ' · 已启用' : '';
    if (c.customEndpoint) $('svcBox').open = false;
  });

  $('svcSave').onclick = async () => {
    const v = $('svcEndpoint').value.trim();
    const r = await window.api.setConfig({ customEndpoint: v });
    $('svcFlag').textContent = r.customEndpoint ? ' · 已启用' : '';
    setUrlStatus(r.ok ? (v ? '解析服务已保存' : '已清空解析服务') : '保存失败', !r.ok);
  };

  // 面板在页面底部：展开后把整块滚进视口，否则输入框/保存按钮会被裁在可视区外
  const svcBox = $('svcBox');
  if (svcBox) {
    svcBox.addEventListener('toggle', () => {
      if (svcBox.open) svcBox.scrollIntoView({ block: 'end', behavior: 'smooth' });
    });
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doParseUrl(); }
  });

  // 保存位置：设一次当默认，随时可改
  setFormFoot('video', '视频保存到');

  paintUrlResult();
}

/* ---- 底部保存位置行（自定义工具共用） ---- */
let footKind = '';

function setFormFoot(kind, label) {
  footKind = kind;
  const f = $('formFoot');
  if (!f) return;
  f.hidden = false;
  const l = $('footLabel');
  if (l) l.textContent = label;
  syncDirLabel(kind);
}

function clearFormFoot() {
  footKind = '';
  const f = $('formFoot');
  if (f) f.hidden = true;
}

/** 把记住的目录写回界面上的标签 */
async function syncDirLabel(kind) {
  const d = await window.api.getDirs();
  const dir = kind === 'sub' ? d.subDir : d.videoDir;
  const txt = dir || '未设置 · 首次下载时选择';

  if (footKind === kind) {
    const n = $('footDir');
    if (n) { n.textContent = txt; n.title = dir || ''; }
  }
  if (kind === 'sub') {
    const s = $('subDir');
    if (s) { s.textContent = txt; s.title = dir || ''; }
  }
  return dir;
}

function setUrlStatus(msg, isErr) {
  const s = $('urlStatus');
  if (!s) return;
  s.textContent = msg || '';
  s.style.color = isErr ? 'var(--err)' : 'var(--dim)';
}

async function doParseUrl() {
  if (state.urlBusy) return;
  const text = (state.urlInput || '').trim();
  if (!text) { setUrlStatus('请先粘贴链接', true); return; }

  state.urlBusy = true;
  state.urlResult = null;
  setUrlStatus('解析中…');
  $('urlParseBtn').disabled = true;
  paintUrlResult();

  const r = await window.api.resolveUrl(text);

  state.urlBusy = false;
  $('urlParseBtn').disabled = false;

  if (!r.ok) {
    state.urlError = r.error;
    setUrlStatus('解析失败', true);
    paintUrlResult();
    return;
  }

  state.urlError = '';
  state.urlResult = r.data;
  setUrlStatus('解析成功');
  paintUrlResult();
  playResolved(r.data);
}

function paintUrlResult() {
  const box = $('urlResult');
  if (!box) return;

  if (state.urlBusy) {
    box.innerHTML = '<div class="urlcard loading"><div class="urlskel"></div>正在解析链接…'
      + '<div class="urlhint">抖音等站点需要先把页面加载起来，约 5~15 秒</div></div>';
    return;
  }

  if (state.urlError) {
    box.innerHTML = `<div class="errbox">${escapeHtml(state.urlError)}</div>
      <div class="urlhint">
        <strong>可以这样做：</strong><br>
        1. 稍等几秒重试——抖音有验证码时页面加载会失败；<br>
        2. 在手机端复制视频直链，粘到上面可直接下载；<br>
        3. 在「解析服务设置」里填入解析接口作为兜底；<br>
        4. 直接粘贴 .mp4 / .m3u8 地址。
      </div>`;
    return;
  }

  const d = state.urlResult;
  if (!d) { box.innerHTML = ''; return; }

  const kindName = {
    direct: '媒体直链', douyin: '抖音', bilibili: 'B 站',
    browser: '页面截流', generic: '通用解析', custom: '解析服务', ytdlp: 'yt-dlp',
  }[d.kind] || d.kind;

  box.innerHTML = `
    <div class="urlcard">
      ${d.cover ? `<img class="urlcover" src="${escapeHtml(d.cover)}" alt="">` : '<div class="urlcover ph"></div>'}
      <div class="urlmain">
        <div class="urltitle">${escapeHtml(d.title || '未命名')}</div>
        <div class="urlmeta"><span class="chip">${escapeHtml(kindName)}</span>${
          d.note ? `<span class="urlnote">${escapeHtml(d.note)}</span>` : ''}</div>
        <div class="urllink" id="urlDirect">${escapeHtml(d.videoUrl)}</div>
        <div class="urlbtns">
          <button class="primary" id="urlDlBtn" type="button">下载视频</button>
          <button class="ghost" id="urlPlayBtn" type="button">播放预览</button>
          <button class="ghost" id="urlCopyBtn" type="button">复制直链</button>
          <button class="ghost" id="urlOpenBtn" type="button">浏览器打开</button>
          <button class="ghost" id="urlToViral" type="button">存入爆款库</button>
        </div>
      </div>
    </div>`;

  $('urlDlBtn').onclick = downloadResolved;
  $('urlPlayBtn').onclick = () => playResolved(d);
  // 解析完把结果滚进视野，否则视频预览会把卡片挤到折叠线以下
  requestAnimationFrame(() => {
    try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
  });
  const cov = box.querySelector('.urlcover');
  if (cov && cov.tagName === 'IMG') {
    cov.onerror = () => { cov.style.visibility = 'hidden'; };
  }  $('urlCopyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(d.videoUrl);
      setUrlStatus('直链已复制');
    } catch (_) { setUrlStatus('复制失败', true); }
  };
  $('urlOpenBtn').onclick = () => window.api.openPath(d.videoUrl);

  $('urlToViral').onclick = async () => {
    const plat = /douyin/i.test(d.videoUrl + (d.note || '')) || d.kind === 'douyin' ? 'douyin'
      : d.kind === 'bilibili' ? 'bilibili' : 'other';
    const r = await window.api.wbMutate({
      action: 'viral.add',
      payload: {
        title: d.title || '未命名',
        // 只存链接本身，别把整段分享文案塞进「原文链接」
        url: pickUrlFromText(state.urlInput),
        platform: plat,
        source: '链接提取',
      },
    });
    if (!r.ok) { setUrlStatus('存入失败：' + (r.error || ''), true); return; }

    setUrlStatus('已存入爆款库，正在后台抓取互动数据…');

    // 存完立刻自己去抓一次，省得用户还要跑一趟爆款库点刷新。
    // 抖音拿不到互动数，那就只更新标题，别让用户白等。
    // id 是 vt_1 / vt_2 递增的，取数字最大的那条就是刚加的（字符串排序会把 vt_9 排到 vt_10 前面）
    const num = (v) => parseInt(String(v.id).replace(/\D/g, ''), 10) || 0;
    const added = (r.state.virals || []).reduce((best, v) => (!best || num(v) > num(best) ? v : best), null);
    if (!added) return;

    const rf = await window.api.wbRefresh({ ids: [added.id] });
    if (rf && rf.ok && rf.state) wbUI.data = rf.state;
    if (rf && rf.ok) {
      setUrlStatus(rf.stats
        ? '已存入爆款库，互动数据已自动抓取'
        : (rf.skipped ? '已存入爆款库（抖音拿不到互动数，需手动填）' : '已存入爆款库，这个站点没给互动数'));
    } else {
      setUrlStatus('已存入爆款库，互动数据抓取失败，可去爆款库点刷新重试');
    }
  };
}

/* ------------------------------------------------------------------
 * 远程预览：解析出来的直链直接在舞台播放
 * 抖音是 DASH 分离流——video 只有画面、audio 只有声音，需要同步驱动。
 * ------------------------------------------------------------------ */
function streamSrc(u, headers) {
  const p = new URLSearchParams();
  p.set('u', u);
  if (headers && headers.Referer) p.set('r', headers.Referer);
  if (headers && headers['User-Agent']) p.set('ua', headers['User-Agent']);
  return 'stream://media?' + p.toString();
}

let dualBound = false;

function bindDualAudio() {
  if (dualBound) return;
  dualBound = true;
  const v = el.player;
  const a = el.playerAudio;

  // 两条流各自解码，靠时间戳对齐；偏差超过 300ms 才拉回，避免抖动
  const follow = () => {
    if (!a.src) return;
    if (Math.abs(a.currentTime - v.currentTime) > 0.3) a.currentTime = v.currentTime;
  };

  v.addEventListener('play', () => { follow(); a.play().catch(() => {}); });
  v.addEventListener('pause', () => a.pause());
  v.addEventListener('seeking', follow);
  v.addEventListener('seeked', follow);
  v.addEventListener('timeupdate', follow);
  v.addEventListener('ratechange', () => { a.playbackRate = v.playbackRate; });
  v.addEventListener('volumechange', () => { a.volume = v.volume; a.muted = v.muted; });
}

function clearRemoteAudio() {
  try {
    el.playerAudio.pause();
    el.playerAudio.removeAttribute('src');
    el.playerAudio.load();
  } catch (_) {}
}

async function playResolved(d) {
  if (!d || !d.videoUrl) return;
  bindDualAudio();

  const kindText = { browser: '页面截流', bilibili: 'B 站', douyin: '抖音', direct: '直链', custom: '解析服务', ytdlp: 'yt-dlp' }[d.kind] || '远程';

  el.stageEmpty.hidden = true;
  el.stageMedia.hidden = false;
  el.metaBar.hidden = false;

  // HLS：<video> 不认 m3u8，先用 ffmpeg 转成本地 mp4 再播
  if (d.hls) {
    el.player.removeAttribute('src');
    el.player.load();
    clearRemoteAudio();
    el.metaBar.innerHTML = '<span class="chip chip-live">远程预览</span>'
      + '<span class="chip">HLS 流 · 正在转封装，首次约 10~60 秒</span>'
      + `<span class="chip">来源 <b>${escapeHtml(kindText)}</b></span>`;
    setUrlStatus('HLS 流，正在转封装…');

    const r = await window.api.remux({ url: d.videoUrl, headers: d.headers, duration: d.duration });
    if (!r.ok) {
      setUrlStatus('预览失败：' + (r.error || '转封装失败'), true);
      el.metaBar.innerHTML = '<span class="chip chip-live">远程预览</span>'
        + '<span class="chip">HLS 转封装失败，可直接点「下载视频」</span>';
      return;
    }
    el.player.src = 'media://local/?p=' + encodeURIComponent(r.path);
    el.player.load();
    setUrlStatus(r.cached ? 'HLS 已转好，直接播放' : '转封装完成');
    el.metaBar.innerHTML = '<span class="chip chip-live">远程预览</span>'
      + '<span class="chip">HLS 已转封装</span>'
      + `<span class="chip">来源 <b>${escapeHtml(kindText)}</b></span>`;
    el.player.play().catch(() => { /* 需要用户点一下 */ });
    return;
  }

  el.player.src = streamSrc(d.videoUrl, d.headers);
  el.player.load();

  if (d.audioUrl) {
    el.playerAudio.src = streamSrc(d.audioUrl, d.headers);
    el.playerAudio.load();
  } else {
    clearRemoteAudio();
  }

  el.metaBar.innerHTML =
    '<span class="chip chip-live">远程预览</span>'
    + `<span class="chip">${d.audioUrl ? '音视频分离 · 已同步' : '单文件直连'}</span>`
    + `<span class="chip">来源 <b>${escapeHtml(kindText)}</b></span>`;

  el.player.play().catch(() => { /* 需要用户点一下播放 */ });

  // 视频元数据到位后容器尺寸才定，这时再滚一次才准
  const scrollToCard = () => {
    const box = $('urlResult');
    if (box) { try { box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {} }
  };
  el.player.addEventListener('loadedmetadata', scrollToCard, { once: true });
  setTimeout(scrollToCard, 700);
}

function safeName(s) {
  return String(s || '')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 60) || 'video';
}

async function downloadResolved() {
  const d = state.urlResult;
  if (!d) return;

  // 记住过目录就直接落地，没记住才弹一次对话框
  let out = state.urlOut;
  if (!out) {
    const t = await window.api.saveTo({ kind: 'video', name: safeName(d.title) + '.mp4' });
    if (!t.ok) return;
    out = t.path;
    await syncDirLabel('video');
  }

  const id = 'd' + (++state.taskSeq);
  const task = {
    id,
    name: splitPath(out).file,
    tool: '链接下载',
    percent: 0,
    speed: '',
    ok: null,
    error: '',
    out,
    kind: 'download',
  };
  state.tasks.unshift(task);
  paintTasks();

  const res = await window.api.downloadUrl({
    id,
    url: d.videoUrl,
    audioUrl: d.audioUrl || '',
    headers: d.headers,
    out,
    hls: !!d.hls,
    duration: d.duration || 0,
  });

  task.ok = res.ok;
  task.percent = 100;
  task.phase = '';
  task.speed = '';
  if (!res.ok) task.error = res.error || '下载失败';
  paintTasks();
}

/* ==================================================================
 * 文案提取
 * 填链接 → 解析文案 → 换页（步骤条 + 转圈）→ 字幕列表 → 复制 / 双语 / 下载
 * ================================================================== */

function showSubView(on) {
  const work = document.querySelector('.work');
  const stage = document.querySelector('.stage');
  if (work) work.hidden = on;
  if (stage) stage.hidden = on || state.tool === 'subtitle';
  const sv = $('subView');
  if (sv) sv.hidden = !on;
  if (on) {
    try { el.player.pause(); el.playerAudio.pause(); } catch (_) {}
    syncDirLabel('sub');
  }
}

const SUB_LANGS = [['zh', '中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['auto', '自动识别']];
const SUB_MODELS = [['tiny', 'tiny · 最快'], ['base', 'base · 较快'], ['small', 'small · 推荐'], ['medium', 'medium · 最准']];

function subState() {
  if (!state.sub) {
    state.sub = {
      id: '', title: '', segments: [], trans: null, bi: false,
      busy: false, done: false, lang: 'zh', percent: 0, error: '',
    };
  }
  return state.sub;
}

function renderSubtitleTool() {
  const file = state.files[0] || '';
  const name = file ? splitPath(file).file : '';

  el.form.innerHTML = `
    <div class="field">
      <div class="field-label">视频链接
        <span class="hint">抖音 / B站 / 媒体直链，也可直接用左侧已载入的文件</span>
      </div>
      <textarea id="subUrl" spellcheck="false"
        placeholder="粘贴视频链接，整段分享文案也可以…">${escapeHtml(state.urlInput || '')}</textarea>
    </div>
    <div class="urlactions">
      <button class="ghost" id="subPaste" type="button">从剪贴板粘贴</button>
      <button class="linkbtn" id="subUseFile" type="button"${file ? '' : ' disabled'}>${
        file ? '用「' + escapeHtml(name) + '」' : '未载入本地文件'}</button>
    </div>
    <div class="row c2">
      <div class="field">
        <div class="field-label">识别语言</div>
        <select id="subLang">${
          SUB_LANGS.map(([v, t]) => `<option value="${v}"${v === 'zh' ? ' selected' : ''}>${t}</option>`).join('')
        }</select>
      </div>
      <div class="field">
        <div class="field-label">模型</div>
        <select id="subModel">${
          SUB_MODELS.map(([v, t]) => `<option value="${v}"${v === 'small' ? ' selected' : ''}>${t}</option>`).join('')
        }</select>
      </div>
    </div>
    <div class="urlbtns">
      <button class="primary" id="subGo" type="button">解析文案</button>
      <span class="urlstatus" id="subTip"></span>
    </div>
    <div class="sub-envbox" id="subEnv">正在检查本机转录环境…</div>`;

  const ta = $('subUrl');
  ta.oninput = () => { state.urlInput = ta.value; };

  $('subPaste').onclick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) { ta.value = t; state.urlInput = t; }
    } catch (_) { setSubTip('无法读取剪贴板，请手动粘贴', true); }
  };

  $('subUseFile').onclick = () => {
    if (!file) return;
    ta.value = '';
    state.urlInput = '';
    setSubTip('将使用本地文件：' + name);
  };

  $('subGo').onclick = subStart;
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); subStart(); }
  });

  setFormFoot('sub', '字幕保存到');
  checkAsrEnv();
}

function setSubTip(msg, isErr) {
  const n = $('subTip');
  if (!n) return;
  n.textContent = msg || '';
  n.style.color = isErr ? 'var(--err)' : 'var(--dim)';
}

/** 环境自检：内置引擎优先，没有再看 Python */
async function checkAsrEnv() {
  const box = $('subEnv');
  if (!box) return;
  const e = await window.api.asrEnv();

  if (!e || !e.ok) {
    box.className = 'sub-envbox bad';
    box.innerHTML = '没有可用的转录引擎。请确认程序目录下有 <code>bin\\whisper</code> 和 '
      + '<code>models</code> 两个文件夹（里面分别是 whisper-cli.exe 与 ggml-*.bin）。';
    return;
  }

  box.className = 'sub-envbox';
  const models = (e.models || []).join(' / ') || '无';
  const engine = e.backend === 'cpp'
    ? 'whisper.cpp（内置 · 离线）'
    : escapeHtml(e.engine || 'openai-whisper');
  box.innerHTML = `转录引擎 <b>${engine}</b> · 可用模型 <b>${escapeHtml(models)}</b>`;

  // 下拉框跟着实际有的模型走，避免选了不存在的档位
  const sel = $('subModel');
  if (sel && e.backend === 'cpp' && (e.models || []).length) {
    const prev = sel.value;
    sel.innerHTML = e.models.map((m) => {
      const base = m.split('-')[0];
      return `<option value="${escapeHtml(base)}">${escapeHtml(m)}</option>`;
    }).join('');
    const keep = Array.from(sel.options).find((o) => o.value === prev);
    if (keep) sel.value = prev;
    else if (e.models.some((m) => m.startsWith('small'))) sel.value = 'small';
  }
}

/* ---------------- 视图：步骤条 / 进度 / 列表 ---------------- */

function setSubStep(n, st) {
  document.querySelectorAll('#subSteps li').forEach((li) => {
    const k = Number(li.dataset.step);
    if (!n) { li.removeAttribute('data-state'); return; }
    if (k < n) li.dataset.state = 'done';
    else if (k === n) li.dataset.state = st || 'active';
    else li.removeAttribute('data-state');
  });
}

function setSubBar(pct) {
  const b = $('subBar');
  if (b) b.style.width = Math.max(0, Math.min(100, pct)) + '%';
}

function setSubStatus(msg, isErr) {
  const n = $('subStatus');
  if (!n) return;
  n.textContent = msg || '';
  n.style.color = isErr ? 'var(--err)' : 'var(--dim)';
}

/** 结束后把步骤条收成一行摘要 */
function collapseSubProgress(on, fail) {
  const p = $('subProgress');
  if (!p) return;
  p.classList.toggle('done', !!on);
  p.classList.toggle('fail', !!fail);
}

function renderSubLoading(text) {
  const list = $('subList');
  const empty = $('subEmpty');
  const head = $('subListHead');
  if (empty) empty.hidden = true;
  if (head) head.hidden = true;
  if (list) list.innerHTML = `<div class="sub-loading"><div class="ring"></div>${escapeHtml(text || '正在提取文案…')}</div>`;
}

function renderSubEmpty(title, desc) {
  const list = $('subList');
  const empty = $('subEmpty');
  const head = $('subListHead');
  if (list) list.innerHTML = '';
  if (head) head.hidden = true;
  if (!empty) return;
  empty.hidden = false;
  empty.innerHTML = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" stroke="currentColor" stroke-width="1.4"/>
      <path d="M7 10h10M7 14h6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
    </svg><p>${escapeHtml(title || '点「解析文案」开始提取')}</p>${
    desc ? `<p class="sub-errdesc">${escapeHtml(desc)}</p>` : ''}`;
}

/** 时间轴：短于 1 小时用 mm:ss，超过就用 h:mm:ss */
function subClock(sec) {
  const t = Math.max(0, Math.round(sec));
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

/** 与 E:\字幕 样例一致的纯文本 */
function subTs(sec) {
  const ms = Math.round(sec * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor((ms % 3600000) / 60000))}:`
    + `${p(Math.floor((ms % 60000) / 1000))},${p(ms % 1000, 3)}`;
}

function subPlainText(s) {
  return s.segments.map((g, i) => {
    const head = `【${subTs(g.start)} - ${subTs(g.end)}】`;
    const en = s.bi && s.trans && s.trans[i] ? '\n' + String(s.trans[i].text || '').trim() : '';
    return `${head}\n${String(g.text || '').trim()}${en}`;
  }).join('\n\n') + '\n';
}

function renderSubList() {
  const s = subState();
  const list = $('subList');
  const empty = $('subEmpty');
  const head = $('subListHead');
  if (!list) return;

  if (!s.segments.length) { renderSubEmpty(); return; }

  if (empty) empty.hidden = true;
  if (head) head.hidden = false;
  const cnt = $('subCount');
  if (cnt) cnt.textContent = `${s.segments.length} 段 · ${(s.lang || 'zh').toUpperCase()}${s.bi ? ' · 双语' : ''}`;

  list.innerHTML = s.segments.map((g, i) => {
    const en = s.bi && s.trans && s.trans[i]
      ? `<span class="sub-en">${escapeHtml(String(s.trans[i].text || '').trim())}</span>` : '';
    return `<div class="sub-item">
        <span class="sub-time">${subClock(g.start)}</span>
        <span class="sub-dash"></span>
        <div class="sub-text">${escapeHtml(String(g.text || '').trim())}${en}</div>
      </div>`;
  }).join('');
  list.scrollTop = 0;
}

function renderSubActions() {
  const s = subState();
  const has = s.segments.length > 0;
  const set = (id, dis) => { const b = $(id); if (b) b.disabled = dis; };
  set('subCopy', !has);
  set('subDl', !has);
  set('subToViral', !has);
  set('subBi', !has || s.busy);
  const bi = $('subBi');
  if (bi) bi.classList.toggle('on', !!s.bi);
}

/* ---------------- 主流程 ---------------- */

async function subStart() {
  const s = subState();
  if (s.busy) return;

  const ta = $('subUrl');
  const link = ((ta && ta.value) || '').trim();
  const lang = ($('subLang') || {}).value || 'zh';
  const model = ($('subModel') || {}).value || 'small';
  const file = state.files[0] || '';

  if (!link && !file) { setSubTip('请先粘贴链接，或载入一个本地文件', true); return; }

  // 上一轮的临时音频可以清掉了
  if (s.id) window.api.asrDispose(s.id);

  s.id = 's' + Date.now().toString(36);
  s.segments = [];
  s.trans = null;
  s.bi = false;
  s.busy = true;
  s.done = false;
  s.error = '';
  s.lang = lang;
  s.segCount = 0;

  showSubView(true);
  collapseSubProgress(false);
  renderSubActions();
  setSubStep(1, 'active');
  setSubBar(0);
  setSubStatus('准备中…');
  renderSubLoading('正在准备视频…');
  paintSubHeader(link ? '链接' : (splitPath(file).file || '本地文件'), '准备中');

  // 顶栏右侧那行小字，开始时显示来源，完成后换成语言与段数
  let srcName = link ? '链接' : (splitPath(file).file || '本地文件');
  let srcKind = link ? '远程' : '本地文件';

  try {
    let src = file;
    let remote = false;
    let headers = null;

    if (link) {
      setSubStatus('解析链接…');
      const r = await window.api.resolveUrl(link);
      if (!r.ok) throw new Error(r.error || '链接解析失败');

      // 分离流优先取音轨：体积小一个数量级，转录结果完全一样
      src = r.data.audioUrl || r.data.videoUrl;
      headers = r.data.headers || null;
      remote = true;

      s.title = safeName(r.data.title || '字幕');
      srcName = r.data.title || '链接';
      srcKind = (r.data.kind === 'bilibili' ? 'B 站' : '远程') + (r.data.audioUrl ? ' · 仅取音轨' : '');
      paintSubHeader(srcName, srcKind);
    } else {
      s.title = safeName(splitPath(file).name || '字幕');
    }

    const res = await window.api.asrStart({ id: s.id, src, remote, headers, model, lang });
    if (!res.ok) throw new Error(res.error || '转录失败');

    s.segments = res.segments || [];
    s.busy = false;
    s.done = true;

    setSubStep(4, 'done');
    setSubBar(100);
    setSubStatus(`完成 · ${s.segments.length} 段 · ${(res.language || lang).toUpperCase()}`);
    collapseSubProgress(true);
    paintSubHeader(srcName, `${(res.language || lang).toUpperCase()} · ${s.segments.length} 段`);
    renderSubList();
    renderSubActions();
  } catch (e) {
    s.busy = false;
    s.error = e.message || String(e);
    setSubStep(0);
    setSubBar(0);
    setSubStatus(s.error, true);
    collapseSubProgress(true, true);
    paintSubHeader(srcName, '失败');
    renderSubEmpty('解析失败', s.error);
    renderSubActions();
  }
}

function paintSubHeader(name, kind) {
  const src = $('subSrc');
  if (src) { src.value = name || '原文'; src.title = name || ''; }
  const k = $('subKind');
  if (k) k.textContent = kind || '';
}

/** 主进程推上来的阶段 → 步骤条 + 进度条 */
function onAsrProgress(d) {
  const s = state.sub;
  if (!s || !s.id || d.id !== s.id || !s.busy) return;

  const step = {
    download: 1, prepare: 2, model: 3, 'download-model': 3,
    transcribe: 3, segment: 3, translate: 3, done: 4,
  }[d.phase] || 0;

  if (step && step < 4) setSubStep(step, 'active');
  if (d.phase === 'done') setSubStep(4, 'done');

  const p = typeof d.percent === 'number' ? d.percent : 0;

  if (d.phase === 'download') {
    s.percent = p * 0.12;
    setSubStatus(`下载视频 ${Math.round(p)}%`);
    renderSubLoading('正在把视频抓到本地…');
  } else if (d.phase === 'prepare') {
    s.percent = 12 + p * 0.13;
    setSubStatus('提取音轨…');
    renderSubLoading('正在提取音轨…');
  } else if (d.phase === 'download-model') {
    s.percent = 25 + p * 0.15;
    setSubStatus(`下载模型 ${Math.round(p)}%（仅首次）`);
    renderSubLoading('首次使用，正在下载识别模型…');
  } else if (d.phase === 'model') {
    s.percent = Math.max(s.percent, 40);
    setSubStatus('加载模型…');
    renderSubLoading('正在加载识别模型…');
  } else if (d.phase === 'transcribe') {
    s.percent = 40 + p * 0.6;
    setSubStatus(`转录中 ${Math.round(p)}%`);
    renderSubLoading('正在把语音转成文字…');
  } else if (d.phase === 'segment') {
    s.segCount = (s.segCount || 0) + 1;
    setSubStatus(`转录中 · 已识别 ${s.segCount} 段`);
  } else if (d.phase === 'translate') {
    setSubStatus(`翻译中 ${Math.round(p)}%`);
  } else if (d.phase === 'error') {
    setSubStatus(d.error || '转录失败', true);
    return;
  }

  setSubBar(s.percent);
}

/* ---------------- 复制 / 双语 / 下载 ---------------- */

/** 从整段分享文案里抠出真链接；抠不到就原样返回 */
function pickUrlFromText(text) {
  const s = String(text || '').trim();
  const m = s.match(/https?:\/\/[^\s"'<>，。、；！？）】」》]+/i);
  if (m) return m[0].replace(/[.,;)\]]+$/, '');
  const m2 = s.match(/(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}(?::\d+)?\/[^\s"'<>]*)/i);
  if (m2) return 'https://' + m2[1];
  return s;
}

async function subCopy() {
  const s = subState();
  if (!s.segments.length) return;
  try {
    await navigator.clipboard.writeText(subPlainText(s));
    setSubStatus(`已复制 ${s.segments.length} 段字幕${s.bi ? '（中英对照）' : ''}`);
  } catch (_) {
    setSubStatus('复制失败，请手动选中文本', true);
  }
}

/** 口播原文：去掉时间轴，一段一行——爆款库要的是能直接复刻的文案 */
function subBareText(s) {
  return s.segments
    .map((g) => String(g.text || '').trim())
    .filter(Boolean)
    .join('\n');
}

/** 文案提取的产物直接进爆款库，省掉「看视频打字」这一步 */
async function subToViral() {
  const s = subState();
  if (!s.segments.length) return;
  const link = (($('subUrl') || {}).value || '').trim();
  const name = (($('subSrc') || {}).value || s.title || '未命名').trim();
  const platform = /douyin|iesdouyin/i.test(link) ? 'douyin'
    : /xiaohongshu|xhslink/i.test(link) ? 'xhs'
      : /bilibili|b23\.tv/i.test(link) ? 'bilibili'
        : /weixin|channels/i.test(link) ? 'channels'
          : 'other';

  const r = await window.api.wbMutate({
    action: 'viral.add',
    payload: {
      title: name,
      url: link,
      platform,
      copyText: subBareText(s),
      source: '文案提取',
    },
  });

  if (r.ok) {
    if (wbUI.loaded) wbUI.data = r.state;
    setSubStatus(`已存入爆款库 · ${s.segments.length} 段文案`);
  } else {
    setSubStatus('存入失败：' + (r.error || ''), true);
  }
}

async function subToggleBi() {
  const s = subState();
  if (!s.segments.length || s.busy) return;

  if (s.bi) { s.bi = false; renderSubList(); renderSubActions(); setSubStatus('已切回原文'); return; }
  if (s.trans) { s.bi = true; renderSubList(); renderSubActions(); setSubStatus('已开启双语对照'); return; }

  const btn = $('subBi');
  if (btn) btn.disabled = true;
  setSubStatus('翻译中…');
  try {
    const r = await window.api.asrTranslate({ id: s.id });
    if (!r.ok) { setSubStatus(r.error || '翻译失败', true); return; }
    s.trans = r.segments || [];
    s.bi = true;
    renderSubList();
    setSubStatus('已生成英文对照');
  } catch (e) {
    setSubStatus(e.message || '翻译失败', true);
  } finally {
    if (btn) btn.disabled = false;
    renderSubActions();
  }
}

async function subDownload() {
  const s = subState();
  if (!s.segments.length) return;

  const name = (s.title || '字幕') + '.txt';
  const r = await window.api.asrSave({
    kind: 'sub', name, segments: s.segments, trans: s.bi ? s.trans : null,
  });

  if (!r.ok) {
    if (!r.canceled) setSubStatus('保存失败', true);
    return;
  }
  await syncDirLabel('sub');
  setSubStatus('已保存到 ' + r.path);
}

/* ---------------- 绑定（静态元素，初始化时挂一次） ---------------- */

function bindSubView() {
  const back = $('subBack');
  if (back) back.onclick = () => { showSubView(false); renderForm(); };
  if ($('subCopy')) $('subCopy').onclick = subCopy;
  if ($('subBi')) $('subBi').onclick = subToggleBi;
  if ($('subDl')) $('subDl').onclick = subDownload;
  if ($('subToViral')) $('subToViral').onclick = subToViral;
  if ($('subPickDir')) {
    $('subPickDir').onclick = async () => {
      const r = await window.api.pickDir('sub');
      if (r.ok) { await syncDirLabel('sub'); setSubStatus('字幕保存位置：' + r.dir); }
    };
  }
  renderSubActions();
}

function infoItem(k, v) {
  return `<div class="infoitem"><div class="ik">${k}</div><div class="iv">${escapeHtml(String(v))}</div></div>`;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderField(f) {
  const wrap = document.createElement('div');
  wrap.className = 'field';

  const label = document.createElement('div');
  label.className = 'field-label';
  label.innerHTML = escapeHtml(f.label) + (f.hint ? ` <span class="hint">${escapeHtml(f.hint)}</span>` : '');
  wrap.appendChild(label);

  const val = state.values[f.key];

  if (f.type === 'select') {
    const s = document.createElement('select');
    for (const o of f.options) {
      const op = document.createElement('option');
      op.value = o.v;
      op.textContent = o.t;
      if (String(val) === String(o.v)) op.selected = true;
      s.appendChild(op);
    }
    s.onchange = () => { state.values[f.key] = s.value; rerenderForm(); };
    wrap.appendChild(s);

  } else if (f.type === 'number') {
    const s = document.createElement('input');
    s.type = 'number';
    s.value = val ?? '';
    if (f.min !== undefined) s.min = f.min;
    if (f.max !== undefined) s.max = f.max;
    s.step = f.step || 1;
    s.oninput = () => { state.values[f.key] = s.value === '' ? '' : Number(s.value); };
    wrap.appendChild(s);

  } else if (f.type === 'text') {
    const s = document.createElement('input');
    s.type = 'text';
    s.value = val ?? '';
    s.placeholder = f.placeholder || '';
    s.oninput = () => { state.values[f.key] = s.value; };
    wrap.appendChild(s);

  } else if (f.type === 'range') {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.gap = '12px';
    const s = document.createElement('input');
    s.type = 'range';
    s.min = f.min; s.max = f.max; s.step = f.step || 1;
    s.value = val ?? f.min;
    const out = document.createElement('span');
    out.style.cssText = 'font-family:ui-monospace,monospace;font-size:12px;color:var(--muted);min-width:52px;text-align:right';
    out.textContent = (s.value) + (f.suffix ? ' ' + f.suffix : '');
    s.oninput = () => {
      state.values[f.key] = Number(s.value);
      out.textContent = s.value + (f.suffix ? ' ' + f.suffix : '');
    };
    row.appendChild(s);
    row.appendChild(out);
    wrap.appendChild(row);

  } else if (f.type === 'seg') {
    const seg = document.createElement('div');
    seg.className = 'seg';
    for (const o of f.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.t;
      b.className = String(val) === String(o.v) ? 'on' : '';
      b.onclick = () => { state.values[f.key] = o.v; rerenderForm(); };
      seg.appendChild(b);
    }
    wrap.appendChild(seg);

  } else if (f.type === 'check') {
    const lab = document.createElement('label');
    lab.className = 'check';
    lab.innerHTML = `<input type="checkbox" ${val ? 'checked' : ''}>
      <span class="box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4"
        stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg></span>
      <span>${escapeHtml(f.hint || '启用')}</span>`;
    lab.querySelector('input').onchange = (e) => { state.values[f.key] = e.target.checked; };
    wrap.appendChild(lab);

  } else if (f.type === 'timerange') {
    const cur = val || { start: 0, end: state.info ? state.info.duration : 0 };
    if (cur.end === 0 && state.info) cur.end = state.info.duration;
    state.values[f.key] = cur;

    const box = document.createElement('div');
    box.className = 'timerange';
    box.innerHTML = `
      <input type="number" id="trStart" value="${cur.start}" min="0" step="0.1" style="width:96px">
      <span class="tr-sep">→</span>
      <input type="number" id="trEnd" value="${cur.end}" min="0" step="0.1" style="width:96px">
      <span class="tr-sep" style="font-size:11.5px">秒 / 总 ${fmtDur(state.info ? state.info.duration : 0)}</span>
      <div class="tr-actions">
        <button class="linkbtn" id="trSetStart" type="button">起点取当前</button>
        <button class="linkbtn" id="trSetEnd" type="button">终点取当前</button>
      </div>`;
    wrap.appendChild(box);

    setTimeout(() => {
      const s = $('trStart');
      const e = $('trEnd');
      if (!s || !e) return;
      s.oninput = () => { cur.start = Number(s.value); };
      e.oninput = () => { cur.end = Number(e.value); };
      $('trSetStart').onclick = () => { cur.start = +(el.player.currentTime || 0).toFixed(2); s.value = cur.start; };
      $('trSetEnd').onclick = () => { cur.end = +(el.player.currentTime || 0).toFixed(2); e.value = cur.end; };
    }, 0);

  } else if (f.type === 'region') {
    const cur = val || { x: 0, y: 0, w: 0, h: 0 };
    state.values[f.key] = cur;
    const box = document.createElement('div');
    box.className = 'row c4';
    box.innerHTML = `
      <div><div class="field-label" style="font-size:11.5px">X</div><input type="number" id="rgX" value="${cur.x}" min="0" step="1"></div>
      <div><div class="field-label" style="font-size:11.5px">Y</div><input type="number" id="rgY" value="${cur.y}" min="0" step="1"></div>
      <div><div class="field-label" style="font-size:11.5px">宽</div><input type="number" id="rgW" value="${cur.w}" min="2" step="1"></div>
      <div><div class="field-label" style="font-size:11.5px">高</div><input type="number" id="rgH" value="${cur.h}" min="2" step="1"></div>`;
    wrap.appendChild(box);
    setTimeout(() => {
      const map = { rgX: 'x', rgY: 'y', rgW: 'w', rgH: 'h' };
      for (const [id, k] of Object.entries(map)) {
        const inp = $(id);
        if (!inp) continue;
        inp.oninput = () => { cur[k] = Number(inp.value); paintRegion(); };
      }
    }, 0);

  } else if (f.type === 'file') {
    const row = document.createElement('div');
    row.className = 'filerow';
    const name = document.createElement('span');
    name.className = 'fr-name';
    name.textContent = val ? splitPath(val).file : '未选择';
    const btn = document.createElement('button');
    btn.className = 'linkbtn';
    btn.type = 'button';
    btn.textContent = '选择';
    btn.onclick = async () => {
      const files = await window.api.openMedia(false);
      if (files.length) {
        state.values[f.key] = files[0];
        name.textContent = splitPath(files[0]).file;
      }
    };
    row.appendChild(name);
    row.appendChild(btn);
    wrap.appendChild(row);
  }

  return wrap;
}

function rerenderForm() {
  const scroll = el.form.scrollTop;
  renderForm();
  el.form.scrollTop = scroll;
}

/* ==================================================================
 * 区域框选
 * ================================================================== */
function updateRegionLayer() {
  const tool = TOOLS.find((t) => t.id === state.tool);
  const needRegion = tool && tool.fields.some((f) => f.type === 'region');
  const show = needRegion && state.info && state.info.video;
  el.regionLayer.hidden = !show;
  el.regionTip.hidden = !show;
  paintRegion();
}

function paintRegion() {
  const r = state.values.region;
  const info = state.info;
  if (!r || !info || !info.video || el.regionLayer.hidden) { el.regionBox.hidden = true; return; }
  if (r.w < 1 || r.h < 1) { el.regionBox.hidden = true; return; }

  const rect = el.player.getBoundingClientRect();
  const parent = el.stageMedia.getBoundingClientRect();
  const ox = rect.left - parent.left;
  const oy = rect.top - parent.top;
  const sx = rect.width / info.video.width;
  const sy = rect.height / info.video.height;

  el.regionBox.hidden = false;
  el.regionBox.style.left = (ox + r.x * sx) + 'px';
  el.regionBox.style.top = (oy + r.y * sy) + 'px';
  el.regionBox.style.width = (r.w * sx) + 'px';
  el.regionBox.style.height = (r.h * sy) + 'px';
}

let dragging = null;
el.regionLayer.addEventListener('mousedown', (e) => {
  const info = state.info;
  if (!info || !info.video) return;
  const rect = el.player.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;
  dragging = { x0: e.clientX, y0: e.clientY, rect };
  e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  const { x0, y0, rect } = dragging;
  const info = state.info;
  const sx = info.video.width / rect.width;
  const sy = info.video.height / rect.height;
  const x = Math.min(x0, e.clientX);
  const y = Math.min(y0, e.clientY);
  const w = Math.abs(e.clientX - x0);
  const h = Math.abs(e.clientY - y0);
  const r = state.values.region || { x: 0, y: 0, w: 0, h: 0 };
  r.x = Math.max(0, Math.round((x - rect.left) * sx));
  r.y = Math.max(0, Math.round((y - rect.top) * sy));
  r.w = Math.min(Math.round(w * sx), info.video.width - r.x);
  r.h = Math.min(Math.round(h * sy), info.video.height - r.y);
  state.values.region = r;
  paintRegion();
  const set = (id, v) => { const n = $(id); if (n) n.value = v; };
  set('rgX', r.x); set('rgY', r.y); set('rgW', r.w); set('rgH', r.h);
});
window.addEventListener('mouseup', () => { dragging = null; });

/* ==================================================================
 * 文件载入
 * ================================================================== */
async function loadFiles(paths) {
  if (!paths || !paths.length) return;
  state.files = paths;
  const first = paths[0];

  const r = await window.api.probe(first);
  if (!r.ok) {
    state.info = null;
    alert('无法解析该文件：\n' + r.error);
    return;
  }
  state.info = r.data;

  el.fileCard.classList.add('hasfile');
  el.fileCard.querySelector('.fc-title').textContent =
    paths.length > 1 ? `${paths.length} 个文件已载入` : splitPath(first).file;
  el.fileCard.querySelector('.fc-hint').textContent =
    paths.length > 1 ? '批量处理，参数对全部文件生效' : fmtSize(r.data.size) + ' · ' + fmtDur(r.data.duration);

  el.stageEmpty.hidden = true;
  el.stageMedia.hidden = false;
  clearRemoteAudio();
  el.player.src = 'media://local/?p=' + encodeURIComponent(first);
  el.player.load();

  renderMeta(r.data);
  el.metaBar.hidden = false;

  renderForm();
  updateRegionLayer();
  updateRunBtn();
}

function renderMeta(i) {
  const chips = [];
  chips.push(`<span class="chip">时长 <b>${fmtDur(i.duration)}</b></span>`);
  chips.push(`<span class="chip">体积 <b>${fmtSize(i.size)}</b></span>`);
  if (i.video) {
    chips.push(`<span class="chip">画面 <b>${i.video.width}×${i.video.height}</b></span>`);
    chips.push(`<span class="chip">编码 <b>${i.video.codec}</b></span>`);
    if (i.video.fps) chips.push(`<span class="chip">帧率 <b>${i.video.fps.toFixed(2)}</b></span>`);
  }
  if (i.audio) chips.push(`<span class="chip">音轨 <b>${i.audio.codec} ${i.audio.sampleRate}Hz</b></span>`);
  else chips.push('<span class="chip">无音轨</span>');
  el.metaBar.innerHTML = chips.join('');
}

/* ==================================================================
 * 输出路径
 * ================================================================== */
function renderOutPath() {
  el.outPath.textContent = state.outDir || '与源文件同目录';
  el.outPath.title = state.outDir || '';
}

function targetPath(file, suffix, ext) {
  const { dir, base } = splitPath(file);
  const target = state.outDir || dir;
  return joinPath(target, `${base}${suffix}.${ext}`);
}

/* ==================================================================
 * 执行
 * ================================================================== */
function updateRunBtn() {
  const tool = TOOLS.find((t) => t.id === state.tool);
  const custom = !!(tool && tool.custom);
  el.runbar.hidden = custom;
  if (custom) return;
  const runnable = state.files.length && !state.running;
  el.runBtn.disabled = !runnable;
  el.runLabel.textContent = state.running ? '处理中…' : '开始处理';
  el.runBtn.classList.toggle('busy', state.running);
}

async function run() {
  const tool = TOOLS.find((t) => t.id === state.tool);
  if (!tool || tool.custom || state.running) return;

  if (!state.files.length) return;

  if (state.files.length > 1) {
    const ok = confirm(`将对 ${state.files.length} 个文件依次执行「${tool.name}」，继续？`);
    if (!ok) return;
  }

  state.running = true;
  updateRunBtn();

  for (const file of state.files) {
    const r = state.files.length > 1 ? await window.api.probe(file) : { ok: true, data: state.info };
    if (!r.ok) {
      addTask({ name: splitPath(file).file, ok: false, error: '无法解析文件' });
      continue;
    }
    await runOne(tool, file, r.data);
  }

  state.running = false;
  updateRunBtn();
}

async function runOne(tool, file, info) {
  let plan;
  try {
    plan = tool.build({ file, values: state.values, info, outDir: state.outDir });
  } catch (e) {
    addTask({ name: splitPath(file).file, ok: false, error: e.message });
    return;
  }

  const out = targetPath(file, plan.suffix, plan.ext);
  const args = [
    '-hide_banner', '-nostats', '-y', '-progress', 'pipe:1',
    ...(plan.pre || []),
    '-i', file,
    ...plan.args,
    ...(plan.qualityArgs || []),
    out,
  ];

  const id = 't' + (++state.taskSeq);
  const task = {
    id,
    name: `${splitPath(file).base}${plan.suffix}.${plan.ext}`,
    tool: tool.name,
    percent: 0,
    speed: '',
    ok: null,
    error: '',
    out,
  };
  state.tasks.unshift(task);
  paintTasks();

  const duration = plan.expect || info.duration || 0;
  const res = await window.api.run({ id, args, duration });

  task.ok = res.ok;
  task.percent = 100;
  if (!res.ok) task.error = res.error || ('ffmpeg 退出码 ' + res.code);
  paintTasks();
}

/* ==================================================================
 * 任务坞
 * ================================================================== */
function addTask({ name, ok, error }) {
  const t = {
    id: 'x' + (++state.taskSeq), name, tool: state.tool, percent: 100,
    ok, error, out: null, speed: '',
  };
  state.tasks.unshift(t);
  paintTasks();
}

function paintTasks() {
  el.dockCount.textContent = state.tasks.length;
  el.dockEmpty.hidden = state.tasks.length > 0;

  // 无任务时自动收起，首次产生任务时展开
  const empty = state.tasks.length === 0;
  el.dock.classList.toggle('collapsed', empty);
  $('dockToggle').textContent = empty ? '▴' : '▾';

  el.taskList.innerHTML = '';
  for (const t of state.tasks) {
    const d = document.createElement('div');
    d.className = 'task' + (t.ok === true ? ' done' : t.ok === false ? ' fail' : '');
    d.dataset.id = t.id;
    d.innerHTML = `
      <div class="task-name">${escapeHtml(t.name)}</div>
      <div class="task-actions">
        ${t.ok === false ? '<button class="tbtn danger" data-act="err">详情</button>' : ''}
        ${t.ok === true && t.kind === 'download' ? '<button class="tbtn" data-act="load">载入编辑</button>' : ''}
        ${t.ok === true ? '<button class="tbtn" data-act="reveal">打开位置</button>' : ''}
        ${t.ok === null ? '<button class="tbtn danger" data-act="cancel">取消</button>' : ''}
      </div>
      <div class="task-meta">
        <span>${escapeHtml(t.tool || '')}</span>
        <span data-role="phase">${escapeHtml(t.phase || '')}</span>
        <span data-role="pct">${t.percent ? t.percent.toFixed(0) + '%' : ''}</span>
        <span data-role="spd">${t.speed || ''}</span>
      </div>
      <div class="task-bar"><i style="width:${t.percent || 0}%"></i></div>`;
    el.taskList.appendChild(d);

    d.querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = () => {
        const act = b.dataset.act;
        if (act === 'reveal' && t.out) window.api.reveal(t.out);
        if (act === 'load' && t.out) loadFiles([t.out]);
        if (act === 'cancel') window.api.cancel(t.id);
        if (act === 'err') alert(t.error || '未知错误');
      };
    });
  }
}

function paintTask(t) {
  const d = el.taskList.querySelector(`[data-id="${t.id}"]`);
  if (!d) return;
  const pct = d.querySelector('[data-role="pct"]');
  const spd = d.querySelector('[data-role="spd"]');
  const ph = d.querySelector('[data-role="phase"]');
  const bar = d.querySelector('.task-bar i');
  if (pct) pct.textContent = (t.percent || 0).toFixed(0) + '%';
  if (spd) spd.textContent = t.speed || '';
  if (ph) ph.textContent = t.phase || '';
  if (bar) bar.style.width = (t.percent || 0) + '%';
}

/* ==================================================================
 * 内容工作台
 * 数据在「文档\内容工作台\」，state.json 是唯一数据源，Markdown 只是镜像
 * ================================================================== */
const wbUI = { loaded: false, root: '', data: null, platforms: [], stages: [], sel: null, edit: null };

async function ensureWb() {
  if (wbUI.loaded) return;
  const r = await window.api.wbState();
  wbUI.root = r.root;
  wbUI.data = r.state;
  wbUI.platforms = r.platforms || [];
  wbUI.stages = r.stages || [];
  wbUI.loaded = true;
}

async function wbMutate(action, payload) {
  const r = await window.api.wbMutate({ action, payload });
  if (!r.ok) { wbToast(r.error || '操作失败', true); return r; }
  wbUI.data = r.state;
  renderForm();
  return r;
}

const platName = (id) => (wbUI.platforms.find((p) => p.id === id) || {}).name || id || '—';

function wbBar() {
  return `<div class="wb-bar">
    <span class="wb-root" title="${escapeHtml(wbUI.root)}">${escapeHtml(wbUI.root)}</span>
    <button class="linkbtn" id="wbOpenDir" type="button">打开文件夹</button>
    <button class="linkbtn" id="wbPickDir" type="button">更换位置</button>
  </div>`;
}

function wbBindBar() {
  const o = $('wbOpenDir');
  if (o) o.onclick = () => window.api.wbOpen();
  const p = $('wbPickDir');
  if (p) p.onclick = async () => {
    const r = await window.api.wbPick();
    if (r.ok) { wbUI.root = r.root; wbUI.data = r.state; renderForm(); }
  };
}

async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * 自绘确认框。
 * 不用 window.confirm：原生对话框会阻塞渲染进程，而且深色界面里弹一块浅色很难看。
 */
function wbConfirm(msg) {
  return new Promise((resolve) => {
    const mask = document.createElement('div');
    mask.className = 'wb-mask';
    mask.innerHTML = `
      <div class="wb-dialog" role="dialog" aria-modal="true">
        <div class="wb-dialog-msg"></div>
        <div class="wb-dialog-acts">
          <button class="ghost" data-no type="button">取消</button>
          <button class="primary" data-yes type="button">确定</button>
        </div>
      </div>`;
    mask.querySelector('.wb-dialog-msg').textContent = msg;

    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      mask.remove();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter') close(true);
    };

    mask.querySelector('[data-no]').onclick = () => close(false);
    mask.querySelector('[data-yes]').onclick = () => close(true);
    mask.onclick = (e) => { if (e.target === mask) close(false); };
    document.addEventListener('keydown', onKey);

    document.body.appendChild(mask);
    mask.querySelector('[data-yes]').focus();
  });
}

/** 桌面端别用 alert：会阻塞渲染进程，也不好接自动化 */
function wbToast(msg, isErr) {  let t = document.getElementById('wbToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'wbToast';
    t.className = 'wb-toast';
    document.body.appendChild(t);
  }
  t.textContent = msg || '';
  t.classList.toggle('err', !!isErr);
  t.classList.add('on');
  clearTimeout(t._tm);
  t._tm = setTimeout(() => t.classList.remove('on'), 2600);
}

function renderWorkbench(tool) {
  if (!wbUI.loaded) {
    el.form.innerHTML = '<div class="empty-hint">正在打开内容工作台…</div>';
    ensureWb().then(() => { if (state.tool === tool.id) renderForm(); });
    return;
  }
  if (tool.id === 'wb-viral') renderWbViral();
  else if (tool.id === 'wb-material') renderWbMaterial();
  else if (tool.id === 'wb-bench') renderWbBench();
  else renderWbReview();
}

/* ---------------- 爆款库 ---------------- */
function renderWbViral() {
  const d = wbUI.data;
  const sel = wbUI.sel ? d.virals.find((v) => v.id === wbUI.sel) : null;
  if (sel) { renderViralDetail(sel); return; }

  const done = d.virals.filter((v) => v.status === '已拆解').length;
  // 用 div 而不是 button：里面还要放一个删除按钮，button 套 button 是非法结构
  const cards = d.virals.map((v) => `
    <div class="wb-card" data-id="${v.id}" role="button" tabindex="0">
      <div class="wb-card-top">
        <span class="wb-title">${escapeHtml(v.title)}</span>
        <span class="wb-badge">${escapeHtml(platName(v.platform))}</span>
      </div>
      <div class="wb-meta">
        赞 ${v.like || 0} · 评 ${v.comment || 0} · 藏 ${v.collect || 0}
        <span class="wb-dot"></span>
        ${v.status === '已拆解' ? '已拆解' : '待拆解'}
        ${v.copyText ? `<span class="wb-dot"></span>${String(v.copyText).replace(/\s/g, '').length} 字` : ''}
      </div>
      <button class="wb-del" data-del="${v.id}" type="button" title="删除这条" aria-label="删除">✕</button>
    </div>`).join('');

  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="primary" id="wbAdd" type="button">新增爆款</button>
      <button class="ghost" id="wbRefreshAll" type="button">刷新数据</button>
      <span class="urlhint">共 ${d.virals.length} 条 · 已拆解 ${done} 条</span>
    </div>
    <div class="wb-refresh" id="wbRefreshBar" hidden></div>
    <div class="wb-list">${cards || '<div class="empty-hint">还没有爆款。点「新增爆款」，或者在「文案提取」出结果后一键存入。</div>'}</div>`;

  wbBindBar();
  $('wbAdd').onclick = () => { wbUI.sel = null; wbUI.edit = {}; renderViralEditor(null); };
  $('wbRefreshAll').onclick = async () => {
    const btn = $('wbRefreshAll');
    const bar = $('wbRefreshBar');
    btn.disabled = true;
    btn.textContent = '刷新中…';
    if (bar) { bar.hidden = false; bar.textContent = '准备中…'; }

    const r = await window.api.wbRefresh({});
    if (r.ok) {
      wbUI.data = r.state;
      const parts = [];
      if (r.stats) parts.push(`${r.stats} 条更新了互动数`);
      else if (r.refreshed) parts.push(`${r.refreshed} 条只更新了标题`);
      if (r.skipped) parts.push(`${r.skipped} 条抖音已跳过（拿不到互动数）`);
      if (r.failed) parts.push(`${r.failed} 条失败`);
      wbToast(parts.join('，') || '没有可刷新的条目');
    } else {
      wbToast(r.error || '刷新失败', true);
    }
    renderForm();
  };

  el.form.querySelectorAll('.wb-card').forEach((c) => {
    c.onclick = () => { wbUI.sel = c.dataset.id; renderForm(); };
    c.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wbUI.sel = c.dataset.id; renderForm(); }
    };
  });

  // 删除：先确认，再连同 md 镜像一起清掉
  el.form.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();          // 别顺带打开详情
      const id = b.dataset.del;
      const v = wbUI.data.virals.find((x) => x.id === id);
      if (!v) return;
      const ok = await wbConfirm(`删除「${String(v.title).slice(0, 24)}」？\n对应的 md 文件也会一起删掉，不能撤销。`);
      if (!ok) return;
      b.disabled = true;
      const r = await window.api.wbMutate({ action: 'viral.remove', payload: { id } });
      if (r.ok) {
        wbUI.data = r.state;
        if (wbUI.sel === id) wbUI.sel = null;
        wbToast('已删除');
        renderForm();
      } else {
        b.disabled = false;
        wbToast(r.error || '删除失败', true);
      }
    };
  });

  // 进页面时如果有一批数据过期了，后台悄悄刷，不挡着看列表
  autoRefreshVirals();
}

let lastAutoRefresh = 0;

function autoRefreshVirals() {
  if (Date.now() - lastAutoRefresh < 10 * 60 * 1000) return;   // 10 分钟内不重复
  lastAutoRefresh = Date.now();

  window.api.wbRefresh({ auto: true, staleHours: 6 }).then((r) => {
    if (!r || !r.ok || r.nothing) return;
    wbUI.data = r.state;
    // 只在列表还停在原地时重绘，别把用户已经打开的详情页顶掉
    if (!wbUI.sel) renderForm();
    const parts = [];
    if (r.stats) parts.push(`${r.stats} 条更新了互动数`);
    if (r.skipped) parts.push(`${r.skipped} 条抖音已跳过`);
    if (parts.length) wbToast('后台刷新：' + parts.join('，'));
  }).catch(() => { /* 自动刷新失败不打扰用户 */ });
}

/** 一键拆解的阶段提示 */
function onWbAuto(d) {
  const bar = document.getElementById('wbAutoStatus');
  if (!bar) return;
  bar.hidden = false;
  bar.classList.remove('err');
  bar.textContent = d.label || d.stage || '';
}

/** 刷新进度：全局监听，按当前视图里有没有进度条决定要不要显示 */
function onWbRefresh(d) {
  const bar = document.getElementById('wbRefreshBar');
  if (!bar) return;
  bar.hidden = false;
  const idx = d.index || 0;
  if (d.phase === 'ok') bar.textContent = `已刷新 ${idx}/${d.total}：${d.title}`;
  else if (d.phase === 'fail') bar.textContent = `失败 ${idx}/${d.total}：${d.title} · ${d.error}`;
  else bar.textContent = `正在刷新 ${idx}/${d.total}：${d.title}`;
}

/* ---------------- 爆款详情内嵌播放器 ---------------- */

let inlineVid = null;   // { v, a }

/** 换页/重绘前必须停掉，否则隐藏的音频轨会继续响 */
function stopInlineVideo() {
  if (!inlineVid) return;
  const { v, a } = inlineVid;
  inlineVid = null;
  for (const el2 of [v, a]) {
    if (!el2) continue;
    try { el2.pause(); el2.removeAttribute('src'); el2.load(); } catch (_) { /* 已卸载 */ }
  }
}

/**
 * 详情页里直接看这条视频，省得跳回「链接提取」再解析一遍。
 * 抖音这类只给分离流的站点，视频轨和音频轨各自解码，靠时间戳对齐。
 */
async function loadViralVideo(v) {
  const box = $('wbVidBox');
  const hint = $('wbVidHint');
  if (!box) return;

  stopInlineVideo();
  box.innerHTML = '<div class="wb-vidmsg">解析中…</div>';
  if (hint) hint.textContent = '正在解析链接…';

  const r = await window.api.resolveUrl(v.url);
  if (!r || !r.ok) {
    box.innerHTML = `<div class="wb-vidmsg err">${escapeHtml((r && r.error) || '解析失败')}</div>`;
    if (hint) hint.textContent = '解析失败，可点上方「刷新数据」确认链接是否还有效';
    return;
  }

  const d = r.data || {};
  const video = document.createElement('video');
  video.className = 'wb-video';
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';

  const audio = document.createElement('video');   // 纯音频轨，隐藏，只用来出声
  audio.className = 'wb-vidaudio';
  audio.hidden = true;

  box.innerHTML = '';
  box.appendChild(video);
  box.appendChild(audio);

  // HLS：<video> 不认 m3u8，先让主进程用 ffmpeg 转成本地 mp4
  if (d.hls) {
    const t0 = Date.now();
    const mins = d.duration ? Math.round(d.duration / 60) : 0;
    // 长视频转封装要几十秒到两分钟，不给计时会像卡死
    const timer = setInterval(() => {
      if (!document.body.contains(video)) { clearInterval(timer); return; }
      const s = Math.round((Date.now() - t0) / 1000);
      if (hint) {
        hint.textContent = `HLS 流，正在转封装… ${s}s`
          + (mins ? `（这条 ${mins} 分钟，首次要等一会儿）` : '（首次较慢，同链接之后秒开）');
      }
    }, 1000);

    const rm = await window.api.remux({ url: d.videoUrl, headers: d.headers, duration: d.duration });
    clearInterval(timer);
    if (!rm || !rm.ok) {
      box.innerHTML = `<div class="wb-vidmsg err">${escapeHtml((rm && rm.error) || '转封装失败')}</div>`;
      if (hint) hint.textContent = 'HLS 转封装失败';
      return;
    }
    video.src = 'media://local/?p=' + encodeURIComponent(rm.path);
    if (hint) hint.textContent = rm.cached ? 'HLS 已缓存，直接播放' : '转封装完成';
  } else {
    video.src = streamSrc(d.videoUrl, d.headers);
    if (d.audioUrl) audio.src = streamSrc(d.audioUrl, d.headers);
    if (hint) hint.textContent = d.audioUrl ? '音视频分离，已同步' : '单文件直连';
  }

  // 两条流对齐：偏差超 300ms 才拉回，避免来回抖
  const follow = () => {
    if (!audio.src) return;
    if (Math.abs(audio.currentTime - video.currentTime) > 0.3) audio.currentTime = video.currentTime;
  };
  video.addEventListener('play', () => { follow(); audio.play().catch(() => {}); });
  video.addEventListener('pause', () => audio.pause());
  video.addEventListener('seeking', follow);
  video.addEventListener('seeked', follow);
  video.addEventListener('timeupdate', follow);
  video.addEventListener('ratechange', () => { audio.playbackRate = video.playbackRate; });
  video.addEventListener('volumechange', () => { audio.volume = video.volume; audio.muted = video.muted; });

  inlineVid = { v: video, a: audio };
  video.play().catch(() => { /* 自动播放被拦就让用户点 */ });
}

function renderViralDetail(v) {
  const drafts = wbUI.data.drafts.filter((x) => x.viralId === v.id);
  const d = v.decompose || {};
  const field = (key, label, rows) => `
    <div class="field">
      <div class="field-label">${label}</div>
      <textarea data-dec="${key}" rows="${rows || 3}" spellcheck="false">${escapeHtml(d[key] || '')}</textarea>
    </div>`;

  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="linkbtn" id="wbBack" type="button">← 返回列表</button>
      <span class="urlhint">${escapeHtml(v.id)} · ${escapeHtml(platName(v.platform))}</span>
    </div>

    <div class="field">
      <div class="field-label">标题</div>
      <input id="vTitle" type="text" value="${escapeHtml(v.title)}" spellcheck="false">
    </div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">作者</div>
        <input id="vAuthor" type="text" value="${escapeHtml(v.author || '')}" spellcheck="false"></div>
      <div class="field"><div class="field-label">原文链接</div>
        <input id="vUrl" type="text" value="${escapeHtml(v.url || '')}" spellcheck="false"></div>
    </div>
    <div class="wb-sec">
      <div class="wb-sec-head">
        <span>视频预览</span>
        <span class="urlhint" id="wbVidHint">${v.url ? '点播放会现场解析链接（抖音约 5 秒）' : '这条没填原文链接，没法播放'}</span>
      </div>
      <div class="wb-videobox" id="wbVidBox">
        ${v.url ? `<button class="wb-vidplay" id="wbVidPlay" type="button">▶ 加载并播放</button>`
    : '<div class="wb-vidmsg">没有链接</div>'}
      </div>
    </div>

    <div class="wb-grid4">
      <div class="field"><div class="field-label">点赞</div>
        <input id="vLike" type="number" value="${v.like || 0}"></div>
      <div class="field"><div class="field-label">评论</div>
        <input id="vComment" type="number" value="${v.comment || 0}"></div>
      <div class="field"><div class="field-label">收藏</div>
        <input id="vCollect" type="number" value="${v.collect || 0}"></div>
      <div class="field"><div class="field-label">转发</div>
        <input id="vShare" type="number" value="${v.share || 0}"></div>
    </div>

    <div class="field">
      <div class="field-label">口播原文
        <span class="hint">一字不改；开头第一句必须是原样的钩子</span>
      </div>
      <textarea id="vText" rows="10" spellcheck="false">${escapeHtml(v.copyText || '')}</textarea>
    </div>

    <div class="wb-actions">
      <button class="ghost" id="wbSaveV" type="button">保存</button>
      <button class="ghost" id="wbAutoDec" type="button">一键拆解</button>
      <button class="ghost" id="wbRefreshOne" type="button">刷新数据</button>
      <button class="ghost" id="wbCopyDec" type="button">复制拆解提示词</button>
      <button class="ghost" id="wbCopyRep" type="button">复制复刻提示词</button>
      <button class="ghost" id="wbToMat" type="button">存为素材</button>
      <button class="linkbtn danger" id="wbDelV" type="button">删除</button>
    </div>
    <div class="wb-refresh" id="wbAutoStatus" hidden></div>
    ${v.refreshedAt ? `<div class="urlhint">数据更新于 ${escapeHtml(String(v.refreshedAt).slice(0, 16).replace('T', ' '))}${v.views ? ` · 播放 ${v.views}` : ''}</div>` : ''}
    ${v.refreshError ? `<div class="wb-refresh err">刷新提示：${escapeHtml(v.refreshError)}</div>` : ''}

    <div class="wb-sec">
      <div class="wb-sec-head">
        <span>五段拆解</span>
        <span class="urlhint">${v.status === '已拆解'
    ? `由 ${escapeHtml(v.decomposeModel || 'AI')} 生成${v.decomposedAt ? ` · ${escapeHtml(String(v.decomposedAt).slice(0, 16).replace('T', ' '))}` : ''}`
    : '把 AI 的输出按 ①~⑤ 粘到对应框里'}</span>
      </div>
      ${field('conclusion', '① 一句话结论', 3)}
      ${field('audience', '② 人群洞察', 4)}
      ${field('scene', '③ 触发场景', 4)}
      ${field('framework', '④ 内容框架', 8)}
      ${field('style', '⑤ 表达特征 + 复刻要点', 6)}
      <div class="wb-actions">
        <button class="ghost" id="wbSaveDec" type="button">保存拆解</button>
      </div>
    </div>

    <div class="wb-sec">
      <div class="wb-sec-head"><span>复刻稿</span><span class="urlhint">${drafts.length} 篇</span></div>
      ${drafts.map((r) => `
        <div class="wb-row">
          <span class="wb-row-title">${escapeHtml(r.title)}</span>
          <span class="wb-meta">${r.chars || 0} 字 · 相似度 ${r.ratio || 0}%</span>
          <button class="linkbtn" data-copy="${r.id}" type="button">复制</button>
          <button class="linkbtn danger" data-del="${r.id}" type="button">删除</button>
        </div>`).join('') || '<div class="empty-hint">还没有复刻稿。点「复制复刻提示词」交给 AI，再把成稿贴进来。</div>'}
      <div class="field"><div class="field-label">这次的角度<span class="hint">复刻提示词会带上它</span></div>
        <input id="wbAngle" type="text" spellcheck="false" placeholder="我想讲的主题 / 我的经历"></div>
      <div class="field"><div class="field-label">成稿标题</div>
        <input id="wbDraftTitle" type="text" spellcheck="false" value="${escapeHtml(v.title)} · 复刻"></div>
      <div class="field"><div class="field-label">把 AI 的成稿贴进来</div>
        <textarea id="wbDraftText" rows="6" spellcheck="false"></textarea></div>
      <div class="wb-actions">
        <button class="ghost" id="wbAddDraft" type="button">存为复刻稿</button>
      </div>
    </div>`;

  wbBindBar();
  $('wbBack').onclick = () => { wbUI.sel = null; renderForm(); };

  const collectPatch = () => ({
    title: $('vTitle').value.trim() || '未命名',
    author: $('vAuthor').value.trim(),
    url: $('vUrl').value.trim(),
    like: Number($('vLike').value) || 0,
    comment: Number($('vComment').value) || 0,
    collect: Number($('vCollect').value) || 0,
    share: Number($('vShare').value) || 0,
    copyText: $('vText').value,
  });

  $('wbSaveV').onclick = () => wbMutate('viral.update', { id: v.id, patch: collectPatch() });

  if ($('wbVidPlay')) $('wbVidPlay').onclick = () => loadViralVideo(v);

  $('wbAutoDec').onclick = async () => {
    const btn = $('wbAutoDec');
    const bar = $('wbAutoStatus');
    btn.disabled = true;
    btn.textContent = '拆解中…';
    if (bar) { bar.hidden = false; bar.classList.remove('err'); bar.textContent = '准备中…'; }

    // 先把当前编辑框里的内容存一下，否则自动提取会覆盖用户刚改的标题
    await window.api.wbMutate({ action: 'viral.update', payload: { id: v.id, patch: collectPatch() } });

    const r = await window.api.wbAutoDecompose({ viralId: v.id });
    btn.disabled = false;
    btn.textContent = '一键拆解';

    if (r.ok) {
      wbUI.data = r.state;
      renderForm();

      const miss = r.missing || [];
      if (miss.length) {
        // 只填到一半：把原始输出塞进剪贴板，用户可以直接手动补
        const copied = await copyText(r.raw || '');
        const names = { conclusion: '①', audience: '②', scene: '③', framework: '④', style: '⑤' };
        const which = miss.map((k) => names[k] || k).join(' ');
        wbToast(
          `只填了 ${r.filled}/5 段，缺 ${which}${r.truncated ? '（模型输出被截断）' : ''}。`
          + (copied ? '原始输出已复制，可手动补。' : ''),
          true,
        );
        const bar = $('wbAutoStatus');
        if (bar) {
          bar.hidden = false;
          bar.classList.add('err');
          bar.textContent = `缺 ${which}：${r.truncated
            ? '模型输出被 max_tokens 截断了，换个大模型或把文案拆短一点再试'
            : '模型没按 ①~⑤ 输出，原始回复已复制到剪贴板，可以直接粘贴到对应框'}`;
        }
      } else {
        wbToast(`已自动填入 5/5 段 · ${r.model || 'AI'}`);
      }
    } else {
      if (bar) { bar.hidden = false; bar.classList.add('err'); bar.textContent = r.error; }
      wbToast('拆解失败，看下方提示', true);
    }
  };

  $('wbRefreshOne').onclick = async () => {
    const btn = $('wbRefreshOne');
    btn.disabled = true;
    btn.textContent = '刷新中…';
    const r = await window.api.wbRefresh({ ids: [v.id] });
    if (r.ok) {
      wbUI.data = r.state;
      wbToast(r.stats ? '已拿到最新互动数据'
        : (r.skipped ? '抖音拿不到互动数，请手动填一次'
          : (r.failed ? '刷新失败，看下方提示' : '这个站点没给互动数')));
      renderForm();
    } else {
      btn.disabled = false;
      btn.textContent = '刷新数据';
      wbToast(r.error || '刷新失败', true);
    }
  };

  $('wbCopyDec').onclick = async () => {
    const r = await window.api.wbPrompt({ kind: 'decompose', viralId: v.id });
    if (!r.ok) { wbToast(r.error, true); return; }
    wbToast(await copyText(r.text) ? '拆解提示词已复制，粘给 AI 即可' : '复制失败，请手动选择文本');
  };

  $('wbCopyRep').onclick = async () => {
    const angle = ($('wbAngle') || {}).value || '';
    const r = await window.api.wbPrompt({ kind: 'replicate', viralId: v.id, angle });
    if (!r.ok) { wbToast(r.error, true); return; }
    wbToast(await copyText(r.text) ? '复刻提示词已复制' : '复制失败，请手动选择文本');
  };

  $('wbToMat').onclick = async () => {
    await wbMutate('viral.update', { id: v.id, patch: collectPatch() });
    await wbMutate('material.add', {
      title: v.title, text: v.copyText || '', source: `${v.id} ${v.title}`, stage: '待拍摄',
    });
    wbToast('已存入素材管理（待拍摄）');
  };

  $('wbDelV').onclick = async () => {
    if (!confirm(`删除「${v.title}」？Markdown 镜像也会一起删。`)) return;
    wbUI.sel = null;
    await wbMutate('viral.remove', { id: v.id });
  };

  $('wbSaveDec').onclick = () => {
    const dec = {};
    el.form.querySelectorAll('[data-dec]').forEach((t) => { dec[t.dataset.dec] = t.value; });
    wbMutate('viral.decompose', { id: v.id, decompose: dec });
  };

  $('wbAddDraft').onclick = async () => {
    const text = ($('wbDraftText') || {}).value || '';
    if (!text.trim()) { wbToast('先把成稿贴进来', true); return; }
    const title = (($('wbDraftTitle') || {}).value || '').trim() || `${v.title} · 复刻`;
    await wbMutate('draft.add', {
      viralId: v.id, title, text, angle: ($('wbAngle') || {}).value || '',
    });
    wbToast('已存为复刻稿');
  };

  el.form.querySelectorAll('[data-copy]').forEach((b) => {
    b.onclick = async () => {
      const r = wbUI.data.drafts.find((x) => x.id === b.dataset.copy);
      if (r) wbToast(await copyText(r.text) ? '已复制' : '复制失败');
    };
  });
  el.form.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      if (confirm('删除这篇复刻稿？')) wbMutate('draft.remove', { id: b.dataset.del });
    };
  });
}

function renderViralEditor() {
  const plats = wbUI.platforms.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="linkbtn" id="wbBack2" type="button">← 返回列表</button>
      <span class="urlhint">只填标题也能先存，文案之后再补</span>
    </div>
    <div class="field"><div class="field-label">标题</div>
      <input id="nTitle" type="text" spellcheck="false" placeholder="这条爆款讲什么"></div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">作者</div>
        <input id="nAuthor" type="text" spellcheck="false"></div>
      <div class="field"><div class="field-label">平台</div>
        <select id="nPlat">${plats}</select></div>
    </div>
    <div class="field"><div class="field-label">原文链接</div>
      <input id="nUrl" type="text" spellcheck="false" placeholder="https://"></div>
    <div class="wb-grid4">
      <div class="field"><div class="field-label">点赞</div><input id="nLike" type="number" value="0"></div>
      <div class="field"><div class="field-label">评论</div><input id="nComment" type="number" value="0"></div>
      <div class="field"><div class="field-label">收藏</div><input id="nCollect" type="number" value="0"></div>
      <div class="field"><div class="field-label">转发</div><input id="nShare" type="number" value="0"></div>
    </div>
    <div class="field"><div class="field-label">口播原文<span class="hint">可留空</span></div>
      <textarea id="nText" rows="8" spellcheck="false"></textarea></div>
    <div class="wb-actions"><button class="primary" id="wbDoAdd" type="button">保存</button></div>`;

  wbBindBar();
  $('wbBack2').onclick = () => renderForm();
  $('wbDoAdd').onclick = async () => {
    const title = $('nTitle').value.trim();
    if (!title) { wbToast('标题不能为空', true); return; }
    await wbMutate('viral.add', {
      title,
      author: $('nAuthor').value.trim(),
      platform: $('nPlat').value,
      url: $('nUrl').value.trim(),
      like: Number($('nLike').value) || 0,
      comment: Number($('nComment').value) || 0,
      collect: Number($('nCollect').value) || 0,
      share: Number($('nShare').value) || 0,
      copyText: $('nText').value,
    });
    wbUI.sel = null;
  };
}

/* ---------------- 素材管理 ---------------- */
function renderWbMaterial() {
  const d = wbUI.data;
  if (wbUI.edit === 'new') { renderMaterialEditor(null); return; }
  const edit = wbUI.edit && d.materials.find((m) => m.id === wbUI.edit);
  if (edit) { renderMaterialEditor(edit); return; }

  const cols = wbUI.stages.map((st) => {
    const items = d.materials.filter((m) => m.stage === st);
    return `<div class="wb-col">
      <div class="wb-col-head"><span>${st}</span><b>${items.length}</b></div>
      ${items.map((m) => `
        <div class="wb-mcard">
          <div class="wb-mcode">${escapeHtml(m.code)}</div>
          <button class="wb-mtitle" data-open="${m.id}" type="button">${escapeHtml(m.title)}</button>
          <div class="wb-macts">
            <button class="wb-mini" data-move="${m.id}" data-dir="-1" type="button">←</button>
            <button class="wb-mini" data-move="${m.id}" data-dir="1" type="button">→</button>
          </div>
        </div>`).join('') || '<div class="wb-col-empty">空</div>'}
    </div>`;
  }).join('');

  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="primary" id="wbAddM" type="button">新增素材</button>
      <span class="urlhint">四阶段只前进或回退一格，不跳级</span>
    </div>
    <div class="wb-board">${cols}</div>`;

  wbBindBar();
  $('wbAddM').onclick = () => { wbUI.edit = 'new'; renderForm(); };
  el.form.querySelectorAll('[data-open]').forEach((b) => {
    b.onclick = () => { wbUI.edit = b.dataset.open; renderForm(); };
  });
  el.form.querySelectorAll('[data-move]').forEach((b) => {
    b.onclick = () => {
      const m = d.materials.find((x) => x.id === b.dataset.move);
      if (!m) return;
      const i = wbUI.stages.indexOf(m.stage) + Number(b.dataset.dir);
      if (i < 0 || i >= wbUI.stages.length) return;
      wbMutate('material.stage', { id: m.id, stage: wbUI.stages[i] });
    };
  });
}

function renderMaterialEditor(m) {
  const isNew = !m;
  const cur = m || { title: '', stage: '待拍摄', shotDate: new Date().toISOString().slice(0, 10), source: '', text: '', note: '', code: '新素材' };
  const opts = wbUI.stages.map((s) => `<option value="${s}"${s === cur.stage ? ' selected' : ''}>${s}</option>`).join('');
  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="linkbtn" id="wbBackM" type="button">← 返回看板</button>
      <span class="urlhint">${escapeHtml(cur.code)}</span>
    </div>
    <div class="field"><div class="field-label">标题</div>
      <input id="mTitle" type="text" value="${escapeHtml(cur.title)}" spellcheck="false"></div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">阶段</div><select id="mStage">${opts}</select></div>
      <div class="field"><div class="field-label">拍摄日期</div>
        <input id="mDate" type="text" value="${escapeHtml(cur.shotDate || '')}" spellcheck="false"></div>
    </div>
    <div class="field"><div class="field-label">来源<span class="hint">哪条爆款复刻来的</span></div>
      <input id="mSource" type="text" value="${escapeHtml(cur.source || '')}" spellcheck="false"></div>
    <div class="field"><div class="field-label">文案全文</div>
      <textarea id="mText" rows="12" spellcheck="false">${escapeHtml(cur.text || '')}</textarea></div>
    <div class="field"><div class="field-label">备注<span class="hint">机位、道具、要补拍的点</span></div>
      <textarea id="mNote" rows="3" spellcheck="false">${escapeHtml(cur.note || '')}</textarea></div>
    <div class="wb-actions">
      <button class="primary" id="wbSaveM" type="button">${isNew ? '创建' : '保存'}</button>
      ${isNew ? '' : '<button class="linkbtn" id="wbCopyM" type="button">复制文案</button>'}
      ${isNew ? '' : '<button class="linkbtn danger" id="wbDelM" type="button">删除</button>'}
    </div>`;

  wbBindBar();
  $('wbBackM').onclick = () => { wbUI.edit = null; renderForm(); };

  const read = () => ({
    title: $('mTitle').value.trim() || '未命名',
    stage: $('mStage').value,
    shotDate: $('mDate').value.trim(),
    source: $('mSource').value.trim(),
    text: $('mText').value,
    note: $('mNote').value,
  });

  $('wbSaveM').onclick = async () => {
    if (isNew) {
      await wbMutate('material.add', read());
      wbUI.edit = null;
      wbToast('素材已创建');
      renderForm();
    } else {
      await wbMutate('material.update', { id: m.id, patch: read() });
      wbToast('已保存');
    }
  };

  if (!isNew) {
    $('wbCopyM').onclick = async () => {
      wbToast(await copyText(m.text || '') ? '已复制' : '复制失败');
    };
    $('wbDelM').onclick = async () => {
      if (!confirm(`删除素材「${m.title}」？`)) return;
      wbUI.edit = null;
      await wbMutate('material.remove', { id: m.id });
    };
  }
}

/* ---------------- 对标账号 ---------------- */
function renderWbBench() {
  const d = wbUI.data;
  const sel = wbUI.sel ? d.accounts.find((a) => a.id === wbUI.sel) : null;
  if (sel) { renderBenchDetail(sel); return; }

  const rows = d.accounts.map((a) => `
    <button class="wb-card" data-id="${a.id}" type="button">
      <div class="wb-card-top">
        <span class="wb-title">${escapeHtml(a.name)}</span>
        <span class="wb-badge${a.status === 'paused' ? ' dim' : ''}">${a.status === 'paused' ? '暂停' : '监控中'}</span>
      </div>
      <div class="wb-meta">
        ${escapeHtml(platName(a.platform))} · 粉丝 ${escapeHtml(String(a.fans || '—'))}
        <span class="wb-dot"></span>${(a.samples || []).length} 条样本
      </div>
    </button>`).join('');

  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="primary" id="wbAddA" type="button">新增账号</button>
      <span class="urlhint">5-15 个同赛道、比你强半步的账号</span>
    </div>
    <div class="wb-list">${rows || '<div class="empty-hint">还没有对标账号。</div>'}</div>`;

  wbBindBar();
  $('wbAddA').onclick = () => renderAccountEditor();
  el.form.querySelectorAll('.wb-card').forEach((c) => {
    c.onclick = () => { wbUI.sel = c.dataset.id; renderForm(); };
  });
}

function renderAccountEditor() {
  const plats = wbUI.platforms.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions"><button class="linkbtn" id="wbBack3" type="button">← 返回</button></div>
    <div class="field"><div class="field-label">账号名</div>
      <input id="aName" type="text" spellcheck="false"></div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">平台</div><select id="aPlat">${plats}</select></div>
      <div class="field"><div class="field-label">粉丝数</div>
        <input id="aFans" type="text" spellcheck="false" placeholder="12.3w"></div>
    </div>
    <div class="field"><div class="field-label">主页链接</div>
      <input id="aHome" type="text" spellcheck="false" placeholder="https://"></div>
    <div class="field"><div class="field-label">为什么关注它<span class="hint">一句话</span></div>
      <input id="aWhy" type="text" spellcheck="false"></div>
    <div class="wb-actions"><button class="primary" id="wbDoAddA" type="button">保存</button></div>`;

  wbBindBar();
  $('wbBack3').onclick = () => renderForm();
  $('wbDoAddA').onclick = async () => {
    const name = $('aName').value.trim();
    if (!name) { wbToast('账号名不能为空', true); return; }
    await wbMutate('account.add', {
      name,
      platform: $('aPlat').value,
      fans: $('aFans').value.trim(),
      home: $('aHome').value.trim(),
      why: $('aWhy').value.trim(),
    });
  };
}

function renderBenchDetail(a) {
  const samples = (a.samples || []).map((s) => `
    <div class="wb-row">
      <span class="wb-row-title">${escapeHtml(s.title)}</span>
      <span class="wb-meta">赞 ${s.like || 0} / 评 ${s.comment || 0} / 藏 ${s.collect || 0} / 转 ${s.share || 0}</span>
      <button class="linkbtn danger" data-dels="${s.id}" type="button">删除</button>
    </div>`).join('');

  el.form.innerHTML = `${wbBar()}
    <div class="wb-actions">
      <button class="linkbtn" id="wbBack4" type="button">← 返回列表</button>
      <span class="urlhint">${escapeHtml(a.id)}</span>
    </div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">账号名</div>
        <input id="bName" type="text" value="${escapeHtml(a.name)}" spellcheck="false"></div>
      <div class="field"><div class="field-label">状态</div>
        <select id="bStatus">
          <option value="monitoring"${a.status !== 'paused' ? ' selected' : ''}>监控中</option>
          <option value="paused"${a.status === 'paused' ? ' selected' : ''}>暂停</option>
        </select></div>
    </div>
    <div class="wb-grid2">
      <div class="field"><div class="field-label">粉丝数</div>
        <input id="bFans" type="text" value="${escapeHtml(String(a.fans || ''))}" spellcheck="false"></div>
      <div class="field"><div class="field-label">主页</div>
        <input id="bHome" type="text" value="${escapeHtml(a.home || '')}" spellcheck="false"></div>
    </div>
    <div class="field"><div class="field-label">为什么关注</div>
      <input id="bWhy" type="text" value="${escapeHtml(a.why || '')}" spellcheck="false"></div>
    <div class="wb-actions">
      <button class="ghost" id="wbSaveA" type="button">保存</button>
      <button class="linkbtn danger" id="wbDelA" type="button">删除账号</button>
    </div>

    <div class="wb-sec">
      <div class="wb-sec-head"><span>本地样本</span><span class="urlhint">${(a.samples || []).length} 条</span></div>
      ${samples || '<div class="empty-hint">还没有样本。录入它前一天新发、且点赞明显高于日常的那几条。</div>'}
      <div class="wb-grid2">
        <div class="field"><div class="field-label">样本标题</div>
          <input id="sTitle" type="text" spellcheck="false"></div>
        <div class="field"><div class="field-label">链接</div>
          <input id="sUrl" type="text" spellcheck="false" placeholder="https://"></div>
      </div>
      <div class="wb-grid4">
        <div class="field"><div class="field-label">点赞</div><input id="sLike" type="number" value="0"></div>
        <div class="field"><div class="field-label">评论</div><input id="sComment" type="number" value="0"></div>
        <div class="field"><div class="field-label">收藏</div><input id="sCollect" type="number" value="0"></div>
        <div class="field"><div class="field-label">转发</div><input id="sShare" type="number" value="0"></div>
      </div>
      <div class="wb-actions"><button class="ghost" id="wbAddS" type="button">录入样本</button></div>
    </div>`;

  wbBindBar();
  $('wbBack4').onclick = () => { wbUI.sel = null; renderForm(); };
  $('wbSaveA').onclick = () => wbMutate('account.update', {
    id: a.id,
    patch: {
      name: $('bName').value.trim() || a.name,
      status: $('bStatus').value,
      fans: $('bFans').value.trim(),
      home: $('bHome').value.trim(),
      why: $('bWhy').value.trim(),
    },
  });
  $('wbDelA').onclick = async () => {
    if (!confirm(`删除账号「${a.name}」及其样本？`)) return;
    wbUI.sel = null;
    await wbMutate('account.remove', { id: a.id });
  };
  $('wbAddS').onclick = async () => {
    const title = $('sTitle').value.trim();
    if (!title) { wbToast('样本标题不能为空', true); return; }
    await wbMutate('sample.add', {
      accountId: a.id,
      title,
      url: $('sUrl').value.trim(),
      like: Number($('sLike').value) || 0,
      comment: Number($('sComment').value) || 0,
      collect: Number($('sCollect').value) || 0,
      share: Number($('sShare').value) || 0,
    });
    wbToast('样本已录入');
  };
  el.form.querySelectorAll('[data-dels]').forEach((b) => {
    b.onclick = () => wbMutate('sample.remove', { accountId: a.id, sampleId: b.dataset.dels });
  });
}

/* ---------------- 数据复盘 ---------------- */
async function renderWbReview() {
  const st = await window.api.wbStats();
  if (state.tool !== 'wb-review') return;   // 统计期间用户切走了就别覆盖别人的表单
  const d = wbUI.data;
  const stageRows = wbUI.stages
    .map((s) => `<div class="wb-statrow"><span>${s}</span><b>${st.byStage[s] || 0}</b></div>`)
    .join('');
  const top = st.top3.map((t) => `
    <div class="wb-row">
      <span class="wb-row-title">${escapeHtml(t.title)}</span>
      <span class="wb-meta">赞 ${t.like}</span>
    </div>`).join('') || '<div class="empty-hint">爆款库里还没有带点赞数的条目。</div>';

  const tips = [];
  if (st.viralCount && st.coverage < 50) tips.push(`拆解覆盖率只有 ${st.coverage}%，低于 50% —— 先把「存了没拆」的补掉。`);
  if ((st.byStage['待拍摄'] || 0) > 3) tips.push(`待拍摄堆了 ${st.byStage['待拍摄']} 条 —— 产能跟不上，先拍再写。`);
  if ((st.byStage['待剪辑'] || 0) > 2) tips.push(`待剪辑堆了 ${st.byStage['待剪辑']} 条 —— 剪辑卡住了。`);
  if (!tips.length) tips.push('数据看起来健康，继续按节奏跑。');

  el.form.innerHTML = `${wbBar()}
    <div class="wb-stats">
      <div class="wb-stat"><b>${st.viralCount}</b><span>爆款库</span></div>
      <div class="wb-stat"><b>${st.coverage}%</b><span>拆解覆盖率</span></div>
      <div class="wb-stat"><b>${st.avgLike}</b><span>平均点赞</span></div>
      <div class="wb-stat"><b>${st.published7}</b><span>近 7 天发布</span></div>
    </div>
    <div class="wb-sec">
      <div class="wb-sec-head"><span>Top 3</span><span class="urlhint">共同点就是下周的选题方向</span></div>
      ${top}
    </div>
    <div class="wb-sec">
      <div class="wb-sec-head"><span>素材阶段分布</span><span class="urlhint">共 ${st.materialCount} 条</span></div>
      ${stageRows}
    </div>
    <div class="wb-sec">
      <div class="wb-sec-head"><span>本周该做的事</span></div>
      ${tips.map((t) => `<div class="wb-tip">${escapeHtml(t)}</div>`).join('')}
    </div>
    <div class="wb-sec">
      <div class="wb-sec-head"><span>复盘三问</span></div>
      <div class="wb-tip">本周哪条数据最好？它的钩子/结构是什么，能不能换个题再打一次？</div>
      <div class="wb-tip">哪条数据最差？是选题问题、开头问题，还是发布时间问题？</div>
      <div class="wb-tip">下周 3 个选题分别抄哪条的骨架？</div>
    </div>`;

  wbBindBar();
}

/* ---------------- 在线更新 ---------------- */
async function renderOnlineTool() {
  const info = state.appInfo || {};
  el.form.innerHTML = `
    <div class="field">
      <div class="field-label">yt-dlp 解析引擎
        <span class="hint">决定「链接提取」能支持多少站点，建议每月点一次</span>
      </div>
      <div class="wb-row">
        <span class="wb-row-title">当前版本 <b id="ytVer">读取中…</b></span>
        <button class="ghost" id="ytUpd" type="button">检查并更新</button>
      </div>
      <pre class="wb-log" id="ytLog" hidden></pre>
      <div class="urlhint">更新走官方 <code>-U</code>，只替换 <code>resources\\bin\\yt-dlp.exe</code>，不动其它文件。</div>
    </div>

    <div class="field">
      <div class="field-label">语音模型
        <span class="hint">下载到 <code>resources\\models\\</code>，「文案提取」的模型下拉框会自动列出来</span>
      </div>
      <div class="wb-models" id="wbModels">
        <div class="empty-hint">读取中…</div>
      </div>
      <div class="urlhint">镜像速度波动较大，大模型可能要几十分钟；下到一半关掉也不会损坏，重新点会从头下。</div>
    </div>

    <div class="field">
      <div class="field-label">AI 拆解
        <span class="hint">可选。配好之后「爆款库」里就能一键拆解，不用再复制提示词</span>
      </div>
      <div class="wb-presets" id="aiPresets">
        <button class="ghost" data-preset="zhipu" type="button">智谱 GLM-4.7-Flash · 免费</button>
        <button class="ghost" data-preset="deepseek" type="button">DeepSeek · 极便宜</button>
        <button class="ghost" data-preset="silicon" type="button">硅基流动 · 有免费额度</button>
        <button class="ghost" data-preset="ollama" type="button">Ollama · 本地免费</button>
      </div>
      <div class="urlhint" id="aiPresetHint">点一个预设会自动填好地址和模型名，再补 API Key 就行。</div>
      <div class="wb-grid2">
        <div class="field"><div class="field-label">接口地址</div>
          <input id="aiBase" type="text" spellcheck="false" placeholder="https://open.bigmodel.cn/api/paas/v4"></div>
        <div class="field"><div class="field-label">模型名</div>
          <input id="aiModel" type="text" spellcheck="false" placeholder="glm-4.7-flash"></div>
      </div>
      <div class="field"><div class="field-label">API Key
        <span class="hint">本地 Ollama 留空；只存在本机 config.json，不回传界面</span></div>
        <div class="wb-keyrow">
          <input id="aiKey" type="password" spellcheck="false" placeholder="智谱的 Key 形如 xxxxxxxx.yyyyyyyy">
          <button class="linkbtn" id="aiKeyEye" type="button">显示</button>
        </div>
      </div>
      <div class="wb-actions">
        <button class="ghost" id="aiSave" type="button">保存</button>
        <button class="ghost" id="aiTest" type="button">测试连通</button>
        <span class="urlhint" id="aiStatus"></span>
      </div>
      <div class="wb-refresh err" id="aiHint" hidden></div>
    </div>`;

  const verEl = $('ytVer');
  if (info.ytdlp) {
    const r = await window.api.ytdlpSites();
    if (verEl) verEl.textContent = r.version ? `${r.version} · ${r.sites} 个站点` : '已内置';
  } else if (verEl) {
    verEl.textContent = '未内置';
  }

  $('ytUpd').onclick = async () => {
    const btn = $('ytUpd');
    const log = $('ytLog');
    btn.disabled = true;
    btn.textContent = '更新中…';
    log.hidden = false;
    log.textContent = '正在连接 yt-dlp 发布源…';

    const r = await window.api.updateYtdlp();
    log.textContent = r.log || r.error || '(无输出)';
    btn.disabled = false;
    btn.textContent = '检查并更新';

    if (r.ok) {
      if (verEl) verEl.textContent = r.version || '已更新';
      state.appInfo = { ...(state.appInfo || {}), ytdlp: true };
      wbToast(r.log.includes('up to date') ? '已是最新版本' : `已更新到 ${r.version}`);
    } else {
      wbToast('更新失败：' + (r.error || '未知错误'), true);
    }
  };

  const box = $('wbModels');
  const m = await window.api.asrModels();
  if (!box) return;

  box.innerHTML = m.models.map((x) => `
    <div class="wb-mrow" data-model="${escapeHtml(x.name)}">
      <div class="wb-mrow-main">
        <span class="wb-row-title">${escapeHtml(x.name)}</span>
        <span class="wb-meta">${x.mb} MB · ${escapeHtml(x.note)}</span>
      </div>
      ${x.installed
    ? '<span class="wb-ok">已安装</span>'
    : `<button class="ghost" data-dl="${escapeHtml(x.name)}" type="button">下载</button>`}
      <div class="wb-mbar"><i></i><span></span></div>
    </div>`).join('');

  box.querySelectorAll('[data-dl]').forEach((b) => {
    b.onclick = async () => {
      const name = b.dataset.dl;
      const row = box.querySelector(`[data-model="${name}"]`);
      b.disabled = true;
      b.textContent = '下载中';
      const r = await window.api.asrDownloadModel({ name });
      if (r.ok) {
        b.replaceWith(Object.assign(document.createElement('span'), {
          className: 'wb-ok', textContent: r.skipped ? '已存在' : '已安装',
        }));
        wbToast(`${name} 已就绪，去「文案提取」的模型下拉框选它`);
      } else {
        b.disabled = false;
        b.textContent = '重试';
        if (row) { const bar = row.querySelector('.wb-mbar'); if (bar) bar.classList.remove('on'); }
        wbToast('下载失败：' + (r.error || ''), true);
      }
    };
  });

  bindAiSettings();
}

/* ---------------- AI 设置 ---------------- */
const AI_PRESETS = {
  zhipu: {
    label: '智谱 GLM-4.7-Flash',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.7-flash',
    hint: '智谱当前的免费文本模型是 glm-4.7-flash；glm-4-flash 这个裸名字已经不能用了。'
      + '若提示模型不存在，可换 glm-4.5-flash 或 glm-4-flash-250414。Key 在 bigmodel.cn → API Key 里复制，形如 xxxxxxxx.yyyyyyyy。',
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-flash',
    hint: '官方现在的模型名是 deepseek-flash（对应 DeepSeek-V4.1-Flash，1M 上下文）。'
      + 'deepseek-chat 是旧别名，还能调通但已经不是推荐名；要最强用 deepseek-v4-pro（贵 3 倍）。'
      + 'Key 在 platform.deepseek.com 生成，形如 sk-xxxx。',
  },
  silicon: {
    label: '硅基流动',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    hint: '硅基流动部分模型免费，注册送额度。模型名要带厂商前缀，如 Qwen/Qwen2.5-7B-Instruct。',
  },
  ollama: {
    label: 'Ollama 本地',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5:7b',
    hint: '本地跑不花钱，但 7B 模型拆解质量一般，且要先 ollama pull qwen2.5:7b。Key 留空。',
  },
};

function markAiPreset(key) {
  const box = $('aiPresets');
  if (!box) return;
  box.querySelectorAll('[data-preset]').forEach((b) => {
    b.classList.toggle('on', b.dataset.preset === key);
  });
}

async function bindAiSettings() {
  const base = $('aiBase');
  if (!base) return;

  const c = await window.api.aiConfig();
  base.value = c.baseUrl || '';
  $('aiModel').value = c.model || '';
  const st = $('aiStatus');
  if (c.hasKey) st.textContent = '已保存 Key ' + c.keyHint;

  // 已保存的预设要高亮出来，否则用户不知道自己选的是哪个
  let active = c.preset || '';
  if (!active && c.baseUrl) {
    active = Object.keys(AI_PRESETS).find((k) => c.baseUrl.includes(
      new URL(AI_PRESETS[k].baseUrl).hostname,
    )) || '';
  }
  markAiPreset(active);
  if (active) $('aiPresetHint').textContent = AI_PRESETS[active].hint;

  $('aiPresets').querySelectorAll('[data-preset]').forEach((b) => {
    b.onclick = () => {
      const p = AI_PRESETS[b.dataset.preset];
      if (!p) return;
      base.value = p.baseUrl;
      $('aiModel').value = p.model;
      markAiPreset(b.dataset.preset);
      $('aiPresetHint').textContent = p.hint;
      st.textContent = '已选「' + p.label + '」，补 API Key 后点保存';
      st.style.color = '';
    };
  });

  $('aiSave').onclick = async () => {
    const onBtn = document.querySelector('#aiPresets .on');
    const patch = {
      baseUrl: base.value.trim(),
      model: $('aiModel').value.trim(),
      preset: onBtn ? onBtn.dataset.preset : '',
    };
    const raw = $('aiKey').value.trim();
    const key = raw.replace(/[\s\u200b-\u200d\ufeff"'`]/g, '');   // 顺手洗掉复制带进来的空格
    if (key) patch.apiKey = key;           // 留空表示不改

    // 智谱 Key 是「id.secret」，没有句点一定是复制少了，先提醒别白测
    if (key && /bigmodel/i.test(patch.baseUrl) && !key.includes('.')) {
      wbToast('智谱的 Key 中间应该有英文句点，你现在这个没有，先确认复制完整', true);
    }

    const r = await window.api.aiConfig(patch);
    st.textContent = r.hasKey ? '已保存 · Key ' + r.keyHint : '已保存（未填 Key）';
    st.style.color = '';
    $('aiHint').hidden = true;
    wbToast('AI 设置已保存');
  };

  const eye = $('aiKeyEye');
  if (eye) {
    eye.onclick = () => {
      const inp = $('aiKey');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      eye.textContent = show ? '隐藏' : '显示';
    };
  }

  $('aiTest').onclick = async () => {
    st.textContent = '测试中…';
    st.style.color = '';
    $('aiHint').hidden = true;

    // 用当前表单值测，不是用已保存的配置——否则改了模型没保存，测的是旧的
    const override = {
      baseUrl: base.value.trim(),
      model: $('aiModel').value.trim(),
    };
    const typedKey = ($('aiKey').value || '').trim().replace(/[\s\u200b-\u200d\ufeff"'`]/g, '');
    if (typedKey) override.apiKey = typedKey;   // 没填就沿用已保存的

    const r = await window.api.aiChat({
      system: '只回答一个词，不要标点。',
      user: '说「通」',
      maxTokens: 32,
      timeoutMs: 30000,
      override,
    });
    st.textContent = r.ok
      ? `连通正常 · ${r.model} · 返回「${r.text.slice(0, 12)}」`
      : '失败：' + r.error;
    st.style.color = r.ok ? '' : 'var(--err)';

    const hint = $('aiHint');
    if (hint) {
      const saved = (await window.api.aiConfig()).model;
      let msg = r.hint || '';
      if (r.ok && saved !== override.model) {
        msg = `测试用的是当前填写的「${override.model}」，和已保存的「${saved || '无'}」不一样。确认要用它，点一下「保存」。`;
      }
      hint.hidden = !msg;
      if (msg) hint.textContent = msg;
    }
  };
}

/** 模型下载进度：全局只挂一次，按 data-model 找对应行 */
function onModelProgress(d) {
  const row = document.querySelector(`.wb-mrow[data-model="${d.name}"]`);
  if (!row) return;
  const bar = row.querySelector('.wb-mbar');
  if (!bar) return;
  bar.classList.add('on');
  const i = bar.querySelector('i');
  const s = bar.querySelector('span');
  const pct = Math.max(0, Math.min(100, d.percent || 0));
  if (i) i.style.width = pct + '%';
  if (!s) return;

  if (d.done) { s.textContent = '完成'; return; }

  const parts = [`${pct.toFixed(1)}%`];
  if (d.total) parts.push(`${fmtSize(d.bytes || 0)} / ${fmtSize(d.total)}`);
  else parts.push(fmtSize(d.bytes || 0));
  if (d.speed > 0) parts.push(fmtSize(d.speed) + '/s');
  if (d.eta > 0) {
    if (d.eta > 7200) parts.push('剩 >2 小时');
    else if (d.eta > 90) parts.push(`剩 ${Math.round(d.eta / 60)} 分`);
    else parts.push(`剩 ${Math.round(d.eta)} 秒`);
  }
  s.textContent = parts.join(' · ');
}

/* ==================================================================
 * 事件绑定
 * ================================================================== */
el.fileCard.onclick = async () => {
  const files = await window.api.openMedia(true);
  if (files.length) loadFiles(files);
};

$('pickOut').onclick = async () => {
  const d = await window.api.openDir();
  if (d) { state.outDir = d; renderOutPath(); }
};

$('resetBtn').onclick = () => selectTool(state.tool);
el.runBtn.onclick = run;

$('clearDone').onclick = () => {
  state.tasks = state.tasks.filter((t) => t.ok === null);
  paintTasks();
};

$('dockToggle').onclick = () => {
  el.dock.classList.toggle('collapsed');
  $('dockToggle').textContent = el.dock.classList.contains('collapsed') ? '▴' : '▾';
};

/* 拖放 */
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  el.dropVeil.hidden = false;
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth--;
  if (dragDepth <= 0) { dragDepth = 0; el.dropVeil.hidden = true; }
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  el.dropVeil.hidden = true;
  const paths = [];
  for (const f of e.dataTransfer.files) {
    // Electron 32+ 没有 File.path：由 preload 的 webUtils.getPathForFile 取真实路径
    const p = window.api.pathForFile(f);
    if (p) paths.push(p);
  }
  if (paths.length) await loadFiles(paths);
});

/* 播放器事件 */
el.player.addEventListener('loadedmetadata', () => {
  paintRegion();
});
window.addEventListener('resize', paintRegion);

boot();
