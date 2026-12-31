import Link from "next/link";
import { rich } from "@/lib/i18n/rich";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthModeSwitch } from "@/components/auth/mode-switch";
import { PasswordField } from "@/components/auth/password-field";
import type { Metadata } from "next";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { login } from "../actions";
import { inviteTokenIn, isTeamEntry, postLoginPath, signupUrl, teamSignupUrl } from "@/lib/auth/return-path";
import { getInvitePreview, inviteRoleWords } from "@/modules/academy-platform/invite-preview";
import { homeAfterSignIn } from "@/modules/academy-platform/landing";
import { isAcademyMode } from "@/lib/site-mode";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params, searchParams }: PageProps<"/[locale]/login">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  const sp = await searchParams;
  const academy = sp.as === "academy" && !isAcademyMode();
  const teacher = isAcademyMode() && typeof sp.next === "string" && sp.next.startsWith("/my-classes");
  const invited = typeof sp.next === "string" && !!inviteTokenIn(sp.next);
  if (invited) return { title: "Sign in to accept your invitation", robots: { index: false, follow: false } };
  if (isTeamEntry(sp.for) || teacher) return { title: "Teacher and team sign-in", robots: { index: false, follow: false } };
  return { title: academy ? t("Academy login") : t("Student login"), robots: { index: false, follow: false } };
}

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await getSessionUser();
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? postLoginPath(locale, sp.next) : undefined; // validated: same-site paths only
  if (user) redirect(next ?? await homeAfterSignIn(supabase, user.id, locale));
  const error = typeof sp.error === "string" ? sp.error : null;
  const notice = typeof sp.notice === "string" ? sp.notice : null;
  // One sign-in for everyone: the same account opens the student's lessons or the academy's dashboard. The "Academy" tab is only a clearer
  // front door (its own words and address); owners and administrators land on their dashboard after signing in either way.
  // On the academy's own site there is one front door: no Student/Academy switch, no academy registration. The same account still
  // lands on the dashboard after signing in when it belongs to an owner or administrator.
  const platform = !isAcademyMode();
  const academy = platform && sp.as === "academy";
  const query = (extra: string) => [next ? `next=${encodeURIComponent(next)}` : "", extra].filter(Boolean).join("&");
  const studentHref = `${href(locale, "/login")}${query("") ? `?${query("")}` : ""}`;
  const academyHref = `${href(locale, "/login")}?${query("as=academy")}`;
  // A teacher has the same front door as the rest of the team: the Teacher login buttons open the team sign-in directly, and the pages of
  // My classes send a signed-out visitor here with next=/my-classes, which shows the same page. One door means a teacher who has no account
  // yet always finds "Create your team account" beside the form. Plain English, like the dashboard: the academy's site is English only.
  const teacher = !platform && !!next && next.startsWith("/my-classes");
  // Someone arriving from a team invitation is signing in to join a team, not to study: they get their own words, no student or academy
  // tabs, and a way to create an account that asks only for a name, an email and a password.
  const inviteToken = inviteTokenIn(next);
  // Someone an academy added straight to its team (the email's "Sign in" button): the team's own words, and a way to create an account
  // that asks only for a name, an email and a password. After signing in a team member lands on their own area, a student on the student pages.
  if (!inviteToken && (isTeamEntry(sp.for) || teacher)) {
    return (
      <AuthShell
        eyebrow="Teacher and team sign-in"
        title={rich("Sign in *to your team account.*", "gold-shimmer pe-2")}
        lead="For teachers, administrators and helpers an academy has added to its team."
        points={["Use the email address the academy added.", "A teacher lands on My classes, an administrator on the academy dashboard.", "No account yet? Create one with the same email address and your place is applied when you sign in."]}
        note="Do not share your password. The academy never asks for it."
      >
        <h2 className="font-display text-3xl font-semibold">{t("Sign in")}</h2>
        <p className="mt-2 text-sm text-ink-soft">Use the email and password of your account.</p>
        {notice && <p role="status" className="mt-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t(notice)}</p>}
        {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
        <form action={login} className="mt-6 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="for" value="team" />
          {next && <input type="hidden" name="next" value={next} />}
          <div><label className="label" htmlFor="email">{t("Email")}</label>
            <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
          <PasswordField id="password" name="password" label={t("Password")} autoComplete="current-password" showLabel={t("Show")} hideLabel={t("Hide")} />
          <button className="btn btn-primary w-full" type="submit">{t("Sign in")}</button>
        </form>
        <p className="mt-4 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/forgot-password")}>{t("Forgot your password?")}</Link></p>
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>New to the academy? <Link className="font-semibold text-brand underline" href={teamSignupUrl(locale)}>Create your team account</Link></p>
          <p className="mt-2">Signing in as a student? <Link className="font-semibold text-brand underline" href={href(locale, "/login")}>Go to the student login</Link></p>
        </div>
      </AuthShell>
    );
  }
  if (inviteToken) {
    const found = await getInvitePreview(supabase, inviteToken);
    const open = found && found.state === "ok" ? found : null;
    return (
      <AuthShell
        eyebrow="Team invitation"
        title={rich("Sign in to *join the team.*", "gold-shimmer pe-2")}
        lead={open?.academy ? `${open.academy} has invited you to join their team as ${inviteRoleWords(open.kind, open.title)}. Sign in to accept.` : "Sign in with your account to accept your team invitation."}
        points={["Use the account you want to keep for your work with the academy.", "You come straight back to your invitation after signing in.", "Nothing changes until you press Accept on the next page."]}
        note="Do not share the invitation link. Whoever signs in through it joins the team."
      >
        <h2 className="font-display text-3xl font-semibold">{t("Sign in")}</h2>
        <p className="mt-2 text-sm text-ink-soft">Use the email and password of your account. You come straight back to your invitation.</p>
        {notice && <p role="status" className="mt-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t(notice)}</p>}
        {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
        <form action={login} className="mt-6 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next} />
          <div><label className="label" htmlFor="email">{t("Email")}</label>
            <input className="field" id="email" name="email" type="email" autoComplete="email" required /></div>
          <PasswordField id="password" name="password" label={t("Password")} autoComplete="current-password" showLabel={t("Show")} hideLabel={t("Hide")} />
          <button className="btn btn-primary w-full" type="submit">{t("Sign in")}</button>
        </form>
        <p className="mt-4 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/forgot-password")}>{t("Forgot your password?")}</Link></p>
        <div className="mt-8 border-t border-line pt-6 text-sm text-ink-soft">
          <p>New to the academy? <Link className="font-semibold text-brand underline" href={signupUrl(locale, next)}>Create your account</Link></p>
        </div>
      </AuthShell>
    );
  }
  return (
    <AuthShell
      eyebrow={academy ? t("Academy login") : t("Student login")} native={platform ? (academy ? "ادارے کا لاگ اِن" : "طالب علم لاگ اِن") : undefined}
      title={academy ? rich(t("Welcome back to *your academy.*"), "gold-shimmer pe-2") : rich(t("Welcome back to *your lessons.*"), "gold-shimmer pe-2")}
      lead={academy ? t("Your students, admissions and courses are waiting.") : t("Pick up exactly where you stopped.")}
      points={academy
        ? [t("Manage courses, students, teachers and announcements from one screen."), t("Take admissions with a guided form and a WhatsApp check."), t("A page and link of your own to share with students and parents.")]
        : [t("Your place in every lesson is saved."), t("Take the lesson quizzes and see your results."), t("Ask the teacher a question and keep private notes beside each lesson."), t("Receive a certificate of completion for each finished course.")]}
      note={academy ? t("Students pay your academy directly. You pay only a monthly plan for the software.") : t("The guides, the glossary and the course overview never need an account.")}
    >
      {platform && <AuthModeSwitch label={t("Choose how you are signing in")} mode={academy ? "academy" : "student"} studentHref={studentHref} academyHref={academyHref} t={t} />}
      <h2 className="font-display text-3xl font-semibold">{t("Sign in")}</h2>
      <p className="mt-2 text-sm text-ink-soft">{academy ? t("Use the email and password you registered your academy with. You go straight to your academy dashboard.") : t("Use the email and password you registered with.")}</p>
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
        {academy ? (
          <p>{t("Not registered yet?")} <Link className="font-semibold text-brand underline" href={`${signupUrl(locale, next)}${next ? "&" : "?"}as=academy`}>{t("Register your academy")}</Link></p>
        ) : (
          <>
            <p>{t("New here?")} <Link className="font-semibold text-brand underline" href={signupUrl(locale, next)}>{t("Register as a student")}</Link></p>
            {platform && <p className="mt-2">{t("Run an academy? Sign in here too. You go straight to your academy dashboard.")}</p>}
            {platform && <p className="mt-2">{t("Not registered yet?")} <Link className="font-semibold text-brand underline" href={`${signupUrl(locale, next)}${next ? "&" : "?"}as=academy`}>{t("Register your academy")}</Link></p>}
          </>
        )}
      </div>
    </AuthShell>
  );
}
