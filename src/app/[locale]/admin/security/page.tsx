import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ConfirmSubmit } from "@/components/dash/confirm-submit";
import { TwoStepSetup } from "@/components/auth/two-step-setup";
import { BRAND_NAME } from "@/content/academy/brand";
import { href, isLocale } from "@/lib/i18n/config";
import { requireStaffUser } from "@/lib/auth/session";
import { staffHome } from "@/modules/academy-platform/landing";
import { finishTwoStep, startTwoStep, stopTwoStep } from "../staff-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign-in security", robots: { index: false, follow: false } };

/** Where the owner or an administrator switches two-step sign-in on or off for their own account. Optional; off by default. */
export default async function SecurityPage({ params, searchParams }: PageProps<"/[locale]/admin/security">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase, user } = await requireStaffUser(locale);
  const home = await staffHome(supabase, user.id, locale);
  if (!home) redirect(href(locale, "/account"));
  const sp = await searchParams;
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const on = (factors?.totp?.length ?? 0) > 0;
  const flash = sp.done ? "Two-step sign-in is on. You will be asked for a code the next time you sign in." : sp.off ? "Two-step sign-in is off." : null;

  return (
    <div className="min-h-screen bg-surface text-ink">
      <header className="bg-primary-dark text-white">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3.5 sm:px-6">
          <span className="min-w-0 flex-1 truncate font-display text-[1.15rem]">{BRAND_NAME}</span>
          <Link href={home} className="rounded-xl px-3 py-2 text-[0.9rem] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white">Back to the dashboard</Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
        <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">Your account</p>
        <h1 className="mt-1 font-display text-[1.9rem] leading-[1.1] text-primary-dark sm:text-[2.3rem]">Sign-in security</h1>
        <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-ink-soft">
          Two-step sign-in asks for a six-digit code from an app on your phone each time you sign in, as well as your password. It is optional.
          Someone who learns your password still cannot open the dashboards without your phone.
        </p>
        {flash && <p role="status" className="mt-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">{flash}</p>}
        {sp.error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">Two-step sign-in could not be turned off. Try again in a moment.</p>}

        <section className="mt-6 rounded-2xl border border-line bg-sheet p-5 sm:p-6">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${on ? "bg-brand" : "bg-line"}`} />
            Two-step sign-in is {on ? "on" : "off"}
          </p>
          {on ? (
            <form action={stopTwoStep} className="mt-4">
              <input type="hidden" name="locale" value={locale} />
              <ConfirmSubmit message="Turn off two-step sign-in? Your account will need only the password again." className="btn btn-ghost">Turn off</ConfirmSubmit>
            </form>
          ) : (
            <TwoStepSetup locale={locale} start={startTwoStep} finish={finishTwoStep} />
          )}
        </section>

        <p className="mt-5 max-w-2xl border-s-2 border-gold ps-4 text-sm leading-relaxed text-ink-soft">
          Keep your phone safe. If you lose it, you cannot sign in until two-step sign-in is removed from your account in the database, so set it up on a phone you will keep.
        </p>
      </main>
    </div>
  );
}
