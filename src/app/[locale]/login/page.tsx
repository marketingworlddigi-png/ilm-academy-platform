import Link from "next/link";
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
  return { title: t("Sign in"), robots: { index: false, follow: false } };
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
    <main className="mx-auto max-w-md px-5 py-16">
      <h1 className="font-display text-3xl font-semibold">{t("Sign in")}</h1>
      {notice && <p role="status" className="mt-4 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t(notice)}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
      <form action={login} className="mt-6 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        {next && <input type="hidden" name="next" value={next} />}
        <div><label className="label" htmlFor="email">{t("Email")}</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
        <div><label className="label" htmlFor="password">{t("Password")}</label>
          <input className="field" id="password" name="password" type="password" autoComplete="current-password" required /></div>
        <button className="btn btn-primary w-full" type="submit">{t("Sign in")}</button>
      </form>
      <p className="mt-4 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/forgot-password")}>{t("Forgot your password?")}</Link></p>
      <p className="mt-6 text-sm text-ink-soft">{t("New here?")} <Link className="font-semibold text-brand underline" href={signupUrl(locale, next)}>{t("Create an account")}</Link></p>
    </main>
  );
}
