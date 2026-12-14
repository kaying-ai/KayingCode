## 项目定位与功能取舍

KayingCode 以 ZCode harness 为载体，全面接入游戏开发场景，面向多游戏引擎、多平台，打造从开发、运行预览到测试验证的游戏开发 harness。KayingCode 的核心增量是面向游戏开发的场景化改造，而非另建一套通用 Agent 底座。

- **非游戏类扩展以上游为准**：所有非游戏专属的通用 Agent 能力、机制、协议、架构与规范，一律以上游 ZCode 为标准进行适配；不维持平行的通用实现，产品里与上游重复的旧实现直接收敛或删除。
- **机制级修复必须同步上游机制实现，不做等价替代**：性能、时序、并发、缓存、重连、限频这类机制级问题的修复，采纳上游时以“机制一致”为验收标准。上游用什么机制（例如按历史数组引用冻结的分区缓存、身份复用 selector、`flushWindowMs` 合批窗口）就同步同一套机制与不变量，不得改写成行为看似等价、但每帧整窗扫描或重建的实现，也不得只搬上游的“结果”而丢掉机制本身。
- **机制对齐要核对上游全部落点**：同步机制时把上游该机制的调用方逐个列出来核对（如 `memoizeByRows`、`getConversationRowsPartition`、`advanceConversationRowsPartition` 的每一处使用），缺失项要么补齐，要么在所属 spec 记录原因、影响范围与验证依据；只对齐其中一处视为未完成。
- **聚焦游戏 Agent 一体化，复用上游通用能力**：研发重心放在游戏开发闭环（多引擎接入、运行预览、测试验证、游戏插件/Skills/MCP 一体化）；通用 Agent 部分尽可能直接重用和接收 ZCode 的机制、交互与 UI/UX，不能仅因某能力不是游戏专用而删减。
- **避免重复建设，低侵入扩展**：上游已有的能力直接用上游的；上游缺失但游戏场景或产品边界确需的能力，优先通过插件、MCP、Skills、引擎适配与现有公开接口，以不破坏上游结构、少侵入的方式扩展，避免分叉上游主干代码。
- 扩展与取舍优先判断：是否改善游戏开发闭环，是否适配多引擎与多平台，是否保持上游能力和接口的可持续兼容。将长期产品方向与当前已实现、已验收能力分别说明。
- 确需偏离或排除上游行为时，在所属 spec 记录具体原因、影响范围及验证依据；已明确的产品边界、安全约束和平台可用性仍须遵守，不因“保留上游”而未经评估恢复不适用模块。
- 对外介绍以当前首次发布形态组织，不以旧 KayingCode 实现的移除、替代或迁移作为产品说明。用户流程用游戏开发和连接操作表达，内部身份与凭据机制放在技术说明中。

## 核心原则

- 新增或修改行为前，先在所属应用或包内更新对应 spec；目录不存在时按需创建。先明确产品规则、状态所有者、接口和验收场景，再实现代码。根 `docs/` 仅存放部署文档。
- 以当前检出的源码、`package.json` 和架构策略为准。说明中只保留当前仓库提供的功能、命令和文件；删除功能时同步清理指令和技能中的引用。
- 定位问题时，未明确要求修改代码就先调查原因。结合源码、日志和运行时证据，区分已确认原因与待验证假设。
- 保留与任务无关的本地改动，不自行恢复已移除的模块或内部依赖。

## 分支命名与流向

