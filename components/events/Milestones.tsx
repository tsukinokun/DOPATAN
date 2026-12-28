"use client";

import { RewardChips } from "@/components/presents/RewardChips";
import { Panel } from "@/components/ui";
import type { Milestone } from "@/lib/events/types";
import { t, tData } from "@/lib/i18n";

/** 次にねらう報酬を大きく出す。全部とったら完走の表示 */
export function NextGoal({ goal, progressText }: { goal: Milestone | undefined; progressText: string }) {
  return (
    <Panel className="flex flex-col gap-2 bg-gradient-to-r from-yellow-100 to-pink-100" testId="event-next-goal">
      {goal ? (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-black text-pink-600">{t("🎯 次の目標")}</span>
            <span className="text-xs font-black text-slate-500">{t("いま {progressText}", { progressText })}</span>
          </div>
          <span className="text-xl font-black leading-snug">
            {goal.final ? "🏆 " : ""}
            {tData(goal.label)}
          </span>
          <RewardChips {...goal.reward} small />
        </>
      ) : (
        <span className="rainbow-text text-center text-2xl font-black">{t("🏆 完走おめでとう!")}</span>
      )}
    </Panel>
  );
}

export function MilestoneRow({ m, got, received }: { m: Milestone; got: boolean; received: boolean }) {
  return (
    <li
      className={`flex flex-col gap-1 rounded-xl border-2 border-slate-900 px-2 py-1.5 ${
        m.final ? "bg-gradient-to-r from-yellow-100 to-pink-100" : got ? "bg-emerald-50" : "bg-white"
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-sm font-black">
        <span>
          {got ? "✅" : m.final ? "🏆" : "⬜"} {tData(m.label)}
        </span>
        <span className={`shrink-0 text-[11px] ${received ? "text-slate-400" : got ? "text-pink-600" : "text-slate-400"}`}>
          {received ? t("受け取り済み") : got ? t("届いています!") : ""}
        </span>
      </div>
      <RewardChips {...m.reward} small />
    </li>
  );
}
