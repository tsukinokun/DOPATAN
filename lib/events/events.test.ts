import { describe, expect, it } from "vitest";
import { skinRates } from "@/lib/economy/gacha";
import { ticketBalance, type Ledger, type LedgerEvent, type PlayStats } from "@/lib/economy/ledger";
import { MISSIONS } from "@/lib/economy/rewards";
import { ticketFits, usableTickets } from "@/lib/economy/tickets";
import { getSkin, SKINS } from "@/lib/skins";
import { ANCHOR_MISSION, bingo, cardFor, CELLS, completedLines, SINGLE_MISSIONS, TOTAL_MISSIONS } from "./bingo";
import { boss, bossAt, TOTAL_HP } from "./boss";
import { eventAt, eventPresents, EVENTS, playsOfWeek, simulate } from "./index";
import { SEASON_EVENTS, seasonAt, seasonPlays, seasonPresents, simulateSeason } from "./season";
import { stamp, stampsOf } from "./stamp";
import { drawOf, FORTUNES, fukuOf, isNewYearsDay, TOTAL_FUKU } from "./omikuji";
import { isChristmasDay, ornamentsOf, TOTAL_ORNAMENTS, tree } from "./tree";
import { BOARD, diceCount, sugoroku } from "./sugoroku";
import { isFinished, runEvent, type EventId, type Play } from "./types";
import { eventForWeek, timeLeftLabel, weekKey, weekStart } from "./week";

const WEEK = "2026-11-02";
const START = Date.parse("2026-11-02T00:00:00+09:00");

const TYPICAL: PlayStats = { score: 9000, correct: 22, wrong: 3, maxCombo: 14, fevers: 1, newWords: 0 };
const GREAT: PlayStats = { score: 16000, correct: 31, wrong: 1, maxCombo: 36, fevers: 3, newWords: 0 };

/** ふつうのプレイ4回に1回、調子のいいプレイが混ざる(新しい単語は0のまま) */
function plays(n: number, base = START): Play[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `session:test-${i}`,
    at: base + i * 60_000,
    stats: i % 5 === 4 ? GREAT : TYPICAL,
  }));
}

const finished = (id: EventId, n: number) => {
  const rules = EVENTS[id];
  const final = rules.milestones(WEEK).find((m) => m.final)!.id;
  return simulate(id, plays(n), WEEK).run.reached.includes(final);
};

describe("week", () => {
  it("switches on Monday 0:00 in Japan", () => {
    expect(weekKey(weekStart(Date.parse("2026-11-01T23:59:59+09:00")))).toBe("2026-10-26");
    expect(weekKey(weekStart(Date.parse("2026-11-02T00:00:00+09:00")))).toBe("2026-11-02");
    expect(weekKey(weekStart(Date.parse("2026-11-04T15:00:00Z")))).toBe("2026-11-02");
  });

  it("rotates the four events in order", () => {
    const at = (d: string) => eventForWeek(weekStart(Date.parse(`${d}T12:00:00+09:00`)));
    expect(["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"].map(at)).toEqual([
      "sugoroku",
      "bingo",
      "boss",
      "stamp",
      "sugoroku",
    ]);
    expect(at("2026-10-19")).toBe("stamp");
  });

  it("labels the time left", () => {
    expect(timeLeftLabel(START + 5 * 3600_000, START)).toBe("あと5時間");
    expect(timeLeftLabel(START + 3 * 86400_000, START)).toBe("あと3日");
  });
});

