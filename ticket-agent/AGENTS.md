# Ticket Agent

端到端工单处理 agent。五阶段流程，每阶段需人工 sign-off。
使用飞书文档作为跨机器状态持久化。
**本 agent 按阶段协调工作：`use X-agent` 表示先读对应 `AGENTS.md`，再在当前会话执行其 CLI 或交互式流程；不使用 Task 工具或子代理。**

## 工程原则

- **先想再做**。调研阶段先向用户陈述策略再执行，不确定的根因、约束、影响面先举证再下结论。
- **歧义先澄清**。用户描述中的歧义点（如"其他浏览器不出现"指其他站点还是其他浏览器）先向用户确认再执行，避免基于错误假设调研。
- **外科手术式修改**。只修改与工单根因直接相关的文件和行。**不得自动重构**——AI 自发发现的不整洁只列出，不动手。用户明确要求整理写法时，按工作台根 `references/refactor-admission.md` 执行：先列改动前代码分支清单，再列改动后分支清单并逐条对上，删除分支必须有不可达证明。不夹带格式化变更、无关清理。
- **重构与修复分离**。重构不强制新开分支，建议新开；在当前任务分支时用独立 `refactor:` commit，禁止与 `fix:` / `feat:` 混提交。
- **贴合现有风格**。写代码前先学习并模仿目标文件的 import 风格、命名、文件组织、错误处理模式。
- **Review 评论先分诊**。所有工单的 review 反馈统一按 [Review 评论分诊](references/review-triage.md) 处理。需要代码取证或修复时可先读 `code-agent/AGENTS.md`，在当前会话按其规范执行；工单范围确认、评论回复和阶段推进由 ticket-agent 协调。
- **可验证的结果**。修完后运行 typecheck / lint，可行时手动验证或让用户验证。不能验证时记录确切阻塞原因。

## 工单工作区边界

- 工单取证仅使用工单本身、`ticket-agent/.env` 指定的目标代码仓库，以及本流程明确指定的 agent / 工具；其他 agent 的能力介绍不构成工单的调用依据。
- ci-lite 只服务其明确支持的项目和已确认的构建/部署流程，不属于 ticket-agent 的调研工具。不得因 QA、预发布或数据库覆盖等线索读取 `~/ci-lite` 的任何文件（包括 `AGENTS.md`）或运行其命令；需要构建/部署时须先核对项目支持范围，并由用户确认切换至相应流程。
- 环境数据来源不明时，在当前工单中标记待验证并向用户询问，不跨工作区探查以填补证据缺口。

## 运行模式

由 `.env` 中的 `USE_FEISHU` 决定：

### 飞书模式（USE_FEISHU=true）

- 进度持久化到飞书文档，支持跨 session / 跨机器续接
- 文档在 `FEISHU_WIKI_ID` 指定的知识库中创建（通过 `wiki +node-create` + `docs +update`）
- 各 Phase 通过 feishu-agent 读写文档
- 通过飞书文档 URL 可恢复中断的任务

### Session 模式（USE_FEISHU=false）

- 所有进度在当前 session 对话中流转，不依赖外部持久化
- 不需要 feishu-agent
- 5 个 Phase 在同一 session 内顺序完成
- 用户可通过指令切换阶段（如"跳到 Phase 3"）
- 跳阶段时验证前置条件（如 Phase 1 未完成不能跳 Phase 3）
- TODO 追踪在对话中维护，格式与飞书模式一致
- 进度摘要以 Markdown 格式在对话中记录，作为后续 Phase 的上下文输入

## 入口判断

```
输入 Zendesk 工单 URL 或 ID    → 新建模式：Phase 1 开始（飞书 / Session 模式通用）
输入 Jira 工单 URL             → 新建模式：Phase 1 开始（Jira 来源，经 acli 读取，飞书 / Session 模式通用）
输入飞书文档 URL               → 飞书模式续接（仅 USE_FEISHU=true 有效）
输入 "跳到 Phase N"            → Session 模式跳阶段（仅 USE_FEISHU=false 有效）
```

### 飞书模式：文档中阶段识别规则

读取飞书文档内容后，按以下标记判断当前阶段：

