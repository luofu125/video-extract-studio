'use strict';

/* 验证：用 CDP 抓抖音页面自己发的接口响应，从里面读互动数 */

const { app, BrowserWindow } = require('electron');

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

  const dbg = win.webContents.debugger;
  const hits = [];

  try {
    dbg.attach('1.3');
  } catch (e) {
    console.log('debugger attach 失败:', e.message);
    app.quit();
    return;
  }

  const interesting = [];
  dbg.on('message', async (_ev, method, params) => {
    if (method === 'Network.responseReceived') {
      const u = params.response.url || '';
      if (/\/aweme\/v1\/web\//.test(u) || /aweme\/detail/.test(u) || /\/aweme\/v\d\/web/.test(u)) {
        interesting.push({ id: params.requestId, url: u, type: params.type });
        console.log('[resp]', params.type, u.slice(0, 110));
      }
    }
    if (method === 'Network.loadingFinished') {
      const hit = interesting.find((x) => x.id === params.requestId);
      if (!hit) return;
      try {
        const r = await dbg.sendCommand('Network.getResponseBody', { requestId: params.requestId });
        const body = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body;
        if (body.includes('statistics') || body.includes('digg_count')) {
          hits.push({ url: hit.url, body });
          console.log('[body]', hit.url.slice(0, 90), 'len', body.length);
        }
      } catch (_) { /* 有的请求拿不到 body */ }
    }
  });

  await dbg.sendCommand('Network.enable');
  await dbg.sendCommand('Page.enable');

  console.log('加载', TARGET);
  try {
    await win.loadURL(TARGET, { timeout: 30000 });
  } catch (e) {
    console.log('加载异常:', e.message);
  }
  await sleep(9000);

  console.log('\n命中带 statistics 的响应:', hits.length);
  for (const h of hits) {
    try {
      const j = JSON.parse(h.body);
      const find = (o, d) => {
        if (!o || d > 8) return null;
        if (o.statistics && typeof o.statistics === 'object' && o.statistics.digg_count !== undefined) return o.statistics;
        for (const k of Object.keys(o)) {
          const r = find(o[k], d + 1);
          if (r) return r;
        }
        return null;
      };
      const st = find(j, 0);
      if (st) {
        console.log('  统计:', JSON.stringify({
          digg: st.digg_count,
          comment: st.comment_count,
          collect: st.collect_count,
          share: st.share_count,
          play: st.play_count,
        }));
      }
    } catch (e) {
      console.log('  解析失败:', e.message);
    }
  }

  try { dbg.detach(); } catch (_) { /* 忽略 */ }
  win.destroy();
  app.quit();
});
