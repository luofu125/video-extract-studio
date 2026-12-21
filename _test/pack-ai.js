'use strict';

/* 打包版：一键拆解（本地 mock LLM）+ HLS 标记 */

const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const EXE = process.env.PKG_EXE || 'E:\\视频提取\\视频提取 Studio\\视频提取 Studio.exe';
const CFG = path.join(process.env.APPDATA, '视频提取 Studio', 'config.json');
const BAK = CFG + '.testbak';
const OUT = path.join(__dirname, 'shots');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MOCK = `① 一句话结论：用「分手原因」这种反常识提问制造认知缺口，靠评论区对号入座拿到互动。
② 人群洞察：目标人群 / 25-35 岁情感困惑期用户；核心人群 / 正在纠结是否分手的人；泛化人群 / 对亲密关系好奇的旁观者；表面诉求 / 想知道答案；原始欲望 / 为自己的选择找一个理由。
③ 触发场景：时空锚点 / 深夜独处刷手机；核心痛点 / 关系里说不清的疲惫；场景画面 / 躺在床上把手机举在脸上方，屏幕光照亮半张脸。
④ 内容框架：开场钩子「为什么只有爱情的关系走不长远」用反常识制造停顿；分段结构 1 抛问题 2 拆原因 3 给对照 4 收束；收尾钩子「所以你现在的关系，是哪一种」；金句「爱情是起点，不是全部」。
⑤ 表达特征 + 复刻要点：说话方式 / 第二人称直呼；节奏 / 短句三连；人设 / 冷静旁观者；镜头 / 半身口播无花字；可复用结构 / 反常识提问→三段拆解→反问收尾；禁止照搬 / 具体案例与个人经历；差异化建议 / 换成自己的职业场景。`;

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    console.log('[mock] hit', req.url, 'len', body.length);
    if (req.url.includes('401')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: '1000', message: '令牌已过期或验证不正确' } }));
      return;
    }
    let reqModel = 'mock-model';
    let think = null;
    try {
      const j = JSON.parse(body);
      reqModel = j.model || reqModel;
      think = j.thinking || null;
    } catch (_) { /* 忽略 */ }
    if (reqModel === 'override-model') console.log('[mock] override 生效, thinking=', JSON.stringify(think));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      model: reqModel,
      choices: [{ message: { role: 'assistant', content: MOCK } }],
      usage: { prompt_tokens: 320, completion_tokens: 480 },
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
  // 备份用户配置，测试结束还原
  let bak = null;
  try { bak = fs.readFileSync(CFG, 'utf8'); } catch (_) { bak = null; }
  fs.writeFileSync(BAK, bak || '{}', 'utf8');

  await new Promise((r) => server.listen(8799, '127.0.0.1', r));
  console.log('mock llm on 8799');

  const child = spawn(EXE, ['--remote-debugging-port=9888'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stderr.on('data', (d) => {
    const s = d.toString();
    if (!/NODE_OPTIONs|tRNS/.test(s)) process.stderr.write('[err] ' + s);
  });

  const target = await findTarget(9888);
  const c = cdp(target.webSocketDebuggerUrl);
  const ev = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
    return r.result.value;
  };

  await sleep(3000);

  // 预设按钮：点了要填对值 + 有选中态
  await ev('document.querySelector(\'.nav-item[data-id="online"]\').click()');
  await sleep(2500);
  await ev('document.querySelector(\'[data-preset="zhipu"]\').click()');
  await sleep(300);
  console.log('预设 地址:', await ev('document.getElementById("aiBase").value'));
  console.log('预设 模型:', await ev('document.getElementById("aiModel").value'));
  console.log('选中态  :', await ev('(document.querySelector("#aiPresets .on")||{}).dataset ? document.querySelector("#aiPresets .on").dataset.preset : "none"'));
  console.log('提示    :', (await ev('document.getElementById("aiPresetHint").textContent')).slice(0, 40));

  // 配置 AI 指向 mock
  const cfg = await ev(`window.api.aiConfig(${JSON.stringify({
    baseUrl: 'http://127.0.0.1:8799/v1', model: 'mock-model', apiKey: 'test-key',
  })})`);
  console.log('aiConfig:', JSON.stringify(cfg));

  const test = await ev('window.api.aiChat({ system: "x", user: "说通", maxTokens: 16 })');
  console.log('aiChat  :', test.ok ? 'OK ' + test.text.slice(0, 20) : 'FAIL ' + test.error);

  // 401 要带排查提示
  await ev(`window.api.aiConfig({ baseUrl: 'http://127.0.0.1:8799/v1-401', model: 'x', apiKey: 'abc' })`);
  const r401 = await ev('window.api.aiChat({ system: "x", user: "y" })');
  console.log('401 err :', r401.error);
  console.log('401 hint:', (r401.hint || '(空)').slice(0, 50));
  // override：测试连通应使用「当前填写值」而不是已保存配置
  const ov = await ev(`window.api.aiChat({ system:'x', user:'y', override:{ baseUrl:'http://127.0.0.1:8799/v1', model:'override-model', apiKey:'k' } })`);
  console.log('override:', ov.ok, '| model =', ov.model);

  // 换回 mock
  await ev(`window.api.aiConfig(${JSON.stringify({ baseUrl: 'http://127.0.0.1:8799/v1', model: 'mock-model', apiKey: 'test-key' })})`);

  // 造一条已有文案的爆款
  const add = await ev(`window.api.wbMutate({action:'viral.add', payload:{
    title:'为什么只有爱情的关系走不长远', platform:'douyin',
    url:'https://v.douyin.com/Q6fz2m23VMCs/',
    like: 1200, comment: 88, collect: 300, share: 12,
    copyText:'为什么只有爱情的关系走不长远。因为爱情只是起点。第一，它解决不了日常。第二，它扛不住时间。所以你现在的关系，是哪一种。'
  }})`);
  const vid = add.state.virals[0].id;
  console.log('viral   :', vid);

  // 进详情，点一键拆解
  await ev('document.querySelector(\'.nav-item[data-id="wb-viral"]\').click()');
  await sleep(1500);
  await ev('document.querySelector(".wb-card").click()');
  await sleep(900);

  await ev('document.getElementById("wbAutoDec").click()');
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const done = await ev('!!document.querySelector("[data-dec]") && document.querySelector("[data-dec]").value.length > 0');
    if (done) break;
  }

  const filled = await ev('[...document.querySelectorAll("[data-dec]")].map(t=>t.value.length).join(",")');
  console.log('5 段长度:', filled);
  console.log('status  :', await ev('document.getElementById("wbAutoStatus") ? document.getElementById("wbAutoStatus").textContent : ""'));
  console.log('第一段  :', (await ev('document.querySelector("[data-dec]").value')).slice(0, 60));

  const shot = await c.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'ai-decomposed.png'), Buffer.from(shot.data, 'base64'));

  // HLS 标记
  const ac = await ev(`window.api.resolveUrl('https://www.acfun.cn/v/ac46577102')`);
  console.log('acfun   :', ac.ok ? `kind=${ac.data.kind} hls=${ac.data.hls} dur=${ac.data.duration}` : 'FAIL ' + ac.error);
  if (ac.ok) console.log('note    :', ac.data.note);

  c.close();
  child.kill();
  await sleep(800);

  // 还原配置
  try {
    fs.writeFileSync(CFG, bak || '{}', 'utf8');
    fs.unlinkSync(BAK);
  } catch (_) { /* 忽略 */ }

  server.close();
  console.log('done');
  process.exit(0);
})().catch((e) => {
  console.error('FAIL', e.message);
  try { server.close(); } catch (_) { /* 忽略 */ }
  process.exit(1);
});
