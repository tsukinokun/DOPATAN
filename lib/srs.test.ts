import { describe, expect, it } from "vitest";
import { seededRng } from "./random";
import { SessionEngine, type Question } from "./session";
import {
  applyAnswer,
  BOX_INTERVALS,
  DAY,
  daysUntilReview,
  intervalFor,
  isForgetting,
  isMastered,
  jitterFor,
  MASTERED_BOX,
  overdueRatio,
  type SenseProgress,
} from "./srs";
import { ALL_WORDS as WORDS } from "./testWords";

const at = (box: number, due: number, extra: Partial<SenseProgress> = {}): SenseProgress => ({
  exposures: 10,
  box,
  due,
  correct: 10,
  wrong: 0,
  ...extra,
});

/** 予定日ちょうどに正解し続けたときの間隔(日) */
function intervalsWhenAlwaysOnTime(from: SenseProgress, times: number): number[] {
  let p = from;
  const days: number[] = [];
  for (let i = 0; i < times; i++) {
    const now = p.due;
    p = applyAnswer(p, "correct", now);
    days.push(Math.round((p.due - now) / DAY));
  }
  return days;
}

describe("review intervals after mastery", () => {
  it("keeps growing up to a year instead of stopping at 30 days", () => {
    expect(intervalsWhenAlwaysOnTime(at(MASTERED_BOX - 1, 0), 8)).toEqual([14, 30, 60, 120, 240, 365, 365, 365]);
  });

  it("spreads long intervals by up to 10% so words learned together do not pile up", () => {
    expect(intervalFor(7, 0)).toBe(54 * DAY);
    expect(intervalFor(7, 1)).toBe(66 * DAY);
    expect(intervalFor(7, 0.5)).toBe(60 * DAY);
    // 短い間隔はずらさない
    expect(intervalFor(2, 0)).toBe(DAY);
    // 単語と時刻が同じなら同じ値
    expect(jitterFor("budget-1", 123)).toBe(jitterFor("budget-1", 123));
    expect(jitterFor("budget-1", 123)).not.toBe(jitterFor("budget-2", 123));
  });

  it("does not stretch the interval when a mastered word is answered before it is due", () => {
    const p = at(7, 50 * DAY);
    const early = applyAnswer(p, "correct", 10 * DAY);
    expect(early.box).toBe(7);
    expect(early.due).toBe(50 * DAY);
  });
});

describe("lapses", () => {
  it("drops a forgotten mastered word only a little: 3 days after the retry in the same play", () => {
    const now = 100 * DAY;
    const lapsed = applyAnswer(at(8, now - DAY), "wrong", now);
    expect(lapsed.box).toBe(2);
    expect(isMastered(lapsed)).toBe(false);
    expect(lapsed.wrong).toBe(1);
    const retried = applyAnswer(lapsed, "correct", now + 60_000);
    expect(daysUntilReview(retried, now + 60_000)).toBe(3);
    // あと2回正解すればマスターに戻る
    const back = applyAnswer(applyAnswer(retried, "correct", retried.due), "correct", retried.due + 8 * DAY);
    expect(isMastered(back)).toBe(true);
  });

  it("still sends words that were not mastered back to the start", () => {
    expect(applyAnswer(at(3, 0), "wrong", 0).box).toBe(1);
  });

  it("keeps the same interval when a mastered word needed a hint", () => {
    const now = 100 * DAY;
    const p = applyAnswer(at(7, now - DAY), "hinted", now);
    expect(p.box).toBe(7);
    expect(p.due).toBe(now + 60 * DAY);
    // 成績では今までどおり、ヒントを見た答えはまちがいに数える
    expect(p.wrong).toBe(1);
  });

  it("treats a hinted answer on a word being learned as wrong, as before", () => {
    expect(applyAnswer(at(3, 0), "hinted", 0).box).toBe(1);
  });
});

describe("forgetting", () => {
  it("knows when a mastered word is due and how overdue it is", () => {
    expect(isForgetting(at(6, 10 * DAY), 9 * DAY)).toBe(false);
    expect(isForgetting(at(6, 10 * DAY), 10 * DAY)).toBe(true);
    expect(isForgetting(at(3, 0), DAY)).toBe(false);
    expect(overdueRatio(at(6, 0), 15 * DAY)).toBeCloseTo(0.5);
    expect(daysUntilReview(at(6, 10 * DAY), 8.5 * DAY)).toBe(2);
  });
});

describe("SessionEngine with forgetting words", () => {
  const NOW = 1000 * DAY;

  function questions(progress: Record<string, SenseProgress>, count: number, answer = () => true): Question[] {
    const engine = new SessionEngine({
      allWords: WORDS,
      scope: WORDS,
      progress,
      modes: ["wordToPicture"],
      now: NOW,
      rng: seededRng(1),
    });
    return Array.from({ length: count }, () => {
      const q = engine.next();
      engine.answer(q, answer());
      return q;
    });
  }

  it("asks the most overdue words first and marks forgotten mastered words as a comeback once", () => {
    const [a, b, c] = WORDS;
    const progress = {
      // 60日の間隔を30日過ぎた(0.5)
      [a.id]: at(7, NOW - 30 * DAY),
      // 3日の間隔を3日過ぎた(1.0)
      [b.id]: at(3, NOW - 3 * DAY),
      // 30日の間隔を60日過ぎた(2.0)
      [c.id]: at(6, NOW - 60 * DAY),
    };
    const qs = questions(progress, 12);
    const order = qs.filter((q) => q.target.id in progress && !q.isIntro).map((q) => q.target.id);
    expect(order.slice(0, 3)).toEqual([c.id, b.id, a.id]);
    const comebacks = qs.filter((q) => q.comeback).map((q) => q.target.id);
    expect(comebacks.sort()).toEqual([a.id, c.id].sort());
  });

  it("introduces fewer new words while many reviews are waiting", () => {
    const many: Record<string, SenseProgress> = {};
    for (const w of WORDS.slice(0, 20)) many[w.id] = at(6, NOW - DAY);
    const intros = questions(many, 12).filter((q) => q.isIntro).length;
    const few: Record<string, SenseProgress> = {};
    for (const w of WORDS.slice(0, 3)) few[w.id] = at(6, NOW - DAY);
    const introsFew = questions(few, 12).filter((q) => q.isIntro).length;
    expect(intros).toBeLessThan(introsFew);
    expect(intros).toBeLessThanOrEqual(4);
  });

  it("does not mark a wrong answer's retry as a comeback again", () => {
    const [a] = WORDS;
    const qs = questions({ [a.id]: at(7, NOW - DAY) }, 8, () => false);
    expect(qs.filter((q) => q.target.id === a.id).map((q) => q.comeback)).toEqual(
      expect.arrayContaining([true, false]),
    );
    expect(qs.filter((q) => q.comeback)).toHaveLength(1);
  });
});

it("has one interval per box", () => {
  expect(BOX_INTERVALS.at(-1)).toBe(365 * DAY);
});
