import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { ACADEMY_STATUS_LABEL } from "@/modules/academies/schemas";
import { Flash, flashFrom } from "@/components/admin/ui";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Pill } from "@/components/dash/ui";
import { getAcademiesForAdmin, houseReady } from "@/modules/academy-platform/data";
import { ACADEMY_STATUS_TONE, BILLING_LABEL, BILLING_TONE, ago, billingLine, initials } from "@/modules/academy-platform/format";
import type { PlatformAcademy } from "@/modules/academy-platform/types";
import { createPartnerAcademy } from "../../academy-platform-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Academies | Admin", robots: { index: false, follow: false } };

const FILTERS: { key: string; label: string; test: (a: PlatformAcademy) => boolean }[] = [
  { key: "review", label: "Needs review", test: (a) => a.status === "pending" || a.status === "needs_info" },
  { key: "active", label: "Active", test: (a) => a.status === "active" },
  { key: "trial", label: "On trial", test: (a) => a.status === "active" && a.billing_state === "trial" },
  { key: "overdue", label: "Payment overdue", test: (a) => a.status === "active" && (a.billing_state === "grace" || a.billing_state === "lapsed") },
  { key: "closed", label: "Rejected or suspended", test: (a) => a.status === "rejected" || a.status === "suspended" },
  { key: "all", label: "All", test: () => true },
];

const GRID = "md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.6fr)_4.5rem_4.5rem_6.5rem]";

