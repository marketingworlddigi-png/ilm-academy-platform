import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { StudentPicker } from "@/components/dash/student-picker";
import { Empty, Page, PageHead, Panel } from "@/components/dash/ui";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { getBatches, getStudentDirectory } from "@/modules/academy-platform/classroom";
import { currentTime, dayKey } from "@/modules/academy-platform/format";
import { getFeeRates } from "@/modules/academy-platform/fees";
import { chargeFees } from "../../../../academy-fees-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Charge students", robots: { index: false, follow: false } };

export default async function ChargePage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/charge">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const base = href(locale, `/academy/${academy.slug}/fees`);
  const [directory, batches, courses, rates] = await Promise.all([getStudentDirectory(academy.id), getBatches(academy.id), getCourseOptions(academy.id), getFeeRates(academy.id)]);
  const students = (directory ?? []).filter((d) => d.status === "active").map((d) => ({ id: d.user_id, name: d.full_name }));
  const today = dayKey(new Date(currentTime()).toISOString());
  const shown = ["GBP", "CAD", "EUR", "AUD", "AED", "PKR"].map((c) => rates?.find((r) => r.currency === c)).filter((r): r is NonNullable<typeof r> => !!r);

  return (
    <Page>
      <PageHead kicker="Fees" title="Charge students" intro="Set one price in US dollars. Each student sees it in the currency of their own country (pounds in the UK, Canadian dollars in Canada, and so on), fixed on the day you charge so it never moves. Split it into instalments and give a discount if you need to." />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="charge" />

      {rates === null ? (
        <Panel title="One database update is needed first">
          <p className="text-sm text-ink-soft">Fees in each student&apos;s own currency need database update 51. It has not been run on this project yet. Run <b>combined-migrations-51.sql</b> in the Supabase SQL editor, then reload this page.</p>
        </Panel>
      ) : (

      <form action={chargeFees} className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
        <Panel title="The fee">
          <div className="space-y-3">
            <div>
              <label className="label" htmlFor="c-title">Name of the fee</label>
              <input className="field" id="c-title" name="title" required minLength={2} maxLength={140} placeholder="Monthly fee, Admission fee, Exam fee" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-amount">Price per student (US dollars)</label>
                <input className="field" id="c-amount" name="amount" required inputMode="decimal" placeholder="50" />
              </div>
              <div>
                <label className="label" htmlFor="c-due">First due date</label>
                <input className="field" id="c-due" name="due_on" type="date" required defaultValue={today} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-inst">Pay in</label>
                <select className="field" id="c-inst" name="installments" defaultValue="1">
                  <option value="1">One payment</option>
                  {[2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => <option key={n} value={n}>{n} instalments</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="c-every">Instalments are</label>
                <select className="field" id="c-every" name="every_months" defaultValue="1">
                  <option value="1">1 month apart</option>
                  {[2, 3, 4, 6, 12].map((n) => <option key={n} value={n}>{n} months apart</option>)}
                </select>
              </div>
            </div>
            <p className="text-[0.82rem] text-ink-soft">The amount is split equally between the instalments. Any leftover cent goes on the last one.</p>
            <div>
              <label className="label" htmlFor="c-cur">Bill each student in</label>
              <select className="field" id="c-cur" name="currency_mode" defaultValue="local">
                <option value="local">Their own country&apos;s currency (recommended)</option>
                <option value="usd">US dollars for everyone</option>
              </select>
              <p className="mt-1 text-[0.82rem] text-ink-soft">A student with no country on file is billed in US dollars. Rates are fetched when you charge, and you can type your own on the settings page.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-disc">Discount per student (US dollars)</label>
                <input className="field" id="c-disc" name="discount" inputMode="decimal" placeholder="0" />
              </div>
              <div>
                <label className="label" htmlFor="c-dnote">Discount reason</label>
                <input className="field" id="c-dnote" name="discount_note" maxLength={140} placeholder="Sibling, orphan, scholarship" />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="c-course">For a course <span className="font-normal text-ink-soft">(optional, for your own records)</span></label>
              <select className="field" id="c-course" name="course_id" defaultValue="">
                <option value="">Not tied to a course</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="c-note">Note shown to the student <span className="font-normal text-ink-soft">(optional)</span></label>
              <input className="field" id="c-note" name="note" maxLength={300} />
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title="Who pays" hint="Choose a batch, individual students, or both. A student in both is charged once.">
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="c-batch">Everyone in a batch</label>
                <select className="field" id="c-batch" name="batch_id" defaultValue="">
                  <option value="">No batch</option>
                  {(batches ?? []).filter((b) => b.status !== "archived").map((b) => <option key={b.id} value={b.id}>{b.name} ({b.students} student{b.students === 1 ? "" : "s"})</option>)}
                </select>
              </div>
              {students.length === 0 ? (
                <Empty icon="users" title="No active students yet">Students appear here once they join your academy.</Empty>
              ) : (
                <StudentPicker students={students} name="students" empty="No student matches that search." />
              )}
            </div>
          </Panel>
          {shown.length > 0 && (
            <Panel title="Rates in use" hint="One US dollar buys:">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                {shown.map((r) => <li key={r.currency} className="flex justify-between gap-2"><span className="text-ink-soft">{r.currency}</span><span className="font-medium tabular-nums">{r.per_usd.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span></li>)}
              </ul>
              <p className="mt-2 text-[0.82rem] text-ink-soft"><Link className="underline" href={`${base}/settings`}>See or change every rate</Link></p>
            </Panel>
          )}
          <button className="btn btn-primary w-full sm:w-auto" type="submit">Charge students</button>
        </div>
      </form>
      )}
    </Page>
  );
}
