# 单对话全自治 Bot 工作模式（Autonomous Bot Mode）可行性评估与开发计划

> 说明：按仓库约定，根 `docs/` 主要存放部署文档，行为规范应落在所属应用或包的 `spec/`。本文是用户要求保存的 feature 评估与开发计划（v2.2 收敛定稿）；进入实现阶段后，权威规范以 `apps/zcode-cli/packages/kaying-bot-plugin/spec/` 与 `apps/kayingcode-bot-web/spec/` 为准。

| 项目               | 内容                                                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 状态               | Draft v2.2（零重复建设收敛版：全面复用上游机制 + 命名 `/bot` 隔离任务 + 厚内核极薄壳 + Docker 先行）                                                                                                                                                                           |
| 更新日期           | 2026-12-07                                                                                                                                                                                                                                                                     |
| 目标分支           | `feat/autonomous-bot-mode`                                                                                                                                                                                                                                                     |
| 基线提交           | `88209371`（`origin/main`）                                                                                                                                                                                                                                                    |
| 拟落点模块         | 1) 无头自治内核（含可选桌面薄视图）：`apps/zcode-cli/packages/kaying-bot-plugin`<br>2) 极简单对话 Web 薄壳（复用 `@zcode/client` + `@zcode/ui`）：`apps/kayingcode-bot-web`<br>3) Docker 镜像交付定义：`deploy/docker-bot/`（基于现行 `packages/server`，不恢复旧 Relay）      |
| 关联清单           | `config/official-plugins.json`、`architecture-policy.yaml`                                                                                                                                                                                                                     |
| 复用的上游核心机制 | `TodoWrite`/`TodoRead`（`sessionStore`）、`Agent`/`Explore`/`SendMessage` + `tool-event-mirror`、`@zcode/dynamic-workflow`、`@zcode/session-control`、V4 `CommandInbox`/`pendingInteractions`、`IProviderSettingsService`、`IBotsService`、`@zcode-dev/plugin-api`（`^1.4.0`） |

---

## 1. 摘要、核心原则与可行性结论

本 feature 目标是基于 KayingCode 当前检出的上游 ZCode 底座能力，打造**类 Grok Bot 式的单对话全自治工作模式**，同时支持**Docker 一键自托管（内置依赖、浏览器远端配置 Provider 后开箱即用）**与**桌面端插件接入**：

> 用户侧仅需面对一个连续的极简对话界面；Bot 侧按任务复杂度自适应分诊，完成探索、滚动规划、并行实施、硬证据独立验收与结构化交付，并在同一对话流内统一处理所有授权与补充信息。

**可行性结论：高度可行（High Feasibility），且通过深度复用上游现有机制，可将自研代码压缩至极小增量，对上游核心仓保持 0 业务逻辑入侵。**

### 五条最高设计准则（拒绝重复造轮子）

1. **上游已有的机制绝不重造**：
   - 任务清单与状态持久化直接复用上游内置 `TodoWrite` / `TodoRead`（已落盘 CLI `sessionStore` 并原生投影 UI），**不自建平行任务 DAG 数据库**；
   - 重型多阶段确定性编排直接复用上游 `@zcode/dynamic-workflow`（`dwf_*` SQLite Journal + 强类型 `ask<T>`），**不自建第二套工作流引擎**；
   - 网络通信、V4 增量解码、模型菜单与供应商配置直接复用 `@zcode/client` 与 `@zcode/ui` 公开能力，**不重写 RPC 客户端与全套 Provider 表单**。
2. **厚内核、纯投影极薄壳（砍掉双端重复编排）**：
   - 所有分诊、子代理模型路由、活计划维护、硬证据验收全部收口在 **Layer 1（服务端 CLI Plugin）**；
   - 前端（无论是 `apps/kayingcode-bot-web` 还是桌面扩展视图）**不跑任何后台编排状态机**，仅做“去 IDE 噪声 + 连续对话流投影 + 标准 V4 命令转发”，关掉浏览器任务照常在服务端完结。
3. **显式命名任务隔离 + 无感默认半持久化（防上下文爆炸）**：
   - 每个命名 Bot 任务（如 `/bot add rank-feature ...`，未显式命名时自动生成可读短名）**1:1 映射上游一个独立的 CLI `sessionId`**（通过 `session-control` 驱动），上下文天然隔离、支持多任务并行且重启不丢；
   - 用户既可在现有页面 / TUI / 飞书微信 IM 中通过 `/bot add / list / status / <name> / open / stop / close` 统一操控，也可在极简单对话 Web 壳中以“顶部任务胶囊 + 连续对话流”无缝切换，彻底消除隐式猜测话题边界的误判风险。
