/* eslint-disable @next/next/no-img-element -- pictures the academy uploaded, shown as they are */
import Link from "next/link";
import type { CSSProperties } from "react";
import { href, htmlLangOf, locales, type Locale } from "@/lib/i18n/config";
import { getT, type Tr } from "@/lib/i18n/t";
import { fmtDate, intlTag, msg } from "@/lib/i18n/format";
import { absoluteUrl } from "@/lib/site";
import { loginUrl } from "@/lib/auth/return-path";
import { COUNTRIES } from "@/lib/auth/registration";
import { JsonLd } from "@/components/json-ld";
import { Icon } from "@/components/dash/icons";
import { EnquiryForm } from "@/components/academy/enquiry-form";
import { Stars } from "@/components/academy/stars";
import { askAcademy } from "@/app/[locale]/enquiry-actions";
import { money, whatsappLink } from "@/modules/academy-platform/format";
import { averageText, STAR_VALUES, type PublicReviews } from "@/modules/academy-platform/engagement-labels";
import type { Storefront } from "@/modules/academy-platform/types";

const DEFAULT_BRAND = "#0c6a7a";
const DEFAULT_ACCENT = "#f5a623";
const HEX = /^#[0-9a-f]{6}$/i;
const LANG_LABEL: Record<Locale, string> = { "en-pk": "English", "ur-pk": "اردو", ar: "العربية" };

