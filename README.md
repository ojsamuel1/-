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


## Latest audit hardening
- Campaign query errors are now read from the correct Supabase response field.
- Tournament portal now validates both Supabase URL and public key placeholders before creating a client.
- Round-robin standings aggregate the full tournament result set rather than being limited by each viewer's match-row RLS.
- Referee result approval is enforced in SQL: winner must match the score, incomplete matches cannot be approved, round-robin draws are allowed, and single-elimination draws are blocked.
- Run the complete SQL file on a staging Supabase project and test with separate player/admin accounts before production. SQL has not been executed against your live project in this development session.

## Result-submission hardening (December 2026)
- Players now see a clear waiting-for-review state while a match is under referee review; the submission form is not shown for completed or otherwise locked matches.
- Rejected submissions can be retried. The database migration replaces the permanent one-submission-per-player constraint with a one-pending-submission rule.
- A database trigger verifies the signed-in user is an approved participant, the match is scheduled/disputed, and there is no other pending submission before accepting a score.
- Score input is constrained to whole numbers from 0 to 999 in the browser. Database checks remain authoritative.

## Deployment and production status — read before launch
This is a deployable frontend package, not a fully operated global esports service. Before real public launch:
1. Create a Supabase project and configure `config.js` with its project URL and public anon/publishable key. Never use a service-role key in the website.
2. Run the entire `supabase-setup.sql` on a fresh staging project first. This file contains historical layered migrations; review and test it against the exact Supabase/PostgreSQL version before production. A static code review is not proof that SQL executed successfully.
3. Create a dedicated first super-admin using the SQL instructions in `ADMIN_SETUP_GUIDE.txt`; test with separate player, admin and unauthorised accounts.
4. Test signup, email verification, password reset, tournament registration, capacity/deadline enforcement, fixture generation, byes, evidence upload, rejection/re-submission, approval, bracket progression, standings and storage access.
5. Replace the legal placeholders with jurisdiction-appropriate privacy, terms, cookie, competition, refund and prize rules reviewed by qualified counsel. Do not collect sensitive identity or payment data until the policies and controls are ready.
6. Do not advertise paid entry, prize payouts, refunds, automated game verification, anti-cheat, publisher integrations or livestream hosting as available: those systems are not implemented in this package.
7. Configure domain, HTTPS, backups, monitoring, rate limits, incident response, moderation, age/safeguarding policies and load/security testing before scaling.

## Known product boundaries
- Current tournament formats are single elimination and round robin. Team registration, group stages, Swiss, double elimination, multi-game series and season leagues are not complete.
- Admin roles are stored, but the current permission model does not yet provide a fully separated least-privilege permission matrix. Restrict admin account creation and access until that is implemented and tested.
- Sponsor and live pages are placement/content surfaces; external contracts, ad serving, broadcast ingestion and streaming integrations must be connected separately.
- Rankings and standings depend on approved database results; no publisher API or automatic anti-cheat validation is included.
