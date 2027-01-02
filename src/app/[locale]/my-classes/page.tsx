import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";
import { getSessionUser } from "@/lib/auth/session";
import { areasFor, loadRoles } from "@/lib/auth/areas";
import { loginUrl } from "@/lib/auth/return-path";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Badge, Button, EmptyState } from "@/components/ui";
import { isOneToOne, ONE_TO_ONE_LABEL } from "@/modules/academy-platform/one-to-one";
import { Empty, Page, PageHead, Panel, Stat } from "@/components/dash/ui";
import { ClassTimetable } from "@/components/class-timetable";
import { LocalWhen } from "@/components/local-when";
import { BATCH_LABEL } from "@/modules/academy-platform/classroom";
import { currentTime } from "@/modules/academy-platform/format";
import { getMyTeaching, getTeachingAcademies } from "@/modules/academy-platform/teaching";
import { sessionsToMark, upcomingSessions } from "@/modules/academy-platform/teaching-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My classes", robots: { index: false, follow: false } };

export default async function TeacherClassesPage({ params, searchParams }: PageProps<"/[locale]/my-classes">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(locale, href(locale, "/my-classes")));
  const { error, notice } = flashFrom(await searchParams);
  const tag = intlTag(locale);
  const now = currentTime();

  const academies = await getTeachingAcademies(user.id);
  const batches = academies.length ? await getMyTeaching(user.id, academies) : [];
  // Someone who is not a teacher (a student who used "Teacher login", an academy administrator) is told so and shown their own page.
  const ownArea = academies.length === 0 ? areasFor(await loadRoles(supabase, user.id), locale)[0] : null;
  const several = academies.length > 1;

  const toMark = batches
    .flatMap((b) => sessionsToMark(b.sessions, now).map((s) => ({ s, b })))
    .sort((x, y) => Date.parse(y.s.starts_at) - Date.parse(x.s.starts_at))
    .slice(0, 20);

  // Only what the timetable draws is handed to the browser; the meeting link itself stays on the server. A class without a link of its own uses the batch's link.
  const rows = batches
    .flatMap((b) => upcomingSessions(b.sessions, now).map((s) => ({
      id: s.id, title: s.title, batch_name: b.batch.name, academy_name: b.academy.name, note: s.note,
      has_link: Boolean(s.join_url ?? b.batch.join_url), starts_at: s.starts_at, ends_at: s.ends_at,
      attend_href: href(locale, `/my-classes/${b.batch.id}/attendance/${s.id}`),
    })))
    .sort((x, y) => Date.parse(x.starts_at) - Date.parse(y.starts_at))
    .slice(0, 40);

  const students = batches.reduce((n, b) => n + b.roster.length, 0);

  return (
    <Page>
      <PageHead kicker="Teacher area" title="My classes" intro="The classes you teach, the link to join each one, and the attendance sheet for the classes that are done." />
      <Flash error={error} notice={notice} />

      {academies.length === 0 ? (
        <EmptyState
          title="This account is not set up as a teacher yet"
          action={ownArea ? <Button href={ownArea.href}>{ownArea.key === "any" ? "Go to my area" : `Open my ${ownArea.label.toLowerCase()}`}</Button> : undefined}
        >
          This page is for teachers. The academy adds a teacher by sending an invitation to their email address; once you have accepted it and signed in with that same address, your classes appear here.
          {user.email ? <> You are signed in as <strong><bdi>{user.email}</bdi></strong>.</> : null}
        </EmptyState>
      ) : batches.length === 0 ? (
        <EmptyState title="No batch has been given to you yet">
          When the academy assigns you a batch, its classes, students and join link show here.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Stat label="Classes to come" value={rows.length} hint={rows.length === 0 ? "None scheduled yet" : "In your timetable"} icon="clock" />
            <Stat label="Waiting for attendance" value={toMark.length} hint={toMark.length === 0 ? "All marked" : "Classes to mark"} icon="check" tone={toMark.length > 0 ? "warn" : "neutral"} />
            <Stat label="My batches" value={batches.length} hint="That you teach" icon="layers" />
            <Stat label="Students" value={students} hint="Across your batches" icon="users" />
          </div>

          {toMark.length > 0 && (
            <Panel className="mt-6 !border-gold" title="Waiting for attendance" hint="Classes that have started and have no attendance saved yet." flush>
              <ul className="divide-y divide-line">
                {toMark.map(({ s, b }) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                      <p className="text-[0.9rem] font-semibold text-primary"><LocalWhen iso={s.starts_at} tag={tag} /></p>
                      <p className="mt-0.5 text-[0.97rem] font-semibold"><bdi>{s.title}</bdi></p>
                      <p className="text-[0.9rem] text-ink-soft"><bdi>{b.batch.name}</bdi>{several ? <> &middot; <bdi>{b.academy.name}</bdi></> : null}</p>
                    </div>
                    <Link className="btn btn-primary" href={href(locale, `/my-classes/${b.batch.id}/attendance/${s.id}`)}>Take attendance</Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
            <Panel title="Coming up">
              {rows.length === 0 ? (
                <Empty icon="clock" title="No classes scheduled">When the academy schedules a class for your batch, it shows here with the link to join.</Empty>
              ) : (
                <ClassTimetable
                  rows={rows} tag={tag} several={several} now={now} role="teacher" joinBase={href(locale, "/join")} flat initialDays={3}
                  labels={{
                    today: "Today", tomorrow: "Tomorrow", live: "Live now", join: "Join class", noLink: "No link yet",
                    opensAt: "Opens at {time}", ended: "Class ended", start: "Start class", attendance: "Take attendance",
                    pakistan: "Times are shown in Pakistan time.", yourZone: "Times are shown in your time zone: {zone}.",
                    next: "Next class", showLater: "Show later classes ({n})", showFewer: "Show fewer", overlaps: "Overlaps another class",
                  }}
                />
              )}
            </Panel>

            <Panel title="Your batches" flush>
              <ul className="divide-y divide-line">
                {batches.map(({ batch, academy, roster }) => (
                  <li key={batch.id} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                      <div className="min-w-0">
                        <h3 className="text-[1.02rem] font-bold"><bdi>{batch.name}</bdi></h3>
                        <p className="text-[0.9rem] text-ink-soft">
                          {batch.course_title ? <bdi>{batch.course_title}</bdi> : "No course set"}
                          {several ? <> &middot; <bdi>{academy.name}</bdi></> : null}
                        </p>
                      </div>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {isOneToOne(batch.kind) && <Badge tone="gold">{ONE_TO_ONE_LABEL}</Badge>}
                        <Badge tone={batch.status === "running" ? "green" : "neutral"}>{BATCH_LABEL[batch.status]}</Badge>
                      </span>
                    </div>
                    <p className="mt-2.5 text-[0.92rem]">
                      {isOneToOne(batch.kind)
                        ? <><span className="text-ink-soft">One-to-one with</span> <strong><bdi>{roster[0]?.full_name ?? "a student"}</bdi></strong></>
                        : <><strong>{roster.length}</strong> <span className="text-ink-soft">{roster.length === 1 ? "student" : "students"}</span></>}
                      {batch.join_url
                        ? <> &middot; <span className="text-ink-soft">Class link is set</span></>
                        : <> &middot; <span className="font-semibold text-danger">No class link yet. Ask the academy to add one.</span></>}
                    </p>
                    {roster.length > 0 && (
                      <details className="mt-2.5">
                        <summary className="cursor-pointer text-[0.9rem] font-semibold text-primary">Show students</summary>
                        <ul className="mt-2 space-y-1 text-[0.9rem]">
                          {roster.map((r) => <li key={r.student_id}>{r.roll_code && <span className="me-2 rounded bg-[#eef3ef] px-1.5 py-0.5 text-[0.78rem] font-semibold tabular-nums text-ink-soft" title="Roll number">{r.roll_code}</span>}<bdi>{r.full_name}</bdi></li>)}
                        </ul>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}
