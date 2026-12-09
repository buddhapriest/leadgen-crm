# LeadGen CRM

B2B / OTC / VIP გაყიდვების CRM.

- `site/` — საიტი (Netlify აქვეყნებს ამ საქაღალდეს, build-ის გარეშე)
- `database/` — Supabase-ის მიგრაციები, რიგით (უკვე გაშვებულია პროექტზე)
- `netlify.toml` — Netlify-ის პარამეტრები

Frontend-ში მხოლოდ საჯარო publishable key-ა. მონაცემებს Supabase-ის Row Level Security იცავს.

## განახლება

`main`-ზე ყოველი push Netlify-ზე ავტომატურად იტვირთება (leadgen-ge.netlify.app).
