# 小工具在线契约增量（2026-12-11）

> 来源：<https://miniapp-sandbox.xiaohongshu.com/minitool/doc>
> 抓取时间：2026-12-15；文档最后更新：2026-12-11
> 本地基线：`.agents/skills/minitool-zip-builder/references/js-api.md`（2026-10-30 快照）
> 上一版增量：`online-capabilities-2026-11-10.md`
> 优先级：**在线文档 > 本地 skill 基线**。本文只记录相对上一版的增量与冲突修正。

## 0. 使用规则

- 每个任务开始抓一次在线文档，记录 `last-updated`；同会话可复用。
- 只有在线文档明确对外公开的能力才可接入；内测能力必须标注「内测」。
- 内测能力默认 P2/P3 入口；版本 / 方法 / 运行不可用时**隐藏入口**，不作为核心玩法唯一依赖。
- 受限能力必须有构建开关（`CAP_*`），并在能力 spec 记录默认值与上传通道约束。
- 不手改 vendored skill；从上传页复制最新口令更新 skill，再同步本文。

## 1. 通知 / 下线

| 通知 | 内容 | 处理 |
| --- | --- | --- |
| 新版文档站灰度 | `https://miniapp-sandbox.xiaohongshu.com/minitool/guide` | 仅参考 |
| AI 文本生成模型下线 | `deepseek-v4-flash` 于北京时间 2026-12-07 00:00 下线，替代 `DeepSeek-V4.1-Flash-1017`；未更换的已发布工具平台尝试路由到新模型但不保证可用 | 接入 AI 时只用 `DeepSeek-V4.1-Flash-1017`；`CAP_AI` 默认关 |
| 关注弹窗接口下线 | `followAuthor` / `getFollowStatus` 已从 §3.2 移除；已接入工具须在 2026-11-30 前移除调用；改用容器右上角「更多 → 关注」常驻入口 | **不再接入** `followAuthor` / `getFollowStatus`（上一版增量 §1 的 P2 记录作废） |

## 2. 新增平台 API / 能力

| API | 最低客户端 | 用途 | 关键限制 | 默认接入 |
| --- | --- | --- | --- | --- |
| `setKeepScreenOn({ keepScreenOn })` | 9.55+（9550） | 屏幕常亮 | `keepScreenOn` 必须为真正的 boolean；仅持续交互场景，结束及时传 `false`；PC 模拟器只返回成功不实际保持常亮；错误码 10001 / 10002 / 10102 / 90001 | 按需，默认不接 |
| `saveMediaToPhotosAlbum({ items })` | 普通图片/视频最低版本文档未明示（示例门禁 9560）；Live Photo iOS/Android 9.56+ | 统一媒体保存（image / video / livePhoto，单项或混批） | 路径只接受 `xhsfile://` 或对应 Data URI；不接受 HTTP(S) / blob / file:// / 绝对路径 / 裸 base64；顶层 `:ok` 只表示处理结束，逐项看 `results[].errCode`；整批 10001 / 20001，单项 10001 / 50202 / 50203 / 10002 / 15101；旧 `saveImageToPhotosAlbum` 保留，新接入用本接口 | 按需接入，需兼容旧接口 |

## 3. 能力更新 / 修正

- **`getWindowInfo`**（9.49+）：
  - `menuButtons` 始终存在，`back` / `me` / `share` 不可见时为 `null`；9.55+ 胶囊新容器新增 `menuButtons.capsule`（object | null），此时 `back`/`me`/`share` 均为 `null`。
  - 新增 `gestureArea`：9.55+ 胶囊新容器默认禁用左边缘侧滑关闭，返回全 0 矩形；独立按钮容器按实际热区返回。
  - `launchOptions.miniToolEnv.windowInfo` 可作首帧启动快照（按钮可能未布局）。
  - 避让口径：优先有效 `capsule`，否则 `back`/`me`/`share`；取 `max(safeArea.top, bottom)`，**不再叠加 `statusBarHeight`**；在线强调按返回尺寸布局，避免硬编码 104px（本地 §7 实测 fallback 仍可作为平台内兜底）。
- **Storage（9.46+）**：
  - 正常业务统一用容器 Storage；`localStorage` / `sessionStorage` / `IndexedDB` / Cookie / Cache 仅在确认客户端 `clientVersion < 9460` 且确需兼容时使用；**版本未知、SDK/方法缺失、调用失败均不得回退浏览器存储**。
  - `getStorage` key 不存在时 iOS resolve 且 `data` 为 `""`；`null` 或 `""` 都按无缓存处理，不能直接 `JSON.parse("")`。
  - 新增历史数据迁移规则：先调查旧位置 / key / 结构；两处都有数据须先定冲突规则且旧值不能覆盖新值；写后读回核对；可重试且不覆盖新数据；完成后停止旧存储读写，只清理已确认范围旧 key，不调用全量清理。
