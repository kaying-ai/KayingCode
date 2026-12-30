# TapTap 上游维护

## 规则、边界与接口

- vendor/instant-games-open-mcp/upstream-lock.json 是所分发 Maker runtime 的唯一版本及完整性来源。2026-12-30 起上游为 `taptap/maker-mcp` 仓库的 `@taptap/maker-mcp` 单包；旧 `@taptap/maker` 与 `@taptap/instant-games-open-mcp` 不再分发。维护时查 npm 官方 registry 的 latest，并检查包差异后固定具体版本与 SHA-512，不把 latest 带入运行时。
- vendor/instant-games-open-mcp 目录名保留为兼容路径，供现有 native `kaying-for-taptap-core` 二进制和官方插件 seed 路径使用；目录内只存放新包的 `dist/maker.js` 与许可/锁文件，不恢复已移除的 `server.js` / `proxy.js`。后续改名必须同时更新 TypeScript、Rust 路径并重建所有平台 native 产物。
- 同步沿用 scripts/sync-vendor.mjs；先校验 npm tarball integrity，再应用本地发布策略，最后记录分发文件的 distSha512；同步会清理锁文件之外的旧 dist 文件。THIRD_PARTY_NOTICES.md、vendor 内上游第三方声明与锁定版本保持一致。
- Maker 本地工作区仍为文件快照唯一所有者。更新不得恢复远端 needs_pull 的快进覆盖或阻塞 preflight；远端推进时沿用 fetch 历史、ours 合并保留本地内容、重试 push。不得自动发布用户项目。
- 官方插件身份沿用现有 ID。更新分发运行时时同步递增 package、manifest 和 MCP 报告版本，供插件安装和缓存识别。官方目录由配置和真实清单重新生成。
- 上游技能只在明确来源、许可、接口兼容时同步；KayingCode 原创技能和预览归属逻辑不被上游整包覆盖。新包的 `update-taptap-mcp`、`taptap-maker-local` 等 Skills 不整包导入，插件用户通过 KayingCode 官方插件市场更新，不执行 `npx @taptap/maker-mcp upgrade` 或全局 `taptap-maker` 安装。
- 0.0.38 的云端工作区修复诊断与项目 settings 健康规则适配进现有 game-publisher/gameplay-engineer；保留原有工具名、右侧预览和固定运行时。不会导入要求全局升级、独立控制台或另一套预览流程的技能。
- `kaying-for-taptap_publish` 与 native `maker.build` 调用 `maker_build_current_directory` 时显式传 `build_trigger="explicit_remote_build"`，避免被 `build_preview_preference` 偏好门禁拦截后误报未构建；Maker `init` 调用显式传 `--no-open`，避免插件内初始化额外打开制造工作台浏览器。

## 2026-12-30 迁移到 @taptap/maker-mcp

- 上游公告：`taptap/instant-games-open-mcp` 计划于 2026-12-30 停止维护，TapTap Maker MCP 迁至 `taptap/maker-mcp`，npm 包改为 `@taptap/maker-mcp`。KayingCode 属于插件分发方，按公告通过自有官方插件市场发布新插件版本，不要求用户手工 `upgrade`。
- 固定官方 registry latest `@taptap/maker-mcp@1.0.1`：tarball `https://registry.npmjs.org/@taptap/maker-mcp/-/maker-mcp-1.0.1.tgz`，integrity `sha512-iqA5Irpf8RPa0APaR8JrXa92Y1DTSAbiEHdnIeWTBVlmIh5T3/HFienDQeBqCU8AKXiQ/0S7fD8pU5HTsH2dDw==`。新包只分发 `dist/maker.js`（另有 Maker Skills 与文档），明确不含 legacy TapTap Open API MCP 的 `server.js`、`proxy.js`、native signer 和 OpenClaw 插件内容。
- `upstream-lock.json` 收敛为单包 `@taptap/maker-mcp@1.0.1`、`distFiles: ["maker.js"]`；移除 `@taptap/maker@0.0.43` 与 `@taptap/instant-games-open-mcp@1.24.16`。现有插件公开工具和预览链路没有调用 `server.js` / `proxy.js`，删除不会减少工具面；后续后台运营能力按需走 TapTap CLI，不依赖旧 Open MCP。
- 1.0.1 bundle 的 `pushMakerProject` 改为新的单行函数体（含 `pulledFromRemote`、`inspectCloudWorkspaceBeforePull` 等上游新逻辑）。`sync-vendor.mjs` 的本地发布策略补丁适配该结构：移除远端预检/阻塞 preflight 与 diverged 远端合并；push 被非 fast-forward 拒绝时只 fetch 历史并用 ours merge 保留本地快照；云端工作区修复路径同样使用 ours merge 并更新最终 commitHash。关键锚点缺失或补丁后仍出现 `mergeMakerRemote` 调用时同步直接失败。
- 兼容修复：TS `submit.ts` 与 Rust `native/core/src/taptap/operations/maker.rs` 的 `maker_build_current_directory` 参数显式增加 `build_trigger: "explicit_remote_build"`，避免 `build_preview_preference` 门禁返回 `isError:false` 的未构建结果；TS `setup.ts` 与 `remote-projects.ts` 的 `init` 调用增加 `--no-open`，避免插件初始化打开独立制造工作台窗口。新 runtime 仍读取 `TAPTAP_MAKER_HOME`、`pat.json`、`tap-auth.json` 与 `.maker-mcp/config.json`，现有用户凭据和项目绑定无需迁移。
- 插件包、manifest、MCP 报告版本统一递增至 0.1.4；更新 `THIRD_PARTY_NOTICES.md` 与 vendor 内上游第三方声明（新 bundle 含 `three 0.180.0` 与 `yoga-layout 3.2.1`），同步更新官方插件清单中的 required 路径（移除 `proxy.js` / `server.js`）并重新生成 Contracts。

