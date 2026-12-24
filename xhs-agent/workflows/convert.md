# 1. 改造现有项目为小红书工具

进入条件：用户要「改造项目 / 适配最新能力 / 升级版本 / 打包小工具 / 检查合规」。本工作流把现有项目改造成符合小红书小工具规范的离线 zip，并覆盖能力适配、版本升级、代码改造交接、打包审计与送审衔接。

**本工作流只产出设计、产物与打包结果；涉及产品源码修改一律交 `use code-agent`。**

## 用户可见进度

每个阶段结束时用简洁状态卡同步：

```text
当前任务：{小工具名}（改造 / 升级）
进度：项目体检 ✅ → 改造方案 ⏳ 待确认 → 代码改造 ⬜ → 打包审计 ⬜ → 上传送审 ⬜
现在需要你：确认改造方案（能力取舍 / 目标版本号）。
产物：待生成
```

按需引导：一次只问一个决策；能从项目 / 平台记录得到的值自动补全；缺依赖时只在真正用到的那一步引导。

## 协作委托链路（按需使用）

- **需求文档 / 需求规格** → `use design-agent`：需求不清晰或缺少需求文档时，先产出/整理需求 spec，再进入改造方案
- **Figma 设计图** → `use figma-agent`：读取指定 Figma 链接/设计稿、产出结构化布局样式描述，或按需求产出 / 修改 Figma 设计
- **代码实施** → `use code-agent`：本工作流 Step 3 的代码改造统一交给它
- **代码评审** → `use code-review-agent`：代码改造完成后做结构化评审，阻断项回 `use code-agent` 修复
- **缺失图像素材** → `use image-agent`：图标 / 封面 / 配图按需委托
- **页面真实渲染验证** → `use browser-agent`

## Step 0 目标解析与分支准备

1. **解析目标**（通用规则详见 `AGENTS.md`）：
   - 用户点名项目路径 / 小工具名 / appId → 直接用
   - 未点名 → 读 `output/*/manifest.md` 列候选让用户选
   - 无记录 → 一次集中问：项目路径 + 一句话目标（新改造 / 升级已有小工具）
2. **区分新改造 / 升级**
   - 新改造：项目尚未上线，后续上传时创建新小工具（版本建议 0.1.0 或项目合法版本）
   - 升级：目标已有 appId / 线上版本；从 `manifest.md` 或用户确认获取；需要平台 history 才能选版本号时再走按需登录查询
3. **分支准备**（目标项目是 git 仓库时）：
   - 当前分支已是 `feat-xhs-tool` → 直接继续
   - 工作区干净、分支已存在 → 告知用户并切换到 `feat-xhs-tool`
   - 分支不存在 → 询问是否从当前分支创建 `feat-xhs-tool`
   - 工作区有未提交改动 → 停下，请用户先提交或暂存，不覆盖
   - 非 git 项目 → 继续，但在交付中注明无法做分支约定

## Step 1 在线契约同步与项目体检

### 1.1 在线契约同步

1. 抓取一次在线文档 <https://miniapp-sandbox.xiaohongshu.com/minitool/doc>，记录 `last-updated`；同会话可复用。抓取策略见 `references/online-doc-audit.md`。
2. 读取：
   - `.agents/skills/minitool-zip-builder/SKILL.md`
   - `.agents/skills/minitool-zip-builder/references/js-api.md`（冻结比较基线，不是现时契约）
   - `references/online-capabilities-2026-12-16.md`（最近增量；若在线文档更新则先同步/新建增量记录）
3. 语义比对并产出摘要：
   - 新增公开 API / 支持场景
   - 已有能力参数、限制、配额、white list、客户端版本、内测状态变化
   - 已下线 API / 权限校验变化
   - 只有在线文档明确对外且完整说明的内容才可播报；不把内部 / 预留能力当可用能力
4. 在线文档不可达时：用本地基线 + 最近增量保守实现，交付标注「未核验在线能力」。

### 1.2 项目体检

快速检查并在脑内形成报告（只把需要用户决策的项展示出来）：

