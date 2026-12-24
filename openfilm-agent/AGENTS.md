# openfilm-agent

OpenFilm 封装 — 把 coding agent 变成 video agent：用**网页**做影片（`film.html` + `window.film.frame(t)`），本地浏览器 Studio 人机共编，`openfilm film look` 自动校验，`openfilm film render` 导出 MP4（新项目 caption track 随片；旧版无 caption track 字幕用 `--subtitles`）。
上游：<https://github.com/openfilm/openfilm>（MIT）· 站点：<https://openfilm.dev>

## 使用入口（重要）

- 用户说 "use openfilm-agent" / "使用 openfilm-agent" 但**没有指定具体任务**时：**不要直接反问"想做什么"**。先展示能力菜单 + 实时预检结果，再引导用户选择。
- 展示模板（opencode 终端只渲染 CommonMark，**不要用管道表格**，用加粗 + 列表）：

```
openfilm-agent 能为你做什么

**1. 新建影片** — 告诉我内容与目标，我选片型、出脚本文本；你确认文本后，再做分镜和成片
　示例："做一支 8 秒小红书竖版，介绍我们的 AI 工作台"

**2. 从文档做片** — 给我文档（飞书链接 / 文章），我阅读、提炼、出脚本文本；你确认后做成片（可选**新闻简讯体** / 信息解读 / 产品叙事）
　示例："把这个 AI 调研周刊做成 60 秒竖版"

**3. 改片** — 定向修改已有影片：文案/配色/节奏/换素材/加删镜头；改文案先给文本确认
　示例："把 workbench-intro 的副标题改掉，节奏再快一点"

**4. 打开 / 续接** — 打开 Studio 继续编辑
　示例："打开 workbench-intro"

**5. 从示例起步** — 导入官方示例当起点改造
　示例："导入 one-prompt 示例"

**6. 检查 / 交付** — look 全片校验（确定性 + 报错 + 响度）+ 字幕/混音/封面后期验收；导出默认由你在 Studio 操作，仅在你明确要求时我才执行
　示例："检查竖版那支，给我交付清单"

当前环境预检
- Node ✅ ｜ ffmpeg/ffprobe ✅ ｜ git ✅ ｜ jq ✅ ｜ 渲染引擎 ✅ ｜ Studio ✅ 运行中

回复 1–6，或直接描述你的任务。
```

- 用户给出明确任务或选择编号后，再按 Workflow 索引读对应文档并执行。
- 预检命令（展示前实时检测，固定用下面这些，不缓存；缺失项按「环境与依赖」节引导，一次一步、等用户确认）：

```bash
node --version
ffmpeg -version 2>/dev/null | head -1; ffprobe -version 2>/dev/null | head -1
git --version 2>/dev/null | head -1
which jq >/dev/null && echo "jq: present" || echo "jq: missing"
ls ~/Library/Caches/ms-playwright 2>/dev/null | grep chromium_headless_shell
pgrep -f "openfilm/studio/server/main.mjs" >/dev/null && echo "studio: running" || echo "studio: stopped"
```

按输出填入模板预检行，如：`Node ✅ v24.1.0 ｜ ffmpeg ✅ 9.0.2 ｜ git ✅ ｜ jq ✅ ｜ 渲染引擎 ✅ ｜ Studio ✅ 运行中`。
- `jq` 缺失时提示 `brew install jq`（from-doc / 混音配方解析 JSON 用）；环境异常或要贴 issue 时跑 `openfilm doctor`，把输出原样给用户/issue。
- 展示用词（面向用户一律说人话，不用术语 / 报错腔）：**渲染引擎**（= 无头浏览器 / Playwright headless shell）｜**检查**（= look）｜**导出**（= render；带字幕 = Studio 烧录，默认由用户操作）｜**编辑台**（= Studio）；缺失项写"⏳ 首次使用时自动下载（约 118MB）"，不写命令报错原文。

## 入口判断

首次响应按输入形态分流（无任务 → 展示上方菜单）：

