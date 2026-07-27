export type ReceivableStatus =
  | "outstanding"
  | "partial"
  | "settled"
  | "written_off";

/** Amount still expected back — never negative. */
export function outstandingPaise(
  principalPaise: number,
  recoveredPaise: number,
): number {
  return Math.max(0, principalPaise - recoveredPaise);
}

export function deriveStatus(
  principalPaise: number,
  recoveredPaise: number,
  writtenOff: boolean,
): ReceivableStatus {
  if (writtenOff) return "written_off";
  if (recoveredPaise >= principalPaise) return "settled";
  if (recoveredPaise > 0) return "partial";
  return "outstanding";
}

/** Past its expected return date and still open (not settled / written off). */
export function isOverdue(
  expectedReturnDate: Date | null,
  status: ReceivableStatus,
  now: Date = new Date(),
): boolean {
  if (!expectedReturnDate) return false;
  if (status === "settled" || status === "written_off") return false;
  return expectedReturnDate.getTime() < now.getTime();
}
