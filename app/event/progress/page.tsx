"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PopAmount } from "@/components/economy/RewardList";
import { EventBoard } from "@/components/events/EventBoard";
import { eventOverride } from "@/components/events/useEvent";
import { RewardChips } from "@/components/presents/RewardChips";
import { SkinCard } from "@/components/skins/SkinCard";
import { Hydrated } from "@/components/ui";
import { skinCopies } from "@/lib/economy/ledger";
import { eventAt, EVENTS, playsOfWeek, simulate } from "@/lib/events";
import { seasonAt, seasonMilestones, seasonPlays, simulateSeason } from "@/lib/events/season";
import { fortuneById, TOTAL_FUKU } from "@/lib/events/omikuji";
import { TOTAL_ORNAMENTS } from "@/lib/events/tree";
import { isFinished, type Milestone } from "@/lib/events/types";
import { sfx } from "@/lib/fx/audio";
import { feverConfetti, useEffectLevel } from "@/lib/fx/effects";
import { getSkin } from "@/lib/skins";
import { useSettings } from "@/stores/settings";
import { useWallet } from "@/stores/wallet";
import { FirstTip } from "@/components/tutorial/FirstTip";
import { t, tData } from "@/lib/i18n";

export default function EventProgressPage() {
  return (
    <Hydrated>
      <Progress />
    </Hydrated>
  );
}

/**
 * 直前のプレイで、今週のイベントがどう進んだか(開いたときの台帳で固定する)。
 * 今週のイベントをもう完走していて、季節イベントも進まない(期間外か完走済み)なら null(この画面を飛ばす)
 */
function snapshot() {
  const { ledger, lastRewards } = useWallet.getState();
  const session = lastRewards.find((e) => e.id.startsWith("session:"));
  if (!session) return null;
  const ev = eventAt(session.at, eventOverride());
  const plays = playsOfWeek(ledger, ev.start);
  const index = plays.findIndex((p) => p.id === session.id);
  if (index < 0) return null;
  const before = simulate(ev.id, plays.slice(0, index), ev.week);
  const after = simulate(ev.id, plays.slice(0, index + 1), ev.week);
  const had = new Set(before.run.reached);
  const rules = EVENTS[ev.id];
  const milestones = new Map(rules.milestones(ev.week).map((m) => [m.id, m]));
  const fresh = after.run.reached.filter((id) => !had.has(id)).map((id) => milestones.get(id)!);
  const season = seasonSnapshot(ledger, session);
  if (isFinished(before.run.reached, [...milestones.values()]) && !season) return null;
  return { ev, rules, after, step: after.run.details[index], fresh, copies: skinCopies(ledger), season };
}

/** 同じプレイで、季節イベント(期間中だけ)がどう進んだか。完走済みなら null */
function seasonSnapshot(ledger: ReturnType<typeof useWallet.getState>["ledger"], session: { id: string; at: number }) {
  const season = seasonAt(session.at);
  if (!season) return null;
  const plays = seasonPlays(ledger, season);
  const index = plays.findIndex((p) => p.id === session.id);
  if (index < 0) return null;
  const reachedBefore = simulateSeason(season, plays.slice(0, index)).reached;
  if (isFinished(reachedBefore, seasonMilestones(season))) return null;
  const had = new Set(reachedBefore);
  const after = simulateSeason(season, plays.slice(0, index + 1));
  const milestones = new Map(seasonMilestones(season).map((m) => [m.id, m]));
  const fresh: Milestone[] = after.reached.filter((id) => !had.has(id)).map((id) => milestones.get(id)!);
  const step = after.kind === "tree" ? { kind: "tree" as const, ...after.details[index] } : { kind: "omikuji" as const, ...after.details[index] };
  return { season, step, fresh };
}

