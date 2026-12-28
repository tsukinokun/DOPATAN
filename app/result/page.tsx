"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, useSyncExternalStore } from "react";
import { sfx, speakWord } from "@/lib/fx/audio";
import { WordText } from "@/components/WordText";
import { burstConfetti, useEffectLevel, vibrate } from "@/lib/fx/effects";
import { POS_LABEL, type Lang } from "@/lib/types";
import { derivativeLabel, exampleOf, getAllWords, langOfId, loadWords, meaningOf, subscribeWords } from "@/lib/words";
import { RewardList } from "@/components/economy/RewardList";
import { WordImage } from "@/components/game/cards";
import { totalXp, type LedgerEvent } from "@/lib/economy/ledger";
import { levelFromXp, rankFor, xpForLevel } from "@/lib/economy/rewards";
import { FillBar } from "@/components/fx/FillBar";
import { Ticker } from "@/components/fx/Ticker";
import type { FillPoint } from "@/lib/fx/fill";
import { Hydrated, Panel, PopButton } from "@/components/ui";
import { useSettings } from "@/stores/settings";
import { useWallet } from "@/stores/wallet";
import { StreakPopup } from "@/components/economy/StreakPopup";
import { useProgress, type SessionResult } from "@/stores/progress";
import { FirstTip } from "@/components/tutorial/FirstTip";
import { t, tData } from "@/lib/i18n";

export default function ResultPage() {
  return (
    <Hydrated>
      <Result />
    </Hydrated>
  );
}


function Result() {
  const result = useProgress((s) => s.lastResult);
  if (!result) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-4">
        <p className="text-xl font-black text-white">{t("まだプレイ記録がありません")}</p>
        <PopButton href="/play">▶ PLAY</PopButton>
      </main>
    );
  }
  return <ResultView result={result} />;
}

