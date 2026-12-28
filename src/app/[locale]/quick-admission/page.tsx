import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { rich } from "@/lib/i18n/rich";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl } from "@/lib/auth/return-path";
import { whatsappConfigured } from "@/lib/whatsapp";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import { FormMemory } from "@/components/auth/form-memory";
import { QuickCourseField } from "@/components/auth/quick-course-field";
import { GENDERS } from "@/lib/auth/registration";
import { DIAL_COUNTRIES, regionName } from "@/modules/admission/countries";
import { groupByAcademy, listQuickCourses, preselected } from "@/modules/admission/quick-courses";
import { money } from "@/modules/academy-platform/format";
import { quickAdmission } from "../quick-admission-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/quick-admission">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return {
    title: t("Quick admission"),
    description: t("Choose any course, fill one short form and get your place. Your account is made at the same time."),
    robots: { index: false, follow: true },
  };
}

export default async function QuickAdmissionPage({ params, searchParams }: PageProps<"/[locale]/quick-admission">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;

  const { supabase, user } = await getSessionUser();
  const [courses, profile] = await Promise.all([
    listQuickCourses(),
    user ? supabase.from("profiles").select("full_name, gender").eq("id", user.id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
  ]);
  const groups = groupByAcademy(courses).map((g) => ({
    academy: g.academy,
    courses: g.courses.map((c) => {
      const price = c.fee_paisa > 0 ? `${money(c.fee_paisa)} ${c.fee_period === "monthly" ? t("per month") : t("one-time")}` : c.mode === "admission" ? t("By admission") : t("Free");
      return { id: c.id, mode: c.mode, label: `${c.title} (${price})` };
    }),
  }));
  const here = href(locale, "/quick-admission");
  // Whether WhatsApp codes are switched on for this site: if so the number is confirmed with a code before the place is arranged.
  const codes = whatsappConfigured();

  return (
    <AuthShell follow
      eyebrow={t("Quick admission")} native="فوری داخلہ"
      title={rich(t("Get your place *in a course today.*"), "gold-shimmer pe-2")}
      lead={t("One short form: choose a course, tell us who you are and set a password. Your account is made at the same time.")}
      points={[
        t("Choose any course from any approved academy."),
        t("A free course opens for you as soon as your account is confirmed."),
        t("A course with a fee, or one the academy admits by hand, goes to the academy as your application. They contact you on WhatsApp."),
        t("Your account is made at the same time, so you can follow everything from My account."),
      ]}
      note={t("A fee, where a course has one, is agreed with the academy and paid to it directly.")}
    >
      <h2 className="font-display text-3xl font-semibold">{t("Apply in one step")}</h2>
      <p className="mt-2 text-sm text-ink-soft">
        {user ? t("You are signed in as {email}. Choose a course and confirm your details.", { email: user.email ?? "" })
          : codes ? t("About a minute. We email you a link to confirm your address. After you sign in we send a code to your WhatsApp, and then your place is arranged.")
          : t("About a minute. We email you a link to confirm your address, and your place is arranged as soon as you sign in.")}
      </p>
      {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}

      {groups.length === 0 ? (
        <div className="mt-6 rounded-xl border border-line bg-sheet p-5 text-sm text-ink-soft">
          <p>{t("No course is open for admission yet. Please check again soon.")}</p>
          <p className="mt-3"><Link className="font-semibold text-brand underline" href={href(locale, "/courses")}>{t("Browse courses")}</Link></p>
        </div>
      ) : (
        <form action={quickAdmission} className="mt-6 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <QuickCourseField groups={groups} defaultId={preselected(courses, sp)} label={t("Course")} placeholder={t("Choose a course")}
            neutralHint={t("A free course opens as soon as your account is confirmed. A course with a fee, or by admission, goes to the academy as your application.")}
            openHint={t("This course is open to join. You are enrolled as soon as your account is confirmed, and the lessons open.")}
            applyHint={t("This course is by admission. The academy gets your application and contacts you on WhatsApp to agree the timetable and any fee.")} />
          <div><label className="label" htmlFor="full_name">{t("Full name")}</label>
            <input className="field" id="full_name" name="full_name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={profile?.full_name ?? ""} /></div>
          {/* Two large choices rather than a dropdown, as on the sign-up form: native radios, so it works without JavaScript. */}
          <fieldset>
            <legend className="label">{t("Gender")}</legend>
            <div className="grid grid-cols-2 gap-3">
              {GENDERS.map(([value, name], i) => (
                <label key={value} className="cursor-pointer">
                  <input className="peer sr-only" type="radio" name="gender" value={value} required={i === 0} defaultChecked={profile?.gender === value} />
                  <span className="flex items-center justify-center rounded-[var(--radius-sm)] border border-line bg-paper px-3 py-[.65rem] text-center text-base font-medium transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-white peer-focus-visible:border-primary peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.16)]">{t(name)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label" htmlFor="country">{t("Country")}</label>
              <select className="field" id="country" name="country" defaultValue="PK" required>
                {DIAL_COUNTRIES.map(([iso]) => <option key={iso} value={iso}>{regionName(iso, locale)}</option>)}
              </select></div>
            <div><label className="label" htmlFor="phone">{t("WhatsApp number")}</label>
              <input className="field" id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required minLength={7} maxLength={24} placeholder="0300 1234567" dir="ltr" /></div>
          </div>
          <p className="-mt-2 text-xs text-ink-soft">
            {t("Start with + for a number from another country, for example +971 50 123 4567.")}
            {codes && <> {t("We send a 6-digit code to this number on WhatsApp to confirm it.")}</>}
          </p>
          {!user && (
            <>
              <div><label className="label" htmlFor="email">{t("Email")}</label>
                <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
              <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
            </>
          )}
          <FormMemory storageKey="ilm-quick-admission" />
          <button className="btn btn-primary w-full" type="submit">{t("Get my admission")}</button>
        </form>
      )}

      {!user && (
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale, here)}>{t("Sign in")}</Link></p>
        </div>
      )}
    </AuthShell>
  );
}
