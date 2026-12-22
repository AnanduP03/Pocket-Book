import type { OneOffKind } from "@/db/models/IncomeReceipt";

export const ONE_OFF_LABELS: Record<OneOffKind, string> = {
  bonus: "Bonus",
  freelance: "Freelance",
  interest: "Interest",
  gift: "Gift",
  refund: "Refund",
  other: "Other",
  repayment: "Money back",
};

export const ONE_OFF_ORDER: OneOffKind[] = ["bonus", "freelance", "interest", "gift", "refund", "other"];
