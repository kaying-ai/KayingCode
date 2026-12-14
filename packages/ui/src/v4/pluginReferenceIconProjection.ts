import { resolvePluginIconSource } from "@/lib/pluginIconSource.js";
import type { KayingCodePluginReferenceCatalogEntry } from "@zcode/shared";
import type { ConversationRowsPartition } from "@zcode/shared/kayingcode-protocol-v4";
import { memoizeByRows, type ConversationStoreStatus } from "@/v4/conversationProjectionStore.js";

export function isSessionPluginCatalogReady(
  projectionStatus: ConversationStoreStatus,
  sessionId: string | null,
  snapshotSessionId: string | null | undefined,
): boolean {
  return Boolean(projectionStatus === "live" && sessionId && snapshotSessionId === sessionId);
}

function hasPluginReferenceRows(rows: readonly { kind: string; text?: string }[]): boolean {
  return rows.some((row) => row.kind === "userInput" && row.text?.includes("(plugin://"));
}

const pluginReferenceRowsByRows = memoizeByRows(hasPluginReferenceRows);

/**
 * 分区版：历史段按引用缓存，流式帧只扫尾段。结果与对 history ++ tail 整窗扫描相同。
 * 原实现随每个流式帧整窗扫描，成本随历史长度线性增长。
 */
export function hasPluginReferenceRowsInPartition(partition: ConversationRowsPartition): boolean {
  return (
    pluginReferenceRowsByRows(partition.history) || pluginReferenceRowsByRows(partition.tail)
  );
}

/**
 * 已发送 Plugin chip 的 display-only 投影。
 *
 * 历史消息只能从 canonical stable ID 重建展示；若误用 workspace
 * authority，会让已有 Session 在 Plugin 启停后显示不属于自身身份边界的数据。
 * 因此只有明确的 Session authority 才可建立 icon map，其余情况统一 fail closed。
 */
export function buildSessionPluginIconMap(
  authority: "session" | "workspace" | null,
  entries: readonly KayingCodePluginReferenceCatalogEntry[],
): ReadonlyMap<string, string> {
  if (authority !== "session") {
    return new Map();
  }

  const iconById = new Map<string, string>();
  for (const entry of entries) {
    const icon = resolvePluginIconSource(entry.pluginId, entry.icon);
    if (icon) {
      iconById.set(entry.pluginId, icon);
    }
  }
  return iconById;
}

/** 同伴展示名投影：插件 UI 卡片使用与 chip 相同的 Session authority。 */
export function buildSessionPluginNameMap(
  authority: "session" | "workspace" | null,
  entries: readonly KayingCodePluginReferenceCatalogEntry[],
): ReadonlyMap<string, string> {
  if (authority !== "session") return new Map();
  return new Map(entries.map((entry) => [entry.pluginId, entry.name]));
}
