import type { Ledger } from "@/lib/economy/ledger";
import type { Present } from "@/lib/presents/presents";
import { playsBetween, REWARD_DAYS_AFTER_END } from "./index";
import { omikuji, type OmikujiState, type OmikujiStep } from "./omikuji";
import { tree, type TreeState, type TreeStep } from "./tree";
import { runEvent, type Milestone, type Play, type Run, type SeasonId } from "./types";
import { ja } from "@/lib/i18n";

type SeasonBase = {
  id: SeasonId;
  start: number;
  end: number;
  /** 限定スキン(届く順) */
  skins: readonly string[];
  /** バナーの上に出す小さな見出し */
  label: string;
  /** ルールの最後に出す期間の説明 */
  period: string;
  /** 2倍の日に出す一言 */
  doubled: string;
  /** プレゼントの一言(スキンのとき / それ以外) */
  skinMessage: string;
  rewardMessage: string;
};

/** 期間限定の季節イベント。週イベントとは別に、同じプレイで同時に進む */
export type SeasonEvent = SeasonBase &
  ({ kind: "tree"; rules: typeof tree } | { kind: "omikuji"; rules: typeof omikuji });

export type SeasonRun =
  | ({ kind: "tree" } & Run<TreeState, TreeStep>)
  | ({ kind: "omikuji" } & Run<OmikujiState, OmikujiStep>);

export type SeasonStep = TreeStep | OmikujiStep;

export const SEASON_EVENTS: readonly SeasonEvent[] = [
  {
    id: "xmas2026",
    kind: "tree",
    start: Date.parse("2026-12-22T00:00:00+09:00"),
    end: Date.parse("2026-12-29T00:00:00+09:00"),
    rules: tree,
    skins: ["ev-xmas-bg", "ev-xmas-fx", "ev-xmas-snd"],
    label: ja("期間限定・クリスマス"),
    period: ja("期間は12月22日〜28日(日本時間)。週替わりのイベントとは別に、同じプレイで同時に進みます。"),
    doubled: ja("🎅 クリスマス当日は2倍!"),
    skinMessage: ja("限定スキンをお届けします。メリークリスマス!"),
    rewardMessage: ja("クリスマスイベントの報酬です。"),
  },
  {
    id: "newyear2027",
    kind: "omikuji",
    start: Date.parse("2027-01-01T00:00:00+09:00"),
    end: Date.parse("2027-01-08T00:00:00+09:00"),
    rules: omikuji,
    skins: ["ev-ny-bg", "ev-ny-fx", "ev-ny-snd"],
    label: ja("期間限定・お正月"),
    period: ja("期間は1月1日〜7日(日本時間)。週替わりのイベントとは別に、同じプレイで同時に進みます。"),
    doubled: ja("🎍 元日は2倍!"),
    skinMessage: ja("限定スキンをお届けします。あけましておめでとう!"),
    rewardMessage: ja("お正月イベントの報酬です。"),
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** その時刻に開いている季節イベント(なければ null) */
export function seasonAt(now: number): SeasonEvent | null {
  return SEASON_EVENTS.find((s) => s.start <= now && now < s.end) ?? null;
}

export function seasonPlays(ledger: Ledger, s: SeasonEvent): Play[] {
  return playsBetween(ledger, s.start, s.end);
}

export function simulateSeason(s: SeasonEvent, plays: readonly Play[]): SeasonRun {
  return s.kind === "tree"
    ? { kind: "tree", ...runEvent(s.rules, plays, s.id) }
    : { kind: "omikuji", ...runEvent(s.rules, plays, s.id) };
}

export function seasonMilestones(s: SeasonEvent): Milestone[] {
  return s.rules.milestones(s.id);
}

/** バナーなどに出す進み具合 */
export function seasonProgress(s: SeasonEvent, run: SeasonRun): { value: number; max: number; text: string } {
  return run.kind === "tree" ? tree.progress(run.state, s.id) : omikuji.progress(run.state, s.id);
}

/** 季節イベントで届いた報酬。期間中から、終了の7日後まで受け取れる */
export function seasonPresents(ledger: Ledger, now: number): Present[] {
  return SEASON_EVENTS.filter((s) => s.start <= now && now < s.end + REWARD_DAYS_AFTER_END * DAY_MS).flatMap(
    (s) => {
      const { reached } = simulateSeason(s, seasonPlays(ledger, s));
      const milestones = new Map(seasonMilestones(s).map((m) => [m.id, m]));
      return reached.map((id): Present => {
        const m = milestones.get(id)!;
        return {
          id: `${s.id}:${id}`,
          source: "event",
          title: `${s.rules.emoji} ${s.rules.name}:${m.label}`,
          message: m.reward.skin ? s.skinMessage : s.rewardMessage,
          ...m.reward,
          startsAt: s.start,
          expiresAt: s.end + REWARD_DAYS_AFTER_END * DAY_MS,
        };
      });
    },
  );
}
