import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { COUPON_STATE_LABEL, COUPON_STATE_TONE, getCouponUses, getCoupons, offerText } from "@/modules/academy-platform/coupons";
import { formatMoney } from "@/modules/academy-platform/currency";
import { currentTime, dayKey, fmtDay } from "@/modules/academy-platform/format";
import { createCoupon, deleteCoupon, setCouponActive } from "../../../../academy-coupon-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discount codes", robots: { index: false, follow: false } };

/** What a code has taken off in all is kept in US cents. */
const usd = (cents: number) => formatMoney(cents, "USD");

export default async function CouponsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/coupons">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const base = href(locale, `/academy/${academy.slug}/fees`);

  const [coupons, uses, courses] = await Promise.all([getCoupons(academy.id), getCouponUses(academy.id), getCourseOptions(academy.id)]);
  const head = <PageHead kicker="Fees" title="Discount codes" intro="Make a code such as SIBLING10 and give it to students. They type it on their My fees page and the discount comes off that fee, all instalments included. A student can use a code once. Nothing changes in how they pay you." />;

  if (!coupons) {
    return (
      <Page>
        {head}
        <FeesNav base={base} active="coupons" />
        <Empty icon="alert" title="Discount codes need the latest database update">Once it is applied, you can make codes here.</Empty>
      </Page>
    );
  }

  const today = dayKey(new Date(currentTime()).toISOString());
  const live = coupons.filter((c) => c.state === "active").length;
  const used = coupons.reduce((s, c) => s + c.used, 0);
  const given = coupons.reduce((s, c) => s + Number(c.given_paisa), 0);
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
    </>
  );

  return (
    <Page>
      {head}
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="coupons" />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Codes that work now" value={live} hint={coupons.length ? `${coupons.length} made in all` : "none made yet"} icon="award" tone={live ? "ok" : "neutral"} />
        <Stat label="Times used" value={used} hint="a cancelled fee gives its use back" icon="users" />
        <Stat label="Taken off fees" value={usd(given)} hint="the total your students saved, in US dollars" icon="wallet" />
      </div>

      <div className="mt-6 space-y-6">
        <Panel title="Make a code">
          <form action={createCoupon} className="space-y-3">
            {hidden}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="cp-code">The code</label>
                <input className="field uppercase" id="cp-code" name="code" required minLength={4} maxLength={24} dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="SIBLING10" />
                <p className="mt-1 text-[0.84rem] text-ink-soft">4 to 20 letters and numbers. Capitals and small letters count the same.</p>
              </div>
              <div>
                <label className="label" htmlFor="cp-label">Name of the offer</label>
                <input className="field" id="cp-label" name="label" required minLength={2} maxLength={80} placeholder="Second child in the family" />
                <p className="mt-1 text-[0.84rem] text-ink-soft">Students see this beside the discount on their fee.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="cp-kind">Takes off</label>
                <select className="field" id="cp-kind" name="kind" defaultValue="percent">
                  <option value="percent">A percentage of the fee</option>
                  <option value="fixed">A fixed amount in US dollars</option>
                </select>
              </div>
              <div>
                <label className="label" htmlFor="cp-value">How much</label>
                <input className="field" id="cp-value" name="value" required inputMode="decimal" dir="ltr" placeholder="10" />
                <p className="mt-1 text-[0.84rem] text-ink-soft">For a percentage, a number from 1 to 99. For an amount, US dollars, for example 5; a student paying in pounds or rupees gets the same value in their own currency. A fee is never made free: the smallest unit always stays.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="cp-course">Works for</label>
                <select className="field" id="cp-course" name="course_id" defaultValue="">
                  <option value="">Any fee</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>Fees for {c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="cp-until">Last day <span className="font-normal text-ink-soft">(optional)</span></label>
                <input className="field" id="cp-until" name="valid_until" type="date" min={today} />
              </div>
              <div>
                <label className="label" htmlFor="cp-max">How many students <span className="font-normal text-ink-soft">(optional)</span></label>
                <input className="field" id="cp-max" name="max" inputMode="numeric" dir="ltr" placeholder="No limit" />
              </div>
            </div>
            <p className="text-[0.84rem] text-ink-soft">A code for one course only works on fees you charged for that course (choose the course when you charge students).</p>
            <button className="btn btn-primary" type="submit">Make the code</button>
          </form>
        </Panel>

        <Panel title="Your codes" flush>
          {coupons.length === 0 ? (
            <p className="px-5 py-5 text-sm text-ink-soft">No codes yet. Make one above, then tell your students the code.</p>
          ) : (
            <ul className="divide-y divide-line">
              {coupons.map((c) => (
                <li key={c.id} className="space-y-2 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span dir="ltr" className="rounded-md bg-paper-2 px-2 py-0.5 text-sm font-bold tracking-wider">{c.code}</span>
                        <Pill tone={COUPON_STATE_TONE[c.state]}>{COUPON_STATE_LABEL[c.state]}</Pill>
                      </p>
                      <p className="mt-1 text-[0.95rem]"><span className="font-semibold">{offerText(c)}</span> &middot; {c.label}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <form action={setCouponActive}>
                        {hidden}<input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.active ? "0" : "1"} />
                        <button type="submit" className="text-sm font-semibold text-primary underline underline-offset-2">{c.active ? "Turn off" : "Turn on"}</button>
                      </form>
                      {c.used === 0 && (
                        <form action={deleteCoupon}>
                          {hidden}<input type="hidden" name="id" value={c.id} />
                          <ConfirmSubmit className="text-sm font-semibold text-danger underline underline-offset-2" message="Delete this discount code? This cannot be undone.">Delete</ConfirmSubmit>
                        </form>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-ink-soft">
                    {c.course_title ? `Fees for ${c.course_title}` : "Any fee"} &middot; used {c.used}{c.max_redemptions ? ` of ${c.max_redemptions}` : ""} &middot; {usd(Number(c.given_paisa))} taken off &middot; {c.valid_until ? `works until ${fmtDay(c.valid_until)}` : "no end date"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {uses && uses.length > 0 && (
          <Panel title="Who used a code" hint="The latest 100 uses, newest first." flush>
            <ul className="divide-y divide-line">
              {uses.map((u) => (
                <li key={u.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-[0.92rem]">
                  <p className="min-w-0"><span className="font-semibold">{u.student_name}</span> <span className="text-ink-soft">&middot; <span dir="ltr">{u.code}</span>{u.charge_title ? <> &middot; {u.charge_title}</> : null}{u.fees_count > 1 ? <> &middot; {u.fees_count} instalments</> : null}</span></p>
                  <p className="text-sm text-ink-soft"><span className="font-semibold text-ink">{formatMoney(u.discount_paisa, u.currency ?? "PKR")}</span> off &middot; {fmtDay(u.created_at)}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </Page>
  );
}
