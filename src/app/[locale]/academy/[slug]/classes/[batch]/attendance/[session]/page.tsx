import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { ATTENDANCE_LABEL, getBatch, getSession, getSheet, type AttendanceStatus } from "@/modules/academy-platform/classroom";
import { currentTime, fmtDateTime } from "@/modules/academy-platform/format";
import { markAttendance } from "../../../../../../academy-classroom-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Attendance", robots: { index: false, follow: false } };

const OPTIONS: AttendanceStatus[] = ["present", "late", "absent", "excused"];

export default async function AttendancePage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/classes/[batch]/attendance/[session]">) {
  const { locale, slug, batch: batchId, session: sessionId } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const batch = await getBatch(academy.id, batchId);
  const session = batch ? await getSession(batch.id, sessionId) : null;
  if (!batch || !session) notFound();
  const sheet = await getSheet(session.id, batch.id);
  const back = href(locale, `/academy/${academy.slug}/classes/${batch.id}`);
  const opensAt = new Date(new Date(session.starts_at).getTime() - 3600_000);
  const tooEarly = opensAt.getTime() > currentTime();

  return (
    <Page narrow>
      <PageHead kicker={batch.name} title={session.title} intro={`${fmtDateTime(session.starts_at)}${session.status === "held" ? " · attendance already taken, you can correct it" : ""}`}
        actions={<Link className="btn btn-ghost" href={back}><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> Back to batch</Link>} />
      <Flash error={error} notice={notice} />

      {!sheet || sheet.length === 0 ? (
        <Empty icon="users" title="No students in this batch">Add students to the batch first, then come back to mark them.</Empty>
      ) : tooEarly ? (
        <Empty icon="clock" title="Attendance is not open yet">You can mark attendance from an hour before the class starts: {fmtDateTime(opensAt.toISOString())}.</Empty>
      ) : (
        <Panel flush>
          <form action={markAttendance}>
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
            <input type="hidden" name="batch_id" value={batch.id} /><input type="hidden" name="session_id" value={session.id} />
            <ul className="divide-y divide-line">
              {sheet.map((r) => (
                <li key={r.student_id} className="px-4 py-3 sm:px-5">
                  <input type="hidden" name="student_id" value={r.student_id} />
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span className="min-w-0 flex-1 basis-40 truncate font-medium">{r.roll_code && <span className="me-2 rounded bg-[#eef3ef] px-1.5 py-0.5 text-[0.82rem] font-semibold tabular-nums text-ink-soft" title="Roll number">{r.roll_code}</span>}{r.full_name}</span>
                    <fieldset className="flex flex-wrap gap-1.5">
                      <legend className="sr-only">Attendance for {r.full_name}</legend>
                      {OPTIONS.map((o) => (
                        <label key={o} className="cursor-pointer">
                          <input type="radio" name={`status_${r.student_id}`} value={o} defaultChecked={(r.status ?? "present") === o} className="peer sr-only" />
                          <span className={`inline-flex min-w-[4.5rem] justify-center rounded-full border border-line px-3 py-1.5 text-[0.85rem] font-semibold text-ink-soft transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${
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
              <Pill tone="neutral">{sheet.length} student{sheet.length === 1 ? "" : "s"}</Pill>
              <button className="btn btn-primary" type="submit">Save attendance</button>
            </div>
          </form>
        </Panel>
      )}
    </Page>
  );
}
