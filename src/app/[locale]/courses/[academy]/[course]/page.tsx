import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AcademyBar } from "@/components/academy/academy-bar";
import { getStudentBrand } from "@/modules/academy-platform/student-brand";
import { href, isLocale } from "@/lib/i18n/config";
import { alternatesFor } from "@/lib/seo";
import { getT } from "@/lib/i18n/t";
import { CERT_REASONS } from "@/modules/courses/cert-reasons";
import { getSessionUser } from "@/lib/auth/session";
import { createPublicClient } from "@/lib/supabase/public";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { fmtDate } from "@/lib/i18n/format";
import { money } from "@/modules/academy-platform/format";
import { Flash, flashFrom } from "@/components/admin/ui";
import { enrollInCourse, leaveCourse } from "../../../course-actions";
import { claimCertificate } from "../../../certificate-actions";
import { courseLd } from "@/lib/schema";
import { JsonLd } from "@/components/json-ld";

type OutlineRow = { lesson_id: string; module_id: string; title: string; is_preview: boolean };

// Dynamic because the enrollment button depends on who is signed in.
export const dynamic = "force-dynamic";

type Terms = { enrollment_mode: "open" | "admission"; fee_paisa: number; fee_period: "one_time" | "monthly"; seats: number | null; starts_on: string | null };
type CourseData = { id: string; slug: string; title: string; summary: string | null; description: string | null; academies: { slug: string; name: string } | { slug: string; name: string }[] } & Partial<Terms>;

async function loadCourse(academy: string, course: string) {
  const db = createPublicClient();
  const query = (cols: string) => db.from("courses").select(`${cols}, academies!inner(slug, name)`)
    .eq("slug", course).eq("academies.slug", academy).eq("status", "published").is("deleted_at", null).maybeSingle();
  // The fee, seats and joining mode exist from migration 25. Before it every course is open and free, as it always was.
  const first = await query("id, slug, title, summary, description, enrollment_mode, fee_paisa, fee_period, seats, starts_on");
  const data = first.error ? (await query("id, slug, title, summary, description")).data : first.data;
  const c = data as unknown as CourseData | null;
  const a = c && [c.academies].flat()[0];
  if (!c || !a) return null;
  const terms: Terms = { enrollment_mode: c.enrollment_mode ?? "open", fee_paisa: c.fee_paisa ?? 0, fee_period: c.fee_period ?? "one_time", seats: c.seats ?? null, starts_on: c.starts_on ?? null };
  return { ...c, ...terms, academy: a };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/courses/[academy]/[course]">): Promise<Metadata> {
  const { locale, academy, course } = await params;
  if (!isLocale(locale)) return {};
  const c = await loadCourse(academy, course);
  if (!c) return { robots: { index: false } };
  return { title: getT(locale)("{course} by {academy}", { course: c.title, academy: c.academy.name }), description: c.summary ?? undefined, alternates: alternatesFor(locale, `/courses/${academy}/${course}`) };
}

