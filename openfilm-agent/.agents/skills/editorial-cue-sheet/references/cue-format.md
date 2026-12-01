# 触发词文件格式

项目根的 `film.html` 为时间线真值。每组旁白指定文件中的 `audio` clip ID 和对应 `iframe` clip ID。画面 clip 用有限的 `#t=起点,终点`。每条字幕有媒体原始毫秒级时钟上的终点和若干词块，词块格式为 `[起点毫秒, 显示文字, 可选触发词ID]`。相邻词块连起来就是字幕，英文词之间的空格写在相应词块里。

```json
{
  "clips": [
    {
      "voice": "vo-05",
      "scene": "scene-05",
      "captions": [
        {
          "endMs": 8280,
          "words": [[6200, "超过 "], [6760, "272,000 词元", "context-limit"]]
        }
      ]
    }
  ]
}
```

场景把关键文字绑定到同一触发词，例如 `<strong data-cue="context-limit">272,000</strong>`。加载 `narration-cues.js` 后用 `window.narrationCues[element.dataset.cue]` 取页内秒数。每个触发词可以绑定到对应场景里的多个元素。

从仓库根生成字幕与出字时间，验收时加 `--check`。

```bash
node openfilm-agent/scripts/compile-narration-cues.mjs output/<film>
node openfilm-agent/scripts/compile-narration-cues.mjs output/<film> --check
node openfilm-agent/scripts/check-vtt.mjs output/<film>/assets/audio/vo
```

换 VO 时从新录音重建词块时间。调整时间线或剪入点后重跑编译。只检查一致性时使用 `--check`，它发现旧产物会退出非零。Studio 的字幕样式、画面时间线和人的编辑以现有工作流保护。词级与短语级字幕混排时，单词块字幕可能产生合法的短语级提示。