describe("difficulty", () => {
  for (const id of Object.keys(EVENTS) as EventId[]) {
    it(`${id}: about 35 plays finish it, 15 do not`, () => {
      expect(finished(id, 35)).toBe(true);
      expect(finished(id, 15)).toBe(false);
    });

    it(`${id}: the same plays always give the same result`, () => {
      expect(simulate(id, plays(20), WEEK)).toEqual(simulate(id, plays(20), WEEK));
    });

    it(`${id}: milestones have unique ids, one final reward with the limited skin`, () => {
      const ms = EVENTS[id].milestones(WEEK);
      expect(new Set(ms.map((m) => m.id)).size).toBe(ms.length);
      const finals = ms.filter((m) => m.final);
      expect(finals).toHaveLength(1);
      expect(finals[0].reward.skin).toBe(EVENTS[id].limitedSkin);
      expect(getSkin(EVENTS[id].limitedSkin)?.limited).toBe(true);
    });
  }
});

describe("sugoroku", () => {
  it("rolls more dice for great plays", () => {
    expect(diceCount(22, 1)).toBe(1);
    expect(diceCount(30, 1)).toBe(2);
    expect(diceCount(31, 2)).toBe(3);
  });

  it("moves by the dice and stops at the goal", () => {
    const run = runEvent(sugoroku, plays(60), WEEK);
    expect(run.state.position).toBe(BOARD);
    for (const d of run.details) {
      expect(d.landed).toBe(Math.min(BOARD, d.from + d.dice.reduce((a, b) => a + b, 0)));
      expect(d.dice.every((x) => x >= 1 && x <= 6)).toBe(true);
    }
  });
});

describe("bingo", () => {
  it("builds the same 16-cell card for everyone each week, always with the 30-plays cell", () => {
    const card = cardFor(WEEK);
    expect(card).toHaveLength(CELLS);
    expect(new Set(card.map((m) => m.id)).size).toBe(CELLS);
    expect(card.map((m) => m.id)).toContain(ANCHOR_MISSION.id);
    expect(cardFor(WEEK)).toEqual(card);
    expect(cardFor("2026-11-30").map((m) => m.id)).not.toEqual(card.map((m) => m.id));
  });

  it("never uses missions that can get stuck (new words etc.)", () => {
    // 新しい単語の数を変えても、どのお題の結果も変わらない
    const withNew = { ...GREAT, newWords: 999 };
    for (const m of SINGLE_MISSIONS) expect(m.single!(withNew)).toBe(m.single!(GREAT));
    for (const m of [...TOTAL_MISSIONS, ANCHOR_MISSION]) {
      expect(m.single).toBeUndefined();
      expect(m.label).not.toMatch(/新しい|マスター|リスニング|つづり/);
    }
    for (const m of SINGLE_MISSIONS) expect(m.label).not.toMatch(/新しい|マスター|リスニング|つづり/);
  });

  it("counts lines and opens cells", () => {
    const opened = Array(CELLS).fill(false);
    [0, 1, 2, 3].forEach((i) => (opened[i] = true));
    expect(completedLines(opened)).toEqual([0]);
    const run = runEvent(bingo, plays(35), WEEK);
    expect(run.state.opened.every(Boolean)).toBe(true);
    expect(completedLines(run.state.opened)).toHaveLength(10);
  });
});

describe("boss", () => {
  it("finds the current boss from the total damage", () => {
    expect(bossAt(0)).toEqual({ index: 0, hpLeft: 1000, hp: 1000 });
    expect(bossAt(1500)).toEqual({ index: 1, hpLeft: 1300, hp: 1800 });
    expect(bossAt(TOTAL_HP).index).toBe(5);
    const run = runEvent(boss, plays(3), WEEK);
    expect(run.state.damage).toBe(3 * (22 * 10 + 14 * 5 + 100));
    expect(run.reached).toEqual(["b1half", "b1down"]);
  });
});

describe("stamp", () => {
  it("gives extra stamps for a good score and accuracy", () => {
    expect(stampsOf(TYPICAL)).toBe(2);
    expect(stampsOf(GREAT)).toBe(3);
    expect(stampsOf({ ...TYPICAL, score: 100, correct: 3, wrong: 0 })).toBe(1);
    expect(runEvent(stamp, plays(5), WEEK).reached).toEqual(["s5", "s10"]);
  });
});

