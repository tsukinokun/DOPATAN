import { hashString, seededRng, shuffle } from "@/lib/random";
import type { Ledger, LedgerEvent } from "./ledger";
import { ja } from "@/lib/i18n";

/** 1日分の集計。端末をまたいでマージするときは項目ごとに大きい方をとる */
export type DailyStats = {
  sessions: number;
  correct: number;
  maxCombo: number;
  newWords: number;
  fevers: number;
  /** その日の1回のプレイでの最高正解率(%) */
  bestAccuracy: number;
  /** その日の1回のプレイでの最高スコア */
  bestScore: number;
};

export const EMPTY_DAILY: DailyStats = {
  sessions: 0,
  correct: 0,
  maxCombo: 0,
  newWords: 0,
  fevers: 0,
  bestAccuracy: 0,
  bestScore: 0,
};

export type SessionSummary = {
  correct: number;
  wrong: number;
  maxCombo: number;
  feverCount: number;
  newWords: number;
  /** そのプレイのスコア(イベントとミッションの判定に使う) */
  score?: number;
};

/** 端末の時刻での日付(YYYY-MM-DD) */
export function dateKey(time: number): string {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftDate(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return dateKey(new Date(y, m - 1, d + days).getTime());
}

export function sessionCoins(s: SessionSummary): number {
  return 10 + s.correct * 2 + s.maxCombo + s.feverCount * 10;
}

/** サーバーが1回のプレイで受け付ける XP の上限 */
export const XP_CAP = 600;

/** 1回のプレイで得る XP。サーバーは1回あたり XP_CAP までしか受け付けない */
export function sessionXp(s: SessionSummary): number {
  return Math.min(XP_CAP, 10 + s.correct * 3 + s.maxCombo + s.feverCount * 15);
}

// ---- レベルとランク ----

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
}

/** そのレベルになるのに必要な合計 XP */
export function xpForLevel(level: number): number {
  return 50 * (level - 1) ** 2;
}

export const RANKS: readonly { minLevel: number; title: string; emoji: string }[] = [
  { minLevel: 1, title: "見習い", emoji: "🐣" },
  { minLevel: 3, title: "ルーキー", emoji: "🌱" },
  { minLevel: 6, title: "単語ハンター", emoji: "🏹" },
  { minLevel: 10, title: "ボキャ戦士", emoji: "⚔️" },
  { minLevel: 15, title: "スコア職人", emoji: "🛠️" },
  { minLevel: 20, title: "TOEIC番長", emoji: "😎" },
  { minLevel: 30, title: "ボキャ賢者", emoji: "🧙" },
  { minLevel: 40, title: "単語王", emoji: "👑" },
  { minLevel: 50, title: "単語神", emoji: "🌟" },
];

export function rankFor(level: number): (typeof RANKS)[number] {
  return [...RANKS].reverse().find((r) => level >= r.minLevel)!;
}

export function addSessionToDaily(d: DailyStats, s: SessionSummary): DailyStats {
  const total = s.correct + s.wrong;
  return {
    sessions: d.sessions + 1,
    correct: d.correct + s.correct,
    maxCombo: Math.max(d.maxCombo, s.maxCombo),
    newWords: d.newWords + s.newWords,
    fevers: d.fevers + s.feverCount,
    bestAccuracy: Math.max(d.bestAccuracy, total === 0 ? 0 : Math.round((s.correct / total) * 100)),
    bestScore: Math.max(d.bestScore ?? 0, s.score ?? 0),
  };
}

/** 今日までの days 日分の記録を古い順に並べる(遊ばなかった日は 0) */
export function recentDays(
  daily: Record<string, DailyStats>,
  today: string,
  days = 30,
): { date: string; sessions: number; correct: number }[] {
  return Array.from({ length: days }, (_, i) => {
    const date = shiftDate(today, i - (days - 1));
    const d = daily[date] ?? EMPTY_DAILY;
    return { date, sessions: d.sessions, correct: d.correct };
  });
}

