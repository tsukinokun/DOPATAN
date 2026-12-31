// 英語以外の単語で、例文に見出し語が出てこないものを探す: node scripts/check-examples.mjs [言語...]
//
// 活用・格変化で形が変わるので、言語ごとに語尾を外した「語幹」が例文にあるかを調べる(ゆるめに判定する)。
// 見直して「これで合っている」と分かったものは scripts/langs/example-ok.json に ID を書くと、次からは拾わない。
// lib/wordData.test.ts も同じ判定を使い、拾われる語が無いことを確かめる。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { exampleMisses } from "../lib/exampleCheck.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const ok = new Set(JSON.parse(readFileSync(join(ROOT, "scripts", "langs", "example-ok.json"), "utf8")));
const langs = process.argv.slice(2).length ? process.argv.slice(2) : ["tr", "ru", "es", "ko", "zh", "ja"];
let total = 0;
for (const lang of langs) {
  const words = JSON.parse(readFileSync(join(ROOT, "data", "words", `${lang}.json`), "utf8"));
  const misses = exampleMisses(words).filter((w) => !ok.has(w.id));
  total += misses.length;
  console.log(`# ${lang}: ${misses.length}`);
  for (const w of misses) console.log(`${w.id}\t${w.word}\t${w.ja}\t${w.example.en}`);
}
process.exitCode = total > 0 ? 1 : 0;