describe("plays and presents", () => {
  const session = (id: string, at: number, stats?: PlayStats): LedgerEvent => ({ id, at, label: "", coins: 10, stats });

  it("only counts this week's plays that have stats", () => {
    const ledger: Ledger = Object.fromEntries(
      [
        session("session:last", START - 1, TYPICAL),
        session("session:old", START + 10),
        session("session:b", START + 5, TYPICAL),
        session("session:a", START + 5, TYPICAL),
        session("session:next", START + 7 * 86400_000, TYPICAL),
      ].map((e) => [e.id, e]),
    );
    expect(playsOfWeek(ledger, START).map((p) => p.id)).toEqual(["session:a", "session:b"]);
  });

  it("turns reached rewards into presents that expire a week after the event", () => {
    const ledger: Ledger = Object.fromEntries(plays(5).map((p) => [p.id, session(p.id, p.at, p.stats)]));
    const now = START + 3600_000;
    expect(eventAt(now).id).toBe("bingo");
    const presents = eventPresents(ledger, now, "stamp");
    expect(presents.map((p) => p.id)).toEqual([`${WEEK}:s5`, `${WEEK}:s10`]);
    expect(presents[0]).toMatchObject({ source: "event", coins: 200, startsAt: START, expiresAt: START + 14 * 86400_000 });

    // 先週の報酬も、翌週のプレゼントボックスに期限まで残る
    const thisWeek = eventPresents(ledger, now).map((p) => p.id);
    expect(thisWeek.length).toBeGreaterThan(0);
    const nextWeek = START + 7 * 86400_000 + 3600_000;
    expect(eventPresents(ledger, nextWeek).map((p) => p.id)).toEqual(expect.arrayContaining(thisWeek));
    // 2週間前の分はもう作らない
    expect(eventPresents(ledger, START + 14 * 86400_000 + 3600_000)).toEqual([]);
  });
});

describe("tickets", () => {
  it("sums tickets from the ledger and checks which skins they fit", () => {
    const ledger: Ledger = {
      a: { id: "a", at: 1, label: "", tickets: { SR: 2, ANY: 1 } },
      b: { id: "b", at: 2, label: "", tickets: { SR: -1 }, skin: "bg-space" },
    };
    expect(ticketBalance(ledger)).toEqual({ N: 0, R: 0, SR: 1, SSR: 0, ANY: 1 });
    const sr = getSkin("bg-space")!;
    const n = getSkin("bg-mint")!;
    expect(ticketFits("SR", sr)).toBe(true);
    expect(ticketFits("SR", n)).toBe(false);
    expect(ticketFits("ANY", n)).toBe(true);
    expect(usableTickets(ticketBalance(ledger), sr)).toEqual(["SR", "ANY"]);
    expect(usableTickets(ticketBalance(ledger), n)).toEqual(["ANY"]);
  });
});

describe("limited skins and missions", () => {
  it("keeps limited skins out of the gacha", () => {
    const limited = SKINS.filter((s) => s.limited).map((s) => s.id);
    expect(limited).toHaveLength(10);
    for (const kind of ["normal", "rare"] as const) {
      for (const { skin } of skinRates(kind)) expect(limited).not.toContain(skin.id);
    }
  });

  it("has no daily mission that can get stuck", () => {
    expect(MISSIONS.map((m) => m.id)).not.toContain("new5");
  });
});