4. **硬回执防伪造 + 外部账本零工作区污染**：
   - 最小增量 MCP 仅聚焦上游 `TodoWrite` 缺失的**“真实命令/产物验收回执（Trusted Verification Receipt）”**；回执按 `workspaceKey + sessionId` 存储在 `$KAYINGCODE_DATA_BASE_DIR`，不向用户 Git 工作区写入未跟踪脏文件。
5. **100% 遵守现有打包白名单与架构门禁**：
   - 插件全部运行期构建产物统一收口至 `dist/`，严格匹配 `prepare-agent-node-bundle.mjs` 现有 `includedOfficialPluginTopLevelPaths` 白名单，零修改桌面打包脚本；新增 `apps/*` 包同步登记 `architecture-policy.yaml`。

---

## 2. “上游复用 vs 最小插拔增量”全景对照表

| 能力环节                           | 100% 复用的上游 ZCode 现成机制（不重造、不改源码）                                                                                                                                                                                                 | 本 Feature 仅补充的最小插拔增量                                                                                                                                                                                     | 源码依据                                                                                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **任务清单与进度持久化**           | 内置 `TodoWrite` / `TodoRead`（按 `sessionId` 持久化于 CLI `sessionStore`，原生投影到 V4 会话状态）                                                                                                                                                | **0 数据库重造**：直接以 `TodoWrite` 作为 L1/L2 活计划载体                                                                                                                                                          | `apps/zcode-cli/packages/core/src/tool/handlers/todo.ts`                                                                                                                                       |
| **命名任务隔离与半持久化**         | `@zcode/session-control`（`CreateSession` / `ListSessions` / `ReadSession` / `SendToSession` / `WaitSessions` / `InterruptSession` / `RenameSession` / `OpenSession` / `SetSessionArchived`）                                                      | 仅维护极薄的 `bot-registry.json`（只存 `name → sessionId` 映射与门禁摘要，绝不复制正文）+ `/bot` 子命令规范                                                                                                         | `apps/zcode-cli/packages/core/spec/session-control-tools.md`<br>`packages/session-control/src/CONTRACT.md`                                                                                     |
| **子代理调度、模型分层与权限冒泡** | 内置 `Agent` + `SendMessage` + 只读 `Explore`；`agents/*.md` frontmatter 模型配置与 `ISubagentsService` 模型覆盖；`tool-event-mirror` 自动将子代理 `PermissionRequested` / `AskUserQuestion` 镜像到父会话                                          | 仅新增 **2 个声明式角色文件**：`agents/bot-executor.md`（实施）、`agents/bot-verifier.md`（独立对抗验收）                                                                                                           | `apps/zcode-cli/packages/core/src/tool/handlers/agent.ts`<br>`apps/zcode-cli/packages/core/src/subagent/tool-event-mirror.ts`<br>`packages/services/src/subagents/subagentsService.ts`         |
| **确定性多阶段工作流**             | `@zcode/dynamic-workflow`（`CreateWorkflow`、强类型 `ask<T>` JSON Schema + 3 次自动修复、`dwf_*` SQLite Journal 崩溃续跑、`escalate` / `ResolveWorkflowQuestion`）                                                                                 | 仅在 `skills/autonomous-bot/` 提供 L3 升级判据与可复用工作流模板                                                                                                                                                    | `apps/zcode-cli/packages/dynamic-workflow/README.md`<br>`apps/zcode-cli/packages/dynamic-workflow/docs/execution-engine.md`                                                                    |
| **用户授权、提问与运行中插话**     | V4 `pendingInteractions`（`permission` / `userInput`）、`AskUserQuestion`、`resolveInteraction`、`CommandInbox`（`sendText.requestedDelivery: guide / queue / startNow`）                                                                          | 零自建交互队列；单对话薄壳仅把标准 V4 交互投影为内联卡片并原样转发命令                                                                                                                                              | `packages/shared/src/kayingcode-protocol-v4/command.ts`<br>`packages/shared/src/kayingcode-protocol-v4/snapshot.ts`<br>`apps/zcode-cli/packages/core/src/tool/handlers/ask-user-question.ts`   |
| **检验硬门禁与抗压缩恢复**         | 插件 `.mcp.json` 与 `hooks/hooks.json`（`SessionStart` 含 `compact`/`resume`、`Stop` 含 `stopHookActive`）                                                                                                                                         | **唯一核心后端代码**：极薄的 `Verification Gate MCP`（仅 2 个工具：`bot_verify_gate` 亲自执行校验命令/文件断言签发真实 `exitCode===0` 回执、`bot_deliver` 核对回执产出交付摘要）+ `SessionStart` / `Stop` Hook 脚本 | `apps/zcode-cli/packages/contracts/src/hooks/index.ts`<br>`apps/zcode-cli/packages/contracts/src/plugins/index.ts`                                                                             |
| **远端 Provider 配置与模型选择**   | `packages/server`（`standalone-server` 模式）已注册 `IProviderSettingsService`、`IModelSelectionService`（持久化于 `$KAYINGCODE_DATA_BASE_DIR/v2/provider_config.json` + 加密 `credentials.json`）；`@zcode/ui` 现有模型选择与供应商设置组件/Hooks | 单对话薄壳顶部提供「30 秒极速配置卡（调 `testModelConnectivity`）」+ 直接挂载 `@zcode/ui` 高级 Provider 设置抽屉                                                                                                    | `packages/server/src/entry-http.ts`<br>`packages/services/src/node.ts`<br>`packages/services/src/model-provider/providerFacadeServices.ts`<br>`packages/ui/src/hooks/useModelSelectionView.ts` |
| **单对话前端与通信层**             | `@zcode/client`（`topic-wire-decoder`、`command-factory`、WS RPC）、`@zcode/ui`（主题样式、Composer 模型菜单、消息渲染原语）、桌面 `@zcode-dev/plugin-api`（`^1.4.0` `nav.primary` + `scope: "app"`）                                              | `apps/kayingcode-bot-web` 仅实现约 300–500 行“隐藏 IDE 侧栏、折叠工具刷屏、顶部 `/bot list` 任务胶囊 + 连续对话流”的极薄布局壳；桌面端按需用极薄 Extension 视图复用同一套组件                                       | `packages/client/package.json`<br>`packages/ui/package.json`<br>`packages/shared/src/extension-host/capabilities.ts`                                                                           |
| **Docker 托管与外部 IM 通道**      | `kayingcode --web`（`packages/server` HTTP/WS + Bearer Token/Cookie 鉴权）与内置 `IBotsService`（飞书/微信/Telegram/Webhook）                                                                                                                      | `deploy/docker-bot/` 多阶段 `Dockerfile`（`slim` / `full`）与 `entrypoint.sh`（初始化插件目录与默认启用态）                                                                                                         | `packages/server/src/http.ts`<br>`scripts/kayingcode-distribution/runner.mjs`<br>`packages/services/src/bots/bots.ts`                                                                          |

