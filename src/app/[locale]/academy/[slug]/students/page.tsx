import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Pill, Stat, type Tone } from "@/components/dash/ui";
import { getStudentPlacements } from "@/modules/academy-platform/classroom";
import { getCourseOptions, getStudents, requireScope } from "@/modules/academy-platform/data";
import { ago, fmtDay, initials, whatsappLink } from "@/modules/academy-platform/format";
import { groupPlacements, needsBatch, placementLines } from "@/modules/academy-platform/placements";
import { STUDENT_STATUS_LABEL } from "@/modules/academy-platform/schemas";
import { familyBadge } from "@/modules/academy-platform/student-add";
import { setStudentStatus } from "../../../academy-platform-actions";
import { cancelPreregistration } from "../../../student-import-actions";
import { RowMenu } from "./student-menu";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Students", robots: { index: false, follow: false } };

const TONE: Record<string, Tone> = { active: "ok", pending: "gold", suspended: "warn", removed: "neutral" };
// One choice in the three-dots menu. The colour is added by each choice, so Remove can be red.
const ITEM = "flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-start text-[0.86rem] font-semibold outline-none transition-colors hover:bg-paper-2 focus-visible:bg-paper-2";
const FILTERS = [["all", "Everyone"], ["active", "Active"], ["suspended", "Suspended"], ["removed", "Removed"], ["waiting", "Waiting to sign up"], ["nobatch", "Not in a batch"]] as const;
const WAITING_SHOWN = 200;
// Someone the academy has added who has no account yet (migration 36). They join by themselves the first time they sign in with the address.
type Waiting = { id: string; email: string; full_name: string | null; phone: string | null; gender: string | null; course_id: string | null; created_at: string };

