import { SettingsScreen } from "@/features/settings/components/SettingsScreen";

export default function TermsOfServicePage() {
  return (
    <SettingsScreen
      title="Terms of Service"
      backHref="/settings/about"
      backLabel="About"
    >
      <div className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-4 text-sm leading-relaxed text-(--muted)">
        <p className="text-xs">Last updated 23 December 2026</p>
        <p>
          Pocketbook helps you keep track of your own money. It works from what
          you enter, so its figures are only as accurate as your entries.
        </p>
        <p>
          It isn&rsquo;t financial, tax or investment advice. Check anything
          important with your bank statements or a qualified adviser before
          acting on it.
        </p>
        <p>
          It&rsquo;s provided as is, without guarantees that it will always be
          available or free of mistakes. Keep your own copy of anything you
          can&rsquo;t afford to lose: Settings → Export downloads all of it.
        </p>
        <p>Keep your password and API tokens private; anyone with them can see your data.</p>
      </div>
    </SettingsScreen>
  );
}
