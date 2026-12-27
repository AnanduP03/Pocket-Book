import { type ReactNode, ViewTransition } from "react";
import { LogoMark } from "@/components/brand/LogoMark";
import { Wordmark } from "@/components/brand/Wordmark";
import { TabNav } from "./TabNav";
import { ThemeToggle } from "./ThemeToggle";
import { GlobalSearch } from "@/features/search/components/GlobalSearch";
import { SearchButton } from "@/features/search/components/SearchButton";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { ShortcutsButton } from "./ShortcutsButton";
import { KeyboardShortcuts } from "./KeyboardShortcuts";
import { MobileTabBar } from "./MobileTabBar";
import { OfflineBanner } from "./OfflineBanner";
import { SwUpdateToast } from "./SwUpdateToast";
import { LogQueueSync } from "./LogQueueSync";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { StatusBarShield } from "./StatusBarShield";
import { IosInstallHint } from "./IosInstallHint";
import { UserMenu } from "./UserMenu";
import { GlobalQuickLog } from "./GlobalQuickLog";
import { PreferencesRoot } from "./PreferencesRoot";
import { getCurrentUser } from "@/lib/auth/server";
import { listCategories } from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { listCards } from "@/db/repositories/cards";
import { toCardOption } from "@/features/cards/lib/view";
import { CardsProvider } from "@/features/cards/components/CardsContext";
import { listGroups } from "@/db/repositories/groups";
import { GroupsProvider } from "@/features/groups/components/GroupsContext";

export async function AppShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const [categories, settings, cards, groups] = user
    ? await Promise.all([listCategories(user.id), getSettings(user.id), listCards(user.id), listGroups(user.id)])
    : [[], null, [], []];

  const cardOptions = cards.map(toCardOption);
  const groupOptions = groups.map(({ id, name, startDate, endDate, finished }) => ({ id, name, startDate, endDate, finished }));
  return (
    <CardsProvider cards={cardOptions}>
      <GroupsProvider groups={groupOptions}>
        <div className="min-h-screen min-h-dvh overflow-x-clip bg-(--bg)">
          <PreferencesRoot />
          <ScrollToTop />
          <KeyboardShortcuts />
          {user ? <GlobalSearch /> : null}
          {user ? <ShortcutsHelp /> : null}
          <StatusBarShield />
          <OfflineBanner />
          <SwUpdateToast />
          <LogQueueSync userId={user?.id} />

          {/* Safe-area padding lives in classes (not inline style) so the lg:
              overrides below actually win on desktop. The sidebar's sticky top
              and height mirror lg:py-10 (2.5rem top + bottom = 5rem). */}
          <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 pt-[calc(var(--safe-top)+1.75rem)] pr-[max(var(--safe-right),1rem)] pb-[calc(var(--mobile-tabbar-h)+var(--safe-bottom)+1rem)] pl-[max(var(--safe-left),1rem)] lg:flex-row lg:gap-8 lg:px-8 lg:py-10">
            <aside className="hidden lg:sticky lg:top-10 lg:block lg:h-[calc(100dvh-5rem)] lg:w-60 lg:flex-shrink-0">
              <div className="flex h-full flex-col gap-6 rounded-card border border-(--border) bg-(--surface) p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-(--text)">
                    <LogoMark className="h-8 w-8" />
                    <Wordmark className="h-[18px] w-auto" />
                  </div>
                  <ThemeToggle />
                </div>
                {user ? <SearchButton variant="bar" /> : null}
                <TabNav />
                {user ? (
                  <div className="mt-auto flex flex-col gap-2">
                    <ShortcutsButton />
                    <UserMenu name={user.name} email={user.email} />
                  </div>
                ) : null}
              </div>
            </aside>
            {/* Keep content clear of the fixed quick-log button (right-8, 48px) on
                desktops too narrow for it to sit in the gutter. */}
            <main className="min-w-0 flex-1 lg:pr-16 min-[1440px]:pr-0">
              <ViewTransition
                enter={{
                  "nav-forward": "nav-forward",
                  "nav-back": "nav-back",
                  default: "none",
                }}
                exit={{
                  "nav-forward": "nav-forward",
                  "nav-back": "nav-back",
                  default: "none",
                }}
                default="none"
              >
                {children}
              </ViewTransition>
            </main>
          </div>

          <MobileTabBar />
          <IosInstallHint />

          {user && settings ? (
            <GlobalQuickLog
              categories={categories}
              defaultCurrency={settings.defaultCurrency}
              defaultLocale={settings.locale}
              presets={settings.quickPresets}
              timeZone={settings.timeZone}
              cards={cardOptions}
            />
          ) : null}
        </div>
      </GroupsProvider>
    </CardsProvider>
  );
}
