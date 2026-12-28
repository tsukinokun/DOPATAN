import { getLocale, tData } from "./i18n";
import { LANGS, langInfo, type BaseLang, type Lang, type ScoreBand, type Theme, type WordSense } from "./types";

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
  ja: () => Promise.all([import("@/data/words/ja.json")]),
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

/** 自分の言語の単語(意味と例文の訳に使う)を読み込む。日本語は単語データにあるので読まない */
export async function loadBaseWords(base: BaseLang): Promise<void> {
  if (base !== "ja") await loadOne(base);
}

/** 自分の言語の単語を読み込み済みか */
export const isBaseLoaded = (base: BaseLang): boolean => base === "ja" || isLoaded(base);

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

let index: Map<string, WordSense> | null = null;
let indexFor: readonly WordSense[] = [];

/** 読み込み済みの単語を ID から探す */
export function wordById(id: string): WordSense | undefined {
  if (indexFor !== words || !index) {
    index = new Map(words.map((w) => [w.id, w]));
    indexFor = words;
  }
  return index.get(id);
}

/** 単語の意味の ID(英語以外の単語は、元の英単語の ID) */
export const conceptOf = (w: WordSense): string => w.pictureId ?? w.id;

/** 同じ意味の、ほかの言語の単語(その言語を読み込んでいなければ undefined) */
export function counterpart(w: WordSense, lang: Lang): WordSense | undefined {
  const concept = conceptOf(w);
  return wordById(lang === "en" ? concept : `${lang}-${concept}`);
}

/**
 * 単語の意味を、自分の言語で(省略すると今の画面の言語)。
 * 日本語なら和訳、ほかの言語なら同じ意味のその言語の単語。
 */
export function meaningOf(w: WordSense, base: BaseLang = getLocale()): string {
  if (base === "ja") return w.ja;
  return counterpart(w, base)?.word ?? w.ja;
}

/**
 * 例文と、その自分の言語での訳。
 * 例文はどの言語の単語も example.en に入っている(英語以外の単語は、その言語の例文)
 */
export function exampleOf(w: WordSense, base: BaseLang = getLocale()): { text: string; translation: string } {
  if (base === "ja") return { text: w.example.en, translation: w.example.ja };
  return { text: w.example.en, translation: counterpart(w, base)?.example.en ?? w.example.ja };
}

/** 言語の名前(日本語。画面に出すときは tData() か t() の値で訳す) */
export function langName(lang: BaseLang): string {
  return lang === "ja" ? "日本語" : langInfo(lang).label;
}

/** 自分の言語の名前(日本語。t() の値に渡すと訳される) */
export const baseLabel = (base: BaseLang = getLocale()): string => langName(base);

let englishByWord: Map<string, WordSense> | null = null;

/**
 * 派生語(「meet (動) 会う」)を自分の言語で。日本語ならそのまま。
 * ほかの言語では、派生語が英単語の一覧にあればその意味を、無ければ品詞だけを添える
 */
export function derivativeOf(text: string, base: BaseLang = getLocale()): { word: string; pos: string; meaning: string } {
  const m = text.match(/^(.+?) \((.)\) (.+)$/);
  if (!m) return { word: text, pos: "", meaning: "" };
  const [, word, pos, jaMeaning] = m;
  if (base === "ja") return { word, pos, meaning: jaMeaning };
  // 自分の言語が英語なら、英単語そのものが分かるので意味は添えない
  if (base === "en") return { word, pos, meaning: "" };
  if (!englishByWord || englishByWord.size === 0) {
    englishByWord = new Map(getWords("en").map((w) => [w.word, w] as const).reverse());
  }
  const sense = englishByWord.get(word);
  return { word, pos, meaning: sense ? meaningOf(sense, base) : "" };
}

/** 派生語の1行(「meet (動) 会う」「meet (v) reunirse」) */
export function derivativeLabel(text: string, base: BaseLang = getLocale()): string {
  const d = derivativeOf(text, base);
  if (!d.pos) return text;
  return `${d.word} (${tData(d.pos)})${d.meaning ? ` ${d.meaning}` : ""}`;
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
