import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isMissingMigration } from "./errors";
import { call } from "./data";
import type { ReportCard } from "./report-types";

// Terms, tests, marks and report cards (migration 38). Reads go through row-level security (staff with the Classes scope only);
// students read their own published cards through `my_report_cards`. Every change goes through a function.

export type TermStatus = "draft" | "published";

export type TermRow = {
  id: string; academy_id: string; title: string; starts_on: string; ends_on: string; pass_percent: number;
  status: TermStatus; published_at: string | null; created_at: string; tests: number;
};

export type AssessmentRow = {
  id: string; term_id: string; batch_id: string | null; subject: string; title: string; max_marks: number; held_on: string | null; marked: number;
};

export type MarkSheetRow = { student_id: string; full_name: string; marks: number | null; absent: boolean; note: string | null };
export type ResultRow = {
  student_id: string; full_name: string; tests_marked: number; max_total: number; marks_total: number; percent: number | null;
  grade: string | null; passed: boolean | null; has_remark: boolean;
};

const TERM_COLS = "id, academy_id, title, starts_on, ends_on, pass_percent, status, published_at, created_at";

/** Every term of the academy, newest first, with how many tests each has. Null when migration 38 has not been run. */
export const getTerms = cache(async (academyId: string): Promise<TermRow[] | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("report_terms").select(`${TERM_COLS}, report_assessments(count)`).eq("academy_id", academyId)
    .order("ends_on", { ascending: false }).order("created_at", { ascending: false });
  if (error) {
    if (!isMissingMigration(error)) console.error("terms read failed", error.code, error.message);
    return null;
  }
  return (data ?? []).map((t): TermRow => {
    const { report_assessments, ...rest } = t as typeof t & { report_assessments: { count: number }[] | null };
    return { ...(rest as Omit<TermRow, "tests">), pass_percent: Number(rest.pass_percent), tests: report_assessments?.[0]?.count ?? 0 };
  });
});

export const getTerm = cache(async (academyId: string, termId: string): Promise<TermRow | null> => {
  const all = await getTerms(academyId);
  return all?.find((t) => t.id === termId) ?? null;
});

/** The tests of a term in subject order, each with how many students have a mark (or an absence) entered. */
export const getAssessments = cache(async (termId: string): Promise<AssessmentRow[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("report_assessments").select("id, term_id, batch_id, subject, title, max_marks, held_on").eq("term_id", termId)
    .order("subject").order("held_on", { ascending: true, nullsFirst: false }).order("title");
  const rows = data ?? [];
  const counts = await Promise.all(rows.map(async (a) => {
    const { count } = await supabase.from("report_marks").select("student_id", { count: "exact", head: true }).eq("assessment_id", a.id).or("marks.not.is.null,absent.eq.true");
    return count ?? 0;
  }));
  return rows.map((a, i): AssessmentRow => ({ ...(a as Omit<AssessmentRow, "marked">), max_marks: Number(a.max_marks), marked: counts[i] }));
});

export const getAssessment = cache(async (termId: string, id: string): Promise<AssessmentRow | null> => {
  const all = await getAssessments(termId);
  return all.find((a) => a.id === id) ?? null;
});

export const getMarkSheet = cache(async (assessmentId: string): Promise<MarkSheetRow[] | null> => {
  const rows = await call<MarkSheetRow[]>("assessment_sheet", { p_assessment: assessmentId });
  return rows ? rows.map((r) => ({ ...r, marks: r.marks === null ? null : Number(r.marks) })) : null;
});

export const getResults = cache(async (termId: string): Promise<ResultRow[] | null> => {
  const rows = await call<ResultRow[]>("term_results", { p_term: termId });
  return rows ? rows.map((r) => ({ ...r, max_total: Number(r.max_total), marks_total: Number(r.marks_total), percent: r.percent === null ? null : Number(r.percent) })) : null;
});

/** One student's card for staff, in any state of the term. */
export const getStaffCard = cache((termId: string, studentId: string) => call<ReportCard>("staff_report_card", { p_term: termId, p_student: studentId }));
/** The signed-in student's published cards in one academy, newest term first. */
export const getMyCards = cache(async (academyId: string): Promise<ReportCard[]> => (await call<ReportCard[]>("my_report_cards", { p_academy: academyId })) ?? []);

export const TERM_LABEL: Record<TermStatus, string> = { draft: "Draft: students cannot see it", published: "Published" };
export const TERM_TONE: Record<TermStatus, "ok" | "neutral"> = { draft: "neutral", published: "ok" };

export const CONDUCT_LABEL = { excellent: "Excellent", good: "Good", satisfactory: "Satisfactory", needs_improvement: "Needs improvement" } as const;
