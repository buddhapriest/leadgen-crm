-- გაყიდვების CRM — მონაცემთა ბაზის მომზადება (Supabase)
-- ჩასვი მთლიანად Supabase → SQL Editor-ში და დააჭირე Run. ერთხელ გასაშვებია.
--
-- წესები:
--   * ნახვა: სისტემაში შესულ ყველა თანამშრომელს შეუძლია ყველა ლიდის ნახვა.
--   * შეცვლა / წაშლა / ჩანაწერის დამატება: მხოლოდ ლიდის პასუხისმგებელს (ვინც შეიყვანა).

-- 1. გუნდი: ვინ რომელი სახელია
create table if not exists public.team (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null unique
             check (name in ('თორნიკე ქოქოევი','ირინა აგაჯანიანი','დავით ურუშაძე')),
  created_at timestamptz not null default now()
);

-- 2. ლიდები / კლიენტები
create table if not exists public.leads (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null default auth.uid() references public.team(user_id) on delete restrict,
  name       text not null check (char_length(name) between 1 and 120),
  company    text check (char_length(company) <= 120),
  phone      text check (char_length(phone) <= 40),
  email      text check (char_length(email) <= 120),
  stage      text not null default 'lead'
             check (stage in ('lead','contact','offer','nego','won','lost')),
  source     text check (char_length(source) <= 60),
  next_date  date,
  next_time  time,
  next_text  text check (char_length(next_text) <= 160),
  info       text check (char_length(info) <= 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2ა. ტიპი, საიდენტიფიკაციო კოდი, სექტორი
alter table public.leads add column if not exists client_type text not null default 'business';
alter table public.leads add column if not exists id_code text;
alter table public.leads add column if not exists sector text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'leads_client_type_check') then
    alter table public.leads add constraint leads_client_type_check check (client_type in ('business','person'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_id_code_format') then
    alter table public.leads add constraint leads_id_code_format check (id_code is null or id_code ~ '^[0-9]{9}([0-9]{2})?$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_business_needs_code') then
    -- NOT VALID: ძველ ჩანაწერებს არ ამოწმებს, მხოლოდ ახალს და შეცვლილს
    alter table public.leads add constraint leads_business_needs_code check (client_type = 'person' or id_code is not null) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'leads_sector_len') then
    alter table public.leads add constraint leads_sector_len check (char_length(sector) <= 60);
  end if;
end $$;
-- ერთი საიდენტიფიკაციო კოდი ორჯერ ვერ დარეგისტრირდება
create unique index if not exists leads_id_code_key on public.leads(id_code) where id_code is not null;
create index if not exists leads_owner_idx on public.leads(owner);

-- 3. აქტივობის ისტორია
create table if not exists public.notes (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references public.leads(id) on delete cascade,
  owner      uuid not null default auth.uid() references public.team(user_id) on delete restrict,
  text       text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists notes_lead_idx on public.notes(lead_id);
create index if not exists notes_owner_idx on public.notes(owner);

-- updated_at ავტომატურად; პასუხისმგებლის შეცვლა აკრძალულია
create or replace function public.leads_before_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.owner is distinct from old.owner then
    raise exception 'პასუხისმგებლის შეცვლა შეუძლებელია';
  end if;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists leads_before_update on public.leads;
create trigger leads_before_update before update on public.leads
  for each row execute function public.leads_before_update();

-- Row Level Security
alter table public.team  enable row level security;
alter table public.leads enable row level security;
alter table public.notes enable row level security;

-- team
drop policy if exists team_read   on public.team;
drop policy if exists team_insert on public.team;
create policy team_read   on public.team for select to authenticated using (true);
create policy team_insert on public.team for insert to authenticated with check (user_id = (select auth.uid()));
-- სახელის შეცვლა / წაშლა მხოლოდ Supabase-ის პანელიდან (ადმინისტრატორი)

-- leads
drop policy if exists leads_read   on public.leads;
drop policy if exists leads_insert on public.leads;
drop policy if exists leads_update on public.leads;
drop policy if exists leads_delete on public.leads;
create policy leads_read   on public.leads for select to authenticated using (true);
create policy leads_insert on public.leads for insert to authenticated with check (owner = (select auth.uid()));
create policy leads_update on public.leads for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy leads_delete on public.leads for delete to authenticated using (owner = (select auth.uid()));

-- notes: მხოლოდ საკუთარ ლიდზე
drop policy if exists notes_read   on public.notes;
drop policy if exists notes_insert on public.notes;
drop policy if exists notes_delete on public.notes;
create policy notes_read   on public.notes for select to authenticated using (true);
create policy notes_insert on public.notes for insert to authenticated with check (
  owner = auth.uid()
  and exists (select 1 from public.leads l where l.id = lead_id and l.owner = (select auth.uid()))
);
create policy notes_delete on public.notes for delete to authenticated using (owner = (select auth.uid()));

-- წვდომის უფლებები: სტუმარს (anon) არაფერი, შესულ თანამშრომელს მხოლოდ საჭირო
revoke all on public.team, public.leads, public.notes from anon;
revoke truncate, references, trigger on public.team, public.leads, public.notes from authenticated;
grant select, insert on public.team to authenticated;
grant select, insert, update, delete on public.leads to authenticated;
grant select, insert, delete on public.notes to authenticated;

-- ცვლილებები ყველას ეკრანზე მაშინვე გამოჩნდეს (Realtime)
do $$
declare t text;
begin
  foreach t in array array['team','leads','notes'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