- 项目根 / 技术栈 / 构建命令 / 现有 dist 产物位置
- 入口 `index.html` 是否存在、外部网络资源 / 外部字体 `@import`
- 平台能力现状：调用了哪些 `window.xhs.*`，是否有已下线接口（`followAuthor` 等）、AI 模型版本、版本门禁、失败降级
- 兼容基线：ES2017 / Chrome 61（JS 语法转译、CSS Flex gap / `inset` / `min()/clamp()/dvh`、安全区胶囊避让）
- 存储约束：是否使用 `localStorage` / `sessionStorage` / Cookie / Cache 等浏览器存储
- 打包布局：入口 JS / CSS 是否放根目录、是否经典脚本（非 `type="module"`）、zip 是否可能包含 `.ico` / `.map` / 隐藏文件
- 已有素材：图标 / 封面（项目内、`output/` 或线上现有资源）

给用户的体检摘要格式：

```text
✅ 已确认：Vue 2.7 + Vite；构建命令 npm run build；已有合规 zip 产物
⚠️ 需确认：当前分支 feat-miniprogram-module，是否切换到 feat-xhs-tool
❌ 需处理：存在已下线的 followAuthor 调用；zip 含 favicon.ico（平台不支持 ico）
```

## Step 2 改造 / 能力适配方案（sign-off）

### 2.0 前置输入（如缺少需求或设计输入）

- **需求文档**：用户没有需求文档 / 需求描述不完整 → 先 `use design-agent` 输出需求文档 / spec；用户确认后再做改造方案
- **Figma 设计图**：用户给出 Figma 链接 / 设计稿 → `use figma-agent` 读取并输出结构化描述（布局 / 样式 / 交互）；若需要新设计稿也委托 `use figma-agent`；把结构化描述或设计稿路径写入方案与 code-agent 交接材料
- **UI 改动 Figma 先行**：任何用户可见的 UI / 交互变更，先委托 `use figma-agent` 更新设计稿，再进入方案确认与 `use code-agent`；小红书小工具稿与 Web 设计稿分开：同页单独 Section、默认只做 Phone 390×844，至少覆盖 首页 / 交互展开态（如下拉打开）/ 进行中 / 暂停 / 结算 / 排行榜 / 主要弹层；方案与 manifest 记录文件名 + Section + 关键帧 nodeId
- **通用体验标准**：设计 / 方案 / 评审 / 预览复盘对照 `references/xhs-ui-patterns.md` 的 8 维清单（UI 好看 / UX 流畅 / 热路径复杂度 ≤ O(N) / 可玩性 / 爽感 / 结果图与社交性 / 方便分享 / 排行榜）；数据类文案（如「超过 X%」）必须来自真实平台回执或用户数据，禁止编造
- 没有新的需求 / 设计输入时直接使用现有项目资料，不强行委托

### 2.1 能力接入设计（包含最新能力适配）

根据在线契约与产品定位，产出能力矩阵（表格 ≤5 列，可拆表）：

| 能力 | 优先级 | 最低客户端 | 产品价值 | 入口 / 时机 / 降级 / 构建开关 |
| --- | --- | --- | --- | --- |

规则：

- **P0** 基础体验：安全区、震动
- **P1** 分享性 / 体验：分享成绩图、发笔记、评论、保存相册、屏幕常亮等
- **P2** 社交性：排行榜（关注弹窗已下线，不再接入 `followAuthor`）
- **P3** 增味 / 内测：AI 点评、赞赏等；默认隐藏 / 关闭
- 每个在线能力都必须有「接入」或「不接原因」；不允许沉默跳过
- 内测能力默认 P2/P3 入口，版本 / 方法 / 运行不可用时隐藏；核心玩法不得依赖
- 受限能力必须有构建开关（`CAP_*`）并记录默认值与上传通道约束
- 全屏容器（小红书默认）：顶部 inset 优先有效 `menuButtons.capsule`，否则 `back/me/share`，再 fallback 至少 104px；HUD 与主内容 `max-height` 同步
- 存储：正常业务统一容器 Storage；版本未知 / 方法缺失 / 调用失败不得回退浏览器存储
- AI：第三方 Agent 上传构建默认 `CAP_AI=false`，构建期移除模型字符串与调用；模型只用 `DeepSeek-V4.1-Flash-1017`
- 排行榜 `submitScore`：上传必须勾选「用户头像昵称授权」；未勾选会 `1005`，应隐藏入口并降级

