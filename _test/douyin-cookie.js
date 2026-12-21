'use strict';

/* 验证：从应用自己的 Electron 会话导出抖音 cookie，再喂给 yt-dlp */

const { app, BrowserWindow, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');

const PARTITION = 'persist:resolve';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OUT = path.join(__dirname, 'douyin-cookies.txt');
const YTDLP = path.join(__dirname, '..', 'bin', 'yt-dlp.exe');
const TARGET = process.argv[2] || 'https://www.douyin.com/video/7716810423139405110';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(cmd, args, timeout) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeout || 120000, windowsHide: true, maxBuffer: 40 * 1024 * 1024 },
      (err, stdout, stderr) => resolve({ code: err ? (err.code || 1) : 0, stdout: stdout || '', stderr: stderr || '' }));
  });
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 800,
    webPreferences: { partition: PARTITION, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setUserAgent(UA);

  console.log('加载抖音首页…');
  try {
    await win.loadURL('https://www.douyin.com/', { timeout: 25000 });
  } catch (e) {
    console.log('  首页加载异常（不致命）:', e.message);
  }
  await sleep(4000);

  const ses = session.fromPartition(PARTITION);
  const list = await ses.cookies.get({ domain: '.douyin.com' });
  const all = await ses.cookies.get({});
  console.log('douyin cookie 数:', list.length, '| 全部:', all.length);
  console.log('名字:', list.map((c) => c.name).join(', ').slice(0, 300));

  if (!list.length) {
    console.log('没有拿到 cookie，退出');
    app.quit();
    return;
  }

  const lines = ['# Netscape HTTP Cookie File'];
  for (const c of list) {
    const domain = c.domain.startsWith('.') ? c.domain : '.' + c.domain;
    lines.push([
      domain,
      c.domain.startsWith('.') ? 'TRUE' : 'FALSE',
      c.path || '/',
      c.secure ? 'TRUE' : 'FALSE',
      c.expirationDate ? Math.floor(c.expirationDate) : 0,
      c.name,
      c.value,
    ].join('\t'));
  }
  fs.writeFileSync(OUT, lines.join('\n') + '\n', 'utf8');
  console.log('已写出', OUT, fs.statSync(OUT).size, 'B');

  win.destroy();

  console.log('\n--- 用 cookie 跑 yt-dlp ---');
  const r = await run(YTDLP, [
    '-J', '--no-playlist', '--no-warnings', '--socket-timeout', '20',
    '--cookies', OUT, '--', TARGET,
  ], 120000);

  if (r.code !== 0) {
    console.log('失败:', (r.stderr || '').slice(0, 300));
  } else {
    const j = JSON.parse(r.stdout);
    console.log('成功:', j.title);
    console.log('  点赞:', j.like_count, '| 评论:', j.comment_count,
      '| 收藏:', j.favorite_count, '| 转发:', j.repost_count, '| 播放:', j.view_count);
  }

  app.quit();
});
