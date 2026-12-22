/**
 * The app's keyboard shortcuts: one list drives both the handler
 * (components/layout/KeyboardShortcuts) and the "?" help dialog, so the
 * help can't drift from what the keys do. Isomorphic.
 *
 * Single letters fire only when focus isn't in a text field and no
 * modifier is held, so typing and browser/OS shortcuts are untouched.
 * ⌘K / Ctrl+K is the one modifier shortcut (pages may claim it; browsers
 * don't need it for anything a page can't override).
 */

/** `g` then a letter: go to a section. */
export const GO_TO: { key: string; label: string; href: string }[] = [
  { key: "d", label: "Home", href: "/dashboard" },
  { key: "f", label: "Bills", href: "/fixed" },
  { key: "v", label: "Spending", href: "/variable" },
  { key: "m", label: "Money", href: "/money" },
  { key: "b", label: "Budgets", href: "/budgets" },
  { key: "r", label: "Reports", href: "/reports" },
  { key: "i", label: "Income", href: "/income" },
  { key: "c", label: "Categories", href: "/categories" },
  { key: "s", label: "Settings", href: "/settings" },
];

export type ShortcutHelp = { keys: string[]; label: string };

export const SHORTCUT_GROUPS: { title: string; items: ShortcutHelp[] }[] = [
  {
    title: "Anywhere",
    items: [
      { keys: ["⌘", "K"], label: "Search everything (Ctrl+K on Windows and Linux)" },
      { keys: ["/"], label: "Search this page, or everything if the page has no search" },
      { keys: ["n"], label: "Log an expense" },
      { keys: ["?"], label: "Show these shortcuts" },
      { keys: ["Esc"], label: "Close a dialog or sheet" },
    ],
  },
  {
    title: "Go to",
    items: GO_TO.map((g) => ({ keys: ["g", g.key], label: g.label })),
  },
  {
    title: "Lists",
    items: [
      { keys: ["j"], label: "Next expense on Spending" },
      { keys: ["k"], label: "Previous expense" },
      { keys: ["↵"], label: "Open the focused expense" },
    ],
  },
  {
    title: "Search results",
    items: [
      { keys: ["↑", "↓"], label: "Move through results" },
      { keys: ["↵"], label: "Open the highlighted result" },
    ],
  },
];
