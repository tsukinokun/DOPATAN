import type { WordSense } from "./types";

/** ふりがなを付けて出す1かたまり(ruby が無ければ、そのまま出す) */
export type RubyPart = { text: string; ruby?: string };

const KANJI = /[\u4e00-\u9fff々]/;
const RUN = /[\u4e00-\u9fff々]+|[^\u4e00-\u9fff々]+/g;

/** カタカナをひらがなにする(ーなどはそのまま) */
export const toHiragana = (s: string): string =>
  s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 見出し語と読みから、漢字の部分にだけ読みを付ける(「予約する」「よやくする」→ 予約[よやく]する)。
 * かなの部分を手がかりに読みを区切る。うまく区切れなければ、語全体に読みを付ける。
 * 漢字が無い語にはふりがなを付けない。
 */
export function furigana(word: string, reading: string): RubyPart[] {
  if (!KANJI.test(word) || !reading) return [{ text: word }];
  const runs = word.match(RUN) ?? [word];
  const pattern = runs.map((run) => (KANJI.test(run) ? "(.+?)" : escape(toHiragana(run)))).join("");
  const m = new RegExp(`^${pattern}$`).exec(toHiragana(reading));
  if (!m) return [{ text: word, ruby: reading }];
  let group = 1;
  return runs.map((run) => (KANJI.test(run) ? { text: run, ruby: m[group++] } : { text: run }));
}

/** 日本語の単語の読み(ひらがな。カタカナだけの語はカタカナ)。ほかの言語はつづりのまま */
export const kanaOf = (w: Pick<WordSense, "word" | "lang" | "ipa">): string => (w.lang === "ja" && w.ipa ? w.ipa : w.word);
