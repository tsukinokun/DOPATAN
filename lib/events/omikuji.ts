import type { PlayStats } from "@/lib/economy/ledger";
import { hashString, seededRng } from "@/lib/random";
import { accuracy, type EventRules, type Milestone, type Play } from "./types";
import { ja } from "@/lib/i18n";

export const TOTAL_FUKU = 100;
export const FUKU_STEP = 10;

const JST_OFFSET = 9 * 60 * 60 * 1000;

/** おみくじの運勢。凶はなし。weight は100回あたりの出る回数 */
export const FORTUNES = [
  { id: "daikichi", name: "大吉", fuku: 5, weight: 10 },
  { id: "chukichi", name: "中吉", fuku: 3, weight: 25 },
  { id: "shokichi", name: "小吉", fuku: 2, weight: 35 },
  { id: "kichi", name: "吉", fuku: 1, weight: 30 },
] as const;

export type Fortune = (typeof FORTUNES)[number];

/** 元日(日本時間の1/1)かどうか */
export function isNewYearsDay(at: number): boolean {
  const jst = new Date(at + JST_OFFSET);
  return jst.getUTCMonth() === 0 && jst.getUTCDate() === 1;
}

/** そのプレイで引いたおみくじ。プレイ ID から決まるので、どの端末でも同じ結果になる */
export function drawOf(playId: string): Fortune {
  let r = seededRng(hashString(`omikuji:${playId}`))() * 100;
  for (const f of FORTUNES) {
    if (r < f.weight) return f;
    r -= f.weight;
  }
  return FORTUNES[FORTUNES.length - 1];
}

/** 1回でもらえる福:運勢の福 + スコア6,000以上で1 + 正解率90%以上で1。元日は2倍 */
export function fukuOf(play: { id: string; at: number; stats: PlayStats }): number {
  const s = play.stats;
  const base = drawOf(play.id).fuku + (s.score >= 6000 ? 1 : 0) + (accuracy(s) >= 90 ? 1 : 0);
  return isNewYearsDay(play.at) ? base * 2 : base;
}

export const NEWYEAR_SKINS = { background: "ev-ny-bg", effect: "ev-ny-fx", sound: "ev-ny-snd" } as const;

const REWARDS: Record<number, Milestone["reward"]> = {
  10: { coins: 200 },
  20: { gems: 10 },
  30: { xp: 100 },
  40: { skin: NEWYEAR_SKINS.background, tickets: { R: 1 } },
  50: { coins: 300 },
  60: { gems: 20 },
  70: { xp: 150 },
  80: { skin: NEWYEAR_SKINS.effect, tickets: { SR: 1 } },
  90: { coins: 500 },
  100: { skin: NEWYEAR_SKINS.sound, gems: 100, tickets: { ANY: 1 } },
};

const MILESTONES: Milestone[] = Object.entries(REWARDS).map(([n, reward]) => {
  const count = Number(n);
  return {
    id: `f${count}`,
    label: count === TOTAL_FUKU ? ja("福を100集めて開運!🎍") : ja("福を{count}集める", { count }),
    reward,
    final: count === TOTAL_FUKU,
  };
});

export type OmikujiState = { fuku: number; last?: Fortune["id"] };
export type OmikujiStep = { fortune: Fortune["id"]; gained: number; from: number; to: number; doubled: boolean };

export function fortuneById(id: Fortune["id"]): Fortune {
  return FORTUNES.find((f) => f.id === id)!;
}

export const omikuji: EventRules<OmikujiState, OmikujiStep> = {
  id: "newyear2027",
  name: "おみくじで福あつめ",
  emoji: "⛩️",
  color: "from-red-600 via-rose-500 to-amber-400",
  tagline: "遊ぶたびにおみくじを引いて、福を100集めよう!",
  rules: [
    "1回遊ぶとおみくじを1回引ける。大吉5福・中吉3福・小吉2福・吉1福",
    "スコア6,000以上で+1福、正解率90%以上で+1福",
    "1月1日(元日)に遊ぶと、もらえる福が2倍!",
    "10福ごとに報酬。40福で背景、80福でエフェクト、100福で音の限定スキン",
  ],
  limitedSkin: NEWYEAR_SKINS.sound,
  milestones: () => MILESTONES,
  initial: () => ({ fuku: 0 }),
  apply: (state, play: Play) => {
    const fortune = drawOf(play.id).id;
    const gained = fukuOf(play);
    const to = Math.min(TOTAL_FUKU, state.fuku + gained);
    return {
      state: { fuku: to, last: fortune },
      detail: { fortune, gained, from: state.fuku, to, doubled: isNewYearsDay(play.at) },
    };
  },
  reached: (state) => MILESTONES.filter((m) => state.fuku >= Number(m.id.slice(1))).map((m) => m.id),
  progress: (state) => ({
    value: state.fuku,
    max: TOTAL_FUKU,
    text: ja("{fuku} / {TOTAL_FUKU} 福", { fuku: state.fuku, TOTAL_FUKU }),
  }),
};
