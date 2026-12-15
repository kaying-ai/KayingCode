// @vitest-environment jsdom
// 完全访问确认：入口 hook 的确认/取消、作用域失效与 ConfirmDialogHost 的 yolo 风险确认呈现。
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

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

import { ConfirmDialogHost } from "@/ConfirmDialog.js";
import { useYoloModeConfirmation } from "@/hooks/useConfirmDialog.js";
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

function rerender(node: ReactNode): void {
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

function Harness({
  scope,
  mode,
  onConfirm,
}: {
  scope: string;
  mode?: string;
  onConfirm: () => void;
}) {
  const confirmMode = useYoloModeConfirmation(scope, mode);
  capturedConfirm = confirmMode;
  return createElement("button", { onClick: () => confirmMode("yolo", onConfirm) }, "switch");
}

let capturedConfirm: ((nextMode: string, apply: () => void) => void) | null = null;

describe("useYoloModeConfirmation", () => {
  it("confirms before applying yolo and applies only after confirmation", async () => {
    const applied = vi.fn();
    render(createElement(Harness, { scope: "scope-a", mode: "build", onConfirm: applied }));

    act(() => capturedConfirm!("yolo", applied));
    expect(applied).not.toHaveBeenCalled();
    expect(useConfirmDialogStore.getState().pendingRequest?.presentation).toBe("yolo-confirmation");

    await act(async () => {
      useConfirmDialogStore.getState().settleConfirmation(true);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(applied).toHaveBeenCalledTimes(1);
    expect(useConfirmDialogStore.getState().pendingRequest).toBeUndefined();
  });

  it("does not apply when cancelled and bypasses non-yolo or already-yolo modes", async () => {
    const applied = vi.fn();
    render(createElement(Harness, { scope: "scope-b", mode: "build", onConfirm: applied }));

    act(() => capturedConfirm!("yolo", applied));
    await act(async () => {
      useConfirmDialogStore.getState().settleConfirmation(false);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(applied).not.toHaveBeenCalled();

    act(() => capturedConfirm!("guarded", applied));
    expect(applied).toHaveBeenCalledTimes(1);
    expect(useConfirmDialogStore.getState().pendingRequest).toBeUndefined();

    rerender(createElement(Harness, { scope: "scope-b", mode: "yolo", onConfirm: applied }));
    act(() => capturedConfirm!("yolo", applied));
    expect(applied).toHaveBeenCalledTimes(2);
    expect(useConfirmDialogStore.getState().pendingRequest).toBeUndefined();
  });

  it("aborts a pending confirmation when scope changes and ignores duplicate triggers", async () => {
    const applied = vi.fn();
    render(createElement(Harness, { scope: "scope-c", mode: "build", onConfirm: applied }));

    act(() => capturedConfirm!("yolo", applied));
    act(() => capturedConfirm!("yolo", applied));
    expect(useConfirmDialogStore.getState().pendingRequest?.presentation).toBe("yolo-confirmation");

    rerender(createElement(Harness, { scope: "scope-d", mode: "build", onConfirm: applied }));
    expect(useConfirmDialogStore.getState().pendingRequest).toBeUndefined();
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(applied).not.toHaveBeenCalled();
  });
});

describe("ConfirmDialogHost yolo confirmation", () => {
  it("renders risks, disables confirm until acknowledged, then resolves true", async () => {
    render(createElement(ConfirmDialogHost));
    let result: Promise<boolean> | undefined;
    act(() => {
      result = useConfirmDialogStore.getState().requestConfirmation({
        title: "Enable full access?",
        presentation: "yolo-confirmation",
      });
    });

    const dialog = document.body.querySelector<HTMLElement>('[data-testid="yolo-confirmation-dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Files and folders");
    expect(dialog?.textContent).toContain("Terminal commands");
    expect(dialog?.textContent).toContain("Network and apps");

    const confirm = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="yolo-confirmation-confirm"]',
    );
    const checkbox = document.body.querySelector<HTMLButtonElement>(
      '[data-testid="yolo-confirmation-risk"]',
    );
    expect(confirm?.disabled).toBe(true);
    expect(checkbox).not.toBeNull();

    act(() => checkbox!.click());
    expect(confirm?.disabled).toBe(false);
    act(() => confirm!.click());
    await expect(result).resolves.toBe(true);
  });
});
