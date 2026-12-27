"use client";

import { useState } from "react";
import { Layers, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NavHeader } from "@/components/layout/BackLink";
import type { GroupRow } from "../queries";
import { GroupForm } from "./GroupForm";
import { GroupRows } from "./GroupRows";

type Props = { rows: GroupRow[]; currency: string; locale: string; today: Date };

export function GroupsView({ rows, currency, locale, today }: Props) {
  const [adding, setAdding] = useState(false);
  const shared = { currency, locale, today };
  const current = rows.filter((r) => r.phase !== "past" && r.phase !== "finished");
  const earlier = rows.filter((r) => r.phase === "past" || r.phase === "finished");
  const add = (
    <Button type="button" onClick={() => setAdding(true)}>
      <Plus className="h-4 w-4" aria-hidden /> New group
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/variable", label: "Spending" }}
        title="Groups"
        description="One total for everything a trip or project costs, whatever the categories."
        {...(rows.length > 0 ? { action: add } : {})}
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="No groups yet"
          description="Make one for a trip, the bike or a new flat, then pick it when you log an expense."
          action={add}
        />
      ) : null}
      {current.length > 0 ? <GroupRows rows={current} {...shared} /> : null}
      {earlier.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold text-(--muted)">Earlier</h2>
          <GroupRows rows={earlier} {...shared} />
        </section>
      ) : null}
      {adding ? <GroupForm open onOpenChange={setAdding} currency={currency} locale={locale} /> : null}
    </div>
  );
}
