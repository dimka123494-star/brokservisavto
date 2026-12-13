-- Блокування російських контактів у CRM (таблиця leads): телефон +7/8 з кодами РФ,
-- пошта *.ru/*.su/*.рф, yandex, mail.ru тощо. Казахстан (+7 6xx/7xx) не блокується.
-- Заявка з такими контактами не зберігається (і лист Make за неї не йде).
create or replace function public.is_ru_contact(p_phone text, p_email text)
returns boolean language sql immutable as $$
  select coalesce(regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g') ~ '^(\+?7|8)[3489][0-9]{9}$', false)
      or coalesce(lower(trim(p_email)) ~ '\.(ru|su|рф)$'
         or lower(trim(p_email)) ~ '@(yandex\.[a-z]+|ya\.[a-z]+|mail\.ru|bk\.ru|list\.ru|inbox\.ru|internet\.ru|rambler\.[a-z]+)$', false);
$$;

create or replace function public.block_ru_contacts()
returns trigger language plpgsql as $$
begin
  if public.is_ru_contact(new.phone, new.email) then
    raise exception 'ru_blocked' using errcode = 'P0001', hint = 'Сервіс недоступний для контактів із Росії';
  end if;
  return new;
end $$;

drop trigger if exists trg_leads_block_ru on public.leads;
create trigger trg_leads_block_ru before insert or update of phone, email on public.leads
  for each row execute function public.block_ru_contacts();
