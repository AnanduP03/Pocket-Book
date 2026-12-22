import { ImageResponse } from "next/og";
import {
  BRAND_INK,
  BRAND_MINT,
  BRAND_NIGHT,
  LOGO_PATH,
  LOGO_VIEWBOX,
  WORDMARK_PATH,
  WORDMARK_RATIO,
  WORDMARK_VIEWBOX,
} from "@/lib/brand/logo";

// The preview card shown when a Pocketbook link is shared.
export const alt = "Pocketbook: a calm personal finance tracker";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  const tile = 220;
  const word = 84;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 64,
        background: BRAND_NIGHT,
      }}
    >
      <div
        style={{
          width: tile,
          height: tile,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_MINT,
          borderRadius: Math.round(tile * 0.22),
        }}
      >
        <svg width={Math.round(tile * 0.7)} height={Math.round(tile * 0.7)} viewBox={LOGO_VIEWBOX}>
          <path fill={BRAND_INK} fillRule="evenodd" d={LOGO_PATH} />
        </svg>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <svg width={Math.round(word * WORDMARK_RATIO)} height={word} viewBox={WORDMARK_VIEWBOX}>
          <path fill="#e9efe9" d={WORDMARK_PATH} />
        </svg>
        <div style={{ display: "flex", fontSize: 34, color: "#93a198" }}>
          Know what&rsquo;s truly free to spend.
        </div>
      </div>
    </div>,
    size,
  );
}