---

## 3. 已核实的 6 个架构边界与防坑约束

| #   | 现状约束（源码核实）                                                                                                                    | 架构防坑措施                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Extension Host 仅在桌面本机 Host 注册**（`packages/services/src/extensions/CONTRACT.md`）                                             | 编排 100% 放在 Layer 1（CLI Plugin）；Docker/Web 采用直连 `/ws` 的极薄壳 `apps/kayingcode-bot-web`，先交付 Docker+Web 闭环，桌面 `nav.primary` 视图作为后续轻量封装                                                                                                                                                                  |
| 2   | **桌面打包白名单 `includedOfficialPluginTopLevelPaths` 限制顶层目录**（`packages/desktop/scripts/prepare-agent-node-bundle.mjs`）       | 白名单含 `.mcp.json`、`.kayingcode-plugin`、`agents`、`commands`、`dist`、`hooks`、`skills`、`scripts`，**不含 `extension/`、`ui/`、`spec/`、`workflows/`**。插件所有运行产物统一输出到 `dist/`（如 `dist/mcp/server.js`、`dist/extension/main.js`、`dist/ui/index.html`），`requiredSeedPaths` 仅引用白名单路径，0 修改兼容桌面打包 |
| 3   | **新增工作区包受 `architecture-policy.yaml` 与 `source:check` 门禁约束**                                                                | 新建 `apps/kayingcode-bot-web` 时同步在 `architecture-policy.yaml` 声明受治理模块（仅允许依赖 `@zcode/client`、`@zcode/ui`、`@zcode/shared` 公开入口），并执行 `pnpm run source:map`                                                                                                                                                 |
| 4   | **`packages/web` 默认构建 `base=/remote/` 且受上游源码哈希校验约束**（`packages/web/scripts/build-upstream.mjs`）                       | 不触碰 `packages/web`；Docker 模式将 `KAYINGCODE_WEB_STATIC_ROOT` 指向以 `/` 构建的独立 `apps/kayingcode-bot-web/dist`，与 Cloudflare Relay 用的官方 Web 彻底解耦                                                                                                                                                                    |
| 5   | **桌面扩展 `resolveInteraction` 仅允许操作插件项目内的会话，且有 8 镜像 / 4 wait 配额**（`sessionControls.ts`、`sessionsBackend.ts`）   | Docker/Web 薄壳直连 `/ws` 无此跨扩展限制，全程内联审批；桌面扩展壳仅作薄视图投影（不跑多会话并发轮询），用户普通项目触发审批时一键 `sessions.openSession` 跳转确认                                                                                                                                                                   |
| 6   | **无头 Linux 容器不支持桌面 GUI 能力，且 `--web` Token 为单实例鉴权**（`packages/server/src/http.ts`、`docs/deploy/kayingcode-cli.md`） | 容器内 `cua`/`ios-simulator` 明确关闭，网页/H5 游戏验证在 `full` 镜像中由内置 Headless Chromium + `browser-use` 承接；强制要求非本机 Token + 前置 HTTPS 反代，多用户采用“每用户独立容器 + 独立 `/data` 卷”                                                                                                                           |

