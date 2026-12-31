"use client";

import { OmikujiBoard, TreeBoard } from "@/components/events/Boards";
import { MilestoneRow, NextGoal } from "@/components/events/Milestones";
import { useCurrentSeason } from "@/components/events/useSeason";
import { SkinCard } from "@/components/skins/SkinCard";
import { Hydrated, Panel, PopButton } from "@/components/ui";
import { skinCopies } from "@/lib/economy/ledger";
import { seasonMilestones, seasonProgress } from "@/lib/events/season";
import { timeLeftLabel } from "@/lib/events/week";
import type { Milestone } from "@/lib/events/types";
import { presentEventId } from "@/lib/presents/presents";
import { getSkin } from "@/lib/skins";
import { t, tData } from "@/lib/i18n";

export default function SeasonPage() {
  return (
    <Hydrated>
      <Season />
    </Hydrated>
  );
}

function Season() {
  const { now, season, run, ledger } = useCurrentSeason();

  if (!season || !run) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-4 px-4 py-6">
        <Panel className="flex flex-col items-center gap-2 text-center" testId="season-closed">
          <span className="text-5xl">🎁</span>
          <span className="font-black">{t("期間限定イベントは終わりました")}</span>
          <span className="text-xs text-slate-500">{t("届いた報酬は、期限までプレゼントボックスで受け取れます。")}</span>
        </Panel>
        <PopButton href="/" color="white" className="px-4 py-2">
          {t("ホームへ")}
        </PopButton>
      </main>
    );
  }

  const rules = season.rules;
  const reached = new Set(run.reached);
  const milestones = seasonMilestones(season);
  const upcoming = milestones.filter((m) => !reached.has(m.id));
  const done = milestones.filter((m) => reached.has(m.id));
  const progress = seasonProgress(season, run);
  const received = (m: Milestone) => Boolean(ledger[presentEventId({ source: "event", id: `${season.id}:${m.id}` })]);
  const copies = skinCopies(ledger);
  const skinAt = new Map(milestones.filter((m) => m.reward.skin).map((m) => [m.reward.skin!, m.label]));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6">
      <header className="flex items-center gap-3">
        <PopButton href="/" color="white" className="px-3 py-2">
          ←
        </PopButton>
        <div className="flex flex-col">
          <span className="text-xs font-black text-white text-stroke">{t("期間限定・⏰ {timeLeftLabel}", { timeLeftLabel: timeLeftLabel(season.end, now) })}</span>
          <h1 className="text-2xl font-black text-white text-stroke sm:text-3xl" data-testid="season-title">
            {rules.emoji} {tData(rules.name)}
          </h1>
        </div>
      </header>

      <div className="flex justify-center">
        {run.kind === "tree" ? <TreeBoard state={run.state} /> : <OmikujiBoard state={run.state} />}
      </div>

      <NextGoal goal={upcoming[0]} progressText={progress.text} />

      <Panel className="flex flex-col gap-2">
        <span className="font-black">{t("🎁 限定スキン3種")}</span>
        <div className="grid grid-cols-3 gap-2">
          {season.skins.map((id) => {
            const skin = getSkin(id)!;
            return (
              <div key={id} className="flex flex-col items-center gap-1">
                <SkinCard skin={skin} copies={copies.get(id)} />
                <span className="text-center text-[11px] font-black text-slate-500">{tData(skinAt.get(id) ?? "")}</span>
              </div>
            );
          })}
        </div>
        <span className="text-xs text-slate-500">{t("ガチャでは手に入りません。このイベントだけの限定です。")}</span>
      </Panel>

      <Panel className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="shrink-0 font-black">{t("報酬")}</h2>
          <PopButton href="/presents" color="white" className="whitespace-nowrap px-3 py-1 text-sm">
            {t("🎁 プレゼントボックスへ")}
          </PopButton>
        </div>
        <p className="text-xs text-slate-500">{t("報酬はプレゼントボックスに届きます(イベント終了から7日以内に受け取ってね)。")}</p>
        <ul className="flex flex-col gap-1.5" data-testid="season-milestones">
          {upcoming.map((m) => (
            <MilestoneRow key={m.id} m={m} got={false} received={false} />
          ))}
          {done.length > 0 && (
            <li>
              <details>
                <summary className="cursor-pointer rounded-xl bg-emerald-100 px-2 py-1.5 text-sm font-black">
                  {t("✅ 達成済み {length}件 ▼", { length: done.length })}
                </summary>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {done.map((m) => (
                    <MilestoneRow key={m.id} m={m} got received={received(m)} />
                  ))}
                </ul>
              </details>
            </li>
          )}
        </ul>
      </Panel>

      <Panel>
        <details>
          <summary className="cursor-pointer font-black">{t("ルール")}</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
            {rules.rules.map((r) => (
              <li key={r}>{tData(r)}</li>
            ))}
            <li>{tData(season.period)}</li>
          </ul>
        </details>
      </Panel>
    </main>
  );
}
