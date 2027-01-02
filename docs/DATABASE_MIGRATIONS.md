# Database Migrations

Files live in `supabase/migrations/` and run in filename order.

| File | Contents |
|---|---|
| 20261101000001_identity_tenancy | profiles, platform_admins, academies, memberships, RLS helpers, `register_academy()` |
| 20261101000002_catalog_library_copyright | boards/levels/subjects, resources, `copyright_permissions`, guard triggers, `resource_legally_allows()` |
| 20261101000003_entitlements_access | entitlements, `has_entitlement()`, `can_access_resource()` |
| 20261101000004_storage_audit | storage buckets + policies, audit log |

All four are **additive** (CREATE only; no DROP, TRUNCATE or data deletion). They are not yet applied anywhere.

## Migration 8: manual payments
`20261102000008_manual_payments.sql` adds plans, payment methods, payments, the private `payment-proofs` bucket and the five payment functions. Additive only (no DROP). Not idempotent: run it once. Applied-check: `select to_regprocedure('public.approve_payment(uuid,text)') is not null;`

## Migration 9: premium scope and ledger
`20261103000009_ledger_and_premium_scope.sql` replaces `can_access_resource` and `approve_payment` in place (CREATE OR REPLACE, same signatures), adds the ledger tables, and posts ledger entries for any payment already approved. No DROP, no data deleted. Run it once, after migration 8.

## Migration 10: academy registration
`20261103000010_academy_registration.sql` adds `academies.status_note`, replaces `register_academy` (validation, reserved addresses, at most 3 academies in review or active per person, audit row) and `academies_guard` (staff can no longer change status, owner, slug or the reviewer note) in place, and adds `review_academy` (super admin only, note required unless approving, audited). No DROP, no data deleted. Run once, after migration 9.

## Migration 11: resubmit for review
`20261104000011_resubmit_academy.sql` adds `resubmit_academy(uuid)` (owner only; needs_info or rejected back to pending; same 3-academy cap; audited) and replaces `academies_guard` in place so only that function can make the transition, through a transaction-local flag. No DROP, no data deleted.

## Is it applied? Check query (migrations 5 to 23)
Run in the Supabase SQL editor. Every column must be `true`:
```sql
select
  exists (select 1 from pg_trigger where tgname = 'resources_insert_guard_trg' and not tgisinternal)            as m5_resources_insert_guard,
  to_regprocedure('public.resource_permission_valid(uuid)') is not null
    and to_regprocedure('public.soft_delete_resource(uuid)') is not null                                       as m6_resource_admin,
  to_regprocedure('public.public_resource_info(uuid)') is not null                                             as m7_public_resource_info,
  to_regprocedure('public.approve_payment(uuid,text)') is not null
    and to_regclass('public.payments') is not null                                                             as m8_manual_payments,
  to_regclass('public.ledger_entries') is not null
    and to_regprocedure('public.post_payment_ledger(uuid,uuid)') is not null                                   as m9_ledger,
  to_regprocedure('public.review_academy(uuid,academy_status,text)') is not null                               as m10_academy_review,
  to_regprocedure('public.resubmit_academy(uuid)') is not null                                                 as m11_resubmit,
  to_regprocedure('public.enroll_in_course(uuid)') is not null
    and to_regclass('public.lessons') is not null                                                               as m12_courses,
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'resources' and column_name = 'official_source_url') as m13_official_source_url,
  to_regprocedure('public.plan_purchase_preview(uuid,uuid,integer)') is not null
    and to_regprocedure('public.platform_period_start(uuid)') is not null                                       as m14_plan_purchase_rules,
  to_regprocedure('public.complete_lesson(uuid)') is not null
    and to_regclass('public.academy_invites') is not null                                                       as m15_teachers_progress,
  to_regprocedure('public.review_course(uuid,text,text)') is not null
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'lessons' and column_name = 'video_url') as m16_course_review_video,
  to_regprocedure('public.submit_quiz_attempt(uuid,jsonb)') is not null
    and to_regclass('public.quiz_options') is not null                                                         as m17_quizzes,
  to_regprocedure('public.ask_question(uuid,text)') is not null
    and to_regclass('public.lesson_answers') is not null                                                       as m18_lesson_qa,
  to_regprocedure('public.submit_assignment(uuid,text)') is not null
    and to_regclass('public.assignment_submissions') is not null                                               as m19_assignments,
  to_regprocedure('public.claim_certificate(uuid)') is not null
    and to_regclass('public.certificates') is not null                                                         as m20_certificates,
  to_regclass('public.lesson_notes') is not null                                                               as m21_lesson_notes,
  pg_get_functiondef('public.complete_lesson(uuid)'::regprocedure) like '%Pass the lesson quiz first%'            as m22_quiz_gate,
  pg_get_functiondef('public.can_access_resource(uuid,text)'::regprocedure) like '%A free book may be viewed without an account%'
    and exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'resources_private_read_free') as m23_free_books_open,
  (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 'profiles'
    and column_name in ('gender', 'country', 'study_level'))
    and pg_get_functiondef('public.handle_new_user()'::regprocedure) like '%study_level%'                             as m24_profile_registration;
```
Add one clause per new migration.

## Migration 12: courses
`20261104000012_courses.sql` adds courses, modules, lessons and enrollments with row-level security, `course_outline`, `enroll_in_course` and `leave_course`. Courses are public only while published and their academy is active; lesson text is readable only by that academy's owner/admin, super admins, enrolled users, and for lessons marked as a free preview. Enrollment rows are written only through the two functions. No DROP, no data deleted.

## Migration 13: official website link
`20261105000013_official_source_url.sql` adds one nullable column, `resources.official_source_url` (absolute http or https links only, enforced by a check constraint). The book page shows "Read on official website" when it is set and the site has no readable file. No DROP, no data deleted.

## Migration 14: plan purchase rules
`20261105000014_plan_purchase_rules.sql` adds `platform_period_start` and `plan_purchase_preview`, and replaces `create_payment` and `approve_payment` in place (same signatures, grants kept). No table changes, nothing dropped. The plan behind a Premium period is read through `entitlements.payment_id` to `payments.plan_id`.
- Same plan cannot be bought again until the last 7 days before it ends (the end of the latest period of that plan, so stacked periods count).
- A different plan can be bought any time and starts when the current Premium ends.
- A submitted or under-review payment blocks new ones. An unpaid payment for the same plan is reused; an unpaid one for another plan is cancelled (audited as `payment.cancelled`).
- Dates on the pricing, checkout and admin screens come from `plan_purchase_preview`, which uses the same start-date function as `approve_payment`.

## Migration 15: teachers, invitations, lesson progress
`20261106000015_teachers_and_progress.sql` is additive; it replaces five course-content policies (courses_read, modules_read/write, lessons_read/write, enrollments_read) so teachers (membership role `instructor`) can work in their own academy. No data is touched.
- Teachers: create and edit modules and lessons, see draft courses and the roster of their own academy. They cannot create, publish or archive courses, edit the academy, or manage members.
- Invitations: `invite_to_academy` (owner or admin invite teachers; only the owner invites admins) returns a single-use link token once; only its SHA-256 is stored. `accept_invite` joins the signed-in user with the invited role. Email is not sent by the platform yet, so the inviter shares the link. Anyone holding the link can accept it until it is used, revoked, replaced or 14 days old.
- Progress: `record_lesson_position`, `complete_lesson` (returns the next lesson) and `course_progress`. Clients can only read their own rows; teachers read their academy's.

## Migration 16: course review and lesson video
`20261107000016_course_review_and_video.sql` adds `lessons.video_url` (https and an allowlisted host only: YouTube, Vimeo, Bunny), review columns on `courses`, `submit_course_for_review`, `withdraw_course_submission` and `review_course`, and replaces `courses_guard` in place. No DROP, no data deleted.
- Academies can no longer publish directly: Publish became "Submit for review". Only a super admin can approve (which publishes) or send back with a note. Every step is audited.
- Courses already published keep running; their review status is `none`.

