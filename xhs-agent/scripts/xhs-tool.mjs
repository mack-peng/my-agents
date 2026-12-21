#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..", "..");
const PACKAGE_NAME = "redskillhub-upload";
const ZIP_LIMIT = 10 * 1024 * 1024;
const UNZIPPED_LIMIT = 30 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set([
  ".html", ".css", ".js",
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
  ".mp3", ".m4a", ".aac", ".wav", ".mp4",
  ".woff", ".woff2", ".json",
]);

function usage() {
  console.log(`xhs-tool — xhs-agent 通用 Node 工具（零依赖，Windows/macOS/Linux）

用法：
  node xhs-agent/scripts/xhs-tool.mjs doctor [--json]
  node xhs-agent/scripts/xhs-tool.mjs redapp [--log <file>] [--timeout <ms>] -- <redapp 参数...>
  node xhs-agent/scripts/xhs-tool.mjs redapp <redapp 参数...>
  node xhs-agent/scripts/xhs-tool.mjs zip <distDir> <out.zip> [--force] [--json]
  node xhs-agent/scripts/xhs-tool.mjs hash <file...> [--json]
  node xhs-agent/scripts/xhs-tool.mjs audit <dist|zip>

说明：
  - redapp：自动定位 PATH / 全局 npm / 历史 tmp/skill-install-*/npm-prefix 中的 redapp，
    通过 Node 入口以参数数组启动（不经过 shell 拼接），流式输出并透传退出码。
  - zip：纯 Node 生成正斜杠 entry 的 ZIP，打包前校验白名单 / 根目录 index.html / 体积，输出 SHA256/MD5。
  - audit：调用 minitool-zip-builder/scripts/audit_artifact.mjs（zip audit 只校验大小，内容以 dist audit 为准）。`);
}

function sha256File(file) {
  const hash = createHash("sha256");
  hash.update(readFileSync(file));
  return hash.digest("hex");
}

function md5File(file) {
  const hash = createHash("md5");
  hash.update(readFileSync(file));
  return hash.digest("hex");
}

