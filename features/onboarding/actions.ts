"use server";

import { updateSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";
import { fromUnknown, ok, type ActionResult } from "@/lib/action-result";

/** Skip (or bring back) the first-run checklist on Home. */
export async function setOnboardingDismissedAction(
  dismissed: boolean,
): Promise<ActionResult<{ dismissed: boolean }>> {
  const user = await requireUser();
  try {
    await updateSettings(user.id, { onboardingDismissed: dismissed === true });
    refreshDashboard();
    return ok({ dismissed: dismissed === true });
  } catch (err) {
    return fromUnknown(err);
  }
}