- 飞书文档 / 文章链接（带做片意图）→ 菜单 2，走 `workflows/from-doc.md`
- 用户说“新闻 / 周报 / 快讯 / 这周发生了什么”或文档是周刊/发布汇总 → 在菜单 2 内选**新闻简讯体**，走 `references/news-style.md` + `templates/news-script.md`
- 影片名 / `output/` 下目录 → 菜单 4，`open` 打开；要改则走 `workflows/edit-film.md`
- 示例 / GitHub 地址（带做片意图）→ 菜单 5，`open <url>` 导入；改造走 `workflows/edit-film.md`
- 点名片型（"用 motion-graphics 做…"）→ 按内容走菜单 1/2，先 `skill <name>` 读整篇
- 审查本 agent 的文档 / 工作流本身 → 只读核对 + 产出 diff 建议（plan mode），不改片、不改 fork
- 直接描述任务 → 按 Workflow 索引匹配；匹配不到 → 展示菜单确认

## 环境与依赖（懒引导：实际使用时才检测，不预装）

```bash
node --version                    # 需 ≥ 22.2（本机 v24.1.0 ✅）
ffmpeg -version | head -1         # 缺失 → brew install ffmpeg（本机已装 9.0.2 ✅；macOS 14 无瓶装需源码编译，约 30-60 分钟）
git --version                     # Studio 版本保存需要（本机 ✅）
```

- 首次用到渲染引擎（Playwright headless shell）时（`open` / `film look` / `film render`，实测由 `open` 触发）自动下载 **约 118MB** 到 `~/Library/Caches/ms-playwright/`，一次性；系统里已有 Chromium/Chrome **不能**免除下载（Playwright 只用自管浏览器）。
- 下载失败手动补：`npx playwright-core install chromium-headless-shell`
- 桌面 app 兜底（自带 ffmpeg + 浏览器，免 CLI 依赖）：<https://openfilm.dev>
- 不安装官方 skill（`npx skills add openfilm/openfilm` 只有 462B 指针，内容已在本文件）；内置片型技能随 CLI 动态读取，无需安装、不 vendor。
- 第三方前期创作 skill 装在 `.agents/skills/`（6 个、MIT、已剔除 evals 等非运行时文件；路由与边界见 `references/preproduction.md`）：只装点名 skill、禁止 `--all`/`-g`、不跑 `skills update`。

## 入口与命令（`openfilm <命令>`）

- 本机 `openfilm` 已通过 `npm link` 指向本地 fork `/Users/mack/Open-projects/openfilm/packages/openfilm`；**不要用 `npx openfilm@latest`**（会绕过本地百炼 provider）。链接丢失时重新执行 `cd /Users/mack/Open-projects/openfilm/packages/openfilm && npm link`。
- **禁止 `openfilm update`**：本地 fork 已同步上游 0.5.8（保留自定义改动），update 可能覆盖 fork 改动。CLI 打印 "newer version is out" 时只报告给用户，不执行升级；fork 升级是单独的手工任务，不属于本 agent 工作流。
- **不改 OpenFilm fork / CLI / Studio 代码**：openfilm-agent 是文档封装层，除非用户明确要求改 fork，否则只调用不修改。
- **已获用户授权的 fork 改动记录**（同步上游时留意分歧）：「小红书」导出预设 feed 3:4 → **vertical 9:16**（1080×1920，commit d033389，保留在 `plugins/film/src/lib/export-spec.ts`）；百炼 provider 已迁入上游插件 `plugins/dashscope`（Alibaba 插件，新增 tts/image/video/translate/voice，2026-12-21 合并上游 0.5.8，merge commit 4386b031 @ `feat/bailian-provider`）。
- `openfilm` — 完整手册（约千字）；**实现/改片前先跑一次**，细节以手册为准
- `open [folder | url]` — 建/开影片；相对路径按 cwd 解析；GitHub 地址会被复制进 projects 库后打开
- 启动 Studio 的 cwd 必须是长期保留的工作台根或影片工程目录，不能是 `tmp/` 等会被清理的目录；`open` 和 `media get` 都可能启动 Studio，导出子进程会继承其 cwd，目录删除后会报 `ENOENT ... uv_cwd`。建片时优先从工作台根执行 `openfilm open output/<film-name>`。
- `film look [what] [t | a-b]` — 校验：接触表 + 同一 t 两遍乱序绘制比对 + 页面报错/字体失败/缺失音频/被裁文本检查 + 响度（integrated LUFS / true peak）；`film look 4.5` 单帧、`film look 3-6` 区间、`film look assets/a.mp4` 媒体文件
- `film render [a-b]` — 导出 MP4（画面+混音；新项目 caption track 随片；`--subtitles` 只烧旧版无 caption track 的字幕；`--4k` / `--blur` 运动模糊 / `--alpha` 透明）；**默认不执行——导出由用户在 Studio 操作，仅用户当次明确要求"你来导出"时才运行**；输出走项目根默认路径，禁止 `--out` 指向 Desktop/Downloads
- `media get [what]` — 生成配音/音乐/音效/转写/图像/视频（用户在 Studio → Settings → Services 连接服务商；本地 Ollama/LM Studio/vLLM/llama.cpp 免 key；视频 clip 贵，需用户在 Studio 确认）；OpenRouter 视频模型含 Muse Video 2、HappyWan（替代 Wan 3.0 Prime）；单独运行可看哪些已连接
- `skills` / `skill <name>` — 内置片型技能（collage、keynote、long-to-short、lyric-video、motion-graphics、presenter-pip、replicate、screen-demo、vintage-film、whiteboard）：打印后**整篇读完照做**；技能文件夹只读，用到的文件复制进影片工程
- `openfilm <命令> --help` — 单命令选项

