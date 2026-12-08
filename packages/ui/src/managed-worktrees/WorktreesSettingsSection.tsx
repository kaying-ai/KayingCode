import { useCallback, useEffect, useState } from "react";
import { FolderGit2, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button.js";
import { useOptionalBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useKayingCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";
import type { ManagedWorktreeInventoryEntry } from "./contract.js";
import { describeRemovalFailure } from "./managedWorktreeErrors.js";
import { worktreeDirectoryName } from "./worktreeLabel.js";

export interface WorktreesSettingsSectionProps {
  workspacePath?: string | null;
  workspaceIdentity?: string | null;
  onOpenTask?: (workspacePath: string, taskId: string, workspaceIdentity?: string) => void;
}

export function WorktreesSettingsSection({ onOpenTask }: WorktreesSettingsSectionProps) {
  const { intl } = useKayingCodeIntl();
  const inventoryService = useOptionalBaseWorkspaceServices()?.managedWorktreeInventoryService;
  const [entries, setEntries] = useState<ManagedWorktreeInventoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingPath, setRemovingPath] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    if (!inventoryService) {
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await inventoryService.listWorktrees();
      setEntries(next);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      logger.warn("[managed-worktree] 设置页读取 worktree 列表失败", { error: detail });
      setError(detail);
    } finally {
      setLoading(false);
    }
  }, [inventoryService]);

  useEffect(() => {
    void reload();
    if (!inventoryService) return;
    const sub = inventoryService.onDidChangeWorktrees(() => {
      void reload();
    });
    return () => sub.dispose();
  }, [inventoryService, reload]);

  const handleRemove = useCallback(
    async (entry: ManagedWorktreeInventoryEntry) => {
      if (!inventoryService || removingPath) return;
      setRemovingPath(entry.path);
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[entry.path];
        return next;
      });
      try {
        const force = entry.dirty === true && entry.tasks.length === 0;
        const result = await inventoryService.removeWorktree({
          path: entry.path,
          ...(force ? { force: true } : {}),
        });
        if (!result.ok) {
          const desc = describeRemovalFailure(intl, result.error);
          setRowErrors((prev) => ({
            ...prev,
            [entry.path]: desc.detail ? `${desc.message} (${desc.detail})` : desc.message,
          }));
        } else {
          await reload();
        }
      } catch (cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        setRowErrors((prev) => ({ ...prev, [entry.path]: detail }));
      } finally {
        setRemovingPath(null);
      }
    },
    [intl, inventoryService, reload, removingPath],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[var(--color-foreground)]">
            {intl.formatMessage({ id: "git.managedWorktree.manage.nav" })}
          </h2>
          <p className="mt-1 text-xs text-[var(--color-foreground-subtle)]">
            {intl.formatMessage({ id: "git.managedWorktree.manage.description" })}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading || !inventoryService}
          onClick={() => void reload()}
        >
          <RefreshCw className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`} />
          {intl.formatMessage({ id: "common.refresh" })}
        </Button>
      </div>

      {error ? (
        <div className="rounded-lg border border-[var(--color-destructive)]/30 bg-[var(--color-destructive)]/5 px-3 py-2 text-xs text-[var(--color-destructive)]">
          {error}
        </div>
      ) : null}

      {loading && entries.length === 0 ? (
        <div className="flex items-center gap-2 py-8 text-sm text-[var(--color-foreground-subtle)]">
          <LoaderCircle className="size-4 animate-spin" />
          <span>{intl.formatMessage({ id: "common.loading" })}</span>
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] py-10 text-center">
          <FolderGit2 className="mb-2 size-6 text-[var(--color-foreground-subtle)]" />
          <p className="text-sm text-[var(--color-foreground-subtle)]">
            {intl.formatMessage({ id: "git.managedWorktree.manage.empty" })}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => {
            const label = entry.head
              ? `${worktreeDirectoryName(entry.path)} (${entry.head.slice(0, 7)})`
              : worktreeDirectoryName(entry.path);
            const rowError = rowErrors[entry.path];
            const isRemoving =
              removingPath === entry.path || entry.removal?.status === "removing";
            return (
              <li
                key={entry.path}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background-elevated)] p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-[var(--color-foreground)]">
                        {label}
                      </span>
                      {entry.project ? (
                        <span className="rounded bg-[var(--color-hover)] px-1.5 py-0.5 text-[11px] text-[var(--color-foreground-subtle)]">
                          {entry.project.name}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-xs text-[var(--color-foreground-subtle)]">
                      {entry.path}
                    </p>
                    {entry.tasks.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {entry.tasks.map((task) => (
                          <button
                            key={task.taskId}
                            type="button"
                            onClick={() => onOpenTask?.(task.workspacePath, task.taskId)}
                            className="rounded bg-[var(--color-hover)] px-2 py-0.5 text-xs text-[var(--color-foreground)] hover:underline"
                          >
                            {task.title || task.taskId}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {rowError ? (
                      <p className="mt-1.5 text-xs text-[var(--color-destructive)]">{rowError}</p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={entry.creating || isRemoving}
                    onClick={() => void handleRemove(entry)}
                    aria-label={intl.formatMessage({ id: "common.delete" })}
                  >
                    {isRemoving ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Trash2 className="size-4" />
                    )}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
