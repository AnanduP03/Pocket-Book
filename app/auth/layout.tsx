import type { Metadata } from "next";
import { LogoMark } from "@/components/brand/LogoMark";
import { Wordmark } from "@/components/brand/Wordmark";

export const metadata: Metadata = {
  title: "Pocketbook — Sign in",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-(--bg) px-4 py-10">
      <div className="mb-6 flex items-center gap-3 text-(--text)">
        <LogoMark className="h-10 w-10" />
        <Wordmark className="h-6 w-auto" />
      </div>
      <div className="w-full max-w-sm rounded-card border border-(--border) bg-(--surface) p-6 shadow-sheet">
        {children}
      </div>
    </div>
  );
}