## Migration 17: quizzes
`20261108000017_quizzes.sql` adds `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `get_quiz` and `submit_quiz_attempt`. Additive only. No DROP.
- One quiz per lesson, single-choice, 50 questions and 6 options at most, one correct option per question.
- Teachers (owner, admin, instructor) write quizzes in their own academy. The answer key is readable only by them and super admins.
- Learners never read the quiz tables. `get_quiz` returns the quiz without the key; `submit_quiz_attempt` marks it on the server, stores the attempt and then returns the right answers. 30 attempts per quiz per day.

## Migration 18: lesson questions and answers
`20261109000018_lesson_qa.sql` adds `lesson_questions`, `lesson_answers`, `lesson_qa`, `ask_question`, `post_answer` and `set_qa_hidden`. Additive only. No DROP.
- Read: anyone who can open the lesson, plus the academy's teachers and super admins. Post: enrolled learners and the academy's teachers. 10 questions and 30 answers per person per day.
- Names are a first-name snapshot taken when posting, so profiles stay private.
- Teachers hide and unhide posts (audited as `qa.hidden` / `qa.unhidden`). Hidden posts vanish for learners.

## Migration 19: assignments
`20261110000019_assignments.sql` adds `assignments`, `assignment_submissions`, `get_assignment`, `submit_assignment`, `list_submissions` and `grade_submission`. Additive only. No DROP.
- One assignment per lesson, written by the academy's teachers. Learners hand in plain text (up to 5000 characters), only if enrolled, and can replace it until it is marked.
- Teachers mark with a whole-number score up to the assignment's total plus feedback (audited as `assignment.graded`). Marked work is locked for the learner.
- Learners read only their own submission; teachers see names as first names only.

## Migration 20: certificates
`20261111000020_certificates.sql` adds `certificates`, `certificate_status`, `claim_certificate`, `verify_certificate` and `revoke_certificate`. Additive only. No DROP.
- Earned when the learner is enrolled, has completed every lesson and passed every quiz in the course. Assignments do not block it.
- Name, course and academy are copied at issue time. The learner needs a full name on their profile first.
- `verify_certificate(code)` is callable without signing in and returns only name, course, academy and date. The 12-character code comes from a random UUID.
- Academy owners/admins and super admins can withdraw a certificate with a reason (audited). A withdrawn code stops verifying and is not re-issued.

## Migration 21: lesson notes
`20261112000021_lesson_notes.sql` adds `lesson_notes`. Additive only. One private plain-text note per learner per lesson (up to 5000 characters). Only the author can read it, not even the academy's teachers, and only for lessons they can open.

## Migration 22: quiz gate
`20261113000022_quiz_gate.sql` replaces `complete_lesson` in place (same signature, grants kept). A lesson that has a quiz can be marked complete only after the learner has passed that quiz; lessons without a quiz, and lessons already completed, are unaffected. No table changes, no DROP.

## Migration 23: free books open for reading
`20261114000023_free_books_open_reading.sql` replaces `can_access_resource` in place (same signature, grants kept) and adds the storage policy `resources_private_read_free` (role `anon`). No DROP, no data deleted. Run once, after migration 22.
- A visitor who is not signed in may now **view** a book whose access tier is `free`. The legal gate still runs first (approved record with evidence, not expired, online view granted, published, academy active).
- Unchanged: **download** needs a signed-in account; premium and academy books need an account with the right entitlement or membership; the `review` purpose is staff only.
- The storage policy asks the same function, so for the anonymous role it only ever opens the file of a free, published, view-permitted book.
- Until it is applied the site still works: a visitor who is not signed in is shown the sign-in notice instead of the reader.

## Migration 24: registration details on the profile
`20261115000024_profile_registration_details.sql` adds three nullable columns to `public.profiles` (`gender` male/female, `country` two-letter code, `study_level` new/I-IV/unsure), replaces `handle_new_user()` in place so new sign-ups fill them from the sign-up form, and backfills `country` and `study_level` for accounts that already exist. No DROP, no data deleted. Run once, after migration 23.
- Gender is asked on the sign-up form from now on. Accounts made before it was asked have none until the student adds it on **My account**; the backfill never invents it.
- A super admin already reads every profile (`profiles_select`), so there is no policy change. The new **Admin > Students** page lists who registered, with counts by gender.
- Email address and WhatsApp number are deliberately not copied; they stay in the auth account.
- The trigger turns an unexpected value into NULL rather than raising, so a malformed sign-up request can never be rejected by this table.
- Until it is applied the site still works: sign-up and My account load as before, and Admin > Students shows a notice saying the migration has not been run.

## Migration 25: the academy platform (white-label storefront, admissions, students, plans and billing)
`20261116000025_academy_platform.sql` turns an academy into a product the platform sells by subscription. It is additive: new columns, new tables, new functions, one storage bucket. It replaces `academies_guard`, `is_enrolled` and `enroll_in_course` in place (same signatures, grants kept; the guard keeps the resubmit exception from migration 11). No DROP, no data deleted. Run once, after migration 24.
- **Branding and white-label.** `academies` gains tagline, welcome message, logo, cover, brand and accent colour, contact and social links, city, country, `admissions_open` and `hide_platform_brand`. Images live in the public bucket `academy-assets` (2 MB, png/jpeg/webp), writable only by that academy's staff under their own folder. `academy_storefront(slug)` is the one public read for an approved academy.
- **Plans and subscriptions.** `academy_plans` (Starter, Growth, Scale, **placeholder prices: set the real ones in Admin > Academy plans**), one `academy_subscriptions` row per academy (a 14-day trial starts when it is approved), and `academy_invoices` with manual payment proof reviewed by a platform administrator, the same way student payments are. The billing state (trial, active, grace, lapsed) is worked out from dates; there is no scheduled job. Only a **lapsed** academy stops taking new students: existing students keep learning.
- **Plan limits.** Courses and teachers are hard limits (error 53400, "Upgrade your plan"); students are not capped. White-labelling is a plan feature. A platform administrator is never limited.
- **Students belong to the academy.** Enrolling in a course makes you one of its students (also back-filled for existing enrolments). A suspended or removed student cannot open the academy's courses; reinstating restores everything. `memberships.phone` holds the number a student gave the academy.
- **Fees and admission.** Courses gain `enrollment_mode` (open / admission), `fee_paisa`, `fee_period`, `starts_on` and `seats`. A course with a fee must be by admission. The fee is information: the academy collects it from the student itself, the platform never takes a cut. `submit_admission`, `withdraw_admission` and `decide_admission` run the application; approving enrols the student and a full course refuses.
- **Announcements** to the whole academy (owner/admin) or one course (any teacher of it); students read the ones that are theirs.
- **Dashboard functions** for staff (`academy_overview`, `academy_course_stats`, `academy_students`, `academy_activity`, `academy_billing`) and for platform administrators (`platform_overview`, `platform_academies`, the all-academies form of `academy_activity`).
- Until it is applied the site still works: the new dashboard pages show a notice saying the migration has not been run.
- Check that it ran:
```sql
select (select count(*) from public.academy_plans) as plans, (select count(*) from public.academy_subscriptions) as subscriptions;
-- 3 | one per academy
```

## Migration 26: smart admission (guided application with a WhatsApp check)
`20261116000026_smart_admission.sql` replaces the one-box "apply" form with a guided application: WhatsApp number check, student details, course and timing, review. Run once, **after migration 25**. It adds two tables, two columns and four functions, and **replaces one function** (`submit_admission`): the old five-argument form is dropped and recreated with an optional sixth argument, so existing five-argument calls keep working. No data is deleted.
- **WhatsApp check.** `phone_verifications` holds one-time codes; the database never sees a code, only a keyed hash the server makes (a plain hash of a six-digit code would be guessable). A person gets 1 code a minute and 5 an hour; a code lasts 10 minutes and allows 5 tries. `verified_phones` lists the numbers a person has proved they own; nobody can write to it directly, a number only becomes verified by passing `check_phone_verification`. Both tables have row level security with no client write policy.
- **Details.** `admissions.details` keeps the extra answers (father's name, gender, date of birth, country, city, language, class days, preferred time, profession, fee understanding), cleaned and size-limited by `clean_admission_details`. `admissions.whatsapp_verified` is true when the number on the application is one the person verified.
- **What the server needs for the code to be sent.** The WhatsApp Cloud API: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_OTP_TEMPLATE` (an approved Meta authentication template), optional `WHATSAPP_OTP_LANG`, and `PHONE_VERIFY_SECRET` for the keyed hash. Until these are set the wizard skips the check and the application shows "not verified"; nothing breaks.
- Until it is applied the application still goes through, but without the extra answers (the server retries with the original five arguments), and the WhatsApp check cannot run. Apply it before you rely on the guided form.
- Check that it ran:
```sql
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('phone_verifications', 'verified_phones')) as tables,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'admissions' and column_name in ('details', 'whatsapp_verified')) as columns;
-- 2 | 2
```

## Migration 27: is this academy address taken?
`20261116000027_academy_slug_check.sql` adds one read-only function, `academy_slug_taken(slug)`, so the academy sign-up form can say "that address is taken" **before** the account is created (before this, a person could confirm their email and only then learn the address was gone). It answers yes or no and nothing else, which anyone could already learn by trying the link. No table, policy or data changes. Run once, after migration 26.
- Until it is applied the form still works; it just cannot warn early.
- Check that it ran:
```sql
select public.academy_slug_taken('this-address-does-not-exist-123');
-- false
```

## Migration 28: academy registration answers
`20261117000028_academy_profile.sql` adds twelve nullable columns to `academies` for what the upgraded sign-up form asks: `academy_type`, `subjects`, `board`, `audience`, `teaching_modes`, `languages`, `established_year`, `student_range`, `teacher_range`, `owner_role`, `referral_source` and `terms_accepted_at`. Each holds short fixed codes, checked by a constraint as well as in the app. Nothing existing changes: no policy, no function, no trigger, and older academies simply have empty answers. Run once, after migration 27.
- Until it is applied, registration still works: the extra answers are skipped and only the basics (name, address, contact details) are saved. The admin review page and the storefront show the answers only when they exist.
- The one-line description from the form goes into the existing `description` column.
- `owner_role`, `referral_source` and `terms_accepted_at` are for the academy and the platform team only; the storefront never shows them.
- It also adds one function, `set_owner_phone(academy, phone)`. The owner's private WhatsApp number is saved on the owner's own `memberships.phone` row through it, never in an `academies` column, because anyone can read every column of an active academy row. The number is copied to the public `contact_whatsapp` column only if the owner ticks "show my WhatsApp number". Only the academy's owner can call it, and the platform team and the academy's admins can read the number.
- Check that it ran:
```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'academies' and column_name in ('academy_type', 'subjects', 'board', 'terms_accepted_at');
-- four rows
```

