# Account email templates

Paste each file into Supabase, Authentication, Email Templates. The links use the token form, which opens in any
browser or on any device (the site's `/auth/callback` accepts both this and the older one-time-code form).

These three carry the same look as the notice emails the site sends (teal header with the academy logo, gold stripe, cream page).
The logo is loaded from https://alhikmaquranacademy.com/logo.png. After a change here, paste the file again in Supabase; the
site cannot update these for you.

| File | Supabase template | Suggested subject |
| --- | --- | --- |
| reset-password.html | Reset password | Reset your Al Hikma Quran Academy password |
| confirm-signup.html | Confirm sign up | Confirm your email for Al Hikma Quran Academy |
| magic-link.html | Magic link | Your sign-in link for Al Hikma Quran Academy |

Leave the Invite template alone: an invite sent from the Supabase dashboard has no redirect address, so
`{{ .RedirectTo }}` would be empty.

Paste these only after the callback that reads `token_hash` is live (live since 2026-12-24), or the links will fail.

To send from the academy's own address instead of Supabase's, turn on custom SMTP in Authentication, Emails, SMTP Settings
(Resend: host smtp.resend.com, port 465, username resend, password = a Resend API key, sender noreply@alhikmaquranacademy.com).
