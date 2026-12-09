-- LeadGen — თანხასთან დაკავშირებული ველები ამოღებულია (გუნდის გადაწყვეტილება)
alter table public.leads drop constraint if exists leads_money_nonneg;
alter table public.leads drop column if exists potential_volume;
alter table public.leads drop column if exists expected_revenue;
