import type { Metadata } from "next";

/** 個人用の画面なので、検索には出さない */
export const metadata: Metadata = { title: "チュートリアル", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
