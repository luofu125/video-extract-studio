'use strict';

/* 验证：抖音视频页里能不能直接读到互动数据（不依赖 yt-dlp） */

const { app, BrowserWindow } = require('electron');
const path = require('node:path');

const PARTITION = 'persist:resolve';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const TARGET = process.argv[2] || 'https://www.douyin.com/video/7716810423139405110';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setUserAgent(UA);

  console.log('加载', TARGET);
  try {
    await win.loadURL(TARGET, { timeout: 30000 });
  } catch (e) {
    console.log('加载异常:', e.message);
  }
  await sleep(6000);

  const js = `(() => {
    const out = { url: location.href, title: document.title };
    const R = window._ROUTER_DATA;
    out.hasRouter = !!R;
    if (R) {
      const keys = Object.keys(R);
      out.routerKeys = keys.join(',');
      const find = (o, depth) => {
        if (!o || depth > 6) return null;
        if (o.statistics && typeof o.statistics === 'object') return o.statistics;
        for (const k of Object.keys(o)) {
          const r = find(o[k], depth + 1);
          if (r) return r;
        }
        return null;
      };
      const st = find(R, 0);
      if (st) out.statistics = {
        digg: st.digg_count, comment: st.comment_count,
        collect: st.collect_count, share: st.share_count, play: st.play_count,
      };
      const fd = (o, d) => {
        if (!o || d > 6) return null;
        if (o.desc && o.aweme_id) return { desc: String(o.desc).slice(0, 80), id: o.aweme_id };
        for (const k of Object.keys(o)) { const r = fd(o[k], d + 1); if (r) return r; }
        return null;
      };
      out.detail = fd(R, 0);
    }
    // 退化：从 DOM 抓带数字的标签
    const txt = document.body ? document.body.innerText.slice(0, 4000) : '';
    out.textHead = txt.replace(/\\s+/g, ' ').slice(0, 500);
    return out;
  })()`;

  try {
    const r = await win.webContents.executeJavaScript(js, true);
    console.log('URL     :', r.url);
    console.log('title   :', r.title);
    console.log('router  :', r.hasRouter, '| keys:', r.routerKeys || '');
    console.log('stats   :', JSON.stringify(r.statistics || null));
    console.log('detail  :', JSON.stringify(r.detail || null));
    console.log('text    :', r.textHead);
  } catch (e) {
    console.log('执行失败:', e.message);
  }

  win.destroy();
  app.quit();
});
