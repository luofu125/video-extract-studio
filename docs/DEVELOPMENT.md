# 视频提取 Studio

一个面向 Windows 的本地视频处理桌面工具：链接提取、文案提取、常用转码剪辑与内容运营工作台。
全部转码由本地 ffmpeg 完成，不依赖任何外部运行环境。

界面按 **FlClash / prism_ui 设计语言**：Material You 色彩（铜色种子经 HCT 生成暗色色板）+ 表面层级 + 超椭圆圆角 + 物理动效。

---

## 界面语言

界面按 **FlClash / prism_ui 设计语言**：Material You 色彩 + Apple 式交互。设计令牌集中在 `renderer/styles.css` 顶部 `:root`。

**色板**：铜色种子 `#CE8B59` 经 HCT 生成整套暗色色板（prism_ui vivid 规则：强调色 tone 夹取 50–75、中性色 chroma ≤ 3、表面层级 tone 6/15/21/27）。

| 令牌 | 值 | 用法 |
|---|---|---|
| `--md-primary` / `--md-on-primary` | `#D79360` / `#301400` | 铜色强调 / 其上的文字 |
| `--md-primary-container` | `#6C3A0E` | 铜色容器（标签、选中态） |
| `--surface-page` | `#171310` | 页面底（tone 6） |
| `--surface-card` | `#292522` | 卡片（tone 15） |
| `--surface-block` | `#37322F` | 块 / 分组（tone 21） |
| `--surface-inset` | `#443F3C` | 内嵌元素（tone 27） |
| `--md-on-surface` / `--md-on-surface-variant` / `--md-outline` | `#FFF4EF` / `#D7C3B6` / `#9F8D82` | 三级文字 |
| `--md-outline-variant` | `#4D4541` | 分隔线 |
| `--md-error` / `--md-success` / `--md-warning` | `#FFB4AB` / `#3FD060` / `#FF9A49` | 状态色 |
| `--shape-xl` / `--shape-md` / `--shape-full` | 24 / 16 / 1000 px | 圆角刻度（超椭圆 `corner-shape:squircle`） |
| `--fs-*` / `--lh-*` / `--fw-*` | 规范字号表 13 档 | display 40 → caption2 11 |
| `--ease-*` / `--dur-*` | M3 曲线与时长 | 200ms 通用、150ms 按压 |

三条纪律：

1. **中性色打底**——90% 面积是带微色相（chroma ≤ 3）的暖棕中性色；铜色只出现在选中态、开关、进度、主操作、图表线。
2. **所有圆角都是超椭圆**——卡片 24/28、分组 26、输入 16、胶囊 full，全部配 `corner-shape:squircle`。
3. **玻璃只用于悬浮层**——toast / 气泡 / 拖放遮罩用 `backdrop-filter: blur()` + 1px 高光描边近似。

`prefers-reduced-motion` 下全部动效降到 0.01ms。

---

## 快速开始

**已打包的成品**在 `E:\视频提取\`，双击里面的 `视频提取 Studio.lnk` 或
`视频提取 Studio\视频提取 Studio.exe` 即可，不需要 Node 环境。

源码状态下调试，双击 **`启动.bat`**。首次运行会自动安装 Electron 运行环境（约 1–2 分钟），之后秒开。

也可以把视频文件直接拖到 `启动.bat` 上，或用命令行：

```bat
启动.bat "D:\素材\a.mp4"
```

### 环境要求

| 项目 | 要求 | 说明 |
|---|---|---|
| 系统 | Windows 10 / 11 x64 | 已在 Windows 11 验证 |
| ffmpeg | **已内置**（`bin\ffmpeg.exe`） | 找不到内置才回落到 PATH |
| Node.js | 仅首次安装依赖时需要 | 运行时可不需要 |

打包版把 `ffmpeg.exe` / `ffprobe.exe` 一起放进 `resources\bin\`，目标机器装不装 ffmpeg 都能跑。
源码调试时若 `bin\` 里没有，才需要 `winget install Gyan.FFmpeg`。

---

## 功能一览

按处理对象分为 17 个视频工具 + 4 个内容运营页签：

| 分组 | 工具 |
|---|---|
| 链接 | 链接提取 |
| 分析 | 媒体信息 |
| 分析 | MD5 校验 |
| 提取 | 文案提取（本机 whisper，离线） |
| 提取 | 提取音频 |
| 提取 | 提取帧 |
| 提取 | 提取封面 |
| 转换 | 视频压缩 |
| 转换 | 格式转换 |
| 转换 | 转 GIF |
| 画面 | 画面裁剪 |
| 画面 | 旋转镜像 |
| 画面 | 去水印 / 去台标 |
| 画面 | 添加文字 |
| 画面 | 画中画 / 叠加 |
| 时间 | 剪辑片段 |
| 时间 | 变速 |
| 时间 | 配乐 / 混音 |

**暂未支持**：AI 抠像、人脸特效、滤镜面板，桌面端暂无对应能力，后续按需评估。

---

## 使用说明

### 载入文件
- 点击左上角文件卡片，或直接把文件拖进窗口
- 支持多选：选中多个文件后，一次处理会**依次对每个文件执行同一套参数**
- 载入后可在预览区直接播放、拖动进度条定位

### 链接提取

把分享链接或整段分享文案粘进输入框，点「解析链接」（或 `Ctrl+Enter`）。程序会自动从文案里抠出 URL、展开短链、识别平台，解析出可下载的直链。

**解析成功后视频会直接在预览区播放**，可以拖进度条、调音量。点「下载视频」才落盘。

支持情况：

| 类型 | 支持度 | 说明 |
|---|---|---|
| 媒体直链 `.mp4` / `.m3u8` / `.mp3` | 可靠 | 直接下载 |
| B 站 | 可靠 | 走公开接口，无需登录，通常 720P |
| 抖音 | **可用** | 页面内实时截流，音视频自动合成 |
| 其他站点 | 兜底 | 先解析 HTML，再退回页面截流 |

整段分享文案可以直接粘（`3.38 iPk:/ … https://v.douyin.com/xxx/ 复制此链接…` 这种），程序会自己抠链接。