涉能力改造 / 适配时，方案写入 `output/{date}-{slug}/{date}-{slug}-capabilities.spec.md`，至少包含：

```md
# {小工具名} — 能力接入 / 升级 spec

## Context & Assumptions
- 项目 / 版本 / 技术栈 / 当前分支
- 产品定位（品类 / 单局时长 / 驱动 / 分享素材 / 社交动机）
- 在线契约版本（last-updated）
- 原则：核心玩法不依赖内测能力；全部能力检测；失败隐藏或降级
- 上传通道：Agent 上传 / 手动上传；AI 是否在构建内

## Capability Matrix
（表格 ≤5 列，可拆表）
| 能力 | 优先级 | 最低客户端 | 产品价值 | 入口 / 时机 / 降级 / 构建开关 |

## UX Surfaces
### 开始页 / 首页
### HUD / 游戏中
### 结算页 / 结果页
### 弹层 / 设置

## Share Card
尺寸、背景、文案、生成方式、用途、失败回退

## Copy Deck
分享标题 / 正文 / 评论 / 空榜 / AI 提示词（如适用）/ 静态兜底 / 关注（由容器「更多 → 关注」提供，不接接口）/ 赞赏（如开通）

## Error & Fallback Matrix
失败场景、错误码、降级行为、用户提示

## Build Flags & Upload Constraints
CAP_* 默认值、权限勾选、第三方 Agent 上传限制、zip 布局与文件类型

## Acceptance Criteria
能力调用可降级、版本未知 / 失败不回退浏览器存储、未实测项标注

## Sign-off
能力取舍 / 优先级 / 入口文案 / 构建开关 / 降级 / 分享图规格 / 目标版本号
```

### 2.2 升级 / 版本方案

- **新改造**：目标版本号优先项目合法三段版本（如 `0.1.0`）；记录 `package.json` 版本与平台版本相互独立
- **升级已有小工具**：先查 `history` / `manifest` 确认已用版本；建议一个未使用过的三段整数（如当前 `1.0.0` → `1.2.8` / `1.1.0`，由用户确认）；不覆盖已有版本
- 列出：要改的文件范围 / 要删除的已下线调用 / 要新增的能力 / 构建与打包配置调整 / 验收标准

### 2.3 用户确认

把方案压缩成用户可读摘要并等待确认：

```text
改造方案（{小工具名}）
- 平台契约：last-updated 2026-12-16；新增/变更：...
- 代码改造：移除 followAuthor；接入 setKeepScreenOn、saveMediaToPhotosAlbum；...（交 code-agent）
- 版本：1.2.8
- 保留不改：核心玩法、物理参数、现有视觉
请确认方案（回复"确认"或提出调整）。
```

未确认不进入代码实施。若涉及能力取舍 / 构建开关 / 入口文案，必须在本步确认。

## Step 3 代码改造：交 `use code-agent`

1. 读 `code-agent/AGENTS.md`（上下文切换，禁止 Task 委托完整 agent）。
2. Phase 0 依赖按需引导（只在用到时提示，不自动安装）：
   - 缺 `.codegraph/` → 提示用户在目标项目执行 `codegraph init -i`
   - 涉及样式且缺 `.cssgraph/` → 提示 `cssgraph init`
   - 已存在则继续
3. 交接内容：
   - 目标项目路径 + 目标分支 `feat-xhs-tool`
   - 本任务方案 / spec（`output/{date}-{slug}/{date}-{slug}-capabilities.spec.md` 如适用）
   - 构建开关与默认值、打包约束、验收标准
   - 相关平台规范文件路径（minitool skill references）
4. 要求 code-agent 返回：变更文件清单 + 自测结果；若阻塞，报告具体缺失，不静默降级实现。
5. 本 agent 不直接改 `src/`；如发现 code-agent 未完成验收项，记录清单并回到用户确认。

