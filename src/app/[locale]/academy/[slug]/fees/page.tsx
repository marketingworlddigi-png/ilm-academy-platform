import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Pill, Stat } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getBatches, getStudentDirectory } from "@/modules/academy-platform/classroom";
import { FEE_STATE_LABEL, FEE_STATE_TONE, METHOD_LABEL, allMethodsFor, feeCurrency, getFeeSummary, getLedger, type LedgerRow } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { currentTime, dayKey, fmtDay } from "@/modules/academy-platform/format";
import { cancelCharge, recordPayment, updateFee } from "../../../academy-fees-actions";
import { FeesNav } from "./fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fees", robots: { index: false, follow: false } };

const PAGE_SIZE = 50;
const STATES = [["open", "To collect"], ["overdue", "Overdue"], ["paid", "Paid"], ["cancelled", "Cancelled"], ["all", "Everything"]] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Minor units as a plain number for an input box: 250000 becomes "2500". */
const plain = (minor: number) => String(Math.round(minor) / 100);
/** The dashboard totals are kept in US cents, whatever currency each student pays in. */
const usd = (cents: number) => formatMoney(cents, "USD");

export default async function FeesPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const base = href(locale, `/academy/${academy.slug}/fees`);

  if (!migrated) {
    return <Page><PageHead kicker="Fees" title="Fees and payments" /><Empty icon="alert" title="Fees need the latest database update">Once it is applied, you can charge students, record payments and print receipts here.</Empty></Page>;
  }

  const state = STATES.some(([k]) => k === sp.state) ? String(sp.state) : "open";
  const batch = typeof sp.batch === "string" && UUID.test(sp.batch) ? sp.batch : "";
  const student = typeof sp.student === "string" && UUID.test(sp.student) ? sp.student : "";
  const page = Math.max(1, Math.min(200, Number(typeof sp.page === "string" ? sp.page : 1) || 1));
  const today = dayKey(new Date(currentTime()).toISOString());
  const monthStart = `${today.slice(0, 8)}01`;

  const [summary, rows, batches, directory] = await Promise.all([
    getFeeSummary(academy.id, monthStart, today),
    getLedger(academy.id, { state: state === "all" ? null : (state as "open"), student: student || null, batch: batch || null, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
    getBatches(academy.id), getStudentDirectory(academy.id),
  ]);
  if (!summary || !rows) {
    return <Page><PageHead kicker="Fees" title="Fees and payments" /><Empty icon="alert" title="Fees could not be loaded">Try again in a moment. If it keeps happening, the latest database update may not be applied yet.</Empty></Page>;
  }

  const total = rows[0]?.total_rows ?? 0;
  const query = (over: Record<string, string | number>) => {
    const u = new URLSearchParams({ ...(state !== "open" ? { state } : {}), ...(batch ? { batch } : {}), ...(student ? { student } : {}), ...Object.fromEntries(Object.entries(over).map(([k, v]) => [k, String(v)])) });
    for (const [k, v] of [...u.entries()]) if (!v || (k === "page" && v === "1")) u.delete(k);
    const s = u.toString();
    return s ? `${base}?${s}` : base;
  };
  const exportQuery = new URLSearchParams({ kind: "ledger", ...(state !== "open" ? { state } : {}), ...(batch ? { batch } : {}), ...(student ? { student } : {}) }).toString();

  return (
    <Page>
      <PageHead kicker="Fees" title="Fees and payments"
        intro="Charge students, even in instalments, record what you receive and print receipts. Students see what they owe on their dashboard and can send proof of payment."
        actions={<><a className="btn btn-ghost" href={`${base}/export?${exportQuery}`}><Icon name="upload" className="h-4 w-4 rotate-180" /> Download (CSV)</a><Link className="btn btn-primary" href={`${base}/charge`}><Icon name="plus" className="h-4 w-4" /> Charge students</Link></>} />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="ledger" pending={summary.pending_count} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="To collect" value={usd(summary.outstanding_paisa)} icon="wallet" hint="Everything not yet paid, in US dollars" />
        <Stat label="Overdue" value={usd(summary.overdue_paisa)} icon="alert" tone={summary.overdue_paisa > 0 ? "bad" : "neutral"}
          hint={summary.overdue_students > 0 ? `${summary.overdue_students} student${summary.overdue_students === 1 ? "" : "s"}` : "Nobody is late"} href={query({ state: "overdue", page: 1 })} />
        <Stat label="Collected this month" value={usd(summary.collected_paisa)} icon="chart" hint={`Of ${usd(summary.billed_paisa)} falling due this month`} />
        <Stat label="Waiting for approval" value={summary.pending_count} icon="clock" tone={summary.pending_count > 0 ? "warn" : "neutral"}
          hint={summary.pending_count > 0 ? `${usd(summary.pending_paisa)} sent by students` : "Nothing to check"} href={`${base}/payments`} />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter fees" className="flex flex-wrap gap-2">
          {STATES.map(([k, label]) => (
            <Link key={k} href={query({ state: k === "open" ? "" : k, page: 1 })} aria-current={state === k ? "page" : undefined}
              className={`rounded-full border px-4 py-1.5 text-[0.88rem] font-semibold transition-colors ${state === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>{label}</Link>
          ))}
        </nav>
        <form action={base} method="get" className="flex flex-wrap items-center gap-2">
          {state !== "open" && <input type="hidden" name="state" value={state} />}
          <label className="sr-only" htmlFor="f-batch">Batch</label>
          <select id="f-batch" name="batch" defaultValue={batch} className="field !w-auto max-w-[11rem]">
            <option value="">All batches</option>
            {(batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="f-student">Student</label>
          <select id="f-student" name="student" defaultValue={student} className="field !w-auto max-w-[12rem]">
            <option value="">All students</option>
            {(directory ?? []).map((d) => <option key={d.user_id} value={d.user_id}>{d.full_name}</option>)}
          </select>
          <button className="btn btn-primary" type="submit">Filter</button>
        </form>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
        <div className="hidden grid-cols-[minmax(0,1.8fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_8rem] gap-4 border-b border-line bg-paper-2/60 px-5 py-2.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid">
          <span>Student and fee</span><span>Due</span><span>Fee</span><span>Paid</span><span>Left to pay</span><span className="text-end">Status</span>
        </div>
        {rows.length === 0 ? (
          <div className="p-5"><Empty icon="wallet" title={state === "open" && !batch && !student ? "Nothing to collect" : "No fees match"}>
            {state === "open" && !batch && !student ? "Charge your students a fee and it shows up here, with who has paid and who is late." : "Try another filter."}
          </Empty></div>
        ) : (
          <ul className="divide-y divide-line">{rows.map((r) => <FeeRow key={r.fee_id} r={r} locale={locale} academyId={academy.id} today={today} />)}</ul>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[0.85rem] text-ink-soft">
        <span>{total === 0 ? "No fees" : `Showing ${(page - 1) * PAGE_SIZE + 1} to ${Math.min(page * PAGE_SIZE, total)} of ${total}`}</span>
        <span className="flex gap-2">
          {page > 1 && <Link className="btn btn-ghost !py-1.5" href={query({ page: page - 1 })}>Previous</Link>}
          {page * PAGE_SIZE < total && <Link className="btn btn-ghost !py-1.5" href={query({ page: page + 1 })}>Next</Link>}
        </span>
      </div>
    </Page>
  );
}

function FeeRow({ r, locale, academyId, today }: { r: LedgerRow; locale: string; academyId: string; today: string }) {
  const open = r.state === "due" || r.state === "overdue";
  const part = r.installment_of > 1 ? ` (instalment ${r.installment_no} of ${r.installment_of})` : "";
  const cur = feeCurrency(r);
  const money = (minor: number) => formatMoney(minor, cur);
  return (
    <li className="px-4 py-3.5 sm:px-5">
      <div className="grid gap-x-4 gap-y-1.5 md:grid-cols-[minmax(0,1.8fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_8rem] md:items-center">
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.student_name}</p>
          <p className="truncate text-[0.84rem] text-ink-soft">{r.title}{part}{r.batch_name ? ` · ${r.batch_name}` : ""}</p>
        </div>
        <p className="text-[0.9rem]"><span className="text-ink-soft md:hidden">Due: </span>{fmtDay(r.due_on)}</p>
        <p className="text-[0.9rem]"><span className="text-ink-soft md:hidden">Fee: </span>{money(r.net_paisa)}{r.discount_paisa > 0 && <span className="block text-[0.78rem] text-ink-soft">after {money(r.discount_paisa)} off</span>}</p>
        <p className="text-[0.9rem]"><span className="text-ink-soft md:hidden">Paid: </span>{money(r.paid_paisa)}{r.pending_paisa > 0 && <span className="block text-[0.78rem] text-gold-deep">{money(r.pending_paisa)} waiting</span>}</p>
        <p className="text-[0.9rem] font-semibold"><span className="font-normal text-ink-soft md:hidden">Left to pay: </span>{r.state === "cancelled" ? "-" : money(r.balance_paisa)}</p>
        <div className="md:text-end"><Pill tone={FEE_STATE_TONE[r.state]}>{FEE_STATE_LABEL[r.state]}</Pill></div>
      </div>

      {r.state !== "cancelled" && (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.85rem]">
          {open && (
            <details className="group w-full">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-primary hover:underline [&::-webkit-details-marker]:hidden">Record a payment</summary>
              <form action={recordPayment} className="mt-3 grid gap-3 rounded-xl border border-line bg-paper-2/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="fee_id" value={r.fee_id} />
                <div><label className="label" htmlFor={`a-${r.fee_id}`}>Amount received ({cur})</label><input className="field" id={`a-${r.fee_id}`} name="amount" required inputMode="decimal" defaultValue={plain(r.balance_paisa)} /></div>
                <div><label className="label" htmlFor={`m-${r.fee_id}`}>How</label>
                  <select className="field" id={`m-${r.fee_id}`} name="method" defaultValue="cash">{allMethodsFor(cur).map((m) => (<option key={m} value={m}>{METHOD_LABEL[m]}</option>))}</select></div>
                <div><label className="label" htmlFor={`d-${r.fee_id}`}>Date paid</label><input className="field" id={`d-${r.fee_id}`} name="paid_on" type="date" max={today} defaultValue={today} /></div>
                <div><label className="label" htmlFor={`r-${r.fee_id}`}>Transaction ID <span className="font-normal text-ink-soft">(optional)</span></label><input className="field" id={`r-${r.fee_id}`} name="reference" maxLength={64} autoComplete="off" /></div>
                <div className="sm:col-span-2 lg:col-span-3"><label className="label" htmlFor={`n-${r.fee_id}`}>Note <span className="font-normal text-ink-soft">(optional)</span></label><input className="field" id={`n-${r.fee_id}`} name="note" maxLength={300} /></div>
                <div className="flex items-end"><button className="btn btn-primary w-full" type="submit">Save and get receipt</button></div>
              </form>
            </details>
          )}
          <details className="group w-full">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-ink-soft hover:text-ink hover:underline [&::-webkit-details-marker]:hidden">Edit or cancel</summary>
            <div className="mt-3 grid gap-4 rounded-xl border border-line bg-paper-2/40 p-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <form action={updateFee} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="fee_id" value={r.fee_id} />
                <div><label className="label" htmlFor={`t-${r.fee_id}`}>Name</label><input className="field" id={`t-${r.fee_id}`} name="title" required minLength={2} maxLength={140} defaultValue={r.title} /></div>
                <div><label className="label" htmlFor={`due-${r.fee_id}`}>Due date</label><input className="field" id={`due-${r.fee_id}`} name="due_on" type="date" required defaultValue={r.due_on} /></div>
                <div><label className="label" htmlFor={`di-${r.fee_id}`}>Discount ({cur})</label><input className="field" id={`di-${r.fee_id}`} name="discount" inputMode="decimal" defaultValue={r.discount_paisa ? plain(r.discount_paisa) : ""} /></div>
                <div><label className="label" htmlFor={`dn-${r.fee_id}`}>Discount reason</label><input className="field" id={`dn-${r.fee_id}`} name="discount_note" maxLength={140} defaultValue={r.discount_note ?? ""} placeholder="Sibling, orphan, scholarship" /></div>
                <div className="sm:col-span-2"><label className="label" htmlFor={`no-${r.fee_id}`}>Note</label><input className="field" id={`no-${r.fee_id}`} name="note" maxLength={300} defaultValue={r.note ?? ""} /></div>
                <div className="sm:col-span-2"><button className="btn btn-ghost" type="submit">Save changes</button></div>
              </form>
              <form action={cancelCharge} className="space-y-2 border-t border-line pt-4 lg:border-s lg:border-t-0 lg:ps-4 lg:pt-0">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} /><input type="hidden" name="charge_id" value={r.charge_id} />
                <p className="text-[0.85rem] text-ink-soft">Cancel this charge for every student it was made to. Fees that already have a payment are kept.</p>
                <label className="sr-only" htmlFor={`cr-${r.fee_id}`}>Reason</label>
                <input className="field" id={`cr-${r.fee_id}`} name="reason" maxLength={300} placeholder="Reason (optional)" />
                <button className="btn btn-ghost text-danger" type="submit">Cancel this charge</button>
              </form>
            </div>
          </details>
        </div>
      )}
    </li>
  );
}