---

## 4. 核心架构设计（v2.2）

### 4.1 编排引擎：L0–L3 自适应分诊 + 活计划短闭环 + 3 角色收敛

摒弃机械的五段瀑布与 5 角色传话筒，采用 **1 秒分诊 + 3 类职责（Orchestrator / Workers / Independent Verifier）+ 验证左移**：

```text
用户输入
  ▼
[Orchestrator 分诊]
  ├─► L0 轻查询 / 直答 ──► 主控直答（按需调内置 Explore）──► 秒回（0 回执账本，Stop Hook 不介入）
  │
  ├─► L1 单点快改 ──────► 主控直接改 + 跑相关检查 ────────► 直接交付（无子代理税）
  │
  ├─► L2 标准复杂任务（主力档位：新功能、跨模块重构、深度调研/文档/游戏开发）
  │     ├─ 1. 并发调内置 Explore 摸底；遇高成本方向分叉调 AskUserQuestion 请用户拍板
  │     ├─ 2. 调内置 TodoWrite 建立粗粒度活计划 + 调用 bot_verify_gate(action:"arm") 激活本会话交付门禁
  │     ├─ 3. 垂直切片循环：
  │     │       派发 bot-executor 实施切片 ─► 即时局部验证（验证左移）
  │     │       └─ 若发现新事实/前提变化 ─► 直接更新 TodoWrite 动态修订剩余计划（Re-plan）
  │     ├─ 4. 派发独立 bot-verifier（干净上下文）端到端终验
  │     │     + 调用 bot_verify_gate(action:"verify", checks:[...]) 由 MCP 进程亲自跑命令/断言签发硬回执
  │     │       ├─ FAIL（未超 3 轮修复预算）─► 生成缺陷单回炉修复重验
  │     │       ├─ FAIL（超预算）──────────► bot_verify_gate(action:"block") 带证据交用户拍板
  │     │       └─ PASS（硬回执齐全）──────► 调 bot_deliver 输出结构化交付卡，Stop Hook 校验回执放行
  │
  └─► L3 重型确定性流水线（Docker 默认开启 Dynamic Workflow，桌面端探测开启时可用）
        └─ 直接调用上游 CreateWorkflow（TS 脚本 + ask<T> 强类型校验 + dwf_* Journal 断点续跑）
```

**抗上下文压缩（Compact）保障**：当 L2 长会话中途触发自动压缩时，`SessionStart(source: "compact" | "resume")` Hook 自动按 `sessionId` 读取当前门禁回执状态，并通过 `additionalContext` 提示主控结合 `TodoRead` 无缝恢复进度，杜绝“压缩后失忆提前交差”。

