import { getLocale } from "./i18n";
import { shuffle, type Rng } from "./random";
import type { WordSense } from "./types";
import { meaningOf } from "./words";

/**
 * 意味を部分に分ける。括弧の中を除き「・、,;/」で区切り、語尾の「する・な・の」などを外した2文字以上のもの。
 * 「議題・予定表」→ {議題, 予定表}、「顧客(全体)」→ {顧客}
 */
export function meaningParts(text: string): Set<string> {
  return new Set(
    text
      .replace(/[(（][^)）]*[)）]/g, "")
      .split(/[・、,，;；/／]/)
      .map((p) => p.trim().replace(/(する|な|の|に)$/, "").toLowerCase())
      .filter((p) => p.length >= 2),
  );
}

function shareMeaning(a: string, b: string): boolean {
  if (a === b) return true;
  const pa = meaningParts(a);
  for (const p of meaningParts(b)) if (pa.has(p)) return true;
  return false;
}

/**
 * 意味が同じ(一部でも重なる)か。和訳の部分が1つでも同じなら同じ意味とみなす。
 * 自分の言語が日本語以外なら、その言語での意味も比べる。
 * 選択肢に並べない(conflicts)ほか、もし並んでしまってこちらを選んでも正解にする
 */
export function sameMeaning(a: WordSense, b: WordSense): boolean {
  if (a.id === b.id || shareMeaning(a.ja, b.ja)) return true;
  return getLocale() !== "ja" && shareMeaning(meaningOf(a), meaningOf(b));
}

/**
 * 選んだ選択肢を正解とするか。正解の単語そのものか、正解と意味が同じ(一部でも重なる)単語なら正解。
 * 意味が重なる単語は選択肢に並べないが、並んでしまったときにバツにしないための念のため。
 */
export function answersTarget(options: readonly WordSense[], chosenId: string, target: WordSense): boolean {
  if (chosenId === target.id) return true;
  const chosen = options.find((o) => o.id === chosenId);
  return chosen !== undefined && sameMeaning(chosen, target);
}

/**
 * 同じ問題の選択肢に並べてはいけない組み合わせか。
 * 多義語の別の意味・類義語・意味の一部が同じもの・同じ絵は、どれが正解か曖昧になるので並べない。
 */
export function conflicts(a: WordSense, b: WordSense): boolean {
  return (
    a.word === b.word ||
    (a.synonymGroup !== undefined && a.synonymGroup === b.synonymGroup) ||
    // 意味の一部が同じもの(「議題・予定表」と「話題・議題」など)。自分の言語での意味も比べる
    sameMeaning(a, b) ||
    a.emoji === b.emoji
  );
}

/**
 * 正解 target に対するハズレ選択肢を count 個選ぶ。
 * 選ばれた選択肢同士も互いに conflicts しない。品詞が同じものを優先して紛らわしくする。
 */
export function pickDistractors(
  target: WordSense,
  pool: readonly WordSense[],
  count: number,
  rng: Rng,
): WordSense[] {
  const candidates = shuffle(pool, rng).sort(
    (a, b) => Number(b.pos === target.pos) - Number(a.pos === target.pos),
  );
  const chosen: WordSense[] = [];
  for (const candidate of candidates) {
    if (chosen.length >= count) break;
    if ([target, ...chosen].some((s) => conflicts(s, candidate))) continue;
    chosen.push(candidate);
  }
  return chosen;
}
