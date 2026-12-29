import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT, type Tr } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { isAcademyMode } from "@/lib/site-mode";
import { Badge, Card, EmptyState } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { FeeProofForm, type FeeProofLabels } from "@/components/fee-proof-form";
import { getCouponsOpen } from "@/modules/academy-platform/coupons";
import { formatMoney } from "@/modules/academy-platform/currency";
import { feeCurrency, getFeeSettings, getMyFees, getMyPayments, studentMethodsShown } from "@/modules/academy-platform/fees";
import { currentTime, dayKey } from "@/modules/academy-platform/format";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { FEE_STATE_BADGE, FEE_STATE_MSG, METHOD_MSG, PAY_STATUS_BADGE, PAY_STATUS_MSG } from "@/modules/academy-platform/student-labels";
import { getMyCredits } from "@/modules/academy-platform/referrals";
import { getMyIntentHints, getOnlineStatus } from "@/modules/payments/online";
import { redeemCoupon, submitFeePayment, useReferralCredit } from "../../student-fee-actions";
import { startOnlinePayment } from "../../student-online-pay-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/fees">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My fees"), robots: { index: false, follow: false } };
}

// Strings the upload form needs, translated here because client code never loads the dictionary.
const labelsFor = (t: Tr, currency: string): FeeProofLabels => ({
  summary: t("I have paid. Send the proof"),
  amount: t("Amount you paid ({currency})", { currency }),
  amountHelp: t("You can pay part of a fee. Send one proof for each payment."),
  method: t("How you paid"),
  reference: t("Transaction ID"),
  referenceHelp: t("From your payment confirmation or bank transfer receipt."),
  paidOn: t("Date you paid"),
  paidOnHelp: t("Up to 90 days ago."),
  screenshot: t("Screenshot or receipt"),
  screenshotHelp: t("JPG, PNG, WebP or PDF, up to 5 MB. Only you and the academy can see it."),
  note: t("Note (optional)"),
  submit: t("Send to the academy"),
  submitting: t("Sending..."),
  chooseFile: t("Choose a screenshot or receipt of your payment."),
  tooLarge: t("That file is too large. The limit is 5 MB."),
  badType: t("Unsupported file type. Upload a JPG, PNG, WebP or PDF."),
  uploadFailed: t("Upload failed. Check your connection and try again."),
});

