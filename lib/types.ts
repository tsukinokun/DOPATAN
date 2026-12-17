export type ScoreBand = 600 | 730 | 860 | 990;

/** 学ぶ言語。英語以外は英単語の一部を訳したもの(絵・和訳は元の英単語と同じ) */
export type Lang = "en" | "tr" | "ru";

export const LANGS: { value: Lang; label: string; flag: string; speech: string }[] = [
  { value: "en", label: "英語", flag: "🇬🇧", speech: "en-US" },
  { value: "tr", label: "トルコ語", flag: "🇹🇷", speech: "tr-TR" },
  { value: "ru", label: "ロシア語", flag: "🇷🇺", speech: "ru-RU" },
];

export const langInfo = (lang: Lang = "en") => LANGS.find((l) => l.value === lang)!;

export const THEMES = {
  office: "オフィス",
  meeting: "会議",
  hr: "人事・採用",
  finance: "経理・金融",
  marketing: "営業・マーケ",
  travel: "出張・旅行",
  shopping: "買い物・サービス",
  manufacturing: "製造・物流",
} as const;

export type Theme = keyof typeof THEMES;

export const SCORE_BANDS: ScoreBand[] = [600, 730, 860, 990];

/**
 * 難しさの区分の表示名。英語は TOEIC の点数帯、それ以外の言語は同じ区分を「レベル1〜4」と呼ぶ
 * (トルコ語・ロシア語の単語は英単語の訳なので、区分は元の英単語のものを使う)。
 */
export function bandLabel(band: ScoreBand, lang: Lang = "en"): string {
  return lang === "en" ? `${band}点` : `レベル${SCORE_BANDS.indexOf(band) + 1}`;
}

/** 区分を全部選んだときの表示名 */
export function allBandsLabel(lang: Lang = "en"): string {
  return lang === "en" ? "全スコア" : "全レベル";
}

export type PartOfSpeech = "noun" | "verb" | "adjective" | "adverb";

export const POS_LABEL: Record<PartOfSpeech, string> = {
  noun: "名",
  verb: "動",
  adjective: "形",
  adverb: "副",
};

/** 1つの意味(=1枚のカード)。多義語は意味ごとに別の WordSense になる。 */
export type WordSense = {
  /** "issue-1" のように英単語+意味番号 */
  id: string;
  word: string;
  pos: PartOfSpeech;
  ja: string;
  band: ScoreBand;
  theme: Theme;
  /** 本番画像ができるまでの仮イラスト */
  emoji: string;
  ipa: string;
  example: { en: string; ja: string };
  derivatives: string[];
  /** 和訳が近い単語同士は同じ問題の選択肢に並べない */
  synonymGroup?: string;
  /** 学ぶ言語(無ければ英語) */
  lang?: Lang;
  /** 絵を借りる元の英単語の ID(英語以外の単語) */
  pictureId?: string;
};

export type QuestionMode = "wordToPicture" | "pictureToWord" | "listening" | "spelling";

export const QUESTION_MODES: QuestionMode[] = ["wordToPicture", "pictureToWord", "listening", "spelling"];

export type EffectIntensity = "max" | "standard" | "low";
