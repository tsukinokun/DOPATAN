"use client";

import Link from "next/link";
import { t, tData } from "@/lib/i18n";
import { FAQ, FEATURES, LEVEL_NOTES, STEPS } from "@/lib/about";

function PlayButton({ testId }: { testId?: string }) {
  return (
    <Link
      href="/"
      data-testid={testId}
      className="pop-border inline-block rounded-2xl bg-yellow-300 px-8 py-3 text-center text-xl font-black transition-transform active:translate-x-1 active:translate-y-1"
    >
      {t("▶ 今すぐ遊ぶ")}
      <span className="block text-xs text-slate-600">{t("無料・登録不要")}</span>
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

export function AboutContent({ total, levels }: { total: number; levels: { score: number; words: number }[] }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8" data-testid="about">
      <header className="flex flex-col items-center gap-4 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="DOPATAN" width={280} height={80} className="w-64" />
        <h1 className="text-4xl font-black leading-tight text-white text-stroke-lg">
          {t("スワイプで")}
          <br />
          {t("TOEIC英単語")}
        </h1>
        <p className="font-black text-white text-stroke">
          {t("派手な演出で脳汁ドバドバ。")}
          <br />
          {t("90秒のゲームで、")}
          <br />
          {t("TOEIC の英単語 {total} 語を覚えよう。", { total })}
        </p>
        <PlayButton testId="about-play" />
      </header>

      <Section title={t("DOPATAN の特徴")}>
        <ul className="flex flex-col gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-3">
              <span className="text-3xl" aria-hidden>
                {f.emoji}
              </span>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-black">{tData(f.title)}</h3>
                <p className="text-sm text-slate-600">{tData(f.body)}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("収録している単語")}>
        <p className="text-sm text-slate-600">
          {t("TOEIC の目標点ごとに、全部で {TOTAL} 語。すべての単語に、発音記号と例文がついています。", { TOTAL: total })}
        </p>
        <ul className="flex flex-col gap-2">
          {levels.map((l) => (
            <li key={l.score} className="flex items-center gap-3 rounded-2xl border-2 border-slate-900 px-3 py-2">
              <span className="shrink-0 rounded-xl bg-yellow-200 px-2 py-1 font-black">{t("{score}点", { score: l.score })}</span>
              <div className="flex flex-col">
                <span className="font-black">{t("{words} 語", { words: l.words })}</span>
                <span className="text-xs text-slate-500">{tData(LEVEL_NOTES[l.score])}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">{t("スペイン語・韓国語・中国語・トルコ語・ロシア語の単語も、入門〜上級のレベル別に学べます。自分の言語が日本語以外なら、日本語の単語も学べます。")}</p>
      </Section>

      <Section title={t("遊び方")}>
        <ol className="flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pink-400 text-lg font-black text-white">
                {i + 1}
              </span>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-black">
                  {s.emoji} {tData(s.title)}
                </h3>
                <p className="text-sm text-slate-600">{tData(s.body)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("よくある質問")}>
        <dl className="flex flex-col gap-3">
          {FAQ.map((f) => (
            <div key={f.q} className="flex flex-col gap-1">
              <dt className="font-black">Q. {tData(f.q)}</dt>
              <dd className="text-sm text-slate-600">A. {tData(f.a)}</dd>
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
