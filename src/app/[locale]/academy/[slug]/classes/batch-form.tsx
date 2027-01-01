import { saveBatch } from "../../../academy-classroom-actions";
import type { BatchRow } from "@/modules/academy-platform/classroom";
import { EditLock } from "@/components/dash/edit-lock";

/**
 * Creates a batch, or edits one when `batch` is given. Creating is a plain form. Editing starts locked: the fields are read-only
 * until Edit is pressed, so a saved batch cannot be changed by a stray click or keystroke.
 */
export function BatchForm({ locale, academyId, courses, teachers, batch, autoFill = false }: {
  locale: string; academyId: string; courses: { id: string; title: string }[]; teachers: { user_id: string; full_name: string | null }[]; batch?: BatchRow;
  /** Migration 50 has been run, so the "fill automatically" switch can be shown. */
  autoFill?: boolean;
}) {
  const id = batch ? `b-${batch.id}` : "b-new";
  // A one-to-one class is a class of one student: its limit is always 1 and it never fills itself, so neither is asked.
  const solo = batch?.kind === "one_to_one";
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} />
      {batch && <input type="hidden" name="batch_id" value={batch.id} />}
    </>
  );
  const fields = (
    <>
      <div>
        <label className="label" htmlFor={`${id}-name`}>Batch name</label>
        <input className="field" id={`${id}-name`} name="name" required minLength={2} maxLength={80} defaultValue={batch?.name ?? ""} placeholder="Hifz evening, Class 6 girls" />
      </div>
      <div className="space-y-3">
        <div>
          <label className="label" htmlFor={`${id}-course`}>Course</label>
          <select className="field" id={`${id}-course`} name="course_id" defaultValue={batch?.course_id ?? ""}>
            <option value="">No particular course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-teacher`}>Teacher</label>
          <select className="field" id={`${id}-teacher`} name="teacher_id" defaultValue={batch?.teacher_id ?? ""}>
            <option value="">Not assigned</option>
            {teachers.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name ?? "Unnamed"}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-url`}>Live class link <span className="font-normal text-ink-soft">(Zoom, Google Meet, Jitsi)</span></label>
        <input className="field" id={`${id}-url`} name="join_url" type="url" maxLength={500} defaultValue={batch?.join_url ?? ""} placeholder="https://meet.google.com/..." dir="ltr" />
        <p className="mt-1 text-[0.84rem] text-ink-soft">Students in this batch see a Join button for each class. We do not host video.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-start`}>Starts on</label>
          <input className="field" id={`${id}-start`} name="starts_on" type="date" defaultValue={batch?.starts_on ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-end`}>Ends on</label>
          <input className="field" id={`${id}-end`} name="ends_on" type="date" defaultValue={batch?.ends_on ?? ""} />
        </div>
      </div>
      {solo ? (
        <p className="rounded-xl border border-line bg-paper-2 px-3.5 py-2.5 text-[0.9rem] text-ink-soft">
          This is a one-to-one class: one student, so there is no limit to set and it never fills itself.
        </p>
      ) : (
        <div>
          <label className="label" htmlFor={`${id}-cap`}>Most students</label>
          <input className="field" id={`${id}-cap`} name="capacity" type="number" min={1} max={1000} defaultValue={batch?.capacity ?? ""} placeholder="No limit" />
        </div>
      )}
      {autoFill && !solo && (
        <div className="rounded-xl border border-line bg-paper-2 p-3.5">
          <label className="flex items-start gap-3" htmlFor={`${id}-auto`}>
            <input id={`${id}-auto`} name="auto_fill" type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]" defaultChecked={batch?.auto_fill ?? false} />
            <span>
              <span className="block font-semibold">Fill this batch automatically</span>
              <span className="mt-0.5 block text-[0.82rem] leading-relaxed text-ink-soft">
                Each new student of the course above joins this batch until it is full (the limit above). Then the next automatic batch of that course takes over.
                Students who are already enrolled are not moved. It needs a course, and it stops when the batch is finished or archived.
              </span>
            </span>
          </label>
        </div>
      )}
      <div>
        <label className="label" htmlFor={`${id}-desc`}>Note for your team <span className="font-normal text-ink-soft">(optional)</span></label>
        <textarea className="field" id={`${id}-desc`} name="description" rows={2} maxLength={500} defaultValue={batch?.description ?? ""} />
      </div>
      {batch && (
        <div>
          <label className="label" htmlFor={`${id}-status`}>Status</label>
          <select className="field" id={`${id}-status`} name="status" defaultValue={batch.status}>
            <option value="open">Open for students</option>
            <option value="running">Running</option>
            <option value="finished">Finished</option>
            <option value="archived">Archived (hidden from students)</option>
          </select>
        </div>
      )}
    </>
  );

  if (batch) {
    return <EditLock action={saveBatch} hidden={hidden} saveLabel="Save batch">{fields}</EditLock>;
  }
  return (
    <form action={saveBatch} className="space-y-3">
      {hidden}
      {fields}
      <button className="btn btn-primary" type="submit">Create batch</button>
    </form>
  );
}
