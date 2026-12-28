import type { Ledger } from "@/lib/economy/ledger";
import type { Present } from "@/lib/presents/presents";
import { playsBetween, REWARD_DAYS_AFTER_END } from "./index";
import { tree, type TreeState, type TreeStep } from "./tree";
import { runEvent, type Play, type Run, type SeasonId } from "./types";
import { ja } from "@/lib/i18n";

/** 期間限定の季節イベント。週イベントとは別に、同じプレイで同時に進む */
export type SeasonEvent = {
  id: SeasonId;
  start: number;
  end: number;
  rules: typeof tree;
  /** 限定スキン(届く順) */
  skins: readonly string[];
};

export const SEASON_EVENTS: readonly SeasonEvent[] = [
  {
    id: "xmas2026",
    start: Date.parse("2026-12-22T00:00:00+09:00"),
    end: Date.parse("2026-12-29T00:00:00+09:00"),
    rules: tree,
    skins: ["ev-xmas-bg", "ev-xmas-fx", "ev-xmas-snd"],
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

export function simulateSeason(s: SeasonEvent, plays: readonly Play[]): Run<TreeState, TreeStep> {
  return runEvent(s.rules, plays, s.id);
}

/** 季節イベントで届いた報酬。期間中から、終了の7日後まで受け取れる */
export function seasonPresents(ledger: Ledger, now: number): Present[] {
  return SEASON_EVENTS.filter((s) => s.start <= now && now < s.end + REWARD_DAYS_AFTER_END * DAY_MS).flatMap(
    (s) => {
      const { reached } = simulateSeason(s, seasonPlays(ledger, s));
      const milestones = new Map(s.rules.milestones(s.id).map((m) => [m.id, m]));
      return reached.map((id): Present => {
        const m = milestones.get(id)!;
        return {
          id: `${s.id}:${id}`,
          source: "event",
          title: `${s.rules.emoji} ${s.rules.name}:${m.label}`,
          message: m.reward.skin ? ja("限定スキンをお届けします。メリークリスマス!") : ja("クリスマスイベントの報酬です。"),
          ...m.reward,
          startsAt: s.start,
          expiresAt: s.end + REWARD_DAYS_AFTER_END * DAY_MS,
        };
      });
    },
  );
}
