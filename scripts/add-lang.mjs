// 英語以外の単語データを作る: node scripts/add-lang.mjs
//
// 表の1行が1語。列は「|」区切り(# で始まる行と空行は無視):
//   scripts/langs/table-*.txt … 英単語のID  トルコ語  ロシア語(アクセント記号付き)  トルコ語の例文  ロシア語の例文  例文の和訳
//   scripts/langs/more-*.txt  … 英単語のID  スペイン語  その例文  韓国語  その例文  中国語(簡体字)  その例文
//   scripts/langs/ja-*.txt    … 英単語のID  日本語の見出し語  その読み(ひらがな。カタカナだけの語はカタカナ)  [その例文]
//     日本語は scripts/ja-words.py で下書きを作り、全部を目で見直して直した表。例文は4列目があればそれを使い、
//     無ければ元の英単語の例文の和訳を使う(和訳に見出し語が出てこない語だけ4列目を書く)。
//     読みは ipa 欄に入れる(カードでふりがなとして出し、つづり並べ替えでは読みのかなを並べる)。
// 例文の和訳が空欄(more-*.txt には列が無い)なら、元の英単語の例文の和訳を使う(例文は英語の例文を訳したもの)。
// 韓国語のローマ字と中国語のピンインは scripts/lang-readings.py が作る scripts/langs/readings.json から読み、
// ロシア語のアクセント付きのつづりと同じく ipa 欄に入れる(カードで単語の下に出る)。
// 同じつづりの単語が別の意味で何度出てもよい(英語と同じく、意味ごとに1枚のカード)。
//
// 絵・和訳・テーマは元の英単語から写す。レベル(band)は、その言語でのよく使われる順に分けたもの
// (scripts/lang-levels.py が作る scripts/langs/levels.json。600=入門・730=初級・860=中級・990=上級)。ID は「tr-budget-1」のように言語を前に付ける。
// 出力: data/words/{tr,ru,es,ko,zh,ja}.json(何度実行しても同じ結果になる)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const english = new Map(
  ["600", "730", "860", "990"].flatMap((b) => JSON.parse(readFileSync(join(ROOT, "data", "words", `${b}.json`), "utf8"))).map((w) => [w.id, w]),
);
// 熟語のために、空白・ハイフン・アポストロフィもつなぎに使える
const LETTERS = {
  tr: /^[a-zçğıöşüâîûİ]+(?:[ '-][a-zçğıöşüâîû]+)*$/,
  ru: /^[а-яё]+(?:[ '-][а-яё]+)*$/,
  es: /^[a-záéíóúüñ]+(?:[ '-][a-záéíóúüñ]+)*$/,
  ko: /^[\uac00-\ud7a3]+(?: [\uac00-\ud7a3]+)*$/, // ハングルの音節(数字は使わない)
  zh: /^[\u4e00-\u9fff]+$/, // 漢字だけ
  ja: /^[\u4e00-\u9fff々\u3041-\u3096\u30a1-\u30faー]+$/, // 漢字・ひらがな・カタカナ・ー・々
};
/** 日本語の読み: ひらがなだけ、またはカタカナだけ */
const JA_READING = /^(?:[\u3041-\u3096ー]+|[\u30a1-\u30faー]+)$/;
const LANGS = Object.keys(LETTERS);
/** ロシア語のアクセント記号(結合用アキュート)を外す */
const plain = (s) => s.normalize("NFD").replace(/\u0301/g, "").normalize("NFC");

const dir = join(ROOT, "scripts", "langs");
const levels = JSON.parse(readFileSync(join(dir, "levels.json"), "utf8"));
const readings = JSON.parse(readFileSync(join(dir, "readings.json"), "utf8"));
const tableRows = (pattern) =>
  readdirSync(dir)
    .filter((f) => pattern.test(f))
    .sort()
    .flatMap((f) => readFileSync(join(dir, f), "utf8").split("\n").map((line, i) => ({ line, where: `${f}:${i + 1}` })))
    .filter(({ line }) => line.trim() && !line.startsWith("#"));

const errors = [];
const out = Object.fromEntries(LANGS.map((lang) => [lang, []]));
// 新しい単語でまだレベルが無ければ、いったん英単語のレベルを使う(lang-levels.py をもう一度実行する)
const common = (lang, id, base) => ({
  pos: base.pos,
  ja: base.ja,
  band: levels[`${lang}-${id}`] ?? base.band,
  theme: base.theme,
  emoji: base.emoji,
  derivatives: [],
  ...(base.synonymGroup ? { synonymGroup: base.synonymGroup } : {}),
  pictureId: id,
});
const checkLetters = (where, lang, word) => {
  if (!LETTERS[lang].test(word)) errors.push(`${where}: ${lang}「${word}」に使えない文字があります(小文字)`);
};

const seen = { id: new Set() };
for (const { line, where } of tableRows(/^table-\d+\.txt$/)) {
  const [id, tr, ruStressed, exTr, exRu, exJa, ...rest] = line.split("|").map((c) => c.trim());
  const base = english.get(id);
  if (!base) errors.push(`${where}: 英単語の ID「${id}」がありません`);
  else if (rest.length || exRu === undefined || !exTr || !exRu) errors.push(`${where}: 列の数が違います`);
  else if (seen.id.has(id)) errors.push(`${where}: ${id} が2回あります`);
  if (!base) continue;
  seen.id.add(id);
  const ru = plain(ruStressed);
  checkLetters(where, "tr", tr);
  checkLetters(where, "ru", ru);
  const ja = exJa || base.example.ja;
  out.tr.push({ id: `tr-${id}`, word: tr, lang: "tr", ...common("tr", id, base), ipa: "", example: { en: exTr, ja } });
  out.ru.push({ id: `ru-${id}`, word: ru, lang: "ru", ...common("ru", id, base), ipa: ruStressed, example: { en: exRu, ja } });
}

const seenMore = new Set();
for (const { line, where } of tableRows(/^more-\d+\.txt$/)) {
  const [id, es, exEs, ko, exKo, zh, exZh, ...rest] = line.split("|").map((c) => c.trim());
  const base = english.get(id);
  if (!base) errors.push(`${where}: 英単語の ID「${id}」がありません`);
  else if (rest.length || [es, exEs, ko, exKo, zh, exZh].some((c) => !c)) errors.push(`${where}: 列の数が違います`);
  else if (seenMore.has(id)) errors.push(`${where}: ${id} が2回あります`);
  if (!base) continue;
  seenMore.add(id);
  const ja = base.example.ja;
  for (const [lang, word, example] of [["es", es, exEs], ["ko", ko, exKo], ["zh", zh, exZh]]) {
    checkLetters(where, lang, word);
    const ipa = lang === "es" ? "" : readings[`${lang}-${id}`];
    if (ipa === undefined) errors.push(`${where}: ${lang}-${id} の読みがありません(lang-readings.py を実行する)`);
    out[lang].push({ id: `${lang}-${id}`, word, lang, ...common(lang, id, base), ipa: ipa ?? "", example: { en: example, ja } });
  }
}

const seenJa = new Set();
for (const { line, where } of tableRows(/^ja-\d+\.txt$/)) {
  const [id, word, reading, ownExample, ...rest] = line.split("|").map((c) => c.trim());
  const base = english.get(id);
  if (!base) errors.push(`${where}: 英単語の ID「${id}」がありません`);
  else if (rest.length || !word || !reading || ownExample === "") errors.push(`${where}: 列の数が違います`);
  else if (seenJa.has(id)) errors.push(`${where}: ${id} が2回あります`);
  if (!base) continue;
  seenJa.add(id);
  checkLetters(where, "ja", word);
  if (!JA_READING.test(reading)) errors.push(`${where}: 読み「${reading}」はひらがなかカタカナだけで書きます`);
  const example = ownExample ?? base.example.ja;
  out.ja.push({ id: `ja-${id}`, word, lang: "ja", ...common("ja", id, base), ipa: reading, example: { en: example, ja: example } });
}

// 英語のデータと同じ並び(レベル順)にそろえる
const order = new Map([...english.keys()].map((id, i) => [id, i]));
for (const lang of LANGS) out[lang].sort((a, b) => order.get(a.pictureId) - order.get(b.pictureId));

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
for (const lang of LANGS) {
  const json = "[\n" + out[lang].map((w) => "  " + JSON.stringify(w)).join(",\n") + "\n]\n";
  writeFileSync(join(ROOT, "data", "words", `${lang}.json`), json);
  console.log(`${lang}: ${out[lang].length}語`);
}