#### 解析链路（四级，按站点换顺序）

顺序不是固定的，按链接性质自动选：

| 链接类型 | 顺序 |
|---|---|
| 媒体直链（`.mp4` / `.m3u8` …） | 内置识别，秒回，不起子进程 |
| 抖音 | 页面截流 → yt-dlp → 自定义 |
| 其他站点 | **yt-dlp** → 内置通用抓取 → 页面截流 → 自定义 |

1. **内置 HTTP 解析** —— 最快，直链 / B 站 API / 抖音仍带 `_ROUTER_DATA` 的情况走这条。
2. **yt-dlp** —— 内置 `bin/yt-dlp.exe`（2026.12.06，**1754 个 extractor**）。给的是结构化的标题、清晰度、`http_headers`，比通用抓取准得多，所以非抖音站点优先走它。只挑 `http(s)` 单文件流，m3u8/dash 分片一律跳过——`downloader.js` 只会 Range 拉单个文件；实在只有分离流时返回 `videoUrl` + `audioUrl`，交给主进程用 ffmpeg 合。
3. **页面内实时截流** —— 在隐藏窗口里把页面完整跑一遍，让页面自己算签名、自己发请求，我们从网络层把真正的媒体地址截下来。**不逆向任何签名、不依赖第三方接口。**
4. **自定义解析服务** —— 全部失败时的兜底，契约见下。

抖音为什么不优先走 yt-dlp：它需要 cookie，页面截流那套反而更稳，所以 yt-dlp 只在抖音失败后兜底，避免先白等十几秒。

`app:info` 只做 `existsSync`，**不跑子进程**——`yt-dlp --list-extractors` 要 3 秒，塞在首屏会拖慢整个界面初始化（实测会导致早期点击被 `selectTool('info')` 覆盖，左侧高亮和内容对不上）。站点数走独立的 `ytdlp:sites` 通道，渲染完再补。

升级 yt-dlp 不需要重新打包：覆盖 `resources\bin\yt-dlp.exe` 即可。

#### 预览播放（stream:// 代理）

解析出来的直链**不能直接塞给 `<video>`**——抖音 CDN 校验 `Referer`，而 HTML5 播放器无法自定义请求头。所以主进程注册了 `stream://` 协议代取：

```
stream://media?u=<encodeURIComponent(直链)>&r=<Referer>&ua=<User-Agent>
```

- 主进程带上 `Referer`/`UA` 去取，把 `Range` 原样透传，所以能拖进度条
- 抖音的音视频是两条流，预览时 `<video>` 播画面、`<audio>` 播声音，靠时间戳对齐（偏差 >300ms 才拉回，避免抖动）

这样在桌面端也能「点开就能看」，而且不用先落盘。

#### 关于抖音（重要）

抖音的分享页**已经不再内嵌视频数据**。2026 年抓取验证：`window._ROUTER_DATA` 里只剩 `itemId`，`play_addr` / `item_list` / `douyinvod` 全部为空；`iesdouyin.com/share/video/...` 直接渲染成「抱歉出错了 请尝试在抖音内观看」；详情接口 `aweme/v1/web/aweme/detail/` 需要 `a_bogus` 签名，无签名直接 403。

**但桌面站 `www.douyin.com/video/<id>` 是能正常播的**——它的 JS 自己算得出签名。所以程序的做法是：开一个隐藏窗口加载这个页面，`session.webRequest` 挂上去，页面播放器一旦请求视频流就被截获。

两个必须处理的细节：

