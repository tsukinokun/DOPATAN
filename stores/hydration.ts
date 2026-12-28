"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isLoaded, loadWords, subscribeWords } from "@/lib/words";
import { useNews } from "./news";
import { useProgress } from "./progress";
import { useSettings } from "./settings";
import { useTutorial } from "./tutorial";
import { useWallet } from "./wallet";

let rehydrating: Promise<unknown> | null = null;

// 学ぶ言語を切り替えたら(クラウドの設定が届いたときも)、その言語の単語を読み込む
if (typeof window !== "undefined") {
  useSettings.subscribe((s, prev) => {
    if (s.lang !== prev.lang && useSettings.persist.hasHydrated()) void loadWords(s.lang);
  });
}

function subscribe(onChange: () => void) {
  const unsubSettings = useSettings.persist.onFinishHydration(onChange);
  const unsubProgress = useProgress.persist.onFinishHydration(onChange);
  const unsubWallet = useWallet.persist.onFinishHydration(onChange);
  const unsubNews = useNews.persist.onFinishHydration(onChange);
  const unsubTutorial = useTutorial.persist.onFinishHydration(onChange);
  const unsubWords = subscribeWords(onChange);
  const unsubLang = useSettings.subscribe((s, prev) => s.lang !== prev.lang && onChange());
  return () => {
    unsubLang();
    unsubWords();
    unsubSettings();
    unsubProgress();
    unsubWallet();
    unsubNews();
    unsubTutorial();
  };
}

function isHydrated() {
  return (
    useSettings.persist.hasHydrated() &&
    useProgress.persist.hasHydrated() &&
    useWallet.persist.hasHydrated() &&
    useNews.persist.hasHydrated() &&
    useTutorial.persist.hasHydrated() &&
    isLoaded("en") &&
    isLoaded(useSettings.getState().lang)
  );
}

/**
 * 保存データと単語の読み込みはサーバー描画と食い違わないよう、マウント後に行う。
 * 画面の一部が先にハイドレーションされて読み込みが済んでいても、
 * サーバーと同じ「未読み込み」から始めるため useSyncExternalStore を使う。
 */
export function useStoresHydrated(): boolean {
  const hydrated = useSyncExternalStore(subscribe, isHydrated, () => false);
  useEffect(() => {
    if (isHydrated()) return;
    rehydrating ??= Promise.all([
      // 学んでいる言語が分かってから、その言語の単語を読む(英語は先に読み始める)
      Promise.resolve(useSettings.persist.rehydrate()).then(() => loadWords(useSettings.getState().lang)),
      useProgress.persist.rehydrate(),
      useWallet.persist.rehydrate(),
      useNews.persist.rehydrate(),
      useTutorial.persist.rehydrate(),
      loadWords(),
    ]);
  }, []);
  return hydrated;
}