export function mergeDaily(a: Record<string, DailyStats>, b: Record<string, DailyStats>): Record<string, DailyStats> {
  const merged = { ...b };
  for (const [date, d] of Object.entries(a)) {
    const o = merged[date];
    merged[date] = o
      ? (Object.fromEntries(
          (Object.keys(EMPTY_DAILY) as (keyof DailyStats)[]).map((k) => [k, Math.max(d[k] ?? 0, o[k] ?? 0)]),
        ) as DailyStats)
      : d;
  }
  return merged;
}

// ---- デイリーミッション ----

export type MissionDef = { id: string; label: string; target: number; value: (d: DailyStats) => number };

export const MISSIONS: readonly MissionDef[] = [
  { id: "play2", label: "今日2回遊ぶ", target: 2, value: (d) => d.sessions },
  { id: "correct40", label: "正解を40回する", target: 40, value: (d) => d.correct },
  { id: "combo20", label: "20コンボを出す", target: 20, value: (d) => d.maxCombo },
  // 「新しい単語を覚える」は、全部覚えた人や出題範囲を狭くした人が達成できなくなるので使わない
  { id: "score10k", label: "1回でスコア10,000以上を出す", target: 10000, value: (d) => d.bestScore ?? 0 },
  { id: "fever2", label: "フィーバーを2回出す", target: 2, value: (d) => d.fevers },
  { id: "acc90", label: "正解率90%以上で1回遊ぶ", target: 90, value: (d) => d.bestAccuracy },
];

export const MISSION_GEMS = 10;
export const ALL_CLEAR_GEMS = 15;


/** その日のミッション3つ。日付から決まるので、どの端末でも同じになる */
export function missionsFor(date: string): MissionDef[] {
  return shuffle(MISSIONS, seededRng(hashString(date))).slice(0, 3);
}

export const missionEventId = (date: string, id: string) => `mission:${date}:${id}`;

// ---- ログインボーナスと連続記録 ----

/** today で終わる連続ログイン日数 */
export function currentStreak(dates: readonly string[], today: string): number {
  const set = new Set(dates);
  let streak = 0;
  for (let d = today; set.has(d); d = shiftDate(d, -1)) streak++;
  return streak;
}

export function longestStreak(dates: readonly string[]): number {
  const set = new Set(dates);
  let best = 0;
  for (const d of set) {
    if (set.has(shiftDate(d, -1))) continue;
    let run = 0;
    for (let x = d; set.has(x); x = shiftDate(x, 1)) run++;
    best = Math.max(best, run);
  }
  return best;
}

export function loginBonusGems(streak: number): number {
  return 5 + (streak > 0 && streak % 7 === 0 ? 20 : 0) + (streak > 0 && streak % 30 === 0 ? 100 : 0);
}

export const loginEventId = (date: string) => `login:${date}`;

// ---- 実績 ----

export type AchievementContext = {
  sessions: number;
  bestCombo: number;
  bestScore: number;
  mastered: number;
  bestStreak: number;
  fevers: number;
  /** ここから下は、なくても動く(古いテストや呼び出し用に 0 扱い) */
  level?: number;
  /** 一度でも出題された単語の数 */
  learned?: number;
  totalCorrect?: number;
  totalScore?: number;
  /** ノーミスのプレイで一番多く正解した数 */
  perfectBest?: number;
  /** 1回のプレイで一番多くフィーバーした数 */
  feverBest?: number;
  /** 初期スキンを除いた、持っているスキンの種類 */
  skins?: number;
  /** Lv.MAX のスキンの数 */
  maxedSkins?: number;
  gachaPulls?: number;
  /** 完走したイベントの数(限定スキンを受け取った回数) */
  eventsCleared?: number;
  presents?: number;
  loginDays?: number;
};

export type AchievementGroup = "play" | "score" | "combo" | "words" | "level" | "login" | "collect" | "event";

export const ACHIEVEMENT_GROUPS: Record<AchievementGroup, string> = {
  play: "🎮 プレイ",
  score: "💯 スコア・正解",
  combo: "🔥 コンボ・フィーバー",
  words: "📖 単語",
  level: "⭐ レベル",
  login: "📅 ログイン",
  collect: "🎰 ガチャ・スキン",
  event: "🎉 イベント・プレゼント",
};

export type AchievementDef = {
  id: string;
  label: string;
  description: string;
  gems: number;
  target: number;
  group: AchievementGroup;
  value: (c: AchievementContext) => number;
};

