"use client";

import { useState } from "react";
import { seasonAt, seasonPlays, simulateSeason } from "@/lib/events/season";
import { useWallet } from "@/stores/wallet";

/** いま開いている季節イベントと、その進み具合(期間外なら season は null) */
export function useCurrentSeason() {
  const [now] = useState(Date.now);
  const ledger = useWallet((s) => s.ledger);
  const season = seasonAt(now);
  const run = season ? simulateSeason(season, seasonPlays(ledger, season)) : null;
  return { now, season, run, ledger };
}