function matches(s: { full_name: string | null; email: string | null; phone: string | null; roll_code?: string | null }, q: string) {
  if (!q) return true;
  const hay = `${s.full_name ?? ""} ${s.email ?? ""} ${s.phone ?? ""} ${s.roll_code ?? ""}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
}

export default async function StudentsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated, supabase } = await requireScope(locale, slug, "students");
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

  // The people on the waiting list are shown in the same list, after the students who have joined. A database that cannot answer (the table
  // comes from migration 36) simply shows none.
  const waitingQuery = await supabase.from("student_preregistrations")
    .select("id, email, full_name, phone, gender, course_id, created_at", { count: "exact" })
    .eq("academy_id", academy.id).eq("status", "pending").order("created_at", { ascending: false }).limit(WAITING_SHOWN);
  const waiting = waitingQuery.error ? [] : ((waitingQuery.data ?? []) as Waiting[]);
  const waitingTotal = waitingQuery.error ? 0 : (waitingQuery.count ?? waiting.length);
  const courseName = waiting.some((w) => w.course_id) ? new Map((await getCourseOptions(academy.id)).map((c) => [c.id, c.title])) : new Map<string, string>();
  const placements = await getStudentPlacements(academy.id);
  const byStudent = placements ? groupPlacements(placements) : null;
  const gaps = byStudent ? students.filter((s) => s.status !== "removed" && needsBatch(byStudent.get(s.user_id))).length : 0;
  const waitingRows = filter === "all" || filter === "waiting" ? waiting.filter((w) => matches(w, q)) : [];
  const live = students.filter((s) => s.status === "active" || s.status === "pending");
  const male = live.filter((s) => s.gender === "male").length;
  const female = live.filter((s) => s.gender === "female").length;
  const unset = live.length - male - female;
  const rows = students.filter((s) => {
    const inFilter = filter === "all" ? s.status !== "removed"
      : filter === "nobatch" ? s.status !== "removed" && needsBatch(byStudent?.get(s.user_id))
      : s.status === filter;
    return inFilter && matches(s, q);
  });
  // What a row shows in the course column: each course with its batch and the batch's teacher, or what is still missing.
  const classesCell = (id: string, count: number) => {
    if (!byStudent) return <p className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Courses: </span>{count}</p>;
    const { lines, more } = placementLines(byStudent.get(id));
    if (lines.length === 0) return <p className="text-[0.84rem] text-ink-soft">Not in a course yet</p>;
    return (
      <ul className="min-w-0 space-y-1.5 text-[0.8rem] leading-snug">
        {lines.map((l) => (
          <li key={l.key} className="min-w-0">
            <span className="block truncate font-semibold">{l.course}</span>
            {l.tone === "gap"
              ? <Link href={p(`/students/${id}/classes`)} className="block truncate font-semibold text-gold-deep underline decoration-dotted underline-offset-2">{l.detail}</Link>
              : <span className="block truncate text-ink-soft">{l.detail}</span>}
          </li>
        ))}
        {more > 0 && <li><Link href={p(`/students/${id}/classes`)} className="text-ink-soft underline decoration-dotted underline-offset-2">and {more} more</Link></li>}
      </ul>
    );
  };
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
        <p className="mt-3 text-[0.84rem] text-ink-soft">
          {unset === 1 ? "1 student has" : `${unset} students have`} no brother or sister set, so they are not in either card. Open the three dots at the end of a row, choose Edit student, and pick Brother or Sister.
        </p>
      )}

      {waitingTotal > 0 && (
        <p className="mt-3 text-[0.84rem] text-ink-soft">
          {waitingTotal === 1 ? "1 person is" : `${waitingTotal.toLocaleString("en-PK")} people are`} waiting to sign up. They are in the list below and join your academy by themselves the first time they sign in with their email.{" "}
          {filter !== "waiting" && <Link className="font-semibold text-primary underline" href={listHref("waiting", q)}>Show only them</Link>}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter students" className="flex flex-wrap gap-2">
          {FILTERS.filter(([k]) => (k !== "waiting" || waitingTotal > 0 || filter === "waiting") && (k !== "nobatch" || (byStudent !== null && gaps > 0) || filter === "nobatch")).map(([k, label]) => (
            <Link key={k} href={listHref(k, q)}
              aria-current={filter === k ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-[0.84rem] font-semibold transition-colors ${filter === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>
              {k === "nobatch" && byStudent ? `${label} (${gaps})` : label}
            </Link>
          ))}
        </nav>
        <form action={p("/students")} method="get" role="search" className="flex w-full max-w-sm items-center gap-2 sm:w-auto">
          {filter !== "all" && <input type="hidden" name="status" value={filter} />}
          <label className="sr-only" htmlFor="student-search">Search students</label>
          <span className="relative flex-1">
            <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input id="student-search" name="q" defaultValue={q} placeholder="Name, roll no., email or phone" className="field !ps-9" maxLength={80} />
          </span>
          <button className="btn btn-primary" type="submit">Search</button>
        </form>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
        <div className="hidden grid-cols-[minmax(0,2.1fr)_minmax(0,1.7fr)_minmax(0,0.6fr)_minmax(0,0.8fr)_5.5rem] gap-4 border-b border-line bg-paper-2/60 px-5 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid">
          <span>Student</span><span>Course, batch and teacher</span><span>Lessons done</span><span>Last active</span><span className="text-end">Actions</span>
        </div>
        {rows.length + waitingRows.length === 0 ? (
          <div className="p-5"><Empty icon="users" title={q ? "No student matches that search" : "No students yet"}>
            {q ? <>Try a different name, roll number, email or phone. <Link className="font-semibold text-primary underline" href={listHref(filter, "")}>Clear search</Link></> : "Share your page link. Students who join appear here with their progress."}
          </Empty></div>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((s) => {
              const wa = whatsappLink(s.phone);
              return (
                <li key={s.user_id} className="grid gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5 md:grid-cols-[minmax(0,2.1fr)_minmax(0,1.7fr)_minmax(0,0.6fr)_minmax(0,0.8fr)_5.5rem] md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#dff0f3] font-display text-[0.97rem] text-primary-dark">{initials(s.full_name ?? s.email)}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate font-semibold">{s.full_name ?? "Unnamed student"}</span>
                        <Pill tone={TONE[s.status] ?? "neutral"}>{STUDENT_STATUS_LABEL[s.status] ?? s.status}</Pill>
                        {s.family && <Pill tone="gold">{familyBadge(s.family.relation)}</Pill>}
                        {s.gender && <Pill tone="info">{s.gender === "male" ? "Brother" : "Sister"}</Pill>}
                      </span>
                      <span className="block truncate text-[0.78rem] text-ink-soft">{s.roll_code && <><span className="font-semibold text-ink">{s.roll_code}</span> · </>}{s.email ?? "No email"} · Joined {fmtDay(s.joined_at)}</span>
                    </span>
                  </div>
                  {classesCell(s.user_id, s.course_count)}
                  <p className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Lessons done: </span>{s.lessons_done}</p>
                  <p className="text-[0.86rem] text-ink-soft"><span className="md:hidden">Last active: </span>{s.last_active ? ago(s.last_active) : "Not yet"}</p>
                  <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Message ${s.full_name ?? "student"} on WhatsApp`} className="grid h-9 w-9 place-items-center rounded-lg border border-line text-primary hover:bg-paper-2"><Icon name="whatsapp" className="h-4 w-4" /></a>}
                    <RowMenu label={`Options for ${s.full_name ?? "this student"}`}>
                      <Link role="menuitem" className={`${ITEM} text-ink`} href={p(`/students/${s.user_id}/edit`)}>Edit student</Link>
                      <Link role="menuitem" className={`${ITEM} text-ink`} href={p(`/students/${s.user_id}/classes`)}>Classes and teacher</Link>
                      <form action={setStudentStatus} className="contents">
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="user_id" value={s.user_id} />
                        {s.status === "active" || s.status === "pending" ? (
                          <button role="menuitem" className={`${ITEM} text-ink`} type="submit" name="status" value="suspended">Suspend</button>
                        ) : (
                          <button role="menuitem" className={`${ITEM} text-ink`} type="submit" name="status" value="active">Reinstate</button>
                        )}
                        {s.status !== "removed" && <button role="menuitem" className={`${ITEM} text-danger`} type="submit" name="status" value="removed">Remove</button>}
                      </form>
                    </RowMenu>
                  </div>
                </li>
              );
            })}
            {waitingRows.map((w) => {
              const wa = whatsappLink(w.phone);
              const course = w.course_id ? courseName.get(w.course_id) : null;
              return (
                <li key={`waiting-${w.id}`} className="grid gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5 md:grid-cols-[minmax(0,2.1fr)_minmax(0,1.7fr)_minmax(0,0.6fr)_minmax(0,0.8fr)_5.5rem] md:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-dashed border-line bg-paper-2 font-display text-[0.97rem] text-ink-soft">{initials(w.full_name ?? w.email)}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate font-semibold">{w.full_name ?? "No name given"}</span>
                        <Pill tone="gold">Waiting to sign up</Pill>
                        {w.gender && <Pill tone="info">{w.gender === "male" ? "Brother" : "Sister"}</Pill>}
                      </span>
                      <span className="block truncate text-[0.78rem] text-ink-soft">{w.email} · Added {fmtDay(w.created_at)}</span>
                    </span>
                  </div>
                  {course ? (
                    <p className="min-w-0 text-[0.8rem] leading-snug"><span className="block truncate font-semibold">{course}</span><span className="block text-ink-soft">Batch can be chosen after they sign up</span></p>
                  ) : (
                    <p className="text-[0.84rem] text-ink-soft">No course yet</p>
                  )}
                  <p className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Lessons done: </span>0</p>
                  <p className="text-[0.86rem] text-ink-soft"><span className="md:hidden">Last active: </span>Not joined yet</p>
                  <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Message ${w.full_name ?? "this person"} on WhatsApp`} className="grid h-9 w-9 place-items-center rounded-lg border border-line text-primary hover:bg-paper-2"><Icon name="whatsapp" className="h-4 w-4" /></a>}
                    <RowMenu label={`Options for ${w.full_name ?? w.email}`}>
                      <form action={cancelPreregistration} className="contents">
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="id" value={w.id} /><input type="hidden" name="from" value="list" />
                        <button role="menuitem" className={`${ITEM} text-danger`} type="submit">Take off the waiting list</button>
                      </form>
                    </RowMenu>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="mt-3 text-[0.78rem] text-ink-soft">{rows.length + waitingRows.length} of {students.length + waitingTotal} shown. Removed students are hidden unless you choose Removed.</p>
    </Page>
  );
}
