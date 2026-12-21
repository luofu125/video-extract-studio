'use strict';

/* 文案提取视图的截图回归：不跑真 whisper，用桩把三个状态走一遍 */

const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FAKE = [
  [0.08, 2.58, '呃欢迎 color os 的晨曦老师啊'],
  [2.58, 5.35, '今天来跟我们一起来做一个简单的访谈'],
  [5.35, 6.67, '然后大家打个招呼呗'],
  [6.67, 7.93, '跟大家打个招呼吧'],
  [7.93, 8.31, 'Hello'],
  [8.31, 8.73, '大家好'],
  [8.73, 10.19, '极客湾的观众大家好'],
  [10.19, 10.91, '非常高兴'],
  [10.91, 13.37, '今天来到极客湾和云飞'],
  [13.37, 16.88, '还有飘哥一起来讨论我们的 color os 时期'],
  [16.88, 18.54, '要不咱们就直接开始开始呗'],
  [18.54, 21.2, '那我们先从这一代的设计语言聊起'],
].map(([start, end, text]) => ({ start, end, text }));

ipcMain.handle('app:info', () => ({ version: 'ffmpeg version 7.1', ffmpeg: 'C:\\bin\\ffmpeg.exe' }));
ipcMain.handle('config:get', () => ({}));
ipcMain.handle('config:set', () => ({ ok: true }));
ipcMain.handle('path:getDirs', () => ({
  videoDir: 'D:\\视频提取',
  subDir: '',
  defaultVideo: 'C:\\Users\\liushuo\\Videos',
  defaultSub: 'C:\\Users\\liushuo\\Documents',
}));
ipcMain.handle('path:pickDir', () => ({ ok: false }));
ipcMain.handle('path:saveTo', () => ({ ok: false, canceled: true }));
ipcMain.handle('asr:env', () => ({
  ok: true, python: 'python.exe', whisper: '20250625', models: ['small'],
}));
ipcMain.handle('asr:dispose', () => true);
ipcMain.handle('asr:save', () => ({ ok: true, path: 'D:\\字幕\\测试.txt', dir: 'D:\\字幕' }));

ipcMain.handle('url:resolve', async () => ({
  ok: true,
  data: {
    kind: 'douyin',
    title: '对话 OPPO 陈希：ColorOS 17 的设计语言',
    videoUrl: 'https://example.com/v.mp4',
    audioUrl: 'https://example.com/a.mp4',
    headers: { Referer: 'https://www.douyin.com/' },
  },
}));

ipcMain.handle('asr:start', async (event, { id }) => {
  const send = (d) => event.sender.send('asr:progress', { id, ...d });

  send({ phase: 'download', percent: 0, label: '下载视频' });
  await sleep(260);
  send({ phase: 'download', percent: 100, label: '下载视频' });
  send({ phase: 'prepare', percent: 100, label: '提取音轨' });
  await sleep(260);
  send({ phase: 'model', percent: 0, label: '加载模型' });
  await sleep(400);

  for (const p of [12, 34, 58, 79, 96]) {
    send({ phase: 'transcribe', percent: p, label: '转录中' });
    await sleep(240);
  }
  for (const s of FAKE) {
    send({ phase: 'segment', segment: s });
    await sleep(40);
  }
  send({ phase: 'done', percent: 100, total: FAKE.length, language: 'zh' });
  return { ok: true, segments: FAKE, language: 'zh', duration: 21.2 };
});

ipcMain.handle('asr:translate', async (event, { id }) => {
  const send = (d) => event.sender.send('asr:progress', { id, ...d });
  send({ phase: 'translate', percent: 40, label: '翻译中' });
  await sleep(300);
  return {
    ok: true,
    segments: FAKE.map((s) => ({ ...s, text: 'Welcome, teacher Chen Xi from ColorOS.' })),
  };
});

let win = null;

app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    backgroundColor: '#07070A',
    show: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#07070A', symbolColor: '#A9A6A0', height: 52 },
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  await sleep(900);

  const shot = async (name) => {
    const img = await win.capturePage();
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG());
    console.log('shot ->', name);
  };

  // 1) 表单态
  await win.webContents.executeJavaScript(
    'document.querySelector(\'.nav-item[data-id="subtitle"]\').click()',
  );
  await sleep(900);
  await shot('1-form');

  // 2) 解析中（转圈）
  await win.webContents.executeJavaScript(`
    (() => {
      const ta = document.getElementById('subUrl');
      ta.value = '7.43 复制打开抖音，看看【极客湾】的作品 https://v.douyin.com/abc123/';
      ta.dispatchEvent(new Event('input'));
      document.getElementById('subGo').click();
    })()
  `);
  await sleep(1400);
  await shot('2-loading');

  // 3) 解析完成
  await sleep(2600);
  await shot('3-done');

  // 4) 双语
  await win.webContents.executeJavaScript("document.getElementById('subBi').click()");
  await sleep(900);
  await shot('4-bilingual');

  // 5) 回到表单，验按钮 hover 态
  await win.webContents.executeJavaScript("document.getElementById('subBack').click()");
  await sleep(600);

  const rect = await win.webContents.executeJavaScript(`(() => {
    const r = document.getElementById('subGo').getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`);
  win.webContents.sendInputEvent({ type: 'mouseMove', x: rect.x, y: rect.y });
  await sleep(500);
  await shot('5-hover');

  console.log('DONE');
  app.quit();
});
