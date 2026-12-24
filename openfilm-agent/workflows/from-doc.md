# 从文档做片（飞书文档 / 文章 → 影片）

适用：用户给一个文档要求做成影片（使用入口菜单 2）。典型场景：**AI 调研周刊、周报、发布说明、文章** 转视频。
原则：**阅读 → 提炼裁剪（闸门 1）→ 完整脚本与独立审稿（闸门 2）→ 分镜制作 → 交付**。内部审稿先通过，再把完整口播交用户确认。

## Step 0 采集（一次问齐）

- **来源**：飞书文档 URL / Token（云文档、知识库均可）、Markdown 文件、或网页文章链接
- **视频风格**：**新闻简讯** / **信息解读** / **产品叙事**
  - 周刊、周报、快讯、发布汇总 → 默认**新闻简讯**（`references/news-style.md` + `templates/news-script.md`）
  - 单一问题、机制解释、深度分析 → **信息解读**（走 `references/preproduction.md` 的三幕结构）
  - 产品/发布/品牌 → **产品叙事**（走 `narrated-product-film` 等片型 skill）
  - 用户未指定时按来源形态给默认值，并在方案中标注；风格优先于「4–5 条甜点位」
- **目标**：平台与受众（封面/发布物料默认按小红书）；时长（有旁白时按内容定，不硬凑 60s——先确认内容，最终以 VO 实际时长锁定）；横版 / 竖版 / 双版；要不要声音（需用户先在 Studio → Settings → Services 配 key（本地模型免 key））
- **内容限制（重要）**：
  - 哪些内容**可对外**？内部数据 / 内部人名 / 未公开信息要剔除或脱敏（用户圈定"可公开"范围）
  - 标题/结论是否允许改写（事实与数字**永不**改写，只可重写标题与措辞）
- **取舍选项**：全量覆盖 or 精选亮点（长文默认精选）；用户未提供项用默认值继续并在方案中标注

## Step 1 读取内容（委托 feishu-agent / firecrawl-agent）

- **飞书文档** → `docs +fetch` **直出 Markdown**，落盘即用（**禁止任何自制格式转换**——手写正则 HTML→Markdown 会静默丢内容，已验证）：
  ```bash
  lark-cli auth status    # 双身份 ready 才算就绪；未登录按 feishu-agent/AGENTS.md 引导扫码
  # 全文：原始 JSON 落盘 + 抽出 Markdown 正文
  lark-cli docs +fetch --api-version v2 --doc "<url或token>" --doc-format markdown > input/<name>-raw.json
  jq -r '.data.document.content' input/<name>-raw.json > input/<name>-raw.md
  # 大文档先看结构（拿到章节与 block id），再决定全文/局部：
  lark-cli docs +fetch --api-version v2 --doc "<url或token>" --scope outline --max-depth 3
  # 局部读取：--scope section --start-block-id <id>｜--scope keyword --keyword "词1|词2"
  ```
  - **参数以 CLI 自带文档为准**（随版本更新）：`lark-cli skills read lark-doc/references/lark-doc-fetch.md`；不依赖 feishu-agent 里可能过时的旧副本
  - **系统 Markdown 文件**（drive 里的 .md）→ `lark-cli markdown +fetch --file "<url或token>"`
- **网页文章** → firecrawl-agent（`firecrawl scrape`）或 browser-agent
- **媒体单独取**：Markdown 里图片/文件/画板是 `<image token="..."/>` 等标签 → `lark-cli docs +media-preview` / `+media-download`（下载的图可直接进 `assets/` 参与做片）
- **原文落盘**：`input/<name>-raw.json`（原始返回，原样保留）+ `input/<name>-raw.md`（Markdown 正文）；设计阶段只引用落盘文件与闸门 1 确认过的选取表，**不在对话里重贴全文**（AGENTS.md「编排纪律 · Context 隔离」）
- **规模盘点**：章节清单用 `--scope outline`；字数/候选亮点数从 md 统计；自检——md 标题数应与 outline 一致（除文档标题外）

## Step 2 提炼与裁剪 → 闸门 1（必须用户确认）

**本流程两个确认点**：闸门 1 = brief + 提炼选取；闸门 2 = **脚本文本**（文本内容编排）。镜头表在文本确认后产出，不单独设确认点（用户要求审镜头表时再给）。闸门定义以 preproduction 为准。

