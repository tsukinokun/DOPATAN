import { ja } from "@/lib/i18n";
export type ScoreBand = 600 | 730 | 860 | 990;

/**
 * 学ぶ言語。英語以外は英単語を訳したもの(絵・和訳は元の英単語と同じ)。
 * 日本語は、自分の言語が日本語以外の人が学ぶ(読みを ipa 欄に持ち、ふりがなを付けて出す)
 */
export type Lang = "en" | "tr" | "ru" | "es" | "ko" | "zh" | "ja";

export const LANGS: { value: Lang; label: string; flag: string; speech: string }[] = [
  { value: "en", label: "英語", flag: "🇬🇧", speech: "en-US" },
  { value: "tr", label: "トルコ語", flag: "🇹🇷", speech: "tr-TR" },
  { value: "ru", label: "ロシア語", flag: "🇷🇺", speech: "ru-RU" },
  { value: "es", label: "スペイン語", flag: "🇪🇸", speech: "es-ES" },
  { value: "ko", label: "韓国語", flag: "🇰🇷", speech: "ko-KR" },
  { value: "zh", label: "中国語", flag: "🇨🇳", speech: "zh-CN" },
  { value: "ja", label: "日本語", flag: "🇯🇵", speech: "ja-JP" },
];

export const langInfo = (lang: Lang = "en") => LANGS.find((l) => l.value === lang)!;

/** 自分の言語(画面の言葉と、単語の意味・例文の訳に使う)。学べる言語と同じ(自分の言語と同じ言語は学べない) */
export type BaseLang = Lang;

export const BASE_LANGS: { value: BaseLang; native: string; flag: string; html: string }[] = [
  { value: "ja", native: "日本語", flag: "🇯🇵", html: "ja" }, // i18n-ignore(その言語での名前)
  { value: "en", native: "English", flag: "🇬🇧", html: "en" },
  { value: "es", native: "Español", flag: "🇪🇸", html: "es" },
  { value: "ko", native: "한국어", flag: "🇰🇷", html: "ko" },
  { value: "zh", native: "中文", flag: "🇨🇳", html: "zh-CN" }, // i18n-ignore
  { value: "tr", native: "Türkçe", flag: "🇹🇷", html: "tr" },
  { value: "ru", native: "Русский", flag: "🇷🇺", html: "ru" },
];

export const baseInfo = (base: BaseLang) => BASE_LANGS.find((l) => l.value === base) ?? BASE_LANGS[0];

/** 端末の言語から、自分の言語を決める(どれにも当たらなければ英語) */
export function detectBase(languages: readonly string[]): BaseLang {
  for (const tag of languages) {
    const code = tag.toLowerCase().split("-")[0];
    const hit = BASE_LANGS.find((l) => l.value === code);
    if (hit) return hit.value;
  }
  return "en";
}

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

/** 英語以外の言語の4段階の名前(600=入門 … 990=上級) */
export const LEVEL_NAMES = ["入門", "初級", "中級", "上級"] as const;

/**
 * 難しさの区分の表示名。英語は TOEIC の点数帯。
 * それ以外の言語では、同じ値(600〜990)が、その言語でよく使われる順に分けた4段階(入門〜上級)を表す。
 */
export function bandLabel(band: ScoreBand, lang: Lang = "en"): string {
  return lang === "en" ? ja("{band}点", { band }) : LEVEL_NAMES[SCORE_BANDS.indexOf(band)];
}

/** 区分を全部選んだときの表示名 */
export function allBandsLabel(lang: Lang = "en"): string {
  return lang === "en" ? ja("全スコア") : ja("全レベル");
}

/** 区分全体の呼び方(言語を選ぶシートで添える) */
export function bandRangeLabel(lang: Lang): string {
  return lang === "en" ? ja("TOEIC 600〜990点") : "入門〜上級";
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
