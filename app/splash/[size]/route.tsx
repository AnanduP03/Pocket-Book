import { ImageResponse } from "next/og";
import {
  BRAND_INK,
  BRAND_MINT,
  LOGO_PATH,
  LOGO_VIEWBOX,
  WORDMARK_PATH,
  WORDMARK_RATIO,
  WORDMARK_VIEWBOX,
} from "@/lib/brand/logo";

export const dynamic = "force-static";

const ALLOWED_SIZES = new Set([
  "1290x2796",
  "1179x2556",
  "1170x2532",
  "1125x2436",
]);

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  if (!ALLOWED_SIZES.has(size)) {
    return new Response("Unknown splash size", { status: 404 });
  }
  const [wStr, hStr] = size.split("x");
  const w = parseInt(wStr!, 10);
  const h = parseInt(hStr!, 10);
  const min = Math.min(w, h);
  const glyph = Math.round(min * 0.32);
  const radius = Math.round(glyph * 0.22);
  const wordmark = Math.round(min * 0.06);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#0f1512",
      }}
    >
      <div
        style={{
          width: glyph,
          height: glyph,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_MINT,
          borderRadius: radius,
        }}
      >
        <svg
          width={Math.round(glyph * 0.7)}
          height={Math.round(glyph * 0.7)}
          viewBox={LOGO_VIEWBOX}
        >
          <path fill={BRAND_INK} fillRule="evenodd" d={LOGO_PATH} />
        </svg>
      </div>
      <svg
        style={{ marginTop: Math.round(min * 0.06) }}
        width={Math.round(wordmark * WORDMARK_RATIO)}
        height={wordmark}
        viewBox={WORDMARK_VIEWBOX}
      >
        <path fill="#e9efe9" d={WORDMARK_PATH} />
      </svg>
    </div>,
    { width: w, height: h },
  );
}
