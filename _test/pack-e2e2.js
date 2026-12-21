'use strict';

/* 便携包验证：PATH 里故意不含 ffmpeg，确认全部走 resources/bin 内置二进制 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const MEDIA = path.join(__dirname, 'sample.mp4');
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
// 关键：把 PATH 砍到只剩系统目录，机器上就算装过 ffmpeg 也找不到
env.PATH = 'C:\\Windows\\System32;C:\\Windows';

const child = spawn(EXE, ['--remote-debugging-port=9333', MEDIA], {
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (d) => process.stdout.write('[app] ' + d));
child.stderr.on('data', (d) => process.stderr.write('[err] ' + d));

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9333/json');
      const list = await r.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch (_) { /* not up yet */ }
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
  console.log('APP INFO   :', JSON.stringify(info, null, 2));

  const asrEnv = await evalJs('window.api.asrEnv()');
  console.log('ASR ENV    :', JSON.stringify(asrEnv));

  const probe = await evalJs(`window.api.probe(${JSON.stringify(MEDIA)})`);
  console.log('PROBE      :', probe.ok, probe.ok ? JSON.stringify(probe.data).slice(0, 220) : probe.error);

  const dirs = await evalJs('window.api.getDirs()');
  console.log('DIRS       :', JSON.stringify(dirs));

  console.log('FILECARD   :', await evalJs('document.querySelector(".fc-title") && document.querySelector(".fc-title").textContent'));

  // 文案提取全流程
  await evalJs('document.querySelector(\'.nav-item[data-id="subtitle"]\').click()');
  await sleep(1000);
  await evalJs('document.getElementById("subGo").click()');

  const shot = async (name) => {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
    console.log('SHOT       :', name);
  };
  await sleep(1800);
  await shot('pack2-running');

  let items = 0;
  for (let i = 0; i < 45; i++) {
    items = await evalJs('document.querySelectorAll(".sub-item").length');
    if (items > 0) break;
    await sleep(1000);
  }
  console.log('SEGMENTS   :', items);
  console.log('STATUS     :', await evalJs('document.getElementById("subStatus").textContent'));
  await shot('pack2-done');

  if (items > 0) {
    await evalJs('document.getElementById("subCopy").click()');
    await sleep(600);
    console.log('AFTER COPY :', await evalJs('document.getElementById("subStatus").textContent'));
  } else {
    console.log('ERROR TEXT :', await evalJs('document.getElementById("subStatus").textContent'));
  }

  c.close();
  child.kill();
  await sleep(800);
  process.exit(items > 0 ? 0 : 1);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
