import Link from "next/link";
import { rich } from "@/lib/i18n/rich";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import { COUNTRIES, NEW_LEVEL_LABEL, UNSURE_LEVEL_LABEL } from "@/lib/auth/registration";
import { STAGES } from "@/content/site-pages";
import type { Metadata } from "next";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { signup } from "../actions";
import { loginUrl, postLoginPath } from "@/lib/auth/return-path";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/signup">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("New student registration"), robots: { index: false, follow: false } };
}

export default async function SignupPage({ params, searchParams }: PageProps<"/[locale]/signup">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await getSessionUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? postLoginPath(locale, sp.next) : undefined; // validated: same-site paths only
  if (user) redirect(next ?? href(locale, "/account"));
  const error = typeof sp.error === "string" ? sp.error : null;
  return (
    <AuthShell
      eyebrow={t("New student registration")} native="نئے طالب علم کا اندراج"
      title={rich(t("Begin the eight years *with a free account.*"), "gold-shimmer pe-2")}
      lead={t("Registration takes about a minute. You can start with the free courses straight away.")}
      points={[t("Your place in every lesson is saved."), t("Take the lesson quizzes and see your results."), t("Ask the teacher a question and keep private notes beside each lesson."), t("Receive a certificate of completion for each finished course.")]}
      note={t("A certificate of completion shows that you finished a course. It is not a board qualification or an ijazah.")}
    >
      <h2 className="font-display text-3xl font-semibold">{t("Create your free account")}</h2>
      <p className="mt-2 text-sm text-ink-soft">{t("We will email you a link to confirm your address.")}</p>
      {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
      <form action={signup} className="mt-6 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        {next && <input type="hidden" name="next" value={next} />}
        <div><label className="label" htmlFor="fullName">{t("Full name")}</label>
          <input className="field" id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={100} /></div>
        <div><label className="label" htmlFor="email">{t("Email")}</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="phone">{t("WhatsApp number (optional)")}</label>
            <input className="field" id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={24} placeholder="+92 300 1234567" dir="ltr" /></div>
          <div><label className="label" htmlFor="country">{t("Country")}</label>
            <select className="field" id="country" name="country" defaultValue="PK" required>
              {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
            </select></div>
        </div>
        <div><label className="label" htmlFor="level">{t("Where are you in the course?")}</label>
          <select className="field" id="level" name="level" defaultValue="new" required>
            <option value="new">{t(NEW_LEVEL_LABEL)}</option>
            {STAGES.map((st) => <option key={st.n} value={st.n}>{t(st.years)}: {t(st.title)}</option>)}
            <option value="unsure">{t(UNSURE_LEVEL_LABEL)}</option>
          </select></div>
        <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
        <PasswordField id="confirm" name="confirm" label={t("Confirm password")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
        <button className="btn btn-primary w-full" type="submit">{t("Create account")}</button>
      </form>
      <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
        <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale, next)}>{t("Sign in")}</Link></p>
        <p className="mt-2">{t("Running an academy?")} <Link className="font-semibold text-brand underline" href={href(locale, "/academy/register")}>{t("Register your academy")}</Link></p>
      </div>
    </AuthShell>
  );
}
