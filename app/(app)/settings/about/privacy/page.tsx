import { SettingsScreen } from "@/features/settings/components/SettingsScreen";

export default function PrivacyPolicyPage() {
  return (
    <SettingsScreen
      title="Privacy Policy"
      backHref="/settings/about"
      backLabel="About"
    >
      <div className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-4 text-sm leading-relaxed text-(--muted)">
        <p className="text-xs">Last updated 23 December 2026</p>
        <h2 className="font-semibold text-(--text)">What Pocketbook stores</h2>
        <p>
          Your name, email address and a hashed password (the password itself
          is never stored). Everything you enter: bills, spending, income,
          savings, budgets, money owed to you, categories and settings.
        </p>
        <h2 className="font-semibold text-(--text)">Where it lives</h2>
        <p>
          In a database that only your account can read. The app runs on
          Vercel and the data is kept in MongoDB Atlas. Pocketbook doesn&rsquo;t
          sell your data, show ads, or share it with anyone else.
        </p>
        <h2 className="font-semibold text-(--text)">Screenshot import</h2>
        <p>
          Payment screenshots are read on your device. The image isn&rsquo;t
          uploaded; only the entries you choose to save are.
        </p>
        <h2 className="font-semibold text-(--text)">Performance data</h2>
        <p>
          Vercel Speed Insights records how fast pages load. It doesn&rsquo;t
          include your entries or who you are.
        </p>
        <h2 className="font-semibold text-(--text)">Your copy and API tokens</h2>
        <p>
          You can download everything from Settings → Export at any time. API
          tokens you create can read or change only your own data, and you can
          revoke them in Settings → Developer.
        </p>
      </div>
    </SettingsScreen>
  );
}
