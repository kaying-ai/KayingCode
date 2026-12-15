# 对话工作项对齐上游 ZCode 4.2.0

基线：`UPSTREAM_BASE.json` 声明的 ZCode 4.2.0（`82a618d43999f50b22115cfba5d602ec2c6b9e8b`）。

## 行为

- 对话轮与匿名分享只读时间线共用同一套工作项投影；不保留产品自有的 Explore / Terminal / Changes / CUA 预分组层。
- 连续可归类工作项（思考、探索类工具、命令/会话/电脑控制类工具、文件修改类工具）由
  `groupConsecutiveAssistantSummaries` 合并为一个可折叠的 `ConsecutiveSummaryGroup`；组头显示统计与代表图标，
  默认收起，展开后按原 row 全序渲染完整摘要/详情。
- 外层工作项容器使用 `data-conversation-work-items` 与 `gap-1`；CSS 为相邻顶层项补 12px 上内边距，
  合计 16px。摘要组内部为 `gap-2`（8px）且不再叠加外层 padding。
- 组头统计、收起时的当前摘要与代表图标通过 `SummaryPreviewContext` / `SummaryIconOnlyContext` 复用原工具/思考
  renderer；预览模式不挂载详情、不触发自动展开/折叠，也不写入原工具展开记忆。
- 思考 trigger 与工具摘要统一 removed 装饰性 `·`，使用次要色/普通字重；运行中保留扫光。
- 轮级 `SummaryGroupBoundaryContext` 提供 `taskRunning` 与整轮可见尾 row；只有整轮尾组在运行时可继续表达进行中。
- 旧 `toolGroupingExploreEnabled` / `toolGroupingTerminalEnabled` / `toolGroupingChangesEnabled` 不再影响该渲染；
  设置页移除对应开关，Host 旧字段继续被解析但不参与展示。

## 验收

- 连续 MCP / 终端 / 思考行的视觉间距从旧版每行 16px 变为一个摘要组（组内展开 8px）。
- 流式尾行更新时摘要组 key 稳定，展开状态不因追加行而重建。
- 主时间线与分享只读时间线的分组统计与展开结果一致。
