"use client";

import { Download, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Built by scripts/build-shortcut.mjs, signed with Apple's `shortcuts sign`. */
const SHORTCUT_FILE = "/shortcuts/log-payment.shortcut";

/** How to log a GPay or BHIM payment without opening the app. */
export function ShortcutSetup({ onMakeToken }: { onMakeToken: () => void }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium text-(--text)">Log payments from your iPhone</h2>
        <p className="text-sm text-(--muted)">
          Pay with GPay or BHIM, then double tap the back of your phone. Check the amount, pick a
          category, add a label if you like, and it’s logged.
        </p>
      </div>
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-sm text-(--text) marker:text-(--muted)">
        <li>
          <div className="flex flex-col items-start gap-2">
            Make a token and copy it.
            <Button type="button" variant="outline" size="sm" onClick={onMakeToken}>
              <KeyRound className="h-3.5 w-3.5" aria-hidden /> Make token
            </Button>
          </div>
        </li>
        <li>
          <div className="flex flex-col items-start gap-2">
            Add the Shortcut. Then, in the Shortcuts app, tap the three dots on Log payment and
            replace “PASTE YOUR TOKEN HERE” with your token.
            <Button asChild variant="outline" size="sm">
              <a href={SHORTCUT_FILE} download>
                <Download className="h-3.5 w-3.5" aria-hidden /> Get the Shortcut
              </a>
            </Button>
          </div>
        </li>
        <li>
          In iPhone Settings, open Accessibility, Touch, Back Tap, Double Tap, and choose Log
          payment.
        </li>
        <li>After your next payment, double tap while the paid screen is showing. Allow what it asks the first time.</li>
      </ol>
      <p className="text-xs text-(--muted)">
        Your phone reads the screenshot and sends only its text to Pocketbook, which keeps just
        what you log and who you paid, to suggest the category next time. Run it from anywhere
        else and it asks for the amount instead.
      </p>
    </section>
  );
}
