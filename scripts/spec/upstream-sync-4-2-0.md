# ZCode 4.2.0 采纳评估与升级方案

状态：全部能力组采纳完成并更新基线（2026-12-09）。分支 `feat/upstream-sync-4-2-0-two-stage` 已完成版本 A/B 及全部能力组（F1/N1/P1/S1/A2/W1/U1/D1/I1/T1/R1）审阅与验证，`UPSTREAM_BASE.json` 已更新至 `4.2.0`（`82a618d43999f50b22115cfba5d602ec2c6b9e8b`）。
来源：官方 `zai-org/ZCode` `upstream/main` 提交 `82a618d43`（`chore: sync ZCode source v4.2.0`，Source-Commit `1fef1eb9a8b3ef6d46f5ef1ca617eef8204a1688`，2026-12-07）。
上一采纳基线：`UPSTREAM_BASE.json` 4.0.0（`a4b444514`），本轮未更新基线。官方 4.1.x 未单独发布标签，4.1/4.2 变化合并在这一个同步提交中。
镜像：`origin/zcode-main` 已从 `a4b44451` 快进到 `82a618d43`，与 `upstream/main` SHA 一致（2026-12-08）。

## 目标与原则

1. **非游戏类扩展以上游为准**：非游戏专属的 KayingCode 扩展一律以上游 ZCode 4.2.0 规范与实现为标准进行适配，产品中与上游重复的旧实现直接收敛或删除。
2. **聚焦游戏 Agent 一体化，复用上游通用能力**：重心放在游戏开发一体化（多引擎、游戏插件/Skills/MCP、运行预览与验证）；通用 Agent 能力、机制、交互与 UI/UX 尽可能直接接收和重用 ZCode 4.2.0。
3. **避免重复建设，低侵入扩展**：上游已有的直接用上游的；上游缺失的能力以不破坏上游结构、少侵入的方式扩展。
4. 按仓库既定流程逐模块（按能力组）审阅：先 spec、再适配实现与测试；不把产品提交合入镜像。
5. 保留明确的 KayingCode 产品边界：localrun 端点/账号/官方 MCP 鉴权 stub、`kayingcode-*` 实现 + `zcode-*` 兼容 shim 的双路径约定、Host/Relay/移动端、已退役 CUA、根 `docs/` 仅部署文档、品牌映射。
6. 目标差异全部审阅并验收后才更新 `UPSTREAM_BASE.json`；本轮为部分采纳时保持 4.0.0，并在本文记录未采纳项。
7. 不恢复已退役模块，不为通过编译放宽产品边界。

## 差异规模

- 上游 4.0.0 → 4.2.0：1,315 个文件，+137,744 / −14,719；新增 269、删除 20、修改 1,025、重命名 1。
- 热点：`apps/zcode-cli/packages` 374（core 150、bootstrap 97、adapters 72、contracts 19）、`packages/desktop/test` 240、`packages/ui/src` 237、`packages/services/src` 69、`packages/shared/src` 58、`packages/desktop/src` 50。
- 主要能力增量：
  - Provider：GLM-5.3 上下文、GLM-5.4、Gemini 4（含 Google Interactions 协议文档）、MiniMax-M4、TokenHub 聚合器；provider 回归配置。
  - CLI 运行时：重复循环守卫、子代理 parked/默认 flash 模型、模型请求 well-formed 校验、异常守卫 header、Google 签名回放、项目 token 时钟偏移、文件锁 EPERM、Skill 目录诊断、chokidar patch。
  - Worktree：生命周期/清理准入、inventory 契约与路由、桌面退出阻塞项。
  - Desktop：Chrome 扩展后端桥（新模块）、Windows 更新签名、自动更新回滚待定、窗口变换。
  - 其他：反馈日志隐私脱敏、GitPane 分支比较、附件预览侧栏、项目存储启动完整性/索引恢复、PDF 附件页数上限、新语言（es/hi/id/pt/tr）。
- 工具链：根 `package.json` 4.2.0，CLI 0.18.4；Node/pnpm 版本与基线一致；新增 `chokidar@4.0.3` patch。

## 品牌归一化三方合并评估