export type CourseRow = {
  id: string; slug: string; title: string; summary: string | null;
  enrollment_mode: "open" | "admission"; fee_paisa: number; fee_period: string; seats: number | null; starts_on: string | null;
};

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const mix = (hex: string, toBlack: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - toBlack)));
  return `#${ch.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const SURFACE = "#fffdf8";
/** The brand colour darkened just enough to read as writing or a thin outline on the cream surface (a pale yellow cannot). */
const textSafe = (hex: string) => {
  for (let p = 0; p <= 0.9; p += 0.05) { const c = mix(hex, p); if (contrast(c, SURFACE) >= 4.5) return c; }
  return "#1d1a14";
};
/** Dark writing on a pale colour, white on anything else, so a light brand colour never produces unreadable buttons. */
const inkOn = (hex: string) => (luminance(hex) > 0.5 ? "#1d1a14" : "#ffffff");
export const urlOk = (u: string | null): u is string => !!u && /^https?:\/\//i.test(u);

const countryName = (code: string | null) => COUNTRIES.find(([c]) => c === code)?.[1] ?? null;
const place = (a: Storefront) => [a.city, countryName(a.country)].filter(Boolean).join(", ");

function feeLabel(c: CourseRow, t: Tr): string {
  if (c.fee_paisa > 0) return `${money(c.fee_paisa)} ${c.fee_period === "monthly" ? t("per month") : t("one-time")}`;
  return c.enrollment_mode === "admission" ? t("Fee on request") : t("Free");
}

/**
 * The academy's public page. Pure view: the page route loads the data, a preview can pass sample data.
 * `reviews` is what public_reviews returned: null means the database update (migration 42) is missing, so neither the reviews nor the question form show.
 */
export function StorefrontView({ academy, courses, locale, reviews = null }: { academy: Storefront; courses: CourseRow[]; locale: Locale; reviews?: PublicReviews | null }) {
  const t = getT(locale);
  const brand = HEX.test(academy.brand_color ?? "") ? academy.brand_color! : DEFAULT_BRAND;
  const accent = HEX.test(academy.accent_color ?? "") ? academy.accent_color! : DEFAULT_ACCENT;
  const theme = {
    "--ac": brand, "--ac-ink": inkOn(brand), "--ac-text": textSafe(brand), "--ac-deep": `color-mix(in oklab, ${brand} 72%, #000)`,
    "--ac-tint": `color-mix(in oklab, ${brand} 9%, #fffdf8)`, "--ac2": accent, "--ac2-ink": inkOn(accent),
  } as CSSProperties;

  const here = href(locale, `/a/${academy.slug}`);
  const applyHref = href(locale, `/apply/${academy.slug}`);
  const wa = whatsappLink(academy.contact_whatsapp, t("Hello, I would like to know more about {academy}.", { academy: academy.name }));
  const socials = ([[msg("Facebook"), academy.facebook_url], [msg("YouTube"), academy.youtube_url], [msg("Instagram"), academy.instagram_url], [msg("Website"), academy.website_url]] as const)
    .filter((s): s is readonly [typeof s[0], string] => urlOk(s[1]));
  const num = (n: number) => n.toLocaleString(intlTag(locale));
  const where = place(academy);
  const hasContact = !!(wa || academy.contact_email || socials.length || where);
  const enquiryOn = reviews !== null;
  const showContact = hasContact || enquiryOn;
  const shownReviews = reviews && reviews.count > 0 ? reviews : null;
  const buttons = [
    wa && <a key="wa" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ac2)] px-5 py-3 font-bold text-[var(--ac2-ink)]" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" className="size-5" />{t("Message on WhatsApp")}</a>,
    academy.contact_email && <a key="mail" className="inline-flex items-center justify-center gap-2 rounded-xl border border-current/40 px-5 py-3 font-semibold hover:bg-white/10" href={`mailto:${academy.contact_email}`}><Icon name="mail" className="size-5" /><bdi dir="ltr">{academy.contact_email}</bdi></a>,
  ].filter(Boolean);
  const stats = ([[academy.courses, t("Courses")], [academy.teachers, t("Teachers")], [academy.students, t("Students")]] as const).filter(([n]) => n > 0);
  const dateOf = (d: string) => fmtDate(locale, `${d}T00:00:00Z`, "short", "UTC");

  const ld = {
    "@context": "https://schema.org", "@type": "EducationalOrganization", name: academy.name, url: absoluteUrl(here),
    ...(academy.tagline || academy.description ? { description: academy.tagline || academy.description } : {}),
    ...(urlOk(academy.logo_url) ? { logo: academy.logo_url } : {}), ...(urlOk(academy.cover_url) ? { image: academy.cover_url } : {}),
    ...(academy.contact_email ? { email: academy.contact_email } : {}),
    ...(academy.contact_whatsapp ? { telephone: academy.contact_whatsapp } : {}),
    ...(academy.city || academy.country ? { address: { "@type": "PostalAddress", ...(academy.city ? { addressLocality: academy.city } : {}), ...(academy.country ? { addressCountry: academy.country } : {}) } } : {}),
    ...(socials.length ? { sameAs: socials.map((s) => s[1]) } : {}),
    inLanguage: htmlLangOf(locale),
  };

  const heroBg: CSSProperties = urlOk(academy.cover_url)
    ? { backgroundImage: `linear-gradient(100deg, color-mix(in oklab, var(--ac) 94%, #000) 18%, color-mix(in oklab, var(--ac) 70%, transparent) 100%), url("${encodeURI(academy.cover_url)}")`, backgroundSize: "cover", backgroundPosition: "center" }
    : { backgroundImage: "linear-gradient(125deg, var(--ac-deep), var(--ac) 70%)" };

  return (
    <div style={theme} className="min-h-screen bg-[#fbf3e8] text-ink">
      <JsonLd data={ld} />
      <a href="#courses" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg">{t("Skip to the content")}</a>

      {/* Header: the academy's own identity, a way in for students who already have an account, and the main call to action. */}
      <header className="sticky top-0 z-30 border-b border-line bg-[#fffdf8]/92 px-4 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center gap-3 py-3">
          <Link href={here} className="flex min-w-0 items-center gap-3">
            {urlOk(academy.logo_url)
              ? <img src={academy.logo_url} alt="" className="size-10 shrink-0 rounded-lg border border-line bg-white object-contain p-0.5" />
              : <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--ac)] font-display text-lg font-bold text-[var(--ac-ink)]">{academy.name.trim().slice(0, 1).toUpperCase()}</span>}
            <span className="min-w-0 truncate font-display text-[1.08rem] font-semibold leading-tight sm:text-[1.2rem]"><bdi>{academy.name}</bdi></span>
          </Link>
          <nav aria-label={academy.name} className="ms-6 hidden items-center gap-5 text-sm font-semibold text-ink-soft md:flex">
            <a className="hover:text-[var(--ac-text)]" href="#courses">{t("Courses")}</a>
            {academy.description && <a className="hover:text-[var(--ac-text)]" href="#about">{t("About")}</a>}
            <a className="hover:text-[var(--ac-text)]" href="#join">{t("How to join")}</a>
            {shownReviews && <a className="hover:text-[var(--ac-text)]" href="#reviews">{t("What students say")}</a>}
            {showContact && <a className="hover:text-[var(--ac-text)]" href="#contact">{t("Contact the academy")}</a>}
          </nav>
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <Link className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-[var(--ac-text)] hover:bg-[var(--ac-tint)] sm:inline-block" href={loginUrl(locale, here)}>{t("Sign in")}</Link>
            {academy.accepting
              ? <Link className="rounded-lg bg-[var(--ac)] px-4 py-2 text-sm font-semibold text-[var(--ac-ink)] transition-colors hover:bg-[var(--ac-deep)]" href={applyHref}>{t("Apply now")}</Link>
              : <Link className="rounded-lg border border-[var(--ac-text)] px-4 py-2 text-sm font-semibold text-[var(--ac-text)] hover:bg-[var(--ac-tint)]" href={loginUrl(locale, here)}>{t("Sign in")}</Link>}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero */}
        <section style={heroBg} className="px-4 text-[var(--ac-ink)] sm:px-6">
          <div className="mx-auto grid max-w-6xl gap-10 py-14 sm:py-20 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-end lg:py-24">
            <div>
              {where && <p className="flex items-center gap-1.5 text-[0.82rem] font-semibold uppercase tracking-[0.16em] opacity-80"><Icon name="pin" className="size-4" />{where}</p>}
              <h1 className="mt-3 max-w-3xl font-display text-[2.3rem] font-semibold leading-[1.12] sm:text-5xl lg:text-[3.4rem]">{academy.name}</h1>
              {academy.tagline && <p className="mt-4 max-w-2xl text-lg leading-relaxed opacity-90 sm:text-xl">{academy.tagline}</p>}
              {academy.welcome_message && <p className="mt-4 max-w-2xl whitespace-pre-line leading-relaxed opacity-80">{academy.welcome_message}</p>}
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {academy.accepting && (
                  <Link className="inline-flex items-center gap-2 rounded-xl bg-[var(--ac2)] px-6 py-3.5 text-base font-bold text-[var(--ac2-ink)] shadow-[0_12px_28px_-14px_rgba(0,0,0,.6)] transition-transform hover:-translate-y-0.5" href={applyHref}>
                    {t("Apply now")}<Icon name="arrow" className="size-5 rtl:-scale-x-100" />
                  </Link>
                )}
                <a className="inline-flex items-center rounded-xl border border-current/40 px-6 py-3.5 text-base font-semibold transition-colors hover:bg-white/10" href="#courses">{t("See our courses")}</a>
              </div>
            </div>

            <aside aria-label={t("Welcome")} className="rounded-2xl border border-white/20 bg-black/15 p-5 backdrop-blur-sm sm:p-6">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden="true" className={`size-2.5 rounded-full ${academy.accepting ? "bg-[var(--ac2)]" : "bg-white/50"}`} />
                {academy.accepting ? t("Admissions are open") : t("Admissions are paused right now")}
              </p>
              {stats.length > 0 && (
                <dl className="mt-4 divide-y divide-white/15">
                  {stats.map(([n, label]) => (
                    <div key={label} className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
                      <dt className="text-sm opacity-80">{label}</dt>
                      <dd className="font-display text-3xl font-semibold tabular-nums">{num(n)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </aside>
          </div>
        </section>

        {/* Courses: a plain list, one row per course, so the fee and the way in are always in the same place. */}
        <section id="courses" className="scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-6xl">
            <h2 className="font-display text-4xl font-semibold sm:text-5xl">{t("Our courses")}</h2>
            <p className="mt-2 max-w-2xl text-ink-soft">{t("Choose a course to see what it covers, then join or apply.")}</p>
            {courses.length === 0 ? (
              <p className="mt-8 rounded-2xl border border-dashed border-line bg-[#fffdf8] p-8 text-center text-ink-soft">{t("This academy has not published a course yet. Please check again soon.")}</p>
            ) : (
              <ul className="mt-8 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-[#fffdf8]">
                {courses.map((c) => {
                  const byAdmission = c.enrollment_mode === "admission";
                  return (
                    <li key={c.id} className="grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:p-6">
                      <div className="min-w-0">
                        <h3 className="font-display text-[1.6rem] font-semibold leading-snug">
                          <Link className="hover:text-[var(--ac-text)]" href={href(locale, `/courses/${academy.slug}/${c.slug}`)}>{c.title}</Link>
                        </h3>
                        {c.summary && <p className="mt-1 line-clamp-2 text-[0.95rem] leading-relaxed text-ink-soft">{c.summary}</p>}
                        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.84rem] text-ink-soft">
                          <span className="rounded-full bg-[var(--ac-tint)] px-2.5 py-0.5 font-semibold text-[var(--ac-text)]">{byAdmission ? t("By admission") : t("Open to join")}</span>
                          {c.starts_on && <span>{t("Starts {date}", { date: dateOf(c.starts_on) })}</span>}
                          {c.seats && <span>{t.n(c.seats, "{n} seat", "{n} seats")}</span>}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center sm:gap-3">
                        <p className="font-display text-xl font-semibold">{feeLabel(c, t)}</p>
                        {byAdmission ? (
                          academy.accepting
                            ? <Link className="rounded-lg bg-[var(--ac)] px-4 py-2.5 text-sm font-semibold text-[var(--ac-ink)] transition-colors hover:bg-[var(--ac-deep)]" href={`${applyHref}?course=${encodeURIComponent(c.slug)}`}>{t("Apply for this course")}</Link>
                            : <span className="text-sm font-semibold text-ink-soft">{t("Admissions paused")}</span>
                        ) : (
                          <Link className="rounded-lg border border-[var(--ac-text)] px-4 py-2.5 text-sm font-semibold text-[var(--ac-text)] transition-colors hover:bg-[var(--ac-tint)]" href={href(locale, `/courses/${academy.slug}/${c.slug}`)}>{t("View course")}</Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* About and how to join sit side by side on a wide screen. */}
        <section className="bg-[var(--ac-tint)] px-4 py-14 sm:px-6 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2">
            {academy.description && (
              <div id="about" className="scroll-mt-20">
                <h2 className="font-display text-3xl font-semibold">{t("About {academy}", { academy: academy.name })}</h2>
                <p className="mt-4 whitespace-pre-line text-[1.02rem] leading-[1.85] text-ink-soft">{academy.description}</p>
              </div>
            )}
            <div id="join" className={`scroll-mt-20 ${academy.description ? "" : "lg:col-span-2 lg:max-w-2xl"}`}>
              <h2 className="font-display text-3xl font-semibold">{t("How to join")}</h2>
              <ol className="mt-5 space-y-6">
                {([
                  [t("Create your account"), t("It takes about a minute and keeps your progress safe.")],
                  [t("Apply or enroll"), t("Pick a course. Some open straight away; others the academy confirms with you on WhatsApp.")],
                  [t("Start learning"), t("Your lessons, books, quizzes and certificates are all in one place.")],
                ] as const).map(([title, text], i) => (
                  <li key={title} className="flex gap-4">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--ac)] font-display text-base font-semibold text-[var(--ac-ink)]">{num(i + 1)}</span>
                    <div>
                      <p className="font-semibold">{title}</p>
                      <p className="mt-0.5 text-[0.95rem] leading-relaxed text-ink-soft">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {academy.accepting && <div className="mt-7"><Link className="inline-flex rounded-xl bg-[var(--ac)] px-6 py-3 font-semibold text-[var(--ac-ink)] transition-colors hover:bg-[var(--ac-deep)]" href={applyHref}>{t("Apply now")}</Link></div>}
            </div>
          </div>
        </section>

        {/* What students say: the academy's average and every review it has chosen to show, with its replies. Only students of this academy can write one. */}
        {shownReviews && (
          <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20">
            <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
              <div className="lg:sticky lg:top-24 lg:self-start">
                <h2 id="reviews-title" className="font-display text-4xl font-semibold sm:text-5xl">{t("What students say")}</h2>
                <p className="mt-2 text-ink-soft">{t("Written by students of this academy after their first week.")}</p>
                <div className="mt-6 flex items-end gap-4">
                  <p className="font-display text-6xl font-semibold leading-none tabular-nums">{averageText(shownReviews.average ?? 0)}</p>
                  <div className="pb-1">
                    <Stars value={shownReviews.average ?? 0} label={t("{n} out of 5 stars", { n: averageText(shownReviews.average ?? 0) })} className="size-5" />
                    <p className="mt-1 text-sm text-ink-soft">{t.n(shownReviews.count, "Based on {n} review", "Based on {n} reviews")}</p>
                  </div>
                </div>
                <dl className="mt-6 space-y-2">
                  {STAR_VALUES.map((s) => {
                    const n = shownReviews.stars[String(s) as "1" | "2" | "3" | "4" | "5"] ?? 0;
                    return (
                      <div key={s} className="flex items-center gap-3 text-sm">
                        <dt className="w-16 shrink-0 text-ink-soft">{t.n(s, "{n} star", "{n} stars")}</dt>
                        <dd className="flex min-w-0 flex-1 items-center gap-3">
                          <span aria-hidden="true" className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-[var(--ac)]" style={{ width: `${Math.round((n / shownReviews.count) * 100)}%` }} /></span>
                          <span className="w-8 shrink-0 text-end tabular-nums">{num(n)}</span>
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
              <ul className="divide-y divide-line border-y border-line">
                {shownReviews.items.map((r) => (
                  <li key={r.id} className="py-6">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Stars value={r.rating} label={t("{n} out of 5 stars", { n: r.rating })} />
                      <p className="text-sm text-ink-soft"><span className="font-semibold text-ink"><bdi>{r.name}</bdi></span> &middot; {fmtDate(locale, r.created_at, "short", "UTC")}</p>
                    </div>
                    <blockquote className="mt-3 whitespace-pre-line text-[1.02rem] leading-[1.8]"><bdi>{r.body}</bdi></blockquote>
                    {r.reply && (
                      <div className="mt-4 border-s-2 border-[var(--ac)] ps-4 text-[0.95rem] leading-relaxed">
                        <p className="text-sm font-semibold text-[var(--ac-text)]">{t("Reply from {academy}", { academy: academy.name })}</p>
                        <p className="mt-1 whitespace-pre-line text-ink-soft"><bdi>{r.reply}</bdi></p>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {showContact && (
          <section id="contact" className="scroll-mt-16 bg-[var(--ac-deep)] px-4 py-14 text-[var(--ac-ink)] sm:px-6 sm:py-16">
            <div className={`mx-auto grid max-w-6xl gap-8 ${enquiryOn ? "lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-start lg:gap-14" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center"}`}>
              <div>
                <h2 className="font-display text-3xl font-semibold">{t("Contact the academy")}</h2>
                <p className="mt-2 max-w-md opacity-85">{t("Questions before you apply? Write to the academy directly.")}</p>
                {where && <p className="mt-4 flex items-center gap-2 text-[0.95rem] opacity-90"><Icon name="pin" className="size-4" />{where}</p>}
                {enquiryOn && buttons.length > 0 && <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{buttons}</div>}
              </div>
              {enquiryOn ? (
                <div className="rounded-2xl bg-[#fffdf8] p-5 text-ink sm:p-7">
                  <h3 className="font-display text-2xl font-semibold">{t("Ask a question")}</h3>
                  <p className="mt-1 mb-5 text-[0.95rem] text-ink-soft">{t("Send your question here. The academy will reply by phone, WhatsApp or email.")}</p>
                  <EnquiryForm
                    slug={academy.slug} locale={locale} action={askAcademy} courses={courses.map((c) => ({ id: c.id, title: c.title }))}
                    labels={{
                      name: t("Your name"), phone: t("Phone or WhatsApp"), phoneHelp: t("Give a phone number or an email, or both, so the academy can reply."),
                      email: t("Email (optional)"), course: t("Course you are asking about (optional)"), anyCourse: t("Not about one course"),
                      message: t("Your question"), messageHelp: t("Please do not write passwords or payment details here."),
                      send: t("Send question"), sending: t("Sending..."), again: t("Ask another question"), trap: t("Leave this field empty"),
                    }}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:justify-end">{buttons}</div>
              )}
            </div>
            {socials.length > 0 && (
              <ul className="mx-auto mt-8 flex max-w-6xl flex-wrap gap-x-6 gap-y-2 border-t border-white/20 pt-6 text-[0.95rem] font-semibold">
                {socials.map(([label, url]) => (
                  <li key={label}><a className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" href={url} target="_blank" rel="noopener noreferrer nofollow">{t(label)}<Icon name="external" className="size-3.5" /></a></li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-line bg-[#fffdf8] px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 text-[0.88rem] text-ink-soft sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-ink"><bdi>{academy.name}</bdi></p>
            <p className="mt-0.5">© {new Date().getFullYear()} <bdi>{academy.name}</bdi>. {t("All rights reserved.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <ul aria-label={t("Choose a language")} className="flex items-center gap-4">
              {locales.map((l) => (
                <li key={l}><Link href={href(l, `/a/${academy.slug}`)} hrefLang={htmlLangOf(l)} lang={htmlLangOf(l)} aria-current={l === locale ? "true" : undefined} className={l === locale ? "font-bold text-[var(--ac-text)]" : "hover:text-[var(--ac-text)]"}>{LANG_LABEL[l]}</Link></li>
              ))}
            </ul>
            {academy.show_brand && <Link href={href(locale)} className="font-semibold hover:text-[var(--ac-text)]">{t("Powered by Ilm Academy")}</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
}
