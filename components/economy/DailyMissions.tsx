"use client";

import { ALL_CLEAR_GEMS, dateKey, EMPTY_DAILY, MISSION_GEMS, missionEventId, missionsFor } from "@/lib/economy/rewards";
import { AnimatedBar } from "@/components/fx/AnimatedBar";
import { Panel } from "@/components/ui";
import { useWallet } from "@/stores/wallet";
import { t, tData } from "@/lib/i18n";

/** 今日のミッション。報酬はプレイ終了時に自動で受け取る */
export function DailyMissions({ now }: { now: number }) {
  const today = dateKey(now);
  const daily = useWallet((s) => s.daily[today]) ?? EMPTY_DAILY;
  const ledger = useWallet((s) => s.ledger);
  const missions = missionsFor(today);
  const allClear = Boolean(ledger[missionEventId(today, "all")]);

  return (
    <Panel className="flex flex-col gap-3" >
      <div className="flex items-baseline justify-between">
        <h2 className="font-black">{t("今日のミッション")}</h2>
        <span className={`text-xs font-black ${allClear ? "text-emerald-600" : "text-slate-500"}`}>
          {allClear ? t("全達成!") : t("全達成で 💎+{ALL_CLEAR_GEMS}", { ALL_CLEAR_GEMS })}
        </span>
      </div>
      <ul className="flex flex-col gap-2" data-testid="missions">
        {missions.map((m, i) => {
          const value = Math.min(m.value(daily), m.target);
          const done = Boolean(ledger[missionEventId(today, m.id)]);
          return (
            <li key={m.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-sm font-black">
                <span>
                  {done ? "✅ " : ""}
                  {tData(m.label)}
                </span>
                <span className="text-slate-500">{done ? t("受取済") : `💎${MISSION_GEMS}`}</span>
              </div>
              <AnimatedBar
                ratio={value / m.target}
                className={done ? "bg-emerald-400" : "bg-gradient-to-r from-yellow-300 to-pink-400"}
                delay={0.2 + i * 0.1}
              />
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