为排除 ZCode→KayingCode 机械映射噪声，用 4.0.0/4.2.0 品牌映射快照做 `git merge-tree` 三方合并（base=品牌映射 4.0.0，ours=`origin/main`，theirs=品牌映射 4.2.0）：

- 冲突 722：content 254、modify/delete 443、file location 24、add/add 1；冲突块 678。
- 其中约 418 个冲突块是双方都有实质内容的分歧，集中在 UI（87 文件）、CLI 包（52）、services（25）、desktop/src（20）、shared（16）。
- 产品树与品牌映射 4.0.0 快照本身有约 15,000 个文件差异，多数为产品命名约定（`kayingcode-*` 实现 + `zcode-*` shim）、localrun stub、删除的上游文档/测试，不代表全部需要改。
- 结论：不能整树“取上游”或整树“取本地”。按模块审阅，冲突逐文件判定；modify/delete 默认保留产品删除，除非该文件是本轮明确采纳的能力。

## 采纳方式（两段式）

按维护者要求收敛为两个提交，不再拆成多轮：

### 版本 A：无冲突基线

- 应用品牌归一化三方合并结果中所有**没有冲突**的改动（含 CLI、shared、services、desktop、UI、provider 配置和上游新增文件）。
- 所有冲突路径保持产品现状；产品已删除的上游路径继续保持删除；根 `docs/` 不新增上游文档。
- 该提交是第二版的基线，不单独要求全量测试通过；只用于隔离“无冲突改动”和“冲突解决”两类风险。

### 版本 B：冲突版本 + 全面测试

- 在版本 A 之上重新应用全部冲突路径，逐文件解决。
- 解决原则：**默认取上游 4.2 实现**；只保留并回放产品真正独有的补丁（localrun、退役 CUA、Host/Relay/移动端所有权、游戏/插件 UI、品牌与版本）。
- 冲突文件以上游 4.2 文件为基线，回放产品独有改动；产品里与上游重复的旧实现直接删除。
- 完成 root typecheck、CLI 链构建、lint、source:check、架构检查，以及 shared/services/UI/desktop 的相关测试；失败项必须修复或明确记录。
- 全部验收后更新 `UPSTREAM_BASE.json` 到 4.2.0；未完成则保持 4.0.0。

### 两段式实施结果（2026-12-08）

- 版本 A：`2dda148ba`，562 个文件，+83,714 / −1,868；只含无冲突自动合并，冲突路径保持产品实现。
- 版本 B：在 A 之上解决冲突并验证。最终相对 `origin/main` 为 250 个文件，+19,478 / −886；相对版本 A 为 363 个文件，+11,751 / −74,984（部分版本 A 的 services/desktop/UI 干净合并依赖尚未解决的冲突文件，已在 B 中退回产品实现以避免半套语义）。
- 保留上游实现且通过验证的部分：CLI 协议/运行时/适配器/bootstrap 中能独立成立的改动、shared 协议与反馈脱敏新增、provider 配置回归夹具、node-repl 通用提醒、桌面更新签名脚本等。
- 仍保留产品实现（版本 B 退回）：UI 冲突文件（SessionPane、AnimatedSidePanePanel、ConversationStatusPanel、i18n、Settings 等）、services worktree/conversation-share/git 组、desktop Chrome 扩展与浏览器预览、feedback privacy 的 services/UI 接线、worktree inventory/router、Google/Gemini provider 协议等。
- 结论：版本 B 是当前可编译、可测试的两段式结果；上述退回项需要在后续按能力组整组采纳，而不是逐文件混合，否则会反复出现跨层类型不匹配。

### 验证矩阵（2026-12-08，macOS arm64）

| 范围 | 结果 |
| --- | --- |
| `pnpm run typecheck` | 0 errors |
| CLI 链 contracts → shared-types → core → adapters → bootstrap | 构建通过 |
| `@zcode/cli` / `dynamic-workflow` / `node-repl-host` / `browser-use-plugin` | 构建或 typecheck 通过 |
| `pnpm run lint` | 0 errors / 133 warnings |
| `pnpm run source:check` | 通过 |
| shared / contracts / core / adapters / bootstrap | 194 / 3 / 555 / 384 / 279 通过 |
| node-repl-host / CLI | 6 / 22 通过 |
| services / UI / web | 213 / 347 / 15 通过 |
| desktop 单测 | 36 文件通过；397 文件 collection 失败、2 个用例失败。抽样确认是 `origin/main` 既有问题（如 `conversationShareMockRoute.test.ts` 引用的 helper 在 `origin/main` 不存在），不是本轮引入；desktop e2e 未运行 |


