"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/social/common";
import { Hydrated, Panel, PopButton } from "@/components/ui";
import { socialApi, type ProfileDetail } from "@/lib/social/api";
import { displayName } from "@/lib/social/names";
import { INVITE_GEMS } from "@/lib/social/rewards";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/stores/auth";
import { PENDING_INVITE_KEY, useSocial } from "@/stores/social";
import { t } from "@/lib/i18n";

export default function InvitePage() {
  return (
    <Hydrated>
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-6">
        <Invite />
      </main>
    </Hydrated>
  );
}

/** 招待リンク。コードを覚えておき、ログインしたら SocialSync が招待を受け取る */
function Invite() {
  const { code } = useParams<{ code: string }>();
  const status = useAuth((s) => s.status);
  const [inviter, setInviter] = useState<ProfileDetail | null | undefined>(undefined);

  useEffect(() => {
    try {
      localStorage.setItem(PENDING_INVITE_KEY, code);
    } catch {}
    const supabase = getSupabase();
    if (!supabase) return;
    socialApi
      .getProfile(supabase, code)
      .then(setInviter)
      .catch(() => setInviter(null));
  }, [code]);

  useEffect(() => {
    if (status === "signedIn") void useSocial.getState().acceptPendingInvite();
  }, [status]);

  return (
    <Panel className="flex flex-col items-center gap-3 text-center" >
      <span className="rainbow-text text-3xl font-black">{t("招待が届きました!")}</span>
      {inviter && <Avatar person={inviter} size={72} />}
      <p className="text-lg font-black" data-testid="invite-from">
        {inviter
          ? t("{name}さんからDOPATANへの招待です", { name: displayName(inviter) })
          : t("友だちからDOPATANへの招待です")}
      </p>
      <p className="font-black">
        {t("登録すると2人とも💎{INVITE_GEMS}もらえて、すぐフレンドになれます", { INVITE_GEMS })}
      </p>
      {status === "signedIn" ? (
        <PopButton href="/" className="w-full text-xl">
          {t("ホームへ(招待を受け取りました)")}
        </PopButton>
      ) : (
        <>
          <PopButton href="/account" className="w-full text-xl" testId="invite-signup">
            {t("登録して受け取る")}
          </PopButton>
          <PopButton href="/" color="white" className="w-full">
            {t("まずはゲストで遊んでみる")}
          </PopButton>
          <p className="text-xs text-slate-500">{t("あとでログインしても、7日以内なら招待を受け取れます")}</p>
        </>
      )}
    </Panel>
  );
}
