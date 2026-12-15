// 对话工作项摘要分组（对齐 ZCode 4.2.0）：连续思考/工具项合并、统计、变更文件与可见性过滤。
import { describe, expect, it } from "vitest";
import type { AssistantWorkRow } from "../src/v4/conversationTurnRenderUnits.js";
import {
  buildAssistantWorkRenderItems,
  formatAssistantSummaryStatistics,
  getActiveAssistantSummaryItem,
  getAssistantSummaryChangeFiles,
  getAssistantSummaryIconItem,
  groupConsecutiveAssistantSummaries,
  type ConversationAssistantWorkRenderItem,
} from "../src/v4/conversationAssistantWorkItems.js";

const intl = {
  formatMessage: (
    descriptor: { id: string },
    values?: Record<string, string | number>,
  ): string => `${descriptor.id}${values ? `:${JSON.stringify(values)}` : ""}`,
  formatDate: () => "",
  formatNumber: (value: number) => String(value),
  formatTime: () => "",
} as never;

function reasoning(rowId: number, state: "streaming" | "complete" = "complete"): AssistantWorkRow {
  return {
    rowId,
    turnId: "turn",
    kind: "reasoning",
    state,
    text: "thinking",
    createdAt: rowId,
  } as unknown as AssistantWorkRow;
}

function tool(
  rowId: number,
  toolName: string,
  input: unknown = {},
  status = "success",
): AssistantWorkRow {
  return {
    rowId,
    turnId: "turn",
    kind: "toolCall",
    toolCallId: `call-${rowId}`,
    toolName,
    input,
    inputText: "",
    output: { text: "" },
    status,
    createdAt: rowId,
  } as unknown as AssistantWorkRow;
}

describe("conversation assistant work items", () => {
  it("groups consecutive reasoning and classified tools, keeping boundaries", () => {
    const items = buildAssistantWorkRenderItems(
      [
        reasoning(1),
        tool(2, "Read"),
        tool(3, "Bash", { command: "ls" }),
        tool(4, "mcp__blender__get_scene_info"),
        reasoning(5),
        tool(6, "Edit", { file_path: "/tmp/a.ts", content: "x" }),
      ],
      { messageStreamShowReasoning: true },
    );
    const groups = groupConsecutiveAssistantSummaries(items);
    expect(groups.map((group) => group.items.length)).toEqual([3, 1, 2]);
    expect(groups[0]!.items.map((item) => item.row.kind)).toEqual([
      "reasoning",
      "toolCall",
      "toolCall",
    ]);
  });

  it("filters hidden reasoning and todos unless enabled", () => {
    const rows = [
      reasoning(1),
      reasoning(2),
      tool(3, "TodoWrite", { todos: [] }),
      tool(4, "Read"),
    ];
    const visibleFirst = buildAssistantWorkRenderItems(rows, {
      messageStreamShowReasoning: false,
      messageStreamFirstReasoningRowId: 1,
      messageStreamShowTodos: false,
    });
    expect(visibleFirst.map((item) => item.row.rowId)).toEqual([1, 4]);

    const all = buildAssistantWorkRenderItems(rows, {
      messageStreamShowReasoning: true,
      messageStreamShowTodos: true,
    });
    expect(all.map((item) => item.row.rowId)).toEqual([1, 2, 3, 4]);
  });

  it("formats completed and running statistics with singular/plural keys", () => {
    const items = buildAssistantWorkRenderItems(
      [reasoning(1), tool(2, "Read"), tool(3, "Bash", { command: "ls" })],
      { messageStreamShowReasoning: true },
    );
    const running = formatAssistantSummaryStatistics(items, intl, undefined, false);
    expect(running).toContain("chat.summaryGroup.explore.one");
    expect(running).toContain("chat.summaryGroup.run.one");
    expect(running).toContain("chat.summaryGroup.separator");

    const completed = formatAssistantSummaryStatistics(items, intl, undefined, true);
    expect(completed).toContain("chat.summaryGroup.explore.completed.one");
    expect(completed).toContain("chat.summaryGroup.run.completed.one");

    const reasoningOnly = formatAssistantSummaryStatistics(
      buildAssistantWorkRenderItems([reasoning(9)], { messageStreamShowReasoning: true }),
      intl,
      undefined,
      false,
    );
    expect(reasoningOnly).toBe("chat.summaryGroup.reasoning");
  });

  it("deduplicates change files and reports unknown paths", () => {
    const items = buildAssistantWorkRenderItems(
      [
        tool(1, "Edit", { file_path: "/repo/src/a.ts", old_string: "a", new_string: "b" }),
        tool(2, "Write", { file_path: "/repo/src/a.ts", content: "b" }),
        tool(3, "Edit", {}),
      ],
      { messageStreamShowReasoning: true },
    );
    const changes = getAssistantSummaryChangeFiles(items, "/repo");
    expect(changes?.files).toHaveLength(1);
    expect(changes?.unresolved).toBe(1);
    expect(
      formatAssistantSummaryStatistics(items, intl, "/repo", true),
    ).toContain("chat.summaryGroup.unresolved.completed.one");
  });

  it("derives active item and representative icon item from a group", () => {
    const running = buildAssistantWorkRenderItems(
      [tool(1, "Bash", { command: "sleep 1" }, "success"), tool(2, "Read", {}, "running")],
      { messageStreamShowReasoning: true },
    ) as ConversationAssistantWorkRenderItem[];
    expect(getActiveAssistantSummaryItem(running)?.row.rowId).toBe(2);
    // CUA/run 优先于普通探索工具；没有更高优先级时取第一个工具。
    expect(getAssistantSummaryIconItem(running)?.row.rowId).toBe(1);

    const mixed = buildAssistantWorkRenderItems(
      [tool(1, "Read"), tool(2, "Bash", { command: "ls" })],
      { messageStreamShowReasoning: true },
    );
    expect(getAssistantSummaryIconItem(mixed)?.row.rowId).toBe(2);
  });
});
