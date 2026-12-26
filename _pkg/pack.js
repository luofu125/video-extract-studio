'use strict';

/* 打包成 Windows 应用：排除测试与构建目录，写入版本信息 */

const { packager } = require('@electron/packager');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

/* 默认只带一个小模型（修改意见 B1）：small 及以上留给 asr.downloadModel 首次使用时在线下载。
 * 可用 PACK_MODEL 指定文件名（默认 ggml-base-q5_1.bin，约 60MB）。找不到时退回原 models/ 目录。 */
const MODEL_FILE = process.env.PACK_MODEL || 'ggml-base-q5_1.bin';
function stageModels() {
  const src = path.join(ROOT, 'models');
  const hit = path.join(src, MODEL_FILE);
  if (!fs.existsSync(hit)) {
    console.warn('[models] 没找到', MODEL_FILE, '→ 原样打包 models/ 目录');
    return src;
  }
  // 目录的 basename 必须叫 models，extraResource 才会放到 resources/models
  const stage = path.join(os.tmpdir(), 'ves-models-stage', 'models');
  fs.rmSync(path.dirname(stage), { recursive: true, force: true });
  fs.mkdirSync(stage, { recursive: true });
  fs.copyFileSync(hit, path.join(stage, MODEL_FILE));
  console.log('[models] 只带', MODEL_FILE);
  return stage;
}
const MODELS_DIR = stageModels();

packager({
  dir: ROOT,
  name: 'FrameGlean',
  platform: 'win32',
  arch: 'x64',
  icon: path.join(ROOT, 'build', 'icon.ico'),
  out: OUT,
  overwrite: true,
  asar: true,
  prune: true,
  appVersion: '2.2.0',
  // 直连 github 会 ECONNRESET，直接喂本地缓存的 electron zip
  electronZipDir: process.env.ELECTRON_ZIP_DIR || undefined,
  appCopyright: '小拙',
  // bin/ 与 models/ 必须放在 asar 外面：whisper-cli、ffmpeg 是外部进程，读不到 asar
  extraResource: [
    path.join(ROOT, 'bin'),
    MODELS_DIR,
  ],
  ignore: [
    /[\\/]android([\\/]|$)/,
    /[\\/]_test([\\/]|$)/,
    /[\\/]_pkg([\\/]|$)/,
    /[\\/]_tmp([\\/]|$)/,
    /[\\/]snapshots([\\/]|$)/,
    /[\\/]docs([\\/]|$)/,
    /[\\/]CHANGELOG\.md$/,
    /[\\/]LICENSE$/,
    /[\\/]build([\\/]|$)/,
    /[\\/]dist([\\/]|$)/,
    /[\\/]\.workbuddy-ai([\\/]|$)/,
    /[\\/]\.git([\\/]|$)/,
    /[\\/]bin([\\/]|$)/,
    /[\\/]models([\\/]|$)/,
    // 成品目录、快捷方式与打包输出目录，不进安装包
    /[\\/]视频提取 Studio[^\\/]*([\\/]|$)/,
    /[\\/]FrameGlean[^\\/]*([\\/]|$)/,
    /[\\/]使用说明\.txt$/,
    /[\\/]图标\.png$/,
  ],
  win32metadata: {
    CompanyName: '小拙',
    FileDescription: '拾帧 FrameGlean',
    ProductName: '拾帧 FrameGlean',
    InternalName: 'frameglean',
    OriginalFilename: 'FrameGlean.exe',
    LegalCopyright: '小拙',
  },
})
  .then((paths) => {
    // 裁掉用不到的 Chromium 语言包：55 个 48.8MB → 只留 4 个 2.3MB（修改意见 B2）
    const keepLocales = new Set(['zh-CN.pak', 'zh-TW.pak', 'en-US.pak', 'en-GB.pak']);
    for (const appDir of paths) {
      const locDir = path.join(appDir, 'locales');
      try {
        for (const f of fs.readdirSync(locDir)) {
          if (!keepLocales.has(f)) fs.rmSync(path.join(locDir, f), { force: true });
        }
        console.log('locales pruned ->', locDir);
      } catch (e) {
        console.warn('locales prune skipped:', e.message);
      }
    }
    console.log('OK ->', paths.join('\n'));
    try { fs.rmSync(path.join(os.tmpdir(), 'ves-models-stage'), { recursive: true, force: true }); } catch (_) {}
  })
  .catch((e) => {
    console.error('FAIL', e);
    process.exit(1);
  });
