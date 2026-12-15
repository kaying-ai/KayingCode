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

仍保留的已知上游差异（本次未改，涉及协议与 CLI/核心运行时，不是单一弹窗接线）：

- `PermissionDialog` 的 `modeSwitch: "choose" | "fullAccessOnly"` 目标模式选择器与 `allowAndSwitch` 文案、shared schema 的 `modeSwitch` 字段、`PERMISSION_GUARDED_OPTION_ID`、CLI/Bootstrap 的 `resolvePermissionMode` 完整流尚未采纳；当前主分支仍是旧 `resolveFullAccess` + 单项完全访问路径。