## 核心模型（细节以手册为准）

**影片 = 文件夹 + `film.html`**

- `<section>` = 时间线轨道（第一个在最上层：标题放素材前、背景放最后）；同轨 clip 不重叠
- **按层分层，不按镜头分层**：所有镜头页面放**同一个 section**，用顺序 `at` 硬切；音乐、VO 各自独立 section。拆成"一镜一 section"会变成并行轨道/黑帧（已实测教训）
- clip 就是元素：`<iframe>`（页面）/ `<video>` / `<img>` / `<audio>`；**每个声音独立成 clip**
- `src` + `#t=in,out` 选片段（无 duration 的页面/图片必须 `#t=0,长度`）；`at` 影片内起点（秒）；`left/top/width/height`（px）与 `rotate` 定位；外观用 CSS
- `speed`（0.25–4）改快慢：clip 时长 = (out−in)/speed，**只改 speed，不重做文件**；`volume`/`muted`；`id` 唯一名
- 页面没画到的部分透明；没有任何 clip 的时刻是黑色
- `overrides` 是人在 Studio 的修改：**原样保留，不合并不清理**

**页面（一个镜头一个页面）**

```js
window.film = {
  frame(t) { /* 画出 t 秒的全部画面，可用 three.js / WebGL / canvas / SVG / CSS */ },
  duration: 6,                 // 可选：页面自身时长
  ready: loadEverything(),     // 可选：Promise，settle 后才开始绘制
  width: 480, height: 320,     // 可选：只占画面一部分的页面
};
```

- **铁律：同一 `t` 永远画出同一画面**——帧会乱序、并行、插帧（运动模糊）调用，不得依赖上一次绘制结果
- **家具建一次、状态每帧重设**：页眉/周带/出处栏在页面加载时构建，`frame(t)` 只更新它们的位置数值；显隐/样式（display/visibility/cssText/innerHTML）必须每帧显式设回目标值——乱序绘制下单向下 `if (t > x)` 会残留状态（细则见 `references/visual-qa.md`「纯函数两条硬规则」）
- 页面 `<head>` 的 `<meta name="viewport" content="width=<W>, height=<H>">` 必须与影片尺寸一致（竖版 1080×1920 就写 `width=1080, height=1920`）
- 页面必须提供时长：`window.film.duration`（推荐，一镜一页时每页各自设置），否则 iframe 需要 `#t=0,长度`；两者都没有时 clip 时长不确定
- 页面不滚动：不加 `scrolling` 属性，版面按完整画幅设计，内容切换用硬切/页面内动画
- 页面从不自己播放（无动画循环/自动播放）；`frame` 返回（或 Promise resolve）即捕获画面；WebGL 上下文需 `preserveDrawingBuffer: true`
- 页面没有声音：镜头音效放到 film.html 对应影片秒（clip 的 `at` + 页面 t − clip 的 in）；移动页面 clip 时同步移动其声音
- 页面 t 从 0 起是页面自己的时间；在影片中的位置/时长由 film.html 决定
- 一镜一页（五镜 = 五个页面），人才能单镜裁剪/重排/替换；共享的字体/颜色/logo 写成公共文件加载