function Progress() {
  const router = useRouter();
  const level = useEffectLevel();
  const [data] = useState(snapshot);
  const [skip, setSkip] = useState(false);
  const [done, setDone] = useState(false);
  const final = data?.fresh.find((m) => m.final);

  useEffect(() => {
    if (!data) router.replace("/result");
  }, [data, router]);

  useEffect(() => {
    if (!done || !data || data.fresh.length === 0) return;
    if (useSettings.getState().sound) (final ? sfx.fever : sfx.coin)();
    if (final) feverConfetti(level);
  }, [data, done, final, level]);

  if (!data) return null;
  const { ev, rules, after, step, fresh, copies, season } = data;
  const limited = final ? getSkin(rules.limitedSkin) : undefined;

  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center gap-4 px-4 py-6"
      onClick={() => setSkip(true)}
      data-testid="event-progress"
    >
      <FirstTip id="event-progress" delay={2500} />
      <motion.div
        className="flex flex-col items-center"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 14 }}
      >
        <span className="text-sm font-black text-white text-stroke">{t("今週のイベント")}</span>
        <h1 className="text-4xl font-black text-white text-stroke-lg">
          {rules.emoji} {tData(rules.name)}
        </h1>
      </motion.div>

      <EventBoard result={after} week={ev.week} step={step} skip={skip} onDone={() => setDone(true)} />

      <AnimatePresence>
        {done && fresh.length > 0 && (
          <motion.div
            className="pop-border flex w-full max-w-sm flex-col gap-2 rounded-3xl bg-white p-4"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 15 }}
            data-testid="event-rewards"
          >
            <span className="rainbow-text text-center text-2xl font-black">{t("🎁 報酬ゲット!")}</span>
            {fresh.map((m, i) => (
              <PopAmount key={m.id} delay={0.2 + i * 0.2}>
                <div className="flex flex-col gap-1 rounded-xl bg-yellow-50 px-2 py-1.5">
                  <span className="text-sm font-black">{tData(m.label)}</span>
                  <RewardChips {...m.reward} small />
                </div>
              </PopAmount>
            ))}
            {limited && (
              <div className="mx-auto w-36">
                <SkinCard skin={limited} copies={(copies.get(limited.id) ?? 0) || undefined} />
              </div>
            )}
            <span className="text-center text-xs font-black text-slate-500">{t("プレゼントボックスに届きました")}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {done && season && <SeasonResult {...season} copies={copies} />}

      {final && done && (
        <motion.span
          className="rainbow-text text-4xl font-black"
          initial={{ scale: 0, rotate: -20 }}
          animate={{ scale: [0, 1.4, 1], rotate: [-20, 10, -3] }}
        >
          {t("完走おめでとう!")}
        </motion.span>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          router.push("/result");
        }}
        data-testid="event-next"
        className="pop-border mt-auto w-full max-w-sm rounded-2xl bg-yellow-300 py-3 text-xl font-black"
      >
        {done ? t("次へ ▶") : t("スキップ ▶")}
      </button>
    </main>
  );
}

/** 季節イベントの進み具合(オーナメントの数と、新しく届いた報酬) */
function SeasonResult({
  season,
  step,
  fresh,
  copies,
}: NonNullable<ReturnType<typeof seasonSnapshot>> & { copies: Map<string, number> }) {
  const skins = fresh.flatMap((m) => {
    const skin = m.reward.skin ? getSkin(m.reward.skin) : undefined;
    return skin ? [skin] : [];
  });
  return (
    <motion.div
      className={`pop-border flex w-full max-w-sm flex-col gap-2 rounded-3xl bg-gradient-to-r ${season.rules.color} p-3`}
      initial={{ y: 30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.3 }}
      data-testid="season-progress"
    >
      <div className="flex items-center justify-between gap-2 font-black text-white text-stroke">
        <span>
          {season.rules.emoji} {tData(season.rules.name)}
        </span>
        <span data-testid="season-gained">
          {step.kind === "tree"
            ? t("+{gained}個({to}/{max})", { gained: step.gained, to: step.to, max: TOTAL_ORNAMENTS })
            : t("+{gained}福({to}/{max})", { gained: step.gained, to: step.to, max: TOTAL_FUKU })}
        </span>
      </div>
      {step.kind === "omikuji" && (
        <span className="text-center text-2xl font-black text-white text-stroke-lg" data-testid="season-fortune">
          {t("おみくじ:{name}!", { name: tData(fortuneById(step.fortune).name) })}
        </span>
      )}
      {step.doubled && <span className="text-xs font-black text-white text-stroke">{tData(season.doubled)}</span>}
      {fresh.map((m) => (
        <div key={m.id} className="flex flex-col gap-1 rounded-xl bg-white/90 px-2 py-1.5">
          <span className="text-sm font-black">🎁 {tData(m.label)}</span>
          <RewardChips {...m.reward} small />
        </div>
      ))}
      {skins.map((skin) => (
        <div key={skin.id} className="mx-auto w-32">
          <SkinCard skin={skin} copies={(copies.get(skin.id) ?? 0) || undefined} />
        </div>
      ))}
    </motion.div>
  );
}
