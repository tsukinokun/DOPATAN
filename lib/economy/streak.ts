import type { Ledger, LedgerEvent, Tickets } from "./ledger";
import { dateKey, shiftDate } from "./rewards";
import { ja } from "@/lib/i18n";

/**
 * 継続報酬:1回でも遊んだ日を数え、7日で1周するカレンダーと節目の報酬を渡す。
 * 遊んだ日は台帳のプレイ報酬から、お休み券を使った日は台帳の `freeze:{日付}` から求めるので、
 * 新しい保存項目は無く、端末をまたいでも同じになる。
 */

export type StreakReward = { coins?: number; gems?: number; tickets?: Tickets; freezes?: number };

/** お休み券を持てる枚数 */
export const FREEZE_MAX = 2;
/** 7日目にお休み券が満杯だったときに代わりに渡すジェム */
export const FREEZE_FULL_GEMS = 20;

/** 7日で1周するカレンダー(1日目〜7日目) */
export const STREAK_CALENDAR: readonly StreakReward[] = [
  { coins: 50 },
  { gems: 5 },
  { coins: 100 },
  { gems: 10 },
  { coins: 150 },
  { gems: 15 },
  { gems: 30, tickets: { R: 1 }, freezes: 1 },
];

/** 節目の報酬(カレンダーに足す)。365日より先は100日ごと */
export const STREAK_MILESTONES: readonly { days: number; reward: StreakReward }[] = [
  { days: 14, reward: { gems: 50 } },
  { days: 30, reward: { gems: 100, tickets: { SR: 1 } } },
  { days: 50, reward: { gems: 150 } },
  { days: 100, reward: { gems: 300, tickets: { SSR: 1 } } },
  { days: 200, reward: { gems: 500 } },
  { days: 365, reward: { gems: 1000, tickets: { ANY: 1 } } },
];
const LATER_MILESTONE_EVERY = 100;
const LATER_MILESTONE: StreakReward = { gems: 300 };

export function milestoneReward(days: number): StreakReward | null {
  const fixed = STREAK_MILESTONES.find((m) => m.days === days);
  if (fixed) return fixed.reward;
  const last = STREAK_MILESTONES[STREAK_MILESTONES.length - 1].days;
  return days > last && days % LATER_MILESTONE_EVERY === 0 ? LATER_MILESTONE : null;
}

/** days より後の、いちばん近い節目の日数 */
export function nextMilestone(days: number): number {
  const fixed = STREAK_MILESTONES.find((m) => m.days > days);
  if (fixed) return fixed.days;
  return (Math.floor(days / LATER_MILESTONE_EVERY) + 1) * LATER_MILESTONE_EVERY;
}

/** カレンダーの何日目か(1〜7) */
export const calendarDay = (days: number) => ((Math.max(1, days) - 1) % STREAK_CALENDAR.length) + 1;

export const streakEventId = (date: string) => `streak:${date}`;
export const freezeEventId = (date: string) => `freeze:${date}`;

export function playDates(ledger: Ledger): Set<string> {
  const dates = new Set<string>();
  for (const e of Object.values(ledger)) if (e.id.startsWith("session:")) dates.add(dateKey(e.at));
  return dates;
}

export function freezeBalance(ledger: Ledger): number {
  return Object.values(ledger).reduce((sum, e) => sum + (e.freezes ?? 0), 0);
}

/** 遊んだ日と、お休み券で守った日 */
function coveredDates(ledger: Ledger): Set<string> {
  const dates = playDates(ledger);
  for (const e of Object.values(ledger)) if (e.id.startsWith("freeze:")) dates.add(e.id.slice("freeze:".length));
  return dates;
}

function countBack(covered: Set<string>, from: string): number {
  let days = 0;
  for (let d = from; covered.has(d); d = shiftDate(d, -1)) days++;
  return days;
}

/**
 * 今の連続日数。今日まだ遊んでいなくても、昨日まで続いていれば昨日までの日数を返す
 * (ホームで「今日遊ぶと N+1日」と見せるため)。
 */
