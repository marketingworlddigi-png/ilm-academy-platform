// Enquiries and reviews (migration 42): the limits and row shapes shared by the public question form, the server actions and the pages.
// No server-only imports, so client components can use it.

import { FORMATS } from "@/content/academy/trial";

/** A question form sent faster than this is treated as a robot: a person needs a few seconds to type a question. */
export const ENQUIRY_MIN_FILL_MS = 3000;

export const REVIEW_BODY_MIN = 10;
export const REVIEW_BODY_MAX = 600;
export const REVIEW_REPLY_MAX = 600;
export const REVIEW_WAIT_DAYS = 7;
export const STAR_VALUES = [5, 4, 3, 2, 1] as const;

/** What the public question form shows after a send (useActionState). */
export type AskState = { status: "idle" | "sent" | "error"; message: string };

export type EnquiryStatus = "new" | "handled";

/**
 * What a request in the inbox is. The academy website's free-trial and enrollment forms both land in the question inbox, and the
 * database keeps one message, so the form writes a heading as the first line (see trial-actions) and this reads it back. A message with
 * no such heading, such as the contact form's, is a plain question.
 */
export type EnquiryKind = "trial" | "enroll" | "question";
export const ENQUIRY_HEADING: Record<Exclude<EnquiryKind, "question">, string> = { trial: "FREE TRIAL REQUEST", enroll: "ENROLLMENT REQUEST" };
export const ENQUIRY_KIND_LABEL: Record<EnquiryKind, string> = { trial: "Free trial", enroll: "Enrollment", question: "Question" };
export const ENQUIRY_KINDS: EnquiryKind[] = ["trial", "enroll", "question"];

export function enquiryKind(message: string): EnquiryKind {
  const first = message.trimStart().split("\n", 1)[0].trim();
  if (first === ENQUIRY_HEADING.trial) return "trial";
  if (first === ENQUIRY_HEADING.enroll) return "enroll";
  return "question";
}

/** The message without its heading line, because the page already says what kind of request it is. */
export function enquiryBody(message: string): string {
  return enquiryKind(message) === "question" ? message : message.trimStart().split("\n").slice(1).join("\n").trim();
}

/** What a free-trial or enrollment request says, read back from the labelled lines the form wrote (see trial-actions). */
export type RequestDetails = {
  learner: string | null;
  /** The learner's own name, when the request is for someone other than the person who asked (a child, children or another adult). The name on the request itself is then the person who asked. Null for "Myself" and for requests made before the form asked. */
  learnerName: string | null;
  level: string | null;
  /** The learner's own gender as the form recorded it; "both" means more than one child, boys and girls. Null for a request that did not ask. */
  learnerGender: "male" | "female" | "both" | null;
  /** The course they asked about, or null when they were not sure yet. */
  course: string | null; format: string | null;
  teacher: string | null; zone: string | null; days: string | null; times: string | null; note: string | null;
};

type TextField = Exclude<keyof RequestDetails, "learnerGender">;
const REQUEST_FIELDS: Record<string, TextField | "wants" | "gender"> = {
  learner: "learner", "learner name": "learnerName", "learner gender": "gender", level: "level", wants: "wants", teacher: "teacher", "time zone": "zone", days: "days", times: "times", note: "note",
};

/**
 * The answers inside a trial or enrollment request. The form packs them into lines such as "Learner: Myself, age 18", so the dashboard can
 * show them next to the add-student form and choose the course they asked for. Lines it does not know are ignored, and a plain question
 * gives back nothing, so an older or edited message never breaks the page.
 */
export function parseRequest(message: string): RequestDetails | null {
  if (enquiryKind(message) === "question") return null;
  const out: RequestDetails = { learner: null, learnerName: null, learnerGender: null, level: null, course: null, format: null, teacher: null, zone: null, days: null, times: null, note: null };
  let inNote = false;
  for (const line of enquiryBody(message).split(/\r?\n/)) {
    const m = /^([A-Za-z ]{2,16}):\s*(.*)$/.exec(line);
    // The note is always the last answer, so once it starts nothing in it is read as another field.
    const field: TextField | "wants" | "gender" | undefined = m && !inNote ? REQUEST_FIELDS[m[1].trim().toLowerCase()] : undefined;
    if (field) {
      inNote = field === "note";
      const value = m![2].trim();
      if (field === "wants") {
        // "Wants: <course>, <format>": the course name may hold a comma of its own, so the format is taken from the end.
        const fmt = FORMATS.find((f) => value.endsWith(`, ${f.label}`));
        const course = (fmt ? value.slice(0, -(fmt.label.length + 2)) : value).trim();
        out.course = course && course.toLowerCase() !== "not sure yet" ? course : null;
        out.format = fmt?.label ?? null;
      } else if (field === "gender") {
        const g = value.toLowerCase();
        out.learnerGender = g === "male" || g === "female" || g === "both" ? g : null;
      } else {
        out[field] = value || null;
      }
    } else if (inNote && line.trim() !== "") {
      // A note can run over several lines; everything after "Note:" belongs to it.
      out.note = `${out.note ?? ""}\n${line.trim()}`.trim();
    }
  }
  return out;
}

/** One row of the academy's question inbox (enquiry_inbox). */
export type EnquiryRow = {
  id: string; full_name: string; phone: string | null; email: string | null; message: string; course_title: string | null;
  status: EnquiryStatus; note: string | null; handled_at: string | null; created_at: string;
};

/** One row of the academy's review inbox (review_inbox): hidden reviews are included. */
export type ReviewRow = {
  id: string; student_name: string; rating: number; body: string; hidden: boolean; hidden_reason: string | null;
  reply: string | null; replied_at: string | null; created_at: string; updated_at: string;
};

/** The review a student wrote (my_review_state). */
export type MyReview = {
  id: string; rating: number; body: string; hidden: boolean; hidden_reason: string | null;
  reply: string | null; replied_at: string | null; created_at: string; updated_at: string;
};

/** What a student may do about a review at one academy. Null from the database means they are not an active student there. */
export type MyReviewState = { eligible: boolean; eligible_from: string; review: MyReview | null };

export type PublicReview = { id: string; rating: number; body: string; name: string; created_at: string; reply: string | null; replied_at: string | null };

/** What an academy's public page shows (public_reviews): only reviews the academy has not hidden are counted. */
export type PublicReviews = { count: number; average: number | null; stars: Record<"1" | "2" | "3" | "4" | "5", number>; items: PublicReview[] };

/** "2.0" and 2 both read "2"; 4.5 stays "4.5". The average comes from the database already rounded to one decimal. */
export const averageText = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));
