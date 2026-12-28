"use client";

import { useState } from "react";
import { AnimatedBar } from "@/components/fx/AnimatedBar";
import { Panel } from "@/components/ui";
import {
  ACHIEVEMENT_GROUPS,
  ACHIEVEMENTS,
  achievementEventId,
  type AchievementContext,
  type AchievementDef,
  type AchievementGroup,
} from "@/lib/economy/rewards";
import { achievementContext, useWallet } from "@/stores/wallet";
import { t, tData } from "@/lib/i18n";

type Mode = "locked" | "all";

/**
 * 実績の一覧と進み具合(コレクション画面とプロフィール画面で使う)。
 * 「未取得」はあと少しのものから順に、「すべて」は種類ごとにまとめて出す。
 */
export function Achievements() {
  const state = useWallet();
  const ledger = state.ledger;
  const context = achievementContext(state);
  const [mode, setMode] = useState<Mode>("locked");
  const isDone = (a: AchievementDef) => Boolean(ledger[achievementEventId(a.id)]);
  const unlocked = ACHIEVEMENTS.filter(isDone).length;
  const ratio = (a: AchievementDef) => Math.min(1, a.value(context) / a.target);
  const locked = ACHIEVEMENTS.filter((a) => !isDone(a)).sort((a, b) => ratio(b) - ratio(a));
  const gemsLeft = locked.reduce((sum, a) => sum + a.gems, 0);

  return (
    <Panel className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between">
          <p className="font-black" data-testid="achievements-count">
            {t("{unlocked} / {length} 個を達成", { unlocked, length: ACHIEVEMENTS.length })}
          </p>
          {gemsLeft > 0 && <span className="text-xs font-black text-slate-500">{t("のこり 💎{gemsLeft}", { gemsLeft: gemsLeft.toLocaleString() })}</span>}
        </div>
        <AnimatedBar ratio={unlocked / ACHIEVEMENTS.length} className="bg-amber-400" height="h-2.5" />
      </div>

      <div className="grid grid-cols-2 gap-2" role="tablist">
        {(
          [
            ["locked", t("🔒 未取得({length})", { length: locked.length })],
            ["all", t("🏆 すべて({length})", { length: ACHIEVEMENTS.length })],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            onClick={() => setMode(key)}
            data-testid={`achievements-mode-${key}`}
            className={`rounded-xl border-2 border-slate-900 py-1.5 text-sm font-black ${
              mode === key ? "bg-slate-900 text-yellow-300" : "bg-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div data-testid="achievements">
        {mode === "locked" ? (
          locked.length === 0 ? (
            <p className="py-4 text-center font-black" data-testid="achievements-complete">
              {t("🎉 すべての実績を達成しました!")}
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {locked.map((a, i) => (
                <Item key={a.id} a={a} context={context} done={false} index={i} showGroup />
              ))}
            </ul>
          )
        ) : (
          <div className="flex flex-col gap-4">
            {(Object.keys(ACHIEVEMENT_GROUPS) as AchievementGroup[]).map((g) => {
              const items = ACHIEVEMENTS.filter((a) => a.group === g);
              return (
                <section key={g} className="flex flex-col gap-2" data-testid={`achievements-group-${g}`}>
                  <h3 className="flex items-baseline justify-between border-b-2 border-slate-200 pb-1 font-black">
                    <span>{ACHIEVEMENT_GROUPS[g]}</span>
                    <span className="text-xs text-slate-500">
                      {items.filter(isDone).length} / {items.length}
                    </span>
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {items.map((a, i) => (
                      <Item key={a.id} a={a} context={context} done={isDone(a)} index={i} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );
}

function Item({
  a,
  context,
  done,
  index,
  showGroup = false,
}: {
  a: AchievementDef;
  context: AchievementContext;
  done: boolean;
  index: number;
  showGroup?: boolean;
}) {
  const value = Math.min(a.value(context), a.target);
  return (
    <li className={`flex flex-col gap-1 ${done ? "" : "opacity-90"}`} data-testid="achievement" data-done={done}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-black">
          {done ? "🏆" : "🔒"} {tData(a.label)}
        </span>
        <span className={`shrink-0 text-sm font-black ${done ? "text-amber-500" : "text-slate-500"}`}>
          {done ? t("達成!") : `💎${a.gems}`}
        </span>
      </div>
      <span className="flex justify-between gap-2 text-xs text-slate-500">
        <span>
          {showGroup && <span className="mr-1">{ACHIEVEMENT_GROUPS[a.group].split(" ")[0]}</span>}
          {tData(a.description)}
        </span>
        {!done && (
          <span className="shrink-0 tabular-nums">
            {value.toLocaleString()} / {a.target.toLocaleString()}
          </span>
        )}
      </span>
      <AnimatedBar
        ratio={value / a.target}
        className={done ? "bg-amber-400" : "bg-sky-400"}
        height="h-2.5"
        delay={0.1 + Math.min(index, 10) * 0.04}
      />
    </li>
  );
}
