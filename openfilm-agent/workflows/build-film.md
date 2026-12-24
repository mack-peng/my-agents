# 引导建片（新建影片完整流程）

适用：用户要新建影片（使用入口菜单 1），或描述了内容与目标但没有现成片子。
原则：**一次采集齐 → 选片型 → 脚本文本内部审稿通过 → 用户 sign-off → 镜头表 → 制作 → 交付说明**。

## Step 1 采集需求（一次问齐，不挤牙膏）

- **内容与目标**：主题一句话 + 3–5 个要点（要展示什么）；想让人看完记住什么
- **视频风格**：**新闻简讯** / **信息解读** / **产品叙事**（新闻/周报/快讯默认新闻简讯，见 `references/news-style.md`；未指定按内容判断并在方案中说明）
- **受众与平台**：给谁看、发哪里（小红书 / 官网 / 内嵌 / 群发）
- **形态**：时长（无旁白的短促片默认 8s；有旁白/内容驱动的片按内容定，不硬凑整数——最终以 VO 实际时长锁定）；横版 1920×1080 / 竖版 1080×1920 / 双版；要不要声音（配音/音乐/音效需要用户在 Studio → Settings → Services 配服务商自己的 key（本地 Ollama/LM Studio/vLLM/llama.cpp 免 key），见 AGENTS.md「入口与命令 · media get」）
- **素材**：放仓库根 `input/`（图片 / logo / 视频 / 音频 / 文案定稿 / 真实数字 / 字体），并说明哪些必须用；没有素材也行——图形与版面全部代码生成
- **硬约束**：必须出现的字（品牌名、免责声明等）、禁用元素、截止时间

用户未提供的项用默认值继续（不阻塞），并在方案里标明默认假设。

## Step 2 选片型

先跑 `openfilm skills` 拿最新清单，常用映射：

| 主题 | 推荐 skill |
|---|---|
| 产品发布 / 官网片头 / 高级感宣传 | `motion-graphics`（首选）、`keynote` |
| 教学讲解 / 微课 / 概念解释 | `whiteboard` |
| 录屏演示 / 功能教程 | `screen-demo` |
| 长视频切片（抖音 / Reels / Shorts） | `long-to-short` |
| 歌曲 / 歌词 MV | `lyric-video` |
| 照片回忆 / 年度回顾 | `vintage-film` |
| 复刻参考视频 | `replicate` |
| 口播小窗 / 讲解主持 | `presenter-pip` |
| 拼贴 / 手账 / 杂志风 | `collage` |
| 新闻 / 周报 / 快讯 | `motion-graphics` + 新闻简讯体（`references/news-style.md`） |

- 推荐 1–2 个并给一句理由；用户点名片型则直接 `openfilm skill <name>`，**整篇读完照做**（技能文件夹只读，用到的文件复制进影片工程）
- skill 是方法与质量红线（属于这个主题、用真实数字与品牌、保持可编辑），**不是现成模板**——设计仍要为这个主题现做
- 同时读 `references/preproduction.md` 并路由到 `.agents/skills/` 的片型 skill（产品片/技术讲解/钩子规则），前期产物按其闸门走

## Step 3 脚本文本 sign-off（文本先行，未确认不动手）

**先出视频脚本（文本内容编排），内部审稿通过、用户确认文本后才出镜头表/写页面。** 本流程把 brief + beats 合入脚本方案，但**脚本闸门必须单独确认**；镜头表是文本确认后的制作计划，不替代脚本确认。beats 只作内部结构，不单独让用户审；对外确认以完整口播文本为准。

产出并等用户确认（列定义见 `references/preproduction.md`）：

1. 一句话 **promise**（看完记住什么，这支片子的 idea 为什么贴主题）
2. **脚本文本**：开场、段落、口播原句、屏幕短字、结尾；每段写职责与承接（模板 `templates/script.md`；新闻简讯体用 `templates/news-script.md`）；≤60s 竖版按 `preproduction.md`「Hook」过前三秒
   - 技术讲解和资料改编用 [`editorial-cue-sheet`](../.agents/skills/editorial-cue-sheet/SKILL.md) 检查段间承接；画面证据先写在段落备注里，不进正式分镜。
3. 素材清单：用 `input/` 里哪些文件（列文件名 + 可得性）
4. 假设与默认值（用户没明说的项）

**交用户前先审稿**：作者逐句朗读，交给未参与写稿的审稿者按 `references/script-review.md` 冷读；有不自然的句子、断掉的因果或无法兑现的承诺，就在内部重写并复审。交付给用户的是通过审稿的**完整口播原文**，附必要的事实说明；不把审稿负担转给用户。

**确认话术**：「脚本文本已审过，请确认内容（回复 OK 继续 / 指出要改的）」。

- 轻量模式（≤15s 单信息）：promise + 脚本文本 + 3–5 行镜头表一次确认；脚本文本仍是主体。
- 文本确认后才进入 Step 4：出正式镜头表，转 TODO，再制作。

## Step 4 镜头表 + 制作（文本确认后）

**顺序固定：出镜头表 → 建工程 → 产出全部 VO → 写页面**（有旁白的片子若先写页面再补 VO，页内时刻表会全量重算）。镜头表从确认过的 `script.md` 派生，不重新改口播。