### 4.2 命名任务隔离与半持久化机制（`/bot` 命令集 + 单对话连续流）

每个命名任务 1:1 绑定上游一个隔离的 CLI `sessionId`，兼顾**随口即用（自动命名）**与**多任务并行可控（显式命名）**，全端（现有页面 / TUI / 飞书微信 IM / 极简 Web 壳）共享同一套命令与状态事实：

| `/bot` 命令              | 语义                                                                                         | 直接复用的上游原语                           |
| ------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `/bot <目标>`            | **无感快捷模式**：自动生成可读短名（如 `rank-feature-01`）并启动隔离任务，不强制用户手动起名 | `CreateSession` + 登记 `name → sessionId`    |
| `/bot add <name> <目标>` | 显式创建并启动一个命名隔离任务                                                               | `CreateSession` + `RenameSession` + 登记索引 |
| `/bot list`              | 列出活跃命名任务（`name` / 运行态含 `needs_attention` / Todo 进度 / 验收门禁态 / 更新时间）  | `ListSessions` + 读极薄索引与回执            |
| `/bot status <name>`     | 查看指定任务的阶段摘要、Todo 清单、最新输出与验收证据                                        | `ReadSession` + `TodoRead` + 门禁回执        |
| `/bot <name> <补充信息>` | 向指定命名任务追问、补充信息或纠偏（原地续接半持久化上下文）                                 | `SendToSession`                              |
| `/bot open <name>`       | 在现有桌面/Web 工作台一键打开该命名任务原会话（便于深度排障或确认跨项目审批）                | `OpenSession`                                |
| `/bot stop <name>`       | 中断正在执行的命名任务                                                                       | `InterruptSession`                           |
| `/bot close <name>`      | 结项归档，从活跃 `list` 移出（历史仍保留在上游会话库可查）                                   | `SetSessionArchived`                         |

```text
用户视角（唯一单对话界面：顶部任务胶囊直接投影 /bot list）
┌─────────────────────────────────────────────────────────────────────────┐
│ [⚙️ 模型与 Provider]  [工作区: /workspace/my-game]                       │
│ 活跃任务: [#rank-feature 运行中 2/3]  [#deploy-doc ⚠️待确认]  [+ 新任务] │
├─────────────────────────────────────────────────────────────────────────┤
│ 👤 /bot add rank-feature 做排行榜接口并补齐单元测试                       │  ──► 绑定 session_A
│ 🤖 [#rank-feature] 探索完成 → 3 个步骤进行中 (TodoWrite 原生投影)        │      (隔离上下文)
│                                                                         │
│ 👤 /bot add deploy-doc 写一份 Docker 架构部署文档                        │  ──► 绑定 session_B
│ 🤖 [#deploy-doc] [问答卡] 目标部署环境：(推荐) Docker / Linux 裸机       │      (并发隔离，互不串味)
│ 👤 选 Docker                                                            │  ──► resolveInteraction(session_B)
│ 🤖 [#deploy-doc] [交付卡] 文档已生成并校验通过                           │
│                                                                         │
│ 👤 /bot rank-feature 把排行榜上限从 50 改成 100                          │  ──► SendToSession(session_A)
│ 🤖 [#rank-feature] [交付卡] 已更新上限并通过 12/12 单测                  │
├─────────────────────────────────────────────────────────────────────────┤
│ [ 直接说目标（自动起名），或 /bot add / list / <name> 补充信息...      ] │
└─────────────────────────────────────────────────────────────────────────┘
```

- **极薄索引红线**：`$KAYINGCODE_DATA_BASE_DIR/bot-registry.json` 仅存 `name → { sessionId, workspaceKey, createdAt, gateState }`，**绝不复制对话正文、消息队列或 Todo 详情**；上游 CLI 会话库始终是唯一事实源。
- **半持久化保证**：关闭浏览器、重启容器或隔天返回后，`/bot list` 直接从索引与上游 `ListSessions` 对账恢复全部活跃任务，随时通过 `/bot <name> ...` 原地续接。

### 4.3 用户授权与补充信息统一收敛（100% 复用上游 V4 协议）

按“风险与可逆性”动态介入（可逆细节自主默认并注明；不可逆/高成本分叉/缺凭据/超修复预算即时暂停询问）：

