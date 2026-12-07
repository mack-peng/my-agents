#!/usr/bin/env node

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function usage() {
  console.log(`Google News RSS search (no API key)

Usage:
  node google-news.mjs "<query>" [options]

Options:
  -n, --limit <n>      Max items (1-100, default 10)
  --lang <hl>          Google News language (default zh-CN)
  --region <gl>        Google News region (default CN)
  --ceid <id>          Override ceid (default derived from lang/region)
  --days <n>           Append Google News "when:<n>d" time filter
  --json               JSON output
  --web                Also query Firecrawl /v2/search and merge
  --api-url <url>      Firecrawl API base (default FIRECRAWL_API_URL or http://127.0.0.1:8910)
  --timeout <ms>       Request timeout (default 20000)
  -o, --output <path>  Write output to a file
  -h, --help           Show this help

Examples:
  node google-news.mjs "AI 最新动态" --limit 10
  node google-news.mjs "AI" --days 7 --limit 10
  node google-news.mjs "OpenAI" --lang en-US --region US --json
  node google-news.mjs "AI" --web --json
`);
}

function decodeEntities(input) {
  return String(input).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(hex ? entity.slice(2) : entity.slice(1), hex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function stripTags(input) {
  return decodeEntities(
    String(input)
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(xml, tag) {
  const match = xml.match(
    new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"),
  );
  return match ? decodeEntities(match[1]).trim() : "";
}

function parseRss(xml) {
  const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  const seen = new Set();
  const items = [];

  for (const [, block] of blocks) {
    let title = stripTags(extractTag(block, "title"));
    const url = stripTags(extractTag(block, "link"));
    let description = stripTags(extractTag(block, "description"));
    const rawDate = stripTags(extractTag(block, "pubDate"));
    const sourceMatch = block.match(/<source([^>]*)>([\s\S]*?)<\/source>/i);
    const source = sourceMatch ? stripTags(sourceMatch[2]) : "";
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -source.length - 3).trim();
    }
    if (description === title) description = "";
    if (title && description.startsWith(`${title} `)) {
      description = description.slice(title.length).trim();
    }
    if (source && description.endsWith(` ${source}`)) {
      description = description.slice(0, -source.length).trim();
    }
    if (description === source) description = "";
    const sourceUrl = sourceMatch
      ? sourceMatch[1].match(/url="([^"]*)"/i)?.[1] ?? ""
      : "";
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.valueOf())
        ? parsedDate.toISOString()
        : rawDate;

    const key = url || title;
    if (!key || seen.has(key)) continue;
    seen.add(key);

    items.push({
      title,
      url,
      description: description.slice(0, 400),
      publishedAt,
      source,
      sourceUrl: decodeEntities(sourceUrl),
    });
  }

  return items;
}

function deriveCeid(lang, region) {
  const parts = lang.toLowerCase().split("-");
  let language = parts[0];
  if (language === "zh") {
    language = parts[1] === "tw" || parts[1] === "hk" ? "zh-Hant" : "zh-Hans";
  }
  return `${region.toUpperCase()}:${language}`;
}

async function googleNewsSearch({ query, limit, lang, region, ceid, timeout }) {
  const params = new URLSearchParams({
    q: query,
    hl: lang,
    gl: region,
    ceid,
  });
  const url = `https://news.google.com/rss/search?${params.toString()}`;
  const response = await fetch(url, {
    headers: {
      "User-Agent": UA,
      "Accept-Language": `${lang},en;q=0.8`,
    },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    throw new Error(`Google News RSS HTTP ${response.status}`);
  }
  const xml = await response.text();
  if (!/<rss[\s>]/i.test(xml)) {
    throw new Error("Google News RSS returned a non-RSS response");
  }
  return parseRss(xml).slice(0, limit);
}

async function firecrawlSearch({ apiUrl, query, limit, timeout }) {
  const base = apiUrl.replace(/\/+$/, "");
  const response = await fetch(`${base}/v2/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, limit }),
    signal: AbortSignal.timeout(Math.max(timeout, 60000)),
  });
  if (!response.ok) {
    throw new Error(`Firecrawl search HTTP ${response.status}`);
  }
  const payload = await response.json();
  return (payload?.data?.web ?? []).slice(0, limit).map((item) => ({
    title: item.title ?? "",
    url: item.url ?? "",
    description: item.description ?? "",
    source: "firecrawl-search",
    sourceUrl: "",
    publishedAt: "",
  }));
}

function formatText(result) {
  const lines = [];
  lines.push(`Google News · ${result.query} · ${result.count} 条`);
  result.googleNews.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.title}`);
    lines.push(`   ${[item.source, item.publishedAt].filter(Boolean).join(" · ")}`);
    if (item.description) lines.push(`   ${item.description}`);
    lines.push(`   ${item.url}`);
  });
  if (result.web) {
    lines.push("");
    lines.push(`Firecrawl Web · ${result.web.length} 条`);
    result.web.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.title}`);
      if (item.description) lines.push(`   ${item.description}`);
      lines.push(`   ${item.url}`);
    });
  }
  return lines.join("\n");
}

function parseArgs(argv) {
  const options = {
    limit: 10,
    lang: "zh-CN",
    region: "CN",
    ceid: null,
    days: null,
    json: false,
    web: false,
    apiUrl: process.env.FIRECRAWL_API_URL || "http://127.0.0.1:8910",
    timeout: 20000,
    output: null,
    query: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      usage();
      process.exit(0);
    } else if (arg === "-n" || arg === "--limit") {
      options.limit = Number.parseInt(argv[++i], 10);
    } else if (arg === "--lang") {
      options.lang = argv[++i];
    } else if (arg === "--region") {
      options.region = argv[++i];
    } else if (arg === "--ceid") {
      options.ceid = argv[++i];
    } else if (arg === "--days") {
      options.days = Number.parseInt(argv[++i], 10);
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--web") {
      options.web = true;
    } else if (arg === "--api-url") {
      options.apiUrl = argv[++i];
    } else if (arg === "--timeout") {
      options.timeout = Number.parseInt(argv[++i], 10);
    } else if (arg === "-o" || arg === "--output") {
      options.output = argv[++i];
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      options.query.push(arg);
    }
  }

  if (!options.query.length) {
    throw new Error("Missing query");
  }
  if (!Number.isFinite(options.limit)) {
    throw new Error("Invalid --limit");
  }
  if (options.days != null && (!Number.isFinite(options.days) || options.days < 1)) {
    throw new Error("Invalid --days");
  }
  options.limit = Math.min(Math.max(options.limit, 1), 100);
  options.query = options.query.join(" ");
  options.ceid = options.ceid || deriveCeid(options.lang, options.region);
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const result = {
    query: options.query,
    lang: options.lang,
    region: options.region,
    ceid: options.ceid,
    days: options.days,
    count: 0,
    googleNews: [],
  };

  const searchQuery = options.days
    ? `${options.query} when:${options.days}d`
    : options.query;

  result.googleNews = await googleNewsSearch({
    ...options,
    query: searchQuery,
  });
  result.count = result.googleNews.length;

  if (options.web) {
    try {
      result.web = await firecrawlSearch(options);
    } catch (error) {
      result.web = [];
      result.webError = error.message;
    }
  }

  const output = options.json
    ? JSON.stringify(result, null, 2)
    : formatText(result);

  if (options.output) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(options.output, `${output}\n`, "utf8");
    console.error(`Saved to ${options.output}`);
  } else {
    console.log(output);
  }

  if (result.webError) {
    console.error(`Firecrawl merge failed: ${result.webError}`);
  }
}

main().catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exit(1);
});
