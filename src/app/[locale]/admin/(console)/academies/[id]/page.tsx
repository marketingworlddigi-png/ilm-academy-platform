import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { ACADEMY_REVIEW_STATUSES, ACADEMY_STATUS_LABEL } from "@/modules/academies/schemas";
import { Flash, flashFrom } from "@/components/admin/ui";
import { InvoiceReview } from "@/components/admin/invoice-review";
import { Icon } from "@/components/dash/icons";
import { ActivityFeed } from "@/components/dash/activity-feed";
import { Empty, Facts, Meter, Page, PageHead, Panel, Pill, Stat } from "@/components/dash/ui";
import { getActivity, getAcademiesForAdmin, getAcademyReview, getAllPlans, getBilling, getPaymentMethods, getPlatformInvoices } from "@/modules/academy-platform/data";
import {
  ACADEMY_TYPES, AUDIENCES, BOARDS, OWNER_ROLES, REFERRAL_SOURCES, STUDENT_RANGES, SUBJECT_OPTIONS, TEACHER_RANGES, TEACHING_LANGUAGES, TEACHING_MODES,
  hasProfile, labelOf, labelsOf,
} from "@/modules/academy-platform/profile-options";
import { ACADEMY_STATUS_TONE, BILLING_LABEL, BILLING_TONE, ago, billingLine, fmtDay, money } from "@/modules/academy-platform/format";
import { academyPageHref } from "@/modules/academy-platform/site-courses";
import { reviewAcademy } from "../../../academy-actions";
import { STATUS_LABEL, type DomainRow, type DomainStatus } from "@/modules/academy-platform/domains";
import { checkAcademyDomain, extendAcademy, moveAcademyToPlan, setAcademyDomainState } from "../../../academy-platform-actions";

export const dynamic = "force-dynamic";
const DOMAIN_TONE: Record<DomainStatus, "ok" | "info" | "warn" | "bad"> = { pending: "warn", verified: "info", active: "ok", failed: "bad" };
export const metadata: Metadata = { title: "Academy | Admin", robots: { index: false, follow: false } };