export default async function CoursePage({ params, searchParams }: PageProps<"/[locale]/courses/[academy]/[course]">) {
  const { locale, academy, course } = await params;
  if (!isLocale(locale)) notFound();
  const c = await loadCourse(academy, course);
  if (!c) notFound();
  const t = getT(locale);
  const { error, notice } = flashFrom(await searchParams);

  const { supabase, user } = await getSessionUser();
  const [{ data: outline }, { data: modules }, { data: enrollment }] = await Promise.all([
    supabase.rpc("course_outline", { p_course: c.id }),
    supabase.from("course_modules").select("id, title, position").eq("course_id", c.id).order("position"),
    user ? supabase.from("enrollments").select("status").eq("course_id", c.id).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const enrolled = enrollment?.status === "active";
  const cert = enrolled ? ((await supabase.rpc("certificate_status", { p_course: c.id })).data as { eligible: boolean; issued: boolean; code: string | null; reason: string | null } | null) : null;
  const lessonsOf = (moduleId: string) => ((outline ?? []) as OutlineRow[]).filter((l) => l.module_id === moduleId);
  const here = href(locale, `/courses/${c.academy.slug}/${c.slug}`);
  // An academy that has turned the platform brand off is shown to its students under its own name.
  const brand = await getStudentBrand(c.academy.slug);
  const own = brand && !brand.show_brand ? brand : null;
  const byAdmission = c.enrollment_mode === "admission";
  const paid = c.fee_paisa > 0;
  const applyHref = `${href(locale, `/apply/${c.academy.slug}`)}?course=${encodeURIComponent(c.slug)}`;
  const priceText = paid ? money(c.fee_paisa) : byAdmission ? t("Fee on request") : t("Free");
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="course_id" value={c.id} />
      <input type="hidden" name="academy" value={c.academy.slug} /><input type="hidden" name="course" value={c.slug} />
    </>
  );

  // Known reasons are translated; English ones read mid-sentence in lower case, as before.
  const reasonText = (r: string) => (CERT_REASONS.includes(r) ? (locale === "en-pk" ? t(r).toLowerCase() : t(r)) : r);
  const lessonCount = ((outline ?? []) as OutlineRow[]).length;
  const previewCount = ((outline ?? []) as OutlineRow[]).filter((l) => l.is_preview).length;
  const enrollBox = enrolled ? (
    <form action={leaveCourse} className="space-y-3">
      {hidden}
      <Badge tone="green">{t("You are enrolled")}</Badge>
      {cert?.issued && cert.code && <p className="text-sm"><Link className="font-semibold text-primary underline" href={href(locale, `/certificates/${cert.code}`)}>{t("View your certificate")}</Link></p>}
      {cert && !cert.issued && (cert.eligible
        ? <button className="btn btn-primary w-full" type="submit" formAction={claimCertificate}>{t("Get your certificate")}</button>
        : cert.reason && <p className="text-sm text-muted">{t("Certificate: {reason}.", { reason: reasonText(cert.reason) })}</p>)}
      <button className="btn btn-ghost w-full" type="submit">{t("Leave course")}</button>
    </form>
  ) : byAdmission ? (
    // A course with a fee, or one the academy admits by hand, cannot be self-enrolled: the application form is the way in.
    <div className="space-y-3">
      <Button href={applyHref} className="w-full">{t("Apply for this course")}</Button>
      <p className="text-sm text-muted">{t("The academy reviews your application and confirms your place with you.")}</p>
    </div>
  ) : user ? (
    <form action={enrollInCourse}>{hidden}<Button type="submit" className="w-full">{t("Enroll for free")}</Button></form>
  ) : (
    <Button href={`${href(locale, "/login")}?next=${encodeURIComponent(here)}`} className="w-full">{t("Sign in to enroll")}</Button>
  );

  const firstLesson = ((outline ?? []) as OutlineRow[])[0];
  const heroAction = enrolled ? (
    firstLesson ? <Button href={href(locale, `/courses/${c.academy.slug}/${c.slug}/lessons/${firstLesson.lesson_id}`)} variant="gold" size="lg">{t("Continue learning")}</Button> : null
  ) : byAdmission ? (
    <Button href={applyHref} variant="gold" size="lg">{t("Apply for this course")}</Button>
  ) : user ? (
    <form action={enrollInCourse}>{hidden}<Button type="submit" variant="gold" size="lg">{t("Enroll now")}</Button></form>
  ) : (
    <Button href={`${href(locale, "/login")}?next=${encodeURIComponent(here)}`} variant="gold" size="lg">{t("Enroll now")}</Button>
  );

  return (
    <>
    <AcademyBar brand={brand} locale={locale} />
    <main>
      <JsonLd data={courseLd({ locale, path: `/courses/${c.academy.slug}/${c.slug}`, name: c.title, description: c.summary ?? c.title, academyName: c.academy.name, free: !paid && !byAdmission })} />
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
          <div><Breadcrumbs tone="dark" crumbs={own ? [{ label: own.name, path: href(locale, `/a/${own.slug}`) }, { label: c.title, path: here }] : [{ label: t("Home"), path: href(locale) }, { label: t("Courses"), path: href(locale, "/courses") }, { label: c.title, path: here }]} /></div>
          <h1 className="mt-4 max-w-3xl text-3xl font-bold leading-tight sm:text-4xl">{c.title}</h1>
          <p className="mt-2 text-white/75">{t("By {academy}", { academy: c.academy.name })}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="gold">{t.n(lessonCount, "{n} lesson", "{n} lessons")}</Badge>
            {previewCount > 0 && <Badge tone="dark">{t.n(previewCount, "{n} free preview", "{n} free previews")}</Badge>}
            <Badge tone="dark">{byAdmission ? t("By admission") : t("Open to join")}</Badge>
            {paid && <Badge tone="dark">{`${priceText} ${c.fee_period === "monthly" ? t("per month") : t("one-time")}`}</Badge>}
          </div>
          {/* The same action as the side panel, repeated here so it is the first thing a visitor sees, also on a phone where the panel sits at the very end. */}
          <div className="mt-6">{heroAction}</div>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          <Flash error={error} notice={notice} t={t} />
          {c.summary && <p className="text-lg text-ink">{c.summary}</p>}
          {c.description && <p className="mt-4 whitespace-pre-line text-muted">{c.description}</p>}

          <h2 className="mt-10 text-2xl font-bold">{t("Course outline")}</h2>
          {(modules ?? []).length === 0 ? <div className="mt-4"><EmptyState title={t("The outline is not available yet.")} /></div> : (
            <ol className="mt-4 space-y-5">
              {(modules ?? []).map((m, idx) => (
                <li key={m.id}>
                  <h3 className="flex items-center gap-3 font-semibold">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-sm text-white">{idx + 1}</span>{m.title}
                  </h3>
                  <ul className="mt-2 divide-y divide-line overflow-hidden rounded-[14px] border border-line bg-sheet text-sm">
                    {lessonsOf(m.id).map((l) => (
                      <li key={l.lesson_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        {enrolled || l.is_preview
                          ? <Link className="font-medium text-primary hover:underline" href={href(locale, `/courses/${c.academy.slug}/${c.slug}/lessons/${l.lesson_id}`)}>{l.title}</Link>
                          : <span className="text-muted">{l.title}</span>}
                        {l.is_preview && !enrolled && <Badge tone="green">{t("Free preview")}</Badge>}
                      </li>
                    ))}
                    {lessonsOf(m.id).length === 0 && <li className="px-4 py-3 text-muted">{t("No lessons yet.")}</li>}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="space-y-4 p-5">
            <div>
              <p className="text-2xl font-bold">{priceText}</p>
              {paid && <p className="text-sm text-muted">{c.fee_period === "monthly" ? t("per month") : t("one-time")}</p>}
              {(c.starts_on || c.seats) && (
                <p className="mt-1 text-sm text-muted">
                  {c.starts_on && t("Starts {date}", { date: fmtDate(locale, `${c.starts_on.slice(0, 10)}T00:00:00Z`, "short", "UTC") })}
                  {c.starts_on && c.seats ? " · " : ""}
                  {c.seats ? t.n(c.seats, "{n} seat", "{n} seats") : null}
                </p>
              )}
            </div>
            {enrollBox}
            {!user && <p className="text-sm"><Link className="font-semibold text-primary underline" href={`${href(locale, "/quick-admission")}?academy=${encodeURIComponent(c.academy.slug)}&course=${encodeURIComponent(c.slug)}`}>{t("New here? Use Quick admission")}</Link></p>}
            <p className="text-xs text-muted">{t("Offered by {academy}. Sign in to save your progress.", { academy: c.academy.name })}</p>
          </Card>
        </aside>
      </div>
    </main>
    </>
  );
}
