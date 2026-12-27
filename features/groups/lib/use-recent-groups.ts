"use client";

import { readLocal, useLocalStorageStrings, writeLocal } from "@/lib/hooks/use-local-storage";
import { useGroups } from "../components/GroupsContext";
import { byRecentUse, pickableGroups, type GroupOption } from "./options";

/** Groups picked lately on this device, latest first, so pickers can lead with them. */
const KEY = "pocketbook:recent-groups";
const MAX = 10;

export function useRecentGroups(): string[] {
  return useLocalStorageStrings(KEY)[0];
}

export function noteGroupUse(id: string | null | undefined): void {
  if (!id) return;
  let old: unknown = [];
  try {
    old = JSON.parse(readLocal(KEY) ?? "[]");
  } catch {
    /* unreadable: start again */
  }
  const ids = Array.isArray(old) ? old.filter((x) => typeof x === "string" && x !== id) : [];
  writeLocal(KEY, JSON.stringify([id, ...ids].slice(0, MAX)));
}

/** Groups to pick from when no single day applies (several expenses, a bill). */
export function usePickableGroups(chosen: string | null | undefined): GroupOption[] {
  const recent = useRecentGroups();
  return byRecentUse(pickableGroups(useGroups(), chosen), recent);
}
