import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { absoluteUrl } from "@/lib/site";
import { Flash, flashFrom } from "@/components/admin/ui";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { Empty, Facts, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { getFeeSummary } from "@/modules/academy-platform/fees";
import { formatMoney } from "@/modules/academy-platform/currency";
import { fmtDateTime } from "@/modules/academy-platform/format";
import { GATEWAY_LABEL, isGatewayId, sandboxAllowed } from "@/modules/payments/gateway";
import { adminConfigured } from "@/modules/payments/gateway-store";
import {
  INTENT_LABEL, INTENT_TONE, countReviews, getGatewayConfig, getIntents, type GatewayConfig, type IntentRow, type IntentStatus,
} from "@/modules/payments/staff";
import { resolveReview, saveGateway } from "../../../../academy-gateway-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Online payments", robots: { index: false, follow: false } };

const TABS: { key: string; label: string; status: IntentStatus | null }[] = [
  { key: "all", label: "All attempts", status: null },
  { key: "review", label: "Needs your attention", status: "review" },
  { key: "paid", label: "Paid", status: "paid" },
  { key: "failed", label: "Did not go through", status: "failed" },
  { key: "refunded", label: "Refunded", status: "refunded" },
];

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function OnlinePaymentsPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated, isOwner } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const base = href(locale, `/academy/${academy.slug}/fees`);
  const tab = TABS.find((t) => t.key === sp.status) ?? TABS[0];

  const [summary, gateway, intents, reviews] = await Promise.all([
    getFeeSummary(academy.id), getGatewayConfig(academy.id), getIntents(academy.id, tab.status), countReviews(academy.id),
  ]);
  const webhook = absoluteUrl(`/api/webhooks/payments/sandbox/${academy.id}`);

  return (
    <Page>
      <PageHead kicker="Fees" title="Online payments"
        intro="Let students pay their fees with a card or mobile wallet. The money goes straight to your own gateway account, and each payment appears in your receipts book by itself." />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="online" pending={summary?.pending_count} reviews={reviews} />

      {gateway.state === "missing" ? (
        <Empty icon="alert" title="This needs a database update">Online payments are not switched on for this site yet. Ask the platform team to apply the latest database update, then come back.</Empty>
      ) : gateway.state === "failed" ? (
        <Empty icon="alert" title="Online payment settings could not be loaded">Try again in a moment.</Empty>
      ) : (
        <>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <GatewayPanel locale={locale} academyId={academy.id} config={gateway.data} isOwner={isOwner} />
            <div className="space-y-5">
              <Panel title="Your webhook address" hint="Your gateway sends payment confirmations here. A real gateway needs this address in its settings.">
                <p className="break-all rounded-lg border border-line bg-paper-2 px-3 py-2 font-mono text-[0.82rem]" dir="ltr">{webhook}</p>
                <p className="mt-2 text-[0.85rem] text-ink-soft">Each confirmation is signed with a secret that belongs to your academy alone. Anything unsigned, or signed wrongly, is thrown away.</p>
              </Panel>
              <Notes />
            </div>
          </div>

          <section aria-labelledby="attempts" className="mt-10">
            <h2 id="attempts" className="font-display text-[1.4rem] text-primary-dark">Payment attempts</h2>
            <p className="mb-4 mt-1 text-[0.9rem] text-ink-soft">Every time a student starts paying online it is listed here, newest first. Attempts that need you come first.</p>
            <FilterTabs label="Payment attempts" active={tab.key} tabs={TABS.map((t) => ({
              key: t.key, label: t.label, href: t.key === "all" ? `${base}/online` : `${base}/online?status=${t.key}`,
              count: t.key === "review" && reviews ? reviews : undefined,
            }))} />
            {intents.state !== "ok" ? (
              <Empty icon="alert" title="Attempts could not be loaded">Try again in a moment.</Empty>
            ) : intents.data.length === 0 ? (
              <Empty icon="wallet" title={tab.status === "review" ? "Nothing needs your attention" : "No attempts yet"}>
                {tab.status === "review" ? "If a payment arrives that does not match what the student was charged, it is held here for you to look at." : "When a student pays a fee online, the attempt is listed here."}
              </Empty>
            ) : (
              <ul className="space-y-3">{intents.data.map((i) => <IntentCard key={i.id} i={i} locale={locale} />)}</ul>
            )}
            {intents.state === "ok" && intents.data.length >= 100 && <p className="mt-3 text-[0.85rem] text-ink-soft">Showing the latest 100 attempts.</p>}
          </section>
        </>
      )}
    </Page>
  );
}

