import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { rich } from "@/lib/i18n/rich";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { AuthShell } from "@/components/auth/auth-shell";
import { QuickVerify } from "@/components/auth/quick-verify";
import { needsPhoneCode } from "@/modules/admission/phone-code";
import { readQuickNote } from "@/modules/admission/quick";
import { cancelQuick } from "../../quick-verify-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/quick-admission/verify">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Confirm your WhatsApp number"), robots: { index: false, follow: false } };
}

// The last step of Quick admission when WhatsApp codes are switched on: the number given in the form is checked with a code before the
// place in the course is arranged. It is reached only from the finish route, once the person is signed in.
export default async function QuickVerifyPage({ params }: PageProps<"/[locale]/quick-admission/verify">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const here = href(locale, "/quick-admission/verify");

  const { supabase, user } = await getSessionUser();
  if (!user) redirect(loginUrl(locale, here));
  const note = readQuickNote(user.user_metadata);
  if (!note) redirect(href(locale, "/quick-admission"));
  // Nothing to check (codes are off, or this number has passed already): the finish route places the person in the course.
  if (!(await needsPhoneCode(supabase, note.phone))) redirect(href(locale, "/quick-admission/finish"));

  return (
    <AuthShell follow
      eyebrow={t("Quick admission")} native="فوری داخلہ"
      title={rich(t("Confirm your *WhatsApp number.*"), "gold-shimmer pe-2")}
      lead={t("One last step: we send a 6-digit code to the number you gave, so the academy knows it reaches you.")}
      points={[
        t("The code arrives on WhatsApp, at the number shown here."),
        t("It works for 10 minutes, and you can ask for a new one."),
        t("Once the number is confirmed, your place in the course is arranged straight away."),
      ]}
      note={t("A fee, where a course has one, is agreed with the academy and paid to it directly.")}
    >
      <h2 className="font-display text-3xl font-semibold">{t("Check your number")}</h2>
      <p className="mt-2 text-sm text-ink-soft">{t("We will send a 6-digit code on WhatsApp to this number:")}</p>
      <p dir="ltr" className="mt-2 w-fit rounded-[var(--radius-sm)] border border-line bg-sheet px-4 py-2 font-display text-2xl font-semibold tracking-wide">{note.phone}</p>

      <div className="mt-6">
        <QuickVerify locale={locale} finishHref={href(locale, "/quick-admission/finish")}
          copy={{ sendCode: t("Send code"), codeLabel: t("6-digit code"), verify: t("Verify"), resend: t("Send a new code"), haveCode: t("I already have a code"), working: t("Please wait..."), verified: t("Your WhatsApp number is verified.") }} />
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-6 text-sm text-ink-soft">
        <Link className="font-semibold text-brand underline" href={`${href(locale, "/quick-admission")}?c=${encodeURIComponent(note.course_id)}`}>{t("Wrong number? Start again")}</Link>
        <form action={cancelQuick}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="underline">{t("Cancel this admission")}</button>
        </form>
      </div>
    </AuthShell>
  );
}
