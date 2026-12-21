'use strict';

/* 验证：抖音链接走页面截流后，一键拆解能否进入「转录中」而不是立刻报错 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const DY = 'https://www.douyin.com/video/7716810423139405110';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9911'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9911/json')).json();
      const p = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (p) return p;
    } catch (_) { /* not up */ }
    await sleep(400);
  }
  throw new Error('CDP 没起来');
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

  await sleep(3000);

  const add = await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'抖音一键拆解测试', platform:'douyin', url:${JSON.stringify(DY)}
  }})`);
  const vid = add.state.virals.find((v) => v.title === '抖音一键拆解测试').id;
  console.log('viral:', vid);

  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(1500);
  await ev('document.querySelector(".wb-card").click()');
  await sleep(900);

  const t0 = Date.now();
  await ev('document.getElementById("wbAutoDec").click()');

  let last = '';
  for (let i = 0; i < 45; i++) {
    await sleep(1000);
    const st = await ev('document.getElementById("wbAutoStatus") ? document.getElementById("wbAutoStatus").textContent : ""');
    const err = await ev('(() => { const e = document.getElementById("wbAutoStatus"); return e ? e.classList.contains("err") : false; })()');
    if (st !== last) { console.log(`  +${((Date.now() - t0) / 1000).toFixed(0)}s`, err ? 'ERR' : '   ', st); last = st; }
    if (st.includes('转录中')) break;
    if (err) break;
  }

  console.log('最终状态:', last);
  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(__dirname, 'shots', 'dy-auto.png'), Buffer.from(shot.data, 'base64'));

  // 清掉测试条目
  await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(vid)} }})`);

  c.close();
  child.kill();
  await sleep(500);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
