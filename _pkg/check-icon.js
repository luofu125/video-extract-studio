'use strict';
const ResEdit = require('resedit');
const fs = require('node:fs');

const EXE = String.raw`E:\视频提取\视频提取 Studio\视频提取 Studio.exe`;
const exe = ResEdit.NtExecutable.from(fs.readFileSync(EXE), { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(exe);

const groups = res.getResourceEntriesForType(ResEdit.Resource.IconGroupEntry.TYPE);
console.log('icon group ids :', groups.map((e) => e.id));

const list = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
for (const g of list) {
  console.log(`group ${g.id}:`, g.icons.map((i) => `${i.width}x${i.height}/${i.bitCount}bpp`).join(', '));
}
