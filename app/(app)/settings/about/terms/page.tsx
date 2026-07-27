import { SettingsScreen } from "@/features/settings/components/SettingsScreen";

export default function TermsOfServicePage() {
  return (
    <SettingsScreen
      title="Terms of Service"
      backHref="/settings/about"
      backLabel="About"
    >
      <div className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-4 text-sm leading-relaxed text-(--muted)">
        <p>
          Pocketbook is provided as-is to help you track your money. You are
          responsible for the accuracy of the entries you record.
        </p>
        <p className="mt-3">
          This is placeholder copy — replace it with the finalized terms of
          service before release.
        </p>
      </div>
    </SettingsScreen>
  );
}
