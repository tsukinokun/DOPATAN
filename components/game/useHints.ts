"use client";

import { useEffect, useRef, useState } from "react";
import { HINT_STEP_MS } from "@/lib/hints";

/**
 * 答えずに待った時間から、ヒントの段階(0〜max)を返す。
 * active でない間(一時停止中・答えたあと)とタブが裏にある間は数えない。resetKey が変わると0に戻る。
 */
export function useHintLevel(max: number, active: boolean, resetKey: unknown = null): number {
  const [state, setState] = useState({ key: resetKey, level: 0 });
  const elapsed = useRef(0);
  // resetKey が変わったら、描画の途中で0に戻す(effect で setState しない)
  if (state.key !== resetKey) setState({ key: resetKey, level: 0 });
  const level = state.key === resetKey ? state.level : 0;

  useEffect(() => {
    elapsed.current = 0;
  }, [resetKey]);

  useEffect(() => {
    if (!active || max <= 0 || level >= max) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (!document.hidden) elapsed.current += now - last;
      last = now;
      const next = Math.min(max, Math.floor(elapsed.current / HINT_STEP_MS));
      if (next > level) setState((s) => (s.key === resetKey ? { key: resetKey, level: next } : s));
    }, 100);
    return () => clearInterval(id);
  }, [active, level, max, resetKey]);

  return level;
}
