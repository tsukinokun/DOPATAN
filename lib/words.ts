import { LANGS, type Lang, type ScoreBand, type Theme, type WordSense } from "./types";

/**
 * 単語ファイルを、使うときに読み込む(最初に表示する JavaScript を軽くするため)。
 * 英語以外は1言語で 1MB を超えるので、学んでいる言語だけを読む。
 */
const LOADERS: Record<Lang, () => Promise<{ default: unknown }[]>> = {
  en: () =>
    Promise.all([
      import("@/data/words/600.json"),
      import("@/data/words/730.json"),
      import("@/data/words/860.json"),
      import("@/data/words/990.json"),
    ]),
  tr: () => Promise.all([import("@/data/words/tr.json")]),
  ru: () => Promise.all([import("@/data/words/ru.json")]),
  es: () => Promise.all([import("@/data/words/es.json")]),
  ko: () => Promise.all([import("@/data/words/ko.json")]),
  zh: () => Promise.all([import("@/data/words/zh.json")]),
};

const byLang: Partial<Record<Lang, readonly WordSense[]>> = {};
const EMPTY: readonly WordSense[] = [];
const loading: Partial<Record<Lang, Promise<readonly WordSense[]>>> = {};
let words: readonly WordSense[] = [];
const listeners = new Set<() => void>();

/** 単語の読み込みが終わったら呼ばれる(useSyncExternalStore 用) */
export function subscribeWords(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function loadOne(lang: Lang): Promise<readonly WordSense[]> {
  // 知らない言語(壊れた保存データなど)は空として扱う
  const load = LOADERS[lang] ?? (() => Promise.resolve([]));
  loading[lang] ??= load().then((modules) => {
    byLang[lang] = modules.flatMap((m) => m.default as WordSense[]);
    words = LANGS.flatMap((l) => byLang[l.value] ?? []);
    listeners.forEach((l) => l());
    return byLang[lang]!;
  });
  return loading[lang]!;
}

/**
 * 英語と、その言語の単語を読み込む(英語は練習問題などで使うので必ず読む)。
 * 何度呼んでも、言語ごとに読み込みは1回だけ。
 */
export async function loadWords(lang: Lang = "en"): Promise<readonly WordSense[]> {
  const [, own] = await Promise.all([loadOne("en"), loadOne(lang)]);
  return own;
}

/** その言語の単語を読み込み済みか */
export function isLoaded(lang: Lang = "en"): boolean {
  return byLang[lang] !== undefined;
}

/** 読み込み済みの、その言語の単語(省略すると英語)。読み込みが終わる前は空 */
export function getWords(lang: Lang = "en"): readonly WordSense[] {
  return byLang[lang] ?? EMPTY;
}

/** 読み込み済みの全言語の単語(結果画面や実績など、言語をまたいで ID から探すとき) */
export function getAllWords(): readonly WordSense[] {
  return words;
}

const OTHER_LANGS = new Set<string>(LANGS.map((l) => l.value).filter((l) => l !== "en"));

/** 単語の ID から言語を知る(英語以外は「tr-budget-1」のように言語が前に付く) */
export function langOfId(id: string): Lang {
  const prefix = id.slice(0, id.indexOf("-"));
  return OTHER_LANGS.has(prefix) ? (prefix as Lang) : "en";
}

let known: Set<string> | null = null;
let knownFor: readonly WordSense[] = [];

/**
 * 学習記録に残っている ID が、今ある単語のものか。
 * まだ読み込んでいない言語の ID は、確かめられないのであるものとみなす
 * (読み込んでいない言語のマスター数を 0 に見せないため)。
 */
export function isKnownWordId(id: string): boolean {
  if (!isLoaded(langOfId(id))) return true;
  if (knownFor !== words || !known) {
    known = new Set(words.map((w) => w.id));
    knownFor = words;
  }
  return known.has(id);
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
  return filterScope(getWords(lang), bands, themes);
}
