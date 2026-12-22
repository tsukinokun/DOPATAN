/** サイトの URL(SNS のカードや sitemap で絶対 URL が要る)。Vercel では本番のドメインを使う */
export const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "https://dopatan.vercel.app";

export const SITE_TITLE = "DOPATAN | スワイプでTOEIC英単語";
export const SITE_DESCRIPTION = "派手な演出で脳汁ドバドバ。スワイプで覚えるTOEIC英単語アプリ。";
