import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { getPlatformAcademies, getPlatformOverview } from "@/modules/academy-platform/data";
import { getFeeMonthly, getFeeSummary, type FeeMonth, type FeeSummary } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { ACADEMY_STATUS_TONE, currentTime, dayKey, money } from "@/modules/academy-platform/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fees across academies | Admin", robots: { index: false, follow: false } };

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const usd = (cents: number) => formatMoney(cents, "USD");
/** More academies than this and the page would make too many database calls at once; the rest are left out and the page says so. */
const MAX_ACADEMIES = 60;
const COLS = "md:grid-cols-[minmax(0,1.7fr)_repeat(5,minmax(0,0.9fr))]";

export default async function FeesAllAcademies({ params }: PageProps<"/[locale]/admin/fees">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireSuperAdmin(locale);

  const [academies, overview] = await Promise.all([getPlatformAcademies(), getPlatformOverview()]);
  const today = dayKey(new Date(currentTime()).toISOString());
  const monthStart = `${today.slice(0, 8)}01`;

  // The owner is allowed to read every academy's fee figures (the database checks it), so no extra access is needed. Pending and rejected
  // academies have never charged anyone, so they are skipped.
  const live = (academies ?? []).filter((a) => a.status === "active" || a.status === "suspended")
    .sort((a, b) => Number(b.is_house) - Number(a.is_house) || a.name.localeCompare(b.name));
  const shown = live.slice(0, MAX_ACADEMIES);
  const rows = await Promise.all(shown.map(async (a) => ({
    a, summary: await getFeeSummary(a.id, monthStart, today), months: await getFeeMonthly(a.id, 6),
  })));
  const withData = rows.filter((r): r is typeof r & { summary: FeeSummary } => r.summary !== null);

  const sum = (pick: (s: FeeSummary) => number) => withData.reduce((n, r) => n + pick(r.summary), 0);
  const collected = sum((s) => s.collected_paisa), billed = sum((s) => s.billed_paisa), outstanding = sum((s) => s.outstanding_paisa);
  const overdue = sum((s) => s.overdue_paisa), pendingCount = sum((s) => s.pending_count), pendingMoney = sum((s) => s.pending_paisa);

  // The last six months added up over every academy.
  const byMonth = new Map<string, FeeMonth>();
  for (const r of rows) for (const m of r.months ?? []) {
    const cur = byMonth.get(m.month) ?? { month: m.month, billed_paisa: 0, collected_paisa: 0 };
    byMonth.set(m.month, { month: m.month, billed_paisa: cur.billed_paisa + m.billed_paisa, collected_paisa: cur.collected_paisa + m.collected_paisa });
  }
  const months = [...byMonth.values()].sort((x, y) => y.month.localeCompare(x.month));

  const house = shown.find((a) => a.is_house);
  const billing = overview?.billing;

  return (
    <Page>
      <PageHead kicker="Academies business" title="Fees across all academies"
        intro="What every academy, including your own, charges and collects from its students, in US dollars. These are totals only. Each academy sees its own students and payments in its own dashboard." />

      {live.length === 0 || withData.length === 0 ? (
        <Empty icon="wallet" title={live.length === 0 ? "No academy is live yet" : "Fee figures are not available yet"}>
          {live.length === 0 ? "Once an academy is approved and starts charging its students, its fees are added up here."
            : "The fees part of the database update may not be applied yet. Run it in the Supabase SQL editor and this page fills in."}
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Collected this month" value={usd(collected)} icon="chart" hint={`Of ${usd(billed)} falling due this month`} />
            <Stat label="To collect" value={usd(outstanding)} icon="wallet" hint="Everything not yet paid" />
            <Stat label="Overdue" value={usd(overdue)} icon="alert" tone={overdue > 0 ? "bad" : "neutral"} hint={overdue > 0 ? "Past the due date" : "Nobody is late"} />
            <Stat label="Waiting for approval" value={pendingCount} icon="clock" tone={pendingCount > 0 ? "warn" : "neutral"}
              hint={pendingCount > 0 ? `${usd(pendingMoney)} sent by students` : "Nothing to check"} />
          </div>

          <Panel title="By academy" hint="This month, in US dollars" className="mt-6" flush>
            <div className={`mt-4 hidden gap-4 border-y border-line bg-paper-2/60 px-5 py-2.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid ${COLS}`}>
              <span>Academy</span><span>Collected</span><span>Falling due</span><span>To collect</span><span>Overdue</span><span>To approve</span>
            </div>
            <ul className="mt-2 divide-y divide-line md:mt-0">
              {rows.map(({ a, summary }) => (
                <li key={a.id} className={`grid gap-x-4 gap-y-1 px-5 py-3.5 md:items-center ${COLS}`}>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      <span className="truncate">{a.name}</span>
                      {a.is_house && <Pill tone="gold">Your academy</Pill>}
                      {a.status === "suspended" && <Pill tone={ACADEMY_STATUS_TONE[a.status] ?? "warn"}>Suspended</Pill>}
                    </p>
                    <p className="text-[0.84rem] text-ink-soft">
                      {a.students.toLocaleString("en-US")} student{a.students === 1 ? "" : "s"}{" · "}
                      <Link className="font-semibold text-primary underline-offset-2 hover:underline"
                        href={a.is_house ? href(locale, `/academy/${a.slug}/fees`) : href(locale, `/admin/academies/${a.id}`)}>
                        {a.is_house ? "Open its fees" : "Academy details"}
                      </Link>
                    </p>
                  </div>
                  {summary ? (
                    <>
                      <Cell label="Collected" bold>{usd(summary.collected_paisa)}</Cell>
                      <Cell label="Falling due">{usd(summary.billed_paisa)}</Cell>
                      <Cell label="To collect">{usd(summary.outstanding_paisa)}</Cell>
                      <Cell label="Overdue" tone={summary.overdue_paisa > 0 ? "bad" : undefined}>
                        {usd(summary.overdue_paisa)}{summary.overdue_students > 0 && <span className="block text-[0.78rem] font-normal text-ink-soft">{summary.overdue_students} student{summary.overdue_students === 1 ? "" : "s"}</span>}
                      </Cell>
                      <Cell label="To approve">{summary.pending_count > 0 ? `${summary.pending_count} (${usd(summary.pending_paisa)})` : "None"}</Cell>
                    </>
                  ) : <p className="text-[0.9rem] text-ink-soft md:col-span-5">Fee figures are not available for this academy yet.</p>}
                </li>
              ))}
            </ul>
            {live.length > shown.length && <p className="border-t border-line px-5 py-3 text-[0.85rem] text-ink-soft">Showing the first {shown.length} of {live.length} academies.</p>}
          </Panel>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <Panel title="Last six months" hint="All academies together, in US dollars" flush>
              {months.every((m) => m.billed_paisa === 0 && m.collected_paisa === 0) ? (
                <div className="px-5 pb-5"><Empty icon="chart" title="No figures yet">Once students are charged and payments are recorded, each month shows here.</Empty></div>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-[0.92rem]">
                    <thead><tr className="border-y border-line bg-paper-2/60 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-ink-soft">
                      <th className="px-5 py-2.5 text-start">Month</th><th className="px-3 py-2.5 text-end">Fell due</th><th className="px-5 py-2.5 text-end">Collected</th>
                    </tr></thead>
                    <tbody className="divide-y divide-line">
                      {months.map((m) => (
                        <tr key={m.month}>
                          <td className="px-5 py-2.5 font-medium">{MONTH.format(new Date(`${m.month}T00:00:00Z`))}</td>
                          <td className="px-3 py-2.5 text-end">{usd(m.billed_paisa)}</td>
                          <td className="px-5 py-2.5 text-end font-semibold">{usd(m.collected_paisa)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel title="Plan payments from partner academies" hint="What academies pay you for their dashboard"
              action={<Link className="text-sm font-semibold text-primary underline-offset-2 hover:underline" href={href(locale, "/admin/academy-billing")}>Academy billing</Link>}>
              {billing ? (
                <dl className="space-y-2.5 text-[0.92rem]">
                  <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Monthly recurring revenue</dt><dd className="font-semibold">{money(billing.mrr_paisa)}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Collected, last 30 days</dt><dd>{money(billing.collected_30d_paisa)}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Unpaid invoices</dt><dd>{money(billing.unpaid_paisa)}</dd></div>
                  <div className="flex items-center justify-between gap-3"><dt className="text-ink-soft">Paying academies</dt><dd>{billing.paying}</dd></div>
                  {billing.awaiting_review > 0 && (
                    <div><Link className="mt-1 flex items-center justify-between gap-3 rounded-lg bg-paper-2 px-3 py-2 hover:bg-[#efdcc2]" href={`${href(locale, "/admin/academy-billing")}?show=check`}>
                      <span>Payments to check</span><Pill tone="gold">{billing.awaiting_review}</Pill></Link></div>
                  )}
                </dl>
              ) : <p className="text-[0.92rem] text-ink-soft">The plan figures are not available yet.</p>}
              {house && <p className="mt-4 text-[0.85rem] text-ink-soft">{house.name} is your own academy, so it pays no plan. Only its student fees are counted above.</p>}
            </Panel>
          </div>
        </>
      )}
    </Page>
  );
}

function Cell({ label, children, bold, tone }: { label: string; children: ReactNode; bold?: boolean; tone?: "bad" }) {
  return (
    <p className={`text-[0.92rem] ${bold ? "font-semibold" : ""} ${tone === "bad" ? "font-semibold text-danger" : ""}`}>
      <span className="font-normal text-ink-soft md:hidden">{label}: </span>{children}
    </p>
  );
}
