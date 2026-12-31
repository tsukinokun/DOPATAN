"use client";

import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { speakWord } from "@/lib/fx/audio";
import { hiddenOptions, maxHints, type HintUse } from "@/lib/hints";
import type { Question } from "@/lib/session";
import type { WordSense } from "@/lib/types";
import { PictureCard, WordChip, type CardState } from "./cards";
import { useHintLevel } from "./useHints";
import { QuestionSpeakButton } from "./SpeakButton";
import { t } from "@/lib/i18n";
import { meaningOf } from "@/lib/words";

export type Feedback = { chosenId: string; correct: boolean };

/** 選択肢を押してから、これ以上指を動かすとキャンセル(px) */
const CANCEL_DISTANCE = 30;

type Props = {
  question: Question;
  showJapanese: boolean;
  feedback: Feedback | null;
  /** hint は答えるまでに出たヒントの段階数(used)と、最後までの段階数(max) */
  onAnswer: (chosenId: string, targetRect: DOMRect | undefined, hint?: HintUse) => void;
  onPickup?: () => void;
  /** 一時停止中は操作を受け付けない */
  paused?: boolean;
  /** 下の選択肢をタップしても答えられる(設定でオフにできる) */
  tapToAnswer?: boolean;
  /** 迷っているとヒントを出す(設定でオフにできる) */
  hints?: boolean;
};

/**
 * 上の「持ち上げるもの」を下の選択肢のどれかに重ねて答える(Drops 方式)。
 * 設定がオンなら、下の選択肢をタップしても答えられる。PC では数字キー(1〜4)でも選べる。
 */
