-- LeadGen — კლიენტის ტიპი: მხოლოდ B2B / VIP; პრიორიტეტი: High / Medium / Low
update public.leads set segment = 'B2B' where segment not in ('B2B','VIP');
alter table public.leads drop constraint if exists leads_segment_check;
alter table public.leads add constraint leads_segment_check check (segment in ('B2B','VIP'));

alter table public.leads drop constraint if exists leads_priority_check;
update public.leads set priority = case priority when 'hot' then 'high' when 'cold' then 'low' when 'warm' then 'medium' else priority end;
alter table public.leads alter column priority set default 'medium';
alter table public.leads add constraint leads_priority_check check (priority in ('high','medium','low'));

create or replace function public.auto_followup() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  on_ boolean := coalesce((select (value #>> '{}')::boolean from settings where key = 'auto_followup'), true);
  days int := setting_num('auto_followup_days', 2)::int;
  due timestamptz;
  typ text;
begin
  if not on_ or new.stage = 'lost' or new.stage is not distinct from old.stage then return null; end if;
  if exists (select 1 from tasks where lead_id = new.id and status in ('open','waiting')) then return null; end if;
  due := ((date_trunc('day', now() at time zone 'Asia/Tbilisi') + make_interval(days => days) + interval '11 hours') at time zone 'Asia/Tbilisi');
  typ := case new.stage when 'meeting_set' then 'meeting' when 'compliance' then 'docs' when 'onboarding' then 'docs' else 'followup' end;
  insert into tasks(lead_id, assignee, type, description, due_at, priority, created_by)
  values (new.id, new.owner, typ,
          case new.stage when 'meeting_set' then 'შეხვედრის დრო და ადგილი დააზუსტე'
                         else 'Follow-up: ' || stage_label(new.stage) end || ' (ავტომატურად შეიქმნა)',
          due, case when new.priority = 'high' then 'high' else 'medium' end, auth.uid());
  return null;
end $$;
revoke execute on function public.auto_followup() from public, anon, authenticated;
