-- LeadGen — ეტაპი 4: ავტომატური Follow-up ეტაპის ცვლილებისას
insert into public.settings(key, value) values
  ('auto_followup', 'true'::jsonb),       -- ეტაპის ცვლილებისას, თუ შემდეგი ნაბიჯი არ არის, დავალება ავტომატურად შეიქმნას
  ('auto_followup_days', '2'::jsonb)      -- რამდენ დღეში
on conflict (key) do nothing;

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
          due, case when new.priority = 'hot' then 'high' else 'medium' end, auth.uid());
  return null;
end $$;
revoke execute on function public.auto_followup() from public, anon, authenticated;
drop trigger if exists auto_followup on public.leads;
create trigger auto_followup after update of stage on public.leads for each row execute function public.auto_followup();
