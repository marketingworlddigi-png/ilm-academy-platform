import Link from "next/link";
import { rich } from "@/lib/i18n/rich";
import { AuthShell } from "@/components/auth/auth-shell";
import { PasswordField } from "@/components/auth/password-field";
import { COUNTRIES, GENDERS, NEW_LEVEL_LABEL, UNSURE_LEVEL_LABEL } from "@/lib/auth/registration";
import { STAGES } from "@/content/site-pages";
import type { Metadata } from "next";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { signup, signupAcademy, signupInvited, signupTeam } from "../actions";
import { AcademyRegisterForm } from "@/components/auth/academy-register-form";
import { StudentBackground } from "@/components/auth/student-background";
import { FormMemory } from "@/components/auth/form-memory";
import { AuthModeSwitch } from "@/components/auth/mode-switch";
import { siteUrl } from "@/lib/site";
import { inviteTokenIn, isTeamEntry, loginUrl, postLoginPath, signupUrl, teamLoginUrl } from "@/lib/auth/return-path";
import { getInvitePreview, inviteRoleWords } from "@/modules/academy-platform/invite-preview";
import { homeAfterSignIn } from "@/modules/academy-platform/landing";
import { isAcademyMode } from "@/lib/site-mode";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params, searchParams }: PageProps<"/[locale]/signup">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  const sp = await searchParams;
  const academy = sp.as === "academy" && !isAcademyMode();
  if (isTeamEntry(sp.for) || (typeof sp.next === "string" && inviteTokenIn(sp.next))) return { title: "Create your account", robots: { index: false, follow: false } };
  return { title: academy ? t("Register your academy") : t("New student registration"), robots: { index: false, follow: false } };
}

