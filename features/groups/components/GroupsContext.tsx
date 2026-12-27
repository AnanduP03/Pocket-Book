"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { GroupOption } from "../lib/options";

const GroupsContext = createContext<GroupOption[]>([]);

/** The user's groups, finished ones included, loaded once by the app shell. */
export function GroupsProvider({ groups, children }: { groups: GroupOption[]; children: ReactNode }) {
  return <GroupsContext.Provider value={groups}>{children}</GroupsContext.Provider>;
}

export function useGroups(): GroupOption[] {
  return useContext(GroupsContext);
}