1. **工具/高危操作授权（`permission`）**：
   - **会话内子代理**：主控或子代理（经上游 `tool-event-mirror` 自动镜像到父会话）触发 `pendingInteractions(kind: "permission")` → 内联弹出授权卡 → V4 `resolveInteraction` 原地放行；
   - **独立命名任务 Session**：经 `session-control` 创建的独立命名会话遇审批时，其在上游 `ListSessions` / `WaitSessions` 中呈 **`needs_attention`** 态（不自动镜像进父会话）——在**极简 Web 壳**中前端订阅活跃 `sessionId` 的 `pendingInteractions`，直接以 `[#<name>]` 标签内联呈现审批卡并向目标 `sessionId` 发 `resolveInteraction`；在**现有页面 / IM** 中，`/bot list` 高亮 `⚠️ needs_attention`，支持 `/bot open <name>` 一键跳转确认。
2. **Bot 主动提问/拍板（`userInput`）**：底层 Worker 不直接提问（L2 返回 `NEEDS_CONTEXT` 给主控，L3 调 `escalate` 上抛主控），主控无法自行消化的统一调上游 `AskUserQuestion` → 单对话流内联弹出选项卡片 → `resolveInteraction` 原地唤醒。
3. **用户运行中途主动补充/纠偏**：直接走上游 `CommandInbox` 的 `sendText(requestedDelivery: "guide" | "queue" | "startNow")` 或 `/bot <name> <补充>`（`SendToSession`），默认 `guide` 在下一步推理前无损注入新约束，主控随即更新 `TodoWrite` 调整后续切片。
4. **断线重连恢复**：以 CLI 快照 `pendingInteractions` 为唯一事实源，刷新浏览器或重连后自动恢复待处理卡片。

### 4.4 Docker 部署拓扑与内置依赖分档

```text
docker run / docker compose up
  ├─ Volume 1: /data       (KAYINGCODE_DATA_BASE_DIR=/data)
  │    ├─ v2/provider_config.json & credentials.json  ← 远端配置的 Provider 与加密 API Key
  │    ├─ v2/tasks, sessions, todos, dwf_*            ← 上游会话、Todo、Workflow Journal
  │    ├─ bot-registry.json                           ← 极薄命名索引（仅 name → sessionId）
  │    └─ bot-gates/<workspaceKey>/<sessionId>.json   ← 极轻量硬验收回执（不污染 /workspace）
  ├─ Volume 2: /workspace  (挂载用户代码/游戏项目目录)
  └─ Port: 3030 (前置 HTTPS 反代，强制 KAYINGCODE_SERVER_AUTH_TOKEN)
       └─ kayingcode --web --host 0.0.0.0 --port 3030
            ├─ Static (/) -> apps/kayingcode-bot-web/dist（极简单对话壳 + 远端配 Provider）
            ├─ RPC (/ws)  -> packages/server (V4 + IProviderSettingsService + IBotsService)
            └─ Agent      -> 预置 kaying-bot-plugin + KAYINGCODE_DYNAMIC_WORKFLOW_MODE=alwaysOn
```

- **`kayingcode-bot:slim`（~500MB）**：Node 24（对齐 `mise.toml`）+ `git` + `ripgrep` + `python3` + `curl`/`jq`/`ca-certificates` + `kayingcode` 运行时 + `kayingcode-bot-web` + 默认启用 `kaying-bot-plugin`。
- **`kayingcode-bot:full`（~1.8–2.5GB）**：`slim` + **Headless Chromium & 中文字体**（支撑 `browser-use` 网页/H5 游戏自动化验收）+ **LibreOffice / Poppler / Pandoc / QPDF**（支撑 Office/PDF 四件套插件渲染验收）+ 可选 `kaying-for-taptap` Linux native 工具链。

### 4.5 极简目录结构（严格兼容打包白名单）