## Migration 29: the student "Your background" answers
`20261117000029_student_background.sql` adds eleven nullable columns to `profiles` for the optional questions on the student sign-up form and the account page: `education_level`, `occupation`, `islamic_education`, `study_goal`, `interests`, `study_modes`, `study_languages`, `availability`, `age_group`, `city` and `referral_source`. Each holds short fixed codes, checked by a constraint as well as in the app. Age is a band (under 18, 18 to 24 and so on), never a date of birth. Run once, after migration 28.
- It replaces the sign-up trigger `handle_new_user` with migration 24's version plus the new answers, and adds two helpers: `pick_codes` (keeps the allowed items of a list) and `apply_student_details` (nobody can call it from the API). The new part runs in its own block, so a bad answer can never stop an account being created: an unexpected value just becomes empty.
- No policy changes. A student reads and edits only their own row, and platform administrators read every row. An academy's student list never shows these answers.
- It copies answers onto accounts that signed up after the app was updated but before this ran, only where the profile has none yet.
- Until it is applied, sign-up still works (the answers wait in the account's metadata, and the trigger copies them when this runs), the "Your background" card on My account is hidden, and the admin students page shows the plain table.
- The lists live in `src/lib/auth/student-profile.ts`. `tests/db/student-background.test.ts` signs up one account for every code on every list, so the app and the database cannot drift apart.
- Check that it ran:
```sql
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'profiles' and column_name in ('education_level', 'interests', 'age_group', 'city');
-- four rows
```

## Migration 30: publishing no longer needs an approved permission
`20261118000030_remove_distribution_permission_gate.sql` removes the rule that a book could only be published, listed, read or downloaded while it had an approved distribution permission. Publishing a book is now the only switch. It drops the publish guard trigger and function and `resource_permission_valid()`, rewords `resources_insert_guard()` (academy staff still create resources as drafts), and loosens `resource_legally_allows()` and the `resources_read` policy. The `copyright_permissions` table stays as an optional record (owner, source, licence, attribution). The access tiers (free, premium, academy) in `can_access_resource` are unchanged. No row is touched. Run once, after migration 29.
- Check that it ran:
```sql
select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('resources_publish_guard', 'resource_permission_valid');
-- 0
```

## Migrations 31 to 37: the academy toolkit (run together)
Seven migrations that turn the academy dashboard into a working school office: helpers with limited access, classes and attendance, fees, notifications, branding and web addresses, and the older features brought under the same helper rules. They are also pasted as one file, `supabase/combined-migrations-31-37.sql`, in the right order. Run it **once**, after migration 30, in the Supabase SQL editor. The order matters (36 needs 31 to 35, 37 needs 35). Everything is additive apart from functions replaced in place; no table is dropped and no row is deleted. Until it is applied every new page shows a "needs a database update" notice instead of failing.
- Check that all seven ran (one row, every number must match):
```sql
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'memberships' and column_name in ('scopes', 'staff_title')) as m31_columns,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('academy_batches', 'batch_students', 'class_sessions', 'class_attendance')) as m32_tables,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('fee_settings', 'student_fees', 'fee_payments')) as m33_tables,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('notification_prefs', 'notifications', 'email_outbox')) as m34_tables,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('certificate_designs', 'academy_domains')) as m35_tables,
  (select count(*) from information_schema.columns where table_schema = 'public' and ((table_name = 'academy_plans' and column_name = 'custom_domain') or (table_name = 'academies' and column_name = 'app_short_name'))) as m35_columns,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'student_preregistrations') as m36_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'academy_storefront' and pg_get_functiondef(p.oid) like '%app_short_name%') as m37_function;
-- 2 | 4 | 3 | 3 | 2 | 2 | 1 | 1
```
`tests/db/` runs these exact files against a throwaway database, and the combined file was run the same way (migrations 1 to 30, then the combined file) with the check above returning the numbers shown.

### Migration 31: helpers with limited access
`20261119000031_staff_scopes.sql` adds `memberships.scopes` and `memberships.staff_title`. A full administrator has no scopes (exactly as before). A limited helper holds a short list from `students`, `admissions`, `classes`, `fees`, `announcements`. `is_academy_staff()` now means owner or **full** administrator, so a limited helper cannot reach billing, branding, courses or anything built before this; that is the safe default. New `has_scope(academy, scope)` is the check the newer areas use, and `my_academy_access(academy)` tells the app what the signed-in person may open.

### Migration 32: classes and attendance
`20261119000032_classroom.sql` adds batches (a group taught together), the timetable of class sessions with a live-class link, and attendance: `academy_batches`, `batch_students`, `class_sessions`, `class_attendance`. We do not host video: the academy pastes a Zoom, Meet or Jitsi link (https only) and students open it from their dashboard. The owner, full administrators and helpers with the `classes` scope run everything; a teacher assigned to a batch runs that batch's sessions and attendance but cannot change who is in it; a student sees only their own batches, sessions and attendance. Clients can only read; changes go through `save_batch`, `schedule_sessions`, `mark_attendance` and similar functions that explain a refusal in plain words.

### Migration 33: the fee ledger
`20261119000033_fees.sql` adds `fee_settings`, `student_fees` and `fee_payments`. An academy charges one student or a whole batch (one fee or instalments), records what it collects, and lets students send proof of a bank or wallet transfer for approval. Every approved payment gets a receipt number from the academy's own prefix. Money is whole paisa. Students pay the academy directly (bank, JazzCash, Easypaisa, cash); **the platform never holds student fees**. The owner, full administrators and helpers with the `fees` scope run the ledger; a student sees only their own fees. `local_today()` fixes "today" to Pakistan time for due dates.

### Migration 34: notifications and email
`20261119000034_notifications.sql` adds `notifications` (the in-app inbox), `notification_prefs` and `email_outbox`, plus triggers that write a notification when an announcement is posted, a student is added to a batch, a class is cancelled, a fee is raised, a payment is decided or an admission is decided. Email is queued only for people who have not switched it off. Messages carry a kind and parameters so the app shows them in English, Urdu or Arabic. Reminder jobs (`queue_class_reminders`, `queue_fee_reminders`, `prune_notifications`) can only be run with the service key.
- **What the server needs for email to actually go out:** `RESEND_API_KEY`, `EMAIL_FROM`, `SUPABASE_SECRET_KEY`, and `CRON_SECRET` (at least 16 characters) with a scheduler calling the cron route (add `?prune=1` once a day; send `Authorization: Bearer <CRON_SECRET>`). On Cloudflare the scheduler is the Worker itself: `cloudflare/worker.ts` is the Worker's entry point and has a `scheduled` handler, and `wrangler.jsonc` lists two timers, `17 * * * *` (hourly: queue class and fee reminders, send waiting email) and `43 3 * * *` (daily: the same plus the tidy-up from `?prune=1`). Only `CRON_SECRET` has to be set as a Worker secret for the timers to work. Without these the inbox still works and emails simply wait in the queue.
- **Staff alert (no migration):** when a request is saved, `src/app/[locale]/trial-actions.ts` also emails the staff straight away (`src/modules/notifications/request-alert.ts`) to the public contact address and any `ENQUIRY_ALERT_EMAILS`. The email's reply-to is the visitor, and it links to the Requests page. A failure to send is only logged and never changes what the visitor sees.

### Migration 35: branding, own web address, syllabus templates
`20261119000035_branding_domains_templates.sql`: (1) `academy_plans.custom_domain` (on for Growth and Scale, off for Starter; the platform admin can change it); (2) `academies.app_short_name`, the home-screen name for the installable app; (3) `certificate_designs` and `certificate_print()` for branded certificates; (4) `academy_domains` and the functions `set_custom_domain`, `remove_custom_domain`, `record_domain_state` (service key or platform admin only), `resolve_domain` and `academy_domain`, which the web server uses to turn an address into an academy; (5) `create_course_from_outline()` which makes a draft course with modules and lessons in one step (the template text lives in the app). Hostnames with two-letter endings such as `.pk` are accepted.
- **What the server needs for own web addresses to go live:** Cloudflare for SaaS (`CF_API_TOKEN`, `CF_ZONE_ID`, `CUSTOM_DOMAIN_TARGET`, a fallback origin and a `*/*` Workers route). Until then the platform admin can switch an address's state by hand on the academy's admin page.

### Migration 36: helper rules for the older features, and student import
`20261119000036_staff_roles_retrofit.sql` teaches the older features the helper rules: the student list and suspending students need the `students` scope, applications need `admissions`, announcements need `announcements`, and the dashboard numbers and activity feed show only what a helper's scope covers. Invitations can carry the helper's permissions and title (`invite_to_academy`, `set_staff_access`, `academy_team`). It adds the spreadsheet student import: people not yet signed up are kept in `student_preregistrations` by email and are enrolled, and put in their batch, the first time they sign in with that confirmed address (`import_students`, `claim_student_preregistrations`, `cancel_preregistration`). Nothing changes for the owner or a full administrator.

### Migration 37: the app name on the public page
`20261119000037_storefront_app_name.sql` replaces `academy_storefront()` so the public page and the installable-app manifest can read `app_short_name`. Safe to run twice; needs migration 35.

## Phase 2: grow the academy (run one at a time, after migrations 31 to 37)
Each migration below is its own file in `supabase/migrations/`. Paste them in number order. Until one is applied, its pages show a "needs a database update" notice instead of failing.

To save pasting seven times, migrations 38 to 44 are also joined into one file, `supabase/combined-migrations-38-44.sql`, in the right order. Run it **once**, after migrations 1 to 37 (including `combined-migrations-31-37.sql`), in the Supabase SQL editor. The order matters (39 needs 38, 40 needs 39, 43 needs 33, 44 needs 25, 32, 33 and 42); the editor runs the paste as one request, so a failure should leave nothing half-applied. Then run the check query of each migration below. The poster maker (Share > Make a poster) needs no migration: it draws the picture in the browser and stores nothing.

### Migration 38: report cards
`20261120000038_report_cards.sql` adds terms with a pass mark, tests per subject, marks per student, and a teacher's remark with a conduct grade: `report_terms`, `report_assessments`, `report_marks`, `report_remarks`. Staff with the `classes` scope run it; the clients only read, and changes go through functions (`save_report_term`, `save_assessment`, `save_marks`, `save_report_remark`, `set_report_term_published`, and others). A student never reads the tables: `my_report_cards()` returns only their own cards, and only for published terms. An absent student scores zero; a student not marked yet is left out of the total rather than counted as zero. Grades use fixed bands (A+ 90, A 80, B 70, C 60, D 50, E 40, F below). Attendance on the card counts held sessions inside the term dates. While a term is published its tests are locked but marks can still be corrected. Publishing tells every student with marks once and queues their email. It also widens `notifications_kind_check` to allow the `report_card` kind.
- Check it ran (one row, expect `4 | 1 | 1`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('report_terms', 'report_assessments', 'report_marks', 'report_remarks')) as m38_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'my_report_cards') as m38_student_function,
  (select count(*) from pg_constraint where conname = 'notifications_kind_check' and pg_get_constraintdef(oid) like '%report_card%') as m38_notice_kind;
