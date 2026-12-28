import { msg } from "@/lib/i18n/format";

// Words and shapes for the parent view (migration 39). No server-only import, so any page may use them.

export type Relation = "father" | "mother" | "guardian";
export const RELATIONS: Relation[] = ["father", "mother", "guardian"];
export const RELATION_MSG: Record<Relation, string> = { father: msg("Father"), mother: msg("Mother"), guardian: msg("Guardian") };
/** The academy's own dashboard is plain English. */
export const RELATION_LABEL: Record<Relation, string> = { father: "Father", mother: "Mother", guardian: "Guardian" };

export type ParentLinkStatus = "pending" | "active" | "expired";

/** One row of the academy's list: a parent who is linked, or a code still waiting to be used. */
export type ParentLinkRow = {
  link_id: string; student_id: string; student_name: string; parent_id: string | null; parent_name: string | null; relation: Relation;
  status: ParentLinkStatus; code: string | null; expires_at: string; claimed_at: string | null; created_at: string;
};

/** A child the signed-in parent follows. "available" is false while the academy's plan or the student's standing means nothing can be shown. */
export type ChildRow = {
  link_id: string; academy_id: string; academy_name: string; academy_slug: string; student_id: string; student_name: string; relation: Relation; available: boolean;
};

/** ABCD2345 is shown as ABCD-2345 so it is easy to read out and to type. */
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
