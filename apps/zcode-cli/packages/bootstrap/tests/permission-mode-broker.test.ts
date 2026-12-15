import { describe, expect, it, vi } from "vitest";
import { createProtocolInteractionBroker } from "../src/kayingcode-protocol/interaction-broker.js";
import { V4InteractionRegistry } from "../src/kayingcode-protocol-v4/interaction-registry.js";
import type { KayingCodeProtocolAgentServerContext } from "../src/kayingcode-protocol/server-types.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function fixture(approvalMode?: "user-once") {
  const registry = new V4InteractionRegistry();
  const grant = vi.fn(async () => "event");
  const commit = deferred<void>();
  const legacy = deferred<unknown>();
  const waitForPermissionGrantCommit = vi.fn(() => commit.promise);
  const requestClient = vi.fn((_method, _params, _schema, options) => {
    options.signal.addEventListener("abort", () => legacy.reject(new Error("aborted")), {
      once: true,
    });
    return legacy.promise;
  });
  const context = {
    deps: { sessionStore: { commitPermissionFullAccess: vi.fn() } },
    sessions: new Map([["s", { app: { runtime: { grantPermissionMode: grant } } }]]),
    v4Interactions: registry,
    requestClient,
    v4Gateway: { waitForPermissionGrantCommit },
  } as unknown as KayingCodeProtocolAgentServerContext;
  const broker = createProtocolInteractionBroker(context);
  const request = {
    requestId: "p",
    sessionId: "s",
    toolName: "Bash",
    toolCallId: "t",
    input: { command: "ping example.com" },
    reason: "approval",
    requestedAt: new Date(),
    ...(approvalMode ? { approvalMode, mode: "guarded" } : {}),
  } as never;
  const claimResponse = vi.fn(() => true);
  const signal = new AbortController();
  const pending = broker.requestPermission(request, { signal: signal.signal, claimResponse });
  return { registry, grant, commit, waitForPermissionGrantCommit, claimResponse, pending, signal };
}

describe("审批权限模式编排", () => {
  it("user-once 只能显式切到 yolo，不能伪造切到 guarded", async () => {
    const f = fixture("user-once");
    await f.pending.registered;
    await expect(f.registry.resolvePermissionMode("p", "s", "guarded")).rejects.toThrow();
    expect(f.grant).not.toHaveBeenCalled();
    f.commit.resolve();
    await f.registry.resolvePermissionMode("p", "s", "yolo");
    expect(await f.pending).toMatchObject({ decision: "allow" });
    expect(f.grant).toHaveBeenCalledExactlyOnceWith("p", "yolo", f.signal.signal);
  });

  it("guarded 授权把所选模式传给 runtime 并等待投影提交", async () => {
    const f = fixture();
    const response = f.registry.resolvePermissionMode("p", "s", "guarded");
    await vi.waitFor(() => expect(f.waitForPermissionGrantCommit).toHaveBeenCalled());
    expect(f.grant).toHaveBeenCalledExactlyOnceWith("p", "guarded", f.signal.signal);
    f.commit.resolve();
    await response;
    expect(await f.pending).toMatchObject({ decision: "allow" });
  });
});
