-- LeadGen — ეტაპი 1: როლები, კლიენტის პროფილი, 11 ეტაპი, ეტაპების ისტორია, აქტივობები, დავალებები, პარამეტრები
-- გაშვება შეიძლება რამდენჯერმე; არსებულ მონაცემებს არ შლის.

-- ========== გუნდი და როლები ==========
alter table public.team drop constraint if exists team_name_check;
alter table public.team add column if not exists role text not null default 'manager';
alter table public.team add column if not exists active boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='team_role_check') then
    alter table public.team add constraint team_role_check check (role in ('admin','manager'));
  end if;
  if not exists (select 1 from pg_constraint where conname='team_name_len') then
    alter table public.team add constraint team_name_len check (char_length(name) between 2 and 60);
  end if;
end $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team where user_id = (select auth.uid()) and role = 'admin' and active);
$$;
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team where user_id = (select auth.uid()) and active);
$$;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_member() to authenticated;

-- ადმინისთვის: ანგარიშები, რომლებიც ჯერ გუნდს არ აქვს მიბმული
create or replace function public.admin_unlinked_users() returns table(user_id uuid, email text)
language sql stable security definer set search_path = public, auth as $$
  select u.id, u.email::text from auth.users u
  where public.is_admin() and not exists (select 1 from public.team t where t.user_id = u.id)
  order by u.created_at;
$$;
revoke all on function public.admin_unlinked_users() from public, anon;
grant execute on function public.admin_unlinked_users() to authenticated;

drop policy if exists team_read   on public.team;
drop policy if exists team_insert on public.team;
drop policy if exists team_admin_insert on public.team;
drop policy if exists team_admin_update on public.team;
create policy team_read on public.team for select to authenticated using (true);
create policy team_admin_insert on public.team for insert to authenticated with check (public.is_admin());
create policy team_admin_update on public.team for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.team to authenticated;

-- ადმინს თავისი თავის ჩამოქვეითება/გამორთვა არ შეუძლია (რომ სისტემა უადმინოდ არ დარჩეს)
create or replace function public.team_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.user_id = (select auth.uid()) and (new.role <> 'admin' or not new.active) then
    raise exception 'საკუთარი ადმინის უფლების მოხსნა შეუძლებელია';
  end if;
  return new;
end $$;
drop trigger if exists team_guard on public.team;
create trigger team_guard before update on public.team for each row execute function public.team_guard();

