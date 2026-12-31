"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PopAmount } from "@/components/economy/RewardList";
import { OmikujiBoard, TreeBoard } from "@/components/events/Boards";
import { EventBoard } from "@/components/events/EventBoard";
import { eventOverride } from "@/components/events/useEvent";
import { RewardChips } from "@/components/presents/RewardChips";
import { SkinCard } from "@/components/skins/SkinCard";
import { Hydrated } from "@/components/ui";
import { skinCopies } from "@/lib/economy/ledger";
import { eventAt, EVENTS, playsOfWeek, simulate } from "@/lib/events";
import { seasonAt, seasonMilestones, seasonPlays, simulateSeason } from "@/lib/events/season";
import { TOTAL_FUKU } from "@/lib/events/omikuji";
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
 * 直前のプレイで、季節イベントと今週のイベントがどう進んだか(開いたときの台帳で固定する)。
 * 今週のイベントを完走済みなら weekly は null、季節イベントが期間外か完走済みなら season は null。
 * どちらも null なら、この画面を飛ばす
 */
function snapshot() {
  const { ledger, lastRewards } = useWallet.getState();
  const session = lastRewards.find((e) => e.id.startsWith("session:"));
  if (!session) return null;
  const weekly = weeklySnapshot(ledger, session);
  const season = seasonSnapshot(ledger, session);
  if (!weekly && !season) return null;
  return { weekly, season, copies: skinCopies(ledger) };
}

type LedgerOf = ReturnType<typeof useWallet.getState>["ledger"];

function weeklySnapshot(ledger: LedgerOf, session: { id: string; at: number }) {
  const ev = eventAt(session.at, eventOverride());
  const plays = playsOfWeek(ledger, ev.start);
  const index = plays.findIndex((p) => p.id === session.id);
  if (index < 0) return null;
  const before = simulate(ev.id, plays.slice(0, index), ev.week);
  const rules = EVENTS[ev.id];
  const milestones = new Map(rules.milestones(ev.week).map((m) => [m.id, m]));
  if (isFinished(before.run.reached, [...milestones.values()])) return null;
  const after = simulate(ev.id, plays.slice(0, index + 1), ev.week);
  const had = new Set(before.run.reached);
  const fresh = after.run.reached.filter((id) => !had.has(id)).map((id) => milestones.get(id)!);
  return { ev, rules, after, step: after.run.details[index], fresh };
}

/** 同じプレイで、季節イベント(期間中だけ)がどう進んだか。完走済みなら null */
function seasonSnapshot(ledger: LedgerOf, session: { id: string; at: number }) {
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
  const board =
    after.kind === "tree"
      ? {
          kind: "tree" as const,
          state: after.state,
          step: after.details[index],
        }
      : {
          kind: "omikuji" as const,
          state: after.state,
          step: after.details[index],
        };
  return { season, board, fresh };
}

type Snapshot = NonNullable<ReturnType<typeof snapshot>>;

/** 季節イベント(あれば)→ 今週のイベント(完走していなければ)→ 結果画面 の順に進む */
function Progress() {
  const router = useRouter();
  const [data] = useState(snapshot);
  const [stage, setStage] = useState<"season" | "weekly">(() => (data?.season ? "season" : "weekly"));

  useEffect(() => {
    if (!data) router.replace("/result");
  }, [data, router]);

  if (!data) return null;
  const toResult = () => router.push("/result");
  if (stage === "season" && data.season) {
    return (
      <SeasonStage
        key="season"
        {...data.season}
        copies={data.copies}
        onNext={() => (data.weekly ? setStage("weekly") : toResult())}
      />
    );
  }
  if (!data.weekly) return null;
  return <WeeklyStage key="weekly" {...data.weekly} copies={data.copies} onNext={toResult} />;
}

/** 演出が終わったら報酬の音(完走なら紙吹雪も) */
function useRewardFx(done: boolean, fresh: Milestone[]) {
  const level = useEffectLevel();
  const final = fresh.some((m) => m.final);
  useEffect(() => {
    if (!done || fresh.length === 0) return;
    if (useSettings.getState().sound) (final ? sfx.fever : sfx.coin)();
    if (final) feverConfetti(level);
  }, [done, fresh.length, final, level]);
  return final;
}

function NextButton({ done, onNext }: { done: boolean; onNext: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onNext();
      }}
      data-testid="event-next"
      className="pop-border mt-auto w-full max-w-sm rounded-2xl bg-yellow-300 py-3 text-xl font-black"
    >
      {done ? t("次へ ▶") : t("スキップ ▶")}
    </button>
  );
}