export default async function SignupPage({ params, searchParams }: PageProps<"/[locale]/signup">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await getSessionUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? postLoginPath(locale, sp.next) : undefined; // validated: same-site paths only
  const team = isTeamEntry(sp.for);
  // Someone already signed in has nothing to register: a team member goes to their own area, anyone else to the account page.
  if (user) redirect(next ?? (team ? await homeAfterSignIn(supabase, user.id, locale) : href(locale, "/account")));
  const error = typeof sp.error === "string" ? sp.error : null;
  // From the email an academy sends when it adds someone straight to its team: the same short form as an invitation (name, email and
  // password), with no student questions, because the person is joining to work, not to study. There is no invitation to come back to,
  // so the place the academy kept for this exact address is applied at their first sign-in, and they land on their own area.
  if (team) {
    return (
      <AuthShell follow
        eyebrow="Team account"
        title={rich("Create your account *to join the team.*", "gold-shimmer pe-2")}
        lead="Create your account to join an academy's team. Use the email address the academy has for you, and you join the team the first time you sign in."
        points={["Use the exact email address the academy added. A different address is not matched to your place.", "We email you a link to confirm the address. Then sign in: a teacher lands on My classes, an administrator on the academy dashboard.", "A place the academy holds for you waits 30 days.", "Not added yet? Ask the academy to add this email address. An account alone does not make you a teacher or give access to a team."]}
        note="Studying with the academy as well? The same account works for that too."
      >
        <h2 className="font-display text-3xl font-semibold">Create your account</h2>
        <p className="mt-2 text-sm text-ink-soft">Your name, the email address the academy has for you, and a password.</p>
        {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
        <form action={signupTeam} className="mt-6 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <div><label className="label" htmlFor="fullName">{t("Full name")}</label>
            <input className="field" id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={100} /></div>
          <div><label className="label" htmlFor="email">{t("Email")}</label>
            <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
          <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
          <PasswordField id="confirm" name="confirm" label={t("Confirm password")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
          <FormMemory storageKey="ilm-team-signup" />
          <button className="btn btn-primary w-full" type="submit">{t("Create account")}</button>
        </form>
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={teamLoginUrl(locale)}>{t("Sign in")}</Link></p>
        </div>
      </AuthShell>
    );
  }
  // From a team invitation the person is joining a team, not enrolling as a student: a short form (name, email, password) with its own words.
  // The invitation page itself works out the rest once they are back and signed in.
  if (next && inviteTokenIn(next)) {
    const found = await getInvitePreview(supabase, inviteTokenIn(next));
    const open = found && found.state === "ok" ? found : null;
    return (
      <AuthShell follow
        eyebrow="Team invitation"
        title={rich("Create your account *to join the team.*", "gold-shimmer pe-2")}
        lead={open?.academy ? `${open.academy} has invited you to join their team as ${inviteRoleWords(open.kind, open.title)}. Create an account to accept.` : "Create an account to accept your team invitation."}
        points={["Your name, an email and a password. That is all we ask.", "We email you a link to confirm the address, and it brings you back to your invitation.", "Nothing changes until you press Accept on the invitation page."]}
        note="Do not share the invitation link. Whoever signs in through it joins the team."
      >
        <h2 className="font-display text-3xl font-semibold">Create your account</h2>
        <p className="mt-2 text-sm text-ink-soft">Use the email address you want for your work with the academy.</p>
        {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
        <form action={signupInvited} className="mt-6 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next} />
          <div><label className="label" htmlFor="fullName">{t("Full name")}</label>
            <input className="field" id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={100} /></div>
          <div><label className="label" htmlFor="email">{t("Email")}</label>
            <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
          <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
          <PasswordField id="confirm" name="confirm" label={t("Confirm password")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
          <FormMemory storageKey="ilm-team-signup" />
          <button className="btn btn-primary w-full" type="submit">{t("Create account")}</button>
        </form>
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale, next)}>{t("Sign in")}</Link></p>
        </div>
      </AuthShell>
    );
  }
  // On the academy's own site only students register: no Student/Academy switch, and the academy sign-up address is ignored.
  const platform = !isAcademyMode();
  // The academy's students are mostly in the USA, UK and Canada, then Australia, Ireland and New Zealand, so those come first in its list.
  const westFirst = ["US", "GB", "CA", "AU", "IE", "NZ"];
  const countries = platform ? COUNTRIES : [...COUNTRIES].sort((a, b) => (westFirst.indexOf(a[0]) + 1 || 99) - (westFirst.indexOf(b[0]) + 1 || 99));
  if (platform && sp.as === "academy") {
    const prefix = `${siteUrl().replace(/^https?:\/\//, "")}/${locale}/a/`;
    return (
      <AuthShell follow
        eyebrow={t("New academy registration")} native="نئے ادارے کا اندراج"
        title={rich(t("Run your whole academy *from one dashboard.*"), "gold-shimmer pe-2")}
        lead={t("Admissions, students, teachers and courses in one place, with your own page and your own branding. Setting up takes about three minutes.")}
        points={[
          t("A page and link of your own to share with students and parents."),
          t("Take admissions with a guided form and a WhatsApp check."),
          t("Manage courses, students, teachers and announcements from one screen."),
          t("Add your logo and colours. Plans with white label also hide our name."),
        ]}
        note={t("Students pay your academy directly. You pay only a monthly plan for the software.")}
      >
        <AuthModeSwitch label={t("Choose how you are registering")} mode="academy" studentHref={href(locale, "/signup")} academyHref={`${href(locale, "/signup")}?as=academy`} t={t} />
        <h2 className="font-display text-3xl font-semibold">{t("Register your academy")}</h2>
        <p className="mt-2 text-sm text-ink-soft">{t("We will create your owner account and your academy together. A platform administrator reviews it before your page goes live.")}</p>
        {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
        <AcademyRegisterForm t={t} locale={locale} mode="signup" action={signupAcademy} prefix={prefix} error={error} />
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale)}>{t("Sign in")}</Link></p>
        </div>
      </AuthShell>
    );
  }
  return (
    <AuthShell follow
      eyebrow={t("New student registration")} native={platform ? "نئے طالب علم کا اندراج" : undefined}
      title={rich(t("Begin your studies *with a free account.*"), "gold-shimmer pe-2")}
      lead={platform ? t("Registration takes about a minute. You can start with the free courses straight away.") : t("Registration takes about a minute. Your classes, lessons and fees are kept in one place.")}
      points={[t("Your place in every lesson is saved."), t("Take the lesson quizzes and see your results."), t("Ask the teacher a question and keep private notes beside each lesson."), t("Receive a certificate of completion for each finished course.")]}
      note={t("A certificate of completion shows that you finished a course. It is not a board qualification or an ijazah.")}
    >
      {platform && <AuthModeSwitch label={t("Choose how you are registering")} mode="student" studentHref={signupUrl(locale, next)} academyHref={`${href(locale, "/signup")}?as=academy`} t={t} />}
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
        {/* Two large choices rather than a dropdown: one tap, and the chosen one is obvious. Native radios, so it works without JavaScript. */}
        <fieldset>
          <legend className="label">{t("Gender")}</legend>
          <div className="grid grid-cols-2 gap-3">
            {GENDERS.map(([value, name], i) => (
              <label key={value} className="cursor-pointer">
                <input className="peer sr-only" type="radio" name="gender" value={value} required={i === 0} />
                <span className="flex items-center justify-center rounded-[var(--radius-sm)] border border-line bg-paper px-3 py-[.65rem] text-center text-base font-medium transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:font-semibold peer-checked:text-white peer-focus-visible:border-primary peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.16)]">{t(name)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="phone">{t("WhatsApp number")}</label>
            <input className="field" id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required minLength={7} maxLength={24} placeholder={platform ? "+92 300 1234567" : "+1 555 123 4567"} dir="ltr" /></div>
          <div><label className="label" htmlFor="country">{t("Country")}</label>
            <select className="field" id="country" name="country" defaultValue={platform ? "PK" : "US"} required>
              {countries.map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
            </select></div>
        </div>
        {platform ? (
          <div><label className="label" htmlFor="level">{t("Where are you in the course?")}</label>
            <select className="field" id="level" name="level" defaultValue="new" required>
              <option value="new">{t(NEW_LEVEL_LABEL)}</option>
              {STAGES.map((st) => <option key={st.n} value={st.n}>{t(st.years)}: {t(st.title)}</option>)}
              <option value="unsure">{t(UNSURE_LEVEL_LABEL)}</option>
            </select></div>
        ) : (
          // The academy places a new student itself (trial class, then a level check), so the form does not ask for a stage of the
          // Darse Nizami. The stored field is still required, so it carries "not sure yet".
          <input type="hidden" name="level" value="unsure" />
        )}
        <PasswordField id="password" name="password" label={t("Password (10+ characters)")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
        <PasswordField id="confirm" name="confirm" label={t("Confirm password")} autoComplete="new-password" minLength={10} showLabel={t("Show")} hideLabel={t("Hide")} />
        <StudentBackground t={t} />
        <FormMemory storageKey="ilm-student-signup" />
        <button className="btn btn-primary w-full" type="submit">{t("Create account")}</button>
      </form>
      <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
        <p>{t("Already registered?")} <Link className="font-semibold text-brand underline" href={loginUrl(locale, next)}>{t("Sign in")}</Link></p>
      </div>
    </AuthShell>
  );
}
