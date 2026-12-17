# 小工具在线契约增量（2026-12-16）

> 来源：<https://miniapp-sandbox.xiaohongshu.com/minitool/doc>
> 抓取时间：2026-12-17；文档最后更新：2026-12-16
> 本地基线：`.agents/skills/minitool-zip-builder/references/js-api.md`（2026-10-30 快照，skill 1.10.0）
> 优先级：**在线文档 > 本地 skill 基线**。每个任务开始重新抓在线文档并记录 `last-updated`；本文为最近一次增量快照。

## 0. 使用规则

- 每个任务开始抓一次在线文档，记录 `last-updated`；同会话可复用。
- 只有在线文档明确对外公开的能力才可接入；内测能力必须标注「内测」。
- 内测能力默认 P2/P3 入口；版本 / 方法 / 运行不可用时**隐藏入口**，不作为核心玩法唯一依赖。
- 受限能力必须有构建开关（`CAP_*`），并在方案中记录默认值与上传通道约束。
- 不手改 vendored skill；从上传页复制最新口令更新 skill，再同步本文。

## 1. 通知 / 下线（2026-12-16 新增）

| 通知 | 内容 | 处理 |
| --- | --- | --- |
| **权限校验升级（2026-12-22 生效）** | 小工具调用未在上传时勾选的权限，将被拦截；已上线小工具同样适用。实际使用相机、麦克风、头像昵称等权限的，必须在发布配置中勾选对应权限并重新发布 | 上传 / 送审前按真实功能勾选权限：相册保存 → `photos`；排行榜 `submitScore` → 用户头像昵称 `apiCloudStore`；不用相机/麦克风/定位则不勾选；2026-12-22 前完成发布配置检查 |
| 新版文档站灰度 | `https://miniapp-sandbox.xiaohongshu.com/minitool/guide` | 仅参考 |
| AI 文本生成模型下线 | `deepseek-v4-flash` 于 2026-12-07 00:00 下线，替代 `DeepSeek-V4.1-Flash-1017`；未更换平台尝试路由但不保证可用 | 接入 AI 时只用 `DeepSeek-V4.1-Flash-1017`；`CAP_AI` 默认关 |
| 关注弹窗接口下线 | `followAuthor` / `getFollowStatus` 已从 API 移除；2026-11-30 前须移除调用；改用容器右上角「更多 → 关注」常驻入口 | **不再接入** `followAuthor` / `getFollowStatus` |

## 2. 新增 / 变更平台 API

