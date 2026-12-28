"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { Ticker } from "@/components/fx/Ticker";
import { balance } from "@/lib/economy/ledger";
import { dateKey } from "@/lib/economy/rewards";
import { playStreak } from "@/lib/economy/streak";
import { StreakCalendar } from "./StreakPopup";
import { useWallet } from "@/stores/wallet";
import { t } from "@/lib/i18n";

/** コイン・ジェムと、遊んだ日の連続(タップで継続ボーナスのカードを開く) */
export function CurrencyBar({ now }: { now: number }) {
  const ledger = useWallet((s) => s.ledger);
  const { coins, gems } = balance(ledger);
  const { days, playedToday } = playStreak(ledger, dateKey(now));
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <Amount icon="🪙" value={coins} testId="coins" />
      <Amount icon="💎" value={gems} testId="gems" />
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="streak-chip"
        aria-label={t("{days}日継続。継続ボーナスを見る", { days })}
        animate={playedToday ? undefined : { rotate: [0, -4, 4, -4, 0] }}
        transition={playedToday ? undefined : { duration: 0.6, repeat: Infinity, repeatDelay: 2.5 }}
        className="pop-border relative ml-auto whitespace-nowrap rounded-full bg-orange-400 px-3 py-1 text-sm font-black text-white"
      >
        {t("🔥 {days}日継続", { days })}
        {!playedToday && (
          <span className="absolute -right-2 -top-3 rounded-full border-2 border-slate-900 bg-yellow-300 px-1.5 text-[10px] text-slate-900">
            {t("今日まだ!")}
          </span>
        )}
      </motion.button>
      <StreakCalendar open={open} onClose={() => setOpen(false)} now={now} />
    </div>
  );
}

/** 残高。値が変わると前の値から数えて、数え終わると弾む(増えたらピンク、減ったら灰色に一瞬光る) */
function Amount({ icon, value, testId }: { icon: string; value: number; testId: string }) {
  const [prev, setPrev] = useState(value);
  const [flash, setFlash] = useState<{ key: number; up: boolean } | null>(null);
  if (prev !== value) {
    setFlash((f) => ({ key: (f?.key ?? 0) + 1, up: value > prev }));
    setPrev(value);
  }
  return (
    <span className="pop-border flex items-center gap-1 rounded-full bg-white px-3 py-1 font-black">
      <motion.span
        aria-hidden
        key={flash?.key ?? 0}
        className="inline-block"
        initial={flash ? { scale: 1.6, rotate: -20 } : false}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 500, damping: 12 }}
      >
        {icon}
      </motion.span>
      <motion.span
        key={`v${flash?.key ?? 0}`}
        initial={flash ? { color: flash.up ? "#ec4899" : "#94a3b8" } : false}
        animate={{ color: "#0f172a" }}
        transition={{ duration: 1.2 }}
      >
        <Ticker value={value} testId={testId} className="tabular-nums" />
      </motion.span>
    </span>
  );
}