```text
apps/zcode-cli/packages/kaying-bot-plugin/
├── package.json                       # @kayingcode/kaying-bot-plugin
├── .kayingcode-plugin/plugin.json     # CLI 组件（Phase 4 按需追加 extension 声明指向 dist/）
├── spec/autonomous-bot.md             # 权威规范（仅源码仓保留，不列入 requiredSeedPaths）
├── skills/autonomous-bot/
│   ├── SKILL.md                       # L0-L3 分诊、TodoWrite 活计划、交互收敛与验收协议
│   └── references/                    # 游戏闭环预设与验收标准参考
├── agents/
│   ├── bot-executor.md                # 有界实施 Worker（只读探索直接复用内置 Explore）
│   └── bot-verifier.md                # 独立对抗验收官
├── commands/bot.md                    # /bot 统一入口（支持自动命名与 add/list/status/<name>/open/stop/close）
├── hooks/hooks.json                   # SessionStart(compact|resume) + Stop 硬回执门禁
├── .mcp.json                          # 指向 dist/mcp/server.js
├── src/
│   ├── gate/                          # 硬验收回执执行器 + 极薄命名索引（落盘 DATA_BASE_DIR）
│   └── mcp/server.ts                  # 极简 MCP：bot_verify_gate + bot_deliver + bot_registry
├── dist/                              # 所有构建产物统一收口于此（白名单已放行）
└── test/

apps/kayingcode-bot-web/               # 极薄单对话 Web 壳（登记入 architecture-policy.yaml）
├── package.json                       # 依赖 @zcode/client, @zcode/ui, @zcode/shared
├── spec/bot-web.md
├── src/                               # 顶部 /bot list 任务胶囊 + 连续对话流 + 工具折叠 + 极速/复用 Provider 设置
└── test/

deploy/docker-bot/
├── Dockerfile                         # 多阶段构建（slim / full）
├── entrypoint.sh                      # 校验 Token、初始化插件启用态、启动 kayingcode --web
└── docker-compose.example.yml
```

---

## 5. 优化后的分阶段开发计划（Docker + Web 极简壳先行）

### Phase 0：Spec 与架构策略登记（2 天）

- 编写 `apps/zcode-cli/packages/kaying-bot-plugin/spec/autonomous-bot.md` 与 `apps/kayingcode-bot-web/spec/bot-web.md`；
- 冻结 `bot_verify_gate` / `bot_deliver` / `bot_registry` 最小 MCP 工具 Schema、`Stop`/`SessionStart` Hook 边界、以及 `/bot` 命名子命令（`add`/`list`/`status`/`<name>`/`open`/`stop`/`close`）与上游 `session-control` 映射规则；
- 预先规划 `architecture-policy.yaml` 的新包依赖边界。
- **上游改动**：**0 行**。

### Phase 1：无头自治内核 MVP（1–1.5 周）

- **交付物**：
  1. 极薄 `Verification Gate & Registry MCP`（`bot_verify_gate` 亲自执行校验命令/产物断言并签发外部回执，杜绝模型口头伪造；`bot_deliver` 核对回执生成结构化交付单；`bot_registry` 维护极薄 `name → sessionId` 映射表）；
  2. `agents/bot-executor.md`、`agents/bot-verifier.md` + `skills/autonomous-bot/SKILL.md` + `commands/bot.md`（支持无感自动命名与 `/bot add / list / status / <name> / open / stop / close`，全面复用内置 `Explore`、`TodoWrite` 与 `session-control`）；
  3. `hooks/hooks.json`：`SessionStart(compact | resume)` 防失忆注入 + `Stop` 硬回执拦截（`L0/L1` 不触发，严格检查 `stopHookActive` 与熔断上限防死循环）；
  4. 登记 `config/official-plugins.json`（产物全部在 `dist/`），通过 `source:plugins` / `source:map` / `source:check`。
- **验收**：单测 + **3–5 个黄金基准任务实跑**（覆盖 L0 秒回、L1 快改、`/bot add` 多命名任务并发隔离与 `/bot list`/`status`/`<name>` 半持久化续接、L2 故意注入测试失败触发 Verifier 拦截与自修复、超 3 轮熔断转 `blocked`、模拟 `compact` 后不丢进度）。

### Phase 2：极简单对话 Web 薄壳 `apps/kayingcode-bot-web`（1–1.5 周）

- **交付物**：
  1. 在 `architecture-policy.yaml` 注册受治理模块，复用 `@zcode/client`（`/ws` RPC + V4 解码器）与 `@zcode/ui`（样式主题、模型选择与 Provider 设置组件）；
  2. 实现单对话连续流视图：顶部以任务胶囊直接投影 `/bot list` 活跃命名任务（含 `⚠️ needs_attention` 标记），对话流内将底层工具噪声折叠为「阶段进度卡（读取 `TodoWrite` 投影）」「带 `[#<name>]` 标签的内联授权/问答卡」「最终交付签收卡」；
  3. 顶部集成「30 秒极速配置 Provider（含 `testModelConnectivity` 连通性校验）+ 复用 `@zcode/ui` 高级供应商设置抽屉」，可选预留飞书/微信 `IBotsService` 绑定入口。
