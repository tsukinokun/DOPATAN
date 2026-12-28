"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { sfx } from "@/lib/fx/audio";
import { TIPS, type TipId } from "@/lib/tutorial/tips";
import { useSettings } from "@/stores/settings";
import { useTutorial } from "@/stores/tutorial";
import { t, tData } from "@/lib/i18n";

/** その画面を初めて開いたときだけ、ガイドが一言説明する */
export function FirstTip({ id, delay = 500 }: { id: TipId; delay?: number }) {
  const seen = useTutorial((s) => s.seenTips.includes(id));
  const seeTip = useTutorial((s) => s.seeTip);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (seen) return;
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [delay, seen]);

  const tip = TIPS[id];
  // 親の画面のタップ(演出のスキップなど)に伝わらないようにする
  const close = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (useSettings.getState().sound) sfx.tap();
    seeTip(id);
  };

  return (
    <AnimatePresence>
      {ready && !seen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
          data-testid="first-tip"
          data-tip={id}
        >
          <motion.div
            role="dialog"
            aria-label={tData(tip.title)}
            className="pop-border flex w-full max-w-sm flex-col gap-3 rounded-3xl bg-white p-4"
            initial={{ y: 80, scale: 0.8 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 80, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 380, damping: 20 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2">
              <motion.span
                aria-hidden
                className="text-5xl"
                animate={{ rotate: [0, -10, 10, 0] }}
                transition={{ duration: 1, repeat: Infinity, repeatDelay: 1 }}
              >
                🐥
              </motion.span>
              <span className="text-2xl font-black">{tData(tip.title)}</span>
            </div>
            <ul className="flex flex-col gap-1.5">
              {tip.lines.map((line) => (
                <li key={line} className="flex gap-1.5 text-sm font-bold leading-snug">
                  <span aria-hidden>✨</span>
                  <span>{tData(line)}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={close}
              data-testid="first-tip-ok"
              className="pop-border rounded-2xl bg-yellow-300 py-3 text-xl font-black"
            >
              {t("わかった!")}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
