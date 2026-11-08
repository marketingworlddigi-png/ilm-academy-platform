import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { idSchema } from "@/modules/catalog/schemas";
import { fmtDate } from "@/lib/i18n/format";
import { rich } from "@/lib/i18n/rich";
import { formatPkr, statusLabel } from "@/modules/payments/format";
import { Card, Flash, flashFrom } from "@/components/admin/ui";
import { PaymentProofForm } from "@/components/payment-proof-form";
import { submitPaymentProof } from "../../../payment-actions";
import type { Tr } from "@/lib/i18n/t";

// Strings the client-side upload form needs, translated here because client code never loads the dictionary.
const PROOF_LABELS = (t: Tr) => ({
  transactionId: t("Transaction ID"),
  transactionHelp: t("Find it in the confirmation SMS from JazzCash or Easypaisa (sometimes called TID or Trx ID), or on your bank transfer receipt (sometimes called reference or STAN number)."),
  notOurCode: t("This is not the payment code ({code}) shown above; that one is ours."),
  screenshot: t("Screenshot or receipt"),
  screenshotHelp: t("JPG, PNG, WebP or PDF, up to 5 MB. Only you and our payment reviewers can see it."),
  note: t("Note (optional)"),
  submit: t("Submit for review"),
  submitting: t("Submitting..."),
  ownCode: t("This is your payment code. Enter the transaction ID from your JazzCash/Easypaisa SMS or bank receipt."),
  chooseFile: t("Choose a screenshot or receipt of your payment."),
  tooLarge: t("That file is too large. The limit is 5 MB."),
  badType: t("Unsupported file type. Upload a JPG, PNG, WebP or PDF."),
  uploadFailed: t("Upload failed. Check your connection and try again."),
});

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/account/payments/[id]">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Payment"), robots: { index: false, follow: false } };
}

export default async function PaymentPage({ params, searchParams }: PageProps<"/[locale]/account/payments/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);
  const date = (v: string) => fmtDate(locale, v);
  const pkr = (n: number) => formatPkr(n, locale);
  // RLS: a user can only ever read their own payments, so someone else's id is simply "not found".
  const { data: p } = await supabase.from("payments").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();
  const [{ data: method }, { data: ent }] = await Promise.all([
    supabase.from("payment_methods").select("label, account_title, account_number, instructions").eq("code", p.method_code).maybeSingle(),
    supabase.from("entitlements").select("starts_at, expires_at").eq("payment_id", p.id).maybeSingle(),
  ]);

  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/account/payments")}>{t("My payments")}</Link></p>
      <h1 className="mt-2 font-display text-3xl font-semibold">{p.plan_name}</h1>
      <p className="mt-1 text-sm text-ink-soft">{t("Payment code")} <strong className="text-ink">{p.code}</strong> · {pkr(p.amount_paisa)} · {method?.label ?? p.method_code}</p>
      <Flash error={error} notice={notice} t={t} />
      <p className="mt-4"><span className="inline-block rounded-full border border-line px-3 py-1 text-sm font-semibold">{statusLabel(p.status, t)}</span></p>

      {p.status === "pending" && (
        <>
          <Card title={t("1. Pay {amount}", { amount: pkr(p.amount_paisa) })} className="mt-6">
            <p className="text-sm text-ink-soft">
              {method?.account_title && <>{t("Account title:")} <strong className="text-ink">{method.account_title}</strong><br /></>}
              {method?.account_number && <>{t("Account / number:")} <strong className="text-ink">{method.account_number}</strong><br /></>}
              {method?.instructions && <span className="whitespace-pre-line">{method.instructions}</span>}
            </p>
            <p className="mt-3 text-sm text-ink-soft">{rich(t("If the app lets you add a note or reference, write *{code}* so we can match your payment.", { code: p.code }), "not-italic font-bold text-ink")} {t("Send exactly {amount}.", { amount: pkr(p.amount_paisa) })}</p>
          </Card>
          <Card title={t("2. Send us the proof")} className="mt-6">
            <p className="text-sm text-ink-soft">{t("Once you have paid, enter the transaction ID and upload a screenshot of the receipt.")}</p>
            <PaymentProofForm paymentId={p.id} paymentCode={p.code} userId={user.id} locale={locale} action={submitPaymentProof} labels={PROOF_LABELS(t)} />
          </Card>
        </>
      )}

      {(p.status === "submitted" || p.status === "under_review") && (
        <Card className="mt-6">
          <p className="text-sm text-ink-soft">
            {rich(p.submitted_at ? t("We received your transaction ID *{ref}* on {date}.", { ref: p.reference ?? "", date: date(p.submitted_at) }) : t("We received your transaction ID *{ref}*.", { ref: p.reference ?? "" }), "not-italic font-bold text-ink")}{" "}
            {t("We will check it and update this page. You do not need to submit it again.")}
          </p>
        </Card>
      )}

      {p.status === "approved" && (
        <Card className="mt-6">
          <p className="text-sm text-ink-soft">
            {ent?.expires_at ? t("Approved. Premium is active until {date}.", { date: date(ent.expires_at) }) : t("Approved. Premium is active.")}{" "}
            <Link className="font-semibold text-brand underline" href={href(locale, "/library")}>{t("Browse the library")}</Link>
          </p>
        </Card>
      )}

      {p.status === "rejected" && (
        <Card className="mt-6">
          <p className="text-sm text-ink-soft">{t("This payment was not accepted.")}</p>
          {p.review_note && <p className="mt-2 rounded-lg border border-line bg-paper-2 p-3 text-sm"><strong>{t("Reason:")}</strong> {p.review_note}</p>}
          <p className="mt-3 text-sm"><Link className="font-semibold text-brand underline" href={href(locale, "/pricing")}>{t("Start a new payment")}</Link></p>
        </Card>
      )}
    </main>
  );
}
