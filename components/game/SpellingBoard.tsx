"use client";

import { motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { shuffle } from "@/lib/random";
import { spellingOf, type Question } from "@/lib/session";
import { PictureCard } from "./cards";
import type { Feedback } from "./QuestionBoard";
import { useHintLevel } from "./useHints";
import { QuestionSpeakButton } from "./SpeakButton";
import type { HintUse } from "@/lib/hints";
import { langInfo } from "@/lib/types";
import { t } from "@/lib/i18n";

/** つづり並べ替えで間違えたときに onAnswer に渡す ID(正解の ID と一致しない) */
export const WRONG_SPELLING = "__wrong_spelling__";

type Props = {
  question: Question;
  showJapanese: boolean;
  feedback: Feedback | null;
  onAnswer: (chosenId: string, targetRect: DOMRect | undefined, hint?: HintUse) => void;
  onPickup?: () => void;
  /** 一時停止中は操作を受け付けない */
  paused?: boolean;
  /** 迷っているとヒントを出す(設定でオフにできる) */
  hints?: boolean;
};

/**
 * 絵と日本語を見て、バラバラの文字をタップして英単語を作る。PC ではキーボードでも打てる。
 * 違う文字も枠に入り、⌫(Backspace)で1文字ずつ戻せる。全部の枠が埋まった時点で判定する。
 */
export function SpellingBoard({ question, showJapanese, feedback, onAnswer, onPickup, paused = false, hints = true }: Props) {
  // トルコ語の I/ı などに合わせて、その言語の決まりで小文字にする
  const locale = langInfo(question.target.lang).speech;
  // 日本語は読みのかなを並べる
  const word = (spellingOf(question.target) ?? question.target.word).toLocaleLowerCase(locale);
  const tiles = useMemo(
    () => shuffle([...word].map((letter, i) => ({ letter, key: i })), Math.random),
    [word],
  );
  const [used, setUsed] = useState<number[]>([]);
  const slotsRef = useRef<HTMLDivElement>(null);
  const locked = feedback !== null || paused;
  const typed = used.map((k) => tiles.find((t) => t.key === k)!.letter).join("");
  /** 今まで入れた文字に間違いがあるか(あれば次の文字ではなく ⌫ を光らせる) */
  const offTrack = !word.startsWith(typed);
  // 3秒止まると、次に押す文字(間違いがあれば ⌫)が光る。光った位置の数をヒントの回数として数える
  const hintNow = useHintLevel(1, !locked && hints, typed.length) > 0;
  const hinted = useRef(new Set<number>());
  useEffect(() => {
    if (hintNow && !offTrack) hinted.current.add(typed.length);
  }, [hintNow, offTrack, typed.length]);
  const nextLetter = word[typed.length];
  const hintKey =
    hintNow && !locked && !offTrack ? tiles.find((t) => t.letter === nextLetter && !used.includes(t.key))?.key : undefined;
  const hintUndo = hintNow && !locked && offTrack;

  const press = (key: number) => {
    if (locked || used.includes(key) || used.length >= word.length) return;
    onPickup?.();
    const next = [...used, key];
    setUsed(next);
    if (next.length < word.length) return;
    const spelled = next.map((k) => tiles.find((t) => t.key === k)!.letter).join("");
    if (spelled === word) {
      onAnswer(question.target.id, slotsRef.current?.getBoundingClientRect(), { used: hinted.current.size, max: word.length });
    } else {
      onAnswer(WRONG_SPELLING, undefined);
    }
  };

  const undo = () => {
    if (locked || used.length === 0) return;
    setUsed(used.slice(0, -1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked) return;
      if (e.key === "Backspace") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key.length !== 1 || !/\p{L}/u.test(e.key)) return;
      // 同じ文字が複数あるときは、まだ使っていないものから選ぶ。残っていない文字は無視する
      const tile = tiles.find((t) => t.letter === e.key.toLocaleLowerCase(locale) && !used.includes(t.key));
      if (tile) press(tile.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const revealed = feedback && !feedback.correct;
  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-6 px-4 pb-8 pt-4" data-testid="spelling-board" data-sfx="off">
      <div className="relative h-40 w-40">
        <PictureCard sense={question.target} showJapanese={showJapanese} size="lg" />
        {/* 聞くと答えが分かるので、答えたあとだけ */}
        {feedback && <QuestionSpeakButton target={question.target} className="absolute -right-14 top-1/2 -translate-y-1/2" />}
      </div>

      <div ref={slotsRef} className="flex flex-wrap justify-center gap-1.5" data-testid="spelling-slots">
        {[...word].map((letter, i) => {
          const filled = revealed ? letter : typed[i];
          // 判定で不正解のとき、間違えて入れた枠だけ揺らす
          const missed = revealed && typed[i] !== letter;
          return (
            <motion.span
              key={i}
              animate={missed ? { scale: 1, x: [0, -6, 6, -4, 4, 0] } : filled ? { scale: [1.3, 1] } : { scale: 1 }}
              className={`grid h-11 w-9 place-items-center rounded-xl border-[3px] border-slate-900 text-2xl font-black sm:h-12 sm:w-10 ${
                missed ? "bg-red-300" : revealed ? "bg-lime-300" : filled ? "bg-yellow-300" : "bg-white/70"
              }`}
            >
              {filled ?? ""}
            </motion.span>
          );
        })}
      </div>

      <div className="flex max-w-md flex-wrap justify-center gap-2">
        {tiles.map((t) => (
          <motion.button
            key={t.key}
            type="button"
            disabled={locked || used.includes(t.key)}
            onClick={() => press(t.key)}
            data-testid={`tile-${t.letter}`}
            data-hint={hintKey === t.key ? "next" : undefined}
            animate={
              hintKey === t.key
                  ? { x: 0, scale: [1, 1.15, 1], transition: { duration: 0.8, repeat: Infinity } }
                  : { x: 0, scale: 1 }
            }
            whileTap={{ scale: 0.9 }}
            className={`pop-border grid h-14 w-12 place-items-center rounded-2xl text-3xl font-black transition-opacity ${
              hintKey === t.key ? "bg-yellow-300 ring-4 ring-yellow-200" : "bg-white"
            } ${used.includes(t.key) ? "opacity-20" : ""}`}
          >
            {t.letter}
          </motion.button>
        ))}
      </div>

      <motion.button
        type="button"
        onClick={undo}
        disabled={locked || used.length === 0}
        data-testid="spelling-undo"
        data-hint={hintUndo ? "undo" : undefined}
        aria-label={t("1文字戻す")}
        animate={hintUndo ? { scale: [1, 1.12, 1], transition: { duration: 0.8, repeat: Infinity } } : { scale: 1 }}
        whileTap={{ scale: 0.9 }}
        className={`pop-border -mt-2 flex items-center gap-1 rounded-full px-5 py-2 text-lg font-black transition-opacity disabled:opacity-30 ${
          hintUndo ? "bg-yellow-300 ring-4 ring-yellow-200" : "bg-white"
        }`}
      >
        ⌫ <span className="text-sm">{t("戻す")}</span>
      </motion.button>
    </div>
  );
}
