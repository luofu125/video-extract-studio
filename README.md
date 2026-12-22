<div align="center">

<img src="assets/icon.png" alt="视频提取 Studio" width="88">

# 视频提取 Studio

面向 Windows 的本地视频处理桌面工具：链接提取、文案提取、常用转码剪辑与内容运营工作台。

[![Release](https://img.shields.io/github/v/release/luofu125/video-extract-studio?style=flat-square&label=release)](https://github.com/luofu125/video-extract-studio/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/luofu125/video-extract-studio/total?style=flat-square&logo=github)](https://github.com/luofu125/video-extract-studio/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%20%2F%2011%20x64-0078D4?style=flat-square&logo=windows&logoColor=white)](#下载)
[![License](https://img.shields.io/github/license/luofu125/video-extract-studio?style=flat-square)](LICENSE)

[下载](#下载) · [功能](#功能) · [使用](#使用) · [从源码构建](#从源码构建) · [更新日志](CHANGELOG.md)

</div>

<p align="center">
  <img alt="视频提取 Studio 界面" src="snapshots/preview.png" width="92%">
</p>

## 功能

- **17 个视频工具**：媒体信息、MD5 校验、提取音频 / 帧 / 封面、压缩、格式转换、GIF、裁剪、旋转镜像、去水印、添加文字、画中画、剪辑、变速、配乐混音。
- **链接提取**：粘贴分享文案自动识别链接，支持 B 站、抖音等平台；解析后可在窗口内直接预览，下载走多线程分段。
- **文案提取**：内置 whisper.cpp 离线语音识别，输出带时间轴的字幕，支持双语对照与模型在线下载。
- **内容工作台**：爆款库、素材管理看板、对标账号、数据复盘；数据落在本地 `state.json` 与 Markdown 镜像。
- **应用内更新**：关于页可检查更新；安装版自动下载、校验并静默升级，便携版跳转发布页。
- **全部本地完成**：ffmpeg、ffprobe、yt-dlp、whisper.cpp 全部内置，不依赖外部运行环境，不联网也能用。
- **FlClash / prism_ui 设计语言**：Material You 暗色色板（铜色 `#CE8B59` 种子经 HCT 生成）、表面 4 级层级、超椭圆圆角、M3 曲线与弹簧动效。

## 下载

从 [GitHub Releases](https://github.com/luofu125/video-extract-studio/releases/latest) 获取最新版本。

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| Windows 10 / 11 x64 | 安装包（`.exe`）或免安装（`.zip`） | 安装版按用户安装到 `%LOCALAPPDATA%\Programs\VideoExtractStudio`，带桌面与开始菜单快捷方式；免安装版解压即用，删目录即卸载。 |

**首次运行**：程序未做数字签名，Windows SmartScreen 提示时点「更多信息」→「仍要运行」。

**卸载**：安装版在系统「应用和功能」里卸载；免安装版直接删除文件夹。配置保存在 `%APPDATA%\视频提取 Studio\config.json`，工作台数据默认在 `文档\内容工作台\`。

## 使用

**链接提取**：把分享链接或整段分享文案粘进输入框，点「解析链接」。解析成功后可直接在预览区播放，点「下载视频」落盘。

**文案提取**：选择「文案提取」，粘链接或载入本地文件，点「解析文案」；结果可复制字幕、生成双语对照或下载字幕文件。

**内容工作台**：左侧「内容」分组有爆款库、素材管理、对标账号、数据复盘四个页签；AI 拆解走「复制提示词 → 粘贴结果」，不强制配置 API Key。

更完整的说明见应用目录内的 `使用说明.txt`，开发与实现细节见 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)。

## 从源码构建

需要 [Node.js](https://nodejs.org/) 20+ 与 Windows 10 / 11 x64。

```bash
git clone https://github.com/luofu125/video-extract-studio.git
cd video-extract-studio
npm install
npm start
```

打包：

```bash
cd _pkg && node pack.js          # 产出 dist/视频提取 Studio-win32-x64/
python make-zip.py               # 生成免安装 zip
makensis installer.nsi           # 生成安装包（需要 NSIS 3）
```

`bin/`（ffmpeg、ffprobe、yt-dlp、whisper.cpp）与 `models/`（语音模型）不进版本库，构建前需按 [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) 的目录结构放好。

## 更新日志

见 [CHANGELOG.md](CHANGELOG.md)。

## 致谢

- 界面设计语言参考 [FlClash](https://github.com/concord-net/FlClash) 与 [prism_ui](https://github.com/chen08209/prism_ui)。
- 内置 [ffmpeg](https://ffmpeg.org/)、[ffprobe](https://ffmpeg.org/)、[yt-dlp](https://github.com/yt-dlp/yt-dlp)、[whisper.cpp](https://github.com/ggml-org/whisper.cpp)。

## 许可

以 [GPL-3.0](LICENSE) 协议发布，并附有署名要求：分发本软件或其修改版本时，须标明原仓库地址 https://github.com/luofu125/video-extract-studio ，并同样以 GPL-3.0 协议提供源代码。

## 免责声明

- **软件性质**：本软件是一款本地视频处理桌面工具，仅提供链接提取、文案提取、转码剪辑与内容工作台等本地工具功能，不提供任何视频托管、下载代理或内容服务。
- **使用说明**：任何人基于本软件开展的商业活动（付费分发、捆绑销售或作为商业服务的组成部分）与本软件的开发者无关，开发者不为其提供背书、支持或担保。你须自行遵守所在国家或地区的法律法规，因违法使用本软件产生的后果由你自行承担。
- **用户责任**：你应自行确认使用本软件在你所在国家或地区是合法的，并对使用本软件的全部行为及其后果独立承担法律责任。你通过本软件下载、处理、发布的任何内容，其版权、授权与合规性由你自行负责。
- **第三方内容**：通过本软件访问的第三方网站、平台接口、链接、媒体内容及外部资源均由第三方提供，开发者无法也不会对其合法性、准确性、安全性和可用性进行审查或担保。因使用第三方内容导致的任何损失，由你与第三方自行解决。
- **无担保声明**：本软件按“现状”和“可用”的原则提供，不附带任何明示或默示的担保。
- **责任限制**：在适用法律允许的最大范围内，开发者及所有贡献者均不对因使用或无法使用本软件而产生的任何直接、间接、偶然、特殊、惩罚性或后果性损害承担责任。
- **数据收集与隐私**：本软件不会收集或上传你的文件、链接、字幕、工作台数据、配置或日志，这些数据仅保存在你的设备本地；仅在您使用相应功能时访问外部网络（解析链接、更新 yt-dlp、下载语音模型、AI 拆解）；未集成任何数据统计或崩溃上报服务。
- **声明变更**：本声明可能随版本更新而修订，以每个版本附带的内容为准。
- **与开源协议的关系**：本声明是对软件性质、风险与责任的说明，不是 GPL-3.0 之外的附加条款（署名要求除外）；两者不一致时，以 GPL-3.0 为准。
