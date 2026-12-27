const CONVERSATION_DRAFT_CONTENT_WIDTH_CLASS_NAME = "max-w-2xl";
const CONVERSATION_CONTENT_WIDTH_CLASS_NAME = "w-full max-w-6xl";

/**
 * 桌面端正文与输入框共用外层内容层留白，组件自身不再重复叠加水平内边距；
 * Web/移动端保留各自的响应式内边距。变量与上游 ZCode 4.2.0 对齐。
 */
export const CONVERSATION_TURN_INLINE_PADDING_CLASS_NAME =
  "px-[var(--v4-message-inline-padding,16px)] @md/conversation:px-[var(--v4-message-inline-padding,24px)]";
export const CONVERSATION_PENDING_GUIDE_INLINE_PADDING_CLASS_NAME =
  "px-[var(--v4-message-inline-padding,8px)]";
export const CONVERSATION_COMPOSER_DOCK_INLINE_PADDING_CLASS_NAME =
  "px-2 platform-mac-desktop:px-0 platform-windows-desktop:px-0 platform-linux-desktop:px-0";

export function getConversationContentWidthClassName(params: {
  centeredEmptyLayout: boolean;
}): string {
  // 状态胶囊不占消息列侧边空间，不再保留旧摘要面板的布局偏移。
  return params.centeredEmptyLayout
    ? CONVERSATION_DRAFT_CONTENT_WIDTH_CLASS_NAME
    : CONVERSATION_CONTENT_WIDTH_CLASS_NAME;
}

/**
 * 滚动容器布局：两侧等宽 scrollbar gutter 保证滚动条显隐不破坏左右对称；
 * 桌面端清空消息行内边距，把左右留白统一交给内容层的 --conversation-inset。
 */
export function getConversationScrollClassName(params: {
  backgroundScrollLocked: boolean;
  centeredEmptyLayout: boolean;
  hasTurnNavigator: boolean;
}): string {
  return [
    // 原生滚动条按内容高度动态出现时会缩窄会话视口，导致消息与 composer
    // 横向跳动；两侧各预留 gutter，让滚动条显隐时内容层保持居中对称。
    // 只声明 overflow-y-auto 会让浏览器把横轴计算为 auto，宽内容会把
    // 整条 Conversation 撑出横向滚动；表格和代码块应由各自内部容器滚动。
    "min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable_both-edges] [--markdown-table-layout-left-inset:16px] [--markdown-table-layout-right-inset:16px] max-md:[--markdown-table-layout-left-inset:8px] max-md:[--markdown-table-layout-right-inset:8px]",
    // 分享选择面板展开时改为 overflow-hidden：scrollTop 与 scrollbar-gutter 都保持不变，
    // 但原生滚动条、滚轮和键盘翻页都不再能移动背景，勾选目标不会漂走。
    params.backgroundScrollLocked && "!overflow-y-hidden",
    // 桌面端内容层已经提供对称留白，正文与待引导消息不能再叠加各自 inner padding。
    !params.centeredEmptyLayout &&
      "platform-mac-desktop:[--v4-message-inline-padding:0px] platform-windows-desktop:[--v4-message-inline-padding:0px] platform-linux-desktop:[--v4-message-inline-padding:0px]",
    // Conversation turn map 覆盖 timeline 左侧 48px；表格增强滚动如果仍按
    // 普通 16px 边距借位，会有 32px 落到 turn map 下方，必须把完整占用计入左边界。
    !params.centeredEmptyLayout &&
      params.hasTurnNavigator &&
      "@min-[800px]/conversation:[--markdown-table-layout-left-inset:48px]",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * 非草稿内容层：桌面端按会话容器宽度计算对称 inset；存在导航时左右各预留 48px。
 * Web/非桌面没有 `.v4-conversation-inset` 的宽度约束，由 mx-6 提供 24px 外边距，
 * 配合默认消息内边距同样得到 48px 的正文起始位置。
 */
export function getConversationContentInsetClassName(params: {
  centeredEmptyLayout: boolean;
  hasTurnNavigator: boolean;
}): string | undefined {
  if (params.centeredEmptyLayout) return undefined;
  return params.hasTurnNavigator
    ? "v4-conversation-inset @min-[800px]/conversation:mx-6 @min-[800px]/conversation:[--conversation-inset:48px]"
    : "v4-conversation-inset";
}
