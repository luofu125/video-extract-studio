'use strict';

/* 打包版：在线更新页 + 爆款数据刷新 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const MODELS = 'E:\\视频提取\\视频提取 Studio\\resources\\models';
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const AC = 'https://www.acfun.cn/v/ac46577102';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9777'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9777/json')).json();
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (p) return p;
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
  const ev = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };
  const shot = async (n) => {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, n + '.png'), Buffer.from(r.data, 'base64'));
    console.log('SHOT', n);
  };

  await sleep(3000);

  // ---- 在线更新页 ----
  await ev('document.querySelector(\'.nav-item[data-id="online"]\').click()');
  await sleep(3000);
  console.log('ytVer   :', await ev('document.getElementById("ytVer").textContent'));
  console.log('mrows   :', await ev('document.querySelectorAll(".wb-mrow").length'));
  console.log('installed:', await ev('[...document.querySelectorAll(".wb-ok")].map(x=>x.textContent).join(",")'));
  await shot('on1-page');

  // 下载最小模型
  const dl = await ev('!!document.querySelector(\'[data-dl="tiny-q5_1"]\')');
  if (dl) {
    await ev('document.querySelector(\'[data-dl="tiny-q5_1"]\').click()');
    // 镜像慢，不等下完，只看进度条有没有动起来（百分比 + 速度 + 剩余）
    let shown = 0;
    for (let i = 0; i < 90; i++) {
      await sleep(1000);
      const t = await ev('(document.querySelector(\'.wb-mrow[data-model="tiny-q5_1"] .wb-mbar span\')||{}).textContent || ""');
      if (t && t.includes('%') && shown < 4 && i % 5 === 0) { console.log(`  +${i + 1}s`, t); shown++; }
      const done = await ev('!!document.querySelector(\'.wb-mrow[data-model="tiny-q5_1"] .wb-ok\')');
      if (done) { console.log('  完成于 +' + (i + 1) + 's'); break; }
    }
    console.log('bar     :', await ev('(document.querySelector(\'.wb-mrow[data-model="tiny-q5_1"] .wb-mbar\')||{}).className || ""'));
    console.log('tiny    :', await ev('document.querySelector(\'.wb-mrow[data-model="tiny-q5_1"]\').textContent.replace(/\\s+/g," ").trim()'));
  }
  console.log('file    :', fs.existsSync(path.join(MODELS, 'ggml-tiny-q5_1.bin'))
    ? (fs.statSync(path.join(MODELS, 'ggml-tiny-q5_1.bin')).size / 1048576).toFixed(1) + ' MB' : 'MISSING');
  await shot('on2-downloaded');

  // 检查 yt-dlp 更新
  await ev('document.getElementById("ytUpd").click()');
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const t = await ev('document.getElementById("ytUpd").textContent');
    if (t.includes('检查')) break;
  }
  console.log('update  :', (await ev('document.getElementById("ytLog").textContent')).slice(0, 160).replace(/\n/g, ' | '));
  await shot('on3-updated');

  // ---- 爆款库：加一条带链接的，刷新 ----
  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(1500);
  await ev('document.getElementById("wbAdd").click()');
  await sleep(600);
  await ev(`(function(){
    document.getElementById('nTitle').value = 'AcFun 测试';
    document.getElementById('nUrl').value = ${JSON.stringify(AC)};
    document.getElementById('nLike').value = '1';
    return true;
  })()`);
  await ev('document.getElementById("wbDoAdd").click()');
  await sleep(1200);
  await ev('document.querySelector(".wb-card").click()');
  await sleep(800);

  console.log('before  : like=', await ev('document.getElementById("vLike").value'),
    'title=', await ev('document.getElementById("vTitle").value'));

  await ev('document.getElementById("wbRefreshOne").click()');
  for (let i = 0; i < 70; i++) {
    await sleep(1000);
    const t = await ev('document.getElementById("wbRefreshOne") ? document.getElementById("wbRefreshOne").textContent : ""');
    if (t.includes('刷新数据')) break;
  }
  console.log('after   : like=', await ev('document.getElementById("vLike").value'),
    'author=', await ev('document.getElementById("vAuthor").value'));
  console.log('toast   :', await ev('(document.getElementById("wbToast")||{}).textContent || ""'));
  await shot('on4-refreshed');

  // 收尾：把测试写进去的条目删掉，别留在用户数据里
  const leftovers = await ev('[...document.querySelectorAll(".wb-card")].filter(c=>c.querySelector(".wb-title").textContent.startsWith("AcFun 测试")).map(c=>c.dataset.id)');
  for (const id of leftovers) {
    await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(id)} }})`);
  }
  console.log('清理测试条目:', leftovers.length);

  c.close();
  child.kill();
  await sleep(600);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
