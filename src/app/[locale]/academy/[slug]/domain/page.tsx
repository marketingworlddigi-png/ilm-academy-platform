import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Page, PageHead, Panel, Pill, type Tone } from "@/components/dash/ui";
import { getBilling, isHouseAcademy, requireAcademy } from "@/modules/academy-platform/data";
import { academyPageHref } from "@/modules/academy-platform/site-courses";
import { domainTarget } from "@/modules/academy-platform/domain-service";
import { STATUS_LABEL, dnsRecords, isApexDomain, relativeName, type DomainRow, type DomainStatus } from "@/modules/academy-platform/domains";
import { ago } from "@/modules/academy-platform/format";
import { checkDomain, connectDomain, disconnectDomain } from "../../../domain-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Web address", robots: { index: false, follow: false } };

const TONE: Record<DomainStatus, Tone> = { pending: "warn", verified: "info", active: "ok", failed: "bad" };

export default async function DomainPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/domain">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, supabase, migrated } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);

  // Read apart from the rest of the dashboard so a database without migration 35 shows a notice instead of failing.
  const { data, error: tableError } = await supabase.from("academy_domains")
    .select("hostname, verify_token, status, last_error, checked_at, verified_at, activated_at").eq("academy_id", academy.id).maybeSingle();
  const ready = migrated && !tableError;
  const row = (data ?? null) as DomainRow | null;

  const billing = ready ? await getBilling(academy.id) : null;
  let allowed: boolean | null = null;
  if (billing) {
    const { data: plan, error: planError } = await supabase.from("academy_plans").select("custom_domain").eq("id", billing.plan.id).maybeSingle();
    allowed = planError ? null : !!plan?.custom_domain;
  }
  const live = academy.status === "active";
  const canConnect = ready && live && allowed !== false;
  const target = domainTarget();
  const records = row ? dnsRecords(row.hostname, row.verify_token, target) : [];
  const link = row ? `https://${row.hostname}/${locale}` : null;
  const pageHref = academyPageHref(locale, academy.slug, isHouseAcademy(academy.slug));

  return (
    <Page narrow>
      <PageHead kicker="Web address" title="Your own web address"
        intro="Let students open your academy at an address you own, such as learn.youracademy.com. It shows your name and logo, and the secure padlock is set up for you."
        actions={pageHref ? <Link className="btn btn-ghost" href={pageHref}><Icon name="external" className="h-4 w-4" /> View your page</Link> : undefined} />
      <Flash error={error} notice={notice} />

      {!ready && <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">Your own web address needs the latest database update before it can be used. Ask the platform team to run it.</p>}
      {ready && !live && <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">You can connect your own address once your academy has been approved.</p>}
      {ready && live && allowed === false && (
        <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">
          Your plan does not include your own web address. <Link className="font-semibold text-primary underline" href={href(locale, `/academy/${academy.slug}/billing`)}>See plans</Link> to add it.
        </p>
      )}

      {ready && (row || canConnect) && (
        <div className="mt-6 space-y-6">
          <Panel title={row ? "Your address" : "Choose your address"}
            hint="Use a subdomain of a domain you own, for example learn.youracademy.com. A subdomain is easier to connect than the main domain.">
            {canConnect ? (
              <form action={connectDomain} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                <div>
                  <label className="label" htmlFor="hostname">Web address</label>
                  <input className="field" id="hostname" name="hostname" dir="ltr" defaultValue={row?.hostname ?? ""} placeholder="learn.youracademy.com"
                    autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
                </div>
                <button className="btn btn-primary" type="submit">{row ? "Change address" : "Save address"}</button>
              </form>
            ) : (
              row && <p className="font-semibold" dir="ltr">{row.hostname}</p>
            )}
            {row && row.status !== "active" && (
              <p className="mt-3 text-[0.85rem] text-ink-soft">Changing the address starts the check again. The old address stops working.</p>
            )}
          </Panel>

          {row && (
            <Panel title="Add these records where you bought your domain"
              hint="Open the DNS settings of your domain at your registrar (the company you bought it from) and add both records. Copy each value exactly.">
              <ol className="space-y-4">
                {records.map((r, i) => (
                  <li key={r.type} className="rounded-xl border border-line p-4">
                    <p className="flex flex-wrap items-center gap-2 text-[0.9rem]">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[0.84rem] font-bold text-white">{i + 1}</span>
                      <span className="font-semibold">{r.type} record</span>
                      <span className="text-ink-soft">{r.purpose}</span>
                    </p>
                    <dl className="mt-3 grid gap-x-4 gap-y-2 text-[0.88rem] sm:grid-cols-[6.5rem_minmax(0,1fr)]">
                      <dt className="text-ink-soft">Name</dt>
                      <dd className="min-w-0"><code dir="ltr" className="select-all break-all rounded bg-paper-2 px-1.5 py-0.5">{relativeName(r.name, row.hostname)}</code>
                        <span className="ms-2 text-[0.84rem] text-ink-soft">(full name <bdi dir="ltr">{r.name}</bdi>)</span></dd>
                      <dt className="text-ink-soft">Value</dt>
                      <dd className="min-w-0"><code dir="ltr" className="select-all break-all rounded bg-paper-2 px-1.5 py-0.5">{r.value}</code></dd>
                    </dl>
                  </li>
                ))}
              </ol>
              {!target && (
                <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-[0.88rem]">
                  The second record (CNAME) is not shown yet because the platform has not set its connection address. Add the first record now; the platform team will tell you the second.
                </p>
              )}
              {isApexDomain(row.hostname) && (
                <p className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-[0.88rem]">
                  <strong>{row.hostname}</strong> is a main domain. Many registrars do not allow a CNAME record on a main domain. If yours does not, connect a subdomain instead, such as <bdi dir="ltr">learn.{row.hostname}</bdi>.
                </p>
              )}
              <p className="mt-4 text-[0.85rem] text-ink-soft">DNS changes can take a few minutes, sometimes a few hours, to spread. If your domain is on Cloudflare, set the CNAME to &ldquo;DNS only&rdquo; (grey cloud).</p>
            </Panel>
          )}

          {row && (
            <Panel title="Status" action={<Pill tone={TONE[row.status]}>{STATUS_LABEL[row.status]}</Pill>}>
              {row.status === "active" ? (
                <p className="text-[0.92rem]">Your academy is live at <a className="font-semibold text-primary underline" dir="ltr" href={link ?? undefined} target="_blank" rel="noopener noreferrer">{row.hostname}</a>. Students who open it see your name, your logo and your colours.</p>
              ) : (
                <>
                  <p className="text-[0.92rem]">
                    {row.status === "verified" ? "Your domain is confirmed. The secure certificate is being set up, which usually takes a few minutes."
                      : row.status === "failed" ? "Something needs fixing before your address can go live."
                        : "Waiting for the records above to show up in DNS."}
                  </p>
                  {row.last_error && <p className="mt-2 rounded-lg bg-paper-2 px-3 py-2 text-[0.9rem]">{row.last_error}</p>}
                  {row.checked_at && <p className="mt-2 text-[0.82rem] text-ink-soft">Last checked {ago(row.checked_at)}.</p>}
                </>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {row.status !== "active" && canConnect && (
                  <form action={checkDomain}>
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                    <button className="btn btn-primary" type="submit">Check my address</button>
                  </form>
                )}
                {row.status === "active" && link && (
                  <a className="btn btn-primary" href={link} target="_blank" rel="noopener noreferrer"><Icon name="external" className="h-4 w-4" /> Open your address</a>
                )}
              </div>
              <details className="mt-4">
                <summary className="cursor-pointer text-[0.88rem] font-semibold text-ink-soft underline-offset-2 hover:underline">Remove this address</summary>
                <form action={disconnectDomain} className="mt-3 rounded-xl border border-line p-4">
                  <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy_id" value={academy.id} />
                  <p className="text-[0.88rem]">{row.status === "active" ? "Your own address stops working straight away. Students can still use your page on the platform." : "This forgets the address and its records. You can connect another one afterwards."}</p>
                  <button className="btn btn-ghost mt-3" type="submit">Yes, remove it</button>
                </form>
              </details>
              {row.status === "active" && (
                <p className="mt-3 text-[0.85rem] text-ink-soft">Students sign in on this address too. Emails from the platform still link to the platform&apos;s own address.</p>
              )}
            </Panel>
          )}
        </div>
      )}
    </Page>
  );
}
