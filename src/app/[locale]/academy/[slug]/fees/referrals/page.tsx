import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { requireScope } from "@/modules/academy-platform/data";
import { REFERRAL_STATUS_LABEL, REFERRAL_STATUS_TONE, getReferralList, getReferralProgram } from "@/modules/academy-platform/referrals";
import { fmtDay } from "@/modules/academy-platform/format";
import { declineReferral, matchReferral, saveReferralSettings } from "../../../../academy-referral-actions";
import { FeesNav } from "../fees-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Referrals", robots: { index: false, follow: false } };

export default async function ReferralsPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/fees/referrals">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, access, migrated } = await requireScope(locale, slug, "fees");
  if (!migrated) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const base = href(locale, `/academy/${academy.slug}/fees`);

  const [program, list] = await Promise.all([getReferralProgram(academy.id), getReferralList(academy.id)]);
  const head = (
    <PageHead
      kicker="Fees"
      title="Referrals"
      intro="A student family tells another family about the academy. When the new family's first payment is approved, both families get a credit: a percentage off one month of fees. Families never see each other's names."
    />
  );

  if (!program || !list) {
    return (
      <Page>
        {head}
        <FeesNav base={base} active="referrals" />
        <Empty icon="alert" title="Referrals need the latest database update">Once it is applied, you can switch them on here.</Empty>
      </Page>
    );
  }

  const waiting = list.filter((r) => r.status === "requested").length;
  const rewarded = list.filter((r) => r.status === "rewarded").length;
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
    </>
  );

  return (
    <Page>
      {head}
      <Flash error={error} notice={notice} />
      <FeesNav base={base} active="referrals" />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Referrals" value={program.enabled ? "On" : "Off"} hint={`${program.percent}% off one month of fees, for each family`} icon="award" tone={program.enabled ? "ok" : "neutral"} />
        <Stat label="Waiting for a first payment" value={waiting} hint="a credit is given when it is approved" icon="users" tone={waiting ? "warn" : "neutral"} />
        <Stat label="Rewarded" value={rewarded} hint="both families got their credit" icon="wallet" />
      </div>

      <div className="mt-6 space-y-6">
        <Panel title="Switch on or off">
          {access.full ? (
            <form action={saveReferralSettings} className="space-y-3">
              {hidden}
              <label className="flex items-start gap-3 text-[0.95rem]">
                <input type="checkbox" name="enabled" value="1" defaultChecked={program.enabled} className="mt-1 h-5 w-5 shrink-0 accent-primary" />
                <span>Let students refer families. Each student sees a personal code and link on their Refer a family page.</span>
              </label>
              <div className="max-w-xs">
                <label className="label" htmlFor="rf-percent">Credit for each family</label>
                <input className="field" id="rf-percent" name="percent" required inputMode="numeric" dir="ltr" defaultValue={program.percent} />
                <p className="mt-1 text-[0.84rem] text-ink-soft">A whole number from 5 to 50. It is a percentage off one month of fees. The number is fixed for each referral when it is made, so changing it later does not change referrals already made.</p>
              </div>
              <button className="btn btn-primary" type="submit">Save</button>
            </form>
          ) : (
            <p className="text-sm text-ink-soft">Referrals are {program.enabled ? "on" : "off"}, at {program.percent}% off one month of fees for each family. Only the super admin or a full administrator can change this.</p>
          )}
          <p className="mt-4 text-[0.84rem] text-ink-soft">A credit lasts 12 months. A student uses it on one fee that has no discount and no payment sent yet, and it can never make a fee free. A family cannot refer itself, and a family that has already paid cannot be referred.</p>
        </Panel>

        <Panel title="Referrals made" hint="The latest 200, newest first." flush>
          {list.length === 0 ? (
            <p className="px-5 py-5 text-sm text-ink-soft">No referrals yet. They appear here when a visitor types a student&apos;s code on the free trial form.</p>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((r) => (
                <li key={r.id} className="space-y-2 px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{r.referred_name}</span>
                        <Pill tone={REFERRAL_STATUS_TONE[r.status]}>{REFERRAL_STATUS_LABEL[r.status]}</Pill>
                      </p>
                      <p className="mt-1 text-sm text-ink-soft">
                        Told by {r.referrer_name} &middot; {r.percent}% off for each family &middot; asked {fmtDay(r.created_at)}
                        {r.rewarded_at ? <> &middot; rewarded {fmtDay(r.rewarded_at)}</> : null}
                      </p>
                      {r.referred_email ? <p className="text-sm text-ink-soft" dir="ltr">{r.referred_email}</p> : null}
                      {r.note ? <p className="mt-1 text-sm text-ink-soft">Note: {r.note}</p> : null}
                    </div>
                    {r.status === "requested" && (
                      <form action={declineReferral} className="flex flex-wrap items-center gap-2">
                        {hidden}<input type="hidden" name="id" value={r.id} />
                        <input className="field !w-48 !py-1.5 text-sm" name="reason" maxLength={300} placeholder="Reason (optional)" aria-label="Reason for declining" />
                        <ConfirmSubmit className="text-sm font-semibold text-danger underline underline-offset-2" message="Decline this referral? No credit will be given to either family.">Decline</ConfirmSubmit>
                      </form>
                    )}
                  </div>
                  {r.status === "requested" && !r.matched && (
                    <form action={matchReferral} className="flex flex-wrap items-center gap-2 text-sm">
                      {hidden}<input type="hidden" name="id" value={r.id} />
                      <label className="text-ink-soft" htmlFor={`rf-m-${r.id}`}>Not linked to a student yet. If this family signed up with a different email, link it:</label>
                      <input className="field !w-56 !py-1.5 text-sm" id={`rf-m-${r.id}`} name="email" type="email" dir="ltr" placeholder="Student's email" />
                      <button type="submit" className="font-semibold text-primary underline underline-offset-2">Link</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Page>
  );
}