export default async function AcademiesAdmin({ params, searchParams }: PageProps<"/[locale]/admin/academies">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  await requireSuperAdmin(locale);
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const [{ rows: all, full }, migrated] = await Promise.all([getAcademiesForAdmin(), houseReady()]);
  // The owner's own academy is pinned in its own card; every filter, count and search below is about partner academies only.
  const house = all.find((a) => a.is_house) ?? null;
  const rows = all.filter((a) => !a.is_house);

  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, rows.filter(f.test).length]));
  const asked = typeof sp.show === "string" ? sp.show : "";
  const key = FILTERS.some((f) => f.key === asked) ? asked : counts.review ? "review" : "all";
  const q = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase().slice(0, 60);
  const filter = FILTERS.find((f) => f.key === key)!;
  const shown = rows.filter(filter.test).filter((a) => !q || [a.name, a.slug, a.owner_name, a.owner_email, a.city].some((v) => v?.toLowerCase().includes(q)));
  const base = href(locale, "/admin/academies");
  const showHouse = !!house && (!q || [house.name, house.slug].some((v) => v.toLowerCase().includes(q)));

  return (
    <Page>
      <PageHead kicker="Platform admin" title="Academies" intro="Your own academy comes first. Below it are the partner academies you host, with what each is using and how it stands on its plan. Open one to review it, change its plan or give it more time." />
      <Flash error={error} notice={notice} />
      {!full && <p role="status" className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">Plan and usage figures need the academy-platform database update (migration 25). Reviewing registrations still works.</p>}

      {showHouse && house && (
        <section aria-label="Your academy" className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-primary/25 bg-gradient-to-br from-[#e8f4f6] to-sheet px-5 py-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-dark font-display text-[0.94rem] text-gold">{initials(house.name)}</span>
          <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-4rem)]">
            <span className="flex flex-wrap items-center gap-2">
              <Link href={href(locale, `/admin/academies/${house.id}`)} className="truncate font-display text-[1.1rem] leading-tight text-primary-dark hover:underline">{house.name}</Link>
              <Pill tone="gold">Your academy</Pill>
            </span>
            <span className="mt-0.5 block text-[0.78rem] text-ink-soft">
              <span dir="ltr">/{house.slug}</span>{full ? ` · ${house.students.toLocaleString("en-PK")} students · ${house.courses_published} live course${house.courses_published === 1 ? "" : "s"}` : ""}
            </span>
          </span>
          <Link href={href(locale, `/academy/${house.slug}`)} className="btn btn-primary max-sm:w-full"><Icon name="home" className="h-4 w-4" /> Open dashboard</Link>
        </section>
      )}

      <div className="mt-5">
        <FilterTabs label="Filter academies" active={key} tabs={FILTERS.map((f) => ({ key: f.key, label: f.label, count: counts[f.key], href: `${base}?show=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}` }))} />
      </div>

      {migrated ? (
        <details className="mb-5 rounded-2xl border border-line bg-sheet">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 font-semibold text-primary-dark [&::-webkit-details-marker]:hidden"><Icon name="plus" className="h-4 w-4" /> Add academy</summary>
          <form action={createPartnerAcademy} className="grid gap-3 border-t border-line p-5 sm:grid-cols-3">
            <input type="hidden" name="locale" value={locale} />
            <div><label className="label" htmlFor="add-name">Academy name</label><input className="field" id="add-name" name="name" required minLength={2} maxLength={120} /></div>
            <div><label className="label" htmlFor="add-slug">Web address</label><input className="field" id="add-slug" name="slug" required minLength={3} maxLength={40} pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" dir="ltr" placeholder="noor-academy" /></div>
            <div><label className="label" htmlFor="add-owner">Owner&apos;s email</label><input className="field" id="add-owner" name="owner_email" type="email" required maxLength={254} dir="ltr" autoComplete="off" /></div>
            <p className="text-[0.78rem] text-ink-soft sm:col-span-3">The owner must already have an account on this site. The academy starts active on the starting plan with its free trial, and the owner can open it from their account. The web address uses lowercase letters, numbers and hyphens, 3 to 40 characters.</p>
            <div className="sm:col-span-3"><button className="btn btn-primary" type="submit">Add academy</button></div>
          </form>
        </details>
      ) : (
        <p role="status" className="mb-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">Adding an academy from here needs the database update for your own academy (migration 49).</p>
      )}

      <form action={base} role="search" className="mb-5 flex max-w-md gap-2">
        <input type="hidden" name="show" value={key} />
        <input name="q" defaultValue={q} className="field min-w-0 flex-1" placeholder="Search by academy, owner, email or city" aria-label="Search academies" />
        <button className="btn btn-ghost" type="submit">Search</button>
      </form>

      {shown.length === 0 ? (
        <Empty icon="building" title={q ? "No academy matches that search" : rows.length ? "Nothing here" : "No partner academies yet"}>{q ? "Try a shorter word, or choose All." : rows.length ? "Academies that fit this filter will appear here." : "Use Add academy to host another academy, or wait for one to register."}</Empty>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-sheet">
          <div className={`hidden gap-4 border-b border-line bg-paper-2/60 px-5 py-2.5 text-[0.8rem] font-bold uppercase tracking-[0.1em] text-ink-soft md:grid ${GRID}`}>
            <span>Academy</span><span>Status and plan</span><span>Students</span><span title="Live courses out of all courses">Courses</span><span>Last active</span>
          </div>
          <ul className="divide-y divide-line">
            {shown.map((a) => (
              <li key={a.id}>
                <Link href={href(locale, `/admin/academies/${a.id}`)} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition-colors hover:bg-paper-2/50 md:grid ${GRID}`}>
                  <span className="flex min-w-0 items-center gap-3 max-md:basis-full">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-dark font-display text-[0.9rem] text-gold">{initials(a.name)}</span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{a.name}</span>
                      <span className="block truncate text-[0.8rem] text-ink-soft"><span dir="ltr">/{a.slug}</span>{a.owner_name ? ` · ${a.owner_name}` : ""}{a.city ? ` · ${a.city}` : ""}</span>
                    </span>
                  </span>
                  <span className="min-w-0 max-md:basis-full">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Pill tone={ACADEMY_STATUS_TONE[a.status] ?? "neutral"}>{ACADEMY_STATUS_LABEL[a.status] ?? a.status}</Pill>
                      {a.status === "active" && a.billing_state && <Pill tone={BILLING_TONE[a.billing_state]}>{BILLING_LABEL[a.billing_state]}</Pill>}
                    </span>
                    {full && a.status === "active" && <span className="mt-1 block truncate text-[0.8rem] text-ink-soft">{a.plan_name ? `${a.plan_name} · ` : ""}{billingLine(a)}</span>}
                  </span>
                  <span className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Students </span>{full ? a.students.toLocaleString("en-PK") : "-"}</span>
                  <span className="text-[0.86rem]"><span className="text-ink-soft md:hidden">Courses live </span>{full ? `${a.courses_published}/${a.courses_total}` : "-"}</span>
                  <span className="text-[0.78rem] text-ink-soft">{full ? ago(a.last_active) : `Registered ${ago(a.created_at)}`}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Page>
  );
}
