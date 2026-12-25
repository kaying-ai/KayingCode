// @vitest-environment jsdom
// 输入框上方状态胶囊：后台子代理运行在主轮终态后仍必须显示「活跃中 N」，
// 不被 Todo/Goal 等状态遮蔽（docs/ui/chat-summary-panel §8 的产品对齐实现）。
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunningSubagentSummary } from "@zcode/shared/kayingcode-protocol-v4";

vi.mock("@/i18n/IntlProvider.js", () => {
  const messages: Record<string, string> = {
    "chat.capsule.activity.running": "活跃中",
    "chat.capsule.activity.finished": "已结束",
    "chat.capsule.activity.history": "活动历史",
    "chat.capsule.activity.failed": "失败",
    "chat.capsule.todo.running": "处理中",
    "chat.capsule.todo.completed": "已完成",
    "chat.capsule.todo.pending": "待处理",
    "chat.statusPanel.runningStop": "停止",
    "chat.summaryPanel.openRunningSubagentSession": "打开子智能体会话",
    "chat.summaryPanel.stopRunningBackgroundTask": "停止运行中的后台任务",
  };
  const formatMessage = (
    descriptor: { id: string },
    values?: Record<string, string | number>,
  ): string =>
    (messages[descriptor.id] ?? descriptor.id).replace(/\{(\w+)\}/g, (match, key: string) =>
      values?.[key] !== undefined ? String(values[key]) : match,
    );
  return {
    useKayingCodeIntl: () => ({
      intl: { formatMessage },
      locale: "zh-CN",
      localePreference: "zh-CN",
      setLocalePreference: () => {},
    }),
  };
});

vi.mock("@/hooks/useInterfaceMode.js", () => ({
  useIsOfficeMode: () => false,
}));

import { TooltipProvider } from "@/components/ui/tooltip.js";
import { ConversationStatusPanel } from "@/v4/ConversationStatusPanel.js";
import { buildConversationStatusPanelModel } from "@/v4/conversationStatusPanelModel.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (typeof globalThis.ResizeObserver === "undefined") {
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: ResizeObserverMock,
  });
}

let root: Root | null = null;

function render(node: ReactNode): void {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(node);
  });
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function runningSubagent(index: number): RunningSubagentSummary {
  return {
    childSessionId: `child-${index}`,
    agentId: `agent-${index}`,
    subagentType: "general-purpose",
    title: `后台子智能体 ${index}`,
    status: "running",
    startedAt: 1,
  };
}

describe("ConversationStatusPanel 后台活动胶囊", () => {
  it("主轮 idle 时仍展示 5 个后台子代理的活跃计数且不被 Todo 遮蔽", () => {
    const onCancelBackgroundWork = vi.fn();
    render(
      createElement(
        TooltipProvider,
        null,
        createElement(ConversationStatusPanel, {
          workspacePath: "/workspace",
          parentSessionId: "parent",
          plan: {
            items: [
              { id: "p1", content: "完成战斗核心", status: "inProgress" },
              { id: "p2", content: "验证构建", status: "pending" },
            ],
          },
          backgroundWorks: [
            {
              workId: "agent-0",
              kind: "subagent",
              title: "后台子智能体 0",
              status: "running",
              startedAt: 1,
              childSessionId: "child-0",
              cancellable: true,
              anchorRowId: null,
            },
          ],
          runningSubagents: Array.from({ length: 5 }, (_, index) => runningSubagent(index)),
          onCancelBackgroundWork,
        }),
      ),
    );

    const todo = document.body.querySelector('[data-status-capsule="todo"]');
    expect(todo?.textContent).toContain("处理中");
    expect(todo?.textContent).toContain("0/2");

    const activity = document.body.querySelector<HTMLButtonElement>(
      '[data-status-capsule="activity"]',
    );
    expect(activity).not.toBeNull();
    expect(activity?.getAttribute("data-background-subagent-count")).toBe("5");
    expect(activity?.getAttribute("data-background-total-count")).toBe("5");
    expect(activity?.getAttribute("data-capsule-keep-label")).toBe("true");
    expect(activity?.textContent).toContain("活跃中");
    expect(activity?.textContent).toContain("5");

    // 主轮终态不能复活 ChatLoading；这里只验证状态胶囊始终可见。
    expect(document.body.querySelector('[data-testid="v4-chat-loading"]')).toBeNull();
  });

  it("subagents 投影交接窗口缺行时由 backgroundWorks 的精确 childSessionId 补齐控制", () => {
    const model = buildConversationStatusPanelModel({
      backgroundWorks: Array.from({ length: 5 }, (_, index) => ({
        workId: `agent-${index}`,
        kind: "subagent" as const,
        title: `后台子智能体 ${index}`,
        status: "running" as const,
        startedAt: 1,
        childSessionId: `child-${index}`,
        cancellable: true,
        anchorRowId: null,
      })),
      runningSubagents: [runningSubagent(0)],
    });
    expect(model.runningSubagentWorks.map((item) => item.childSessionId)).toEqual([
      "child-0",
      "child-1",
      "child-2",
      "child-3",
      "child-4",
    ]);
    expect(model.runningSubagentWorks[0]?.controlWorkId).toBe("agent-0");
    expect(model.runningSubagentWorks[1]?.controlWorkId).toBe("agent-1");
  });
});
