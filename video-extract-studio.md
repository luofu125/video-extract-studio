# 视频提取 Studio — 全流程手册

> 从源码到发布、再到应用内自动更新的完整操作流程与踩坑记录。
> 适用版本：v2.1.0（2026-12-22）

---

## 0. 项目速览

| 项 | 值 |
| --- | --- |
| 仓库 | https://github.com/luofu125/video-extract-studio（public） |
| 许可 | GPL-3.0 + 署名要求（分发须标明仓库地址，改完也须开源） |
| 技术栈 | Electron 45.6.2 + 原生 HTML/CSS/JS（无框架）；ffmpeg / ffprobe / yt-dlp / whisper.cpp 外部 exe 内置 |
| 源码目录 | `E:\视频提取\` |
| 成品目录（绿色版） | `E:\视频提取\视频提取 Studio\` |
| 发布产物目录 | `E:\涌现\发布\` |
| NSIS 工具 | `E:\涌现\工具\nsis\nsis-3.11\makensis.exe`（便携版） |
| gh 工具 | `E:\涌现\工具\gh\bin\gh.exe` |
| 设计语言 | FlClash / prism_ui（Material You 暗色，铜色 `#CE8B59` 种子经 HCT 生成，超椭圆圆角） |

### 关键目录

```text
E:\视频提取\
├─ main.js / preload.js           主进程 / IPC 桥
├─ updater.js                     应用内更新（查→比→下→校验→装）
├─ downloader.js                  多线程 Range 下载（更新复用）
├─ resolver.js / browser-resolver.js / ytdlp.js / asr.js / workbench.js
├─ renderer\                      index.html / app.js / styles.css
├─ assets\  build\                图标（icon.png / icon.ico）
├─ docs\DEVELOPMENT.md            开发文档（原 README 技术细节）
├─ README.md  CHANGELOG.md  LICENSE  snapshots\preview.png
├─ _pkg\pack.js                   打包成品（@electron/packager）
├─ _pkg\installer.nsi             NSIS 安装器脚本（UTF-8 BOM + CRLF）
├─ _pkg\make-zip.py               生成免安装 zip
├─ 视频提取 Studio\               成品（exe + resources\app.asar + bin + models）
└─ bin\  models\                  不进仓库（ffmpeg/yt-dlp/whisper/模型）
```

### 发布产物命名（仿 FlClash）

```text
VideoExtractStudio-<版本>-windows-amd64-setup.exe    安装版（支持自动更新）
VideoExtractStudio-<版本>-windows-amd64-portable.zip 免安装版
VideoExtractStudio-<版本>-SHA256SUMS                 校验和（<hash> *<name>）
```

---

## 1. 本地开发

```bash
cd E:\视频提取
npm install
npm start
```

- 运行测试截图（不触发自动检查更新）：

```bash
unset ELECTRON_RUN_AS_NODE
./node_modules/electron/dist/electron.exe . --tool=about --shot=E:/视频提取/_tmp/about.png
```

- 常用参数：`--tool=<id>`（直达某工具）、`--shot=<png>`（截图后退出）、`--autorun`、`--url=`、`--out=`。

---

## 2. 改版本号（发版前必改 4 处 + CHANGELOG）

| 文件 | 位置 |
| --- | --- |
| `package.json` | `"version": "x.y.z"` |
| `_pkg/pack.js` | `appVersion: 'x.y.z'`（**会覆盖 asar 内 package.json 的 version，漏改会导致关于页/更新判断读错版本**） |
| `_pkg/installer.nsi` | `!define APP_VERSION "x.y.z"` 与 `VIProductVersion "x.y.z.0"` |
| `_pkg/make-zip.py` | `OUT` 里的 `VideoExtractStudio-x.y.z-...zip` |

另：`CHANGELOG.md` 顶部加条目；`README.md` 如需提新功能同步更新。

---

## 3. 打包成品（app.asar）

