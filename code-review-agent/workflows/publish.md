# 发布阶段（Publish，可选）

**这条工作流是什么**：把本地评审报告的结论与发现发布到 PR / MR 评论（GitHub / GitLab）。**默认不发布**——评审默认只产出本地报告。

**哪几步停下来等你**：发布前必须获得用户显式确认。Round 2+ 对已复核为 `Fixed` / `Obsolete` 的 discussion 执行 resolve 属增量流程，按下方「修复后关闭讨论」直接执行并汇报，不需要再次确认。

---

## 发布门禁（全部满足才发布）

1. 本地报告已存在
2. 用户明确要求发布评论
3. agent 已重读将要发布的确切评论内容
4. 每条评论包含问题简述 + 作者可复核的关键证据
5. 评论不暴露 token、私有配置、无关本地路径，不把推测当作事实
6. 每条评论满足发现准入。与当前变更和验收无关的存量问题默认不发布。`Needs confirmation` 如需发布，写成针对具体证据的核验请求，不列入合并阻塞。

默认 review 阶段不发布任何内容。

---

## 发布模式

**默认必须使用行级评论（inline code-line comment）**：每条 issue 落在对应的新增行/变更行上，便于作者就地查看与回复。只有以下情况才允许降级为 summary note：

- 行映射不可靠（跨文件汇总、删除行无法定位、生成文件等）
- 平台不支持行级 discussion，或行级 API 连续失败

禁止用一条 summary note 代替本可定位到代码行的 issue。行级评论必须含：

- stance + issue 摘要
- 范围证据（关联变更或验收条款、基线与当前行为的差异或验收缺口）
- 可复核证据（触发条件、代码路径和行号等）
- 影响与建议动作（不明显时）

### GitLab 行级 discussion payload

```json
{
  "body": "<comment>",
  "position": {
    "position_type": "text",
    "base_sha": "<diff_refs.base_sha>",
    "start_sha": "<diff_refs.start_sha>",
    "head_sha": "<diff_refs.head_sha>",
    "new_path": "<file>",
    "new_line": 123
  }
}
```

- `new_line` 使用 head 版本的行号，且必须是 diff 中新增/变更的行；删除行用 `old_line`。
- SHA 必须取 MR 当前 `diff_refs`（`glab api projects/:id/merge_requests/:iid | jq .diff_refs`）；head 变更后旧行号可能失效，发布前重新核对。
- 发布后用 API 或 `glab mr view` 复核评论是否落在预期行；失败则按上文的降级规则处理，并在 `review.md` 记录失败项。

**Summary note** 仅在降级时使用，且正文必须引用 `file:line` 并说明为何无法行级定位。

---

## 平台适配

| 平台 | 方式 |
|------|------|
| GitHub PR | 委托 github-agent：行级用 `gh api -X POST repos/:owner/:repo/pulls/:n/comments`（`commit_id` / `path` / `line` / `side`）；失败再降级 `gh pr comment` |
| GitLab MR | 委托 gitlab-agent：行级用 `POST /projects/:id/merge_requests/:iid/discussions`（`position` 见上）；失败再降级 `glab mr note` |
| Gitee PR | 委托 gitee-agent：行级用 `gitee-cli pr comment <n> --path <file> --line <new-line>`；resolve 用 `gitee-cli pr resolve <comment-id>`（旧版本用 raw API `gitee-cli api PUT /repos/<owner>/<repo>/pulls/comments/<comment-id>/resolve`） |

---

## 评论结构（建议）

```md
### ISSUE-xxx - P1/P2/P3 - <标题>

- Stance: [must] / [recommend] / [non-blocking]
- Evidence: <spec/design 引用 + 代码路径:行号>
- Impact:
- Recommendation:
```

---

## 发布后

- 在 `review.md` 的「发布计划」节回填已发布内容与失败项
- 在 `issue-registry.md` 对应 issue 详情记录 discussion id / note id / `path:line`（供 Round 2+ 关闭）；模板见 `templates/review-artifacts.md`
- 发布评论后保留 issue-registry 状态。收到新版本或可复核的新证据后按 `workflows/review-phases.md` 的 round delta 更新。

## 修复后关闭讨论（Round 2+）

**触发**：增量复核确认 issue 状态变为 `Fixed` 或 `Obsolete`，且有本 agent 发布的行内 discussion。作者提供可核验的新证据时，即使没有新 commit，也可复核并关闭不再适用的讨论。

**门禁**：

1. 已在当前 head 核实修复或不适用的依据（代码 / 测试 / 复现 / 基线对照），并记录结论
2. `issue-registry.md` 能映射到 discussion id（发布时记录；缺失时按 note id / body 反查）
3. 只 resolve `Fixed` / `Obsolete`；`Open` / `Needs confirmation` 保持 unresolved
4. 只处理本 agent 发布、且仍存在的行内 discussion；summary note 不适用

**关闭命令（GitLab）**：

```bash
glab api --method PUT "projects/<url-encoded-path>/merge_requests/<iid>/discussions/<discussion_id>?resolved=true"
```

**关闭命令（Gitee）**：

```bash
gitee-cli pr resolve <comment-id>
# 旧版本 CLI 兜底：
gitee-cli api PUT /repos/<owner>/<repo>/pulls/comments/<comment-id>/resolve --json
```

发布后复核 `resolved: true`（GitLab `GET .../discussions`；Gitee `GET /repos/<owner>/<repo>/pulls/<number>/comments --query resolved=true --query per_page=100 --json`）。GitHub PR 对应 GraphQL `resolveReviewThread`（thread id 从 `reviewThreads` 取）；Gitee API v5 支持 resolve/unresolve（CLI 提供 `pr resolve` / `pr unresolve`，旧版本用 raw `api`）。resolve 失败按下方失败处理记录。

**失败处理**：403 / outdated / discussion 已删除 → 在 `review.md`「发布计划」记录未关闭的 discussion id 与原因，不假装已关闭；必要时用普通 note 说明。若行已失效但仍需回复，按 summary 降级规则处理。

**回填**：在 `review.md`「发布计划」与 `review-round-delta.md` 的 Discussion Delta 记录 resolved / unresolved ids；`resolve` 不等于修复，issue 状态仍以 `issue-registry.md` 为准。
