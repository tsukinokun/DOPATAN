"use client";

import { motion, useAnimationControls } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bgm, preloadVoice, sfx, speakWord, unlockAudio } from "@/lib/fx/audio";
import { burstConfetti, feverConfetti, useEffectLevel, vibrate } from "@/lib/fx/effects";
import { applyLevelBonus } from "@/lib/economy/levelBonus";
import { hintMultiplier, type HintUse } from "@/lib/hints";
import { equippedPerks } from "@/lib/economy/perks";
import { levelFromXp } from "@/lib/economy/rewards";
import { pointsFor } from "@/lib/score";
import { daysUntilReview } from "@/lib/srs";
import { skinCopies, totalXp } from "@/lib/economy/ledger";
import { sameMeaning } from "@/lib/distractors";
import { SessionEngine, type Question } from "@/lib/session";
import { MIN_WEAK, weakProgress, weakWords } from "@/lib/weak";
import { getWords, wordsInScope } from "@/lib/words";
import { usePlayMode } from "@/stores/playMode";
import { useProgress, type AnswerLog } from "@/stores/progress";
import { useSettings } from "@/stores/settings";
import { useSocial } from "@/stores/social";
import { useWallet } from "@/stores/wallet";
import { FEVER_EVERY, Hud } from "./Hud";
import { BigBanner, FeverOverlay, PauseDialog, ScorePopup } from "./Overlays";
import { QuestionBoard, type Feedback } from "./QuestionBoard";
import { SpellingBoard } from "./SpellingBoard";
import { t } from "@/lib/i18n";

/** 出題形式に合った盤面。忘れかけたマスター単語の復習には「久しぶり!」の印を付ける */
function Board(props: React.ComponentProps<typeof QuestionBoard>) {
  const board = props.question.mode === "spelling" ? <SpellingBoard {...props} /> : <QuestionBoard {...props} />;
  if (!props.question.comeback) return board;
  return (
    <div className="relative flex flex-1 flex-col">
      <motion.span
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: -6 }}
        transition={{ type: "spring", stiffness: 500, damping: 14 }}
        className="pointer-events-none absolute left-3 top-1 z-10 rounded-full border-2 border-slate-900 bg-lime-200 px-2 text-xs font-black"
        data-testid="comeback-badge"
      >
        {t("🧠 久しぶり!")}
      </motion.span>
      {board}
    </div>
  );
}

export const SESSION_MS = 90 * 1000;
const FEVER_MS = 8000;
const NEXT_DELAY_CORRECT = 650;
const NEXT_DELAY_WRONG = 1500;
const TIME_UP_DELAY = 1800;

type Phase = "countdown" | "playing" | "timeup";

