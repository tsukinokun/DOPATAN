import type { Metadata } from "next";

export const metadata: Metadata = { title: "スキン図鑑" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
