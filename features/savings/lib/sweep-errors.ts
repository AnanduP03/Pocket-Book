/**
 * How the sweep / cover UI reacts to the server-computed error codes.
 * Pure so every surface (Savings banners, Home inbox) can share it.
 */
export type SweepErrorReaction = {
  message: string;
  /** "info" for benign races (already done elsewhere), else "error". */
  tone: "info" | "error";
  /** Re-fetch server data: the card is showing out-of-date numbers. */
  refresh: boolean;
  /** Hide the prompt: there is nothing left to act on. */
  dismiss: boolean;
};

export function sweepErrorReaction(error: {
  code: string;
  message: string;
}): SweepErrorReaction {
  switch (error.code) {
    case "STALE":
      return {
        message: "The numbers changed since this loaded. They're refreshed, so take another look.",
        tone: "info",
        refresh: true,
        dismiss: false,
      };
    case "ALREADY_SWEPT":
      return {
        message: "That month's surplus is already in Savings.",
        tone: "info",
        refresh: true,
        dismiss: true,
      };
    case "NOTHING_TO_SWEEP":
      return {
        message: "There's no surplus left to sweep.",
        tone: "info",
        refresh: true,
        dismiss: true,
      };
    case "NO_SHORTFALL":
      return {
        message: "There's no shortfall to cover this month.",
        tone: "info",
        refresh: true,
        dismiss: true,
      };
    default:
      return { message: error.message, tone: "error", refresh: false, dismiss: false };
  }
}
