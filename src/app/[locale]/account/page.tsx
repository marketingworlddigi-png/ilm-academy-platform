import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { isStaffOnly, loadRoles } from "@/lib/auth/areas";
import { Arrow } from "@/lib/i18n/rich";
import { fmtDate, msg } from "@/lib/i18n/format";
import { Badge, Button, Card, EmptyState, ProgressBar, StatCard } from "@/components/ui";
import { signOut, updateBackground, updateName } from "../actions";
import { StudentBackgroundFields } from "@/components/auth/student-background";
import { STUDENT_COLUMNS, cleanStudentProfile } from "@/lib/auth/student-profile";
import { COUNTRIES, GENDERS, NEW_LEVEL_LABEL, UNSURE_LEVEL_LABEL } from "@/lib/auth/registration";
import { STAGES } from "@/content/site-pages";
import { isAcademyMode } from "@/lib/site-mode";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/account">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("My account"), robots: { index: false, follow: false } };
}

// Server render runs once per request; kept outside the component so the purity lint rule sees an ordinary helper.
const currentTime = () => Date.now();

const ROLE_LABEL: Record<string, string> = {
  academy_owner: msg("Academy owner"), academy_admin: msg("Academy admin"), instructor: msg("Instructor"), student: msg("Student"),
};
const MEMBER_STATUS: Record<string, string> = {
  pending: msg("pending"), active: msg("active"), suspended: msg("suspended"), removed: msg("removed"),
};