type Def = Omit<AchievementDef, "group">;
const group = (g: AchievementGroup, defs: Def[]): AchievementDef[] => defs.map((d) => ({ ...d, group: g }));

/** ID は台帳に残るので、一度出した ID は変えない(並びと文言は変えてよい) */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  ...group("play", [
    { id: "first", label: "はじめの一歩", description: "初めて遊ぶ", gems: 20, target: 1, value: (c) => c.sessions },
    { id: "play10", label: "常連", description: "10回遊ぶ", gems: 30, target: 10, value: (c) => c.sessions },
    { id: "play50", label: "中毒者", description: "50回遊ぶ", gems: 50, target: 50, value: (c) => c.sessions },
    { id: "play100", label: "ドパミン廃人", description: "100回遊ぶ", gems: 100, target: 100, value: (c) => c.sessions },
    { id: "play200", label: "英単語ジャンキー", description: "200回遊ぶ", gems: 120, target: 200, value: (c) => c.sessions },
    { id: "play500", label: "生ける伝説", description: "500回遊ぶ", gems: 200, target: 500, value: (c) => c.sessions },
  ]),
  ...group("score", [
    { id: "score10k", label: "1万点の壁", description: "1回で10,000点を取る", gems: 20, target: 10_000, value: (c) => c.bestScore },
    { id: "score30k", label: "ハイスコアラー", description: "1回で30,000点を取る", gems: 50, target: 30_000, value: (c) => c.bestScore },
    { id: "score50k", label: "スコアモンスター", description: "1回で50,000点を取る", gems: 80, target: 50_000, value: (c) => c.bestScore },
    { id: "score100k", label: "10万点の向こう側", description: "1回で100,000点を取る", gems: 150, target: 100_000, value: (c) => c.bestScore },
    { id: "total1m", label: "ミリオネア", description: "スコアを合計1,000,000点ためる", gems: 80, target: 1_000_000, value: (c) => c.totalScore ?? 0 },
    { id: "total10m", label: "スコア長者", description: "スコアを合計10,000,000点ためる", gems: 200, target: 10_000_000, value: (c) => c.totalScore ?? 0 },
    { id: "correct500", label: "正解ラッシュ", description: "合計500問正解する", gems: 30, target: 500, value: (c) => c.totalCorrect ?? 0 },
    { id: "correct2000", label: "正解マシーン", description: "合計2,000問正解する", gems: 60, target: 2000, value: (c) => c.totalCorrect ?? 0 },
    { id: "correct10000", label: "1万問の旅", description: "合計10,000問正解する", gems: 150, target: 10_000, value: (c) => c.totalCorrect ?? 0 },
    { id: "perfect20", label: "ノーミス!", description: "1回もまちがえずに20問正解する", gems: 30, target: 20, value: (c) => c.perfectBest ?? 0 },
    { id: "perfect40", label: "完全無欠", description: "1回もまちがえずに40問正解する", gems: 80, target: 40, value: (c) => c.perfectBest ?? 0 },
  ]),
  ...group("combo", [
    { id: "combo10", label: "コンボデビュー", description: "10コンボを出す", gems: 10, target: 10, value: (c) => c.bestCombo },
    { id: "combo20", label: "コンボ見習い", description: "20コンボを出す", gems: 20, target: 20, value: (c) => c.bestCombo },
    // 1回90秒で、正解のあと次の問題まで 0.65 秒かかるので、70コンボくらいが上限(ID は前の目標のまま)
    { id: "combo50", label: "コンボ職人", description: "40コンボを出す", gems: 50, target: 40, value: (c) => c.bestCombo },
    { id: "combo100", label: "コンボの神", description: "60コンボを出す", gems: 100, target: 60, value: (c) => c.bestCombo },
    { id: "fever1", label: "はじめてのフィーバー", description: "フィーバーを出す", gems: 10, target: 1, value: (c) => c.fevers },
    { id: "fever30", label: "フィーバー常習犯", description: "フィーバーを合計30回出す", gems: 50, target: 30, value: (c) => c.fevers },
    { id: "fever100", label: "お祭り男", description: "フィーバーを合計100回出す", gems: 100, target: 100, value: (c) => c.fevers },
    { id: "feverBest3", label: "フィーバー3連発", description: "1回のプレイでフィーバーを3回出す", gems: 50, target: 3, value: (c) => c.feverBest ?? 0 },
  ]),
  ...group("words", [
    { id: "learn50", label: "単語との出会い", description: "50語を学習する", gems: 20, target: 50, value: (c) => c.learned ?? 0 },
    { id: "learn300", label: "語彙が増えてきた", description: "300語を学習する", gems: 40, target: 300, value: (c) => c.learned ?? 0 },
    { id: "learn1000", label: "単語マニア", description: "1,000語を学習する", gems: 80, target: 1000, value: (c) => c.learned ?? 0 },
    { id: "learn2000", label: "単語の海", description: "2,000語を学習する", gems: 150, target: 2000, value: (c) => c.learned ?? 0 },
    { id: "master1", label: "はじめてのマスター", description: "1語マスターする", gems: 10, target: 1, value: (c) => c.mastered },
    { id: "master10", label: "単語ハンター", description: "10語マスターする", gems: 30, target: 10, value: (c) => c.mastered },
    { id: "master100", label: "単語コレクター", description: "100語マスターする", gems: 60, target: 100, value: (c) => c.mastered },
    { id: "master500", label: "歩く辞書", description: "500語マスターする", gems: 100, target: 500, value: (c) => c.mastered },
    { id: "master1000", label: "生きた辞書", description: "1,000語マスターする", gems: 200, target: 1000, value: (c) => c.mastered },
  ]),
  ...group("level", [
    { id: "level5", label: "駆け出し", description: "プレイヤーレベル5になる", gems: 20, target: 5, value: (c) => c.level ?? 0 },
    { id: "level10", label: "一人前", description: "プレイヤーレベル10になる", gems: 40, target: 10, value: (c) => c.level ?? 0 },
    { id: "level20", label: "ベテラン", description: "プレイヤーレベル20になる", gems: 80, target: 20, value: (c) => c.level ?? 0 },
    { id: "level30", label: "達人", description: "プレイヤーレベル30になる", gems: 120, target: 30, value: (c) => c.level ?? 0 },
    { id: "level50", label: "単語神", description: "プレイヤーレベル50になる", gems: 300, target: 50, value: (c) => c.level ?? 0 },
  ]),
  ...group("login", [
    { id: "streak3", label: "三日坊主卒業", description: "3日連続でログインする", gems: 10, target: 3, value: (c) => c.bestStreak },
    { id: "streak7", label: "1週間連続", description: "7日連続でログインする", gems: 30, target: 7, value: (c) => c.bestStreak },
    { id: "streak30", label: "1か月連続", description: "30日連続でログインする", gems: 100, target: 30, value: (c) => c.bestStreak },
    { id: "streak100", label: "100日連続", description: "100日連続でログインする", gems: 300, target: 100, value: (c) => c.bestStreak },
    { id: "days30", label: "通算30日", description: "合計30日ログインする", gems: 40, target: 30, value: (c) => c.loginDays ?? 0 },
    { id: "days100", label: "通算100日", description: "合計100日ログインする", gems: 100, target: 100, value: (c) => c.loginDays ?? 0 },
    { id: "days365", label: "1年の相棒", description: "合計365日ログインする", gems: 300, target: 365, value: (c) => c.loginDays ?? 0 },
  ]),
  ...group("collect", [
    { id: "gacha1", label: "はじめてのガチャ", description: "ガチャを1回引く", gems: 10, target: 1, value: (c) => c.gachaPulls ?? 0 },
    { id: "gacha50", label: "ガチャ好き", description: "ガチャを合計50回引く", gems: 40, target: 50, value: (c) => c.gachaPulls ?? 0 },
    { id: "gacha200", label: "ガチャ沼", description: "ガチャを合計200回引く", gems: 100, target: 200, value: (c) => c.gachaPulls ?? 0 },
    { id: "skins10", label: "おしゃれさん", description: "スキンを10種類集める", gems: 30, target: 10, value: (c) => c.skins ?? 0 },
    { id: "skins25", label: "コレクター", description: "スキンを25種類集める", gems: 80, target: 25, value: (c) => c.skins ?? 0 },
    { id: "maxSkin1", label: "推しスキン", description: "スキンを1つLv.MAXにする", gems: 50, target: 1, value: (c) => c.maxedSkins ?? 0 },
    { id: "maxSkin5", label: "スキンを極めし者", description: "スキンを5つLv.MAXにする", gems: 150, target: 5, value: (c) => c.maxedSkins ?? 0 },
  ]),
  ...group("event", [
    { id: "event1", label: "イベント完走", description: "週替わりイベントを完走する", gems: 50, target: 1, value: (c) => c.eventsCleared ?? 0 },
    { id: "event4", label: "イベント常連", description: "イベントを4回完走する", gems: 100, target: 4, value: (c) => c.eventsCleared ?? 0 },
    { id: "event12", label: "イベントマスター", description: "イベントを12回完走する", gems: 200, target: 12, value: (c) => c.eventsCleared ?? 0 },
    { id: "present10", label: "プレゼント好き", description: "プレゼントを10個受け取る", gems: 30, target: 10, value: (c) => c.presents ?? 0 },
  ]),
];

