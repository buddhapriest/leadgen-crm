-- LeadGen — ეტაპი 2: ცვლილებების ისტორია (audit log), შეტყობინებები, ავტომატური შეხსენებები
-- გაშვება შეიძლება რამდენჯერმე.

-- ========== პარამეტრები ==========
insert into public.settings(key, value) values
  ('stuck_days', '21'::jsonb),               -- რამდენ დღეზე მეტი ერთ ეტაპზე = „გაჩერებული“
  ('meeting_reminder_hours', '2'::jsonb),    -- შეხვედრამდე რამდენი საათით ადრე შეგვახსენოს
  ('task_due_hours', '24'::jsonb),           -- მაღალი პრიორიტეტის დავალების ვადამდე რამდენი საათით ადრე
  ('show_team_ranking', 'false'::jsonb)      -- ხედავენ თუ არა მენეჯერები სხვების შედეგებს
on conflict (key) do nothing;

create or replace function public.setting_num(k text, dflt numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.settings where key = k), dflt);
$$;
revoke all on function public.setting_num(text, numeric) from public, anon, authenticated;

-- ========== ცვლილებების ისტორია ==========
create table if not exists public.audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor     uuid,
  entity    text not null,
  entity_id text,
  lead_id   uuid,
  action    text not null,
  summary   text,
  changes   jsonb
);
create index if not exists audit_log_at_idx on public.audit_log(at desc);
create index if not exists audit_log_lead_idx on public.audit_log(lead_id);
alter table public.audit_log enable row level security;
drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using (public.is_member());
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

create or replace function public.jsonb_diff(o jsonb, n jsonb, skip text[]) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, jsonb_build_array(o->k, n->k)), '{}'::jsonb)
  from (select key k from jsonb_object_keys(coalesce(n,'{}'::jsonb)) key
        union select key from jsonb_object_keys(coalesce(o,'{}'::jsonb)) key) ks
  where k <> all(skip) and (o->k) is distinct from (n->k);
$$;

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  r jsonb := coalesce(n, o);
  ent text := case tg_table_name when 'leads' then 'lead' when 'tasks' then 'task' when 'team' then 'team' else tg_table_name end;
  eid text := coalesce(r->>'id', r->>'user_id', r->>'key');
  lid uuid := case tg_table_name when 'leads' then (r->>'id')::uuid when 'tasks' then (r->>'lead_id')::uuid end;
  title text := case tg_table_name when 'leads' then coalesce(nullif(r->>'company',''), r->>'name')
                                   when 'tasks' then r->>'description' when 'team' then r->>'name' else r->>'key' end;
  d jsonb;
begin
  if tg_op = 'INSERT' then
    insert into audit_log(actor, entity, entity_id, lead_id, action, summary, changes)
    values (auth.uid(), ent, eid, lid, 'create', title, null);
  elsif tg_op = 'DELETE' then
    insert into audit_log(actor, entity, entity_id, lead_id, action, summary, changes)
    values (auth.uid(), ent, eid, lid, 'delete', title, o);
  else
    d := jsonb_diff(o, n, array['updated_at','stage_changed_at','last_activity_at','completed_at']);
    if d = '{}'::jsonb then return null; end if;
    if tg_table_name = 'leads' and d ? 'owner' then
      insert into audit_log(actor, entity, entity_id, lead_id, action, summary, changes)
      values (auth.uid(), ent, eid, lid, 'reassign', title, jsonb_build_object('owner', d->'owner'));
      d := d - 'owner';
    end if;
    if tg_table_name = 'leads' and d ? 'stage' then
      insert into audit_log(actor, entity, entity_id, lead_id, action, summary, changes)
      values (auth.uid(), ent, eid, lid, 'stage', title, jsonb_build_object('stage', d->'stage'));
      d := d - 'stage' - 'lost_reason';
    end if;
    if d <> '{}'::jsonb then
      insert into audit_log(actor, entity, entity_id, lead_id, action, summary, changes)
      values (auth.uid(), ent, eid, lid, 'update', title, d);
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.audit_row() from public, anon, authenticated;

drop trigger if exists audit_leads on public.leads;
create trigger audit_leads after insert or update or delete on public.leads for each row execute function public.audit_row();
drop trigger if exists audit_tasks on public.tasks;
create trigger audit_tasks after insert or update or delete on public.tasks for each row execute function public.audit_row();
drop trigger if exists audit_team on public.team;
create trigger audit_team after insert or update or delete on public.team for each row execute function public.audit_row();
drop trigger if exists audit_settings on public.settings;
create trigger audit_settings after insert or update on public.settings for each row execute function public.audit_row();

