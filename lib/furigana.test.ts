import { describe, expect, it } from "vitest";
import { furigana, kanaOf, toHiragana } from "./furigana";
import jaWords from "@/data/words/ja.json";

describe("furigana", () => {
  it("送りがなを除いて、漢字にだけ読みを付ける", () => {
    expect(furigana("予約する", "よやくする")).toEqual([{ text: "予約", ruby: "よやく" }, { text: "する" }]);
    expect(furigana("取り消す", "とりけす")).toEqual([
      { text: "取", ruby: "と" },
      { text: "り" },
      { text: "消", ruby: "け" },
      { text: "す" },
    ]);
    expect(furigana("お手洗い", "おてあらい")).toEqual([{ text: "お" }, { text: "手洗", ruby: "てあら" }, { text: "い" }]);
  });

  it("カタカナ混じりの語は、読みのひらがなと照らし合わせる", () => {
    expect(furigana("コピー機", "こぴーき")).toEqual([{ text: "コピー" }, { text: "機", ruby: "き" }]);
  });

  it("漢字が無い語にはふりがなを付けない", () => {
    expect(furigana("ファイル", "ファイル")).toEqual([{ text: "ファイル" }]);
    expect(furigana("おつり", "おつり")).toEqual([{ text: "おつり" }]);
  });

  it("区切れなければ、語全体に読みを付ける", () => {
    expect(furigana("今日", "きょう")).toEqual([{ text: "今日", ruby: "きょう" }]);
    expect(furigana("見る", "みれ")).toEqual([{ text: "見る", ruby: "みれ" }]);
  });

  it("日本語の単語は、全部の語が読みと照らし合わせて区切れる", () => {
    const failed = jaWords.filter((w) => {
      const parts = furigana(w.word, w.ipa);
      return parts.length === 1 && parts[0].ruby !== undefined && /[^\u4e00-\u9fff々]/.test(w.word);
    });
    expect(failed.map((w) => `${w.word}(${w.ipa})`)).toEqual([]);
  });

  it("toHiragana と kanaOf", () => {
    expect(toHiragana("コピー")).toBe("こぴー");
    expect(kanaOf({ word: "会議", lang: "ja", ipa: "かいぎ" })).toBe("かいぎ");
    expect(kanaOf({ word: "meeting", lang: "en", ipa: "ˈmiːtɪŋ" })).toBe("meeting");
  });
});
