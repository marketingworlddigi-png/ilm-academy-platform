import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { Card } from "@/components/ui";
import { formatMoney } from "@/modules/academy-platform/currency";
import { getMyAcademies } from "@/modules/academy-platform/student";
import { METHOD_MSG } from "@/modules/academy-platform/student-labels";
import { sandboxAllowed } from "@/modules/payments/gateway";
import { completeSandboxPayment } from "../../../student-online-pay-actions";

// The practice gateway's checkout. It moves no money and asks for no card details; it exists so an academy and its students can try the
// whole online payment flow. It is a stand-in for a real gateway's hosted page, which a real gateway would show instead of this one.

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ locale: string; intent: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Practice payment"), robots: { index: false, follow: false } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SandboxCheckoutPage({ params }: Params) {
  const { locale, intent: id } = await params;
  if (!isLocale(locale) || !UUID.test(id) || !sandboxAllowed()) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);

  // A student can read only their own attempts; anyone else's id is simply not found.
  const { data: intent } = await supabase.from("payment_intents").select("id, academy_id, fee_id, provider, amount_paisa, status").eq("id", id).maybeSingle();
  if (!intent || intent.provider !== "sandbox") notFound();
  // An attempt is for an amount in its fee's own currency. Before migration 51 the fee has no currency column and is in rupees.
  const [feeRead, academies] = await Promise.all([
    supabase.from("student_fees").select("title, currency").eq("id", intent.fee_id).maybeSingle(),
    getMyAcademies(user.id),
  ]);
  const fee = (feeRead.error
    ? (await supabase.from("student_fees").select("title").eq("id", intent.fee_id).maybeSingle()).data
    : feeRead.data) as { title?: string; currency?: string } | null;
  const academy = academies.find((a) => a.id === intent.academy_id);
  const open = intent.status === "created" || intent.status === "redirected";
  const back = href(locale, "/learn/fees");
  const results = [
    { value: "succeeds", label: t("The payment succeeds") },
    { value: "declined", label: t("The payment is declined") },
    { value: "mismatch", label: t("The gateway reports a different amount") },
  ];

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-2xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Practice payment")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl"><bdi>{formatMoney(intent.amount_paisa, fee?.currency ?? "PKR")}</bdi></h1>
          <p className="mt-2 max-w-xl text-white/75">{t("This practice gateway moves no real money and asks for no card details. It lets you and the academy try the whole payment flow.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl space-y-6 px-5 py-8 sm:py-10">
        <Card className="p-5">
          <dl className="grid gap-x-6 gap-y-3 text-[0.95rem] sm:grid-cols-2">
            <div><dt className="text-ink-soft">{t("You are paying")}</dt><dd className="font-semibold"><bdi>{academy?.name ?? ""}</bdi></dd></div>
            <div><dt className="text-ink-soft">{t("For")}</dt><dd className="font-semibold"><bdi>{fee?.title ?? t("Fee")}</bdi></dd></div>
          </dl>
        </Card>

        {open ? (
          <form action={completeSandboxPayment} className="space-y-5">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="intent_id" value={intent.id} />
            <fieldset className="space-y-2">
              <legend className="label">{t("What should happen?")}</legend>
              {results.map((r, i) => (
                <label key={r.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line p-3 has-[:checked]:border-primary has-[:checked]:bg-paper-2">
                  <input type="radio" name="result" value={r.value} defaultChecked={i === 0} className="size-4 accent-primary" />
                  <span className="text-[0.95rem]">{r.label}</span>
                </label>
              ))}
            </fieldset>
            <div>
              <label className="label" htmlFor="sbx-method">{t("Pay with")}</label>
              <select className="field" id="sbx-method" name="method" defaultValue="card">
                {(["card", "jazzcash", "easypaisa"] as const).map((m) => <option key={m} value={m}>{t(METHOD_MSG[m])}</option>)}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn btn-primary" type="submit">{t("Complete practice payment")}</button>
              <Link className="btn btn-ghost" href={back}>{t("Back to my fees")}</Link>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <p role="status" className="rounded-lg border border-line bg-paper-2 p-3 text-sm">{t("This payment page is no longer open.")}</p>
            <Link className="btn btn-primary" href={back}>{t("Back to my fees")}</Link>
          </div>
        )}
      </div>
    </main>
  );
}