- **音视频是分离的。** 抖音 PC 端用 DASH，视频流（`media-video-avc1`）和音频流（`media-audio-und-mp4a`）是两条地址，只下视频会得到无声文件。程序会分别截取两路，下载后用 `ffmpeg -c copy` 无损合成。
- **单连接下载极慢。** 实测单连接只有约 120 KB/s（61MB 要下 8 分钟）。CDN 支持 Range，改成 6 路分段并发后实测 **35~42 MB/s**，同一个文件 1.5 秒下完。
- **不同边缘节点速度差 20 倍。** `v26-web` 节点能到 40 MB/s，`v11-weba` 只有 1.5 MB/s。下载器会持续监控速度，低于 1.5 MB/s 就自动把连接数从 6 加到 12（上限 16），新连接直接参与抢未完成的块。

已知边界：

- 需要登录 / 已删除 / 有验证码的作品会失败，重试即可（页面态会缓存，第二次通常更快）。
- 截到的地址带时效（`l=` 参数），**解析后要立即下载**。
- 拿到的是网页端画质（如 1024×576），不是原片；要原片得走解析服务。

#### 自定义解析服务（可选兜底）

除了内置解析，程序也支持接入自己的解析服务作为兜底：客户端把原始链接发给解析服务，服务端返回直链，客户端只负责下载。

在「链接提取」页展开「解析服务设置」，填入接口地址即可：

```
GET {endpoint}?url=<encodeURIComponent(原始链接)>

响应可以是 JSON（任意嵌套，程序自动递归查找直链，优先匹配 .mp4 / douyinvod / aweme/v1/play）
也可以是纯文本（里面含一个 http 链接即可）
```

配置保存在 `%APPDATA%\video-extract-studio\config.json`。前两级都失败时才回退到该服务，各层的错误会一起返回，便于定位是哪一层的问题。

**几个实际限制：**

- B 站直链带时效（约 2 小时）且绑定请求 IP，**必须解析后立即下载**。
- B 站部分内容（充电专属、地区限制、大会员画质）取不到流，会返回明确错误。
- 快手、小红书、视频号等站点是 JS 动态渲染，通用解析大概率失败——这类同样建议走解析服务。
- 工具只做下载，不做任何内容加工；**请自行确认下载内容的授权范围**。

### 时间区间
「剪辑片段」的起点/终点可以手填，也可以把播放头拖到位置后点 **起点取当前 / 终点取当前**。

### 去水印
切到「去水印」工具后，**直接在预览画面上按住鼠标拖拽框选**区域，四个数值框会同步更新。框选范围会实时显示为红色矩形。

> `delogo` 是通过周围像素插值来"抹掉"区域的，对纯色背景效果最好；复杂纹理上会留下模糊痕迹。这是算法本身的限制，不是实现问题。

### 文案提取

把视频里的说话内容转成带时间轴的字幕文案，全程离线。

1. 左侧选「文案提取」，粘链接或直接用已载入的本地文件
2. 点「解析文案」，界面切到独立视图，先转圈跑完四步：准备 → 分析 → 转录 → 完成
3. 出结果后右上角三个圆钮：**复制字幕**、**双语对照**、**字幕下载**

**引擎是内置的 whisper.cpp**（`bin/whisper/whisper-cli.exe` + `models/ggml-*.bin`），
不需要 Python、不需要 pip、不联网。开发机上如果没放内置引擎，会自动退回本机的
`openai-whisper`（此时才需要 `pip install -U openai-whisper`）。

模型按名字匹配：`models/` 里放什么，界面的「模型」下拉框就列什么。
默认随包的是 `ggml-base-q5_1.bin`（约 60 MB）；`small`（181 MB）及以上模型不随包，
在「在线更新 → 语音模型」里按需下载（`asr:downloadModel`）。

线程数取 `min(16, CPU 核数)`。32 核实测：96 秒音频 7.7 秒跑完（默认 4 线程时 14.7 秒）。

输出格式与 `E:\字幕` 里的样例一致，每段以时间轴开头、空行分隔：

```
【00:00:00,080 - 00:00:02,580】
呃欢迎 color os 的晨曦老师啊
```

双语对照会对同一段音轨再跑一次 `translate` 产出英文，列表里以灰色副行显示，导出时接在中文下一行。

> 说话人分离（`[说话人1]` / `[说话人2]`）需要额外的声纹聚类，whisper 本身不做，所以这里不输出。要那份带说话人的格式，得再接 pyannote 之类的模型。

### 内容工作台

把「刷对标 → 存爆款 → 拆结构 → 复刻文案 → 管素材 → 复盘」这条运营链路搬进客户端。左侧「内容」分组，四个页签。

**和文案提取是打通的**：whisper 出结果后点顶栏那颗星，口播原文直接进爆款库，不用再手打：