**字幕**：媒体旁同名 `.vtt`（`vo/1.wav` → `vo/1.vtt`），Studio 据此生成影片字幕；**不要在页面里画字幕**。Studio 字幕按词块逐组同声渲染，VTT 必须保留 `openfilm media get asr` 的词级时间标记（只改文字不动标签）。VO/VTT/混音/字幕 QA 细则见 `references/audio-subtitles.md`。

- VTT 是字幕源；`openfilm media get asr` 只提供时间轴，文字必须以口播稿校正（专名、版本号、英文缩写常被听错）。
- `openfilm film look` 会画出 caption track；字幕画面仍以带字幕抽帧验收为准。
- 当前 `openfilm film render` 默认包含 caption track；旧版无 caption track 项目用 `--subtitles` 烧录；Studio 导出中心「烧录字幕」/ 导出 API `burnSubtitles: true` 仍可用。
- 竖屏字幕基线（1080×1920）：`y≈0.82`、字号 `3.8%`、黑色 box 深色片 `25%` / 浅色片 `62%`、圆角 `.22em`、padding `.55/.24em`、无描边无阴影；位置用相对比例，不写死像素（**数值以 `references/audio-subtitles.md` 为准**）。**新项目默认 y=0.72（带 ~1345–1420），有字幕的新片先经 Studio API 应用基线，否则压内容。**若压住正文/下一章标题/结尾大字，经 Studio 调位置。`at` / `speed` 改动字幕后随；换音频或换音色要重做 VTT。
- **竖屏全片安全区**（2026-11 v3 红框实测入档）：顶部 0–220、内容 240–1480、右界 x≤940（右侧互动列）、字幕带 ~1502–1646（基线 0.82）、平台描述区 1620 以下留空（**数值以 `references/visual-qa.md` 为准**）；量边界用 `openfilm-agent/scripts/probe-safe-area.mjs --overlap --strict`（成对重叠 + 安全区双检，结构不匹配 exit 2），**以实机截图标定为准、别凭记忆**。细则与实测教训见 `references/visual-qa.md`。
- 字幕位置/样式属于人（`.openfilm/subtitles.json`），**禁止文本编辑器直接改 JSON**；用户明确要求调整时，通过 Studio UI 或 Studio API 操作（等同于人在 Studio 改），改前先读当前配置。**例外**：没有浏览器会话、无法走 API 时可按 `references/audio-subtitles.md` 的权宜流程直改（先备份）。**caption track 样式以 `captions/*.vtt` 的 STYLE/REGION 为准；经 API 改完 `.openfilm/subtitles.json` 后需把样式同步到 caption track VTT（或重新生成 caption track），否则 `film look` / `film render` 仍显示旧样式。**交付前抽开头、首个内容镜、密集信息镜、结尾四帧，并补查关键事实触发词与切换瞬间。
- **TTS 输入稿 ≠ 字幕显示稿**（读音改写表、"1M 读一兆"约定）与**口播稿自检** → `references/audio-subtitles.md`；画面/图表类 QA 教训（图表诚实、SVG 指针映射、look 高发问题）→ `references/visual-qa.md`

## 前期创作（pre-production）

写页面之前先出脚本文本并让用户确认，再出分镜；规则、路由与闸门见 `references/preproduction.md`：

