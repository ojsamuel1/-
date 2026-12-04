# OJ SAMUEL — Competitive Gaming Platform

Mobile-first static website frontend for an esports competition platform. Includes public pages for tournaments, games, live centre, rankings, players, teams, news, sponsors, account access and a Supabase-connected admin media/sponsor manager.

## Files
- `index.html` — homepage
- `admin.html`, `admin.js` — protected admin media library and sponsor campaign manager
- `supabase-setup.sql` — tables, Row Level Security and storage policies
- `ADMIN_SETUP_GUIDE.txt` — step-by-step deployment instructions
- `config.js` — Supabase project URL and public anon/publishable key placeholders

## Important
The frontend is not a complete esports tournament backend. Tournament registration, match operations, score verification, rankings, payment collection and prize payouts require additional database schemas and secure server-side workflows. No fake live scores, fake player rankings or fictional prize pools are presented as real.

See `ADMIN_SETUP_GUIDE.txt` before enabling the admin features. Never place a Supabase service-role key in browser code.


## Full public-site content control
The admin dashboard now includes a CMS for homepage features, games, tournaments, live match cards, rankings, players, teams, news and champions. Published records are fetched by the public pages from Supabase `site_content`. Sponsor campaigns and media uploads remain separately managed. Run the updated `supabase-setup.sql` before using these controls. This CMS manages content and display; real match verification, payments, prize payouts, game publisher APIs and streaming integrations are separate projects and are not claimed as included.


## Tournament engine
This package adds Supabase-backed tournament creation, player registration, admin registration approval, single-elimination and round-robin fixture generation, match IDs, private screenshot evidence uploads, referee review, official result approval, audit events and single-elimination bracket progression. See `ADMIN_SETUP_GUIDE.txt` and run the full updated `supabase-setup.sql`. Paid entry is not processed; no prize payouts or game publisher integrations are included.