function candidatePrefixes() {
  const dirs = [];
  if (process.env.npm_config_prefix) dirs.push(process.env.npm_config_prefix);
  for (const dir of String(process.env.PATH || "").split(path.delimiter)) {
    if (dir) dirs.push(dir);
  }
  const tmpDir = path.join(REPO_ROOT, "tmp");
  if (existsSync(tmpDir)) {
    try {
      for (const name of readdirSync(tmpDir)) {
        if (!name.startsWith("skill-install-")) continue;
        const prefix = path.join(tmpDir, name, "npm-prefix");
        if (existsSync(prefix)) dirs.push(prefix);
      }
    } catch {}
  }
  const seen = new Set();
  return dirs.filter(dir => {
    const key = path.resolve(dir).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function resolveFromPrefix(prefixDir) {
  const names = process.platform === "win32"
    ? ["redapp.cmd", "redapp.exe", "redapp.bat"]
    : ["redapp"];
  let command = null;
  for (const name of names) {
    const candidate = path.join(prefixDir, name);
    if (existsSync(candidate)) {
      command = candidate;
      break;
    }
  }
  if (!command) return null;
  const pkgDir = path.join(prefixDir, "node_modules", PACKAGE_NAME);
  const pkgJson = path.join(pkgDir, "package.json");
  if (!existsSync(pkgJson)) return { kind: "command", command, source: prefixDir };
  try {
    const pkg = JSON.parse(readFileSync(pkgJson, "utf8"));
    const binField = pkg.bin;
    const rel = typeof binField === "string"
      ? binField
      : binField && (binField.redapp || binField[PACKAGE_NAME]);
    if (typeof rel === "string") {
      const entry = path.resolve(pkgDir, rel);
      if (existsSync(entry)) {
        return {
          kind: "node",
          command: process.execPath,
          argsPrefix: [entry],
          entry,
          target: command,
          source: prefixDir,
          version: pkg.version || "",
        };
      }
    }
    return { kind: "command", command, source: prefixDir, version: pkg.version || "" };
  } catch {
    return { kind: "command", command, source: prefixDir };
  }
}

function resolveRedapp() {
  for (const dir of candidatePrefixes()) {
    const hit = resolveFromPrefix(dir);
    if (hit) return hit;
  }
  return null;
}

function parseOptionPrefix(args, known) {
  const options = {};
  let index = 0;
  while (index < args.length && args[index] !== "--") {
    const arg = args[index];
    let matched = false;
    for (const name of known) {
      if (arg === `--${name}`) {
        if (index + 1 >= args.length) throw new Error(`缺少 --${name} 的值`);
        options[name] = args[index + 1];
        index += 2;
        matched = true;
        break;
      }
      if (arg.startsWith(`--${name}=`)) {
        options[name] = arg.slice(name.length + 3);
        index += 1;
        matched = true;
        break;
      }
    }
    if (!matched) break;
  }
  if (args[index] === "--") index += 1;
  return { options, rest: args.slice(index) };
}

function runRedapp(args) {
  let options = {};
  let redappArgs = args;
  if (args.includes("--")) {
    const parsed = parseOptionPrefix(args, ["log", "timeout"]);
    options = parsed.options;
    redappArgs = parsed.rest;
  }
  if (!redappArgs.length) {
    console.error("缺少 redapp 参数");
    process.exit(2);
  }
  const resolved = resolveRedapp();
  if (!resolved) {
    console.error("未找到 redapp：PATH / 全局 npm prefix / tmp/skill-install-*/npm-prefix 均无。");
    console.error("请先确认安装（例如 npm install --global redskillhub-upload）或运行 doctor 查看。");
    process.exit(1);
  }
  if (resolved.kind === "command" && process.platform === "win32") {
    console.error(`无法定位 ${PACKAGE_NAME} 的 Node 入口（${resolved.command}）。请重新安装 redapp CLI。`);
    process.exit(1);
  }
  const command = resolved.kind === "node" ? resolved.command : resolved.command;
  const spawnArgs = resolved.kind === "node"
    ? [...resolved.argsPrefix, ...redappArgs]
    : redappArgs;
  const child = spawn(command, spawnArgs, {
    stdio: ["inherit", "pipe", "pipe"],
    env: process.env,
  });
  let stdoutAll = "";
  let stderrAll = "";
  let timer = null;
  const timeoutMs = Number(options.timeout);
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timer = setTimeout(() => {
      console.error(`[xhs-tool] redapp 超时 ${timeoutMs}ms，终止进程`);
      child.kill();
    }, timeoutMs);
  }
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    stdoutAll += chunk;
    process.stdout.write(chunk);
  });
  child.stderr.on("data", chunk => {
    stderrAll += chunk;
    process.stderr.write(chunk);
  });
  child.on("error", error => {
    if (timer) clearTimeout(timer);
    console.error(`[xhs-tool] 启动 redapp 失败：${error.message}`);
    process.exit(1);
  });
  child.on("close", code => {
    if (timer) clearTimeout(timer);
    if (options.log) {
      try {
        const logFile = path.resolve(String(options.log));
        mkdirSync(path.dirname(logFile), { recursive: true });
        writeFileSync(logFile, stdoutAll + stderrAll, "utf8");
      } catch (error) {
        console.error(`[xhs-tool] 写入日志失败：${error.message}`);
      }
    }
    process.exit(code === null ? 1 : code);
  });
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const time = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((date.getSeconds() >> 1) & 31);
  const day = (((date.getFullYear() - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
  return { time, day };
}

function collectDistFiles(distDir) {
  const files = [];
  const visit = relativeDir => {
    const absDir = path.join(distDir, relativeDir);
    const names = readdirSync(absDir).sort();
    for (const name of names) {
      if (name.startsWith(".")) throw new Error(`隐藏文件不允许打包：${path.join(relativeDir, name)}`);
      const abs = path.join(absDir, name);
      const rel = relativeDir ? `${relativeDir}/${name}` : name;
      const stat = lstatSync(abs);
      if (stat.isSymbolicLink()) throw new Error(`不允许打包符号链接：${rel}`);
      if (stat.isDirectory()) {
        visit(rel);
      } else if (stat.isFile()) {
        const ext = path.extname(name).toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          throw new Error(`文件类型不在白名单：${rel} (${ext || "无扩展名"})`);
        }
        files.push({ abs, rel, size: stat.size, mtime: stat.mtime });
      }
    }
  };
  visit("");
  return files;
}

function buildZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const data = readFileSync(file.abs);
    const nameBuf = Buffer.from(file.rel, "utf8");
    const crc = crc32(data);
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const { time, day } = dosDateTime(file.mtime);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, payload);
    const centralRecord = Buffer.alloc(46);
    centralRecord.writeUInt32LE(0x02014b50, 0);
    centralRecord.writeUInt16LE(20, 4);
    centralRecord.writeUInt16LE(20, 6);
    centralRecord.writeUInt16LE(0x0800, 8);
    centralRecord.writeUInt16LE(method, 10);
    centralRecord.writeUInt16LE(time, 12);
    centralRecord.writeUInt16LE(day, 14);
    centralRecord.writeUInt32LE(crc, 16);
    centralRecord.writeUInt32LE(payload.length, 20);
    centralRecord.writeUInt32LE(data.length, 24);
    centralRecord.writeUInt16LE(nameBuf.length, 28);
    centralRecord.writeUInt16LE(0, 30);
    centralRecord.writeUInt16LE(0, 32);
    centralRecord.writeUInt16LE(0, 34);
    centralRecord.writeUInt16LE(0, 36);
    centralRecord.writeUInt32LE(0, 38);
    centralRecord.writeUInt32LE(offset, 42);
    central.push(centralRecord, nameBuf);
    offset += local.length + nameBuf.length + payload.length;
  }
  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...chunks, centralBuffer, end]);
}