-- ========== პარამეტრები ==========
create table if not exists public.settings (
  key   text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.settings enable row level security;
drop policy if exists settings_read on public.settings;
drop policy if exists settings_admin_write on public.settings;
drop policy if exists settings_admin_update on public.settings;
create policy settings_read on public.settings for select to authenticated using (true);
create policy settings_admin_write on public.settings for insert to authenticated with check (public.is_admin());
create policy settings_admin_update on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update on public.settings to authenticated;
insert into public.settings(key, value) values ('stale_days', '14'::jsonb) on conflict (key) do nothing;

-- ========== ლიდები: ახალი ველები ==========
alter table public.leads add column if not exists segment text not null default 'B2B';
alter table public.leads add column if not exists priority text not null default 'warm';
alter table public.leads add column if not exists website text;
alter table public.leads add column if not exists country text;
alter table public.leads add column if not exists city text;
alter table public.leads add column if not exists company_size text;
alter table public.leads add column if not exists position text;
alter table public.leads add column if not exists telegram text;
alter table public.leads add column if not exists whatsapp text;
alter table public.leads add column if not exists potential_volume numeric(16,2);
alter table public.leads add column if not exists expected_revenue numeric(16,2);
alter table public.leads add column if not exists current_exchange text;
alter table public.leads add column if not exists needs text;
alter table public.leads add column if not exists objections text;
alter table public.leads add column if not exists lost_reason text;
alter table public.leads add column if not exists stage_changed_at timestamptz not null default now();
alter table public.leads add column if not exists last_activity_at timestamptz;
alter table public.leads add column if not exists created_by uuid default auth.uid();
alter table public.leads alter column name drop not null;

-- 11 ეტაპი (ძველი 6 ეტაპის მნიშვნელობები გადაგვაქვს ახალზე)
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads alter column stage set default 'new';
update public.leads set stage = case stage
  when 'lead' then 'new' when 'contact' then 'contacted' when 'offer' then 'interested'
  when 'nego' then 'negotiation' when 'won' then 'active' else stage end
where stage in ('lead','contact','offer','nego','won');
do $$ begin
  alter table public.leads add constraint leads_stage_check check (stage in
    ('new','contacted','interested','meeting_set','meeting_done','negotiation','compliance','onboarding','first_tx','active','lost'));
  if not exists (select 1 from pg_constraint where conname='leads_segment_check') then
    alter table public.leads add constraint leads_segment_check check (segment in ('B2B','OTC','VIP'));
  end if;
  if not exists (select 1 from pg_constraint where conname='leads_priority_check') then
    alter table public.leads add constraint leads_priority_check check (priority in ('hot','warm','cold'));
  end if;
  if not exists (select 1 from pg_constraint where conname='leads_lost_needs_reason') then
    alter table public.leads add constraint leads_lost_needs_reason check (stage <> 'lost' or char_length(coalesce(lost_reason,'')) >= 3);
  end if;
  if not exists (select 1 from pg_constraint where conname='leads_name_or_company') then
    alter table public.leads add constraint leads_name_or_company check (char_length(coalesce(name,'')) > 0 or char_length(coalesce(company,'')) > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='leads_money_nonneg') then
    alter table public.leads add constraint leads_money_nonneg check (coalesce(potential_volume,0) >= 0 and coalesce(expected_revenue,0) >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='leads_text_lens') then
    alter table public.leads add constraint leads_text_lens check (
      char_length(coalesce(website,'')) <= 200 and char_length(coalesce(country,'')) <= 60 and char_length(coalesce(city,'')) <= 60
      and char_length(coalesce(company_size,'')) <= 30 and char_length(coalesce(position,'')) <= 60
      and char_length(coalesce(telegram,'')) <= 60 and char_length(coalesce(whatsapp,'')) <= 40
      and char_length(coalesce(current_exchange,'')) <= 120 and char_length(coalesce(needs,'')) <= 2000
      and char_length(coalesce(objections,'')) <= 2000 and char_length(coalesce(lost_reason,'')) <= 300);
  end if;
exception when duplicate_object then null;
end $$;
create index if not exists leads_stage_idx on public.leads(stage);

-- ========== ეტაპების ისტორია ==========
create table if not exists public.stage_history (
  id         uuid primary key default gen_random_uuid(),
  lead_id    uuid not null references public.leads(id) on delete cascade,
  from_stage text,
  to_stage   text not null,
  comment    text check (char_length(comment) <= 1000),
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now()
);
create index if not exists stage_history_lead_idx on public.stage_history(lead_id);
create index if not exists stage_history_at_idx on public.stage_history(changed_at);
alter table public.stage_history enable row level security;
drop policy if exists stage_history_read on public.stage_history;
create policy stage_history_read on public.stage_history for select to authenticated using (true);
grant select on public.stage_history to authenticated;

-- ლიდის განახლებისას: მხოლოდ ადმინს შეუძლია პასუხისმგებლის შეცვლა; ეტაპის ცვლილება იწერება ისტორიაში
create or replace function public.leads_before_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.owner is distinct from old.owner and not public.is_admin() then
    raise exception 'პასუხისმგებლის შეცვლა მხოლოდ ადმინისტრატორს შეუძლია';
  end if;
  new.created_at := old.created_at;
  new.created_by := old.created_by;
  new.updated_at := now();
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    if new.stage <> 'lost' then new.lost_reason := null; end if;
  end if;
  return new;
end $$;

create or replace function public.leads_log_stage() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.stage_history(lead_id, from_stage, to_stage, comment, changed_by)
    values (new.id, null, new.stage, 'ლიდი შეიქმნა', auth.uid());
  elsif new.stage is distinct from old.stage then
    insert into public.stage_history(lead_id, from_stage, to_stage, comment, changed_by)
    values (new.id, old.stage, new.stage,
            nullif(coalesce(current_setting('app.stage_comment', true), ''), ''), auth.uid());
  end if;
  return null;
end $$;
drop trigger if exists leads_log_stage on public.leads;
create trigger leads_log_stage after insert or update of stage on public.leads
  for each row execute function public.leads_log_stage();

-- ეტაპის შეცვლა კომენტარით (RLS მოქმედებს: მხოლოდ პასუხისმგებელი ან ადმინი)
create or replace function public.move_stage(p_lead uuid, p_stage text, p_comment text default null, p_lost_reason text default null)
returns public.leads
language plpgsql security invoker set search_path = public as $$
declare r public.leads;
begin
  perform set_config('app.stage_comment', coalesce(p_comment, ''), true);
  update public.leads set stage = p_stage,
         lost_reason = case when p_stage = 'lost' then p_lost_reason else null end
   where id = p_lead
  returning * into r;
  if r.id is null then raise exception 'ამ კლიენტის ეტაპის შეცვლის უფლება არ გაქვს'; end if;
  return r;
end $$;
revoke all on function public.move_stage(uuid,text,text,text) from public, anon;
grant execute on function public.move_stage(uuid,text,text,text) to authenticated;

-- ========== ლიდების წესები: ყველა ხედავს; ცვლის პასუხისმგებელი ან ადმინი ==========
drop policy if exists leads_read   on public.leads;
drop policy if exists leads_insert on public.leads;
drop policy if exists leads_update on public.leads;
drop policy if exists leads_delete on public.leads;
create policy leads_read   on public.leads for select to authenticated using (public.is_member());
create policy leads_insert on public.leads for insert to authenticated
  with check (public.is_member() and (owner = (select auth.uid()) or public.is_admin()));
create policy leads_update on public.leads for update to authenticated
  using (owner = (select auth.uid()) or public.is_admin()) with check (public.is_member());
create policy leads_delete on public.leads for delete to authenticated
  using (owner = (select auth.uid()) or public.is_admin());

-- ========== აქტივობები (ძველი notes ცხრილი, გაფართოებული) ==========
alter table public.notes add column if not exists type text not null default 'internal';
alter table public.notes add column if not exists next_action text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='notes_type_check') then
    alter table public.notes add constraint notes_type_check check (type in
      ('call','meeting','email','whatsapp','telegram','offer','feedback','internal','compliance','onboarding','transaction'));
  end if;
  if not exists (select 1 from pg_constraint where conname='notes_next_len') then
    alter table public.notes add constraint notes_next_len check (char_length(coalesce(next_action,'')) <= 300);
  end if;
