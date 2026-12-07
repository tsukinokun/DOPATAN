import { create } from "zustand";

export type PlayMode = "normal" | "weak";

/** 次のプレイの種類(保存しない)。苦手復習は1回ごとに選び、始まったら普通に戻す */
export const usePlayMode = create<{ next: PlayMode; set: (mode: PlayMode) => void }>()((set) => ({
  next: "normal",
  set: (next) => set({ next }),
}));
