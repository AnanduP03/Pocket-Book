import { LOGO_PATH, LOGO_PATH_SMALL, LOGO_VIEWBOX } from "@/lib/brand/logo";

/** The Pocketbook mark in the current text colour. Decorative by default. */
export function LogoMark({
  className,
  small = false,
  title,
}: {
  className?: string;
  /** The small-size cut, for marks 24 px and under. */
  small?: boolean;
  title?: string;
}) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      className={className}
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <path fillRule="evenodd" d={small ? LOGO_PATH_SMALL : LOGO_PATH} />
    </svg>
  );
}
