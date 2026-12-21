'use strict';

/* 真实主进程端到端：载入本地视频 → 文案提取 → 下载字幕 */

const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
  await sleep(2200);
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) { console.log('NO WINDOW'); app.quit(); return; }
  const wc = win.webContents;

  const shot = async (n) => {
    const img = await win.capturePage();
    fs.writeFileSync(path.join(OUT, n + '.png'), img.toPNG());
    console.log('shot ->', n);
  };

  wc.send('app:open-file', path.join(__dirname, 'loop.mp4'));
  await sleep(1500);
  await shot('r1-loaded');

  await wc.executeJavaScript('document.querySelector(\'.nav-item[data-id="subtitle"]\').click()');
  await sleep(800);
  await shot('r2-form');

  await wc.executeJavaScript('document.getElementById("subGo").click()');
  await sleep(2500);
  await shot('r3-running');

  await sleep(1500);
  await shot('r3b-running');

  await sleep(18000);
  await shot('r4-done');

  const n = await wc.executeJavaScript('document.querySelectorAll(".sub-item").length');
  console.log('rendered items:', n);

  await wc.executeJavaScript('document.getElementById("subDl").click()');
  await sleep(1500);
  const st = await wc.executeJavaScript('document.getElementById("subStatus").textContent');
  console.log('save status:', st);
  await shot('r5-saved');

  console.log('DONE');
  app.quit();
});