function Congrats() {
  return (
    <motion.span
      className="rainbow-text text-4xl font-black"
      initial={{ scale: 0, rotate: -20 }}
      animate={{ scale: [0, 1.4, 1], rotate: [-20, 10, -3] }}
    >
      {t("完走おめでとう!")}
    </motion.span>
  );
}

function WeeklyStage({
  ev,
  rules,
  after,
  step,
  fresh,
  copies,
  onNext,
}: NonNullable<Snapshot["weekly"]> & {
  copies: Map<string, number>;
  onNext: () => void;
}) {
  const [skip, setSkip] = useState(false);
  const [done, setDone] = useState(false);
  const final = useRewardFx(done, fresh);
  const limited = final ? getSkin(rules.limitedSkin) : undefined;

  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center gap-4 px-4 py-6"
      onClick={() => setSkip(true)}
      data-testid="event-progress"
      data-stage="weekly"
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

      {final && done && <Congrats />}
      <NextButton done={done} onNext={onNext} />
    </main>
  );
}

/** 季節イベント(ツリー・おみくじ)の演出と、新しく届いた報酬 */
function SeasonStage({
  season,
  board,
  fresh,
  copies,
  onNext,
}: NonNullable<Snapshot["season"]> & {
  copies: Map<string, number>;
  onNext: () => void;
}) {
  const [skip, setSkip] = useState(false);
  const [done, setDone] = useState(false);
  const final = useRewardFx(done, fresh);
  const step = board.step;
  const skins = fresh.flatMap((m) => {
    const skin = m.reward.skin ? getSkin(m.reward.skin) : undefined;
    return skin ? [skin] : [];
  });
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center gap-4 px-4 py-6"
      onClick={() => setSkip(true)}
      data-testid="event-progress"
      data-stage="season"
    >
      <motion.div
        className="flex flex-col items-center"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 14 }}
      >
        <span className="text-sm font-black text-white text-stroke">{tData(season.label)}</span>
        <h1 className="text-3xl font-black text-white text-stroke-lg sm:text-4xl" data-testid="season-stage-title">
          {season.rules.emoji} {tData(season.rules.name)}
        </h1>
      </motion.div>

      {board.kind === "tree" ? (
        <TreeBoard state={board.state} step={board.step} skip={skip} onDone={() => setDone(true)} />
      ) : (
        <OmikujiBoard state={board.state} step={board.step} skip={skip} onDone={() => setDone(true)} />
      )}

      {/* 結果は演出が終わってから出す(先に見えると、おみくじの楽しみがなくなる) */}
      {done && (
        <motion.div
          className="flex flex-col items-center gap-1"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 15 }}
        >
          <span className="font-black text-white text-stroke" data-testid="season-gained">
            {board.kind === "tree"
              ? t("+{gained}個({to}/{max})", {
                  gained: step.gained,
                  to: step.to,
                  max: TOTAL_ORNAMENTS,
                })
              : t("+{gained}福({to}/{max})", {
                  gained: step.gained,
                  to: step.to,
                  max: TOTAL_FUKU,
                })}
          </span>
          {/* ツリーは盤面の中に2倍の表示がある */}
          {board.kind === "omikuji" && step.doubled && (
            <span className="text-sm font-black text-white text-stroke">{tData(season.doubled)}</span>
          )}
        </motion.div>
      )}

      <AnimatePresence>
        {done && fresh.length > 0 && (
          <motion.div
            className={`pop-border flex w-full max-w-sm flex-col gap-2 rounded-3xl bg-gradient-to-r ${season.rules.color} p-3`}
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 400, damping: 15 }}
            data-testid="season-rewards"
          >
            <span className="text-center text-2xl font-black text-white text-stroke-lg">{t("🎁 報酬ゲット!")}</span>
            {fresh.map((m, i) => (
              <PopAmount key={m.id} delay={0.2 + i * 0.2}>
                <div className="flex flex-col gap-1 rounded-xl bg-white/90 px-2 py-1.5">
                  <span className="text-sm font-black">{tData(m.label)}</span>
                  <RewardChips {...m.reward} small />
                </div>
              </PopAmount>
            ))}
            {skins.map((skin) => (
              <div key={skin.id} className="mx-auto w-32">
                <SkinCard skin={skin} copies={(copies.get(skin.id) ?? 0) || undefined} />
              </div>
            ))}
            <span className="text-center text-xs font-black text-white text-stroke">
              {t("プレゼントボックスに届きました")}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {final && done && <Congrats />}
      <NextButton done={done} onNext={onNext} />
    </main>
  );
}
