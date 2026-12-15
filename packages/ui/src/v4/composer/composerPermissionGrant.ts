import type { V4ComposerDraft } from "@/v4/composer/composerDraftStore.js";
import {
  submissionModeSchema,
  type SessionConfigState,
} from "@zcode/shared/kayingcode-protocol-v4";

/** 只消费明确审批事实；重复快照不能把用户后来改回的权限再刷成审批前的模式。 */
export function applyComposerPermissionGrant(
  draft: V4ComposerDraft,
  grant: SessionConfigState["permissionGrant"],
  grantedMode?: SessionConfigState["mode"],
): V4ComposerDraft {
  if (!grant || draft.lastPermissionGrantId === grant.interactionId) return draft;
  const mode = submissionModeSchema.safeParse(grantedMode);
  return {
    ...draft,
    mode: mode.success && mode.data !== "plan" ? mode.data : "build",
    lastPermissionGrantId: grant.interactionId,
  };
}