| API | 最低客户端 | 用途 / 关键限制 | 默认接入 |
| --- | --- | --- | --- |
| `setKeepScreenOn({ keepScreenOn })` | 9.55+（9550） | 屏幕常亮；`keepScreenOn` 必须是真正 boolean；仅持续交互场景，结束及时 `false`；PC 模拟器只返回成功不实际生效；错误码 10001 / 10002 / 10102 / 90001 | 按需，默认不接 |
| `saveMediaToPhotosAlbum({ items })` | 普通图片/视频未明示（示例门禁 9560）；Live Photo iOS/Android 9.56+ | 统一媒体保存（image / video / livePhoto，单项或混批）；路径只接受 `xhsfile://` 或对应 Data URI；不接受 HTTP(S) / blob / `file://` / 绝对路径 / 裸 base64；顶层 `:ok` 只表示处理结束，**逐项检查 `results[].errCode`**；整批 10001 / 20001，单项 10001 / 50202 / 50203 / 10002 / 15101；旧 `saveImageToPhotosAlbum` 保留，新接入用本接口 | 按需接入，兼容旧接口回退 |
| `getWindowInfo`（9.49+） | 胶囊 9.55+ | `menuButtons` 始终存在；9.55+ 胶囊容器返回 `menuButtons.capsule`，`back`/`me`/`share` 为 `null`；`gestureArea` 在胶囊容器默认全 0（禁左边缘侧滑）。顶部避让：优先有效 `capsule`（`width>0 && height>0`），否则 `back`/`me`/`share`；`max(safeArea.top, bottom)`，不叠加 `statusBarHeight`；无有效按钮 fallback `max(safeArea.top+44, 104)`，接口不可用 fallback `max(注入 top+44, 104)` | P0 |
| Storage（9.46+） | 9.46+ | 正常业务统一容器 Storage；`localStorage`/`sessionStorage`/`IndexedDB`/Cookie/Cache 仅确认 `clientVersion < 9460` 且确需兼容时使用；**版本未知、SDK/方法缺失、调用失败均不得回退浏览器存储**；`getStorage` 无 key 时 iOS resolve 且 `data` 为 `""`，`null`/`""` 都按无缓存处理，不能直接 `JSON.parse("")`；迁移历史数据先调查旧位置/结构，旧值不能覆盖新值 | P1 |
| `share`（9.53+） | 9530 | 仅全屏容器；`type=card\|image`；`type=image` 的 `image_resource` 必填（Data URI / 本地路径）；每用户每天每小工具 10 次；`type=image` 仅站内私信，站外使用当前页 H5 海报；错误码 10001 / 15501 / 15502（模拟器不支持、非全屏、重复调用）/ 15503（频控） | P1 |
| `postNote` | 方法存在性 | `mediaInfo.live_photo_resources`（在线字段名）；`mediaInfo` 必填；`image_resources` / `video_resources` / `live_photo_resources` 至少一种；标题 ≤20 字、正文 ≤1000 字 | P1 |
| `interactionOpenApi`（9.49+） | 9490 | 仅图片、媒体必须是本地文件句柄、`miniToolSnapshotInfo` ≤2KB、调用后容器关闭小工具再拉起评论区 | P1 |
| `saveImageToPhotosAlbum` | 9420 | `filePath` 为 data URI 或本地路径；用户主动触发；大图先 `writeTempFile` | P1 回退 |
| `vibrateShort` / `vibrateLong` | 9500 | `vibrateShort({type})` type 必填 `heavy\|medium\|light`；无马达可能成功但无体感；无自定义时长 | P0 |
| 云存储 / 排行榜 | 9510（内测） | `submitScore` 上传必须勾选「用户头像昵称授权」，否则 1005；`getRankList` 前 100 名；榜单缓存 30–60s；`2002` 有限退避；`data: []` 才是空榜；150 QPS 限频；昵称不得自行采集/存储 | 排行榜 P2；云存储按需 |
| `AI.createModel().generateText()` | 内测加白 | 非流式；模型 `DeepSeek-V4.1-Flash-1017` / `dots-3-note-prev`；`messages` ≤40 条 / 12000 字符；`max_output_tokens` ≤2048；`temperature` 0–1.5；每用户每天 100 次；内容审核；**内测 AI 暂不能通过第三方 Agent 上传** | P3，`CAP_AI` 默认关 |
| `rewardAuthor` / `setCloseRetentionEnabled` | 9533（内测） | 需先开通赞赏能力；旧客户端可能持续等待，必须加超时并允许隐藏；关闭挽留默认 false | P3，`CAP_REWARD` / `CAP_RETENTION` 默认关 |
| `getLocation` | 9490 | `type` 非必填（`wgs84`/`gcj02`，地图显式 `gcj02`）；字段缺失为 `undefined` 不补 0；单次定位 | 按产品需要，默认不接 |
| 陀螺仪 | 9500 | `interval` 可选（`ui` 60ms / `normal` 200ms）；`stopGyroscope` 只停采集保留监听；非法回调同步抛 `TypeError` | 按玩法，默认不接 |
| 文件系统 | 9490 | `usr` 不随容器关闭清空，但卸载/清数据/包清理后可能丢失 | 按需 |
| `writeTempFile` / `getLaunchOptions` | 方法存在性 | 版本判断用 `getLaunchOptions` 读取 `miniToolEnv.buildVersion`；`writeTempFile` 把 base64 写临时文件供其他 API 传本地路径 | P0/P1 |
| Worker | 9530 | 仅包内 classic Dedicated Worker；每页最多 1 个；隐藏 30 秒回收；禁 module / blob / data / 外部 URL / 子 Worker | 按需，默认不接 |

