// Adding one student by hand. The database (import_students) does the real checking and the permission test; this reads the form, runs the
// same rules first so a mistake is explained before anything is sent, and writes the message the person sees afterwards. Pure functions,
// no server code, so they are easy to test and safe to share with the client form.

import type { ImportRow } from "./student-csv";

/** "male" is a brother, "female" a sister; empty means the academy has not said. */
export type StudentGender = "" | "male" | "female";

export type AddStudentFields = { name: string; email: string; phone: string; gender: StudentGender; course_id: string; batch_id: string };

/** What the form shows after it was sent. On an error the typed values come back so nobody has to type them again. */
export type AddStudentState = { status: "idle" } | { status: "error"; message: string; fields: AddStudentFields };

export const NO_FIELDS: AddStudentFields = { name: "", email: "", phone: "", gender: "", course_id: "", batch_id: "" };

// The same rules as the database function, so the two cannot disagree.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^\+?[0-9 ()-]{7,20}$/;

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

/** Anything but male or female is treated as "not said", so a hand-edited form cannot send a third value. */
export const asGender = (v: unknown): StudentGender => (v === "male" || v === "female" ? v : "");

/** Reads the form. Lengths are capped so a pasted wall of text cannot travel any further. */
export function readAddStudent(fd: FormData): AddStudentFields {
  return {
    name: clean(fd.get("name"), 200),
    email: clean(fd.get("email"), 300),
    phone: clean(fd.get("phone"), 60),
    gender: asGender(clean(fd.get("gender"), 10)),
    course_id: clean(fd.get("course_id"), 60),
    batch_id: clean(fd.get("batch_id"), 60),
  };
}

/** The first thing wrong with the details, in plain words, or null when they can be sent. */
export function checkStudent(f: AddStudentFields): string | null {
  if (f.name === "") return "Write the student's name.";
  if (f.name.length < 2 || f.name.length > 120) return "The name must be 2 to 120 characters.";
  if (f.email === "") return "Write the student's email address. They sign in with it.";
  if (!EMAIL.test(f.email) || f.email.length > 254) return "That email address does not look right.";
  if (f.phone !== "" && !PHONE.test(f.phone)) return "That phone number does not look right. Use digits, and a + at the start for the country code.";
  return null;
}

/** The single line the database expects. The gender is sent only when it was chosen, so an empty choice never wipes an earlier one. */
export const studentRow = (f: AddStudentFields): ImportRow & { gender?: string } => ({
  name: f.name, email: f.email, phone: f.phone, ...(f.gender ? { gender: f.gender } : {}),
});

export type AddOutcome = { joined: number; waiting: number; skipped: number; problems?: { reason: string }[] };

/** What the database said about the one student: where to go next and what to tell the person. */
export function addedMessage(
  outcome: AddOutcome, f: AddStudentFields, courseTitle: string | null,
): { ok: true; waiting: boolean; message: string } | { ok: false; message: string } {
  if (outcome.skipped > 0) return { ok: false, message: outcome.problems?.[0]?.reason ?? "That student could not be added." };
  if (outcome.joined > 0) {
    return { ok: true, waiting: false, message: `${f.name} has joined your academy${courseTitle ? ` and is enrolled in ${courseTitle}` : ""}.` };
  }
  if (outcome.waiting > 0) {
    return {
      ok: true, waiting: true,
      message: `${f.name} has no account yet, so they are on the waiting list. They join your academy${courseTitle ? `, in ${courseTitle},` : ""} the first time they sign in with ${f.email.toLowerCase()}.`,
    };
  }
  return { ok: false, message: "No student was added." };
}
