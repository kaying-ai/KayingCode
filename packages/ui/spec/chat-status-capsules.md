# 输入框上方状态胶囊（对齐 ZCode 4.2.0）

## 规则

对话右上角旧 Status 面板（Goal / Todo / Git / Session Plans / Terminals / Workflows / Agents）和 Composer
leadingActions 中的后台活动徽标统一收敛为**输入框上方状态栏**（`ComposerStatusRow`），固定顺序：

`Goal → Todo → Changes → 后台活动`

- 各类有内容才显示，无内容不占位；全部为空时状态栏不占高度。
- 状态栏跟随 Composer 主列宽度居中、单行不横向滚动；宽度不足时 Todo/Git/Activity 标签可折叠，后台活动胶囊
  通过 `keepLabel` 保留标签，始终能明确读出「活跃中 N」。
- 点击胶囊在对应位置上方展开详情浮层，同一时刻只打开一个；切换 session/workspace 或导航前关闭浮层。
- 只读 pane（例如子代理详情）不创建 Composer，也不渲染状态栏；沿用既有只读布局。

## 后台活动胶囊

合并三类权威活动：后台终端（`backgroundWorks.kind === "bash"`）、独立 Subagent（`snapshot.subagents.running`，
以及 `backgroundWorks.kind === "subagent"` 按唯一 `childSessionId` 的精确回退）和 Workflow run
（`workflowRuns` 中 `pending/running`）。Workflow 内部 actor 不重复计入顶层活动。

- 胶囊左侧优先显示最多 3 个叠放头像（按 childSessionId / run actor 身份去重）；没有可用头像时显示活动图标。
- 胶囊主文案为「活跃中 N」（`chat.capsule.activity.running`），数量为顶层运行项数；无运行项但存在当前批次
  结束项时为「已结束 N」。结束数量只来自当前批次，Bash 成功按 UI 预览计数，独立 Subagent / Workflow 成功使用
  CLI 权威 `completedActivityCount`；`null` 表示完整数量未知，不伪造数字。
- 有失败时追加 `· 失败 N`（失败文字以 `CircleAlert` 图标呈现，悬停/读屏保留文字说明）。
- 展开列表按启动时间稳定排序（缺失时保持数据源顺序并以稳定身份决胜）；每行保留权威标题、耗时与停止入口；
  点击终端行打开输出视图、Subagent 行打开子会话详情、Workflow 行打开 run 详情。
- 运行项结束后继续留在当前批次列表；浮层底部按已收起身份（`activitySummaryDismissed`）提供 Subagents /
  Workflow runs 历史目录入口。没有可展示状态且无历史入口时隐藏胶囊。
- 停止入口复用现有命令：终端 / Workflow 使用 `cancelBackgroundWork {workId}`；Subagent 使用产品既有
  `cancelBackgroundWork`（`controlWorkId` 来自唯一匹配的 background work，`cancellable !== false` 才可停）。
  停止只控制对应项，不冒泡打开详情。
- Subagent 处于 `parked`（等待自身后台工作）时保留运行态、可停止，并显示等待后台任务文案。

## Goal / Todo / Changes

- Goal 胶囊显示目标短标题（无短标题用完整目标）；active 显示累计耗时，非 active 显示本地化状态；展开显示完整
  目标、耗时、暂停/恢复操作与已有轮次信息。
- Todo 胶囊显示状态词与完成数/总数（待处理 / 处理中 / 已完成），展开显示完整权威清单并定位进行项。
- Changes 胶囊读取 `snapshot.latestFileChanges`（最近有修改的 Agent 轮次），显示文件数、增减行数；展开复用
  `ConversationFileSummaryPanel variant="capsule"` 显示文件列表与 diff/撤销入口，并列出目录绑定的 Git 仓库
  （分支入口、仓库差异入口、提交/推送对话框由 `WorkspaceGitDirectoryGroup` / `WorkspaceGitActionDialog` 承载）。
  `isOfficeMode` 下不显示 Changes。
- Plan（ExitPlanMode）不进入状态栏；计划详情继续由对话流计划卡与侧边详情入口承载。

## 状态所有权与同步

```text
CLI 目标/Todo/活动/文件 checkpoint/subagents/workflowRuns
  └─ ConversationSnapshot（唯一权威投影）
       ├─ desktop-continuous ordered delta ─┐
       └─ web-remote-replayable snapshot ────┴─► 当前 pane 的状态胶囊（只派生展示，不复制事实）
                                                     │
                                                     └─ 本地浮层展开身份 + 既有命令回传
```

- 不新增业务缓存、轮询或第二份运行态；`activeWorks` / `backgroundWorks` / `subagents` / `workflowRuns` /
  `activitySummaryDismissed` / `activityAvatarDismissed` / `completedActivityCount` 均来自既有快照字段。
- 旧 `summaryPanelVariantOverride` / `panel|mini|auto` 偏好与布局避让全部移除；状态胶囊不占消息列侧边空间。
- 后台工作运行时主轮可能已经终态：轮尾 `ChatLoading` 仍只跟随主轮 `turnHeader.state === "running"`，不因后台工作
  维持或复活。后台进行中状态由本状态栏的活动胶囊表达（`docs/chat/chat-loading-agent-tool-boundary.md` 的上游边界）。
- 错误 / 发送失败横幅优先于状态栏：存在可见错误时隐藏状态栏，错误消失后恢复。

## 验收

- 主轮终态 + 5 个后台 Subagent 运行时：输入框上方显示头像叠放 +「活跃中 5」，与 Todo/Goal/Changes 胶囊共存；
  点击展开统一活动列表，可逐个停止或打开详情。
- 无 Todo/Goal/Changes 时仅活动胶囊占位；全部活动结束并收起后仍可通过活动历史入口打开目录。
- Goal 暂停/恢复、Todo 展开定位、Changes diff/撤销、Git 分支/提交入口保持原能力与路径。
- 桌面 continuous 与手机 replayable 使用同一 snapshot 字段得到一致的胶囊数量与状态。
