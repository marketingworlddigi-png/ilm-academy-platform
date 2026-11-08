import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { listActiveMethods } from "@/modules/payments/queries";
import { rich } from "@/lib/i18n/rich";
import { formatPkr, periodLabel } from "@/modules/payments/format";
import { formatDay, type PurchasePreview } from "@/modules/payments/purchase";
import { Flash, flashFrom } from "@/components/admin/ui";
import { startCheckout } from "../../payment-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/checkout/[plan]">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Checkout"), robots: { index: false, follow: false } };
}

export default async function CheckoutPage({ params, searchParams }: PageProps<"/[locale]/checkout/[plan]">) {
  const { locale, plan: code } = await params;
  if (!isLocale(locale) || !/^[a-z0-9-]{2,40}$/.test(code)) notFound();
  const t = getT(locale);
  const here = href(locale, `/checkout/${code}`);
  const { supabase, user } = await getSessionUser();
  if (!user) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <h1 className="font-display text-3xl font-semibold">{t("Sign in to continue")}</h1>
        <p className="mt-2 text-ink-soft">{t("You need an account so we can attach Premium to it.")}</p>
        <p className="mt-6 flex flex-wrap gap-3">
          <Link className="btn btn-primary" href={loginUrl(locale, here)}>{t("Sign in")}</Link>
          <Link className="btn btn-ghost" href={signupUrl(locale, here)}>{t("Create account")}</Link>
        </p>
      </main>
    );
  }
  const [{ data: plan }, methods] = await Promise.all([
    supabase.from("plans").select("id, code, name, description, duration_months, price_paisa").eq("code", code).eq("is_active", true).maybeSingle(),
    listActiveMethods(supabase),
  ]);
  if (!plan) redirect(href(locale, "/pricing"));
  const { error, notice } = flashFrom(await searchParams);
  const { data: pvRows } = await supabase.rpc("plan_purchase_preview", { p_user: user.id, p_plan: plan.id });
  const pv = (Array.isArray(pvRows) ? pvRows[0] : pvRows) as PurchasePreview | undefined;

  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/pricing")}>{t("All plans")}</Link></p>
      <h1 className="mt-2 font-display text-3xl font-semibold">{plan.name}</h1>
      <p className="mt-1 text-2xl font-semibold">{formatPkr(plan.price_paisa, locale)} <span className="text-base font-normal text-ink-soft">{periodLabel(plan.duration_months, t)}</span></p>
      <Flash error={error} notice={notice} t={t} />
      {pv && (
        <div className="mt-6 rounded-xl border border-line p-4 text-sm">
          {pv.blocked && pv.same_plan_ends_at && pv.renew_from ? (
            <p>{rich(t("You already have {plan} until *{end}*. You can renew it from *{start}*.", { plan: plan.name, end: formatDay(pv.same_plan_ends_at, locale), start: formatDay(pv.renew_from, locale) }), "not-italic font-bold")}</p>
          ) : (<>
            <p>{rich(t("This purchase covers *{start}* to *{end}*.", { start: formatDay(pv.period_starts_at, locale), end: formatDay(pv.period_ends_at, locale) }), "not-italic font-bold")}</p>
            <p className="mt-1 text-ink-soft">
              {pv.current_plan_name && pv.current_ends_at
                ? t("You have {plan} until {date}. The new period starts when it ends, so you don't lose any days.", { plan: pv.current_plan_name, date: formatDay(pv.current_ends_at, locale) })
                : t("It starts when the payment is approved.")}
              {" "}{t("Dates follow Pakistan time and are confirmed when the payment is approved.")}
            </p>
          </>)}
        </div>
      )}

      {methods.length === 0 ? (
        <p className="mt-8 rounded-xl border border-line p-6 text-ink-soft">{t("Payments are not open yet. Please check back soon.")}</p>
      ) : (
        <form action={startCheckout} className="mt-8 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="plan_id" value={plan.id} />
          <input type="hidden" name="plan_code" value={plan.code} />
          <fieldset>
            <legend className="label">{t("How will you pay?")}</legend>
            <div className="mt-2 space-y-3">
              {methods.map((m, i) => (
                <label key={m.code} className="block cursor-pointer rounded-xl border border-line p-4 has-[:checked]:border-brand">
                  <span className="flex items-center gap-3 font-semibold">
                    <input type="radio" name="method" value={m.code} required defaultChecked={i === 0} /> {m.label}
                  </span>
                  <span className="mt-2 block text-sm text-ink-soft">
                    {m.account_title && <>{t("Account title:")} {m.account_title}<br /></>}
                    {m.account_number && <>{t("Account / number:")} {m.account_number}<br /></>}
                    {m.instructions && <span className="whitespace-pre-line">{m.instructions}</span>}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-ink-soft">{t("Next you will get a payment code to quote, and a form for your transaction ID and receipt.")}</p>
          <button className="btn btn-primary" type="submit" disabled={pv?.blocked}>{t("Continue")}</button>
        </form>
      )}
    </main>
  );
}
