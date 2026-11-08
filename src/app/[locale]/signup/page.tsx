import Link from "next/link";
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
  return { title: t("Create account"), robots: { index: false, follow: false } };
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
    <main className="mx-auto max-w-md px-5 py-16">
      <h1 className="font-display text-3xl font-semibold">{t("Create your free account")}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t("We will email you a link to confirm your address.")}</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
      <form action={signup} className="mt-6 space-y-4">
        <input type="hidden" name="locale" value={locale} />
        {next && <input type="hidden" name="next" value={next} />}
        <div><label className="label" htmlFor="fullName">{t("Full name")}</label>
          <input className="field" id="fullName" name="fullName" autoComplete="name" required minLength={2} /></div>
        <div><label className="label" htmlFor="email">{t("Email")}</label>
          <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
        <div><label className="label" htmlFor="password">{t("Password (10+ characters)")}</label>
          <input className="field" id="password" name="password" type="password" autoComplete="new-password" required minLength={10} /></div>
        <button className="btn btn-primary w-full" type="submit">{t("Create account")}</button>
      </form>
      <p className="mt-6 text-sm text-ink-soft">{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale, next)}>{t("Sign in")}</Link></p>
    </main>
  );
}
