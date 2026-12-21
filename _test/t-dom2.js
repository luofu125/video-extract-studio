'use strict';
const { app, BrowserWindow } = require('electron');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const T = process.argv[2] || 'https://www.douyin.com/video/7716810423139405110';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: true, x: -2400, y: 0, width: 1440, height: 900,
    webPreferences: { partition: 'persist:resolve', contextIsolation: true, nodeIntegration: false,
      sandbox: true, backgroundThrottling: false } });
  win.webContents.setUserAgent(UA);
  await win.loadURL(T, { timeout: 30000 }).catch((e) => console.log('load err', e.message));
  for (const wait of [6000, 6000, 6000]) {
    await sleep(wait);
    const r = await win.webContents.executeJavaScript(`(() => {
      const t = document.body ? document.body.innerText : '';
      return { len: t.length, head: t.replace(/\\s+/g,' ').slice(0, 400) };
    })()`, true);
    console.log('innerText len', r.len);
    if (r.len > 6000) { console.log(r.head); break; }
  }
  win.destroy(); app.quit();
});
