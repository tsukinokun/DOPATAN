import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { derivativeLabel, exampleOf, loadBaseWords, loadWords, meaningOf, getWords } from "@/lib/words";
import { allBandsLabel, bandLabel } from "@/lib/types";
import en from "./messages/en.json";
import es from "./messages/es.json";
import { ja, setLocaleForTest, t, tData } from "./index";
import { translator } from "./server";

afterAll(() => setLocaleForTest("ja", {}));

describe("t / ja / tData", () => {
  it("leaves Japanese as it is", () => {
    setLocaleForTest("ja", {});
    expect(t("あと{max}時間", { max: 3 })).toBe("あと3時間");
    expect(tData("ミッション達成:今日2回遊ぶ")).toBe("ミッション達成:今日2回遊ぶ");
  });

  it("translates keys and fills in numbers", () => {
    setLocaleForTest("en", en);
    expect(t("あと{max}時間", { max: 3 })).toBe("3h left");
    expect(t("{length}語", { length: 1234 })).toBe("1,234 words");
    // 辞書に無い文はそのまま
    expect(t("辞書に無い文")).toBe("辞書に無い文");
  });

  it("translates Japanese text built by ja(), including the parts filled in", () => {
    setLocaleForTest("en", en);
    const label = ja("ミッション達成:{label}", { label: "今日2回遊ぶ" });
    expect(label).toBe("ミッション達成:今日2回遊ぶ");
    expect(tData(label)).toBe("Mission complete: Play twice today");
    expect(tData(ja("{name} 10連", { name: "レアガチャ" }))).toBe("Rare Gacha ×10");
    // 名前など、辞書に無い部分はそのまま
    expect(tData("応援をもらった(たろうさん)")).toBe("Got a cheer (from たろう)");
    expect(tData(bandLabel(600, "ko"))).toBe("Starter");
    expect(tData(allBandsLabel("en"))).toBe("All scores");
  });

  it("translates text with several lines line by line", () => {
    setLocaleForTest("es", es);
    expect(tData("サイコロを振ってゴールを目指せ!\n\n・1回遊ぶごとにサイコロを1個振って進みます")).toBe(
      "¡Tira el dado y llega a la meta!\n\n• Cada partida tiras un dado para avanzar",
    );
  });

  it("translates on the server with the dictionary of each device", () => {
    expect(translator("ko")("🎁 プレゼントが届いています")).toBe("🎁 선물이 도착했어요");
    expect(translator("ja")("🎁 プレゼントが届いています")).toBe("🎁 プレゼントが届いています");
    expect(translator("xx")("🎁 プレゼントが届いています")).toBe("🎁 プレゼントが届いています");
    expect(translator(undefined)("運営が書いたお知らせ")).toBe("運営が書いたお知らせ");
  });
});

describe("meanings in your own language", () => {
  beforeAll(async () => {
    await Promise.all([loadWords("en"), loadWords("ko"), loadBaseWords("es")]);
  }, 30_000);

  const budget = () => getWords("en").find((w) => w.id === "budget-1")!;
  const koBudget = () => getWords("ko").find((w) => w.id === "ko-budget-1")!;

  it("shows the Japanese meaning for Japanese speakers", () => {
    expect(meaningOf(budget(), "ja")).toBe(budget().ja);
    expect(exampleOf(budget(), "ja")).toEqual({ text: budget().example.en, translation: budget().example.ja });
  });

  it("shows the word with the same meaning in your own language", () => {
    const es = getWords("es").find((w) => w.id === "es-budget-1")!;
    expect(meaningOf(budget(), "es")).toBe(es.word);
    expect(meaningOf(koBudget(), "en")).toBe(budget().word);
    expect(exampleOf(koBudget(), "en")).toEqual({ text: koBudget().example.en, translation: budget().example.en });
  });

  it("writes related words in your own language", () => {
    setLocaleForTest("en", en);
    expect(derivativeLabel("meet (動) 会う", "en")).toBe("meet (v.)");
    expect(derivativeLabel("meet (動) 会う", "ja")).toBe("meet (v.) 会う");
    expect(derivativeLabel("not a derivative", "en")).toBe("not a derivative");
  });
});
