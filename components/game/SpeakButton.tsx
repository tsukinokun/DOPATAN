"use client";

import { motion } from "framer-motion";
import { speakWord, unlockAudio } from "@/lib/fx/audio";
import type { WordSense } from "@/lib/types";
import { t } from "@/lib/i18n";

/**
 * ゲーム中に出題の単語の発音を何度でも聞くボタン。
 * 聞くと答えが分かる形式(絵 → 単語、つづり並べ替え)では、答えたあとだけ出す
 */
export function QuestionSpeakButton({ target, className = "" }: { target: WordSense; className?: string }) {
  return (
    <motion.button
      type="button"
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      whileTap={{ scale: 0.85 }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        unlockAudio();
        speakWord(target);
      }}
      aria-label={t("{word} の発音", { word: target.word })}
      data-testid="question-speak"
      data-sfx="off"
      className={`pop-border grid h-11 w-11 place-items-center rounded-full bg-yellow-300 text-xl ${className}`}
    >
      🔊
    </motion.button>
  );
}
