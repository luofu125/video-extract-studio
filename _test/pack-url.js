'use strict';

/* 打包版：链接解析链路（内置 → yt-dlp → 页面截流 → 自定义） */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const URL = process.argv[2] || 'https://www.acfun.cn/v/ac46577102';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
env.PATH = 'C:\\Windows\\System32;C:\\Windows';

const child = spawn(EXE, ['--remote-debugging-port=9444'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', (d) => process.stdout.write('[app] ' + d));
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9444/json');
      const list = await r.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch (_) { /* not up */ }
    await sleep(400);
  }
  throw new Error('CDP 目标没出现');
}

function cdp(url) {
  const ws = new WebSocket(url);
  let seq = 0;
  const pending = new Map();
  const ready = new Promise((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error('ws error')); });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };
  const send = async (method, params = {}) => {
    await ready;
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };
  return { send, close: () => ws.close() };
}

(async () => {
  const target = await findTarget();
  const c = cdp(target.webSocketDebuggerUrl);

  const evalJs = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await sleep(2500);

  const info = await evalJs('window.api.info()');
  const yt = await evalJs('window.api.ytdlpSites()');
  console.log('app:info   :', JSON.stringify(info));
  console.log('yt-dlp     :', yt.version, '·', yt.sites, 'sites');

  const t0 = Date.now();
  const r = await evalJs(`window.api.resolveUrl(${JSON.stringify(URL)})`);
  const ms = Date.now() - t0;

  if (!r.ok) {
    console.log('RESOLVE FAIL', ms + 'ms');
    console.log(r.error);
    c.close(); child.kill();
    process.exit(1);
  }

  console.log('RESOLVE OK ', ms + 'ms');
  console.log('  kind :', r.data.kind);
  console.log('  title:', r.data.title);
  console.log('  note :', r.data.note);
  console.log('  video:', String(r.data.videoUrl).slice(0, 80));
  console.log('  audio:', r.data.audioUrl ? 'yes' : 'no');
  console.log('  hdrs :', Object.keys(r.data.headers || {}).join(','));

  // 界面上也要能看到站点数
  await evalJs('document.querySelector(\'.nav-item[data-id="url-extract"]\') && document.querySelector(\'.nav-item[data-id="url-extract"]\').click()');
  await sleep(900);
  const hint = await evalJs('(document.querySelector("#urlInput") && document.querySelector("#urlInput").parentElement.querySelector(".urlhint")) ? document.querySelector("#urlInput").parentElement.querySelector(".urlhint").textContent : ""');
  console.log('UI hint    :', hint);

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'url-panel.png'), Buffer.from(shot.data, 'base64'));

  c.close();
  child.kill();
  await sleep(600);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