function GatewayPanel({ locale, academyId, config, isOwner }: { locale: Locale; academyId: string; config: GatewayConfig | null; isOwner: boolean }) {
  const on = !!config?.enabled;
  const usable = !config || !isGatewayId(config.provider) || config.provider !== "sandbox" || sandboxAllowed();
  return (
    <Panel title="Payment gateway" hint="Where your students' online payments are collected."
      action={<Pill tone={!config ? "neutral" : on ? "ok" : "warn"}>{!config ? "Not set up" : on ? "On" : "Off"}</Pill>}>
      <div className="space-y-4 pt-1">
        {!adminConfigured() && (
          <p role="status" className="rounded-lg border border-line bg-paper-2 p-3 text-[0.88rem]">
            This site is missing the key it needs to confirm payments, so students cannot pay online yet. Ask the platform team to add it.
          </p>
        )}
        {!usable && (
          <p role="status" className="rounded-lg border border-line bg-paper-2 p-3 text-[0.88rem]">
            The practice gateway is switched off on this live site, so students are not offered online payment. They pay the usual way until a real gateway is connected.
          </p>
        )}

        {isOwner ? (
          <form action={saveGateway} className="space-y-4">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academyId} /><input type="hidden" name="mode" value="test" />
            <div className="space-y-4">
              <div>
                <label className="label" htmlFor="g-provider">Gateway</label>
                <select className="field" id="g-provider" name="provider" defaultValue={config?.provider ?? "sandbox"}>
                  <option value="sandbox">{GATEWAY_LABEL.sandbox}</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="g-enabled">Online payment</label>
                <select className="field" id="g-enabled" name="enabled" defaultValue={on ? "on" : "off"}>
                  <option value="on">On: students can pay online</option>
                  <option value="off">Off: students pay the usual way</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label" htmlFor="g-ref">Merchant ID <span className="font-normal text-ink-soft">(optional)</span></label>
              <input className="field" id="g-ref" name="merchant_ref" maxLength={80} defaultValue={config?.merchant_ref ?? ""} dir="ltr" placeholder="The ID your gateway gave you" />
              <p className="mt-1 text-[0.8rem] text-ink-soft">For your own reference. It is never shown to students.</p>
            </div>
            <button className="btn btn-primary" type="submit">Save</button>
          </form>
        ) : (
          <>
            <Facts rows={[
              ["Gateway", config && isGatewayId(config.provider) ? GATEWAY_LABEL[config.provider] : "None"],
              ["Online payment", !config ? "Not set up" : on ? "On" : "Off"],
              ["Mode", config ? (config.mode === "live" ? "Live" : "Test") : "-"],
            ]} />
            <p className="text-[0.85rem] text-ink-soft">Only the academy owner can change this.</p>
          </>
        )}
      </div>
    </Panel>
  );
}

function Notes() {
  return (
    <Panel title="Good to know">
      <ul className="list-disc space-y-2 ps-5 text-[0.88rem] leading-relaxed text-ink-soft">
        <li>The platform never holds your students&apos; money and takes no share of it. It goes from the student to your gateway account.</li>
        <li>The practice gateway moves no real money. Its payments still appear in your receipts book, marked as test payments. Void them on the Payments page when you are done trying it out.</li>
        <li>Real gateways such as a card processor, PayPal or a local wallet each need a merchant account of your own. They are added one at a time, once you have an account with that gateway.</li>
        <li>To give money back, refund it in your gateway account. When the gateway confirms the refund, the payment is voided here by itself.</li>
        <li>If a payment arrives for a different amount than the student was charged, it is held on this page for you to look at. Nothing is added to the ledger until you decide.</li>
      </ul>
    </Panel>
  );
}

function IntentCard({ i, locale }: { i: IntentRow; locale: Locale }) {
  return (
    <li className="rounded-2xl border border-line bg-sheet p-4 shadow-[0_1px_0_rgba(8,50,63,0.04)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="font-semibold">{i.student_name} <span className="font-normal text-ink-soft">tried to pay</span> {formatMoney(i.amount_paisa, i.currency ?? "PKR")}</p>
          <p className="text-[0.85rem] text-ink-soft">{i.fee_title}</p>
        </div>
        <Pill tone={INTENT_TONE[i.status]}>{INTENT_LABEL[i.status]}</Pill>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[0.88rem] sm:grid-cols-3">
        <div><dt className="text-ink-soft">Started</dt><dd className="font-medium">{fmtDateTime(i.created_at)}</dd></div>
        <div><dt className="text-ink-soft">Gateway</dt><dd className="font-medium">{isGatewayId(i.provider) ? GATEWAY_LABEL[i.provider] : i.provider}{i.mode === "test" ? " (test)" : ""}</dd></div>
        <div><dt className="text-ink-soft">Receipt</dt><dd className="font-medium">{i.receipt_no ?? "-"}</dd></div>
      </dl>
      {i.note && <p className="mt-2 text-[0.88rem] text-ink-soft">{i.note}</p>}
      {i.payment_id && (i.status === "paid" || i.status === "refunded") && (
        <div className="mt-3"><Link className="btn btn-ghost !py-1.5 text-[0.85rem]" href={href(locale, `/receipt/${i.payment_id}`)} target="_blank">Open receipt</Link></div>
      )}
      {i.status === "review" && (
        <form action={resolveReview} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="intent_id" value={i.id} />
          <div className="min-w-48 flex-1">
            <label className="label" htmlFor={`rv-${i.id}`}>What did you do about it?</label>
            <input className="field" id={`rv-${i.id}`} name="note" required minLength={3} maxLength={300} placeholder="Checked with the gateway; refunded the student" />
          </div>
          <button className="btn btn-primary" type="submit">Mark as handled</button>
        </form>
      )}
    </li>
  );
}
