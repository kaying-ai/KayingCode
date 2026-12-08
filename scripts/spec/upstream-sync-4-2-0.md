# ZCode 4.2.0 采纳评估与升级方案

状态：两段式完成（2026-12-08）。分支 `feat/upstream-sync-4-2-0-two-stage` 已提交版本 A（无冲突基线）和版本 B（冲突解决 + 验证）；`UPSTREAM_BASE.json` 保持 4.0.0，未验收的冲突项在版本 B 中保留产品实现。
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
- `UPSTREAM_BASE.json` 保持 4.0.0，设置页继续显示 4.0.0。

## 风险

- 产品快照与公开 4.0.0 并非逐文件一致，机械 base 仍有噪声；冲突判定必须结合产品 shim/stub 约定，不能只看文本。
- 跨层协议新增（Chrome 扩展、worktree inventory、反馈隐私）可能要求 services/desktop/UI 同步落地，单侧采纳会造成 typecheck 失败。
- 上游测试夹具与产品目录布局不同（`scripts/test/` vs `scripts/`），迁移时需同步 import 路径。
