import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Card, EmptyState } from "@/components/ui";
import { LocalWhen } from "@/components/local-when";
import { ATTENDANCE_LABEL, getJoined, getSheet, type AttendanceStatus } from "@/modules/academy-platform/classroom";
import { currentTime, fmtDateTime } from "@/modules/academy-platform/format";
import { getMyBatch } from "@/modules/academy-platform/teaching";
import { attendanceOpen, attendanceOpensAt } from "@/modules/academy-platform/teaching-rules";
import { markMyAttendance } from "../../../../my-classes-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Attendance", robots: { index: false, follow: false } };

const OPTIONS: AttendanceStatus[] = ["present", "late", "absent", "excused"];

export default async function TeacherAttendancePage({ params, searchParams }: PageProps<"/[locale]/my-classes/[batch]/attendance/[session]">) {
  const { locale, batch: batchId, session: sessionId } = await params;
  if (!isLocale(locale)) notFound();
  const { user } = await getSessionUser();
  if (!user) redirect(loginUrl(locale, href(locale, `/my-classes/${batchId}/attendance/${sessionId}`)));
  const { error, notice } = flashFrom(await searchParams);

  // A batch that is not this teacher's is the same as a batch that does not exist.
  const mine = await getMyBatch(user.id, batchId);
  const session = mine?.sessions.find((s) => s.id === sessionId);
  if (!mine || !session) notFound();

  const tag = intlTag(locale);
  const back = href(locale, "/my-classes");
  const open = attendanceOpen(session, currentTime());
  const sheet = open && session.status !== "cancelled" ? await getSheet(session.id) : null;
  // Who clicked Join (migration 68). A hint only: it never picks a status for anyone.
  const joined = sheet && sheet.length > 0 ? await getJoined(session.id) : new Set<string>();

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold"><bdi>{mine.batch.name}</bdi></p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">Attendance</h1>
          <p className="mt-2 max-w-2xl text-white/75">
            <bdi>{session.title}</bdi> &middot; <LocalWhen iso={session.starts_at} tag={tag} />
            {session.status === "held" ? " · attendance already taken, you can correct it" : ""}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={back}>Back to my classes</Link></p>
        <Flash error={error} notice={notice} />

        {session.status === "cancelled" ? (
          <EmptyState title="This class was cancelled">There is no attendance to take for a cancelled class.</EmptyState>
        ) : !open ? (
          <EmptyState title="Attendance is not open yet">
            You can mark attendance from an hour before the class starts: {fmtDateTime(attendanceOpensAt(session.starts_at).toISOString())} (Pakistan time).
          </EmptyState>
        ) : !sheet || sheet.length === 0 ? (
          <EmptyState title="No students in this batch">When the academy adds students to the batch, they show here to be marked.</EmptyState>
        ) : (
          <Card className="overflow-hidden">
            <form action={markMyAttendance}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="batch_id" value={mine.batch.id} />
              <input type="hidden" name="session_id" value={session.id} />
              <ul className="divide-y divide-line">
                {sheet.map((r) => (
                  <li key={r.student_id} className="px-4 py-3 sm:px-5">
                    <input type="hidden" name="student_id" value={r.student_id} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <span className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="truncate font-medium"><bdi>{r.full_name}</bdi></span>
                        {joined.has(r.student_id) ? (
                          <span className="rounded-full bg-[#e1f2e8] px-2 py-0.5 text-[0.72rem] font-bold uppercase tracking-wide text-[#14623a]" title="This student clicked Join for this class">Joined</span>
                        ) : null}
                      </span>
                      <fieldset className="flex flex-wrap gap-1.5">
                        <legend className="sr-only">Attendance for {r.full_name}</legend>
                        {OPTIONS.map((o) => (
                          <label key={o} className="cursor-pointer">
                            <input type="radio" name={`status_${r.student_id}`} value={o} defaultChecked={(r.status ?? "present") === o} className="peer sr-only" />
                            <span className={`inline-flex min-h-11 min-w-[4.5rem] items-center justify-center rounded-full border border-line px-3 py-1.5 text-[0.85rem] font-semibold text-ink-soft transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${
                              o === "present" ? "peer-checked:border-[#14623a] peer-checked:bg-[#e1f2e8] peer-checked:text-[#14623a]"
                              : o === "late" ? "peer-checked:border-gold-deep peer-checked:bg-[#fdefd0] peer-checked:text-gold-deep"
                              : o === "absent" ? "peer-checked:border-danger peer-checked:bg-[#fbe3df] peer-checked:text-danger"
                              : "peer-checked:border-primary peer-checked:bg-[#dff0f3] peer-checked:text-primary-dark"}`}>{ATTENDANCE_LABEL[o]}</span>
                          </label>
                        ))}
                      </fieldset>
                    </div>
                    <input className="field mt-2 !py-1.5 text-[0.88rem]" name={`note_${r.student_id}`} maxLength={200} defaultValue={r.note ?? ""} placeholder="Note (optional)" aria-label={`Note for ${r.full_name}`} />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-4 sm:px-5">
                <span className="text-sm text-ink-soft">
                  {sheet.length} {sheet.length === 1 ? "student" : "students"}
                  {joined.size > 0 ? ` · ${joined.size} clicked Join (a hint, not a record of who was there)` : ""}
                </span>
                <button className="btn btn-primary" type="submit">Save attendance</button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </main>
  );
}
