'use strict';
const { spawn } = require('node:child_process');
const EXE = 'E://视频提取//视频提取 Studio\\视频提取 Studio.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(EXE, ['--remote-debugging-port=9555'], { env, stdio: 'ignore' });
(async () => {
  let t;
  for (let i = 0; i < 60; i++) {
    try { const l = await (await fetch('http://127.0.0.1:9555/json')).json(); t = l.find(x => x.type === 'page'); if (t) break; } catch (_) {}
    await sleep(400);
  }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let seq = 0; const pend = new Map();
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } };
  const ev = (expr) => new Promise((res) => { const id = ++seq; pend.set(id, (r) => res(r.result && r.result.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });
  await sleep(8000);
  console.log('before  :', await ev('document.querySelector(".nav-item.active") && document.querySelector(".nav-item.active").dataset.id'));
  await ev('document.querySelector(\'.nav-item[data-id="url-extract"]\').click()');
  await sleep(700);
  console.log('after   :', await ev('document.querySelector(".nav-item.active") && document.querySelector(".nav-item.active").dataset.id'));
  console.log('actives :', await ev('[...document.querySelectorAll(".nav-item.active")].map(n=>n.dataset.id).join(",")'));
  ws.close(); child.kill(); process.exit(0);
})();
