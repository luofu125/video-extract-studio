'use strict';
const { app } = require('electron');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.on('window-all-closed', () => {});

const CASES = [
  ['B 站', 'https://www.bilibili.com/video/BV1GJ411x7h7'],
  ['媒体直链', 'https://www.w3schools.com/html/mov_bbb.mp4'],
  ['通用网页', 'https://interactive-examples.mdn.mozilla.net/pages/tabbed/video.html'],
];

app.whenReady().then(async () => {
  const { resolve: resolveUrl, expand } = require('../resolver');
  const { resolveWithBrowser, canonicalPage } = require('../browser-resolver');

  for (const [name, url] of CASES) {
    const t0 = Date.now();
    try {
      const d = await resolveUrl(url);
      console.log(`\n[${name}] 内置解析 OK (${((Date.now() - t0) / 1000).toFixed(1)}s) kind=${d.kind}`);
      console.log('  ', String(d.title).slice(0, 50));
      console.log('  ', d.videoUrl.slice(0, 110));
      continue;
    } catch (e) {
      console.log(`\n[${name}] 内置解析失败: ${e.message}`);
    }
    const t1 = Date.now();
    try {
      const page = await canonicalPage(url, expand);
      const d = await resolveWithBrowser(page, { timeout: 30000 });
      console.log(`  页面截流 OK (${((Date.now() - t1) / 1000).toFixed(1)}s) kind=${d.kind}`);
      console.log('  ', String(d.title).slice(0, 50));
      console.log('  ', d.videoUrl.slice(0, 110), '| audio:', d.audioUrl ? '有' : '无');
    } catch (e2) {
      console.log(`  页面截流失败: ${e2.message}`);
    }
  }
  app.quit();
});
