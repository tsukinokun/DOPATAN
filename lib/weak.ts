import { isMastered, type SenseProgress } from "./srs";
import type { WordSense } from "./types";

/** 苦手復習を始められる最低の語数 */
export const MIN_WEAK = 4;

/** 苦手な単語か:出題済みで、まだマスターしておらず、最近まちがえた(箱が低い) */
export function isWeak(p: SenseProgress | undefined): boolean {
  return p !== undefined && p.exposures > 0 && !isMastered(p) && p.wrong > 0 && p.box <= 2;
}

/** 苦手な単語を、まちがいの多い順に */
export function weakWords(scope: readonly WordSense[], progress: Readonly<Record<string, SenseProgress>>): WordSense[] {
  return scope
    .filter((w) => isWeak(progress[w.id]))
    .sort((a, b) => {
      const pa = progress[a.id];
      const pb = progress[b.id];
      return pb.wrong - pb.correct - (pa.wrong - pa.correct) || pb.wrong - pa.wrong;
    });
}

/** 苦手復習のときにエンジンへ渡す学習記録:苦手な単語を全部「今すぐ復習」にする */
export function weakProgress(
  weak: readonly WordSense[],
  progress: Readonly<Record<string, SenseProgress>>,
): Record<string, SenseProgress> {
  const copy = { ...progress };
  for (const w of weak) copy[w.id] = { ...progress[w.id], due: 0 };
  return copy;
}

/** 覚え具合の★(0〜5) */
export function stars(p: SenseProgress | undefined): number {
  return Math.min(5, p?.box ?? 0);
}
