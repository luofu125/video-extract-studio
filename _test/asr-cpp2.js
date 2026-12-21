'use strict';
const path = require('node:path');
const asr = require('../asr');
(async () => {
  const wav = path.join(__dirname, 'cpp2.wav');
  await asr.extractAudio('ffmpeg', path.join(__dirname, 'loop.mp4'), wav);
  const t0 = Date.now();
  const seen = [];
  const r = await asr.transcribe({
    audio: wav, model: 'small', lang: 'zh', task: 'transcribe',
    duration: 96, outJson: path.join(__dirname, 'cpp2.json'),
    onProgress: (p) => seen.push(p),
  });
  console.log('ok:', r.ok, 'segments:', (r.segments || []).length);
  console.log('progress samples:', seen.join(','));
  console.log('elapsed:', ((Date.now() - t0) / 1000).toFixed(1) + 's');
})();