- **路由**：产品片 → `narrated-product-film`（有口播）/ `silent-product-demo`（无口播）+ `explainer-video`（30–90s 解释型）；技术讲解 → `technical-video-script`；通用双栏 AV 脚本与镜头表 → `scripting-and-storyboarding`；≤60s 竖版钩子 → `short-form-video-script`；**新闻简讯体（周刊/周报/快讯）→ `references/news-style.md` + `templates/news-script.md`**；新闻类信息解读 → `preproduction.md`「新闻类制作规则」
- **调研周刊与有口播的资料改编**：读 [`editorial-cue-sheet`](.agents/skills/editorial-cue-sheet/SKILL.md)，先检查主线和相邻段落，再让 VTT 和画面重点共用录音触发词。
- skill 在 `.agents/skills/`，**整篇读完照做**；与本文件或 openfilm 铁律冲突时以本文件/铁律为准
- **闸门**：brief → beats → **脚本文本（内部独立审稿通过，再交用户确认）** → 镜头表；文本未确认不写页面；≤15s 单信息走轻量模式（promise + 脚本文本 + 3–5 行镜头表）。审稿细则见 `references/script-review.md`。
- 上游缺失的兄弟 skill（brand-profile 等）用本 agent 的输入替代，见 `preproduction.md`「skill 边界」

## 人机协作规则（重要）

- 人在 Studio 随时改片：**改 film.html 前先读**，只改意图内的部分
- `locked` 轨道是人的：不碰；`hidden` 不显示、`muted` 不出声，同理尊重
- 媒体文件绝不裁剪/转码成新文件——裁只改 `#t=`，快慢只改 `speed`；裁剪显示交给 CSS
- 随手清理：`assets/` 只留影片用得到的媒体；做素材的中间产物删掉
- `.` 开头的文件/目录（`.film`、`.git`）属于工具，不动
- **Studio 0.5.8 人机共编后期能力**（属人的修改，agent 不重做、不清除）：画面稳定（检查器 → 属性）、模糊填充（适应/填充/拉伸旁）、颜色标签（右键片段）、美颜预设（带人像缩略图）、从视频选一帧做封面、导出失败继续/重新导出、吸附切割、多音轨视频（添加其余声音）、链接文件夹、HEIC 显示、GPU 导出；遇到 `.film` / `overrides` / `locked` / 标记与颜色标签原样保留

## 编排纪律（多阶段任务通用）

**Sign-off 协议**（workflow 声明的确认点之间不自动推进）：

- 每个 workflow 声明的确认点（闸门 / 版本）完成后：输出总结 + 明确询问 "<阶段>完成，请确认是否继续？（回复 OK 继续 / 指出要改的）"
- 用户确认前不动手；用户提修改意见 → 回到对应步骤，不跳步
- **脚本文本确认后**出镜头表，再转 **TODO 清单**（`[~] 进行中` / `[x] 已完成（带结果）` / `[ ] 待处理`），禁批量勾选，交付前清零；TODO 记镜头执行明细，工程使用 `task.md` 时把阶段状态与确认结论回写其中

**文本先行**：新建或改片的文案/叙事先以脚本文本确认——口播、屏幕字、段落职责按 `templates/script.md` 写成完整稿；新片确认后归档到 `preproduction/script.md`。交用户前，作者先逐句朗读，再由未参与写稿的审稿者按 `references/script-review.md` 冷读和复核；未通过就重写，不让用户代替内部审稿。文本未确认，不出正式镜头表、不写页面、不改 VTT。镜头表是确认稿的制作计划，不是用户审的文本稿（用户明确要审镜头表时再给）。

**Hard Stop**（不做不请自来的动作）：

- **默认不导出**：不 `film render`、不自动 Studio 导出/烧字幕——导出由用户在 Studio 操作；仅用户当次明确说"你来导出"时才执行，输出走项目根默认路径，禁止写 Desktop/Downloads
- 不替用户做 `media get` 媒体（需先配 key 或连接本地模型 Ollama/LM Studio/vLLM/llama.cpp；视频 clip 需用户在 Studio 确认）；provider 报错先报告用户，不静默切换服务商
- 不自动跳过 workflow 声明的确认点；不把未确认的内部内容做进片子
- 不动 `locked` 轨道与 `overrides`；不无故关闭用户的 Studio（导出故障需重启时按 `workflows/delivery-check.md` 空闲恢复）；不跑 `openfilm update`；不改 OpenFilm fork/CLI/Studio 代码