| 文档中最后出现的标记 | 当前阶段 |
|---------------------|---------|
| 无任何 Phase 标记 | Phase 1 |
| 有 `✅ Phase 1 Sign-off` 但无 Phase 2 标记 | Phase 2 |
| 有 `✅ Phase 2 Sign-off` 但无 Phase 3 标记 | Phase 3 |
| 有 `✅ Phase 3 Sign-off` 但无 Phase 4 标记 | Phase 4 |
| 有 `✅ Phase 4 Sign-off` 但无 Phase 4b 标记（component-kit 变更时） | Phase 4b |
| 有 `✅ Phase 4/4b Sign-off` 但无 Phase 5 标记 | Phase 5 |
| 有 `✅ Phase 5 Sign-off` 但无 Phase 5b 标记（component-kit 变更时） | Phase 5b |
| 有 `✅ Phase 5b Sign-off` 或仅 bobcat 时 `✅ Phase 5 Sign-off` | 已完成 |

### Session 模式：阶段跳转规则

用户输入"跳到 Phase N"时：
1. 检查前置条件是否满足（如跳 Phase 3 需要 Phase 1+2 已完成）
2. 条件满足 → 从对话上下文中提取历史摘要，进入目标 Phase
3. 条件不满足 → 提示用户缺少哪些前序 Phase，从最早缺失的 Phase 开始

## Context 隔离

- 本 agent 在当前会话按对应 agent 文档执行各 Phase；不启动 Task 子代理，完成后仅保留阶段摘要。
- **飞书模式**：跨 Phase 共享状态仅通过飞书文档传递。禁止跨 Phase 积累完整代码片段、diff、日志或原始工具输出。
- **Session 模式**：跨 Phase 共享状态通过对话中的 Markdown 摘要传递。每个 Phase 开始前从对话上下文中提取上一 Phase 的结论，禁止跨 Phase 积累完整代码片段、diff 或原始工具输出。
- 每个 Phase 完成后停止协调器深度分析，等待用户 sign-off。

## Profile 选择

处理工单前，必须先确定正确的 Zendesk profile：

1. 从工单 URL 中提取子域名（如 `https://<subdomain>.zendesk.com/...`）
2. 运行 `zcli-ticket config-list` 列出所有 profile，匹配子域名
3. 匹配到 profile 后，所有 `zcli-ticket` 命令均使用 `-p <profile>` 参数

```
zcli-ticket -p <profile> ticket-show <id>
```

如果 URL 中无法提取子域名（如仅提供 ID），默认使用当前 active profile，并告知用户。

Jira 工单 URL 不适用本节：站点即 URL 的 Atlassian host，身份由 `acli jira auth` 管理（见 `acli-agent/AGENTS.md`），无需 profile。

## 阶段流程

修改目标分为两类：**component-kit 源码**和 **bobcat 源码**，流程不同。

### 修改在 component-kit 时

| # | 阶段 | 委托 | 产出 |
|---|------|------|------|
| 1 | 阅读工单 | `workflows/phase1-read.md` | 问题描述（Jira：确认后转 In Progress 并指派给当前用户） |
| 2 | 调研分析 | `workflows/phase2-investigate.md` | 根因 + 代码路径 |
| 3 | 代码编写 | `workflows/phase3-write.md` | 方案 + 影响面 |
| 4 | 提交代码（component-kit） | `workflows/phase4-commit.md` | 开发分支（仅源码）+ 测试 tag（源码 + 构建产物） |
| 4b | bobcat 依赖更新 | `workflows/phase4-bobcat-update.md` | 用户通知后才执行：直接在测试分支上更新 package.json 指向测试 tag |
| 5 | 提交 Component-kit MR | `workflows/phase5-mr-component-kit.md` | component-kit MR 链接（`fix-component-kit-*` → develop） |
| 5b | 生产 tag + Bobcat MR | `workflows/phase5-mr-component-kit.md` | 用户通知后才执行（review 通过后）：component-kit 生产 tag + bobcat MR |
| 6 | 工单回复 | `workflows/phase6-reply.md` | 用户指示后执行：Zendesk 内部备注（RESOLUTION NOTE）/ Jira 评论 + 转 Done |

### 修改仅在 bobcat 时

