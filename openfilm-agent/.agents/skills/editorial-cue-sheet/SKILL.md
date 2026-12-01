---
name: editorial-cue-sheet
description: 用于 OpenFilm 有口播的调研周刊、技术讲解和资料改编短片。检查主线与场间衔接，把画面提示绑定到实录触发词，并使用同一份词级时间生成 WebVTT 和可验证的出字时间。
---

# 有旁白影片的编排与对时

1. **先审核故事。** 用 `technical-video-script` 检查首尾承诺是否兑现、相邻段之间是否缺一句因果、屏幕与口播是否重复传递同一信息。用 `scripting-and-storyboarding` 写镜头任务。重剪时优先在当前约定的主线和事实内调整。
2. **把可读性写进分镜。** 每个关键节拍记录口播原句、画面证据、屏幕短字、触发词。用 [剪辑节奏](references/pacing-and-cuts.md) 判断何时需要停留，用 [图文与字幕](references/graphics-and-text.md) 判断图文是否承担独立信息。英语阅读速度、平台响度和软件建议按题材与 OpenFilm 基线取舍。
3. **用实录生成字幕和出字。** 录完后取实际词级时间，校正专名、数字和断句，填写 `preproduction/narration-cues.json`。字幕中的词块可指定一个触发词 ID，场景元素用同名 `data-cue`。运行仓库内 `compile-narration-cues.mjs`，并让页面在 `scene.js` 之前加载生成的 `narration-cues.js`。
4. **改动后用同一份时间重算。** 按 `film.html` 的剪入点、速度和起点编译。拿 Studio 的当前字幕与关键画面逐拍比较，抽查型号、门槛、金额及结尾。复查静音能否看懂，开声时是否自然。对多画面同时播放等复杂剪辑仍按项目的实际轨道复核。

输入与命令见 [触发词文件格式](references/cue-format.md)。图文和剪辑节奏来自 [editing-videos](https://github.com/kmilo93sd/agent-video-editor/tree/main/skills/editing-videos)，保留了 MIT 许可。共用词级时间基准参考 [html-explainer-video](https://github.com/MengTo/Skills/blob/main/agent-skills/media/html-explainer-video/SKILL.md)。