function runZip(args) {
  const options = { force: false, json: false };
  const positional = [];
  for (const arg of args) {
    if (arg === "--force") options.force = true;
    else if (arg === "--json") options.json = true;
    else if (arg.startsWith("--")) throw new Error(`未知参数：${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) throw new Error("用法：zip <distDir> <out.zip> [--force] [--json]");
  const distDir = path.resolve(positional[0]);
  const outZip = path.resolve(positional[1]);
  if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
    throw new Error(`dist 目录不存在：${distDir}`);
  }
  if (existsSync(outZip) && !options.force) {
    throw new Error(`输出文件已存在：${outZip}（如需覆盖请加 --force）`);
  }
  const files = collectDistFiles(distDir);
  if (!files.some(file => file.rel === "index.html")) {
    throw new Error("dist 根目录缺少 index.html");
  }
  const totalUncompressed = files.reduce((sum, file) => sum + file.size, 0);
  if (totalUncompressed > UNZIPPED_LIMIT) {
    throw new Error(`解压合计 ${totalUncompressed} bytes 超过 30 MiB 限制`);
  }
  const entries = [];
  for (const file of files) {
    if (file.size === 0) entries.push({ path: file.rel, bytes: 0 });
    else entries.push({ path: file.rel, bytes: file.size });
  }
  const zipBuffer = buildZip(files);
  if (zipBuffer.length > ZIP_LIMIT) {
    throw new Error(`zip ${zipBuffer.length} bytes 超过 10 MiB 限制`);
  }
  mkdirSync(path.dirname(outZip), { recursive: true });
  try {
    writeFileSync(outZip, zipBuffer);
  } catch (error) {
    throw new Error(`写入 zip 失败：${error.message}`);
  }
  const result = {
    zip: outZip,
    entries: files.length,
    bytes: zipBuffer.length,
    uncompressedBytes: totalUncompressed,
    sha256: sha256File(outZip),
    md5: md5File(outZip),
  };
  if (options.json) {
    console.log(JSON.stringify({ ...result, files: entries }, null, 2));
  } else {
    console.log(`zip: ${result.zip}`);
    console.log(`entries: ${result.entries}`);
    console.log(`bytes: ${result.bytes}`);
    console.log(`uncompressed: ${result.uncompressedBytes}`);
    console.log(`sha256: ${result.sha256}`);
    console.log(`md5: ${result.md5}`);
  }
}

function runHash(args) {
  const json = args.includes("--json");
  const files = args.filter(arg => arg !== "--json");
  if (!files.length) throw new Error("用法：hash <file...> [--json]");
  const results = files.map(file => {
    const abs = path.resolve(file);
    if (!existsSync(abs)) throw new Error(`文件不存在：${abs}`);
    const size = statSync(abs).size;
    return { file: abs, bytes: size, sha256: sha256File(abs), md5: md5File(abs) };
  });
  if (json) {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
    return;
  }
  for (const item of results) {
    console.log(`${item.file}`);
    console.log(`  bytes: ${item.bytes}`);
    console.log(`  sha256: ${item.sha256}`);
    console.log(`  md5: ${item.md5}`);
  }
}

function runAudit(args) {
  if (args.length !== 1) throw new Error("用法：audit <dist|zip>");
  const auditScript = path.join(
    SCRIPT_DIR,
    "..",
    ".agents",
    "skills",
    "minitool-zip-builder",
    "scripts",
    "audit_artifact.mjs"
  );
  const result = spawnSync(process.execPath, [auditScript, path.resolve(args[0])], {
    stdio: "inherit",
  });
  process.exit(result.status === null ? 1 : result.status);
}

function runDoctor(args) {
  const json = args.includes("--json");
  const resolved = resolveRedapp();
  const home = os.homedir();
  const loginDir = path.join(home, ".skillhub-upload");
  const loginState = existsSync(loginDir);
  const betaState = existsSync(path.join(loginDir, "beta"));
  const configDir = path.join(home, ".config", "opencode");
  let figwrightConfigured = false;
  for (const file of ["opencode.jsonc", "opencode.json"]) {
    const full = path.join(configDir, file);
    if (!existsSync(full)) continue;
    try {
      if (readFileSync(full, "utf8").includes("figwright")) figwrightConfigured = true;
    } catch {}
  }
  const report = {
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    redapp: resolved
      ? {
          found: true,
          kind: resolved.kind,
          source: resolved.source,
          target: resolved.target || resolved.command,
          entry: resolved.entry || null,
          version: resolved.version || null,
        }
      : { found: false },
    loginDir: { path: loginDir, exists: loginState, beta: betaState },
    figwright: { configDir, configured: figwrightConfigured },
  };
  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log(`node: ${report.node} (${report.platform})`);
  if (resolved) {
    console.log(`redapp: ${resolved.version || "?"} | ${resolved.source}`);
    console.log(`  launch: ${resolved.kind === "node" ? `node ${resolved.entry}` : resolved.command}`);
  } else {
    console.log("redapp: missing（PATH / 全局 npm prefix / tmp/skill-install-*/npm-prefix 均未找到）");
  }
  console.log(`loginDir: ${loginState ? "present" : "missing"}${betaState ? " (beta)" : ""} | ${loginDir}`);
  console.log(`figwright MCP: ${figwrightConfigured ? "configured" : "missing"} | ${configDir}`);
  console.log("提示：figwright 配置变更需重启 opencode；插件 Reconnecting 多为 relay 进程未常驻。");
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h" || command === "help") {
    usage();
    return;
  }
  try {
    switch (command) {
      case "doctor":
        runDoctor(rest);
        break;
      case "redapp":
        runRedapp(rest);
        break;
      case "zip":
        runZip(rest);
        break;
      case "hash":
        runHash(rest);
        break;
      case "audit":
        runAudit(rest);
        break;
      default:
        throw new Error(`未知命令：${command}`);
    }
  } catch (error) {
    console.error(`[xhs-tool] ${error.message}`);
    process.exit(1);
  }
}

main();