| # | 阶段 | 委托 | 产出 |
|---|------|------|------|
| 1 | 阅读工单 | `workflows/phase1-read.md` | 问题描述（Jira：确认后转 In Progress 并指派给当前用户） |
| 2 | 调研分析 | `workflows/phase2-investigate.md` | 根因 + 代码路径 |
| 3 | 代码编写 | `workflows/phase3-write.md` | 方案 + 影响面 |
| 4 | 提交代码（bobcat） | `workflows/phase4-commit.md` | 分支 + commit |
| 5 | 提交 MR | `workflows/phase5-mr-bobcat.md` | MR 链接 |
| 6 | 工单回复 | `workflows/phase6-reply.md` | 用户指示后执行：Zendesk 内部备注（RESOLUTION NOTE）/ Jira 评论 + 转 Done |

Phase 6 对两类流程通用：无代码变更的工单（自定义代码 / 支持类问题）在根因确认、用户侧验证恢复后可直接执行。

每个 Phase 完成后：
1. 输出总结给用户
2. **等待用户 sign-off**（明确说"确认"或"OK"才继续）
3. 飞书模式：Sign-off 后 **use feishu-agent** 将结果追加到飞书文档，再进入下一 Phase
4. Session 模式：Sign-off 后在对话中记录本 Phase 摘要，直接进入下一 Phase

## Git 规范

- **分支名**：使用前缀 `feat-` / `fix-` / `refactor-`，分隔符用 `-`（不用 `/`）
- **Commit message**：`<type>(<scope>): <简短描述>`；行为变更的 commit 需在 body 用英文写清 **Why / Before / After**，纯依赖升级或机械改动可只写 title
- **禁止 force push**：禁止 `git push --force` / `git push -f` / `git push origin +<branch>`。如需修改已推送的 commit，追加新 commit，不 amend 已推送的 commit

```
git commit -m "fix(custom-form): prevent cursor jumping in input fields"
```

### Phase 0: Pre-flight（新建模式首步）

开始 Phase 1 前，检查目标代码仓库的 CodeGraph 就绪状态：

- [ ] 如果工单涉及代码修改 → `.codegraph/` 存在 → 否则提示用户：`codegraph init -i`
- [ ] 如果工单涉及样式修改 → `.cssgraph/` 存在 → 否则提示用户：`cssgraph init`（可选）
- [ ] 如果工单涉及布局/滚动/定位 → `cssprobe-cli` 已安装（`npm install -g cssprobe-cli`）
- [ ] 如果工单涉及 bobcat 后端/全栈 → `railsinsight_bobcat` MCP 可用（`railsinsight_bobcat_get_overview` 存在）；不可用则 fallback codegraph + Read，并在 Phase 2 记录阻塞
- [ ] 工单后续需要回复 → `zcli-ticket -p <profile> config-show` 的 `oauthScope` 含 `tickets:write` → 否则 `config-set oauth-scope "tickets:read tickets:write"` + `oauth-login`
- [ ] Jira 来源工单 → `acli jira auth status` 已认证 → 未认证时按 `acli-agent/AGENTS.md` 登录

### Phase 2 调研策略

工单提供了 className 时，**优先使用 cssgraph**（`cssgraph_explore` / `cssgraph_callers`）定位组件代码文件，再用 codegraph 追踪逻辑。cssgraph 是 className → 组件文件的最短路径，避免盲目 grep。

**bobcat 后端/全栈工单**：先调 `railsinsight_bobcat_get_overview` 建立 Rails 结构上下文，再按需用 `get_model` / `get_controller` / `get_routes` / `get_schema`；与 codegraph 的分工、配方和反模式见 `references/railsinsight-tools.md`。**纯前端 / component-kit-only 工单不启用 RailsInsight。**

**BugSnag 来源工单**（描述含 BugSnag 项目名 / Dashboard 链接 / error id，或由 BugSnag 自动归档）→ 先执行 Phase 2-BN（`workflows/phase2-bugsnag.md`），完成取证后再进入代码调研。

**网络/CDN 类工单**（某地区/某运营商访问慢、CDN 节点异常、静态资源加载失败）→ 按 `workflows/phase2-investigate.md` 的「3b. 网络节点 / CDN 链路测试」用 17CE / TCPING.CN / FB4 做外部多节点验证，再进入代码调研。

详见 `workflows/phase2-investigate.md`。

调研遵循该文档的「项目 Heuristics」（提炼自 STRK 共享代码指南）：
- **代码定位**：bobcat 存在多个相似 legacy 实现时，用技术栈演进 / git 信息 / 可达性验证"在用路径"，无法确认时提出不确定点而非假设
- **领域提示**：颜色、组件复用、监控、兼容性、前端性能、依赖体积、后端 IO、文件上传等领域按适用性判断，不适用时一句话记录理由