export default async function MyFeesPage({ params, searchParams }: PageProps<"/[locale]/learn/fees">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);
  const day = (iso: string) => fmtDate(locale, iso, "short", "Asia/Karachi");
  const now = currentTime();
  const today = dayKey(new Date(now).toISOString());
  const minDate = dayKey(new Date(now - 90 * 86_400_000).toISOString());
  // Each fee is in the currency of the student's country, so the amount label and the ways to pay are worked out per fee.
  const methodsFor = (currency: string) => studentMethodsShown(currency, isAcademyMode()).map((m) => ({ value: m, label: t(METHOD_MSG[m]) }));

  const academies = await getMyAcademies(user.id);
  const books = (await Promise.all(academies.map(async (a) => {
    const [fees, payments, settings, codes, online, hints, myCredits] = await Promise.all([
      getMyFees(a.id), getMyPayments(a.id, user.id), getFeeSettings(a.id), getCouponsOpen(a.id), getOnlineStatus(a.id), getMyIntentHints(a.id, user.id), getMyCredits(a.id),
    ]);
    // Referral credits (migration 58) that can still be spent. Null before that update, and nothing to show then.
    const credits = (myCredits ?? []).filter((c) => c.state === "available");
    return { a, fees: fees ?? [], payments, instructions: settings?.payment_instructions ?? null, codes, online, hints, credits };
  }))).filter((b) => b.fees.length > 0 || b.payments.length > 0);

  // What the student still owes, one total for each currency (a student in two academies can owe in two currencies).
  const owedBy: Record<string, number> = {};
  for (const b of books) for (const f of b.fees) owedBy[feeCurrency(f)] = (owedBy[feeCurrency(f)] ?? 0) + Math.max(0, f.balance_paisa);
  const owedText = Object.entries(owedBy).filter(([, v]) => v > 0).map(([c, v]) => formatMoney(v, c)).join(" + ");
  const owed = Object.values(owedBy).reduce((s, v) => s + v, 0);
  const overdue = books.reduce((s, b) => s + b.fees.filter((f) => f.state === "overdue").length, 0);

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My fees")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("What you owe your academy, what you have paid, and your receipts.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-8 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>
        <Flash error={error} notice={notice} t={t} />

        {books.length === 0 ? (
          <EmptyState title={t("No fees yet")}>{t("When your academy charges you a fee, it shows here with how to pay it.")}</EmptyState>
        ) : (
          <>
            <p role="status" className="text-[0.95rem] text-ink-soft">
              {owed > 0
                ? <>{t("You still owe")} <strong className="text-ink"><bdi>{owedText}</bdi></strong>{overdue > 0 ? <> &middot; <span className="font-semibold text-danger">{t.n(overdue, "{n} fee is overdue", "{n} fees are overdue")}</span></> : null}</>
                : t("You owe nothing right now.")}
            </p>

            {books.map(({ a, fees, payments, instructions, codes, online, hints, credits }) => {
              const open = fees.some((f) => f.balance_paisa - f.pending_paisa > 0);
              return (
                <section key={a.id} aria-labelledby={`h-${a.id}`} className="space-y-4">
                  <h2 id={`h-${a.id}`} className="text-xl font-bold"><bdi>{a.name}</bdi></h2>

                  {open && (
                    <Card className="p-4 sm:p-5">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-primary">{t("How to pay")}</h3>
                      {instructions
                        ? <p className="mt-2 whitespace-pre-line text-[0.95rem]"><bdi>{instructions}</bdi></p>
                        : <p className="mt-2 text-[0.95rem] text-ink-soft">{t("Ask {academy} how to pay, then send the proof here.", { academy: a.name })}</p>}
                      <p className="mt-2 text-sm text-ink-soft">{t("After you pay, open the fee below and send the transaction ID with a screenshot. The academy checks it and sends your receipt.")}</p>
                    </Card>
                  )}

                  {credits.length > 0 && (
                    <Card className="border-gold/40 p-4 sm:p-5">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-primary">{t("Your referral credit")}</h3>
                      <p className="mt-2 text-[0.95rem]">
                        {t.n(credits.length, "You have {n} referral credit. Open a fee below that has no discount and no payment yet, and choose Use a referral credit.", "You have {n} referral credits. Open a fee below that has no discount and no payment yet, and choose Use a referral credit.")}
                      </p>
                    </Card>
                  )}

                  <Card as="section" className="divide-y divide-line">
                    {fees.length === 0 ? <p className="p-5 text-sm text-ink-soft">{t("No fees yet")}</p> : (
                      <ul className="divide-y divide-line">
                        {fees.map((f) => {
                          const cur = feeCurrency(f);
                          const money = (minor: number) => formatMoney(minor, cur);
                          const canPay = f.balance_paisa - f.pending_paisa > 0;
                          // A code goes on a whole fee at once, so it is offered on the first instalment, before anything has been paid or discounted.
                          const canCode = codes && f.installment_no === 1 && f.state !== "paid" && f.discount_paisa === 0 && f.paid_paisa === 0 && f.pending_paisa === 0;
                          // A referral credit goes on one instalment that is still untouched: no discount, nothing paid, nothing waiting.
                          const canCredit = credits.length > 0 && f.state !== "paid" && f.discount_paisa === 0 && f.paid_paisa === 0 && f.pending_paisa === 0;
                          return (
                            <li key={f.fee_id} className="p-4 sm:p-5">
                              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                                <div className="min-w-0">
                                  <p className="font-semibold"><bdi>{f.title}</bdi>{f.installment_of > 1 ? <span className="font-normal text-ink-soft"> &middot; {t("Instalment {no} of {of}", { no: f.installment_no, of: f.installment_of })}</span> : null}</p>
                                  <p className="text-sm text-ink-soft">{t("Due {date}", { date: day(f.due_on) })}</p>
                                </div>
                                <Badge tone={FEE_STATE_BADGE[f.state]}>{t(FEE_STATE_MSG[f.state])}</Badge>
                              </div>
                              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[0.9rem] sm:grid-cols-4">
                                <div><dt className="text-ink-soft">{t("Fee")}</dt><dd className="font-medium"><bdi>{money(f.net_paisa)}</bdi></dd></div>
                                <div><dt className="text-ink-soft">{t("Paid")}</dt><dd className="font-medium"><bdi>{money(f.paid_paisa)}</bdi></dd></div>
                                <div><dt className="text-ink-soft">{t("Waiting for approval")}</dt><dd className="font-medium"><bdi>{money(f.pending_paisa)}</bdi></dd></div>
                                <div><dt className="text-ink-soft">{t("Still to pay")}</dt><dd className="font-semibold"><bdi>{money(f.balance_paisa)}</bdi></dd></div>
                              </dl>
                              {f.discount_paisa > 0 && <p className="mt-2 text-sm text-ink-soft">{t("Includes a discount of {amount}.", { amount: money(f.discount_paisa) })}</p>}
                              {canCode && (
                                <details className="mt-3 rounded-xl border border-line">
                                  <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-primary">{t("Have a discount code?")}</summary>
                                  <form action={redeemCoupon} className="space-y-2 border-t border-line p-4">
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="fee_id" value={f.fee_id} />
                                    <label className="label" htmlFor={`cd-${f.fee_id}`}>{t("Discount code")}</label>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                      <input className="field min-w-0 flex-1 uppercase" id={`cd-${f.fee_id}`} name="code" required minLength={4} maxLength={30} dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false} />
                                      <button className="btn btn-primary" type="submit">{t("Apply code")}</button>
                                    </div>
                                    <p className="text-sm text-ink-soft">{f.installment_of > 1 ? t("The discount is taken off every instalment of this fee. A code can only be added before you send a payment.") : t("The discount is taken off this fee. A code can only be added before you send a payment.")}</p>
                                  </form>
                                </details>
                              )}
                              {canCredit && (
                                <details className="mt-3 rounded-xl border border-line">
                                  <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-primary">{t("Use a referral credit")}</summary>
                                  <form action={useReferralCredit} className="space-y-2 border-t border-line p-4">
                                    <input type="hidden" name="locale" value={locale} />
                                    <input type="hidden" name="fee_id" value={f.fee_id} />
                                    <label className="label" htmlFor={`rc-${f.fee_id}`}>{t("Choose a credit")}</label>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                      <select className="field min-w-0 flex-1" id={`rc-${f.fee_id}`} name="credit_id" required defaultValue={credits[0].credit_id}>
                                        {credits.map((c) => <option key={c.credit_id} value={c.credit_id}>{t("{percent}% off, use before {date}", { percent: c.percent, date: day(c.expires_at) })}</option>)}
                                      </select>
                                      <button className="btn btn-primary" type="submit">{t("Use credit")}</button>
                                    </div>
                                    <p className="text-sm text-ink-soft">{t("The credit comes off this fee only. Add it before you send a payment. A fee that already has a discount cannot take a credit.")}</p>
                                  </form>
                                </details>
                              )}
                              {hints[f.fee_id] === "review" && <p role="status" className="mt-3 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t("The academy is checking an online payment you made. They have been told. If money left your account, keep your receipt and contact them.")}</p>}
                              {hints[f.fee_id] === "waiting" && <p role="status" className="mt-3 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t("A payment is waiting to be confirmed. If you have already paid, it will show here in a few minutes.")}</p>}
                              {canPay && online && (
                                <form action={startOnlinePayment} className="mt-4 space-y-3 rounded-xl border border-line p-4">
                                  <input type="hidden" name="locale" value={locale} />
                                  <input type="hidden" name="fee_id" value={f.fee_id} />
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <h4 className="text-sm font-bold uppercase tracking-wider text-primary">{t("Pay online")}</h4>
                                    {online.mode === "test" && <Badge tone="gold" className="!rounded-lg !py-1 leading-snug">{t("Practice mode: no real money moves.")}</Badge>}
                                  </div>
                                  <p className="text-sm text-ink-soft">{t("Pay now with your card or mobile wallet. Your receipt appears here as soon as the payment goes through.")}</p>
                                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                                    <div className="min-w-0 flex-1">
                                      <label className="label" htmlFor={`po-${f.fee_id}`}>{t("Amount to pay ({currency})", { currency: cur })}</label>
                                      <input className="field" id={`po-${f.fee_id}`} name="amount" required inputMode="decimal" dir="ltr" autoComplete="off" defaultValue={(f.balance_paisa - f.pending_paisa) / 100} />
                                    </div>
                                    <button className="btn btn-primary" type="submit">{t("Pay online")}</button>
                                  </div>
                                  <p className="text-sm text-ink-soft">{t("You can pay all of it or only part of it.")}</p>
                                </form>
                              )}
                              {canPay && (
                                <FeeProofForm feeId={f.fee_id} academyId={a.id} userId={user.id} locale={locale} balanceRupees={Math.floor((f.balance_paisa - f.pending_paisa) / 100)}
                                  today={today} minDate={minDate} methods={methodsFor(cur)} action={submitFeePayment} labels={labelsFor(t, cur)} />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Card>

                  {payments.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-ink-soft">{t("Your payments")}</h3>
                      <Card className="overflow-hidden">
                        <ul className="divide-y divide-line">
                          {payments.map((p) => (
                            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 text-[0.92rem]">
                              <div className="min-w-0">
                                <p className="font-semibold"><bdi>{formatMoney(p.amount_paisa, p.currency)}</bdi> <span className="font-normal text-ink-soft">&middot; {t(METHOD_MSG[p.method])} &middot; {day(p.paid_on)}</span></p>
                                <p className="text-sm text-ink-soft"><bdi>{p.fee_title}</bdi>{p.receipt_no ? <> &middot; {t("Receipt")} <bdi dir="ltr">{p.receipt_no}</bdi></> : null}</p>
                                {p.status === "rejected" && p.reject_reason && <p className="mt-1 text-sm text-danger">{t("Reason:")} <bdi>{p.reject_reason}</bdi></p>}
                              </div>
                              <div className="flex items-center gap-3">
                                <Badge tone={PAY_STATUS_BADGE[p.status]}>{t(PAY_STATUS_MSG[p.status])}</Badge>
                                {(p.status === "approved" || p.status === "voided") && p.receipt_no && (
                                  <Link className="text-sm font-semibold text-primary underline" href={href(locale, `/receipt/${p.id}`)} target="_blank">{t("Open receipt")}</Link>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </div>
    </main>
  );
}
