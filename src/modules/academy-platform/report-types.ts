import { msg } from "@/lib/i18n/format";

// The shape of a report card and the words students read on it. No server-only code here, so the card sheet and any page can import it.

export type Conduct = "excellent" | "good" | "satisfactory" | "needs_improvement";

export type CardTest = { id: string; title: string; held_on: string | null; max: number; marks: number | null; absent: boolean; note: string | null };
export type CardSubject = { subject: string; tests: CardTest[]; max_total: number; marks_total: number; percent: number | null; grade: string | null };
export type CardAttendance = { present: number; late: number; absent: number; excused: number; percent: number | null };

export type ReportCard = {
  academy_id: string; term_id: string; title: string; starts_on: string; ends_on: string; pass_percent: number; status: "draft" | "published";
  published_at: string | null; student_id: string; student_name: string; subjects: CardSubject[];
  max_total: number; marks_total: number; percent: number | null; grade: string | null; passed: boolean | null;
  attendance: CardAttendance | null; remark: string | null; conduct: Conduct | null;
};

export const CONDUCT_MSG: Record<Conduct, string> = {
  excellent: msg("Excellent"), good: msg("Good"), satisfactory: msg("Satisfactory"), needs_improvement: msg("Needs improvement"),
};

/** Fixed bands, the same ones the database uses. Shown at the foot of every card so a grade is never a mystery. */
export const GRADE_BANDS: [grade: string, from: number][] = [["A+", 90], ["A", 80], ["B", 70], ["C", 60], ["D", 50], ["E", 40], ["F", 0]];

/** 30.5 stays 30.5, 45.0 becomes 45. */
export const figure = (n: number | string | null | undefined): string => (n === null || n === undefined ? "" : String(Number(n)));
