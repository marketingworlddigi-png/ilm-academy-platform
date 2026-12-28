import { saveAssessment } from "../../../../academy-reports-actions";
import type { AssessmentRow } from "@/modules/academy-platform/reports";

/** Adds a test to a term, or edits one when `test` is given. `subjects` fills the suggestion list so a subject is spelt the same way each time. */
export function TestForm({ locale, termId, batches, subjects, test }: {
  locale: string; termId: string; batches: { id: string; name: string }[]; subjects: string[]; test?: AssessmentRow;
}) {
  const id = test ? `a-${test.id}` : "a-new";
  return (
    <form action={saveAssessment} className="space-y-3">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="term_id" value={termId} />
      {test && <input type="hidden" name="assessment_id" value={test.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-subject`}>Subject</label>
          <input className="field" id={`${id}-subject`} name="subject" list={`${id}-subjects`} required minLength={2} maxLength={60} defaultValue={test?.subject ?? ""} placeholder="Quran, Fiqh, Arabic" />
          <datalist id={`${id}-subjects`}>{subjects.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-title`}>Test name</label>
          <input className="field" id={`${id}-title`} name="title" required minLength={2} maxLength={80} defaultValue={test?.title ?? ""} placeholder="Monthly test, Final exam" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor={`${id}-max`}>Full marks</label>
          <input className="field" id={`${id}-max`} name="max_marks" type="number" inputMode="decimal" min={1} max={1000} step="any" required defaultValue={test?.max_marks ?? ""} placeholder="100" />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-date`}>Date held <span className="font-normal text-ink-soft">(optional)</span></label>
          <input className="field" id={`${id}-date`} name="held_on" type="date" defaultValue={test?.held_on ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-batch`}>Taken by</label>
          <select className="field" id={`${id}-batch`} name="batch_id" defaultValue={test?.batch_id ?? ""}>
            <option value="">Every student</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
      </div>
      <button className="btn btn-primary" type="submit">{test ? "Save test" : "Add test"}</button>
    </form>
  );
}
