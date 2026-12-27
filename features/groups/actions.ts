"use server";

import { revalidatePath } from "next/cache";
import {
  createGroup,
  deleteGroup,
  listGroups,
  updateGroup,
  type PlainGroup,
} from "@/db/repositories/groups";
import { fail, fromUnknown, fromValidation, isObjectId, ok, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";
import { groupInputSchema } from "./schema";

const MAX_GROUPS = 100;

function refresh() {
  refreshDashboard();
  revalidatePath("/groups");
}

async function nameTaken(userId: string, name: string, exceptId?: string) {
  const same = name.toLocaleLowerCase();
  return (await listGroups(userId)).some((g) => g.id !== exceptId && g.name.toLocaleLowerCase() === same);
}

const TAKEN = "You already have a group with that name";

export async function createGroupAction(raw: unknown): Promise<ActionResult<PlainGroup>> {
  const user = await requireUser();
  const parsed = groupInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    if ((await listGroups(user.id)).length >= MAX_GROUPS) {
      return fail("LIMIT", `You can have up to ${MAX_GROUPS} groups.`);
    }
    if (await nameTaken(user.id, parsed.data.name)) return fail("DUPLICATE", TAKEN, "name");
    const created = await createGroup(user.id, parsed.data);
    refresh();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateGroupAction(id: string, raw: unknown): Promise<ActionResult<PlainGroup>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Group not found");
  const parsed = groupInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    if (await nameTaken(user.id, parsed.data.name, id)) return fail("DUPLICATE", TAKEN, "name");
    const updated = await updateGroup(user.id, id, parsed.data);
    if (!updated) return fail("NOT_FOUND", "Group not found");
    refresh();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Finished groups aren't offered for new expenses; their totals stay. */
export async function setGroupFinishedAction(id: string, finished: boolean): Promise<ActionResult<PlainGroup>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Group not found");
  try {
    const updated = await updateGroup(user.id, id, { finished: finished === true });
    if (!updated) return fail("NOT_FOUND", "Group not found");
    refresh();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteGroupAction(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Group not found");
  try {
    if (!(await deleteGroup(user.id, id))) return fail("NOT_FOUND", "Group not found");
    refresh();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}
