'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('api', {
  info: () => ipcRenderer.invoke('app:info'),
  ytdlpSites: () => ipcRenderer.invoke('ytdlp:sites'),

  // Electron 32+ 移除了 File.path：拖进来的文件要在这里用 webUtils 取真实路径
  pathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch (_) { return ''; } },

  openMedia: (multi) => ipcRenderer.invoke('dialog:openMedia', !!multi),
  openDir: () => ipcRenderer.invoke('dialog:openDir'),
  saveFile: (name) => ipcRenderer.invoke('dialog:saveFile', name),

  probe: (file) => ipcRenderer.invoke('probe:file', file),
  md5: (file) => ipcRenderer.invoke('fs:md5', file),
  stat: (file) => ipcRenderer.invoke('fs:stat', file),

  reveal: (file) => ipcRenderer.invoke('shell:reveal', file),
  openPath: (file) => ipcRenderer.invoke('shell:open', file),

  run: (payload) => ipcRenderer.invoke('task:run', payload),
  cancel: (id) => ipcRenderer.invoke('task:cancel', id),

  resolveUrl: (text) => ipcRenderer.invoke('url:resolve', text),
  downloadUrl: (payload) => ipcRenderer.invoke('url:download', payload),
  remux: (payload) => ipcRenderer.invoke('media:remux', payload),

  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch) => ipcRenderer.invoke('config:set', patch),

  /* 保存位置（记一次当默认） */
  getDirs: () => ipcRenderer.invoke('path:getDirs'),
  pickDir: (kind) => ipcRenderer.invoke('path:pickDir', kind),
  saveTo: (payload) => ipcRenderer.invoke('path:saveTo', payload),

  /* 文案提取 */
  asrEnv: () => ipcRenderer.invoke('asr:env'),
  asrStart: (payload) => ipcRenderer.invoke('asr:start', payload),
  asrTranslate: (payload) => ipcRenderer.invoke('asr:translate', payload),
  asrDispose: (id) => ipcRenderer.invoke('asr:dispose', id),
  asrSave: (payload) => ipcRenderer.invoke('asr:save', payload),

  /* 内容工作台 */
  wbState: () => ipcRenderer.invoke('wb:state'),
  wbMutate: (payload) => ipcRenderer.invoke('wb:mutate', payload),
  wbPrompt: (payload) => ipcRenderer.invoke('wb:prompt', payload),
  wbStats: () => ipcRenderer.invoke('wb:stats'),
  wbOpen: () => ipcRenderer.invoke('wb:open'),
  wbPick: () => ipcRenderer.invoke('wb:pick'),
  wbRefresh: (payload) => ipcRenderer.invoke('wb:refresh', payload),
  onWbRefresh: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('wb:refresh', h);
    return () => ipcRenderer.removeListener('wb:refresh', h);
  },

  /* 在线更新 */
  updateYtdlp: () => ipcRenderer.invoke('app:updateYtdlp'),
  asrModels: () => ipcRenderer.invoke('asr:models'),
  asrDownloadModel: (payload) => ipcRenderer.invoke('asr:downloadModel', payload),
  onModelProgress: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('asr:model-progress', h);
    return () => ipcRenderer.removeListener('asr:model-progress', h);
  },

  /* AI 拆解 */
  aiConfig: (patch) => ipcRenderer.invoke('ai:config', patch),
  aiChat: (payload) => ipcRenderer.invoke('ai:chat', payload),
  wbAutoDecompose: (payload) => ipcRenderer.invoke('wb:autoDecompose', payload),
  onWbAuto: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('wb:auto', h);
    return () => ipcRenderer.removeListener('wb:auto', h);
  },
  onAsrProgress: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('asr:progress', h);
    return () => ipcRenderer.removeListener('asr:progress', h);
  },

  onProgress: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('task:progress', h);
    return () => ipcRenderer.removeListener('task:progress', h);
  },
  onLog: (cb) => {
    const h = (_e, d) => cb(d);
    ipcRenderer.on('task:log', h);
    return () => ipcRenderer.removeListener('task:log', h);
  },
  onOpenFile: (cb) => {
    ipcRenderer.on('app:open-file', (_e, p) => cb(p));
  },
  onSelectTool: (cb) => {
    ipcRenderer.on('app:select-tool', (_e, id) => cb(id));
  },
  onAutorun: (cb) => {
    ipcRenderer.on('app:autorun', () => cb());
  },
  onPrefillUrl: (cb) => {
    ipcRenderer.on('app:prefill-url', (_e, u) => cb(u));
  },
  onPrefillOut: (cb) => {
    ipcRenderer.on('app:prefill-out', (_e, p) => cb(p));
  },

  /* 应用更新 */
  updaterCheck: () => ipcRenderer.invoke('updater:check'),
  updaterDownload: () => ipcRenderer.invoke('updater:download'),
  updaterCancel: () => ipcRenderer.invoke('updater:cancel'),
  updaterInstall: () => ipcRenderer.invoke('updater:install'),
  updaterState: () => ipcRenderer.invoke('updater:state'),
  updaterOpenRelease: () => ipcRenderer.invoke('updater:open-release'),
  onUpdaterState: (cb) => {
    ipcRenderer.on('updater:state', (_e, s) => cb(s));
  },
  onUpdaterFound: (cb) => {
    ipcRenderer.on('updater:found', (_e, r) => cb(r));
  },
});
