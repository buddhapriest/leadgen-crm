-- LeadGen — შეხსენებების გენერატორი ყოველ 10 წუთში (Supabase pg_cron)
create extension if not exists pg_cron;
select cron.schedule('leadgen-reminders', '*/10 * * * *', 'select public.generate_reminders()');
