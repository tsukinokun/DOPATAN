import { eventAt, EVENTS } from "@/lib/events";
import { seasonAt } from "@/lib/events/season";
import { safeInternalPath } from "@/lib/news/news";
import { ja } from "@/lib/i18n";
import { translator } from "@/lib/i18n/server";

/** lang は端末の言語(0008_push_lang.sql より前の送り先には無いので、日本語) */
export type PushSubscriptionRow = { endpoint: string; p256dh: string; auth: string; userId: string | null; lang?: string };

/** push_batch(0006_news_push.sql)が返すもの */
export type PushBatch = {
  subscriptions: PushSubscriptionRow[];
  announcements: { id: string; title: string; body: string; link: string | null }[];
  presents: { id: string; title: string; userId: string | null }[];
};

export type PushMessage = { title: string; body: string; url: string; tag: string };

const JST_OFFSET = 9 * 60 * 60 * 1000;

/** 日本時間の曜日(0 = 日曜、1 = 月曜) */
export const jstWeekday = (now: number) => new Date(now + JST_OFFSET).getUTCDay();

const clip = (text: string, max = 100) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** 曜日で決まる、全員向けのイベントの通知(月曜は開始、日曜は終了の前日) */
export function eventMessage(now: number): PushMessage | null {
  const day = jstWeekday(now);
  if (day !== 1 && day !== 0) return null;
  const ev = eventAt(now);
  const rules = EVENTS[ev.id];
  return day === 1
    ? { title: ja("{emoji} 今週のイベント「{name}」が始まったよ!", { emoji: rules.emoji, name: rules.name }), body: rules.tagline, url: "/event", tag: `event-start:${ev.week}` }
    : {
        title: ja("⏰ 今週の「{name}」は今日まで!", { name: rules.name }),
        body: ja("完走して限定スキンをゲットしよう。報酬の受け取りも忘れずに!"),
        url: "/event",
        tag: `event-end:${ev.week}`,
      };
}

/** 季節イベントの通知(初日は開始、最終日は今日まで) */
export function seasonMessage(now: number): PushMessage | null {
  const s = seasonAt(now);
  if (!s) return null;
  const day = (t: number) => new Date(t + JST_OFFSET).toISOString().slice(0, 10);
  if (day(now) === day(s.start)) {
    return { title: ja("{emoji} 期間限定「{name}」が始まったよ!", { emoji: s.rules.emoji, name: s.rules.name }), body: s.rules.tagline, url: "/season", tag: `season-start:${s.id}` };
  }
  if (day(now) === day(s.end - 1)) {
    return { title: ja("⏰ 期間限定「{name}」は今日まで!", { name: s.rules.name }), body: ja("限定スキンをゲットしよう。報酬の受け取りも忘れずに!"), url: "/season", tag: `season-end:${s.id}` };
  }
  return null;
}

/**
 * 毎朝7時に送る通知を、端末ごとに決める。1つの端末には1日1通まで(いくつもあればまとめる)。
 * イベントとお知らせは全員に、プレゼントは全員向けなら全員・個別ならその人の端末にだけ送る。
 */
export function dailyPushes(now: number, batch: PushBatch): { subscription: PushSubscriptionRow; message: PushMessage }[] {
  const event = eventMessage(now);
  const season = seasonMessage(now);
  const news: PushMessage[] = batch.announcements.map((a) => ({
    title: `📢 ${a.title}`,
    body: clip(a.body),
    url: safeInternalPath(a.link) ?? "/news",
    tag: `news:${a.id}`,
  }));
  return batch.subscriptions.flatMap((subscription) => {
    const gifts: PushMessage[] = batch.presents
      .filter((p) => p.userId === null || p.userId === subscription.userId)
      .map((p) => ({ title: ja("🎁 プレゼントが届いています"), body: p.title, url: "/presents", tag: `present:${p.id}` }));
    // 日本語で組み立てた文を、端末の言語に訳す(運営のお知らせとプレゼントの名前は、訳があるときだけ)
    const tr = translator(subscription.lang);
    const items = [...(season ? [season] : []), ...(event ? [event] : []), ...news, ...gifts].map((m) => ({
      ...m,
      title: tr(m.title),
      body: tr(m.body),
    }));
    if (items.length === 0) return [];
    const message: PushMessage =
      items.length === 1
        ? items[0]
        : {
            title: tr(ja("DOPATAN からのお知らせが{length}件あります", { length: items.length })),
            body: clip(items.map((m) => m.title).join(" / "), 120),
            url: season ? season.url : event ? event.url : news.length > 0 ? "/news" : "/presents",
            tag: `daily:${new Date(now + JST_OFFSET).toISOString().slice(0, 10)}`,
          };
    return [{ subscription, message }];
  });
}
