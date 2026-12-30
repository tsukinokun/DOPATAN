import { hashString, seededRng, shuffle } from "./random";
import { sameMeaning } from "./distractors";
import type { Question } from "./session";

/** 答えずにこの時間がたつごとに、ヒントが1段階進む */
export const HINT_STEP_MS = 3000;

/** 答えるまでに使ったヒント */
export type HintUse = { used: number; max: number };

/** ヒントを使ったときの点の倍率:0回=そのまま、1回=半分…、最後(正解だけ)まで=1割 */
export function hintMultiplier(hints: number, max: number): number {
  if (hints <= 0) return 1;
  if (hints >= max) return 0.1;
  return Math.max(0.1, 0.5 ** hints);
}

/** 選択肢の問題のヒントの段階数。紹介はなし。リスニングは最初に和訳を出すので1つ多い */
export function maxHints(question: Question): number {
  if (question.isIntro || question.mode === "spelling") return 0;
  const wrong = question.options.length - 1;
  return question.mode === "listening" ? wrong + 1 : wrong;
}

/** ハズレを消す順番(同じ問題なら毎回同じ)。正解と意味が同じ選択肢は正解扱いなので消さない */
export function hintOrder(question: Question): string[] {
  const wrong = question.options.filter((o) => !sameMeaning(o, question.target)).map((o) => o.id);
  return shuffle(wrong, seededRng(hashString(`${question.step}:${question.target.id}`)));
}

/** その段階で消えているハズレ */
export function hiddenOptions(question: Question, level: number): Set<string> {
  const removed = question.mode === "listening" ? level - 1 : level;
  return new Set(hintOrder(question).slice(0, Math.max(0, removed)));
}
