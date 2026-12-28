"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import Image from "next/image";
import { useState } from "react";
import { unlockAudio } from "@/lib/fx/audio";
import { isDue, isForgetting, isMastered } from "@/lib/srs";
import { allBandsLabel, bandLabel, SCORE_BANDS, THEMES, type Lang, type ScoreBand, type Theme } from "@/lib/types";
import { MIN_WEAK, weakWords } from "@/lib/weak";
import { filterScope } from "@/lib/words";
import { useWords } from "@/stores/hydration";
import { CurrencyBar } from "@/components/economy/CurrencyBar";
import { DailyMissions } from "@/components/economy/DailyMissions";
import { LoginBonus } from "@/components/economy/LoginBonus";
import { EventBanner } from "@/components/events/EventBanner";
import { SeasonBanner } from "@/components/events/SeasonBanner";
import { LangButton } from "@/components/LangSheet";
import { useNewsList } from "@/components/news/useNewsList";
import { usePendingPresents } from "@/components/presents/usePresents";
import { LevelBar, SocialNotices } from "@/components/social/common";
import { Chip, Hydrated, Panel, PopButton } from "@/components/ui";
import { usePlayMode } from "@/stores/playMode";
import { useSocial } from "@/stores/social";
import { useProgress } from "@/stores/progress";
import { useSettings } from "@/stores/settings";
import { t, tData } from "@/lib/i18n";

export default function HomePage() {
  return (
    <Hydrated>
      <Home />
    </Hydrated>
  );
}

