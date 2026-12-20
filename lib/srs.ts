import { hashString, seededRng } from "./random";

/** 単語(意味)ごとの学習記録。Leitner 方式の箱で復習間隔を決める。 */
export type SenseProgress = {
  /** 出題された回数。選択肢の枚数(1枚→2枚→4枚)を決める */
  exposures: number;
  box: number;
  /** 次に復習すべき時刻(ms) */
  due: number;
  correct: number;
  wrong: number;
};

const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;

/**
 * box ごとの次回復習までの間隔。マスター(box 5 = 14日)のあとも、正解するたびに
 * 30日 → 60日 → 120日 → 240日 → 365日と伸ばす(忘れかけた頃にまた出す)。
 */
export const BOX_INTERVALS = [0, 10 * MINUTE, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 60 * DAY, 120 * DAY, 240 * DAY, 365 * DAY];
export const MASTERED_BOX = 5;
const MAX_BOX = BOX_INTERVALS.length - 1;
/** マスター以上の単語をまちがえたときに戻る box(そのプレイの出し直しで正解すれば3日後) */
const LAPSE_BOX = 2;
/** 間隔をばらつかせる幅(±)。同じ日に覚えた単語が同じ日に固まらないように */
const JITTER = 0.1;
/** ばらつかせるのはこの間隔から */
const JITTER_FROM = 3 * DAY;

/** 答え方。ヒントを見て正解したときは hinted */
export type AnswerResult = "correct" | "wrong" | "hinted";

export function newProgress(): SenseProgress {
  return { exposures: 0, box: 0, due: 0, correct: 0, wrong: 0 };
}

/** その box の次回までの間隔。jitter(0〜1、0.5 でばらつき無し)で ±10% ずらす */
export function intervalFor(box: number, jitter = 0.5): number {
  const base = BOX_INTERVALS[box];
  return base >= JITTER_FROM ? Math.round(base * (1 + (jitter * 2 - 1) * JITTER)) : base;
}

/** 単語と時刻から決まる 0〜1 の値(ばらつき用)。同じ入力なら同じ値 */
export function jitterFor(senseId: string, now: number): number {
  return seededRng(hashString(`${senseId}:${now}`))();
}

function nextBox(p: SenseProgress, result: AnswerResult, now: number): number {
  const mastered = p.box >= MASTERED_BOX;
  if (result === "wrong") return mastered ? LAPSE_BOX : 1;
  if (result === "hinted") return mastered ? p.box : 1;
  // 覚えている単語を予定日より前に答えても(同じプレイでの出し直し・練習)、間隔は伸ばさない
  if (mastered && p.due > now) return p.box;
  return Math.min(p.box + 1, MAX_BOX);
}

export function applyAnswer(
  progress: SenseProgress | undefined,
  result: AnswerResult,
  now: number,
  jitter = 0.5,
): SenseProgress {
  const p = progress ?? newProgress();
  const box = nextBox(p, result, now);
  // マスター以上で予定日より前の正解は、予定日もそのまま
  const keep = result === "correct" && box === p.box && p.box >= MASTERED_BOX && p.due > now;
  // ヒントを見た正解は、成績では今までどおり「まちがい」に数える(苦手の判定に使う)
  const correct = result === "correct";
  return {
    exposures: p.exposures + 1,
    box,
    due: keep ? p.due : now + intervalFor(box, jitter),
    correct: p.correct + (correct ? 1 : 0),
    wrong: p.wrong + (correct ? 0 : 1),
  };
}

export function isMastered(progress: SenseProgress | undefined): boolean {
  return (progress?.box ?? 0) >= MASTERED_BOX;
}

export function isDue(progress: SenseProgress | undefined, now: number): boolean {
  return progress !== undefined && progress.exposures > 0 && progress.due <= now;
}

/** マスターした単語で、復習の予定日を過ぎている(忘れかけ) */
export function isForgetting(progress: SenseProgress | undefined, now: number): boolean {
  return isMastered(progress) && isDue(progress, now);
}

/** 予定日をどれだけ過ぎたか(間隔に対する割合)。大きいほど忘れかけている */
export function overdueRatio(progress: SenseProgress, now: number): number {
  const interval = Math.max(BOX_INTERVALS[progress.box] ?? 0, 10 * MINUTE);
  return (now - progress.due) / interval;
}

/** 次の復習まであと何日か(切り上げ。過ぎていれば 0) */
export function daysUntilReview(progress: SenseProgress, now: number): number {
  return Math.max(0, Math.ceil((progress.due - now) / DAY));
}

/** 新しい単語は 1枚(紹介)→2枚→4枚 */
export function choiceCountFor(exposures: number): 1 | 2 | 4 {
  if (exposures === 0) return 1;
  if (exposures === 1) return 2;
  return 4;
}
