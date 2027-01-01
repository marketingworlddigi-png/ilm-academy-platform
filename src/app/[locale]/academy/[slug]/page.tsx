import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { flashFrom, Flash } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { CopyButton } from "@/components/dash/copy-button";
import { WelcomeCelebration } from "@/components/dash/welcome-celebration";
import { ActivityFeed } from "@/components/dash/activity-feed";
import { BarSeries, Empty, HERO_GHOST, HERO_PRIMARY, Hero, Meter, Page, PageHead, Panel, Pill, QuickTiles, Stat, type HeroFigure } from "@/components/dash/ui";
import { getEnquiryInbox } from "@/modules/academy-platform/engagement";
import { academyUrl, can, getActivity, getBilling, getCourseStats, getOverview, isHouseAcademy, requireAcademyAccess } from "@/modules/academy-platform/data";
import { academyPageHref } from "@/modules/academy-platform/site-courses";
import { BILLING_LABEL, BILLING_TONE, currentTime, dayKey, feeText, fmtDateTime } from "@/modules/academy-platform/format";
import { getFeeSummary } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { resubmitAcademy } from "../../academy-actions";
import { getBatches, getWaitingForClass } from "@/modules/academy-platform/classroom";
import { isOneToOne } from "@/modules/academy-platform/one-to-one";
import { classesToday, greeting, nextClassAfterToday, todayLine } from "@/modules/academy-platform/today";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview", robots: { index: false, follow: false } };

