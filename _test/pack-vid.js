'use strict';

/* 验证：爆款详情页内嵌播放器 */

const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(EXE, ['--remote-debugging-port=9966'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
child.stderr.on('data', (d) => {
  const s = d.toString();
  if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
});

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9966/json')).json();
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

  // 造一条带 AcFun 链接的测试数据（AcFun 是单文件流，转封装路径另测过）
  await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'播放器测试', platform:'other', url:'https://www.acfun.cn/v/ac46577102' }})`);

  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(2200);

  const idx = await ev('[...document.querySelectorAll(".wb-card")].findIndex(c=>c.querySelector(".wb-title").textContent==="播放器测试")');
  console.log('卡片下标:', idx);
  await ev(`document.querySelectorAll(".wb-card")[${idx}].click()`);
  await sleep(900);

  console.log('播放区存在:', await ev('!!document.getElementById("wbVidBox")'));
  console.log('播放按钮:', await ev('(document.getElementById("wbVidPlay")||{}).textContent || "无"'));

  await ev('document.getElementById("wbVidPlay").click()');
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const st = await ev(`(() => {
      const v = document.querySelector('.wb-video');
      const a = document.querySelector('.wb-vidaudio');
      return JSON.stringify({
        hasVideo: !!v, src: v ? v.src.slice(0, 40) : '',
        ready: v ? v.readyState : -1,
        dur: v && isFinite(v.duration) ? Math.round(v.duration) : 0,
        playing: v ? !v.paused : false,
        audio: !!a && !!a.src,
        hint: (document.getElementById('wbVidHint')||{}).textContent || ''
      });
    })()`);
    const o = JSON.parse(st);
    if (i % 4 === 0 || o.ready >= 1) console.log(`  +${i + 1}s`, st);
    if (o.ready >= 1) break;
  }

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'wb-video.png'), Buffer.from(shot.data, 'base64'));

  // 清理
  const id = await ev(`(() => { const b=[...document.querySelectorAll('.wb-card')]; return null; })()`);
  await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify('__none__')} }})`).catch(() => {});
  const all = await ev('window.api.wbState()');
  const t = all.state.virals.find((v) => v.title === '播放器测试');
  if (t) await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(t.id)} }})`);
  console.log('已清理测试条目:', t ? t.id : '无');

  c.close();
  child.kill();
  await sleep(500);
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  child.kill();
  process.exit(1);
});
