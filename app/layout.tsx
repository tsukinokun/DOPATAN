import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/site";
import type { Metadata, Viewport } from "next";
import { M_PLUS_Rounded_1c } from "next/font/google";
import { AuthSync } from "@/components/AuthSync";
import { LocaleRoot } from "@/components/LocaleRoot";
import { UiSounds } from "@/components/UiSounds";
import { ServiceWorker } from "@/components/ServiceWorker";
import { SkinApplier } from "@/components/SkinApplier";
import { SocialSync } from "@/components/social/SocialSync";
import "./globals.css";

const rounded = M_PLUS_Rounded_1c({
  variable: "--font-rounded",
  weight: ["500", "800", "900"],
  // トルコ語・スペイン語(latin-ext)とロシア語(cyrillic)の文字も同じ字体で出す。
  // ハングルと、日本語に無い簡体字は端末の字体で出る
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
});

const TITLE = SITE_TITLE;
const DESCRIPTION = SITE_DESCRIPTION;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // ページごとのタイトルは各ルートの layout.tsx で付ける(「単語帳 | DOPATAN」)
  title: { default: TITLE, template: "%s | DOPATAN" },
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
        {/* 画面の言語を変えると描き直すのは画面だけ(同期や通知の見張りは続ける) */}
        <LocaleRoot>{children}</LocaleRoot>
        <AuthSync />
        <SkinApplier />
        <SocialSync />
        <ServiceWorker />
        <UiSounds />
      </body>
    </html>
  );
}