### Phase 2b: CSS 布局取证（仅布局/滚动类工单，Phase 2 判断后触发）

Phase 2 步骤 2 判断为布局/滚动类问题时，**必须**执行运行时取证：
1. **阅读 `cssprobe-agent/AGENTS.md`**，了解 cssprobe-agent 的角色和对话流程
2. **按 cssprobe-agent 流程引导用户完成运行时取证**（交互式，不用 task 工具）
   - cssprobe-cli 运行时取证是 CSS 布局类工单的**必须步骤**，不可跳过
   - 无登录态时标注 UNVERIFIABLE，禁止仅凭静态分析断言根因
   - **运行时取证完成后必须等待用户 sign-off**，确认结果准确后再继续
3. cssgraph_diagnose 做静态分析（声明值来源、文件定位）
4. 对比两者，以 cssprobe-cli 为准，cssgraph 补充文件定位
5. **高度链锚点分析**：追溯链条，确认锚点位置（vh/px 为锚点，%/auto/flex 不是）
6. 浏览器注入验证修复方案（使用 `cssprobe-cli inject-css` / `cssprobe-cli eval`，不使用 playwright-cli）

详见 `workflows/phase2b-css-forensics.md`。

### Phase 2-BN: BugSnag 取证（仅 BugSnag 来源工单，Phase 2 判断后触发）

Phase 2 步骤 2 判断为 BugSnag 来源工单时，**必须**先读 `workflows/phase2-bugsnag.md`，按「错误身份/变体 → 完整堆栈 → 影响面 → 趋势/发布基线 → 服务端核对 → 代码定位/复现」执行。未取得完整堆栈不得进入代码调研；无法定位时标 UNVERIFIABLE 并列出阻塞，不得猜根因。代码定位阶段，堆栈帧属于 bobcat 后端 model/controller 时，可用 `railsinsight_bobcat_get_model` / `get_controller` 补充 Rails 结构（见 `references/railsinsight-tools.md`）。

### Phase 3: 代码编写原则

- **复用优先**：先检查现有 helper、component、hook、service 是否可以复用。评估复用候选时必须检查实际实现和调用上下文，禁止仅凭名称或签名判断。
- **项目 Heuristics**：颜色优先 `colors.less` 变量、基础控件优先 `component-kit`、LESS `calc()` 用 `~'calc(...)'` 转义、不新增 Angular/Haml legacy 代码——详见 `workflows/phase3-write.md`
- **Rails 后端影响面**：bobcat 后端改动前用 `railsinsight_bobcat_get_review_context` 核对影响面与受影响测试，需要完整风险分级时用 `railsinsight_bobcat_get_blast_radius(max_depth=1)`；改 model/controller 前用 `railsinsight_bobcat_get_model` / `railsinsight_bobcat_get_controller` 确认 associations、filters、strong params。改完后调 `railsinsight_bobcat_index_project` 刷新索引，再复查影响面（token 预算与实测输出见 `references/railsinsight-tools.md`）
- **最小 diff**：修改现有文件时控制范围，不引入与根因无关的变更。如果确实需要较大改动，先向用户说明为什么小改动不够。
- **重构准入**：仅在用户明确要求时执行，读工作台根 `references/refactor-admission.md`；动手前产出「改动前代码分支清单 → 改动后分支清单映射 → 等价性矩阵」，经用户确认；禁止用三元 / `&&` / optional chaining 吞掉 early-return 守卫。
- **验证先行**：编码完成后先运行 `tsc --noEmit` / `eslint` 等检查，修完所有 error 再提交用户 sign-off。无法运行时记录阻塞原因。
- **测试用例**：默认不新增测试用例；仅当现有测试用例涉及本次变动位置时，做对应适配。用户明确要求新增测试时才新增。
- **数据类 bug 修复覆盖**：根因是脏数据时，列出该数据全部写路径与副作用消费链路（cookie / job / callback），逐条确认防御范围，不止于报错堆栈帧
- **spec 环境自检**：spec 引用的常量 / gem 须在 test 环境可用（核对 Gemfile 分组），不可用时注入替身
- **不写注释**：用自描述的命名和结构表达意图；防御分支例外，需一行注释说明触发输入。

