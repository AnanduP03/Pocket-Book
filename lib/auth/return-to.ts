// Home holds the headline figure (Free cash), so a fresh sign-in starts there.
const DEFAULT_RETURN_TO = "/dashboard";

export function safeReturnTo(
  raw: string | undefined | null,
  fallback: string = DEFAULT_RETURN_TO,
): string {
  if (typeof raw !== "string" || raw.length === 0) return fallback;
  if (raw.length > 512) return fallback;
  if (!raw.startsWith("/")) return fallback;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (/[\x00-\x1f]/.test(raw)) return fallback;
  return raw;
}
