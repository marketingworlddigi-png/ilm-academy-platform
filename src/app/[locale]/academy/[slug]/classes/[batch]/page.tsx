import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { StudentPicker } from "@/components/dash/student-picker";
import { Empty, Page, PageHead, Panel, Pill, TD, TH } from "@/components/dash/ui";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import {
  autoFillReady, BATCH_LABEL, BATCH_TONE, getAttendanceReport, getBatch, getRoster, getSessions, getStudentDirectory, getTeachingStaff, type SessionRow,
} from "@/modules/academy-platform/classroom";
import { currentTime, fmtDateTime, fmtDay, toLocalInput, WEEKDAYS } from "@/modules/academy-platform/format";
import { isOneToOne, ONE_TO_ONE_LABEL } from "@/modules/academy-platform/one-to-one";
import { addBatchStudents, deleteSession, removeBatchStudent, saveSession, scheduleWeekly } from "../../../../academy-classroom-actions";
import { BatchForm } from "../batch-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Batch", robots: { index: false, follow: false } };

export default async function BatchPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/classes/[batch]">) {
  const { locale, slug, batch: batchId } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const batch = await getBatch(academy.id, batchId);
  if (!batch) notFound();
  const [sessions, roster, directory, report, courses, staff, canAutoFill] = await Promise.all([
    getSessions(batch.id), getRoster(batch.id), getStudentDirectory(academy.id), getAttendanceReport(batch.id), getCourseOptions(academy.id), getTeachingStaff(academy.id),
    autoFillReady(),
  ]);
  const inBatch = new Set((roster ?? []).filter((r) => r.status === "active").map((r) => r.student_id));
  const addable = (directory ?? []).filter((d) => d.status === "active" && !inBatch.has(d.user_id)).map((d) => ({ id: d.user_id, name: d.full_name }));
  const active = (roster ?? []).filter((r) => r.status === "active");
  const rollById = new Map((roster ?? []).map((r) => [r.student_id, r.roll_code ?? null]));
  const nowMs = currentTime();
  const upcoming = sessions.filter((s) => new Date(s.ends_at).getTime() > nowMs && s.status !== "cancelled");
  const past = sessions.filter((s) => !upcoming.includes(s)).reverse();
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="batch_id" value={batch.id} />
    </>
  );
  const minutesOf = (s: SessionRow) => Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 60_000);
  const today = toLocalInput(new Date().toISOString()).slice(0, 10);
  const full = batch.capacity !== null && batch.students >= batch.capacity;
  const solo = isOneToOne(batch.kind);
  // A class follows the batch link unless it has its own (migration 68). No link at either level means nobody can join.
  const hasLink = (s: SessionRow) => Boolean(s.join_url ?? batch.join_url);
  const noLink = upcoming.filter((s) => s.status === "scheduled" && !hasLink(s)).length;

  const row = (s: SessionRow, canMark: boolean) => (
    <li key={s.id} className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="min-w-0 flex-1 basis-52">
          <span className="block truncate font-medium">{s.title}</span>
          <span className="block text-[0.82rem] text-ink-soft">{fmtDateTime(s.starts_at)} · {minutesOf(s)} min</span>
        </span>
        {s.status === "cancelled" ? <Pill tone="bad">Cancelled</Pill> : s.status === "held" ? <Pill tone="ok">Held</Pill> : <Pill tone="info">Scheduled</Pill>}
        {s.status === "scheduled" && !hasLink(s) && new Date(s.ends_at).getTime() > nowMs ? <Pill tone="warn">No link</Pill> : null}
        {s.status !== "cancelled" && s.join_url && s.join_url !== batch.join_url ? <Pill tone="neutral">Own link</Pill> : null}
        {canMark && s.status !== "cancelled" && (
          <Link className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem]" href={p(`/classes/${batch.id}/attendance/${s.id}`)}>{s.status === "held" ? "Attendance" : "Take attendance"}</Link>
        )}
        {s.status === "scheduled" && (
          <form action={saveSession}>
            {hidden}
            <input type="hidden" name="session_id" value={s.id} /><input type="hidden" name="title" value={s.title} /><input type="hidden" name="starts_at" value={toLocalInput(s.starts_at)} />
            <input type="hidden" name="minutes" value={minutesOf(s)} /><input type="hidden" name="join_url" value={s.join_url ?? ""} /><input type="hidden" name="note" value={s.note ?? ""} />
            <input type="hidden" name="status" value="cancelled" />
            <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem]" type="submit">Cancel class</button>
          </form>
        )}
        {s.status !== "held" && (
          <form action={deleteSession}>
            {hidden}<input type="hidden" name="session_id" value={s.id} />
            <ConfirmSubmit className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] text-danger" message="Delete this class for good? This cannot be undone.">Delete</ConfirmSubmit>
          </form>
        )}
      </div>
      {s.status !== "held" && (
        <details className="group mt-2">
          <summary className="btn btn-ghost inline-flex cursor-pointer list-none !px-3 !py-1.5 text-[0.85rem] [&::-webkit-details-marker]:hidden">{s.status === "cancelled" ? "Reschedule" : "Edit"}</summary>
          <form action={saveSession} className="mt-3 grid gap-3 rounded-xl border border-line bg-paper-2/40 p-4 sm:grid-cols-2">
            {hidden}
            <input type="hidden" name="session_id" value={s.id} /><input type="hidden" name="status" value="scheduled" />
            <div><label className="label" htmlFor={`e-t-${s.id}`}>Class title</label><input className="field" id={`e-t-${s.id}`} name="title" required minLength={2} maxLength={140} defaultValue={s.title} /></div>
            <div><label className="label" htmlFor={`e-at-${s.id}`}>Date and time <span className="font-normal text-ink-soft">(Pakistan time)</span></label><input className="field" id={`e-at-${s.id}`} name="starts_at" type="datetime-local" required defaultValue={toLocalInput(s.starts_at)} /></div>
            <div><label className="label" htmlFor={`e-m-${s.id}`}>Length (minutes)</label><input className="field" id={`e-m-${s.id}`} name="minutes" type="number" min={10} max={480} required defaultValue={minutesOf(s)} /></div>
            <div><label className="label" htmlFor={`e-u-${s.id}`}>Class link <span className="font-normal text-ink-soft">(empty follows the batch link)</span></label><input className="field" id={`e-u-${s.id}`} name="join_url" type="url" maxLength={500} dir="ltr" placeholder="https://" defaultValue={s.join_url ?? ""} /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor={`e-n-${s.id}`}>Note for students <span className="font-normal text-ink-soft">(optional)</span></label><input className="field" id={`e-n-${s.id}`} name="note" maxLength={500} defaultValue={s.note ?? ""} /></div>
            <div className="sm:col-span-2"><button className="btn btn-primary" type="submit">{s.status === "cancelled" ? "Put back on the timetable" : "Save changes"}</button></div>
          </form>
        </details>
      )}
    </li>
  );

  return (
    <Page>
      <PageHead kicker="Batch" title={batch.name}
        intro={[batch.course_title, batch.teacher_name ? `Teacher: ${batch.teacher_name}` : null, batch.starts_on ? `${fmtDay(batch.starts_on)}${batch.ends_on ? ` to ${fmtDay(batch.ends_on)}` : ""}` : null].filter(Boolean).join(" · ") || undefined}
        actions={<>{solo && <Pill tone="info">{ONE_TO_ONE_LABEL}</Pill>}{batch.auto_fill && <Pill tone="info">{full ? "Fills automatically (full)" : "Fills automatically"}</Pill>}<Pill tone={BATCH_TONE[batch.status]}>{BATCH_LABEL[batch.status]}</Pill><Link className="btn btn-ghost" href={p("/classes")}><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> All batches</Link></>} />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Upcoming classes" hint="Times are in Pakistan time; students see them in their own time zone." flush>
            {noLink > 0 ? (
              <p className="mx-4 mb-3 rounded-lg border border-gold bg-[#fdefd0] px-4 py-3 text-[0.9rem] text-ink" role="status">
                {noLink === 1 ? "1 upcoming class has no class link" : `${noLink} upcoming classes have no class link`}, so the teacher and the students will see &ldquo;There is no class link yet&rdquo;.
                Add the link under Edit batch: every class without a link of its own follows it.
              </p>
            ) : null}
            {upcoming.length === 0 ? <p className="px-5 pb-5 text-[0.92rem] text-ink-soft">No classes ahead. Add a weekly timetable below.</p> : <ul className="divide-y divide-line">{upcoming.map((s) => row(s, true))}</ul>}
          </Panel>

          <Panel title="Add classes">
            <div className="space-y-6">
              <form action={scheduleWeekly} className="space-y-3">
                {hidden}
                <h3 className="font-display text-[1.05rem] text-primary-dark">Weekly timetable</h3>
                <fieldset>
                  <legend className="label">Days</legend>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map(([n, name]) => (
                      <label key={n} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-[0.88rem] has-[:checked]:border-primary has-[:checked]:bg-[#dff0f3]">
                        <input type="checkbox" name="weekdays" value={n} className="h-3.5 w-3.5 accent-[var(--primary)]" /> {name.slice(0, 3)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className="label" htmlFor="w-title">Class title</label><input className="field" id="w-title" name="title" required minLength={2} maxLength={140} defaultValue={batch.name} /></div>
                  <div><label className="label" htmlFor="w-time">Starts at</label><input className="field" id="w-time" name="start_time" type="time" required defaultValue="17:00" /></div>
                  <div><label className="label" htmlFor="w-min">Length (minutes)</label><input className="field" id="w-min" name="minutes" type="number" min={10} max={480} required defaultValue={60} /></div>
                  <div><label className="label" htmlFor="w-from">First week starts</label><input className="field" id="w-from" name="from" type="date" required defaultValue={today} /></div>
                  <div><label className="label" htmlFor="w-weeks">For how many weeks</label><input className="field" id="w-weeks" name="weeks" type="number" min={1} max={52} required defaultValue={12} /></div>
                  <div><label className="label" htmlFor="w-url">Link for these classes <span className="font-normal text-ink-soft">(else the batch link)</span></label><input className="field" id="w-url" name="join_url" type="url" maxLength={500} dir="ltr" placeholder="https://" /></div>
                </div>
                <button className="btn btn-primary" type="submit">Add to timetable</button>
              </form>

              <form action={saveSession} className="space-y-3 border-t border-line pt-5">
                {hidden}
                <h3 className="font-display text-[1.05rem] text-primary-dark">One extra class</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className="label" htmlFor="s-title">Class title</label><input className="field" id="s-title" name="title" required minLength={2} maxLength={140} placeholder="Revision class" /></div>
                  <div><label className="label" htmlFor="s-at">Date and time</label><input className="field" id="s-at" name="starts_at" type="datetime-local" required /></div>
                  <div><label className="label" htmlFor="s-min">Length (minutes)</label><input className="field" id="s-min" name="minutes" type="number" min={10} max={480} required defaultValue={60} /></div>
                  <div><label className="label" htmlFor="s-url">Link <span className="font-normal text-ink-soft">(else the batch link)</span></label><input className="field" id="s-url" name="join_url" type="url" maxLength={500} dir="ltr" placeholder="https://" /></div>
                </div>
                <div><label className="label" htmlFor="s-note">Note for students <span className="font-normal text-ink-soft">(optional)</span></label><input className="field" id="s-note" name="note" maxLength={500} /></div>
                <button className="btn btn-ghost" type="submit">Add class</button>
              </form>
            </div>
          </Panel>

          {past.length > 0 && (
            <Panel title="Past and cancelled classes" flush>
              <ul className="divide-y divide-line">{past.slice(0, 30).map((s) => row(s, true))}</ul>
              {past.length > 30 && <p className="px-5 py-3 text-[0.82rem] text-ink-soft">Showing the latest 30 of {past.length}.</p>}
            </Panel>
          )}

          <Panel title="Attendance report" hint="Share of classes attended. Excused classes are not counted against a student." flush>
            {!report || report.length === 0 || report.every((r) => r.held === 0) ? (
              <p className="px-5 pb-5 text-[0.92rem] text-ink-soft">Once you have taken attendance for a class, each student&rsquo;s record appears here.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-[0.9rem]">
                  <thead><tr className="border-b border-line"><th className={TH}>Student</th><th className={`${TH} text-end`}>Held</th><th className={`${TH} text-end`}>Present</th><th className={`${TH} text-end`}>Late</th><th className={`${TH} text-end`}>Absent</th><th className={`${TH} text-end`}>Excused</th><th className={`${TH} text-end`}>Attended</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {report.map((r) => (
                      <tr key={r.student_id}>
                        <td className={`${TD} font-medium`}>{rollById.get(r.student_id) && <span className="me-2 rounded bg-[#eef3ef] px-1.5 py-0.5 text-[0.82rem] font-semibold tabular-nums text-ink-soft" title="Roll number">{rollById.get(r.student_id)}</span>}{r.full_name}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.held}</td><td className={`${TD} text-end tabular-nums`}>{r.present}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.late}</td><td className={`${TD} text-end tabular-nums`}>{r.absent}</td><td className={`${TD} text-end tabular-nums`}>{r.excused}</td>
                        <td className={`${TD} text-end font-semibold tabular-nums ${r.percent !== null && r.percent < 75 ? "text-danger" : ""}`}>{r.percent === null ? "-" : `${r.percent}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title={solo ? "Student" : `Students (${active.length}${batch.capacity ? ` of ${batch.capacity}` : ""})`} flush>
            {active.length === 0 ? <p className="px-5 pb-5 text-[0.92rem] text-ink-soft">Nobody in this batch yet.</p> : (
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {active.map((r) => (
                  <li key={r.student_id} className="flex items-center gap-3 px-5 py-2.5 text-[0.92rem]">
                    <span className="min-w-0 flex-1 truncate">{r.roll_code && <span className="me-2 rounded bg-[#eef3ef] px-1.5 py-0.5 text-[0.82rem] font-semibold tabular-nums text-ink-soft" title="Roll number">{r.roll_code}</span>}{r.full_name}</span>
                    <form action={removeBatchStudent}>
                      {hidden}<input type="hidden" name="student_id" value={r.student_id} />
                      <button className="btn btn-ghost !px-2.5 !py-1 text-[0.82rem] text-danger" type="submit" aria-label={`Remove ${r.full_name} from this batch`}>Remove</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Add students" hint={solo ? "A one-to-one class is for one student. To teach someone else one-to-one, set it up from their own page under Students." : full ? "This batch is full. Raise the limit under Edit batch to add more." : "Only active students of your academy can join."}>
            {addable.length === 0 ? (
              <Empty icon="users" title="No one left to add">Every active student is already here, or you have no students yet. Add students under Students.</Empty>
            ) : (
              <form action={addBatchStudents} className="space-y-3">
                {hidden}
                <StudentPicker students={addable} />
                <button className="btn btn-primary" type="submit" disabled={full}>Add to batch</button>
              </form>
            )}
          </Panel>

          <Panel title="Edit batch">
            <BatchForm locale={locale} academyId={academy.id} courses={courses} teachers={staff} batch={batch} autoFill={canAutoFill} />
          </Panel>
        </div>
      </div>
    </Page>
  );
}