-- ========== შეტყობინებები ==========
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null,
  lead_id    uuid references public.leads(id) on delete cascade,
  task_id    uuid references public.tasks(id) on delete cascade,
  title      text not null,
  body       text,
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create unique index if not exists notifications_dedupe on public.notifications(user_id, dedupe_key) where dedupe_key is not null;
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notif_read on public.notifications;
drop policy if exists notif_update on public.notifications;
drop policy if exists notif_delete on public.notifications;
create policy notif_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notif_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notif_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- შეტყობინების ჩაწერა (დუბლიკატების გარეშე); მხოლოდ აქტიურ წევრებს
create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_lead uuid, p_task uuid, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or not exists (select 1 from team where user_id = p_user and active) then return; end if;
  insert into notifications(user_id, kind, title, body, lead_id, task_id, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_lead, p_task, p_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end $$;
revoke execute on function public.notify(uuid,text,text,text,uuid,uuid,text) from public, anon, authenticated;

create or replace function public.member_name(u uuid) returns text
language sql stable security definer set search_path = public as $$ select coalesce((select name from team where user_id = u), 'სისტემა') $$;
revoke execute on function public.member_name(uuid) from public, anon, authenticated;

create or replace function public.stage_label(s text) returns text language sql immutable as $$
  select case s when 'new' then 'ახალი ლიდი' when 'contacted' then 'დაკავშირება განხორციელდა' when 'interested' then 'დაინტერესებულია'
    when 'meeting_set' then 'შეხვედრა დაგეგმილია' when 'meeting_done' then 'შეხვედრა ჩატარდა' when 'negotiation' then 'მოლაპარაკება'
    when 'compliance' then 'დოკუმენტაცია / Compliance' when 'onboarding' then 'ონბორდინგი' when 'first_tx' then 'პირველი ტრანზაქცია'
    when 'active' then 'აქტიური კლიენტი' when 'lost' then 'დაკარგული კლიენტი' else s end $$;

-- მოვლენებზე დაფუძნებული შეტყობინებები
create or replace function public.notify_lead_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t text := coalesce(nullif(new.company,''), new.name); a record;
begin
  if tg_op = 'INSERT' then
    if new.owner is distinct from me then
      perform notify(new.owner, 'assigned', 'ახალი ლიდი მოგენიჭათ: ' || t, 'მიანიჭა ' || member_name(me), new.id, null, 'assigned:' || new.id || ':' || new.owner);
    end if;
    return null;
  end if;
  if new.owner is distinct from old.owner then
    perform notify(new.owner, 'assigned', 'ლიდი გადმოგეცათ: ' || t, 'გადმოგცათ ' || member_name(me) || ' (ადრე: ' || member_name(old.owner) || ')', new.id, null, 'assigned:' || new.id || ':' || new.owner || ':' || extract(epoch from now())::bigint);
    if old.owner is distinct from me then
      perform notify(old.owner, 'reassigned', 'ლიდი გადაეცა სხვას: ' || t, 'ახალი პასუხისმგებელი: ' || member_name(new.owner), new.id, null, null);
    end if;
  end if;
  if new.stage is distinct from old.stage then
    for a in select user_id from team where active and (user_id = new.owner or role = 'admin') and user_id is distinct from me loop
      perform notify(a.user_id, 'stage', t || ': ' || stage_label(new.stage),
        stage_label(old.stage) || ' → ' || stage_label(new.stage) || ' · ' || member_name(me) || coalesce(' · ' || new.lost_reason, ''),
        new.id, null, null);
    end loop;
  end if;
  return null;
end $$;
revoke execute on function public.notify_lead_events() from public, anon, authenticated;
drop trigger if exists notify_leads on public.leads;
create trigger notify_leads after insert or update of owner, stage on public.leads for each row execute function public.notify_lead_events();

create or replace function public.notify_task_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if (tg_op = 'INSERT' or new.assignee is distinct from old.assignee) and new.assignee is distinct from me and new.status in ('open','waiting') then
    perform notify(new.assignee, 'task', 'ახალი დავალება: ' || new.description,
      'ვადა: ' || to_char(new.due_at at time zone 'Asia/Tbilisi', 'DD.MM.YYYY HH24:MI') || ' · მიანიჭა ' || member_name(me),
      new.lead_id, new.id, 'task:' || new.id || ':' || new.assignee);
  end if;
  return null;
end $$;
revoke execute on function public.notify_task_events() from public, anon, authenticated;
drop trigger if exists notify_tasks on public.tasks;
create trigger notify_tasks after insert or update of assignee on public.tasks for each row execute function public.notify_task_events();

-- დროზე დაფუძნებული შეხსენებები (ყოველ 10 წუთში)
create or replace function public.generate_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  before_cnt int := (select count(*) from notifications);
  stale int := setting_num('stale_days', 14);
  stuck int := setting_num('stuck_days', 21);
  mh numeric := setting_num('meeting_reminder_hours', 2);
  th numeric := setting_num('task_due_hours', 24);
  r record;
begin
  -- ვადაგადაცილებული დავალებები
  for r in select t.*, coalesce(nullif(l.company,''), l.name) lt from tasks t left join leads l on l.id = t.lead_id
           where t.status in ('open','waiting') and t.due_at < now() loop
    perform notify(r.assignee, 'overdue', 'ვადაგადაცილებული: ' || r.description,
      coalesce(r.lt || ' · ', '') || 'ვადა იყო ' || to_char(r.due_at at time zone 'Asia/Tbilisi', 'DD.MM.YYYY HH24:MI'), r.lead_id, r.id, 'overdue:' || r.id || ':' || extract(epoch from r.due_at)::bigint);
  end loop;
  -- მოახლოებული შეხვედრები
  for r in select t.*, coalesce(nullif(l.company,''), l.name) lt from tasks t left join leads l on l.id = t.lead_id
           where t.status in ('open','waiting') and t.type = 'meeting' and t.due_at between now() and now() + make_interval(mins => (mh*60)::int) loop
    perform notify(r.assignee, 'meeting', 'შეხვედრა ' || to_char(r.due_at at time zone 'Asia/Tbilisi', 'HH24:MI') || '-ზე: ' || coalesce(r.lt, r.description),
      r.description, r.lead_id, r.id, 'meeting:' || r.id || ':' || extract(epoch from r.due_at)::bigint);
  end loop;
  -- მაღალი პრიორიტეტის დავალების მოახლოებული ვადა
  for r in select t.*, coalesce(nullif(l.company,''), l.name) lt from tasks t left join leads l on l.id = t.lead_id
           where t.status in ('open','waiting') and t.priority = 'high' and t.type <> 'meeting'
             and t.due_at between now() and now() + make_interval(mins => (th*60)::int) loop
    perform notify(r.assignee, 'due', 'მნიშვნელოვანი დავალების ვადა ახლოვდება: ' || r.description,
      coalesce(r.lt || ' · ', '') || 'ვადა: ' || to_char(r.due_at at time zone 'Asia/Tbilisi', 'DD.MM.YYYY HH24:MI'), r.lead_id, r.id, 'due:' || r.id || ':' || extract(epoch from r.due_at)::bigint);
  end loop;
  -- აქტივობის გარეშე დარჩენილი ლიდები
  for r in select l.*, greatest(coalesce(l.last_activity_at, l.created_at), l.stage_changed_at, l.created_at) touch from leads l where l.stage <> 'lost' loop
    if r.touch < now() - make_interval(days => stale) then
      perform notify(r.owner, 'stale', 'აქტივობის გარეშე: ' || coalesce(nullif(r.company,''), r.name),
        extract(day from now() - r.touch)::int || ' დღეა კომუნიკაცია არ ყოფილა', r.id, null, 'stale:' || r.id || ':' || extract(epoch from r.touch)::bigint);
    end if;
  end loop;
  -- ერთ ეტაპზე დიდხანს გაჩერებული გარიგებები
  for r in select l.* from leads l where l.stage not in ('lost','active') and l.stage_changed_at < now() - make_interval(days => stuck) loop
    perform notify(r.owner, 'stuck', 'გაჩერებული გარიგება: ' || coalesce(nullif(r.company,''), r.name),
      extract(day from now() - r.stage_changed_at)::int || ' დღეა ეტაპზე „' || stage_label(r.stage) || '“', r.id, null, 'stuck:' || r.id || ':' || extract(epoch from r.stage_changed_at)::bigint);
  end loop;
  -- ძველი წაკითხული შეტყობინებების გასუფთავება
  delete from notifications where read_at is not null and created_at < now() - interval '60 days';
  return (select count(*) from notifications) - before_cnt;
end $$;
revoke execute on function public.generate_reminders() from public, anon, authenticated;

-- ყველა შეტყობინების წაკითხულად მონიშვნა
create or replace function public.mark_all_read() returns void
language sql security invoker set search_path = public as $$
  update public.notifications set read_at = now() where user_id = (select auth.uid()) and read_at is null;
$$;
revoke execute on function public.mark_all_read() from public, anon;
grant execute on function public.mark_all_read() to authenticated;

-- ========== Realtime ==========
do $$
declare t text;
begin
  foreach t in array array['audit_log','notifications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
