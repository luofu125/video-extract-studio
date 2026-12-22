'use strict';

/* 打包成 Windows 应用：排除测试与构建目录，写入版本信息 */

const { packager } = require('@electron/packager');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

packager({
  dir: ROOT,
  name: '视频提取 Studio',
  platform: 'win32',
  arch: 'x64',
  icon: path.join(ROOT, 'build', 'icon.ico'),
  out: OUT,
  overwrite: true,
  asar: true,
  prune: true,
  appVersion: '2.0.0',
  // 直连 github 会 ECONNRESET，直接喂本地缓存的 electron zip
  electronZipDir: process.env.ELECTRON_ZIP_DIR || undefined,
  appCopyright: '小拙',
  // bin/ 与 models/ 必须放在 asar 外面：whisper-cli、ffmpeg 是外部进程，读不到 asar
  extraResource: [
    path.join(ROOT, 'bin'),
    path.join(ROOT, 'models'),
  ],
  ignore: [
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
    /[\\/]使用说明\.txt$/,
    /[\\/]图标\.png$/,
  ],
  win32metadata: {
    CompanyName: '小拙',
    FileDescription: '视频提取 Studio',
    ProductName: '视频提取 Studio',
    InternalName: 'video-extract-studio',
    OriginalFilename: '视频提取 Studio.exe',
    LegalCopyright: '小拙',
  },
})
  .then((paths) => {
    console.log('OK ->', paths.join('\n'));
  })
  .catch((e) => {
    console.error('FAIL', e);
    process.exit(1);
  });
