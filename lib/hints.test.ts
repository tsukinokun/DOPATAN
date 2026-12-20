import { describe, expect, it } from "vitest";
import { hiddenOptions, hintMultiplier, hintOrder, maxHints } from "./hints";
import type { Question } from "./session";
import { ALL_WORDS } from "./testWords";

const [a, b, c, d] = ALL_WORDS;
const q = (mode: Question["mode"], options = [a, b, c, d]): Question => ({ step: 3, target: a, options, mode, isIntro: options.length === 1, comeback: false });

describe("hints", () => {
  it("halves the points per hint and leaves a tenth when only the answer is left", () => {
    expect(hintMultiplier(0, 3)).toBe(1);
    expect(hintMultiplier(1, 3)).toBe(0.5);
    expect(hintMultiplier(2, 3)).toBe(0.25);
    expect(hintMultiplier(3, 3)).toBe(0.1);
    expect(hintMultiplier(1, 1)).toBe(0.1);
    expect(hintMultiplier(5, 8)).toBe(0.1);
  });

  it("counts the steps for each question type", () => {
    expect(maxHints(q("wordToPicture"))).toBe(3);
    expect(maxHints(q("wordToPicture", [a, b]))).toBe(1);
    expect(maxHints(q("listening"))).toBe(4);
    expect(maxHints(q("wordToPicture", [a]))).toBe(0);
    expect(maxHints(q("spelling", [a]))).toBe(0);
  });

  it("never hides the answer and always hides in the same order", () => {
    const question = q("wordToPicture");
    const order = hintOrder(question);
    expect(order).toHaveLength(3);
    expect(order).not.toContain(a.id);
    expect(hintOrder(question)).toEqual(order);
    expect([...hiddenOptions(question, 1)]).toEqual(order.slice(0, 1));
    expect(hiddenOptions(question, 3).size).toBe(3);
  });

  it("listening shows the Japanese first, then hides", () => {
    const question = q("listening");
    expect(hiddenOptions(question, 1).size).toBe(0);
    expect(hiddenOptions(question, 2).size).toBe(1);
    expect(hiddenOptions(question, 4).size).toBe(3);
  });
});
