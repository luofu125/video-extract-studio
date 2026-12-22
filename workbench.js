'use strict';

/**
 * 内容工作台（数据层）
 *
 * 思路来自「内容工作台」：
 *   state.json 是唯一数据源，其余是 Obsidian 风格的 Markdown 镜像。
 *   人负责判断和拍摄，AI 负责提取、拆解、复刻、统计。
 *
 * 文案提取这一步不用再靠人打字了——
 * 视频提取本来就有离线 whisper，直接把字幕落进爆款库。
 */

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');

const STAGES = ['待拍摄', '待剪辑', '待发布', '已发布'];
const PLATFORMS = [
  { id: 'douyin', name: '抖音' },
  { id: 'xhs', name: '小红书' },
  { id: 'channels', name: '视频号' },
  { id: 'bilibili', name: 'B站' },
  { id: 'kuaishou', name: '快手' },
  { id: 'other', name: '其他' },
];

const EMPTY = () => ({
  version: 1,
  seq: { bm: 0, sm: 0, vt: 0, dr: 0, mt: 0 },
  accounts: [],
  virals: [],
  drafts: [],
  materials: [],
  settings: { platform: 'douyin', author: '' },
});

/* ------------------------------------------------------------------ *
 * 落盘
 * ------------------------------------------------------------------ */

let rootDir = '';

function setRoot(dir) { rootDir = dir; mirrorCache.clear(); }
function getRoot() { return rootDir; }

/* ---------------- Markdown 镜像：改名安全 + 只删自己写过的文件 ---------------- */
let mirrorCache = new Map();           // `${dir}|${file}` → 上次写入的正文（内容没变就不重复写盘）
const MANIFEST_NAME = '.mirror-manifest.json';

async function readMirrorManifest() {
  try { return JSON.parse(await fsp.readFile(path.join(rootDir, MANIFEST_NAME), 'utf8')); } catch (_) { return null; }
}
async function writeMirrorManifest(m) {
  try { await fsp.writeFile(path.join(rootDir, MANIFEST_NAME), JSON.stringify(m), 'utf8'); } catch (_) {}
}
async function putMirror(dir, file, body) {
  const k = dir + '|' + file;
  if (mirrorCache.get(k) === body) return;   // 内容没变：跳过写盘
  await fsp.writeFile(path.join(dir, file), body, 'utf8').catch(() => {});
  mirrorCache.set(k, body);
}

function statePath() { return path.join(rootDir, 'state.json'); }

function load() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8');
    const s = JSON.parse(raw);
    const base = EMPTY();
    return {
      ...base,
      ...s,
      seq: { ...base.seq, ...(s.seq || {}) },
      settings: { ...base.settings, ...(s.settings || {}) },
      accounts: Array.isArray(s.accounts) ? s.accounts : [],
      virals: Array.isArray(s.virals) ? s.virals : [],
      drafts: Array.isArray(s.drafts) ? s.drafts : [],
      materials: Array.isArray(s.materials) ? s.materials : [],
    };
  } catch (_) {
    return EMPTY();
  }
}

