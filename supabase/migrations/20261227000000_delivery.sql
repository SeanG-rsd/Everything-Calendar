-- Expo taking a push doesn't mean Apple did. The answer comes later, as a receipt
-- looked up by ticket id. A null delivery means it isn't known (yet).
alter table public.sent_nudges
  add column ticket_id text,
  add column delivery text check (delivery in ('accepted', 'failed', 'unknown')),
  add column error text;
create index sent_nudges_awaiting_receipt on public.sent_nudges (sent_at)
  where ticket_id is not null and delivery is null;
