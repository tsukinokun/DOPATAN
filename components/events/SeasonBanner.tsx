"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { AnimatedBar } from "@/components/fx/AnimatedBar";
import { timeLeftLabel } from "@/lib/events/week";
import { seasonProgress } from "@/lib/events/season";
import { useCurrentSeason } from "./useSeason";
import { t, tData } from "@/lib/i18n";

/** ホームに出す季節イベント(期間中だけ) */
export function SeasonBanner() {
  const { now, season, run } = useCurrentSeason();
  if (!season || !run) return null;
  const rules = season.rules;
  const progress = seasonProgress(season, run);
  return (
    <Link
      href="/season"
      data-testid="season-banner"
      className={`pop-border flex flex-col gap-2 rounded-3xl bg-gradient-to-r ${rules.color} p-4 transition-transform active:translate-x-1 active:translate-y-1`}
    >
      <div className="flex items-center gap-3">
        <motion.span
          className="text-5xl"
          aria-hidden
          animate={{ rotate: [0, -8, 8, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.5 }}
        >
          {rules.emoji}
        </motion.span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5 text-xs font-black text-white text-stroke">
            {tData(season.label)}
            <span className="pop-border rounded-full bg-white px-2 py-0.5 text-[11px] text-slate-900 [text-shadow:none]">
              ⏰ {tData(timeLeftLabel(season.end, now))}
            </span>
          </span>
          <span className="whitespace-nowrap text-2xl font-black text-white text-stroke-lg">{tData(rules.name)}</span>
          <span className="truncate text-xs font-black text-white text-stroke">{t("限定スキン3種がもらえる!")}</span>
        </div>
      </div>
      <AnimatedBar ratio={progress.value / progress.max} className="bg-gradient-to-r from-yellow-300 to-emerald-300" />
      <span className="text-right text-sm font-black text-white text-stroke" data-testid="season-banner-progress">
        {tData(progress.text)} ▶
      </span>
    </Link>
  );
}
