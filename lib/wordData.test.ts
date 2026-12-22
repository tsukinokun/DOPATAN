import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import images from "@/data/images.json";
import ruWords from "@/data/words/ru.json";
import trWords from "@/data/words/tr.json";
import { audioFileName } from "./fx/audio";
import { ALL_WORDS } from "./testWords";
import { POS_LABEL, SCORE_BANDS, THEMES, type WordSense } from "./types";

/**
 * 単語データ(data/words/*.json)の検証。単語を増やすたびにここで間違いを見つける。
 * 絵と音声は scripts/build-images.mjs と scripts/tts/generate.py で作る。
 */
const publicFile = (path: string) => existsSync(new URL(`../public/${path}`, import.meta.url));
const emojiMap = images.emoji as Record<string, string>;
const illustrations = new Set<string>(images.illustrations as string[]);

describe("word data", () => {
  it("has unique, well-formed ids", () => {
    const ids = ALL_WORDS.map((w) => w.id);
    expect(ids.length).toBe(new Set(ids).size);
    for (const w of ALL_WORDS) expect(w.id, w.word).toMatch(/^[a-z0-9-]+-\d+$/);
  });

  it("has every field filled in with valid values", () => {
    for (const w of ALL_WORDS) {
      const where = `${w.id}`;
      expect(SCORE_BANDS, where).toContain(w.band);
      expect(Object.keys(THEMES), where).toContain(w.theme);
      expect(Object.keys(POS_LABEL), where).toContain(w.pos);
      expect(w.word.trim(), where).toBe(w.word);
      expect(w.ja.length, where).toBeGreaterThan(0);
      expect(w.ipa, where).toMatch(/^\/[^/]+\/$/);
      expect(w.example.en.length, where).toBeGreaterThan(5);
      expect(w.example.ja.length, where).toBeGreaterThan(3);
      expect(Array.isArray(w.derivatives), where).toBe(true);
    }
  });

  it("uses the word in its example sentence", () => {
    for (const w of ALL_WORDS) {
      // 活用形(issued, companies など)も許すため、先頭の数文字で確かめる
      const stem = w.word.toLowerCase().replace(/é/g, "e").slice(0, Math.max(3, Math.min(5, w.word.length - 1)));
      const sentence = w.example.en.toLowerCase().replace(/é/g, "e");
      expect(sentence.includes(stem), `${w.id}: ${w.example.en}`).toBe(true);
    }
  });

  it("gives different translations to different senses of a word", () => {
    const seen = new Map<string, string>();
    for (const w of ALL_WORDS) {
      const key = `${w.word}|${w.ja}`;
      expect(seen.has(key), `${w.id} と ${seen.get(key)} が同じ訳`).toBe(false);
      seen.set(key, w.id);
    }
  });

  it("only uses synonym groups that have at least two members", () => {
    const counts = new Map<string, number>();
    for (const w of ALL_WORDS) if (w.synonymGroup) counts.set(w.synonymGroup, (counts.get(w.synonymGroup) ?? 0) + 1);
    for (const [group, n] of counts) expect(n, `類義語グループ ${group}`).toBeGreaterThanOrEqual(2);
  });

  it("has a picture for every word", () => {
    for (const w of ALL_WORDS) {
      const ok = illustrations.has(w.id) || (emojiMap[w.emoji] !== undefined && publicFile(`emoji/${emojiMap[w.emoji]}.svg`));
      expect(ok, `${w.id} の絵(${w.emoji})が無い。scripts/build-images.mjs を実行するか、illustrations に描く`).toBe(true);
    }
    for (const id of illustrations) expect(publicFile(`illustrations/${id}.svg`), id).toBe(true);
  });

  it("has pronunciation audio for every word", () => {
    for (const w of ALL_WORDS) {
      expect(publicFile(`audio/${audioFileName(w.word)}.mp3`), `${w.word} の音声が無い。scripts/tts を実行する`).toBe(true);
    }
  });
});

describe("Turkish and Russian word data", () => {
  const english = new Map(ALL_WORDS.map((w) => [w.id, w]));
  const sets = [
    // 熟語は空白・ハイフン・アポストロフィでつなぐ。トルコ語は固有名詞由来で先頭の İ を許す
    { lang: "tr", words: trWords as WordSense[], letters: /^[a-zçğıöşüâîûİ]+(?:[ '-][a-zçğıöşüâîû]+)*$/ },
    { lang: "ru", words: ruWords as WordSense[], letters: /^[а-яё]+(?:[ '-][а-яё]+)*$/ },
  ] as const;

  for (const { lang, words } of sets) {
    it(`${lang}: is split into its own four levels, in the same proportions as English`, () => {
      for (const band of SCORE_BANDS) {
        const english = ALL_WORDS.filter((w) => w.band === band).length;
        const own = words.filter((w) => w.band === band).length;
        expect(Math.abs(own - (english * words.length) / ALL_WORDS.length), `${lang} ${band}`).toBeLessThanOrEqual(1);
      }
      expect(words.every((w) => SCORE_BANDS.includes(w.band)), lang).toBe(true);
      // 英単語の点数帯を写しただけではない
      const english = new Map(ALL_WORDS.map((w) => [w.id, w.band]));
      expect(words.some((w) => w.band !== english.get(w.pictureId!)), lang).toBe(true);
    });
  }

  for (const { lang, words, letters } of sets) {
    it(`${lang}: translates every English word, borrowing its picture and theme`, () => {
      expect(words.length).toBe(ALL_WORDS.length);
      // 英語と同じく、意味の違う同じつづりは別のカードになってよい(選択肢には並べない)
      const ids = new Set<string>();
      for (const w of words) {
        expect(w.lang, w.id).toBe(lang);
        expect(w.id, w.id).toBe(`${lang}-${w.pictureId}`);
        const base = english.get(w.pictureId!);
        expect(base, w.id).toBeDefined();
        // 絵を出せる(イラストか、絵文字の画像がある)
        expect(illustrations.has(base!.id) || emojiMap[base!.emoji] !== undefined, w.id).toBe(true);
        expect(w.ja, w.id).toBe(base!.ja);
        expect(w.theme, w.id).toBe(base!.theme);
        expect(w.word, w.id).toMatch(letters);
        expect(w.example.en.length, w.id).toBeGreaterThan(0);
        expect(w.example.ja.length, w.id).toBeGreaterThan(0);
        expect(ids.has(w.id), w.id).toBe(false);
        ids.add(w.id);
      }
    });
  }

  it("ru: the stressed reading matches the word without its accent marks", () => {
    for (const w of ruWords as WordSense[]) {
      expect(w.ipa.normalize("NFD").replace(/\u0301/g, "").normalize("NFC"), w.id).toBe(w.word);
    }
  });
});
