// 权限确认窗模式切换协议：目标模式选项合成、grant 模式解析与草稿权限回写。
import { describe, expect, it } from "vitest";
import {
  committedPermissionGrantMode,
  permissionGrantMode,
  PERMISSION_FULL_ACCESS_OPTION_ID,
  PERMISSION_GUARDED_OPTION_ID,
  type PendingInteraction,
  type PermissionRequestPayload,
} from "@zcode/shared/kayingcode-protocol-v4";
import { pendingPermissionToLegacyRequest } from "../src/v4/pendingInteractionAdapter.js";
import { applyComposerPermissionGrant } from "../src/v4/composer/composerPermissionGrant.js";

function permissionInteraction(
  payload: Partial<PermissionRequestPayload>,
): PendingInteraction & { payload: PermissionRequestPayload } {
  return {
    interactionId: "interaction-1",
    kind: "permission",
    payload: {
      kind: "permission",
      toolCallId: "tool-1",
      toolName: "Bash",
      summary: "run command",
      detail: { command: "ls" },
      options: [
        { optionId: "allowOnce", label: "Allow once", kind: "allowOnce" },
        { optionId: "deny", label: "Deny", kind: "deny" },
      ],
      ...payload,
    },
  } as PendingInteraction & { payload: PermissionRequestPayload };
}

describe("permission mode switch protocol", () => {
  it("maps guarded/fullAccess option IDs to grant modes and committed failures", () => {
    expect(permissionGrantMode(PERMISSION_FULL_ACCESS_OPTION_ID)).toBe("yolo");
    expect(permissionGrantMode(PERMISSION_GUARDED_OPTION_ID)).toBe("guarded");
    expect(permissionGrantMode("allowOnce")).toBeUndefined();
    expect(committedPermissionGrantMode("fault.permissionGrant.committed.guarded")).toBe(
      "guarded",
    );
    expect(committedPermissionGrantMode("fault.permissionGrant.committed.yolo")).toBe("yolo");
    expect(committedPermissionGrantMode("other")).toBeUndefined();
  });

  it("keeps advertised full access option and synthesizes one for fullAccessOnly", () => {
    const choose = pendingPermissionToLegacyRequest(
      "session-1",
      permissionInteraction({
        modeSwitch: "choose",
        fullAccessOption: {
          optionId: PERMISSION_FULL_ACCESS_OPTION_ID,
          label: "Full access",
          kind: "custom",
          response: { decision: "deny" },
        },
      }),
    );
    expect(choose.options.some((option) => option.optionId === PERMISSION_FULL_ACCESS_OPTION_ID)).toBe(
      true,
    );

    const fullAccessOnly = pendingPermissionToLegacyRequest(
      "session-1",
      permissionInteraction({ modeSwitch: "fullAccessOnly" }),
    );
    const synthetic = fullAccessOnly.options.find(
      (option) => option.optionId === PERMISSION_FULL_ACCESS_OPTION_ID,
    );
    expect(synthetic).toMatchObject({
      name: "Full access",
      kind: "custom",
      response: { decision: "deny" },
    });

    const legacy = pendingPermissionToLegacyRequest("session-1", permissionInteraction({}));
    expect(
      legacy.options.some((option) => option.optionId === PERMISSION_FULL_ACCESS_OPTION_ID),
    ).toBe(false);
  });

  it("applies granted guarded/yolo mode once per permission grant id", () => {
    const draft = { text: "", updatedAt: 0 } as never;
    const guarded = applyComposerPermissionGrant(
      draft,
      { interactionId: "grant-1" },
      "guarded",
    );
    expect(guarded.mode).toBe("guarded");
    expect(guarded.lastPermissionGrantId).toBe("grant-1");

    const repeated = applyComposerPermissionGrant(guarded, { interactionId: "grant-1" }, "yolo");
    expect(repeated).toBe(guarded);

    const yolo = applyComposerPermissionGrant(draft, { interactionId: "grant-2" }, "yolo");
    expect(yolo.mode).toBe("yolo");
    const planFallback = applyComposerPermissionGrant(draft, { interactionId: "grant-3" }, "plan");
    expect(planFallback.mode).toBe("build");
  });
});
