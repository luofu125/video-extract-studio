'use strict';
const { app } = require('electron');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// 无窗口的测试进程：阻止 Electron 在隐藏窗口销毁后自动退出
app.on('window-all-closed', () => {});

const target = process.argv.find((a) => a.startsWith('--page='))?.slice(7)
  || 'https://v.douyin.com/qYgmuA2orcE/';

app.whenReady().then(async () => {
  const { resolveWithBrowser, canonicalPage } = require('../browser-resolver');
  const { expand } = require('../resolver');
  const { fetchToFile, humanSpeed } = require('../downloader');

  const dir = __dirname;
  const t0 = Date.now();

  try {
    const page = await canonicalPage(target, expand);
    const r = await resolveWithBrowser(page, { timeout: 45000 });
    console.log(`解析完成 ${((Date.now() - t0) / 1000).toFixed(1)}s：${r.title}`);

    const t1 = Date.now();
    let last = 0;
    const cb = (rec, tot) => {
      const now = Date.now();
      if (now - last < 700) return;
      last = now;
      const bps = rec / ((now - t1) / 1000);
      process.stdout.write(`\r  视频 ${(rec / 1048576).toFixed(1)}/${(tot / 1048576).toFixed(1)}MB ${humanSpeed(bps)}   `);
    };

    const vPath = path.join(dir, 'dl_v.m4s');
    const aPath = path.join(dir, 'dl_a.m4s');

    const rv = await fetchToFile(r.videoUrl, r.headers, vPath, null, cb);
    const vSecs = (Date.now() - t1) / 1000;
    console.log(`\n  视频 ${rv.size} 字节，用时 ${vSecs.toFixed(1)}s，平均 ${humanSpeed(rv.size / vSecs)}`);

    const t2 = Date.now();
    const ra = await fetchToFile(r.audioUrl, r.headers, aPath, null, null);
    console.log(`  音频 ${ra.size} 字节，用时 ${((Date.now() - t2) / 1000).toFixed(1)}s`);

    const out = path.join(dir, 'douyin_e2e.mp4');
    const t3 = Date.now();
    const m = spawnSync('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'error',
      '-i', vPath, '-i', aPath, '-map', '0:v:0', '-map', '1:a:0',
      '-c', 'copy', '-movflags', '+faststart', out], { encoding: 'utf8' });
    console.log(`  合成 ${((Date.now() - t3) / 1000).toFixed(1)}s，退出码 ${m.status}`);
    if (m.stderr) console.log('  ffmpeg:', m.stderr.trim().slice(0, 400));

    const pr = spawnSync('ffprobe', ['-v', 'error', '-show_entries',
      'stream=codec_type,codec_name,width,height', '-show_entries', 'format=duration,size',
      '-of', 'default=noprint_wrappers=1', out], { encoding: 'utf8' });
    console.log('--- ffprobe ---');
    console.log(pr.stdout.trim());
    console.log(`总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (e) {
    console.log('=== FAIL ===', e.message);
  }
  app.quit();
});
