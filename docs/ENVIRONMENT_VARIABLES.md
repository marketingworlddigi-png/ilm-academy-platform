# Environment Variables

| Variable | Scope | Notes |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | public | Project URL of the education-platform project |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | public | `sb_publishable_...`, protected by RLS |
| SUPABASE_SECRET_KEY | server only | optional; `wrangler secret put` in production; never `NEXT_PUBLIC_` |
| EXPECTED_SUPABASE_PROJECT_REF | server | guard against the wrong project |
| NEXT_PUBLIC_SITE_URL | public | canonical base URL |
| WORKER_LIMIT_KIB | build | bundle check limit (default 3072) |
| CRON_SECRET | server only | at least 16 random characters (32+ is better). Set it as a Worker secret (`npx.cmd wrangler secret put CRON_SECRET`). The Worker's two timers (see `triggers.crons` in `wrangler.jsonc`) read it and send it as `Authorization: Bearer ...` to `/api/jobs/notifications`. Without it the route answers 503 and the timer shows as failed in the Cloudflare dashboard |
| ENQUIRY_ALERT_EMAILS | server | optional. Extra staff addresses (comma, semicolon or space separated, at most 5) that get an email the moment someone sends a trial, enrollment or question request. The public contact address (`NEXT_PUBLIC_CONTACT_EMAIL`) always gets it as well. Needs `RESEND_API_KEY` and `EMAIL_FROM`; without them no alert is sent and the request is still saved |
| RESEND_API_KEY | server only | sends the emails queued by the platform (resend.com), including the "we have your request" email to someone who filled in a trial, enrollment or contact form. Use a separate key from the one in Supabase's own sign-in mail. Without it emails stay queued and nothing is lost |
| EMAIL_FROM | server | the sender address on a domain verified in Resend, e.g. `notices@yourdomain.com`. Each email shows the academy's name in front of it |
| CF_API_TOKEN | server only | Cloudflare token with "SSL and Certificates: Edit" on the zone, used to add an academy's own web address |
| CF_ZONE_ID | server | the Cloudflare zone that has Cloudflare for SaaS (custom hostnames) enabled |
| CUSTOM_DOMAIN_TARGET | server | the hostname academies point their CNAME at, e.g. `domains.yourdomain.com` |

`.env.local` is git-ignored; `.env.example` has placeholders only.
