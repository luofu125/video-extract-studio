'use strict';

/**
 * 应用更新（仿 FlClash 更新逻辑）
 *
 *   查：GitHub Releases latest → tag_name 与资产
 *   比：语义化版本比较，远端 > 本地才提示
 *   装：下载 setup.exe（多线程 Range）+ SHA256SUMS 校验 → 静默安装并退出
 *
 * 只有安装版（程序目录有 uninstall.exe）能自更新；便携版只能前往下载页。
 */

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const downloader = require('./downloader');

const REPO = 'luofu125/video-extract-studio';
const API_LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;
const UA = 'VideoExtractStudio-Updater';

/* ---------- 版本比较（semver） ---------- */
function parseVersion(s) {
  const m = String(s || '').trim().replace(/^v/i, '')
    .match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] };
}

function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (const k of ['major', 'minor', 'patch']) {
    if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1;
  }
  // 正式版 > 预发布
  if (!pa.pre.length && pb.pre.length) return 1;
  if (pa.pre.length && !pb.pre.length) return -1;
  const n = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < n; i++) {
    const x = pa.pre[i];
    const y = pb.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) { if (+x !== +y) return +x < +y ? -1 : 1; }
    else if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/* ---------- SHA256SUMS 解析：`<hash>  *<name>` 或 `<hash>  <name>` ---------- */
function parseSums(text) {
  const map = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+?)\s*$/);
    if (m) map.set(m[2].trim(), m[1].toLowerCase());
  }
  return map;
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(file);
    s.on('data', (d) => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', reject);
  });
}

class Updater extends EventEmitter {
  constructor({ userDataDir, appVersion }) {
    super();
    this.userDataDir = userDataDir;
    this.appVersion = appVersion;
    this.state = { status: 'idle' };
    this.release = null;
    this.abortCtl = null;
  }

  /** 安装版才有 uninstall.exe（NSIS 卸载器）；便携版没有 */
  isInstalled() {
    // 调试用：开发模式（electron .）下强制按安装版处理，方便测试自更新流程
    if (process.env.VIDEO_EXTRACT_FORCE_SELFUPDATE === '1') return true;
    try {
      return fs.existsSync(path.join(path.dirname(process.execPath), 'uninstall.exe'));
    } catch (_) { return false; }
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    this.emit('state', this.state);
  }

  /** 启动时清掉上次下载残留（安装器可能还占着文件，失败不阻塞） */
  async settle() {
    try {
      await fsp.rm(path.join(this.userDataDir, 'update'), { recursive: true, force: true });
    } catch (_) { /* ignore */ }
  }

  /** 检查更新；检查/下载/校验进行中时不再发第二次请求 */
  async check() {
    const st = this.state.status;
    if (st === 'checking' || st === 'downloading' || st === 'verifying') {
      return { ok: false, busy: true, state: this.state };
    }
    this.setState({ status: 'checking', message: '' });
    try {
      const res = await fetch(API_LATEST, {
        headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const rel = await res.json();
      const tag = String(rel.tag_name || '');
      if (!parseVersion(tag)) throw new Error('远端版本号无法解析');
      const assets = rel.assets || [];
      const setup = assets.find((a) => /-windows-amd64-setup\.exe$/i.test(a.name));
      const sums = assets.find((a) => /-SHA256SUMS$/i.test(a.name));
      const newer = compareVersions(tag, this.appVersion) > 0;
      this.release = {
        current: this.appVersion,
        latest: tag.replace(/^v/i, ''),
        tag,
        newer,
        notes: rel.body || '',
        htmlUrl: rel.html_url || `https://github.com/${REPO}/releases/latest`,
        setupUrl: setup ? setup.browser_download_url : '',
        setupName: setup ? setup.name : '',
        setupSize: setup ? setup.size : 0,
        sumsUrl: sums ? sums.browser_download_url : '',
        canSelfUpdate: this.isInstalled(),
      };
      this.setState({ status: newer ? 'available' : 'latest' });
      return { ok: true, release: this.release, state: this.state };
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      this.setState({ status: 'error', message: msg });
      return { ok: false, error: msg, state: this.state };
    }
  }

  /** 下载并校验安装包；可随时 cancel() */
  async download() {
    if (this.state.status === 'downloading' || this.state.status === 'verifying') {
      return { ok: true, state: this.state };
    }
    const rel = this.release;
    if (!rel || !rel.newer) return { ok: false, error: '没有可用的更新' };
    if (!rel.canSelfUpdate) return { ok: false, error: '便携版不支持自动更新', needManual: true };
    if (!rel.setupUrl || !rel.sumsUrl) return { ok: false, error: 'Release 缺少安装包或校验清单' };

    const dir = path.join(this.userDataDir, 'update');
    const target = path.join(dir, rel.setupName);
    const total = rel.setupSize || 0;

    try {
      await fsp.mkdir(dir, { recursive: true });

      // 1) 先取校验清单，找不到目标文件哈希就不下载
      this.setState({ status: 'verifying', message: '读取校验清单…', received: 0, total });
      const sr = await fetch(rel.sumsUrl, { headers: { 'User-Agent': UA } });
      if (!sr.ok) throw new Error('校验清单下载失败 HTTP ' + sr.status);
      const sums = parseSums(await sr.text());
      const expect = sums.get(rel.setupName);
      if (!expect) throw new Error('校验清单中缺少 ' + rel.setupName);

      // 2) 多线程 Range 下载（进度按 1% 节流）
      this.abortCtl = new AbortController();
      let lastPct = -1;
      this.setState({ status: 'downloading', received: 0, total });
      await downloader.fetchToFile(
        rel.setupUrl,
        { 'User-Agent': UA },
        target,
        this.abortCtl.signal,
        (received, size) => {
          const t = size || total;
          const pct = t ? Math.floor((received / t) * 100) : 0;
          if (pct !== lastPct) {
            lastPct = pct;
            this.setState({ received, total: t });
          }
        },
      );

      // 3) 流式 SHA256 校验，不匹配就删掉
      this.setState({ status: 'verifying', message: '校验安装包…', received: total, total });
      const got = await sha256File(target);
      if (got !== expect) {
        await fsp.rm(target, { force: true }).catch(() => {});
        throw new Error('安装包校验失败（SHA-256 不匹配）');
      }
      this.abortCtl = null;
      this.setState({ status: 'ready', path: target, version: rel.latest, tag: rel.tag });
      return { ok: true, state: this.state };
    } catch (e) {
      const aborted = !!(this.abortCtl && this.abortCtl.signal.aborted);
      this.abortCtl = null;
      await fsp.rm(target, { force: true }).catch(() => {});
      if (aborted) {
        this.setState({ status: 'available', message: '' });
        return { ok: false, canceled: true, state: this.state };
      }
      const msg = e && e.message ? e.message : String(e);
      this.setState({ status: 'error', message: msg });
      return { ok: false, error: msg, state: this.state };
    }
  }

  cancel() {
    if (this.abortCtl) this.abortCtl.abort();
    return { ok: true };
  }

  /** 静默安装：/updatefrom 让安装器等本进程退出后再覆盖文件，装完自动拉起新版本 */
  install() {
    if (this.state.status !== 'ready' || !this.state.path) {
      return { ok: false, error: '更新尚未就绪' };
    }
    try {
      const child = spawn(this.state.path, ['/S', `/updatefrom=${process.pid}`], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
    this.setState({ status: 'installing' });
    return { ok: true };
  }
}

module.exports = { Updater, parseVersion, compareVersions, parseSums };