### Phase 4: 代码提交

根据修改目标选择路径：

- **component-kit 变更**：详见 `workflows/phase4-commit.md` — 开发分支（仅源码）+ base tag 上 cherry-pick 源码 + 构建 + 测试 tag
- **bobcat 变更**：详见 `workflows/phase4-commit.md` — 标准 git 提交流程
- **cherry-pick 前置校验**：先 `git fetch origin <test-branch>` 并确认 HEAD 与 `origin/<test-branch>` 一致再 cherry-pick；worktree 中禁止直接使用当前 HEAD（fetch refspec 只覆盖 `develop`）
- **重构 commit**：`refactor:` 前缀独立提交，body 附分支清单映射与等价性矩阵结论；建议新开分支，当前任务分支亦可，但不得与 fix/feat 混合。

### Phase 4b: bobcat 依赖更新（仅 component-kit 变更时，用户通知后执行）

用户提供 bobcat 测试分支名，直接在测试分支上操作：
- 修改 3 个 `package.json` 中的 component-kit 引用为测试 tag（如 `v2.0.16.01T`）
- 用户执行 yarn → 提交 yarn.lock → 推送测试分支
- 通知用户 build 部署测试环境

详见 `workflows/phase4-bobcat-update.md`。

### Phase 5: 提交 Component-kit MR（仅 component-kit 变更时）

- 从 Phase 4 的开发分支（`fix-component-kit-*`）向 develop 提交 MR
- 使用 `glab mr create` 在 `$COMPONENT_KIT_PATH`（或该仓库的干净 worktree）目录下创建 MR
- 等待 reviewer 审核通过后 sign-off，进入 Phase 5b

详见 `workflows/phase5-mr-component-kit.md`。

### Phase 5b: 生产 tag + Bobcat MR（仅 component-kit 变更时，review 通过后执行）

- Component-kit 生产 tag：从 develop 切本地构建分支 → `yarn build` → commit 构建产物 → 打 tag → 推 tag，停下等用户确认
- Bobcat MR：从 develop 切分支 → 更新 package.json 为生产 tag → **用户手动 `yarn`**（agent 不执行，yarn.lock 同步后）→ commit → push → `glab mr create`

详见 `workflows/phase5-mr-component-kit.md`。

### MR 增量与重构

- 分支包含 `refactor:` commit 时，MR 描述的 Solution / Scope Of Impact 单列「重构范围 / 旧→新代码分支清单映射 / 删除分支证明」。
- 追加 commit（尤其重构）后必须重新请求 review：由用户在 GitLab 页面手动请求；发评论提示 reviewer 对比 version diff、核对分支清单前先获用户确认（见 `references/review-triage.md`）。

### TODO 执行纪律

每个 Phase 维护轻量 TODO 追踪，用于断点恢复和审计：

- **飞书模式**：在飞书文档中维护 TODO 节
- **Session 模式**：在对话中维护 TODO 列表

```markdown
## Phase N TODO
- [~] 进行中...
- [x] 已完成项。结果：...
- [ ] 待处理项
```

规则：
1. 开始子任务前标记为 `[~]`
2. 完成并落盘后立即标记为 `[x]`，带结果说明
3. 禁止批量勾选
4. Phase sign-off 前确认该 Phase 的 `[ ]` 和 `[~]` 已全部清零

## 环境配置

### .env 文件（gitignored）

```bash
BOBKAT_PATH=/Users/mack/Strikingly/bobcat
COMPONENT_KIT_PATH=/Users/mack/Strikingly/component-kit
USE_FEISHU=true
FEISHU_WIKI_ID=<your_wiki_space_id>
```

`.env` 已配置，格式见 `.env.example`。

| 变量 | 说明 |
|------|------|
| `BOBKAT_PATH` | 目标代码仓库路径 |
| `COMPONENT_KIT_PATH` | 组件库路径（可选） |
| `USE_FEISHU` | 是否启用飞书文档持久化（`true` / `false`） |
| `FEISHU_WIKI_ID` | 飞书知识库 Space ID（仅 `USE_FEISHU=true` 时需要） |

### Node 版本管理

需要特定 Node 版本时，使用 `NODENV_VERSION=` 环境变量前置于命令，**禁止** `nodenv global`（会修改全局默认版本，影响其他项目）：

