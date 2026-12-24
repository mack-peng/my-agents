# 2. 让Agent帮我管理小工具

进入条件：用户要「看看我小红书上的小工具 / 管理小工具 / 上传 / 预览 / 送审 / 查审核 / 改名改简介 / PC 模拟器」。

核心体验：**先知道当前小红书账号下的真实发布情况，再根据状态询问用户要做什么**；写操作按流程组合并 sign-off（「上传并预览」一次确认完成上传+二维码；「预览通过，可以送审」一次确认完成送审），按需引导缺失依赖。

`redapp-cli` 是本 agent 管辖的 skill（`.agents/skills/redapp-cli/`），命令协议与安全约束以 `.agents/skills/redapp-cli/SKILL.md` 及 references 为准。

## 用户可见进度

```text
当前任务：管理小工具
进度：查询账号状态 ✅ → 待你选择动作（升级 / 预览 / 送审 / 查看审核 / 改名）
```

遇到用户只给具体动作（如「查管道小鸟审核状态」）时，跳过动作菜单直接执行该动作，只补必要的前置门禁。

## Step 0 渐进式环境启动（按需，不提前做）

1. 实时预检：
   ```bash
   node --version
   which redapp || which redapp-cli
   ls ~/.skillhub-upload/ 2>/dev/null
   ```
2. **Windows / 跨平台工具链**：优先用 `node xhs-agent/scripts/xhs-tool.mjs doctor` 定位 redapp（PATH / 全局 npm / 历史 `tmp/skill-install-*/npm-prefix`）与登录态、检查 figwright；业务命令统一用 `node xhs-agent/scripts/xhs-tool.mjs redapp -- <参数...>` 透传（流式输出 + `--log` 保存 UTF-8 日志）。redapp 可能已在历史会话的临时 npm prefix 中，先查再判断缺失；nvm-windows 全局包随 Node 版本；确认后才全局安装。详见 `references/windows-tooling.md`。
3. **redapp CLI 缺失** → 只在用户确认要使用 CLI 动作时引导一步：
   > 本次需要用到 redapp-cli（小红书小工具官方 CLI）。它会通过 `npm install --global redskillhub-upload` 安装到当前进程可写 npm prefix（不改全局配置）；需要 Node ≥18（dev 需 ≥20）。确认要装吗？
   - 用户说「装」→ 使用仅对当前进程生效的 npm prefix/cache 执行 `node ".agents/skills/redapp-cli/scripts/ensure-cli.mjs"` 并验证
   - 用户说「不」→ 停在本步
4. **版本门禁（每次业务运行前）**：
   ```bash
   node ".agents/skills/redapp-cli/scripts/ensure-cli.mjs"
   # Beta 口令：node ".agents/skills/redapp-cli/scripts/ensure-cli.mjs" --env beta --npm-policy beta-first
   ```
   只有 `CLI_VERSION_JSON.status ∈ {current, installed, updated}` 才继续；记录 version / tag / env；status=error 停止，不换本地源码兜底。
5. 命令约定：
   - Windows / 路径复杂时用 `node xhs-agent/scripts/xhs-tool.mjs redapp -- <命令与参数...>` 替代直接 redapp（参数数组 + 流式输出 + UTF-8 日志，见 `references/windows-tooling.md`）
   - 每条业务命令显式带 `--agent`
   - Beta 每条带 `--env beta`，默认不附加
   - `--source thirdAgent` 是当前已确认的三方来源；来源变化以 config 回执为准
   - 每条命令的 `RESULT_JSON` 才是业务回执；stderr 警告不当作成功/失败，解析真实 JSON

## Step 1 登录（真实接口触达时才引导）

- 访问接口（查询 / 上传 / 预览 / 送审 / 编辑）前需要登录态：
  ```bash
  redapp login <ENV_ARGS> --agent
  ```
- 出现 `PROMPT:<json>` 时展示二维码或授权链接：
  - 能展示本地图片时用 `qrCodePath`（绝对路径）；不能时给出绝对路径 + `authorizeH5Url` + `userCode`
  - 保持同一 CLI 进程等待授权，**不重复起登录**；出现 `RESULT_JSON:<json>` 即成功
- Token 存 `~/.skillhub-upload/`（beta 在 `~/.skillhub-upload/beta/`），自动续期
- `whoami` 只证明本地登录态，不证明接口权限；需要时用 `config` 验证
- 用户未明确同意登录前不发授权；未登录时的只读查询同样要先走到登录确认

## Step 2 状态看板：先知道当前已发布情况

登录后、或用户只说「管理小工具」时，先执行只读查询：