### 3.1 代码评审：交 `use code-review-agent`

评审 / 自检时对照 `references/xhs-ui-patterns.md` 8 个维度（含 UX 状态机、按下即反馈防双触发、热路径 ≤ O(N)、真实数据文案、分享降级、排行榜错误码）；发现阻断项回 `use code-agent` 修复。

代码改造完成后（打包前），把变更交给 `use code-review-agent` 做结构化中文评审：

- 提供可用输入：改造方案 / capabilities spec + 变更文件或分支 diff（有 MR/PR 则提供链接，选择项目评审 / MR 评审 / 文件评审方向）
- 核对需求 / 设计 / 平台契约 / 兼容基线 / 安全与降级要求
- 阻断项回 `use code-agent` 修复，修复后重新评审；有未解决的阻断项不进入最终交付
- 评审报告路径与结论记录到 `manifest.md`

## Step 4 构建 / 打包 / 合规审计

按 `.agents/skills/minitool-zip-builder/SKILL.md` 与对应 references 执行：

1. **构建**
   - 使用项目既有构建命令（如 `npm run build`）；需要时先恢复依赖（锁文件优先）
   - Vite 项目常见合规配置：`base: './'`、`build.target: ['es2017','chrome61']`、`cssTarget: 'chrome61'`、关闭 sourcemap；单入口可输出 IIFE 经典脚本；入口 JS / CSS 放 zip 根目录；关闭 unnecessary `public` 拷贝（避免 `.ico`）
   - 产物入口为经典脚本 `<script defer src="./app.js">`，**不要 `type="module"` / 原生 `import()`**
   - 首屏在 JS 延迟/失败时仍可读：入口保留标题、静态兜底与稳定布局；viewport 含 `viewport-fit=cover`
   - CSS：Chrome 61 基线回退（Flex gap 行为检测 + margin 回退、Grid `grid-gap`、`min()/clamp()/100dvh` 前置回退、逻辑属性 / inset 物理属性回退）；不引用外部字体 `@import` / 外网资源
2. **打包前检查（Agent 前置，不依赖 CLI）**
   - 仅允许平台白名单文件类型：`html/css/js/png/jpg/jpeg/gif/webp/svg/woff/woff2/json`（音视频按在线契约）；**拒绝 `.ico`、`.map`、`.DS_Store`、隐藏文件、`node_modules`、构建配置**
   - `index.html` 在 zip 根目录；解压顶层直接是文件，不多套一层
   - ZIP ≤ 10 MiB，解压合计 ≤ 30 MiB；单条 Base64 解码 ≤ 1 MiB
   - 检查所有资源相对路径引用，无 `http(s)://` 外部资源 / 自建 CSP / iframe
   - 能力调用合规：每个调用有能力检测 + 版本门禁 + 失败降级；内测能力非核心唯一路径；AI 第三方上传构建无模型字符串；排行榜无高频循环调用
3. **审计（必须跑）**
   ```bash
   node .agents/skills/minitool-zip-builder/scripts/audit_artifact.mjs <dist|zip>
   # Python 可用时再跑：
   python3 .agents/skills/minitool-zip-builder/scripts/audit_artifact.py <dist|zip>
   ```
   audit 报 ERROR 必须先修；不因运行时缺失跳过（Node 或 Python 任一即可；全缺人工审计并标注）
4. **生成 zip**
   - 先进入 dist 目录再压内容，压缩的是与 `index.html` 同级的内容，不是目录本身
   - 检查 zip 条目：根目录 `index.html`、无 `.ico` / `.map` / 隐藏文件、路径安全（拒绝绝对路径 / `..` / 符号链接）
   - 记录 zip 大小、SHA256、MD5、zip 内条目数
   - **Windows / 跨平台统一用 Node helper 打包与 hash**：`node xhs-agent/scripts/xhs-tool.mjs zip <dist> <out.zip> --force`（entry 强制正斜杠 + 白名单/体积预检 + 输出 SHA256/MD5）、`node xhs-agent/scripts/xhs-tool.mjs hash <file>`；不要用 `Compress-Archive` / `Get-FileHash`。`xhs-tool.mjs audit <zip>` 只校验大小，内容审计必须对 dist（或解压后的目录）执行；细节见 `references/windows-tooling.md`
