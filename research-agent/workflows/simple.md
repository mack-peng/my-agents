# 简单搜索流程

单轮 Google 搜索 → 抓取前几篇 → LLM 整理。适合快速查一个事实、定义、数据或列表。

## 触发条件
- 用户说 "查一下/搜一下/快速搜索" + 具体关键词
- 明显不需要多轮分析的简单问题
- 用户给了一个很具体的搜索词

## 执行流程

执行方由 `USE_FIRECRAWL` 配置控制。**不直接调用底层 CLI**：先 read 对应 agent 的 AGENTS.md，按其快捷命令执行。

### Firecrawl 模式（`USE_FIRECRAWL=true`）

#### Step 1: 搜索+抓取
委托 firecrawl-agent：read `firecrawl-agent/AGENTS.md`，按「Search（网页搜索）」快捷命令一条完成搜索 + 抓取全文（带 `--scrape --scrape-formats markdown`，`--limit 5`，`--json`）。**结果解析统一用 `jq`，禁止手写 python 脚本**（大输出用 `-o <文件>` 落盘再解析，如 `jq -r '.data.web[] | "\(.title) | \(.url) | md=\(.markdown // "" | length)"' <file>`）。正文为空的条目用 webfetch 兜底抓取。

#### Step 1.5: Google News 补充（仅新闻/时效类查询）

判断：关键词含 最新/动态/发布/新闻/今日/本周/本月/融资/收购/release/latest/news 等，或用户明确问“最近/最新”。

```bash
mkdir -p "$TMP_DIR/<slug>"
node firecrawl-agent/scripts/google-news.mjs "<关键词>" --days 7 --limit 5 --json -o "$TMP_DIR/<slug>/gnews.json"
jq -r '.googleNews[] | "\(.title) | \(.source) | \(.publishedAt) | \(.url)"' "$TMP_DIR/<slug>/gnews.json"
```

- 将 Google News 结果作为补充来源，优先补足最近几天的动态；与 firecrawl 结果重复的条目跳过
- Google News 的 `url` 是跳转链接；正文用 `firecrawl search "<title> <source>"` 或 webfetch 尝试，抓不到时用 title/source/snippet + Google News URL 引用
- 非新闻类查询跳过这一步

#### Step 2: 整理
- LLM 根据返回的 markdown 正文直接回答；有 Google News 结果时合并最近动态，但不要把 snippet 当作全文
- 格式：简洁直接，引用来源
- 如果信息不够，主动提示用户是否需要深度调研

---

### 浏览器模式（`USE_FIRECRAWL=false`，默认）

#### Step 1: 搜索
委托 browser-agent：read `browser-agent/AGENTS.md`，按其工作流打开 Google、输入关键词、执行搜索并 snapshot 结果列表。

#### Step 2: 提取
从 snapshot 中提取前 3-5 条结果的标题、URL、摘要。

#### Step 3: 抓取
用 webfetch 逐个抓取感兴趣的结果（webfetch 不可用时委托 browser-agent goto + snapshot 兜底）。

#### Step 4: 整理
- LLM 根据抓取内容回答用户问题
- 格式：简洁直接，引用来源
- 如果信息不够，主动提示用户是否需要深度调研

## 输出
简要回答 + 来源链接，不生成完整报告。