长文（周刊通常很长）**不搬运全文**，按目标时长提炼：

- **新闻简讯体**：默认产出「**头部 8 项**」（可按用户要求 5–10 项）；每条 = 厂商/型号 + 发布事实 + 1–2 个关键数字 + 许可/可得性 + 价格或限制。剩余项不进口播，可放片尾名单或发布文案；不做“本周无发布”行
- 信息解读体：默认产出「**精选 3–5 条**」或按用户要求精简/完整
- 通用原则：**没发生的事不做镜头**（负面/缺席信息一句带过或删除）
- 产出**内容选取表**并展示给用户：

  | 选取 | 来源章节 | 一句话摘要 | 用哪张图/数据 | 素材可得性 | 预估秒数 |
  |---|---|---|---|---|---|

  同表列出**删掉了什么、为什么**（跑题 / 内部 / 重复 / 时长不够）
- **素材可得性**：新闻类按 `references/preproduction.md`「真实素材硬门槛」标注（官方截图 / 报道页 / 真实产品界面 / 图库 / 无）；标"无"的条目在闸门就换题，不带进制作
- 限制检查：逐条过一遍"可对外"范围，剔除敏感项
- 选取表中的秒数是**预估**；最终时长以 VO 实际时长回填（见 Step 4）
- **等用户确认（增删/排序/时长）后才进入设计**

## Step 3 脚本文本 → 闸门 2（必须用户确认）

- **选片型**（读 `openfilm skill <name>` 整篇照做）：
  - 信息类周刊 / 数据故事 → `motion-graphics`（首选）
  - 发布感 / 产品向 → `keynote`；讲解向 → `whiteboard`
- **新闻简讯体额外规则**：先读 `references/news-style.md`，用 `templates/news-script.md` 写稿；结构固定为导语 + 8 条动态 + 下期预告，每条以厂商/模型为主语；语言禁用评论腔，判断只以“本刊统计/梳理/记者注意到”出现；默认不放片内来源行
- **先出完整视频脚本（文本内容编排）**：开场、段落、全部口播原句、屏幕短字、结尾；每段写职责与承接（模板 `templates/script.md`；新闻简讯体用 `templates/news-script.md`）。**这一步不出正式镜头表、不写页面。**
- **信息解读体制作规则**（4–5 条上限、真实素材硬门槛、按消息设计画面）→ `references/preproduction.md`「新闻类制作规则」。开头尽早说明本期问题，结尾交付开场承诺，系列栏目可用短落版。
- **口播和画面编排**：读 [`editorial-cue-sheet`](../.agents/skills/editorial-cue-sheet/SKILL.md)，用「旁白原句、画面证据、屏幕短字、触发词」检查各拍，明确上一段怎样引出下一段；画面证据先写在段落备注里，不进正式分镜。
- **claims not sections**：信息解读体按"源材料证明了什么"组织，不按文档章节搬（`technical-video-script` 的转置原则）；新闻简讯体按 8 条动态组织，不套此条
- **口播稿生成 TTS 前完成口语自检**（整稿念一遍、读音改写表套用——见 `references/audio-subtitles.md`「口播稿自检」「读音改写表」）：重录是全链返工，别把书面语带进录音棚
- **内部独立审稿**：writer 自检后，把完整口播与 brief 交给未参与初稿的 reviewer；先只读稿子做“一遍听懂”冷读，再核事实与画面证据，按 `references/script-review.md` 与 `templates/script-review.md` 留下具体句级问题。主线、承接、目标受众能否听懂、片型贴题、句子必要性、口语、首尾兑现或可拍证据任一未过，重写并复审**整稿**；周刊另查本期消息与时效。用户提供完整脚本也先审，不将其视为自动通过。
- **确认话术**：内部审稿通过后，展示**完整口播文本**并问「脚本文本完成，请确认内容（回复 OK 继续 / 指出要改的）」。用户修改实质句子则先复审；确认后才进入 Step 4，镜头表、页面、VTT 从确认稿派生。

## Step 4 镜头表 + 制作（文本确认后）

