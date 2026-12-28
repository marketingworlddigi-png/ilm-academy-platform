"use client";

import { useActionState } from "react";
import { importStudents } from "../../../../student-import-actions";
import type { ImportState } from "@/modules/academy-platform/student-csv";

type Option = { id: string; label: string };

const idle: ImportState = { status: "idle" };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-PK")} ${n === 1 ? one : many}`;

export function ImportForm({ locale, academyId, courses, batches }: { locale: string; academyId: string; courses: Option[]; batches: Option[] | null }) {
  const [state, action, pending] = useActionState(importStudents, idle);

  return (
    <form action={action} className="space-y-5" aria-busy={pending}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="academy_id" value={academyId} />

      <div>
        <label className="label" htmlFor="import-file">Your file</label>
        <input id="import-file" name="file" type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="field !py-2" />
        <p className="mt-1.5 text-[0.82rem] text-ink-soft">In Excel or Google Sheets choose File, Save as, CSV. Up to 500 students at a time.</p>
      </div>

      <div>
        <label className="label" htmlFor="import-pasted">Or paste the list here</label>
        <textarea id="import-pasted" name="pasted" rows={5} className="field font-mono !text-[0.85rem]" dir="ltr" spellCheck={false}
          placeholder={"Name, Email, Phone\nAyesha Khan, ayesha@example.com, 0300 1234567"} />
        <p className="mt-1.5 text-[0.82rem] text-ink-soft">If you choose a file above, the file is used and this box is ignored.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="import-course">Enrol them in a course</label>
          <select id="import-course" name="course_id" className="field" defaultValue="">
            <option value="">No course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <p className="mt-1.5 text-[0.82rem] text-ink-soft">Leave this empty to add them to the academy only. A course marked (draft) cannot be opened by the student until you publish it.</p>
        </div>
        {batches && (
          <div>
            <label className="label" htmlFor="import-batch">Put them in a batch</label>
            <select id="import-batch" name="batch_id" className="field" defaultValue="">
              <option value="">No batch</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Importing..." : "Import students"}</button>
        <p className="text-[0.82rem] text-ink-soft">Students who already have an account join straight away. The rest join the first time they sign in with that email.</p>
      </div>

      <div role="status" aria-live="polite">
        {state.status === "error" && (
          <p className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-[0.92rem] text-danger">{state.message}</p>
        )}
        {state.status === "done" && (
          <div className="space-y-4 rounded-xl border border-line bg-paper-2/60 p-4 sm:p-5">
            <p className="font-semibold">
              {state.joined + state.waiting === 0 ? "No students were added." : `Done. ${plural(state.joined + state.waiting, "student was", "students were")} added.`}
            </p>
            <dl className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-sheet p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Joined now</dt><dd className="font-display text-[1.6rem] leading-none text-primary-dark">{state.joined}</dd></div>
              <div className="rounded-xl bg-sheet p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Waiting to sign up</dt><dd className="font-display text-[1.6rem] leading-none text-primary-dark">{state.waiting}</dd></div>
              <div className="rounded-xl bg-sheet p-3"><dt className="text-[0.78rem] font-semibold text-ink-soft">Skipped</dt><dd className={`font-display text-[1.6rem] leading-none ${state.skipped > 0 ? "text-danger" : "text-primary-dark"}`}>{state.skipped}</dd></div>
            </dl>
            {state.problems.length > 0 && (
              <div>
                <p className="text-[0.88rem] font-semibold">These lines were skipped. Fix them in your file and import just those again.</p>
                <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-sheet text-[0.88rem]">
                  {state.problems.map((p) => (
                    <li key={`${p.line}-${p.email}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 py-2">
                      <span className="font-semibold tabular-nums">Line {p.line}</span>
                      {p.email && <span className="break-all text-ink-soft" dir="ltr">{p.email}</span>}
                      <span className="text-danger">{p.reason}</span>
                    </li>
                  ))}
                </ul>
                {state.skipped > state.problems.length && <p className="mt-2 text-[0.82rem] text-ink-soft">Showing the first {state.problems.length} of {state.skipped} skipped lines.</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </form>
  );
}
