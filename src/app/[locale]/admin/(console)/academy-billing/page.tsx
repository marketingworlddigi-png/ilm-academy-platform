import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { Flash, flashFrom } from "@/components/admin/ui";
import { InvoiceReview } from "@/components/admin/invoice-review";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { Empty, Page, PageHead, Stat } from "@/components/dash/ui";
import { getPaymentMethods, getPlatformInvoices, getPlatformOverview } from "@/modules/academy-platform/data";
import { money } from "@/modules/academy-platform/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Academy billing | Admin", robots: { index: false, follow: false } };

const FILTERS = [
  { key: "check", label: "Payments to check", statuses: ["submitted"], empty: "No payments are waiting. When an academy sends a transaction ID it appears here." },
  { key: "unpaid", label: "Unpaid", statuses: ["open"], empty: "Every issued invoice has been paid or sent for checking." },
  { key: "paid", label: "Paid", statuses: ["paid"], empty: "No invoice has been paid yet." },
  { key: "all", label: "All", statuses: null, empty: "No invoices have been issued yet." },
] as const;

export default async function AcademyBillingAdmin({ params, searchParams }: PageProps<"/[locale]/admin/academy-billing">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireSuperAdmin(locale);
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const [invoices, overview, methods] = await Promise.all([getPlatformInvoices(null, 300), getPlatformOverview(), getPaymentMethods()]);
  const methodLabel = Object.fromEntries(methods.map((m) => [m.code, m.label]));

  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, f.statuses ? invoices.filter((i) => (f.statuses as readonly string[]).includes(i.status)).length : invoices.length]));
  const asked = typeof sp.show === "string" ? sp.show : "";
  const key = FILTERS.some((f) => f.key === asked) ? asked : counts.check ? "check" : "unpaid";
  const filter = FILTERS.find((f) => f.key === key)!;
  // The queue is worked oldest first; everything else shows the newest.
  const shown = invoices.filter((i) => !filter.statuses || (filter.statuses as readonly string[]).includes(i.status))
    .sort((a, b) => key === "check" ? (a.submitted_at ?? "").localeCompare(b.submitted_at ?? "") : 0);
  const base = href(locale, "/admin/academy-billing");

  return (
    <Page>
      <PageHead kicker="Academies business" title="Academy billing" intro="Academies pay the platform each month for their dashboard. Check the transaction ID against your account, then confirm. Confirming activates the plan." />
      <Flash error={error} notice={notice} />

      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Monthly recurring revenue" value={money(overview.billing.mrr_paisa)} icon="wallet" hint={`${overview.billing.paying} paying`} />
          <Stat label="Collected, last 30 days" value={money(overview.billing.collected_30d_paisa)} icon="chart" />
          <Stat label="Unpaid invoices" value={money(overview.billing.unpaid_paisa)} icon="card" />
          <Stat label="Payments to check" value={overview.billing.awaiting_review} icon="inbox" tone={overview.billing.awaiting_review ? "warn" : "neutral"} hint={overview.billing.awaiting_review ? "Waiting for you" : "All checked"} />
        </div>
      )}

      <div className="mt-6">
        <FilterTabs label="Filter invoices" active={key} tabs={FILTERS.map((f) => ({ key: f.key, label: f.label, count: counts[f.key], href: `${base}?show=${f.key}` }))} />
      </div>

      {shown.length === 0 ? <Empty icon="wallet" title="Nothing here">{filter.empty}</Empty> : (
        <div className="overflow-hidden rounded-2xl border border-line bg-sheet">
          <ul className="divide-y divide-line">
            {shown.map((i) => <li key={i.id}><InvoiceReview invoice={i} locale={locale} back="/admin/academy-billing" methods={methodLabel} showAcademy /></li>)}
          </ul>
        </div>
      )}
    </Page>
  );
}
