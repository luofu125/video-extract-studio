'use strict';
const { app } = require('electron');
const path = require('node:path');
const br = require(path.join(__dirname, '..', 'browser-resolver.js'));
const TARGET = process.argv[2] || 'https://www.douyin.com/video/7716810423139405110';
app.whenReady().then(async () => {
  const t0 = Date.now();
  try {
    const d = await br.resolveWithBrowser(TARGET, { timeout: 45000, onLog: (m) => console.log('[p]', m) });
    console.log(`成功 ${Date.now()-t0}ms`);
    console.log('  kind:', d.kind, '| title:', (d.title||'').slice(0,50));
    console.log('  video:', String(d.videoUrl||'').slice(0,90));
    console.log('  audio:', d.audioUrl ? 'yes' : 'no', '| hdr:', Object.keys(d.headers||{}).join(','));
  } catch (e) {
    console.log(`失败 ${Date.now()-t0}ms:`, e.message);
  }
  app.quit();
});