function toggle<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function Home() {
  const { bands, themes, tapToAnswer, lang, update } = useSettings();
  const { progress, bestScore, bestCombo } = useProgress();
  const words = useWords(lang);
  const scope = filterScope(words, bands, themes);
  const [now] = useState(Date.now);
  const learned = scope.filter((w) => (progress[w.id]?.exposures ?? 0) > 0).length;
  const mastered = scope.filter((w) => isMastered(progress[w.id])).length;
  const due = scope.filter((w) => isDue(progress[w.id], now)).length;
  const forgetting = scope.filter((w) => isForgetting(progress[w.id], now)).length;
  const weak = weakWords(words, progress).length;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-6">
      <header className="flex items-center justify-between">
        <motion.div
          initial={{ scale: 0.5, rotate: -10 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 12 }}
        >
          <Image src="/logo.svg" alt="DOPATAN" width={240} height={60} priority className="h-auto w-[150px] sm:w-[240px]" />
        </motion.div>
        <div className="flex shrink-0 gap-1.5">
          <NewsButton />
          <PresentsButton />
          <ProfileButton />
          <PopButton href="/settings" color="white" className="h-11 w-11 !px-0 !py-0" testId="open-settings">
            ⚙️
          </PopButton>
        </div>
      </header>

      <LangButton />

      <CurrencyBar now={now} />
      <LevelBar />

      <motion.div
        className="flex justify-center pt-2"
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <PopButton
          href="/play"
          onClick={unlockAudio}
          color="yellow"
          className="w-64 py-6 text-4xl"
          testId="play"
        >
          ▶ PLAY
        </PopButton>
      </motion.div>

      <p className="-mt-2 text-center text-sm font-black text-white">
        {tapToAnswer ? t("1回90秒・スワイプかタップで答えよう") : t("1回90秒・スワイプで答えよう")}
      </p>

      {forgetting > 0 && (
        <motion.p
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="pop-border mx-auto -mt-2 rounded-full bg-lime-200 px-4 py-1 text-center text-sm font-black"
          data-testid="home-forgetting"
        >
          {t("🧠 忘れかけの単語 {forgetting}語を復習しよう!", { forgetting })}
        </motion.p>
      )}

      {weak >= MIN_WEAK && (
        <div className="-mt-2 flex justify-center">
          <PopButton
            href="/play"
            onClick={() => {
              unlockAudio();
              usePlayMode.getState().set("weak");
            }}
            color="pink"
            className="px-4 py-2 text-sm"
            testId="home-weak"
          >
            {t("🔥 苦手復習({weak}語)", { weak })}
          </PopButton>
        </div>
      )}

      <SeasonBanner />
      <EventBanner />

      <div className="grid grid-cols-2 gap-3">
        <PopButton href="/gacha" color="pink" className="whitespace-nowrap px-2 py-4 text-lg sm:text-xl" testId="open-gacha">
          {t("🎰 ガチャ")}
        </PopButton>
        <PopButton href="/collection" color="mint" className="whitespace-nowrap px-2 py-4 text-lg sm:text-xl" testId="open-collection">
          {t("🎒 コレクション")}
        </PopButton>
        <PopButton href="/league" color="yellow" className="whitespace-nowrap px-2 py-4 text-lg sm:text-xl" testId="open-league">
          {t("🏆 リーグ")}
        </PopButton>
        <FriendsButton />
        <PopButton href="/words" color="white" className="col-span-2 whitespace-nowrap px-2 py-3 text-lg sm:text-xl" testId="open-words">
          {t("📖 単語帳")}
        </PopButton>
      </div>

      <DailyMissions now={now} />

      <Panel className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label={t("学習した")} value={`${learned}`} unit={`/ ${scope.length}`} />
          <Stat label={t("マスター")} value={`${mastered}`} unit={t("語")} />
          <Stat label={t("復習待ち")} value={`${due}`} unit={t("語")} highlight={due > 0} />
        </div>
        <div className="grid grid-cols-2 gap-2 border-t-2 border-slate-200 pt-2 text-center">
          <Stat label={t("ハイスコア")} value={bestScore.toLocaleString()} />
          <Stat label={t("最大コンボ")} value={`${bestCombo}`} />
        </div>
      </Panel>

      <Panel>
        <details data-testid="scope">
          <summary className="flex cursor-pointer items-center justify-between gap-2 font-black">
            <span>{t("出題範囲")}</span>
            <span className="truncate text-sm text-slate-500" data-testid="scope-summary">
              {scopeSummary(bands, themes, lang)} ▼
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Chip active={bands.length === 0} onClick={() => update({ bands: [] })}>
                {tData(allBandsLabel(lang))}
              </Chip>
              {SCORE_BANDS.map((b) => (
                <Chip key={b} active={bands.includes(b)} onClick={() => update({ bands: toggle(bands, b) })}>
                  {tData(bandLabel(b, lang))}
                </Chip>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip active={themes.length === 0} onClick={() => update({ themes: [] })}>
                {t("全テーマ")}
              </Chip>
              {(Object.keys(THEMES) as Theme[]).map((th) => (
                <Chip key={th} active={themes.includes(th)} onClick={() => update({ themes: toggle(themes, th) })}>
                  {t(THEMES[th])}
                </Chip>
              ))}
            </div>
          </div>
        </details>
      </Panel>

      <Link href="/about" className="self-center text-xs font-black text-white/80 underline" data-testid="open-about">
        {t("DOPATAN について")}
      </Link>

      <LoginBonus />
      <SocialNotices />
    </main>
  );
}

/** 出題範囲の1行の要約(例:「600・730点 / 全テーマ」「入門・初級 / 全テーマ」) */
function scopeSummary(bands: readonly ScoreBand[], themes: readonly Theme[], lang: Lang): string {
  const sorted = [...bands].sort();
  const b =
    bands.length === 0
      ? tData(allBandsLabel(lang))
      : lang === "en"
        ? t("{join}点", { join: sorted.join(t("・")) })
        : sorted.map((x) => tData(bandLabel(x, lang))).join(t("・"));
  const th = themes.length === 0 ? t("全テーマ") : themes.length <= 2 ? themes.map((x) => t(THEMES[x])).join(t("・")) : t("{length}テーマ", { length: themes.length });
  return `${b} / ${th}`;
}

function Stat({
  label,
  value,
  unit,
  highlight = false,
}: {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-black text-slate-500">{label}</span>
      <span className={`text-2xl font-black tabular-nums ${highlight ? "text-pink-500" : "text-slate-900"}`}>
        {value}
        {unit && <span className="ml-1 text-xs text-slate-500">{unit}</span>}
      </span>
    </div>
  );
}

/** プロフィール(名前・記録・ログイン)への入口 */
/** お知らせ。未読があれば数を出す */
function NewsButton() {
  const { unread } = useNewsList();
  return (
    <PopButton href="/news" color="white" className="relative h-11 w-11 !px-0 !py-0" testId="open-news">
      📢
      {unread > 0 && (
        <motion.span
          key={unread}
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.4, 1] }}
          transition={{ duration: 0.4, delay: 0.3 }}
          className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-slate-900 bg-pink-500 px-1 text-xs text-white"
          data-testid="news-badge"
        >
          {unread}
        </motion.span>
      )}
    </PopButton>
  );
}

/** プレゼントボックス。未受け取りがあれば数を出す */
function PresentsButton() {
  const { pending } = usePendingPresents();
  return (
    <PopButton href="/presents" color="white" className="relative h-11 w-11 !px-0 !py-0" testId="open-presents">
      🎁
      {pending.length > 0 && (
        <motion.span
          key={pending.length}
          initial={{ scale: 0 }}
          animate={{ scale: [0, 1.4, 1] }}
          transition={{ duration: 0.4, delay: 0.3 }}
          className="absolute -right-2 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-slate-900 bg-pink-500 px-1 text-xs text-white"
          data-testid="presents-badge"
        >
          {pending.length}
        </motion.span>
      )}
    </PopButton>
  );
}

function ProfileButton() {
  return (
    <PopButton href="/profile" color="white" className="h-11 w-11 !px-0 !py-0" testId="open-profile">
      👤
    </PopButton>
  );
}

/** 届いた申請があれば数を出す */
function FriendsButton() {
  const incoming = useSocial((s) => s.inbox?.incomingRequests.length ?? 0);
  return (
    <PopButton href="/friends" color="white" className="relative whitespace-nowrap px-2 py-4 text-lg sm:text-xl" testId="open-friends">
      {t("👥 フレンド")}
      {incoming > 0 && (
        <span className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full border-2 border-slate-900 bg-pink-500 text-sm text-white">
          {incoming}
        </span>
      )}
    </PopButton>
  );
}
