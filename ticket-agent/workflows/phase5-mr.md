# Phase 5: 提交 MR

根据变更类型分发到对应的 MR 流程。
按需先读 `gitlab-agent/AGENTS.md`，在当前会话执行对应子流程，不使用 Task 工具。

## 变更类型判断

| 修改文件在 | 流程 |
|-----------|------|
| 仅在 `$BOBKAT_PATH` | `phase5-mr-bobcat.md` |
| 仅在 `$COMPONENT_KIT_PATH` | `phase5-mr-component-kit.md`（覆盖 Phase 5 + Phase 5b） |
| 两个仓库都有 | 先执行 `phase5-mr-component-kit.md`（Phase 5 component-kit MR），review 通过后再执行其中 Phase 5b（bobcat 依赖 MR） |

## Reviewer 列表

两个项目共用同一 reviewer 列表：

| Username |
|----------|
| `@chaipengrong` |
| `@walter.huang` |
| `@lixiang.ding` |

> 创建 MR 前必须询问用户选择 reviewer。

当前环境的 `glab` 不能实际指派 Reviewer：SI-925 MR !34015 创建时传入 `--reviewer`，MR 仍未设置 Reviewer。所选用户名只写入 MR 描述；创建时不传 `--reviewer`，也不再通过 `glab mr update` / API 重试指派或反复核验。告知用户在 GitLab 页面手动指派；**正文提及 Reviewer 不等于已指派**。

## 子流程

- **Bobcat-only MR**：见 `phase5-mr-bobcat.md`
- **Component-kit MR + 生产 tag + Bobcat 依赖 MR**：见 `phase5-mr-component-kit.md`