function ResultView({ result }: { result: SessionResult }) {
  const rewards = useWallet((s) => s.lastRewards);
  const streakOpen = useWallet((s) => s.pendingStreak !== null);
  const total = result.correct + result.wrong;
  const accuracy = total === 0 ? 0 : Math.round((result.correct / total) * 100);

  // 遊んだあとに学ぶ言語を切り替えていても、その回の言語の単語を読んで表示する
  const all = useSyncExternalStore(subscribeWords, getAllWords, getAllWords);
  const langs = [...new Set(result.answers.map((a) => langOfId(a.senseId)))].sort().join(",");
  useEffect(() => {
    for (const lang of langs.split(",")) if (lang) void loadWords(lang as Lang);
  }, [langs]);
  const byId = new Map(all.map((w) => [w.id, w]));
  // 単語ごとに、そのセッションで1回でも間違えたかをまとめる
  // 1回でもまちがえたら ❌、ヒントを見て正解しただけなら 💡、それ以外は ⭕
  const RANK = { ok: 0, hint: 1, miss: 2 } as const;
  const words = new Map<string, keyof typeof RANK>();
  for (const a of result.answers) {
    const mark = !a.correct ? "miss" : a.hinted ? "hint" : "ok";
    const prev = words.get(a.senseId);
    if (!prev || RANK[mark] > RANK[prev]) words.set(a.senseId, mark);
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6">
      {/* 継続ボーナスのポップアップを閉じてから、初回のヒントを出す */}
      {!streakOpen && <FirstTip id="result" delay={3500} />}
      <StreakPopup />
      <motion.h1
        initial={{ scale: 2, rotate: -10, opacity: 0 }}
        animate={{ scale: 1, rotate: -3, opacity: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 14 }}
        className="text-center text-5xl font-black text-yellow-300 text-stroke-lg"
      >
        RESULT
      </motion.h1>

      <Panel className="flex flex-col items-center gap-1">
        <ScoreWithBonus result={result} />
        <div className="mt-2 grid w-full grid-cols-3 text-center">
          <Mini label={t("正解率")} value={`${accuracy}%`} />
          <Mini label={t("最大コンボ")} value={`${result.maxCombo}`} />
          <Mini label={t("フィーバー")} value={t("{feverCount}回", { feverCount: result.feverCount })} />
        </div>
      </Panel>

      <XpGain events={rewards} />
      <LevelUp events={rewards} />
      <RewardList events={rewards} />

      <div className="flex gap-3">
        <PopButton href="/play" className="flex-1 text-xl" testId="play-again">
          {t("もう一回!")}
        </PopButton>
        <PopButton href="/" color="white" className="flex-1 text-xl">
          {t("ホーム")}
        </PopButton>
      </div>

      <h2 className="mt-2 text-xl font-black text-white text-stroke">{t("今回の単語")}</h2>
      <ul className="flex flex-col gap-3" data-testid="result-words">
        {[...words].map(([id, mark]) => {
          const ok = mark !== "miss";
          const w = byId.get(id);
          if (!w) return null;
          return (
            <li key={id}>
              <Panel className="flex gap-3">
                <WordImage sense={w} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className={`text-xl font-black ${ok ? "text-slate-900" : "text-pink-600"}`}>
                      {mark === "ok" ? "⭕" : mark === "hint" ? "💡" : "❌"} <WordText sense={w} />
                    </span>
                    {w.ipa && w.ipa !== w.word && w.lang !== "ja" && <span className="text-sm text-slate-500">{w.ipa}</span>}
                    <button
                      type="button"
                      onClick={() => speakWord(w)}
                      aria-label={t("{word} を再生", { word: w.word })}
                      className="text-lg"
                    >
                      🔊
                    </button>
                  </div>
                  <span className="font-black">
                    <span className="mr-1 rounded bg-slate-900 px-1 text-xs text-white">{tData(POS_LABEL[w.pos])}</span>
                    {meaningOf(w)}
                  </span>
                  <p className="text-sm text-slate-700">
                    {exampleOf(w).text}
                    <br />
                    <span className="text-slate-500">{exampleOf(w).translation}</span>
                  </p>
                  {w.derivatives.length > 0 && (
                    <p className="text-xs text-slate-500">
                      {t("派生語: {join}", { join: w.derivatives.map((d) => derivativeLabel(d)).join(" / ") })}
                    </p>
                  )}
                </div>
              </Panel>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

const BONUS_AT_MS = 1400;
const BONUS_DONE_MS = 2900;

/**
 * スコアの演出:ボーナス前のスコアまで数え上がる → 「Lv.12 ボーナス +12%!」が飛び出す → 合計まで数え上がって弾む。
 * NEW RECORD は最後に出す。演出を減らす設定のときは、合計と内訳をすぐ出す。
 */
function ScoreWithBonus({ result }: { result: SessionResult }) {
  const level = useEffectLevel();
  const quick = level === "low";
  const bonus = result.levelBonus && result.levelBonus.points > 0 ? result.levelBonus : null;
  const base = bonus ? (result.baseScore ?? result.score - bonus.points) : result.score;
  const [stage, setStage] = useState<"base" | "bonus" | "done">(bonus && !quick ? "base" : "done");

  // 段階ごとに次の段階を予約する(段階が変わると前の予約は片付くので、1つの effect でまとめて予約しない)
  useEffect(() => {
    if (stage === "base") {
      const timer = setTimeout(() => {
        setStage("bonus");
        const playSound = (fn: () => void) => {
          if (useSettings.getState().sound) fn();
        };
        playSound(() => sfx.comboMilestone());
        setTimeout(() => playSound(() => sfx.coin()), 250);
        burstConfetti(level, { x: 0.5, y: 0.25 }, 1.6);
        vibrate([30, 30, 60]);
      }, BONUS_AT_MS);
      return () => clearTimeout(timer);
    }
    if (stage === "bonus") {
      const timer = setTimeout(() => setStage("done"), BONUS_DONE_MS - BONUS_AT_MS);
      return () => clearTimeout(timer);
    }
  }, [level, stage]);

  useEffect(() => {
    if (stage === "done" && result.newRecord) burstConfetti(level, { x: 0.5, y: 0.3 }, 2);
  }, [level, result.newRecord, stage]);

  return (
    <>
      {result.newRecord && stage === "done" && (
        <motion.span
          className="rainbow-text text-2xl font-black"
          data-testid="new-record"
          initial={quick ? false : { scale: 0, rotate: -12 }}
          animate={{ scale: [0, 1.3, 1], rotate: [-12, 6, 0] }}
          transition={{ duration: 0.5 }}
        >
          NEW RECORD!!
        </motion.span>
      )}
      <span className="text-xs font-black text-slate-500">SCORE</span>
      <motion.div
        key={stage === "done" ? "done" : "counting"}
        className="relative rounded-2xl px-3"
        initial={stage === "done" && bonus && !quick ? { boxShadow: "0 0 0 0px #facc15cc" } : false}
        animate={stage === "done" && bonus && !quick ? { boxShadow: ["0 0 0 0px #facc15cc", "0 0 0 18px #facc1500"] } : undefined}
        transition={{ duration: 0.7 }}
      >
        <Ticker
          value={stage === "base" ? base : result.score}
          from={0}
          duration={1.2}
          testId="result-score"
          className="text-5xl font-black tabular-nums text-pink-500"
        />
        <AnimatePresence>
          {stage === "bonus" && bonus && (
            <motion.span
              key="fly"
              className="pointer-events-none absolute inset-x-0 -bottom-6 text-center text-2xl font-black text-amber-500 text-stroke"
              initial={{ y: 40, opacity: 0, scale: 0.6 }}
              animate={{ y: [40, 0, -24], opacity: [0, 1, 0], scale: [0.6, 1.4, 0.8] }}
              transition={{ duration: 1.1, times: [0, 0.4, 1] }}
            >
              +{bonus.points.toLocaleString()}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.div>
      {bonus && stage !== "base" && (
        <motion.div
          className="pop-border mt-3 flex flex-col items-center rounded-2xl bg-slate-900 px-4 py-1.5"
          initial={quick ? false : { scale: 0, rotate: -25, y: 20 }}
          animate={{ scale: 1, rotate: -3, y: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 11 }}
          data-testid="level-bonus"
        >
          <span className="rainbow-text text-2xl font-black">
            {t("Lv.{level} ボーナス +{percent}%!", { level: bonus.level, percent: bonus.percent })}
          </span>
        </motion.div>
      )}
      {bonus && stage === "done" && (
        <span className="mt-2 text-xs font-black text-slate-500" data-testid="score-breakdown">
          {t("基本 {base} + Lv.{level} ボーナス {points}", { base: base.toLocaleString(), level: bonus.level, points: bonus.points.toLocaleString() })}
        </span>
      )}
    </>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-black text-slate-500">{label}</span>
      <span className="text-xl font-black">{value}</span>
    </div>
  );
}

const XP_FILL_DELAY_S = 0.5;
const XP_FILL_STEP_S = 0.7;
/** 経験値バーが溜まり終わってから大きな LEVEL UP を出す */
const LEVEL_UP_DELAY_S = 2;

function xpPoint(xp: number): FillPoint {
  const level = levelFromXp(xp);
  const from = xpForLevel(level);
  return { level, ratio: (xp - from) / (xpForLevel(level + 1) - from) };
}

function xpCount(level: number, ratio: number): string {
  const need = xpForLevel(level + 1) - xpForLevel(level);
  return `${Math.round(ratio * need)} / ${need} XP`;
}

/** 今回もらった経験値で、レベルのバーが溜まっていく */
function XpGain({ events }: { events: LedgerEvent[] }) {
  const ledger = useWallet((s) => s.ledger);
  const gained = events.reduce((sum, e) => sum + (e.xp ?? 0), 0);
  if (gained === 0) return null;
  const total = totalXp(ledger);
  return (
    <Panel className="flex flex-col gap-3" testId="xp-bar">
      <div className="flex items-baseline justify-between">
        <h2 className="font-black">{t("経験値")}</h2>
        <span className="text-xl font-black text-amber-500">
          ⭐ +<Ticker value={gained} from={0} delay={XP_FILL_DELAY_S} duration={1.2} testId="xp-gained" className="tabular-nums" />
          XP
        </span>
      </div>
      <FillBar
        start={xpPoint(total - gained)}
        end={xpPoint(total)}
        delay={XP_FILL_DELAY_S}
        stepSeconds={XP_FILL_STEP_S}
        size="lg"
        label={(level) => <span data-testid="xp-level">Lv.{level}</span>}
        count={xpCount}
      />
      <span className="text-right text-xs font-black text-slate-500">
        {t("次のレベルまで あと {v} XP", { v: xpForLevel(levelFromXp(total) + 1) - total })}
      </span>
    </Panel>
  );
}

/** このプレイでレベルが上がったときだけ出る */
function LevelUp({ events }: { events: LedgerEvent[] }) {
  const ledger = useWallet((s) => s.ledger);
  const gained = events.reduce((sum, e) => sum + (e.xp ?? 0), 0);
  const total = totalXp(ledger);
  const before = levelFromXp(total - gained);
  const after = levelFromXp(total);
  if (gained === 0 || after <= before) return null;
  const rank = rankFor(after);
  const rankUp = rankFor(before).title !== rank.title;
  return (
    <motion.div
      initial={{ scale: 0, rotate: -20 }}
      animate={{ scale: 1, rotate: -3 }}
      transition={{ delay: LEVEL_UP_DELAY_S, type: "spring", stiffness: 300, damping: 12 }}
      className="pop-border flex flex-col items-center rounded-3xl bg-slate-900 py-3 text-center"
      data-testid="level-up"
    >
      <span className="rainbow-text text-4xl font-black">LEVEL UP!</span>
      <span className="text-xl font-black text-white">
        Lv.{before} → Lv.{after}
      </span>
      {rankUp && (
        <span className="text-lg font-black text-yellow-300">
          {t("{emoji} ランクアップ:{title}", { emoji: rank.emoji, title: rank.title })}
        </span>
      )}
    </motion.div>
  );
}
