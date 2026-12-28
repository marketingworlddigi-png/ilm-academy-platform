import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { href, isLocale, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { getSessionUser } from "@/lib/auth/session";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { whatsappConfigured } from "@/lib/whatsapp";
import { DIAL_COUNTRIES, regionName } from "@/modules/admission/countries";
import { DAYS, FEE_CHOICES, GENDER_CHOICES, LANGUAGES, TIME_SLOTS } from "@/modules/admission/schemas";
import { guideSteps, wizardCopy } from "@/modules/admission/copy";
import { feeText } from "@/modules/academy-platform/format";
import type { Storefront } from "@/modules/academy-platform/types";
import { ApplyWizard } from "@/components/apply/apply-wizard";
import { HowToApply } from "@/components/apply/how-to-apply";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/apply/[slug]">): Promise<Metadata> {
  const { locale } = await params;
  const t = getT(isLocale(locale) ? locale : "en-pk");
  return { title: t("Apply for admission"), robots: { index: false, follow: false } };
}

const INTL: Record<Locale, string> = { "en-pk": "en-PK", "ur-pk": "ur-PK", ar: "ar" };

export default async function ApplyPage({ params, searchParams }: PageProps<"/[locale]/apply/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const sp = await searchParams;
  const { supabase, user } = await getSessionUser();

  const { data: raw } = await supabase.rpc("academy_storefront", { p_slug: slug });
  const academy = raw as Storefront | null;
  if (!academy) notFound();

  const here = href(locale, `/apply/${slug}`);
  const courseSlug = typeof sp.course === "string" ? sp.course : null;
  const brand = academy.brand_color ?? "#0c6a7a";
  const themed = { "--ac": brand } as CSSProperties;
  const videoUrl = process.env.REGISTER_GUIDE_VIDEO_URL ?? null;

  const guide = (
    <HowToApply
      title={t("How to apply: a short guide")}
      videoTitle={t("How to apply: video guide")}
      videoUrl={videoUrl}
      steps={guideSteps(t)}
    />
  );

  const header = (
    <header className="flex items-center gap-4">
      {academy.logo_url
        // eslint-disable-next-line @next/next/no-img-element -- the academy's own uploaded logo, small and not optimised by the image service
        ? <img src={academy.logo_url} alt="" className="size-14 rounded-xl border border-line bg-white object-contain p-1" />
        : <span aria-hidden="true" className="grid size-14 place-items-center rounded-xl bg-[var(--ac)] font-display text-xl font-bold text-white">{academy.name.slice(0, 1)}</span>}
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">{t("Apply for admission")}</p>
        <h1 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{academy.name}</h1>
      </div>
    </header>
  );

  // Sent: the page the wizard lands on.
  if (sp.sent === "1") {
    return (
      <main style={themed} className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
        {header}
        <section className="mt-8 rounded-[var(--radius-lg)] border border-line bg-sheet p-6 sm:p-9">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-[var(--ac)] text-white">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>
          </span>
          <h2 className="mt-5 font-display text-3xl font-semibold">{t("Your application has been sent")}</h2>
          <p className="mt-3 leading-relaxed text-ink-soft">{t("The academy will read it and contact you on the WhatsApp number you gave. You do not need to do anything else.")}</p>
          <ol className="mt-6 space-y-3 text-sm text-ink-soft">
            <li className="flex gap-3"><span aria-hidden="true" className="font-semibold text-[var(--ac)]">1</span>{t("The academy reviews your application.")}</li>
            <li className="flex gap-3"><span aria-hidden="true" className="font-semibold text-[var(--ac)]">2</span>{t("They message you on WhatsApp to agree the timetable and the fee.")}</li>
            <li className="flex gap-3"><span aria-hidden="true" className="font-semibold text-[var(--ac)]">3</span>{t("Once they accept you, the course opens in your account.")}</li>
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="btn btn-primary" href={href(locale, "/account")}>{t("Go to my account")}</Link>
            <Link className="btn btn-ghost" href={href(locale, `/a/${academy.slug}`)}>{t("Back to the academy")}</Link>
          </div>
        </section>
      </main>
    );
  }

  // Not signed in: one clear next step, then back here.
  if (!user) {
    return (
      <main style={themed} className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
        {header}
        <section className="mt-8 rounded-[var(--radius-lg)] border border-line bg-sheet p-6 sm:p-9">
          <h2 className="font-display text-2xl font-semibold">{t("Sign in to apply")}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t("Your application is saved to your account, so you can see its progress and the academy can reach you. A new account takes about a minute.")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link className="btn btn-primary" href={signupUrl(locale, here)}>{t("Create free account")}</Link>
            <Link className="btn btn-ghost" href={loginUrl(locale, here)}>{t("Sign in")}</Link>
          </div>
        </section>
        <div className="mt-6">{guide}</div>
      </main>
    );
  }

  if (!academy.accepting) {
    return (
      <main style={themed} className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
        {header}
        <section className="mt-8 rounded-[var(--radius-lg)] border border-line bg-sheet p-6 sm:p-9">
          <h2 className="font-display text-2xl font-semibold">{t("This academy is not taking applications right now")}</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">{t("Please check again soon, or contact the academy directly.")}</p>
          <div className="mt-6"><Link className="btn btn-ghost" href={href(locale, `/a/${academy.slug}`)}>{t("Back to the academy")}</Link></div>
        </section>
      </main>
    );
  }

  const [{ data: courses }, { data: profile }, { data: verified }] = await Promise.all([
    supabase.from("courses").select("id, slug, title, enrollment_mode, fee_paisa, fee_period").eq("academy_id", academy.id).eq("status", "published").is("deleted_at", null).order("title"),
    supabase.from("profiles").select("full_name, gender, country").eq("id", user.id).maybeSingle(),
    supabase.from("verified_phones").select("phone"), // before migration 26 this is empty and the wizard still works
  ]);

  const rows = courses ?? [];
  const preselected = rows.find((c) => c.slug === courseSlug)?.id ?? "";
  const [firstName = "", ...rest] = (profile?.full_name ?? "").trim().split(/\s+/);
  const profileCountry = DIAL_COUNTRIES.some((c) => c[0] === profile?.country) ? profile!.country! : "PK";

  const fmt = new Intl.DateTimeFormat(INTL[locale], { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  const times = TIME_SLOTS.map((v) => ({ value: v, label: fmt.format(new Date(Date.UTC(2000, 0, 1, Number(v.slice(0, 2)), Number(v.slice(3))))) }));


  return (
    <main style={themed} className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      {header}
      <div className="mt-6">{guide}</div>
      <section className="mt-6 rounded-[var(--radius-lg)] border border-line bg-sheet p-5 sm:p-8">
        <ApplyWizard
          locale={locale} academyId={academy.id} copy={wizardCopy(t)}
          countries={DIAL_COUNTRIES.map((c) => ({ value: c[0], label: regionName(c[0], locale) }))}
          dialLabels={DIAL_COUNTRIES.map((c) => ({ value: c[0], label: `${regionName(c[0], locale)} (+${c[2]})` }))}
          courses={rows.map((c) => ({ value: c.id, label: c.fee_paisa > 0 ? `${c.title} - ${feeText(c.fee_paisa, c.fee_period)}` : c.title }))}
          languages={LANGUAGES.map((l) => ({ value: l[0], label: t(l[1]) }))}
          days={DAYS.map((d) => ({ value: d[0], label: t(d[1]) }))}
          times={times}
          fees={FEE_CHOICES.map((f) => ({ value: f[0], label: t(f[1]) }))}
          genders={GENDER_CHOICES.map((g) => ({ value: g[0], label: t(g[1]) }))}
          initial={{ courseId: preselected, firstName, lastName: rest.join(" "), gender: profile?.gender ?? "", country: profileCountry, phoneCountry: profileCountry, phoneNational: "" }}
          verifiedPhones={(verified ?? []).map((v) => v.phone as string)}
          verifyRequired={whatsappConfigured()}
          today={new Date().toISOString().slice(0, 10)}
        />
      </section>
    </main>
  );
}
