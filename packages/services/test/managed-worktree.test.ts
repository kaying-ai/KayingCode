import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { kayingcodeProtocolMethods } from "@zcode/shared";
import { parseWorktreeListPorcelain } from "../src/git/managed-worktree/worktreeList.js";
import type { ManagedWorktreeServicePorts } from "../src/managed-worktree-tasks/ports.js";
import {
  WORKTREE_REMOVING_ERROR,
  createWorktreeRemovalGate,
} from "../src/managed-worktree-tasks/removal-gate.js";
import { checkWorktreeRemoval } from "../src/managed-worktree-tasks/removal.js";
import { createManagedWorktreeServices } from "../src/managed-worktree-tasks/service.js";
import {
  KAYINGCODE_WORKTREE_RELEASE_FAILED_CODE,
  KayingCodeWorktreeReleaseFailedError,
  isKayingCodeWorktreeReleaseFailedError,
  requestSessionReleaseUnderDirectory,
  supportsWorktreeCwd,
} from "../src/kayingcode-agent/worktreeCwdSupport.js";

const SOURCE = "/projects/repo";
const WORKTREE = join("/data", ".kayingcode", "worktrees", "3f2a", "repo");
const PROJECT_ID = "project-1";

function taskRow(taskId: string) {
  return { taskId, workspacePath: SOURCE, title: taskId, archived: false, projectId: PROJECT_ID };
}

function createHarness(
  options: {
    creating?: boolean;
    manageNotFound?: boolean;
    managedSourceRoot?: string;
    tasks?: ReturnType<typeof taskRow>[];
    terminals?: boolean;
    dirty?: boolean | null;
    cli?: { released: string[]; busy: string[] };
    cliThrows?: boolean;
  } = {},
) {
  const remove = vi.fn(async () => ({ ok: true as const }));
  const afterChange = vi.fn(async () => {});
  const releaseSessionsUnder = vi.fn(async () => {
    if (options.cliThrows) throw new Error("cli offline");
    return options.cli ?? { released: [], busy: [] };
  });
  const gate = createWorktreeRemovalGate();
  const ports: ManagedWorktreeServicePorts = {
    repository: async () => ({
      readTree: () => ({
        projects: [
          {
            id: PROJECT_ID,
            hostId: "local",
            name: "repo",
            nameOverridden: false,
            roots: [{ rootPath: SOURCE, position: 0, isPrimary: true }],
            position: 0,
            pinned: false,
            deleted: false,
            createdAt: 0,
            updatedAt: 0,
          },
        ],
        tasks: [],
      }),
      resolveSessionDirectories: () => ({
        workspacePath: SOURCE,
        additionalDirectories: [],
        projectId: PROJECT_ID,
      }),
      listTasksByWorktree: () => options.tasks ?? [],
      reserveCreatedTask: () => ({
        workspacePath: SOURCE,
        additionalDirectories: [],
        projectId: PROJECT_ID,
        taskId: "reserved",
      }),
      releaseReservedTask: () => "absent",
    }),
    git: {
      scan: async () => [],
      create: async () => ({ ok: false, error: { code: "git-failed" } }),
      remove,
      prune: async () => {},
      listStartRefs: async () => null,
      isDirty: async () => (options.dirty === undefined ? false : options.dirty),
      resolveManagedWorktree: async () =>
        options.manageNotFound
          ? null
          : { worktreeRoot: WORKTREE, sourceRoot: options.managedSourceRoot ?? SOURCE },
      resolveOrphanWorktree: async () => null,
    },
    removalGate: gate,
    runtime: {
      hasTerminalsUnder: async () => options.terminals ?? false,
      releaseSessionsUnder,
      measureDirectory: async () => ({ bytes: 0, lastModifiedAt: null }),
    },
    agent: {
      supportsWorktreeCwd: async () => true,
      sendCommand: async () => ({ commandId: "cmd", status: "accepted", revisionAtDecision: 0 }),
      queryCommandResult: async () => "unknown",
    },
    afterChange,
  };
  const { worktrees: service, inventory } = createManagedWorktreeServices(ports);
  return { service, inventory, gate, ports, remove, afterChange, releaseSessionsUnder };
}