export default async function AcademyAdminDetail({ params, searchParams }: PageProps<"/[locale]/admin/academies/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const ok = idSchema.safeParse(id);
  if (!ok.success) notFound();
  const { error, notice } = flashFrom(await searchParams);
  const back = `/admin/academies/${ok.data}`;

  const { rows, full } = await getAcademiesForAdmin();
  const a = rows.find((r) => r.id === ok.data);
  if (!a) notFound();

  const [extra, billing, plans, invoices, methods, activity] = await Promise.all([
    getAcademyReview(a.id),
    full ? getBilling(a.id) : null, getAllPlans(), full ? getPlatformInvoices(a.id, 12) : [], getPaymentMethods(), full ? getActivity(a.id, 12) : null,
  ]);
  // Read apart so a database without migration 35 simply shows no web-address panel.
  const { data: domainData, error: domainError } = await supabase.from("academy_domains")
    .select("hostname, verify_token, status, last_error, checked_at, verified_at, activated_at").eq("academy_id", a.id).maybeSingle();
  const domain = domainError ? null : ((domainData ?? null) as DomainRow | null);
  const methodLabel = Object.fromEntries(methods.map((m) => [m.code, m.label]));
  const profile = extra.profile;
  const list = (items: string[]) => (items.length ? items.join(", ") : "-");
  const reviewing = a.status === "pending" || a.status === "needs_info";
  // The owner's own academy: no review, plan, billing or invoices (migration 49 also refuses them in the database).
  const own = a.is_house;
  // A partner academy has no public page on the academy website (its storefront is switched off), so no link is shown there.
  const partnerPage = academyPageHref(locale, a.slug, false);
  const currentPlan = plans.find((p) => p.code === a.plan_code);

  return (
    <Page>
      <p className="mb-3 text-sm"><Link className="inline-flex items-center gap-1.5 font-semibold text-primary underline-offset-2 hover:underline" href={href(locale, "/admin/academies")}><Icon name="arrow" className="h-3.5 w-3.5 rotate-180 rtl:rotate-0" /> All academies</Link></p>
      <PageHead kicker={own ? "Your academy" : "Academy"} title={a.name}
        intro={<span className="flex flex-wrap items-center gap-2"><span dir="ltr">/{a.slug}</span><Pill tone={ACADEMY_STATUS_TONE[a.status] ?? "neutral"}>{ACADEMY_STATUS_LABEL[a.status] ?? a.status}</Pill>{own && <Pill tone="gold">Your academy</Pill>}{!own && full && a.status === "active" && a.billing_state && <Pill tone={BILLING_TONE[a.billing_state]}>{BILLING_LABEL[a.billing_state]}</Pill>}</span>}
        actions={own ? <Link className="btn btn-primary" href={href(locale, `/academy/${a.slug}`)}><Icon name="home" className="h-4 w-4" /> Open dashboard</Link>
          : a.status === "active" && partnerPage ? <Link className="btn btn-ghost" href={partnerPage}><Icon name="external" className="h-4 w-4" /> View public page</Link> : undefined} />
      <Flash error={error} notice={notice} />
      {own && (
        <p role="note" className="mt-4 rounded-xl border border-primary/25 bg-[#e8f4f6] px-4 py-3 text-[0.9rem] text-primary-dark">
          <strong>This is your own academy.</strong> It has no plan, trial or billing, and it cannot be suspended or rejected from here. Run it from its own dashboard.
        </p>
      )}

      {full && (
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Students" value={a.students.toLocaleString("en-PK")} icon="users" hint={`${a.teachers} teacher${a.teachers === 1 ? "" : "s"}`} />
          <Stat label="Courses live" value={a.courses_published} icon="layers" hint={`${a.courses_total} in total`} />
          <Stat label="Enrolments" value={a.enrollments.toLocaleString("en-PK")} icon="book" hint="Active course seats" />
          <Stat label="Applications waiting" value={a.admissions_new} icon="inbox" tone={a.admissions_new ? "warn" : "neutral"} hint={`Last active ${ago(a.last_active)}`} />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {!own && <Panel title={reviewing ? "Review this academy" : "Status"} hint={reviewing ? "Approving starts its free trial and puts its page live. Anything else needs a note the academy can read." : "Change the outcome at any time. The academy sees your note, and the decision is recorded."}>
            {extra?.status_note && <p className="mb-4 rounded-lg bg-paper-2 px-3 py-2 text-[0.9rem]"><strong>Current note:</strong> {extra.status_note}</p>}
            <form action={reviewAcademy} className="grid gap-3 sm:grid-cols-[auto_1fr_auto] sm:items-end">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="back" value={back} />
              <div>
                <label className="label" htmlFor="st">Outcome</label>
                <select className="field" id="st" name="status" defaultValue={a.status === "active" ? "suspended" : "active"}>
                  {ACADEMY_REVIEW_STATUSES.map((s) => <option key={s} value={s}>{{ active: "Approve (active)", needs_info: "Needs more information", rejected: "Reject", suspended: "Suspend" }[s]}</option>)}
                </select>
              </div>
              <div><label className="label" htmlFor="nt">Note (required unless approving)</label><input className="field" id="nt" name="note" maxLength={500} /></div>
              <button className="btn btn-primary" type="submit">Apply</button>
            </form>
          </Panel>}

          {!own && <Panel title="What they told us" hint="The answers from the registration form. Use them to decide whether to approve.">
            {!extra.profiled ? (
              <Empty icon="inbox" title="Answers are not being recorded yet">The extra registration questions are stored once migration 28 has been run on the database.</Empty>
            ) : !hasProfile(profile) ? (
              <Empty icon="inbox" title="Registered before these questions">This academy signed up before the registration form asked about its teaching.</Empty>
            ) : (
              <Facts rows={[
                ["Kind of academy", labelOf(ACADEMY_TYPES, profile.academy_type) ?? "-"],
                ["Subjects", list(labelsOf(SUBJECT_OPTIONS, profile.subjects))],
                ["Board or tradition", labelOf(BOARDS, profile.board) ?? "-"],
                ["Students are", list(labelsOf(AUDIENCES, profile.audience))],
                ["Taught", list(labelsOf(TEACHING_MODES, profile.teaching_modes))],
                ["Languages", list(labelsOf(TEACHING_LANGUAGES, profile.languages))],
                ["Started", profile.established_year ?? "-"],
                ["Students now", labelOf(STUDENT_RANGES, profile.student_range) ?? "-"],
                ["Teachers now", labelOf(TEACHER_RANGES, profile.teacher_range) ?? "-"],
              ]} />
            )}
            {extra.profiled && (
              <div className="mt-5 border-t border-line pt-4">
                <Facts rows={[
                  ["Their role", labelOf(OWNER_ROLES, profile.owner_role) ?? "-"],
                  ["Heard about us", labelOf(REFERRAL_SOURCES, profile.referral_source) ?? "-"],
                  ["Confirmed authorised", extra.terms_accepted_at ? fmtDay(extra.terms_accepted_at) : "Not recorded"],
                ]} />
              </div>
            )}
            {extra.links.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <Facts rows={extra.links.map(([label, url]) => [label, <a key={label} className="break-all text-primary underline-offset-2 hover:underline" href={url} target="_blank" rel="noopener noreferrer" dir="ltr">{url}</a>])} />
              </div>
            )}
          </Panel>}

          {full && !own && (
            <Panel title="Invoices" hint="What this academy has been billed for its plan" flush>
              {invoices.length ? (
                <ul className="divide-y divide-line">
                  {invoices.map((i) => <li key={i.id}><InvoiceReview invoice={i} locale={locale} back={back} methods={methodLabel} /></li>)}
                </ul>
              ) : <div className="px-5 pb-5"><Empty icon="wallet" title="No invoices yet">An invoice is created when the academy chooses to pay for a plan.</Empty></div>}
            </Panel>
          )}

          {full && (
            <Panel title="Recent activity">
              {activity?.length ? <ActivityFeed rows={activity} /> : <Empty icon="activity" title="Nothing yet">Enrolments, applications and certificates at this academy will show up here.</Empty>}
            </Panel>
          )}
        </div>

        <div className="space-y-6">
          {full && !own && (
            <Panel title="Plan and billing">
              <Facts rows={[
                ["Plan", a.plan_name ? `${a.plan_name} · ${money(a.plan_price_paisa)} a month` : "None"],
                ["Standing", a.billing_state ? <Pill key="b" tone={BILLING_TONE[a.billing_state]}>{BILLING_LABEL[a.billing_state]}</Pill> : "-"],
                ["Detail", billingLine(a)],
                ["White label", currentPlan ? (currentPlan.white_label ? "Included" : "Not included") : "-"],
              ]} />
              {billing && (
                <div className="mt-5 space-y-3 border-t border-line pt-4">
                  <Meter label="Courses" used={billing.usage.courses} max={billing.plan.max_courses} />
                  <Meter label="Teachers" used={billing.usage.teachers} max={billing.plan.max_teachers} />
                  <Meter label="Students" used={billing.usage.students} max={billing.plan.max_students} />
                </div>
              )}

              <form action={moveAcademyToPlan} className="mt-5 border-t border-line pt-4">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={a.id} /><input type="hidden" name="back" value={back} />
                <label className="label" htmlFor="plan">Move to plan</label>
                <div className="flex gap-2">
                  <select className="field min-w-0 flex-1" id="plan" name="plan_id" defaultValue={currentPlan?.id}>
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({money(p.price_paisa)}){p.is_active ? "" : " - retired"}</option>)}
                  </select>
                  <button className="btn btn-ghost shrink-0" type="submit">Change</button>
                </div>
                <p className="mt-1.5 text-[0.85rem] text-ink-soft">As an administrator you may move an academy even if it is over the new plan&apos;s limits.</p>
              </form>

              <form action={extendAcademy} className="mt-5 border-t border-line pt-4">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={a.id} /><input type="hidden" name="back" value={back} />
                <p className="label">Give more time</p>
                <div className="grid grid-cols-[5rem_minmax(0,1fr)_auto] gap-2">
                  <label className="sr-only" htmlFor="days">Days</label>
                  <input className="field" id="days" name="days" type="number" min={1} max={730} defaultValue={14} required />
                  <label className="sr-only" htmlFor="why">Reason</label>
                  <input className="field" id="why" name="note" maxLength={200} placeholder="Reason" />
                  <button className="btn btn-ghost" type="submit">Add days</button>
                </div>
                <p className="mt-1.5 text-[0.85rem] text-ink-soft">Extends the free trial, or the paid period if the academy is already paying.</p>
              </form>
            </Panel>
          )}

          {full && !domainError && (
            <Panel title="Web address" hint="The address this academy connected for itself.">
              {domain ? (
                <>
                  <Facts rows={[
                    ["Address", <bdi key="h" dir="ltr">{domain.hostname}</bdi>],
                    ["State", <Pill key="s" tone={DOMAIN_TONE[domain.status]}>{STATUS_LABEL[domain.status]}</Pill>],
                    ["Detail", domain.last_error ?? "-"],
                    ["Last checked", domain.checked_at ? ago(domain.checked_at) : "Never"],
                    ["Plan includes it", currentPlan?.custom_domain === undefined ? "-" : currentPlan.custom_domain ? "Yes" : "No"],
                  ]} />
                  {domain.status !== "active" && (
                    <form action={checkAcademyDomain} className="mt-4">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={a.id} /><input type="hidden" name="back" value={back} />
                      <button className="btn btn-ghost" type="submit">Check now</button>
                    </form>
                  )}
                  <form action={setAcademyDomainState} className="mt-4 border-t border-line pt-4">
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={a.id} /><input type="hidden" name="back" value={back} />
                    <p className="label">Set the state by hand</p>
                    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] gap-2">
                      <label className="sr-only" htmlFor="dstate">State</label>
                      <select className="field" id="dstate" name="state" defaultValue={domain.status}>
                        {(["pending", "verified", "active", "failed"] as const).map((v) => <option key={v} value={v}>{STATUS_LABEL[v]}</option>)}
                      </select>
                      <label className="sr-only" htmlFor="dnote">Note</label>
                      <input className="field" id="dnote" name="note" maxLength={300} placeholder="Note shown to the academy" />
                      <button className="btn btn-ghost" type="submit">Save</button>
                    </div>
                    <p className="mt-1.5 text-[0.85rem] text-ink-soft">Use this when the certificate service is not connected: add the hostname in Cloudflare yourself, then switch it to Live here. Only a live address is served.</p>
                  </form>
                </>
              ) : <p className="text-sm text-ink-soft">No address connected.</p>}
            </Panel>
          )}

          <Panel title="About">
            <Facts rows={[
              ["Owner", a.owner_name ?? "Unnamed"],
              ["Email", a.owner_email ? <a key="e" className="text-primary underline-offset-2 hover:underline" href={`mailto:${a.owner_email}`}>{a.owner_email}</a> : "-"],
              ["WhatsApp (private)", extra.owner_phone ? <bdi key="p" dir="ltr">{extra.owner_phone}</bdi> : "-"],
              ["Shown on its page", [extra.contact_whatsapp && "WhatsApp", extra.contact_email && "Email"].filter(Boolean).join(" and ") || "No contact details"],
              ["Location", [a.city, a.country].filter(Boolean).join(", ") || "-"],
              ["Registered", fmtDay(a.created_at)],
              ["Web address", <span key="s" dir="ltr">/a/{a.slug}</span>],
            ]} />
            {extra?.description && <p className="mt-4 border-t border-line pt-4 text-[0.9rem] leading-relaxed text-ink-soft">{extra.description}</p>}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
