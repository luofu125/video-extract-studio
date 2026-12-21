'use strict';
const { app, shell } = require('electron');
app.on('window-all-closed', () => {});
app.whenReady().then(() => {
  const ok = shell.writeShortcutLink('E://视频提取//视频提取 Studio.lnk', 'create', {
    target: 'E://视频提取//视频提取 Studio\\视频提取 Studio.exe',
    cwd: 'E://视频提取//视频提取 Studio',
    icon: 'E://视频提取//视频提取 Studio\\视频提取 Studio.exe',
    iconIndex: 0,
    description: '视频提取 Studio',
  });
  console.log('shortcut created:', ok);
  app.quit();
});
