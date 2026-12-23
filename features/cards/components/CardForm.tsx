"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { archiveCardAction, createCardAction, updateCardAction } from "../actions";
import type { CardOption } from "../lib/view";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The card being edited; omitted to add one. */
  card?: CardOption | undefined;
};

const toInt = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** Add or edit a card: a name, the day its statement closes, and the days to pay. */
export function CardForm({ open, onOpenChange, card }: Props) {
  const router = useRouter();
  const [name, setName] = useState(card?.name ?? "");
  const [day, setDay] = useState(card ? String(card.statementDay) : "");
  const [dueDays, setDueDays] = useState(card ? String(card.dueDays) : "20");
  const [error, setError] = useState<{ message: string; field?: string | undefined } | undefined>();
  const [pending, startTransition] = useTransition();
  const dirty =
    name !== (card?.name ?? "") || day !== (card ? String(card.statementDay) : "") || dueDays !== (card ? String(card.dueDays) : "20");

  function run(action: () => Promise<{ ok: true } | { ok: false; error: { message: string; field?: string | undefined } } | null>, done: string) {
    setError(undefined);
    startTransition(async () => {
      const res = await action().catch(() => null);
      if (!res) {
        setError({ message: "Couldn't reach the server. Check your connection and try again." });
        return;
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(done);
      onOpenChange(false);
      router.refresh();
    });
  }

  function save() {
    const input = { name: name.trim(), statementDay: toInt(day), dueDays: toInt(dueDays) };
    run(
      () => (card ? updateCardAction(card.id, input) : createCardAction(input)),
      card ? "Card saved" : `${input.name} added`,
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={dirty && !pending}>
        <SheetHeader>
          <SheetTitle>{card ? `Edit ${card.name}` : "Add a card"}</SheetTitle>
          <SheetDescription>
            Only a name: no card numbers are stored. The statement day lets Pocketbook tell which bill each spend lands on.
          </SheetDescription>
        </SheetHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <FormField>
            <Label htmlFor="card-name">Name</Label>
            <Input
              id="card-name"
              value={name}
              maxLength={40}
              autoComplete="off"
              placeholder="Like HDFC or Axis"
              onChange={(e) => setName(e.target.value)}
              aria-invalid={error?.field === "name"}
            />
          </FormField>
          <FormField>
            <Label htmlFor="card-day">Statement day</Label>
            <Input
              id="card-day"
              inputMode="numeric"
              value={day}
              placeholder="1 to 31"
              onChange={(e) => setDay(e.target.value)}
              aria-invalid={error?.field === "statementDay"}
            />
            <FormHint>The day of the month the bill is generated. 31 means the last day of every month.</FormHint>
          </FormField>
          <FormField>
            <Label htmlFor="card-due">Days to pay</Label>
            <Input
              id="card-due"
              inputMode="numeric"
              value={dueDays}
              onChange={(e) => setDueDays(e.target.value)}
              aria-invalid={error?.field === "dueDays"}
            />
            <FormHint>From the statement to its due date. Usually 15 to 20.</FormHint>
          </FormField>
          <FormError message={error?.message} />
          <SheetFormFooter
            submitLabel={card ? "Save changes" : "Add card"}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            destructive={
              card
                ? {
                    label: "Remove card",
                    confirmTitle: `Remove ${card.name}?`,
                    confirmDescription:
                      "It won't be offered when you log or add a bill. Expenses already paid with it keep that label, and it stays on this page until what's on it is paid.",
                    confirmLabel: "Remove",
                    onConfirm: () => run(() => archiveCardAction(card.id), `${card.name} removed`),
                  }
                : null
            }
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
