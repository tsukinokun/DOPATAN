import type { Metadata } from "next";
import { INVITE_GEMS } from "@/lib/social/rewards";

const TITLE = "DOPATAN に招待されました!";
const DESCRIPTION = `招待リンクから参加すると💎ジェム${INVITE_GEMS}個をプレゼント。スワイプで覚えるTOEIC英単語アプリ。`;

/** 招待リンクを SNS で共有したときのカード(ページはクライアントなので、ここで付ける) */
export const metadata: Metadata = {
  // 招待リンクは人ごとに違うので、検索には出さない(SNS のカードには出る)
  robots: { index: false },
  title: { absolute: TITLE },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "DOPATAN", locale: "ja_JP", title: TITLE, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function InviteLayout({ children }: { children: React.ReactNode }) {
  return children;
}
