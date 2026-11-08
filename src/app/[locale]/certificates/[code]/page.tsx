import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { createPublicClient } from "@/lib/supabase/public";
import { fmtDate } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";
// A certificate is checked by whoever holds the code; search engines have no reason to list it.
export async function generateMetadata({ params }: PageProps<"/[locale]/certificates/[code]">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Certificate"), robots: { index: false, follow: false } };
}

type Cert = { name: string; course: string; academy: string; issued_at: string; code: string };

export default async function CertificatePage({ params }: PageProps<"/[locale]/certificates/[code]">) {
  const { locale, code } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { data } = await createPublicClient().rpc("verify_certificate", { p_code: code });
  const c = data as Cert | null;

  if (!c) {
    return (
      <main className="mx-auto max-w-xl px-5 py-20 text-center">
        <h1 className="text-2xl font-bold">{t("Certificate not found")}</h1>
        <p className="mt-3 text-muted">{rich(t("We have no valid certificate with the code *{code}*. Check the code for typing mistakes. A withdrawn certificate also stops verifying.", { code: code.slice(0, 20) }), "not-italic font-bold")}</p>
        <div className="mt-6"><Button href={href(locale)}>{t("Back to home")}</Button></div>
      </main>
    );
  }
  const date = fmtDate(locale, c.issued_at, "long");

  return (
    <main className="mx-auto max-w-4xl px-5 py-10">
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary print:hidden" role="status">
        <span aria-hidden="true">✓</span> {t("Valid certificate. Issued by {academy} on {date}.", { academy: c.academy, date })}
      </p>
      <section className="rounded-[18px] border-4 border-double border-gold bg-sheet p-6 text-center shadow-sm sm:p-12 print:border-2 print:shadow-none" aria-label={t("Certificate of completion")}>
        <div className="flex justify-center"><Logo /></div>
        <p className="mt-8 text-sm font-bold uppercase tracking-[0.25em] text-muted">{t("Certificate of completion")}</p>
        <p className="mt-6 text-muted">{t("This certifies that")}</p>
        <h1 className="mt-2 break-words text-3xl font-bold text-primary-dark sm:text-5xl">{c.name}</h1>
        <p className="mt-6 text-muted">{t("has completed every lesson and passed every quiz in")}</p>
        <h2 className="mt-2 break-words text-2xl font-bold sm:text-3xl">{c.course}</h2>
        <p className="mt-2 text-muted">{t("offered by {academy}", { academy: c.academy })}</p>
        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-line pt-4 text-sm text-muted sm:flex-row">
          <span>{t("Issued {date}", { date })}</span>
          <span>{t("Certificate code")} <strong className="font-mono text-ink">{c.code}</strong></span>
        </div>
      </section>
      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <PrintButton label={t("Print or save as PDF")} />
        <Button href={href(locale, "/learn")} variant="outline">{t("My learning")}</Button>
      </div>
      <p className="mt-4 text-sm text-muted print:hidden">{t("Anyone can check this certificate at this address using the code.")}</p>
    </main>
  );
}
