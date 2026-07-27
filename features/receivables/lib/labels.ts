import type { PlainReceivable } from "@/db/repositories/receivables";

export type RType = PlainReceivable["type"];

export const TYPE_OPTIONS: RType[] = [
  "loan",
  "deposit",
  "reimbursement",
  "advance",
  "other",
];

export const TYPE_LABELS: Record<RType, string> = {
  loan: "Loan given",
  deposit: "Security deposit",
  reimbursement: "Reimbursement",
  advance: "Advance",
  other: "Other",
};

/** The label for the "counterparty" field changes by type. */
export const COUNTERPARTY_LABEL: Record<RType, string> = {
  loan: "Who",
  deposit: "Where / held by",
  reimbursement: "From",
  advance: "Paid to",
  other: "Counterparty",
};
