# 多版本 Chrome / Chromium 测试（跨平台参考）

多版本浏览器并存测试的通用做法：**每个版本一份独立的浏览器二进制 + 独立的用户数据目录（profile）**，互不覆盖，也不影响系统已安装的浏览器。适用于 Windows / macOS / Linux，以及任意能读取 Markdown 的 agent。

本文只讲通用方法，不绑定某一台机器或某个自动化框架。

## 核心原则

1. **版本化二进制**：每个版本单独存放，固定版本号，关闭自动更新（Chrome for Testing / ulixee 发行物默认不自更新）。
2. **独立 profile**：同一份二进制同时开多个实例也要各自 `--user-data-dir`，否则会争抢 profile 锁。
3. **不改系统安装**：不要把版本装进系统 Chrome 的安装目录，也不要运行官方完整安装器去做“多版本”（会覆盖/降级现有 Chrome）。
4. **测试用途**：旧版本存在已知安全漏洞，仅用于测试，勿登录敏感账号。

## 版本来源矩阵

| 版本区间 | 推荐来源 | 说明 |
| --- | --- | --- |
| `113+` | **Chrome for Testing**（Google 官方） | 专为测试发布，不自更新，按完整版本号下载，附带同版本 `chromedriver` 与 `chrome-headless-shell`。覆盖 win32 / win64 / mac-arm64 / mac-x64 / linux64 / linux-arm64。 |
| `80–112` | **ulixee/chrome-versions** GitHub Releases | 已关闭自动更新的 win/mac/linux 并行版本，每个版本一个 Release，资产形如 `chrome_<version>_<platform>.tar.gz`。 |
| `< 80` | **Chromium 快照** 或虚拟机安装真 Chrome | 官方旧版安装器内嵌 Omaha/Google Update，通常无法直接解包成便携版；直接运行会安装/替换系统 Chrome。需要真 Chrome 时建议用虚拟机或独立系统用户。 |

补充：

- 官方 **Stable / Beta / Dev / Canary** 四条渠道可以并存，适合“提前看下一版”，但只覆盖近期版本，不是任意历史版本方案。
- 拿不到某个精确版本时，退而求其次用**同大版本的 Chromium 快照**（渲染引擎等价，但无 Google 品牌与专有编解码器），或使用可靠的历史版本归档站，并自行承担来源可信度风险。

## 目录与变量约定

全文用 `<ROOT>` 表示根目录，按操作系统取默认值：

- Windows：`%USERPROFILE%\Chromes`
- macOS / Linux：`~/Chromes`

推荐结构：

```
<ROOT>/
  <version>/                 # 该版本的浏览器本体
  profiles/<version>/        # 该版本独立的 user-data-dir
  configs/                   # playwright-cli 等配置文件
  pw-out/                    # 截图/快照/日志输出
```

各平台可执行文件路径示例（以 Chrome for Testing 解包结果为例）：

- Windows：`<ROOT>\<version>\chrome.exe`
- macOS：`<ROOT>/<version>/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`
- Linux：`<ROOT>/<version>/chrome`

> 用 `--user-data-dir` 指定 profile 时，路径要按平台写；不要把同一个 profile 同时给两个版本用。

## 获取与解包

### 1) Chrome for Testing（113+）

版本索引（JSON API，适合脚本挑选版本）：

- `https://googlechromelabs.github.io/chrome-for-testing/known-good-versions-with-downloads.json`
- `https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions-with-downloads.json`
- `https://googlechromelabs.github.io/chrome-for-testing/latest-versions-per-milestone-with-downloads.json`

下载后按平台解压到 `<ROOT>/<version>/`：

```bash
# macOS / Linux
unzip chrome-<platform>.zip -d "$ROOT/<version>-tmp"
mv "$ROOT/<version>-tmp"/chrome-<platform>/* "$ROOT/<version>/"
```

```powershell
# Windows PowerShell
Expand-Archive -LiteralPath .\chrome-win64.zip -DestinationPath "$env:USERPROFILE\Chromes\<version>-tmp"
Move-Item "$env:USERPROFILE\Chromes\<version>-tmp\chrome-win64\*" "$env:USERPROFILE\Chromes\<version>\"
```

macOS 通过浏览器下载的 zip 可能带隔离属性，必要时执行 `xattr -cr "<...>.app"`。

### 2) ulixee/chrome-versions（80–112）

```bash
curl -L -o chrome.tar.gz \
  "https://github.com/ulixee/chrome-versions/releases/download/<version>/chrome_<version>_<platform>.tar.gz"
tar -xzf chrome.tar.gz -C "$ROOT/<version>-tmp"
```

把解包目录内容移动到 `<ROOT>/<version>/`。平台命名以对应 Release 实际资产为准（如 `win64`、`win32`、`mac`、`mac_arm64`、`linux`）。

### 3) 更老版本（< 80）

- 首选 **Chromium 快照**（官方存储）：按平台/修订号取 `chrome-win.zip` / `chrome-mac.zip` / `chrome-linux.zip`，解包即用。
  - 修订号可从 Chromium Dash 的版本/提交信息推算；老修订号不一定在所有平台都保留，取不到就换邻近修订号。
- 若必须是带品牌的真 Chrome，建议在**虚拟机或独立系统用户**中安装对应旧版安装器，而不是在本机多版本化。

### 校验

```bash
"<ROOT>/<version>/chrome" --version        # macOS/Linux
"<ROOT>\<version>\chrome.exe" --version     # Windows（部分版本不打印，改用 chrome://version）
```

## 启动器（可选）

启动时统一带上隔离参数：

