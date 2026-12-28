import { describe, expect, it } from "vitest";
import { seededRng } from "./random";
import { isSpellable, SessionEngine, spellingOf, type Question } from "./session";
import { applyAnswer, choiceCountFor, type SenseProgress } from "./srs";
import { ALL_WORDS as WORDS } from "./testWords";

function run(
  answers: (q: Question) => boolean,
  count: number,
  progress: Record<string, SenseProgress> = {},
) {
  const engine = new SessionEngine({
    allWords: WORDS,
    scope: WORDS,
    progress,
    modes: ["wordToPicture", "pictureToWord"],
    now: 0,
    rng: seededRng(42),
  });
  const questions: Question[] = [];
  for (let i = 0; i < count; i++) {
    const q = engine.next();
    questions.push(q);
    engine.answer(q, answers(q));
  }
  return questions;
}

describe("SessionEngine", () => {
  it("ramps a new word from 1 to 2 to 4 cards", () => {
    const questions = run(() => true, 30);
    const first = questions[0].target.id;
    const counts = questions
      .filter((q) => q.target.id === first)
      .map((q) => q.options.length);
    expect(counts.slice(0, 3)).toEqual([1, 2, 4]);
    expect(questions[0].isIntro).toBe(true);
    expect(questions[0].mode).toBe("wordToPicture");
  });

  it("asks a wrong answer again soon", () => {
    let failed: string | undefined;
    const questions = run((q) => {
      if (!failed && q.options.length === 4) {
        failed = q.target.id;
        return false;
      }
      return true;
    }, 40);
    const failIndex = questions.findIndex((q) => q.target.id === failed && q.options.length === 4);
    const retry = questions.slice(failIndex + 1).findIndex((q) => q.target.id === failed);
    expect(retry).toBeGreaterThanOrEqual(0);
    expect(retry).toBeLessThanOrEqual(4);
  });

  it("never introduces two senses of the same word in one session", () => {
    const questions = run(() => true, 200);
    const intros = questions.filter((q) => q.isIntro).map((q) => q.target.word);
    expect(new Set(intros).size).toBe(intros.length);
  });

  it("does not ask the same word twice in a row", () => {
    const questions = run((q) => q.step % 3 !== 0, 100);
    for (let i = 1; i < questions.length; i++) {
      expect(questions[i].target.id).not.toBe(questions[i - 1].target.id);
    }
  });

  it("starts with due reviews when the learner has history", () => {
    const progress: Record<string, SenseProgress> = {};
    for (const w of WORDS.slice(0, 5)) {
      progress[w.id] = { ...applyAnswer(applyAnswer(undefined, "correct", -1e9), "correct", -1e9) };
    }
    const questions = run(() => true, 6, progress);
    const reviewed = questions.filter((q) => progress[q.target.id]);
    expect(reviewed.length).toBeGreaterThan(0);
    expect(reviewed.every((q) => q.options.length === 4)).toBe(true);
  });
});

describe("srs", () => {
  it("maps exposures to card counts", () => {
    expect([0, 1, 2, 5].map(choiceCountFor)).toEqual([1, 2, 4, 4]);
  });

  it("resets the box on a wrong answer", () => {
    let p = applyAnswer(undefined, "correct", 0);
    p = applyAnswer(p, "correct", 0);
    p = applyAnswer(p, "wrong", 0);
    expect(p.box).toBe(1);
    expect(p.wrong).toBe(1);
  });
});

describe("question modes", () => {
  function engine(modes: Question["mode"][], progress: Record<string, SenseProgress> = {}) {
    return new SessionEngine({
      allWords: WORDS,
      scope: WORDS,
      progress,
      modes,
      now: 0,
      rng: seededRng(7),
    });
  }

  it("never uses spelling for intros, early exposures or unspellable words", () => {
    const e = engine(["spelling"]);
    for (let i = 0; i < 120; i++) {
      const q = e.next();
      if (q.mode === "spelling") {
        expect(isSpellable(q.target.word)).toBe(true);
        expect(q.isIntro).toBe(false);
      }
      if (q.isIntro) expect(q.mode).toBe("wordToPicture");
      e.answer(q, true);
    }
  });

  it("asks a spelling question for a reviewed spellable word", () => {
    const progress: Record<string, SenseProgress> = {};
    for (const w of WORDS) progress[w.id] = { exposures: 3, box: 3, due: 1e15, correct: 3, wrong: 0 };
    progress["budget-1"] = { exposures: 3, box: 3, due: 0, correct: 3, wrong: 0 };
    const q = engine(["spelling"], progress).next();
    expect(q.target.id).toBe("budget-1");
    expect(q.mode).toBe("spelling");
  });

  it("uses only the enabled modes", () => {
    const e = engine(["listening"]);
    for (let i = 0; i < 40; i++) {
      const q = e.next();
      expect(q.mode).toBe(q.isIntro ? "wordToPicture" : "listening");
      e.answer(q, true);
    }
  });

  it("knows which words can be spelled", () => {
    expect(isSpellable("budget")).toBe(true);
    expect(isSpellable("résumé")).toBe(false);
    expect(isSpellable("approximately")).toBe(false);
    expect(isSpellable("go")).toBe(false);
    expect(isSpellable("bütçe")).toBe(true);
    expect(isSpellable("бюджет")).toBe(true);
    expect(isSpellable("reunión", "es")).toBe(true);
    expect(isSpellable("자원봉사자", "ko")).toBe(true);
    expect(isSpellable("회의", "ko")).toBe(false);
    expect(isSpellable("复印机", "zh")).toBe(true);
    expect(isSpellable("会议", "zh")).toBe(false);
    expect(isSpellable("会议", "ko")).toBe(false);
    expect(isSpellable("よやくする", "ja")).toBe(true);
    expect(isSpellable("かいぎ", "ja")).toBe(true);
    expect(isSpellable("いす", "ja")).toBe(false);
    expect(isSpellable("会議", "ja")).toBe(false);
    expect(isSpellable("フォルダー", "ja")).toBe(true);
  });

  it("日本語のつづり並べ替えは、読みのかなを並べる", () => {
    expect(spellingOf({ word: "会議", lang: "ja", ipa: "かいぎ" })).toBe("かいぎ");
    expect(spellingOf({ word: "フォルダー", lang: "ja", ipa: "フォルダー" })).toBe("フォルダー");
    // カタカナ混じりは、読みのひらがなと見た目が合わないので出さない
    expect(spellingOf({ word: "コピー機", lang: "ja", ipa: "こぴーき" })).toBeNull();
    expect(spellingOf({ word: "締め切り", lang: "ja", ipa: "しめきり" })).toBe("しめきり");
    expect(spellingOf({ word: "budget", lang: "en", ipa: "" })).toBe("budget");
  });
});
