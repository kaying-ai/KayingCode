# ZCode 4.2.0 采纳评估与升级方案

状态：部分采纳（2026-12-08）。分支 `feat/upstream-sync-4-2-0`（从 `origin/main` `88209371` 建立）；本轮只覆盖 CLI / shared / provider 配置范围，`UPSTREAM_BASE.json` 保持 4.0.0。
来源：官方 `zai-org/ZCode` `upstream/main` 提交 `82a618d43`（`chore: sync ZCode source v4.2.0`，Source-Commit `1fef1eb9a8b3ef6d46f5ef1ca617eef8204a1688`，2026-12-07）。
上一采纳基线：`UPSTREAM_BASE.json` 4.0.0（`a4b444514`），本轮未更新基线。官方 4.1.x 未单独发布标签，4.1/4.2 变化合并在这一个同步提交中。
镜像：`origin/zcode-main` 已从 `a4b44451` 快进到 `82a618d43`，与 `upstream/main` SHA 一致（2026-12-08）。

## 目标与原则

1. 按仓库既定流程逐模块审阅：先 spec、再适配实现与测试；不把产品提交合入镜像。
2. 采纳 4.2.0 的上游机制改进，保留 KayingCode 产品边界：localrun 端点/账号/官方 MCP 鉴权 stub、`kayingcode-*` 实现 + `zcode-*` 兼容 shim 的双路径约定、Host/Relay/移动端、已退役 CUA、根 `docs/` 仅部署文档、品牌映射。
3. 目标差异全部审阅并验收后才更新 `UPSTREAM_BASE.json`；本轮为部分采纳时保持 4.0.0，并在本文记录未采纳项。
4. 不恢复已退役模块，不为通过编译放宽产品边界。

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

## 采纳波次

### Wave 0：镜像与评估（本轮完成）

- `zcode-main` 快进并核对 SHA。
- 从 `origin/main` 建 `feat/upstream-sync-4-2-0`，记录本 spec。
- 不更新 `UPSTREAM_BASE.json`。

### Wave 1：CLI 基础层（contracts / shared-types / core / adapters / bootstrap / dynamic-workflow / CLI）

- 采纳协议与运行时机制改动；优先新文件与上游测试。
- 保留 localrun 与产品 endpoint/account stub：`official-auth`、`official-command-endpoint`、`standalone-account-provider-runtime`、`official-plugin-definitions`、`sea-official-plugin-assets` 等以产品实现为准。
- 对 additive 冲突优先取上游并补齐产品调用方；对产品已删除能力（如 CUA helper、design-runtime）保持删除。
- 验证：按 contracts → shared-types → core → adapters → bootstrap 构建顺序 typecheck；运行 core/adapters/bootstrap/shared 定向测试。

### Wave 2：shared / services / desktop main/host

- 采纳 worktree inventory、反馈隐私、项目存储完整性、Host 消息/协议新增项。
- 产品 Host/Relay/远程链路、窗口级 Local Host、手机 replay 语义保持现有所有者与事件顺序；协议新增字段必须同步 `packages/shared/src/kayingcode-protocol`。
- Desktop 新模块（Chrome 扩展后端）按需评估：先接协议与后端，UI 入口后置。
- 验证：shared/services 测试，desktop 定向 typecheck。

### Wave 3：UI

- 采纳 additive 模块（GitPane、附件预览、菜单布局守卫、新语言）并保留产品游戏/插件目录、品牌与设置页定制。
- i18n 只补新 key，不覆盖产品文案；冲突文件逐段合并。
- 验证：UI typecheck、相关 vitest、lint。

### Wave 4：根与基础设施

- 根 `package.json`、`pnpm-lock.yaml`、chokidar patch、scripts（worktree/windows update/chrome extension smoke）、provider 配置与回归基线、third-party inventory。
- 产品发布脚本、签名与 Windows 运行时保持现有边界；上游新增仅采纳与产品发行不冲突的部分。
- 验证：`pnpm install` 后 `pnpm run typecheck`、`pnpm run lint`、`pnpm run source:check`、架构检查。

### Wave 5：验收与基线

- 汇总已采纳/保留差异/未完成项；运行验证矩阵。
- 仅当目标差异全部审阅并验收后更新 `UPSTREAM_BASE.json` 到 4.2.0；否则保持 4.0.0。

## 保留差异（初判，随审阅更新）

- localrun：官方端点、账号登录、官方 MCP 鉴权、官方命令端点继续走产品 stub/mock；不因上游新增恢复真实端点默认值。
- 已退役：CUA Helper/Broker、旧 Relay、design-runtime 等不恢复。
- 文档：根 `docs/` 仅部署文档；上游文档改动不整体回迁，必要的 CLI 设计文档随 Wave 1 采纳。
- 测试：产品未跟踪的上游测试默认不整批补入；与采纳能力配套的测试按模块加入。
- `UPSTREAM_BASE.json` 保持 4.0.0，设置页继续显示 4.0.0。

## 风险

