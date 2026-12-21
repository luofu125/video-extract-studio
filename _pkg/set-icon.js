'use strict';

/* 直接把 .ico 写进已打包的 exe（调试用，正式流程走 pack.js） */

const fs = require('node:fs');
const ResEdit = require('resedit');

const exePath = process.argv[2];
const icoPath = process.argv[3];
if (!exePath || !icoPath) {
  console.error('usage: node set-icon.js <exe> <ico>');
  process.exit(1);
}

const exeBuf = fs.readFileSync(exePath);
const exe = ResEdit.NtExecutable.from(exeBuf, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);

const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
console.log('existing icon groups:', groups.map((g) => g.id));

ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
  res.entries,
  groups[0] ? groups[0].id : 1,
  1033,
  iconFile.icons.map((i) => i.data),
);

res.outputResource(exe);
const out = Buffer.from(exe.generate());
fs.writeFileSync(exePath, out);
console.log('written', out.length, 'bytes');
