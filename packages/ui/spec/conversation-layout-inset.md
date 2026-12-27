# 对话区留白与轮次导航布局（对齐 ZCode 4.2.0）

基线：`UPSTREAM_BASE.json` 声明的 ZCode 4.2.0（`82a618d43999f50b22115cfba5d602ec2c6b9e8b`）。

## 规则

- 对话消息列、待引导消息和输入框 dock 共用同一个内容层，桌面端不再各自写水平内边距：
  - 滚动容器在非草稿布局设置 `--v4-message-inline-padding:0px`（仅 `platform-*-desktop`）；
    Web/移动端保留 `ConversationTurnGroup` 默认 16px / `@md/conversation` 24px，待引导列表默认 8px。
  - 非草稿内容层使用 `.v4-conversation-inset`：桌面端宽度为
    `min(100%, calc(100cqw - 2 * var(--conversation-inset, 16px)))` 且 `margin-inline:auto`；
    `--conversation-inset` 默认 16px，由 `@property` 做 150ms 过渡（reduced-motion 关闭）。
    Web/非桌面由容器查询下的 `mx-6` 提供 24px 外边距。
  - 存在 ≥2 条真实用户提问（轮次导航激活）且会话容器宽度 ≥800px 时，把
    `--conversation-inset` 设为 48px：导航占用左侧 12px 间距 + 24px 命中区，正文与输入框左右各留 48px，
    导航不再压到正文。
  - 滚动容器使用 `scrollbar-gutter: stable_both-edges`，滚动条出现/隐藏不改变左右对称边距。
  - 表格增强滚动的左内缩继续为导航预留 48px，断点与导航一致为 800px。
- 轮次导航 `ConversationTurnNavigator` 对齐上游 4.2.0 几何：外层 `left-3 w-6`，滚动 rail `left-0 w-6`，
  条目与命中区 `w-6`，横线基础宽 8px（`w-2`），hover 峰值按上游 `scaleX` 映射（idle 8px / 峰值 24px），
  `@min-[800px]/conversation` 显隐；入场使用 `zcode-turn-navigator-enter` 动画，reduced-motion 下关闭。
  目录补拉的最小宽度常量与 CSS 断点一致为 800px。
- 非草稿输入框 dock 外层为 `sticky bottom-0 pb-4`，内容列使用 `px-2` 且桌面 `px-0`；
  消息列与输入框的宽度、左右边缘由同一个 `.v4-conversation-inset` 内容层决定。
- 内容列自身不再保留 `transition-[width,max-width,transform]` 过渡；宽度过渡只由外层
  `--conversation-inset` 承担，避免打开会话或导航显隐时逐帧改变测高宽度。

## 状态所有权

```text
SessionPane @container/conversation 宽度
  └─ CSS container query + --conversation-inset（布局归属 CSS，无 JS 几何状态）
ConversationTimeline 滚动容器
  ├─ --v4-message-inline-padding / scrollbar-gutter
  └─ 内容层 wrapper .v4-conversation-inset
       ├─ virtual history / live tail（ConversationTurnGroup 读 --v4-message-inline-padding）
       ├─ pending guides（读 --v4-message-inline-padding）
       └─ composer dock（px-2 / 桌面 px-0）
ConversationTimeline 的 turnNavigatorQueryRowIds（来自既有投影）只决定是否追加导航预留类名
```

## 验收

- 150% 缩放、会话 pane 约 1120 CSS px、存在 3 条真实用户提问：导航三条横线位于左 12–24px
  （hover 峰值 24px），正文与输入框左右边缘各距 pane 48px 且互相对齐，左右边距对称。
- 0/1 条真实用户提问：导航隐藏，内容列恢复默认 16px inset（桌面），仍左右对称。
- 容器宽度恰为 ≥800px 时导航显示并预留 48px；<800px 时导航隐藏、内容恢复默认 inset，不被压盖。
- reduced-motion 下 `--conversation-inset` 过渡与导航入场动画均关闭。
- 上游落点核对：`ConversationTimeline.tsx`（滚动容器 / 内容层 / dock）、`ConversationTurnGroup.tsx`、
  `ConversationPendingGuideList.tsx`、`ConversationTurnNavigator.tsx`、
  `conversationTurnNavigatorHelpers.ts`、`styles.css`。不引入本产品未采纳的 floating composer、
  share selection 等无关上游特性。

## 验证依据

- `pnpm --filter @zcode/ui exec vitest run test/conversationLayout.test.ts test/conversationStatusCapsules.test.tsx`
  与完整 UI 测试（71 文件 / 377 用例）通过。
- `pnpm run typecheck`、`pnpm run lint`（0 error，136 个既有 warning）、`pnpm run verify:pre-push` 通过。
- Chromium 实测（真实 Timeline fixture，追加 `platform-windows-desktop`）：
  - 1120px 宽：导航可见且位于左 12px、宽 24px，横线 idle 8px / hover 24px；内容层、消息列与输入框
    dock 左右各距 48px（对称），`--v4-message-inline-padding:0px`、`--conversation-inset:48px`。
  - 799px 宽：导航隐藏，内容层、消息列与输入框 dock 左右各距 16px（对称），`--conversation-inset:16px`。
