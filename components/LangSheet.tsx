"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import { useEffectLevel } from "@/lib/fx/effects";
import { isMastered } from "@/lib/srs";
import { BASE_LANGS, bandRangeLabel, langInfo, LANGS, type BaseLang, type Lang } from "@/lib/types";
import { isKnownWordId, langOfId } from "@/lib/words";
import { useProgress } from "@/stores/progress";
import { useSettings } from "@/stores/settings";
import { getLocale, t, tData } from "@/lib/i18n";

/**
 * ホーム上部の「今学んでいる国」のボタン。押すと、下から出るシートで、
 * 自分の言語(画面と意味の言語)と、学ぶ国を選べる
 */
export function LangButton() {
  const lang = useSettings((s) => s.lang);
  const [open, setOpen] = useState(false);
  const info = langInfo(lang);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        data-testid="lang-button"
        className="pop-border mx-auto flex items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-sm font-black"
      >
        <span className="text-lg leading-none">{info.flag}</span>
        {t("{label}を学習中", { label: info.label })}
        <span className="text-xs text-slate-500">▼</span>
      </button>
      {open && <LangSheet current={lang} onClose={() => setOpen(false)} />}
    </>
  );
}

function LangSheet({ current, onClose }: { current: Lang; onClose: () => void }) {
  const quick = useEffectLevel() === "low";
  const progress = useProgress((s) => s.progress);
  const setLang = useSettings((s) => s.setLang);
  const setBase = useSettings((s) => s.setBase);
  const base: BaseLang = useSettings((s) => s.base) ?? getLocale();
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60"
      initial={quick ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      onClick={onClose}
      data-testid="lang-sheet"
    >
      <motion.div
        role="dialog"
        aria-label={t("学ぶ国を選ぶ")}
        initial={quick ? false : { y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        className="pop-border flex max-h-[92dvh] w-full max-w-xl flex-col gap-2 overflow-y-auto rounded-t-3xl bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3"
      >
        <span className="mx-auto h-1.5 w-12 rounded-full bg-slate-300" />
        <div className="flex items-center justify-between">
          <span className="text-lg font-black">{t("学ぶ国を選ぶ")}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("閉じる")}
            data-testid="lang-sheet-close"
            className="grid h-9 w-9 place-items-center rounded-full text-xl font-black text-slate-500"
          >
            ✕
          </button>
        </div>
        <span className="text-sm font-black text-slate-500">{t("自分の言語(画面と意味の言語)")}</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("自分の言語")}>
          {BASE_LANGS.map((b) => {
            const active = b.value === base;
            return (
              <button
                key={b.value}
                type="button"
                role="radio"
                aria-checked={active}
                // 画面の言語が変わると画面ごと描き直すので、シートは自然に閉じる
                onClick={() => setBase(b.value)}
                data-testid={`base-${b.value}`}
                className={`flex items-center gap-1 rounded-full border-2 border-slate-900 px-2.5 py-1 text-sm font-black ${
                  active ? "bg-yellow-200" : "bg-white"
                }`}
              >
                <span className="text-lg leading-none">{b.flag}</span>
                {b.native}
              </button>
            );
          })}
        </div>
        <span className="mt-1 text-sm font-black text-slate-500">{t("学ぶ国")}</span>
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" role="radiogroup" aria-label={t("学ぶ言語")}>
          {LANGS.filter((l) => l.value !== base).map((l) => {
            const active = l.value === current;
            // 単語を読み込んでいない言語もあるので、学習記録の ID から数える
            const mastered = Object.entries(progress).filter(
              ([id, p]) => langOfId(id) === l.value && isMastered(p) && isKnownWordId(id),
            ).length;
            return (
              <button
                key={l.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setLang(l.value);
                  onClose();
                }}
                data-testid={`lang-${l.value}`}
                className={`flex items-center gap-3 rounded-2xl border-[3px] border-slate-900 px-3 py-2 text-left ${
                  active ? "bg-yellow-200" : "bg-white"
                }`}
              >
                <span className="text-4xl leading-none">{l.flag}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-lg font-black">{tData(l.label)}</span>
                  <span className="text-xs font-black text-slate-500">{tData(bandRangeLabel(l.value))}</span>
                  <span className="text-xs font-black text-slate-500">{t("マスター {mastered}語", { mastered })}</span>
                </span>
                {active && <span className="text-2xl font-black text-emerald-500">✓</span>}
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
