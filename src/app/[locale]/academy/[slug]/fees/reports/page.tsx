import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Panel, Stat, TD, TH } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getFeeMonthly, getFeeSummary } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { currentTime, dayKey } from "@/modules/academy-platform/format";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fee reports", robots: { index: false, follow: false } };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
/** Every figure on this page is in US dollars, whatever currency each student paid in. */
const money = (cents: number) => formatMoney(cents, "USD");

export default async function FeeReportsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/reports">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const base = href(locale, `/academy/${academy.slug}/fees`);
  const today = dayKey(new Date(currentTime()).toISOString());
  const from = typeof sp.from === "string" && DATE.test(sp.from) ? sp.from : `${today.slice(0, 4)}-01-01`;
  const to = typeof sp.to === "string" && DATE.test(sp.to) ? sp.to : today;

  const [summary, months] = await Promise.all([getFeeSummary(academy.id, from, to), getFeeMonthly(academy.id, 12)]);
  const peak = Math.max(1, ...(months ?? []).flatMap((m) => [m.billed_paisa, m.collected_paisa]));
  const rate = summary && summary.billed_paisa > 0 ? Math.round((Math.min(summary.collected_paisa, summary.billed_paisa) / summary.billed_paisa) * 100) : null;

  return (
    <Page>
      <PageHead kicker="Fees" title="Fee reports" intro="What fell due and what was collected, month by month, in US dollars. A fee paid in pounds or rupees is counted at the exchange rate it was charged at. Download the full ledger or the receipts book for your accountant." />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="reports" pending={summary?.pending_count} />

      <form action={`${base}/reports`} method="get" className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="r-from">From</label><input className="field" id="r-from" name="from" type="date" defaultValue={from} max={today} /></div>
        <div><label className="label" htmlFor="r-to">To</label><input className="field" id="r-to" name="to" type="date" defaultValue={to} max={today} /></div>
        <button className="btn btn-primary" type="submit">Show</button>
      </form>

      {summary && (
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Fell due" value={money(summary.billed_paisa)} icon="wallet" hint="Fees with a due date in this period" />
          <Stat label="Collected" value={money(summary.collected_paisa)} icon="chart" hint={rate === null ? "Payments received in this period" : `${rate}% of what fell due`} />
          <Stat label="Still to collect" value={money(summary.outstanding_paisa)} icon="clock" hint="Right now, all periods" />
          <Stat label="Overdue" value={money(summary.overdue_paisa)} icon="alert" tone={summary.overdue_paisa > 0 ? "bad" : "neutral"} hint={`${summary.overdue_students} student${summary.overdue_students === 1 ? "" : "s"} right now`} />
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Last 12 months" hint="Fell due against collected" flush>
          {!months || months.every((m) => m.billed_paisa === 0 && m.collected_paisa === 0) ? (
            <div className="px-5 pb-5"><Empty icon="chart" title="No figures yet">Once you charge students and record payments, each month shows here.</Empty></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[30rem] text-[0.9rem]">
                <thead><tr className="border-b border-line bg-paper-2/60"><th className={TH}>Month</th><th className={TH}>Fell due</th><th className={TH}>Collected</th><th className={`${TH} w-[34%]`}><span className="sr-only">Bar</span></th></tr></thead>
                <tbody className="divide-y divide-line">
                  {[...months].reverse().map((m) => (
                    <tr key={m.month}>
                      <td className={`${TD} font-medium`}>{MONTH.format(new Date(`${m.month}T00:00:00Z`))}</td>
                      <td className={TD}>{money(m.billed_paisa)}</td>
                      <td className={TD}>{money(m.collected_paisa)}</td>
                      <td className={`${TD} !align-middle`}>
                        <span className="block h-2 overflow-hidden rounded-full bg-paper-2" aria-hidden="true"><span className="block h-full rounded-full bg-line" style={{ width: `${(m.billed_paisa / peak) * 100}%` }} /></span>
                        <span className="mt-1 block h-2 overflow-hidden rounded-full bg-paper-2" aria-hidden="true"><span className="block h-full rounded-full bg-primary" style={{ width: `${(m.collected_paisa / peak) * 100}%` }} /></span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="px-5 pb-4 pt-3 text-[0.84rem] text-ink-soft">The grey bar is what fell due, the green bar is what was collected.</p>
        </Panel>

        <Panel title="Download" hint="Spreadsheets you can open in Excel or Google Sheets">
          <ul className="space-y-2.5 text-[0.92rem]">
            <li><a className="btn btn-ghost w-full justify-start" href={`${base}/export?kind=ledger&state=all`}><Icon name="upload" className="h-4 w-4 rotate-180" /> Every fee and what is left on it</a></li>
            <li><a className="btn btn-ghost w-full justify-start" href={`${base}/export?kind=ledger&state=overdue`}><Icon name="upload" className="h-4 w-4 rotate-180" /> Overdue fees only</a></li>
            <li><a className="btn btn-ghost w-full justify-start" href={`${base}/export?kind=payments&from=${from}&to=${to}`}><Icon name="upload" className="h-4 w-4 rotate-180" /> Receipts book for this period</a></li>
          </ul>
        </Panel>
      </div>
    </Page>
  );
}
