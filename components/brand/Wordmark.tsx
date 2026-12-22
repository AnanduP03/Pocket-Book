import { WORDMARK_PATH, WORDMARK_VIEWBOX } from "@/lib/brand/logo";

/** "Pocketbook" drawn in the logo's Fraunces outlines, in the current text colour. Size by height. */
export function Wordmark({ className, title = "Pocketbook" }: { className?: string; title?: string }) {
  return (
    <svg viewBox={WORDMARK_VIEWBOX} className={className} fill="currentColor" role="img">
      <title>{title}</title>
      <path d={WORDMARK_PATH} />
    </svg>
  );
}
