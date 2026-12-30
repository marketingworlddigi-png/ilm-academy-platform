"use client";

import { useActionState, useState } from "react";
import { addStudent } from "../../../../student-import-actions";
import { FAMILY_RELATIONS, NO_FIELDS, type AddStudentFields, type AddStudentState, type SharedPerson } from "@/modules/academy-platform/student-add";

type Option = { id: string; label: string };

const idle: AddStudentState = { status: "idle" };

/** Who is on an email address already, in a line a person can read: "Noman (the account holder), Aisha (their child)". */
const whoIs = (p: SharedPerson) => {
  const rel = p.relation === "self" ? "account holder" : (FAMILY_RELATIONS.find((r) => r.value === p.relation)?.label ?? "family member").replace(/^Their /, "their ");
  return `${p.name?.trim() || "Name not set"} (${rel}${p.state === "waiting" ? ", on the waiting list" : p.state === "suspended" ? ", suspended" : ""})`;
};

/** One student, typed by hand. A mistake brings the form back with everything still filled in; success moves on to the students list. */
export function AddStudentForm({ locale, academyId, initial, courses, batches, request }: {
  locale: string; academyId: string; initial: AddStudentFields; courses: Option[]; batches: Option[] | null;
  /** Set when the person came from a request: the id travels with the form so the request can be marked as answered. */
  request: { id: string; waiting: boolean } | null;
}) {
  const [state, action, pending] = useActionState(addStudent, idle);
  // Kept in state, not left to the form: React empties a form after every send, and a choice made before the "who is this?" question
  // must still stand afterwards.
  const [welcome, setWelcome] = useState(true);
  // After an error, or a question about the email address, the typed values come back, so the form (which React clears after every send)
  // is filled in again from them.
  const v = state.status === "idle" ? { ...NO_FIELDS, ...initial } : state.fields;
  const choosing = state.status === "choose" ? state : null;

  return (
    <form action={action} className="space-y-5" aria-busy={pending}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="academy_id" value={academyId} />
      {request && <input type="hidden" name="request_id" value={request.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="add-name">Student&apos;s name</label>
          <input id="add-name" name="name" className="field" defaultValue={v.name} maxLength={120} autoComplete="off" required />
        </div>
        <div>
          <label className="label" htmlFor="add-email">Email address</label>
          <input id="add-email" name="email" type="email" className="field" dir="ltr" defaultValue={v.email} maxLength={254} autoComplete="off" required />
          <p className="mt-1.5 text-[0.82rem] text-ink-soft">They sign in with this address.</p>
        </div>
        <div>
          <label className="label" htmlFor="add-phone">Phone or WhatsApp <span className="font-normal text-ink-soft">(optional)</span></label>
          <input id="add-phone" name="phone" type="tel" className="field" dir="ltr" defaultValue={v.phone} maxLength={20} autoComplete="off" />
          <p className="mt-1.5 text-[0.82rem] text-ink-soft">Start with + and the country code, for example +44 7700 900123.</p>
        </div>
        <div>
          <label className="label" htmlFor="add-gender">Brother or sister <span className="font-normal text-ink-soft">(optional)</span></label>
          <select id="add-gender" name="gender" className="field" defaultValue={v.gender}>
            <option value="">Not set</option>
            <option value="male">Brother (male)</option>
            <option value="female">Sister (female)</option>
          </select>
          <p className="mt-1.5 text-[0.82rem] text-ink-soft">Counts them in the Brothers or Sisters card on the Students page. You can change it there later.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="add-course">Enrol them in a course</label>
          <select id="add-course" name="course_id" className="field" defaultValue={v.course_id}>
            <option value="">No course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <p className="mt-1.5 text-[0.82rem] text-ink-soft">Leave this empty to add them to the academy only. A course marked (draft) cannot be opened by the student until you publish it.</p>
        </div>
        {batches && (
          <div>
            <label className="label" htmlFor="add-batch">Put them in a batch</label>
            <select id="add-batch" name="batch_id" className="field" defaultValue={v.batch_id}>
              <option value="">No batch</option>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </div>
        )}
      </div>

      {request && (
        <label className="flex items-start gap-3 rounded-xl border border-line bg-paper-2/60 p-3.5 text-[0.92rem]">
          <input type="checkbox" name="mark_answered" value="1" defaultChecked={request.waiting} className="mt-1 size-4 shrink-0" />
          <span>Also mark this request as answered<span className="block text-[0.82rem] text-ink-soft">It moves to the answered list with the note &ldquo;Added as a student&rdquo;.</span></span>
        </label>
      )}

      <label className="flex items-start gap-3 rounded-xl border border-line bg-paper-2/60 p-3.5 text-[0.92rem]">
        <input type="checkbox" name="send_welcome" value="1" checked={welcome} onChange={(e) => setWelcome(e.target.checked)} className="mt-1 size-4 shrink-0" />
        <span>Send a welcome email<span className="block text-[0.82rem] text-ink-soft">Goes to the email address above, after they are added. It says how to sign in, or how to create the account, and what happens before the first class.</span></span>
      </label>

      {choosing ? (
        <div className="space-y-4 rounded-2xl border border-gold/60 bg-gold/10 p-4 sm:p-5" role="group" aria-labelledby="add-choose-title">
          <div>
            <h3 id="add-choose-title" className="font-semibold text-ink">This email address is already used in your academy</h3>
            <p className="mt-1 text-[0.92rem] text-ink-soft">
              On this address: {choosing.sharing.map(whoIs).join("; ")}. You typed <strong className="font-semibold text-ink">{v.name}</strong>, who is not on that list.
              Is this the same person, or someone else who shares the email address, such as a child or a husband or wife?
            </p>
          </div>
          <div className="max-w-sm">
            <label className="label" htmlFor="add-relation">If it is someone else, how are they related?</label>
            <select id="add-relation" name="relation" className="field" defaultValue="" required>
              <option value="" disabled>Choose one</option>
              {FAMILY_RELATIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <p className="mt-1.5 text-[0.82rem] text-ink-soft">Related to the person who owns the email address. They become their own student, with their own classes, attendance and fees.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn btn-primary" type="submit" name="decision" value="different" disabled={pending}>
              {pending ? "Adding..." : `Add ${v.name.split(" ")[0] || "them"} as a different person`}
            </button>
            <button className="btn btn-ghost" type="submit" name="decision" value="same" formNoValidate disabled={pending}>It is the same person</button>
          </div>
          <p className="text-[0.82rem] text-ink-soft">&ldquo;The same person&rdquo; adds the course and batch to the student already on this address. Their name stays as it is.</p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary" type="submit" disabled={pending}>{pending ? "Adding..." : "Add student"}</button>
          <p className="text-[0.82rem] text-ink-soft">With an account, they join straight away. Without one, they join the first time they sign in with that email. If the address is already used here, you are asked whether this is a different person.</p>
        </div>
      )}

      <div role="status" aria-live="polite">
        {state.status === "error" && (
          <p className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-[0.92rem] text-danger">{state.message}</p>
        )}
      </div>
    </form>
  );
}