## 2026-12-09 接入

- Maker runtime 从 0.0.41 升到 npm 官方 registry latest 0.0.43，Instant Games Open MCP 从 1.24.14 升到 1.24.16，官方插件版本递增到 0.1.3。
- 0.0.41 → 0.0.43 共 125 个上游提交、300 个文件。主要增量：Git 历史同步折叠与非 main 分支诊断、Maker Console 更名为制造工作台并新增 `maker_open_workbench` / `maker_local_preview` / `maker_workflow_preferences`、Canvas/UI 编辑器与模板能力、媒体模板改为按需从 CDN 下载（首个未缓存模板需要网络）、上游仓库重组将 legacy Open API 隔离到独立目录。
- 0.0.43 的 `maker.js` 改为压缩 bundle，体积由约 12.97 MB 降到约 11.07 MB；`pushMakerProject` 的 preflight、diverged、push 与云端修复流程保持同一语义。`sync-vendor.mjs` 的发布策略补丁同时支持旧格式与压缩格式，远端快进预检仍被移除，历史推进继续只 fetch 并以 ours 合并保留本地文件；关键锚点缺失时同步仍直接失败。
- Open MCP 1.24.16 的工具集合与 1.24.14 相同；`proxy.js` 仅版本标识变化，`server.js` 是自包含 bundle，新增依赖已内联，不需要给插件补依赖。H5 上传错误现在附带官方 TapTap CLI 迁移指引，广告接入 Resource 文案同步上游调整；Maker 工程发布、预览与转写入口不变。
- 仅同步已分发的 runtime bundle，不整包导入上游 skills/docs；官方插件身份、右侧预览、转写归属与固定运行时边界继续沿用。tarball 与 integrity 已按官方 registry 固定；同步时 npmmirror 尚未提供 maker 0.0.43，因此 lock 使用官方 registry URL。

## 2026-11-16 接入

- Maker runtime 从 0.0.38 升到 npm latest 0.0.41，Instant Games Open MCP 继续固定在 1.24.14，官方插件版本递增到 0.1.2。
- 0.0.41 延续云端工作区修复并扩充 Git 失败诊断。沿用本地快照权威补丁，将新版诊断中的手动 `git sync` 提示改为重试插件发布，保留 stderr/stdout 和云端状态排查。补丁锚点失效时同步失败。
- 仅同步已分发的 runtime bundle。新版控制台项目检查与上游技能不增加 KayingCode 自动化入口，现有工作区、发布和转写预览接口继续沿用。

## 所有者与时序

维护过程：官方 registry 元数据 → 固定 integrity 的 tarball → sync-vendor 校验/本地补丁 → lock 文件哈希 → 构建制品 → MCP 初始化与回归。运行时继续读取固定制品，不新增队列、缓存所有者或远程目录。

```mermaid
flowchart LR
    R[官方 registry 元数据] --> L[维护者审查并锁定版本及 integrity]
    L --> V[同步脚本校验 tarball]
    V --> P[保留本地发布策略补丁]
    P --> D[记录分发哈希并构建]
    D --> T[本地 Git 回归及 MCP 制品验收]
```

## 验收

1. 锁文件声明的 dist 文件存在且 SHA-512 一致；npm 版本、tarball 与 integrity 匹配。
2. 更新后 Maker 含本地发布策略，跳过远端内容同步 preflight；历史冲突仍保留本地快照。
3. 在临时本地 Git 远端上模拟双方历史推进，ours 合并后内容与删除项仍以本地为准，远端更新成功；不接触实际 TapTap 项目。
4. Manifest、package、MCP 版本一致；既有发布、预览、转写与项目管理测试通过。
5. 构建并初始化最终 MCP 制品，检查工具发现；不在验收中向平台发布游戏。
