"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { FirstTip } from "@/components/tutorial/FirstTip";
import { Chip, Hydrated, Panel, PopButton } from "@/components/ui";
import { speakWord, unlockAudio } from "@/lib/fx/audio";
import { WordText } from "@/components/WordText";
import { isMastered, type SenseProgress } from "@/lib/srs";
import { bandLabel, langInfo, POS_LABEL, SCORE_BANDS, type ScoreBand, type WordSense } from "@/lib/types";
import { isWeak, MIN_WEAK, stars, weakWords } from "@/lib/weak";
import { useWords } from "@/stores/hydration";
import { usePlayMode } from "@/stores/playMode";
import { useProgress } from "@/stores/progress";
import { useSettings } from "@/stores/settings";
import { t, tData } from "@/lib/i18n";
import { baseLabel, derivativeLabel, exampleOf, meaningOf } from "@/lib/words";

export default function WordsPage() {
  return (
    <Hydrated>
      <WordBook />
    </Hydrated>
  );
}

const TABS = [
  { id: "all", label: "すべて" },
  { id: "learning", label: "学習中" },
  { id: "mastered", label: "マスター" },
  { id: "weak", label: "苦手" },
  { id: "new", label: "未学習" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const PAGE = 50;

function matchesTab(tab: Tab, p: SenseProgress | undefined): boolean {
  const learned = (p?.exposures ?? 0) > 0;
  switch (tab) {
    case "all":
      return true;
    case "learning":
      return learned && !isMastered(p);
    case "mastered":
      return isMastered(p);
    case "weak":
      return isWeak(p);
    case "new":
      return !learned;
  }
}

/** 覚えた単語を見返す。苦手な単語だけの練習もここから始める */
function WordBook() {
  const router = useRouter();
  const progress = useProgress((s) => s.progress);
  const lang = useSettings((s) => s.lang);
  const words = useWords(lang);
  const [tab, setTab] = useState<Tab>("all");
  const [bands, setBands] = useState<ScoreBand[]>([]);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<WordSense | null>(null);
  const [now] = useState(Date.now);

  const weak = useMemo(() => weakWords(words, progress), [words, progress]);
  const learned = words.filter((w) => (progress[w.id]?.exposures ?? 0) > 0).length;
  const mastered = words.filter((w) => isMastered(progress[w.id])).length;

  const list = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(langInfo(lang).speech);
    const source = tab === "weak" ? weak : words;
    return source.filter(
      (w) =>
        matchesTab(tab, progress[w.id]) &&
        (bands.length === 0 || bands.includes(w.band)) &&
        (q === "" ||
          w.word.toLocaleLowerCase(langInfo(lang).speech).includes(q) ||
          // 日本語は読み(ひらがな)でも探せる
          (w.lang === "ja" && w.ipa.includes(q)) || meaningOf(w).toLocaleLowerCase().includes(q)),
    );
  }, [bands, lang, progress, query, tab, weak, words]);

  const startWeak = () => {
    unlockAudio();
    usePlayMode.getState().set("weak");
    router.push("/play");
  };
  const reset = () => setLimit(PAGE);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6">
      <FirstTip id="words" />
      <header className="flex items-center gap-3">
        <PopButton href="/" color="white" className="px-3 py-2">
          ←
        </PopButton>
        <h1 className="text-3xl font-black text-white text-stroke">{t("📖 単語帳")}</h1>
        {lang !== "en" && (
          <span className="rounded-full border-2 border-slate-900 bg-white px-2 text-sm font-black" data-testid="words-lang">
            {langInfo(lang).flag} {tData(langInfo(lang).label)}
          </span>
        )}
      </header>

      <Panel className="flex flex-col gap-3">
        <div className="grid grid-cols-3 text-center">
          <Count label={t("学習した")} value={learned} unit={`/ ${words.length}`} />
          <Count label={t("マスター")} value={mastered} />
          <Count label={t("苦手")} value={weak.length} highlight={weak.length > 0} />
        </div>
        <PopButton
          color={weak.length >= MIN_WEAK ? "pink" : "white"}
          className={`py-3 ${weak.length >= MIN_WEAK ? "" : "pointer-events-none opacity-50"}`}
          onClick={weak.length >= MIN_WEAK ? startWeak : undefined}
          testId="weak-practice"
        >
          {t("🔥 苦手だけ練習({length}語)", { length: weak.length })}
        </PopButton>
        {weak.length < MIN_WEAK && (
          <p className="-mt-1 text-center text-xs text-slate-500">{t("まちがえた単語が{MIN_WEAK}語たまると練習できます", { MIN_WEAK })}</p>
        )}
      </Panel>

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {TABS.map((t) => (
          <span key={t.id} className="shrink-0 whitespace-nowrap">
            <Chip
              active={tab === t.id}
              onClick={() => {
                setTab(t.id);
                reset();
              }}
            >
              <span data-testid={`words-tab-${t.id}`}>{tData(t.label)}</span>
            </Chip>
          </span>
        ))}
      </div>

      <Panel className="flex flex-col gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            reset();
          }}
          placeholder={t("🔍 {label}か{base}で探す", { label: langInfo(lang).label, base: baseLabel() })}
          className="rounded-xl border-2 border-slate-900 px-3 py-2 font-bold"
          data-testid="words-search"
        />
        <div className="flex flex-wrap gap-1.5">
          {SCORE_BANDS.map((b) => (
            <Chip
              key={b}
              active={bands.includes(b)}
              onClick={() => {
                setBands((cur) => (cur.includes(b) ? cur.filter((x) => x !== b) : [...cur, b]));
                reset();
              }}
            >
              {tData(bandLabel(b, lang))}
            </Chip>
          ))}
        </div>
      </Panel>

      <p className="text-sm font-black text-white" data-testid="words-count">
        {t("{length}語", { length: list.length.toLocaleString() })}
      </p>
      <ul className="flex flex-col gap-2" data-testid="words-list">
        {list.slice(0, limit).map((w) => (
          <WordRow key={w.id} word={w} progress={progress[w.id]} onOpen={() => setOpen(w)} />
        ))}
      </ul>
      {list.length === 0 && (
        <Panel className="text-center text-sm font-bold text-slate-500">{t("見つかりませんでした")}</Panel>
      )}
      {list.length > limit && (
        <PopButton color="white" className="py-3" onClick={() => setLimit((n) => n + PAGE)} testId="words-more">
          {t("もっと見る(残り{toLocaleString}語)", { toLocaleString: (list.length - limit).toLocaleString() })}
        </PopButton>
      )}

      <AnimatePresence>{open && <WordSheet word={open} progress={progress[open.id]} now={now} onClose={() => setOpen(null)} />}</AnimatePresence>
    </main>
  );
}

