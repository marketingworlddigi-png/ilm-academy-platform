import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getAssessment, getMarkSheet, getTerm } from "@/modules/academy-platform/reports";
import { figure } from "@/modules/academy-platform/report-types";
import { fmtDay } from "@/modules/academy-platform/format";
import { saveMarks } from "../../../../../../academy-reports-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Enter marks", robots: { index: false, follow: false } };

export default async function MarksPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/reports/[term]/marks/[assessment]">) {
  const { locale, slug, term: termId, assessment: assessmentId } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const term = await getTerm(academy.id, termId);
  const test = term ? await getAssessment(term.id, assessmentId) : null;
  if (!term || !test) notFound();
  const sheet = await getMarkSheet(test.id);
  const back = href(locale, `/academy/${academy.slug}/reports/${term.id}`);
  const max = figure(test.max_marks);

  return (
    <Page narrow>
      <PageHead kicker={`${term.title} · ${test.subject}`} title={test.title}
        intro={<>Out of {max}{test.held_on ? ` · held ${fmtDay(test.held_on)}` : ""}. Leave a box empty if the student has not been marked yet. Tick Absent if they missed the test: it counts as zero.</>}
        actions={<Link className="btn btn-ghost" href={back}><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> Back to term</Link>} />
      <Flash error={error} notice={notice} />
      {term.status === "published" && <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">This term is published. Corrections you save here show on the students&rsquo; report cards straight away.</p>}

      {!sheet || sheet.length === 0 ? (
        <div className="mt-6"><Empty icon="users" title="No students to mark">{test.batch_id ? "This test is for one batch, and that batch has no active students." : "Your academy has no active students yet."}</Empty></div>
      ) : (
        <div className="mt-6">
          <Panel flush>
            <form action={saveMarks}>
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="term_id" value={term.id} />
              <input type="hidden" name="assessment_id" value={test.id} /><input type="hidden" name="max_marks" value={max} />
              <ul className="divide-y divide-line">
                {sheet.map((r) => (
                  <li key={r.student_id} className="px-4 py-3 sm:px-5">
                    <input type="hidden" name="student_id" value={r.student_id} />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <span className="min-w-0 flex-1 basis-40 truncate font-medium">{r.full_name}</span>
                      <div className="flex items-center gap-2">
                        <label className="sr-only" htmlFor={`m-${r.student_id}`}>Marks for {r.full_name}, out of {max}</label>
                        <input className="field !w-24 text-end tabular-nums" id={`m-${r.student_id}`} name={`marks_${r.student_id}`} type="text" inputMode="decimal" autoComplete="off"
                          defaultValue={r.marks === null ? "" : figure(r.marks)} placeholder="-" dir="ltr" />
                        <span className="text-[0.86rem] text-ink-soft" dir="ltr">/ {max}</span>
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-[0.84rem] font-medium">
                        <input type="checkbox" name={`absent_${r.student_id}`} value="1" defaultChecked={r.absent} className="h-4 w-4 accent-[var(--primary)]" /> Absent
                      </label>
                    </div>
                    <input className="field mt-2 !py-1.5 text-[0.84rem]" name={`note_${r.student_id}`} maxLength={200} defaultValue={r.note ?? ""} placeholder="Note (optional)" aria-label={`Note for ${r.full_name}`} />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-4 sm:px-5">
                <Pill tone="neutral">{sheet.length} student{sheet.length === 1 ? "" : "s"}</Pill>
                <button className="btn btn-primary" type="submit">Save marks</button>
              </div>
            </form>
          </Panel>
        </div>
      )}
    </Page>
  );
}
