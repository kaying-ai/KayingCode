// @vitest-environment jsdom
// 权限确认窗模式切换行：默认自主模式提交 allowAndSwitchGuarded；fullAccessOnly 走完全访问确认。
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KayingCodePermissionRequest } from "@zcode/shared";

vi.mock("@/i18n/IntlProvider.js", async () => {
  const enUS = (await import("@/i18n/locales/en-US.js")).default;
  const formatMessage = (
    descriptor: { id: string },
    values?: Record<string, string | number>,
  ): string =>
    (enUS[descriptor.id] ?? descriptor.id).replace(/\{(\w+)\}/g, (_match, key: string) =>
      values?.[key] !== undefined ? String(values[key]) : `{${key}}`,
    );
  return {
    useKayingCodeIntl: () => ({
      intl: { formatMessage },
      locale: "en-US",
      localePreference: "en-US",
      setLocalePreference: () => {},
    }),
  };
});

import { PermissionDialog } from "@/PermissionDialog.js";
import { ConfirmDialogHost } from "@/ConfirmDialog.js";
import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  useConfirmDialogStore.setState({ pendingRequest: undefined });
});

function request(modeSwitch: "choose" | "fullAccessOnly"): KayingCodePermissionRequest {
  return {
    type: "permission_request",
    taskId: "session-1",
    traceId: "trace-1",
    requestId: "permission-1",
    kind: "Bash",
    title: "Bash",
    description: "Run command",
    raw: { command: "echo hi" },
    modeSwitch,
    options: [
      { optionId: "allowOnce", kind: "allow_once", name: "Allow", response: { decision: "allow" } },
      { optionId: "fullAccess", kind: "custom", name: "Full access", response: { decision: "deny" } },
      { optionId: "deny", kind: "deny", name: "Deny", response: { decision: "deny" } },
    ],
  } as KayingCodePermissionRequest;
}

describe("PermissionDialog mode switch row", () => {
  it("submits guarded grant for default target and opens yolo confirmation for fullAccessOnly", async () => {
    const onRespond = vi.fn();
    render(
      createElement(PermissionDialog, {
        request: request("choose"),
        workspacePath: "/workspace",
        permissionMode: "plan",
        modeSwitch: "choose",
        onRespond,
      }),
    );
    const switchButton = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="permission-allow-switch"]',
    );
    expect(switchButton).not.toBeNull();
    expect(document.body.querySelector('[data-testid="permission-target-picker"]')).not.toBeNull();
    expect(switchButton?.getAttribute("aria-label")).toContain("Allow and switch to Autonomous mode");

    act(() => switchButton!.click());
    expect(onRespond).toHaveBeenCalledTimes(1);
    expect(onRespond.mock.calls[0]?.[1]).toMatchObject({ optionId: "allowAndSwitchGuarded" });

    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = "";
    onRespond.mockClear();

    render(
      createElement(
        "div",
        null,
        createElement(PermissionDialog, {
          request: request("fullAccessOnly"),
          workspacePath: "/workspace",
          permissionMode: "guarded",
          modeSwitch: "fullAccessOnly",
          onRespond,
        }),
        createElement(ConfirmDialogHost),
      ),
    );
    const fullAccessButton = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="permission-allow-switch"]',
    );
    expect(fullAccessButton).not.toBeNull();
    expect(document.body.querySelector('[data-testid="permission-target-picker"]')).toBeNull();
    act(() => fullAccessButton!.click());
    expect(onRespond).not.toHaveBeenCalled();
    expect(
      document.body.querySelector('[data-testid="yolo-confirmation-dialog"]'),
    ).not.toBeNull();
  });
});