describe("christmas season", () => {
  const XMAS_START = Date.parse("2026-12-22T00:00:00+09:00");
  const at = (iso: string, stats: PlayStats = GREAT): Play => ({ id: `session:${iso}`, at: Date.parse(iso), stats });
  const toLedger = (ps: Play[]): Ledger =>
    Object.fromEntries(ps.map((p) => [p.id, { id: p.id, at: p.at, label: "play", stats: p.stats } as LedgerEvent]));

  it("is open only from 12/22 to 12/28 in Japan", () => {
    expect(seasonAt(Date.parse("2026-12-21T23:59:59+09:00"))).toBeNull();
    expect(seasonAt(XMAS_START)?.id).toBe("xmas2026");
    expect(seasonAt(Date.parse("2026-12-28T23:59:59+09:00"))?.id).toBe("xmas2026");
    expect(seasonAt(Date.parse("2026-12-29T00:00:00+09:00"))).toBeNull();
  });

  it("counts ornaments by score and accuracy, doubled on Christmas Day", () => {
    const low: PlayStats = { score: 3000, correct: 5, wrong: 6, maxCombo: 2, fevers: 0, newWords: 0 };
    expect(ornamentsOf(low, Date.parse("2026-12-23T12:00:00+09:00"))).toBe(1);
    expect(ornamentsOf(TYPICAL, Date.parse("2026-12-23T12:00:00+09:00"))).toBe(2);
    expect(ornamentsOf(GREAT, Date.parse("2026-12-23T12:00:00+09:00"))).toBe(3);
    expect(ornamentsOf(GREAT, Date.parse("2026-12-25T00:00:00+09:00"))).toBe(6);
    expect(ornamentsOf(GREAT, Date.parse("2026-12-25T23:59:59+09:00"))).toBe(6);
    expect(ornamentsOf(GREAT, Date.parse("2026-12-26T00:00:00+09:00"))).toBe(3);
    expect(isChristmasDay(Date.parse("2026-12-24T23:00:00Z"))).toBe(true);
  });

  it("ignores plays outside the season and gives the three skins at 20, 40 and 50", () => {
    const s = SEASON_EVENTS[0];
    const ps = [
      at("2026-12-21T23:00:00+09:00"),
      ...Array.from({ length: 17 }, (_, i) => at(`2026-12-23T${String(i + 1).padStart(2, "0")}:00:00+09:00`)),
      at("2026-12-29T01:00:00+09:00"),
    ];
    const run = simulateSeason(s, seasonPlays(toLedger(ps), s));
    expect(run.kind === "tree" && run.state.ornaments).toBe(TOTAL_ORNAMENTS);
    const skins = tree.milestones(s.id).filter((m) => m.reward.skin);
    expect(skins.map((m) => [m.id, m.reward.skin])).toEqual([
      ["t20", "ev-xmas-bg"],
      ["t40", "ev-xmas-fx"],
      ["t50", "ev-xmas-snd"],
    ]);
    expect(run.reached).toContain("t50");
    for (const id of s.skins) expect(getSkin(id)?.limited).toBe(true);
  });

  it("delivers presents until 7 days after the end, separately from the weekly event", () => {
    const ledger = toLedger(Array.from({ length: 7 }, (_, i) => at(`2026-12-23T1${i}:00:00+09:00`)));
    const during = seasonPresents(ledger, Date.parse("2026-12-24T12:00:00+09:00"));
    expect(during.map((p) => p.id)).toContain("xmas2026:t20");
    expect(during.find((p) => p.id === "xmas2026:t20")?.skin).toBe("ev-xmas-bg");
    expect(during[0].expiresAt).toBe(Date.parse("2027-01-05T00:00:00+09:00"));
    expect(seasonPresents(ledger, Date.parse("2027-01-04T12:00:00+09:00")).length).toBe(during.length);
    expect(seasonPresents(ledger, Date.parse("2027-01-05T00:00:00+09:00"))).toEqual([]);
    const weekly = eventPresents(ledger, Date.parse("2026-12-24T12:00:00+09:00")).map((p) => p.id);
    expect(weekly.some((id) => id.startsWith("xmas2026:"))).toBe(false);
    expect(eventAt(Date.parse("2026-12-24T12:00:00+09:00")).id).toBe("sugoroku");
  });
});