export function PlayScreen() {
  const router = useRouter();
  const level = useEffectLevel();
  const showJapanese = useSettings((s) => s.showJapanese);
  const tapToAnswer = useSettings((s) => s.tapToAnswer);
  const hints = useSettings((s) => s.hints);
  const recordAnswer = useProgress((s) => s.recordAnswer);
  const finishSession = useProgress((s) => s.finishSession);

  // 苦手復習は、出題範囲に関係なく苦手な単語だけを「今すぐ復習」として出す(4語未満なら普通のプレイ)
  const [{ engine, weakMode }] = useState(() => {
    const mode = usePlayMode.getState().next;
    usePlayMode.getState().set("normal");
    const settings = useSettings.getState();
    const progress = useProgress.getState().progress;
    const { lang } = settings;
    const scope = wordsInScope(lang, settings.bands, settings.themes);
    const weak = mode === "weak" ? weakWords(getWords(lang), progress) : [];
    const useWeak = weak.length >= MIN_WEAK;
    const engine = new SessionEngine({
      allWords: getWords(lang),
      scope: useWeak ? weak : scope,
      progress: useWeak ? weakProgress(weak, progress) : progress,
      modes: settings.modes.length > 0 ? settings.modes : ["wordToPicture"],
      now: Date.now(),
      rng: Math.random,
    });
    return { engine, weakMode: useWeak };
  });

  // スキン効果はプレイ開始時のものを最後まで使う
  const [perks] = useState(() => {
    const { equipped, ledger } = useWallet.getState();
    return equippedPerks(equipped, skinCopies(ledger));
  });
  // スコアのボーナスは、ゲームを始めたときのレベルで決める
  const [playerLevel] = useState(() => levelFromXp(totalXp(useWallet.getState().ledger)));

  const [phase, setPhase] = useState<Phase>("countdown");
  const [countdown, setCountdown] = useState(3);
  const [question, setQuestion] = useState<Question | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [timeLeft, setTimeLeft] = useState(SESSION_MS);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [fever, setFever] = useState(false);
  const [banner, setBanner] = useState<{ text: string; sub?: string; className?: string; position?: "center" | "top" } | null>(null);
  const [popup, setPopup] = useState<{ id: number; x: number; y: number; text: string } | null>(null);
  const [paused, setPaused] = useState(false);

  const stats = useRef({ maxCombo: 0, correct: 0, wrong: 0, feverCount: 0, newWords: 0, answers: [] as AnswerLog[] });
  const scoreRef = useRef(0);
  const timeLeftRef = useRef(SESSION_MS);
  const pausedRef = useRef(false);
  /** フィーバーが終わる残り時間。一時停止中に終わらないよう、壁時計ではなくゲームの時間で決める */
  const feverEndsAt = useRef<number | null>(null);
  const bgm = useRef<Bgm | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const shake = useAnimationControls();

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const playSound = useCallback((fn: () => void) => {
    if (useSettings.getState().sound) fn();
  }, []);

  const showBanner = useCallback(
    (b: { text: string; sub?: string; className?: string; position?: "center" | "top" }, ms = 900) => {
      setBanner(b);
      later(() => setBanner((cur) => (cur === b ? null : cur)), ms);
    },
    [later],
  );

  const presentQuestion = useCallback(
    (q: Question) => {
      setFeedback(null);
      setQuestion(q);
      preloadVoice(q.target);
      // リスニングは問題が出たらすぐ聞かせる(効果音の設定とは関係なく、聞かないと答えられないため)
      if (q.mode === "listening") speakWord(q.target);
      if (q.isIntro) {
        showBanner({ text: "NEW!", sub: t("新しい単語"), className: "rainbow-text" }, 800);
        playSound(() => {
          sfx.intro();
          speakWord(q.target);
        });
      }
    },
    [playSound, showBanner],
  );

  // 最初のタップで音を有効にする(/play を直接開いたとき用)
  useEffect(() => {
    const onPointer = () => unlockAudio();
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, []);

  const startBgm = useCallback(() => {
    const s = useSettings.getState();
    if (!s.sound || !s.bgm) return;
    bgm.current?.stop();
    bgm.current = new Bgm();
    bgm.current.start();
    bgm.current.setFever(feverEndsAt.current !== null);
  }, []);

  const startGame = useCallback(() => {
    showBanner({ text: "GO!!", className: "text-yellow-300" }, 600);
    setPhase("playing");
    presentQuestion(engine.next());
    if (!pausedRef.current) startBgm();
  }, [engine, presentQuestion, showBanner, startBgm]);

  const endGame = useCallback(() => {
    setPhase("timeup");
    bgm.current?.stop();
    playSound(() => sfx.timeUp());
    // 時間切れのときは正解を見せるので、それに被らないよう上のほうに出す
    showBanner({ text: "TIME UP!", className: "text-pink-300", position: "top" }, TIME_UP_DELAY);
    later(() => {
      const now = Date.now();
      // レベル × 1% のボーナスを足した合計を、ハイスコア・ミッション・実績・イベントのすべてに使う
      const { total, ...levelBonus } = applyLevelBonus(scoreRef.current, playerLevel);
      finishSession({ score: total, baseScore: scoreRef.current, levelBonus, ...stats.current, finishedAt: now });
      // 学習記録を更新した後に報酬を計算する(マスターした単語や実績の判定に使うため)
      const [sessionEvent] = useWallet.getState().recordSession({ ...stats.current, score: total }, now);
      // ログイン中なら今週のリーグに XP を送る(失敗してもゲームは続ける)
      void useSocial.getState().submitXp(sessionEvent.xp ?? 0).catch(() => {});
      router.push("/event/progress");
    }, TIME_UP_DELAY);
  }, [finishSession, later, playSound, playerLevel, router, showBanner]);

  // 3, 2, 1, GO!
  useEffect(() => {
    const ids = [3, 2, 1, 0].map((n, i) =>
      setTimeout(() => {
        setCountdown(n);
        playSound(() => sfx.countdown(n === 0));
        if (n === 0) startGame();
      }, i * 700),
    );
    return () => ids.forEach(clearTimeout);
  }, [playSound, startGame]);

  // タイマー(タブが裏にある間と、一時停止中は止める)
  useEffect(() => {
    if (phase !== "playing") return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (!document.hidden && !pausedRef.current) timeLeftRef.current = Math.max(0, timeLeftRef.current - (now - last));
      last = now;
      setTimeLeft(timeLeftRef.current);
      if (feverEndsAt.current !== null && timeLeftRef.current <= feverEndsAt.current) {
        feverEndsAt.current = null;
        setFever(false);
      }
      if (timeLeftRef.current === 0) {
        clearInterval(id);
        endGame();
      }
    }, 100);
    return () => clearInterval(id);
  }, [endGame, phase]);

  useEffect(() => {
    bgm.current?.setFever(fever);
  }, [fever]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      bgm.current?.stop();
    };
  }, []);

  const startFever = useCallback(() => {
    setFever(true);
    stats.current.feverCount++;
    showBanner({ text: "FEVER!!", sub: t("スコア3倍"), className: "rainbow-text" }, 1100);
    playSound(() => sfx.fever());
    feverConfetti(level);
    vibrate([40, 30, 40, 30, 120]);
    if (level !== "low") void shake.start({ x: [0, -10, 10, -6, 6, 0], transition: { duration: 0.4 } });
    feverEndsAt.current = Math.max(0, timeLeftRef.current - FEVER_MS);
  }, [level, playSound, shake, showBanner]);

  const handleAnswer = useCallback(
    (chosenId: string, rect: DOMRect | undefined, hint?: HintUse) => {
      if (!question || feedback || phase !== "playing" || pausedRef.current) return;
      // 正解と意味が同じ(一部でも重なる)選択肢を選んだときも正解にする(並べないようにしているが念のため)
      const chosen = question.options.find((o) => o.id === chosenId);
      const correct = chosenId === question.target.id || (chosen !== undefined && sameMeaning(chosen, question.target));
      // ヒントを見て正解したときは、点は減らしてコンボは続ける。覚えたことにはせず、また近いうちに出す
      const hinted = correct && (hint?.used ?? 0) > 0;
      engine.answer(question, correct && !hinted);
      const next = recordAnswer(question.target.id, !correct ? "wrong" : hinted ? "hinted" : "correct");
      stats.current.answers.push({ senseId: question.target.id, correct, ...(hinted ? { hinted } : {}) });
      setFeedback({ chosenId, correct });

      if (correct) {
        stats.current.correct++;
        if (question.isIntro) stats.current.newWords++;
        const nextCombo = question.isIntro ? combo : combo + 1;
        const points = Math.max(
          1,
          Math.round(pointsFor(nextCombo, fever, question.isIntro, perks) * hintMultiplier(hint?.used ?? 0, hint?.max ?? 0)),
        );
        scoreRef.current += points;
        setScore(scoreRef.current);
        setCombo(nextCombo);
        stats.current.maxCombo = Math.max(stats.current.maxCombo, nextCombo);
        playSound(() => {
          sfx.correct(nextCombo);
          setTimeout(() => speakWord(question.target), 120);
        });
        vibrate(25);
        if (rect) {
          burstConfetti(
            level,
            { x: (rect.left + rect.width / 2) / window.innerWidth, y: (rect.top + rect.height / 2) / window.innerHeight },
            fever ? 1.5 : 0.6 + Math.min(nextCombo, 20) / 20,
          );
          setPopup({ id: Date.now(), x: rect.left + rect.width / 2, y: rect.top, text: hinted ? `💡+${points}` : `+${points}` });
        }
        if (!question.isIntro && nextCombo > 0) {
          if (nextCombo % FEVER_EVERY === 0) startFever();
          else if (question.comeback) {
            // 忘れかけていたマスター単語を思い出せた
            const days = daysUntilReview(next, Date.now());
            showBanner(
              hinted
                ? { text: t("思い出した!"), sub: t("次の復習は{days}日後", { days }), className: "text-sky-200" }
                : { text: t("覚えてた!"), sub: t("次の復習は{days}日後", { days }), className: "text-lime-300" },
              1000,
            );
          } else if (nextCombo % 5 === 0) {
            showBanner({ text: `${nextCombo} COMBO!`, className: "text-yellow-300" }, 700);
            playSound(() => sfx.comboMilestone());
          }
        }
      } else {
        stats.current.wrong++;
        setCombo(0);
        if (question.comeback) {
          showBanner({ text: t("おしい!"), sub: t("{v}日後にもう一度", { v: daysUntilReview(next, Date.now()) || 1 }), className: "text-pink-200" }, 1000);
        }
        playSound(() => {
          sfx.wrong();
          // 間違えたときも、正解の単語の発音を聞かせる
          setTimeout(() => speakWord(question.target), 400);
        });
        vibrate([70, 40, 70]);
        const amplitude = level === "max" ? 18 : level === "standard" ? 8 : 0;
        if (amplitude) {
          void shake.start({
            x: [0, -amplitude, amplitude, -amplitude / 2, amplitude / 2, 0],
            transition: { duration: 0.35 },
          });
        }
      }

      later(() => {
        if (timeLeftRef.current > 0) presentQuestion(engine.next());
      }, correct ? NEXT_DELAY_CORRECT : NEXT_DELAY_WRONG);
    },
    [combo, engine, feedback, fever, later, level, perks, phase, playSound, presentQuestion, question, recordAnswer, shake, showBanner, startFever],
  );

  const pause = useCallback(() => {
    if (phase === "timeup") return;
    pausedRef.current = true;
    setPaused(true);
    bgm.current?.stop();
  }, [phase]);

  const resume = useCallback(() => {
    pausedRef.current = false;
    setPaused(false);
    if (phase === "playing") startBgm();
  }, [phase, startBgm]);

  // スワイプ中にブラウザの「引っ張って更新」やスクロールが起きないよう、画面全体のタッチ操作を止める
  return (
    // スマホで長押しすると文字の選択や画像のメニューが始まってドラッグが止まるので、ゲーム中は出さない
    <motion.main
      animate={shake}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex min-h-dvh touch-none select-none flex-col overscroll-none [-webkit-touch-callout:none] [-webkit-user-select:none]"
    >
      <FeverOverlay active={fever} intense={level === "max"} />
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col">
        {weakMode && (
          <span className="mx-auto mt-2 rounded-full border-2 border-slate-900 bg-orange-400 px-3 text-xs font-black text-white" data-testid="weak-mode">
            {t("🔥 苦手復習")}
          </span>
        )}
        <Hud
          timeLeftMs={timeLeft}
          totalMs={SESSION_MS}
          score={score}
          combo={combo}
          fever={fever}
          onExit={pause}
        />
        {question && phase !== "countdown" && (
          <Board
            tapToAnswer={tapToAnswer}
            hints={hints}
            key={question.step}
            question={question}
            showJapanese={showJapanese}
            feedback={phase === "timeup" ? (feedback ?? { chosenId: "", correct: false }) : feedback}
            onAnswer={handleAnswer}
            onPickup={() => playSound(() => sfx.pickup())}
            paused={paused}
          />
        )}
      </div>
      <BigBanner
        show={phase === "countdown"}
        text={countdown === 0 ? "" : String(countdown)}
        className="text-white"
      />
      <BigBanner
        show={banner !== null}
        text={banner?.text ?? ""}
        sub={banner?.sub}
        className={banner?.className}
        position={banner?.position}
      />
      <ScorePopup popup={popup} />
      <PauseDialog open={paused} onResume={resume} onQuit={() => router.push("/")} />
    </motion.main>
  );
}
