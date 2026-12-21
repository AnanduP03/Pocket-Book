import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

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
          background: "linear-gradient(135deg, #a6e3c4 0%, #7fd1a8 60%, #5fb98c 100%)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 112,
            fontWeight: 700,
            fontFamily: "ui-serif, Georgia, serif",
            color: "#0f1512",
            letterSpacing: -4,
            lineHeight: 1,
            paddingBottom: 8,
          }}
        >
          P
        </div>
      </div>
    ),
    { ...size },
  );
}