```bash
cd E:\视频提取\_pkg
ELECTRON_ZIP_DIR="C:/Users/liushuo/AppData/Local/electron/Cache/309475883a856d794a5b99804014fe1f2cfd07479f9e7953a023e38da7f06d1e" node pack.js
# 产出 dist\视频提取 Studio-win32-x64\

cd E:\视频提取
cp "dist/视频提取 Studio-win32-x64/resources/app.asar" "视频提取 Studio/resources/app.asar"
rm -rf dist
```

- 成品目录的 exe / `resources/bin`（含更新过的 yt-dlp）/ `resources/models` 不动，只换 `app.asar`。
- `pack.js` 的 `ignore` 列表要排除：`_test _pkg _tmp build dist .workbuddy-ai .git bin models 视频提取 Studio* 使用说明.txt 图标.png snapshots docs CHANGELOG.md LICENSE`（否则 asar 会膨胀到十几 MB）。
- 验证 asar 内版本：

```bash
python -c "
import struct, json
with open(r'视频提取 Studio/resources/app.asar','rb') as f:
    a,b,c,d = struct.unpack('<IIII', f.read(16)); h = json.loads(f.read(d)); ds = 8+b
    n = h['files']['package.json']; f.seek(ds+int(n['offset'])); print(json.loads(f.read(n['size']))['version'])
"
```

---

## 4. 生成安装包（NSIS）与免安装 zip

```bash
# 安装包
"/e/涌现/工具/nsis/nsis-3.11/makensis.exe" "E:\视频提取\_pkg\installer.nsi"

# 免安装 zip
cd E:\视频提取\_pkg && python make-zip.py

# 校验和（在 E:\涌现\发布\）
cd /e/涌现/发布
sha256sum VideoExtractStudio-<ver>-windows-amd64-portable.zip VideoExtractStudio-<ver>-windows-amd64-setup.exe > VideoExtractStudio-<ver>-SHA256SUMS
```

### installer.nsi 要点

- **安装位置**：`%LOCALAPPDATA%\Programs\VideoExtractStudio`（per-user，无需管理员）；注册 HKCU Uninstall 项；桌面 + 开始菜单快捷方式。
- **File 指令必须用相对路径**：`File /r "..\视频提取 Studio\*"`——绝对中文路径会报 `no files found`。
- **`/updatefrom=<pid>` 静默更新**（应用内更新触发）：
  1. `.onInit` 用 `${GetParameters}` + `${GetOptions} $R0 "/updatefrom=" $UpdateFromPid` 解析；
  2. `WaitForOldProcess` 轮询 `nsExec::ExecToStack 'tasklist /FI "PID eq $UpdateFromPid" /NH'`，输出里出现 PID 说明旧进程还在 → `Sleep 500` 继续，最多 15 秒（30 轮）；
  3. 安装结束后 `StrCmp $UpdateFromPid "" noRestart` → `Exec '"$INSTDIR\${APP_EXE}"'` 自动拉起新版本。
- 需要 `!include "StrFunc.nsh"` + 在 include 后写 `${Using:StrFunc} StrStr`，然后 `${StrStr} $2 $1 "$UpdateFromPid"`。
- 脚本文件必须是 **UTF-8 with BOM + CRLF**，否则中文乱码。
- 静默安装 `/S`、静默卸载 `uninstall.exe /S`。

---

## 5. 发布到 GitHub

```bash
cd E:\视频提取
git add -A && git commit -m "feat: ..."
git push origin main
git tag vX.Y.Z && git push origin vX.Y.Z

export PATH="$PATH:/e/涌现/工具/gh/bin"
gh release create vX.Y.Z --draft --title "vX.Y.Z" --notes-file /tmp/notes.md
```

### 上传资产（两种方式）

**A. gh 上传（简单，但慢且无进度）**

```bash
gh release upload vX.Y.Z <files...> --repo luofu125/video-extract-studio
```

**B. curl + 可视化监控（推荐，带进度/速度/ETA/自动重试）**

`E:\涌现\发布\upload-monitor.mjs` 起本地页面 `http://127.0.0.1:8765`，用 `curl --progress-bar` 上传单个文件并解析百分比：

```bash
cd /e/涌现/发布
TOKEN=$(gh auth token)
REL_ID=<draft release id> GH_TOKEN="$TOKEN" node upload-monitor.mjs
# 浏览器打开 http://127.0.0.1:8765 看实时进度
```

