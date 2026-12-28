import { TICKET_KINDS, type Ledger, type LedgerEvent, type Tickets } from "@/lib/economy/ledger";
import { getSkin } from "@/lib/skins";
import { ja } from "@/lib/i18n";

/**
 * プレゼントボックスに届くもの。
 * app はコード(catalog.ts)に書いたもの、server は Supabase の presents テーブルから届いたもの、
 * event は週替わりイベントの報酬(進み具合から作る)。
 */
export type Present = {
  id: string;
  source: "app" | "server" | "event";
  title: string;
  message?: string;
  coins?: number;
  gems?: number;
  xp?: number;
  /** スキンの ID。持っていればかぶり扱いでレベルが上がる */
  skin?: string;
  /** スキルチケット */
  tickets?: Tickets;
  /** 受け取れるようになる時刻(ミリ秒)。無ければすぐ */
  startsAt?: number;
  /** 受け取り期限(ミリ秒)。null か無ければ期限なし */
  expiresAt?: number | null;
};

const PREFIX = "present:";

/** 台帳のイベント ID。受け取ったかどうかはこの ID が台帳にあるかで決める */
export const presentEventId = (p: Pick<Present, "source" | "id">) => `${PREFIX}${p.source}:${p.id}`;

/** まだ受け取っていない、受け取れる期間中のプレゼント。期限が近い順、次に新しい順 */
export function pendingPresents(presents: readonly Present[], ledger: Ledger, now: number): Present[] {
  return presents
    .filter(
      (p) =>
        !ledger[presentEventId(p)] && (p.startsAt ?? 0) <= now && (p.expiresAt == null || p.expiresAt > now),
    )
    .sort((a, b) => (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) || (b.startsAt ?? 0) - (a.startsAt ?? 0));
}

/** 受け取ったときに台帳に入れるイベント。知らないスキンは入れない */
export function presentEvent(p: Present, now: number): LedgerEvent {
  const skin = p.skin && getSkin(p.skin) ? p.skin : undefined;
  return {
    id: presentEventId(p),
    at: now,
    label: ja("プレゼント:{title}", { title: p.title }),
    ...(p.coins ? { coins: p.coins } : {}),
    ...(p.gems ? { gems: p.gems } : {}),
    ...(p.xp ? { xp: p.xp } : {}),
    ...(skin ? { skin } : {}),
    ...(hasTickets(p.tickets) ? { tickets: p.tickets } : {}),
  };
}

const hasTickets = (t: Tickets | undefined): t is Tickets => Boolean(t && TICKET_KINDS.some((k) => (t[k] ?? 0) > 0));

/** 受け取ったプレゼントの履歴(新しい順) */
export function receivedPresents(ledger: Ledger): LedgerEvent[] {
  return Object.values(ledger)
    .filter((e) => e.id.startsWith(PREFIX))
    .sort((a, b) => b.at - a.at);
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** 期限の表示。7日以内は残り時間、それより先は日付、期限なしは null */
export function expiryLabel(expiresAt: number | null | undefined, now: number): string | null {
  if (expiresAt == null) return null;
  const left = expiresAt - now;
  if (left <= DAY) return ja("あと{max}時間", { max: Math.max(1, Math.ceil(left / HOUR)) });
  if (left <= 7 * DAY) return ja("あと{ceil}日", { ceil: Math.ceil(left / DAY) });
  const d = new Date(expiresAt);
  return ja("{v}/{getDate}まで", { v: d.getMonth() + 1, getDate: d.getDate() });
}

/** 期限が3日以内なら急ぎ(赤く出す) */
export const isUrgent = (expiresAt: number | null | undefined, now: number) =>
  expiresAt != null && expiresAt - now <= 3 * DAY;
