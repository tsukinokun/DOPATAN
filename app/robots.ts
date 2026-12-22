import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** 個人用の画面は各ページの noindex で外すので、ここでは API とログインの戻り先だけ止める */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