- **AI（仍内测）**：新增模型 `DeepSeek-V4.1-Flash-1017`（推荐）；`deepseek-v4-flash` 下线；`dots-3-note-prev` 保留；参数 / 配额 / 审核未变；内测 AI 仍不能通过第三方 Agent 上传。
- **share（9.53+）**：仅全屏容器；`type=card|image`；`type=image` 的 `image_resource` 必填（base64 Data URI 或本地路径）；每用户每天每小工具 10 次；`type=image` 仅站内私信，站外使用当前页 H5 海报；错误码 10001 / 15501 / 15502（含模拟器不支持、非全屏、流程未结束重复调用）/ 15503（频控或频控校验失败）。
- **postNote**：`mediaInfo.live_photo_resources`（在线字段名）；`title` / `content` / `pageType` 非必填、`mediaInfo` 必填；`image_resources` / `video_resources` / `live_photo_resources` 至少一种，可同时传。
- **vibrate**：`vibrateShort({type})` 9.50+，`type` 必填 `heavy|medium|light`；`vibrateLong` 无业务参数；无马达可能成功但无体感；无自定义时长。
- **云存储 / 排行榜**：仍为内测，9.51+；规则 / 错误码未变（排行榜 `submitScore` 必须勾选「用户头像昵称授权」；`2002` 有限退避；`data: []` 才是空榜；150 QPS 限频；缓存 30–60s）。
- **`getLocation`**：`type` 非必填（`wgs84` / `gcj02`，地图场景显式 `gcj02`）；字段全可选，缺失为 `undefined` 不补 0；仅单次定位。
- **陀螺仪**：9.50+；`interval` 可选默认 `normal`（`ui` 60ms / `normal` 200ms）；`stopGyroscope` 只停采集保留监听；`onGyroscopeChange` 非法回调同步抛 `TypeError`。
- **文件系统 9.49+**：`usr` 不随容器关闭清空，但卸载 / 清数据 / 包清理后仍可能丢失。
- **`interactionOpenApi` 9.49+**：仅图片、媒体必须本地文件句柄、`miniToolSnapshotInfo` ≤2KB、调用后容器关闭小工具再拉起评论区（未变）。
- **`saveImageToPhotosAlbum`**：9.42+；`filePath` 为 data URI 或本地路径；用户主动触发；建议大图先 `writeTempFile`。
- **`postNote` / `writeTempFile` / `getLaunchOptions` / `interactionOpenApi` 其余规则**：与上一版一致。

## 4. §2.7 静态资源优化 / CSP / 兼容基线

- §2.7（9.53.3+）：不要求所有资源都放进 `assets/`；首屏强依赖、重要且体积小的资源可放 `assets/` 之外随主包下发；体积较大 / 非首屏 / 可延后加载的图片、字体放包根 `assets/`；**入口 HTML、入口 JS / CSS 仍在 `assets/` 之外**；参与优化资源须为独立文件不做 base64 内联；不保证全部离线可用，应准备占位或重试；仅对新发布生效。
- §2.6 CSP：脚本仅 `<script src="./...">` 同源外链，禁内联 / 行内事件 / `javascript:` / `eval` / `new Function` / WASM / external / data / blob；经典脚本（非 module）；Worker 仅 9.53+ 包内 classic；音视频仅包内文件；允许文件类型同上版 + `.mp3/.m4a/.aac/.wav/.mp4`。
- §2.2 JS / CSS 基线：ES2017 / Chrome 61；Android 10+、iOS 18.4+；系统门槛、内核门槛、客户端接口版本分别判断；Android 产物同时满足 ES2017 与 Chrome 61。
- §4.1 新增明确：Web Screen Wake Lock 禁用（用平台 `setKeepScreenOn`）；classic Dedicated Worker 支持客户端 9.53+；浏览器持久化授权 / 跨域存储禁用；正常业务持久数据用容器 Storage；仍禁 `navigator.clipboard` / `execCommand('copy'/'cut'/'paste')` / Web Locks / WebAuthn / `window.prompt` / `window.open` 等。
- §7 新增「离线 H5 性能优化」章节（首屏分阶段启动、资源体积与 OSS、Vite 6 IIFE 示例、300KiB 预算示例、React/Vue/PixiJS/Three.js、DOM/CSS、WebGL、指标与验收、Android 图形稳定性自检）。

## 5. 与本地基线 / 上一版增量的冲突（在线优先）

| 本地文件 | 本地写法 | 在线文档（2026-12-11） | 处理 |
| --- | --- | --- | --- |
| `online-capabilities-2026-11-10.md` §1 | `followAuthor` / `getFollowStatus` 9.51+ P2 | 接口已下线，容器常驻关注入口 | 不再接入关注接口 |
| `online-capabilities-2026-11-10.md` §1 | AI 模型 `deepseek-v4-flash` / `dots-3-note-prev` | 新增 `DeepSeek-V4.1-Flash-1017`；`deepseek-v4-flash` 2026-12-07 下线 | 接入 AI 时用新模型；`CAP_AI` 默认关 |
| `online-capabilities-2026-11-10.md` §2 / `js-api.md` | 低版本 / 失败可按需回退浏览器存储 | 仅确认 `<9460` 才可走兼容；版本未知 / 方法缺失 / 失败不得回退；需迁移历史数据 | 严格按在线口径实现 |
| `js-api.md` | `getStorage` 只判 `data === null` | iOS 无 key 返回 `""`，与 `null` 同样按无缓存处理 | 不直接 `JSON.parse("")` |
| `js-api.md` | `live_photo_sources` | `live_photo_resources` | 用在线字段名 |
| `online-capabilities-2026-11-10.md` §7 | 顶部 fallback 至少 104px | 9.55+ 胶囊容器 `back/me/share` 为 `null`，优先 `capsule.bottom`；不叠加 statusBarHeight | 优先有效 capsule，再 back/me/share，104px 仅作平台内兜底 |
| `online-capabilities-2026-11-10.md` §2 | `getLocation({ type })` 看似必填 | `type` 非必填 | 按在线 |
| `device-capabilities.md` | 浏览器本地存储「允许」 | 仅明确 `<9460` 兼容路径可用，否则统一容器 Storage | 优先 Storage，回退严格门禁 |

## 修改记录

- 2026-12-15 初版：基于在线文档 2026-12-11，记录新增 `saveMediaToPhotosAlbum` / `setKeepScreenOn` / `getWindowInfo.capsule`、关注接口下线、AI 模型下线、Storage 回退收紧、§2.7 细化、§7 性能章节。