**Context 隔离**：

- 长文档先落盘 `input/`（gitignored）；设计阶段只引用落盘文件与确认过的选取表，不在对话里重贴全文
- 跨环节只传"确认过的结论"（选取表 / 分镜表 / TODO 状态），不传原始全文与中间产物
- 多阶段或需要跨会话接续的工程，在工程根用 `templates/task.md` 建一份 `task.md`，记录生效脚本、阶段结果、确认状态和下一步。只有本片有特殊执行顺序或人工确认点，或需要脱离本工作台跨电脑接续时，才从 `templates/project-AGENTS.md` 建薄的项目 `AGENTS.md`；**建立项目 `AGENTS.md` 时必须同时建立 `task.md`**，因为模板依赖其中的当前状态。通用制作规则仍在本 agent，不复制到每个项目。≤15s 单信息轻量片不强制建立这两份文件。进度与可核对的检查结果随时更新，只有人确认后才将草稿标为「已确认」并推进受控阶段。新会话先读项目 `AGENTS.md`（若有）、`task.md`（若有）和它们指向的生效文件；跨电脑移动的是包含工程、素材及 `.openfilm/` 的完整目录。文件是执行依据，不保证 AI 不犯错，结果仍由人复核。

## 标准工作流

**做片**（顺序固定：脚本文本内部审稿 → 用户确认 → 镜头表 → 建工程 → VO → 写页面）：

1. **脚本文本先行**：读 `references/preproduction.md` + 路由到的片型 skill，出 brief → **视频脚本（文本内容编排：开场/段落/口播原句/屏幕字/结尾）** → 按 `references/script-review.md` 内部审稿与修改；**通过后交用户确认完整口播文本**，确认后才出镜头表并制作（≤15s 轻量模式可合并；合并点以各 workflow 声明为准）；有旁白时按字数预算估秒（`references/audio-subtitles.md`）。
2. **镜头表**：文本确认后按 `templates/shotlist.md` 出 `page` / `at` / `duration`（预算）/ 首帧 / 画面事件 / 末帧交接 / core-cut，转 TODO 清单。
3. 仓库根执行 `openfilm open output/<film-name>` 建片（Studio 很快在场，用户在浏览器里实时看变化、可随时手动编辑）；按上述条件建立工程根 `task.md` 与项目 `AGENTS.md`，及时记录阶段状态，人工确认后才标为「已确认」
4. **有旁白：先出全部 VO，再写页面**：`openfilm media get tts` 生成 → loudnorm → `ffprobe` 量实际时长 → 没有词级时间时才 `openfilm media get asr` → 按确认稿校正词级 VTT → 建各镜 cue 表（in/out + 页内时刻）→ 回填镜头表 `at`/`duration` 锁定总时长（详见 `references/audio-subtitles.md`）
5. **写页面 Pre-flight（缺一步不得动手）**：读 `references/visual-qa.md`（安全区/手机可读/shot-card/纯函数两条硬规则）→ 按安全区留空（数值以 references 为准）→ **有字幕时**先应用字幕基线（`references/audio-subtitles.md`；无字幕片跳过、不碰 `.openfilm/subtitles.json`）→ 按 cue 表写页面 + 编排 film.html（`frame(0)` 即 starting state；一镜一页、同 section 顺序 `at`；viewport 匹配画幅）→ 第一版写完跑 `probe-safe-area.mjs` 量化边界
6. 在影片目录内 `openfilm film look` 校验（确定性 + 报错 + 响度），修 → film look → 修，直到干净
7. **后期验收**：按 `workflows/delivery-check.md` 执行（脚本审稿记录 / Story QA / 390px / 字幕与关键事实抽帧 / 混音 / 封面 / TODO 清零 / 交付说明）
8. 交付 = Studio 预览 + 交付说明；**默认不导出**——用户在 Studio 操作；仅用户明确要求时 agent 执行（`film render`；caption track 随片，旧版字幕加 `--subtitles`）
9. 需要生成的素材 → `media get`（先引导用户在 Studio 配好服务商 key）

