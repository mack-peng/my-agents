# Windows 工具链与 CLI 操作规范

> 适用：在 Windows（PowerShell / cmd）上执行 xhs-agent 的 redapp、打包、hash、Figma MCP 等操作。
> 核心结论：**优先使用 `xhs-agent/scripts/xhs-tool.mjs`（Node 标准库、零依赖、跨平台）**；手写 PowerShell/cmd 命令只作兜底，不作为标准流程。
> 前提供应商：Node ≥18（redapp 发布命令要求；`redapp dev` 要求 ≥20）。本机 Python 可能只是 Windows Store 占位（`WindowsApps\python.exe`），不把 Python 作为通用前置；不新增 npm 依赖。

## 1. 统一入口：`xhs-tool.mjs`

在工作台根目录执行：

```bash
node xhs-agent/scripts/xhs-tool.mjs doctor
node xhs-agent/scripts/xhs-tool.mjs redapp -- <redapp 参数...>
node xhs-agent/scripts/xhs-tool.mjs redapp --log tmp/redapp-log.txt -- <redapp 参数...>
node xhs-agent/scripts/xhs-tool.mjs zip <distDir> <out.zip> [--force] [--json]
node xhs-agent/scripts/xhs-tool.mjs hash <file...> [--json]
node xhs-agent/scripts/xhs-tool.mjs audit <dist|zip>
```

- `doctor`：查看 Node、redapp 实际命中位置/版本/启动方式、登录目录是否存在（不读内容）、figwright MCP 是否配置
- `redapp`：参数以数组传给子进程，不经过 shell 拼接；流式打印 stdout/stderr（保留 `PROMPT_JSON` / 上传进度），同时原样透传 `RESULT_JSON` 与退出码
- `zip`：纯 Node 写 ZIP，entry 强制正斜杠；打包前校验根目录 `index.html`、白名单扩展名、拒绝隐藏文件 / 符号链接 / `.ico` / `.map`、zip ≤10 MiB、解压 ≤30 MiB；输出 entries/bytes/sha256/md5
- `hash`：Node crypto 计算 SHA256 / MD5
- `audit`：调用 `minitool-zip-builder/scripts/audit_artifact.mjs`；注意 zip audit 只检查大小，**内容审计必须对 dist（或解压后的目录）执行**

## 2. redapp CLI 定位规则（Windows 常见坑）

- **redapp 可能不在默认 PATH**：历史会话可能通过临时 npm prefix 安装在 `tmp/skill-install-*/npm-prefix`（含 `redapp.cmd` + `node_modules\redskillhub-upload`）
- `xhs-tool.mjs` 的解析顺序：
  1. `npm_config_prefix` 环境变量
  2. `PATH` 各目录（如 `C:\nvm4w\nodejs` 下的全局安装）
  3. 工作台 `tmp/skill-install-*/npm-prefix`（历史临时 prefix）
- Windows 上不直接通过 cmd 引号调用 `redapp.cmd`，而是读取 `node_modules/redskillhub-upload/package.json` 的 `bin`，用 `node <bin入口> <args...>` 启动 —— 避开 cmd 引号/反斜杠转义问题
- **nvm-windows**：全局 npm 包挂在当前 Node 版本的安装目录（`C:\nvm4w\nodejs` / `%LOCALAPPDATA%\nvm\vX.Y.Z`）；切换 Node 版本后全局 redapp 可能“消失”。先 `doctor` 确认命中来源
- 只有用户确认后才安装；不要在“看起来 missing”时直接静默安装：
  ```bash
  npm install --global redskillhub-upload
  ```
- 版本门禁仍按 `redapp-cli` 要求执行 `node xhs-agent/.agents/skills/redapp-cli/scripts/ensure-cli.mjs`；注意其 `npm list -g` 读取的是当前 npm prefix，临时 prefix 场景需配合环境或改用全局安装
- `redapp login` 需要保持同一进程等待扫码：`xhs-tool.mjs redapp` 流式转发 `PROMPT_JSON`，不要用一次性捕获模式（wrapper 默认流式，不要包在 `cmd /c > file` 里等结束）

## 3. 引号、路径与编码

