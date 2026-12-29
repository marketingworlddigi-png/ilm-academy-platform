import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Pill, Stat, type Tone } from "@/components/dash/ui";
import { getStudents, requireScope } from "@/modules/academy-platform/data";
import { ago, fmtDay, initials, whatsappLink } from "@/modules/academy-platform/format";
import { STUDENT_STATUS_LABEL } from "@/modules/academy-platform/schemas";
import { familyBadge } from "@/modules/academy-platform/student-add";
import type { StudentRow } from "@/modules/academy-platform/types";
import { setStudentGender, setStudentStatus } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Students", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { active: "ok", pending: "gold", suspended: "warn", removed: "neutral" };
const FILTERS = [["all", "Everyone"], ["active", "Active"], ["suspended", "Suspended"], ["removed", "Removed"]] as const;

function matches(s: StudentRow, q: string) {
  if (!q) return true;
  const hay = `${s.full_name ?? ""} ${s.email ?? ""} ${s.phone ?? ""}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

export default async function StudentsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "students");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const filter = FILTERS.some(([k]) => k === sp.status) ? String(sp.status) : "all";
  const p = (path: string) => href(locale, `/academy/${academy.slug}${path}`);

  const students = migrated ? await getStudents(academy.id) : null;
  if (!students) {
    return (
      <Page>
        <PageHead kicker="Students" title="Your students" />
        <Empty icon="alert" title="The student list needs the latest database update">Once it is applied, everyone who joins your academy is listed here.</Empty>
      </Page>
    );
  }

  const live = students.filter((s) => s.status === "active" || s.status === "pending");
  const male = live.filter((s) => s.gender === "male").length;
  const female = live.filter((s) => s.gender === "female").length;
  const unset = live.length - male - female;
  const chip = (on: boolean) => `rounded-full border px-2.5 py-0.5 text-[0.78rem] font-semibold transition-colors ${on ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`;
  const rows = students.filter((s) => (filter === "all" ? s.status !== "removed" : s.status === filter) && matches(s, q));
  const listHref = (status: string, search: string) => {
    const u = new URLSearchParams({ ...(search ? { q: search } : {}), ...(status !== "all" ? { status } : {}) }).toString();
    return p(`/students${u ? `?${u}` : ""}`);
  };

  return (
    <Page>
      <PageHead kicker="Students" title="Your students"
        intro="Everyone who has joined your academy. Suspending a student closes their access to your courses without deleting their progress."
        actions={(
          <>
            <Link className="btn btn-primary" href={p("/students/new")}><Icon name="plus" className="h-4 w-4" /> Add a student</Link>
            <Link className="btn btn-ghost" href={p("/students/import")}><Icon name="upload" className="h-4 w-4" /> Import students</Link>
            <a className="btn btn-ghost" href={p("/students/export")}><Icon name="upload" className="h-4 w-4 rotate-180" /> Download list (CSV)</a>
          </>
        )} />
      <Flash error={error} notice={notice} />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Students" value={live.length.toLocaleString("en-PK")} icon="users" />
        <Stat label="Brothers" value={male.toLocaleString("en-PK")} icon="users" hint="Marked as brothers" />
        <Stat label="Sisters" value={female.toLocaleString("en-PK")} icon="users" hint="Marked as sisters" />
        <Stat label="Suspended" value={students.filter((s) => s.status === "suspended").length} icon="lock" tone={students.some((s) => s.status === "suspended") ? "warn" : "neutral"} />
      </div>

      {unset > 0 && (
        <p className="mt-3 text-[0.88rem] text-ink-soft">
          {unset === 1 ? "1 student has" : `${unset} students have`} no brother or sister set, so they are not in either card. Press Brother or Sister under a name to set it.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter students" className="flex flex-wrap gap-2">
          {FILTERS.map(([k, label]) => (
            <Link key={k} href={listHref(k, q)}
              aria-current={filter === k ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-[0.88rem] font-semibold transition-colors ${filter === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>
              {label}
            </Link>
          ))}
        </nav>
        <form action={p("/students")} method="get" role="search" className="flex w-full max-w-sm items-center gap-2 sm:w-auto">
          {filter !== "all" && <input type="hidden" name="status" value={filter} />}
          <label className="sr-only" htmlFor="student-search">Search students</label>
          <span className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="student-search" name="q" defaultValue={q} placeholder="Name, email or phone" className="field !ps-9" maxLength={80} />
          </span>
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
        <div className="hidden grid-cols-[minmax(0,2.4fr)_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,1fr)_15.5rem] gap-4 border-b border-line bg-paper-2/60 px-5 py-2.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid">
          <span>Student</span><span>Courses</span><span>Lessons done</span><span>Last active</span><span className="text-end">Actions</span>
        </div>
        {rows.length === 0 ? (
          <div className="p-5"><Empty icon="users" title={q ? "No student matches that search" : "No students yet"}>
            {q ? <>Try a different name, email or phone. <Link className="font-semibold text-primary underline" href={listHref(filter, "")}>Clear search</Link></> : "Share your page link. Students who join appear here with their progress."}
          </Empty></div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((s) => {
              const wa = whatsappLink(s.phone);
              return (
                <li key={s.user_id} className="grid gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5 md:grid-cols-[minmax(0,2.4fr)_minmax(0,0.7fr)_minmax(0,0.8fr)_minmax(0,1fr)_15.5rem] md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#dff0f3] font-display text-[1.05rem] text-primary-dark">{initials(s.full_name ?? s.email)}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate font-semibold">{s.full_name ?? "Unnamed student"}</span>
                        <Pill tone={TONE[s.status] ?? "neutral"}>{STUDENT_STATUS_LABEL[s.status] ?? s.status}</Pill>
                        {s.family && <Pill tone="gold">{familyBadge(s.family.relation)}</Pill>}
                      </span>
                      <span className="block truncate text-[0.82rem] text-ink-soft">{s.email ?? "No email"} · Joined {fmtDay(s.joined_at)}</span>
                      <form action={setStudentGender} className="mt-1.5 flex items-center gap-1.5" aria-label={`Brother or sister for ${s.full_name ?? "this student"}`}>
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="user_id" value={s.user_id} />
                        <button className={chip(s.gender === "male")} type="submit" name="gender" value={s.gender === "male" ? "" : "male"} aria-pressed={s.gender === "male"}>Brother</button>
                        <button className={chip(s.gender === "female")} type="submit" name="gender" value={s.gender === "female" ? "" : "female"} aria-pressed={s.gender === "female"}>Sister</button>
                      </form>
                    </span>
                  </div>
                  <p className="text-[0.9rem] md:block"><span className="text-ink-soft md:hidden">Courses: </span>{s.course_count}</p>
                  <p className="text-[0.9rem]"><span className="text-ink-soft md:hidden">Lessons done: </span>{s.lessons_done}</p>
                  <p className="text-[0.9rem] text-ink-soft"><span className="md:hidden">Last active: </span>{s.last_active ? ago(s.last_active) : "Not yet"}</p>
                  <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Message ${s.full_name ?? "student"} on WhatsApp`} className="grid h-9 w-9 place-items-center rounded-lg border border-line text-primary hover:bg-paper-2"><Icon name="whatsapp" className="h-4 w-4" /></a>}
                    <form action={setStudentStatus} className="contents">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="user_id" value={s.user_id} />
                      {s.status === "active" || s.status === "pending" ? (
                        <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] whitespace-nowrap" type="submit" name="status" value="suspended">Suspend</button>
                      ) : (
                        <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] whitespace-nowrap" type="submit" name="status" value="active">Reinstate</button>
                      )}
                      {s.status !== "removed" && <button className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem] whitespace-nowrap text-danger" type="submit" name="status" value="removed">Remove</button>}
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-3 text-[0.82rem] text-ink-soft">{rows.length} of {students.length} shown. Removed students are hidden unless you choose Removed.</p>
    </Page>
  );
}
