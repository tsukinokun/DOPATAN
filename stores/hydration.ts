"use client";

import { useEffect, useSyncExternalStore } from "react";
import { refreshPushSubscription } from "@/lib/push/client";
import { getLocale, isMessagesLoaded, loadMessages, setLocale, subscribeLocale } from "@/lib/i18n";
import { detectBase, type BaseLang, type Lang, type WordSense } from "@/lib/types";
import { getWords, isBaseLoaded, isLoaded, loadBaseWords, loadWords, subscribeWords } from "@/lib/words";
import { useNews } from "./news";
import { useProgress } from "./progress";
import { useSettings } from "./settings";
import { useTutorial } from "./tutorial";
import { useWallet } from "./wallet";

let rehydrating: Promise<unknown> | null = null;

/** 自分の言語の辞書と単語を読み込んでから、画面をその言語に切り替える */
function applyBase(base: BaseLang): Promise<void> {
  return Promise.all([loadMessages(base), loadBaseWords(base)]).then(() => {
    // 読み込みの間にまた切り替えていたら、古いほうは使わない
    if (useSettings.getState().base === base) setLocale(base);
  });
}

// 学ぶ言語を切り替えたら(クラウドの設定が届いたときも)、その言語の単語を読み込む。
// 自分の言語を切り替えたら、その言語の辞書と単語を読み込んで画面を切り替える
if (typeof window !== "undefined") {
  useSettings.subscribe((s, prev) => {
    if (!useSettings.persist.hasHydrated()) return;
    if (s.lang !== prev.lang) void loadWords(s.lang);
    if (s.base && s.base !== prev.base) {
      // 自分で言語を変えたときは、通知も新しい言語で届くように登録し直す(通知がオフなら何もしない)
      const changedByUser = prev.base !== null;
      void applyBase(s.base).then(() => {
        if (changedByUser) void refreshPushSubscription().catch(() => {});
      });
    }
  });
}

/** 初めて開いたとき(自分の言語をまだ決めていないとき)は、端末の言語から決める */
function decideBase(): BaseLang {
  const { base, setBase } = useSettings.getState();
  if (base) return base;
  const detected = detectBase(typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language]);
  setBase(detected);
  return detected;
}

function subscribe(onChange: () => void) {
  const unsubSettings = useSettings.persist.onFinishHydration(onChange);
  const unsubProgress = useProgress.persist.onFinishHydration(onChange);
  const unsubWallet = useWallet.persist.onFinishHydration(onChange);
  const unsubNews = useNews.persist.onFinishHydration(onChange);
  const unsubTutorial = useTutorial.persist.onFinishHydration(onChange);
  const unsubWords = subscribeWords(onChange);
  const unsubLocale = subscribeLocale(onChange);
  return () => {
    unsubWords();
    unsubLocale();
    unsubSettings();
    unsubProgress();
    unsubWallet();
    unsubNews();
    unsubTutorial();
  };
}

/** 一度そろったら、あとで学ぶ言語を切り替えても読み込み中の画面には戻さない(開いていた画面が閉じないように) */
let everHydrated = false;

function isHydrated() {
  everHydrated ||=
    useSettings.persist.hasHydrated() &&
    useProgress.persist.hasHydrated() &&
    useWallet.persist.hasHydrated() &&
    useNews.persist.hasHydrated() &&
    useTutorial.persist.hasHydrated() &&
    isLoaded("en") &&
    isLoaded(useSettings.getState().lang) &&
    baseReady(useSettings.getState().base);
  return everHydrated;
}

function baseReady(base: BaseLang | null): boolean {
  return base !== null && isMessagesLoaded(base) && isBaseLoaded(base) && getLocale() === base;
}

const NO_WORDS: readonly WordSense[] = [];

/**
 * その言語の単語。読み込みが終わると描き直す(言語を切り替えた直後は、まだ空のことがある)。
 * getWords と違い、読み込みを待つ画面ではこちらを使う。
 */
export function useWords(lang: Lang): readonly WordSense[] {
  return useSyncExternalStore(subscribeWords, () => getWords(lang), () => NO_WORDS);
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
      // 学んでいる言語と自分の言語が分かってから、その言語の単語と辞書を読む(英語は先に読み始める)
      Promise.resolve(useSettings.persist.rehydrate()).then(() => {
        const base = decideBase();
        return Promise.all([loadWords(useSettings.getState().lang), applyBase(base)]);
      }),
      useProgress.persist.rehydrate(),
      useWallet.persist.rehydrate(),
      useNews.persist.rehydrate(),
      useTutorial.persist.rehydrate(),
      loadWords(),
    ]);
  }, []);
  return hydrated;
}