end $$;
create index if not exists notes_created_idx on public.notes(created_at);
drop policy if exists notes_read   on public.notes;
drop policy if exists notes_insert on public.notes;
drop policy if exists notes_delete on public.notes;
create policy notes_read on public.notes for select to authenticated using (public.is_member());
create policy notes_insert on public.notes for insert to authenticated with check (
  owner = (select auth.uid())
  and exists (select 1 from public.leads l where l.id = lead_id and (l.owner = (select auth.uid()) or public.is_admin()))
);
create policy notes_delete on public.notes for delete to authenticated using (owner = (select auth.uid()) or public.is_admin());

create or replace function public.touch_lead_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.leads set last_activity_at = new.created_at where id = new.lead_id;
  return null;
end $$;
drop trigger if exists notes_touch_lead on public.notes;
create trigger notes_touch_lead after insert on public.notes for each row execute function public.touch_lead_activity();

-- ========== დავალებები და Follow-up-ები ==========
create table if not exists public.tasks (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid references public.leads(id) on delete cascade,
  assignee     uuid not null default auth.uid() references public.team(user_id) on delete restrict,
  type         text not null default 'followup' check (type in ('call','email','whatsapp','telegram','meeting','offer','followup','docs','other')),
  description  text not null check (char_length(description) between 1 and 1000),
  due_at       timestamptz not null,
  priority     text not null default 'medium' check (priority in ('high','medium','low')),
  status       text not null default 'open' check (status in ('open','waiting','done','cancelled')),
  completed_at timestamptz,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists tasks_assignee_idx on public.tasks(assignee);
create index if not exists tasks_lead_idx on public.tasks(lead_id);
create index if not exists tasks_due_idx on public.tasks(due_at);
alter table public.tasks enable row level security;

create or replace function public.tasks_before_write() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at; new.created_by := old.created_by;
    if new.assignee is distinct from old.assignee and not public.is_admin() then
      raise exception 'დავალების სხვაზე გადაცემა მხოლოდ ადმინისტრატორს შეუძლია';
    end if;
  end if;
  new.updated_at := now();
  if new.status = 'done' and new.completed_at is null then new.completed_at := now(); end if;
  if new.status <> 'done' then new.completed_at := null; end if;
  return new;
end $$;
drop trigger if exists tasks_before_write on public.tasks;
create trigger tasks_before_write before insert or update on public.tasks for each row execute function public.tasks_before_write();

drop policy if exists tasks_read on public.tasks;
drop policy if exists tasks_insert on public.tasks;
drop policy if exists tasks_update on public.tasks;
drop policy if exists tasks_delete on public.tasks;
create policy tasks_read on public.tasks for select to authenticated using (public.is_member());
create policy tasks_insert on public.tasks for insert to authenticated with check (
  public.is_member() and (public.is_admin() or (
    assignee = (select auth.uid())
    and (lead_id is null or exists (select 1 from public.leads l where l.id = lead_id and l.owner = (select auth.uid())))))
);
create policy tasks_update on public.tasks for update to authenticated
  using (public.is_admin() or assignee = (select auth.uid())) with check (public.is_member());
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.is_admin() or created_by = (select auth.uid()));

-- ========== უფლებები და Realtime ==========
revoke all on public.settings, public.stage_history, public.tasks from anon;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, delete on public.notes to authenticated;
do $$
declare t text;
begin
  foreach t in array array['team','leads','notes','tasks','stage_history','settings'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- თორნიკე — ადმინისტრატორი
update public.team set role = 'admin' where name = 'თორნიკე ქოქოევი';

-- ========== დამატებითი დაცვა ==========
revoke execute on function public.leads_log_stage() from public, anon, authenticated;
revoke execute on function public.touch_lead_activity() from public, anon, authenticated;
revoke execute on function public.leads_before_update() from public, anon, authenticated;
revoke execute on function public.tasks_before_write() from public, anon, authenticated;
revoke execute on function public.team_guard() from public, anon, authenticated;
revoke truncate, references, trigger on public.settings, public.stage_history, public.tasks from authenticated;
