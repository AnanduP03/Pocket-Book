"use client";

import { useState } from "react";
import { User as UserIcon } from "lucide-react";
import { ProfileSheet, type ProfileSheetUser } from "./ProfileSheet";

/** Round profile button that opens the profile sheet (settings, categories,
 *  appearance, sign out). Shown in the header of Home and Money. */
export function ProfileMenuTrigger({ user }: { user: ProfileSheetUser }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Profile and settings"
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-(--surface-2) text-(--text) transition-colors hover:bg-(--border) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
      >
        <UserIcon className="h-5 w-5" aria-hidden />
      </button>
      <ProfileSheet open={open} onOpenChange={setOpen} user={user} />
    </>
  );
}