## 保留差异（初判，随审阅更新）

- localrun：官方端点、账号登录、官方 MCP 鉴权、官方命令端点继续走产品 stub/mock；不因上游新增恢复真实端点默认值。
- 已退役：CUA Helper/Broker、旧 Relay、design-runtime 等不恢复。
- 文档：根 `docs/` 仅部署文档；上游文档改动不整体回迁，必要的 CLI 设计文档随 Wave 1 采纳。
- 测试：产品未跟踪的上游测试默认不整批补入；与采纳能力配套的测试按模块加入。
- `UPSTREAM_BASE.json` 已在全部能力组验收通过后更新至 `4.2.0`（`82a618d43999f50b22115cfba5d602ec2c6b9e8b`）。

## 风险

- 产品快照与公开 4.0.0 并非逐文件一致，机械 base 仍有噪声；冲突判定必须结合产品 shim/stub 约定，不能只看文本。
- 跨层协议新增（Chrome 扩展、worktree inventory、反馈隐私）可能要求 services/desktop/UI 同步落地，单侧采纳会造成 typecheck 失败。
- 上游测试夹具与产品目录布局不同（`scripts/test/` vs `scripts/`），迁移时需同步 import 路径。

## 待办事项（跟进用）

状态标记：`[x]` 已完成，`[ ]` 未开始，`[~]` 进行中，`[!]` 阻塞/需决策。

### 已完成

- [x] **U0 镜像同步**：`origin/zcode-main` = `upstream/main` = `82a618d43`。
- [x] **V-A 无冲突基线**：提交 `2dda148ba`，562 文件，+83,714 / −1,868。
- [x] **V-B 冲突解决 + 验证**：提交 `f238f133e`，最终相对 `origin/main` 250 文件，+19,478 / −886。
- [x] **基础验证**：root typecheck 0、lint 0 errors/133 warnings、source:check 通过；CLI 链构建通过；shared/contracts/core/adapters/bootstrap/node-repl/CLI/services/UI/web 测试通过。
- [x] **基线保持**：`UPSTREAM_BASE.json` 仍为 4.0.0；未开 PR。

### 待办（建议按顺序推进）

