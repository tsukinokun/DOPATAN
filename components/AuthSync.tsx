"use client";

import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { refreshPushSubscription } from "@/lib/push/client";
import { useEffect } from "react";
import { loadRemote, saveRemote } from "@/lib/storage/cloud";
import { mergeData, type SyncedData } from "@/lib/storage/merge";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/stores/auth";
import { useStoresHydrated } from "@/stores/hydration";
import { useProgress } from "@/stores/progress";
import { DEFAULT_SETTINGS, migrateSettings, switchBase, useSettings, type Settings } from "@/stores/settings";
import { EMPTY_WALLET } from "@/lib/economy/walletData";
import { useWallet, walletSnapshot } from "@/stores/wallet";

const SAVE_DELAY_MS = 2000;

/**
 * クラウドに保存する設定。ゲストの名前は端末だけのもの(ログイン後はクラウドのニックネームを使う)。
 * 自分の言語も端末ごと(同じアカウントでも、端末によって画面の言語を変えられる)
 */
type CloudSettings = Omit<Settings, "guestName" | "base">;

function snapshot(): SyncedData<CloudSettings> {
  const { progress, sessions, bestScore, bestCombo } = useProgress.getState();
  const { showJapanese, showPinyin, effectIntensity, sound, bgm, vibration, tapToAnswer, hints, modes, lang, bands, themes, scopes } = useSettings.getState();
  return {
    progress,
    stats: { sessions, bestScore, bestCombo },
    settings: { showJapanese, showPinyin, effectIntensity, sound, bgm, vibration, tapToAnswer, hints, modes, lang, bands, themes, scopes },
    wallet: walletSnapshot(),
  };
}

function apply(data: SyncedData<CloudSettings>) {
  useProgress.setState({ progress: data.progress, ...data.stats });
  if (data.settings) {
    // 言語ごとの出題範囲(scopes)が無いのは、それより前に保存した設定
    const settings = data.settings.scopes ? data.settings : migrateSettings({ ...data.settings }, 1);
    const { guestName, base } = useSettings.getState();
    const next = { ...DEFAULT_SETTINGS, ...settings, guestName, base };
    // クラウドの学ぶ言語が、この端末の自分の言語と同じなら、学ぶ言語をほかに移す
    useSettings.setState(base && next.lang === base ? { ...next, ...switchBase(next, base) } : next);
  }
  if (data.wallet) useWallet.setState(data.wallet);
}

function clearLocal() {
  useProgress.setState({ progress: {}, sessions: 0, bestScore: 0, bestCombo: 0, lastResult: null });
  useSettings.setState({ ...DEFAULT_SETTINGS, base: useSettings.getState().base });
  useWallet.setState({ ...EMPTY_WALLET, lastRewards: [] });
}

/**
 * ログイン状態を見張り、端末の記録とクラウドの記録を同期する。
 * - ログインしたとき:クラウドと端末の記録をマージして両方に反映
 * - ログイン中:記録や設定が変わったら少し待ってから保存(プレイ終了時はすぐ保存)
 * - ログアウトしたとき:共用端末に記録が残らないよう端末の記録を消す
 */
export function AuthSync() {
  const hydrated = useStoresHydrated();

  useEffect(() => {
    const supabase = getSupabase();
    const auth = useAuth.getState();
    if (!supabase) {
      auth.set({ status: "disabled" });
      return;
    }
    if (!hydrated) return;

    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    let applying = false;

    const save = async () => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = null;
      const { userId, set } = useAuth.getState();
      if (!userId) return;
      set({ syncState: "syncing" });
      try {
        await saveRemote(supabase, userId, snapshot());
        set({ syncState: "synced" });
      } catch {
        set({ syncState: "error" });
      }
    };

    const scheduleSave = () => {
      if (applying || useAuth.getState().status !== "signedIn") return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(save, SAVE_DELAY_MS);
    };

    const signIn = async (session: Session) => {
      const { set, userId } = useAuth.getState();
      if (userId === session.user.id) return;
      set({ status: "signedIn", userId: session.user.id, email: session.user.email ?? null, syncState: "syncing" });
      // 通知がオンなら、この端末をアカウントと結び付ける(個別のプレゼントの通知用。失敗しても続ける)
      void refreshPushSubscription().catch(() => {});
      try {
        const merged = mergeData(snapshot(), await loadRemote<CloudSettings>(supabase, session.user.id));
        applying = true;
        apply(merged);
        applying = false;
        await saveRemote(supabase, session.user.id, merged);
        set({ syncState: "synced" });
      } catch {
        applying = false;
        set({ syncState: "error" });
      }
    };

    const onAuthChange = (event: AuthChangeEvent, session: Session | null) => {
      if (session?.user) {
        void signIn(session);
        return;
      }
      const wasSignedIn = useAuth.getState().status === "signedIn";
      useAuth.getState().set({ status: "guest", userId: null, email: null, syncState: "idle" });
      if (event === "SIGNED_OUT" && wasSignedIn) {
        if (saveTimer) clearTimeout(saveTimer);
        applying = true;
        clearLocal();
        applying = false;
      }
    };

    // コールバックの中で Supabase を呼ぶと詰まることがあるため、処理は次のタイミングに回す
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setTimeout(() => onAuthChange(event, session), 0);
    });

    const unsubProgress = useProgress.subscribe((state, prev) => {
      if (state.lastResult !== prev.lastResult && !applying && useAuth.getState().status === "signedIn") {
        void save();
      } else {
        scheduleSave();
      }
    });
    const unsubSettings = useSettings.subscribe(scheduleSave);
    const unsubWallet = useWallet.subscribe(scheduleSave);
    const flush = () => {
      if (saveTimer) void save();
    };
    window.addEventListener("pagehide", flush);

    return () => {
      data.subscription.unsubscribe();
      unsubProgress();
      unsubSettings();
      unsubWallet();
      window.removeEventListener("pagehide", flush);
      if (saveTimer) clearTimeout(saveTimer);
    };
  }, [hydrated]);

  return null;
}