按 AGENTS.md「标准工作流 · 做片」（顺序固定：镜头表 → 建片 → VO → 页面）：

1. **出镜头表**：从 `script.md` 按 `templates/shotlist.md` 派生 `page` / `at` / `duration`（预算）/ 首帧 / 画面事件及触发词 / 末帧交接 / 素材证据 / core-cut；新闻简讯体用 `templates/news-shotlist.md`（10 镜：导语 1 + 动态 8 + 下期 1）；转 TODO。
2. 从工作台根运行 `openfilm open output/<film-name>` 建片；把已确认的完整 `script.md` 与新片阶段的 `input/<slug>-script-review.md` 归档到工程 `preproduction/`，审稿记录保留对应 PASS 版本。多阶段或跨会话工程按 `templates/task.md` 建工程根 `task.md`，记生效脚本、已确认的选取与下一步；有特殊顺序/确认点或需跨电脑独立接续时，再按 `templates/project-AGENTS.md` 建项目 `AGENTS.md`，并确保同目录已有 `task.md`。≤15s 单信息轻量片不强制。
3. **有旁白先出全部 VO**：`openfilm media get tts` 生成 → loudnorm → `ffprobe` 量时长 → 无词级时间时才 `openfilm media get asr` → 按确认稿校正词级 VTT → 建各镜 cue 表（in/out + 页内时刻）→ 回填 `at`/`duration` 锁定总时长（详见 `references/audio-subtitles.md`）
4. **写页面 Pre-flight**（读 `references/visual-qa.md`；有字幕先应用基线）→ 按 cue 表逐拍写页面（`frame(0)` 即 starting state）→ 编译词级字幕和出字时间 → `probe-safe-area.mjs` 量边界
5. `openfilm film look` 循环 → Studio 人机共编 → 有 `task.md` 时即时记录进度与检查结果，人工确认后才标「已确认」并推进 → 按 `workflows/delivery-check.md` 验收交付

**默认不导出**（用户在 Studio 操作；`openfilm film render` 的 caption track 随片，旧版无 caption track 字幕加 `--subtitles`）。

**系列化（周刊复用）**：如果是周期性内容，首期按"可复用模板"做——
- 固定复用：栏目标识、色板与字体、字幕样式、安全区、声音基线及 `frame(t)` 技术脚手架；文案与事实可集中在 `content.js`，一镜一页仍保留。每镜按该拍的证据与画面动作选择主体、构图和转场。仅在同一组对象需要刻意对照时使用同构数据模板；整期相邻镜头不能只换 `data-scene`、标题和数字。
- 后续每期：**先改本期脚本文本并让用户确认**，再复制上一期工程（命名 `<series>-YYYY-MM-DD`），复用栏目标识、字幕安全区和收尾样式。按本期问题和证据重排镜头，替换文案、素材与封面，再按本期旁白更新时间线和触发词，重编 VTT 和画面时间，清理旧 assets 并跑 `openfilm film look` 复验。
- 不直接改归档期工程；在交付说明里写清"下期改哪个文件哪几行"
- **recipe 记录本期基线参数**：字幕 `pos.y / box(透明度,padding,radius)`、内容左右留白、封面尺寸与主题、总时长——下期照抄再改内容，避免每期重新调

## Step 5 交付说明

按 `workflows/delivery-check.md` 输出交付说明。本流程补充：
- 内容选取与裁剪记录（可回溯：选了什么、删了什么）
- 每个数字 / 引用标注原文出处（章节）
- 系列化：下期最快复用路径（模板文件与 recipe）

## 红线

- ❌ 改数字 / 引用 / 结论——事实原样，措辞可润色
- ❌ 新闻简讯体把“权重可下载”写成“开源”；把 26 项逐条念成流水账；保留“本周无发布”行；用“下半场/才配/最直接”等评论腔
- ❌ 未经用户确认把内部 / 敏感内容做进片子（闸门 1 必须逐条过）
- ❌ 长文不裁剪直接塞满分镜（时长失真、信息过载）
- ❌ 脚本文本未确认就出正式镜头表/写页面；跳过闸门 1 / 2；跳过 `openfilm film look` 直接交付
- ❌ 把分镜秒数当锁定值（VO 后必须回填）；自动导出 / 写 Desktop/Downloads
