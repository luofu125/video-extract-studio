'use strict';

/* 验证：列表删除按钮 + 刷新耗时 */

const { spawn } = require('node:child_process');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9944'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9944/json')).json();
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

  // 造两条测试数据：一条抖音（会被跳过），一条 AcFun（真去刷）
  await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'删除测试A', platform:'douyin', url:'https://www.douyin.com/video/7716810423139405110' }})`);
  await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'删除测试B', platform:'other', url:'https://www.acfun.cn/v/ac46577102' }})`);

  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(2500);

  const before = await ev('document.querySelectorAll(".wb-card").length');
  const delCount = await ev('document.querySelectorAll("[data-del]").length');
  console.log('卡片数:', before, '| 删除按钮数:', delCount);

  // 找到「删除测试A」那张卡
  const idx = await ev('[...document.querySelectorAll(".wb-card")].findIndex(c=>c.querySelector(".wb-title").textContent==="删除测试A")');
  console.log('测试A 卡片下标:', idx);
  await ev(`document.querySelectorAll("[data-del]")[${idx}].click()`);
  await sleep(500);
  console.log('确认框出现:', await ev('!!document.querySelector(".wb-dialog")'),
    '| 文案:', (await ev('(document.querySelector(".wb-dialog-msg")||{}).textContent || ""')).slice(0, 28));

  await ev('document.querySelector("[data-yes]").click()');
  await sleep(1500);
  const after = await ev('document.querySelectorAll(".wb-card").length');
  console.log('删除后卡片数:', after, '| 减少:', before - after);
  console.log('toast:', await ev('(document.getElementById("wbToast")||{}).textContent || ""'));

  // 刷新耗时
  const t0 = Date.now();
  await ev('document.getElementById("wbRefreshAll").click()');
  let lastBar = '';
  for (let i = 0; i < 150; i++) {
    await sleep(1000);
    const bar = await ev('(document.getElementById("wbRefreshBar")||{}).textContent || ""');
    if (bar && bar !== lastBar) { console.log(`  +${i + 1}s`, bar.slice(0, 56)); lastBar = bar; }
    const busy = await ev('(() => { const b = document.getElementById("wbRefreshAll"); return b ? b.disabled : false; })()');
    if (!busy) break;
  }
  console.log(`刷新总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('toast:', await ev('(document.getElementById("wbToast")||{}).textContent || ""'));

  // 清理剩下的测试数据
  const ids = await ev('[...document.querySelectorAll(".wb-card")].filter(c=>c.querySelector(".wb-title").textContent.startsWith("删除测试")).map(c=>c.dataset.id)');
  for (const id of ids) {
    await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(id)} }})`);
  }
  console.log('清理测试条目:', ids.length);

  c.close();
  child.kill();
  await sleep(500);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
