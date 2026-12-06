import { describe, expect, it } from "vitest";
import w600 from "@/data/words/600.json";
import type { WordSense } from "@/lib/types";
import { needsPractice } from "@/stores/tutorial";
import { PRACTICE_STEPS, practiceQuestion } from "./practice";

const words = w600 as WordSense[];

describe("practice script", () => {
  it("every question step builds with the right number of choices", () => {
    for (const step of PRACTICE_STEPS) {
      if (step.kind !== "question") continue;
      const q = practiceQuestion(step, words, 1);
      expect(q, step.id).not.toBeNull();
      expect(q!.options).toHaveLength(step.choices);
      expect(q!.options.some((o) => o.id === step.senseId)).toBe(true);
    }
  });

  it("starts with a welcome and ends with the finale", () => {
    expect(PRACTICE_STEPS[0].id).toBe("welcome");
    const last = PRACTICE_STEPS.at(-1)!;
    expect(last.kind === "talk" && last.finale).toBe(true);
  });

  it("only new players need the practice", () => {
    expect(needsPractice(false, 0)).toBe(true);
    expect(needsPractice(true, 0)).toBe(false);
    expect(needsPractice(false, 3)).toBe(false);
  });
});
