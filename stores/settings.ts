import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appStorage } from "@/lib/storage";
import { QUESTION_MODES, type EffectIntensity, type Lang, type QuestionMode, type ScoreBand, type Theme } from "@/lib/types";

export type Settings = {
  showJapanese: boolean;
  effectIntensity: EffectIntensity;
  sound: boolean;
  bgm: boolean;
  vibration: boolean;
  /** 下の選択肢をタップしても答えられる(オフならスワイプだけ) */
  tapToAnswer: boolean;
  /** 答えずに迷っていると、3秒ごとにヒントを出す */
  hints: boolean;
  modes: QuestionMode[];
  /** 学ぶ言語 */
  lang: Lang;
  /** 今の言語の出題範囲。空なら全範囲 */
  bands: ScoreBand[];
  themes: Theme[];
  /** ほかの言語の出題範囲(言語を切り替えると、今の範囲をしまって、切り替え先の範囲を取り出す) */
  scopes: Partial<Record<Lang, Scope>>;
  /** ログインしていない人の名前(端末に保存)。ログインしてクラウドの名前が無ければ、それに使う */
  guestName: string | null;
};

export type Scope = { bands: ScoreBand[]; themes: Theme[] };

type SettingsStore = Settings & {
  update: (patch: Partial<Settings>) => void;
  /** 学ぶ言語を切り替える。出題範囲は言語ごとに覚えておく */
  setLang: (lang: Lang) => void;
};

/** 言語を切り替えたときの設定の変化(今の範囲をしまい、切り替え先の範囲を取り出す) */
export function switchLang(s: Settings, next: Lang): Pick<Settings, "lang" | "bands" | "themes" | "scopes"> {
  if (next === s.lang) return { lang: s.lang, bands: s.bands, themes: s.themes, scopes: s.scopes };
  const scopes = { ...s.scopes, [s.lang]: { bands: s.bands, themes: s.themes } };
  const target = scopes[next] ?? { bands: [], themes: [] };
  return { lang: next, bands: target.bands, themes: target.themes, scopes };
}

export const DEFAULT_SETTINGS: Settings = {
  showJapanese: true,
  effectIntensity: "max",
  sound: true,
  bgm: true,
  vibration: true,
  tapToAnswer: true,
  hints: true,
  modes: [...QUESTION_MODES],
  lang: "en",
  bands: [],
  themes: [],
  scopes: {},
  guestName: null,
};

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      setLang: (lang) => set((s) => switchLang(s, lang)),
    }),
    {
      name: "dopatan-settings",
      storage: appStorage,
      skipHydration: true,
      version: 2,
      migrate: (persisted, version) => migrateSettings(persisted as Partial<Settings>, version) as SettingsStore,
    },
  ),
);

/** 保存された設定を今の形にする */
export function migrateSettings(state: Partial<Settings>, version: number): Partial<Settings> {
  // version 0 のころはリスニングとつづり並べ替えが無かったので、追加してオンにする
  if (version < 1 && state.modes) {
    state.modes = [...new Set([...state.modes, "listening", "spelling"] as QuestionMode[])];
  }
  // version 1 までは出題範囲が全言語で共通で、英語以外の区分も英単語の点数帯だった。
  // 今の範囲は今の言語の分として残すが、英語以外の区分は分け直したので、選び直してもらう
  if (version < 2) {
    if (state.lang && state.lang !== "en") state.bands = [];
    state.scopes = {};
  }
  return state;
}
