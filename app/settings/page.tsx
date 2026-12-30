"use client";

import Link from "next/link";
import { Hydrated, Panel, PopButton } from "@/components/ui";
import { PushCard } from "@/components/news/PushCard";
import type { EffectIntensity, QuestionMode } from "@/lib/types";
import { useProgress } from "@/stores/progress";
import { useSettings, type Settings } from "@/stores/settings";
import { useTutorial } from "@/stores/tutorial";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";

export default function SettingsPage() {
  return (
    <Hydrated>
      <SettingsView />
    </Hydrated>
  );
}

const INTENSITIES: { value: EffectIntensity; label: string }[] = [
  { value: "max", label: "最大" },
  { value: "standard", label: "標準" },
  { value: "low", label: "控えめ" },
];

const MODES: { value: QuestionMode; label: string; note?: string }[] = [
  { value: "wordToPicture", label: "単語 → 絵" },
  { value: "pictureToWord", label: "絵 → 単語" },
  { value: "listening", label: "リスニング", note: "音を聞いて絵を選ぶ" },
  { value: "spelling", label: "つづり並べ替え", note: "覚えかけの単語で出題" },
];

function SettingsView() {
  const router = useRouter();
  const settings = useSettings();
  const { update } = settings;

  const toggleMode = (mode: QuestionMode) => {
    const next = settings.modes.includes(mode)
      ? settings.modes.filter((m) => m !== mode)
      : [...settings.modes, mode];
    // 全部オフにはできない
    if (next.length > 0) update({ modes: next });
  };

  const reset = () => {
    if (!confirm(t("学習記録とスコアをすべて消しますか?"))) return;
    useProgress.setState({ progress: {}, sessions: 0, bestScore: 0, bestCombo: 0, lastResult: null });
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-6">
      <header className="flex items-center gap-3">
        <PopButton href="/" color="white" className="px-3 py-2">
          ←
        </PopButton>
        <h1 className="text-3xl font-black text-white text-stroke">{t("設定")}</h1>
      </header>

      <Panel className="flex flex-col divide-y-2 divide-slate-200">
        <Toggle label={t("意味を表示する")} setting="showJapanese" settings={settings} testId="toggle-japanese" />
        {settings.lang === "zh" && (
          <Toggle label={t("ピンインを表示する")} setting="showPinyin" settings={settings} testId="toggle-pinyin" />
        )}
        <Toggle label={t("効果音")} setting="sound" settings={settings} />
        <Toggle label="BGM" setting="bgm" settings={settings} />
        <Toggle label={t("振動(スマホ)")} setting="vibration" settings={settings} />
        <div className="py-1">
          <Toggle label={t("タップで答える")} setting="tapToAnswer" settings={settings} testId="toggle-tap" />
          <p className="-mt-2 pb-2 text-xs text-slate-500">{t("オフにすると、カードをスワイプして重ねたときだけ答えます。")}</p>
        </div>
        <div className="py-1">
          <Toggle label={t("迷うとヒントを出す")} setting="hints" settings={settings} testId="toggle-hints" />
          <p className="-mt-2 pb-2 text-xs text-slate-500">{t("答えずに3秒たつと、ハズレが消えたり次の文字が光ったりします(点は減ります)。")}</p>
        </div>
      </Panel>

      <Panel className="flex flex-col gap-2">
        <h2 className="font-black">{t("演出の強さ")}</h2>
        <div className="grid grid-cols-3 gap-2">
          {INTENSITIES.map((i) => (
            <button
              key={i.value}
              type="button"
              aria-pressed={settings.effectIntensity === i.value}
              onClick={() => update({ effectIntensity: i.value })}
              className={`rounded-xl border-[3px] border-slate-900 py-2 font-black ${
                settings.effectIntensity === i.value ? "bg-slate-900 text-yellow-300" : "bg-white"
              }`}
            >
              {t(i.label)}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          {t("端末の「視差効果を減らす」がオンのときは、自動で「控えめ」になります。")}
        </p>
      </Panel>

      <Panel className="flex flex-col gap-2">
        <h2 className="font-black">{t("出題形式")}</h2>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-center gap-3 py-1 font-black">
            <input
              type="checkbox"
              className="h-5 w-5 accent-pink-500"
              checked={settings.modes.includes(m.value)}
              onChange={() => toggleMode(m.value)}
              data-testid={`mode-${m.value}`}
            />
            {t(m.label)}
            {m.note && <span className="text-xs font-normal text-slate-500">{t(m.note)}</span>}
          </label>
        ))}
      </Panel>

      <PushCard />

      <Panel className="flex flex-col gap-2">
        <h2 className="font-black">{t("チュートリアル")}</h2>
        <p className="text-xs text-slate-500">{t("遊び方の練習と、各画面の説明をもう一度見られます。")}</p>
        <PopButton
          color="yellow"
          className="py-3"
          testId="replay-tutorial"
          onClick={() => {
            useTutorial.getState().reset();
            router.push("/tutorial");
          }}
        >
          {t("🐥 チュートリアルをもう一度")}
        </PopButton>
      </Panel>

      <Panel>
        <button type="button" onClick={reset} className="font-black text-pink-600">
          {t("学習記録をリセット")}
        </button>
      </Panel>

      <Link href="/about" className="self-center text-xs font-black text-white/80 underline">
        {t("DOPATAN について")}
      </Link>
    </main>
  );
}

type BooleanSetting = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

function Toggle({
  label,
  setting,
  settings,
  testId,
}: {
  label: string;
  setting: BooleanSetting;
  settings: Settings & { update: (patch: Partial<Settings>) => void };
  testId?: string;
}) {
  const on = settings[setting];
  return (
    <label className="flex items-center justify-between py-3 font-black">
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        data-testid={testId}
        onClick={() => settings.update({ [setting]: !on })}
        className={`relative h-8 w-14 rounded-full border-[3px] border-slate-900 transition-colors ${
          on ? "bg-emerald-400" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full border-[3px] border-slate-900 bg-white transition-all ${
            on ? "left-7" : "left-0.5"
          }`}
        />
      </button>
    </label>
  );
}