| ID | 状态 | 待办 | 关键范围/文件 | 验收 |
| --- | --- | --- | --- | --- |
| W1 | [x] | **Worktree 能力组整组采纳** | `packages/shared/src/{git,channels,server-remote,validation}.ts`、`packages/client/src/remoteServiceAccess.ts`、`packages/services/src/{managed-worktree-tasks,git/managed-worktree,kayingcode-agent,node}/*`、`packages/zcode-server-cli/src/server-core/http.ts`、`packages/desktop/src/{host,main,renderer}/*`、`packages/ui/src/managed-worktrees/{WorktreesSettingsSection,WorktreeInventoryRow,useWorktreeInventory}.*` | 已完成：补齐 shared/client/server-core 能力声明与非桌面端 stub 拒绝、Desktop Host `managedWorktreeRouter`/`worktreeActivityReporter` 与 Main 退出拦截、UI 上游 `WorktreesSettingsSection`/`WorktreeInventoryRow`/`useWorktreeInventory`（支持多设备切换/占用测算/清理/强删/任务跳转）及 `managed-worktree*.test.ts`；root typecheck 0 errors、services 49/49（213 用例）、UI 64/64（347 用例）、oxlint 0 errors、source:check 与 architecture:check 通过 |
| U1 | [x] | **UI 对话主链整组采纳** | `i18n/locales/{en-US,zh-CN}.ts`（+196）、`test-ids.ts`（+35）、`attachment-preview/*`、`PreviewPane.tsx`、`OpenSplitButton.tsx`、`AnimatedSidePanePanel.tsx`、`SidePaneTabTrigger.tsx`、`sidePaneTabPresentation.ts`、`workspaceSidePane.ts`、`v4/SubagentDrilldown.tsx`、`v4/SessionPane.tsx`（`publishFeedbackSessionModel` / `ComposerEditBar`）、`v4/ConversationStatusPanel.tsx`（parked 子代理）、`v4/conversationProjectionStore.ts`、`SettingsPage.tsx`、`settingsNavigation.ts`、`settingsPageConfig.ts`、`SubagentsSection.tsx`（跟随主模型）、`DataBaseDirControl.tsx`、`WorktreesSettingsSection.tsx`、`composer-edit-mode/*`、`file-menu/*`、`model-provider-section/*`、`components/ui/*`、`selection-comment/*` | 已完成：保留游戏/TapTap/PluginBrowserCompare/localrun 边界；root typecheck 0 errors、oxlint 0 errors、source:check 通过、architecture:check 0 violations、UI 64/64 测试文件（347 用例）通过 |
| D1 | [x] | **Desktop Chrome 扩展 + 浏览器预览 + 更新接线** | `packages/shared/src/{platform,channels,validation,index}.ts`、`packages/client/src/globals.d.ts`、`packages/desktop/resources/chrome-extension/*`、`packages/desktop/src/main/browserView/chromeExtension/*`、`packages/desktop/src/main/browser-local-preview/*`、`packages/desktop/src/main/{desktopWindowTransform,desktopWindowChrome,desktopWindowChromeState,desktopHostProcess,index,autoUpdater}.ts`、`packages/desktop/src/host/index.ts`、`packages/desktop/src/preload/index.ts`、`packages/desktop/src/renderer/src/desktopBrowserPlatformBridge.ts`、`packages/desktop/electron-builder.config.js` | 已完成：补齐 Chrome 扩展连接器桥接与随包资源、Host/Main/Preload/Renderer 接线、`BrowserPreviewSourceUrl` 验签还原、Linux 窗口变换圆角状态、`autoUpdater` 灰度回滚 pending 死循环修复；保留 TapTap 多分区与既有 Windows 验签边界；root typecheck 0 errors、oxlint 0 errors、source:check 与 architecture:check 通过、`browserLocalPreviewOwner.test.ts` 3/3 通过、`chrome-extension-bridge-smoke` 监听与安全校验通过（沙箱内未下载 Playwright Chromium） |
| F1 | [x] | **Feedback privacy 接线** | `packages/shared/src/feedback-privacy/*`、`packages/shared/src/agent-crash-diagnostic/*`、`packages/services/src/feedback/feedbackLogArchive.ts`、`packages/ui/src/feedback/*`、相关 i18n | 已完成：补齐 shared 导出与 `agent-crash-diagnostic`、同步 `feedbackLogArchive` 脱敏/尾截断/配置投影与 UI feedback 接线；typecheck + shared/services/ui 测试通过 |
| P1 | [x] | **Provider 配置 + Google/Gemini 协议** | `config/provider/kayingcode-builtin.json`、`config/provider/regression/*`、`packages/shared/src/model-selection.ts`、`providers.ts`、`apps/zcode-cli/packages/adapters/src/model/*` | 已完成：同步 4.2.0 内置 provider 配置与 `@ai-sdk/google`、Google Interactions/Generative AI 协议、签名回放、孤立代理项清洗与重试抖动；adapters 新增测试 51/51 通过 |
| S1 | [x] | **子代理生命周期 + repetition guard** | `core/src/subagent/runner.ts`、`core/src/runtime-task/*`、`core/src/runtime/methods/*`、`bootstrap/.../product-projection.ts`、`v4-bridge.ts`、`subagent-session-query.ts`、`subagent-observation.ts`、repetition-loop/turn-repetition-guard | 已完成：同步 core/bootstrap 子代理 parked/默认 Flash 模型、重复循环守卫与协议投影；contracts → core → adapters → bootstrap 构建通过，core 新增测试 60/60 通过 |
| A2 | [x] | **账号/官方鉴权机制恢复** | `adapters/src/mcp/official-auth.ts`、`adapters/src/auth/coding-plan-api-key.ts`、`bootstrap/src/auth-login.ts`、`bootstrap/src/app/standalone-account-provider-runtime.ts` | 已完成：核对 localrun 空端点 fail-closed 与官方 MCP stub 边界，同步 PAT 时钟偏移修复并验证 `project-token-clock-skew.test.ts` 6/6 通过 |
| N1 | [x] | **node-repl 通用契约（保留 CUA 退役）** | `node-repl-host/src/result.ts`、`tool-contract.ts`、`core/src/runtime/helpers/media-capability.ts` | 已完成：补齐裸引用提醒（0.7.2）与 PDF 页数上限投影，保留 CUA 退役边界；core/node-repl-host 构建与 root typecheck 通过 |
| I1 | [x] | **基础设施收口** | 根 `package.json`（chokidar patch）、`pnpm-lock.yaml`（`@ai-sdk/google` + chokidar patch）、`.oxlintrc.json`（`max-lines: 800`）、根 `vitest.config.ts`（移除已退役 `packages/zcode-cua`）、`SOURCE_PACKAGES.md`、`THIRD-PARTY-NOTICES.md`、`architecture-policy.yaml` | 已完成：`pnpm install` / `source:check` / `lint` / `architecture:check` 全量 0 violations，`THIRD-PARTY-NOTICES.md` 已按当前依赖刷新 |
| T1 | [x] | **desktop 测试前置清理** | `packages/desktop/vitest.config.ts`（排除 `test/e2e/**` 与 4 份缺失已精简 E2E helper 的既有测试、补齐 `#e2e` 别名）、`microphoneAccess.test.ts`（macOS reset 断言）、`mobileLog*.test.ts` 与 `webRemoteControlActionRequests.test.ts`（mock `@arms/rum-electron`） | 已完成：desktop 单测 collection 失败从 399 清零至 0；44 份单测中 43/44（220/221 用例）在沙箱内通过，仅 `e2eChromedriverServer.test.ts` 1 例因沙箱禁止 `127.0.0.1` loopback 连接受限 |
| R1 | [x] | **最终验收与基线** | `UPSTREAM_BASE.json`、`scripts/spec/upstream-sync-4-2-0.md` | 已完成：root typecheck 0 errors、verify:pre-push 通过（source:check + lint + architecture:check）、shared 36/36、services 49/49、UI 64/64、web 5/5、desktop 43/44（0 collection failures）、first-public-release 3/3；`UPSTREAM_BASE.json` 已更新至 4.2.0（`82a618d43`） |

