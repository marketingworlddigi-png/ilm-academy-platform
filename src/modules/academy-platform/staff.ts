import { SCOPES, type Scope } from "./data";

// What an owner can give a helper, in plain English for the dashboard. The keys are the five areas migration 31 allows.
export const SCOPE_LABEL: Record<Scope, { name: string; hint: string }> = {
  students: { name: "Students", hint: "See the student list, suspend or reinstate students, import and export them" },
  admissions: { name: "Applications", hint: "Read applications and approve or decline them" },
  classes: { name: "Classes and attendance", hint: "Make batches, set the timetable, add live-class links, mark attendance" },
  fees: { name: "Fees", hint: "Charge fees, record and approve payments, print receipts, see reports" },
  announcements: { name: "Announcements", hint: "Post notices to all students or to one course" },
};

/** The ready-made helper roles in the invite form. "custom" takes whatever boxes are ticked. */
export const HELPER_PRESETS = {
  accountant: { title: "Accountant", scopes: ["fees"] as Scope[] },
  assistant: { title: "Assistant", scopes: ["students", "admissions", "classes"] as Scope[] },
} as const;

export const INVITE_KINDS = ["teacher", "admin", "accountant", "assistant", "custom"] as const;
export type InviteKind = (typeof INVITE_KINDS)[number];

/** Keeps only real scope names, in the order the form lists them. */
export function cleanScopes(values: readonly FormDataEntryValue[]): Scope[] {
  const wanted = new Set(values.map(String));
  return SCOPES.filter((s) => wanted.has(s));
}

/** "Fees" or "Students, Applications and Classes and attendance", for a list row. */
export function scopeSummary(scopes: readonly string[] | null | undefined): string {
  const names = SCOPES.filter((s) => scopes?.includes(s)).map((s) => SCOPE_LABEL[s].name);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
