import type { BaseLang } from "@/lib/types";

/**
 * 画面の言葉の翻訳。日本語の文をそのまま鍵にして、ほかの言語の辞書(messages/*.json)から引く。
 * 辞書に無い文は日本語のまま出す(辞書の抜けは lib/i18n/messages.test.ts で見つける)。
 *
 * - 文の中の変わる部分は {name} と書き、t("あと{n}語", { n: 3 }) のように渡す
 * - 画面の部品では t()。lib の表や、保存する文(コインの履歴など)は ja() で日本語のまま作り、
 *   画面に出すときに tData() で訳す({name} を埋めた文も、辞書の鍵と照らし合わせて訳せる)
 * - 自分の言語の辞書は、選んだときに読み込む(最初の JavaScript を軽くするため)
 * - 言語を切り替えると components/LocaleRoot.tsx が画面を描き直す
 */
export type Messages = Record<string, string>;

const LOADERS: Record<Exclude<BaseLang, "ja">, () => Promise<{ default: Messages }>> = {
  en: () => import("./messages/en.json"),
  es: () => import("./messages/es.json"),
  ko: () => import("./messages/ko.json"),
  zh: () => import("./messages/zh.json"),
  tr: () => import("./messages/tr.json"),
  ru: () => import("./messages/ru.json"),
};

const loaded: Partial<Record<BaseLang, Messages>> = { ja: {} };
const loading: Partial<Record<BaseLang, Promise<void>>> = {};
let locale: BaseLang = "ja";
let dict: Messages = {};
const listeners = new Set<() => void>();

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 今の画面の言語 */
export function getLocale(): BaseLang {
  return locale;
}

export function isMessagesLoaded(base: BaseLang): boolean {
  return loaded[base] !== undefined;
}

/** その言語の辞書を読み込む(何度呼んでも1回だけ) */
export function loadMessages(base: BaseLang): Promise<void> {
  if (loaded[base]) return Promise.resolve();
  const load = LOADERS[base as Exclude<BaseLang, "ja">];
  if (!load) return Promise.resolve();
  loading[base] ??= load().then((m) => {
    loaded[base] = m.default;
  });
  return loading[base]!;
}

/** 画面の言語を切り替える。辞書は先に loadMessages で読んでおく */
export function setLocale(base: BaseLang) {
  const next = loaded[base];
  if (!next || base === locale) return;
  locale = base;
  dict = next;
  listeners.forEach((l) => l());
}

/** テスト用:辞書を直接入れて切り替える */
export function setLocaleForTest(base: BaseLang, messages: Messages) {
  loaded[base] = messages;
  locale = base;
  dict = messages;
}

/** 文の中の {name} を埋める */
export function format(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (all, name: string) =>
    vars[name] === undefined ? all : typeof vars[name] === "number" ? vars[name].toLocaleString() : String(vars[name]),
  );
}

/**
 * 日本語の文を、今の言語にする。
 * 埋める値が文字列なら、それも tData() で訳す(スキン名やリーグ名など、lib の表の日本語をそのまま渡せる)
 */
export function t(key: string, vars?: Record<string, string | number>): string {
  const text = dict[key] ?? key;
  if (!vars || locale === "ja") return format(text, vars);
  const translated: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(vars)) translated[name] = typeof value === "string" ? tData(value) : value;
  return format(text, translated);
}

/**
 * 日本語のまま文を作る(lib の表や、保存する文に使う)。
 * 鍵は辞書に載るので、画面に出すときに tData() で訳せる。
 */
export function ja(key: string, vars?: Record<string, string | number>): string {
  if (!vars) return key;
  return key.replace(/\{(\w+)\}/g, (all, name: string) => (vars[name] === undefined ? all : String(vars[name])));
}

type Pattern = { re: RegExp; key: string; names: string[] };
const compiled = new WeakMap<Messages, Pattern[]>();

/** {name} を含む鍵を、日本語の文に当てはめる正規表現にする(長い鍵から試す) */
function patternsOf(messages: Messages): Pattern[] {
  let list = compiled.get(messages);
  if (list) return list;
  list = Object.keys(messages)
    .filter((key) => /\{\w+\}/.test(key))
    .sort((a, b) => b.length - a.length)
    .map((key) => {
      const names: string[] = [];
      const source = key
        .split(/(\{\w+\})/)
        .map((part) => {
          const m = part.match(/^\{(\w+)\}$/);
          if (!m) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          names.push(m[1]);
          return "(.*?)";
        })
        .join("");
      return { re: new RegExp(`^${source}$`), key, names };
    });
  compiled.set(messages, list);
  return list;
}

/** 日本語の文を、その辞書で訳す(tData の中身。サーバーでは言語ごとの辞書を渡して使う) */
export function translateWith(messages: Messages, text: string): string {
  if (!text) return text;
  const hit = messages[text];
  if (hit !== undefined) return hit;
  for (const p of patternsOf(messages)) {
    const m = p.re.exec(text);
    if (!m) continue;
    const vars: Record<string, string> = {};
    p.names.forEach((name, i) => (vars[name] = translateWith(messages, m[i + 1])));
    return format(messages[p.key], vars);
  }
  // 何行かある文は、1行ずつ訳す
  if (text.includes("\n")) return text.split("\n").map((line) => translateWith(messages, line)).join("\n");
  return text;
}

export function tData(text: string): string {
  return locale === "ja" ? text : translateWith(dict, text);
}
