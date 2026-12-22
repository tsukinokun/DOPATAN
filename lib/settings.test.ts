import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, migrateSettings, switchLang, type Settings } from "@/stores/settings";
import { allBandsLabel, bandLabel, bandRangeLabel } from "./types";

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
    });
    expect(migrateSettings({ lang: "tr", bands: [600], themes: ["hr"] }, 1)).toEqual({
      lang: "tr",
      bands: [],
      themes: ["hr"],
      scopes: {},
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
