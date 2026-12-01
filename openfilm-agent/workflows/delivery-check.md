# 交付检查（look 干净之后、交付之前）

适用：任何影片交付（菜单 6「检查 / 交付」、`build-film.md` / `from-doc.md` 的后期验收、`edit-film.md` 收尾）。检查项与交付说明模板只在这里写一次，各 workflow 指向本文件。

## 前置（不满足不进入）

- 影片目录内 `openfilm look` 已跑到干净（确定性 + 报错 + 响度）
- `node openfilm-agent/scripts/probe-safe-area.mjs output/<film-dir> --overlap --strict` 无越界、无成对重叠（或已向用户说明豁免理由）

## 检查清单（逐项过，不凭印象）

1. **Story QA**：对照镜头表逐拍过（`references/preproduction.md`「Story QA」）
   - 有口播片检查 `preproduction/script-review.md` 最新一轮为 **PASS**，所记脚本版本与用户确认的 `preproduction/script.md` 一致；口播和字幕显示稿与该版本一致。文本后来改变时，回到审稿与确认，再重录并重建时间。
   - 口播新闻和技术讲解再检查 [`editorial-cue-sheet`](../.agents/skills/editorial-cue-sheet/SKILL.md) 的段落衔接与首尾承诺。静音看画面能说清主题，开声时每个关键数字或动作有对应触发词。
2. **手机可读**：缩到 390px 宽看一遍（字够大、不贴边、一屏一信息）
3. **字幕与事实对时**：有旁白时先运行 `node openfilm-agent/scripts/check-vtt.mjs output/<film-dir>/assets/audio/vo`；有 `preproduction/narration-cues.json` 时再运行 `node openfilm-agent/scripts/compile-narration-cues.mjs output/<film-dir> --check`。脚本通过只说明时间格式和锚点可解析，仍需用确认稿核对字幕文字。
   - 通过 Studio 看带字幕画面：基础四帧（开头 / 首个内容镜 / 密集信息镜 / 结尾），再抽关键数字、许可、命令的触发前/后；互斥事实换页时抽切换前/中/后。逐帧核对口播、屏幕字、模型归属、字幕样式和背景连续性；`look` 不校验字幕层。
   - 只读核对当前 Studio 字幕样式与本期 `recipe.md` 的 y、字号、半透明 box；调整经 Studio UI/API，见 `references/audio-subtitles.md`。
4. **配音与混音**：记录试音选定的 voice / speed、预计与实测总时长，以及 `look` 输出的 integrated LUFS / true peak；时长明显漂移按 `references/audio-subtitles.md` 先处理，再交付。
5. **封面与发布文案**：按 `workflows/publish-kit.md`（小红书默认 3:4）
6. **TODO 清零**：镜头表转的 TODO 清单 `[ ]` / `[~]` 全部处理完（`[x]` 带结果）
7. **目录卫生**：`assets/` 只留影片用到的媒体；`.film/qa` 等中间产物删除；不写 Desktop / Downloads

## 交付说明模板

- 构思与贴题理由（一两句）
- 成片：Studio 预览（工程路径）；**默认不导出**——导出由用户在 Studio 操作，带字幕走「烧录字幕」，`render` 不含字幕
- 前期产物：`preproduction/script.md`（已确认脚本文本）+ `shotlist.md`（制作计划）；用户改文案先改 script.md 并重走文本确认（轻量模式为 `plan.md`）
- Story QA 结果（逐拍过的结果，不凭印象）
- 每个数字 / 事实的来源
- 字幕：VTT/cue 检查结果、基础四帧和关键事实切换抽帧结果、样式现值
- 配音与混音：voice / speed、预计与实测时长、integrated LUFS / true peak 与基线比对
- 封面 / 发布文案：路径 + 标题 / 正文 / 标签（如做了）
- 可改点：哪些文字 / 数字在页面里可直接改
- 用户下一步能提供什么（logo / 真实截图 / 定稿文案）