```
文案提取 → 星星 → 爆款库(vt_*) → 复制拆解提示词 → 粘给 AI → 贴回五段
        → 复制复刻提示词 → 粘给 AI → 贴回复刻稿(dr_*) → 存为素材(mt_*) → 看板推进
```

| 页签 | 干什么 |
|---|---|
| 爆款库 | 存爆款 + 口播原文 + 五段拆解（①结论 ②人群 ③场景 ④框架 ⑤表达）+ 复刻稿 |
| 素材管理 | 四阶段看板 `待拍摄 → 待剪辑 → 待发布 → 已发布`，只前进或回退一格 |
| 对标账号 | 5-15 个同赛道账号，每个账号下挂本地样本 |
| 数据复盘 | 拆解覆盖率 / 平均点赞 / Top3 / 素材阶段分布 / 本周该做的事 |

**AI 部分不做 API 调用**，走「复制提示词 → 粘贴结果」：提示词原文照抄自 `E:\内容工作台\内容工作台.md`，只是把占位符换成真实数据（原文、拆解、目标字数 = 原文字数 × 1.02）。好处是不用配 Key、不联网、模型随便换，坏处是要手动来回贴——对这个使用频率（一天几条）是划算的。

数据落在 `文档\内容工作台\`，`state.json` 是唯一数据源，其余是 Obsidian 风格的 Markdown 镜像：

```
内容工作台/
├── state.json          # 唯一数据源（面板只读写它）
├── 对标账号/<账号>.md
├── 爆款库/<标题>.md      # frontmatter + 口播原文 + 五段拆解
├── 复刻稿/<标题>.md      # 字数、相似度、角度
└── 素材管理/<编号> <标题>.md   # 26-12-11-1 = 26 年 12 月 11 日第 1 条
```

镜像每次保存整体重写，并删掉已删除条目对应的旧 md（改名不会留孤儿）。**md 是给人看的**，直接用 Obsidian 打开整个文件夹即可；删 md 不丢数据。

相似度是中文二元组字面重合度，只用来判断「有没有整句照抄」，改写型复刻天然偏低（5%-15% 是正常的），别当硬指标——「字数超过原文」和「框架一致」才是硬要求。

> 界面里**不要用 `alert`/`prompt`**：它们会阻塞渲染进程，CDP 自动化会直接卡死。统一走 `wbToast()` 浮动提示 + 表单内联输入。

### 在线能力

两块：**刷新数据**（内容工作台）和**在线更新**（分析 → 在线更新）。

**刷新数据**走 `yt-dlp -J` 读线上元数据，把标题、作者、点赞/评论/收藏/转发写回爆款库。

- 只有拿到**正数**才覆盖，不会把用户手填的值冲成 0
- 很多站点只给标题和作者（AcFun 就没有点赞），这时明确返回「没有互动数」，不假装成功
- 单条 5~25 秒（要拉整页），批量刷新走串行 + 进度事件，别指望几十条几秒钟刷完
- 失败会把 `refreshError` 记在条目上，详情页直接显示，不用翻日志

**在线更新**：

| 能力 | 实现 |
|---|---|
| yt-dlp 升级 | 官方 `-U`，只替换 `resources\bin\yt-dlp.exe`；完成后作废版本缓存 |
| 语音模型 | 从 `hf-mirror.com` 下 `ggml-*.bin` 到 `resources\models\`，下完自动出现在模型下拉框 |

模型下载踩过的坑（都已在代码里处理）：

1. **hf-mirror 会 302 到 xet CDN，那边按 IP 限速，偶发 429**。要带浏览器 UA，并对 429/5xx 做 3 次退避重试。
2. **必须加空闲看门狗**。`fetch` 没有超时，连接卡住会永远挂着（表现为下载按钮一直转、没有任何输出）。用 `AbortController` + 每收到一块数据就重置的 30 秒定时器。
3. **速度要用「累计字节 / 累计耗时」**，别用瞬时差值。慢链路上第一秒常算出「剩 263 分钟」，改成累计平均后是「剩 52 分」，至少不离谱。
4. **先写 `.part` 再改名**，中断不会留下能被误用的半截模型。

镜像速度波动很大（10 KB/s ~ 几 MB/s），所以进度条必须同时给百分比、已下载/总量、速度和剩余时间。

### 一键拆解（AI 可选）

不配 AI 也能用（复制提示词手贴）；配了就能一条龙：**下载 → 抽音轨 → 转录 → AI 拆解 → 自动填五段 → 保存**。

接口按 OpenAI 兼容格式走（`/chat/completions`），所以智谱、DeepSeek、硅基流动、Ollama 都能直接接：

| 服务 | baseUrl | model | 成本 |
|---|---|---|---|
| 智谱 | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.7-flash` | 免费 |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-flash` | 约 1 分/条 |
| 硅基流动 | `https://api.siliconflow.cn/v1` | `Qwen/Qwen2.5-7B-Instruct` | 有免费额度 |
| Ollama | `http://127.0.0.1:11434/v1` | `qwen2.5:7b` | 免费，吃本机算力 |

