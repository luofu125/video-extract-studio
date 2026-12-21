'use strict';
const { app, BrowserWindow } = require('electron');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const T = process.argv[2] || 'https://www.douyin.com/video/7716810423139405110';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1440, height: 900,
    webPreferences: { partition: 'persist:resolve', contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setUserAgent(UA);
  await win.loadURL(T, { timeout: 30000 }).catch((e) => console.log('load err', e.message));
  await sleep(12000);
  const r = await win.webContents.executeJavaScript(`(() => {
    const pick = (sel) => [...document.querySelectorAll(sel)].map(e => (e.innerText||e.textContent||'').trim()).filter(Boolean).slice(0,6);
    return {
      like: pick('[data-e2e="like-count"]'),
      comment: pick('[data-e2e="comment-count"]'),
      collect: pick('[data-e2e="collect-count"]'),
      share: pick('[data-e2e="share-count"]'),
      anyCount: pick('[data-e2e*="count"]'),
      aria: pick('[aria-label*="点赞"], [aria-label*="评论"]'),
      bodyLen: document.body.innerText.length,
      bodyHead: document.body.innerText.replace(/\\s+/g,' ').slice(0, 260)
    };
  })()`, true);
  console.log(JSON.stringify(r, null, 1));
  win.destroy(); app.quit();
});
