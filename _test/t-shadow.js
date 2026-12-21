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
  await sleep(14000);
  const r = await win.webContents.executeJavaScript(`(() => {
    const chunks = [];
    const walk = (root, depth) => {
      if (!root || depth > 12) return;
      for (const el of root.querySelectorAll('*')) {
        if (el.shadowRoot) { chunks.push(el.shadowRoot.textContent || ''); walk(el.shadowRoot, depth + 1); }
      }
    };
    walk(document, 0);
    const shadowText = chunks.join(' ').replace(/\\s+/g, ' ');
    const nums = shadowText.match(/\\d+(\\.\\d+)?\\s*[万亿wW]?/g) || [];
    return {
      shadowRoots: chunks.length,
      shadowLen: shadowText.length,
      head: shadowText.slice(0, 500),
      numbers: [...new Set(nums)].slice(0, 20),
      iframes: document.querySelectorAll('iframe').length,
    };
  })()`, true);
  console.log(JSON.stringify(r, null, 1).slice(0, 1400));
  win.destroy(); app.quit();
});
