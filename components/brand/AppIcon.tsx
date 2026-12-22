import { cn } from "@/lib/utils";
import { BRAND_INK, BRAND_MINT, LOGO_PATH, LOGO_PATH_SMALL, LOGO_VIEWBOX } from "@/lib/brand/logo";

/**
 * The app icon as it appears on the home screen: the Ink mark on a Mint tile.
 * Same colours in every theme, like the installed icon. Size it with
 * className (h-/w-); the mark fills 70% of the tile.
 */
export function AppIcon({ className, small = false }: { className?: string; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-[22%]", className)}
      style={{ backgroundColor: BRAND_MINT }}
    >
      <svg viewBox={LOGO_VIEWBOX} className="h-[70%] w-[70%]" fill={BRAND_INK}>
        <path fillRule="evenodd" d={small ? LOGO_PATH_SMALL : LOGO_PATH} />
      </svg>
    </span>
  );
}
