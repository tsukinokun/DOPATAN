"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { PlayScreen } from "@/components/game/PlayScreen";
import { Hydrated } from "@/components/ui";
import { useWords } from "@/stores/hydration";
import { useProgress } from "@/stores/progress";
import { useSettings } from "@/stores/settings";
import { needsPractice, useTutorial } from "@/stores/tutorial";

export default function PlayPage() {
  // Next は離れたページを消さずに隠して残す(Activity)。そのままだと、やめたゲームが続きから再開してしまう。
  // 画面が出るたびに番号を進めて新しいゲームを作り、隠れている間はゲームを持たない
  // (隠れている間に作ると、そのときの設定=切り替える前の言語や出題形式のゲームになってしまう)。
  const [run, setRun] = useState<number | null>(null);
  useLayoutEffect(() => {
    // 画面が出た(Activity が表示に戻った)ことは、この effect でしか分からないので、ここで作る
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRun((n) => (n ?? 0) + 1);
    return () => setRun(null);
  }, []);

  return (
    <Hydrated>
      <PracticeGate>
        <WordsGate>
          {run !== null && <PlayScreen key={run} />}
        </WordsGate>
      </PracticeGate>
    </Hydrated>
  );
}

/** 学ぶ言語を切り替えた直後は、その言語の単語が届くまで待つ */
function WordsGate({ children }: { children: React.ReactNode }) {
  const lang = useSettings((s) => s.lang);
  const ready = useWords(lang).length > 0;
  if (!ready) return <div className="flex min-h-dvh items-center justify-center text-5xl">⚡</div>;
  return <>{children}</>;
}

/** 初めての人は、本番の前に練習プレイへ */
function PracticeGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const practiceDone = useTutorial((s) => s.practiceDone);
  const sessions = useProgress((s) => s.sessions);
  const needed = needsPractice(practiceDone, sessions);

  useEffect(() => {
    if (needed) router.replace("/tutorial");
  }, [needed, router]);

  return needed ? null : <>{children}</>;
}
