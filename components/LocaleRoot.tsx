"use client";

import { Fragment, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { getLocale, subscribeLocale } from "@/lib/i18n";
import { baseInfo } from "@/lib/types";

/**
 * 画面の言語が変わったら、画面全体を描き直す(どの部品も t() で今の言語の言葉を出すので、
 * 一つずつ言語の変化を見張らなくてよいように)。<html lang> も合わせる。
 * サーバーで描くときと、端末で読み込みが終わるまでは日本語。
 */
export function LocaleRoot({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribeLocale, getLocale, () => "ja" as const);
  useEffect(() => {
    document.documentElement.lang = baseInfo(locale).html;
  }, [locale]);
  return <Fragment key={locale}>{children}</Fragment>;
}