## 3. §2.7 静态资源布局 / CSP / 兼容基线

- **§2.7（9.53.3+）**：不要求所有资源进 `assets/`；首屏强依赖、重要且体积小的资源可随主包下发；体积较大 / 非首屏 / 可延后加载的图片、字体放包根 `assets/`；**入口 HTML、入口 JS / CSS 必须在 `assets/` 之外**；参与优化资源须独立文件不做 base64 内联；不保证全部离线可用，应准备占位或重试。
- **§2.6 CSP**：脚本仅 `<script src="./...">` 同源外链，禁内联 / 行内事件 / `javascript:` / `eval` / `new Function` / WASM / external / data / blob；**必须经典脚本**（非 `type="module"`，无原生 `import` / `export` / 动态 `import()`）；Worker 仅 classic；音视频仅包内文件。
- **§2.2 JS / CSS 基线**：ES2017 / Chrome 61；Android 10+、iOS 18.4+；系统门槛、内核门槛、客户端接口版本分别判断；Android 产物同时满足 ES2017 与 Chrome 61。
- **Web Screen Wake Lock 禁用**，屏幕常亮用平台 `setKeepScreenOn`；正常业务持久数据用容器 Storage；仍禁 `navigator.clipboard` / `execCommand('copy'/'cut'/'paste')` / Web Locks / WebAuthn / `window.prompt` / `window.open` 等。
- **zip 允许文件类型**（以在线文档 / skill 为准）：`html/css/js/png/jpg/jpeg/gif/webp/svg/woff/woff2/json` 及在线契约允许的音视频；`.ico` 不在白名单（实测预览接口 `API_REJECTED`），打包时排除。
- **§7 离线 H5 性能优化**：首屏分阶段启动、资源体积与 OSS、Vite IIFE 示例、DOM/CSS/WebGL 优化与指标验收；详见 minitool skill 的 `references/offline-h5-performance/`（skill 1.11.1 起）。

## 4. 与本地基线 / 旧增量的冲突（在线优先）

| 本地 / 旧增量写法 | 在线文档（2026-12-16） | 处理 |
| --- | --- | --- |
| `followAuthor` / `getFollowStatus` P2（旧 11-10） | 接口已下线，容器常驻关注入口 | 不再接入 |
| AI 模型 `deepseek-v4-flash` / `dots-3-note-prev` | 新增 `DeepSeek-V4.1-Flash-1017`；旧模型下线 | 接入 AI 用新模型；`CAP_AI` 默认关 |
| 低版本 / 失败可按需回退浏览器存储 | 仅确认 `<9460` 才可兼容；版本未知 / 方法缺失 / 失败不得回退 | 严格按在线口径实现 |
| `getStorage` 只判 `data === null` | iOS 无 key 返回 `""`，与 `null` 同样按无缓存处理 | 不直接 `JSON.parse("")` |
| `live_photo_sources` | `live_photo_resources` | 用在线字段名 |
| 顶部 fallback 至少 104px | 9.55+ 胶囊容器优先 `capsule.bottom`；`back/me/share` 为 `null` | 优先有效 capsule，再独立按钮，104px 兜底 |
| `getLocation({ type })` 看似必填 | `type` 非必填 | 按在线 |
| 浏览器本地存储「允许」 | 仅明确 `<9460` 兼容路径可用，否则统一容器 Storage | 优先 Storage，回退严格门禁 |

## 修改记录

- 2026-12-17 基于在线文档 2026-12-16 更新：合并 2026-12-11 增量（`saveMediaToPhotosAlbum` / `setKeepScreenOn` / `getWindowInfo.capsule` / 关注接口下线 / AI 模型下线 / Storage 收紧 / §2.7 细化 / §7 性能章节），新增 2026-12-22 权限校验升级与 `.ico` 不允许打包提醒
