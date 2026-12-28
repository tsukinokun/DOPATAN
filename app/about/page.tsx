import type { Metadata } from "next";
import words600 from "@/data/words/600.json";
import words730 from "@/data/words/730.json";
import words860 from "@/data/words/860.json";
import words990 from "@/data/words/990.json";
import { AboutContent } from "@/components/AboutContent";
import { FAQ } from "@/lib/about";
import { SITE_URL } from "@/lib/site";

const TITLE = "DOPATANとは:スワイプで覚えるTOEIC英単語ゲーム";
const DESCRIPTION =
  "DOPATAN(ドパタン)は、英単語を4つの意味に重ねて答える90秒のゲームでTOEIC単語を覚える無料の学習アプリ。コンボやフィーバー、忘却曲線の復習、ガチャやイベントで続けられる。登録不要ですぐ遊べます。";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/about" },
  twitter: { title: TITLE, description: DESCRIPTION },
};

/** 見出し語の数(同じ単語の別の意味は1つに数える) */
const countWords = (list: readonly { word: string }[]) => new Set(list.map((w) => w.word)).size;
const LEVELS = [
  { score: 600, words: countWords(words600) },
  { score: 730, words: countWords(words730) },
  { score: 860, words: countWords(words860) },
  { score: 990, words: countWords(words990) },
];
const TOTAL = countWords([...words600, ...words730, ...words860, ...words990]);

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "DOPATAN",
    url: SITE_URL,
    description: DESCRIPTION,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    inLanguage: "ja",
    offers: { "@type": "Offer", price: "0", priceCurrency: "JPY" },
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  },
];

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {/* サーバーでは日本語で描き(検索エンジン向け)、開いた人の言語にあとで切り替える */}
      <AboutContent total={TOTAL} levels={LEVELS} />
    </>
  );
}
