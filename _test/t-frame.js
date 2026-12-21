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
  await sleep(12000);

  const frames = win.webContents.mainFrame.framesInSubtree;
  console.log('frame 数:', frames.length);
  for (const f of frames) {
    let info = { url: f.url.slice(0, 90) };
    try {
      const r = await f.executeJavaScript(`(() => {
        const t = document.body ? document.body.innerText : '';
        return { len: t.length, head: t.replace(/\\s+/g,' ').slice(0, 220) };
      })()`, true);
      info = { ...info, ...r };
    } catch (e) { info.err = e.message.slice(0, 60); }
    console.log(' ', JSON.stringify(info));
  }
  win.destroy(); app.quit();
});
