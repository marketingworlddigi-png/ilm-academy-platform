import { saveTerm } from "../../../academy-reports-actions";
import type { TermRow } from "@/modules/academy-platform/reports";

/** Creates a term, or edits one when `term` is given. Plain server-rendered form. */
export function TermForm({ locale, academyId, term }: { locale: string; academyId: string; term?: TermRow }) {
  const id = term ? `t-${term.id}` : "t-new";
  return (
    <form action={saveTerm} className="space-y-3">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} />
      {term && <input type="hidden" name="term_id" value={term.id} />}
      <div>
        <label className="label" htmlFor={`${id}-title`}>Term name</label>
        <input className="field" id={`${id}-title`} name="title" required minLength={2} maxLength={80} defaultValue={term?.title ?? ""} placeholder="Term 1 2026, Annual exams" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-from`}>First day</label>
          <input className="field" id={`${id}-from`} name="starts_on" type="date" required defaultValue={term?.starts_on ?? ""} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-to`}>Last day</label>
          <input className="field" id={`${id}-to`} name="ends_on" type="date" required defaultValue={term?.ends_on ?? ""} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${id}-pass`}>Pass mark (percent)</label>
        <input className="field" id={`${id}-pass`} name="pass_percent" type="number" inputMode="numeric" min={1} max={100} required defaultValue={term?.pass_percent ?? 40} />
        <p className="mt-1 text-[0.84rem] text-ink-soft">A student whose overall percentage is below this is shown as not passed. Attendance on the card is counted between the first and last day.</p>
      </div>
      <button className="btn btn-primary" type="submit">{term ? "Save term" : "Create term"}</button>
    </form>
  );
}
