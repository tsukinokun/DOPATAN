-- 通知を、端末ごとの言語(アプリの「自分の言語」)で送る。既存のプロジェクトでは SQL Editor で1回実行する(何度実行しても大丈夫)。
-- 実行するまでは、通知はすべて日本語で届く(アプリは古い形の関数で登録し直す)。

alter table public.push_subscriptions add column if not exists lang text not null default 'ja';

create or replace function dopatan_private.is_app_lang(p_lang text) returns boolean
language sql immutable
as $$ select p_lang in ('ja', 'en', 'es', 'ko', 'zh', 'tr', 'ru') $$;

/** 言語つきで通知の送り先を登録する(言語が知らないものなら日本語) */
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform public.save_push_subscription(p_endpoint, p_p256dh, p_auth);
  update public.push_subscriptions
    set lang = case when dopatan_private.is_app_lang(p_lang) then p_lang else 'ja' end
    where endpoint = p_endpoint;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to anon, authenticated;

/** 0007 の push_batch に、送り先の言語を足したもの */
create or replace function public.push_batch(p_secret text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t timestamptz := dopatan_private.now();
  news jsonb;
  gifts jsonb;
begin
  if not dopatan_private.push_secret_ok(p_secret) then
    return null;
  end if;

  with picked as (
    update public.announcements a set pushed_at = t
    where a.notify and a.pushed_at is null and a.starts_at <= t and (a.expires_at is null or a.expires_at > t)
    returning a.id, a.title, a.body, a.link, a.starts_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'link', link) order by starts_at), '[]'::jsonb)
  into news from picked;

  with picked as (
    update public.presents p set pushed_at = t
    where p.pushed_at is null and p.starts_at <= t and (p.expires_at is null or p.expires_at > t)
    returning p.id, p.title, p.user_id, p.created_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'userId', user_id) order by created_at), '[]'::jsonb)
  into gifts from picked;

  return jsonb_build_object(
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'userId', s.user_id, 'lang', s.lang))
      from (select * from public.push_subscriptions order by updated_at desc limit 5000) s), '[]'::jsonb),
    'announcements', news,
    'presents', gifts
  );
end;
$$;