1. **出镜头表**：按 `templates/shotlist.md` 从确认稿写 `page` / `at` / `duration`（预算值，有旁白时最终以 VO 实际时长回填）/ 首帧 / 画面事件及触发词 / 末帧交接 / VO / 屏幕字 / 声音 / 素材与证据 / core-cut；转 TODO 清单记录镜头执行明细，有 `task.md` 时把阶段结论与证据路径回写其中。
2. **从工作台根**运行 `openfilm open output/<film-name>` 建片（不能从将被清理的 `tmp/` 启动 Studio）；将已通过的 `input/<slug>-script-review.md` 归档为工程内 `preproduction/script-review.md`，与用户确认版 `script.md` 对应。多阶段或跨会话工程按 `templates/task.md` 建工程根 `task.md`；只有本片有特殊顺序/确认点或需跨电脑独立接续时，才按 `templates/project-AGENTS.md` 建项目 `AGENTS.md`，并确保同目录已有 `task.md`。≤15s 单信息轻量片不强制。
3. **有旁白：先出全部 VO**：`openfilm media get tts` 生成 → loudnorm → `ffprobe` 量实际时长 → 没有词级时间时才 `openfilm media get asr` → 按确认稿校正词级 VTT → 建各镜 cue 表（in/out；页内时刻 = cue + 0.35s 偏移）→ 回填镜头表 `at`/`duration` 锁定总时长（分镜秒数是预算，不是锁定值，见 `references/audio-subtitles.md`）。无旁白片跳过本步，按预算时长写。
4. **写页面 Pre-flight（缺一步不得动手）**：
   - 读 `references/visual-qa.md`（安全区/手机可读/shot-card/纯函数两条硬规则）
   - **有字幕时**先应用字幕基线（见 `references/audio-subtitles.md`；无字幕片跳过，不碰 `.openfilm/subtitles.json`）
   - 按 cue 表逐拍写页面（`frame(0)` 即 starting state；一镜一页、同 section 用 `at` 硬切；viewport 匹配画幅）
5. 第一版写完跑 `node openfilm-agent/scripts/probe-safe-area.mjs --overlap --strict output/<film-name>` 量化边界（通用探针，自动读 viewport）；越界先修再继续，改版后再跑
6. 影片目录内 `openfilm film look` 循环校验，修到干净（同步勾 TODO）
7. **第一版完成 → 展示接触表并等用户反馈**（"第一版完成，请确认（OK 继续 / 指出要改的）"），按反馈迭代，不自认为完成
8. Studio 人机共编（保留 `overrides` 与 `locked` 轨道）；有 `task.md` 时将阶段产出和检查即时记入其中，人工确认后才标「已确认」并推进下一阶段；新会话按项目 `AGENTS.md`（若有）→ `task.md`（若有）→ 生效文件接续
9. **后期验收**：按 `workflows/delivery-check.md` 执行（脚本审稿记录 / Story QA / 390px / 字幕与关键事实抽帧 / 混音 / 封面 / TODO 清零 / 交付说明）
10. **默认不导出**：交付 = Studio 预览 + 交付说明；仅用户当次明确要求时 agent 执行（`openfilm film render`；caption track 随片，旧版字幕加 `--subtitles`）

双版（横 + 竖）就建两个工程（如 `xxx` 与 `xxx-vertical`），页面同源改造、版面重排而非缩放。

## Step 5 交付说明

按 `workflows/delivery-check.md` 输出交付说明。本流程补充：构思与贴题理由、前期产物路径（`preproduction/script.md` 为已确认脚本文本；`shotlist.md` 为制作计划；用户改文案先改 script.md 并重走文本确认）、用户下一步能提供什么（logo / 真实截图 / 定稿文案）、可改点（哪些文字/数字在页面里可直接改）。

## 写页面 Heuristics（开写前扫一眼，`look` 修不掉的坑）

- **截图当素材**：裁局部 + 讲解层，不整屏照搬；竖向裁切落在干净边界（标题后留白/hero 边界/Credit 行后），卡宽变化时同步换算 `img` 宽度
- **同色渐隐掩断句**：截断处用页面同色渐变（fade）收口，别让半行字裸露
- **卡片质感**：截图加 `contrast(1.04) saturate(1.04)` + 发丝内描边 + 统一圆角/阴影，否则嵌在深色页面里发灰
- **`.chip` 定位**：绝对定位只用于宽卡；窄列用静态定位 + `margin-top:auto`（实测：flex 里 `position:absolute` 会叠成一团）
- **图片页必须 `ready: window.__brief.readyImages()`**（等 `img.decode()` settle），否则 "media still seeking" 双绘不一致
- **一屏一个信息、右界 ≤940、内容底 ≤1480**；字幕基线先应用再排版（不是做完再挪字幕）

## 反模式

- ❌ 用可套任何公司的泛化动画（skill 红线：必须属于这个主题）
- ❌ 编数字 / 编引用；用 logo 时重画而不是原样使用
- ❌ 脚本文本未经过内部独立审稿就让用户确认；未确认文本就出正式镜头表/写页面；把脚本文本当镜头表用（轻量模式也要先确认 promise + 脚本文本）；跳过 `look` 直接交付
- ❌ 镜头表缺 starting state / core-cut 就开工；没有真实素材就用假界面顶替（新闻类硬门槛）
- ❌ 动 `locked` 轨道 / `overrides`；重编码媒体文件
- ❌ 擅自下载大文件；声音服务未配 key 就假装能用
- ❌ 把分镜秒数当锁定值直接开工（有旁白时以 VO 实际时长为准）；为凑时长硬裁内容
- ❌ 有旁白时先写页面再生成 VO（页内时刻表会全量重算；VO 先行）
- ❌ 自动导出 / 写 Desktop/Downloads；文本编辑器改 `.openfilm/subtitles.json`
