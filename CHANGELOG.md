# Changelog

## v2.3.0 — 2026-12-26（Android 首发 · 预发布）

### 新增

- **Android 全功能版**（`android/`，Kotlin + Jetpack Compose，包名 `com.luofu125.frameglean`，minSdk 26 / targetSdk 35，arm64-v8a）：24 个工具全部覆盖——内容工作台 4 页（爆款库 / 素材管理 / 对标账号 / 数据复盘）、链接提取（内置规则 + WebView 截流 + OkHttp 多线程 Range 下载）、17 个视频/分析工具（媒体信息、MD5、提取音频/帧/封面、压缩、格式转换、GIF、裁剪、旋转镜像、去水印、添加文字、画中画、剪辑、变速、配乐混音）、在线模型、关于。
- 文案提取：whisper.cpp JNI（`libframeglean_asr.so`）+ 内置 `ggml-base-q5_1.bin`，其余模型应用内下载。
- 中英文界面（`values/strings.xml` + `values-zh-rCN/strings.xml`），关于页可切换语言。
- 30 个单元测试（MediaPlan / Workbench / Misc + Robolectric Compose 冒烟）。
- Release 签名配置（`release.keystore` 与 `keystore.properties` 不入库）。

### 说明

- 本版先以 **预发布（pre-release）** 形式发布，只含 Android APK；真机验收通过后再转正或并入下一版。
- Windows 资产沿用 v2.2.0，无改动。

## v2.2.0 — 2026-12-26

### 新增

- 中英文界面切换：关于页新增「语言 / Language」（简体中文 / English），即时生效并记住选择（`config.json` 的 `language`）。
- 关于页显示语言行；侧栏、工具页、表单、对话框、免责声明等全部界面文案支持英文。

### 变更

- 项目更名为 **拾帧 FrameGlean**（原名 视频提取 Studio）：可执行文件 `FrameGlean.exe`、安装目录 `%LOCALAPPDATA%\Programs\FrameGlean`、用户数据目录 `%APPDATA%\FrameGlean`（首次启动自动迁移旧 `config.json`）、AppUserModelID `com.luofu125.frameglean`、发布资产前缀 `FrameGlean-`。
- GitHub 仓库更名为 `luofu125/frameglean`（旧地址自动重定向）。

## v2.1.2 — 2026-12-22

### 修复

- 链接提取页「解析服务设置」展开后内容被裁、无法输入/保存：`.form` 是 flex 列容器且 `.svcbox` 带 `overflow:hidden`，展开后被压缩（`scrollHeight` 不涨、滚不动）。给 `.form` 直接子项加 `flex-shrink:0`，并在展开时把面板滚进视口。

## v2.1.1 — 2026-12-22

### 修复

- 抖音解析顺序调整：先页面截流，yt-dlp 挪到兜底；直链不再加载页面。
- 内容工作台「一键拆解」前保存参数补 `payload` 包裹。
- 拖拽载入改用 `webUtils.getPathForFile`（Electron 32+ 已移除 `File.path`）。
- whisper.cpp 始终传 `-l`（自动识别显式传 `auto`），修复识别/翻译按英文解码的问题。
- 刷新进度序号多 +1 的问题。
- 工作台写入串行队列 + 长任务按 id 合并，避免整份 state 覆盖；Markdown 镜像只删自己写过的文件、文件名加 id 前缀、旧命名自动迁移。

### 优化

- 解析结果缓存（签名类 5 分钟 / 稳定类 6 小时，≤200 条）、probe 缓存（LRU 100）、ASR 转录/翻译缓存（≤200MB LRU）、预览转封装缓存（2GB LRU）。
- 临时目录启动清 24 小时前残留、退出全清；Chromium 磁盘缓存封顶（50MB / 20MB）。
- 下载器扩容阈值 6MB/s → 1.5MB/s、最多 24 线程、256KB 块；`app:info` 异步 + 缓存；whisper 线程用 `os.availableParallelism`。
- 打包体积：默认只随包 `ggml-base-q5_1.bin`（small 及以上首次使用时在线下载）；Chromium locales 裁到 4 个；安装包改 LZMA solid。成品 722MB → 551MB，安装包 406MB → 216MB。
- 删除过期的 `_pkg/app.js`。

## v2.1.0 — 2026-12-22

### 新增

- 应用内更新（仿 FlClash）：关于页新增「检查更新」按钮与「自动检查更新」开关；启动时自动检查一次，发现新版本后一键下载（多线程 Range）、SHA-256 校验，再静默安装并重启。
- 仅安装版支持自动更新；便携版提示前往发布页下载。
- 关于页新增完整免责声明与 GPL-3.0 许可标识，仓库新增 LICENSE 与免责声明段落。

### 其他

- 窗口 AppUserModelID 改为 `com.luofu125.videoextract`。

## v2.0.0 — 2026-12-22

首个公开版本。

### 新增

- 界面改为 FlClash / prism_ui 设计语言：Material You 暗色色板（铜色 `#CE8B59` 种子经 HCT 生成）、表面 4 级层级、超椭圆圆角、M3 曲线与弹簧动效。
- 提供 Windows x64 安装包（`setup.exe`）与免安装版（`portable.zip`）。
- 版本号统一为 2.0.0。

### 功能

- 17 个视频工具：媒体信息、MD5 校验、提取音频 / 帧 / 封面、压缩、格式转换、GIF、裁剪、旋转镜像、去水印、添加文字、画中画、剪辑、变速、配乐混音。
- 链接提取：B 站 / 抖音等平台解析，页面内预览，多线程分段下载。
- 文案提取：内置 whisper.cpp 离线识别，双语对照，模型在线下载。
- 内容工作台：爆款库、素材管理看板、对标账号、数据复盘。
