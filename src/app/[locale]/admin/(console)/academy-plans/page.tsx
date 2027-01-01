import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Empty, Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { getAcademiesForAdmin, getAllPlans } from "@/modules/academy-platform/data";
import { money } from "@/modules/academy-platform/format";
import type { PlanRow } from "@/modules/academy-platform/types";
import { createPlan, makeDefaultPlan, savePlan } from "../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Academy plans | Admin", robots: { index: false, follow: false } };

/** The fields every plan has, for both the edit form and the new-plan form. Blank limits mean "no limit". */
function PlanFields({ plan, id, offersDomain, offersParent, offersStorage }: { plan?: PlanRow; id: string; offersDomain: boolean; offersParent: boolean; offersStorage: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2"><label className="label" htmlFor={`n-${id}`}>Name</label><input className="field" id={`n-${id}`} name="name" defaultValue={plan?.name} required minLength={2} maxLength={80} /></div>
      <div><label className="label" htmlFor={`p-${id}`}>Price a month (Rs)</label><input className="field" id={`p-${id}`} name="price_rupees" type="number" min={0} step={1} defaultValue={plan ? plan.price_paisa / 100 : ""} required /></div>
      <div><label className="label" htmlFor={`t-${id}`}>Free trial (days)</label><input className="field" id={`t-${id}`} name="trial_days" type="number" min={0} max={90} defaultValue={plan?.trial_days ?? 0} /></div>
      <div className="sm:col-span-2 lg:col-span-4"><label className="label" htmlFor={`d-${id}`}>Description</label><input className="field" id={`d-${id}`} name="description" defaultValue={plan?.description ?? ""} maxLength={500} /></div>
      <div><label className="label" htmlFor={`c-${id}`}>Courses</label><input className="field" id={`c-${id}`} name="max_courses" type="number" min={1} defaultValue={plan?.max_courses ?? ""} placeholder="No limit" /></div>
      <div><label className="label" htmlFor={`te-${id}`}>Teachers</label><input className="field" id={`te-${id}`} name="max_teachers" type="number" min={1} defaultValue={plan?.max_teachers ?? ""} placeholder="No limit" /></div>
      <div><label className="label" htmlFor={`s-${id}`}>Students (soft)</label><input className="field" id={`s-${id}`} name="max_students" type="number" min={1} defaultValue={plan?.max_students ?? ""} placeholder="No limit" /></div>
      {offersStorage && (
        <div>
          <label className="label" htmlFor={`st-${id}`}>Storage (MB)</label>
          <input type="hidden" name="offers_storage" value="1" />
          <input className="field" id={`st-${id}`} name="storage_mb" type="number" min={0} step={1} defaultValue={plan?.storage_mb ?? 1024} required />
          <p className="mt-1 text-[0.85rem] text-ink-soft">Library files plus student recordings. 1024 MB is 1 GB.</p>
        </div>
      )}
      <div className="flex flex-col justify-end gap-2 pb-1 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="white_label" defaultChecked={plan?.white_label ?? false} /> White label (hide our brand)</label>
        {offersDomain && (
          <label className="flex items-center gap-2"><input type="hidden" name="offers_domain" value="1" /><input type="checkbox" name="custom_domain" defaultChecked={plan?.custom_domain ?? false} /> Own web address (learn.theirname.com)</label>
        )}
        {offersParent && (
          <label className="flex items-center gap-2"><input type="hidden" name="offers_parent" value="1" /><input type="checkbox" name="parent_view" defaultChecked={plan?.parent_view ?? false} /> Parent view (parents follow their child)</label>
        )}
        <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={plan?.is_active ?? true} /> On offer to academies</label>
      </div>
    </div>
  );
}

export default async function AcademyPlansAdmin({ params, searchParams }: PageProps<"/[locale]/admin/academy-plans">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireSuperAdmin(locale);
  const { error, notice } = flashFrom(await searchParams);
  const [plans, { rows }] = await Promise.all([getAllPlans(), getAcademiesForAdmin()]);
  // The checkbox is only offered once the database has the column (migration 35).
  const offersDomain = plans.some((p) => typeof p.custom_domain === "boolean");
  const offersParent = plans.some((p) => typeof p.parent_view === "boolean");
  const offersStorage = plans.some((p) => typeof p.storage_mb === "number");
  const subscribers = (code: string) => rows.filter((a) => !a.is_house && a.plan_code === code && a.status === "active").length;

  return (
    <Page>
      <PageHead kicker="Academies business" title="Academy plans" intro="What academies pay each month and what each plan lets them do. A new price applies from the next invoice; invoices already issued keep the price they were issued at." />
      <Flash error={error} notice={notice} />

      {plans.length === 0 ? (
        <div className="mt-6"><Empty icon="layers" title="No plans found">If this is unexpected, the academy-platform database update (migration 25) has not been run yet.</Empty></div>
      ) : (
        <div className="mt-6 space-y-6">
          {plans.map((p) => (
            <Panel key={p.id} title={p.name}
              hint={`${subscribers(p.code)} active academ${subscribers(p.code) === 1 ? "y" : "ies"} on this plan · code ${p.code}`}
              action={<span className="flex flex-wrap items-center gap-1.5">{p.is_default && <Pill tone="info">Starting plan</Pill>}{!p.is_active && <Pill tone="neutral">Retired</Pill>}<Pill tone="neutral">{money(p.price_paisa)} a month</Pill></span>}>
              <form action={savePlan}>
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="plan_id" value={p.id} />
                <PlanFields plan={p} id={p.id} offersDomain={offersDomain} offersParent={offersParent} offersStorage={offersStorage} />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button className="btn btn-primary" type="submit">Save {p.name}</button>
                </div>
              </form>
              {!p.is_default && p.is_active && (
                <form action={makeDefaultPlan} className="mt-3 border-t border-line pt-3">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="plan_id" value={p.id} />
                  <button className="btn btn-ghost" type="submit">Make this the plan new academies start on</button>
                </form>
              )}
            </Panel>
          ))}
        </div>
      )}

      <Panel title="Add a plan" hint="For example an annual or a non-profit plan. Academies can switch to any plan that is on offer." className="mt-6">
        <form action={createPlan}>
          <input type="hidden" name="locale" value={locale} />
          <div className="mb-3 max-w-xs"><label className="label" htmlFor="code">Code</label><input className="field" id="code" name="code" required minLength={2} maxLength={40} pattern="[a-z0-9\-]{2,40}" placeholder="non-profit" dir="ltr" /><p className="mt-1 text-[0.85rem] text-ink-soft">Lowercase letters, numbers and hyphens. Cannot be changed later.</p></div>
          <PlanFields id="new" offersDomain={offersDomain} offersParent={offersParent} offersStorage={offersStorage} />
          <button className="btn btn-primary mt-4" type="submit">Add plan</button>
        </form>
      </Panel>
    </Page>
  );
}
