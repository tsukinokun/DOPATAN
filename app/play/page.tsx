"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { PlayScreen } from "@/components/game/PlayScreen";
import { Hydrated } from "@/components/ui";
import { useProgress } from "@/stores/progress";
import { needsPractice, useTutorial } from "@/stores/tutorial";

export default function PlayPage() {
  // Next は離れたページを消さずに隠して残す(Activity)。そのままだと、やめたゲームが続きから再開してしまう。
  // 画面が隠れるときに番号を進めて、次に開いたときは新しいゲームとして作り直す。
  const [run, setRun] = useState(0);
  useLayoutEffect(() => () => setRun((n) => n + 1), []);

  return (
    <Hydrated>
      <PracticeGate>
        <PlayScreen key={run} />
      </PracticeGate>
    </Hydrated>
  );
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