describe("new year season", () => {
  const at = (iso: string, stats: PlayStats = GREAT, id = `session:${iso}`): Play => ({ id, at: Date.parse(iso), stats });
  const toLedger = (ps: Play[]): Ledger =>
    Object.fromEntries(ps.map((p) => [p.id, { id: p.id, at: p.at, label: "play", stats: p.stats } as LedgerEvent]));

  it("is open only from 1/1 to 1/7 in Japan, right after Christmas", () => {
    expect(seasonAt(Date.parse("2026-12-31T23:59:59+09:00"))).toBeNull();
    expect(seasonAt(Date.parse("2027-01-01T00:00:00+09:00"))?.id).toBe("newyear2027");
    expect(seasonAt(Date.parse("2027-01-07T23:59:59+09:00"))?.id).toBe("newyear2027");
    expect(seasonAt(Date.parse("2027-01-08T00:00:00+09:00"))).toBeNull();
  });

  it("draws the same fortune for the same play, roughly at the listed rates", () => {
    expect(drawOf("session:abc")).toBe(drawOf("session:abc"));
    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const f = drawOf(`session:x-${i}`).id;
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    for (const f of FORTUNES) expect(Math.abs((counts.get(f.id) ?? 0) / 40 - f.weight)).toBeLessThan(4);
  });

  it("adds score and accuracy bonuses, doubled on New Year's Day", () => {
    const low: PlayStats = { score: 3000, correct: 5, wrong: 6, maxCombo: 2, fevers: 0, newWords: 0 };
    const p = at("2027-01-03T12:00:00+09:00", low, "session:same");
    const base = drawOf("session:same").fuku;
    expect(fukuOf(p)).toBe(base);
    expect(fukuOf({ ...p, stats: GREAT })).toBe(base + 2);
    expect(fukuOf({ ...p, stats: GREAT, at: Date.parse("2027-01-01T23:59:59+09:00") })).toBe((base + 2) * 2);
    expect(isNewYearsDay(Date.parse("2026-12-31T15:00:00Z"))).toBe(true);
    expect(isNewYearsDay(Date.parse("2027-01-02T00:00:00+09:00"))).toBe(false);
  });

  it("ignores plays outside the season and gives the three skins at 40, 80 and 100", () => {
    const s = SEASON_EVENTS.find((e) => e.id === "newyear2027")!;
    const ps = [
      at("2026-12-31T23:00:00+09:00"),
      ...Array.from({ length: 34 }, (_, i) => at(`2027-01-0${2 + (i % 5)}T${String(i % 24).padStart(2, "0")}:${String(i).padStart(2, "0")}:00+09:00`)),
      at("2027-01-08T01:00:00+09:00"),
    ];
    const run = simulateSeason(s, seasonPlays(toLedger(ps), s));
    expect(run.kind === "omikuji" && run.state.fuku).toBe(TOTAL_FUKU);
    expect(run.reached).toContain("f100");
    const skins = s.rules.milestones(s.id).filter((m) => m.reward.skin);
    expect(skins.map((m) => [m.id, m.reward.skin])).toEqual([
      ["f40", "ev-ny-bg"],
      ["f80", "ev-ny-fx"],
      ["f100", "ev-ny-snd"],
    ]);
    for (const id of s.skins) expect(getSkin(id)?.limited).toBe(true);
    const presents = seasonPresents(toLedger(ps), Date.parse("2027-01-05T12:00:00+09:00"));
    expect(presents.find((p) => p.id === "newyear2027:f40")?.skin).toBe("ev-ny-bg");
    expect(presents.every((p) => p.id.startsWith("newyear2027:"))).toBe(true);
    expect(presents[0].expiresAt).toBe(Date.parse("2027-01-15T00:00:00+09:00"));
  });
});

describe("isFinished", () => {
  it("is true only once the final milestone is reached", () => {
    const milestones = [
      { id: "a", label: "", reward: {} },
      { id: "goal", label: "", reward: {}, final: true },
    ];
    expect(isFinished([], milestones)).toBe(false);
    expect(isFinished(["a"], milestones)).toBe(false);
    expect(isFinished(["a", "goal"], milestones)).toBe(true);
  });
});
