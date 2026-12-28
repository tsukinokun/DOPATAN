import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, migrateSettings, switchBase, switchLang, type Settings } from "@/stores/settings";
import { allBandsLabel, bandLabel, bandRangeLabel, detectBase } from "./types";

describe("scopes per language", () => {
  it("puts the current scope away and takes out the next language's scope", () => {
    let s: Settings = { ...DEFAULT_SETTINGS, bands: [860], themes: ["finance"] };
    s = { ...s, ...switchLang(s, "ru") };
    // はじめての言語は全範囲
    expect(s).toMatchObject({ lang: "ru", bands: [], themes: [] });
    s = { ...s, bands: [600, 730] };
    s = { ...s, ...switchLang(s, "en") };
    expect(s).toMatchObject({ lang: "en", bands: [860], themes: ["finance"] });
    s = { ...s, ...switchLang(s, "ru") };
    expect(s).toMatchObject({ lang: "ru", bands: [600, 730], themes: [] });
  });

  it("does nothing when the same language is chosen", () => {
    const s: Settings = { ...DEFAULT_SETTINGS, bands: [990] };
    expect(switchLang(s, "en")).toEqual({ lang: "en", bands: [990], themes: [], scopes: {} });
  });

  it("keeps an English scope from version 1 but resets the old levels of other languages", () => {
    expect(migrateSettings({ lang: "en", bands: [600], themes: ["hr"] }, 1)).toEqual({
      lang: "en",
      bands: [600],
      themes: ["hr"],
      scopes: {},
      base: "ja",
    });
    expect(migrateSettings({ lang: "tr", bands: [600], themes: ["hr"] }, 1)).toEqual({
      lang: "tr",
      bands: [],
      themes: ["hr"],
      scopes: {},
      base: "ja",
    });
  });
});

describe("level labels", () => {
  it("uses TOEIC scores only for English", () => {
    expect(bandLabel(730, "en")).toBe("730点");
    expect([600, 730, 860, 990].map((b) => bandLabel(b as 600, "tr"))).toEqual(["入門", "初級", "中級", "上級"]);
    expect(allBandsLabel("ru")).toBe("全レベル");
    expect(bandRangeLabel("en")).toBe("TOEIC 600〜990点");
    expect(bandRangeLabel("ru")).toBe("入門〜上級");
  });
});

describe("your own language", () => {
  it("is picked from the device languages, falling back to English", () => {
    expect(detectBase(["ko-KR", "en-US"])).toBe("ko");
    expect(detectBase(["zh-TW"])).toBe("zh");
    expect(detectBase(["fr-FR", "ja"])).toBe("ja");
    expect(detectBase(["fr-FR"])).toBe("en");
    expect(detectBase([])).toBe("en");
  });

  it("moves away from the language you were learning if it becomes your own language", () => {
    const s: Settings = { ...DEFAULT_SETTINGS, lang: "es", bands: [600] };
    expect(switchBase(s, "es")).toMatchObject({ base: "es", lang: "en" });
    expect(switchBase({ ...s, lang: "en" }, "en")).toMatchObject({ base: "en", lang: "es" });
    expect(switchBase(s, "ko")).toEqual({ base: "ko" });
  });

  it("keeps people who saved settings before version 3 on Japanese", () => {
    expect(migrateSettings({ lang: "en" }, 2)).toMatchObject({ base: "ja" });
    expect(migrateSettings({ lang: "en", base: "ru" }, 3)).toMatchObject({ base: "ru" });
  });
});
