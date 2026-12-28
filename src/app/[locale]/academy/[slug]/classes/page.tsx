import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { autoFillReady, BATCH_LABEL, BATCH_TONE, getBatches, getTeachingStaff, getTimetable } from "@/modules/academy-platform/classroom";
import { dayKey, fmtDateTime, fmtDay, fmtTime } from "@/modules/academy-platform/format";
import { BatchForm } from "./batch-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Classes", robots: { index: false, follow: false } };

export default async function ClassesPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/classes">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const now = new Date();
  const [batches, courses, staff, soon, canAutoFill] = migrated
    ? await Promise.all([
      getBatches(academy.id), getCourseOptions(academy.id), getTeachingStaff(academy.id),
      getTimetable(academy.id, new Date(now.getTime() - 3 * 3600_000).toISOString(), new Date(now.getTime() + 8 * 86_400_000).toISOString()),
      autoFillReady(),
    ])
    : [null, [], [], [], false];

  if (!batches) {
    return (
      <Page>
        <PageHead kicker="Classes" title="Batches and timetable" />
        <Empty icon="alert" title="Classes need the latest database update">Once it is applied, you can group students into batches, set a timetable and take attendance here.</Empty>
      </Page>
    );
  }

  const upcoming = soon.filter((s) => s.status !== "cancelled" || new Date(s.ends_at) > now);
  const byDay = new Map<string, typeof upcoming>();
  for (const s of upcoming) byDay.set(dayKey(s.starts_at), [...(byDay.get(dayKey(s.starts_at)) ?? []), s]);
  const live = batches.filter((b) => b.status !== "archived");
  const archived = batches.filter((b) => b.status === "archived");

  return (
    <Page>
      <PageHead kicker="Classes" title="Batches and timetable"
        intro="A batch is a group of students taught together. Give it a timetable and a live class link, take attendance, and students see their own classes on their dashboard." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Your batches" flush>
            {live.length === 0 ? (
              <div className="px-5 pb-5"><Empty icon="users" title="No batches yet">Create your first batch on the right, then add students and a weekly timetable.</Empty></div>
            ) : (
              <ul className="divide-y divide-line">
                {live.map((b) => (
                  <li key={b.id}>
                    <Link href={p(`/classes/${b.id}`)} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-paper-2">
                      <span className="min-w-0 flex-1 basis-48">
                        <span className="block truncate font-semibold">{b.name}</span>
                        <span className="block truncate text-[0.82rem] text-ink-soft">
                          {[b.course_title, b.teacher_name ? `Teacher: ${b.teacher_name}` : null, b.starts_on ? `From ${fmtDay(b.starts_on)}` : null].filter(Boolean).join(" · ") || "No course or teacher yet"}
                        </span>
                      </span>
                      <span className="text-[0.85rem] text-ink-soft">{b.students}{b.capacity ? ` of ${b.capacity}` : ""} student{b.students === 1 ? "" : "s"}</span>
                      <span className="text-[0.85rem] text-ink-soft">{b.next_class ? `Next: ${fmtDateTime(b.next_class)}` : "No class scheduled"}</span>
                      {b.auto_fill && <Pill tone="info">Fills automatically</Pill>}
                      <Pill tone={BATCH_TONE[b.status]}>{BATCH_LABEL[b.status]}</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Coming up" hint="Classes in the next week. Times are in Pakistan time; students see them in their own time zone.">
            {byDay.size === 0 ? <p className="text-[0.92rem] text-ink-soft">No classes scheduled this week.</p> : (
              <div className="space-y-4">
                {[...byDay.entries()].map(([day, rows]) => (
                  <div key={day}>
                    <h3 className="text-[0.78rem] font-bold uppercase tracking-[0.12em] text-ink-soft">{fmtDay(rows[0].starts_at)}</h3>
                    <ul className="mt-1.5 divide-y divide-line rounded-xl border border-line">
                      {rows.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-[0.92rem]">
                          <span className="w-20 shrink-0 font-semibold tabular-nums">{fmtTime(s.starts_at)}</span>
                          <span className="min-w-0 flex-1 truncate"><span className="font-medium">{s.title}</span> <span className="text-ink-soft">· {s.batch_name}</span></span>
                          {s.status === "cancelled" ? <Pill tone="bad">Cancelled</Pill> : s.status === "held" ? <Pill tone="ok">Held</Pill> : null}
                          {s.status !== "cancelled" && (
                            <Link className="text-[0.85rem] font-semibold text-primary underline-offset-2 hover:underline" href={p(`/classes/${s.batch_id}/attendance/${s.id}`)}>Attendance</Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {archived.length > 0 && (
            <Panel title="Archived batches" hint="Hidden from students. Open one to bring it back." flush>
              <ul className="divide-y divide-line">
                {archived.map((b) => (
                  <li key={b.id}><Link href={p(`/classes/${b.id}`)} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-paper-2"><span className="truncate font-medium">{b.name}</span><Icon name="arrow" className="h-4 w-4 text-ink-soft" /></Link></li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <Panel title="New batch">
          <BatchForm locale={locale} academyId={academy.id} courses={courses} teachers={staff} autoFill={canAutoFill} />
        </Panel>
      </div>
    </Page>
  );
}