Key 只存主进程的 `config.json`，`ai:config` 只回传打码后的 `keyHint`，**不把明文 Key 交给渲染层**。

**DeepSeek 也改过名**：官方现在的模型是 `deepseek-flash`（DeepSeek-V4.1-Flash-1017，1M 上下文）和 `deepseek-v4-pro`。
`deepseek-chat` / `deepseek-reasoner` 是旧别名，还能调通，但官方模型表里已经不再列，新代码别用。
价格：flash 输入 1~2 元/百万、输出 4~8 元/百万（空闲/高峰），拆一条约 1 分钱。

**智谱的模型名会变**：`glm-4-flash` 这个裸名字已经失效，现在是 `glm-4.7-flash`（免费，200K 上下文）。
再往下还有 `glm-4.5-flash`、`glm-4-flash-250414`，都免费。填错名字 API 会返回「模型不存在」，
但错误信息被包在 `error.message` 里，所以 `aiChat` 要把 `j.error.message` 提出来给用户看，不能只报 HTTP 状态码。

**智谱 Flash 默认开深度思考**：思考内容进 `reasoning_content`、正文进 `content`，还多烧一倍 token。
所以对 `bigmodel.cn` 域名显式发 `thinking: {type:'disabled'}`；这个字段别家不认，只在智谱域名下加。
解析回复时按 `content → text → reasoning_content` 依次兜底。

两个实现要点：

- **`parseFive()` 按 ①~⑤ 切段，并剥掉「一句话结论：」这类小标题**。模型输出格式不会完全稳定，切不出来时把原始回复带回前端，而不是假装成功。
- **全自动流水线在主进程跑**，渲染层只看 `wb:auto` 事件。没文案时先 `ytdlp.resolve` 拿地址 → `asr.extractAudio` 直接从远程地址抽音轨（ffmpeg 能吃 http/HLS，不必先落盘整段视频）→ `asr.transcribe` → 再调 AI。

### 自定义协议：别交给系统

抖音页面里会 `window.open('bitbrowser://…')`（指纹浏览器私有协议）。
`setWindowOpenHandler` 里原来无脑 `shell.openExternal(url)`，
系统就弹「获取打开此『bitbrowser』链接的应用」，用户点错还会被带去装东西。

改成全局拦（`app.on('web-contents-created')`），只放行 http(s)：

```js
contents.setWindowOpenHandler(({ url }) => {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
  return { action: 'deny' };
});
contents.on('will-navigate', (e, url) => {
  if (!/^(https?|file|about|devtools):/i.test(url)) e.preventDefault();
});
```

注册在 `web-contents-created` 上而不是单个窗口，这样解析用的隐藏窗口也覆盖到。

顺带修了 `shell:open`：它原来只会 `shell.openPath`，传网址进来是无效的。
现在 http(s) 走 `openExternal`，其它协议直接返回 false。

### 存入即抓数据

「存入爆款库」原来只 `viral.add`，用户还得跑去爆款库点刷新才有互动数。
现在存完立刻 `wbRefresh({ids:[新id]})`：

- 新 id 用「数字后缀取最大」找，不能用字符串排序（`vt_9` 会排在 `vt_10` 前面）；
- 抖音会走到「跳过」分支，状态栏直说「抖音拿不到互动数，需手动填」；
- 抓完把 `wbUI.data` 同步成最新 state，免得用户切过去看到旧数据。

### 详情页内嵌播放器

爆款详情里加了「视频预览」，不用跳回「链接提取」再解析一遍。三条实现约束：

1. **不自动加载**。抖音解析要开隐藏窗口等 5 秒，进详情就自动解析会让页面像卡住。
   改成按钮触发，点击后才 `resolveUrl`。
2. **HLS 要计时**。AcFun 这类流要 `ffmpeg -c copy` 转封装，66 分钟的视频要一两分钟，
   界面不给计时就像卡死。用 `setInterval` 每秒更新「正在转封装… 12s（这条 66 分钟）」。
3. **换页必须停**。`renderForm()` 开头调 `stopInlineVideo()`，
   否则隐藏的音频轨会继续出声——用户已经离开这条视频了。

分离流（抖音 DASH）需要两条 `<video>` 各自解码，靠 `timeupdate` 对齐：
偏差超 300ms 才拉回，避免来回抖；`ratechange` / `volumechange` 也要同步到音频轨。

### 爆款库的删除与刷新

**删除**放在列表卡片上（hover 浮出 ✕），不用先进详情。两个实现约束：

- 卡片原本是 `<button>`，里面再放 `<button>` 是非法结构 → 改成 `div[role=button]` + `tabindex`，
  键盘 Enter/空格也能打开；
