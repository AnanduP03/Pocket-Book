import { SettingsScreen } from "@/features/settings/components/SettingsScreen";

export default function PrivacyPolicyPage() {
  return (
    <SettingsScreen
      title="Privacy Policy"
      backHref="/settings/about"
      backLabel="About"
    >
      <div className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-4 text-sm leading-relaxed text-(--muted)">
        <p>
          Your data stays in your account. Pocketbook stores the financial
          entries you create so it can show them back to you across devices, and
          does not sell your data.
        </p>
        <p className="mt-3">
          This is placeholder copy — replace it with the finalized privacy
          policy before release.
        </p>
      </div>
    </SettingsScreen>
  );
}
