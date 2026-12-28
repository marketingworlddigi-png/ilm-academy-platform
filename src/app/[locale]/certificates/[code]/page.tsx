import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { absoluteUrl } from "@/lib/site";
import { CertificateSheet } from "@/components/certificate-sheet";
import { Button } from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { getPrintableCertificate } from "@/modules/academy-platform/certificate";

export const dynamic = "force-dynamic";
// A certificate is checked by whoever holds the code; search engines have no reason to list it.
export async function generateMetadata({ params }: PageProps<"/[locale]/certificates/[code]">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Certificate"), robots: { index: false, follow: false } };
}

export default async function CertificatePage({ params }: PageProps<"/[locale]/certificates/[code]">) {
  const { locale, code } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const c = await getPrintableCertificate(code);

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
  // Shown on the sheet so a printed copy says where to check it. The scheme is dropped to keep the line short.
  const verifyUrl = absoluteUrl(href(locale, `/certificates/${c.code}`)).replace(/^https?:\/\//, "");

  return (
    <main className="mx-auto max-w-[1123px] px-4 py-8 sm:px-5 sm:py-10 print:max-w-none print:p-0">
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-primary print:hidden" role="status">
        <span aria-hidden="true">✓</span> {t("Valid certificate. Issued by {academy} on {date}.", { academy: c.academy, date })}
      </p>
      <CertificateSheet cert={c} lang={locale} verifyUrl={verifyUrl} forPrint />
      <div className="mt-6 flex flex-wrap gap-3 print:hidden">
        <PrintButton label={t("Print or save as PDF")} />
        <Button href={href(locale, "/learn")} variant="outline">{t("My learning")}</Button>
        <Button href={href(locale)} variant="outline">{t("Back to home")}</Button>
      </div>
      <p className="mt-4 text-sm text-muted print:hidden">{t("Anyone can check this certificate at this address using the code.")}</p>
    </main>
  );
}
