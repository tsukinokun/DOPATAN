import images from "@/data/images.json";
import { POS_LABEL, type Theme, type WordSense } from "@/lib/types";
import { t, tData } from "@/lib/i18n";
import { meaningOf } from "@/lib/words";
import { WordText } from "@/components/WordText";
import { useSettings } from "@/stores/settings";

const THEME_COLORS: Record<Theme, string> = {
  office: "from-sky-300 to-cyan-200",
  meeting: "from-violet-300 to-fuchsia-200",
  hr: "from-amber-300 to-yellow-200",
  finance: "from-emerald-300 to-lime-200",
  marketing: "from-rose-300 to-pink-200",
  travel: "from-blue-300 to-indigo-200",
  shopping: "from-orange-300 to-amber-200",
  manufacturing: "from-teal-300 to-emerald-200",
};

export type CardState = "idle" | "hover" | "correct" | "wrong" | "reveal";

const STATE_RING: Record<CardState, string> = {
  idle: "",
  hover: "ring-8 ring-white scale-105",
  correct: "ring-8 ring-lime-300 scale-110",
  wrong: "ring-8 ring-red-500 opacity-70",
  reveal: "ring-8 ring-lime-300 animate-pulse",
};

const IMAGE_SIZE = { md: "h-14 w-14 sm:h-16 sm:w-16 text-5xl sm:text-6xl", lg: "h-20 w-20 sm:h-24 sm:w-24 text-7xl sm:text-8xl" };
const illustrations = new Set<string>(images.illustrations as string[]);
const emojiFiles = images.emoji as Record<string, string>;

/** 単語の絵。自分で描いた SVG → Fluent Emoji の SVG → 絵文字の文字、の順で使う */
export function WordImage({ sense, size = "md" }: { sense: WordSense; size?: "md" | "lg" }) {
  const pictureId = sense.pictureId ?? sense.id;
  const src = illustrations.has(pictureId)
    ? `/illustrations/${pictureId}.svg`
    : emojiFiles[sense.emoji]
      ? `/emoji/${emojiFiles[sense.emoji]}.svg`
      : null;
  if (!src) {
    return (
      <span className={`grid select-none place-items-center leading-none drop-shadow-[3px_3px_0_rgba(0,0,0,0.25)] ${IMAGE_SIZE[size]}`} aria-hidden>
        {sense.emoji}
      </span>
    );
  }
  return (
    // 小さな SVG なので next/image の最適化は使わない
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      className={`pointer-events-none select-none drop-shadow-[3px_3px_0_rgba(0,0,0,0.25)] [-webkit-user-drag:none] ${IMAGE_SIZE[size]}`}
    />
  );
}

/** 絵と日本語のカード */
export function PictureCard({
  sense,
  showJapanese,
  state = "idle",
  revealWord = false,
  size = "md",
}: {
  sense: WordSense;
  showJapanese: boolean;
  state?: CardState;
  /** 間違えたときに正解の英単語を見せる */
  revealWord?: boolean;
  size?: "md" | "lg";
}) {
  const showPinyin = useSettings((s) => s.showPinyin);
  return (
    <div
      className={`pop-border relative flex h-full w-full flex-col items-center justify-center gap-1 rounded-3xl bg-gradient-to-br p-2 transition-transform duration-150 ${THEME_COLORS[sense.theme]} ${STATE_RING[state]}`}
    >
      <WordImage sense={sense} size={size} />
      {showJapanese && (
        <span data-testid="card-ja" className="text-center text-sm font-black leading-tight text-slate-900 sm:text-base">
          <span className="mr-1 rounded-md bg-slate-900 px-1 text-[10px] text-white align-middle">
            {tData(POS_LABEL[sense.pos])}
          </span>
          {meaningOf(sense)}
        </span>
      )}
      {revealWord && (
        <span className="absolute -top-4 rounded-full bg-lime-300 px-3 py-0.5 text-sm font-black text-slate-900 pop-border">
          <WordText sense={sense} reading={showPinyin} />
        </span>
      )}
    </div>
  );
}

/**
 * 単語のチップ。熟語は語の切れ目で折り返し、いちばん長い語の長さで文字の大きさを決める。
 * それでも入らない長い語(ロシア語など)は、はみ出さないよう語の途中で折り返す。
 */
export function WordChip({ sense, state = "idle" }: { sense: WordSense; state?: CardState }) {
  const showPinyin = useSettings((s) => s.showPinyin);
  // キリル文字はラテン文字より幅が広いので、長さを多めに数える。日本語(全角)はさらに広い
  const width = sense.lang === "ru" ? 1.25 : sense.lang === "ja" ? 2.1 : 1;
  const longest = Math.max(...sense.word.split(/[ -]/).map((part) => part.length)) * width;
  const total = sense.word.length * width;
  // 熟語は行が増えるので、全体の長さでも小さくする
  const step = Math.max(
    longest > 13 ? 4 : longest > 11 ? 3 : longest > 9 ? 2 : longest > 7 ? 1 : 0,
    total > 22 ? 3 : total > 16 ? 2 : total > 12 ? 1 : 0,
  );
  const size = [
    "text-2xl sm:text-3xl",
    "text-xl sm:text-3xl",
    "text-lg sm:text-2xl",
    "text-base sm:text-2xl",
    "text-sm sm:text-xl",
  ][step];
  return (
    <div
      className={`pop-border relative flex h-full w-full items-center justify-center rounded-3xl bg-white px-3 py-3 text-center transition-transform duration-150 ${STATE_RING[state]}`}
    >
      <span
        lang={sense.lang ?? "en"}
        className={`min-w-0 text-balance font-black text-slate-900 [overflow-wrap:anywhere] hyphens-auto ${
          sense.lang === "ja" || (sense.lang === "zh" && showPinyin) ? "leading-[1.7] [line-break:strict]" : "leading-tight"
        } ${step >= 2 ? "tracking-normal" : "tracking-wide"} ${size}`}
      >
        <WordText sense={sense} reading={showPinyin} />
      </span>
      {state === "reveal" && (
        <span className="absolute -top-4 rounded-full bg-lime-300 px-3 py-0.5 text-sm font-black text-slate-900 pop-border">
          {t("正解")}
        </span>
      )}
    </div>
  );
}