/** 台帳から、実績の判定に使う数値を数える */
export function ledgerAchievementStats(ledger: Ledger): Required<
  Pick<AchievementContext, "totalCorrect" | "totalScore" | "perfectBest" | "feverBest" | "gachaPulls" | "eventsCleared" | "presents">
> {
  const stats = { totalCorrect: 0, totalScore: 0, perfectBest: 0, feverBest: 0, gachaPulls: 0, eventsCleared: 0, presents: 0 };
  for (const e of Object.values(ledger)) {
    if (e.stats) {
      stats.totalCorrect += e.stats.correct;
      stats.totalScore += e.stats.score;
      if (e.stats.wrong === 0) stats.perfectBest = Math.max(stats.perfectBest, e.stats.correct);
      stats.feverBest = Math.max(stats.feverBest, e.stats.fevers);
    }
    // ガチャで当たった1枚ごとの記録(gacha:{id}:{n})
    if (/^gacha:[^:]+:\d+$/.test(e.id)) stats.gachaPulls++;
    if (e.id.startsWith("present:")) {
      stats.presents++;
      if (e.id.startsWith("present:event:") && e.skin?.startsWith("ev-")) stats.eventsCleared++;
    }
  }
  return stats;
}

export const achievementEventId = (id: string) => `ach:${id}`;

