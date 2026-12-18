import { type ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { requireUser } from "@/lib/auth/server";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // Defence in depth: the proxy only checks the JWT signature at the edge.
  // This verifies the session against the DB (user exists, session version
  // current) so authenticated pages never rely on the proxy alone.
  await requireUser();
  return <AppShell>{children}</AppShell>;
}
