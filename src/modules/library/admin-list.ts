import { RESOURCE_KINDS } from "./schemas";

// The platform admin's Resources screen: which rows to show, how to page them and what a "publish selected" click may do.
// Everything here is plain and testable. The page and the server action only call it.

export const RESOURCE_PAGE_SIZE = 50;
/** Most rows one bulk click may change. Keeps a single request small on a free Workers plan. */
export const BULK_LIMIT = 100;

export const RESOURCE_VIEWS = ["all", "ready", "nofile", "published", "archived"] as const;
export type ResourceView = (typeof RESOURCE_VIEWS)[number];
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

export const VIEW_LABEL: Record<ResourceView, string> = {
  all: "All", ready: "Ready to publish", nofile: "Waiting for a file", published: "Published", archived: "Archived",
};

export type ListState = { view: ResourceView; kind: ResourceKind | null; q: string | null; page: number };

type Param = string | string[] | undefined;
const one = (v: Param): string => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseView(v: Param): ResourceView {
  const s = one(v);
  return (RESOURCE_VIEWS as readonly string[]).includes(s) ? (s as ResourceView) : "all";
}

export function parseKind(v: Param): ResourceKind | null {
  const s = one(v);
  return (RESOURCE_KINDS as readonly string[]).includes(s) ? (s as ResourceKind) : null;
}

export function parsePage(v: Param): number {
  const n = Number.parseInt(one(v), 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 2000) : 1;
}

/**
 * What the admin typed, made safe to drop into a PostgREST `or(...)` filter. Commas, brackets, quotes and the LIKE wildcards would
 * change the meaning of the filter, so they become spaces. Anything shorter than two characters is ignored.
 */
export function searchTerm(v: Param): string | null {
  const s = one(v).replace(/[,()%_*\\"'`:;]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return s.length >= 2 ? s : null;
}

export function parseState(sp: Record<string, Param>): ListState {
  return { view: parseView(sp.show), kind: parseKind(sp.kind), q: searchTerm(sp.q), page: parsePage(sp.page) };
}

/** The query string for a list state, leaving out whatever is already the default. */
export function listQuery(s: Partial<ListState>): string {
  const p = new URLSearchParams();
  if (s.view && s.view !== "all") p.set("show", s.view);
  if (s.kind) p.set("kind", s.kind);
  if (s.q) p.set("q", s.q);
  if (s.page && s.page > 1) p.set("page", String(s.page));
  const out = p.toString();
  return out ? `?${out}` : "";
}

export const pageCount = (total: number, size: number = RESOURCE_PAGE_SIZE): number => Math.max(1, Math.ceil(total / size));
export const pageRange = (page: number, size: number = RESOURCE_PAGE_SIZE): [number, number] => [(page - 1) * size, page * size - 1];

/** The `or(...)` text that matches a search term in the title (any language) or the author. */
export const searchFilter = (term: string): string => `title.ilike.%${term}%,title_ur.ilike.%${term}%,title_ar.ilike.%${term}%,author.ilike.%${term}%`;

/** `has_external_file` is only present once migration 48 has been run, so it is optional everywhere. */
export type ListRow = { id: string; status: string; storage_path: string | null; has_external_file?: boolean | null };

/** A book has its main file when it is uploaded or when it is kept on another site as a web link. */
export const hasMainFile = (r: Pick<ListRow, "storage_path" | "has_external_file">): boolean => !!r.storage_path || r.has_external_file === true;

/** The one-word state of a row, shown in the list. */
export function rowState(r: Pick<ListRow, "status" | "storage_path" | "has_external_file">): { label: string; tone: "ok" | "warn" | "neutral" | "info" } {
  if (r.status === "published") return { label: "Published", tone: "ok" };
  if (r.status === "archived") return { label: "Archived", tone: "neutral" };
  return hasMainFile(r) ? { label: "Ready to publish", tone: "info" } : { label: "Needs its file", tone: "warn" };
}

export type BulkOp = "publish" | "draft";
export type BulkPlan = { apply: string[]; skipped: { noFile: number; already: number; missing: number } };

/**
 * Decides which of the chosen rows a bulk click may change. A book without its main file is never published (the single-book
 * action refuses it too). Rows that are already in the target state are left alone. Ids that no longer exist are counted.
 */
export function planBulk(op: BulkOp, chosen: string[], rows: ListRow[]): BulkPlan {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const plan: BulkPlan = { apply: [], skipped: { noFile: 0, already: 0, missing: 0 } };
  for (const id of new Set(chosen)) {
    const r = byId.get(id);
    if (!r) { plan.skipped.missing++; continue; }
    if (op === "publish") {
      if (r.status === "published") plan.skipped.already++;
      else if (!hasMainFile(r)) plan.skipped.noFile++;
      else plan.apply.push(id);
    } else if (r.status === "draft") plan.skipped.already++;
    else plan.apply.push(id);
  }
  return plan;
}

const plural = (n: number, one_: string, many: string) => `${n} ${n === 1 ? one_ : many}`;

/** The sentence shown after a bulk click. */
export function bulkMessage(op: BulkOp, done: number, plan: BulkPlan): string {
  const s = plan.skipped;
  const parts: string[] = [];
  if (s.noFile) parts.push(`${plural(s.noFile, "has", "have")} no main file`);
  if (s.already) parts.push(`${plural(s.already, "is", "are")} already ${op === "publish" ? "published" : "a draft"}`);
  if (s.missing) parts.push(`${plural(s.missing, "was", "were")} not found`);
  const head = done === 0 ? "Nothing changed."
    : op === "publish" ? `Published ${plural(done, "resource", "resources")}.` : `Moved ${plural(done, "resource", "resources")} back to draft.`;
  return parts.length ? `${head} Left alone: ${parts.join(", ")}.` : head;
}
