-- The app syncs every time it's opened, so a month without one means nobody has
-- opened it. Deleting the user takes its device and nudge history along. Someone
-- who does come back gets a new anonymous user; their data was only ever on the phone.
select cron.schedule('stale-users', '37 4 * * *', $$
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < now() - interval '30 days'
    and not exists (
      select 1 from public.devices d
      where d.user_id = u.id and d.updated_at >= now() - interval '30 days'
    )
$$);
