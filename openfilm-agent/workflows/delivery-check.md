# 交付检查（look 干净之后、交付之前）

适用：任何影片交付（菜单 6「检查 / 交付」、`build-film.md` / `from-doc.md` 的后期验收、`edit-film.md` 收尾）。检查项与交付说明模板只在这里写一次，各 workflow 指向本文件。

## 前置（不满足不进入）

- 影片目录内 `openfilm film look` 已跑到干净（确定性 + 报错 + 响度）
- `node openfilm-agent/scripts/probe-safe-area.mjs output/<film-dir> --overlap --strict` 无越界、无成对重叠（或已向用户说明豁免理由）
- 工程根有 `task.md` 时，核对其生效脚本、人工确认状态和下一步与实际文件一致；待确认内容不能写成已完成

## 检查清单（逐项过，不凭印象）

1. **Story QA**：对照镜头表逐拍过（`references/preproduction.md`「Story QA」）
   - **新闻简讯体**另查：导语有刊名期次 + 5W；8 条动态每条以厂商/模型为主语、一事一报；无第二人称/评论腔/“本周无发布”行；默认无片内来源行（来源在 `publish.md`/交付说明）
   - 有口播片检查 `preproduction/script-review.md` 最新一轮为 **PASS**，所记脚本版本与用户确认的 `preproduction/script.md` 一致；口播和字幕显示稿与该版本一致。文本后来改变时，回到审稿与确认，再重录并重建时间。
   - 口播新闻和技术讲解再检查 [`editorial-cue-sheet`](../.agents/skills/editorial-cue-sheet/SKILL.md) 的段落衔接与首尾承诺。静音看画面能说清主题，开声时每个关键数字或动作有对应触发词。
2. **手机可读**：缩到 390px 宽看一遍（字够大、不贴边、一屏一信息）
3. **运动与切镜**：按 `references/visual-qa.md` 的运动目检逐镜抽关键 cue 的触发前、运动中、完成后及相邻切镜；核对线条、连线锚点、遮挡和末帧交接，并在 390px 下复看。默认五点探针与全片接触表不能代替这些时刻。
4. **字幕与事实对时**：有旁白时先运行 `node openfilm-agent/scripts/check-vtt.mjs output/<film-dir>/assets/audio/vo`；有 `preproduction/narration-cues.json` 时再运行 `node openfilm-agent/scripts/compile-narration-cues.mjs output/<film-dir> --check`。脚本通过只说明时间格式和锚点可解析，仍需用确认稿核对字幕文字。
   - 通过 Studio 看带字幕画面：基础四帧（开头 / 首个内容镜 / 密集信息镜 / 结尾），再抽关键数字、许可、命令的触发前/后；互斥事实换页时抽切换前/中/后。逐帧核对口播、屏幕字、模型归属、字幕样式和背景连续性；`film look` 会画出 caption track，但仍以带字幕抽帧为准。
   - 只读核对当前 Studio 字幕样式与本期 `recipe.md` 的 y、字号、半透明 box；调整经 Studio UI/API，见 `references/audio-subtitles.md`。
5. **配音与混音**：记录试音选定的 voice / speed、预计与实测总时长，以及 `look` 输出的 integrated LUFS / true peak；时长明显漂移按 `references/audio-subtitles.md` 先处理，再交付。
6. **封面与发布文案**：按 `workflows/publish-kit.md`（小红书默认 3:4）；用户明确要求时可用 Studio「从视频选一帧」做封面；发布时标记随片，>1GB 成片自动压缩上传
7. **TODO 清零**：镜头表转的 TODO 清单 `[ ]` / `[~]` 全部处理完（`[x]` 带结果）
8. **目录与版本卫生**：`assets/` 只留影片用到的媒体；`.openfilm/qa` 等中间产物删除；旧脚本/视觉说明标为历史或归档，当前 `task.md`、`script.md`、镜头表与实际页面相符；不写 Desktop / Downloads

检查项有未完成的，在 `delivery.md` 和交付消息里逐项标「待验」及下一步；`look` 通过只代表画面、声音等自动检查通过，不代表字幕画面或导出成片已通过。

## 导出故障恢复

- 导出前使用当前 Studio 链接，核对工程路径与导出模式：CLI `openfilm film render` 整片默认写工程根 `<film-name>.mp4`，新项目 caption track 随片；旧版无 caption track 项目加 `--subtitles`；Studio 导出以任务结果路径记录。默认由用户在 Studio 导出，仅当次明确要求 agent 导出时执行。
- 导出失败或中断时，先在 Studio 导出列表点「继续导出」从停下的位置续传，或选「重新导出」；0.5.8 遇崩溃/内存不足会自动从已完成部分续传，不必整片重跑。只有列表无续传项时才按下面的故障流程处理。
- 若导出报 `ENOENT ... uv_cwd`，先读取 `~/.openfilm/run.json` 的活跃 PID（不要回显 `key`），用 `lsof -a -p <pid> -d cwd` 核对 Studio 工作目录；若目录已被清理，影片素材通常无需重做。不要只重建同名 `tmp/`，也不要盲杀所有 Studio 进程。
- 在确认没有正在运行的导出后，从长期保留的**工作台根**用本地 fork `studio/client.mjs` 的 `ensureStudio(...,{fresh:true})` 空闲重启；先把 `OPENFILM_FORK_DIR` 设为当前机器上的 OpenFilm fork 绝对路径：

  ```bash
  export OPENFILM_FORK_DIR="/absolute/path/to/openfilm"
  node --input-type=module -e 'const {ensureStudio} = await import(process.env.OPENFILM_FORK_DIR + "/packages/openfilm/studio/client.mjs"); await ensureStudio(console.log, {fresh:true})'
  OPENFILM_NO_BROWSER=1 openfilm open output/<film-name>
  ```

  核对新 Studio 的 cwd 与健康状态，把新链接交给用户重试；端口可能变化。不要执行 `openfilm update` 或在未获授权时替用户触发导出。

## 交付说明模板

- 构思与贴题理由（一两句）
- 状态：工程可预览 / 字幕画面已验或待验 / 成片已导出或待导出；未完成项写明下一步，不以脚本或 `look` 的 PASS 代替成片验收
- 工程：`/Users/mack/Agents/output/<film-name>/`（入口 `film.html`）；有项目 `AGENTS.md` / `task.md` 时给出其路径与当前阶段；当次交付附可用 Studio 链接，不把链接中的 key 固化到工程文档
- 成片：若已导出，给实际 MP4 路径、画幅与是否含字幕；若未导出，写「待用户在 Studio 导出」。CLI 整片 `film render` 默认写工程根 `<film-name>.mp4`，Studio 导出以任务结果路径为准
- 前期产物：`preproduction/script.md`（已确认脚本文本）+ `shotlist.md`（制作计划）；用户改文案先改 script.md 并重走文本确认（轻量模式为 `plan.md`）
- Story QA 结果（逐拍过的结果，不凭印象）
- 每个数字 / 事实的来源
- 字幕：VTT/cue 检查结果、基础四帧和关键事实切换抽帧结果、样式现值
- 配音与混音：voice / speed、预计与实测时长、integrated LUFS / true peak 与基线比对
- 封面 / 发布文案：路径 + 标题 / 正文 / 标签（如做了）
- 可改点：哪些文字 / 数字在页面里可直接改
- 用户下一步能提供什么（logo / 真实截图 / 定稿文案）