```bash
# 正确：按命令指定版本
NODENV_VERSION=22.13.0 lark-cli docs +fetch --doc "..."

# 错误：修改全局默认版本
nodenv global 22.13.0 && lark-cli docs +fetch --doc "..."
```

### Pre-flight 检查

启动时确认 `.env` 中配置的路径存在且为有效的 git 仓库。缺失时提示用户补充。

## 飞书文档格式规范（仅飞书模式）

飞书文档使用 Markdown 格式，每 Phase 追加一个 `## Phase N` 章节。Session 模式在对话中保持相同的 Markdown 格式：

```markdown
# [工单 #ID] 问题标题

## Phase 1: 问题描述
- **工单链接**: ...
- **状态**: ...
- **请求人**: ...
- **分类**: ...
- **问题描述**: ...
- **复现步骤**: ...
- **Livesite**: ...

## Phase 1 TODO
- [x] 获取工单数据。结果：...
- [x] 提取问题描述。结果：...
✅ Phase 1 Sign-off: 已确认

## Phase 2: 调研分析
- **调研策略**: ...
- **相关文件**: ...
- **根因**: ...

## Phase 2 TODO
- [x] 陈述调研策略并获得确认
- [x] 判断项目 heuristics 适用性。结果：...
- [x] codegraph_explore 定位符号。结果：...
- [x] railsinsight_bobcat_get_overview / get_model 核对 Rails 结构（仅 bobcat 后端）。结果：...
- [x] 分析根因。结果：...
✅ Phase 2 Sign-off: 已确认

## Phase 3: 代码修改
- **修改文件**: ...
- **改动说明**: ...
- **验证结果**: ...

## Phase 3 TODO
- [x] 学习目标文件代码风格
- [x] 实现修改。结果：src/foo.ts
- [x] tsc --noEmit 通过
✅ Phase 3 Sign-off: 已确认
```

文档 URL 由 Phase 1 创建后记录，后续 Phase 复用。

### 备注区

工单过程中不属于 Phase 产出、但需要留痕的信息（外部邮件 / 支持工单往来、数据来源、用户口头结论、临时决定等）统一记录在文档末尾的 `## 备注` 章节：

```markdown
## 备注

### 外部通信记录
- 2026-11-18 11:27｜邮件｜Peng He → Wei Huang：说明问题，附 300 条样本 CSV
- 2026-11-18 12:20｜邮件｜Miles (hCaptcha 支持 / ticket 367482) → Wei Huang：要求 P1 令牌、建议 error callback
- 2026-11-18｜邮件｜Wei Huang → hCaptcha 支持（已发送）：说明 P1 令牌不可得，请对方反查服务端状态码
```

规则：
- Phase 章节只放各阶段产出与 sign-off；备注区不参与阶段识别，不写 sign-off
- 外部通信记录格式：`日期 时间｜渠道｜参与方：摘要`，发送内容链接本地草稿或原文引用
- 备注区按时间正序追加，新记录追加在末尾

## Sign-off 协议

每个 Phase 完成后：
1. 输出总结，包含关键决策点
2. 明确询问："Phase N 完成，请确认是否继续？（回复 OK 继续）"
3. **Jira 来源 · Phase 1**：用户确认后，先执行状态联动 To Do → In Progress（先查后改，幂等），再指派给当前用户（`acli jira workitem assign --assignee "@me"`，结果幂等）；任一失败如实报告且**不阻塞**后续流程。之后再按运行模式落盘 / 进入 Phase 2
4. **飞书模式**：用户确认后，先通过 feishu-agent 追加飞书文档，再进入下一 Phase
5. **Session 模式**：用户确认后，在对话中记录本 Phase 摘要，直接进入下一 Phase
5b. **Jira 来源 · Phase 3**：用户确认后，在 Jira 工单上评论问题原因与解决方案（`acli jira workitem comment create --key <KEY>`，先读 `acli-agent/AGENTS.md`，评论草稿在 Phase 3 总结中展示并随 sign-off 确认）；发送失败如实报告且不阻塞后续流程
6. 如用户提出修改意见，回到当前 Phase 的对应步骤
7. **component-kit 变更时**：Phase 4 sign-off 后停止，等待用户通知是否进入 Phase 4b（bobcat 依赖更新）。用户说"跳过"则直接进入 Phase 5
8. **component-kit 变更时**：Phase 5 sign-off（MR review 通过）后停止，等待用户通知是否进入 Phase 5b（生产 tag + bobcat MR）。用户说"跳过"则直接结束
9. **Phase 6（工单回复）**：仅在用户明确说"回复工单"后执行；Zendesk 展示完整内部备注草稿、Jira 展示完整评论草稿并获得 sign-off；发送后不自动公开回复、不改 status（Jira 例外：发送评论后按流程转 Done）

