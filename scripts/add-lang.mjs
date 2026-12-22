// トルコ語・ロシア語の単語データを作る: node scripts/add-lang.mjs
//
// scripts/langs/table-*.txt の1行が1語。列は「|」区切り(# で始まる行と空行は無視):
//   英単語のID  トルコ語  ロシア語(アクセント記号付き)  トルコ語の例文  ロシア語の例文  例文の和訳
// 例文の和訳が空欄なら、元の英単語の例文の和訳を使う(例文は英語の例文を訳したもの)。
// 同じつづりの単語が別の意味で何度出てもよい(英語と同じく、意味ごとに1枚のカード)。
//
// 絵・和訳・テーマは元の英単語から写す。レベル(band)は、その言語でのよく使われる順に分けたもの
// (scripts/lang-levels.py が作る scripts/langs/levels.json。600=入門・730=初級・860=中級・990=上級)。ID は「tr-budget-1」のように言語を前に付ける。
// 出力: data/words/tr.json と data/words/ru.json(何度実行しても同じ結果になる)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const english = new Map(
  ["600", "730", "860", "990"].flatMap((b) => JSON.parse(readFileSync(join(ROOT, "data", "words", `${b}.json`), "utf8"))).map((w) => [w.id, w]),
);
// 熟語のために、空白・ハイフン・アポストロフィもつなぎに使える
const LETTERS = { tr: /^[a-zçğıöşüâîûİ]+(?:[ '-][a-zçğıöşüâîû]+)*$/, ru: /^[а-яё]+(?:[ '-][а-яё]+)*$/ };
/** ロシア語のアクセント記号(結合用アキュート)を外す */
const plain = (s) => s.normalize("NFD").replace(/\u0301/g, "").normalize("NFC");

const dir = join(ROOT, "scripts", "langs");
const levels = JSON.parse(readFileSync(join(dir, "levels.json"), "utf8"));
const rows = readdirSync(dir)
  .filter((f) => /^table-\d+\.txt$/.test(f))
  .sort()
  .flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").map((line, i) => ({ line, where: `${f}:${i + 1}` })))
  .filter(({ line }) => line.trim() && !line.startsWith("#"));

const errors = [];
const out = { tr: [], ru: [] };
const seen = { id: new Set() };
for (const { line, where } of rows) {
  const [id, tr, ruStressed, exTr, exRu, exJa, ...rest] = line.split("|").map((c) => c.trim());
  const base = english.get(id);
  if (!base) errors.push(`${where}: 英単語の ID「${id}」がありません`);
  else if (rest.length || exRu === undefined || !exTr || !exRu) errors.push(`${where}: 列の数が違います`);
  else if (seen.id.has(id)) errors.push(`${where}: ${id} が2回あります`);
  if (!base) continue;
  seen.id.add(id);
  const ru = plain(ruStressed);
  for (const [lang, word] of [["tr", tr], ["ru", ru]]) {
    if (!LETTERS[lang].test(word)) errors.push(`${where}: ${lang}「${word}」に使えない文字があります(小文字)`);
  }
  // 新しい単語でまだレベルが無ければ、いったん英単語のレベルを使う(lang-levels.py をもう一度実行する)
  const common = (lang) => ({
    pos: base.pos,
    ja: base.ja,
    band: levels[`${lang}-${id}`] ?? base.band,
    theme: base.theme,
    emoji: base.emoji,
    derivatives: [],
    ...(base.synonymGroup ? { synonymGroup: base.synonymGroup } : {}),
    pictureId: id,
  });
  const ja = exJa || base.example.ja;
  out.tr.push({ id: `tr-${id}`, word: tr, lang: "tr", ...common("tr"), ipa: "", example: { en: exTr, ja } });
  out.ru.push({ id: `ru-${id}`, word: ru, lang: "ru", ...common("ru"), ipa: ruStressed, example: { en: exRu, ja } });
}

// 英語のデータと同じ並び(レベル順)にそろえる
const order = new Map([...english.keys()].map((id, i) => [id, i]));
for (const lang of ["tr", "ru"]) out[lang].sort((a, b) => order.get(a.pictureId) - order.get(b.pictureId));

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
for (const lang of ["tr", "ru"]) {
  const json = "[\n" + out[lang].map((w) => "  " + JSON.stringify(w)).join(",\n") + "\n]\n";
  writeFileSync(join(ROOT, "data", "words", `${lang}.json`), json);
  console.log(`${lang}: ${out[lang].length}語`);
}