```bash
redapp list --source thirdAgent --page-num 1 --page-size 20 --agent
```

向用户展示简洁看板（≤5 列）：

| 小工具 | 当前版本 | 状态 | 最近更新 |
| --- | --- | --- | --- |
| 管道小鸟 | 1.2.8 | 审核中 | 2026-12-17 |
| 闪电反应 | 1.0.0 | 已发布 | 2026-12-16 |

- status：`0` 未发布 / `1` 审核中 / `2` 已发布 / `3` 未通过 / `4` 已下架
- 核对 `output/*/manifest.md`：如有本地新产物 / 未上传版本，在对应小工具旁提示「本地有新产物可上传」
- 用户选定小工具、需要审核细节时再查：
  ```bash
  redapp status  --source thirdAgent <ENV_ARGS> --app-id "<APP_ID>" --agent
  redapp history --source thirdAgent <ENV_ARGS> --app-id "<APP_ID>" --agent
  ```
- 审核状态展示：`submitted` 只代表送审已接收；历史 `auditStatus` 与当前展示 status 分开解释

**然后按状态询问用户要做什么**（编号选项，只列适用项）：

- 已发布：1 升级新版本 / 2 生成预览 / 3 修改名称简介图标封面 / 4 查看历史版本
- 审核中：1 刷新审核状态 / 2 查看历史版本 / 3 先等待
- 未通过：1 查看驳回原因 / 2 进入改造修复（工作流 1）
- 未发布 / 已下架：1 继续预览 / 2 送审 / 3 进入改造完善
- 通用：PC 模拟器调试 / 切换小工具 / 改造新项目
- 账号下没有任何小工具：询问是否从项目开始改造（转工作流 1）

## Step 3 动作执行（每次只推进一小步）

### 确认点合并（2026-12-24——避免每步都要用户重复确认）

一次用户确认 = 一个完整阶段，能在当轮跑完的连续动作自动跑完，中间不再逐条请求确认：

1. **「上传并预览」一次确认**：确认后在当轮自动完成 pkg（+ 需要用于预览的素材）`upload` dry-run→confirm，然后 `preview` dry-run→confirm 并交付二维码。中间每条命令仍单独 dry-run 并核对 `planHash`，不一致 / 报错 / 缺参数才停下。
2. **「预览通过，可以送审」一次确认**：收到后当轮按顺序自动完成：**项目代码提交（有代码改动时先 `git commit`，记录 branch / commit hash；失败或仍有未提交代码改动即停）** →（如需）图标 / 封面 `upload` dry-run→confirm → `submit` dry-run→confirm → `status` / `history` 回查；不再逐条确认。
3. 编辑基础信息：用户确认要改的内容后，当轮自动 dry-run→confirm 并回查；只读查询与登录扫码除外（登录仍需用户扫码）。
4. 只做单独动作（如只说「上传」）：确认后只跑到该动作结束（上传回执）并停在交付处，不擅自顺带预览 / 送审。

### A. 更新 / 升级版本

1. 确认目标 appId / 当前版本 / 新版本号：
   - 查 `history` 选未使用过的三段整数（如 `1.2.8`），用户确认
2. 确认代码包：
   - 已有合规 zip（`output/{date}-{slug}/…-minitool-v{version}.zip`）→ 直接复用
   - 需要改代码或没有合规包 → 转 `workflows/convert.md`（代码变更交 `use code-agent`，目标分支建议 `feat-xhs-tool`）；完成后带原 appId/版本回到本流程
3. 素材：自动复用该小工具现有线上图标 / 封面（或项目/本地已有素材）；缺失时才询问用户或内部委托 `use image-agent` 生成
4. 按下方「上传素材」「预览」「送审」执行：上传+预览合并为一次确认，送审在「预览通过，可以送审」后一次确认

### B. 上传素材

所有写操作**内部先 dry-run → 核对 planHash → 再 confirm**；用户侧只需一次阶段确认：
- 用户已确认「上传并预览」时，上传与预览在同轮连续执行到二维码交付；
- 仅确认「上传」时，执行到上传回执即交付并停止；
- dry-run 的 planHash / 字段 / 账号与环境不一致、参数缺失或命令报错时停下汇报，不静默重试。