- `main` 是 GitHub 的 KayingCode 默认分支。新任务从同步后的 `origin/main` 开短期主题分支，使用 `project-drag`、`fix/session-reconnect` 等清楚的名字。通过 PR 和检查后合入，合并后清理。
- `zcode-main` 跟踪官方 [zai-org/ZCode](https://github.com/zai-org/ZCode) 的 `main`。从 `upstream/main` 原样快进并核对 SHA。发现分叉先排查，禁止把产品提交合入镜像或向官方上游推送。
- 上游采纳从产品 `main` 开适配分支，比较 `UPSTREAM_BASE.json.commit` 和 `upstream/main`。先更新相关 spec，再按模块审阅和验收：非游戏类扩展以上游为准，通用 Agent 机制与 UI/UX 优先直接接收上游，上游缺失的以低侵入方式扩展，同时保留品牌、配置和平台边界。目标差异全部验收后更新采纳基线，单独同步镜像和部分采纳时保留原基线。**按文件采纳时必须整份对齐该文件的机制实现**：同一文件里上游的缓存、合批、身份复用等机制不能只取其中一段，否则会留下“结果对、机制缺”的退化实现（历史案例：`conversationProjectionStore` 只采纳了订阅/恢复逻辑，漏掉 rows 分区缓存，导致长会话流式每帧整窗重建）。
- 维护者 clone 的 `origin` 指 GitHub 产品主库，`upstream` 指官方 ZCode，`gitee` 指 GitHub 单向更新的产品备份库，`legacy` 用于查阅旧历史。开工运行新鲜度检查，产品基线为 `origin/main`。镜像和迁移步骤见 [仓库同步指南](docs/deploy/github-gitee-repository.md)。
- 清理旧分支前核对有无独有提交及其他 worktree 占用。旧历史归档标签推送到所属归档库。
- 版本发布按下方 [版本发布](#版本发布) 执行；正式 `kaying-code-v<版本>` 标签指向发布验收通过的 GitHub `main` 提交。热修也通过 PR 进入 `main`。

## 版本发布

发布由标签自动驱动，不要在本地手工创建 Release 或上传制品，也不要为了等构建在前台持续轮询；推送标签后按需用 `gh run list` / `gh run view` 查询，`Publish GitHub release` 会在三套签名构建全部成功后自动创建或更新 Release。

1. 从同步后的 `origin/main` 开 `release/<版本>`，保持工作区干净；无关本地改动先 stash，发布提交不能混入。
2. 根 `package.json` 是产品版本基准。执行 `pnpm exec release-it --ci --increment patch` 生成版本与 CHANGELOG。必须用 `pnpm exec` 传参；`pnpm run release -- --ci ...` 会把参数当位置参数并退回交互模式。release-it 推荐 minor 时，仍按维护者决定显式指定 patch。
3. 同步各端显式版本：`apps/zcode-cli/packages/cli/package.json`、`apps/kayingcode-mobile-taro/package.json` 与 `src/ui/appVersion.ts`、`apps/kayingcode-mobile-flutter/pubspec.yaml`（build number 递增）与 `lib/update/app_version.dart`、`README.md` / `README.en.md` 下载链接。
4. 运行 `pnpm run source:map`、`node scripts/licenses.mjs notices`、`node scripts/licenses.mjs check`（strict 缺口如实记录）、`node --test scripts/first-public-release.test.mjs`、`pnpm run verify:pre-push`、`pnpm run typecheck`；把同步文件 amend 进同一个 `chore: release` 提交。
5. 推送 `release/<版本>` 并开 PR；可启用 auto-merge，让 `Source checks (Windows)` 通过后自动合入，不必前台等待。
6. 预验收：在合入后的 `main` 提交创建 `kaying-code-preflight-v<版本>-<提交前12位SHA>` 标签。推送前为精确标签临时放行 `macos-release`、`linux-release`、`windows-release`、`android-release` 四个环境，验收后立即删除规则并确认只剩 `kaying-code-v*`。预验收只上传带 `preflight` 名称的 Actions 制品，不创建 Release。
7. 正式发布：同一 `main` 提交推送 `kaying-code-v<版本>` 标签，自动触发三套签名构建；全部成功后自动发布。任一步失败只重跑失败 job（`gh run rerun <run-id> --failed`），不放宽签名、公证或验签标准。macOS 默认只构建 Apple Silicon；Intel（x64）自 0.1.5 起暂停，恢复前先在发布版本 spec 记录需求与验证范围。
8. 0.1.4 起默认恢复“先预验收、再正式标签”；确需跳过预验收时，必须在 `scripts/spec/product-release-version.md` 记录一次性偏离、原因、影响范围和验证依据。

## 命令与仓库结构

开工前运行 `node scripts/check-workspace-freshness.mjs` 检查基线。Node 版本以 `mise.toml` 为准。

以下命令从仓库根目录执行：

| 用途             | 命令                                                |
| ---------------- | --------------------------------------------------- |
| 类型检查         | `pnpm run typecheck`                                |
| Lint             | `pnpm run lint` / `pnpm run lint:fix`               |
| 格式检查         | `pnpm run fmt:check`                                |
| 桌面开发         | `pnpm run dev:desktop`                              |
| Web 开发         | `pnpm run dev:web`                                  |
| 目录结构检查     | `pnpm run source:check`                             |
| 提交前检查       | `pnpm run verify:pre-push`（目录、Lint 与架构检查） |
| 架构检查         | `pnpm run architecture:check --changed`             |
| 模块阅读包       | `pnpm run architecture:context <module-id>`         |
| 未使用依赖与导出 | `pnpm run knip`                                     |
| 导出引用查询     | `pnpm run dep:refs --list-exports <file>`           |

测试入口以目标包当前的 `package.json` 和实际测试文件为准，不假定存在统一的单测或 E2E 命令。

源码应用定位见 [apps/README.md](apps/README.md)；完整包名、公开入口和内部依赖见根目录自动生成的 [SOURCE_PACKAGES.md](SOURCE_PACKAGES.md)。新增/移动包或修改插件元数据后执行 `pnpm run source:plugins`、`pnpm run source:map`，再以 `pnpm run source:check` 验证。官方插件发行只在 `config/official-plugins.json` 登记，禁止维护平行版本清单或手改生成的 Contracts。新增文件先判断是可交付应用、共享包、可启停插件还是开发工具；pnpm-workspace.yaml 是 TS 工作区的登记来源（包管理器为 pnpm，锁文件 `pnpm-lock.yaml`）。

仓库文档落点：根 `docs/` 仅保留部署指南；其他行为规范在所属应用或包内维护。`scripts/generate-source-map.mjs` 独占根 `SOURCE_PACKAGES.md` 的生成，`source:map:check` 必须在输出缺失或过期时失败。图标母版位于 `assets/brand/kayingcode.png`，`scripts/generate-kayingcode-icons.py` 从该文件生成各平台资产；移动母版后，原有图标验收必须保持通过。

- `packages/desktop`：Electron main、host、renderer。
- `packages/web`、`packages/server`：Web 客户端与服务端。
- `apps/kayingcode-site`：独立静态产品站；包名 `kayingcode-product-site`，不复用工作台业务运行时。
- `packages/ui`：共享 React 组件、hooks 与 Zustand store。
- `packages/services`：业务服务；`packages/rpc`：RPC 框架。
- `packages/shared`：共享协议与类型；`packages/client`：Agent 客户端 SDK。
- `apps/zcode-cli/packages/cli`：Agent CLI/TUI 入口与 SEA 构建；Agent 共用运行时、契约、adapter、bootstrap 位于 `apps/zcode-cli/packages/*`。
- `packages/zcode-server-cli`：上游常驻服务 CLI、远程 staging 与代理；保留 Desktop SSH/WSL/Docker 开发容器支持。
- `apps/kayingcode-relay-cloudflare`：V2 Relay、设备身份与授权及上游 Web 同源托管。协议来自 `packages/shared/src/web-remote-relay`；账号、设备与 socket lease 属于 WebRemoteRelayObject，任务和快照属于已有 Host。旧 Docker Relay、relay-core、agent-relay、Node control、审核与 admin 已退役，不得恢复其依赖或部署指令。历史 RelayObject 仅为不绑定的迁移占位，不得通过删除类迁移擅自销毁生产数据。
- `apps/kayingcode-mobile-taro`、`apps/kayingcode-mobile-flutter`：移动接入渠道，分别使用 TS 与 Dart 工具链。
- **Flutter 多端发布前必须阅读 [`apps/kayingcode-mobile-flutter/AGENTS.md`](apps/kayingcode-mobile-flutter/AGENTS.md) 的 SDK 切换规则**：Agent 先运行 `node scripts/flutter-target.mjs <android|ios|ohos> check`，再由同一入口构建。Android/iOS 使用项目 `.fvm/flutter_sdk` 固定的上游 Flutter 3.35.5；鸿蒙使用独立 CPF-Flutter `3.35.8-ohos-1.0.4` 与受支持的 DevEco/HarmonyOS 编译 SDK。不得为切换平台修改 `.fvmrc`、根 `pubspec.lock` 或全局 PATH。
- `plugins/`：内置与本地能力插件；`tools/`：开发、校验和研究工具。
- Computer Use 运行实现只在 `apps/zcode-cli/packages/kaying-computer-use-plugin`；旧 `@kayingcode/cua`、Helper/Broker、权限面板和 PiP 已退役，不得重新依赖或恢复。`apps/zcode-cli/packages/node-repl-host` 只承载 JS 与 Browser Use。
- `CONTEXT.md`：插件商店领域词汇；修改相关 UI 前阅读。
- `DESIGN.md`：UI 设计规范；修改 UI 前阅读。

## 实现与验证

- 代码改动使用 `.agents/skills/architecture-governance/SKILL.md`，先运行架构检查，再读取目标模块的受控上下文。
- 避免重复状态和多条写入路径。明确唯一所有者、接口、依赖方向、事件顺序与幂等边界，不能用超时掩盖同步问题。
- 有行为改动时先补充对应测试；交互改动需要 E2E 场景。检查测试与实现是否一致，并实际执行可用的验证。未执行或环境受限时如实说明。
- 机制级改动（缓存、合批、身份复用、限频、重连）要给出机制对齐证据：上游落点逐项核对结果 + 等价性测试（新机制输出必须与被替换的实现逐项相等）+ 长会话/高频场景的量化前后对比。只有“测试通过”不算完成。
- 修复 bug 时用中文注释说明原因和修复依据。发现设计缺陷时先与用户对齐，不不断增加兜底分支。
- 涉及状态、时序、远端或异步同步的方案，用图展示所有者及事件顺序。
- 必须执行 `pnpm run typecheck` 和 `pnpm run lint`，报告真实结果，不将已有失败写成通过。
- 使用异步文件和网络 IO；跨包导入使用公开入口，遵守现有路径别名。
- 禁止 UI 直接调用 Repo、Service 引用 Runtime 具体实现、跨域导入实现细节及循环依赖。

## UI 与平台边界

- 遵守 `DESIGN.md`，复用已有组件，兼顾桌面与手机 Web 的布局、交互、主题和国际化。
- 组件通过 `packages/ui/src/hooks/` 访问服务；平台操作通过 `IPlatformService`（`packages/shared/src/platform.ts`），不直接调用 `window.kayingcode`。
- 通过依赖注入处理 Desktop、Web、本地和远程环境的差异，并兼顾 Windows、macOS 和 Linux。
- Zustand 状态位于 `packages/ui/src/store/`。广播同步的主题、语言等字段需要防止回环；UI 局部状态不应被误当作服务端事实。
- hooks 中含 JSX 的文件使用 `.tsx`。

## 进程、协议与远程控制

- Desktop app 通过 stdio 与 Agent 通信。协议改动同步更新 `packages/shared/src/kayingcode-protocol/index.ts`，提供严格类型与运行时校验。
- Main 负责窗口、原生操作、进程调度和消息转发，不承载 task/session 业务状态。
- 每个窗口使用一个 window-scoped Local Host；本地 workspace 共享该 Host。远程 workspace 由窗口内的连接注册表管理，不另建 Desktop Remote Host。
- 手机远控连接桌面已有 Host attachment，复用会话运行时；不为手机另起 Agent、Local Host 或远程会话。
- Desktop 的 `desktop-continuous` 实时链路与手机的 `web-remote-replayable` 恢复链路必须明确区分。修改 stream、snapshot、queue 或重连时，同时验证两种语义。
- 外部 relay 与 Main 只做鉴权、配对、心跳、转发及 attachment 调度，不保存任务队列、快照等业务状态。
- 已接受的 busy/running 输入由 CLI/runtime `CommandInbox` 串行 admission；Renderer 只保留未提交草稿与 pending optimistic overlay，Host owner/lease 负责路由。
- 保留 owner/lease、跨 Host 路由和 stale run 防护，不能仅根据单一路径删除边界判断。

## 公开 Client API 与本地 ApiMock

公开客户端接口（`/api/v1/client/*`）统一走 `packages/shared/src/client-public-api/`，禁止在业务代码里手写 URL 或各自 `new URL`。

- `contracts.ts`：请求/响应数据结构与解析；`endpoints.ts`：路径常量与 URL 构造。
- `types.ts`：`IClientPublicApi` 端口；`mock.ts`：本地 ApiMock；`remote.ts`：远端实现；`factory.ts`：按 endpointOrigin 选实现。
- **KayingCode.localrun（无官方端点）走 ApiMock 本地返回，不发网络请求**；有官方端点走远端。空 origin 不得进入 `new URL`，会抛 `Invalid URL`。
- 新增或扩展公开 API 时按此顺序：在 `contracts.ts` 落数据结构与解析 → 在 `types.ts` 的 `IClientPublicApi` 加方法 → `mock.ts` 补本地缺省 → `remote.ts` 补远端请求 → 消费方只依赖接口。
- 装配用 `createClientPublicApi({ resolveEndpointOrigin, request, local? })`；请求细节经注入的 `request` 端口，便于 Desktop/Host/Node 各自适配。
- 帮助/强更/灰度等同源 `/api/v1/client/configs` 的消费方，复用 `endpoints.ts` 与 `contracts.ts`，不要复制 envelope 解析。

## Workspace Identity

- `workspaceIdentity` 用于身份隔离，`workspacePath` 用于文件操作、命令 cwd、Git 和路径展示。
- 身份 key 统一为 `workspaceIdentity?.trim() || workspacePath`，适用于去重、绑定、缓存、队列、持久化和请求关联。
- 远程链路贯穿传递 `workspaceIdentity` 与 `remoteSessionId`，不得仅按路径匹配。
- 新接口保留本地路径 fallback；远程 identity 复用现有构造和解析工具，不在业务代码中手写格式。

## 日志

- UI 使用 `packages/ui/src/logger.ts`，不直接使用 `console.log` 或 `window.kayingcode?.log`。
- Agent/session/runtime 相关服务日志使用 `createServiceLogger(scope)`（`packages/services/src/logger/serviceLogger.ts`）。
- `debug` 用于协议原始数据、流式 chunk 和逐条工具更新等高频诊断，生产环境不落盘。
- `info` 用于进程和会话生命周期、权限结果、一次性初始化等生产可用事件。
- `warn` 用于可恢复异常；`error` 用于崩溃、握手失败、鉴权丢失等不可恢复错误。
- 不在日志、示例或提交中写入凭据、真实用户数据和内部服务地址。