export default async function AcademyOverviewPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, isOwner, access, migrated } = await requireAcademyAccess(locale, slug);
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);
  // Opened with ?welcome=1 right after the academy was registered: a one-time "Congratulations" with the first steps. Owners only.
  const celebration = isOwner && sp.welcome === "1" ? (
    <WelcomeCelebration academyName={academy.name} heading="Congratulations!"
      lead="Your academy is registered and has been sent to the platform team for review. Its status is shown at the top of every page. Until it is approved, get it ready."
      steps={[
        { label: "Add your first course", hint: "Hidden from students until you are approved.", href: p("/courses"), icon: "book" },
        { label: "Add your logo and colours", hint: "Make your page look like your academy.", href: p("/branding"), icon: "palette" },
        { label: "Check your details", hint: "Contact details, teaching profile, public page.", href: p("/settings"), icon: "settings" },
      ]}
      signInNote="Next time, use Academy login in the footer of any page, with the email you registered with."
      homeHref={p("")}
      closeLabel="Go to my dashboard" closeAria="Close this message and go to your dashboard" />
  ) : null;
  const link = academyUrl(academy.slug, locale);
  const canResubmit = isOwner && (academy.status === "needs_info" || academy.status === "rejected");

  // A limited helper sees only their own areas, with the counts that need them.
  if (!access.full) {
    const o = migrated ? await getOverview(academy.id) : null;
    const areas: { scope: "students" | "admissions" | "classes" | "fees" | "announcements"; label: string; hint: string; to: string; icon: "users" | "inbox" | "clock" | "wallet" | "megaphone"; n?: number }[] = [
      { scope: "admissions", label: "Admissions", hint: "Answer new applications", to: p("/admissions"), icon: "inbox", n: o?.admissions_new },
      { scope: "students", label: "Students", hint: "See, add and import students", to: p("/students"), icon: "users", n: o?.students },
      { scope: "classes", label: "Classes", hint: "Batches, timetable and attendance", to: p("/classes"), icon: "clock" },
      { scope: "fees", label: "Fees", hint: "Charges, payments and receipts", to: p("/fees"), icon: "wallet" },
      { scope: "announcements", label: "Announcements", hint: "Write to your students", to: p("/announcements"), icon: "megaphone" },
    ];
    const mine = areas.filter((a) => can(access, a.scope));
    return (
      <Page>
        <PageHead kicker={access.title ?? "Team member"} title={academy.name} intro="You help run this academy. These are the areas the super admin has given you." />
        <Flash error={error} notice={notice} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((a) => (
            <Stat key={a.scope} label={a.label} value={a.n !== undefined ? a.n.toLocaleString("en-PK") : "Open"} icon={a.icon} href={a.to} hint={a.hint}
              tone={a.scope === "admissions" && (a.n ?? 0) > 0 ? "warn" : "neutral"} />
          ))}
        </div>
      </Page>
    );
  }

  const [overview, billing, courses, activity] = migrated
    ? await Promise.all([getOverview(academy.id), getBilling(academy.id), getCourseStats(academy.id), getActivity(academy.id, 10)])
    : [null, null, null, null];

  // The owner's own academy is the website itself, so its button opens the website home page; a partner academy has no public page here.
  const pageHref = academyPageHref(locale, academy.slug, isHouseAcademy(academy.slug));
  const header = (
    <PageHead kicker="Overview" title={academy.name}
      intro={academy.tagline ?? "Everything about your students, courses and admissions in one place."}
      actions={<>
        {pageHref && <Link className="btn btn-ghost" href={pageHref}><Icon name="external" className="h-4 w-4" /> View your page</Link>}
        <Link className="btn btn-primary" href={p("/courses")}><Icon name="plus" className="h-4 w-4" /> New course</Link>
      </>} />
  );

  if (!overview) {
    return (
      <Page>
        {celebration}
        {header}
        <Flash error={error} notice={notice} />
        {canResubmit && (
          <form action={resubmitAcademy} className="mb-6">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={academy.id} />
            <button className="btn btn-primary" type="submit">Resubmit for review</button>
          </form>
        )}
        <Empty icon="alert" title="The numbers are not available yet">
          The dashboard figures need the latest database update. Courses and certificates still work from the menu.
        </Empty>
      </Page>
    );
  }

  const o = overview;
  // The owner's own academy gets its free-trial and enrollment requests from the website: they are the first thing to answer.
  const house = isHouseAcademy(academy.slug);
  const requestsWaiting = house ? ((await getEnquiryInbox(academy.id))?.filter((r) => r.status === "new").length ?? 0) : 0;
  // What this academy collects from its own students this month, in US dollars. Null before the fees update, and the panel then stays out.
  const today = dayKey(new Date(currentTime()).toISOString());
  const feeSummary = can(access, "fees") ? await getFeeSummary(academy.id, `${today.slice(0, 8)}01`, today) : null;
  const usd = (cents: number) => formatMoney(cents, "USD");
  const waiting = o.admissions_new + o.submissions_waiting + o.questions_waiting + requestsWaiting;
  const checklist: [string, boolean, string][] = [
    ["Add your first course", o.courses_published + o.courses_draft > 0, p("/courses")],
    ["Publish a course for students", o.courses_published > 0, p("/courses")],
    ["Add your logo and colours", !!academy.logo_url || !!academy.brand_color, p("/branding")],
    ["Share your page link", o.students + o.enrollments > 0, p("/share")],
  ];
  const done = checklist.filter(([, ok]) => ok).length;

  // The top band: what is on today and what needs an answer. Classes and the waiting list come from the classroom tables; either is null
  // until the database can say, and the band then simply leaves that figure out.
  const now = currentTime();
  const [batches, waitingForClass] = await Promise.all([getBatches(academy.id), getWaitingForClass(academy.id)]);
  const todays = classesToday(batches, now);
  const nextUp = todays.length === 0 ? nextClassAfterToday(batches, now) : null;
  const answerHref = requestsWaiting > 0 ? p("/enquiries") : o.admissions_new > 0 ? p("/admissions") : o.submissions_waiting + o.questions_waiting > 0 ? p("/courses") : undefined;
  const figures: HeroFigure[] = [];
  if (batches) {
    figures.push({
      label: "Classes today", value: todays.length, href: p("/classes"),
      hint: todays.length ? `First at ${todays[0].time}` : nextUp ? `Next: ${fmtDateTime(nextUp.at)}` : "None scheduled",
    });
  }
  if (waitingForClass) {
    figures.push({ label: "Waiting for a class", value: waitingForClass.length, href: p("/classes"), tone: waitingForClass.length ? "warn" : "neutral", hint: waitingForClass.length ? "Enrolled, no batch yet" : "Everyone is placed" });
  }
  figures.push({ label: "Needs your answer", value: waiting, href: answerHref, tone: waiting ? "warn" : "neutral", hint: waiting ? "Requests, applications, questions" : "All caught up" });
  figures.push(feeSummary
    ? { label: "Collected this month", value: usd(feeSummary.collected_paisa), href: p("/fees"), tone: feeSummary.overdue_paisa > 0 ? "warn" : "neutral", hint: feeSummary.overdue_paisa > 0 ? `${usd(feeSummary.overdue_paisa)} overdue` : "Nothing overdue" }
    : { label: "Active this week", value: o.active_learners_7d, href: p("/students"), hint: "Students who learned this week" });
  const leadParts = [
    batches ? (todays.length ? `${todays.length === 1 ? "One class" : `${todays.length} classes`} today, the first at ${todays[0].time}.` : nextUp ? `No classes today. Next: ${nextUp.batch.name}, ${fmtDateTime(nextUp.at)}.` : "No classes are scheduled yet.") : null,
    waiting ? `${waiting} ${waiting === 1 ? "thing needs" : "things need"} your answer.` : "Nothing is waiting for you.",
  ].filter(Boolean);
  const hero = (
    <Hero kicker={`${greeting(now)} · ${todayLine(now)}`} title={academy.name} lead={leadParts.join(" ")} figures={figures}
      actions={<>
        {pageHref && <Link className={HERO_GHOST} href={pageHref}><Icon name="external" className="h-4 w-4" /> View your page</Link>}
        <Link className={HERO_PRIMARY} href={p("/courses")}><Icon name="plus" className="h-4 w-4" /> New course</Link>
      </>} />
  );

  return (
    <Page>
      {celebration}
      {hero}
      <Flash error={error} notice={notice} />
      {canResubmit && (
        <form action={resubmitAcademy} className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-sheet p-4">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={academy.id} />
          <p className="flex-1 text-sm text-ink-soft">Update your details in Settings, then send the academy back for review.</p>
          <button className="btn btn-primary" type="submit">Resubmit for review</button>
        </form>
      )}

      <QuickTiles label="Shortcuts" items={[
        { href: p("/students/new"), label: "Add a student", hint: "By hand, or import a whole list", icon: "users" },
        { href: p("/classes"), label: "Set up a class", hint: "Batches, timetable and one-to-one", icon: "clock" },
        { href: p("/fees/charge"), label: "Charge a fee", hint: "Bill a student for a month or course", icon: "wallet" },
        { href: p("/announcements"), label: "Write to students", hint: "Send an announcement", icon: "megaphone" },
        { href: p("/share"), label: "Share your page", hint: "Link and poster for families", icon: "share" },
      ]} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={o.students.toLocaleString("en-PK")} icon="users" href={p("/students")}
          hint={o.students_suspended ? `${o.students_suspended} suspended or removed` : `${o.active_learners_7d} active this week`} />
        <Stat label="Enrolments" value={o.enrollments.toLocaleString("en-PK")} icon="book" hint="Active course seats" />
        <Stat label="Courses live" value={o.courses_published} icon="layers" href={p("/courses")}
          hint={o.courses_draft ? `${o.courses_draft} in draft` : "None in draft"} />
        <Stat label="Teachers" value={o.teachers.toLocaleString("en-PK")} icon="teacher" href={p("/teachers")}
          hint="Teaching at your academy" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {batches && (
            <Panel title="Today's classes" hint={todayLine(now)} action={<Link className="text-[0.95rem] font-semibold text-primary underline-offset-2 hover:underline" href={p("/classes")}>All classes</Link>}>
              {todays.length ? (
                <ul className="divide-y divide-line">
                  {todays.map(({ batch: b, time }) => (
                    <li key={b.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3 first:pt-0 last:pb-0">
                      <span className="w-24 shrink-0 font-display text-[1.45rem] leading-none text-primary-dark">{time}</span>
                      <span className="min-w-0 flex-1">
                        <Link href={p(`/classes/${b.id}`)} className="block truncate text-[1.05rem] font-semibold hover:underline">{b.name}</Link>
                        <span className="text-[0.92rem] text-ink-soft">
                          {b.course_title ? `${b.course_title} · ` : ""}
                          {b.teacher_name ? b.teacher_name : <span className="font-semibold text-danger">No teacher yet</span>}
                          {` · ${b.students} ${b.students === 1 ? "student" : "students"}`}
                        </span>
                      </span>
                      {isOneToOne(b.kind) && <Pill tone="info">One-to-one</Pill>}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="clock" title="No classes today">
                  {nextUp ? `The next class is ${nextUp.batch.name}, ${fmtDateTime(nextUp.at)}.` : "Set up a batch and schedule its classes from the Classes page."}
                </Empty>
              )}
            </Panel>
          )}

          <Panel title="New enrolments" hint="Students joining your courses, last 14 days">
            {o.series.some((s) => s.n > 0)
              ? <BarSeries points={o.series} label="New enrolments" unit="enrolments" />
              : <Empty icon="chart" title="No enrolments in the last 14 days">Share your page link and they will appear here.</Empty>}
          </Panel>

          <Panel title="Recent activity" action={<Link className="text-sm font-semibold text-primary underline-offset-2 hover:underline" href={p("/students")}>All students</Link>}>
            {activity?.length ? <ActivityFeed rows={activity} /> : <Empty icon="activity" title="Nothing yet">Enrolments, applications and certificates will show up here as they happen.</Empty>}
          </Panel>

          <Panel title="Your courses" action={<Link className="text-sm font-semibold text-primary underline-offset-2 hover:underline" href={p("/courses")}>Manage</Link>} flush>
            {courses?.length ? (
              <ul className="divide-y divide-line">
                {courses.slice(0, 6).map((c) => (
                  <li key={c.course_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <span className="min-w-0 flex-1">
                      <Link href={p(`/courses/${c.slug}`)} className="block truncate font-medium hover:underline">{c.title}</Link>
                      <span className="text-[0.84rem] text-ink-soft">{c.lesson_count} lessons · {feeText(c.fee_paisa, c.fee_period)}{c.seats ? ` · ${c.enrolled}/${c.seats} seats` : ""}</span>
                    </span>
                    <span className="text-[0.85rem] text-ink-soft">{c.enrolled} enrolled</span>
                    <Pill tone={c.status === "published" ? "ok" : c.status === "draft" ? "warn" : "neutral"}>{c.status === "published" ? "Live" : c.status === "draft" ? "Draft" : "Archived"}</Pill>
                  </li>
                ))}
              </ul>
            ) : <div className="px-5 pb-5"><Empty icon="book" title="No courses yet" action={<Link className="btn btn-primary" href={p("/courses")}>Create a course</Link>}>Write a course from modules and lessons, then publish it for your students.</Empty></div>}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Needs your attention">
            {waiting === 0 ? <p className="flex items-center gap-2 text-[0.92rem] text-ink-soft"><Icon name="check" className="h-4 w-4 text-primary" /> You are all caught up.</p> : (
              <ul className="space-y-2 text-[0.92rem]">
                {requestsWaiting > 0 && <li><Link className="flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]" href={p("/enquiries")}><span>Trial and enrollment requests to answer</span><Pill tone="gold">{requestsWaiting}</Pill></Link></li>}
                {o.admissions_new > 0 && <li><Link className="flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]" href={p("/admissions")}><span>Applications to answer</span><Pill tone="gold">{o.admissions_new}</Pill></Link></li>}
                {o.submissions_waiting > 0 && <li><Link className="flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]" href={p("/courses")}><span>Assignments to mark</span><Pill tone="gold">{o.submissions_waiting}</Pill></Link></li>}
                {o.questions_waiting > 0 && <li><Link className="flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]" href={p("/courses")}><span>Student questions unanswered</span><Pill tone="gold">{o.questions_waiting}</Pill></Link></li>}
              </ul>
            )}
          </Panel>

          {feeSummary && (
            <Panel title="Fees this month" hint="Collected from your students, in US dollars"
              action={<Link className="text-sm font-semibold text-primary underline-offset-2 hover:underline" href={p("/fees")}>Open fees</Link>}>
              <dl className="space-y-2.5 text-[0.92rem]">
                <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Collected</dt><dd className="font-semibold">{usd(feeSummary.collected_paisa)}</dd></div>
                <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Falling due this month</dt><dd>{usd(feeSummary.billed_paisa)}</dd></div>
                <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Still to collect</dt><dd>{usd(feeSummary.outstanding_paisa)}</dd></div>
                <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Overdue</dt>
                  <dd className={feeSummary.overdue_paisa > 0 ? "font-semibold text-danger" : ""}>{usd(feeSummary.overdue_paisa)}{feeSummary.overdue_students > 0 ? ` (${feeSummary.overdue_students} student${feeSummary.overdue_students === 1 ? "" : "s"})` : ""}</dd></div>
              </dl>
              {feeSummary.pending_count > 0 && (
                <Link className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 text-[0.92rem] hover:bg-[#efdcc2]" href={p("/fees/payments")}>
                  <span>Payments waiting for approval</span><Pill tone="gold">{feeSummary.pending_count}</Pill>
                </Link>
              )}
            </Panel>
          )}

          {done < checklist.length && (
            <Panel title="Get started" hint={`${done} of ${checklist.length} done`}>
              <ul className="space-y-1.5">
                {checklist.map(([label, ok, to]) => (
                  <li key={label}>
                    <Link href={to} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-[0.92rem] hover:bg-paper-2">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${ok ? "border-primary bg-primary text-white" : "border-line"}`}>{ok && <Icon name="check" className="h-3 w-3" strokeWidth={3} />}</span>
                      <span className={ok ? "text-ink-soft line-through" : "font-medium"}>{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Share your academy">
            <p className="break-all rounded-lg bg-paper-2 px-3 py-2 text-[0.85rem] font-medium" dir="ltr">{link}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyButton text={link} label="Copy link" />
              <Link className="btn btn-ghost" href={p("/share")}>More ways to share</Link>
            </div>
          </Panel>

          {billing && (
            <Panel title="Your plan" action={<Pill tone={BILLING_TONE[billing.state]}>{BILLING_LABEL[billing.state]}</Pill>}>
              <p className="mb-3 text-[0.92rem]"><strong>{billing.plan.name}</strong></p>
              <div className="space-y-3">
                <Meter label="Courses" used={billing.usage.courses} max={billing.plan.max_courses} />
                <Meter label="Teachers" used={billing.usage.teachers} max={billing.plan.max_teachers} />
                <Meter label="Students" used={billing.usage.students} max={billing.plan.max_students} />
              </div>
              <p className="mt-4"><Link className="text-sm font-semibold text-primary underline-offset-2 hover:underline" href={p("/billing")}>Billing and plans</Link></p>
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
