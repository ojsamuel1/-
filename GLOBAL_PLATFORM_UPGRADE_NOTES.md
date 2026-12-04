# OJ SAMUEL — Global Platform Upgrade

This package is an upgrade of the latest OJ SAMUEL competition website. It is a stronger development build, not a claim that the platform is already the world's number-one esports service.

## Included in this build
- Existing public website, account pages, admin dashboard, media library, CMS and sponsor campaign manager.
- Tournament creation and registration approval.
- Single-elimination and round-robin fixture generation from the existing tournament engine.
- Player match result submissions with screenshot evidence.
- Admin referee review and official result confirmation.
- Round-robin standings view based only on completed/official match results.
- Rejected submission history with support for a new pending submission by the same player.
- Additional database indexes and an admin tournament health view.
- Client-side screenshot file type and size checks.

## Required setup before use
1. Create a Supabase project.
2. Put the project URL and public anon/publishable key in `config.js`.
3. Run the complete `supabase-setup.sql` in the Supabase SQL editor. Review SQL output for errors.
4. Create the first administrator using Supabase Auth, then insert that user's UUID into `public.admin_users` with the required role using the SQL editor.
5. Configure Supabase Auth email confirmation, password reset and allowed redirect URLs.
6. Deploy the website files to the GitHub Pages root and configure the correct Pages URL.
7. Test with separate administrator and player accounts before opening registration publicly.

## Still requires external providers, product decisions or legal review
- Payment gateway, payment verification, refunds, chargebacks, prize escrow and payouts.
- Publisher/game APIs, automated score verification, anti-cheat integrations and livestream infrastructure.
- Team-based competition rules and roster management if team tournaments are required.
- Identity/age verification and country-specific eligibility controls.
- Tax, consumer-protection, gaming/contest and prize-promotion compliance in each launch country.
- Email/SMS/push notification provider and delivery configuration.
- CDN/WAF, rate limiting, monitoring, automated backups, incident response and independent security review.
- Production accessibility, load, browser, mobile and end-to-end testing.

## Security notes
- Never put a Supabase service-role key, payment secret or database password in frontend files.
- Browser validation is for user experience only. Critical validation and authorization must be enforced in database policies or trusted server-side functions.
- The standings view uses `security_invoker`; signed-in users can see standings only to the extent permitted by the underlying row-level security policies.
- The admin health view is intended for authenticated administrators and must be tested against the deployed Supabase policies.
- Do not accept entry fees or promise payouts until payment, eligibility, refund and payout systems have been implemented and legally reviewed.

## Known functional boundary
A successful ZIP integrity check and JavaScript syntax check do not prove that Supabase SQL, RLS policies, storage permissions, authentication redirects or live website workflows work in production. Run the complete staging test plan before launch.
