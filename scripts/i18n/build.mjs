// scripts/i18n/*.jsonl([日本語, en, es, ko, zh, tr, ru] の行)から lib/i18n/messages/*.json を作る。
// 使い方: node scripts/i18n/build.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const LANGS = ["en", "es", "ko", "zh", "tr", "ru"];
const dir = new URL("./", import.meta.url);
const out = Object.fromEntries(LANGS.map((l) => [l, {}]));
for (const name of readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort()) {
  readFileSync(new URL(name, dir), "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .forEach((line, i) => {
      const row = JSON.parse(line);
      if (row.length !== 7) throw new Error(`${name}:${i + 1} は7列にしてください`);
      LANGS.forEach((l, j) => (out[l][row[0]] = row[j + 1]));
    });
}
for (const l of LANGS) {
  const sorted = Object.fromEntries(Object.entries(out[l]).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(new URL(`../../lib/i18n/messages/${l}.json`, import.meta.url), JSON.stringify(sorted, null, 1) + "\n");
}
console.log(`${Object.keys(out.en).length} keys`);