- 删除按钮必须 `stopPropagation()`，否则会连带打开详情页。

确认框自绘（`.wb-mask` + `.wb-dialog`），不用 `window.confirm`——原生对话框会阻塞渲染进程，
而且深色界面里弹一块浅色很难看。

**刷新**从串行改成「抖音跳过 + 其余并发 4」：

| | 之前 | 现在 |
|---|---|---|
| 10 条（6 抖音 + 4 其他） | 串行，1~3 分钟 | **3.1 秒** |

抖音跳过的原因见下一节——反正拿不到互动数，为刷个标题开 5 秒窗口纯属浪费，
而且页面截流在同一个 session 上只能串行。

**自动刷新**：进入爆款库时，若有条目超过 6 小时未更新，后台静默刷一遍（`staleHours: 6`）。
`lastAutoRefresh` 挡 10 分钟，避免每次渲染都触发。

### 抖音为什么绕不开「页面截流」

抖音这条路试过三种办法，只有最后一种通：

| 办法 | 结果 |
|---|---|
| `yt-dlp -J` | `Fresh cookies (not necessarily logged in) are needed` |
| `--cookies-from-browser edge` | `Could not copy Chrome cookie database`（Chromium 127+ 的 App-Bound 加密） |
| 自己从 Electron 会话导出 cookie（17~22 条）+ 补 `ttwid` | 仍然同样的报错 |
| 页面里读 `_ROUTER_DATA` | 不存在，抖音已改成前端拉接口 |
| 页面里读 DOM（`[data-e2e="like-count"]`） | 全是空，`body.innerText` 只有页脚 3KB |
| 递归读 shadow DOM | 0 个 shadowRoot |
| 逐个 frame 读文本 | 5 个 frame，其中一个就是 `rmc-nocaptcha`（验证码） |
| **页面内实时截流（webRequest 截媒体请求）** | **通，4.2 秒拿到 video+audio** |

结论：**抖音的视频/文案能拿，互动数拿不到**。根因是自动化环境被风控——
页面里挂着 `rmc-nocaptcha` 验证码 iframe，正文信息面板根本不渲染（只渲染播放器和页脚）。
所以：

- `wb:autoDecompose` 对抖音走 `resolveWithBrowser`，不再先跑 yt-dlp 白等十几秒；
- `wb:refresh` 对抖音只更新标题，并明确告诉用户「互动数需要手动填」，不假装成功；
- 两条路径失败时把**两边**的错误都报出来（原来只报 yt-dlp 的，页面解析的真实原因被吃掉）。

### 拆解结果只填了一半

`max_tokens` 给小了会截断：五段里只出来 ①②，③④⑤ 是空的。三处改动：

1. `max_tokens` 3000 → 6000；
2. `aiChat` 回传 `finish_reason`，`wb:autoDecompose` 据此判断是不是被截断（`truncated`）；
3. 只解析到 2~4 段时**不再静默保存**，返回 `missing` 数组，前端提示缺哪几段，
   并把模型原始输出自动复制到剪贴板，用户可以直接粘进空框。

另外 `parseFive` 加了退化路径：模型用「1. 2. 3.」而不是 ①~⑤ 时也能切。
切段要用两个偏移量——`markPos` 定边界、`startPos` 定正文起点。
圆圈数字正文从 `+1` 开始，编号列表要跳过整个 `1. `，混用会切出「. 用反常识…」这种残渣。

### 下载加速（比特彗星那套能用上的部分）

BitComet 的核心是「多连接分片 + 断点续传」，这部分对普通 HTTP 下载完全适用，而且效果显著：

| | 单连接 | 8 连接 | 16 连接 |
|---|---|---|---|
| hf-mirror 实测 | 247 KB/s | ~950 KB/s | 1.5~1.9 MB/s |

`downloader.fetchToFile` 就是这套：先 `Range: bytes=0-0` 探测大小和是否支持分段，
再按「扩容到最大线程时每线程仍有 4 块可抢」反推块大小，6 条连接起步，
5 秒测一次均速，低于 6 MB/s 就扩到 12、16 条。每块失败重试 3 次并回退进度。

**模型下载原本没走这条路**——`asr.downloadModel` 自己写了个单流 `fetch`，
所以 32MB 的模型要几分钟。改成调用 `fetchToFile` 后：18 秒，均速 1.6 MB/s。

**速度估计必须用滑动窗口**。原来用「累计字节 / 累计耗时」，多线程刚建连的头几秒
严重低估，界面显示「10.8 KB/s · 剩 48 分」，实际 20 秒就完了。
改成最近 5 秒窗口，并且样本不足 2.5 秒不显示 ETA。