```bash
redapp upload --file "<FILE>" --type pkg <ENV_ARGS> --dry-run --agent
redapp upload --file "<FILE>" --type pkg <ENV_ARGS> --confirm "<PLAN_HASH>" --agent
redapp upload --file "<ICON>"  --type image <ENV_ARGS> --dry-run --agent
redapp upload --file "<ICON>"  --type image <ENV_ARGS> --confirm "<ICON_PLAN_HASH>" --agent
redapp upload --file "<COVER>" --type image <ENV_ARGS> --dry-run --agent
redapp upload --file "<COVER>" --type image <ENV_ARGS> --confirm "<COVER_PLAN_HASH>" --agent
```

- Windows / 路径含空格 / 中文 / 需保存日志时，用 `node xhs-agent/scripts/xhs-tool.mjs redapp -- upload --file "C:/.../x.zip" --type pkg ...` 代替直接调用；避免在 PowerShell/cmd 字符串里手拼引号（末尾 `\` 与 UTF-8 捕获问题见 `references/windows-tooling.md`）
- `upload` 不带 `--source`
- fileId / md5 从 `RESULT_JSON.data` 记录；ZIP 记 md5、图片记 fileId
- **素材必须 Agent 前置校验**（CLI dry-run 不查）：
  - ZIP ≤10 MiB，解压合计 ≤30 MiB，根目录直接 `index.html`，路径安全，仅白名单文件类型（拒绝 `.ico` / `.map` / 隐藏文件）
  - 图标 JPG/PNG ≤5 MiB，1:1（推荐 512×512）；封面 JPG/PNG ≤10 MiB，3:4（`width*4 == height*3`）
- 复用线上已有图标/封面时：下载后校验实际格式 / 尺寸 / 大小，再作为新素材上传拿到 fileId；不改名字不编字段

### C. 预览（送审前强制扫码）

```bash
redapp preview --source thirdAgent <ENV_ARGS> --file "./preview.json" --dry-run --agent
redapp preview --source thirdAgent <ENV_ARGS> --file "./preview.json" --confirm "<PLAN_HASH>" --qr-out "./preview-qr.png" --agent
```

`preview.json` 字段（与本次 submit 草稿保持一致）：

```json
{
  "pkgFileId": "<ZIP_FILE_ID>",
  "md5": "<ZIP_MD5>",
  "appName": "小工具名",
  "iconFileId": "<ICON_FILE_ID>",
  "version": "1.2.8"
}
```

- `pkgFileId` / `md5` 必填；`appName` / `version` / `iconFileId` 可选但应保持一致
- `--qr-out` 不能覆盖已有文件；交付 `qrCodePath`（绝对路径）+ `previewUrl`；无法内嵌展示时给出可打开的二维码路径与授权链接
- **UI 反馈迭代（Figma 先行）**：预览反馈涉及 UI / 交互改动时，先更新 Figma 小红书小工具手机设计区（同页单独 Section、Phone 390×844；见 `references/xhs-ui-patterns.md`），再改代码；每轮重新打包生成**新 zip（新 md5/fileId）** 上传与**新二维码文件名**（如 `-preview-qr-v2.png`），旧 QR / 预览 / zip 标记 superseded，不复用旧 planHash；更新 `session.json` / `manifest.md` / `audit.json`；按 `references/xhs-ui-patterns.md` 8 维复核（UI 好看 / UX 流畅 / 热路径 ≤ O(N) / 可玩性 / 爽感 / 结果图社交 / 分享 / 排行榜）
- **预览期 1005 不是代码 bug**：`submitScore` / `getRankList` / `getMyRank` 返回 1005（排行榜未授权）通常是发布配置未勾选「用户头像和昵称」`apiCloudStore` 或新权限尚未发布生效；预览期可表现为排行榜入口消失 / 点开一闪而过。能力 `enabled` 与授权 `unavailable` 分开处理，`unavailable` 可回到首页重置重试；送审必须勾选 `photos` + `apiCloudStore`，发布后复测确认
- 明确请用户扫码体验页面加载与主要交互；**只有用户明确回复「预览通过，可以送审」才允许 submit confirm**；「已扫码」不算通过。「上传并预览」的确认已覆盖生成二维码这一动作，预览 dry-run→confirm 仍要核对 planHash 后自动完成
- 用户报问题 → 修改代码 / 素材 / 配置 → 重新打包 → 重新生成预览（新 QR 文件名），不复用旧 planHash
- 代码问题 → 转 `workflows/convert.md` + `use code-agent`

### D. 送审

**送审前门禁：先提交项目代码**（收到「预览通过，可以送审」后、submit 之前执行）：
1. 从 `manifest.md` / `session.json` 确认目标项目根与分支；`git status --short` 检查改动范围
2. 仅提交本次项目代码（`git add` 相关文件 → `git commit`，英文 `<type>(<scope>): ...` 规范）；**不提交** `output/` / `tmp/` / `.env` / 密钥 / 无关文件；禁止 force push
3. 校验工作区无未提交代码改动（`git status --short` 干净），提交版本与待送审 zip 一致：commit 后若又改代码，必须重新构建 / 打包 / 预览，不能送审旧包
4. 记录 branch / commit hash 到 `session.json` / `manifest.md` / audit；提交失败、非 git 项目或仍脏时停下汇报，不 submit（非 git 项目需用户明确确认豁免后才能继续）
5. 是否 `git push` 按用户指示 / 仓库约定，不属于送审门禁必需步骤

```bash
redapp submit --source thirdAgent <ENV_ARGS> --file "./submit.json" --dry-run --agent
redapp submit --source thirdAgent <ENV_ARGS> --file "./submit.json" --confirm "<PLAN_HASH>" --agent
```

收到用户明确「预览通过，可以送审」后，按确认点合并规则，当轮连续完成：**项目代码提交（git commit）** → 必要的图标/封面上传（dry-run→confirm）→ submit dry-run→confirm → status 回查；中间无需逐条确认。若送审资料（名称/简介/类目/权限/素材）缺失，先一次性集中补齐再继续。

`submit.json` 字段（新建省略 appId；升级已有小工具必须带真实 appId）：

```json
{
  "appId": "<现有 APP_ID，升级时必填>",
  "appName": "小工具名",
  "slogan": "一句话简介",
  "iconFileId": "<ICON_FILE_ID>",
  "coverFileId": "<COVER_FILE_ID>",
  "version": "1.2.8",
  "pkgFileId": "<ZIP_FILE_ID>",
  "md5": "<ZIP_MD5>",
  "categories": ["<CATEGORY_CODE>"],
  "authorizations": []
}
```

前置检查：

- `appName` / `slogan` 非空，JavaScript `.length` 各 ≤14；`categories` 且只能 1 个 code；`authorizations` 按实际功能填写
- `version` 三段整数（无 beta 后缀），升级用未使用过的新版本
- 权限按真实功能选择：
  - 使用相册保存 → `photos`
  - 使用排行榜 `submitScore` → 必须勾选「用户头像和昵称」(`apiCloudStore`)，否则 1005 应隐藏入口降级
  - 不使用相机 / 麦克风 / 定位 → 不勾选对应权限
  - 2026-12-22 权限校验升级后，未勾选权限的调用会被拦截
- AI 内测能力不能通过第三方 Agent 上传；需要 AI 时改手动上传 / 平台加白构建或移除 AI 入口
- `authorizations` 不硬编码空数组；dry-run 前人工核对
- 送审 confirm 前再次核对：预览已通过、**项目代码已提交且工作区无未提交代码改动（记录 branch / commit hash）**，且内容与当前 submit.json / 代码包 / 账号 / 环境 / source 一致；发生变化必须重新预览
- `RESULT_JSON.status=submitted` 才算送审接收成功，记录返回 appId；不宣称审核通过 / 已发布
- 提交后查状态：
  ```bash
  redapp status  --source thirdAgent <ENV_ARGS> --app-id "<APP_ID>" --agent
  redapp history --source thirdAgent <ENV_ARGS> --app-id "<APP_ID>" --agent
  ```

### E. 查看审核状态 / 历史（只读）

- 直接查询并解释 `status` / `auditStatus` / `rejectReason`；无需额外 sign-off
- 未通过 → 展示驳回原因；需要修复时转到工作流 1（升级新版本）
- `submitted` ≠ 审核通过；历史审核通过 ≠ 当前已发布

### F. 修改基础信息（edit）

- `edit` 三项必填：`appName` / `slogan` / `iconFileId`，另需目标 `appId`；任意一项缺失 / `null` / 空串 / 纯空白都会被后端拒绝
- 只改其中一项时，其他两项携带有效的现有值；优先从线上资料 / 历史记录补齐，无法确定时先查清，不猜、不空、不把图片 URL 当 fileId
- `coverFileId` 可选，需要换封面时传新 fileId
- 流程：dry-run → 核对 → confirm：
  ```bash
  redapp edit --source thirdAgent <ENV_ARGS> --file "./edit.json" --dry-run --agent
  redapp edit --source thirdAgent <ENV_ARGS> --file "./edit.json" --confirm "<PLAN_HASH>" --agent
  ```
- 改完用 `status` 核对；更换代码包必须走 submit 新版本

### G. PC 模拟器（本地 dev）

```bash
redapp dev --dir "./dist" <ENV_ARGS> --agent
```

- Node ≥20；首次自动装 `@skillbuilder/miniapp-simulator@0.2.0`
- 不需要发布登录、不接受 `--source` / `--api-base`
- 保留进程并交付实际 URL，结束时 SIGTERM 该进程
- 本地调试 ≠ 送审前手机扫码预览，不能替代 preview QR 门禁

### H. 代码问题回流工作流 1

管理过程中发现需要改代码（审核驳回、预览 Bug、能力更新、版本升级）：
1. 转向 `workflows/convert.md`，带原 appId / 当前版本 / 本地 manifest
2. 按需走委托链路：
   - 需求文档 → `use design-agent`
   - Figma 设计图 → `use figma-agent`
   - 代码变更 → `use code-agent`（目标分支建议 `feat-xhs-tool`）
   - 代码评审 → `use code-review-agent`
3. 重新构建 / 打包 / 审计后回到本流程，从已记录的上传 / 预览步骤继续，不重复询问目标信息

## Step 4 会话管理与记录

- 多步操作维护 `session.json`：放 `output/{task}/`（不落进打包产物）；记录脱敏状态 / planHash / fileId / md5 / previewUrl / appId / version / 当前阶段；不存 token / Cookie / 授权链接原文
- 用户说「继续」时先刷新平台状态对账，不靠记忆重放，不重复上传 / 预览 / 送审
- `in_flight` / `unknown` 先查询对账；不能从日志缺失推断失败；`OUTCOME_UNKNOWN` 不自动重试
- 任务结束交付：当前状态 / appId / version / 已完成阶段 / 记录路径

## Hard Stop

- 登录 / 上传并预览 / 送审 / 编辑必须由用户在本轮显式触发；「上传并预览」「预览通过，可以送审」各自作为一个阶段一次确认，阶段内连续命令自动执行但每条仍需 dry-run 并核对 planHash；单独只说「上传」时不得顺带预览 / 送审
- Token / Cookie / 授权链接原文不入库、不进报告；`.skillhub-upload` 目录已 gitignore
- 不主动装 CLI / npm / 模拟器依赖；安装失败报告，不静默换包名 / 版本线
- 预览通过反馈缺失 → 不确认 submit；`RESULT_JSON.status≠submitted` 不宣称送审成功
- **送审前项目代码未提交 / 仍有未提交代码改动 / 提交失败 → 不 submit confirm**；不把 `output/`、`tmp/`、密钥 / `.env` 提交进项目仓库；commit 后改代码必须重新构建/打包/预览
- 所有 dry-run 未通过先修；`planHash` 变化不得复用；用户确认按阶段合并，但任何 dry-run 不一致 / 报错 / 缺项都要停下汇报
- HTTP 200 ≠ 业务成功，以 `RESULT_JSON` 内业务 code 为准
- `submitted` 只代表接收送审，不等于审核通过 / 发布成功
- 使用 `submitScore` 但未勾选头像昵称授权 → 不送审；先隐藏入口或改无排行版本；2026-12-22 权限校验升级前检查发布配置
- 使用内测 AI 能力的构建 → 不走第三方 Agent 上传；改手动上传 / 加白构建，或移除 AI 入口
- 素材字段上限 / 比例 / 名称简介 14 字 / 1:1 / 3:4 / zip 白名单都是 Agent 前置检查，dry-run 不代劳

## 修改记录

- 2026-12-17 重构为「让Agent帮我管理小工具」：新增先查询当前发布情况的状态看板 + 按状态询问用户动作；按需引导依赖；素材复用 / 缺失处理；代码问题回流工作流 1；保留全部 redapp-cli 安全门禁
- 2026-12-18 增补：Windows 工具链（`scripts/xhs-tool.mjs` + `references/windows-tooling.md`）；预览反馈迭代闭环（Figma 先行 / 新 QR 文件名 / 旧预览作废）；预览期 1005 权限说明与 `enabled`/`unavailable` 分离；通用体验规范 `references/xhs-ui-patterns.md`

- 2026-12-24 确认点合并：「上传并预览」一次确认完成上传+预览二维码；「预览通过，可以送审」一次确认完成素材上传+送审+状态回查；内部仍逐条 dry-run 核对 planHash；单独「上传」仍只交付上传回执
- 2026-12-24 送审前项目代码提交门禁：收到「预览通过，可以送审」后先提交项目代码（git commit，记录 branch / commit hash，工作区无未提交代码改动且 zip 对应提交版本），再执行素材上传 / submit / 状态回查；commit 后改代码需重新打包预览；仅 edit 不涉及