- PowerShell 里手写 `cmd /c "redapp upload --file \"C:\...\x.zip\" ..."` 时，`\"` 不是 PowerShell 转义，容易把路径尾部反斜杠留给 cmd/Node 解析成 `\"`，报 `Unexpected argument`；用 `xhs-tool.mjs` 传参数是最稳的方式
- 兜底手写命令时：路径用正斜杠（`C:/Users/.../x.zip`）或在 PowerShell 原生调用（避免经过 cmd 字符串拼接）
- **UTF-8 输出捕获**：PowerShell 的 `>` 会用当前控制台编码二次解码/重编码，容易出现乱码且 `ConvertFrom-Json` 失败。可靠方式：
  - 由 wrapper 直接落 UTF-8 日志：`--log tmp/redapp-log.txt`，再用 Node 或 `[System.IO.File]::ReadAllText(path, [System.Text.Encoding]::UTF8)` 读取
  - 或 `cmd /c "... > tmp/out.txt 2>&1"` 保存原字节，再按 UTF-8 读取
- `RESULT_JSON:` 才是业务回执；不要仅凭退出码 / `UPLOAD_PROGRESS` / HTTP 200 判定成功

## 4. 打包与 hash

- **不要用 `Compress-Archive` 或 `ZipFile.CreateFromDirectory` 打平台 zip**：它们可能生成反斜杠 entry，且在 Windows PowerShell 上存在参数/兼容问题
- 标准做法：`xhs-tool.mjs zip <dist> <output.zip> --force`；它生成的 entry 全部 `/`（如 `assets/a.jpg`），并已通过 `audit_artifact.mjs` + 解压复核
- 打包前先对 `dist` 跑 `audit`；打包后再对 zip 跑 `xhs-tool.mjs audit`（仅大小检查）；需要抽查时可用 `tar.exe -xf <zip> -C <dir>` 解压后对目录再 audit
- hash 不要依赖 `Get-FileHash`（部分 PowerShell 环境缺失 / 行为不一致）：用 `xhs-tool.mjs hash <file>`（SHA256/MD5 与平台提交的 md5 对齐）
- 发布上传记录：zip 记 md5 + sha256，图片记 fileId；旧 zip / 旧 QR 在新一轮重打包后标记 superseded

## 5. Figma / figwright MCP（Windows）

- figwright 需写入 `~/.config/opencode/opencode.jsonc`（ Windows 为 `%USERPROFILE%\.config\opencode\opencode.jsonc`）的 `mcp` 段：
  ```jsonc
  "figwright": {
    "type": "local",
    "command": ["npx", "-y", "@figwright/mcp@latest"],
    "enabled": true
  }
  ```
- 改配置后**必须重启 opencode** 才加载 MCP 工具
- Figma 插件显示 **Reconnecting** 通常是 relay 进程未常驻（MCP server 随 opencode 进程存活才保持 relay）；确认 opencode 已重启、Figma Desktop 中 Figma 插件已运行
- 临时可用 Node MCP stdio 客户端脚本调试（`tmp/` 下），但只作为临时排障，不写进正式工作流；正式流程使用 opencode 的 figwright MCP 工具
- 私有插件 `fileKey` 可能为 `null`，用文件名 + 页面名 + nodeId 记录设计来源

## 6. 为什么不用 Python / 新 npm 依赖

- **Python**：本机 `python` 可能是 Store 占位（执行报错），不能保证存在；`audit_artifact.py` 存在但只在 Python 可用时作为补充
- **npm 新依赖**（如 archiver / cross-spawn）：仓库根无 `package.json`，按约定不引入共享依赖；`xhs-tool.mjs` 仅用 Node 内置模块（`child_process`、`zlib`、`crypto`、`fs`、`path`），拷贝即可运行

## 7. 速查

| 场景 | 命令 |
| --- | --- |
| 环境/CLI 定位 | `node xhs-agent/scripts/xhs-tool.mjs doctor` |
| redapp 查询/上传/送审（参数原样） | `node xhs-agent/scripts/xhs-tool.mjs redapp -- list --source thirdAgent --agent` |
| redapp 流式登录并留日志 | `node xhs-agent/scripts/xhs-tool.mjs redapp --log tmp/login.txt -- login --agent` |
| 打包合规 zip | `node xhs-agent/scripts/xhs-tool.mjs zip "C:/project/dist" "output/task-minitool-v1.0.0.zip" --force` |
| 计算 hashes | `node xhs-agent/scripts/xhs-tool.mjs hash "output/task-minitool-v1.0.0.zip"` |
| 审计 dist / zip | `node xhs-agent/scripts/xhs-tool.mjs audit "C:/project/dist"` |