describe("worktree removal gate", () => {
  it("holds a lease for the worktree root and all nested paths", () => {
    const gate = createWorktreeRemovalGate();
    expect(gate.isRemoving(WORKTREE)).toBe(false);
    expect(gate.acquire(WORKTREE)).toBe(true);
    expect(gate.acquire(WORKTREE)).toBe(false);
    expect(gate.isRemoving(WORKTREE)).toBe(true);
    expect(gate.isRemoving(join(WORKTREE, "src"))).toBe(true);
    expect(gate.isRemoving(join(WORKTREE, "..", "repo"))).toBe(true);
    expect(gate.isRemoving("/data/other")).toBe(false);
    gate.release(WORKTREE);
    expect(gate.isRemoving(WORKTREE)).toBe(false);
  });

  it("rejects session operations whose cwd is inside or unknown while removing", async () => {
    const gate = createWorktreeRemovalGate();
    gate.acquire(WORKTREE);
    await expect(
      gate.runSessionOperation(
        "s-in",
        async () => join(WORKTREE, "src"),
        async () => "ran",
      ),
    ).rejects.toThrow(WORKTREE_REMOVING_ERROR);
    await expect(
      gate.runSessionOperation(
        "s-unknown",
        async () => null,
        async () => "ran",
      ),
    ).rejects.toThrow(WORKTREE_REMOVING_ERROR);
    await expect(
      gate.runSessionOperation(
        "s-out",
        async () => "/projects/other",
        async () => "ran",
      ),
    ).resolves.toBe("ran");
  });

  it("skips cwd resolution when no lease is held", async () => {
    const gate = createWorktreeRemovalGate();
    const resolveCwd = vi.fn(async () => null);
    await expect(gate.runSessionOperation("s1", resolveCwd, async () => "ran")).resolves.toBe(
      "ran",
    );
    expect(resolveCwd).not.toHaveBeenCalled();
  });

  it("settle waits for in-flight session operations", async () => {
    const gate = createWorktreeRemovalGate();
    let finish!: () => void;
    const operation = gate.runSessionOperation(
      "s1",
      async () => null,
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    let settled = false;
    const settledPromise = gate.settle().then(() => {
      settled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);
    finish();
    await operation;
    await settledPromise;
    expect(settled).toBe(true);
  });
});

describe("removeWorktree", () => {
  it("rejects paths that are not managed worktrees", async () => {
    const missing = createHarness({ manageNotFound: true });
    await expect(missing.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "not-managed" },
    });
    expect(missing.remove).not.toHaveBeenCalled();
  });

  it("rejects while a concurrent removal is in flight", async () => {
    const harness = createHarness();
    harness.gate.acquire(WORKTREE);
    await expect(harness.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "worktree-in-use", detail: "removing" },
    });
    harness.gate.release(WORKTREE);
  });

  it("rejects dirty worktrees before releasing CLI sessions", async () => {
    const harness = createHarness({ dirty: true });
    await expect(harness.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "worktree-dirty" },
    });
    expect(harness.releaseSessionsUnder).not.toHaveBeenCalled();
    expect(harness.remove).not.toHaveBeenCalled();
    // 拒绝后租约必须释放，后续删除仍可取得。
    expect(harness.gate.acquire(WORKTREE)).toBe(true);
    harness.gate.release(WORKTREE);
  });

  it("treats an unreadable git status as a git failure", async () => {
    const harness = createHarness({ dirty: null });
    await expect(harness.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "git-failed" },
    });
  });

  it("rejects terminals and running CLI sessions under the worktree", async () => {
    const terminal = createHarness({ terminals: true });
    await expect(terminal.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "worktree-in-use", detail: "terminal" },
    });

    const busy = createHarness({ cli: { released: [], busy: ["s1"] } });
    await expect(busy.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: false,
      error: { code: "worktree-in-use", detail: "running" },
    });
    expect(busy.remove).not.toHaveBeenCalled();
  });

  it("refuses a forced removal that would drop unconfirmed task rows or live CLI sessions", async () => {
    const forcedTasks = createHarness({ tasks: [taskRow("t1")] });
    await expect(
      forcedTasks.inventory.removeWorktree({ path: WORKTREE, force: true }),
    ).resolves.toEqual({ ok: false, error: { code: "worktree-in-use", detail: "tasks" } });

    const forcedSessions = createHarness({ cli: { released: ["s1"], busy: [] } });
    await expect(
      forcedSessions.inventory.removeWorktree({ path: WORKTREE, force: true }),
    ).resolves.toEqual({ ok: false, error: { code: "worktree-in-use", detail: "tasks" } });
    expect(forcedSessions.remove).not.toHaveBeenCalled();
  });

  it("surfaces CLI release failures without deleting the directory", async () => {
    const harness = createHarness({ cliThrows: true });
    const result = await harness.inventory.removeWorktree({ path: WORKTREE });
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.error.code).toBe("session-close-failed");
    expect(harness.remove).not.toHaveBeenCalled();
  });

  it("removes the worktree after all checks and publishes the change", async () => {
    const harness = createHarness();
    await expect(harness.inventory.removeWorktree({ path: WORKTREE })).resolves.toEqual({
      ok: true,
    });
    expect(harness.releaseSessionsUnder).toHaveBeenCalledWith(WORKTREE);
    await vi.waitFor(() => {
      expect(harness.remove).toHaveBeenCalledWith({
        path: WORKTREE,
        expectedSourceMissing: false,
      });
      expect(harness.afterChange).toHaveBeenCalledTimes(1);
      expect(harness.gate.isRemoving(WORKTREE)).toBe(false);
    });
  });

  it("deletes after the CLI releases every resident session without reporting busy", async () => {
    const harness = createHarness({ cli: { released: ["s1", "s2"], busy: [] } });
    const check = await checkWorktreeRemoval(
      harness.ports,
      { worktreeRoot: WORKTREE, queueKey: SOURCE, sourceMissing: false, leftover: false },
      false,
    );
    expect(check).toEqual({ ok: true, releasedSessionIds: ["s1", "s2"] });
  });
});

