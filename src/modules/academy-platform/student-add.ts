// Adding one student by hand. The database (import_students) does the real checking and the permission test; this reads the form, runs the
// same rules first so a mistake is explained before anything is sent, and writes the message the person sees afterwards. Pure functions,
// no server code, so they are easy to test and safe to share with the client form.

import type { ImportRow } from "./student-csv";

/** "male" is a brother, "female" a sister; empty means the academy has not said. */
export type StudentGender = "" | "male" | "female";

export type AddStudentFields = { name: string; email: string; phone: string; gender: StudentGender; course_id: string; batch_id: string };

/** How a second person is related to the owner of an email address that is already used. "self" is the account holder. */
export type FamilyRelation = "child" | "spouse" | "parent" | "sibling" | "other";

export const FAMILY_RELATIONS: { value: FamilyRelation; label: string; short: string }[] = [
  { value: "child", label: "Their child", short: "Child" },
  { value: "spouse", label: "Their husband or wife", short: "Husband or wife" },
  { value: "parent", label: "Their parent", short: "Parent" },
  { value: "sibling", label: "Their brother or sister", short: "Brother or sister" },
  { value: "other", label: "Another family member", short: "Family member" },
];

/** The small badge on the Students list for someone who shares a family's email address. */
export const familyBadge = (relation: string | null | undefined): string =>
  `Family · ${FAMILY_RELATIONS.find((r) => r.value === relation)?.short ?? "Family member"}`;

/** Who the academy already has on an email address, as the database lists them. */
export type SharedPerson = { name: string | null; relation: string; state: string };

/**
 * What the form shows after it was sent. On an error the typed values come back so nobody has to type them again. "choose" means the
 * email address already belongs to someone here under another name: the form asks whether this is the same person or someone else.
 */
export type AddStudentState =
  | { status: "idle" }
  | { status: "error"; message: string; fields: AddStudentFields }
  | { status: "choose"; fields: AddStudentFields; sharing: SharedPerson[]; message?: string };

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

/** Anything but one of the five relations is treated as "not chosen", so a hand-edited form cannot store a sixth. */
export const asRelation = (v: unknown): FamilyRelation | "" =>
  FAMILY_RELATIONS.some((r) => r.value === v) ? (v as FamilyRelation) : "";

/** The answer to "same person, or someone else on this email?". Empty until the form has asked. */
export function readDecision(fd: FormData): { decision: "" | "same" | "different"; relation: FamilyRelation | "" } {
  const d = clean(fd.get("decision"), 10);
  return { decision: d === "same" || d === "different" ? d : "", relation: asRelation(clean(fd.get("relation"), 10)) };
}

/** Letter case and extra spaces do not make a different person. */
export const sameName = (a: string | null | undefined, b: string | null | undefined): boolean =>
  (a ?? "").trim().replace(/\s+/g, " ").toLowerCase() === (b ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** True when the email is already used here and nobody on it has the typed name: the academy has to say who this is. */
export const needsChoice = (name: string, sharing: SharedPerson[]): boolean =>
  sharing.length > 0 && !sharing.some((p) => sameName(p.name, name));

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

/**
 * What the Edit student page sends. "managed" is true for a family learner the academy created: only those can have a name, a relation
 * and a family email changed here. A student with their own account keeps their own name and sign-in email, so the page does not send them.
 */
export type EditStudentFields = { managed: boolean; name: string; family_email: string; relation: FamilyRelation | ""; phone: string; gender: StudentGender };

/** Reads the Edit student form. Lengths are capped like the add form. */
export function readEditStudent(fd: FormData): EditStudentFields {
  return {
    managed: fd.get("managed") === "1",
    name: clean(fd.get("name"), 200),
    family_email: clean(fd.get("family_email"), 300),
    relation: asRelation(clean(fd.get("relation"), 10)),
    phone: clean(fd.get("phone"), 60),
    gender: asGender(clean(fd.get("gender"), 10)),
  };
}

/** The first thing wrong with an edit, in plain words, or null when it can be sent. The database checks the same rules again. */
export function checkEdit(f: EditStudentFields): string | null {
  if (f.managed) {
    if (f.name === "") return "Write the student's name.";
    if (f.name.length < 2 || f.name.length > 120) return "The name must be 2 to 120 characters.";
    if (f.family_email === "") return "Write the family's email address.";
    if (!EMAIL.test(f.family_email) || f.family_email.length > 254) return "That email address does not look right.";
    if (f.relation === "") return "Choose how this person is related to the email address.";
  }
  if (f.phone !== "" && !PHONE.test(f.phone)) return "That phone number does not look right. Use digits, and a + at the start for the country code.";
  return null;
}

/**
 * The arguments for the database function. Phone and brother or sister are always sent (empty clears them); the name, relation and family
 * email only for a family learner, because the database refuses them for anyone who signs in with their own account.
 */
export const editArgs = (f: EditStudentFields) => ({
  p_phone: f.phone,
  p_gender: f.gender,
  p_name: f.managed ? f.name : null,
  p_relation: f.managed ? f.relation : null,
  p_family_email: f.managed ? f.family_email : null,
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

/** What is said after a second person was added on an email address that already had someone. */
export function familyAddedMessage(f: AddStudentFields, courseTitle: string | null): string {
  return `${f.name} has been added as a separate student on ${f.email.toLowerCase()}${courseTitle ? `, enrolled in ${courseTitle}` : ""}. Their classes, attendance, fees and report cards are kept apart from everyone else on that address, and emails about them go to that address.`;
}
