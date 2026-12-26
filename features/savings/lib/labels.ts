import type { SavingsEntryKind } from "@/db/models/SavingsEntry";

export const KIND_LABEL: Record<SavingsEntryKind, string> = {
  manual_deposit: "Deposit",
  manual_withdrawal: "Withdrawal",
  month_surplus: "Month-end sweep",
  month_cover: "Shortfall cover",
};
