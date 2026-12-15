# 完全访问模式确认交互

基线：ZCode 4.2.0 的 yolo 模式确认交互。

## 行为

- 任何入口首次把权限从非 `yolo` 切换/提交为 `yolo`（完全访问）前，必须弹出共享确认框：
  - Composer 模式菜单（含新任务草稿/选择文件夹后的草稿与已有会话）；
  - 权限确认窗中的“允许并切换为完全访问”动作；
  - 定时任务编辑页、闲时任务编辑页把权限改为 `yolo`。
- 确认框复用 `ConfirmDialogHost` 的 `yolo-confirmation` 呈现：风险列表（文件、终端命令、网络与应用）、
  风险说明、必须勾选的确认复选框；未勾选时确认按钮禁用；取消/遮罩/Esc 不应用切换，确认后才调用原入口回调。
- 当前已是 `yolo` 或目标不是 `yolo`（含切到 plan/guarded/build）不弹确认。
- 确认请求带作用域标识与当前模式；作用域/模式切换或组件卸载会 abort 旧请求，旧确认不得写入后来选中的任务/会话。
- 与共享确认框同一时刻只存在一个请求；yolo 确认存在时不再响应 Enter 快捷确认，避免误触。
- 权限确认窗保留旧协议的 `fullAccess` 动作，并对 `modeSwitch` 能力做 additive 兼容。

## 验收

- 从新建任务草稿（含选择文件夹后）把模式改为完全访问会先弹确认框；未勾选不能确认；取消后模式保持不变。
- 已有会话、定时任务、闲时任务与权限确认窗的完全访问入口走同一确认流程。
- 中英文案与上游 `mode.yoloConfirmation.*` 一致；有单元测试覆盖确认/取消/禁用/防重复/作用域 abort。

## 排查结果（2026-12-15）

已确认并处理：

- Composer 模式菜单（含新建任务草稿、选择文件夹后的草稿、已有会话）：`V4ComposerModeControls` 所有切换路径都先经过 `useYoloModeConfirmation`。
- 权限确认窗：点击完全访问选项时先确认；已通过的会话权限继续透传，不重复确认。
- 定时任务编辑页 / 闲时任务编辑页：`ConfigSelect` 选择 yolo 前确认。
- 共享确认框本身：补齐上游 `yolo-confirmation` 的 `AlertDialog`、风险列表与必选勾选；同步补齐 destructive 默认焦点/Enter 行为、`requiredAcknowledgement`、`codeBlock`、`prepare`、`confirmDisabled` 与 AbortSignal 取消。
- 其它已发现的确认框调用方：远程能力边界说明改走 `source-server-boundary` + `requiredAcknowledgement`；更新重启确认改走 `update-confirmation`。

## 权限确认窗模式切换（对齐 ZCode 4.2.0）

- shared 协议补齐 `modeSwitch: "choose" | "fullAccessOnly"`、`PERMISSION_GUARDED_OPTION_ID`、`permissionGrantMode`、`permissionGrantCommittedReasons` / `committedPermissionGrantMode`。
- `PendingInteractionAdapter` 对 `fullAccessOnly` 合成 `fullAccess` 动作；`choose` 仍使用载荷里的 `fullAccessOption`。
- `PermissionDialog` 对齐上游：
  - `choose` 且会话当前不是 guarded/yolo 时，完全访问行呈现「允许，并切换为」+ 模式选择器（自主模式 / 完全访问）；
  - 选择自主模式提交 `allowAndSwitchGuarded`，选择完全访问提交 `fullAccess`；
  - 目标模式为 yolo 时复用 yolo 确认弹窗；
  - `fullAccessOnly` 固定切到 yolo 且强制确认；
  - 已提交模式重试失败时按 `committedMode` 锁定目标并提示 `chat.permission.retryCommittedMode`。
- CLI/Bootstrap/Core 补齐整条链路：
  - `interaction-registry.resolvePermissionMode`（同 session 校验、并发去重、失败保留重试）；
  - `interaction-broker` 传递 guarded/yolo，user-once 仅允许切 yolo；
  - `core.runtime.grantPermissionMode` 用同一事务写入选定模式，receipt 记录 guarded/yolo；
  - receipt 校验/队列 intent 改写/事件投影与 SQLite 提交统一使用实际模式；
  - 已提交 receipt 与重试模式不一致时返回 `fault.permissionGrant.committed.<mode>`，不覆盖原权限。
- 兼容边界与残余风险：
  - 旧 UI + 新 Host：旧 UI 仍发送 `fullAccess`，按 `permissionGrantMode` 映射为 yolo，保持兼容；
  - 新 UI + 旧 Host：旧 Host 的投影已带 `modeSwitch` 但后端只识别 `fullAccess` 动作；若混用版本并选择「自主模式」目标，旧 Host 无法识别 `allowAndSwitchGuarded`。桌面与由 Host 托管的 Web/远控共享同一版本；跨版本 remote Host/CLI 需与 UI 一起升级。
  - 扩展插件 API 仍只校验 `options` / `fullAccessOption`，不会自动获得 guarded 选项；插件请求 `fullAccess` 仍走 yolo。
  - 旧持久化 receipt（仅 yolo）继续可读；降级到旧 Host 时 guarded receipt 会被忽略标记但不阻断恢复。