-- 4 | 1 | 1
```

### Migration 39: parent view
`20261120000039_parent_view.sql` lets a parent follow their child: attendance, fees and published report cards, read only. It adds the plan flag `academy_plans.parent_view` (on for Growth and Scale, off for Starter; change it per plan in Admin > Academy plans), the table `parent_links`, and `parent_claim_attempts` (a count of wrong codes, used to slow guessing). Staff with the `students` scope make an 8-character one-time code for a student (`create_parent_link`, at most 4 live links per student, valid 14 days); the parent signs in at `/parent` and enters it (`claim_parent_link`; 8 wrong codes in an hour locks the parent out for an hour). A parent never reads a table: `my_children()`, `parent_child_attendance`, `parent_child_fees` and `parent_child_report_cards` each check that the link is active, the academy's plan still includes the parent view and the student is still active, so access stops at once when any of those change. Staff or the parent can end a link (`revoke_parent_link`). Every step is written to the audit log (`parent.code_created`, `parent.linked`, `parent.link_ended`).
- Check it ran (one row, expect `1 | 2 | 1 | 1`):
```sql
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'academy_plans' and column_name = 'parent_view') as m39_plan_flag,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('parent_links', 'parent_claim_attempts')) as m39_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'claim_parent_link') as m39_claim,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'parent_child_report_cards') as m39_cards;
-- 1 | 2 | 1 | 1
```

### Migration 40: Hifz diary
`20261120000040_hifz_diary.sql` (needs migration 39) lets a teacher record, for each student and each day, the three parts of a hifz class: sabaq (the new lesson), sabqi (recent revision) and manzil (older revision). Each entry holds what was recited, the number of lines, how it went (excellent, good, fair, weak), the number of mistakes and an optional note; saving the same student, day and part again replaces it. Staff with the `classes` scope write and read everything (`save_hifz_entry`, `delete_hifz_entry`, `hifz_overview`, `hifz_diary`) at Academy > Hifz diary. A student reads only their own diary (`my_hifz`, shown at `/learn/hifz`); a linked parent reads their child's under the same checks as attendance and fees (`parent_child_hifz`: active link, plan includes the parent view, student still active). Entries can be dated up to a year back and never in the future.
- Check it ran (one row, expect `1 | 6`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'hifz_entries') as m40_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('save_hifz_entry', 'delete_hifz_entry', 'hifz_overview', 'hifz_diary', 'my_hifz', 'parent_child_hifz')) as m40_functions;
-- 1 | 6
```

### Migration 41: recitation
`20261120000041_recitation.sql` (standalone, but it needs Supabase's `storage` schema, which every project has) lets a student record themselves reciting in the browser and send the recording to their teacher, who listens, chooses how it went (excellent, good, fair, weak) and writes feedback. Recordings are files in a new private bucket, `recitations`, at `<academy id>/<student id>/<file>` (8 MB each, 10 minutes at most); the table `recitations` holds what each one is and the teacher's reply. A student may have 3 recordings waiting for feedback and 100 stored per academy. Only the student and the academy's `classes`-scope staff can hear a recording, and either may delete it (`submit_recitation`, `review_recitation`, `delete_recitation`, `recitation_inbox`, `my_recitations`). Staff are told when a recording arrives (`recitation_new`); the student is told, and emailed, the first time their recording is answered (`recitation_reviewed`). Students use `/learn/recitations`; staff use Academy > Recitations. Recordings count against the project's Storage quota.
- Check it ran (one row, expect `1 | 5 | 1`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'recitations') as m41_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('submit_recitation', 'review_recitation', 'delete_recitation', 'recitation_inbox', 'my_recitations')) as m41_functions,
  (select count(*) from storage.buckets where id = 'recitations') as m41_bucket;
-- 1 | 5 | 1
```

### Migration 42: visitor questions and student reviews
`20261120000042_enquiries_reviews.sql` (standalone) adds two things to an academy's public page. **Questions:** anyone, signed in or not, can send a question from the page (name, a phone or email, the question, optionally which course). It lands in Academy > Questions with WhatsApp, phone and email buttons; staff with the `admissions` scope mark it answered, add a note, or delete it, and are told when one arrives (`enquiry_new`). The database limits abuse: 30 questions an hour per academy, 3 a day per phone number or email, 1000 kept per academy; the page adds a hidden trap field and a 3 second minimum fill time against robots. **Reviews:** an active student of at least 7 days may write one review (1 to 5 stars, 10 to 600 characters) of their academy and change or delete it later. The page shows the first name only. The owner and full administrators reply, or hide a review with a written reason the student can read; hidden reviews are not counted in the average. The academy is told of a new review once (`review_new`). Tables `enquiries` and `academy_reviews`; functions `submit_enquiry`, `enquiry_inbox`, `handle_enquiry`, `delete_enquiry`, `my_review_state`, `submit_review`, `delete_my_review`, `review_inbox`, `reply_to_review`, `set_review_hidden`, `public_reviews`. Students write at `/learn/review`; staff use Academy > Questions and Academy > Reviews. Until it is applied the public page shows neither the question form nor reviews.
- Phone numbers and emails of visitors are kept until staff delete them: there is no automatic clean-up.
- The average is shown as text and stars only. No star rating is written into the page's search-engine markup.
- Check it ran (one row, expect `2 | 11 | 1`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('enquiries', 'academy_reviews')) as m42_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('submit_enquiry', 'enquiry_inbox', 'handle_enquiry', 'delete_enquiry', 'my_review_state', 'submit_review', 'delete_my_review', 'review_inbox', 'reply_to_review', 'set_review_hidden', 'public_reviews')) as m42_functions,
  (select count(*) from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%enquiry_new%' and pg_get_constraintdef(c.oid) like '%review_new%') as m42_notice_kinds;
-- 2 | 11 | 1
```

### Migration 43: discount codes
`20261120000043_discount_codes.sql` (needs migration 33, the fees model) lets an academy make codes such as SIBLING10. Staff with the `fees` scope make, turn off, turn on and delete codes at Academy > Fees > Discount codes. A code takes a percentage (1 to 99) or a fixed amount in rupees off a fee; it can be limited to one course, given a last day, or limited to a number of students. A student types the code under their fee on My fees. The discount applies to every instalment of that fee at once, and the new amounts show straight away. The platform still takes no money: the student pays the academy as before, now a smaller amount.
- Rules the database enforces: one use per student per code; a fee is never made free (Rs 1 always stays on each instalment); a percentage is rounded per instalment, a fixed amount is shared across instalments in proportion with the last instalment taking the remainder; a code cannot be added to a fee that already has a discount or a payment sent or approved; a code made for one course only works on fees charged for that course. A cancelled fee gives its use back. A used code cannot be deleted (turn it off instead). Up to 200 codes per academy. Unknown, turned-off, ended and fully-used codes all show the same message, so a code cannot be guessed from the reply.
- Each use is recorded (who, which code, how much) and written to the activity log (`coupon.created`, `coupon.on`, `coupon.off`, `coupon.deleted`, `coupon.redeemed`).
- Tables `coupons` and `coupon_redemptions`; functions `create_coupon`, `set_coupon_active`, `delete_coupon`, `coupon_list`, `coupon_uses`, `coupons_open`, `redeem_coupon`. Students see the box on My fees only when their academy has a code that works.
- Code guessing is not rate-limited. A signed-in student with an open fee could try codes one after another; every miss gives the same message and a code can be turned off at any time.
- Check it ran (one row, expect `2 | 7`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('coupons', 'coupon_redemptions')) as m43_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('create_coupon', 'set_coupon_active', 'delete_coupon', 'coupon_list', 'coupon_uses', 'coupons_open', 'redeem_coupon')) as m43_functions;
-- 2 | 7
```

### Migration 44: academy insights
`20261120000044_academy_insights.sql` (needs migrations 25, 32, 33 and 42) adds one read-only function, `academy_insights(academy, weeks)`, behind the Insights page at Academy > Insights. It changes no table and no data. Only the owner and full administrators can open it (helpers with limited scopes never see the page, because it names students and shows fee totals).
- What it shows: students now and enrolments, applications and questions per week for the last 12 weeks; class attendance per week and per batch (present and late against all marks that were not excused; the batch list covers the last 8 weeks, lowest first); applications of the last 90 days split by where they stand, with the typical time to a decision; applications and questions waiting more than 3 days; fees collected in the last 30 days against the 30 before, and what is overdue; the average of reviews that are shown.
- "Students to check on" are students absent from at least 3 of their last 5 marked classes in a batch within the last 8 weeks. A student with fewer than 3 marked classes is not listed.
- Weeks start on Monday and follow Pakistan time. The current week is drawn lighter and labelled "so far".
- What it cannot show: visitors to the public page and sign-up rates. The platform does not record page visits, and the page says so rather than invent a figure.
- Check it ran (one row, expect `1`):
```sql
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'academy_insights') as m44_functions;
-- 1
```

## Phase 3: the class library and online payments (run one at a time, after migration 44)

### Migration 45: class library
`20261121000045_class_library.sql` (needs migrations 25, 31 and 41) gives each academy a private library of books, notes, worksheets, slides and audio that its own students can open. Files live in a new private bucket, `academy-library`, at `<academy id>/<file>` (50 MB each: PDF, Word, PowerPoint, PNG, JPEG, WebP, MP3, M4A, OGG); the table `academy_files` holds what each one is. Staff with the `classes` scope add, change and delete files (`add_academy_file`, `update_academy_file`, `delete_academy_file`, `academy_library`, `academy_storage`) at Academy > Library. A file is for every student of the academy or for the students enrolled in one course, and can be hidden. Students open them from `/learn/library` (`my_library`); the storage policy (`academy_library_can_read`) applies the same rule, so a pasted link does not work for someone who may not read the file. Links last one hour.
- Plan allowance: `academy_plans.storage_mb` (new column; starter 1024, growth 10240, scale 51200 as placeholders; edit them at Admin > Academy plans). The allowance counts library files and student recordings together. Upload is refused when the plan is full or the subscription has lapsed, both in the storage policy and in `add_academy_file`.
- Copyright: the uploader must tick that the academy has the right to share the file; the time is stored in `rights_confirmed_at`. Every add, change and delete is written to the audit log (`library.added`, `library.updated`, `library.deleted`).
- Limits: 2000 files per academy. A course that still has files cannot be deleted (clear its files first), so a file never becomes visible to everyone by accident.
- Parents have no library access. Teachers can read what is shared with students but have no page of their own for it yet.
- Check it ran (one row, expect `1 | 6 | 1 | 1`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'academy_files') as m45_table,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('add_academy_file', 'update_academy_file', 'delete_academy_file', 'academy_library', 'my_library', 'academy_storage')) as m45_functions,
  (select count(*) from storage.buckets where id = 'academy-library') as m45_bucket,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'academy_plans' and column_name = 'storage_mb') as m45_plan_column;
-- 1 | 6 | 1 | 1
```