export default async function AccountPage({ params, searchParams }: PageProps<"/[locale]/account">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const notice = typeof sp.notice === "string" ? sp.notice : null;
  const { supabase, user } = await requireUser(locale);
  const [{ data: profile }, { data: genderRow }, { data: backgroundRow, error: backgroundError }, { data: isAdmin }, { data: memberships }, { data: premium }, { data: enrolls }, { count: doneCount }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    // A query of its own, so the page (and the name above) still loads before migration 24 has added the column.
    supabase.from("profiles").select("gender").eq("id", user.id).maybeSingle(),
    // The same for the background answers (migration 29): if the columns are missing the card is simply not shown.
    supabase.from("profiles").select(STUDENT_COLUMNS).eq("id", user.id).maybeSingle(),
    supabase.rpc("is_super_admin"),
    supabase.from("memberships").select("role, status, academies(name)").eq("user_id", user.id),
    supabase.from("entitlements").select("expires_at").eq("user_id", user.id).eq("scope", "platform").is("revoked_at", null)
      .lte("starts_at", new Date().toISOString()).order("expires_at", { ascending: false, nullsFirst: true }).limit(1),
    supabase.from("enrollments").select("course_id, courses!inner(slug, title, academies!inner(slug, name))").eq("user_id", user.id).eq("status", "active"),
    supabase.from("lesson_progress").select("lesson_id", { count: "exact", head: true }).eq("user_id", user.id).not("completed_at", "is", null),
  ]);
  // On the academy's own site, someone who only teaches or runs the academy is not shown the students' plan, courses and study background.
  const staffOnly = isAcademyMode() && isStaffOnly(await loadRoles(supabase, user.id));
  const teaches = staffOnly && (memberships ?? []).some((m) => m.role === "instructor" && m.status === "active");
  const roleName = (role: string) => (staffOnly && role === "instructor" ? "Teacher" : t(ROLE_LABEL[role] ?? role));
  const now = currentTime();
  const active = (premium ?? []).find((e) => e.expires_at === null || new Date(e.expires_at).getTime() > now);
  const myCourses = await Promise.all((enrolls ?? []).flatMap((e) => {
    const c = [e.courses].flat()[0]; const a = c && [c.academies].flat()[0];
    return c && a ? [{ id: e.course_id as string, title: c.title as string, href: href(locale, `/courses/${a.slug}/${c.slug}`), academy: a.name as string }] : [];
  }).map(async (c) => {
    const { data } = await supabase.rpc("course_progress", { p_course: c.id });
    const r = (data as { total_lessons: number; completed_lessons: number; percent: number }[] | null)?.[0];
    return { ...c, percent: r?.percent ?? 0, done: r?.completed_lessons ?? 0, total: r?.total_lessons ?? 0 };
  }));
  const fmt = (d: string) => fmtDate(locale, d, "long", "Asia/Karachi");

  // What the student entered when registering. It lives in the auth metadata, so older accounts simply show nothing.
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const countryName = COUNTRIES.find((c) => c[0] === meta.country)?.[1];
  const stage = STAGES.find((st) => st.n === meta.study_level);
  const levelText = meta.study_level === "new" ? t(NEW_LEVEL_LABEL) : meta.study_level === "unsure" ? t(UNSURE_LEVEL_LABEL) : stage ? `${t(stage.years)}: ${t(stage.title)}` : null;
  const gender = genderRow?.gender ?? "";
  const genderName = GENDERS.find((g) => g[0] === gender)?.[1];
  const background = backgroundError ? null : cleanStudentProfile(backgroundRow);
  const registered: Array<[string, string]> = [];
  if (genderName) registered.push([msg("Gender"), t(genderName)]);
  if (typeof meta.phone === "string" && meta.phone) registered.push([msg("WhatsApp number"), meta.phone]);
  if (countryName) registered.push([msg("Country"), t(countryName)]);
  // The academy's own site never asks for a Darse Nizami stage (the form stores "not sure yet"), so the row would only say that.
  if (levelText && !isAcademyMode()) registered.push([msg("Study stage"), levelText]);

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{staffOnly ? "My account" : t("My learning")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{profile?.full_name ? t("Welcome, {name}", { name: profile.full_name }) : t("Welcome")}</h1>
          <p className="mt-2 text-white/75">{user.email}</p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10">
        {error && <p role="alert" className="rounded-[10px] border border-danger/40 bg-sheet p-3 text-sm text-danger">{t(error)}</p>}
        {notice && <p role="status" className="rounded-[10px] border border-primary/40 bg-sheet p-3 text-sm text-primary-dark">{t(notice)}</p>}

        {!staffOnly && (<>
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={t("Plan")} value={active ? t("Premium") : t("Free")} hint={active ? (active.expires_at ? t("Active until {date}", { date: fmt(active.expires_at) }) : t("Active with no end date")) : t("Upgrade any time from Pricing")} />
          <StatCard label={t("Courses")} value={myCourses.length} hint={t("Active enrollments")} />
          <StatCard label={t("Lessons completed")} value={doneCount ?? 0} />
        </div>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold">{t("My courses")}</h2>
            <Link href={href(locale, "/courses")} className="text-sm font-semibold text-primary hover:underline">{t("Find a course")} <Arrow /></Link>
          </div>
          {myCourses.length === 0 ? (
            <div className="mt-4"><EmptyState title={t("You are not enrolled in any course yet.")} action={<Button href={href(locale, "/courses")}>{t("Browse courses")}</Button>}>{t("Join a course and your progress shows up here.")}</EmptyState></div>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {myCourses.map((c) => (
                <Card as="li" key={c.id} className="p-5">
                  <Link href={c.href} className="font-semibold leading-snug text-ink hover:text-primary">{c.title}</Link>
                  <p className="text-sm text-muted">{c.academy}</p>
                  <ProgressBar value={c.percent} className="mt-4" label={t("{title} progress", { title: c.title })} />
                  <p className="mt-1 text-xs text-muted">{t("{done} of {total} lessons", { done: c.done, total: c.total })} &middot; {c.percent}%</p>
                </Card>
              ))}
            </ul>
          )}
        </section>
        </>)}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-semibold">{t("Your roles")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {isAdmin === true && <li><Badge tone="dark">{t("Platform administrator")}</Badge></li>}
              {(memberships ?? []).map((m, i) => (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                <li key={i}><Badge tone="green">{roleName(m.role)} ({t(MEMBER_STATUS[m.status] ?? m.status)}){(m as any).academies?.name ? `: ${(m as any).academies.name}` : ""}</Badge></li>
              ))}
              {isAdmin !== true && (memberships ?? []).length === 0 && <li><Badge>{t("Student (free account)")}</Badge></li>}
            </ul>
          </Card>
          <Card className="p-5">
            {registered.length > 0 && (
              <dl className="mb-5 grid gap-x-6 gap-y-3 border-b border-line pb-5 sm:grid-cols-3">
                {registered.map(([k, v]) => (<div key={k}><dt className="text-xs font-semibold uppercase tracking-wider text-muted">{t(k)}</dt><dd className="mt-1 text-sm" dir="auto">{v}</dd></div>))}
              </dl>
            )}
            <form action={updateName} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="locale" value={locale} />
              <div className="min-w-48 flex-1"><label className="label" htmlFor="fullName">{t("Your name")}</label>
                <input className="field" id="fullName" name="fullName" defaultValue={profile?.full_name ?? ""} autoComplete="name" required minLength={2} maxLength={120} /></div>
              {/* Older accounts were made before gender was asked, so they can add it here. */}
              <div className="w-full sm:w-40"><label className="label" htmlFor="gender">{t("Gender")}</label>
                <select className="field" id="gender" name="gender" defaultValue={gender}>
                  <option value="">{t("Not given")}</option>
                  {GENDERS.map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}
                </select></div>
              <Button type="submit" variant="outline">{t("Save")}</Button>
            </form>
          </Card>
          {background && !staffOnly && (
            <Card className="p-5 sm:p-6 lg:col-span-2">
              <h2 className="font-semibold">{t("Your background")}</h2>
              <p className="mt-1 text-sm text-ink-soft">{t("Questions marked optional can be skipped. You can change your answers at any time.")}</p>
              <form action={updateBackground} className="mt-5 max-w-3xl">
                <input type="hidden" name="locale" value={locale} />
                <StudentBackgroundFields t={t} defaults={background} />
                <div className="mt-6"><Button type="submit">{t("Save")}</Button></div>
              </form>
            </Card>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {teaches && <Button href={href(locale, "/my-classes")}>My classes</Button>}
          {isAdmin === true && <Button href={href(locale, "/admin")}>{t("Open admin")}</Button>}
          {!staffOnly && <Button href={href(locale, "/account/payments")} variant="outline">{t("My payments")}</Button>}
          {/* Only for people who run an academy. A student has nothing to open there, so they never see it. */}
          {(memberships ?? []).some((m) => m.status === "active" && (m.role === "academy_owner" || m.role === "academy_admin")) && (
            <Button href={href(locale, "/academy")} variant="outline">{t("My academies")}</Button>
          )}
          <form action={signOut}>
            <input type="hidden" name="locale" value={locale} />
            <Button type="submit" variant="ghost">{t("Sign out")}</Button>
          </form>
        </div>
      </div>
    </main>
  );
}
