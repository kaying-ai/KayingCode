import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import {
  CONVERSATION_COMPOSER_DOCK_INLINE_PADDING_CLASS_NAME,
  CONVERSATION_PENDING_GUIDE_INLINE_PADDING_CLASS_NAME,
  CONVERSATION_TURN_INLINE_PADDING_CLASS_NAME,
  getConversationContentInsetClassName,
  getConversationContentWidthClassName,
  getConversationScrollClassName,
} from "@/v4/conversationLayout.js";
import {
  CONVERSATION_TURN_NAVIGATOR_MIN_WIDTH_PX,
  shouldHydrateConversationTurnNavigatorDirectory,
} from "@/v4/conversationTurnNavigatorHelpers.js";

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

async function readWorkspaceFile(path: string): Promise<string> {
  return readFile(resolve(workspaceRoot, path), "utf8");
}

test("conversation content width keeps draft narrow and live conversation full-width up to 6xl", () => {
  assert.equal(getConversationContentWidthClassName({ centeredEmptyLayout: true }), "max-w-2xl");
  assert.equal(
    getConversationContentWidthClassName({ centeredEmptyLayout: false }),
    "w-full max-w-6xl",
  );
});

test("navigator reserve uses upstream 800px breakpoint and symmetric 48px inset", () => {
  assert.equal(CONVERSATION_TURN_NAVIGATOR_MIN_WIDTH_PX, 800);
  assert.equal(
    shouldHydrateConversationTurnNavigatorDirectory({
      canLoadOlder: true,
      containerWidthPx: 799,
      hasLoadHandler: true,
      loadingOlder: false,
    }),
    false,
  );
  assert.equal(
    shouldHydrateConversationTurnNavigatorDirectory({
      canLoadOlder: true,
      containerWidthPx: 800,
      hasLoadHandler: true,
      loadingOlder: false,
    }),
    true,
  );
  assert.equal(
    getConversationContentInsetClassName({
      centeredEmptyLayout: true,
      hasTurnNavigator: true,
    }),
    undefined,
  );
  const withoutNavigator = getConversationContentInsetClassName({
    centeredEmptyLayout: false,
    hasTurnNavigator: false,
  });
  assert.ok(withoutNavigator?.includes("v4-conversation-inset"));
  assert.equal(withoutNavigator?.includes("--conversation-inset:48px"), false);
  const withNavigator = getConversationContentInsetClassName({
    centeredEmptyLayout: false,
    hasTurnNavigator: true,
  });
  assert.ok(withNavigator?.includes("v4-conversation-inset"));
  assert.ok(withNavigator?.includes("@min-[800px]/conversation:mx-6"));
  assert.ok(withNavigator?.includes("@min-[800px]/conversation:[--conversation-inset:48px]"));
});

test("conversation scroll container reserves symmetric gutters and clears desktop inline padding", () => {
  const withNavigator = getConversationScrollClassName({
    backgroundScrollLocked: false,
    centeredEmptyLayout: false,
    hasTurnNavigator: true,
  });
  assert.ok(withNavigator.includes("[scrollbar-gutter:stable_both-edges]"));
  assert.ok(withNavigator.includes("platform-mac-desktop:[--v4-message-inline-padding:0px]"));
  assert.ok(withNavigator.includes("platform-windows-desktop:[--v4-message-inline-padding:0px]"));
  assert.ok(withNavigator.includes("platform-linux-desktop:[--v4-message-inline-padding:0px]"));
  assert.ok(
    withNavigator.includes("@min-[800px]/conversation:[--markdown-table-layout-left-inset:48px]"),
  );
  assert.equal(withNavigator.includes("overflow-y-hidden"), false);

  const withoutNavigator = getConversationScrollClassName({
    backgroundScrollLocked: true,
    centeredEmptyLayout: false,
    hasTurnNavigator: false,
  });
  assert.ok(withoutNavigator.includes("!overflow-y-hidden"));
  assert.equal(withoutNavigator.includes("48px"), false);

  const centered = getConversationScrollClassName({
    backgroundScrollLocked: false,
    centeredEmptyLayout: true,
    hasTurnNavigator: true,
  });
  assert.equal(centered.includes("--v4-message-inline-padding:0px"), false);
  assert.equal(centered.includes("48px"), false);
});

test("message, pending guide and composer dock share the upstream inline padding contract", () => {
  assert.ok(
    CONVERSATION_TURN_INLINE_PADDING_CLASS_NAME.includes(
      "px-[var(--v4-message-inline-padding,16px)]",
    ),
  );
  assert.ok(
    CONVERSATION_TURN_INLINE_PADDING_CLASS_NAME.includes(
      "@md/conversation:px-[var(--v4-message-inline-padding,24px)]",
    ),
  );
  assert.ok(
    CONVERSATION_PENDING_GUIDE_INLINE_PADDING_CLASS_NAME.includes(
      "px-[var(--v4-message-inline-padding,8px)]",
    ),
  );
  assert.ok(CONVERSATION_COMPOSER_DOCK_INLINE_PADDING_CLASS_NAME.includes("px-2"));
  assert.ok(
    CONVERSATION_COMPOSER_DOCK_INLINE_PADDING_CLASS_NAME.includes("platform-windows-desktop:px-0"),
  );
});

test("styles.css owns the conversation inset property and navigator enter animation", async () => {
  const styles = await readWorkspaceFile("packages/ui/src/styles.css");
  assert.match(styles, /@property --conversation-inset/u);
  assert.match(styles, /\.v4-conversation-inset/u);
  assert.match(styles, /calc\(100cqw - 2 \* var\(--conversation-inset, 16px\)\)/u);
  assert.match(styles, /transition:\s*--conversation-inset 150ms ease-out/u);
  assert.match(styles, /@keyframes zcode-turn-navigator-enter/u);
});

test("navigator and timeline components consume the shared inset mechanism", async () => {
  const [navigator, timeline, turnGroup, pendingGuide] = await Promise.all([
    readWorkspaceFile("packages/ui/src/v4/ConversationTurnNavigator.tsx"),
    readWorkspaceFile("packages/ui/src/v4/ConversationTimeline.tsx"),
    readWorkspaceFile("packages/ui/src/v4/ConversationTurnGroup.tsx"),
    readWorkspaceFile("packages/ui/src/v4/ConversationPendingGuideList.tsx"),
  ]);
  assert.match(navigator, /left-3 z-10 w-6/u);
  assert.match(navigator, /@min-\[800px\]\/conversation:visible/u);
  assert.match(navigator, /absolute left-0 top-1\/2[^"]*max-h-\[calc\(100%-6rem\)\] w-6/u);
  assert.match(navigator, /zcode-turn-navigator-enter/u);
  assert.equal(navigator.includes("864px"), false);
  assert.match(timeline, /getConversationContentInsetClassName/u);
  assert.match(timeline, /getConversationScrollClassName/u);
  assert.match(timeline, /CONVERSATION_COMPOSER_DOCK_INLINE_PADDING_CLASS_NAME/u);
  assert.equal(timeline.includes("transition-[width,max-width,transform]"), false);
  assert.match(turnGroup, /CONVERSATION_TURN_INLINE_PADDING_CLASS_NAME/u);
  assert.match(pendingGuide, /CONVERSATION_PENDING_GUIDE_INLINE_PADDING_CLASS_NAME/u);
});
