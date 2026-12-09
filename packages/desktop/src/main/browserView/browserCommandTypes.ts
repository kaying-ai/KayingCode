/**
 * 受控视图的最小抽象：executor 只依赖这些方法，便于用 stub 单测（无需真 Electron webContents）。
 * 真实实现由 browserGuestManager 用 `<webview>` guest 的 webContents + webContents.debugger 提供。
 */
export interface ControlledViewWebContents {
  loadURL(url: string): Promise<void>;
  getURL(): string;
  getTitle(): string;
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
  reload(): void;
  /**
   * 在页面上下文执行脚本并返回最后一个表达式的值（结构化克隆）。
   * 由 browserGuestManager wire 到 `guest.executeJavaScript(script, true)`（userGesture=true，与 element-picker 一致）。
   */
  executeJavaScript(script: string): Promise<unknown>;
  /** 主 frame 是否仍在加载；waitForLoadState 用它判断是否已经到达目标状态。 */
  isLoadingMainFrame(): boolean;
  isDestroyed(): boolean;
  /** renderer 是否已崩溃；崩溃后 isLoadingMainFrame 会变 false，不能误判为加载完成。 */
  isCrashed?(): boolean;
  /** 加载生命周期事件；只接 waitForLoadState 需要的少量事件。 */
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
}

export interface ControlledViewCdp {
  /** webContents.debugger.sendCommand 的直通；sessionId 用于跨进程 iframe/OOPIF target。 */
  send(method: string, params?: unknown, sessionId?: string): Promise<unknown>;
}

export interface ControlledView {
  webContents: ControlledViewWebContents;
  cdp: ControlledViewCdp;
  /**
   * Browser Guest 持有的 OOPIF 注册表查询。undefined 表示 frame 与当前 target 同进程；
   * 已确认是 OOPIF 却无法取得 session 时实现必须抛错，调用方不得静默回退根 target。
   */
  resolveFrameSession?: (frameId: string) => Promise<string | undefined>;
  /**
   * 已由宿主 compositor 合成的 viewport 截图。仅用于无 clip、非 fullPage 的普通截图；
   * Desktop 生产实现从 main 进程直接读取 guest surface，避开 Windows 下 CDP 对小 surface 的平铺。
   */
  captureViewportScreenshot?: () => Promise<string | undefined>;
  /**
   * 自由尺寸 guest 的 visible surface 保留宿主 backing scale；截图目标仍按 CSS px 计算。
   * executor 仅在该标记开启时读取 CDP layout metrics 并校验实际 raster。
   */
  normalizeScreenshotToCssPixels?: boolean;
  /**
   * 宿主图像引擎提供的高质量降采样能力。核心 executor 不直接依赖 Electron，
   * Desktop 生产装配使用 nativeImage，测试和其它宿主可注入等价实现。
   */
  resizeScreenshotToCssPixels?: (
    base64Png: string,
    target: { height: number; width: number },
  ) => Promise<string | undefined> | string | undefined;
  /**
   * 键盘事件统一走 CDP `Input.dispatchKeyEvent`。内置浏览器的 guest 与 KayingCode 宿主共用窗口焦点，
   * 只能用 sendInputEvent；Chrome 扩展 tab 是独立的浏览器标签页，CDP 键盘事件直接投给该 tab，
   * 也没有可用的 sendInputEvent。
   */
  dispatchKeysViaCdp?: boolean;
}

export interface BrowserPoint {
  cx: number;
  cy: number;
}
