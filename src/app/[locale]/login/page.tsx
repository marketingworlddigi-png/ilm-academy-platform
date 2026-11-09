import Link from "next/link";
import { rich } from "@/lib/i18n/rich";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import type { Metadata } from "next";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { login } from "../actions";
import { postLoginPath, signupUrl } from "@/lib/auth/return-path";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Student login"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await getSessionUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? postLoginPath(locale, sp.next) : undefined; // validated: same-site paths only
  if (user) redirect(next ?? href(locale, "/account"));
  const error = typeof sp.error === "string" ? sp.error : null;
  const notice = typeof sp.notice === "string" ? sp.notice : null;
  return (
    <AuthShell
      eyebrow={t("Student login")} native="طالب علم لاگ اِن"
      title={rich(t("Welcome back to *your lessons.*"), "gold-shimmer pe-2")}
      lead={t("Pick up exactly where you stopped.")}
      points={[t("Your place in every lesson is saved."), t("Take the lesson quizzes and see your results."), t("Ask the teacher a question and keep private notes beside each lesson."), t("Receive a certificate of completion for each finished course.")]}
      note={t("The guides, the glossary and the course overview never need an account.")}
    >
      <h2 className="font-display text-3xl font-semibold">{t("Sign in")}</h2>
      <p className="mt-2 text-sm text-ink-soft">{t("Use the email and password you registered with.")}</p>
      {notice && <p role="status" className="mt-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t(notice)}</p>}
      {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
      <form action={login} className="mt-6 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        {next && <input type="hidden" name="next" value={next} />}
        <div><label className="label" htmlFor="email">{t("Email")}</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
        <PasswordField id="password" name="password" label={t("Password")} autoComplete="current-password" showLabel={t("Show")} hideLabel={t("Hide")} />
        <button className="btn btn-primary w-full" type="submit">{t("Sign in")}</button>
      </form>
      <p className="mt-4 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/forgot-password")}>{t("Forgot your password?")}</Link></p>
      <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
        <p>{t("New here?")} <Link className="font-semibold text-brand underline" href={signupUrl(locale, next)}>{t("Register as a student")}</Link></p>
        <p className="mt-2">{t("Academy owners and teachers use this same sign-in. Their console is under My academies once you are in.")}</p>
      </div>
    </AuthShell>
  );
}
