// render unit 的「冻结历史 + 尾轮」分区机制（与上游 ZCode 对齐）：
// - selector(partition) 必须与全量构建逐项相等，分区只是缓存不是第二份事实；
// - 尾轮追加时历史行数组与历史 unit 的引用必须不变，下游 memo 才能 bail；
// - live tail 切分在尾轮运行时直接复用历史数组，virtualizer 不随每个 token 重建。
import { describe, expect, it } from "vitest";
import type { ConversationDelta, ConversationRow } from "@zcode/shared/kayingcode-protocol-v4";
import {
  buildConversationTurnRenderUnits,
  createConversationTurnRenderUnitsSelector,
} from "../src/v4/conversationTurnRenderUnits.js";
import {
  advanceConversationRowsPartition,
  getConversationRowsPartition,
} from "../src/v4/conversationProjectionStore.js";
import { splitConversationTimelineLiveTail } from "../src/v4/conversationTimelineLiveTail.js";

const START = 1_700_000_000_000;

function turn(turnId: string, index: number, running: boolean): ConversationRow[] {
  const base = { turnId, createdAt: START, createdAtSeq: index * 3 + 1 };
  return [
    {
      ...base,
      rowId: index * 3 + 1,
      kind: "turnHeader",
      origin: "userInput",
      sourceCommandId: `${turnId}-command`,
      state: running ? "running" : "completedSuccess",
      startedAt: START,
      ...(running ? {} : { endedAt: START + 1_000, activeMs: 1_000 }),
    } as ConversationRow,
    {
      ...base,
      rowId: index * 3 + 2,
      kind: "userInput",
      origin: "realUser",
      text: `input ${turnId}`,
    } as ConversationRow,
    {
      ...base,
      rowId: index * 3 + 3,
      kind: "assistantText",
      entityId: `text-${turnId}`,
      text: running ? "stream" : `answer ${turnId}`,
      state: running ? "streaming" : "complete",
    } as ConversationRow,
  ];
}

function rowsOf(turns: number, runningLast = true): ConversationRow[] {
  const rows: ConversationRow[] = [];
  for (let index = 0; index < turns; index += 1) {
    rows.push(...turn(`turn-${index}`, index, runningLast && index === turns - 1));
  }
  return rows;
}

describe("rows 分区缓存", () => {
  it("history ++ tail 逐项等于原窗口", () => {
    for (const turns of [0, 1, 4]) {
      const rows = rowsOf(turns);
      const partition = getConversationRowsPartition(rows);
      expect([...partition.history, ...partition.tail]).toEqual(rows);
    }
  });

  it("分区按 rows 数组身份缓存，同一窗口复用同一份", () => {
    const rows = rowsOf(3);
    expect(getConversationRowsPartition(rows)).toBe(getConversationRowsPartition(rows));
  });

  it("只改尾轮的帧沿用上一份 history 数组", () => {
    const rows = rowsOf(3);
    const before = getConversationRowsPartition(rows);
    const next = rows.slice();
    const tailIndex = next.length - 1;
    next[tailIndex] = { ...next[tailIndex]!, text: "stream-more" } as ConversationRow;
    advanceConversationRowsPartition(rows, next, [
      { op: "row.delta", rowId: next[tailIndex]!.rowId } as unknown as ConversationDelta,
    ]);
    const after = getConversationRowsPartition(next);
    expect(after.history).toBe(before.history);
    expect(after.tail).not.toBe(before.tail);
  });

  it("改到历史行的帧不登记分区，由首次读取整窗重建", () => {
    const rows = rowsOf(3);
    getConversationRowsPartition(rows);
    const next = rows.slice();
    next[0] = { ...next[0]!, state: "failed" } as ConversationRow;
    advanceConversationRowsPartition(rows, next, [
      { op: "row.upserted", row: next[0] } as unknown as ConversationDelta,
    ]);
    const after = getConversationRowsPartition(next);
    expect([...after.history, ...after.tail]).toEqual(next);
  });
});

describe("render unit selector", () => {
  it("与全量构建逐项相等", () => {
    for (const turns of [0, 1, 2, 5]) {
      const rows = rowsOf(turns);
      const select = createConversationTurnRenderUnitsSelector();
      const result = select(getConversationRowsPartition(rows), {
        nowMs: START,
        sessionPhase: "running",
      });
      const full = buildConversationTurnRenderUnits(rows, {
        nowMs: START,
        sessionPhase: "running",
      });
      expect([...result.history, ...result.tail]).toEqual(full);
    }
  });

  it("尾轮持续追加时历史 unit 身份不变", () => {
    let rows = rowsOf(4);
    const select = createConversationTurnRenderUnitsSelector();
    let partition = getConversationRowsPartition(rows);
    const first = select(partition, { nowMs: START, sessionPhase: "running" });
    expect(first.history.length).toBe(3);

    for (let frame = 0; frame < 5; frame += 1) {
      const next = rows.slice();
      const tailIndex = next.length - 1;
      next[tailIndex] = {
        ...next[tailIndex]!,
        text: `stream-${frame}`,
      } as ConversationRow;
      advanceConversationRowsPartition(rows, next, [
        { op: "row.delta", rowId: next[tailIndex]!.rowId } as unknown as ConversationDelta,
      ]);
      rows = next;
      partition = getConversationRowsPartition(rows);
      const out = select(partition, { nowMs: START + frame * 30, sessionPhase: "running" });
      expect(partition.history).toBe(getConversationRowsPartition(rows).history);
      out.history.forEach((unit, index) => {
        expect(unit).toBe(first.history[index]);
      });
      expect(out.tail.length).toBe(1);
    }
  });

  it("live tail 在尾轮运行时直接复用历史数组", () => {
    const rows = rowsOf(3);
    const select = createConversationTurnRenderUnitsSelector();
    const partition = getConversationRowsPartition(rows);
    const units = select(partition, { nowMs: START, sessionPhase: "running" });
    const split = splitConversationTimelineLiveTail(units);
    expect(split.liveUnit).not.toBeNull();
    expect(split.virtualizedUnits).toBe(units.history);
    expect(split.liveUnitIndex).toBe(units.history.length + units.tail.length - 1);
  });
});
