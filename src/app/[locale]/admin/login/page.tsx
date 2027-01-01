import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import { AcademyLogo } from "@/components/academy-site/brand-mark";
import { BRAND_NAME } from "@/content/academy/brand";
import { href, isLocale } from "@/lib/i18n/config";
import { rich } from "@/lib/i18n/rich";
import { getSessionUser } from "@/lib/auth/session";
import { needsCode, STAFF_ERRORS, staffNext } from "@/lib/auth/staff";
import { staffHome } from "@/modules/academy-platform/landing";
import { staffCancel, staffLogin, staffVerify } from "../staff-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Staff sign-in", robots: { index: false, follow: false } };

/**
 * The sign-in for the owner and the administrators, at /admin/login. Students and teachers use /login. It sits outside the console
 * route group, so it carries no sign-in check of its own. Someone already signed in as staff goes straight on; someone who has given
 * their password but owes the six-digit code (two-step sign-in) sees the code form.
 */
export default async function StaffLoginPage({ params, searchParams }: PageProps<"/[locale]/admin/login">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const next = staffNext(sp.next) ?? undefined;
  const error = typeof sp.error === "string" ? (STAFF_ERRORS[sp.error] ?? null) : null;

  const { supabase, user } = await getSessionUser();
  let codeStep = false;
  if (user) {
    const home = await staffHome(supabase, user.id, locale);
    if (home) {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (needsCode(aal)) codeStep = true;
      else redirect(next ?? home);
    }
  }

  return (
    // No public header or footer here: a slim bar with the name and the way back to the website, and the panel fills the window.
    <div className="flex min-h-dvh flex-col [&>main]:flex-1">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3 lg:px-8">
          <Link href={href(locale, "/")} aria-label={`${BRAND_NAME}, back to the website`}><AcademyLogo size={34} /></Link>
          <Link href={href(locale, "/")} className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-brand hover:underline">Back to the website</Link>
        </div>
      </header>
    <AuthShell
      eyebrow="Staff sign-in"
      title={codeStep ? rich("One more *step.*", "gold-shimmer pe-2") : rich("Welcome back to *your dashboard.*", "gold-shimmer pe-2")}
      lead={codeStep ? "Your account asks for a code each time you sign in." : `For the super admin and administrators of ${BRAND_NAME}.`}
      points={["Students, classes, fees and requests in one place.", "Admissions, teachers and announcements.", "Reports, receipts and your public pages."]}
      note="Students and teachers sign in from the Student login page. This page is only for the people who run the academy."
    >
      <h2 className="font-display text-3xl font-semibold">{codeStep ? "Enter your code" : "Sign in"}</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {codeStep ? "Open your authenticator app and type the six-digit code it shows for this academy." : "Use the email and password of your owner or administrator account."}
      </p>
      {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{error}</p>}

      {codeStep ? (
        <>
          <form action={staffVerify} className="mt-6 space-y-4">
            <input type="hidden" name="locale" value={locale} />
            {next && <input type="hidden" name="next" value={next} />}
            <div>
              <label className="label" htmlFor="code">Six-digit code</label>
              <input className="field text-center font-mono text-2xl tracking-[0.35em]" id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required />
            </div>
            <button className="btn btn-primary w-full" type="submit">Continue</button>
          </form>
          <form action={staffCancel} className="mt-4 text-sm">
            <input type="hidden" name="locale" value={locale} />
            <button type="submit" className="text-ink-soft underline">Use a different account</button>
          </form>
        </>
      ) : (
        <>
          <form action={staffLogin} className="mt-6 space-y-4">
            <input type="hidden" name="locale" value={locale} />
            {next && <input type="hidden" name="next" value={next} />}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input className="field" id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <PasswordField id="password" name="password" label="Password" autoComplete="current-password" showLabel="Show" hideLabel="Hide" />
            <button className="btn btn-primary w-full" type="submit">Sign in</button>
          </form>
          <p className="mt-4 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/forgot-password")}>Forgot your password?</Link></p>
        </>
      )}

      <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
        <p>Are you a student or a teacher? <Link className="font-semibold text-brand underline" href={href(locale, "/login")}>Student login</Link></p>
      </div>
    </AuthShell>
    </div>
  );
}
