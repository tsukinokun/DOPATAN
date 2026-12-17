// トルコ語・ロシア語の単語データを作る: node scripts/add-lang.mjs
//
// scripts/langs/table-*.txt の1行が1語。列は「|」区切り(# で始まる行と空行は無視):
//   英単語のID  トルコ語  ロシア語(アクセント記号付き)  トルコ語の例文  ロシア語の例文  例文の和訳
//
// 絵・和訳・テーマ・レベルは元の英単語から写す。ID は「tr-budget-1」のように言語を前に付ける。
// 出力: data/words/tr.json と data/words/ru.json(何度実行しても同じ結果になる)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const english = new Map(
  ["600", "730", "860", "990"].flatMap((b) => JSON.parse(readFileSync(join(ROOT, "data", "words", `${b}.json`), "utf8"))).map((w) => [w.id, w]),
);
const LETTERS = { tr: /^[a-zçğıöşüâîû]+$/, ru: /^[а-яё]+$/ };
/** ロシア語のアクセント記号(結合用アキュート)を外す */
const plain = (s) => s.normalize("NFD").replace(/\u0301/g, "").normalize("NFC");

const dir = join(ROOT, "scripts", "langs");
const rows = readdirSync(dir)
  .filter((f) => /^table-\d+\.txt$/.test(f))
  .sort()
  .flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").map((line, i) => ({ line, where: `${f}:${i + 1}` })))
  .filter(({ line }) => line.trim() && !line.startsWith("#"));

const errors = [];
const out = { tr: [], ru: [] };
const seen = { tr: new Map(), ru: new Map(), id: new Set() };
for (const { line, where } of rows) {
  const [id, tr, ruStressed, exTr, exRu, exJa, ...rest] = line.split("|").map((c) => c.trim());
  const base = english.get(id);
  if (!base) errors.push(`${where}: 英単語の ID「${id}」がありません`);
  else if (rest.length || !exJa) errors.push(`${where}: 列の数が違います`);
  else if (seen.id.has(id)) errors.push(`${where}: ${id} が2回あります`);
  if (errors.length && !base) continue;
  seen.id.add(id);
  const ru = plain(ruStressed);
  for (const [lang, word] of [["tr", tr], ["ru", ru]]) {
    if (!LETTERS[lang].test(word)) errors.push(`${where}: ${lang}「${word}」に使えない文字があります(小文字1語)`);
    if (seen[lang].has(word)) errors.push(`${where}: ${lang}「${word}」が ${seen[lang].get(word)} と重なっています`);
    seen[lang].set(word, id);
  }
  const common = {
    pos: base.pos,
    ja: base.ja,
    band: base.band,
    theme: base.theme,
    emoji: base.emoji,
    derivatives: [],
    ...(base.synonymGroup ? { synonymGroup: base.synonymGroup } : {}),
    pictureId: id,
  };
  out.tr.push({ id: `tr-${id}`, word: tr, lang: "tr", ...common, ipa: "", example: { en: exTr, ja: exJa } });
  out.ru.push({ id: `ru-${id}`, word: ru, lang: "ru", ...common, ipa: ruStressed, example: { en: exRu, ja: exJa } });
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
for (const lang of ["tr", "ru"]) {
  const json = "[\n" + out[lang].map((w) => "  " + JSON.stringify(w)).join(",\n") + "\n]\n";
  writeFileSync(join(ROOT, "data", "words", `${lang}.json`), json);
  console.log(`${lang}: ${out[lang].length}語`);
}
