import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { PrintButton } from "@/components/print-button";
import { formatMoney } from "@/modules/academy-platform/currency";
import { feeCurrency, getReceipt } from "@/modules/academy-platform/fees";
import { METHOD_MSG } from "@/modules/academy-platform/student-labels";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/receipt/[payment]">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Payment receipt"), robots: { index: false, follow: false } };
}

/** One payment receipt, for the student who paid and for the academy's fee staff. Print it or save it as a PDF from the browser. */
export default async function ReceiptPage({ params }: PageProps<"/[locale]/receipt/[payment]">) {
  const { locale, payment } = await params;
  if (!isLocale(locale)) notFound();
  const id = idSchema.safeParse(payment);
  if (!id.success) notFound();
  const t = getT(locale);
  const { supabase } = await requireUser(locale);
  const r = await getReceipt(id.data);
  if (!r) notFound();
  const { data: brand } = await supabase.from("academies").select("logo_url, brand_color").eq("slug", r.academy_slug).maybeSingle();
  const color = /^#[0-9a-f]{6}$/i.test(brand?.brand_color ?? "") ? String(brand?.brand_color) : "#0e5a43";
  const day = (iso: string) => fmtDate(locale, iso, "long", "Asia/Karachi");
  // The receipt is in the currency the fee was charged in (receipts issued before multi-currency fees have no currency: rupees).
  const money = (minor: number) => formatMoney(minor, feeCurrency(r));
  const voided = r.status === "voided";
  const part = r.installment_of > 1 ? ` (${t("Instalment {no} of {of}", { no: r.installment_no, of: r.installment_of })})` : "";

  return (
    <main className="min-h-screen bg-paper-2 px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-xl justify-end print:hidden">
        <PrintButton label={t("Print or save as PDF")} />
      </div>
      <article className="relative mx-auto max-w-xl overflow-hidden rounded-2xl border border-line bg-white p-6 shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none sm:p-9" style={{ borderTop: `6px solid ${color}` }}>
        {voided && <p aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center text-[5rem] font-black uppercase tracking-widest text-danger/15 -rotate-12">{t("Void")}</p>}
        <header className="flex items-start justify-between gap-4 border-b border-line pb-5">
          <div className="flex min-w-0 items-center gap-3">
            {brand?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element -- the academy's own uploaded logo, shown as it is
              <img src={brand.logo_url} alt="" className="h-12 w-12 shrink-0 rounded-lg object-contain" />
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-[1.4rem] leading-tight" style={{ color }}><bdi>{r.academy_name}</bdi></p>
              <p className="text-[0.8rem] font-semibold uppercase tracking-[0.14em] text-ink-soft">{t("Payment receipt")}</p>
            </div>
          </div>
          <div className="text-end">
            <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-ink-soft">{t("Receipt no.")}</p>
            <p className="font-display text-[1.3rem]" dir="ltr">{r.receipt_no}</p>
          </div>
        </header>

        {voided && <p role="note" className="mt-4 rounded-lg bg-[#fbe3df] px-3 py-2 text-[0.88rem] font-semibold text-danger">{t("This receipt was cancelled and is no longer valid.")}{r.void_reason ? ` ${r.void_reason}` : ""}</p>}

        <dl className="mt-5 grid gap-x-6 gap-y-4 text-[0.95rem] sm:grid-cols-2">
          <div><dt className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Received from")}</dt><dd className="mt-0.5 font-semibold"><bdi>{r.student_name}</bdi></dd></div>
          <div><dt className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Date paid")}</dt><dd className="mt-0.5 font-semibold">{day(r.paid_on)}</dd></div>
          <div className="sm:col-span-2"><dt className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("For")}</dt><dd className="mt-0.5 font-semibold"><bdi>{r.fee_title}</bdi>{part}</dd></div>
          <div><dt className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Paid by")}</dt><dd className="mt-0.5 font-semibold">{t(METHOD_MSG[r.method])}</dd></div>
          {r.reference && <div><dt className="text-[0.75rem] font-bold uppercase tracking-[0.1em] text-ink-soft">{t("Transaction ID")}</dt><dd className="mt-0.5 break-all font-semibold" dir="ltr">{r.reference}</dd></div>}
        </dl>

        <div className="mt-6 flex items-center justify-between gap-4 rounded-xl px-4 py-4 text-white" style={{ background: color }}>
          <span className="text-[0.85rem] font-semibold uppercase tracking-[0.12em]">{t("Amount received")}</span>
          <span className="font-display text-[2rem] leading-none">{money(r.amount_paisa)}</span>
        </div>

        <dl className="mt-4 divide-y divide-line rounded-xl border border-line text-[0.9rem]">
          <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-ink-soft">{t("Fee")}</dt><dd className="font-medium">{money(r.fee_net_paisa)}</dd></div>
          <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-ink-soft">{t("Paid so far")}</dt><dd className="font-medium">{money(r.fee_paid_paisa)}</dd></div>
          <div className="flex justify-between gap-4 px-4 py-2"><dt className="text-ink-soft">{t("Still to pay")}</dt><dd className="font-semibold">{money(r.fee_balance_paisa)}</dd></div>
        </dl>

        <footer className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-4 text-[0.82rem] text-ink-soft">
          <p className="min-w-0 flex-1 basis-56">{r.footer ?? t("Thank you. Please keep this receipt for your records.")}</p>
          <p className="text-end">{r.received_by ? <>{t("Received by")} <bdi className="font-semibold text-ink">{r.received_by}</bdi><br /></> : null}{r.issued_at ? day(r.issued_at) : null}</p>
        </footer>
      </article>
    </main>
  );
}
