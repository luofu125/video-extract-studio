'use strict';

/* 验证：编号列表能解析 + 输出被截断时会报缺哪几段 */

const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const CFG = path.join(process.env.APPDATA, '视频提取 Studio', 'config.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 用「1. 2. 3.」而不是圆圈数字，测退化解析
const NUMBERED = `1. 用反常识提问制造认知缺口，靠评论区对号入座。
2. 目标人群：情感困惑期；表面诉求：想知道答案；原始欲望：为选择找理由。
3. 深夜独处刷手机，躺在床上举着手机。
4. 开场抛问题，中间拆三条原因，结尾反问。
5. 第二人称直呼，短句三连，冷静旁观者人设。禁止照搬具体案例。`;

// 只输出 ①②，模拟被 max_tokens 截断
const PARTIAL = `① 用反常识提问制造认知缺口。
② 目标人群：情感困惑期用户。`;

let mode = 'numbered';

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const text = mode === 'numbered' ? NUMBERED : PARTIAL;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      model: 'mock-model',
      choices: [{ message: { content: text }, finish_reason: mode === 'partial' ? 'length' : 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 60 },
    }));
  });
});

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

async function findTarget(port) {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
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
  let bak = null;
  try { bak = fs.readFileSync(CFG, 'utf8'); } catch (_) { /* 无配置 */ }

  await new Promise((r) => server.listen(8801, '127.0.0.1', r));

  const child = spawn(EXE, ['--remote-debugging-port=9922'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', (d) => {
    const s = d.toString();
    if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
  });

  const target = await findTarget(9922);
  const c = cdp(target.webSocketDebuggerUrl);
  const ev = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await sleep(3000);
  await ev(`window.api.aiConfig(${JSON.stringify({ baseUrl: 'http://127.0.0.1:8801/v1', model: 'mock-model', apiKey: 'k' })})`);

  const mk = async (title) => {
    const r = await ev(`window.api.wbMutate({action:'viral.add', payload:{
      title:${JSON.stringify(title)}, platform:'other',
      copyText:'为什么只有爱情的关系走不长远。因为爱情只是起点。第一，它解决不了日常。'
    }})`);
    return r.state.virals.find((v) => v.title === title).id;
  };

  // ---- 用例 1：编号列表 ----
  const id1 = await mk('解析测试A');
  const r1 = await ev(`window.api.wbAutoDecompose({ viralId: ${JSON.stringify(id1)} })`);
  console.log('A 编号列表 → filled:', r1.filled, '| missing:', JSON.stringify(r1.missing || []), '| truncated:', r1.truncated);
  console.log('  ①:', (r1.state.virals.find((v) => v.id === id1).decompose.conclusion || '').slice(0, 40));
  console.log('  ⑤:', (r1.state.virals.find((v) => v.id === id1).decompose.style || '').slice(0, 40));

  // ---- 用例 2：被截断 ----
  mode = 'partial';
  const id2 = await mk('解析测试B');
  const r2 = await ev(`window.api.wbAutoDecompose({ viralId: ${JSON.stringify(id2)} })`);
  console.log('B 截断   → filled:', r2.filled, '| missing:', JSON.stringify(r2.missing || []), '| truncated:', r2.truncated);

  // 清掉测试条目
  for (const id of [id1, id2]) {
    await ev(`window.api.wbMutate({action:'viral.remove', payload:{ id: ${JSON.stringify(id)} }})`);
  }

  c.close();
  child.kill();
  await sleep(600);
  try { if (bak) fs.writeFileSync(CFG, bak, 'utf8'); } catch (_) { /* 忽略 */ }
  server.close();
  console.log('done');
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  try { server.close(); } catch (_) { /* 忽略 */ }
  process.exit(1);
});
