begin;
create table public.pilot_messages(
 id uuid primary key default gen_random_uuid(),
 topic text not null, body text not null check(length(body) between 10 and 1500),
 created_at timestamptz not null default now(), handled_at timestamptz
);
alter table public.pilot_messages enable row level security;
revoke all on public.pilot_messages from public, anon, authenticated;
grant select,insert,update on public.pilot_messages to service_role;
commit;
