'use strict';
const path = require('node:path');
const fs = require('node:fs');
const asr = require('../asr');

(async () => {
  console.log('env:', JSON.stringify(await asr.checkEnv()));
  const wav = path.join(__dirname, 'cpp-audio.wav');
  const src = path.join(__dirname, 'sample.mp4');
  const ex = await asr.extractAudio('ffmpeg', src, wav);
  console.log('extract:', ex.ok, ex.error || '');
  const outJson = path.join(__dirname, 'cpp-out.json');
  const t0 = Date.now();
  const r = await asr.transcribe({
    audio: wav, model: 'small', lang: 'zh', task: 'transcribe',
    duration: 8, outJson,
    onProgress: (p) => process.stdout.write(' ' + p + '%'),
  });
  console.log('\ntranscribe ok:', r.ok, r.error || '');
  console.log('segments:', (r.segments || []).length, 'lang:', r.language);
  console.log('elapsed:', ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (r.ok) console.log(asr.toPlainText(r.segments));
})();