### Migration 46: online payments
`20261122000046_online_payments.sql` (needs migration 33) lets a student pay a fee through a payment gateway instead of sending a screenshot. The money goes from the student straight to the academy's own gateway account; the platform never holds it and takes no cut. When the gateway confirms, an approved payment is added to the ledger with a receipt number and the student is told, exactly as if the academy had approved a proof. No card number, wallet PIN or bank login is sent to or stored by this platform.
- Tables (none readable by browsers except where noted): `academy_gateways` (one row per academy: provider, on/off, mode, merchant reference and the webhook signing secret, which is never readable by a browser or shown on any page); `payment_intents` (one row per attempt: students read their own, fee staff read the academy's); `payment_events` (every gateway message by its event ID, so a repeated message is applied once). `fee_payments.source` now also allows `gateway`.
- Functions: `get_gateway`, `save_gateway` (the owner or a platform admin only, because it decides where fees are collected), `online_payment_status`, `start_online_payment` (the database works out the amount; the browser never chooses the price or the destination; at most 10 attempts per student per hour, and never more than what is still owed after approved and waiting payments), `list_payment_intents`, `resolve_payment_review`, plus two that only the server key can run: `mark_intent_redirected` and `apply_gateway_event`.
- Outcomes of a gateway message: `paid` (a gateway payment with a receipt is added), `failed`, `refunded` (the payment is voided), `duplicate` and `already_applied` (nothing changes), `unknown_intent`, `provider_mismatch`, `ignored`, and `review` or `amount_mismatch` (the money arrived but does not fit: the fee was cancelled, was paid by cash meanwhile, or the amount differs). Nothing is guessed in those cases; the attempt waits at Academy > Fees > Online payments and the fee staff are told.
- Only a practice gateway (`sandbox`) is built. It moves no real money. Its payments still go in the real ledger, noted as test payments; staff can void them. A real gateway (JazzCash, Easypaisa, a card processor) needs a merchant account of the academy's own and that gateway's official documentation; its provider name is added to the `academy_gateways.provider` check when its adapter ships.
- Check it ran (one row, expect `3 | 8 | 1`):
```sql
select
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('academy_gateways', 'payment_intents', 'payment_events')) as m46_tables,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('get_gateway', 'save_gateway', 'online_payment_status', 'start_online_payment', 'mark_intent_redirected', 'apply_gateway_event', 'list_payment_intents', 'resolve_payment_review')) as m46_functions,
  (select count(*) from pg_constraint where conname = 'fee_payments_source_check' and pg_get_constraintdef(oid) like '%gateway%') as m46_source;
-- 3 | 8 | 1
```
- Needs on the server for the app side (see PROJECT_ARCHITECTURE.md, Online payments): `SUPABASE_SECRET_KEY` (the webhook and the practice checkout read the signing secret with it) and, for the practice gateway on a deployed site, `PAYMENTS_SANDBOX=1`.

### Migration 47: payment attempt clean-up
`20261122000047_payment_housekeeping.sql` (needs migration 46) adds one function, `tidy_payment_attempts()`, that only the server key can run. The daily job calls it (`GET /api/jobs/notifications?prune=1`, see PROJECT_ARCHITECTURE.md). It changes no table and no policy, and it is safe to run twice.
- Attempts still `created` or `redirected` after 3 days become `expired` (a late gateway message is still accepted for them, so a student who paid late keeps their receipt).
- `failed` or `expired` attempts that never produced a payment are deleted at 90 days. Logged gateway messages are deleted at 180 days, unless their attempt is still in `review`.
- Never touched: attempts that are `paid`, `review`, `resolved` or `refunded`, and any attempt linked to a payment.
- Check it ran (one row, expect `1 | 1`; the second number is 1 only if the service role may run it and no browser role may):
```sql
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'tidy_payment_attempts') as m47_function,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'tidy_payment_attempts'
      and has_function_privilege('service_role', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')) as m47_locked_down;
-- 1 | 1
```

## Phase 5: books and notes kept on another site (after migration 47)

### Migration 48: external links
`supabase/migrations/20261201000048_external_links.sql`, also as `supabase/combined-migrations-48.sql` (one file to paste in the SQL editor). Lets the platform admin keep a book's main file on Google Drive (or Docs, Dropbox, OneDrive, the Internet Archive, any direct PDF or audio link) instead of uploading it, and lets an academy add a link to its class library. Nothing is removed or rewritten; uploads work exactly as before.
- **Platform library.** `resources.has_external_file` (public flag, default false) says "the file is a link". The address itself is in a separate table, `resource_links`, readable only by a platform administrator, because `resources` rows of published books are readable by everyone. The flag cannot be set or cleared directly: a guard trigger refuses it unless the write comes from the functions below. A check constraint stops a resource holding both an upload and a link.
- **Functions.** `set_resource_link` (platform admin only; returns the path of an uploaded file it replaced so the app can delete it), `clear_resource_link` (platform admin only; unpublishes a published book left with no file, or swaps the link for a new upload in one step), `resource_link_for(resource, purpose)` (returns the address only when `can_access_resource` says yes, so a premium or academy book shows its address only to people allowed to read it), `is_external_link` (the address rules: https only, no sign-in details, port or spaces, a real host with a dot, at most 2000 characters). Every change is written to `audit_logs` with the host only.
- **Class library.** `academy_files` gains `external_url`; `file_path`, `mime_type` and `size_bytes` may now be empty for a link row, and a check requires either the stored-file trio or the address, never both. New `add_academy_link` (same staff scope, rights confirmation, 2000-item limit and "plan has a class library" rule as an upload; uses none of the storage allowance). `academy_library`, `my_library` and `academy_storage` are replaced to return the address (`external_url`, last column) and `can_link`.
- **Before the migration is run** the site carries on as it does today: the app asks the database once whether the flag exists and, if not, never asks for it, shows no link forms and treats nothing as a link.
- **Honest limit.** A link is only an address. A Drive file shared with "Anyone with the link" can be opened by anyone who has it, and no rule here can expire or revoke that. Premium and academy gating only decides who is shown the address.
- Check it ran (one row, expect `1 | 1 | 1 | 5 | t`):
```sql
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'resources' and column_name = 'has_external_file') as m48_flag,
  (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'resource_links') as m48_links_table,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'academy_files' and column_name = 'external_url') as m48_academy_url,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('is_external_link', 'set_resource_link', 'clear_resource_link', 'resource_link_for', 'add_academy_link')) as m48_functions,
  not has_table_privilege('anon', 'public.resource_links', 'select') as m48_anon_cannot_read;
-- 1 | 1 | 1 | 5 | t
```

### Migration 55: confirmation email to the person who sent a request

- **What it adds.** One trigger on `public.enquiries` (`enquiries_confirmation`, function `queue_enquiry_confirmation`). When a free-trial, enrollment or contact-form request is saved with an email address, one row is queued in `email_outbox` (kind `enquiry_received`, no user, `expires_at` two days ahead) saying the request arrived. Staff are not emailed: they keep the in-app notice.
- **What it never copies.** Only the course, time zone, days and times lines, cleaned of links and address characters and cut to 100 characters each, plus a greeting that uses the name only when it looks like a plain name. The free-text note, the contact-form question, the phone number and the learner details are never put in the email, so the form cannot be used to send someone else's text from the academy's address.
- **Safe to fail.** The insert sits in its own exception block: if queueing the email ever fails, the request itself is still saved.
- **Sends only when email is set up.** Nothing leaves until `RESEND_API_KEY`, `EMAIL_FROM` and `SUPABASE_SECRET_KEY` are Worker secrets. A row older than two days is marked failed ("Too old to send") instead of sent, so switching email on later does not mail old requests.
- Paste file: `supabase/combined-migrations-55.sql`. Safe to run twice.

### Migration 56: send one request's confirmation straight away

- **What it adds.** One function, `public.claim_enquiry_confirmation(p_enquiry uuid)`. It claims only the `enquiry_received` row of that one request (still queued, due now), marks it `sending` and returns it in the same shape as `claim_emails`, so the existing sender and `finish_email` handle the rest (retry delays, "Too old to send", four tries).
- **Why.** The hourly job takes the oldest queued rows first, so a visitor's confirmation could wait behind older mail, and the first live one arrived 17 minutes late. The request now sends its own confirmation in the same moment (`sendEnquiryConfirmation` in `src/modules/notifications/mailer.ts`, called from `trial-actions.ts` after the staff alert). If that send does not deliver, the row stays queued and the ordinary queue run and the hourly job pick it up.
- **Who may run it.** Server only: execute is revoked from public, anon and authenticated and granted to `service_role`, because the function hands back an email address.
- **If it is not run yet.** The site works as before: the app treats the missing function as "nothing claimed" and the confirmation goes out with the next queue run.
- Paste file: `supabase/combined-migrations-56.sql`. Safe to run twice.

### Migration 57: Payoneer as a way to pay a fee

- **What it adds.** `payoneer` in the list of allowed payment methods: the table check `fee_payments_method_check` and the two functions that record a payment (`record_fee_payment`, for the academy) and submit one (`submit_fee_payment`, for a student). The functions are copied from migration 51 with that one word added; nothing else in them changes.
- **Why.** Most families paying a Pakistani academy from abroad pay by Payoneer or by international bank transfer, and the public FAQ now says so. Without this a family that paid by Payoneer had to choose "Other".
- **Who may run it.** The owner, in the Supabase SQL editor. No row is changed or deleted, and the functions keep the permissions they already have.
- **If it is not run yet.** The database refuses a payment marked `payoneer` ("Choose how you paid"). So run it BEFORE the website version that offers Payoneer goes live; until then the older site simply keeps offering "Other".
- Paste file: `supabase/combined-migrations-57.sql`. Safe to run twice.

### Migration 58: refer a family

- **What it adds.** Four tables (`referral_settings`, `referral_codes`, `referrals`, `referral_credits`, all locked, reached only through functions) and the functions behind the program: a student's own code (`my_referral_code`), the public request that carries a code (`submit_enquiry_with_referral`), the owner's switch and percentage (`save_referral_settings`, `referral_program`), the family's own lists (`my_referrals`, `my_referral_credits`), spending a credit (`use_referral_credit`) and the staff list and actions (`referral_list`, `decline_referral`, `link_referral_student`). Two triggers on `fee_payments` give the credits when the new family's first payment is approved.
- **Why.** Word of mouth is how most families find a Quran academy. The reward is a percentage off one month's fees for BOTH families (the referrer and the new family), so neither side is paid in cash and nothing is promised before a first fee is actually paid.
- **Who may run it.** The owner, in the Supabase SQL editor. No row is changed or deleted. The program is off for every academy until the owner switches it on in the new Referrals page; the owner or a full administrator chooses the percentage (5 to 50, default 20). Credits last 12 months.
- **Rules worth knowing.** A code that cannot be used (unknown, program off, the family itself, a family that already paid, a referrer who is no longer a student) never blocks the trial request. One family can be referred once. The reward is given once, on the first approved payment, whichever way it was recorded. A credit is spent on one fee that has no discount and no payment sent, is capped so a fee is never free, and comes back if that fee is cancelled. Families never see each other's names.
- **If it is not run yet.** The website keeps working; the Referrals pages show a short "not available yet" note and the trial form's optional code field is ignored.
- Paste file: `supabase/combined-migrations-58.sql`. Safe to run twice.

### Migration 59: the public website can ask whether referrals are on

- **What it adds.** One function, `site_referral_program()`, that anyone (signed in or not) may call. It answers `{"enabled": true, "percent": 20}` when the owner's own academy (the one marked `is_house`, while active) has the referral program on, and `{"enabled": false}` in every other case. No table, row or existing permission changes.
- **Why.** The public "Refer a family" page, its footer link and the optional code box on the free trial form must show only while the owner has switched the program on. Visitors are not signed in and the referral tables are locked, so the website cannot read the setting directly.
- **What it never shows.** The percentage is never returned while the program is off, and no code, name or count of any family is returned.
- **Who may run it.** The owner, in the Supabase SQL editor.
- **If it is not run yet.** The website keeps working: the "Refer a family" page and its footer link stay hidden, and the trial form's code box stays visible (the website cannot tell yet whether the program is off).
- Paste file: `supabase/combined-migrations-59.sql`. Safe to run twice.

### Migration 60: several students on one email address (a family)

- **What it adds.** A table `family_learners` (one row per family member added this way: whose email it is and how they are related) and four functions: `add_family_learner(...)` (staff with the students permission add a child, husband or wife, parent, brother or sister, or another family member as their own student), `students_sharing_email(academy, email)` (tells the Add a student form who already uses an email), `academy_family_learners(academy)` (lets the Students list show each person's relation and the family email) and a new version of `notify_users(...)` (mail meant for a family learner goes to the family's email, with the learner's first name in front of the subject). An internal helper `create_managed_learner(...)` is locked to the database itself.
- **Why.** A student is one sign-in account found by its email. Adding a second person on an email that already belonged to a student touched the first person's account, created nobody, and the dashboard still said the person had joined. Now the form asks "the same person, or someone else on this email?" and a different person becomes a separate student with their own enrolments, batches, attendance, fees and report cards.
- **What a family learner is.** A managed record: no password, no usable email of its own (the placeholder address ends in `.invalid` and can never receive mail) and blocked from signing in. The family's own account is unchanged. At most 12 per email in one academy; the same name twice on one email is refused. Each addition is written to the audit log.
- **What it does not do yet.** A family member cannot sign in, and the family account has no "who is learning?" switch. The academy runs their classes and fees; the family receives the emails.
- **Who may run it.** The owner, in the Supabase SQL editor. Nothing is deleted or changed in existing rows.
- **If it is not run yet.** Adding a student on a new email works as before. On an email already in use the form says family students need this update first, and the Students list is unchanged.
- Check that it ran:
```sql
select to_regclass('public.family_learners') is not null as table_exists,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('add_family_learner','students_sharing_email','academy_family_learners')) as functions;
-- true | 3
```
- Paste file: `supabase/combined-migrations-60.sql`. Safe to run twice.

### Migration 61: edit a student's details
- **What it adds.** One function, `update_student_details(academy, student, name, phone, gender, relation, family_email)`. The new **Edit student** page (three dots at the end of a row on the Students list) calls it. No table changes.
- **Who may use it.** The owner, platform admins and helpers with the students permission; anyone else is refused (42501). A student that is not in this academy is "not found".
- **What it may change.** For every student: the phone or WhatsApp number and brother or sister, both kept per academy on the membership (empty clears them). For a family student the academy added (migration 60): also the name, how they are related and the family's email address. The family email is checked like the Add form: at most 12 people on one address, and the same name cannot appear twice on the same address.
- **What it refuses.** A student who signed up with their own account keeps their own name and sign-in email, which belong to them across every academy: the function refuses to change them and the page shows them read-only.
- **Audit.** A `student.edited` row lists which fields changed (names only, never the values) and is written only when something actually changed.
- **If it is not run yet.** The Students list, the tags, Suspend, Reinstate and Remove all keep working. Saving on the Edit page says it needs this update first.
- Check that it ran:
```sql
select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'update_student_details') as function_exists;
-- true
```
- Paste file: `supabase/combined-migrations-61.sql`. Safe to run twice.

### Migration 62: a time zone for each person's notices and emails
- **What it adds.** One column, `notification_prefs.time_zone` (empty means "not chosen yet"), and one function, `set_notification_time_zone(zone)`. The new **Your time zone** card on the notifications page (and the "Change time zone" link in class emails) calls it.
- **Who may use it.** Any signed-in person, for their own row only. Signed-out callers are refused. The table itself still cannot be written directly.
- **What it refuses.** A name that is not a real time zone in the database's own list (for example a made-up name, a script or a 200-character string). An empty value clears the choice.
- **What it changes.** Class reminders and cancellations show the time in the person's own zone, with a line saying which zone it is, instead of one fixed zone. Until a person chooses, times are shown in UTC and labelled as UTC.
- **If it is not run yet.** Everything keeps working: class times are shown in the default zone, and saving a zone says it needs this update first.
- Check that it ran:
```sql
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notification_prefs' and column_name = 'time_zone') as column_exists,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'set_notification_time_zone') as function_exists;
-- true | true
```
- Paste file: `supabase/combined-migrations-62.sql`. Safe to run twice.

### Migration 63: add someone to the team directly, from a form
- **What it adds.** A `direct` flag on team invitations, and three functions: `add_team_member(academy, email, role, scopes, title)`, `claim_team_invites()` and a private helper that applies the membership. The **Add them now** form on the Team page calls the first; sign-in calls the second.
- **How it works.** If the email already belongs to a **confirmed** account, that person joins the team at once and any open invitation link for the same email and role is closed. Otherwise a place is held for 30 days, and the person joins by themselves the first time they sign in with that exact confirmed email address. A held place has no link: the token stored for it is the hash of a value nobody knows, so nothing can open it, and "Cancel" on the Team page removes it.
- **Who may use it.** The same people who may invite: the owner and full administrators. Only the owner may add a full administrator. A limited helper, a teacher or a student is refused. The teacher plan limit applies; a held place waits, unclaimed, until there is room.
- **What it refuses.** A bad email, a role that is not teacher or administrator, a teacher with extra access or a title, unknown access areas, a title outside 2 to 40 characters, and an academy that is not open yet. An unconfirmed account is treated as "no account yet", so nobody can be added onto an account that someone else made with their address.
- **If it is not run yet.** Everything else keeps working. The Add them now button says it needs this update and the invitation link still works.
- Check that it ran:
```sql
select
  exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'academy_invites' and column_name = 'direct') as column_exists,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'add_team_member') as add_exists,
  exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'claim_team_invites') as claim_exists;
-- true | true | true
```
- Paste file: `supabase/combined-migrations-63.sql`. Safe to run twice.

### Migration 64: say what a team invitation is for
- **What it adds.** One read-only function, `invite_preview(token)`. It lets the invitation page, the sign-in page and the registration page name the academy and the role (teacher, administrator or helper) **before** the person signs in, so the person sees "Nur Academy has invited you to join their team as a teacher" instead of a bare sign-in form.
- **What it returns.** Only the state of the link (`ok`, `used`, `revoked`, `expired`, `closed` or `unknown`), the academy's name, the role, whether the access is limited, and the helper's title. It never returns the invited email, the inviter, the link itself or any id. A malformed or unknown link just answers `unknown`.
- **Who may call it.** Anyone, signed in or not, because the person has not signed in yet. The link is a 64-character secret, so knowing it is what lets you ask. The invitations table itself stays closed to everyone but the academy's staff.
- **If it is not run yet.** Everything else keeps working. The invitation pages fall back to general wording ("You have been invited to join an academy's team") and cannot tell a withdrawn or used link from a good one until the person presses Accept.
- Check that it ran:
```sql
select exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'invite_preview') as function_exists;
-- true
```
- Paste file: `supabase/combined-migrations-64.sql`. Safe to run twice.

### Migration 65: remember that an invitation was emailed
- **What it adds.** One column, `academy_invites.emailed_at`, and one function, `mark_invite_emailed(invite)`. After the owner presses "Email the link" (or ticks "Email them" in the add-directly form for someone without an account), the Team page tags that person's row in "Waiting to accept" with "Emailed just now" instead of showing a note at the top of the page.
- **Who may call it.** Signed-in staff of that academy, and platform admins. Anyone else gets "Invitation not found", the same answer as for an invitation that does not exist. It only stamps an invitation that is still waiting; a cancelled or accepted one is left alone. It records a time and nothing else: the link itself is never stored.
- **If it is not run yet.** Everything keeps working. The tag is missing and the Team page shows the old note at the top ("Email sent to ... The link in it works once and expires in 14 days.") after an email goes out.
- Check that it ran:
```sql
select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'academy_invites' and column_name = 'emailed_at') as column_exists,
       exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'mark_invite_emailed') as function_exists;
-- true | true
```
- Paste file: `supabase/combined-migrations-65.sql`. Safe to run twice.

### Migration 66: see and change who is in which course, batch and teacher
- **What it adds.** Two functions and no table. `academy_student_placements(academy)` returns one row per student per course or batch: the course, the batch, the batch's teacher, and whether the student is enrolled in that course. `place_student(academy, student, course, batch)` enrols a student in a course, puts them in a batch, or moves them to another batch of the same course. The Students list uses the first to show each student's course, batch and teacher (with a "Not in a batch" filter), and the three-dots menu item "Classes and teacher" opens a page that uses the second.
- **A student's teacher is the teacher of their batch.** There is no teacher per student. To give a student a teacher, put them in that teacher's batch, or change the batch's teacher on the Classes page. One-to-one teaching is a batch of one student with that teacher.
- **Who may call them.** Reading placements needs the Students or the Classes permission. Enrolling a student in a course only needs the Students permission. Putting a student in a batch needs the Classes permission. The student must be an active student of the academy, the batch must not be archived, a batch of a course keeps its own course, and a full batch is refused. Moving a student marks their other batches of the same course as left. A batch picked by hand wins over the automatic fill. Every placement is written to the activity log as `student.placed`.
- **If it is not run yet.** The Students list keeps the old course count and the student's page shows "Needs a database update". Nothing else changes.
- Check that it ran:
```sql
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('academy_student_placements', 'place_student')) as functions;
-- 2
```
- Paste file: `supabase/combined-migrations-66.sql`. Safe to run twice.

### Migration 67: adding a student to a batch also enrols them in its course, and students see their own batches
- **What it changes.** `add_batch_students` (the "Add students" box on a batch page) used to write only the batch roster. The student was in the batch but not in the course, so the course never showed in their account. Now, when the batch has a course, each student is enrolled in it first, with the rule that fills batches by itself switched off so they stay in the batch the academy chose. Nothing else about it changed: it needs the Classes permission, only active students of the academy, not an archived batch, and the batch limit still applies.
- **What it will not do silently.** If anyone ticked was removed from that course earlier, or the course is full, the whole add stops with a message and nobody is added. A batch with no course (or whose course was deleted) just adds to the roster.
- **What it adds.** `my_batches(academy)` returns the signed-in student's own batches in one academy: the batch, its course, the teacher's name and when the next class is. A student cannot read the teacher's profile, so this is the only place they can see who teaches them. Archived batches and batches they left are left out. The student's Classes page shows it as "My batches" above the timetable.
- **Students added before this.** They stay as they are (in the batch, maybe not in the course). Fix one from Students, the three dots, Classes and teacher. Nothing is changed in bulk.
- **If it is not run yet.** Adding to a batch works as before (roster only) and the student's Classes page shows no "My batches" section.
- Check that it ran:
```sql
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'my_batches') as my_batches,
       (select pg_get_functiondef(p.oid) like '%enrolled_in_course%' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'add_batch_students') as add_enrols;
-- 1 | true
```
- Paste file: `supabase/combined-migrations-67.sql`. Safe to run twice.

### Migration 68: joining a class goes through the platform, and a class reads its batch's link instead of copying it
- **What it changes.** The "Join class" and "Start class" buttons no longer open the meeting link directly. They open `/join/<class>`, which checks the person is signed in and belongs to that class (a student of the batch, its teacher, or someone who runs classes), then sends them to the link. A student is let in from 10 minutes before the start until the class ends; before that the page says when it opens, after that it says the class has ended. The teacher, academy admins and the owner are never locked out by the clock. A cancelled class never opens. The reminder email's button goes through the same page, so the raw link is no longer in the email.
- **Stale links fixed.** A class used to copy the batch link when it was created, so changing the batch link left every existing class on the old address. Now a class stores a link only when it is different from its batch's. Classes that were a plain copy of the batch link are cleared by this migration and read the batch link from now on. A class whose link differs from the batch link (a link set on purpose, or a copy made before the batch link changed) is left alone; the batch page marks it "Own link" and clearing the field on that class makes it follow the batch again.
- **Who clicked in.** `class_joins` records each student's first click on Join for a class. The teacher's attendance sheet shows a "Joined" tag from it. It is a hint only: attendance is never marked from it, and "joined" means they clicked the button, not that they stayed.
- **What it does not do.** A signed-in student can still read the link through the database's own read rules (the same rules that let them see their class at all), so hiding the address from the page and the email is tidiness, not a lock. For a real lock, set a passcode or a waiting room in Zoom, Meet or Jitsi.
- **If it is not run yet.** Everything keeps working: the join page reads the link itself (same time rules, nothing recorded), the attendance sheet shows no "Joined" tags, new classes still copy the batch link, and reminder emails still carry the link.
- Check that it ran:
```sql
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'class_join') as class_join,
       (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'class_joins') as class_joins,
       (select pg_get_functiondef(p.oid) like '%session_id%' from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'queue_class_reminders') as reminders_use_id;
-- 1 | 1 | true
```
- Paste file: `supabase/combined-migrations-68.sql`. Safe to run twice.

### Migration 69: students put in a batch before migration 67 are enrolled in the batch's course
- **The problem it repairs.** Before migration 67, "Add students" on a batch page wrote only the batch roster. Those students are in the batch but not in the course, so the course's **Enrolled** number on the Courses screen is too low (for example 1 when three students are in its batch) and the course does not show in their account.
- **What it does, once.** Enrols every student who is active in a batch (not archived) with a live course and who has **no enrolment row at all** for that course. Anyone who withdrew or was removed from the course has a row, so they are left exactly as they are. If the course is full or the student's membership is suspended, that one student is skipped and the rest carry on. Nobody is moved between batches. No email is sent.
- **What it adds.** `repair_batch_enrollments(academy)`, runnable only from the SQL editor (not by anyone signed in to the site). Passing `null` does every academy. It answers `enrolled | left_alone`. Run `select * from public.repair_batch_enrollments(null);` any time to repeat it; the second run answers `0 | 0`.
- **If it is not run yet.** Nothing breaks: the Enrolled number stays low and those students' courses stay missing until it is run.
- Check that it ran (the number of students in a batch but not in its course should be 0, apart from anyone left alone):
```sql
select count(distinct (b.course_id, bs.student_id)) as in_batch_not_enrolled
from public.batch_students bs
join public.academy_batches b on b.id = bs.batch_id and b.status <> 'archived' and b.course_id is not null
join public.courses c on c.id = b.course_id and c.deleted_at is null
where bs.status = 'active'
  and not exists (select 1 from public.enrollments e where e.course_id = b.course_id and e.user_id = bs.student_id);
-- 0
```
- Paste file: `supabase/combined-migrations-69.sql`. Safe to run twice.

### Migration 70: a teacher's Start class opens ten minutes before the lesson, like a student's Join
- **The problem.** Migration 68 never held back a teacher or an administrator, so "Start class" worked days before the lesson. It now opens **10 minutes before the start** for everyone. Before that the button is greyed out and says when it opens.
- **What changes.** `class_join` answers `early` to a teacher or administrator before the window, exactly as it does to a student. A student is still shut out once the class ends; a teacher or administrator is not, so a lesson that runs over can be re-entered. Who may ask, what is recorded and what is returned are unchanged.
- **If it is not run yet.** The buttons on the teacher's My classes page are already greyed out before the window. Until this is run, someone who types or bookmarks the join address of a class could still be let in early; the join page falls back to the same rule in the site code only while the database function is missing.
- Paste file: `supabase/combined-migrations-70.sql`. Safe to run twice.

### Migration 71: every student gets a roll number
- **What it does.** Each student of an academy gets a roll number the moment their student record is created, like the number on a school register: a running serial inside that academy (1, 2, 3 ...), shown with a short academy code, for example `AHQA-0042`. It is never reused (a student who leaves keeps theirs, and the next student gets the next number) and nobody can edit it afterwards.
- **Where it is given.** One trigger on `memberships` covers every route: adding a student, the spreadsheet import, someone on the waiting list signing in for the first time, a student joining on their own, and the team's direct add. A trial-class enquiry is not a student record, so it has no number until the person becomes a student. Someone waiting to sign up has no record yet, so they are numbered at their first sign-in.
- **The academy code.** Made from the academy's name the first time a number is given out (`Al Hikma Quran Academy` becomes `AHQA`; a name with too few Latin letters falls back to its first three letters, then to `STU`), then fixed, so renaming the academy never changes anyone's number.
- **Students already here.** They are numbered when you run it, oldest first.
- **What else changes.** `academy_students` returns the number as one more column (the Students list, search and the student's own pages show it). New table `academy_roll_counters` holds the next number for each academy; nobody can read or write it directly.
- **Teachers.** New function `batch_roll_codes(batch)` gives a teacher (or anyone who runs that batch) the roll numbers of the students in that one batch, so the numbers show on the roster and the attendance sheet. It sits behind the same check as the roster.
- **If it is not run yet.** Nothing breaks: the number is simply not shown anywhere until this is run.
- **Check it worked.** This should return your students with numbers, oldest first (every student has one, none repeated):
```sql
select roll_code, user_id, created_at from public.memberships where role = 'student' order by academy_id, roll_no limit 20;
```
- Paste file: `supabase/combined-migrations-71.sql`. Safe to run twice.

### Migration 72: one-to-one classes
- **What it does.** A one-to-one class is a batch with exactly one student, so the timetable, the join link, attendance and the teacher's list all work for it with nothing new to learn. A batch now has a kind (`group` or `one_to_one`), fixed when it is made. A one-to-one class always has a limit of 1, never fills itself from a course, and cannot be turned into a group (or back).
- **One step to set one up.** New function `setup_one_to_one(...)` (for the owner or an admin with the classes scope) makes the batch, places the student in it (enrolling them in the course if needed, and taking them out of a group batch of the same course), and lays out the weekly classes, or does nothing at all if any part is refused. A student can have one active one-to-one class per course.
- **Waiting for a class.** New function `waiting_for_class(academy)` lists students who are enrolled in a course but sit in no batch for it yet, so the office can see who still needs a class. It is open to the owner and to admins with the classes or students scope.
- **What the student reads.** `my_batches` now also returns the kind, so a student's page says "One-to-one" for that class.
- **If it is not run yet.** Nothing breaks: the pages that set up or list one-to-one classes show a short note that it is not ready, and existing batches behave as before.
- **Check it worked.** This should return `group` for every batch you had before:
```sql
select kind, count(*) from public.academy_batches group by kind;
```
- Paste file: `supabase/combined-migrations-72.sql`. Safe to run twice.

### Migration 73: one teacher, one class at a time
- **What it does.** The same teacher can no longer be given two classes that overlap in time (for example a one-to-one class and a group batch both at 5:00 pm). The database itself refuses it, so every screen is covered: adding or moving a single class, a weekly timetable, giving a batch to a different teacher, and setting up a one-to-one class. The message names the class it clashes with, for example: the teacher already has "Evening Qaida" on Tuesday 5 March from 5:00 pm to 5:30 pm.
- **What counts as a clash.** Two classes of the same teacher whose times overlap. One class ending at 5:30 and the next starting at 5:30 is fine. Cancelled classes and archived batches are ignored, so cancelling a class frees its hour. A batch with no teacher has no check. Times are read as Pakistan time, as on the class forms.
- **All or nothing.** A weekly timetable (and so a one-to-one setup) that would clash on any day adds nothing, and says how many more classes clash. Running the same timetable twice still adds nothing the second time. Two people saving at the same moment for one teacher are handled one after the other.
- **Clashes that already exist are not touched.** Nothing is deleted or moved. Marking attendance on such a class still works. New function `academy_teacher_clashes(academy)` lists them (owner and admins with the classes scope), and the Classes page shows them under "Teacher booked twice" so the office can give one batch another teacher or move a class. The teacher's own timetable tags the overlapping classes "Overlaps another class".
- **If it is not run yet.** Nothing breaks: classes can still be double booked as before, and the "Teacher booked twice" list does not appear.
- **Check it worked.** This should return both triggers:
```sql
select tgname from pg_trigger where tgname in ('class_sessions_one_teacher', 'academy_batches_one_teacher') and not tgisinternal order by tgname;
```
- Paste file: `supabase/combined-migrations-73.sql`. Safe to run twice.

### Migration 74: one student, one class at a time
- **What it does.** The same student can no longer be in two classes that overlap in time (for example a one-to-one class and a group batch both at 5:00 pm). The database itself refuses it, so every screen is covered: adding students to a batch, placing a student in a batch, setting up a one-to-one class, adding or moving a single class, laying out a weekly timetable, and bringing a batch back from the archive.
- **What counts as a clash.** Two classes of the same student whose times overlap, in batches of the same academy (another academy's batch is never looked at, so its name can never appear in a message). One class ending at 5:30 and the next starting at 5:30 is fine. Cancelled classes, archived batches and batches the student has left are ignored.
- **All or nothing, with names.** Adding students to a batch, a weekly timetable and a one-to-one setup stop as a whole and name the students who clash (up to three, then "and N more students"). The student import skips just the clashing line and gives the reason; a waiting student whose batch clashes stays on the waiting list and can still sign in. The rule that fills open batches by itself skips a batch that would clash and tries the next one.
- **Clashes that already exist are not touched.** Nothing is deleted or moved. New function `academy_student_clashes(academy)` lists them (owner and admins with the classes scope), and the Classes page shows a "Students booked twice" list.
- **Four helpers closed.** `qa_author_name`, `academy_storage_limit_bytes`, `academy_storage_used_bytes` and `has_entitlement` are now closed to the signed-out and signed-in roles. Only other database functions call them; nothing on the site does.
- **If it is not run yet.** Nothing breaks: a student can still be put in two classes at once, and the "Students booked twice" list does not appear.
- **Check it worked.** This should return all three triggers:
```sql
select tgname from pg_trigger where tgname in ('class_sessions_one_student', 'batch_students_one_class', 'academy_batches_free_students') and not tgisinternal order by tgname;
```
- Paste file: `supabase/combined-migrations-74.sql`. Safe to run twice.

## Seed: Tanzeem-ul-Madaris board (data, not a migration)
`supabase/seed/tanzeem-ul-madaris.sql` adds the **Tanzeem-ul-Madaris** board and its eight Dars-e-Nizami years (Aama, Khassa, Aliya, Alamiya, each with an Awal and a Dom year), so the home page's "Start from your darja" section can switch between it and Kanz-ul-Madaris. Run it in the Supabase SQL editor, any time after migration 2. It changes no table, policy or function, so it is not in the migration chain or the check query above. Safe to run again: every insert skips rows that exist and nothing is deleted. `tests/db/tanzeem-seed.test.ts` runs it against the real migrations.
- The board's own site names the stages Aama, Khasa, Aaliya and Alamiya, each with a first and second year, plus a Mutawassita level before them and Takhassus after. Only the eight years are added; the other two are not part of the eight-year course. The names follow the Kanz-ul-Madaris levels so the boards read alike. Check them against the board's current scheme (https://www.tanzeemulmadaris.com/) before relying on them.
- **No subjects are added.** The board publishes its own syllabus, separate from Kanz-ul-Madaris, so each year shows "Syllabus coming soon" until subjects are linked to it in Admin > Boards. The home page, library and header menu pick the years up automatically.
- It also fills the Urdu and Arabic name of Kanz-ul-Madaris **only where they are empty**, so the board switcher does not mix Latin and Urdu script in the Urdu view. An existing name is never replaced.
- Until it is run the site works as before: with one board the section shows no switcher.
- Check that it ran:
```sql
select b.slug, b.status, count(l.id) as years
from public.boards b left join public.levels l on l.board_id = b.id
where b.slug in ('kanz-ul-madaris', 'tanzeem-ul-madaris') group by b.slug, b.status order by b.slug;
-- tanzeem-ul-madaris | published | 8
```

## Safety checklist before applying (I will run through this with you)
1. Confirm the project URL host starts with the ref in `EXPECTED_SUPABASE_PROJECT_REF` and is the new `education-platform` project.
2. Inspect its state: it should contain no tables in `public`.
3. Review each migration together; I will explain any operation that could affect data (none are destructive).
4. You confirm. Only then: `npx supabase link --project-ref <ref>` then `npx supabase db push` (or paste each file into the SQL editor in order).
5. Create the first super admin by running, in the SQL editor, `insert into platform_admins (user_id) values ('<your auth user id>');` after you sign up.

## Testing without a project
`npm test` runs these exact migrations in an in-process Postgres (PGlite) with a stand-in for Supabase's `auth`/`storage` schemas. It proves RLS and copyright logic, but it is not Supabase itself. Re-run the checks against the real project after the first push.

## Still to come (later phases)
Courses, commerce/ledger, assessments, certificates, CMS/SEO tables, support and notifications. Not in Phase 2.
