# OJ SAMUEL — International Esports Platform

This repository is the existing OJ SAMUEL static website (HTML, CSS and JavaScript) connected to Supabase. It is not a new redesign or a complete global esports service.

## Included files

- `index.html` and the other public `.html` pages — existing public website
- `admin.html`, `admin.js` — administrator content, media, sponsor and tournament operations
- `tournaments.html`, `tournament-portal.js` — tournament registration, assigned matches, evidence submission and standings
- `app.js`, `style.css`, `config.js` — shared frontend
- `dashboard.html`, `dashboard.js` — redesigned mobile-first player command centre, connected to the existing profile, tournament registration and match tables
- `supabase-setup.sql` — consolidated database, RLS, RPC and storage installation
- `ADMIN_SETUP_GUIDE.txt` — Android-friendly installation and first-admin procedure

## Supabase setup

1. Open `ADMIN_SETUP_GUIDE.txt`.
2. In Supabase, run the entire `supabase-setup.sql` in the SQL Editor on the intended project.
3. Create and confirm your own Auth account.
4. Use the guide's one-time SQL statement to add that exact Auth user as the first `super_admin`.
5. Keep `config.js` configured with only the project URL and public publishable/anon key. Never put a service-role or secret key in this repository.

The SQL is designed for a new project and can be re-run for this schema. It does not create an administrator automatically and does not change existing admin membership. Review the SQL before running it on a project that already contains production data. The script replaces policies with its own named access model for the listed tables and buckets.

## Included working database workflows (static implementation review)

- Public read of published CMS content and currently active sponsor campaigns.
- Admin-only CMS, media library, sponsor campaign and tournament management.
- Player-owned tournament registration, with server-side deadline and capacity checks.
- Admin approval/rejection of registrations.
- Fixture generation for the two formats currently exposed by the UI: single elimination and round robin.
- Assigned-player-only match visibility and score/evidence submission.
- One pending submission per match; rejected submissions free the pending slot for a new attempt.
- Private match-evidence storage and admin-signed evidence URLs.
- Admin referee approval/rejection RPCs with score/winner consistency checks, audit entries, bracket advancement and round-robin standings recalculation.

## Security model and limits

- Browser code uses the public key only. PostgreSQL RLS and security-definer functions enforce access.
- Users cannot insert, update or delete rows in `admin_users` through the public client. First-admin provisioning is performed by the project owner in the Supabase SQL Editor.
- `super_admin` and `admin` currently receive the same application permissions. A separate fine-grained permission matrix is not implemented.
- Match evidence is stored in a private bucket. Website media is stored in a public-read bucket because public pages display its image URLs.
- The admin dashboard is not a substitute for independent security review, penetration testing, monitoring, rate limiting or operational controls.

## Features not implemented / not claimed

- Team registration and team tournaments.
- Double elimination, group stages, Swiss, playoffs or season leagues.
- Payments, paid-entry collection, prize payouts, refunds or wallet balances.
- Publisher API verification, anti-cheat, automated screenshot authenticity checks or live game-state feeds.
- Real-time livestream hosting, notifications, global ranking algorithms or full player-profile management beyond the currently connected profile fields; profile photo upload, notifications, prize payouts, support-ticket workflow, 2FA enforcement, login history and achievements are not yet implemented.
- Production legal compliance, identity/age verification, safeguarding, dispute appeals and regional tax/payment handling.

Paid entry fee fields are display-only. The current public standings are round-robin standings generated from approved results; they are not a global player ranking system.

## Verification status

This package has been statically inspected against the frontend's Supabase table, column, RPC and storage references. JavaScript syntax and ZIP integrity are checked during packaging. Unless explicitly stated otherwise in the delivery message, the SQL has **not** been executed against your live Supabase project or tested against a live PostgreSQL server. Static inspection is not proof of successful deployment.

After installation, test with separate player, administrator and unauthorised accounts before inviting real participants.


## Player dashboard repair update
1. Upload the replacement `index.html`, `dashboard.html`, and `dashboard.js` to GitHub. Keep your existing `config.js`.
2. In Supabase SQL Editor, run `PLAYER-PROFILE-AND-AVATAR-FIX.sql`.
3. The public homepage no longer displays an Admin command centre link. Administrators can open `admin.html` directly; admin authentication and role checks remain required.
4. Player avatars can be selected directly from a phone and uploaded to the `player-avatars` bucket.


## Player dashboard repair (latest package)
- Dashboard profile lookup and updates use `profiles.id = auth.uid()`; the immutable `player_id` is never overwritten.
- Player profile pictures are selected directly from the device and uploaded to the `player-avatars` bucket.
- The public-site footer no longer displays an Admin link. Administrators can still open `admin.html` directly; its existing authentication and admin-role checks remain in place.
- Keep your existing `config.js` and Supabase public key unchanged.
