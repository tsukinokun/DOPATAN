import type { Metadata } from "next";
import Link from "next/link";
import words600 from "@/data/words/600.json";
import words730 from "@/data/words/730.json";
import words860 from "@/data/words/860.json";
import words990 from "@/data/words/990.json";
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
  { score: 600, words: countWords(words600), note: "会議・メール・買い物など、まず押さえたい基本の単語" },
  { score: 730, words: countWords(words730), note: "契約・採用・物流など、ビジネスでよく出る単語" },
  { score: 860, words: countWords(words860), note: "財務・法務・交渉など、差がつく単語" },
  { score: 990, words: countWords(words990), note: "満点をねらう、むずかしい単語" },
];
const TOTAL = countWords([...words600, ...words730, ...words860, ...words990]);

const FEATURES = [
  { emoji: "👆", title: "90秒のスワイプゲーム", body: "出てきた英単語を、下の4つの意味のどれかに重ねて答えるだけ。1回90秒なので、すきま時間にサクッと遊べます。" },
  { emoji: "🔥", title: "コンボとフィーバー", body: "連続で正解するとコンボがつながり、フィーバーでスコアが大きく伸びます。派手な演出で、覚えるのが気持ちよくなります。" },
  { emoji: "🧠", title: "忘却曲線で復習", body: "覚えた単語も、忘れかけたころにもう一度出題。まちがえた単語は苦手としてまとめて復習できます。" },
  { emoji: "🎰", title: "ガチャとスキン", body: "遊んで集めたコインでガチャを回し、背景・正解エフェクト・効果音のスキンを集められます。スキンにはスコアやコインが増える効果も。" },
  { emoji: "🏆", title: "イベントとリーグ", body: "すごろく・ビンゴ・ボスバトル・スタンプラリーの週替わりイベントと、週ごとのリーグで、毎日続けたくなります。" },
  { emoji: "🤝", title: "友達といっしょに", body: "友達を招待して、記録を見せ合ったり応援したりできます。招待すると、おたがいにジェムがもらえます。" },
];

const STEPS = [
  { emoji: "🎯", title: "レベルを選ぶ", body: "TOEIC の目標点(600〜990点)とテーマを選びます。" },
  { emoji: "👆", title: "90秒で答える", body: "英単語を正しい意味に重ねて答えます。タップでも答えられます。" },
  { emoji: "🎁", title: "報酬で強くなる", body: "コインや経験値でガチャやレベルアップ。まちがえた単語は次の復習に出ます。" },
];

const FAQ = [
  { q: "無料で使えますか?", a: "はい、すべての機能を無料で使えます。" },
  { q: "登録しないと遊べませんか?", a: "登録なしですぐ遊べます。記録はまず端末に保存されます。" },
  {
    q: "スマホで使えますか?",
    a: "はい。ブラウザで開くだけで遊べます。Safari や Chrome の「ホーム画面に追加」をすると、アプリのように起動でき、通知も受け取れます。",
  },
  {
    q: "機種変更したら記録は消えますか?",
    a: "Google アカウントかメールアドレスでログインすると、記録がクラウドに保存され、別の端末やパソコンでも続きから遊べます。",
  },
  { q: "英語以外も学べますか?", a: "スペイン語・韓国語・中国語・トルコ語・ロシア語の単語も、それぞれ入門から上級までのレベル別に学べます。" },
];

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

function PlayButton({ testId }: { testId?: string }) {
  return (
    <Link
      href="/"
      data-testid={testId}
      className="pop-border inline-block rounded-2xl bg-yellow-300 px-8 py-3 text-center text-xl font-black transition-transform active:translate-x-1 active:translate-y-1"
    >
      ▶ 今すぐ遊ぶ
      <span className="block text-xs text-slate-600">無料・登録不要</span>
    </Link>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pop-border flex flex-col gap-3 rounded-3xl bg-white p-5">
      <h2 className="text-2xl font-black">{title}</h2>
      {children}
    </section>
  );
}

export default function AboutPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8" data-testid="about">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="flex flex-col items-center gap-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="DOPATAN" width={280} height={80} className="w-64" />
        <h1 className="text-4xl font-black leading-tight text-white text-stroke-lg">
          スワイプで
          <br />
          TOEIC英単語
        </h1>
        <p className="font-black text-white text-stroke">
          派手な演出で脳汁ドバドバ。
          <br />
          90秒のゲームで、
          <br />
          TOEIC の英単語 {TOTAL.toLocaleString()} 語を覚えよう。
        </p>
        <PlayButton testId="about-play" />
      </header>

      <Section title="DOPATAN の特徴">
        <ul className="flex flex-col gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="text-3xl" aria-hidden>
                {f.emoji}
              </span>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-black">{f.title}</h3>
                <p className="text-sm text-slate-600">{f.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="収録している単語">
        <p className="text-sm text-slate-600">
          TOEIC の目標点ごとに、全部で {TOTAL.toLocaleString()} 語。すべての単語に、発音記号と例文がついています。
        </p>
        <ul className="flex flex-col gap-2">
          {LEVELS.map((l) => (
            <li key={l.score} className="flex items-center gap-3 rounded-2xl border-2 border-slate-900 px-3 py-2">
              <span className="shrink-0 rounded-xl bg-yellow-200 px-2 py-1 font-black">{l.score}点</span>
              <div className="flex flex-col">
                <span className="font-black">{l.words.toLocaleString()} 語</span>
                <span className="text-xs text-slate-500">{l.note}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">スペイン語・韓国語・中国語・トルコ語・ロシア語の単語も、入門〜上級のレベル別に学べます。</p>
      </Section>

      <Section title="遊び方">
        <ol className="flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pink-400 text-lg font-black text-white">
                {i + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-black">
                  {s.emoji} {s.title}
                </h3>
                <p className="text-sm text-slate-600">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="よくある質問">
        <dl className="flex flex-col gap-3">
          {FAQ.map((f) => (
            <div key={f.q} className="flex flex-col gap-1">
              <dt className="font-black">Q. {f.q}</dt>
              <dd className="text-sm text-slate-600">A. {f.a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className="flex justify-center pb-4">
        <PlayButton />
      </div>
    </main>
  );
}