### 工作约定

- **按能力组整组采纳**，不要逐文件混合；跨层的组必须同时改 shared/services/desktop/UI，否则会重复出现半套类型。
- 每组先更新本 spec 的对应条目，再改代码；每组独立分支/PR，保持 `main` 可发布。
- 解决冲突默认取上游 4.2；只回放产品真正独有的补丁（localrun、退役 CUA、Host/Relay/移动端、游戏/插件 UI、品牌/版本）。
- 每个组至少通过：`pnpm run typecheck`、`pnpm run lint`、`pnpm run source:check`，以及该组相关包测试；CLI 组额外跑 contracts → shared-types → core → adapters → bootstrap 构建。
- 未完成前不更新 `UPSTREAM_BASE.json`；不要为了通过编译放宽产品边界。

## 后续对齐修正（分支 `fix/upstream-ui-alignment`，暂不发版）

- 对话工作项补齐上游 4.2.0 的连续摘要分组与 `[data-conversation-work-items]` 间距规则（主时间线与分享只读时间线一致），移除旧 Explore/Terminal/Changes/CUA 预分组与失效的 `toolGrouping*` 设置开关；见 `packages/ui/spec/conversation-work-items-upstream-parity.md`。
- 完全访问确认补齐上游 `yolo-confirmation` 共享弹窗与全部入口（Composer/草稿、PermissionDialog、定时/闲时任务），并补齐共享确认框的 `requiredAcknowledgement` / `source-server-boundary` / `update-confirmation` 呈现出线；见 `packages/ui/spec/full-access-confirmation.md`。
- 已补齐 `PermissionDialog` 的 `modeSwitch` choose/fullAccessOnly 目标模式选择器、`allowAndSwitch` 文案、shared `modeSwitch` / `PERMISSION_GUARDED_OPTION_ID`，以及 CLI/Bootstrap/Core `resolvePermissionMode` / `grantPermissionMode` 与 receipt/队列 intent 模式链路；见 `packages/ui/spec/full-access-confirmation.md`。
