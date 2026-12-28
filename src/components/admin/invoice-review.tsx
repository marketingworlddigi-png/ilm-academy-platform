import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { Pill, type Tone } from "@/components/dash/ui";
import { INVOICE_LABEL, fmtDay, money } from "@/modules/academy-platform/format";
import type { PlatformInvoice } from "@/modules/academy-platform/data";
import { reviewAcademyInvoice, voidAcademyInvoice } from "@/app/[locale]/admin/academy-platform-actions";

const TONE: Record<string, Tone> = { open: "warn", submitted: "gold", paid: "ok", void: "neutral" };
const STATUS: Record<string, string> = { ...INVOICE_LABEL, submitted: "Payment to check", open: "Unpaid" };

/**
 * One academy invoice for the platform administrator: what it is for, what the academy says it paid, and the buttons that settle it.
 * A submitted payment can be confirmed or sent back with a reason; an unpaid invoice can be cancelled. `back` is the admin path to return to.
 */
export function InvoiceReview({ invoice: i, locale, back, methods, showAcademy = false }: {
  invoice: PlatformInvoice; locale: Locale; back: string; methods: Record<string, string>; showAcademy?: boolean;
}) {
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="invoice_id" value={i.id} /><input type="hidden" name="back" value={back} />
    </>
  );
  return (
    <div className="px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-semibold">
            {showAcademy && i.academy ? <><Link className="hover:underline" href={href(locale, `/admin/academies/${i.academy_id}`)}>{i.academy.name}</Link> <span className="font-normal text-ink-soft">· </span></> : null}
            <span dir="ltr">{i.code}</span>
          </p>
          <p className="text-[0.82rem] text-ink-soft">{i.plan_name} · {fmtDay(i.period_start)} to {fmtDay(i.period_end)}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-display text-[1.2rem] text-primary-dark">{money(i.amount_paisa)}</span>
          <Pill tone={TONE[i.status] ?? "neutral"}>{STATUS[i.status] ?? i.status}</Pill>
        </div>
      </div>

      {i.status === "submitted" && (
        <div className="mt-3 rounded-xl border border-line bg-paper-2/60 p-4">
          <dl className="grid gap-x-6 gap-y-1 text-[0.88rem] sm:grid-cols-[auto_1fr]">
            <dt className="text-ink-soft">Paid with</dt><dd className="font-medium">{(i.method_code && methods[i.method_code]) || i.method_code || "-"}</dd>
            <dt className="text-ink-soft">Transaction ID</dt><dd className="font-medium" dir="ltr">{i.reference ?? "-"}</dd>
            <dt className="text-ink-soft">Sent</dt><dd className="font-medium">{fmtDay(i.submitted_at)}</dd>
            {i.payer_note && <><dt className="text-ink-soft">Their note</dt><dd>{i.payer_note}</dd></>}
          </dl>
          <p className="mt-3 text-[0.82rem] text-ink-soft">Check the amount and the transaction ID in your account before confirming.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <form action={reviewAcademyInvoice} className="flex items-end">
              {hidden}<input type="hidden" name="decision" value="approve" />
              <button className="btn btn-primary w-full" type="submit">Confirm payment</button>
            </form>
            <form action={reviewAcademyInvoice} className="flex gap-2">
              {hidden}<input type="hidden" name="decision" value="reject" />
              <label className="sr-only" htmlFor={`why-${i.id}`}>Why it is being sent back</label>
              <input id={`why-${i.id}`} className="field min-w-0 flex-1" name="note" required minLength={3} maxLength={500} placeholder="What to fix" />
              <button className="btn btn-ghost shrink-0 !text-danger" type="submit">Send back</button>
            </form>
          </div>
        </div>
      )}

      {i.status === "open" && (
        <form action={voidAcademyInvoice} className="mt-3 flex flex-wrap items-center gap-2">
          {hidden}
          <p className="min-w-0 flex-1 text-[0.85rem] text-ink-soft">{i.review_note ? `Sent back: ${i.review_note}` : "Waiting for the academy to pay."}</p>
          <label className="sr-only" htmlFor={`void-${i.id}`}>Reason for cancelling</label>
          <input id={`void-${i.id}`} className="field !w-48" name="note" maxLength={500} placeholder="Reason (optional)" />
          <button className="btn btn-ghost !px-3 !text-danger" type="submit">Cancel invoice</button>
        </form>
      )}

      {(i.status === "paid" || i.status === "void") && (
        <p className="mt-2 text-[0.82rem] text-ink-soft">
          {i.status === "paid" ? `Paid ${fmtDay(i.paid_at)}${i.method_code ? ` with ${methods[i.method_code] ?? i.method_code}` : ""}${i.reference ? `, ID ${i.reference}` : ""}.` : "Cancelled."}
          {i.review_note ? ` Note: ${i.review_note}` : ""}
        </p>
      )}
    </div>
  );
}