```bash
# macOS / Linux
"<ROOT>/<version>/chrome" \
  --user-data-dir="<ROOT>/profiles/<version>" \
  --no-first-run --no-default-browser-check \
  --disable-background-networking --disable-component-update
```

```powershell
# Windows
& "<ROOT>\<version>\chrome.exe" `
  --user-data-dir="<ROOT>\profiles\<version>" `
  --no-first-run --no-default-browser-check `
  --disable-background-networking --disable-component-update
```

## playwright-cli 驱动

`playwright-cli` 的配置支持 `browser.launchOptions.executablePath`，可以指向任意 Chrome/Chromium 可执行文件。

`configs/pw-<version>.json` 示例（路径按平台替换）：

```json
{
  "browser": {
    "browserName": "chromium",
    "launchOptions": {
      "executablePath": "<ROOT>/<version>/chrome",
      "headless": true
    }
  },
  "outputDir": "<ROOT>/pw-out"
}
```

常用命令：

```bash
playwright-cli -s=pw<version> open about:blank --config="<ROOT>/configs/pw-<version>.json"
playwright-cli -s=pw<version> goto https://example.com
playwright-cli -s=pw<version> eval "() => navigator.userAgent"
playwright-cli -s=pw<version> screenshot --filename="<ROOT>/pw-out/ss.png"
playwright-cli -s=pw<version> snapshot
playwright-cli -s=pw<version> close
```

要点与限制：

- **官方只保证**随 Playwright 分发的 Chromium，以及 Chrome/Edge 的 Stable/Beta 渠道；用 `executablePath` 指向老版本属于“**不支持但可能可用**”。
- 实测经验：Chrome 92 级别通常可完成 `goto/eval/screenshot`；Chrome 64 级别一般**无法启动**（`--remote-debugging-pipe` 协议差异），`attach --cdp` 也可能因 CDP 协议过旧超时。
- 若 `open` 在当前终端看起来“卡住不返回”，通常会话已经建立，可另开终端继续用 `-s=<session>` 执行后续命令。
- 需要连接已在运行的浏览器：`playwright-cli attach --cdp=http://127.0.0.1:<port>`（老浏览器仍可能因协议差异失败）。

## Selenium + ChromeDriver 兜底

Playwright 驱动失败的老版本，用 Selenium/ChromeDriver 更稳。关键是 **ChromeDriver 主版本与浏览器主版本一致**：

- `113+`：Chrome for Testing 自带同版本 `chromedriver`。
- 更老版本：从 `https://chromedriver.storage.googleapis.com/<driver-version>/chromedriver_<platform>.zip` 下载对应驱动。
- 对应关系按大版本匹配；同一大版本内的驱动通常可驱动该大版本的各补丁版本。

通用流程（与语言无关，任意 Selenium 客户端或直接 HTTP 均可）：

1. 启动 `chromedriver --port=<port>`。
2. `POST /session`，`desiredCapabilities.browserName=chrome`，用 `chromeOptions.binary` 指定可执行文件、`chromeOptions.args` 传入 `--headless`、`--user-data-dir=...` 等。
3. `POST /session/<id>/url` 打开页面。
4. `GET /session/<id>/title`、`POST /session/<id>/execute/sync` 取信息。
5. `GET /session/<id>/screenshot` 取 base64 截图（可选）。
6. `DELETE /session/<id>` 结束会话，关闭 driver 进程。

老驱动（如 2.x）使用 `desiredCapabilities`（JSON Wire 风格）；新驱动可用 W3C `capabilities`。按驱动版本选择请求体格式。

## 验证清单

- [ ] 每个版本能独立启动，`chrome://version` 显示的版本号与目录名一致
- [ ] `navigator.userAgent` 含对应主版本（现代 headless 常显示 `HeadlessChrome/<major>.0.0.0`，老版本可能显示精确版本）
- [ ] 截图能正常生成（PNG 头 `89 50 4E 47`）
- [ ] 两个版本同时打开，profile 不冲突（各自 `--user-data-dir`）
- [ ] 自动化通道：playwright-cli 或 Selenium 至少一条可用

## 风险与限制

- **安全**：旧版本不再接收安全补丁；只在隔离环境测试，勿登录敏感账号。
- **网络**：旧版本 TLS/证书链可能过旧，现代 HTTPS 站点可能打不开；优先测本地或内网站点。
- **架构**：32 位构建在 64 位 Windows 上 UA 可能带 `WOW64`；如需精确 64 位 UA，用 64 位构建。
- **来源可信度**：第三方历史版本归档站需自行校验；优先官方 Chrome for Testing、官方 Chromium 快照、可信开源发行物。
- **资源**：每个版本完整解包通常数百 MB；内存有限时不要同时开太多实例。

## 清理

- 删除 `<ROOT>` 即可移除所有测试浏览器与 profile。
- 中间的安装包缓存（如 `<ROOT>/_cache`）可单独删除以释放空间。

## 参考链接

- Chrome for Testing 可用性：<https://googlechromelabs.github.io/chrome-for-testing/>
- Chrome for Testing 说明：<https://developer.chrome.com/blog/chrome-for-testing>
- Chrome for Testing JSON API：<https://github.com/GoogleChromeLabs/chrome-for-testing>
- Chrome 发布渠道：<https://developer.chrome.com/docs/automation-and-testing/release-channels>
- Playwright 浏览器与配置：<https://playwright.dev/docs/browsers>
- ulixee/chrome-versions：<https://github.com/ulixee/chrome-versions>
- Chromium 快照下载：<https://commondatastorage.googleapis.com/chromium-browser-snapshots/>
- ChromeDriver 历史版本：<https://chromedriver.storage.googleapis.com/>
