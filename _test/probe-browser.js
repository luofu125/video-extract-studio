'use strict';
const { app } = require('electron');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const target = process.argv.find((a) => a.startsWith('--page='))?.slice(7)
  || 'https://v.douyin.com/qYgmuA2orcE/';

app.whenReady().then(async () => {
  const { resolveWithBrowser, canonicalPage } = require('../browser-resolver');
  const { expand } = require('../resolver');

  const t0 = Date.now();
  try {
    const page = await canonicalPage(target, expand);
    console.log('规范页地址:', page);
    const r = await resolveWithBrowser(page, {
      timeout: 40000,
      onLog: (m) => console.log('[log]', m),
    });
    console.log('=== OK ===', ((Date.now() - t0) / 1000).toFixed(1) + 's');
    console.log(JSON.stringify(r, null, 2));
  } catch (e) {
    console.log('=== FAIL ===', ((Date.now() - t0) / 1000).toFixed(1) + 's');
    console.log(e.message);
  }
  app.quit();
});
