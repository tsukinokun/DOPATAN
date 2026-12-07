import { create } from "zustand";
import { persist } from "zustand/middleware";
import { appStorage } from "@/lib/storage";
import type { TipId } from "@/lib/tutorial/tips";

type TutorialStore = {
  /** 練習プレイを終えた(スキップした)か */
  practiceDone: boolean;
  /** もう見た初回ヒント */
  seenTips: TipId[];
  finishPractice: () => void;
  seeTip: (id: TipId) => void;
  /** 設定の「チュートリアルをもう一度」 */
  reset: () => void;
};

/** 端末ごとに保存する(クラウドには同期しない) */
export const useTutorial = create<TutorialStore>()(
  persist(
    (set) => ({
      practiceDone: false,
      seenTips: [],
      finishPractice: () => set({ practiceDone: true }),
      seeTip: (id) => set((s) => (s.seenTips.includes(id) ? s : { seenTips: [...s.seenTips, id] })),
      reset: () => set({ practiceDone: false, seenTips: [] }),
    }),
    {
      name: "dopatan-tutorial",
      storage: appStorage,
      skipHydration: true,
      partialize: ({ practiceDone, seenTips }) => ({ practiceDone, seenTips }),
    },
  ),
);

/** 練習プレイが必要か。すでに本番を遊んだことがある人には出さない */
export function needsPractice(practiceDone: boolean, sessions: number): boolean {
  return !practiceDone && sessions === 0;
}