- release id 查法：`gh api "repos/luofu125/video-extract-studio/releases?per_page=10" --jq '.[] | select(.tag_name=="vX.Y.Z") | .id'`
  （draft release 不能走 `/releases/tags/`，会 404）
- 传完后发布并核对：

```bash
gh release edit vX.Y.Z --draft=false
gh api "repos/luofu125/video-extract-studio/releases?per_page=10" --jq '.[] | select(.tag_name=="vX.Y.Z") | .assets[] | "\(.name) | \(.size) | \(.digest)"'
# digest 形如 sha256:<hex>，与本地 sha256sum 一致才算成功
```

---

## 6. 应用内更新（v2.1.0 起，仿 FlClash）

### 流程

```text
启动 3 秒后（或关于页点「检查更新」）
  → updater.check()
      GET api.github.com/repos/luofu125/video-extract-studio/releases/latest
      取 tag_name、正文（changelog）、*-windows-amd64-setup.exe、*-SHA256SUMS
      semver 比较：远端 > 本地才有新版
  → 弹窗「发现新版本 vX.Y.Z」（changelog + 大小）
      「立即更新」→ updater.download()
          · 先下 SHA256SUMS，解析目标文件哈希
          · downloader.fetchToFile 多线程 Range 下载到 %APPDATA%\视频提取 Studio\update\
            （进度 1% 节流、可取消）
          · 流式 SHA-256 校验，不匹配删除并报错
      「稍后」→ 关弹窗；自动检查来的会同时把 autoCheckUpdate 置 false
  → 就绪 → 「立即安装」→ updater.install()
      spawn setup.exe /S /updatefrom=<pid> → 400ms 后 app.quit()
      NSIS 等旧进程退出 → 覆盖安装 → Exec 拉起新版本
```

### 规则

