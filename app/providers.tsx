"use client";

import { ThemeProvider } from "next-themes";
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { useState, type ReactNode } from "react";
import { THEME_IDS } from "@/lib/theme/themes";

/**
 * Last-resort feedback for a mutation that throws (network drop, server
 * action crash) when its own options don't handle errors. Mutations that
 * toast their own failures set `onError` or `meta: { handlesErrors: true }`.
 */
function makeQueryClient(): QueryClient {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        if (mutation.options.onError) return;
        if (mutation.meta?.handlesErrors === true) return;
        const offline = typeof navigator !== "undefined" && !navigator.onLine;
        toast.error(
          offline
            ? "You're offline, so that change wasn't saved."
            : "Something went wrong. Please try again.",
        );
        if (process.env.NODE_ENV !== "production") {
          console.error("[mutation] unhandled error", error);
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function Providers({
  children,
  nonce,
}: {
  children: ReactNode;
  /** CSP nonce for next-themes' inline script (see proxy.ts). */
  nonce?: string | undefined;
}) {
  const [client] = useState(makeQueryClient);

  return (
    <ThemeProvider
      attribute="class"
      themes={THEME_IDS}
      defaultTheme="system"
      enableSystem
      {...(nonce ? { nonce } : {})}
    >
      <QueryClientProvider client={client}>
        {children}
        <Toaster
          position="bottom-right"
          // On phones sonner pins toasts to the bottom edge; lift them above
          // the tab bar + home indicator so they don't cover navigation.
          mobileOffset={{
            bottom:
              "calc(var(--mobile-tabbar-h, 56px) + var(--safe-bottom, 0px) + 0.75rem)",
          }}
          // Desktop: the quick-log button sits in this corner (48px tall,
          // 0.75rem up); stack toasts above it instead of over it.
          offset={{ bottom: "calc(48px + 1.5rem)", right: "2rem" }}
          toastOptions={{
            style: {
              background: "var(--surface)",
              color: "var(--text)",
              border: "1px solid var(--border)",
            },
            // sonner's default description grey is tuned for its own white
            // theme and fails contrast on ours; use the AA-checked token.
            classNames: { description: "!text-(--muted)" },
          }}
        />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
