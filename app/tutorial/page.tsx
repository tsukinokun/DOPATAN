"use client";

import { useLayoutEffect, useState } from "react";
import { PracticeScreen } from "@/components/tutorial/PracticeScreen";
import { Hydrated } from "@/components/ui";

export default function TutorialPage() {
  // /play と同じく、開くたびに最初からやり直す(離れたページは隠して残されるため)
  const [run, setRun] = useState(0);
  useLayoutEffect(() => () => setRun((n) => n + 1), []);

  return (
    <Hydrated>
      <PracticeScreen key={run} />
    </Hydrated>
  );
}
