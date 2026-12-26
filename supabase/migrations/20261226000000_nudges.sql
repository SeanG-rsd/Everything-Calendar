-- One row per phone: where to send, and what the reminders are based on.
create table public.devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  push_token text,
  timezone text not null,
  settings jsonb not null,
  summary jsonb not null,
  next_nudge_at timestamptz,
  updated_at timestamptz not null default now()
);

-- What's been sent, so wording doesn't repeat and daily limits hold.
create table public.sent_nudges (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  template text not null,
  sent_at timestamptz not null default now()
);
create index sent_nudges_user_sent_at on public.sent_nudges (user_id, sent_at);

alter table public.devices enable row level security;
alter table public.sent_nudges enable row level security;

-- Each phone sees and writes its own row only. Nothing on a phone reads sent_nudges.
create policy "own device" on public.devices for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.devices, public.sent_nudges from anon, authenticated;
grant select, insert, update on public.devices to authenticated;
grant all on public.devices, public.sent_nudges to service_role;

-- Reinstalling makes a new anonymous user with the same push token. Without
-- this the old row would keep sending as well, and every nudge would come twice.
create function public.claim_push_token() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.push_token is not null then
    update public.devices set push_token = null
      where push_token = new.push_token and user_id <> new.user_id;
  end if;
  return new;
end $$;
revoke execute on function public.claim_push_token() from public, anon, authenticated;
create trigger claim_push_token before insert or update of push_token on public.devices
  for each row execute function public.claim_push_token();

-- The scheduler's password is made here and stays here: nobody has to handle it.
select vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'nudge_cron_secret');

create function public.is_cron_secret(candidate text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'nudge_cron_secret' and decrypted_secret = candidate
  );
$$;
revoke execute on function public.is_cron_secret(text) from public, anon, authenticated;
grant execute on function public.is_cron_secret(text) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('nudge', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://pavybdnzenqjvumjafog.supabase.co/functions/v1/nudge',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_cron_secret')
    ),
    body := '{}'::jsonb
  );
$$);
select cron.schedule('nudge-cleanup', '17 4 * * *',
  $$delete from public.sent_nudges where sent_at < now() - interval '60 days'$$);
