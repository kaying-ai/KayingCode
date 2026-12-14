# 会话时间线每帧派生成本

桌面会话在流式输出期间按固定频率收到 V4 delta 帧（`continuous` profile `flushWindowMs = 30`，
约 33 帧/秒；手机 `replayable` 为 150ms），渲染端**不做二次节流**：不加 reveal 队列、不做延时合批、
不用 timer 改写最终文本。节奏由权威帧到达与 React 渲染决定，结束态必须与 snapshot 逐字一致。

因此每帧成本必须与历史长度无关，只与「本次 delta + 尾轮」有关。这条不变量由下面这套机制保证，
实现与上游 ZCode 一致，**不得改写成等价但每帧整窗扫描的版本**。

## 唯一事实源与分区视图

- 唯一正文来源是 `rows.window`（CLI 投影）；分区只是它的纯派生缓存，不是第二份消息状态。
- `getConversationRowsPartition(rows)`：按 window 数组身份缓存的 `{ history, tail }`，两者拼接逐项等于 rows。
  尾段包含最后一行所在轮的全部行，可能跨多轮；消费方不能假设尾段只有一轮。
- `advanceConversationRowsPartition(prev, next, deltas)`：应用 delta 后调用。帧只改尾轮时沿用上一份
  `history` 数组引用；改到历史行、新轮开始、rewind 等情况不登记，由首次读取整窗重建。
- `memoizeByRows(fn)`：按行数组引用缓存 `fn` 结果，用于「按行扫描」的派生去重。它只做去重，
  不能阻止新增派生直接遍历整窗而退回 O(N)。

## render unit

`createConversationTurnRenderUnitsSelector()` 输出与 `buildConversationTurnRenderUnits(history ++ tail)`
逐项相等，但每帧只 materialize 尾轮；历史 unit 在输入未变时复用同一对象身份。下游
`ConversationTurnGroup` 等 memo 依赖这一身份稳定，身份每帧变化会让整段历史重新渲染。

尾轮被过滤为空时，历史末项要按「最后一轮」重新归一化；结果按 session phase 缓存，
不能每次调用新建数组——那会让按 `history` 引用的下游派生全部失效。

## 必须按分区消费的派生

| 派生 | 入口 |
| --- | --- |
| 轮次 render unit | `createConversationTurnRenderUnitsSelector` |
| 导航目录成员 | `createConversationTurnNavigatorQueryRowIdsSelector` |
| MCP 不可用提示 | `resolveMcpUnavailableNoticeInPartition` |
| Plugin 引用图标开关 | `hasPluginReferenceRowsInPartition` |
| Workflow 联接行 | `selectWorkflowJoinRowsInPartition` |

新增「随流式帧重算」的派生时，先判断它是否按行扫描：是则必须走上面的分区 + `memoizeByRows`，
并在 spec 里补一行；否则它会成为长会话的主线程热点。

## 已知未对齐项

- `buildWorkflowGraphByToolCallId` / `buildWorkflowDraftByToolCallId` 本身仍是整窗一遍建成，
  当前靠 `selectWorkflowJoinRowsInPartition` 先收窄输入来避免每帧重建；若将来出现「联接表随帧重建」
  的证据，再按上游把联接内部也分区化。

## 验证

- 等价性：`packages/ui/test/conversationTurnRenderUnitsPartition.test.ts` 断言 selector 输出与全量构建逐项相等、
  尾轮追加时历史数组与历史 unit 引用不变、live tail 复用历史数组。
- 性能证据必须记录会话行数、数据形状、构建、平台与消息节奏；组件夹具不能代替完整应用链路证据。
