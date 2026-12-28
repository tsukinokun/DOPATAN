"use client";

import { EventBoard } from "@/components/events/EventBoard";
import { useCurrentEvent } from "@/components/events/useEvent";
import { MilestoneRow, NextGoal } from "@/components/events/Milestones";
import { SkinCard } from "@/components/skins/SkinCard";
import { Hydrated, Panel, PopButton } from "@/components/ui";
import { skinCopies } from "@/lib/economy/ledger";
import { presentEventId } from "@/lib/presents/presents";
import { timeLeftLabel } from "@/lib/events/week";
import { getSkin } from "@/lib/skins";
import type { Milestone } from "@/lib/events/types";
import { FirstTip } from "@/components/tutorial/FirstTip";
import { t, tData } from "@/lib/i18n";

export default function EventPage() {
  return (
    <Hydrated>
      <Event />
    </Hydrated>
  );
}

function Event() {
  const { now, ev, result, rules, ledger } = useCurrentEvent();
  const reached = new Set(result.run.reached);
  const milestones = rules.milestones(ev.week);
  const upcoming = milestones.filter((m) => !reached.has(m.id));
  const done = milestones.filter((m) => reached.has(m.id));
  const next = upcoming[0];
  const progress = (rules.progress as (s: unknown, w: string) => { value: number; max: number; text: string })(
    result.run.state,
    ev.week,
  );
  const received = (m: Milestone) => Boolean(ledger[presentEventId({ source: "event", id: `${ev.week}:${m.id}` })]);
  const skin = getSkin(rules.limitedSkin)!;
  const copies = skinCopies(ledger).get(skin.id);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6">
      <FirstTip id="event" />
      <header className="flex items-center gap-3">
        <PopButton href="/" color="white" className="px-3 py-2">
          ←
        </PopButton>
        <div className="flex flex-col">
          <span className="text-xs font-black text-white text-stroke">{t("今週のイベント・⏰ {timeLeftLabel}", { timeLeftLabel: timeLeftLabel(ev.end, now) })}</span>
          <h1 className="text-3xl font-black text-white text-stroke" data-testid="event-title">
            {rules.emoji} {tData(rules.name)}
          </h1>
        </div>
      </header>

      <div className="flex justify-center">
        <EventBoard result={result} week={ev.week} />
      </div>

      <NextGoal goal={next} progressText={progress.text} />

      <Panel className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="shrink-0 font-black">{t("報酬")}</h2>
          <PopButton href="/presents" color="white" className="whitespace-nowrap px-3 py-1 text-sm">
            {t("🎁 プレゼントボックスへ")}
          </PopButton>
        </div>
        <p className="text-xs text-slate-500">{t("報酬はプレゼントボックスに届きます(イベント終了から7日以内に受け取ってね)。")}</p>
        <ul className="flex flex-col gap-1.5" data-testid="event-milestones">
          {upcoming.map((m) => (
            <MilestoneRow key={m.id} m={m} got={false} received={false} />
          ))}
          {done.length > 0 && (
            <li>
              <details data-testid="event-done">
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

      <Panel className="flex items-center gap-3">
        <div className="w-32 shrink-0">
          <SkinCard skin={skin} copies={copies} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-black">{t("🏆 完走報酬の限定スキン")}</span>
          <span className="text-xs text-slate-500">
            {t("ガチャでは手に入りません。同じイベントがまた来たときに完走すると、かぶりでレベルが上がります。")}
          </span>
        </div>
      </Panel>

      <Panel>
        <details>
          <summary className="cursor-pointer font-black">{t("ルール")}</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm">
            {rules.rules.map((r) => (
              <li key={r}>{tData(r)}</li>
            ))}
            <li>{t("イベントは毎週月曜0時(日本時間)に切り替わります。すごろく → ビンゴ → ボスバトル → スタンプラリーの順です。")}</li>
          </ul>
        </details>
      </Panel>
    </main>
  );
}
