import type { PlayStats } from "@/lib/economy/ledger";
import { accuracy, type EventRules, type Milestone } from "./types";
import { ja } from "@/lib/i18n";

export const TIER_SIZE = 10;
export const TIERS = 5;
export const TOTAL_ORNAMENTS = TIER_SIZE * TIERS;

const JST_OFFSET = 9 * 60 * 60 * 1000;

/** クリスマス当日(日本時間の12/25)かどうか */
export function isChristmasDay(at: number): boolean {
  const jst = new Date(at + JST_OFFSET);
  return jst.getUTCMonth() === 11 && jst.getUTCDate() === 25;
}

/** 1回でもらえるオーナメント:1個 + スコア6,000以上で1個 + 正解率90%以上で1個。12/25 は2倍 */
export function ornamentsOf(s: PlayStats, at: number): number {
  const base = 1 + (s.score >= 6000 ? 1 : 0) + (accuracy(s) >= 90 ? 1 : 0);
  return isChristmasDay(at) ? base * 2 : base;
}

export const XMAS_SKINS = { background: "ev-xmas-bg", effect: "ev-xmas-fx", sound: "ev-xmas-snd" } as const;

const REWARDS: Record<number, Milestone["reward"]> = {
  5: { coins: 200 },
  10: { gems: 10 },
  15: { xp: 100 },
  20: { skin: XMAS_SKINS.background, tickets: { R: 1 } },
  25: { coins: 300 },
  30: { gems: 20 },
  35: { xp: 150 },
  40: { skin: XMAS_SKINS.effect, tickets: { SR: 1 } },
  45: { coins: 500 },
  50: { skin: XMAS_SKINS.sound, gems: 100, tickets: { ANY: 1 } },
};

const MILESTONES: Milestone[] = Object.entries(REWARDS).map(([n, reward]) => {
  const count = Number(n);
  return {
    id: `t${count}`,
    label:
      count === TOTAL_ORNAMENTS
        ? ja("ツリーを完成させる⭐")
        : count % TIER_SIZE === 0
          ? ja("{v}段目まで飾る", { v: count / TIER_SIZE })
          : ja("オーナメント{count}個", { count }),
    reward,
    final: count === TOTAL_ORNAMENTS,
  };
});

export type TreeState = { ornaments: number };
export type TreeStep = { gained: number; from: number; to: number; doubled: boolean };

export const tree: EventRules<TreeState, TreeStep> = {
  id: "xmas2026",
  name: "ツリーを飾ろう",
  emoji: "🎄",
  color: "from-red-500 via-rose-400 to-emerald-500",
  tagline: "遊んでオーナメントを集め、ツリーを完成させよう!",
  rules: [
    "1回遊ぶとオーナメント1個。スコア6,000以上で+1個、正解率90%以上で+1個",
    "12月25日(クリスマス当日)に遊ぶと、もらえる数が2倍!",
    "5個ごとに報酬。20個で背景、40個でエフェクト、50個で音の限定スキン",
    "50個全部飾るとツリーが完成!",
  ],
  limitedSkin: XMAS_SKINS.sound,
  milestones: () => MILESTONES,
  initial: () => ({ ornaments: 0 }),
  apply: (state, play) => {
    const gained = ornamentsOf(play.stats, play.at);
    const to = Math.min(TOTAL_ORNAMENTS, state.ornaments + gained);
    return {
      state: { ornaments: to },
      detail: { gained, from: state.ornaments, to, doubled: isChristmasDay(play.at) },
    };
  },
  reached: (state) => MILESTONES.filter((m) => state.ornaments >= Number(m.id.slice(1))).map((m) => m.id),
  progress: (state) => ({
    value: state.ornaments,
    max: TOTAL_ORNAMENTS,
    text: ja("{ornaments} / {TOTAL_ORNAMENTS} 個", { ornaments: state.ornaments, TOTAL_ORNAMENTS }),
  }),
};