5. **落盘**
   - `output/{YYYY-MM-DD}-{slug}/{YYYY-MM-DD}-{slug}-minitool-v{version}.zip`
   - `output/{YYYY-MM-DD}-{slug}/{YYYY-MM-DD}-{slug}-audit.json`（可放 output 根并按任务登记，保持 manifest 引用）
   - `manifest.md` 记录分支、改动、审计结果、未实测项
   - 若做了能力适配：保存 `…-capabilities.spec.md`

## Step 5 交付与衔接到管理

交付摘要：

```text
改造完成：{小工具名} v{version}
产物：output/...-minitool-v{version}.zip（大小 / SHA256）
审计：PASS（N files, 0 warnings）
能力状态：已接 / 降级 / 未接原因
未实测：创服平台模拟器 / Android 真机 / iOS 真机 / Chrome 61 兼容性
```

然后按需询问：

> 产物已就绪。要现在上传并生成预览二维码吗？（一次确认即完成上传+预览；预览通过后才能送审）

- 用户要 → 携带项目路径、zip 路径、目标 appId（升级时）、版本号进入 `workflows/manage.md`，不重复询问已知信息
- 用户不要 → 停在产物交付，保留 manifest 供后续续接

**代码提交（进入送审前门禁）**：
- 进入送审前必须在目标项目仓库提交本次代码改动（`git commit`，英文 `<type>(<scope>): ...`，不提交 `output/` / `tmp/` / `.env` / 密钥 / 无关文件），确保工作区无未提交代码改动且 zip 对应已提交版本
- 记录 branch / commit hash 到 `manifest.md` / `session.json` / audit；commit 后若再改代码，必须重新构建 / 打包 / 预览
- 是否 `git push` 按用户指示或仓库约定，禁止 force push；未提交不进入送审 confirm

## Hard Stop

- 方案 / 能力矩阵未确认不交 `use code-agent`
- **UI 改动未先更新 Figma（小红书小工具独立手机设计区，同页单独 Section）不进入代码实施**；设计稿与代码不一致不交付
- 本 agent 不改目标项目 `src/`；代码实施只交 `use code-agent`
- 分支处理不覆盖未提交改动；不强制切换脏工作区
- 在线文档未获取时不得声称发现新增能力；标注「未核验在线能力」
- zip 含不允许文件类型（如 `.ico`）不交付；audit 报错不修不交付
- 内测能力默认 P2/P3 入口 + 隐藏降级；`CAP_AI` 默认关；`CAP_REWARD` 确认开通后才开
- 所有平台调用必须可降级且不在游戏循环调用写接口
- 未实测项必须在交付中明确标注，不用普通浏览器结果冒充真机验收
- **送审前项目代码未提交 / 仍有未提交代码改动 / 提交失败 → 不进入送审**；不提交 `output/` / `tmp/` / 密钥 / `.env`；commit 后改代码必须重新打包与预览

## 修改记录

- 2026-12-17 由旧版 ① 打包改造 + ⑦ 能力接入合并重构：面向用户单流程；新增最新能力适配 / 升级方案 / 分支与 code-agent 衔接 / zip 白名单（`.ico` 教训）/ 送审衔接；不再承接推广 / 竞品 / 数据复盘
- 2026-12-18 增补：UI 改动 Figma 先行（小红书小工具独立手机设计区，同页单独 Section）；通用体验规范 `references/xhs-ui-patterns.md`；打包/hash 改用 `scripts/xhs-tool.mjs`（Windows 工具链见 `references/windows-tooling.md`）
- 2026-12-24 送审前项目代码提交门禁：代码交付后须先 `git commit`（英文规范，排除 output/tmp/密钥）、记录 branch / commit hash 且工作区干净，zip 对应提交版本后才可进入送审