export function QuestionBoard({
  question,
  showJapanese,
  feedback,
  onAnswer,
  onPickup,
  paused = false,
  tapToAnswer = true,
  hints = true,
}: Props) {
  const { target, options, mode, isIntro } = question;
  const targetRefs = useRef(new Map<string, HTMLElement>());
  const [hoverId, setHoverId] = useState<string | null>(null);
  /** 指(マウス)で押している最中の選択肢。離すと決定、ずらすとキャンセル */
  const [pressingId, setPressingId] = useState<string | null>(null);
  /** ずらしてキャンセルになった選択肢(「キャンセル」と少しのあいだ見せる) */
  const [canceledId, setCanceledId] = useState<string | null>(null);
  const press = useRef<{ id: string; pointerId: number; x: number; y: number; canceled: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const locked = feedback !== null || paused;
  // 迷っているとヒント:3秒ごとにハズレが1枚ずつ消え、最後は正解だけ残る(リスニングは先に和訳)
  const max = maxHints(question);
  const hintLevel = useHintLevel(max, !locked && hints);
  const hidden = useMemo(() => hiddenOptions(question, hintLevel), [question, hintLevel]);
  const showJa = mode === "listening" && hintLevel >= 1;

  const hitTest = useCallback((info: PanInfo): string | null => {
    const x = info.point.x - window.scrollX;
    const y = info.point.y - window.scrollY;
    for (const [id, el] of targetRefs.current) {
      if (hidden.has(id)) continue;
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return id;
    }
    return null;
  }, [hidden]);

  const answer = useCallback(
    (id: string) => {
      if (hidden.has(id)) return;
      onAnswer(id, targetRefs.current.get(id)?.getBoundingClientRect(), { used: hintLevel, max });
    },
    [hidden, hintLevel, max, onAnswer],
  );

  // 押している間は、指の位置(座標)で決定かキャンセルかを決める。
  // スマホのタッチは押したカードに指が「捕まる」ので、離した場所の要素では判断できない
  useEffect(() => {
    if (!pressingId) return;
    const current = () => press.current;
    const cancel = () => {
      const p = current();
      if (!p || p.canceled) return;
      p.canceled = true;
      setCanceledId(p.id);
    };
    const onMove = (e: PointerEvent) => {
      const p = current();
      if (!p || e.pointerId !== p.pointerId || p.canceled) return;
      const rect = targetRefs.current.get(p.id)?.getBoundingClientRect();
      const outside =
        !rect || e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
      if (outside || Math.hypot(e.clientX - p.x, e.clientY - p.y) >= CANCEL_DISTANCE) cancel();
    };
    const onUp = (e: PointerEvent) => {
      const p = current();
      if (!p || e.pointerId !== p.pointerId) return;
      onMove(e);
      press.current = null;
      setPressingId(null);
      // 押している間に答えが決まった・一時停止した・次の問題になったときは答えない
      if (!p.canceled && !locked && options.some((o) => o.id === p.id)) answer(p.id);
    };
    const onCancel = (e: PointerEvent) => {
      const p = current();
      if (!p || e.pointerId !== p.pointerId) return;
      press.current = null;
      setPressingId(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [pressingId, answer, locked, options]);

  // 「キャンセル」は少し見せてから消す
  useEffect(() => {
    if (!canceledId || pressingId) return;
    const t = setTimeout(() => setCanceledId(null), 600);
    return () => clearTimeout(t);
  }, [canceledId, pressingId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked) return;
      const index = Number(e.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < options.length) {
        answer(options[index].id); // 消えたハズレは answer の中で無視する
      } else if (options.length === 1 && (e.key === "Enter" || e.key === " ")) {
        answer(options[0].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, locked, options]);

  /** 押していて、まだキャンセルになっていない */
  const isPressed = (id: string) => pressingId === id && canceledId !== id && !locked;

  const stateFor = (sense: WordSense): CardState => {
    if (feedback) {
      if (sense.id === feedback.chosenId) return feedback.correct ? "correct" : "wrong";
      // ハズレのときと、意味が同じ別の選択肢で正解したときは、出題の答えも見せる
      if (sense.id === target.id) return "reveal";
      return "idle";
    }
    return hoverId === sense.id || isPressed(sense.id) ? "hover" : "idle";
  };

  const sourceHidden = feedback?.correct === true;
  // 発音を聞くボタン。リスニングは出題そのものを押すと聞ける。絵 → 単語は聞くと答えが分かるので、答えたあとだけ
  const canListen = mode === "wordToPicture" || isIntro || (mode === "pictureToWord" && feedback !== null);
  /** 下の選択肢が絵か(英単語→絵、リスニング)、英単語か(絵→英単語) */
  const picturesBelow = mode !== "pictureToWord";
  const grid =
    options.length === 1 ? "grid-cols-1 max-w-[16rem]" : "grid-cols-2 max-w-xl";

  return (
    <div className="flex flex-1 flex-col items-center justify-between gap-6 px-4 pb-8 pt-4">
      <div className="relative flex min-h-40 w-full items-center justify-center">
        <AnimatePresence>
          {hintLevel > 0 && !feedback && (
            <motion.span
              key={hintLevel}
              initial={{ scale: 0.4, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute -top-2 right-0 rounded-full border-2 border-slate-900 bg-yellow-200 px-2 text-xs font-black"
              data-testid="hint-badge"
            >
              {t("💡 ヒント {hintLevel}/{max}", { hintLevel, max })}
            </motion.span>
          )}
        </AnimatePresence>
        {canListen && !dragging && (
          <QuestionSpeakButton target={target} className="absolute left-0 top-1/2 z-10 -translate-y-1/2" />
        )}
        {/* ドラッグ中は元の場所に「ここで離すとキャンセル」の枠を出す */}
        <AnimatePresence>
          {dragging && !locked && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="pointer-events-none absolute inset-y-0 left-1/2 flex w-48 -translate-x-1/2 items-start justify-center rounded-3xl border-[3px] border-dashed border-white/80 bg-white/10 pt-1"
              data-testid="drag-cancel-zone"
            >
              <span className="rounded-full bg-slate-900/70 px-2 text-xs font-black text-white">{t("↩ ここで離すとキャンセル")}</span>
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div
          key={question.step}
          data-testid="drag-source"
          drag={!locked}
          dragSnapToOrigin
          dragElastic={0.9}
          dragMomentum={false}
          whileDrag={{ scale: 1.12, rotate: -4, zIndex: 50 }}
          initial={{ scale: 0.3, opacity: 0, y: -30 }}
          animate={
            sourceHidden
              ? { scale: 0, opacity: 0, transition: { duration: 0.2 } }
              : { scale: 1, opacity: 1, y: 0 }
          }
          transition={{ type: "spring", stiffness: 500, damping: 22 }}
          onDragStart={() => {
            setDragging(true);
            onPickup?.();
          }}
          onDrag={(_, info) => setHoverId(hitTest(info))}
          onDragEnd={(_, info) => {
            setDragging(false);
            setHoverId(null);
            const hit = hitTest(info);
            if (hit) answer(hit);
          }}
          onTap={mode === "listening" ? () => speakWord(target) : undefined}
          className={`relative cursor-grab touch-none active:cursor-grabbing ${
            mode === "pictureToWord" ? "h-40 w-40" : "min-w-44"
          }`}
        >
          {mode === "wordToPicture" && <WordChip sense={target} />}
          {mode === "pictureToWord" && <PictureCard sense={target} showJapanese={showJapanese} size="lg" />}
          {mode === "listening" && <SpeakerChip ja={showJa ? meaningOf(target) : undefined} />}
          {isIntro && !locked && !dragging && <SwipeHint />}
          {dragging && !locked && !hoverId && (
            <span
              className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900/80 px-2 text-xs font-black text-white"
              data-testid="drag-release-cancel"
            >
              {t("離すとキャンセル")}
            </span>
          )}
        </motion.div>
      </div>

      {/* 4枚の絵カードが縦に収まるよう、画面の高さに合わせて幅を抑える */}
      <div
        className={`grid w-full gap-4 ${grid}`}
        style={picturesBelow && options.length > 2 ? { maxWidth: "min(36rem, calc(100dvh - 24rem))" } : undefined}
      >
        {options.map((sense, i) => {
          const out = hidden.has(sense.id) && !feedback;
          const canTap = tapToAnswer && !locked && !out;
          return (
          <motion.div
            key={`${question.step}-${sense.id}`}
            ref={(el) => {
              if (el) targetRefs.current.set(sense.id, el);
              else targetRefs.current.delete(sense.id);
            }}
            data-testid={sense.id === target.id ? "drop-correct" : "drop-wrong"}
            // タップでも答えられる。少しの手ブレなら答えになり、ずらすとキャンセル(離すまで戻らない)
            onPointerDown={
              canTap
                ? (e) => {
                    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
                    press.current = { id: sense.id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, canceled: false };
                    setCanceledId(null);
                    setPressingId(sense.id);
                  }
                : undefined
            }
            data-hinted={out ? "out" : undefined}
            role={tapToAnswer ? "button" : undefined}
            aria-label={tapToAnswer ? t("選択肢{v}", { v: i + 1 }) : undefined}
            data-sfx="off"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={
              stateFor(sense) === "wrong"
                ? { scale: 1, opacity: 1, x: [0, -14, 14, -10, 10, 0] }
                : out
                  ? { scale: 0.82, opacity: 0.15, x: 0, filter: "grayscale(1)" }
                  : { scale: isPressed(sense.id) ? 0.95 : 1, opacity: 1, x: 0, filter: "grayscale(0)" }
            }
            transition={{ delay: feedback ? 0 : i * 0.05, type: "spring", stiffness: 420, damping: 20 }}
            className={`relative ${picturesBelow ? "aspect-square" : "h-24"} ${canTap ? "cursor-pointer touch-none select-none" : ""} ${out ? "pointer-events-none" : ""}`}
          >
            {picturesBelow ? (
              <PictureCard
                sense={sense}
                showJapanese={showJapanese}
                state={stateFor(sense)}
                revealWord={stateFor(sense) === "reveal"}
                size={options.length === 1 ? "lg" : "md"}
              />
            ) : (
              <WordChip sense={sense} state={stateFor(sense)} />
            )}
            <AnimatePresence>
              {(pressingId === sense.id || canceledId === sense.id) && !locked && (
                <motion.span
                  initial={{ opacity: 0, y: 6, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: canceledId === sense.id ? 0 : 0.12 }}
                  className={`pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-slate-900 px-2 text-[11px] font-black shadow ${
                    canceledId === sense.id ? "bg-slate-900 text-white" : "bg-white"
                  }`}
                  data-testid="press-hint"
                >
                  {canceledId === sense.id ? t("↩ キャンセル") : t("はなすと決定・ずらすとキャンセル")}
                </motion.span>
              )}
            </AnimatePresence>
            {options.length > 1 && (
              <span className="pointer-events-none absolute bottom-1 right-2 hidden text-xs font-black text-slate-900/40 sm:block">
                {i + 1}
              </span>
            )}
          </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/** リスニングで持ち上げる「音」。タップするともう一度聞ける */
function SpeakerChip({ ja }: { ja?: string }) {
  return (
    <div className="pop-border flex h-full w-full flex-col items-center justify-center rounded-3xl bg-white px-6 py-3" data-testid="speaker">
      <span className="text-5xl" aria-hidden>
        🔊
      </span>
      {ja ? (
        <motion.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-sm font-black text-pink-600"
          data-testid="hint-ja"
        >
          💡 {ja}
        </motion.span>
      ) : (
        <span className="text-xs font-black text-slate-500">{t("タップでもう一度")}</span>
      )}
    </div>
  );
}

function SwipeHint() {
  return (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 text-4xl"
      animate={{ y: [0, 40, 0], opacity: [1, 0.4, 1] }}
      transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
    >
      👇
    </motion.div>
  );
}
