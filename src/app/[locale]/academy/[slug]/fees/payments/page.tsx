import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { METHOD_LABEL, PAYMENT_LABEL, PAYMENT_TONE, getFeeSummary, getPayments, type PaymentRow, type PaymentStatus } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { fmtDay } from "@/modules/academy-platform/format";
import { decidePayment, voidPayment } from "../../../../academy-fees-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments", robots: { index: false, follow: false } };

const TABS: [PaymentStatus, string][] = [["pending", "Waiting for approval"], ["approved", "Receipts"], ["rejected", "Rejected"], ["voided", "Voided"]];

export default async function PaymentsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/payments">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const base = href(locale, `/academy/${academy.slug}/fees`);
  const status = (TABS.find(([k]) => k === sp.status)?.[0] ?? "pending") as PaymentStatus;
  const page = Math.max(1, Math.min(200, Number(typeof sp.page === "string" ? sp.page : 1) || 1));
  const PAGE_SIZE = 50;

  const [summary, rows] = await Promise.all([getFeeSummary(academy.id), getPayments(academy.id, { status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })]);
  const total = rows?.[0]?.total_rows ?? 0;
  const tab = (s: PaymentStatus, n?: number) => `${base}/payments${s === "pending" && !n ? "" : `?status=${s}`}`;

  return (
    <Page>
      <PageHead kicker="Fees" title="Payments" intro="Payments students send with a screenshot wait here until you approve them. Payments you record yourself go straight to the receipts book." />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="payments" pending={summary?.pending_count} />

      <nav aria-label="Payment status" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <Link key={k} href={tab(k)} aria-current={status === k ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-[0.88rem] font-semibold transition-colors ${status === k ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50"}`}>
            {label}{k === "pending" && summary?.pending_count ? ` (${summary.pending_count})` : ""}
          </Link>
        ))}
      </nav>

      {!rows ? (
        <Empty icon="alert" title="Payments could not be loaded">Try again in a moment.</Empty>
      ) : rows.length === 0 ? (
        <Empty icon="wallet" title={status === "pending" ? "Nothing waiting" : "Nothing here yet"}>
          {status === "pending" ? "When a student sends proof of a payment, it appears here for you to approve or reject." : "Payments with this status will be listed here."}
        </Empty>
      ) : (
        <ul className="space-y-3">{rows.map((p) => <PaymentCard key={p.payment_id} p={p} locale={locale} base={base} />)}</ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[0.85rem] text-ink-soft">
        <span>{total === 0 ? "" : `Showing ${(page - 1) * PAGE_SIZE + 1} to ${Math.min(page * PAGE_SIZE, total)} of ${total}`}</span>
        <span className="flex gap-2">
          {page > 1 && <Link className="btn btn-ghost !py-1.5" href={`${base}/payments?status=${status}&page=${page - 1}`}>Previous</Link>}
          {page * PAGE_SIZE < total && <Link className="btn btn-ghost !py-1.5" href={`${base}/payments?status=${status}&page=${page + 1}`}>Next</Link>}
        </span>
      </div>
    </Page>
  );
}

function PaymentCard({ p, locale, base }: { p: PaymentRow; locale: Locale; base: string }) {
  const part = p.installment_of > 1 ? ` (instalment ${p.installment_no} of ${p.installment_of})` : "";
  return (
    <li className="rounded-2xl border border-line bg-sheet p-4 shadow-[0_1px_0_rgba(8,50,63,0.04)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="font-semibold">{p.student_name} <span className="font-normal text-ink-soft">paid</span> {formatMoney(p.amount_paisa, p.currency ?? "PKR")}</p>
          <p className="text-[0.85rem] text-ink-soft">{p.fee_title}{part}</p>
        </div>
        <Pill tone={PAYMENT_TONE[p.status]}>{PAYMENT_LABEL[p.status]}</Pill>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[0.88rem] sm:grid-cols-2 lg:grid-cols-4">
        <div><dt className="text-ink-soft">Paid on</dt><dd className="font-medium">{fmtDay(p.paid_on)}</dd></div>
        <div><dt className="text-ink-soft">How</dt><dd className="font-medium">{METHOD_LABEL[p.method]}</dd></div>
        <div><dt className="text-ink-soft">Transaction ID</dt><dd className="break-all font-medium" dir="ltr">{p.reference ?? "-"}</dd></div>
        <div><dt className="text-ink-soft">{p.source === "student" ? "Sent by the student" : p.source === "gateway" ? "Paid online" : "Recorded by the academy"}</dt><dd className="font-medium">{p.receipt_no ? `Receipt ${p.receipt_no}` : fmtDay(p.created_at)}</dd></div>
      </dl>
      {p.note && <p className="mt-2 text-[0.88rem] text-ink-soft">Note: {p.note}</p>}
      {p.reject_reason && <p className="mt-2 text-[0.88rem] text-danger">{p.status === "voided" ? "Voided because" : "Rejected because"}: {p.reject_reason}</p>}

      <div className="mt-3 flex flex-wrap items-start gap-x-5 gap-y-3">
        {p.proof_path && <a className="btn btn-ghost !py-1.5 text-[0.85rem]" href={`${base}/proof?path=${encodeURIComponent(p.proof_path)}`} target="_blank" rel="noopener noreferrer">View the screenshot</a>}
        {(p.status === "approved" || p.status === "voided") && <Link className="btn btn-ghost !py-1.5 text-[0.85rem]" href={href(locale, `/receipt/${p.payment_id}`)} target="_blank">Open receipt</Link>}
      </div>

      {p.status === "pending" && (
        <form action={decidePayment} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="payment_id" value={p.payment_id} />
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor={`rr-${p.payment_id}`}>Reason, if you reject</label>
            <input className="field" id={`rr-${p.payment_id}`} name="reason" maxLength={300} placeholder="The screenshot is unclear, wrong amount" />
          </div>
          <button className="btn btn-primary" type="submit" name="decision" value="approve">Approve</button>
          <button className="btn btn-ghost text-danger" type="submit" name="decision" value="reject">Reject</button>
        </form>
      )}
      {p.status === "approved" && (
        <details className="mt-3 border-t border-line pt-3">
          <summary className="cursor-pointer text-[0.85rem] font-semibold text-ink-soft hover:text-ink [&::-webkit-details-marker]:hidden">{p.source === "gateway" ? "Void this online payment" : "Entered by mistake? Void this payment"}</summary>
          {p.source === "gateway" && <p className="mt-2 text-[0.85rem] text-ink-soft">To give the money back, refund it in your gateway account. When the gateway confirms the refund, this payment is voided here by itself. Void it by hand only for a practice payment.</p>}
          <form action={voidPayment} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="payment_id" value={p.payment_id} />
            <div className="min-w-48 flex-1">
              <label className="label" htmlFor={`vr-${p.payment_id}`}>Why</label>
              <input className="field" id={`vr-${p.payment_id}`} name="reason" required minLength={3} maxLength={300} />
            </div>
            <button className="btn btn-ghost text-danger" type="submit">Void payment</button>
          </form>
        </details>
      )}
    </li>
  );
}
