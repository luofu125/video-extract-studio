'use strict';

/**
 * 下载器
 *
 * 视频站 CDN 单连接经常只有一两百 KB/s，但基本都支持 Range。
 * 这里先探测大小，能分段就开多条连接并发拉，实测能快 5~10 倍。
 */

const fs = require('node:fs');
const fsp = fs.promises;

function humanSpeed(bps) {
  if (!bps || !isFinite(bps)) return '';
  if (bps > 1024 * 1024) return (bps / 1024 / 1024).toFixed(1) + ' MB/s';
  return (bps / 1024).toFixed(0) + ' KB/s';
}

function safeHost(u) {
  try { return new URL(u).host; } catch (_) { return '?'; }
}

/** 单连接下载到文件 */
async function fetchToFileSingle(url, headers, outPath, signal, onBytes) {
  const res = await fetch(url, { headers: headers || {}, signal, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText || ''}`.trim());
  if (!res.body) throw new Error('响应无内容');

  const total = Number(res.headers.get('content-length') || 0);
  const ws = fs.createWriteStream(outPath);

  let received = 0;
  try {
    for await (const chunk of res.body) {
      received += chunk.length;
      if (!ws.write(chunk)) await new Promise((r) => ws.once('drain', r));
      if (onBytes) onBytes(received, total);
    }
  } finally {
    await new Promise((resolve, reject) => {
      ws.end(() => resolve());
      ws.on('error', reject);
    });
  }
  return { size: received, total };
}

/**
 * 分段并发下载
 *
 * 抖音不同边缘节点的速度差很多（实测 v26-web 能到 38 MB/s，v11-weba 只有 1.5 MB/s）。
 * 所以这里用"小块 + 工作队列"模型：先开 6 个 worker 抢块，如果发现速度上不去，
 * 再追加 worker——新 worker 立刻参与抢块，不需要重算分段。
 *
 * @param {string} url
 * @param {Record<string,string>} headers
 * @param {string} outPath
 * @param {AbortSignal} signal
 * @param {(received:number,total:number)=>void} onBytes
 * @param {{threads?:number, maxThreads?:number}} opts
 */
async function fetchToFile(url, headers, outPath, signal, onBytes, opts = {}) {
  const H = Object.assign({}, headers || {});
  const startThreads = opts.threads || 6;
  const maxThreads = opts.maxThreads || 24;

  // 1. 探测大小 + Range 支持
  let size = 0;
  let ranged = false;
  try {
    const r = await fetch(url, {
      headers: Object.assign({}, H, { Range: 'bytes=0-0' }),
      signal,
      redirect: 'follow',
    });
    const m = (r.headers.get('content-range') || '').match(/\/(\d+)\s*$/);
    if (r.status === 206 && m) {
      size = Number(m[1]);
      ranged = true;
    }
    try { if (r.body) r.body.cancel(); } catch (_) {}
  } catch (_) { /* 探测失败就单连接 */ }

  if (!ranged || !size || size < 3 * 1024 * 1024) {
    console.log(`[dl] 单连接 host=${safeHost(url)} ranged=${ranged} size=${size}`);
    return fetchToFileSingle(url, headers, outPath, signal, onBytes);
  }

  // 2. 预分配
  await fsp.writeFile(outPath, Buffer.alloc(0));
  const fh = await fsp.open(outPath, 'r+');
  await fh.truncate(size);

  // 3. 切块：块大小按"扩容到最大线程时每线程仍有 4 块可抢"反推，
  //    否则扩容后新 worker 抢不到块，白开连接。
  const CHUNK = Math.max(
    256 * 1024,
    Math.min(4 * 1024 * 1024, Math.ceil(size / (maxThreads * 4))),
  );
  const chunks = [];
  for (let p = 0; p < size; p += CHUNK) {
    chunks.push({ start: p, end: Math.min(size - 1, p + CHUNK - 1) });
  }

  let cursor = 0;
  let done = 0;
  let lastTick = Date.now();
  let startedAt = Date.now();
  let bootBytes = 0;

  const add = (n) => {
    done += n;
    const now = Date.now();
    if (now - lastTick >= 200) {
      lastTick = now;
      if (onBytes) onBytes(done, size);
    }
  };

  const pull = async (start, end, attempt = 1) => {
    let local = 0;
    try {
      const res = await fetch(url, {
        headers: Object.assign({}, H, { Range: `bytes=${start}-${end}` }),
        signal,
        redirect: 'follow',
      });
      if (res.status !== 206 && !res.ok) throw new Error(`HTTP ${res.status}`);
      if (!res.body) throw new Error('响应无内容');

      let pos = start;
      for await (const c of res.body) {
        await fh.write(c, 0, c.length, pos);
        pos += c.length;
        local += c.length;
        add(c.length);
      }
      if (pos !== end + 1) throw new Error(`分段不完整 ${pos - start}/${end - start + 1}`);
    } catch (e) {
      if (attempt < 3 && !(signal && signal.aborted)) {
        done -= local; // 回退本段进度再重试
        await pull(start, end, attempt + 1);
        return;
      }
      throw e;
    }
  };

  // 4. worker 抢块
  const worker = async () => {
    while (cursor < chunks.length) {
      if (signal && signal.aborted) throw new Error('已取消');
      const c = chunks[cursor++];
      await pull(c.start, c.end);
    }
  };

  const active = [];
  let closed = false;

  try {
    // 用"在跑数量"判断结束，扩容时追加的 worker 也能被正确等待
    let workers = startThreads;
    let inflight = 0;

    const finished = new Promise((resolve, reject) => {
      let failed = false;
      const spawnOne = () => {
        inflight++;
        worker()
          .then(() => {
            inflight--;
            if (inflight === 0) resolve();
          })
          .catch((e) => {
            if (!failed) { failed = true; reject(e); }
          });
      };

      for (let i = 0; i < startThreads; i++) spawnOne();

      // 速度监控：慢节点自动扩容
      // 快节点实测能到 40 MB/s；阈值 1.5 MB/s（原来 6 MB/s 太保守，大量 1~6 MB/s 的节点永远不扩容）
      const SLOW = 1.5 * 1024 * 1024;
      const watcher = setInterval(() => {
        if (closed || failed || cursor >= chunks.length) return;
        const elapsed = (Date.now() - startedAt) / 1000;
        const avg = (done - bootBytes) / Math.max(0.5, elapsed);
        if (avg < SLOW && workers < maxThreads) {
          const extra = Math.min(6, maxThreads - workers);
          console.log(`[dl] 速度仅 ${humanSpeed(avg)}，扩容 ${workers} → ${workers + extra} 线程`);
          for (let i = 0; i < extra; i++) spawnOne();
          workers += extra;
          startedAt = Date.now();
          bootBytes = done;
        }
      }, 2000);
      watcher.unref?.();
      active.push({ stop: () => clearInterval(watcher) });
    });

    try {
      await finished;
    } finally {
      active.forEach((w) => w.stop && w.stop());
    }

    console.log(`[dl] 并发完成 host=${safeHost(url)} size=${(size / 1048576).toFixed(1)}MB 线程=${workers}`);
  } finally {
    closed = true;
    try { await fh.close(); } catch (_) {}
  }

  if (onBytes) onBytes(size, size);
  return { size, total: size };
}

module.exports = { fetchToFile, fetchToFileSingle, humanSpeed };
