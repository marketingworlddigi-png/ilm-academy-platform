import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Icon } from "@/components/dash/icons";
import { Empty, Page, PageHead, Pill, Stat } from "@/components/dash/ui";
import { requireAcademy } from "@/modules/academy-platform/data";
import { fmtDay } from "@/modules/academy-platform/format";
import { revokeCertificate } from "../../../certificate-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Certificates", robots: { index: false, follow: false } };

export default async function AcademyCertificates({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/certificates">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, academy, access } = await requireAcademy(locale, slug);
  const { error, notice } = flashFrom(await searchParams);

  const { data } = await supabase.from("certificates")
    .select("id, code, recipient_name, course_title, issued_at, revoked_at").eq("academy_id", academy.id).order("issued_at", { ascending: false }).limit(200);
  const certs = data ?? [];
  const withdrawn = certs.filter((c) => c.revoked_at).length;

  return (
    <Page>
      <PageHead kicker="Certificates" title="Certificates you have issued"
        intro="Students receive a certificate when they finish a course. Anyone can check one by its code. Withdrawing a certificate stops its code from verifying; the reason is kept in the audit log."
        actions={access.full ? <Link className="btn btn-ghost" href={href(locale, `/academy/${academy.slug}/certificates/design`)}><Icon name="award" className="h-4 w-4" /> Design the certificate</Link> : undefined} />
      <Flash error={error} notice={notice} />

      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Issued" value={certs.length.toLocaleString("en-PK")} icon="award" />
        <Stat label="Valid" value={(certs.length - withdrawn).toLocaleString("en-PK")} icon="check" />
        <Stat label="Withdrawn" value={withdrawn} icon="alert" tone={withdrawn ? "warn" : "neutral"} />
      </div>

      <div className="mt-6">
        {certs.length === 0 ? (
          <Empty icon="award" title="No certificates yet">When a student completes one of your courses, their certificate is issued automatically and listed here.</Empty>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-sheet shadow-[0_1px_0_rgba(8,50,63,0.04)]">
            {certs.map((c) => (
              <li key={c.id} className="px-4 py-3.5 sm:px-5">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-semibold">{c.recipient_name}</span>
                      <Pill tone={c.revoked_at ? "warn" : "ok"}>{c.revoked_at ? "Withdrawn" : "Valid"}</Pill>
                    </p>
                    <p className="text-[0.9rem] text-ink-soft">{c.course_title}</p>
                  </div>
                  <p className="text-[0.85rem] text-ink-soft sm:text-end">
                    Issued {fmtDay(c.issued_at)}{c.revoked_at ? <><br />Withdrawn {fmtDay(c.revoked_at)}</> : null}
                    <br /><Link className="font-mono text-primary underline" href={href(locale, `/certificates/${c.code}`)}>{c.code}</Link>
                  </p>
                </div>
                {!c.revoked_at && (
                  <details className="group mt-2">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-[0.85rem] font-semibold text-danger hover:underline [&::-webkit-details-marker]:hidden">Withdraw this certificate</summary>
                    <form action={revokeCertificate} className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="academy" value={academy.slug} /><input type="hidden" name="code" value={c.code} />
                      <div><label className="label" htmlFor={`r-${c.id}`}>Reason for withdrawing</label><input className="field" id={`r-${c.id}`} name="reason" required minLength={3} maxLength={300} /></div>
                      <button className="btn btn-ghost" type="submit">Withdraw</button>
                    </form>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
