import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { ActivityFeed } from "@/components/dash/activity-feed";
import { BarSeries, Empty, Facts, HERO_GHOST, HERO_PRIMARY, Hero, Page, PageHead, Panel, Pill, QuickTiles, Stat } from "@/components/dash/ui";
import { getActivity, getPlatformAcademies, getPlatformHouse, getPlatformOverview, houseReady } from "@/modules/academy-platform/data";
import { BILLING_LABEL, BILLING_TONE, billingLine, currentTime, daysUntil, money } from "@/modules/academy-platform/format";
import { greeting, todayLine } from "@/modules/academy-platform/today";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview | Admin", robots: { index: false, follow: false } };

const linkCls = "text-sm font-semibold text-primary underline-offset-2 hover:underline";
const rowCls = "flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]";

export default async function AdminHome({ params, searchParams }: PageProps<"/[locale]/admin/overview">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, path);

  const [overview, academies, house, migrated, activity, coursesToReview] = await Promise.all([
    getPlatformOverview(), getPlatformAcademies(), getPlatformHouse(), houseReady(), getActivity(null, 12),
    supabase.from("courses").select("*", { count: "exact", head: true }).in("review_status", ["submitted", "under_review"]).is("deleted_at", null).then((r) => r.count ?? 0),
  ]);

  const head = <PageHead kicker="Main dashboard" title="Platform overview" intro="Your own academy first, then the partner academies you host: who is paying, what they are teaching, and what needs you." />;

  if (!overview) {
    return (
      <Page>
        {head}
        <Flash error={error} notice={notice} />
        <Empty icon="alert" title="The platform figures are not available yet">
          They need the academy-platform database update (migration 25). Run it in the Supabase SQL editor, then reload this page.
        </Empty>
      </Page>
    );
  }

  const o = overview;
  // The owner's own academy is shown in its own panel and never counted with the partner academies.
  const list = (academies ?? []).filter((a) => !a.is_house);
  // Academies that are live but need a conversation: payment overdue, or a trial about to end.
  const watch = list
    .filter((a) => a.status === "active" && (a.billing_state === "grace" || a.billing_state === "lapsed" || (a.billing_state === "trial" && (daysUntil(a.trial_ends_at) ?? 99) <= 7)))
    .sort((a, b) => Number(b.billing_state === "lapsed") - Number(a.billing_state === "lapsed") || Number(b.billing_state === "grace") - Number(a.billing_state === "grace"))
    .slice(0, 6);
  const largest = [...list].filter((a) => a.status === "active").sort((a, b) => b.students - a.students || b.enrollments - a.enrollments).slice(0, 5);
  const waiting = o.academies.pending + o.billing.awaiting_review + coursesToReview;
  const now = currentTime();
  const hero = (
    <Hero kicker={`${greeting(now)} · ${todayLine(now)}`} title="Main dashboard"
      lead={waiting ? `${waiting} ${waiting === 1 ? "thing needs" : "things need"} you: ${[
        o.academies.pending ? `${o.academies.pending} ${o.academies.pending === 1 ? "academy" : "academies"} to review` : null,
        o.billing.awaiting_review ? `${o.billing.awaiting_review} ${o.billing.awaiting_review === 1 ? "payment" : "payments"} to check` : null,
        coursesToReview ? `${coursesToReview} ${coursesToReview === 1 ? "course" : "courses"} to review` : null,
      ].filter(Boolean).join(", ")}.` : "Nothing is waiting for you. Your academy and the partner academies you host are below."}
      figures={[
        ...(house ? [{ label: `${house.name}`, value: house.students.toLocaleString("en-PK"), href: p(`/academy/${house.slug}/students`), hint: "students in your own academy" }] : []),
        { label: "Partner academies", value: o.academies.active, href: p("/admin/academies"), hint: o.academies.pending ? `${o.academies.pending} waiting for review` : "All reviewed" },
        { label: "Monthly revenue", value: money(o.billing.mrr_paisa), href: p("/admin/academy-billing"), hint: `${o.billing.paying} paying partner ${o.billing.paying === 1 ? "academy" : "academies"}` },
        { label: "Needs you", value: waiting, tone: waiting ? "warn" : "neutral", hint: waiting ? "Reviews and payments to check" : "All caught up" },
      ]}
      actions={<>
        {house && <Link className={HERO_PRIMARY} href={p(`/academy/${house.slug}`)}><Icon name="home" className="h-4 w-4" /> Open {house.name}</Link>}
        <Link className={HERO_GHOST} href={p("/admin/academies")}><Icon name="building" className="h-4 w-4" /> All academies</Link>
      </>} />
  );

  // On a phone the things that need a decision come straight after the figures, not after a long feed; on a wide screen they sit in the side column.
  const needsPanel = (
    <Panel title="Needs you">
      {waiting === 0 ? <p className="flex items-center gap-2 text-[0.92rem] text-ink-soft"><Icon name="check" className="h-4 w-4 text-primary" /> You are all caught up.</p> : (
        <ul className="space-y-2 text-[0.92rem]">
          {o.academies.pending > 0 && <li><Link className={rowCls} href={p("/admin/academies?show=review")}><span>Academies waiting for review</span><Pill tone="gold">{o.academies.pending}</Pill></Link></li>}
          {o.billing.awaiting_review > 0 && <li><Link className={rowCls} href={p("/admin/academy-billing")}><span>Academy payments to check</span><Pill tone="gold">{o.billing.awaiting_review}</Pill></Link></li>}
          {coursesToReview > 0 && <li><Link className={rowCls} href={p("/admin/courses")}><span>Courses waiting for review</span><Pill tone="gold">{coursesToReview}</Pill></Link></li>}
        </ul>
      )}
    </Panel>
  );

  return (
    <Page>
      {hero}
      <Flash error={error} notice={notice} />

      <QuickTiles label="Shortcuts" items={[
        { href: p("/admin/academies"), label: "Academies", hint: "Review, approve and manage partners", icon: "building" },
        { href: p("/admin/academy-billing"), label: "Academy billing", hint: "Invoices and payments to check", icon: "wallet" },
        { href: p("/admin/fees"), label: "Fees, all academies", hint: "What students pay their academies", icon: "card" },
        { href: p("/admin/academy-plans"), label: "Plans", hint: "Prices and limits for partners", icon: "layers" },
        { href: p("/admin/activity"), label: "Activity", hint: "Everything that happened lately", icon: "activity" },
      ]} />

      {house && (
        <section aria-labelledby="house-title" className="mb-8 rounded-2xl border border-primary/25 bg-gradient-to-br from-[#e8f4f6] to-sheet p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <p className="text-[0.84rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Your academy</p>
              <h2 id="house-title" className="font-display text-[1.5rem] leading-tight text-primary-dark">{house.name}</h2>
              <p className="mt-1 text-[0.88rem] text-ink-soft">This is the academy the website is for. It has no plan or billing, and it is not counted in the figures below.</p>
            </div>
            <Link href={p(`/academy/${house.slug}`)} className="btn btn-primary"><Icon name="home" className="h-4 w-4" /> Open {house.name}</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Students" value={house.students.toLocaleString("en-PK")} icon="users" href={p(`/academy/${house.slug}/students`)} hint={`${house.enrollments.toLocaleString("en-PK")} active enrolments`} />
            <Stat label="Teachers" value={house.teachers.toLocaleString("en-PK")} icon="teacher" href={p(`/academy/${house.slug}/teachers`)} />
            <Stat label="Live courses" value={house.courses_published.toLocaleString("en-PK")} icon="book" href={p(`/academy/${house.slug}/courses`)} />
            <Stat label="New requests" value={house.requests_new.toLocaleString("en-PK")} icon="inbox" href={p(`/academy/${house.slug}/enquiries`)} tone={house.requests_new ? "warn" : "neutral"}
              hint={house.requests_new ? "Free trials, enquiries and admissions to answer" : "Nothing waiting"} />
          </div>
          {!migrated && <p role="status" className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-[0.85rem]">Until the database update for your own academy (migration 49) is run, the revenue and trial figures below still include it.</p>}
        </section>
      )}

      <h2 className="mb-3 font-display text-[1.25rem] text-primary-dark">Partner academies</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Monthly recurring revenue" value={money(o.billing.mrr_paisa)} icon="wallet" href={p("/admin/academy-billing")}
          hint={`${o.billing.paying} paying partner ${o.billing.paying === 1 ? "academy" : "academies"}`} />
        <Stat label="Collected, last 30 days" value={money(o.billing.collected_30d_paisa)} icon="chart" hint="Confirmed academy payments" />
        <Stat label="Unpaid invoices" value={money(o.billing.unpaid_paisa)} icon="card" href={p("/admin/academy-billing")} tone={o.billing.awaiting_review ? "warn" : "neutral"}
          hint={o.billing.awaiting_review ? `${o.billing.awaiting_review} payment${o.billing.awaiting_review === 1 ? "" : "s"} to check` : "Nothing to check"} />
        <Stat label="On free trial" value={o.billing.trial} icon="clock" href={p("/admin/academies")} tone={o.billing.lapsed ? "bad" : "neutral"}
          hint={o.billing.lapsed ? `${o.billing.lapsed} paused for non-payment` : "None paused"} />
      </div>

      <div className="mt-6 lg:hidden">{needsPanel}</div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="New enrolments, all academies" hint="Students joining courses, last 14 days">
            {o.series.some((s) => s.n > 0)
              ? <BarSeries points={o.series} label="New enrolments" unit="enrolments" />
              : <Empty icon="chart" title="No enrolments in the last 14 days">They will appear here as soon as students join an academy&apos;s course.</Empty>}
          </Panel>

          <Panel title="Recent activity" action={<Link className={linkCls} href={p("/admin/activity")}>See all</Link>}>
            {activity?.length ? <ActivityFeed rows={activity} showAcademy /> : <Empty icon="activity" title="Nothing yet">Registrations, enrolments, applications and payments show up here as they happen.</Empty>}
          </Panel>

          <Panel title="Largest academies" action={<Link className={linkCls} href={p("/admin/academies?show=active")}>All academies</Link>} flush>
            {largest.length ? (
              <ul className="divide-y divide-line">
                {largest.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <span className="min-w-0 flex-1 max-sm:!basis-full">
                      <Link href={p(`/admin/academies/${a.id}`)} className="block truncate font-medium hover:underline">{a.name}</Link>
                      <span className="text-[0.84rem] text-ink-soft">{a.courses_published} live course{a.courses_published === 1 ? "" : "s"} · {a.enrollments.toLocaleString("en-PK")} enrolments</span>
                    </span>
                    <span className="text-[0.85rem] text-ink-soft">{a.students.toLocaleString("en-PK")} students</span>
                    {a.plan_name && <Pill tone="neutral">{a.plan_name}</Pill>}
                  </li>
                ))}
              </ul>
            ) : <div className="px-5 pb-5"><Empty icon="building" title="No active academies yet">Approve a registered academy and it will be listed here.</Empty></div>}
          </Panel>
        </div>

        <div className="space-y-6">
          <div className="hidden lg:block">{needsPanel}</div>

          <Panel title="Academies to watch" hint="Payment overdue, or a trial ending within a week">
            {watch.length ? (
              <ul className="space-y-2">
                {watch.map((a) => (
                  <li key={a.id}>
                    <Link href={p(`/admin/academies/${a.id}`)} className={`${rowCls} items-start`}>
                      <span className="min-w-0">
                        <span className="block truncate text-[0.92rem] font-medium">{a.name}</span>
                        <span className="block text-[0.84rem] text-ink-soft">{billingLine(a)}</span>
                      </span>
                      {a.billing_state && <Pill tone={BILLING_TONE[a.billing_state]}>{BILLING_LABEL[a.billing_state]}</Pill>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="flex items-center gap-2 text-[0.92rem] text-ink-soft"><Icon name="check" className="h-4 w-4 text-primary" /> Nobody is overdue and no trial ends this week.</p>}
          </Panel>

          <Panel title="Partner academies in numbers">
            <Facts rows={[
              ["Academies", `${o.academies.total} (${o.academies.active} active)`],
              ["Registered, last 30 days", o.academies.new_30d],
              ["Students", o.learning.students.toLocaleString("en-PK")],
              ["Active enrolments", o.learning.enrollments.toLocaleString("en-PK")],
              ["Published courses", o.learning.courses_published],
              ["Applications waiting", o.learning.admissions_new],
              ["Certificates issued", o.learning.certificates.toLocaleString("en-PK")],
            ]} />
          </Panel>
        </div>
      </div>
    </Page>
  );
}
