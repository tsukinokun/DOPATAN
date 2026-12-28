"use client";

import { motion } from "framer-motion";
import { useEffect } from "react";
import { Ticker } from "@/components/fx/Ticker";
import { Modal } from "@/components/social/common";
import type { LedgerEvent } from "@/lib/economy/ledger";
import { dateKey } from "@/lib/economy/rewards";
import {
  calendarDay,
  FREEZE_MAX,
  freezeBalance,
  milestoneReward,
  nextMilestone,
  playStreak,
  STREAK_CALENDAR,
  STREAK_MILESTONES,
  type StreakReward,
} from "@/lib/economy/streak";
import { sfx } from "@/lib/fx/audio";
import { burstConfetti, useEffectLevel } from "@/lib/fx/effects";
import { useSettings } from "@/stores/settings";
import { useWallet } from "@/stores/wallet";
import { extrasText } from "./RewardList";
import { t, tData } from "@/lib/i18n";

/** ハンコが押されるまでの時間(ポップアップが開いてから) */
const STAMP_DELAY_S = 0.7;

const playSound = (fn: () => void) => {
  if (useSettings.getState().sound) fn();
};

/** その日最初のプレイのあと、結果画面に出る継続報酬のポップアップ */
export function StreakPopup() {
  const level = useEffectLevel();
  const streak = useWallet((s) => s.pendingStreak);
  const dismiss = useWallet((s) => s.dismissStreak);
  // 演出を減らす設定では、開け閉めの動きを付けずにすぐ出し入れする
  const quick = level === "low";

  useEffect(() => {
    if (!streak) return;
    const t = setTimeout(() => {
      playSound(() => sfx.stamp());
      burstConfetti(level, { x: 0.5, y: 0.5 }, streak.milestone ? 2 : 1);
    }, STAMP_DELAY_S * 1000);
    return () => clearTimeout(t);
  }, [streak, level]);

  const receive = () => {
    playSound(() => sfx.coin());
    dismiss();
  };

  return (
    // 受け取ったらすぐ閉じる(閉じる動きは付けない)
    <>
      {streak && (
        <motion.div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60"
          initial={quick ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          data-testid="streak-popup"
        >
          {/* 画面より高いときはスクロールできるよう、中央寄せは内側の箱でする */}
          <div className="flex min-h-full items-center justify-center px-4 py-6">
            <motion.div
              initial={quick ? false : { scale: 0.4, rotate: 8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 15 }}
              className="pop-border flex w-full max-w-sm flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center"
            >
              <span className="rainbow-text text-3xl font-black">{t("継続ボーナス!")}</span>
              <Flame days={streak.days} from={Math.max(0, streak.days - 1)} />
              {streak.freezeUsed > 0 && (
                <span
                  className="rounded-full bg-sky-100 px-3 py-1 text-sm font-black text-sky-700"
                  data-testid="streak-freeze-used"
                >
                  {t("🛡️ お休み券で連続を守った!")}
                </span>
              )}
              <StampCard stamped={streak.calendarDay} animateLast />
              {streak.milestone ? (
                <motion.span
                  initial={quick ? false : { scale: 0, rotate: -12 }}
                  animate={{ scale: [0, 1.3, 1], rotate: [-12, 6, -3] }}
                  transition={{ delay: STAMP_DELAY_S + 0.3, duration: 0.6 }}
                  className="pop-border rounded-2xl bg-yellow-300 px-4 py-1 text-xl font-black"
                  data-testid="streak-milestone"
                >
                  {t("🎉 {milestone}日達成!", { milestone: streak.milestone })}
                </motion.span>
              ) : (
                <MilestoneBar days={streak.days} />
              )}
              <ul className="w-full text-left text-sm font-black text-slate-600" data-testid="streak-rewards">
                {streak.events.map((e) => (
                  <li key={e.id} className="flex flex-wrap justify-between gap-x-2">
                    <span>{tData(e.label)}</span>
                    <span className="ml-auto text-right">{amountText(e)}</span>
                  </li>
                ))}
              </ul>
              <FreezeCount count={streak.freezes} />
              <button
                type="button"
                onClick={receive}
                data-testid="streak-receive"
                className="pop-border w-full rounded-2xl bg-yellow-300 py-3 text-xl font-black"
              >
                {t("受け取る")}
              </button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </>
  );
}

/** ホームの🔥から開く、今の継続の様子(見るだけ) */
export function StreakCalendar({ open, onClose, now }: { open: boolean; onClose: () => void; now: number }) {
  const ledger = useWallet((s) => s.ledger);
  const { days, playedToday } = playStreak(ledger, dateKey(now));
  const stamped = playedToday ? calendarDay(days) : days % STREAK_CALENDAR.length;
  return (
    <Modal open={open} onClose={onClose}>
      <div className="flex w-full flex-col items-center gap-3" data-testid="streak-calendar">
        <span className="rainbow-text text-3xl font-black">{t("継続ボーナス")}</span>
        <Flame days={days} />
        <span className="text-sm font-black text-slate-600" data-testid="streak-status">
          {playedToday
            ? t("今日の分は受け取り済み! また明日")
            : days > 0
              ? t("今日遊ぶと{v}日目!", { v: days + 1 })
              : t("1回遊ぶと継続ボーナスがもらえるよ")}
        </span>
        <StampCard stamped={stamped} next={playedToday ? undefined : stamped + 1} />
        <MilestoneBar days={days} />
        <FreezeCount count={freezeBalance(ledger)} explain />
        <button
          type="button"
          onClick={onClose}
          className="pop-border w-full rounded-2xl bg-white py-2 text-lg font-black"
          data-testid="streak-calendar-close"
        >
          {t("閉じる")}
        </button>
      </div>
    </Modal>
  );
}

function Flame({ days, from }: { days: number; from?: number }) {
  return (
    <span className="flex items-center gap-2 text-3xl font-black text-orange-500 text-stroke">
      <motion.span
        animate={{ scale: [1, 1.2, 1], rotate: [0, -6, 6, 0] }}
        transition={{ duration: 1, repeat: Infinity }}
        aria-hidden
        className="text-5xl"
      >
        🔥
      </motion.span>
      <span>
        <Ticker value={days} from={from} delay={0.3} testId="streak-days" />
        {t("日継続")}
      </span>
    </span>
  );
}

function rewardText(r: StreakReward | null): string {
  if (!r) return "";
  const tickets = Object.keys(r.tickets ?? {}).map((k) => (k === "ANY" ? t("万能券") : t("{k}券", { k })));
  return [r.coins && `🪙${r.coins}`, r.gems && `💎${r.gems}`, ...tickets].filter(Boolean).join("+");
}

function rewardShort(r: StreakReward): string {
  if (r.tickets || r.freezes) return "🎁";
  if (r.gems) return `💎${r.gems}`;
  return `🪙${r.coins ?? 0}`;
}

/**
 * 7日で1周するスタンプカード(1〜4日目、5〜7日目の2段。7日目は大きな金色のマス)。
 * stamped 日目まで押印済み。animateLast なら最後のハンコを「ドン」と押す。next は「今日」のマス。
 */
function StampCard({ stamped, animateLast = false, next }: { stamped: number; animateLast?: boolean; next?: number }) {
  return (
    <div className="grid w-full grid-cols-4 gap-1.5" data-testid="stamp-card">
      {STREAK_CALENDAR.map((reward, i) => {
        const day = i + 1;
        const done = day <= stamped;
        const last = day === 7;
        return (
          <div
            key={day}
            data-day={day}
            data-stamped={done}
            className={`relative flex h-16 flex-col items-center justify-center rounded-xl border-[3px] text-xs font-black ${
              last
                ? "col-span-2 border-amber-500 bg-gradient-to-br from-yellow-200 to-amber-300"
                : done
                  ? "border-slate-900 bg-rose-50"
                  : "border-slate-900 bg-slate-50"
            } ${!done && day !== next ? "opacity-70" : ""} ${day === next ? "animate-pulse border-pink-500" : ""}`}
          >
            <span className="text-[10px] text-slate-500">{day === next ? t("今日") : t("{day}日目", { day })}</span>
            {last ? (
              <>
                <span className="text-xl leading-none">🎁</span>
                <span className="text-[11px]">{t("💎{gems}・R券・🛡️", { gems: reward.gems ?? 0 })}</span>
              </>
            ) : (
              <span className="text-[13px]">{rewardShort(reward)}</span>
            )}
            {done && <Stamp animate={animateLast && day === stamped} />}
          </div>
        );
      })}
    </div>
  );
}

function Stamp({ animate: wanted }: { animate: boolean }) {
  const level = useEffectLevel();
  const animate = wanted && level !== "low";
  return (
    <motion.span
      className="absolute -bottom-1.5 -right-1.5"
      initial={animate ? { scale: 3, opacity: 0, rotate: -40 } : false}
      animate={{ scale: 1, opacity: 1, rotate: -12 }}
      transition={animate ? { delay: STAMP_DELAY_S, type: "spring", stiffness: 500, damping: 14 } : undefined}
      aria-label={t("済")}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full border-[3px] border-rose-500 bg-white text-sm font-black text-rose-500">
        {t("済")}
      </span>
    </motion.span>
  );
}

/** 前の節目から次の節目までの進み */
function MilestoneBar({ days }: { days: number }) {
  const quick = useEffectLevel() === "low";
  const next = nextMilestone(days);
  const prev = Math.max(0, ...[...STREAK_MILESTONES.map((m) => m.days), next - 100].filter((d) => d <= days));
  const ratio = Math.min(1, Math.max(0, (days - prev) / (next - prev)));
  return (
    <div className="flex w-full flex-col gap-1" data-testid="streak-next">
      <span className="flex justify-between gap-2 text-[13px] font-black text-slate-600">
        <span className="whitespace-nowrap">
          {t("次の節目 {next}日まで あと{v}日", { next, v: next - days })}
        </span>
        <span className="shrink-0">{rewardText(milestoneReward(next))}</span>
      </span>
      <div className="h-3 w-full overflow-hidden rounded-full border-2 border-slate-900 bg-slate-100">
        <motion.div
          className="h-full bg-gradient-to-r from-orange-400 to-pink-500"
          initial={quick ? false : { width: 0 }}
          animate={{ width: `${ratio * 100}%` }}
          transition={{ delay: 0.4, duration: 0.8 }}
        />
      </div>
    </div>
  );
}

function FreezeCount({ count, explain = false }: { count: number; explain?: boolean }) {
  return (
    <div className="flex w-full flex-col items-center gap-0.5">
      <span className="text-sm font-black" data-testid="freeze-count">
        {t("🛡️ お休み券 {count}/{FREEZE_MAX}枚", { count, FREEZE_MAX })}
      </span>
      {explain && (
        <span className="text-[11px] font-bold text-slate-500">
          {t("遊べなかった日に自動で使われ、連続が切れません(7日目にもらえる)")}
        </span>
      )}
    </div>
  );
}

function amountText(e: LedgerEvent): string {
  return `${e.coins ? `🪙+${e.coins} ` : ""}${e.gems ? `💎+${e.gems}` : ""}${extrasText(e)}`.trim() || "🛡️−1";
}