function Count({ label, value, unit, highlight = false }: { label: string; value: number; unit?: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col">
      <span className="text-xs font-black text-slate-500">{label}</span>
      <span className={`text-2xl font-black tabular-nums ${highlight ? "text-pink-500" : ""}`}>
        {value.toLocaleString()}
        {unit && <span className="ml-1 text-xs text-slate-500">{unit}</span>}
      </span>
    </div>
  );
}

function Stars({ progress }: { progress: SenseProgress | undefined }) {
  const n = stars(progress);
  return (
    <span className="whitespace-nowrap text-[10px] tracking-tighter" aria-label={t("覚え具合 {n} / 5", { n })}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < n ? "" : "opacity-20 grayscale"}>
          ⭐
        </span>
      ))}
    </span>
  );
}

function SpeakButton({ sense }: { sense: WordSense }) {
  return (
    <button
      type="button"
      aria-label={t("{word} の発音", { word: sense.word })}
      onClick={(e) => {
        e.stopPropagation();
        unlockAudio();
        speakWord(sense);
      }}
      className="pop-border grid h-9 w-9 shrink-0 place-items-center rounded-full bg-yellow-300 text-lg"
      data-testid="word-speak"
    >
      🔊
    </button>
  );
}

function WordRow({ word: w, progress, onOpen }: { word: WordSense; progress: SenseProgress | undefined; onOpen: () => void }) {
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => e.key === "Enter" && onOpen()}
        className="pop-border flex cursor-pointer items-center gap-3 rounded-2xl bg-white px-3 py-2"
        data-testid="word-row"
      >
        <span className="text-3xl" aria-hidden>
          {w.emoji}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <WordText sense={w} className="truncate text-lg font-black leading-tight" />
          <span className="truncate text-xs font-bold text-slate-500">
            <span className="mr-1 rounded bg-slate-900 px-1 text-[10px] text-white">{tData(POS_LABEL[w.pos])}</span>
            {meaningOf(w)}
          </span>
          <span className="flex items-center gap-1.5">
            <Stars progress={progress} />
            {isWeak(progress) && <span className="text-[10px] font-black text-pink-600">{t("苦手")}</span>}
          </span>
        </div>
        <SpeakButton sense={w} />
      </div>
    </li>
  );
}

