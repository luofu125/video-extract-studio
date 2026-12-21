'use strict';

/**
 * 把 build/icon.svg 渲染成多尺寸 PNG
 * 用 Electron 自带的 Chromium 渲染，保证渐变/滤镜与设计稿一致
 * .ico 交给 build/make-ico.py（小尺寸必须是 DIB，PNG 只有 256 那档 Windows 认）
 */

const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const SRC = path.join(__dirname, 'icon.svg');
const MASTER = 1024;
const SIZES = [256, 128, 64, 48, 32, 16];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 截图必须 1:1，否则高分屏下会拿到 1.5 倍的图，缩小时被拉伸
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.commandLine.appendSwitch('high-dpi-support', '1');

app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  const svg = fs.readFileSync(SRC, 'utf8');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;background:transparent;overflow:hidden}
    svg{display:block;width:${MASTER}px;height:${MASTER}px}
  </style></head><body>${svg}</body></html>`;

  const win = new BrowserWindow({
    width: MASTER,
    height: MASTER,
    useContentSize: true,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: false },
  });

  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await sleep(700);

  const img = await win.capturePage();
  const size = img.getSize();
  console.log('captured', size.width + 'x' + size.height);

  const pngMaster = img.toPNG();
  fs.writeFileSync(path.join(__dirname, 'icon-1024.png'), pngMaster);

  const entries = SIZES.map((s) => {
    const r = img.resize({ width: s, height: s, quality: 'best' });
    fs.writeFileSync(path.join(__dirname, `icon-${s}.png`), r.toPNG());
    return { size: s, png: r.toPNG() };
  });

  // 任务栏/窗口图标用的 256 PNG
  fs.writeFileSync(path.join(__dirname, 'icon.png'), entries[0].png);
  console.log('PNG 已生成，接着跑 build/make-ico.py 产出 icon.ico');

  win.destroy();
  app.quit();
});
