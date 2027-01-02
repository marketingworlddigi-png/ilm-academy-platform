import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { autoFillReady, BATCH_LABEL, BATCH_TONE, getBatches, getStudentClashes, getTeacherClashes, getTeachingStaff, getTimetable, getWaitingForClass } from "@/modules/academy-platform/classroom";
import { dayKey, fmtDateTime, fmtDay, fmtTime } from "@/modules/academy-platform/format";
import { isOneToOne, ONE_TO_ONE_LABEL } from "@/modules/academy-platform/one-to-one";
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
  const [batches, courses, staff, soon, canAutoFill, waiting, clashes, studentClashes] = migrated
    ? await Promise.all([
      getBatches(academy.id), getCourseOptions(academy.id), getTeachingStaff(academy.id),
      getTimetable(academy.id, new Date(now.getTime() - 3 * 3600_000).toISOString(), new Date(now.getTime() + 8 * 86_400_000).toISOString()),
      autoFillReady(), getWaitingForClass(academy.id), getTeacherClashes(academy.id), getStudentClashes(academy.id),
    ])
    : [null, [], [], [], false, null, null, null];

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
        intro="A batch is a group of students taught together. Give it a timetable and a live class link, take attendance, and students see their own classes on their dashboard. To teach one student alone, open their page under Students and set up a one-to-one class." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {clashes && clashes.length > 0 && (
            <Panel className="!border-danger/40" title={`Teacher booked twice (${clashes.length})`} hint="One teacher cannot take two classes at the same time. These were made before that rule, or before a class was moved. Open a batch to give it another teacher, or move one of its classes. New clashes are refused." flush>
              <ul className="divide-y divide-line">
                {clashes.map((c) => (
                  <li key={`${c.batch_a}-${c.batch_b}`} className="px-5 py-3">
                    <p className="font-semibold">{c.teacher_name}</p>
                    <p className="mt-0.5 text-[0.88rem] text-ink-soft">
                      <Link className="font-medium text-primary underline-offset-2 hover:underline" href={p(`/classes/${c.batch_a}`)}>{c.batch_a_name}</Link>
                      {c.batch_a === c.batch_b ? " overlaps itself" : <> and <Link className="font-medium text-primary underline-offset-2 hover:underline" href={p(`/classes/${c.batch_b}`)}>{c.batch_b_name}</Link> meet at the same time</>}
                      {", first on "}{fmtDay(c.first_at)} {fmtTime(c.first_at)} to {fmtTime(c.first_end)}
                      {c.clashes > 1 ? ` (${c.clashes} times)` : ""}.
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {studentClashes && studentClashes.length > 0 && (
            <Panel className="!border-danger/40" title={`Students booked twice (${studentClashes.length})`} hint="One student cannot be in two classes at the same time. These were made before that rule, or before a class was moved. Open one of the batches to move its class, or take the student out of it. New clashes are refused." flush>
              <ul className="divide-y divide-line">
                {studentClashes.map((c) => (
                  <li key={`${c.student_id}-${c.batch_a}-${c.batch_b}`} className="px-5 py-3">
                    <p className="font-semibold"><Link className="underline-offset-2 hover:underline" href={p(`/students/${c.student_id}/classes`)}>{c.student_name}</Link></p>
                    <p className="mt-0.5 text-[0.88rem] text-ink-soft">
                      <Link className="font-medium text-primary underline-offset-2 hover:underline" href={p(`/classes/${c.batch_a}`)}>{c.batch_a_name}</Link>
                      {" and "}<Link className="font-medium text-primary underline-offset-2 hover:underline" href={p(`/classes/${c.batch_b}`)}>{c.batch_b_name}</Link> meet at the same time
                      {", first on "}{fmtDay(c.first_at)} {fmtTime(c.first_at)} to {fmtTime(c.first_end)}
                      {c.clashes > 1 ? ` (${c.clashes} times)` : ""}.
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {waiting && waiting.length > 0 && (
            <Panel title={`Waiting for a class (${waiting.length})`} hint="Enrolled, but not in any batch for that course yet, so they have no teacher and no timetable. Open their page to put them in a batch or set up a one-to-one class." flush>
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {waiting.map((w) => (
                  <li key={`${w.student_id}-${w.course_id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                    <span className="min-w-0 flex-1 basis-48">
                      <span className="block truncate font-semibold">
                        {w.roll_code && <span className="me-2 rounded bg-[#eef3ef] px-1.5 py-0.5 text-[0.78rem] font-semibold tabular-nums text-ink-soft" title="Roll number">{w.roll_code}</span>}
                        {w.full_name}
                      </span>
                      <span className="block truncate text-[0.8rem] text-ink-soft">{w.course_title} · enrolled {fmtDay(w.enrolled_at)}</span>
                    </span>
                    <Link className="btn btn-ghost !px-3 !py-1.5 text-[0.8rem]" href={p(`/students/${w.student_id}/classes`)}>Give a class</Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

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
                        <span className="block truncate text-[0.78rem] text-ink-soft">
                          {[b.course_title, b.teacher_name ? `Teacher: ${b.teacher_name}` : null, b.starts_on ? `From ${fmtDay(b.starts_on)}` : null].filter(Boolean).join(" · ") || "No course or teacher yet"}
                        </span>
                      </span>
                      <span className="text-[0.8rem] text-ink-soft">{isOneToOne(b.kind) ? (b.students === 1 ? "1 student" : "No student") : `${b.students}${b.capacity ? ` of ${b.capacity}` : ""} student${b.students === 1 ? "" : "s"}`}</span>
                      <span className="text-[0.8rem] text-ink-soft">{b.next_class ? `Next: ${fmtDateTime(b.next_class)}` : "No class scheduled"}</span>
                      {isOneToOne(b.kind) && <Pill tone="info">{ONE_TO_ONE_LABEL}</Pill>}
                      {b.auto_fill && <Pill tone="info">Fills automatically</Pill>}
                      <Pill tone={BATCH_TONE[b.status]}>{BATCH_LABEL[b.status]}</Pill>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Coming up" hint="Classes in the next week. Times are in Pakistan time; students see them in their own time zone.">
            {byDay.size === 0 ? <p className="text-[0.88rem] text-ink-soft">No classes scheduled this week.</p> : (
              <div className="space-y-4">
                {[...byDay.entries()].map(([day, rows]) => (
                  <div key={day}>
                    <h3 className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-ink-soft">{fmtDay(rows[0].starts_at)}</h3>
                    <ul className="mt-1.5 divide-y divide-line rounded-xl border border-line">
                      {rows.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-[0.88rem]">
                          <span className="w-20 shrink-0 font-semibold tabular-nums">{fmtTime(s.starts_at)}</span>
                          <span className="min-w-0 flex-1 truncate"><span className="font-medium">{s.title}</span> <span className="text-ink-soft">· {s.batch_name}</span></span>
                          {s.status === "cancelled" ? <Pill tone="bad">Cancelled</Pill> : s.status === "held" ? <Pill tone="ok">Held</Pill> : null}
                          {s.status !== "cancelled" && (
                            <Link className="text-[0.8rem] font-semibold text-primary underline-offset-2 hover:underline" href={p(`/classes/${s.batch_id}/attendance/${s.id}`)}>Attendance</Link>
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