**用不上的部分**：长效种子、ED2K、P2P 加速 HTTP——这些依赖 BitComet 自己的
私有网络和索引服务。而且我们的直链是带签名的临时 URL，只有当前会话能用，
不存在别的 peer 持有同一份数据，P2P 加速无从谈起。

### HLS（m3u8）流

`yt-dlp` 对不少站点（AcFun 等）只给 `m3u8_native` 格式。这类地址**不能当文件处理**：

- `<video>` 不认 HLS，直接塞 `stream://` 会一直转圈（「视频加载不出来」就是这么来的）
- Range 下载只能拿到几 KB 的播放列表，存成 .mp4 是坏的

所以 `ytdlp.resolve()` 会带 `hls: true` 标记，走两条独立的路：

| 场景 | 做法 |
|---|---|
| 预览 | `media:remux` 用 ffmpeg `-c copy` 转成本地 mp4 缓存到 temp，再交给 `<video>`；同一 URL 只转一次 |
| 下载 | `url:download` 里用 ffmpeg 边拉分片边封装，`-progress` 的 `out_time_us` 对总时长算百分比 |

两个细节：

- **不要加 `-bsf:a aac_adtstoasc`**：TS 源 ffmpeg 会自动插入，fMP4 源加了反而报错。
- **`-reconnect*` 只对 http(s) 有效**，本地文件加上会直接 `Option reconnect not found` 退出。

### 原生控件的深色问题

`<select>` 的下拉列表是**系统窗口**，不是 DOM——CSS 管不到它，CDP 截图也截不到。
系统是浅色主题时，深色界面里会突然弹出一块白，非常突兀。

两处一起改才压得住：

1. 主进程 `nativeTheme.themeSource = 'dark'`（放在 `app.whenReady()` 里，窗口创建之前）；
2. `select option { background:#121216; color:var(--text) }` 兜底。

只加 CSS 不行，因为弹层由系统绘制；只设 `nativeTheme` 也行，但 `option` 的选中态还是系统蓝，
不如自己染成铜色协调。

验证方式：用 `Input.dispatchMouseEvent` 真实点击 select（JS 的 `.click()` 不会弹原生层），
再用 .NET 的 `Graphics.CopyFromScreen` 截全屏——CDP 截图拿不到这个弹层。

### 输出位置

默认写到源文件同目录，文件名加后缀（如 `_audio`、`_compressed`、`_clip`）。点「更改」可指定固定输出目录。

**链接提取的视频**和**文案提取的字幕**各自记一个保存目录：设一次就变默认，下次直接落地不再弹框，随时还能点「更改」换掉。两个目录互不影响。

### 任务队列
底部面板显示进度、速度与结果。完成后可「打开位置」直接定位到产物；失败时点「详情」查看 ffmpeg 的完整报错。

---

## 开发与自检

```bash
npm start                                  # 开发模式启动
npm start -- "file.mp4" --tool=extract-audio   # 指定文件与工具
```

内置几个调试开关，便于批量验证与自动化冒烟测试：

| 参数 | 作用 |
|---|---|
| `--tool=<id>` | 启动后直接切到指定工具 |
| `--url=<链接>` | 预填链接并切到「链接提取」 |
| `--out=<路径>` | 配合 `--url`，跳过保存对话框直接写入指定路径 |
| `--autorun` | 载入后自动执行当前工具一次 |
| `--shot=<path>` | 截图窗口后退出（配合上两者做回归验证） |
| `--shotdelay=<ms>` | 截图前的等待时长，下载类测试需要调大 |

例：跑一次完整链路并留存截图

```bash
npx electron . "test.mp4" --tool=extract-audio --autorun --shot=out.png
```

命令行直接下载一个链接：

```bash
npx electron . --url="https://www.bilibili.com/video/BVxxxx" --out="D:\a.mp4" --autorun
```

### 目录结构

```
E:\视频提取\            仓库根（源码 + 成品）
├── main.js              主进程：ffmpeg 调度、媒体探测、进度回传、本地流协议、解析链路
├── resolver.js          链接解析：短链展开、抖音 / B站 / 通用页面（纯 HTTP）
├── ytdlp.js             yt-dlp 后端：-J 拿元数据、挑单文件流、统一返回结构
├── browser-resolver.js  页面内实时截流：隐藏窗口加载页面，网络层截媒体地址
├── downloader.js        下载器：Range 分段并发（6 连接）
├── asr.js               文案提取：找 Python、抽音轨、跑 whisper、解析进度与字幕格式
├── workbench.js         内容工作台：state.json 读写、Markdown 镜像、提示词、统计
├── asr_worker.py        whisper 子进程（逐段打印，父进程据此算进度）
├── preload.js           contextBridge 安全桥
├── assets/              运行时图标（窗口/任务栏）
├── bin/                 随包二进制（不进 asar，走 extraResource）
│   ├── ffmpeg.exe       ffmpeg 6.1.1 essentials（static）
│   ├── ffprobe.exe
│   ├── yt-dlp.exe       yt-dlp 2026.12.06（1754 个 extractor）
│   └── whisper/         whisper-cli.exe + whisper.dll + ggml*.dll
├── models/              语音模型 ggml-*.bin（不进 asar）
├── build/               图标源文件与打包产物（不进安装包）
│   ├── icon.svg         图标设计稿（改这里）
│   ├── make-icon.js     SVG → 多尺寸 PNG
│   ├── make-ico.py      PNG → icon.ico
│   └── icon.ico         打包用图标
├── renderer/
│   ├── index.html       界面骨架
│   ├── styles.css       深色主题
│   └── app.js           工具定义与 FFmpeg 命令构建
├── 启动.bat
├── package.json
├── _pkg/                打包脚本（pack.js / make-zip.py）
├── _test/               自检脚本与截图（不进安装包）
├── 视频提取 Studio/     打包成品（不进版本库）
├── 使用说明.txt
└── 图标.png
```

