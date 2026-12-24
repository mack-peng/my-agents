# 改片（定向修改已有影片）

适用：用户对已有影片做定向修改（使用入口菜单 3）。红线同 AGENTS.md「人机协作规则」。

## 流程

1. **打开在场**：从工作台根运行 `openfilm open output/<film-name>` — 让用户在 Studio 里实时看到修改过程，不从临时目录启动 Studio
2. **先读后改**：先读工程根 `AGENTS.md`、`task.md`（若有），以其中的生效版本和下一步定位 `film.html` + 涉及页面 + 相关 VTT + `preproduction/`；不能从旧聊天猜取舍。人在 Studio 可能已经改过——`overrides` 与 `locked` 轨道是人的修改，**原样保留**。Studio 0.5.8 的画面稳定、模糊填充、颜色标签、美颜预设、吸附切割、多音轨视频、链接文件夹、HEIC、GPU 导出等属于人的后期修改，agent 不重做、不覆盖；涉及这些效果时优先请用户在 Studio 调整
3. **只改意图内**：不顺手重构、不动无关镜头。**改文案/叙事时先改 `preproduction/script.md`（或给出改后段落），按 `references/script-review.md` 独立审稿通过后再请用户确认完整文本**，确认后再改页面与 VTT；纯视觉/动效改动不需要文本确认。
4. **`openfilm film look` 复验**：影片目录内跑，确定性 + 报错干净才算完（caption track 会画出，但字幕仍另抽帧）；有 `task.md` 时即时记录检查结果，人工确认后才标「已确认」并推进受控阶段
5. **默认不导出**：交付 = Studio 预览 + 改动说明；仅用户当次明确要求时 agent 执行（`openfilm film render`；caption track 随片，旧版字幕加 `--subtitles`）

用 [`editorial-cue-sheet`](../.agents/skills/editorial-cue-sheet/SKILL.md) 处理「段落接不上、首尾脱节、字幕与画面错位」。已有 `preproduction/narration-cues.json` 的工程，在修改 VO、时间线或触发词后重编，再用 Studio 对照实际字幕和画面。

**任何口播文字、音色或语速变更都要检查整条依赖链**：受影响的 VO → 响度与实测时长 → 词级 VTT → cue 编译 → `film.html` 时间线与页面触发 → `openfilm film look` → Studio 字幕画面目检。仅改字幕错字且不改时间时，可只校正 VTT 并复验字幕；不把旧 cue 或旧画面时刻带进新版。

## 常见改片任务 → 做法

- **文案 / 数字**：先改 `preproduction/script.md`（或给出改后段落）并按 `references/script-review.md` 审稿，再请用户确认文本；确认后再改页面 DOM 与 VTT。事实与数字不改；Studio 改元素不是像素——保持元素可编辑，改完检查排版是否仍成立
- **配色 / 字体**：改页面 `<style>` 里的颜色变量；品牌色集中在公共处，方便统一换
- **节奏**：改页面动效的时间参数（`frame(t)` 里的起点/时长/缓动），或 film.html 的 `at` / `#t=` / `speed`
- **换素材**：新文件拷贝进 `assets/`，改 `src` 引用（保持 `#t=` 语义不变则时机不乱）；旧素材确认无人用再删
- **换音色 / 重生成配音**：音色统一变更需重录全部 TTS clip，局部口播变更只重录受影响的 clip；旧转写/字幕随之失效。按上文依赖链重建，VO 时长变了就回填 `at`/`duration`、检查 `speed` 与相邻镜头，不硬凑旧时长；混音按 `references/audio-subtitles.md` 的基线验收。
- **加 / 改字幕**：每条配音旁放同名 `.vtt`；ASR 只取时间，文字按口播稿校正；改 `speed` 字幕后随，换音频/音色要重做 VTT；竖屏字幕基线见 `references/audio-subtitles.md`（**数值以该文件为准，勿凭记忆写**），压住正文/下一章/结尾大字时经 **Studio UI/API** 调位置（禁止文本编辑器改 `.openfilm/subtitles.json`）；0.5.8 caption track 的样式以 `captions/*.vtt` 的 STYLE/REGION 为准，改完 `.openfilm/subtitles.json` 后须同步 VTT；默认不由 agent `film render`
- **加 / 删镜头**：一镜一页。删除是**全链操作**（实测教训）：film.html 移除 clip + 删页面文件 + 删对应音频 clip 与 `.vtt` + 前后 `at` 链整体重排 + 总时长重标，一次做完再 `openfilm film look`；镜号文件名允许不连续（scene-4 直接跟在 scene-2 后没问题），**不为了好看批量改名**（引用易断）。加/删 ≥2 镜走「结构性改动」
- **横竖互转**：新建竖/横工程，页面**版面重排**（字号、留白、构图按新版面重新设计），不是整体缩放

## 结构性改动（先方案后动手）

以下属于重建级，不能"顺手改"：**横竖互转、加/删 ≥2 镜、换片型风格、重排叙事顺序**——先做 **structure diagnosis**（三问，见 `references/preproduction.md`）：片子的 promise 还成立吗？逐 beat 哪里断了/重复了？cut list 该砍哪几拍？结论写给用户确认；涉及文案/叙事时先按闸门 3 出脚本文本并确认，再按 `workflows/build-film.md` 声明的确认点执行（对齐 AGENTS.md「编排纪律」）。

## 红线

- ❌ 不重编码媒体（裁只改 `#t=`、快慢只改 `speed`）
- ❌ 脚本未经内部审稿就让用户确认；改文案未确认文本就直接改页面/VTT
- ❌ 不碰 `locked` 轨道；不清 `overrides`
- ❌ 不跳过 `openfilm film look`；默认不导出（仅用户当次明确要求时执行），不自动烧录导出
- ❌ 改完不做交付说明（改了什么、哪里可再改）