- **只有安装版能自更新**：`path.dirname(process.execPath)` 下存在 `uninstall.exe` 才算安装版；便携版弹窗只给「前往下载」。
- 配置：`%APPDATA%\视频提取 Studio\config.json` 的 `autoCheckUpdate`（默认 true）；关于页开关读写它。
- 手动检查绕过开关；自动检查失败静默。
- 启动清理：`updater.settle()` 删除上次 `update\` 残留。
- 调试后门：环境变量 `VIDEO_EXTRACT_FORCE_SELFUPDATE=1` 让开发模式也按安装版处理（测自更新流程用）。

### 涉及文件

| 文件 | 内容 |
| --- | --- |
| `updater.js` | 版本解析/比较、check、download、cancel、install、settle |
| `main.js` | 初始化 Updater、IPC（`updater:check/download/cancel/install/state/open-release`）、`autoCheckUpdate()`、`updater:state/found` 事件广播 |
| `preload.js` | `window.api.updater*` / `onUpdaterState` / `onUpdaterFound` |
| `renderer/app.js` | 关于页「检查更新」按钮、更新分组开关、更新对话框（发现新版本/下载进度/校验/就绪/失败） |
| `renderer/styles.css` | `.about-check`、`.switch/.sw-track/.sw-thumb`、`.upd-*` |
| `_pkg/installer.nsi` | `/updatefrom` 等待 + 自动重启 |

### 本地测试方法

- 改 `package.json` 的 `version` 为更小值（如 `1.0.0`）→ 启动应用（`--tool=about`）→ 3 秒后自动弹「发现新版本」。
- 用 CDP 驱动点击（`--remote-debugging-port=9222`，`/json` 拿 ws，`Runtime.evaluate` 点按钮、`Page.captureScreenshot` 截图）。
- 下载逻辑可用本地 mock HTTP 服务器（支持 Range 206 + Content-Range）验证多线程、进度、取消、SHA 不匹配。
- 测试环境注意：`unset ELECTRON_RUN_AS_NODE`（否则 NSIS `Exec` 拉起的 exe 退化成纯 Node 直接退出）。
- 测完卸载清理：`uninstall.exe /S`，并 kill 残留进程。

---

## 7. 踩坑记录

| 坑 | 现象 | 解决 |
| --- | --- | --- |
| NSIS File 绝对中文路径 | `no files found` | 用相对脚本目录的路径 `..\视频提取 Studio\*` |
| NSIS 便携版 System::Call | 返回值恒为空（GetTickCount/OpenProcess 都空） | 放弃 System 插件，改 `nsExec::ExecToStack 'tasklist ...'` + `${StrStr}` |
| `StrStr` 不是内置指令 | 编译报错 | `!include "StrFunc.nsh"` + `${Using:StrFunc} StrStr` + `${StrStr} $out $in $needle` |
| `IntCmp` 参数顺序 | 循环只跑一轮就退出 | 参数是 equal / less / greater：`IntCmp $R3 30 done loop done` |
| `pack.js` 的 `appVersion` | asar 内 package.json 版本被覆盖成旧值 | 发版时同步改 `appVersion` |
| `pack.js` ignore 不全 | asar 膨胀（把 `_tmp`、`snapshots`、`docs`、`LICENSE` 打进去） | 补齐 ignore |
| gh 上传 45 分钟 + 502 | 数据传完后 `Bad Gateway`，资产丢失 | 用 `curl --progress-bar` 上传 + `upload-monitor.mjs` 可视化；失败自动重试 |
| 代理端口会变 | git push 报 `CONNECT tunnel failed 502` / `Empty reply` | 看 `env | grep -i proxy` 里的当前端口；必要时 `env -u HTTP_PROXY ...` 直连重试 |
| bash 里调 powershell/cmd | 被安全策略拦截 | 用 PowerShell 工具，或 node 子进程（不经过 cmd/powershell 字符串） |
| `ELECTRON_RUN_AS_NODE=1` | NSIS Exec 拉起的应用闪退 | 测试前 `unset ELECTRON_RUN_AS_NODE` |
| GitHub LICENSE 识别 | 头部自定义导致 `NOASSERTION` | LICENSE 以 GPL-3.0 标准全文开头，附加署名条款放末尾 |
| Release 资产时间 | 页面显示“27 分钟前”不是传完时间 | 页面用 `created_at`（开始上传时创建记录）；`updated_at` 才是完成时间 |
| 仓库转 public 前 | 需确认历史无敏感词 | `git grep -nE "..." $(git rev-list --all)` 扫一遍 |

---

## 8. 发版 Checklist（按顺序）

- [ ] 改 4 处版本号（package.json / pack.js appVersion / installer.nsi / make-zip.py）+ CHANGELOG
- [ ] `node --check` 相关 JS，跑一遍 `--shot` 截图确认界面正常
- [ ] `pack.js` 重打包 → 复制 `app.asar` 到成品目录 → 删 `dist`
- [ ] `makensis installer.nsi` 生成 setup.exe（确认输出到 `E:\涌现\发布\`）
- [ ] `python make-zip.py` 生成 portable.zip
- [ ] 生成 `SHA256SUMS`
- [ ] 静默安装验证：setup `/S` → 检查 asar 大小/版本 → `uninstall.exe /S`
- [ ] `git commit` + `git push origin main` + `git tag vX.Y.Z` + `git push origin vX.Y.Z`
- [ ] `gh release create vX.Y.Z --draft --notes-file ...`
- [ ] 上传 3 个资产（推荐 `upload-monitor.mjs`），核对 size + digest
- [ ] `gh release edit vX.Y.Z --draft=false`
- [ ] 更新本手册与 `E:\涌现\更新逻辑\` 等材料（如有变化）

---

## 9. 材料索引

| 位置 | 内容 |
| --- | --- |
| `E:\涌现\FlClash美学\` | 设计规范、各步截图（step1/2/3-*.png） |
| `E:\涌现\更新逻辑\更新.md` | FlClash 更新机制分析（本手册第 6 节的来源） |
| `E:\涌现\发布\` | setup.exe / portable.zip / SHA256SUMS / upload-monitor.mjs |
| `E:\涌现\工具\nsis\nsis-3.11\` | NSIS 便携版 |
| `E:\涌现\工具\gh\bin\` | gh CLI |
| 仓库 `docs/DEVELOPMENT.md` | 开发文档（架构、协议、数据格式） |
