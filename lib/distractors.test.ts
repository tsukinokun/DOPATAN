import { describe, expect, it } from "vitest";
import { answersTarget, conflicts, meaningParts, pickDistractors, sameMeaning } from "./distractors";
import { seededRng } from "./random";
import { ALL_WORDS as WORDS } from "./testWords";
import type { WordSense } from "./types";
import trWords from "../data/words/tr.json";
import ruWords from "../data/words/ru.json";

const byId = (id: string) => WORDS.find((w) => w.id === id)!;

describe("pickDistractors", () => {
  it("never pairs senses of the same word, synonyms or words that share part of a meaning", () => {
    // 全単語 × 数シードで確かめる(単語が数千あるので、シードを増やすとテストが遅くなる)
    for (let seed = 0; seed < 5; seed++) {
      for (const target of WORDS) {
        const options = [target, ...pickDistractors(target, WORDS, 3, seededRng(seed))];
        expect(options).toHaveLength(4);
        for (let i = 0; i < options.length; i++) {
          for (let j = i + 1; j < options.length; j++) {
            expect(conflicts(options[i], options[j])).toBe(false);
            expect(sameMeaning(options[i], options[j]), `${options[i].id} と ${options[j].id}`).toBe(false);
          }
        }
      }
    }
  });

  it("treats words that share part of their meaning as the same meaning", () => {
    expect([...meaningParts("議題・予定表")]).toEqual(["議題", "予定表"]);
    expect([...meaningParts("顧客(全体)")]).toEqual(["顧客"]);
    expect([...meaningParts("延期する")]).toEqual(["延期"]);
    expect(sameMeaning(byId("agenda-1"), byId("topic-1"))).toBe(true);
    expect(sameMeaning(byId("customer-1"), byId("clientele-1"))).toBe(true);
    expect(conflicts(byId("agenda-1"), byId("topic-1"))).toBe(true);
    // 一部の文字が同じだけ(会議 と 会議室)は別の意味
    expect(sameMeaning(byId("meeting-1"), byId("meeting-room-1"))).toBe(false);
  });

  it("counts a card that shares the answer's meaning as correct", () => {
    const options = ["agenda-1", "topic-1", "budget-1", "deadline-1"].map(byId);
    const target = byId("agenda-1");
    expect(answersTarget(options, "agenda-1", target)).toBe(true);
    // 「議題・予定表」の問題で「話題・議題」を選んでも正解
    expect(answersTarget(options, "topic-1", target)).toBe(true);
    expect(answersTarget(options, "budget-1", target)).toBe(false);
    expect(answersTarget(options, "no-such-id", target)).toBe(false);
  });

  it("treats polysemy, synonyms and same emoji as conflicts", () => {
    expect(conflicts(byId("issue-1"), byId("issue-2"))).toBe(true);
    expect(conflicts(byId("reserve-1"), byId("book-1"))).toBe(true);
    expect(conflicts(byId("postpone-1"), byId("delay-1"))).toBe(true);
    expect(conflicts(byId("issue-1"), byId("budget-1"))).toBe(false);
  });

  it("never pairs Turkish or Russian cards that share a spelling", () => {
    // 訳すと同じつづりになる英単語がある(postpone と put off は どちらも ertelemek)
    for (const words of [trWords, ruWords] as WordSense[][]) {
      const bySpelling = new Map<string, WordSense[]>();
      for (const w of words) bySpelling.set(w.word, [...(bySpelling.get(w.word) ?? []), w]);
      const shared = [...bySpelling.values()].filter((list) => list.length > 1);
      expect(shared.length).toBeGreaterThan(0);
      for (const [a, b] of shared.map((list) => list.slice(0, 2))) expect(conflicts(a, b)).toBe(true);
      for (const [target] of shared) {
        const options = [target, ...pickDistractors(target, words, 3, seededRng(1))];
        expect(new Set(options.map((o) => o.word)).size).toBe(options.length);
      }
    }
  });

  it("prefers distractors with the same part of speech", () => {
    const target = byId("postpone-1");
    const picked = pickDistractors(target, WORDS, 3, seededRng(1));
    expect(picked.every((w) => w.pos === "verb")).toBe(true);
  });
});

describe("word data", () => {
  it("has unique ids and complete fields", () => {
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(WORDS.length);
    for (const w of WORDS) {
      expect(w.word && w.ja && w.emoji && w.ipa && w.example.en && w.example.ja).toBeTruthy();
    }
  });
});
