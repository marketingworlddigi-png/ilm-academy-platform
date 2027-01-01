import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { COURSE_STATUS_LABEL, REVIEW_LABEL } from "@/modules/courses/schemas";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Meter, Page, PageHead, Panel, Pill, Stat, type Tone } from "@/components/dash/ui";
import { getBilling, getCourseStats, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { feeText } from "@/modules/academy-platform/format";
import type { CourseStat } from "@/modules/academy-platform/types";
import { COURSE_TEMPLATES, lessonCount } from "@/modules/academy-platform/course-templates";
import { courseViewHref, showsOnWebsite, siteCourseImports } from "@/modules/academy-platform/site-courses";
import { createCourse, createCourseFromTemplate, importSiteCourses } from "../../../course-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Courses", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { published: "ok", draft: "gold", archived: "neutral" };
const GRID = "md:grid-cols-[minmax(0,2.4fr)_minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.7fr)_9.5rem]";

type Row = CourseStat & { review_status: string | null; view: string | null };

export default async function AcademyCourses({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/courses">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, supabase, migrated } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);
  // The owner's own academy offers the courses its website describes: they are listed here, each linked to its page on the website.
  const house = isHouseAcademy(academy.slug);

  // The plain list always works; the numbers (fee, enrolled, lessons) come from the migration 25 function when it is there.
  const [{ data: plain }, stats, billing] = await Promise.all([
    supabase.from("courses").select("id, slug, title, status, review_status").eq("academy_id", academy.id).is("deleted_at", null).order("created_at", { ascending: false }),
    migrated ? getCourseStats(academy.id) : Promise.resolve(null),
    migrated ? getBilling(academy.id) : Promise.resolve(null),
  ]);
  const byId = new Map((stats ?? []).map((s) => [s.course_id, s]));
  const rows: Row[] = (plain ?? []).map((c) => {
    const s = byId.get(c.id);
    return {
      course_id: c.id, slug: c.slug, title: c.title, status: c.status, review_status: c.review_status ?? null,
      view: courseViewHref(locale, academy.slug, c.slug, { house, published: c.status === "published" }),
      enrollment_mode: s?.enrollment_mode ?? "open", fee_paisa: s?.fee_paisa ?? 0, fee_period: s?.fee_period ?? "one_time", seats: s?.seats ?? null,
      lesson_count: s?.lesson_count ?? 0, enrolled: s?.enrolled ?? 0, certificate_count: s?.certificate_count ?? 0, pending_admissions: s?.pending_admissions ?? 0,
    };
  });

  const have = new Set(rows.map((r) => r.slug));
  const missing = house ? siteCourseImports().filter((c) => !have.has(c.slug)) : [];
  const onSite = house ? rows.filter((r) => showsOnWebsite(r.slug, r.status === "published")).length : 0;

  const published = rows.filter((r) => r.status === "published").length;
  const enrolled = rows.reduce((n, r) => n + r.enrolled, 0);
  const pending = rows.reduce((n, r) => n + r.pending_admissions, 0);
  const atLimit = !house && !!billing?.plan.max_courses && billing.usage.courses >= billing.plan.max_courses;

  return (
    <Page>
      <PageHead kicker="Courses" title="Your courses"
        intro={house ? "The courses your website offers. Open one to add its lessons and materials, set how students join, then publish it for your students." : "Build each course from modules and lessons, set how students join and what it costs, then publish it on your page."}
        actions={<span className="flex flex-wrap gap-2"><a className="btn btn-ghost" href="#templates">From a template</a><a className="btn btn-primary" href="#new-course"><Icon name="plus" className="h-4 w-4" /> New course</a></span>} />
      <Flash error={error} notice={notice} />
      {academy.status !== "active" && (
        <p role="status" className="mb-4 rounded-xl border border-line bg-paper-2 p-4 text-[0.88rem]">You can draft courses now. Publishing opens once your academy is approved.</p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Courses" value={rows.length} icon="book" hint={`${published} published`} />
        {house
          ? <Stat label="On your website" value={onSite} icon="external" hint={onSite ? "Each has a page on the website" : "Add them below"} />
          : <Stat label="On your page" value={published} icon="external" hint={published ? "Visible to everyone" : "Nothing published yet"} />}
        <Stat label="Enrolments" value={enrolled.toLocaleString("en-PK")} icon="users" hint="Across all courses" />
        <Stat label="Applications" value={pending} icon="inbox" href={p("/admissions")} tone={pending ? "warn" : "neutral"} hint={pending ? "Waiting for your answer" : "None waiting"} />
      </div>

      {house && missing.length > 0 && (
        <section aria-labelledby="site-courses" className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/25 bg-[#e8f4f6] p-5">
          <div className="min-w-0 max-w-[46rem]">
            <h2 id="site-courses" className="font-semibold text-primary-dark">Your website&apos;s courses</h2>
            <p className="mt-1 text-[0.88rem]">
              {have.size === 0 ? "Your website describes " : "Your website also describes "}
              {missing.length === 1 ? "one course that is" : `${missing.length} courses that are`} not in this dashboard yet.
              Adding them creates a draft for each, with the website&apos;s description and an outline of what it covers. Nothing is published
              and anything already here is left as it is.
            </p>
          </div>
          <form action={importSiteCourses}>
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <button className="btn btn-primary" type="submit"><Icon name="plus" className="h-4 w-4" /> Add {missing.length === 1 ? "this course" : `these ${missing.length} courses`}</button>
          </form>
        </section>
      )}

      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
        <div className={`hidden gap-4 border-b border-line bg-paper-2/60 px-5 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid ${GRID}`}>
          <span>Course</span><span>How students join</span><span>Enrolled</span><span>Lessons</span><span className="text-end">Open</span>
        </div>
        {rows.length === 0 ? (
          <div className="p-5">
            <Empty icon="book" title="No courses yet" action={<span className="flex flex-wrap justify-center gap-2"><a className="btn btn-primary" href="#new-course">Create your first course</a><a className="btn btn-ghost" href="#templates">Start from a template</a></span>}>
              Start with a draft, or pick a ready-made outline. Add a module and a lesson, set the fee, then publish it on your page.
            </Empty>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((c) => (
              <li key={c.course_id} className={`grid gap-x-4 gap-y-1.5 px-4 py-4 sm:px-5 md:items-center ${GRID}`}>
                <div className="min-w-0">
                  <Link className="block truncate font-semibold text-primary-dark hover:underline" href={p(`/courses/${c.slug}`)}>{c.title}</Link>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Pill tone={TONE[c.status] ?? "neutral"}>{COURSE_STATUS_LABEL[c.status]?.split(" (")[0] ?? c.status}</Pill>
                    {c.status === "draft" && c.review_status && c.review_status !== "none" && <Pill tone={c.review_status === "changes_requested" ? "warn" : "info"}>{REVIEW_LABEL[c.review_status] ?? c.review_status}</Pill>}
                    {c.pending_admissions > 0 && <Pill tone="warn">{c.pending_admissions} to answer</Pill>}
                    {house && showsOnWebsite(c.slug, c.status === "published") && <Pill tone="info">On your website</Pill>}
                  </span>
                </div>
                <p className="text-[0.86rem]">
                  <span className="block font-medium">{c.enrollment_mode === "admission" ? "By admission" : "Open to join"}</span>
                  <span className="block text-[0.78rem] text-ink-soft">{feeText(c.fee_paisa, c.fee_period)}{c.seats ? ` · ${c.seats} seats` : ""}</span>
                </p>
                <p className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Enrolled: </span>{c.enrolled}</p>
                <p className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Lessons: </span>{c.lesson_count}</p>
                <div className="flex flex-wrap items-center gap-2 md:justify-end">
                  {c.view && <Link href={c.view} className="btn btn-ghost !px-3 !py-1.5 text-[0.8rem]">{house ? "View on site" : "View"}</Link>}
                  <Link href={p(`/courses/${c.slug}`)} className="btn btn-primary !px-3 !py-1.5 text-[0.8rem]">Manage</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
        <Panel id="new-course" title="New course" hint="It starts as a draft that only you can see.">
          <form action={createCourse} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <div>
              <label className="label" htmlFor="title">Title</label>
              <input className="field" id="title" name="title" required minLength={3} maxLength={160} placeholder="Arabic grammar for beginners" />
            </div>
            <div>
              <label className="label" htmlFor="slug">Web address</label>
              <input className="field" id="slug" name="slug" required minLength={3} maxLength={60} placeholder="arabic-grammar" dir="ltr" />
              <p className="mt-1 text-[0.8rem] text-ink-soft">Lowercase letters, numbers and hyphens.</p>
            </div>
            <div className="sm:col-span-2">
              {atLimit && <p role="status" className="mb-3 text-[0.84rem] text-gold-deep">Your plan allows {billing?.plan.max_courses} courses and you have reached it. Upgrade under Billing to add more.</p>}
              <button className="btn btn-primary" type="submit">Create draft</button>
            </div>
          </form>
        </Panel>

        <Panel id="templates" title="Start from a template" hint="Modules and lessons already laid out. Rename, remove or add as you like, then fill in your own teaching.">
          <form action={createCourseFromTemplate} className="space-y-4">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <fieldset>
              <legend className="label">Choose an outline</legend>
              <ul className="mt-1 space-y-2.5">
                {COURSE_TEMPLATES.map((t) => (
                  <li key={t.id} className="rounded-xl border border-line bg-sheet has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary/30">
                    <label className="flex cursor-pointer items-start gap-3 p-3.5">
                      <input type="radio" name="template" value={t.id} required className="mt-1.5 shrink-0" />
                      <span className="min-w-0">
                        <span className="block font-semibold text-primary-dark">{t.name}</span>
                        <span className="block text-[0.78rem] text-ink-soft">{t.outline.length} modules, {lessonCount(t)} lessons</span>
                        <span className="mt-1 block text-[0.86rem]">{t.blurb}</span>
                      </span>
                    </label>
                    <details className="border-t border-line px-3.5 py-2 text-[0.84rem]">
                      <summary className="cursor-pointer font-medium text-primary">See the outline</summary>
                      <ol className="mt-2 list-decimal space-y-1 ps-5">
                        {t.outline.map((m) => <li key={m.title}>{m.title} <span className="text-ink-soft">({m.lessons.length})</span></li>)}
                      </ol>
                    </details>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="tpl-title">Title <span className="font-normal text-ink-soft">(optional)</span></label>
                <input className="field" id="tpl-title" name="title" maxLength={160} placeholder="Uses the template name" />
              </div>
              <div>
                <label className="label" htmlFor="tpl-slug">Web address <span className="font-normal text-ink-soft">(optional)</span></label>
                <input className="field" id="tpl-slug" name="slug" maxLength={60} placeholder="Made for you" dir="ltr" />
              </div>
            </div>
            {atLimit && <p role="status" className="text-[0.84rem] text-gold-deep">Your plan allows {billing?.plan.max_courses} courses and you have reached it. Upgrade under Billing to add more.</p>}
            <button className="btn btn-primary" type="submit">Create draft from template</button>
          </form>
        </Panel>
        </div>

        <Panel title="Your plan" hint={billing ? `${billing.plan.name} plan` : undefined}>
          {billing ? (
            <div className="space-y-4">
              <Meter label="Courses" used={billing.usage.courses} max={billing.plan.max_courses} />
              <Link href={p("/billing")} className="inline-flex items-center gap-1.5 text-[0.84rem] font-semibold text-primary hover:underline">See plans and billing</Link>
            </div>
          ) : (
            <p className="text-[0.86rem] text-ink-soft">Plan usage shows here once the latest database update is applied.</p>
          )}
        </Panel>
      </div>
    </Page>
  );
}