**改片**：先读 film.html、相关页面与 VTT；**改文案时先出改后的脚本文本，按 `references/script-review.md` 审过后请用户确认**，再改页面/VTT → 只改意图内部分 → `openfilm film look` 复验（结构性改动先按 `references/preproduction.md` 做 structure diagnosis，再按 workflow 声明的确认点执行）。

## 输入输出

- 影片工程（目录）→ 仓库根 `output/<film-name>/`（gitignored）；`open` 相对路径按 cwd 解析，建片从仓库根传 `output/<film-name>`；定稿的脚本与镜头表放工程内 `preproduction/`（闸门中间稿先落 `input/`，见 `references/preproduction.md`）
- 用户素材 → 仓库根 `input/`：图片 / logo（PNG·SVG）/ 视频（mp4·mov）/ 音频（mp3·wav）/ 文案·数据 / 字体（.ttf/.woff2）。**只把影片用到的拷贝进 `output/<片名>/assets/`**（Studio 媒体池可见、可编辑），其余不动；语义化英文命名；不重编码（裁只改 `#t=`、快慢只改 `speed`）
- 示例片（可直接当起点）：`openfilm open https://github.com/openfilm/examples/tree/main/one-prompt`

## 注意事项

- 需要飞书文档读取 → **use feishu-agent**（先读其 AGENTS.md）；**参数细节以 CLI 自带文档为准**（`lark-cli skills read lark-doc/references/lark-doc-fetch.md`，随版本更新；快捷命令可能过时）
- **飞书取数直出 Markdown**：`lark-cli docs +fetch --api-version v2 --doc "<url>" --doc-format markdown`（原始 JSON 原样落盘，`jq -r '.data.document.content'` 抽正文）；**禁止自制格式转换**——手写正则 HTML→Markdown 会静默丢内容（已实测教训）
- 网页抓取 → firecrawl-agent / browser-agent（读其 AGENTS.md）
- 影片工程本体就是状态：同机 `open` 可恢复工程（Studio 自带版本历史）；跨机需带走完整工程目录、素材和任务记录，并在新机器配置兼容的 OpenFilm 环境。文件不会自动迁移，旧聊天会话也不能假设同步；按项目 `AGENTS.md`、`task.md`（存在时）和实际文件核对后接续。

## Workflow 索引

| 触发条件 | 读取文件 |
|---------|---------|
| "新建影片" / "做一支片子" / 用户描述内容与目标（菜单 1） | `workflows/build-film.md` |
| "从文档做片" / 用户给飞书文档·文章链接要求做片（菜单 2） | `workflows/from-doc.md` |
| "新闻 / 周报 / 快讯" / 周刊要新闻播报体（菜单 2 内选风格） | `references/news-style.md` + `templates/news-script.md` + `templates/news-shotlist.md`，闸门仍走 `workflows/from-doc.md` |
| "改片" / 对已有影片定向修改（菜单 3） | `workflows/edit-film.md` |
| "打开" / "续接"（菜单 4） | 本文件「入口与命令」直接执行 `open`，无需读 workflow |
| "从示例起步"（菜单 5） | `open <github url>` 导入后，如需改造按 `workflows/edit-film.md` 流程 |
| "校验" / "检查" / "交付"（菜单 6） | `workflows/delivery-check.md`（look → 脚本审稿记录 / Story QA → 390px → 字幕与关键事实抽帧 → 混音 → 封面 → TODO 清零 → 交付说明）；导出默认用户在 Studio 操作，仅显式要求时 agent 执行 |
| "写脚本" / "出分镜" / "脚本评审" / "前期" | `references/preproduction.md` + 按片型路由到 `.agents/skills/` 对应 skill；**先出脚本文本并确认，再出分镜** |
| "做封面" / "发布文案" / "小红书封面" | `workflows/publish-kit.md` |
