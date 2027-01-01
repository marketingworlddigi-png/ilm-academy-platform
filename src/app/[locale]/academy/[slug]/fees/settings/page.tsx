import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { CURRENCIES } from "@/modules/academy-platform/currency";
import { getFeeRates, getFeeSettings } from "@/modules/academy-platform/fees";
import { fmtDay } from "@/modules/academy-platform/format";
import { refreshFeeRates, saveFeeRate, saveFeeSettings } from "../../../../academy-fees-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fee settings", robots: { index: false, follow: false } };

export default async function FeeSettingsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/settings">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const base = href(locale, `/academy/${academy.slug}/fees`);
  const [s, rates] = await Promise.all([getFeeSettings(academy.id), getFeeRates(academy.id)]);
  const byCode = new Map((rates ?? []).map((r) => [r.currency, r]));

  return (
    <Page narrow>
      <PageHead kicker="Fees" title="Fee settings" intro="What students see when they pay, how your receipts are numbered, and the exchange rates used to bill each student in their own currency." />
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="settings" />
      <Panel>
        <form action={saveFeeSettings} className="space-y-4">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
          <div>
            <label className="label" htmlFor="s-ins">How students should pay</label>
            <textarea className="field" id="s-ins" name="payment_instructions" rows={6} maxLength={1500} defaultValue={s?.payment_instructions ?? ""}
              placeholder={"Payoneer: the email address to pay to\nBank transfer: account name, bank name, account number or IBAN, and SWIFT code\nOn every payment write: Tuition fee, and the student's name"} />
            <p className="mt-1 text-[0.84rem] text-ink-soft">Shown on each student&apos;s fees page. After paying, they upload a screenshot and the transaction ID, and you approve it. Ask students to write &ldquo;Tuition fee&rdquo; and the student&apos;s name on the payment, so your bank can see what it is for.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-prefix">Receipt prefix</label>
              <input className="field" id="s-prefix" name="receipt_prefix" required maxLength={6} defaultValue={s?.receipt_prefix ?? "R"} dir="ltr" />
              <p className="mt-1 text-[0.84rem] text-ink-soft">Receipts are numbered {s?.receipt_prefix ?? "R"}-{String(s?.next_receipt ?? 1).padStart(5, "0")}, then the next number, and so on. The next number cannot be changed.</p>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="s-foot">Line at the bottom of every receipt <span className="font-normal text-ink-soft">(optional)</span></label>
            <input className="field" id="s-foot" name="receipt_footer" maxLength={300} defaultValue={s?.receipt_footer ?? ""} placeholder="Fees are not refundable after the first month." />
          </div>
          <button className="btn btn-primary" type="submit">Save settings</button>
        </form>
      </Panel>

      <Panel title="Exchange rates" hint="You price in US dollars. When you charge a student, the price is converted at these rates and the result is written on their fee, so it never changes later.">
        {rates === null ? (
          <p className="text-sm text-ink-soft">Exchange rates need database update 51, which has not been run on this project yet. Run <b>combined-migrations-51.sql</b> in the Supabase SQL editor, then reload this page.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <form action={refreshFeeRates}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                <button className="btn btn-primary" type="submit">Get today&apos;s rates</button>
              </form>
              <form action={refreshFeeRates}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="scope" value="everything" />
                <button className="btn btn-ghost" type="submit">Replace every rate, including ones I typed</button>
              </form>
            </div>
            <p className="text-[0.82rem] text-ink-soft">Rates come from a free public daily feed. &ldquo;Get today&apos;s rates&rdquo; keeps any rate you typed yourself. They are also fetched automatically when you charge students, at most once a day.</p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {CURRENCIES.filter((c) => c.code !== "USD").map((c) => {
                const r = byCode.get(c.code);
                return (
                  <li key={c.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
                    <div className="min-w-[10rem] flex-1">
                      <p className="text-sm font-semibold">{c.code} <span className="font-normal text-ink-soft">{c.name}</span></p>
                      <p className="text-[0.84rem] text-ink-soft">
                        {r ? `1 US dollar = ${r.per_usd.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${c.code}. ${r.source === "manual" ? "Typed by you" : "Live rate"}, ${fmtDay(r.updated_at)}` : "No rate yet. It is fetched when you charge a student."}
                      </p>
                    </div>
                    <form action={saveFeeRate} className="flex items-center gap-2">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} /><input type="hidden" name="currency" value={c.code} />
                      <label className="sr-only" htmlFor={`r-${c.code}`}>Rate for {c.code}</label>
                      <input className="field w-28" id={`r-${c.code}`} name="rate" required inputMode="decimal" placeholder={r ? String(r.per_usd) : "0.00"} dir="ltr" />
                      <button className="btn btn-ghost" type="submit">Set</button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Panel>
    </Page>
  );
}
