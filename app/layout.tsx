import type { Metadata, Viewport } from "next";
import { M_PLUS_Rounded_1c } from "next/font/google";
import { AuthSync } from "@/components/AuthSync";
import { UiSounds } from "@/components/UiSounds";
import { ServiceWorker } from "@/components/ServiceWorker";
import { SkinApplier } from "@/components/SkinApplier";
import { SocialSync } from "@/components/social/SocialSync";
import "./globals.css";

const rounded = M_PLUS_Rounded_1c({
  variable: "--font-rounded",
  weight: ["500", "800", "900"],
  // トルコ語(latin-ext)とロシア語(cyrillic)の文字も同じ字体で出す
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
});

const TITLE = "DOPATAN | スワイプでTOEIC英単語";
const DESCRIPTION = "派手な演出で脳汁ドバドバ。スワイプで覚えるTOEIC英単語アプリ。";
/** SNS のカードの画像は絶対 URL が要る。Vercel では本番のドメインを使う */
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "https://dopatan.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  // 画像は app/opengraph-image.png(招待リンクは app/invite/[code]/opengraph-image.png)
  openGraph: { type: "website", siteName: "DOPATAN", locale: "ja_JP", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  applicationName: "DOPATAN",
  appleWebApp: { capable: true, title: "DOPATAN", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#7b2ff7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className={`${rounded.variable} antialiased`}>
      <body className="min-h-dvh">
        {children}
        <AuthSync />
        <SkinApplier />
        <SocialSync />
        <ServiceWorker />
        <UiSounds />
      </body>
    </html>
  );
}
