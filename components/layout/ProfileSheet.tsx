"use client";

import { LogOut, Palette, Settings, Tags, User as UserIcon } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SettingsSection } from "@/features/settings/components/SettingsSection";
import {
  SettingsRow,
  settingsRowClassName,
} from "@/features/settings/components/SettingsRow";
import { AppearanceValue } from "@/features/settings/components/AppearanceValue";
import { SignOutDialog } from "./SignOutDialog";

export type ProfileSheetUser = {
  name: string;
  email: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: ProfileSheetUser | null;
};

/**
 * Mobile profile sheet. Built from the same SettingsSection / SettingsRow
 * primitives as the Settings hub; display preferences (theme, calm mode,
 * density) live on Settings → Appearance and are linked, not duplicated.
 */
export function ProfileSheet({ open, onOpenChange, user }: Props) {
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>
            <span className="font-display text-2xl tracking-tight">Profile</span>
          </SheetTitle>
        </SheetHeader>

        {user ? (
          <SettingsSection>
            <SettingsRow
              icon={<UserIcon className="h-4 w-4" />}
              label={user.name}
              description={user.email}
            />
          </SettingsSection>
        ) : null}

        <SettingsSection>
          <SettingsRow
            icon={<Palette className="h-4 w-4" />}
            label="Appearance"
            description="Theme, calm mode, density"
            value={<AppearanceValue />}
            href="/settings/appearance"
            onClick={close}
          />
          <SettingsRow
            icon={<Tags className="h-4 w-4" />}
            label="Categories"
            href="/categories"
            onClick={close}
          />
          <SettingsRow
            icon={<Settings className="h-4 w-4" />}
            label="Settings"
            href="/settings"
            onClick={close}
          />
        </SettingsSection>

        {user ? (
          <SettingsSection>
            <SignOutDialog onBeforeSignOut={close}>
              <button type="button" className={settingsRowClassName}>
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--danger)/25 text-(--danger-fg)"
                >
                  <LogOut className="h-4 w-4" />
                </span>
                <span className="flex-1 text-sm font-medium text-(--danger-fg)">
                  Sign out
                </span>
              </button>
            </SignOutDialog>
          </SettingsSection>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
