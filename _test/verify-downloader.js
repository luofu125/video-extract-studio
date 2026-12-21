'use strict';
/**
 * 下载器验证：本地起一个支持 Range 但单连接限速的服务器，
 * 确认「速度上不去时自动扩容」生效，且分块写入的文件完整无误。
 */
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { fetchToFile, humanSpeed } = require('../downloader');

const SIZE = 20 * 1024 * 1024;
const PER_CONN = 250 * 1024; // 每连接 250 KB/s，6 连接 ≈ 1.5 MB/s，低于扩容阈值

const src = crypto.randomBytes(SIZE);
const srcMd5 = crypto.createHash('md5').update(src).digest('hex');

const server = http.createServer((req, res) => {
  const range = req.headers.range || '';
  const m = range.match(/bytes=(\d+)-(\d*)/);
  if (!m) {
    res.writeHead(200, { 'Content-Length': SIZE, 'Accept-Ranges': 'bytes' });
    return res.end(src);
  }
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : SIZE - 1;
  const body = src.subarray(start, end + 1);

  res.writeHead(206, {
    'Content-Range': `bytes ${start}-${end}/${SIZE}`,
    'Content-Length': body.length,
    'Accept-Ranges': 'bytes',
    'Content-Type': 'video/mp4',
  });

  // 限速：每 100ms 推 1/10 的额度
  const step = Math.max(1, Math.floor(PER_CONN / 10));
  let off = 0;
  const timer = setInterval(() => {
    if (off >= body.length) { clearInterval(timer); return res.end(); }
    const slice = body.subarray(off, Math.min(body.length, off + step));
    off += slice.length;
    res.write(slice);
  }, 100);
  res.on('close', () => clearInterval(timer));
});

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/v.mp4`;
  const out = path.join(os.tmpdir(), 'dl-verify.mp4');

  const t0 = Date.now();
  let last = 0;
  try {
    const r = await fetchToFile(url, {}, out, null, (rec, tot) => {
      const now = Date.now();
      if (now - last < 1500) return;
      last = now;
      process.stdout.write(`\r  ${(rec / 1048576).toFixed(1)}/${(tot / 1048576).toFixed(1)}MB ${humanSpeed(rec / ((now - t0) / 1000))}   `);
    }, { threads: 6, maxThreads: 12 });

    const secs = (Date.now() - t0) / 1000;
    const got = fs.readFileSync(out);
    const gotMd5 = crypto.createHash('md5').update(got).digest('hex');

    console.log(`\n  下载 ${r.size} 字节，用时 ${secs.toFixed(1)}s，均速 ${humanSpeed(r.size / secs)}`);
    console.log(`  源 MD5 ${srcMd5}`);
    console.log(`  结果   ${gotMd5}`);
    console.log(gotMd5 === srcMd5 ? '  ✓ 内容一致' : '  ✗ 内容不一致！');
    console.log(`  单连接上限 ${humanSpeed(PER_CONN)}，6 连接理论 ${humanSpeed(PER_CONN * 6)}`);
    fs.unlinkSync(out);
  } catch (e) {
    console.log('\n  ✗ 失败：' + e.message);
  }
  server.close();
  process.exit(0);
});