工具全部定义在 `renderer/app.js` 的 `TOOLS` 数组里，每个工具只需声明字段与 `build()` 返回的 ffmpeg 参数，新增一个功能通常不超过 30 行。

### 图标

```bash
npm run icon      # icon.svg → 多尺寸 PNG → icon.ico
```

`make-icon.js` 用 Electron 自带的 Chromium 渲染 SVG（保证渐变/滤镜和设计稿一致），
`make-ico.py` 负责封 ICO。**小尺寸必须是 DIB 格式**——Windows 只对 256×256 这一档支持
PNG 压缩的 RT_ICON，16~128 塞 PNG 会让资源管理器/任务栏回退成通用 exe 图标。

### 打包

```bash
npm run dist      # 产出 dist/视频提取 Studio-win32-x64/
```

用 `@electron/packager`，`--asar` 打成一个包、`prune` 剔掉 devDependencies。
排除 `_test` / `build` / `dist`。

`bin/` 和 `models/` 走 `extraResource` 落到 `resources/` 下，**不能进 asar**——
`whisper-cli.exe` / `ffmpeg.exe` 是外部进程，读不到 asar 里的文件。

正式打包脚本在 `_pkg/pack.js`（`npm run dist` 的等价物，但带 `extraResource` 与版本信息）：

```bash
cd _pkg && node pack.js
```

打包后才会暴露的四个坑：

1. **asar 里的文件外部进程读不到**。`asr_worker.py` 要交给 python 执行，
   打包后 `__dirname` 指向 `app.asar` 内部，python 打不开 —— `asr.js` 里的
   `resolveWorker()` 会先把它复制到 `%TEMP%\videoextract-asr\` 再执行。
2. **`ELECTRON_RUN_AS_NODE`**。如果宿主环境残留这个变量，打包出来的 exe 会退化成
   纯 Node，报 `bad option: --xxx`。双击启动不受影响，命令行验证时记得清掉。
3. **whisper.cpp 只认窄字符路径**。路径里带中文（比如装在 `E:\视频提取\`）时，
   `whisper-cli.exe` 会直接 `abort`，退出码 `0xC0000409`，连错误都不打。
   `asr.js` 的 `toAsciiPath()` 会先把模型/音频/输出中转到一个纯 ASCII 临时目录
   （同盘用硬链接，跨盘才复制），跑完清理。
4. **`@electron/get` 直连 github 会 ECONNRESET**。用 `ELECTRON_ZIP_DIR` 指到本地缓存的
   `electron-v<ver>-win32-x64.zip` 所在目录，避免每次重新下载。

---

## 已知限制

- **仅支持 Windows**：`drawtext` 的字体路径写死为 `C:\Windows\Fonts\msyh.ttc`，其他平台需改 `app.js` 中 `text` 工具的 `font` 变量。
- **未做硬件加速**：全部走 CPU 编码。4K 长视频压缩会较慢，可在 `compress` 的 `build()` 里加 `-hwaccel` 或换 `h264_nvenc`。
- **去水印为插值算法**：不是 AI 修复，效果受背景复杂度影响。
- **进度依赖总时长**：对无法解析时长的文件，进度条会停在 0%，但任务仍会正常完成。
- **页面截流需要一次页面加载**：抖音链接解析要 4~6 秒，比纯 HTTP 慢；这是让页面自己算签名的代价。
- **页面截流拿到的是网页画质**：如 1024×576，不是原片。要原片得走解析服务。
- **文案提取是 CPU 推理**：`small` 模型大约 1 分钟音频耗时 5~9 秒；长视频建议先用「剪辑片段」切出需要的段落。`tiny` 更快但错字明显。
- **文案提取不做说话人分离**：单人或混音素材都能转，但不会标 `[说话人N]`。
- **无安装包**：当前是免安装目录形态。如需分发单文件 exe，可用 electron-builder 打包。
