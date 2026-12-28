"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Hud } from "@/components/game/Hud";
import { BigBanner, FeverOverlay, ScorePopup } from "@/components/game/Overlays";
import { QuestionBoard, type Feedback } from "@/components/game/QuestionBoard";
import { SpellingBoard } from "@/components/game/SpellingBoard";
import { SESSION_MS } from "@/components/game/PlayScreen";
import { preloadVoice, sfx, speak, unlockAudio } from "@/lib/fx/audio";
import { burstConfetti, feverConfetti, useEffectLevel, vibrate } from "@/lib/fx/effects";
import { pointsFor } from "@/lib/score";
import { PRACTICE_STEPS, practiceQuestion } from "@/lib/tutorial/practice";
import { getWords } from "@/lib/words";
import { useSettings } from "@/stores/settings";
import { useTutorial } from "@/stores/tutorial";
import { t, tData } from "@/lib/i18n";

const NEXT_DELAY_CORRECT = 900;
const RETRY_DELAY = 1700;
const FEVER_DEMO_MS = 3000;

/**
 * 初めての人向けの練習プレイ。時間は進まず、ガイドの吹き出しに従って1つずつ操作する。
 * 答えは学習記録にも報酬にも残さない。
 */
export function PracticeScreen() {
  const router = useRouter();
  const level = useEffectLevel();
  const showJapanese = useSettings((s) => s.showJapanese);
  const tapToAnswer = useSettings((s) => s.tapToAnswer);
  const hints = useSettings((s) => s.hints);
  const finishPractice = useTutorial((s) => s.finishPractice);

  const [index, setIndex] = useState(0);
  /** 問題を出し直すたびに増やす(盤面を作り直す) */
  const [attempt, setAttempt] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [wrongOnce, setWrongOnce] = useState(false);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [feverSeen, setFeverSeen] = useState(false);
  const [banner, setBanner] = useState<{ text: string; sub?: string; className?: string } | null>(null);
  const [popup, setPopup] = useState<{ id: number; x: number; y: number; text: string } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const step = PRACTICE_STEPS[index];
  const question = useMemo(
    () => (step.kind === "question" ? practiceQuestion(step, getWords(), index * 100 + attempt) : null),
    [attempt, index, step],
  );

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  const playSound = useCallback((fn: () => void) => {
    if (useSettings.getState().sound) fn();
  }, []);

  useEffect(() => {
    const pending = timers.current;
    const onPointer = () => unlockAudio();
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      pending.forEach(clearTimeout);
    };
  }, []);

  // 問題が出たら(やり直しのときも)音を鳴らす
  useEffect(() => {
    if (!question) return;
    preloadVoice(question.target.word, question.target.lang);
    if (question.mode === "listening") speak(question.target.word, question.target.lang);
    if (!question.isIntro) return;
    later(() => setBanner({ text: "NEW!", sub: t("新しい単語"), className: "rainbow-text" }), 0);
    later(() => setBanner(null), 800);
    playSound(() => {
      sfx.intro();
      speak(question.target.word, question.target.lang);
    });
  }, [later, playSound, question]);

  const finish = useCallback(() => {
    finishPractice();
    router.replace("/play");
  }, [finishPractice, router]);

  const next = useCallback(() => {
    setWrongOnce(false);
    setFeedback(null);
    setIndex((i) => Math.min(i + 1, PRACTICE_STEPS.length - 1));
  }, []);

  const handleAnswer = useCallback(
    (chosenId: string, rect: DOMRect | undefined) => {
      if (!question || feedback) return;
      const correct = chosenId === question.target.id;
      setFeedback({ chosenId, correct });
      if (correct) {
        const nextCombo = question.isIntro ? combo : combo + 1;
        const points = pointsFor(nextCombo, false, question.isIntro);
        setScore((s) => s + points);
        setCombo(nextCombo);
        playSound(() => {
          sfx.correct(nextCombo);
          setTimeout(() => speak(question.target.word, question.target.lang), 120);
        });
        vibrate(25);
        if (rect) {
          burstConfetti(level, { x: (rect.left + rect.width / 2) / window.innerWidth, y: (rect.top + rect.height / 2) / window.innerHeight }, 1);
          setPopup({ id: Date.now(), x: rect.left + rect.width / 2, y: rect.top, text: `+${points}` });
        }
        later(next, NEXT_DELAY_CORRECT);
      } else {
        setCombo(0);
        setWrongOnce(true);
        playSound(() => {
          sfx.wrong();
          setTimeout(() => speak(question.target.word, question.target.lang), 400);
        });
        vibrate([70, 40, 70]);
        // 正解を見せてから、同じ問題をもう一度
        later(() => {
          setFeedback(null);
          setAttempt((a) => a + 1);
        }, RETRY_DELAY);
      }
    },
    [combo, feedback, later, level, next, playSound, question],
  );

  const showFever = useCallback(() => {
    setFever(true);
    setBanner({ text: "FEVER!!", sub: t("スコア3倍"), className: "rainbow-text" });
    playSound(() => sfx.fever());
    feverConfetti(level);
    vibrate([40, 30, 40, 30, 120]);
    later(() => setBanner(null), 1100);
    later(() => {
      setFever(false);
      setFeverSeen(true);
    }, FEVER_DEMO_MS);
  }, [later, level, playSound]);

  const onTalkButton = () => {
    playSound(() => sfx.tap());
    if (step.kind !== "talk") return next();
    if (step.finale) return finish();
    if (step.fever && !feverSeen) return showFever();
    next();
  };

  useEffect(() => {
    if (step.kind === "talk" && step.finale) {
      feverConfetti(level);
      playSound(() => sfx.fever());
    }
  }, [level, playSound, step]);

  const guideText =
    step.kind === "question"
      ? wrongOnce && feedback === null
        ? t("おしい! もう一度やってみよう。{v}", { v: tapToAnswer || !step.textNoTap ? step.text : step.textNoTap })
        : feedback?.correct === false
          ? t("おしい! 光っているのが正解。発音も聞いてみてね。")
          : feedback?.correct
            ? t("せいかい!")
            : tapToAnswer || !step.textNoTap
              ? step.text
              : step.textNoTap
      : step.fever && feverSeen
        ? t("これがフィーバー! 画面が虹色に光っている間は、スコアが3倍だよ。")
        : step.text;
  /** 問題が作れなかったとき(単語データが変わったとき)は説明だけにして先へ進める */
  const talking = step.kind === "talk" || !question;
  const talkButton = step.kind === "talk" ? (step.fever && feverSeen ? t("つぎへ") : step.button) : t("つぎへ");
  const onPickup = useCallback(() => playSound(() => sfx.pickup()), [playSound]);


  return (
    <motion.main
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex min-h-dvh touch-none select-none flex-col overscroll-none [-webkit-touch-callout:none] [-webkit-user-select:none]"
      data-testid="tutorial"
    >
      <FeverOverlay active={fever} intense={level === "max"} />
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col">
        {step.kind === "talk" && (
          <Hud
            timeLeftMs={SESSION_MS}
            totalMs={SESSION_MS}
            score={score}
            combo={step.fever ? (fever || feverSeen ? 10 : Math.max(combo, 2)) : combo}
            fever={fever}
            onExit={() => {}}
            highlight={step.highlight}
          />
        )}

        <Guide
          key={`${step.id}-${guideText}`}
          text={tData(guideText)}
          stepNumber={index + 1}
          total={PRACTICE_STEPS.length}
          onSkip={finish}
          big={talking}
        />

        {question?.mode === "spelling" && (
          <SpellingBoard
            key={question.step}
            question={question}
            showJapanese={showJapanese}
            feedback={feedback}
            onAnswer={handleAnswer}
            onPickup={onPickup}
            hints={hints}
          />
        )}
        {question && question.mode !== "spelling" && (
          <QuestionBoard
            key={question.step}
            question={question}
            showJapanese={showJapanese}
            feedback={feedback}
            onAnswer={handleAnswer}
            onPickup={onPickup}
            tapToAnswer={tapToAnswer}
            hints={hints}
          />
        )}

        {talking && (
          <div className="mt-auto flex justify-center px-4 pb-10">
            <AnimatePresence mode="wait">
              {!fever && (
                <motion.button
                  key={talkButton}
                  type="button"
                  onClick={onTalkButton}
                  data-testid="tutorial-next"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 400, damping: 15 }}
                  className="pop-border w-full max-w-sm rounded-2xl bg-yellow-300 py-4 text-2xl font-black text-slate-900"
                >
                  {tData(talkButton)}
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      <BigBanner show={banner !== null} text={banner?.text ?? ""} sub={banner?.sub} className={banner?.className} />
      <ScorePopup popup={popup} />
    </motion.main>
  );
}

/** ガイドの吹き出し。練習中はいつでもスキップできる */
function Guide({
  text,
  stepNumber,
  total,
  onSkip,
  big,
}: {
  text: string;
  stepNumber: number;
  total: number;
  onSkip: () => void;
  big: boolean;
}) {
  return (
    <div className={`flex items-start gap-2 px-4 ${big ? "pt-8" : "pt-3"}`}>
      <motion.span
        aria-hidden
        className={big ? "text-6xl" : "text-4xl"}
        animate={{ rotate: [0, -8, 8, 0], y: [0, -4, 0] }}
        transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 0.8 }}
      >
        🐥
      </motion.span>
      <motion.div
        className="pop-border relative flex-1 rounded-2xl bg-white px-3 py-2"
        initial={{ scale: 0.85, opacity: 0, x: -10 }}
        animate={{ scale: 1, opacity: 1, x: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 20 }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black text-slate-400" data-testid="tutorial-step">
            {t("練習 {stepNumber} / {total}", { stepNumber, total })}
          </span>
          <button
            type="button"
            onClick={onSkip}
            data-testid="tutorial-skip"
            className="rounded-full px-2 text-xs font-black text-slate-400 underline"
          >
            {t("スキップ ▶")}
          </button>
        </div>
        <p className={`font-black leading-snug text-slate-900 ${big ? "text-lg" : "text-sm"}`} data-testid="tutorial-text">
          {text}
        </p>
      </motion.div>
    </div>
  );
}