/** マスターした単語も、次に復習する日(忘れかけた頃)を見せる */
function nextReviewText(progress: SenseProgress, now: number): string {
  if (!isMastered(progress)) return formatDue(progress.due, now);
  if (progress.due <= now) return t("マスター!(今が復習どき)");
  const d = new Date(progress.due);
  return t("マスター!({v}/{getDate})", { v: d.getMonth() + 1, getDate: d.getDate() });
}

const formatDue = (due: number, now: number) => {
  if (due <= now) return t("今すぐ");
  const d = new Date(due);
  return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** 単語の詳しい情報(下から出るシート) */
function WordSheet({
  word: w,
  progress,
  now,
  onClose,
}: {
  word: WordSense;
  progress: SenseProgress | undefined;
  now: number;
  onClose: () => void;
}) {
  const learned = (progress?.exposures ?? 0) > 0;
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 sm:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-label={w.word}
        className="pop-border flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl"
        initial={{ y: 120 }}
        animate={{ y: 0 }}
        exit={{ y: 160 }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
        onClick={(e) => e.stopPropagation()}
        data-testid="word-sheet"
      >
        <div className="flex items-center gap-3">
          <span className="text-5xl" aria-hidden>
            {w.emoji}
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <WordText sense={w} className="text-3xl font-black leading-tight" />
            {w.ipa && w.ipa !== w.word && w.lang !== "ja" && <span className="text-sm font-bold text-slate-500">{w.ipa}</span>}
          </div>
          <SpeakButton sense={w} />
        </div>
        <p className="font-black">
          <span className="mr-1 rounded bg-slate-900 px-1 text-xs text-white">{tData(POS_LABEL[w.pos])}</span>
          {meaningOf(w)}
          <span className="ml-2 text-xs text-slate-400">
            {(w.lang ?? "en") === "en" ? t("{band}点レベル", { band: w.band }) : tData(bandLabel(w.band, w.lang))}
          </span>
        </p>
        <div className="rounded-xl bg-yellow-50 p-3">
          <p className="font-bold">{exampleOf(w).text}</p>
          <p className="text-sm text-slate-600">{exampleOf(w).translation}</p>
        </div>
        {w.derivatives.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {w.derivatives.map((d) => (
              <span key={d} className="rounded-full border-2 border-slate-900 px-2 text-xs font-bold">
                {derivativeLabel(d)}
              </span>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-2 text-center text-xs font-black">
          <div className="flex flex-col">
            <span className="text-slate-500">{t("覚え具合")}</span>
            <Stars progress={progress} />
          </div>
          <div className="flex flex-col">
            <span className="text-slate-500">{t("正解 / ミス")}</span>
            <span data-testid="word-record">
              {progress?.correct ?? 0} / {progress?.wrong ?? 0}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-slate-500">{t("次の復習")}</span>
            <span data-testid="word-next-review">{learned ? nextReviewText(progress!, now) : t("まだ")}</span>
          </div>
        </div>
        <PopButton color="yellow" className="py-3" onClick={onClose} testId="word-sheet-close">
          {t("とじる")}
        </PopButton>
      </motion.div>
    </motion.div>
  );
}
