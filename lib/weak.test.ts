import { describe, expect, it } from "vitest";
import { SessionEngine } from "./session";
import type { SenseProgress } from "./srs";
import { ALL_WORDS } from "./testWords";

const TEST_WORDS = ALL_WORDS.slice(0, 40);
import { isWeak, weakProgress, weakWords } from "./weak";

const p = (box: number, correct: number, wrong: number, exposures = correct + wrong): SenseProgress => ({
  exposures,
  box,
  due: 1e15,
  correct,
  wrong,
});

describe("weak words", () => {
  it("only counts words that were missed recently and are not mastered", () => {
    expect(isWeak(undefined)).toBe(false);
    expect(isWeak(p(1, 0, 1))).toBe(true);
    expect(isWeak(p(2, 3, 2))).toBe(true);
    expect(isWeak(p(3, 3, 1))).toBe(false);
    expect(isWeak(p(5, 5, 1))).toBe(false);
    expect(isWeak(p(1, 2, 0))).toBe(false);
  });

  it("puts the most missed words first", () => {
    const [a, b, c] = TEST_WORDS;
    const progress = { [a.id]: p(1, 3, 1), [b.id]: p(1, 0, 4), [c.id]: p(4, 5, 0) };
    expect(weakWords(TEST_WORDS, progress).map((w) => w.id)).toEqual([b.id, a.id]);
  });

  it("a weak-only session asks only the weak words", () => {
    const [a, b] = TEST_WORDS;
    const progress: Record<string, SenseProgress> = {};
    for (const w of TEST_WORDS) progress[w.id] = p(4, 5, 0);
    progress[a.id] = p(1, 2, 2);
    progress[b.id] = p(2, 1, 1);
    const weak = weakWords(TEST_WORDS, progress);
    const engine = new SessionEngine({
      allWords: TEST_WORDS,
      scope: weak,
      progress: weakProgress(weak, progress),
      modes: ["wordToPicture"],
      now: Date.now(),
      rng: Math.random,
    });
    for (let i = 0; i < 12; i++) {
      const q = engine.next();
      expect([a.id, b.id]).toContain(q.target.id);
      engine.answer(q, true);
    }
  });
});
