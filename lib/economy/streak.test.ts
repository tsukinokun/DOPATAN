import { describe, expect, it } from "vitest";
import type { Ledger, LedgerEvent } from "./ledger";
import { dateKey } from "./rewards";
import {
  calendarDay,
  FREEZE_FULL_GEMS,
  freezeBalance,
  freezesToUse,
  milestoneReward,
  nextMilestone,
  playDates,
  playStreak,
  STREAK_CALENDAR,
  streakRewardEvents,
} from "./streak";

/** 端末の時刻での、その日の正午 */
const noon = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, 12).getTime();
};

/** 指定した日に1回ずつ遊んだ台帳 */
function played(dates: string[], extra: LedgerEvent[] = []): Ledger {
  const events = [
    ...dates.map((d, i) => ({ id: `session:${i}`, at: noon(d), label: "プレイ報酬", coins: 10 })),
    ...extra,
  ];
  return Object.fromEntries(events.map((e) => [e.id, e]));
}

const freezes = (n: number): LedgerEvent => ({ id: "streak:2000-01-01", at: 0, label: "継続ボーナス", freezes: n });

/** 今日のプレイを足して、継続報酬を受け取る */
function playToday(ledger: Ledger, today: string) {
  const withToday = { ...ledger, "session:today": { id: "session:today", at: noon(today), label: "プレイ報酬" } };
  return streakRewardEvents(withToday, today, noon(today));
}

describe("play streak", () => {
  it("counts the days with a play, not days the app was only opened", () => {
    const ledger = played(["2026-12-10", "2026-12-11", "2026-12-11"]);
    expect([...playDates(ledger)].sort()).toEqual(["2026-12-10", "2026-12-11"]);
    expect(playStreak(ledger, "2026-12-11")).toEqual({ days: 2, playedToday: true });
  });

  it("keeps counting until yesterday when today has no play yet", () => {
    const ledger = played(["2026-12-10", "2026-12-11"]);
    expect(playStreak(ledger, "2026-12-12")).toEqual({ days: 2, playedToday: false });
    expect(playStreak(ledger, "2026-12-13")).toEqual({ days: 0, playedToday: false });
  });

  it("counts across month boundaries", () => {
    const ledger = played(["2026-11-30", "2026-12-01"]);
    expect(playStreak(ledger, "2026-12-01").days).toBe(2);
  });
});

describe("calendar and milestones", () => {
  it("cycles through 7 days", () => {
    expect([1, 2, 7, 8, 14, 15].map(calendarDay)).toEqual([1, 2, 7, 1, 7, 1]);
  });

  it("gives milestone rewards on the set days and every 100 days after a year", () => {
    expect(milestoneReward(13)).toBeNull();
    expect(milestoneReward(14)).toEqual({ gems: 50 });
    expect(milestoneReward(30)?.tickets).toEqual({ SR: 1 });
    expect(milestoneReward(365)?.tickets).toEqual({ ANY: 1 });
    expect(milestoneReward(400)).toEqual({ gems: 300 });
    expect(milestoneReward(450)).toBeNull();
    expect([0, 13, 14, 29, 365, 401].map(nextMilestone)).toEqual([14, 14, 30, 30, 400, 500]);
  });
});

describe("streak rewards", () => {
  it("gives day 1 on the first play and nothing twice on the same day", () => {
    const result = playToday({}, "2026-12-12");
    expect(result?.info).toMatchObject({ days: 1, calendarDay: 1, milestone: null, freezeUsed: 0 });
    expect(result?.events).toEqual([
      expect.objectContaining({ id: "streak:2026-12-12", coins: STREAK_CALENDAR[0].coins }),
    ]);
    const after = { ...Object.fromEntries(result!.events.map((e) => [e.id, e])), ...played(["2026-12-12"]) };
    expect(streakRewardEvents(after, "2026-12-12", noon("2026-12-12"))).toBeNull();
  });

  it("waits until there is a play today", () => {
    expect(streakRewardEvents(played(["2026-12-11"]), "2026-12-12", noon("2026-12-12"))).toBeNull();
  });

  it("gives a ticket and a day off on day 7", () => {
    const ledger = played(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"]);
    const result = playToday(ledger, "2026-12-12")!;
    expect(result.info).toMatchObject({ days: 7, calendarDay: 7, freezes: 1 });
    expect(result.events[0]).toMatchObject({ gems: 30, tickets: { R: 1 }, freezes: 1 });
  });

  it("gives gems instead of a day off when the days off are full", () => {
    const ledger = played(
      ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"],
      [freezes(2)],
    );
    const result = playToday(ledger, "2026-12-12")!;
    expect(result.events[0]).toMatchObject({ gems: 30 + FREEZE_FULL_GEMS, tickets: { R: 1 } });
    expect(result.events[0].freezes).toBeUndefined();
    expect(result.info.freezes).toBe(2);
  });

  it("adds the milestone reward to the calendar reward", () => {
    const dates = Array.from({ length: 13 }, (_, i) => dateKey(noon("2026-12-01") + i * 86_400_000));
    const result = playToday(played(dates), "2026-12-14")!;
    expect(result.info).toMatchObject({ days: 14, calendarDay: 7, milestone: 14 });
    expect(result.events[0]).toMatchObject({ gems: 30 + 50 });
    expect(result.events[0].label).toContain("14日達成");
  });
});

describe("days off", () => {
  it("covers one missed day and keeps the streak", () => {
    const ledger = played(["2026-12-09", "2026-12-10"], [freezes(1)]);
    expect(freezesToUse(ledger, "2026-12-12")).toEqual(["2026-12-11"]);
    const result = playToday(ledger, "2026-12-12")!;
    expect(result.info).toMatchObject({ days: 4, freezeUsed: 1, freezes: 0 });
    expect(result.events[0]).toMatchObject({ id: "freeze:2026-12-11", freezes: -1 });
    const after = { ...ledger, ...Object.fromEntries(result.events.map((e) => [e.id, e])) };
    expect(freezeBalance(after)).toBe(0);
  });

  it("covers two missed days with two days off", () => {
    const ledger = played(["2026-12-09"], [freezes(2)]);
    expect(freezesToUse(ledger, "2026-12-12")).toEqual(["2026-12-10", "2026-12-11"]);
    expect(playToday(ledger, "2026-12-12")!.info.days).toBe(4);
  });

  it("uses none and starts over when there are not enough", () => {
    const ledger = played(["2026-12-09"], [freezes(1)]);
    expect(freezesToUse(ledger, "2026-12-12")).toEqual([]);
    expect(playToday(ledger, "2026-12-12")!.info).toMatchObject({ days: 1, freezeUsed: 0, freezes: 1 });
  });

  it("uses none when yesterday was played", () => {
    expect(freezesToUse(played(["2026-12-11"], [freezes(2)]), "2026-12-12")).toEqual([]);
  });

  it("counts a covered day while today has no play yet", () => {
    const ledger = played(
      ["2026-12-09", "2026-12-10"],
      [freezes(1), { id: "freeze:2026-12-11", at: 0, label: "お休み券", freezes: -1 }],
    );
    expect(playStreak(ledger, "2026-12-12")).toEqual({ days: 3, playedToday: false });
  });
});
