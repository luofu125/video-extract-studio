'use strict';

/* 打包版：内容工作台 UI 全链路 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9666'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9666/json')).json();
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
  const ready = new Promise((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error('ws')); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(m.error.message)); else resolve(m.result);
    }
  };
  const send = async (method, params = {}) => {
    await ready;
    const id = ++seq;
    return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  };
  return { send, close: () => ws.close() };
}

(async () => {
  const target = await findTarget();
  const c = cdp(target.webSocketDebuggerUrl);
  const evalJs = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' :: ' + (r.exceptionDetails.exception || {}).description);
    return r.result.value;
  };
  const shot = async (name) => {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
    console.log('SHOT', name);
  };

  await sleep(3000);

  // 1) 进入爆款库
  await evalJs('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(1500);
  console.log('title   :', await evalJs('document.getElementById("toolTitle").textContent'));
  console.log('navactive:', await evalJs('document.querySelector(".nav-item.active").dataset.id'));
  console.log('empty   :', await evalJs('!!document.querySelector(".empty-hint")'));
  await shot('wb1-empty');

  // 2) 新增一条
  await evalJs('document.getElementById("wbAdd").click()');
  await sleep(600);
  await evalJs(`(function(){
    document.getElementById('nTitle').value = '为什么你的视频没人看';
    document.getElementById('nAuthor').value = '测试作者';
    document.getElementById('nUrl').value = 'https://www.douyin.com/video/123';
    document.getElementById('nLike').value = '12000';
    document.getElementById('nComment').value = '300';
    document.getElementById('nText').value = '你有没有发现，同样一条内容，别人发就火，你发就沉。\\n问题不在内容，在开头三秒。';
    return true;
  })()`);
  await evalJs('document.getElementById("wbDoAdd").click()');
  await sleep(1200);
  console.log('cards   :', await evalJs('document.querySelectorAll(".wb-card").length'));
  await shot('wb2-list');

  // 3) 打开详情
  await evalJs('document.querySelector(".wb-card").click()');
  await sleep(800);
  console.log('detail  :', await evalJs('!!document.getElementById("vText")'));
  console.log('text    :', (await evalJs('document.getElementById("vText").value')).slice(0, 30));
  console.log('decboxes:', await evalJs('document.querySelectorAll("[data-dec]").length'));
  await shot('wb3-detail');

  // 4) 存为素材 → 看板
  await evalJs('document.getElementById("wbToMat").click()');
  await sleep(1200);
  await evalJs('document.querySelector(\'.nav-item[data-id="wb-material"]\').click()');
  await sleep(1200);
  console.log('mcards  :', await evalJs('document.querySelectorAll(".wb-mcard").length'));
  console.log('mcode   :', await evalJs('document.querySelector(".wb-mcode") ? document.querySelector(".wb-mcode").textContent : ""'));
  await shot('wb4-board');

  // 5) 推进一格
  await evalJs('document.querySelector(\'[data-move][data-dir="1"]\').click()');
  await sleep(900);
  console.log('after → :', await evalJs('[...document.querySelectorAll(".wb-col-head")].map(h=>h.textContent).join(" | ")'));

  // 6) 数据复盘
  await evalJs('document.querySelector(\'.nav-item[data-id="wb-review"]\').click()');
  await sleep(1500);
  console.log('stats   :', await evalJs('[...document.querySelectorAll(".wb-stat b")].map(b=>b.textContent).join(" / ")'));
  await shot('wb5-review');

  // 7) 对标账号
  await evalJs('document.querySelector(\'.nav-item[data-id="wb-bench"]\').click()');
  await sleep(1200);
  await evalJs('document.getElementById("wbAddA").click()');
  await sleep(600);
  await evalJs(`(function(){
    document.getElementById('aName').value = '对标账号A';
    document.getElementById('aFans').value = '12.3w';
    document.getElementById('aWhy').value = '选题结构清楚';
    return true;
  })()`);
  await evalJs('document.getElementById("wbDoAddA").click()');
  await sleep(1000);
  console.log('accounts:', await evalJs('document.querySelectorAll(".wb-card").length'));
  await shot('wb6-bench');

  const root = await evalJs('window.api.wbState().then(r=>r.root)');
  console.log('root    :', root);
  console.log('files   :', fs.readdirSync(root).join(' | '));

  c.close();
  child.kill();
  await sleep(600);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