/** 文件名里不能出现的字符统一换掉，太长就截断 */
function safeName(s, max = 60) {
  const t = String(s || '未命名')
    .replace(/[\\/:*?"<>|\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (t || '未命名').slice(0, max);
}

function fm(obj) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue;
    lines.push(`${k}: ${String(v).replace(/\r?\n/g, ' ')}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

/** 把内存里的状态整体镜像成 Markdown，顺便清掉已删除条目的旧文件 */
async function mirror(s) {
  const dirs = {
    accounts: path.join(rootDir, '对标账号'),
    virals: path.join(rootDir, '爆款库'),
    drafts: path.join(rootDir, '复刻稿'),
    materials: path.join(rootDir, '素材管理'),
  };
  for (const d of Object.values(dirs)) {
    await fsp.mkdir(d, { recursive: true }).catch(() => {});
  }

  const written = { accounts: new Set(), virals: new Set(), drafts: new Set(), materials: new Set() };
  const oldManifest = await readMirrorManifest();
  // 旧命名升级：<标题>.md（旧）→ <id> <标题>.md（新）。内容完全相同时删掉旧文件
  const legacyChecks = [];

  for (const a of s.accounts) {
    const file = `${a.id} ${safeName(a.name)}.md`;
    written.accounts.add(file);
    legacyChecks.push({ dir: dirs.accounts, legacy: `${safeName(a.name)}.md`, file });
    const samples = (a.samples || []).map((x, i) => (
      `${i + 1}. **${x.title || '未命名'}**　赞 ${x.like || 0} / 评 ${x.comment || 0} / 藏 ${x.collect || 0} / 转 ${x.share || 0}\n`
      + `   ${x.url || ''}${x.at ? `　（${x.at}）` : ''}`
    )).join('\n');

    const body = fm({
      id: a.id,
      name: a.name,
      platform: a.platform,
      fans: a.fans,
      status: a.status,
      home: a.home,
    })
      + `# ${a.name || '未命名'}\n\n`
      + `- 平台：${platformName(a.platform)}\n`
      + `- 粉丝：${a.fans || '—'}\n`
      + `- 主页：${a.home || '—'}\n`
      + `- 状态：${a.status === 'paused' ? '暂停' : '监控中'}\n`
      + `- 为什么关注：${a.why || '—'}\n\n`
      + `## 本地样本\n\n${samples || '_还没有录入样本_'}\n`;
    await putMirror(dirs.accounts, file, body);
  }

  for (const v of s.virals) {
    const file = `${v.id} ${safeName(v.title)}.md`;
    written.virals.add(file);
    legacyChecks.push({ dir: dirs.virals, legacy: `${safeName(v.title)}.md`, file });
    const d = v.decompose || {};
    const dec = v.status === '已拆解'
      ? `## 五段拆解\n\n`
        + `### ① 一句话结论\n\n${d.conclusion || '_待补_'}\n\n`
        + `### ② 人群洞察\n\n${d.audience || '_待补_'}\n\n`
        + `### ③ 触发场景\n\n${d.scene || '_待补_'}\n\n`
        + `### ④ 内容框架\n\n${d.framework || '_待补_'}\n\n`
        + `### ⑤ 表达特征 + 复刻要点\n\n${d.style || '_待补_'}\n`
      : `## 五段拆解\n\n_未拆解_\n`;
    const body = fm({
      id: v.id,
      title: v.title,
      author: v.author,
      platform: v.platform,
      like: v.like,
      comment: v.comment,
      collect: v.collect,
      share: v.share,
      url: v.url,
      status: v.status,
      created: v.createdAt,
    })
      + `# ${v.title || '未命名'}\n\n`
      + `- 作者：${v.author || '—'}　平台：${platformName(v.platform)}\n`
      + `- 互动：赞 ${v.like || 0} / 评 ${v.comment || 0} / 藏 ${v.collect || 0} / 转 ${v.share || 0}\n`
      + `- 原文：${v.url || '—'}\n\n`
      + `## 口播原文\n\n${v.copyText ? v.copyText : '_还没提取_'}\n\n`
      + dec;
    await putMirror(dirs.virals, file, body);
  }

  for (const r of s.drafts) {
    const file = `${r.id} ${safeName(r.title)}.md`;
    written.drafts.add(file);
    legacyChecks.push({ dir: dirs.drafts, legacy: `${safeName(r.title)}.md`, file });
    const body = fm({
      id: r.id,
      from: r.viralId,
      chars: r.chars,
      ratio: r.ratio,
      model: r.model,
      created: r.createdAt,
    })
      + `# ${r.title || '未命名'}\n\n`
      + `- 复刻自：${r.viralId || '—'}\n`
      + `- 字数：${r.chars || 0}（原文 ${r.srcChars || 0}，超出 ${ratioText(r)}）\n`
      + `- 角度：${r.angle || '—'}\n\n`
      + `## 成稿\n\n${r.text || ''}\n`;
    await putMirror(dirs.drafts, file, body);
  }

  for (const m of s.materials) {
    const file = `${safeName(`${m.code} ${m.title}`)}.md`;
    written.materials.add(file);
    const body = fm({
      id: m.id,
      code: m.code,
      stage: m.stage,
      shot: m.shotDate,
      source: m.source,
    })
      + `# ${m.code}　${m.title || '未命名'}\n\n`
      + `- 阶段：${m.stage}\n`
      + `- 拍摄日期：${m.shotDate || '—'}\n`
      + `- 来源：${m.source || '—'}\n`
      + `- 备注：${m.note || '—'}\n\n`
      + `## 文案\n\n${m.text || ''}\n`;
    await putMirror(dirs.materials, file, body);
  }

  // 只删「上次由本程序写过、这次不再生成」的文件（改名/删除的旧镜像）；
  // 用户自己放进这些目录的 .md 不再被误删
  if (oldManifest) {
    for (const [key, dir] of Object.entries(dirs)) {
      const prev = Array.isArray(oldManifest[key]) ? oldManifest[key] : [];
      for (const f of prev) {
        if (!written[key].has(f)) await fsp.unlink(path.join(dir, f)).catch(() => {});
      }
    }
  }
  await writeMirrorManifest({
    accounts: [...written.accounts],
    virals: [...written.virals],
    drafts: [...written.drafts],
    materials: [...written.materials],
  });

  // 旧命名升级清理：旧文件与新文件逐字节相同才删（不动用户自己的文件）
  for (const c of legacyChecks) {
    if (c.legacy === c.file) continue;
    const oldPath = path.join(c.dir, c.legacy);
    try {
      const a = await fsp.readFile(oldPath);
      const b = await fsp.readFile(path.join(c.dir, c.file));
      if (a.equals(b)) await fsp.unlink(oldPath);
    } catch (_) { /* 没有旧文件 */ }
  }
}

async function save(s) {
  await fsp.mkdir(rootDir, { recursive: true }).catch(() => {});
  await fsp.writeFile(statePath(), JSON.stringify(s, null, 2), 'utf8');
  await mirror(s);
  return s;
}

function platformName(id) {
  return (PLATFORMS.find((p) => p.id === id) || {}).name || id || '—';
}

function ratioText(r) {
  const src = Number(r.srcChars) || 0;
  if (!src) return '—';
  const pct = ((Number(r.chars) || 0) / src - 1) * 100;
  return (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';
}

/** 下一个编号：bm_1 / vt_3 / mt_7 */
function nextId(s, kind) {
  s.seq[kind] = (s.seq[kind] || 0) + 1;
  return `${kind}_${s.seq[kind]}`;
}

/** 素材编号 26-12-6-1：年份后两位-月-日-当日序号 */
function nextMaterialCode(s, date = new Date()) {
  const y = String(date.getFullYear()).slice(2);
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const prefix = `${y}-${m}-${d}-`;
  const used = s.materials
    .filter((x) => String(x.code || '').startsWith(prefix))
    .map((x) => parseInt(String(x.code).slice(prefix.length), 10) || 0);
  const n = (used.length ? Math.max(...used) : 0) + 1;
  return prefix + n;
}

/* ------------------------------------------------------------------ *
 * 提示词（模板固定，只把占位符换成真实数据）
 * ------------------------------------------------------------------ */

function promptDecompose(v) {
  const text = v.copyText || '';
  return `你是短视频内容结构分析师。下面是一条爆款口播文案（平台：${platformName(v.platform)}，点赞：${v.like || '未知'}）。

请严格输出以下五块，每块都用「子项：内容」的格式：
① 一句话结论：它本质在卖什么、靠什么机制拿互动（80 字内）。
② 人群洞察：目标人群 / 核心人群 / 泛化人群 / 表面诉求 / 原始欲望。
③ 触发场景：时空锚点（什么时间地点状态）/ 核心痛点 / 场景画面（具体一帧画面）。
④ 内容框架：开场钩子（原句+为什么抓人）/ 分段结构（1、2、3…每段说它在干什么）/ 收尾钩子 / 金句（原文摘）。
⑤ 表达特征与复刻要点：说话方式、节奏、人设、镜头与画面、可复用结构、禁止照搬、差异化建议。

要求：结论要具体到可执行，不要「很有共鸣」这种废话；所有判断都要引用原文细节作证据。
文案：
<<<
${text}
>>>`;
}

function promptReplicate(v, o = {}) {
  const src = v.copyText || '';
  const chars = src.replace(/\s/g, '').length;
  const target = Math.ceil(chars * 1.02);
  const d = v.decompose || {};
  const dec = v.status === '已拆解'
    ? `① 一句话结论：${d.conclusion || ''}\n② 人群洞察：${d.audience || ''}\n③ 触发场景：${d.scene || ''}\n④ 内容框架：${d.framework || ''}\n⑤ 表达特征与复刻要点：${d.style || ''}`
    : '_（还没拆解，建议先拆解再复刻）_';

  return `你要按下面的骨架重写一条新口播文案。

【原爆款文案】
<<<
${src}
>>>

【原爆款拆解】
<<<
${dec}
>>>

【这次的角度】${o.angle || '<我想讲的主题/我的经历>'}
【我的身份】${o.identity || '<一句话：我是谁、凭什么说这个>'}
【目标字数】原文 ${chars} 字，成文必须 ≥ ${target} 字

改写要求：
1. 保留：开场钩子类型、分段的任务分工、收尾方式、节奏（短句+口语）。
2. 换掉：所有具体观点、案例、数字、个人故事——用我提供的信息重写，禁止照搬原文句子。
3. 查重度控制 30%-50%：可以同义替换和重组，但不许整句复制。
4. 每段至少给一个我的细节（数字/场景/感受），让内容有「只有我能说」的部分。
5. 输出：直接给成稿正文，不要解释；结尾附「字数 / 与原文相似度估计」。`;
}

/** 中文二元组字面重合度：只看有没有整句照抄，别当硬指标 */
function similarity(a, b) {
  const norm = (s) => String(s || '').replace(/[\s\p{P}]/gu, '');
  const grams = (s) => {
    const t = norm(s);
    const set = new Set();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    return set;
  };
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit++;
  return Math.round((hit / A.size) * 1000) / 10;
}

/** 数据复盘用的四个数 */
function stats(s) {
  const virals = s.virals || [];
  const materials = s.materials || [];
  const decomposed = virals.filter((v) => v.status === '已拆解').length;

  const likes = virals.map((v) => Number(v.like) || 0).filter((n) => n > 0).sort((a, b) => b - a);
  const avg = likes.length ? Math.round(likes.reduce((a, b) => a + b, 0) / likes.length) : 0;
  const top3 = [...virals]
    .sort((a, b) => (Number(b.like) || 0) - (Number(a.like) || 0))
    .slice(0, 3)
    .map((v) => ({ id: v.id, title: v.title, like: Number(v.like) || 0 }));

  const byStage = {};
  for (const st of STAGES) byStage[st] = 0;
  for (const m of materials) byStage[m.stage] = (byStage[m.stage] || 0) + 1;

  const now = new Date();
  const weekAgo = now.getTime() - 7 * 86400000;
  const published7 = materials.filter((m) => m.stage === '已发布'
    && m.publishedAt && new Date(m.publishedAt).getTime() >= weekAgo).length;

  return {
    viralCount: virals.length,
    decomposed,
    coverage: virals.length ? Math.round((decomposed / virals.length) * 100) : 0,
    avgLike: avg,
    top3,
    byStage,
    materialCount: materials.length,
    published7,
  };
}

module.exports = {
  STAGES, PLATFORMS, EMPTY,
  setRoot, getRoot, load, save, mirror,
  nextId, nextMaterialCode, platformName, ratioText,
  promptDecompose, promptReplicate, similarity, stats,
};