- **验收**：`verify:pre-push`、`typecheck`、`lint`、`architecture:check --changed` 全绿；浏览器 E2E 跑通“Token 访问 → 远端配置 Provider → 多命名任务并发与内联审批 → 中途补充纠偏 → 刷新无损恢复”。

### Phase 3：Docker `slim` / `full` 镜像一键交付（0.5–1 周）

- **交付物**：
  1. `deploy/docker-bot/Dockerfile`（多阶段构建 `slim` 与 `full`，内置官方插件预编译产物与 `kayingcode-bot-web/dist`）+ `entrypoint.sh` + `docker-compose.example.yml`；
  2. 部署文档 `docs/deploy/kayingcode-bot-docker.md`（含 HTTPS 反代模板、`/data` 卷备份升级与安全说明）。
- **验收**：干净环境一键拉起容器 → 浏览器远端配好 Provider → 直接跑通完整 Bot 交付（`full` 镜像实测 Headless Chromium 网页截图与 Office/PDF 文档生成验收）→ 重建容器验证 `/data` 持久化无损。**至此即可作为独立自托管 Bot 产品正式交付。**

### Phase 4：桌面扩展视图封装、L3 工作流模板与游戏/IM 深度联动（按需迭代）

- **交付物**：
  1. 桌面端 `nav.primary` 薄视图封装：将 Phase 2 已验证的单对话 React 组件通过薄 MCP App 适配器打入 `kaying-bot-plugin/dist/ui/` 与 `dist/extension/`（不写第二套编排器）；
  2. L3 Dynamic Workflow 预设模板与游戏开发闭环预设（联动 `kaying-for-taptap`、`kaying-game-playtest`、`browser-use`）；
  3. 飞书 / 微信 / Telegram 接入这台常驻 Docker Bot 的开箱指南。

---

## 6. 风险与应对矩阵

| 风险                                                      | 严重度 | 应对措施                                                                                                                                                |
| --------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stop Hook 误拦日常问答或陷入死循环                        | 高     | 仅当本 `sessionId` 显式调用过 `bot_verify_gate(arm)`（即进入 L2）时才检查回执；读取 `stopHookActive` 并设最大连续拦截上限（如 3 次）与 `blocked` 放行态 |
| 模型口头谎称“测试已通过”骗过验收                          | 高     | `bot_verify_gate` 由 MCP 进程亲自执行校验命令或检查产物文件，只认真实 `exitCode === 0` 签发硬回执，不接受纯文本自证                                     |
| 单对话框长期使用导致底层 Session 上下文爆炸               | 高     | 采用命名 `/bot` 任务隔离（每个命名任务 1:1 绑定独立 `sessionId`，支持无感自动命名与 `/bot list`/`<name>` 半持久化续接），兼顾单窗口极简心智与干净上下文 |
| 插件新增目录破坏桌面 `prepare-agent-node-bundle.mjs` 打包 | 高     | 运行产物 100% 放入已白名单放行的 `dist/`，并在 CI/本地跑通 `prepare:desktop-runtime` 校验                                                               |
| Docker 公网明文或无鉴权暴露                               | 高     | `entrypoint.sh` 对非 loopback 强制要求非空 `KAYINGCODE_SERVER_AUTH_TOKEN`，部署文档默认配套 Caddy/Nginx HTTPS 反代                                      |

---

## 7. 启动实现前待确认的 3 个决策

1. **首版交付里程碑**：按优化后的 **Phase 1（无头内核）→ Phase 2（极简 Web 薄壳）→ Phase 3（Docker 镜像）** 顺序推进，先把“Docker 部署 → 远端配 Provider → 单对话开箱即用”打穿，桌面 `nav.primary` 视图放 Phase 4 封装，是否确认？
2. **首发预设场景**：首批内置「通用软件研发/调研」与「Web/H5/TapTap 游戏开发闭环」两套预设策略，是否符合预期？
3. **Docker 默认推荐镜像**：同时构建 `slim`（~500MB，纯代码/调研）与 `full`（~2GB，含 Headless Chromium + 文档渲染工具链），文档默认推荐用户拉取 `full` 以获得完整网页/文档/游戏预览验收能力，是否认可？
