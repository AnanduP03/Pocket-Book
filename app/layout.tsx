import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import { Providers } from "./providers";
import { ServiceWorkerRegister } from "@/components/layout/ServiceWorkerRegister";
import { ThemeColorSync } from "@/components/layout/ThemeColorSync";
import { BASE_THEME_ID, SYSTEM_DARK_THEME_ID, findTheme } from "@/lib/theme/themes";
import "./globals.css";
import { SpeedInsights } from "@vercel/speed-insights/next";

// Headings use one cut of Fraunces, so these files hold just that cut
// (app/fonts/README.md) instead of the 120 KB variable font.
const fontDisplay = localFont({
  src: "./fonts/fraunces-560-latin.woff2",
  weight: "560",
  variable: "--font-display-latin",
  display: "swap",
  // The next font in the stack brings the fallback, or it would win over it.
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

// Accented letters in names people type. Only fetched when one shows up.
const fontDisplayExt = localFont({
  src: "./fonts/fraunces-560-latin-ext.woff2",
  weight: "560",
  variable: "--font-display-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: "Times New Roman",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Mono only shows up in <kbd> hints, the error digest and Settings → Developer,
// so don't preload it: a preload on every page competes with the CSS, the
// JS and the two fonts that paint the first screen. The @font-face stays,
// so the browser fetches it the first time mono text renders.
const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Pocketbook — Finance Tracker",
  description:
    "A calm personal finance tracker built around free cash and recurring commitments.",
  applicationName: "Pocketbook",
  // Private app: keep every page, sign-in included, out of search results.
  robots: { index: false, follow: false },
  twitter: { card: "summary_large_image" },
  appleWebApp: {
    capable: true,
    title: "Pocketbook",
    statusBarStyle: "black-translucent",
    // iOS shows a blank screen during PWA launch unless we provide a startup
    // image per device. Sizes here cover the modern iPhone fleet (12-15 Pro
    // Max, X-13 mini); older models fall back to the blank screen.
    startupImage: [
      {
        url: "/splash/1290x2796",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        url: "/splash/1179x2556",
        media:
          "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        url: "/splash/1170x2532",
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
      {
        url: "/splash/1125x2436",
        media:
          "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)",
      },
    ],
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Initial values follow the OS; ThemeColorSync rewrites them to match the
  // in-app theme once next-themes resolves it.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: findTheme(BASE_THEME_ID)!.themeColor },
    { media: "(prefers-color-scheme: dark)", color: findTheme(SYSTEM_DARK_THEME_ID)!.themeColor },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Per-request CSP nonce minted in proxy.ts; next-themes needs it for its
  // inline anti-flash script.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`antialiased ${fontDisplay.variable} ${fontDisplayExt.variable} ${fontSans.variable} ${fontMono.variable}`}
    >
      <body>
        <Providers nonce={nonce}>
          <ThemeColorSync />
          {children}
        </Providers>
        <ServiceWorkerRegister />
        <SpeedInsights />
      </body>
    </html>
  );
}