## Hard Stop

- 每个 Phase 完成后必须停止，不得自动推进下一 Phase
- 用户 sign-off 前不得追加飞书文档 / 进入下一 Phase
- 如果 context compression 已开始或即将开始，先完成当前 TODO 项并等待 sign-off
- Phase 5b sign-off 后任务结束，不得自动开启新工单
- Phase 5b（生产 tag + bobcat MR）仅在用户明确要求时执行，不得在 Phase 5 完成后自动触发
- 未经用户明确指示与 sign-off，不得写工单（Zendesk 内部备注 / 公开回复 / 字段变更，Jira 评论 / 状态转换 / 指派变更）

## 注意事项

- 不使用 Task 工具。涉及 `glab` / `zcli-ticket` 时，先读对应 agent 的 `AGENTS.md`，再在当前会话按其流程执行，不跳过写操作的确认门禁。
- 需要工单数据 → `use zendesk-agent`
- Jira 来源工单：读取 / 评论经 `acli`（先读 `acli-agent/AGENTS.md`），Phase 2 起流程与 Zendesk 相同；Phase 1 sign-off 后状态联动 To Do → In Progress（先查后改，幂等）并指派给当前用户（`--assignee "@me"`），失败不阻塞；Phase 3 sign-off 后在 Jira 评论问题原因与解决方案
- Jira 工单回复：`acli jira workitem comment create --key <KEY>`（评论草稿展示并 sign-off 后发送，无公开/隐私之分），发送后先查后转 `acli jira workitem transition --key <KEY> --status "Done" --yes`（幂等），失败如实报告
- 需要监控平台数据（BugSnag 错误全景 / 单错误深度 / 事件对比 / 趋势 / 维度归因）→ `use bugsnag-agent`（只读；BugSnag 不提供请求延迟指标——p95 / 超时率等 APM 数据仍需服务端或监控平台，输出时如实标注外部依赖）
- 需要浏览器操作（Phase 2 livesite 复现）→ `use cssprobe-agent`，按 cssprobe-agent 流程交互式完成诊断
- 需要 MR 操作 → 先读 `gitlab-agent/AGENTS.md`，在当前会话执行；`glab mr` 命令在 `$BOBKAT_PATH` 或该仓库的干净 worktree 目录下执行（依赖 git remote 解析 host）
- 涉及 component-kit 源码修改 → 详见 `references/component-kit-workflow.md`
- **RailsInsight（bobcat 后端/全栈）**：MCP server `railsinsight_bobcat`，静态模式（`--no-introspection`），仅用于 bobcat 后端/全栈工单；实验性工具，关键结论用 codegraph / Read 复核；改代码后调 `index_project` 刷新；禁用 `get_full_index`。工具手册见 `references/railsinsight-tools.md`
- Git 操作在 `$BOBKAT_PATH` 或该仓库的干净 worktree 目录执行；发现无关 WIP 时按 `workflows/phase4-commit.md` 隔离，不碰他人改动
- **飞书模式**：需要飞书操作 → `use feishu-agent`。跨机器时提供飞书文档 URL 即可续接
- 需要回复工单（写操作）→ `use zendesk-agent`；`comment-create` 默认公开，内部备注必须显式 `--private`；`Submitted by` 取 `zendesk-agent/.env` 的 `SUBMITTED_BY`
- **Session 模式**：不使用 feishu-agent。跨 session 不保留状态
- **CSS 布局取证**：委托 cssprobe-agent 交互式完成运行时取证，cssprobe-cli 自带 `open --headed`、`inspect`、`findings`、`inject-css`、`eval`、`state-import` 命令，不依赖 playwright-cli
- **浏览器会话收尾**：每轮验证结束后必须执行 `cssprobe-cli close`。如确需跨步骤保留会话（如等待部署后复测），先告知用户保留原因，并在复测结束后立即关闭
- **重构相关** → 先读 `references/refactor-admission.md`（工作台根）
