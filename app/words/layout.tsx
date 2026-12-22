import type { Metadata } from "next";

export const metadata: Metadata = { title: "単語帳" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