export const MASTERY_GEMS = 2;
export const masteryEventId = (senseId: string) => `master:${senseId}`;

/**
 * まだ受け取っていない報酬(ミッション・全達成ボーナス・実績・単語マスター)を台帳のイベントとして返す。
 * 受け取り済みかは台帳の ID で判定するので、何度呼んでも二重にはならない。
 */
export function pendingRewards(args: {
  ledger: Ledger;
  today: string;
  daily: DailyStats;
  achievement: AchievementContext;
  masteredWords: readonly { id: string; word: string }[];
  now: number;
}): LedgerEvent[] {
  const { ledger, today, daily, achievement, masteredWords, now } = args;
  const events: LedgerEvent[] = [];
  const add = (e: Omit<LedgerEvent, "at">) => {
    if (!ledger[e.id]) events.push({ ...e, at: now });
  };

  const missions = missionsFor(today);
  for (const m of missions) {
    if (m.value(daily) >= m.target) {
      add({ id: missionEventId(today, m.id), label: ja("ミッション達成:{label}", { label: m.label }), gems: MISSION_GEMS });
    }
  }
  if (missions.every((m) => m.value(daily) >= m.target)) {
    add({ id: missionEventId(today, "all"), label: ja("ミッション全達成ボーナス"), gems: ALL_CLEAR_GEMS });
  }
  for (const a of ACHIEVEMENTS) {
    if (a.value(achievement) >= a.target) {
      add({ id: achievementEventId(a.id), label: ja("実績解除:{label}", { label: a.label }), gems: a.gems });
    }
  }
  for (const w of masteredWords) {
    add({ id: masteryEventId(w.id), label: ja("マスター:{word}", { word: w.word }), gems: MASTERY_GEMS });
  }
  return events;
}
