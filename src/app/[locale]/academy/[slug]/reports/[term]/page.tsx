import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Pill, TD, TH } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getBatches } from "@/modules/academy-platform/classroom";
import { TERM_LABEL, TERM_TONE, getAssessments, getResults, getTerm } from "@/modules/academy-platform/reports";
import { figure } from "@/modules/academy-platform/report-types";
import { fmtDay } from "@/modules/academy-platform/format";
import { deleteAssessment, deleteTerm, setTermPublished } from "../../../../academy-reports-actions";
import { TermForm } from "../term-form";
import { TestForm } from "./test-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Term", robots: { index: false, follow: false } };

export default async function TermPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/reports/[term]">) {
  const { locale, slug, term: termId } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "classes");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const term = await getTerm(academy.id, termId);
  if (!term) notFound();
  const [tests, results, batches] = await Promise.all([getAssessments(term.id), getResults(term.id), getBatches(academy.id)]);
  const p = (path: string) => href(locale, `/academy/${academy.slug}/reports${path}`);
  const draft = term.status === "draft";
  const batchOptions = (batches ?? []).filter((b) => b.status !== "archived").map((b) => ({ id: b.id, name: b.name }));
  const batchName = new Map((batches ?? []).map((b) => [b.id, b.name]));
  const subjects = [...new Set(tests.map((a) => a.subject))];
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="term_id" value={term.id} />
    </>
  );

  return (
    <Page>
      <PageHead kicker="Report cards" title={term.title}
        intro={<>{fmtDay(term.starts_on)} to {fmtDay(term.ends_on)} · pass mark {term.pass_percent}% <span className="ms-1 align-middle"><Pill tone={TERM_TONE[term.status]}>{TERM_LABEL[term.status]}</Pill></span></>}
        actions={
          <>
            <Link className="btn btn-ghost" href={p("")}><Icon name="arrow" className="h-4 w-4 rotate-180 rtl:rotate-0" /> All terms</Link>
            {draft ? (
              <form action={setTermPublished}>{hidden}<input type="hidden" name="publish" value="1" /><button className="btn btn-primary" type="submit" disabled={tests.length === 0}>Publish report cards</button></form>
            ) : (
              <form action={setTermPublished}>{hidden}<input type="hidden" name="publish" value="0" /><button className="btn btn-ghost" type="submit">Take back to draft</button></form>
            )}
          </>
        } />
      <Flash error={error} notice={notice} />
      {draft ? (
        <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">Students cannot see this term yet. Enter the marks, check the results below, then publish. Everyone with marks is told once.</p>
      ) : (
        <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">Published. Students can see their report cards. You can still correct a mark. To change the tests themselves, take the term back to draft first.</p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Tests" hint="Each test belongs to a subject. A subject's result adds up all of its tests." flush>
            {tests.length === 0 ? (
              <div className="px-5 pb-5"><Empty icon="award" title="No tests yet">Add the first test on the right, for example the Quran monthly test out of 50.</Empty></div>
            ) : (
              <div className="divide-y divide-line">
                {subjects.map((subject) => (
                  <section key={subject} className="px-5 py-3">
                    <h3 className="text-[0.84rem] font-bold uppercase tracking-[0.12em] text-ink-soft">{subject}</h3>
                    <ul className="mt-1 divide-y divide-line">
                      {tests.filter((a) => a.subject === subject).map((a) => (
                        <li key={a.id} className="py-2.5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                            <span className="min-w-0 flex-1 basis-44">
                              <span className="block truncate font-medium">{a.title}</span>
                              <span className="block text-[0.82rem] text-ink-soft">
                                Out of {figure(a.max_marks)}{a.held_on ? ` · ${fmtDay(a.held_on)}` : ""}{a.batch_id ? ` · ${batchName.get(a.batch_id) ?? "one batch"}` : ""}
                              </span>
                            </span>
                            <span className="text-[0.85rem] text-ink-soft">{a.marked} marked</span>
                            <Link className="btn btn-ghost !px-3 !py-1.5 text-[0.85rem]" href={p(`/${term.id}/marks/${a.id}`)}>Enter marks</Link>
                          </div>
                          {draft && (
                            <details className="mt-2 rounded-xl border border-line">
                              <summary className="cursor-pointer px-3 py-2 text-[0.85rem] font-semibold text-primary">Edit or remove this test</summary>
                              <div className="space-y-3 border-t border-line p-3">
                                <TestForm locale={locale} termId={term.id} batches={batchOptions} subjects={subjects} test={a} />
                                <form action={deleteAssessment} className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
                                  {hidden}<input type="hidden" name="assessment_id" value={a.id} />
                                  <ConfirmSubmit className="btn btn-ghost text-danger" message="Remove this test and the marks entered for it? This cannot be undone.">Remove this test</ConfirmSubmit>
                                  <span className="text-[0.84rem] text-ink-soft">This also removes every mark entered for it.</span>
                                </form>
                              </div>
                            </details>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Results" hint="Everyone with at least one mark. Open a student to write a remark and print the card." flush>
            {!results || results.length === 0 ? (
              <div className="px-5 pb-5"><Empty icon="users" title="No marks entered yet">Open a test above and enter the marks. The results appear here.</Empty></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-[0.92rem]">
                  <thead><tr className="border-b border-line"><th className={TH}>Student</th><th className={`${TH} text-end`}>Marks</th><th className={`${TH} text-end`}>Percent</th><th className={`${TH} text-end`}>Grade</th><th className={TH}>Result</th><th className={TH}><span className="sr-only">Card</span></th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {results.map((r) => (
                      <tr key={r.student_id}>
                        <td className={`${TD} font-medium`}>{r.full_name}{!r.has_remark && <span className="ms-2 text-[0.84rem] font-normal text-ink-soft">no remark</span>}</td>
                        <td className={`${TD} text-end tabular-nums`}>{figure(r.marks_total)} / {figure(r.max_total)}</td>
                        <td className={`${TD} text-end tabular-nums`}>{r.percent === null ? "-" : `${figure(r.percent)}%`}</td>
                        <td className={`${TD} text-end font-semibold`}>{r.grade ?? "-"}</td>
                        <td className={TD}>{r.passed === null ? "-" : r.passed ? <Pill tone="ok">Passed</Pill> : <Pill tone="bad">Did not pass</Pill>}</td>
                        <td className={`${TD} text-end`}><Link className="font-semibold text-primary underline-offset-2 hover:underline" href={p(`/${term.id}/student/${r.student_id}`)}>Card</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          {draft ? (
            <>
              <Panel title="Add a test"><TestForm locale={locale} termId={term.id} batches={batchOptions} subjects={subjects} /></Panel>
              <Panel title="Term details"><TermForm locale={locale} academyId={academy.id} term={term} /></Panel>
              <Panel title="Delete this term" hint="Removes the term, its tests and every mark. It can only be done while the term is a draft.">
                <form action={deleteTerm}>{hidden}<ConfirmSubmit className="btn btn-ghost text-danger" message="Delete this term, its tests and every mark? This cannot be undone.">Delete term</ConfirmSubmit></form>
              </Panel>
            </>
          ) : (
            <Panel title="Published">
              <p className="text-[0.92rem] text-ink-soft">The tests and term details are locked while students can see the report cards. Marks can still be corrected from each test. Take the term back to draft above to change anything else.</p>
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
