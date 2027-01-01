import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Facts, Meter, Page, PageHead, Panel, Pill, TD, TH, type Tone } from "@/components/dash/ui";
import { StorageMeter } from "@/components/dash/storage-meter";
import { getBilling, getInvoices, getPaymentMethods, getPlans, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { getAcademyStorage } from "@/modules/academy-platform/library";
import { fmtBytes } from "@/modules/academy-platform/library-labels";
import { BILLING_LABEL, BILLING_TONE, INVOICE_LABEL, daysUntil, fmtDay, money } from "@/modules/academy-platform/format";
import { payInvoice, startInvoice, switchPlan } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Billing", robots: { index: false, follow: false } };

const INVOICE_TONE: Record<string, Tone> = { open: "warn", submitted: "info", paid: "ok", void: "neutral" };
const limit = (n: number | null, noun: string) => (n === null ? `Unlimited ${noun}` : `${n.toLocaleString("en-PK")} ${noun}`);

export default async function BillingPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/billing">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, isOwner, migrated } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);

  // The owner's own academy has no plan, trial or invoices to show.
  if (isHouseAcademy(academy.slug)) {
    return (
      <Page>
        <PageHead kicker="Billing" title="No plan to pay for" />
        <Empty icon="check" title="This is your own academy">It has no plan, trial or invoices. Only the partner academies you host pay for a plan.</Empty>
      </Page>
    );
  }

  const [billing, plans, methods, invoices, storage] = migrated
    ? await Promise.all([getBilling(academy.id), getPlans(), getPaymentMethods(), getInvoices(academy.id), getAcademyStorage(academy.id)])
    : [null, [], [], [], null];

  if (!billing) {
    return (
      <Page>
        <PageHead kicker="Billing" title="Your plan" />
        <Empty icon="alert" title="Billing needs the latest database update">Once it is applied, your plan, usage and invoices appear here.</Empty>
      </Page>
    );
  }

  const left = billing.state === "trial" ? daysUntil(billing.trial_ends_at) : daysUntil(billing.paid_through);
  const inv = billing.invoice;
  const ownerOnly = <p className="text-[0.86rem] text-ink-soft">Only the super admin can change the plan or pay invoices.</p>;

  return (
    <Page>
      <PageHead kicker="Billing" title="Your plan and invoices"
        intro="You pay the platform one monthly fee for the dashboard. Your students pay you directly for your courses, and we never take a share of that." />
      <Flash error={error} notice={notice} />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title={billing.plan.name} action={<Pill tone={BILLING_TONE[billing.state]}>{BILLING_LABEL[billing.state]}</Pill>}>
            <Facts rows={[
              ["Price", billing.plan.price_paisa > 0 ? `${money(billing.plan.price_paisa)} per month` : "Free"],
              billing.state === "trial" ? ["Free trial ends", `${fmtDay(billing.trial_ends_at)}${left !== null ? ` (${left > 0 ? `${left} day${left === 1 ? "" : "s"} left` : "ended"})` : ""}`]
                : ["Paid until", `${fmtDay(billing.paid_through)}${left !== null && left >= 0 ? ` (${left} day${left === 1 ? "" : "s"} left)` : ""}`],
              ["White label", billing.plan.white_label ? "Included" : "Not included"],
            ]} />
            {billing.state === "grace" && <p role="status" className="mt-4 rounded-lg bg-[#fdefd0] p-3 text-[0.86rem] text-gold-deep">Your payment is overdue. Pay the invoice below to keep taking new students.</p>}
            {billing.state === "lapsed" && <p role="status" className="mt-4 rounded-lg bg-[#fbe3df] p-3 text-[0.86rem] text-danger">Your plan is paused. Current students can still learn, but new students cannot join until you pay.</p>}
            <div className="mt-5 space-y-3 border-t border-line pt-4">
              <Meter label="Courses" used={billing.usage.courses} max={billing.plan.max_courses} />
              <Meter label="Teachers" used={billing.usage.teachers} max={billing.plan.max_teachers} />
              <Meter label="Students" used={billing.usage.students} max={billing.plan.max_students} />
              {storage && <StorageMeter s={storage} />}
            </div>
          </Panel>

          <Panel title={inv ? `Invoice ${inv.code}` : "Pay for your plan"} action={inv && <Pill tone={INVOICE_TONE[inv.status]}>{INVOICE_LABEL[inv.status]}</Pill>}>
            {!isOwner ? ownerOnly : inv ? (
              <div className="space-y-5">
                <Facts rows={[
                  ["Plan", inv.plan_name],
                  ["Covers", `${fmtDay(inv.period_start)} to ${fmtDay(inv.period_end)}`],
                  ["Amount", <strong key="a">{money(inv.amount_paisa)}</strong>],
                ]} />
                {inv.review_note && <p role="alert" className="rounded-lg border border-danger/40 p-3 text-[0.86rem] text-danger">We could not confirm the last payment: {inv.review_note}</p>}
                {inv.status === "submitted" ? (
                  <p role="status" className="rounded-lg bg-[#dff0f3] p-3 text-[0.88rem]">We have your payment details and are checking them. Your plan is activated as soon as we confirm it.</p>
                ) : (
                  <>
                    <div>
                      <p className="font-semibold">1. Send {money(inv.amount_paisa)} to one of these accounts</p>
                      {methods.length === 0 ? <p className="mt-2 text-[0.86rem] text-ink-soft">No payment method has been set up yet. Please contact the platform team.</p> : (
                        <ul className="mt-2 space-y-2">
                          {methods.map((m) => (
                            <li key={m.code} className="rounded-lg bg-paper-2 p-3 text-[0.86rem]">
                              <p className="font-semibold">{m.label}</p>
                              {m.account_title && <p>Account title: {m.account_title}</p>}
                              {m.account_number && <p>Number: <bdi dir="ltr" className="font-medium">{m.account_number}</bdi></p>}
                              {m.instructions && <p className="mt-1 whitespace-pre-wrap text-ink-soft">{m.instructions}</p>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <form action={payInvoice} className="space-y-3">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="invoice_id" value={inv.id} />
                      <p className="font-semibold">2. Tell us how you paid</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="label" htmlFor="pay-method">Paid with</label>
                          <select className="field" id="pay-method" name="method" required defaultValue={methods[0]?.code}>
                            {methods.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="label" htmlFor="pay-ref">Transaction ID</label>
                          <input className="field" id="pay-ref" name="reference" required minLength={4} maxLength={80} autoComplete="off" dir="ltr" />
                        </div>
                      </div>
                      <div>
                        <label className="label" htmlFor="pay-note">Note (optional)</label>
                        <input className="field" id="pay-note" name="note" maxLength={500} />
                      </div>
                      <button className="btn btn-primary" type="submit" disabled={methods.length === 0}>I have paid</button>
                    </form>
                  </>
                )}
              </div>
            ) : (
              <form action={startInvoice} className="space-y-3">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                <p className="text-[0.88rem] text-ink-soft">Choose how many months to pay for. We create an invoice, you send the money, and your plan is extended when we confirm it.</p>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="label" htmlFor="months">Months</label>
                    <select className="field" id="months" name="months" defaultValue="1">
                      {[1, 3, 6, 12].map((n) => <option key={n} value={n}>{n} month{n === 1 ? "" : "s"} · {money(billing.plan.price_paisa * n)}</option>)}
                    </select>
                  </div>
                  <button className="btn btn-primary" type="submit" disabled={billing.plan.price_paisa <= 0}>Create invoice</button>
                </div>
              </form>
            )}
          </Panel>

          <Panel title="Invoice history" flush>
            {invoices.length === 0 ? <p className="px-5 pb-5 text-[0.86rem] text-ink-soft">Your invoices will be listed here.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[34rem] text-[0.86rem]">
                  <thead><tr className="border-b border-line"><th className={TH}>Invoice</th><th className={TH}>Period</th><th className={TH}>Amount</th><th className={TH}>Status</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {invoices.map((i) => (
                      <tr key={i.id}>
                        <td className={TD}><span className="font-medium">{i.code}</span><span className="block text-[0.8rem] text-ink-soft">{i.plan_name} · {fmtDay(i.created_at)}</span></td>
                        <td className={TD}>{fmtDay(i.period_start)} to {fmtDay(i.period_end)}</td>
                        <td className={TD}>{money(i.amount_paisa)}</td>
                        <td className={TD}><Pill tone={INVOICE_TONE[i.status]}>{INVOICE_LABEL[i.status]}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        <Panel title="Plans" hint="Change any time. The new price applies from your next invoice.">
          <ul className="divide-y divide-line">
            {plans.map((p) => {
              const current = p.id === billing.plan.id;
              return (
                <li key={p.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display text-[1.14rem] text-primary-dark">{p.name}</p>
                    <p className="font-semibold">{p.price_paisa > 0 ? `${money(p.price_paisa)} / month` : "Free"}</p>
                  </div>
                  {p.description && <p className="mt-1 text-[0.82rem] text-ink-soft">{p.description}</p>}
                  <p className="mt-2 text-[0.8rem]">{limit(p.max_courses, "courses")} · {limit(p.max_teachers, "teachers")} · {limit(p.max_students, "students")}{typeof p.storage_mb === "number" ? ` · ${fmtBytes(p.storage_mb * 1048576)} storage` : ""}{p.white_label ? " · White label" : ""}</p>
                  <div className="mt-3">
                    {current ? <Pill tone="ok">Your plan</Pill> : isOwner ? (
                      <form action={switchPlan}>
                        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="plan_id" value={p.id} />
                        <button className="btn btn-ghost !px-3 !py-1.5 text-[0.8rem]" type="submit">Switch to {p.name}</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </Page>
  );
}
