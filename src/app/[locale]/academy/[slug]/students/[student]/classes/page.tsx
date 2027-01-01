import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { BATCH_LABEL, BATCH_TONE, getBatches, getStudentPlacements, type BatchRow } from "@/modules/academy-platform/classroom";
import { can, getCourseOptions, getStudents, requireScope } from "@/modules/academy-platform/data";
import { groupPlacements, targetValue, type CoursePlacement } from "@/modules/academy-platform/placements";
import { placeStudent, takeOutOfBatch } from "../../../../../student-placement-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Classes and teacher", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isOpen = (b: BatchRow) => b.status === "open" || b.status === "running";
const isFull = (b: BatchRow) => b.capacity !== null && b.students >= b.capacity;
const roomText = (b: BatchRow) => (b.capacity === null ? `${b.students} in it` : `${b.students} of ${b.capacity}`);
const optionText = (b: BatchRow) => `${b.name} \u00b7 ${b.teacher_name ?? "no teacher yet"} \u00b7 ${roomText(b)}${isFull(b) ? " \u00b7 full" : ""}`;

export default async function StudentClassesPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students/[student]/classes">) {
  const { locale, slug, student } = await params;
  if (!isLocale(locale) || !UUID.test(student)) notFound();
  const { academy, migrated, access } = await requireScope(locale, slug, "students");
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const students = migrated ? await getStudents(academy.id) : null;
  const s = students?.find((x) => x.user_id === student) ?? null;
  if (!s) notFound();

  // Putting someone in a batch is a classes job; enrolling alone is a students job. This page needs students, so the batch controls
  // are shown only to people who also hold the classes permission.
  const canBatches = can(access, "classes");
  const [rows, batches, courses] = await Promise.all([getStudentPlacements(academy.id), getBatches(academy.id), getCourseOptions(academy.id)]);
  const mine = groupPlacements(rows?.filter((r) => r.student_id === student)).get(student) ?? [];
  const openBatches = (batches ?? []).filter(isOpen);
  const name = s.full_name ?? "Unnamed student";

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="academy_id" value={academy.id} />
      <input type="hidden" name="user_id" value={s.user_id} />
    </>
  );

  const enrolledIds = new Set(mine.filter((m) => m.enrolled && m.courseId).map((m) => m.courseId as string));
  const otherCourses = courses.filter((c) => !enrolledIds.has(c.id));
  const teachers = [...new Set(mine.flatMap((m) => m.batches.map((b) => b.teacherName).filter((t): t is string => !!t)))];

  function placementRow(m: CoursePlacement, index: number) {
    const choices = m.courseId ? openBatches.filter((b) => b.course_id === m.courseId && !m.batches.some((x) => x.id === b.id)) : [];
    const firstBatch = m.batches[0]?.id ?? null;
    return (
      <li key={`${m.courseId}-${index}`} className="px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-[1.15rem] text-primary-dark">{m.courseTitle}</h3>
          {m.enrolled ? <Pill tone="ok">Enrolled</Pill> : m.courseId ? <Pill tone="warn">Not enrolled yet</Pill> : null}
        </div>

        {m.batches.length === 0 ? (
          <p className="mt-2 rounded-xl bg-[#fdefd0] px-3.5 py-2.5 text-[0.9rem] text-gold-deep">
            No batch yet, so this student has no class group and no teacher for this course.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
            {m.batches.map((b) => {
              const row = batches?.find((x) => x.id === b.id);
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-3 text-[0.92rem]">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-[0.78rem] text-ink-soft">Batch</p>
                    <p className="break-words font-semibold">
                      {canBatches ? <Link className="underline decoration-line underline-offset-4 hover:decoration-primary" href={p(`/classes/${b.id}`)}>{b.name}</Link> : b.name}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-[0.78rem] text-ink-soft">Teacher</p>
                    <p className="break-words font-semibold">{b.teacherName ?? (b.teacherId ? "A teacher" : <span className="font-normal text-gold-deep">No teacher yet</span>)}</p>
                  </div>
                  {row && <Pill tone={BATCH_TONE[row.status]}>{BATCH_LABEL[row.status]}</Pill>}
                  {canBatches && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!b.teacherId && <Link className="btn btn-ghost !px-2.5 !py-1 text-[0.82rem]" href={p(`/classes/${b.id}`)}>Choose a teacher</Link>}
                      <form action={takeOutOfBatch}>
                        {hidden}<input type="hidden" name="batch_id" value={b.id} />
                        <button className="btn btn-ghost !px-2.5 !py-1 text-[0.82rem] text-danger" type="submit" aria-label={`Take ${name} out of ${b.name}`}>Take out</button>
                      </form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {m.courseId && !m.enrolled && firstBatch && canBatches && (
          <form action={placeStudent} className="mt-3 flex flex-wrap items-center gap-2">
            {hidden}<input type="hidden" name="target" value={targetValue(m.courseId, firstBatch)} />
            <button className="btn btn-primary !py-1.5 text-[0.88rem]" type="submit">Enrol in the course</button>
          </form>
        )}

        {m.courseId && canBatches && choices.length > 0 && (
          <form action={placeStudent} className="mt-3 flex flex-wrap items-end gap-2">
            {hidden}
            <div className="min-w-0 flex-1 basis-64">
              <label className="label" htmlFor={`move-${index}`}>{m.batches.length ? "Move to another batch" : "Put in a batch"}</label>
              <select id={`move-${index}`} name="target" className="field" defaultValue="" required>
                <option value="" disabled>Choose a batch</option>
                {choices.map((b) => <option key={b.id} value={targetValue(m.courseId, b.id)} disabled={isFull(b)}>{optionText(b)}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" type="submit">{m.batches.length ? "Move" : "Add to batch"}</button>
          </form>
        )}

        {m.courseId && choices.length === 0 && m.batches.length === 0 && (
          <p className="mt-3 text-[0.9rem] text-ink-soft">
            This course has no open batch yet. <Link className="font-semibold text-primary-dark underline underline-offset-4" href={p("/classes")}>Create one on the Classes page</Link>, give it a teacher, and come back to put the student in it.
          </p>
        )}
        {m.courseId && !canBatches && (
          <p className="mt-3 text-[0.84rem] text-ink-soft">Putting a student in a batch needs the Classes permission. Ask the super admin if you need it.</p>
        )}
      </li>
    );
  }

  return (
    <Page narrow>
      <PageHead kicker="Students" title={`${name}: classes and teacher`}
        intro="Every course this student is in, the batch they sit in for it, and that batch's teacher. A student's teacher is the teacher of their batch, so to change the teacher, move the student to a batch with that teacher, or change who teaches the batch."
        actions={<><Link className="btn btn-ghost" href={p("/students")}>Back to students</Link><Link className="btn btn-ghost" href={p(`/students/${s.user_id}/edit`)}>Edit student</Link></>} />
      <Flash error={error} notice={notice} />

      {rows === null ? (
        <Panel title="Needs a database update">
          <p className="text-[0.92rem] text-ink-soft">
            This page shows each student&apos;s course, batch and teacher. It needs a database update (migration 66) that has not been run yet. Ask the platform team to run it, then reload this page.
          </p>
        </Panel>
      ) : (
        <div className="mt-6 space-y-6">
          <Panel title="Courses, batches and teachers" hint={teachers.length ? `Teaching this student: ${teachers.join(", ")}` : "No teacher is assigned to this student yet."} flush>
            {mine.length === 0 ? (
              <p className="px-5 pb-5 pt-4 text-[0.92rem] text-ink-soft">This student is not in any course yet. Enrol them below.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line border-t border-line">{mine.map(placementRow)}</ul>
            )}
          </Panel>

          <Panel title="Enrol in another course" hint="Pick a course, or pick a batch of it to enrol and place the student in one step.">
            {courses.length === 0 ? (
              <p className="text-[0.92rem] text-ink-soft">
                The academy has no courses yet. <Link className="font-semibold text-primary-dark underline underline-offset-4" href={p("/courses")}>Add a course</Link> first.
              </p>
            ) : otherCourses.length === 0 ? (
              <p className="text-[0.92rem] text-ink-soft">This student is already in every course the academy offers.</p>
            ) : (
              <form action={placeStudent} className="flex flex-wrap items-end gap-2">
                {hidden}
                <div className="min-w-0 flex-1 basis-64">
                  <label className="label" htmlFor="enrol-target">Course and batch</label>
                  <select id="enrol-target" name="target" className="field" defaultValue="" required>
                    <option value="" disabled>Choose a course</option>
                    {otherCourses.map((c) => (
                      <optgroup key={c.id} label={c.status === "published" ? c.title : `${c.title} (not published)`}>
                        <option value={targetValue(c.id, null)}>{canBatches ? "Enrol only, choose a batch later" : "Enrol in this course"}</option>
                        {canBatches && openBatches.filter((b) => b.course_id === c.id).map((b) => (
                          <option key={b.id} value={targetValue(c.id, b.id)} disabled={isFull(b)}>{optionText(b)}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <button className="btn btn-primary" type="submit">Enrol</button>
              </form>
            )}
          </Panel>

          <p className="text-[0.88rem] text-ink-soft">
            To make a new batch, set its teacher or change its timetable, go to <Link className="font-semibold text-primary-dark underline underline-offset-4" href={p("/classes")}>Classes</Link>.
          </p>
        </div>
      )}
    </Page>
  );
}
