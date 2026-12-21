'use strict';

/* 对「打包后的 exe」做端到端验证：走 CDP 驱动真实界面 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const MEDIA = path.join(__dirname, 'sample.mp4');
const OUT = path.join(__dirname, 'shots');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;   // 否则 exe 会退化成 node

const child = spawn(EXE, ['--remote-debugging-port=9222', MEDIA], {
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (d) => process.stdout.write('[app] ' + d));
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9222/json');
      const list = await r.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch (_) { /* 还没起来 */ }
    await sleep(400);
  }
  throw new Error('CDP 目标没出现');
}

function cdp(url) {
  const ws = new WebSocket(url);
  let seq = 0;
  const pending = new Map();

  const ready = new Promise((res, rej) => {
    ws.onopen = () => res();
    ws.onerror = (e) => rej(new Error('ws error'));
  });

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
  console.log('target:', target.title);
  const c = cdp(target.webSocketDebuggerUrl);

  const evalJs = async (expr) => {
    const r = await c.send('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true,
    });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await sleep(2500);

  // 1) 载入的本地文件是否进来了
  console.log('filecard:', await evalJs('document.querySelector(".fc-title").textContent'));

  // 2) 切到文案提取
  await evalJs('document.querySelector(\'.nav-item[data-id="subtitle"]\').click()');
  await sleep(1200);
  console.log('subview hidden:', await evalJs('document.getElementById("subView").hidden'));

  // 3) 解析
  await evalJs('document.getElementById("subGo").click()');
  await sleep(2500);
  console.log('phase:', await evalJs('document.getElementById("subStatus").textContent'));

  const shot = async (name) => {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
    console.log('shot ->', name);
  };
  await shot('p1-running');

  // 4) 等结果
  let items = 0;
  for (let i = 0; i < 40; i++) {
    items = await evalJs('document.querySelectorAll(".sub-item").length');
    if (items > 0) break;
    await sleep(1000);
  }
  console.log('segments rendered:', items);
  console.log('status:', await evalJs('document.getElementById("subStatus").textContent'));
  await shot('p2-done');

  if (items === 0) {
    console.log('ERROR TEXT:', await evalJs('document.getElementById("subStatus").textContent'));
  }

  // 5) 复制 + 下载
  if (items > 0) {
    await evalJs('document.getElementById("subCopy").click()');
    await sleep(600);
    console.log('after copy:', await evalJs('document.getElementById("subStatus").textContent'));
  }

  c.close();
  child.kill();
  await sleep(800);
  process.exit(0);
})().catch(async (e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
