'use strict';

/* 端到端验证文案提取：抽音轨 → whisper → 输出格式 */

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const asr = require('../asr');

const SRC = path.join(__dirname, process.env.SRC || 'sample.mp4');
const WAV = path.join(__dirname, 'out-audio.wav');
const JSON_OUT = path.join(__dirname, 'out-result.json');

function probeDuration(file) {
  const r = spawnSync('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', file,
  ], { encoding: 'utf8', windowsHide: true });
  return parseFloat((r.stdout || '0').trim()) || 0;
}

(async () => {
  console.log('env:', JSON.stringify(await asr.checkEnv()));

  const duration = probeDuration(SRC);
  console.log('duration:', duration);

  const t0 = Date.now();
  const ex = await asr.extractAudio('ffmpeg', SRC, WAV);
  console.log('extractAudio:', ex.ok, ex.error || '', (Date.now() - t0) + 'ms');
  if (!ex.ok) process.exit(1);

  const python = await asr.findPython();
  const t1 = Date.now();
  let lastPct = 0;
  let segs = 0;

  const r = await asr.runWhisper({
    python,
    audio: WAV,
    model: 'small',
    lang: 'zh',
    task: 'transcribe',
    duration,
    outJson: JSON_OUT,
    onDownload: (p) => console.log('  model dl', p + '%'),
    onProgress: (p) => {
      if (p - lastPct >= 10) { lastPct = p; console.log('  progress', Math.round(p) + '%'); }
    },
    onSegment: () => { segs += 1; },
  });

  console.log('runWhisper ok:', r.ok, r.error || '');
  console.log('segments:', (r.segments || []).length, 'streamed:', segs);
  console.log('elapsed:', ((Date.now() - t1) / 1000).toFixed(1) + 's');
  if (!r.ok) process.exit(1);

  const txt = asr.toPlainText(r.segments);
  fs.writeFileSync(path.join(__dirname, 'out-plain.txt'), txt, 'utf8');
  fs.writeFileSync(path.join(__dirname, 'out.srt'), asr.toSrt(r.segments), 'utf8');

  console.log('--- plain head ---');
  console.log(txt.split('\n').slice(0, 8).join('\n'));
  process.exit(0);
})();