export function playStreak(ledger: Ledger, today: string): { days: number; playedToday: boolean } {
  const covered = coveredDates(ledger);
  const playedToday = covered.has(today);
  return { days: countBack(covered, playedToday ? today : shiftDate(today, -1)), playedToday };
}

/**
 * 今日遊んだときに使うお休み券の日付。前に続けた日から今日までの空きが、持っている枚数以下なら空いた日すべて。
 * 足りなければ使わない(連続は1日目からになる)。
 */
export function freezesToUse(ledger: Ledger, today: string): string[] {
  const covered = coveredDates(ledger);
  const owned = freezeBalance(ledger);
  for (let gap = 0; gap <= owned; gap++) {
    if (!covered.has(shiftDate(today, -(gap + 1)))) continue;
    return Array.from({ length: gap }, (_, i) => shiftDate(today, -(i + 1))).reverse();
  }
  return [];
}

export type StreakInfo = {
  days: number;
  calendarDay: number;
  /** 節目に届いたときの日数 */
  milestone: number | null;
  /** この日に使ったお休み券の枚数 */
  freezeUsed: number;
  /** 受け取ったあとのお休み券の枚数 */
  freezes: number;
};

function addReward(a: StreakReward, b: StreakReward | null): StreakReward {
  if (!b) return a;
  const tickets: Tickets = { ...a.tickets };
  for (const [k, n] of Object.entries(b.tickets ?? {}) as [keyof Tickets, number][]) tickets[k] = (tickets[k] ?? 0) + n;
  return {
    coins: (a.coins ?? 0) + (b.coins ?? 0) || undefined,
    gems: (a.gems ?? 0) + (b.gems ?? 0) || undefined,
    tickets: Object.keys(tickets).length > 0 ? tickets : undefined,
    freezes: (a.freezes ?? 0) + (b.freezes ?? 0) || undefined,
  };
}

const shortDate = (date: string) => date.slice(5).replace("-", "/").replace(/^0/, "").replace("/0", "/");

/**
 * その日の最初のプレイのあとに呼ぶ:お休み券を使い、継続報酬を渡すイベント。
 * 今日の分を受け取り済み、またはまだ今日遊んでいなければ null。
 */
export function streakRewardEvents(
  ledger: Ledger,
  today: string,
  now: number,
): { events: LedgerEvent[]; info: StreakInfo } | null {
  if (ledger[streakEventId(today)] || !playDates(ledger).has(today)) return null;
  const freezeEvents: LedgerEvent[] = freezesToUse(ledger, today).map((date) => ({
    id: freezeEventId(date),
    at: now,
    label: ja("お休み券で連続を守った({shortDate})", { shortDate: shortDate(date) }),
    freezes: -1,
  }));
  const next: Ledger = { ...ledger, ...Object.fromEntries(freezeEvents.map((e) => [e.id, e])) };
  const { days } = playStreak(next, today);
  const day = calendarDay(days);
  const owned = freezeBalance(next);
  let reward: StreakReward = { ...STREAK_CALENDAR[day - 1] };
  if (reward.freezes && owned + reward.freezes > FREEZE_MAX) {
    reward = { ...reward, freezes: undefined, gems: (reward.gems ?? 0) + FREEZE_FULL_GEMS };
  }
  const milestone = milestoneReward(days);
  reward = addReward(reward, milestone);
  const event: LedgerEvent = {
    id: streakEventId(today),
    at: now,
    label: milestone ? ja("継続ボーナス({days}日達成!)", { days }) : ja("継続ボーナス({days}日目)", { days }),
    ...(reward.coins && { coins: reward.coins }),
    ...(reward.gems && { gems: reward.gems }),
    ...(reward.tickets && { tickets: reward.tickets }),
    ...(reward.freezes && { freezes: reward.freezes }),
  };
  return {
    events: [...freezeEvents, event],
    info: {
      days,
      calendarDay: day,
      milestone: milestone ? days : null,
      freezeUsed: freezeEvents.length,
      freezes: owned + (reward.freezes ?? 0),
    },
  };
}
