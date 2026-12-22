import { ImageResponse } from "next/og";
import { BRAND_INK, BRAND_MINT, LOGO_PATH, LOGO_VIEWBOX } from "@/lib/brand/logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// iOS rounds the corners itself, so the tile is a plain square.
export default function AppleIcon() {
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
        }}
      >
        <svg width={122} height={122} viewBox={LOGO_VIEWBOX}>
          <path fill={BRAND_INK} fillRule="evenodd" d={LOGO_PATH} />
        </svg>
      </div>
    ),
    { ...size },
  );
}