describe("parseWorktreeListPorcelain", () => {
  it("parses NUL-separated records with branch, detached, prunable and bare markers", () => {
    const output = [
      "worktree /repo",
      "HEAD aaa",
      "branch refs/heads/main",
      "",
      "worktree /repo-wt",
      "HEAD bbb",
      "detached",
      "prunable",
      "",
      "worktree /bare",
      "bare",
      "",
    ].join("\0");
    expect(parseWorktreeListPorcelain(output)).toEqual([
      { path: "/repo", head: "aaa", branchName: "main", prunable: false, bare: false },
      { path: "/repo-wt", head: "bbb", branchName: null, prunable: true, bare: false },
      { path: "/bare", head: null, branchName: null, prunable: false, bare: true },
    ]);
  });
});

describe("worktreeCwd capability probe", () => {
  function capabilityClient(result: () => Promise<unknown>) {
    const request = vi.fn(result);
    return { client: { request } as never, request };
  }

  it("reports true only when the CLI explicitly advertises worktreeCwd", async () => {
    const { client, request } = capabilityClient(async () => ({ worktreeCwd: true }));

    await expect(supportsWorktreeCwd(client)).resolves.toBe(true);
    expect(request).toHaveBeenCalledWith(
      kayingcodeProtocolMethods.runtimeCapabilities,
      {},
      expect.anything(),
    );
  });

  it("reports false when worktreeCwd is absent, false or not a boolean", async () => {
    await expect(supportsWorktreeCwd(capabilityClient(async () => ({})).client)).resolves.toBe(
      false,
    );
    await expect(
      supportsWorktreeCwd(capabilityClient(async () => ({ worktreeCwd: false })).client),
    ).resolves.toBe(false);
    // 旧 CLI 的宽 schema 可能把字段传成字符串；只有严格 true 才放行。
    await expect(
      supportsWorktreeCwd(capabilityClient(async () => ({ worktreeCwd: "true" })).client),
    ).resolves.toBe(false);
  });

  it("probes once per physical CLI connection and reuses the result", async () => {
    const { client, request } = capabilityClient(async () => ({ worktreeCwd: true }));

    await expect(supportsWorktreeCwd(client)).resolves.toBe(true);
    await expect(supportsWorktreeCwd(client)).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("fails closed and retries after a probe error", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error("proto.methodNotFound"))
      .mockResolvedValueOnce({ worktreeCwd: true });
    const client = { request } as never;

    await expect(supportsWorktreeCwd(client)).resolves.toBe(false);
    await expect(supportsWorktreeCwd(client)).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe("session release under directory", () => {
  it("sends session/releaseUnderDirectory and returns released/busy as CLI facts", async () => {
    const request = vi.fn(async () => ({ released: ["s1", "s2"], busy: [] }));
    const client = { request } as never;

    await expect(requestSessionReleaseUnderDirectory(client, WORKTREE)).resolves.toEqual({
      released: ["s1", "s2"],
      busy: [],
    });
    expect(request).toHaveBeenCalledWith(
      kayingcodeProtocolMethods.sessionReleaseUnderDirectory,
      { directory: WORKTREE },
      expect.anything(),
    );
  });

  it("preserves the CLI busy verdict without inventing released sessions", async () => {
    const request = vi.fn(async () => ({ released: [], busy: ["s1"] }));
    const client = { request } as never;

    await expect(requestSessionReleaseUnderDirectory(client, WORKTREE)).resolves.toEqual({
      released: [],
      busy: ["s1"],
    });
  });

  it("maps transport and protocol failures to a typed release failure", async () => {
    const cause = Object.assign(new Error("method not found"), { code: -32601 });
    const request = vi.fn().mockRejectedValue(cause);
    const client = { request } as never;

    const error = await requestSessionReleaseUnderDirectory(client, WORKTREE).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(KayingCodeWorktreeReleaseFailedError);
    expect(isKayingCodeWorktreeReleaseFailedError(error)).toBe(true);
    expect((error as KayingCodeWorktreeReleaseFailedError).code).toBe(
      KAYINGCODE_WORKTREE_RELEASE_FAILED_CODE,
    );
    // 原始传输错误保留为 cause，删除流程可写日志而不解析文案。
    expect((error as KayingCodeWorktreeReleaseFailedError).cause).toBe(cause);
  });
});