- 产品快照与公开 4.0.0 并非逐文件一致，机械 base 仍有噪声；冲突判定必须结合产品 shim/stub 约定，不能只看文本。
- 跨层协议新增（Chrome 扩展、worktree inventory、反馈隐私）可能要求 services/desktop/UI 同步落地，单侧采纳会造成 typecheck 失败。
- 上游测试夹具与产品目录布局不同（`scripts/test/` vs `scripts/`），迁移时需同步 import 路径。

## 本轮实施结果（2026-12-08）

本轮只尝试 CLI / `packages/shared` / `config/provider` 范围；services、desktop、UI、移动端和发布脚本保持原状。品牌归一化三方合并后，对纯附加冲突取上游，对双方都有实质内容的分歧保留产品实现并记录为延迟项，再用 root typecheck、CLI 链构建和定向测试收敛。

- 范围内上游改动 458 个路径，采纳 161 个，延迟 297 个；最终提交差异 171 个文件，+15,008 / −658。
- 已采纳（按能力）：
  - shared：`feedback-privacy` 隐私脱敏模块（含契约/示例/日志脱敏）、protocol v4 delta/rows/submission/telemetry/transport 字段、subagent 状态迁移与 runtime config、project access token、media preview、atomic file lock、usage stats、web-remote-relay 通知字段。
  - adapters：模型请求头/失败分类/Google replay 相关类型基础、skills 目录诊断与错误分类、session-store 行编解码/迁移、git snapshot 加固、coding-plan API key 改为直接换取项目令牌、chokidar patch 依赖声明（未装补丁）。
  - core：附件/媒体辅助函数、task-output 投影、browser-client 选择、rewind/消息历史、permission input recheck、background stall、subagent profile、read-pdf 页数、session history hydration 等可独立编译的改动。
  - bootstrap：protocol v4 command inbox/input-intent/persistent facts、permanent deletion、browser control broker、subagent runtime config、official command endpoint 会话头。
  - CLI 打包：SEA 官方插件资产（浏览器/文档插件）清单与校验。
  - 文档：4.2.0 设计文档中与已采纳协议/运行时相关的部分。
- 延迟（未采纳，保持产品实现）：
  - core 98、bootstrap 84、adapters 37、dynamic-workflow 12、contracts 4、protocol shim 8、browser-use 5、node-repl-host 5、CLI 4 个上游改动路径。
  - 主要能力：Google/Gemini 协议与 Google provider replay、重复循环守卫、子智能体 parked/默认 Flash 模型、worktree 生命周期与 inventory、plugin discovery UI、反馈隐私的 UI/services 接线、world.run 授权、内置 Provider（GLM-5.4/Gemini 4/MiniMax-M4/TokenHub）配置与回归夹具、部分 CLI 文档。
  - 原因：这些改动要求同时修改被产品 stub/本地 run 边界覆盖的 core/bootstrap/desktop/UI 文件，单侧合入会产生半套语义；本轮优先保证分支可编译、可测试。
- 保留差异：localrun 端点/账号/官方 MCP 鉴权 stub、`kayingcode-*` 实现 + `zcode-*` shim、根 `docs/` 仅部署文档、已退役 CUA、Host/Relay/移动端所有权不变。`UPSTREAM_BASE.json` 未更新。

### 验证矩阵（2026-12-08，macOS arm64）

| 范围 | 命令 | 结果 |
| --- | --- | --- |
| root typecheck | `pnpm run typecheck` | 通过（0 errors） |
| CLI 链构建 | contracts → shared-types → core → adapters → bootstrap `build` | 通过 |
| CLI 包 typecheck | `@zcode/cli`、`@zcode/node-repl-host`、`@zcode/browser-use-plugin` | 通过 |
| shared 测试 | `pnpm --filter @zcode/shared test` | 194/194 |
| contracts 测试 | `pnpm --filter @zcode/contracts test` | 3/3 |
| core 测试 | `pnpm --filter @zcode/core test` | 547/547 |
| adapters 测试 | `vitest run tests` | 384/384 |
| bootstrap 测试 | `vitest run tests` | 279/279 |
| node-repl-host 测试 | `pnpm --filter @zcode/node-repl-host test` | 6/6 |
| CLI 测试 | `pnpm --filter @zcode/cli test` | 22/22 |
| lint | `pnpm run lint` | 0 errors / 133 warnings（与 4.0.0 基线一致） |
| 目录/插件/包映射 | `pnpm run source:check` | 通过 |

说明：`@zcode/browser-use-plugin` 与 `@zcode/dynamic-workflow` 的 vitest 无法启动，原因是仓库根 `vitest.config.ts` 仍引用已退役的 `packages/zcode-cua/vitest.config.ts`（`origin/main` 已存在，非本轮引入）；两包 typecheck 通过，未运行其测试。

### 后续波次

1. 按模块继续处理 297 个延迟路径：优先 Google/Gemini provider、Provider 配置、repetition guard、subagent parked/Flash、world.run 授权。
2. 跨层能力按 services → desktop → UI 顺序成组采纳：worktree inventory、feedback privacy 接线、Chrome 扩展后端与设置入口、GitPane/附件预览/新语言。
3. 每轮保持 root typecheck、CLI 链、相关测试通过；不整树取上游、不把产品提交合入镜像。
4. 全部目标差异验收后再更新 `UPSTREAM_BASE.json` 到 4.2.0；当前设置页仍显示 4.0.0。

