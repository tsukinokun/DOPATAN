import { SCORE_BANDS, type Lang, type ScoreBand, type Theme, type WordSense } from "./types";

/** 単語ファイルを、使うときに読み込む(最初に表示する JavaScript を軽くするため) */
const LOADERS: Record<ScoreBand | "tr" | "ru", () => Promise<{ default: unknown }>> = {
  600: () => import("@/data/words/600.json"),
  730: () => import("@/data/words/730.json"),
  860: () => import("@/data/words/860.json"),
  990: () => import("@/data/words/990.json"),
  tr: () => import("@/data/words/tr.json"),
  ru: () => import("@/data/words/ru.json"),
};

let words: readonly WordSense[] = [];
let byLang: Record<Lang, readonly WordSense[]> = { en: [], tr: [], ru: [] };
let loading: Promise<readonly WordSense[]> | null = null;
const listeners = new Set<() => void>();

/** 単語の読み込みが終わったら呼ばれる(useSyncExternalStore 用) */
export function subscribeWords(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 全言語の単語を読み込む。何度呼んでも読み込みは1回だけ */
export function loadWords(): Promise<readonly WordSense[]> {
  loading ??= Promise.all([...SCORE_BANDS, "tr" as const, "ru" as const].map((key) => LOADERS[key]())).then((modules) => {
    words = modules.flatMap((m) => m.default as WordSense[]);
    byLang = { en: [], tr: [], ru: [] };
    for (const lang of ["en", "tr", "ru"] as const) byLang[lang] = words.filter((w) => (w.lang ?? "en") === lang);
    listeners.forEach((l) => l());
    return words;
  });
  return loading;
}

/** 読み込み済みの、その言語の単語(省略すると英語)。loadWords が終わる前は空 */
export function getWords(lang: Lang = "en"): readonly WordSense[] {
  return byLang[lang];
}

/** 読み込み済みの全言語の単語(結果画面や実績など、言語をまたいで ID から探すとき) */
export function getAllWords(): readonly WordSense[] {
  return words;
}

export function filterScope(
  all: readonly WordSense[],
  bands: readonly ScoreBand[],
  themes: readonly Theme[],
): WordSense[] {
  const scoped = all.filter(
    (w) =>
      (bands.length === 0 || bands.includes(w.band)) &&
      (themes.length === 0 || themes.includes(w.theme)),
  );
  return scoped.length > 0 ? scoped : [...all];
}

/** 今の言語と出題範囲の単語。点数帯(TOEIC)で絞れるのは英語だけ */
export function wordsInScope(
  lang: Lang,
  bands: readonly ScoreBand[],
  themes: readonly Theme[],
): WordSense[] {
  return filterScope(getWords(lang), lang === "en" ? bands : [], themes);
}
