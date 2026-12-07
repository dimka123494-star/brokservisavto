-- Кліки по номеру/месенджерах без дзвінка: через 3 год без змін картка йде з CRM у журнал call_clicks.
-- Листи через Make — лише за справжні заявки. Застосовано 07.12.2026 (проєкт brokservisavto).
create extension if not exists pg_cron;
create table if not exists public.call_clicks (
  id uuid primary key, created_at timestamptz not null,
  name text, source text, service text, utm text, details text,
  archived_at timestamptz not null default now());
alter table public.call_clicks enable row level security;
create policy call_clicks_select_auth on public.call_clicks for select to authenticated using (true);
create or replace function public.archive_stale_call_clicks()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with moved as (
    delete from leads
     where name in ('Дзвінок із сайту','Telegram із сайту','Viber із сайту','WhatsApp із сайту')
       and phone is null and coalesce(email,'') = '' and stage = 'Новий лід' and updated_at is null
       and created_at < now() - interval '3 hours'
    returning id, created_at, name, source, service, utm, details)
  insert into call_clicks (id, created_at, name, source, service, utm, details)
  select id, created_at, name, source, service, utm, details from moved on conflict (id) do nothing;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.archive_stale_call_clicks() from public, anon, authenticated;
select cron.schedule('archive-stale-call-clicks', '*/15 * * * *', $$ select public.archive_stale_call_clicks() $$);
drop trigger if exists "lead-email" on public.leads;
create trigger "lead-email" after insert on public.leads for each row
  when (new.name not in ('Дзвінок із сайту','Telegram із сайту','Viber із сайту','WhatsApp із сайту'))
  execute function supabase_functions.http_request('https://hook.eu1.make.com/6cigrjzs5ie2x6w4ry6v244srjm4tm4l','POST','{"Content-type":"application/json"}','{}','5000');
