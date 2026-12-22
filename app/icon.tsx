import { ImageResponse } from "next/og";
import { BRAND_INK, BRAND_MINT, LOGO_PATH, LOGO_VIEWBOX } from "@/lib/brand/logo";

export const contentType = "image/png";

export function generateImageMetadata() {
  return [
    { id: "192", size: { width: 192, height: 192 }, contentType: "image/png" },
    { id: "512", size: { width: 512, height: 512 }, contentType: "image/png" },
    // Android crops maskable icons to a circle: the mark sits inside the
    // central 80% safe zone.
    { id: "maskable", size: { width: 512, height: 512 }, contentType: "image/png" },
  ];
}

export default async function Icon({
  id,
}: {
  id: Promise<string | number>;
}) {
  const variant = String(await id);
  const px = variant === "192" ? 192 : 512;
  const mark = Math.round(px * (variant === "maskable" ? 0.56 : 0.7));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_MINT,
          borderRadius: variant === "maskable" ? 0 : Math.round(px * 0.22),
        }}
      >
        <svg width={mark} height={mark} viewBox={LOGO_VIEWBOX}>
          <path fill={BRAND_INK} fillRule="evenodd" d={LOGO_PATH} />
        </svg>
      </div>
    ),
    { width: px, height: px },
  );
}
