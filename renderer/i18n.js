'use strict';

/**
 * 中英文切换（轻量 i18n）
 *
 * 以中文原文为 key 的字典 EN：中文短语 → 英文；PATTERNS：带变量的动态文案（整句正则）。
 * translateTree/applyTextNode：把 DOM 文本节点 / placeholder / title / aria-label 按字典替换，
 * 同时记住中文原文（WeakMap），切回中文时还原。
 * setLang('zh' | 'en')：切换语言，立即生效。
 */
(function () {
  const EN = {
  "拾帧": "FrameGlean",
  "拾帧 FrameGlean": "FrameGlean",
  "抖音": "Douyin",
  "内容": "Content",
  "爆款库": "Virals",
  "素材管理": "Materials",
  "对标账号": "Benchmarks",
  "数据复盘": "Review",
  "链接": "Links",
  "链接提取": "Link Extract",
  "分析": "Analyze",
  "在线更新": "Updates",
  "媒体信息": "Media Info",
  "MD5 校验": "MD5",
  "提取": "Extract",
  "文案提取": "Transcript",
  "提取音频": "Extract Audio",
  "提取帧": "Extract Frames",
  "提取封面": "Extract Cover",
  "转换": "Convert",
  "视频压缩": "Compress",
  "格式转换": "Convert Format",
  "转 GIF": "To GIF",
  "画面": "Picture",
  "画面裁剪": "Crop",
  "旋转镜像": "Rotate & Flip",
  "去水印 / 去台标": "Delogo",
  "添加文字": "Add Text",
  "画中画 / 叠加": "Picture in Picture",
  "时间": "Time",
  "剪辑片段": "Trim",
  "变速": "Speed",
  "配乐 / 混音": "Audio Mix",
  "关于": "About",
  "把视频拖到这里": "Drop a video here",
  "拖入媒体文件": "Drop media files",
  "或点击选择 · 支持视频与音频": "or click to browse · video & audio",
  "在画面上拖拽框选要去除的区域": "Drag on the picture to select the area to remove",
  "松手以载入": "Release to load",
  "时长": "Duration",
  "体积": "Size",
  "编码": "Codec",
  "帧率": "FPS",
  "音轨": "Audio",
  "返回": "Back",
  "展开/收起": "Expand / collapse",
  "未载入本地文件": "No local file loaded",
  "请先在左上角载入媒体文件。": "Load a media file from the top-left first.",
  "载入文件后显示容器、编码与流参数。": "Load a file to see container, codec and stream details.",
  "版本信息、开源许可与免责声明": "Version, license & disclaimer",
  "面向 Windows 的本地视频处理桌面工具，简单易用。": "A simple, local video toolkit for Windows.",
  "检查更新": "Check for updates",
  "更新": "Updates",
  "自动检查更新": "Auto check for updates",
  "启动时检查一次，发现新版本会提示": "Check once at startup and notify when a new version is available",
  "语言 / Language": "Language",
  "界面语言": "Interface language",
  "中文 · English": "Chinese · English",
  "更多": "More",
  "项目": "Project",
  "设计语言 · FlClash / prism_ui": "Design language · FlClash / prism_ui",
  "免责声明": "Disclaimer",
  "软件性质": "About this software",
  "本软件是一款本地视频处理桌面工具，仅提供链接提取、文案提取、转码剪辑与内容工作台等本地工具功能，不提供任何视频托管、下载代理或内容服务。": "This software is a local video-processing desktop tool. It only provides local utilities such as link extraction, transcription, transcoding/editing and a content workbench; it does not provide any video hosting, download proxy or content service.",
  "使用说明": "Usage",
  "任何人基于本软件开展的商业活动，包括付费分发、捆绑销售或作为商业服务的组成部分，均与本软件的开发者无关，开发者不为其提供背书、支持或担保。": "Any commercial activity based on this software, including paid distribution, bundling or inclusion in a commercial service, is unrelated to the developer, who provides no endorsement, support or warranty for it.",
  "你须自行遵守所在国家或地区的法律法规，因违法使用本软件产生的后果由你自行承担。": "You must comply with the laws and regulations of your country or region; you bear full responsibility for any consequences of unlawful use of this software.",
  "用户责任": "User responsibility",
  "你应自行确认使用本软件在你所在国家或地区是合法的，并对使用本软件的全部行为及其后果独立承担法律责任。": "You are responsible for confirming that using this software is legal in your country or region, and you bear independent legal responsibility for all your actions and their consequences.",
  "你通过本软件下载、处理、发布的任何内容，其版权、授权与合规性由你自行负责；请勿用于侵犯他人著作权或其他合法权益的用途。": "You are solely responsible for the copyright, licensing and compliance of any content you download, process or publish with this software; do not use it to infringe the copyright or other lawful rights of others.",
  "第三方内容": "Third-party content",
  "通过本软件访问的第三方网站、平台接口、链接、媒体内容及外部资源均由第三方提供，开发者无法也不会对其合法性、准确性、安全性和可用性进行审查或担保。": "Third-party websites, platform APIs, links, media content and external resources accessed through this software are provided by third parties; the developer cannot and does not review or warrant their legality, accuracy, security or availability.",
  "因使用第三方内容导致的数据泄露、财产损失、账号封禁或其他任何损失，由你与第三方自行解决，开发者不承担任何责任。": "Any data breach, property loss, account ban or other loss caused by third-party content shall be resolved between you and the third party; the developer bears no liability.",
  "无担保声明": "No warranty",
  "本软件按“现状”和“可用”的原则提供，不附带任何明示或默示的担保，包括但不限于适销性、特定用途适用性、不侵权以及持续可用、无错误、无安全漏洞的担保。": "This software is provided \"as is\" and \"as available\", without any express or implied warranty, including but not limited to merchantability, fitness for a particular purpose, non-infringement, continuous availability, error-free operation or absence of security vulnerabilities.",
  "开发者不保证本软件能满足你的需求，也不保证本软件的运行不会中断或不会出现错误。": "The developer does not guarantee that the software will meet your needs, or that its operation will be uninterrupted or error-free.",
  "责任限制": "Limitation of liability",
  "在适用法律允许的最大范围内，开发者及所有贡献者均不对因使用或无法使用本软件而产生的任何直接、间接、偶然、特殊、惩罚性或后果性损害承担责任，包括但不限于数据丢失、设备损坏、业务中断、利润损失或因此引起的任何法律纠纷，即使已被告知发生此类损害的可能性。": "To the maximum extent permitted by applicable law, the developer and all contributors shall not be liable for any direct, indirect, incidental, special, punitive or consequential damages arising from the use of or inability to use this software, including but not limited to data loss, device damage, business interruption, loss of profits or any resulting legal disputes, even if advised of the possibility of such damages.",
  "数据收集与隐私": "Data collection & privacy",
  "本软件不会收集或上传你的文件、链接、字幕、工作台数据、配置或日志，这些数据仅保存在你的设备本地，开发者无法获取。": "This software does not collect or upload your files, links, subtitles, workbench data, configuration or logs; all such data stays on your device and is inaccessible to the developer.",
  "本软件只会在你使用相应功能时访问外部网络，例如解析链接时访问对应平台、更新 yt-dlp 时访问 GitHub、下载语音模型时访问模型镜像，或使用 AI 拆解时访问你配置的服务。": "The software accesses external networks only when you use the corresponding features, e.g. contacting platforms when resolving links, GitHub when updating yt-dlp, model mirrors when downloading speech models, or the service you configure for AI analysis.",
  "本软件未集成任何数据统计或崩溃上报服务。": "The software does not integrate any analytics or crash-reporting service.",
  "开源协议": "License",
  "本软件以 GPL-3.0 协议开源，并附有署名要求：你可以依该协议运行、研究、修改和分发本软件；分发本软件或其修改版本时，须标明原仓库地址 https://github.com/luofu125/frameglean ，并同样以 GPL-3.0 协议提供源代码。": "This software is released under GPL-3.0 with an attribution requirement: you may run, study, modify and distribute it under that license; when distributing the software or modified versions, you must state the original repository URL https://github.com/luofu125/frameglean and provide the source code under GPL-3.0 as well.",
  "本软件包含的第三方组件（ffmpeg、ffprobe、yt-dlp、whisper.cpp、Electron 等）分别遵循其各自的开源协议。": "Third-party components included in this software (ffmpeg, ffprobe, yt-dlp, whisper.cpp, Electron, etc.) follow their own open-source licenses.",
  "声明变更": "Changes",
  "本声明可能随版本更新而修订，以每个版本附带的内容为准。": "This disclaimer may be revised with new versions; the version shipped with each release prevails.",
  "与开源协议的关系": "Relationship with the license",
  "本声明是对软件性质、风险与责任的说明，不是 GPL-3.0 之外的附加条款（署名要求除外），也不限制该协议授予你的运行、复制、修改和分发等任何权利；两者不一致时，以 GPL-3.0 为准。": "This disclaimer explains the nature, risks and liabilities of the software; it is not an additional term beyond GPL-3.0 (except the attribution requirement) and does not limit any rights granted by that license (run, copy, modify, distribute); where they conflict, GPL-3.0 prevails.",
  "输出到": "Output to",
  "更改": "Change",
  "与源文件同目录": "Same folder as source",
  "重置": "Reset",
  "开始处理": "Start",
  "准备中": "Preparing",
  "准备中…": "Preparing…",
  "分析中": "Analyzing",
  "转录中": "Transcribing",
  "完成": "Done",
  "任务": "Tasks",
  "清空已完成": "Clear finished",
  "暂无任务": "No tasks",
  "字幕内容": "Transcript",
  "点「解析文案」开始提取": "Click \"Transcribe\" to start",
  "字幕保存到": "Subtitles saved to",
  "未设置 · 首次下载时选择": "Not set · choose on first download",
  "存爆款、拆结构、复刻文案": "Save viral hits, break down structure, rewrite copy",
  "打开文件夹": "Open folder",
  "更换位置": "Change location",
  "新增爆款": "Add viral",
  "刷新数据": "Refresh data",
  "删除这条": "Delete this",
  "删除": "Delete",
  "待拍摄 → 待剪辑 → 待发布 → 已发布": "To shoot → To edit → To publish → Published",
  "新增素材": "Add material",
  "四阶段只前进或回退一格，不跳级": "Stages only move one step forward or back",
  "待拍摄": "To shoot",
  "待剪辑": "To edit",
  "待发布": "To publish",
  "已发布": "Published",
  "空": "Empty",
  "5-15 个同赛道账号，每天只看增量": "5-15 accounts in your niche, only look at increments daily",
  "新增账号": "Add account",
  "5-15 个同赛道、比你强半步的账号": "5-15 accounts in your niche, half a step ahead of you",
  "监控中": "Monitoring",
  "拆解覆盖率、平均点赞、素材积压": "Decompose coverage, avg likes, material backlog",
  "拆解覆盖率": "Decompose coverage",
  "平均点赞": "Avg likes",
  "近 7 天发布": "Published in 7 days",
  "共同点就是下周的选题方向": "Commonalities are next week's topics",
  "素材阶段分布": "Material stage distribution",
  "本周该做的事": "This week's to-do",
  "数据看起来健康，继续按节奏跑。": "Data looks healthy — keep the pace.",
  "复盘三问": "Three review questions",
  "本周哪条数据最好？它的钩子/结构是什么，能不能换个题再打一次？": "Which post did best this week? What was its hook/structure, and can you re-run it with a new topic?",
  "哪条数据最差？是选题问题、开头问题，还是发布时间问题？": "Which did worst? Topic, opening or timing?",
  "下周 3 个选题分别抄哪条的骨架？": "Which skeleton will each of next week's 3 topics copy?",
  "待拆解": "Pending",
  "已拆解": "Decomposed",
  "粘贴分享链接或整段文案，解析出视频并下载": "Paste a share link or text to resolve and download the video",
  "分享链接或文案": "Share link or text",
  "抖音 / B站 / 媒体直链；其他站点走 yt-dlp 通用解析": "Douyin / Bilibili / direct media links; other sites via yt-dlp",
  "内置 yt-dlp 通用解析已启用": "Built-in yt-dlp resolver enabled",
  "解析链接": "Resolve",
  "从剪贴板粘贴": "Paste from clipboard",
  "解析服务设置": "Parse service settings",
  "解析接口地址": "Endpoint URL",
  "可选兜底，留空也能用": "Optional fallback, can leave empty",
  "默认链路：内置 HTTP 解析 → yt-dlp（1700+ 站点）→ 页面内实时截流（抖音走这条）→ 本解析接口。": "Default chain: built-in HTTP resolver → yt-dlp (1700+ sites) → in-page stream capture (used for Douyin) → this endpoint.",
  "契约：": "Contract:",
  "GET {endpoint}?url=<链接>": "GET {endpoint}?url=<link>",
  "，返回 JSON（自动查找直链）或纯文本直链。": ", returning JSON (direct URL auto-detected) or plain-text direct URL.",
  "保存": "Save",
  "视频保存到": "Videos saved to",
  "把整段分享文案粘进来也可以，例如：\n7.43 复制打开抖音，看看【某某】的作品 https://v.douyin.com/xxxxx/": "Paste a whole share text too, e.g.:\n7.43 Copy, open Douyin, see [someone]'s post https://v.douyin.com/xxxxx/",
  "升级 yt-dlp 解析引擎、下载语音模型": "Update the yt-dlp engine, download speech models",
  "yt-dlp 解析引擎": "yt-dlp engine",
  "决定「链接提取」能支持多少站点，建议每月点一次": "Determines how many sites Link Extract supports; click once a month",
  "当前版本": "Current version",
  "读取中…": "Reading…",
  "检查并更新": "Check & update",
  "更新走官方": "Updates come from official",
  "，只替换": ", only replaces",
  "，不动其它文件。": ", other files untouched.",
  "语音模型": "Speech models",
  "下载到": "Download to",
  "，「文案提取」的模型下拉框会自动列出来": ", it will appear in the Transcript model dropdown",
  "镜像速度波动较大，大模型可能要几十分钟；下到一半关掉也不会损坏，重新点会从头下。": "Mirror speed fluctuates; large models may take tens of minutes. Closing mid-download is safe; clicking again restarts.",
  "AI 拆解": "AI analysis",
  "可选。配好之后「爆款库」里就能一键拆解，不用再复制提示词": "Optional. Once configured, Virals can decompose with one click — no more copying prompts",
  "智谱 GLM-4.7-Flash · 免费": "Zhipu GLM-4.7-Flash · free",
  "DeepSeek · 极便宜": "DeepSeek · very cheap",
  "硅基流动 · 有免费额度": "SiliconFlow · free tier",
  "Ollama · 本地免费": "Ollama · local & free",
  "点一个预设会自动填好地址和模型名，再补 API Key 就行。": "Click a preset to fill the URL and model, then add your API key.",
  "接口地址": "API base URL",
  "模型名": "Model name",
  "本地 Ollama 留空；只存在本机 config.json，不回传界面": "Leave empty for local Ollama; stored only in local config.json, never shown again",
  "显示": "Show",
  "测试连通": "Test connection",
  "智谱的 Key 形如 xxxxxxxx.yyyyyyyy": "Zhipu keys look like xxxxxxxx.yyyyyyyy",
  "读取容器、编码与音视频流参数，可计算 MD5": "Read container, codec and stream parameters; compute MD5",
  "文件": "File",
  "文件名": "File name",
  "总码率": "Overall bitrate",
  "容器": "Container",
  "视频流": "Video stream",
  "分辨率": "Resolution",
  "码率": "Bitrate",
  "像素格式": "Pixel format",
  "总帧数": "Frames",
  "音频流": "Audio stream",
  "声道": "Channels",
  "采样率": "Sample rate",
  "计算文件 MD5，用于比对传输完整性": "Compute file MD5 for transfer integrity",
  "文件 MD5": "File MD5",
  "点击下方按钮计算": "Click the button below to compute",
  "大文件计算需要几秒到几十秒，期间界面可继续操作。": "Large files take seconds to tens of seconds; the UI stays usable meanwhile.",
  "计算 MD5": "Compute MD5",
  "把视频里的说话内容转成带时间轴的字幕文案": "Turn spoken content into a timestamped transcript",
  "视频链接": "Video URL",
  "抖音 / B站 / 媒体直链，也可直接用左侧已载入的文件": "Douyin / Bilibili / direct links, or use the file loaded on the left",
  "识别语言": "Language",
  "自动识别": "Auto detect",
  "模型": "Model",
  "解析文案": "Transcribe",
  "转录引擎": "Engine",
  "whisper.cpp（内置 · 离线）": "whisper.cpp (built-in · offline)",
  "· 可用模型": "· Available models",
  "粘贴视频链接，整段分享文案也可以…": "Paste a video URL (or whole share text)…",
  "把视频中的音轨单独导出，可选无损复制": "Export the audio track, optionally lossless copy",
  "输出格式": "Output format",
  "MP3（通用）": "MP3 (universal)",
  "M4A / AAC（体积小）": "M4A / AAC (small)",
  "WAV（无损 PCM）": "WAV (lossless PCM)",
  "FLAC（无损压缩）": "FLAC (lossless compressed)",
  "原样复制音轨（不转码）": "Copy audio stream (no re-encode)",
  "192 kbps（推荐）": "192 kbps (recommended)",
  "按间隔、数量或指定时间点导出画面": "Export frames by interval, count or timestamps",
  "提取方式": "Mode",
  "按间隔": "By interval",
  "按数量": "By count",
  "指定时间": "At timestamps",
  "每多少秒取一帧": "Seconds per frame",
  "图片格式": "Image format",
  "PNG（无损）": "PNG (lossless)",
  "画质": "Quality",
  "数值越小画质越高": "Lower = better quality",
  "导出指定时间点的一帧作为封面图": "Export one frame at a timestamp as cover",
  "时间点": "Timestamp",
  "格式": "Format",
  "按 CRF 或分辨率压缩，显著减小体积": "Compress by CRF or resolution to shrink size",
  "压缩档位": "Preset",
  "高画质": "High quality",
  "均衡": "Balanced",
  "小体积": "Small size",
  "输出分辨率": "Output resolution",
  "保持原分辨率": "Keep original resolution",
  "编码器": "Encoder",
  "H.264（兼容性最好）": "H.264 (best compatibility)",
  "H.265 / HEVC（体积更小）": "H.265 / HEVC (smaller)",
  "CRF 画质系数": "CRF quality factor",
  "越小越清晰、体积越大": "Lower = sharper & larger",
  "音频码率": "Audio bitrate",
  "在常见容器与编码之间转换": "Convert between common containers and codecs",
  "目标格式": "Target format",
  "仅导出 MP3 音频": "Export MP3 audio only",
  "仅换容器（不重新编码）": "Remux only (no re-encode)",
  "速度极快，但源编码需与目标容器兼容": "Very fast, but source codec must fit the target container",
  "用调色板两遍法生成高质量动图": "High-quality GIF with two-pass palette",
  "开始时间": "Start time",
  "持续时长": "Duration",
  "宽度": "Width",
  "按比例或自定义尺寸裁掉画面边缘": "Crop edges by ratio or custom size",
  "裁剪方式": "Mode",
  "按比例": "By ratio",
  "自定义": "Custom",
  "目标比例": "Target ratio",
  "1:1 正方形": "1:1 Square",
  "16:9 横屏": "16:9 Landscape",
  "9:16 竖屏": "9:16 Portrait",
  "旋转 90/180/270 度，或水平、垂直翻转": "Rotate 90/180/270 or flip horizontally/vertically",
  "旋转": "Rotate",
  "不旋转": "No rotation",
  "顺时针 90°": "90° clockwise",
  "逆时针 90°": "90° counter-clockwise",
  "水平镜像": "Mirror horizontally",
  "启用": "Enable",
  "垂直翻转": "Flip vertically",
  "在画面上框选区域，用 delogo 插值抹除": "Select an area on the picture; removed with delogo interpolation",
  "去除区域": "Area to remove",
  "宽": "W",
  "高": "H",
  "在画面固定位置叠加文字水印": "Overlay a text watermark at a fixed position",
  "文字内容": "Text",
  "字号": "Font size",
  "颜色": "Color",
  "白色": "White",
  "黑色": "Black",
  "黄色": "Yellow",
  "红色": "Red",
  "青色": "Cyan",
  "位置": "Position",
  "左上": "Top left",
  "顶部居中": "Top center",
  "右上": "Top right",
  "左下": "Bottom left",
  "底部居中": "Bottom center",
  "右下": "Bottom right",
  "边距": "Margin",
  "输入要叠加的文字": "Enter overlay text",
  "把另一段视频叠加到当前画面的角落": "Overlay another video onto a corner",
  "叠加的视频": "Overlay video",
  "未选择": "Not selected",
  "选择": "Choose",
  "居中": "Center",
  "叠加画面宽度占比": "Overlay width ratio",
  "相对主画面宽度的百分比": "Percent of main picture width",
  "截取指定时间区间，可无损切割": "Cut a time range, optionally lossless",
  "时间区间": "Time range",
  "起点取当前": "Start = current",
  "终点取当前": "End = current",
  "无损切割（不重新编码）": "Lossless cut (no re-encode)",
  "仅能在关键帧处切分，可能前后差几帧": "Cuts only at keyframes; may be off by a few frames",
  "加速或慢放，音调保持不变": "Speed up or slow down, pitch preserved",
  "速度倍率": "Speed",
  "0.25x 慢放 · 4x 加速": "0.25x slow · 4x fast",
  "替换原音轨，或与背景音乐混合": "Replace the audio track or mix with music",
  "音频文件": "Audio file",
  "处理方式": "Mode",
  "与原声混合": "Mix with original",
  "替换原声": "Replace original",
  "音乐音量": "Music volume",
  "原声音量": "Original volume",
  "发现新版本": "New version available",
  "稍后": "Later",
  "立即更新": "Update now",
  "前往下载": "Download page",
  "正在下载更新": "Downloading update",
  "取消": "Cancel",
  "正在校验安装包…": "Verifying package…",
  "更新已就绪": "Update ready",
  "已下载并通过 SHA-256 校验。点击立即安装，应用会退出并自动重启。": "Downloaded and verified with SHA-256. Click Install now — the app will quit and restart automatically.",
  "立即安装": "Install now",
  "正在安装更新…": "Installing update…",
  "应用即将退出，安装完成后会自动启动新版本。": "The app will quit and relaunch the new version after installation.",
  "更新失败": "Update failed",
  "未知错误": "Unknown error",
  "关闭": "Close",
  "重试": "Retry",
  "无法读取剪贴板，请手动粘贴": "Cannot read clipboard — paste manually",
  "解析服务已保存": "Parse endpoint saved",
  "已清空解析服务": "Parse endpoint cleared",
  "保存失败": "Save failed",
  "请先粘贴链接": "Paste a link first",
  "解析中…": "Resolving…",
  "解析失败": "Resolve failed",
  "解析成功": "Resolved",
  "直链已复制": "Direct URL copied",
  "复制失败": "Copy failed",
  "已存入爆款库，正在后台抓取互动数据…": "Saved to Virals; fetching stats in the background…",
  "已存入爆款库，互动数据抓取失败，可去爆款库点刷新重试": "Saved to Virals; stats fetch failed — refresh in Virals to retry",
  "HLS 流，正在转封装…": "HLS stream, remuxing…",
  "转封装失败": "Remux failed",
  "HLS 已转好，直接播放": "HLS remuxed, playing",
  "转封装完成": "Remux done",
  "检查中…": "Checking…",
  "校验中…": "Verifying…",
  "正在安装…": "Installing…",
  "用「sample.mp4」": "Use \"sample.mp4\""
};

  /* 带变量的动态文案：整句匹配（^...$），避免误伤用户数据 */
  const PATTERNS = [
    [/^共 (\d+) 条 · 已拆解 (\d+) 条$/, "Total $1 · Decomposed $2"],
    [/^赞 (-?\d+) · 评 (\d+) · 藏 (\d+)$/, "Likes $1 · Comments $2 · Saves $3"],
    [/^赞 (-?\d+)$/, "Likes $1"],
    [/^(\d+) 字$/, "$1 chars"],
    [/^抖音 · 粉丝 (.+)$/, "Douyin · $1 followers"],
    [/^(\d+) 条样本$/, "$1 samples"],
    [/^共 (\d+) 条$/, "$1 items"],
    [/^后台刷新：(\d+) 条抖音已跳过$/, "Background refresh: $1 Douyin items skipped"],
    [/^秒 \/ 总 ([\d:.]+)$/, "sec / total $1"],
    [/^当前 v(.+) → 新版本 v(.+) · 安装包 (.+)$/, "Current v$1 → v$2 · package $3"],
    [/^当前 v(.+) → 新版本 v(.+)$/, "Current v$1 → v$2"],
    [/^已是最新版本 v(.+)$/, "Up to date · v$1"],
    [/^检查失败：(.+)$/, "Update check failed: $1"],
    [/^下载中 (\d+)%$/, "Downloading $1%"],
    [/^视频保存位置：(.+)$/, "Videos saved to: $1"],
    [/^字幕保存位置：(.+)$/, "Subtitles saved to: $1"],
    [/^存入失败：(.+)$/, "Save failed: $1"],
    [/^预览失败：(.+)$/, "Preview failed: $1"]
  ];

  let lang = 'zh';
  const origText = new WeakMap();   // 文本节点 → 中文原文
  const origAttr = new WeakMap();   // 元素 → { attr: 中文原文 }
  let observer = null;

  function hasCjk(s) { return /[\u4e00-\u9fff]/.test(s || ''); }

  function trText(s) {
    if (lang !== 'en' || !s) return s;
    const t = s.trim();
    if (!t) return s;
    if (Object.prototype.hasOwnProperty.call(EN, t)) return s.replace(t, EN[t]);
    for (const [re, rep] of PATTERNS) {
      if (re.test(t)) return s.replace(t, t.replace(re, rep));
    }
    return s;
  }

  function applyTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const cur = node.nodeValue;
    if (lang === 'en') {
      if (!hasCjk(cur)) return;
      const out = trText(cur);
      if (out !== cur) {
        origText.set(node, cur);
        node.nodeValue = out;
      }
    } else if (origText.has(node)) {
      node.nodeValue = origText.get(node);
      origText.delete(node);
    }
  }

  const ATTRS = ['placeholder', 'title', 'aria-label'];

  function applyAttrs(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return;
    for (const a of ATTRS) {
      const v = el.getAttribute(a);
      if (v == null) continue;
      let store = origAttr.get(el);
      if (lang === 'en') {
        if (!hasCjk(v)) continue;
        const out = trText(v);
        if (out !== v) {
          if (!store) { store = {}; origAttr.set(el, store); }
          store[a] = v;
          el.setAttribute(a, out);
        }
      } else if (store && store[a] != null) {
        el.setAttribute(a, store[a]);
        delete store[a];
      }
    }
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { applyTextNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) applyAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null);
    let n;
    while ((n = tw.nextNode())) {
      if (n.nodeType === 3) applyTextNode(n);
      else applyAttrs(n);
    }
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((muts) => {
      if (lang !== 'en') return;
      for (const m of muts) {
        if (m.type === 'childList') {
          for (const n of m.addedNodes) walk(n);
        } else if (m.type === 'characterData') {
          applyTextNode(m.target);
        } else if (m.type === 'attributes' && m.target && m.target.nodeType === 1) {
          applyAttrs(m.target);
        }
      }
    });
    observer.observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS,
    });
  }

  function setLang(l) {
    lang = l === 'en' ? 'en' : 'zh';
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.title = lang === 'en' ? 'FrameGlean' : '拾帧 FrameGlean';
    // 标题栏副标（FrameGlean）只在中文下显示，英文下主名已是 FrameGlean
    const sub = document.querySelector('.brand-sub');
    if (sub) sub.style.display = lang === 'en' ? 'none' : '';
    walk(document.body);
    if (lang === 'en') startObserver();
  }

  function getLang() { return lang; }

  window.i18n = { setLang, getLang, trText, EN };
})();
