import type { BaseLang } from "@/lib/types";
import en from "./messages/en.json";
import es from "./messages/es.json";
import ko from "./messages/ko.json";
import ru from "./messages/ru.json";
import tr from "./messages/tr.json";
import zh from "./messages/zh.json";
import { translateWith, type Messages } from "./index";

/**
 * サーバーで、相手の言語に訳す(通知など、画面の外で送る文)。
 * 画面と違って一度に全部の言語を使うので、辞書をまとめて読み込む。サーバーのコードからだけ使う。
 */
const ALL: Record<Exclude<BaseLang, "ja">, Messages> = { en, es, ko, zh, tr, ru };

export function isBaseLang(value: unknown): value is BaseLang {
  return value === "ja" || (typeof value === "string" && value in ALL);
}

/** 日本語の文を、その言語に訳す関数(日本語や知らない言語ならそのまま) */
export function translator(lang: string | null | undefined): (text: string) => string {
  const messages = lang && lang !== "ja" ? ALL[lang as Exclude<BaseLang, "ja">] : undefined;
  return messages ? (text) => translateWith(messages, text) : (text) => text;
}
