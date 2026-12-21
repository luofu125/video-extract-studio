'use strict';

/* 验证：详情页播放器在「单文件直链」路径上能真的播起来（本地起服务，不走外网） */

const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const SAMPLE = path.join(__dirname, 'sample.mp4');
const OUT = path.join(__dirname, 'shots');
const PORT = 8877;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const server = http.createServer((req, res) => {
  const st = fs.statSync(SAMPLE);
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d+)-(\d*)/.exec(range);
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : st.size - 1;
    res.writeHead(206, {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${start}-${end}/${st.size}`,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(SAMPLE, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
  fs.createReadStream(SAMPLE).pipe(res);
});

const child = spawn(EXE, ['--remote-debugging-port=9977'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9977/json')).json();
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
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

  const target = await findTarget();
  const c = cdp(target.webSocketDebuggerUrl);
  const ev = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('EVAL[' + expr.slice(0, 70) + '] -> ' + (r.exceptionDetails.text || '') + ' ' + ((r.exceptionDetails.exception || {}).description || ''));
    return r.result.value;
  };

  await sleep(3000);

  const url = `http://127.0.0.1:${PORT}/sample.mp4`;
  await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'播放器直链测试', platform:'other', url:${JSON.stringify(url)} }})`);

  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(2200);

  // 用 id 定位：自动刷新可能把标题改掉，按标题找会失手
  const st0 = await ev('window.api.wbState()');
  const mine = st0.state.virals.find((v) => v.url && v.url.includes('127.0.0.1'));
  console.log('新条目:', mine ? mine.id : '没找到');
  await ev(`document.querySelector('.wb-card[data-id="${mine.id}"]').click()`);
  await sleep(900);

  console.log('播放区:', await ev('!!document.getElementById("wbVidBox")'));
  await ev('document.getElementById("wbVidPlay").click()');

  let last = null;
  for (let i = 0; i < 30; i++) {
    await sleep(1000);
    const st = await ev(`(() => {
      const v = document.querySelector('.wb-video');
      return JSON.stringify({
        ready: v ? v.readyState : -1,
        dur: v && isFinite(v.duration) ? Math.round(v.duration) : 0,
        w: v ? v.videoWidth : 0,
        playing: v ? !v.paused : false,
        cur: v ? Math.round(v.currentTime * 10) / 10 : 0,
        hint: (document.getElementById('wbVidHint')||{}).textContent || ''
      });
    })()`);
    if (st !== last) { console.log(`  +${i + 1}s`, st); last = st; }
    const o = JSON.parse(st);
    if (o.w > 0 && o.cur > 0.5) break;
  }

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'wb-video-direct.png'), Buffer.from(shot.data, 'base64'));

  // 清理
  const all = await ev('window.api.wbState()');
  const t = all.state.virals.find((v) => v.url && v.url.includes('127.0.0.1'));
  if (t) await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(t.id)} }})`);
  console.log('已清理:', t ? t.id : '无');

  c.close();
  child.kill();
  await sleep(400);
  server.close();
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  try { server.close(); } catch (_) { /* 忽略 */ }
  child.kill();
  process.exit(1);
});
