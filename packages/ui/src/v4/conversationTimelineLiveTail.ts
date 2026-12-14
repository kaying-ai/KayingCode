import type {
  ConversationTurnRenderUnit,
  ConversationTurnRenderUnitsPartition,
} from "@/v4/conversationTurnRenderUnits.js";

interface ConversationTimelineLiveTailSplit {
  virtualizedUnits: readonly ConversationTurnRenderUnit[];
  liveUnit: ConversationTurnRenderUnit | null;
  liveUnitIndex: number | null;
}

/**
 * running turn 继续放在绝对定位虚拟行里时，正文 DOM 会先长高，
 * ResizeObserver 下一帧才回填 totalSize/scrollTop，导致轮尾 ChatLoading 来回跳。
 * 只把真正的最后一个 running unit 拆成 normal-flow live tail；历史或陈旧 running
 * 行仍归虚拟列表，避免扩大常驻 DOM。
 *
 * 输入按「历史 + 尾轮」分区：运行中的最后一轮通常是唯一的尾轮 unit，此时虚拟列表直接用
 * 历史数组，引用在流式帧之间不变，virtualizer 与目录不会随每个 token 重建。
 */
export function splitConversationTimelineLiveTail(
  units: ConversationTurnRenderUnitsPartition,
): ConversationTimelineLiveTailSplit {
  const { history, tail } = units;
  const liveUnitIndex = history.length + tail.length - 1;
  const liveUnit = tail.at(-1) ?? history.at(-1);
  if (!liveUnit?.isRunning) {
    // 尾轮为空时 history 就是全量且引用稳定；只有非空尾轮才需要拼接。
    return {
      virtualizedUnits: tail.length === 0 ? history : [...history, ...tail],
      liveUnit: null,
      liveUnitIndex: null,
    };
  }
  if (tail.length === 0) {
    return { virtualizedUnits: history.slice(0, -1), liveUnit, liveUnitIndex };
  }
  return {
    virtualizedUnits: tail.length === 1 ? history : [...history, ...tail.slice(0, -1)],
    liveUnit,
    liveUnitIndex,
  };
}
