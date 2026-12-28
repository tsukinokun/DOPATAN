import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extract, placeholders } from "./extract";
import en from "./messages/en.json";
import es from "./messages/es.json";
import ko from "./messages/ko.json";
import ru from "./messages/ru.json";
import tr from "./messages/tr.json";
import zh from "./messages/zh.json";

const ROOT = new URL("../../", import.meta.url).pathname;
const DICTS = { en, es, ko, zh, tr, ru } as Record<string, Record<string, string>>;
const { keys, problems } = extract(ROOT);

describe("i18n dictionaries", () => {
  it("has no Japanese text left outside t() / ja()", () => {
    expect(problems.map((p) => `${p.file}:${p.line} ${p.text}`)).toEqual([]);
  });

  for (const [lang, dict] of Object.entries(DICTS)) {
    it(`${lang} translates every key, with the same {placeholders}`, () => {
      const missing = [...keys.keys()].filter((k) => !(k in dict));
      expect(missing).toEqual([]);
      const wrong = Object.entries(dict).filter(([k, v]) => placeholders(k).join() !== placeholders(v).join());
      expect(wrong).toEqual([]);
    });

    it(`${lang} has no stale keys and no Japanese left in the translations`, () => {
      expect(Object.keys(dict).filter((k) => !keys.has(k))).toEqual([]);
      // 中国語は漢字を使うので、かなだけ確かめる
      const kana = /[\u3040-\u30ff]/;
      expect(Object.entries(dict).filter(([, v]) => kana.test(v)).map(([k]) => k)).toEqual([]);
    });
  }

  it("is generated from scripts/i18n (run node scripts/i18n/build.mjs)", () => {
    const rows = readFileSync(new URL("../../scripts/i18n/01-account-profile.jsonl", import.meta.url), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as string[]);
    for (const row of rows) expect(en[row[0] as keyof typeof en]).toBe(row[1]);
  });
});
