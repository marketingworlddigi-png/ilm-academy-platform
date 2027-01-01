import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { Flash, flashFrom } from "@/components/admin/ui";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { RESOURCE_KINDS } from "@/modules/library/schemas";
import { coverPublicUrl } from "@/modules/library/urls";
import {
  RESOURCE_VIEWS, VIEW_LABEL, hasMainFile, listQuery, pageCount, pageRange, parseState, rowState, searchFilter,
  type ListRow, type ListState, type ResourceView,
} from "@/modules/library/admin-list";
import { linksReady } from "@/modules/library/external";
import { bulkResources, createResource } from "../../resource-actions";
import { ResourceFields } from "./resource-fields";
import { SelectAll } from "./select-all";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Resources | Admin", robots: { index: false, follow: false } };

const KIND_LABEL: Record<string, string> = { book: "Book", note: "Note", pdf: "PDF", document: "Document", audio: "Audio", other: "Other" };
const TIER_LABEL: Record<string, string> = { free: "Free", premium: "Premium", academy: "Academy" };
const BASE_COLUMNS = "id, title, title_ur, kind, status, access_tier, storage_path, cover_path, updated_at";
type Row = ListRow & { title: string; kind: string; access_tier: string; cover_path: string | null; updated_at: string };

export default async function ResourcesPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const state = parseState(sp);
  const base = href(locale, "/admin/resources");

  // Web links (migration 48) count as a main file. Before it is run the flag column does not exist and must not be asked for.
  const withLinks = await linksReady(supabase);
  const columns = withLinks ? `${BASE_COLUMNS}, has_external_file` : BASE_COLUMNS;

  // One query shape for the list and for every tab count, so the same filters apply to both.
  const query = (head: boolean) => supabase.from("resources").select(columns, { count: "exact", head }).is("deleted_at", null);
  type Q = ReturnType<typeof query>;
  const narrow = (b: Q, view: ResourceView, s: ListState): Q => {
    let x = b;
    if (s.kind) x = x.eq("kind", s.kind);
    if (s.q) x = x.or(searchFilter(s.q));
    if (view === "ready") x = withLinks ? x.eq("status", "draft").or("storage_path.not.is.null,has_external_file.eq.true") : x.eq("status", "draft").not("storage_path", "is", null);
    else if (view === "nofile") x = (withLinks ? x.eq("has_external_file", false) : x).eq("status", "draft").is("storage_path", null);
    else if (view === "published" || view === "archived") x = x.eq("status", view);
    return x;
  };

  const [counts, { data: boards }, { data: levels }, { data: links }] = await Promise.all([
    Promise.all(RESOURCE_VIEWS.map((v) => narrow(query(true), v, state).then((r) => r.count ?? 0))),
    supabase.from("boards").select("id, name_en").order("sort_order").order("name_en"),
    supabase.from("levels").select("id, board_id, name_en").order("sort_order").order("name_en"),
    supabase.from("level_subjects").select("level_id, subjects(id, name_en)"),
  ]);
  const total = counts[RESOURCE_VIEWS.indexOf(state.view)] ?? 0;
  const pages = pageCount(total);
  const page = Math.min(state.page, pages); // after a bulk change the last page can disappear
  const [from, to] = pageRange(page);
  const { data: rows } = total === 0 ? { data: [] } : await narrow(query(false), state.view, state).order("created_at", { ascending: false }).range(from, to);
  const list = (rows ?? []) as unknown as Row[];

  const here = (over: Partial<ListState>) => `${base}${listQuery({ ...state, page: 1, ...over })}`;
  const tabs = RESOURCE_VIEWS.map((v, i) => ({ key: v, label: VIEW_LABEL[v], count: counts[i], href: here({ view: v }) }));
  const filtered = Boolean(state.q || state.kind);

  return (
    <Page>
      <PageHead kicker="Library" title="Resources"
        intro="Books, notes and files. Tick the ones that are ready to go and publish many at once, or open one to change its details, cover or file. A resource becomes public when its main file is uploaded, or linked from another site such as Google Drive, and you publish it." />
      <Flash error={error} notice={notice} />

      <FilterTabs tabs={tabs} active={state.view} label="Resources by state" />

      <form action={base} method="get" className="mb-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="show" value={state.view} />
        <div className="min-w-[13rem] flex-1">
          <label className="label" htmlFor="r-q">Search</label>
          <input className="field" id="r-q" name="q" type="search" defaultValue={state.q ?? ""} placeholder="Title or author" maxLength={80} />
        </div>
        <div>
          <label className="label" htmlFor="r-kind">Type</label>
          <select className="field" id="r-kind" name="kind" defaultValue={state.kind ?? ""}>
            <option value="">All types</option>
            {RESOURCE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
        </div>
        <button className="btn btn-primary" type="submit">Search</button>
        {filtered && <Link className="btn btn-ghost" href={`${base}${listQuery({ view: state.view })}`}>Clear</Link>}
      </form>

      {list.length === 0 ? (
        <Empty icon="upload" title={filtered ? "Nothing matches that search" : "Nothing in this list"}>
          {filtered ? "Try fewer words, or clear the search and the type." : state.view === "all" ? "Add a resource below to start the library." : "Resources that fit this state will show up here."}
        </Empty>
      ) : (
        <form id="bulk" action={bulkResources}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="show" value={state.view} />
          <input type="hidden" name="kind" value={state.kind ?? ""} />
          <input type="hidden" name="q" value={state.q ?? ""} />
          <input type="hidden" name="page" value={page} />

          <Panel flush title={`${total.toLocaleString("en-PK")} ${total === 1 ? "resource" : "resources"}`} hint={`Showing ${from + 1} to ${from + list.length}`}
            action={<SelectAll formId="bulk" label="Select this page" />}>
            <ul className="divide-y divide-line">
              {list.map((r) => {
                const st = rowState(r);
                const cover = coverPublicUrl(r.cover_path, r.updated_at);
                return (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.title}`} className="h-4 w-4 shrink-0 accent-[var(--primary)]" />
                    {cover
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={cover} alt="" width={40} height={56} loading="lazy" className="h-14 w-10 shrink-0 rounded border border-line object-cover" />
                      : <span aria-hidden className="flex h-14 w-10 shrink-0 items-center justify-center rounded border border-dashed border-line bg-paper-2 text-center text-[0.8rem] font-semibold uppercase leading-tight text-ink-soft">No cover</span>}
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                      <div className="min-w-0 flex-1 max-sm:!basis-full">
                        <Link className="line-clamp-2 font-medium hover:underline" href={href(locale, `/admin/resources/${r.id}`)}>{r.title}</Link>
                        <span className="text-[0.8rem] text-ink-soft">{KIND_LABEL[r.kind] ?? r.kind} · {TIER_LABEL[r.access_tier] ?? r.access_tier}{hasMainFile(r) ? (r.storage_path ? "" : " · web link") : " · no file yet"}</span>
                      </div>
                      <Pill tone={st.tone}>{st.label}</Pill>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper p-3 shadow-lg">
            <span className="me-1 text-[0.86rem] text-ink-soft max-sm:sr-only">With the ticked resources:</span>
            <button className="btn btn-primary max-sm:flex-1" type="submit" name="op" value="publish">Publish</button>
            <button className="btn btn-ghost max-sm:flex-1" type="submit" name="op" value="draft">Move to draft</button>
          </div>
        </form>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[0.86rem]">
          {page > 1 ? <Link className="btn btn-ghost" href={here({ page: page - 1 })}>Previous</Link> : <span />}
          <span className="text-ink-soft">Page {page} of {pages}</span>
          {page < pages ? <Link className="btn btn-ghost" href={here({ page: page + 1 })}>Next</Link> : <span />}
        </nav>
      )}

      <Panel title="Add a resource" hint="It starts as a draft. Add the main file (an upload or a web link) on the next screen, then publish." className="mt-8">
        <form action={createResource} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="locale" value={locale} />
          <ResourceFields boards={boards ?? []} levels={levels ?? []} links={links ?? []} />
          <div className="flex items-end"><button className="btn btn-primary" type="submit">Create draft</button></div>
        </form>
      </Panel>
    </Page>
  );
}
