'use strict';

/* 验证：存入爆款库后自动抓数据 + 非 http 协议不弹系统框 */

const { spawn } = require('node:child_process');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9955'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9955/json')).json();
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

  // 1) 非 http 协议不该弹系统框（这里只验证会被拦，不会真的调起外部程序）
  const blocked = await ev(`window.open('bitbrowser://probe', '_blank') === null`);
  console.log('bitbrowser 被拦:', blocked);

  // 2) 存入爆款库 → 自动抓数据
  await ev('document.querySelector(\'.nav-item[data-id="url-extract"]\').click()');
  await sleep(800);

  const before = await ev('(async()=>{const s=await window.api.wbState(); return s.state.virals.length})()');
  console.log('存入前条数:', before);

  await ev(`(() => {
    const inp = document.getElementById('urlInput');
    inp.value = 'https://www.acfun.cn/v/ac46577102';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await ev('document.getElementById("urlParseBtn").click()');

  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const has = await ev('!!document.getElementById("urlToViral")');
    if (has) break;
  }
  console.log('解析完成，点存入');
  await ev('document.getElementById("urlToViral").click()');

  let status = '';
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    status = await ev('(document.getElementById("urlStatus")||{}).textContent || ""');
    if (/自动抓取|拿不到互动数|没给互动数|抓取失败/.test(status)) break;
  }
  console.log('状态:', status);

  const st0 = await ev('window.api.wbState()');
  const st = st0.state;
  const after = st.virals.length;
  const added = st.virals.reduce((b, v) => (!b || (parseInt(v.id.replace(/\\D/g, ''), 10) || 0) > (parseInt(b.id.replace(/\\D/g, ''), 10) || 0) ? v : b), null);
  console.log('存入后条数:', after, '| 新增:', added ? added.id : '-');
  console.log('新增条目 赞/评/藏:', added && added.like, '/', added && added.comment, '/', added && added.collect,
    '| refreshedAt:', added && added.refreshedAt ? '有' : '无');

  // 清理
  if (added) await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(added.id)} }})`);
  console.log('已清理测试条目');

  c.close();
  child.kill();
  await sleep(500);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
