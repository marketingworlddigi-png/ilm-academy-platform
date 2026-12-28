import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/json-ld";
import { PageHero } from "@/components/page-hero";
import { Button } from "@/components/ui";
import { ENROLL_HREF, ENROLL_LABEL, UPDATED, UPDATED_LABEL, TRIAL_HREF, contact } from "@/content/academy/brand";
import { academyFaqLd } from "@/lib/academy-schema";
import type { PhotoKey } from "@/content/banners";
import { PageBackdrop } from "./page-photo";

// Small pieces the academy pages share. Server components only: nothing here needs the browser.

export type Crumb = { label: string; path: string };

/** The dark page header: breadcrumbs, a short label, the title and the one-paragraph answer that assistants and snippets quote. */
export function Top({ crumbs, eyebrow, title, answer, native, photo, children }: { crumbs: Crumb[]; eyebrow: string; title: ReactNode; answer?: ReactNode; native?: string; photo?: { photo: PhotoKey; pos: string }; children?: ReactNode }) {
  const here = crumbs[crumbs.length - 1]?.path ?? "/";
  return (
    <PageHero crumbs={[{ label: "Home", path: "/" }, ...crumbs]} eyebrow={eyebrow} title={title} blurb={answer} native={native} nativeLang="ar" backdrop={<PageBackdrop path={here} photo={photo} />}>
      {children}
    </PageHero>
  );
}

export const Wrap = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`mx-auto max-w-6xl px-5 ${className}`}>{children}</div>
);

/** A page section with even vertical rhythm. tone="sheet" sits on the lighter paper colour, "dark" on the lapis band. */
export function Section({ children, tone = "plain", id, className = "" }: { children: ReactNode; tone?: "plain" | "sheet" | "dark"; id?: string; className?: string }) {
  const bg = tone === "dark" ? "khatam text-white" : tone === "sheet" ? "bg-sheet border-y border-line" : "";
  return (
    <section id={id} className={`${bg} py-14 sm:py-20 ${className}`}>
      <Wrap>{children}</Wrap>
    </section>
  );
}

export function H2({ children, id, light }: { children: ReactNode; id?: string; light?: boolean }) {
  return <h2 id={id} className={`text-3xl leading-tight sm:text-4xl ${light ? "text-white" : "text-primary-dark"}`}>{children}</h2>;
}

export const Lead = ({ children, light }: { children: ReactNode; light?: boolean }) => (
  <p className={`mt-4 max-w-2xl text-lg leading-relaxed ${light ? "text-white/75" : "text-muted"}`}>{children}</p>
);

/** The words that say when the page was last changed. A span, so it can sit inside the caller's own paragraph. Search and answer engines read the same date in the markup. */
export function Updated({ className = "" }: { className?: string }) {
  return (
    <span className={`text-sm text-muted ${className}`}>
      Last updated <time dateTime={UPDATED}>{UPDATED_LABEL}</time>
    </span>
  );
}

function Tick() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-[0.3rem] h-4 w-4 shrink-0 text-gold-deep" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  );
}

/** A plain list with a small tick, for what a lesson covers, what is included and so on. */
export function Ticks({ items, light, className = "" }: { items: ReactNode[]; light?: boolean; className?: string }) {
  return (
    <ul className={`space-y-2.5 ${className}`}>
      {items.map((it, i) => (
        <li key={i} className={`flex gap-3 leading-relaxed ${light ? "text-white/85" : "text-ink"}`}>
          <Tick />
          <span>{it}</span>
        </li>
      ))}
    </ul>
  );
}

/** Questions and answers as native disclosure elements, plus FAQPage markup that repeats exactly the visible text. `cards` sets each one in its own numbered card (used on the home page). */
export function FaqList({ items, schema = true, className = "", variant = "plain" }: { items: { q: string; a: string }[]; schema?: boolean; className?: string; variant?: "plain" | "cards" }) {
  if (variant === "cards") {
    return (
      <>
        <div className={`space-y-3 ${className}`}>
          {items.map((f, i) => (
            <details key={f.q} className="group rounded-2xl bg-white shadow-sm ring-1 ring-line transition-shadow duration-200 hover:shadow-md open:shadow-lg open:ring-2 open:ring-gold">
              <summary className="flex cursor-pointer list-none items-center gap-3.5 px-4 py-4 text-left [&::-webkit-details-marker]:hidden sm:gap-4 sm:px-5">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 font-display text-lg text-primary transition-colors duration-200 group-open:bg-gold group-open:text-ink">{i + 1}</span>
                <span className="flex-1 text-[1.05rem] font-semibold leading-snug text-primary-dark sm:text-lg">{f.q}</span>
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-gold-deep transition-all duration-200 group-open:rotate-45 group-open:border-gold group-open:bg-gold/15">
                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M10 3v14M3 10h14" /></svg>
                </span>
              </summary>
              <p className="px-4 pb-5 leading-relaxed text-ink sm:ps-[4.5rem] sm:pe-8">{f.a}</p>
            </details>
          ))}
        </div>
        {schema && items.length > 0 && <JsonLd data={academyFaqLd(items)} />}
      </>
    );
  }
  return (
    <>
      <div className={`divide-y divide-line border-y border-line ${className}`}>
        {items.map((f) => (
          <details key={f.q} className="group py-1">
            <summary className="flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-left text-lg font-semibold text-primary-dark [&::-webkit-details-marker]:hidden">
              <span>{f.q}</span>
              <svg aria-hidden="true" viewBox="0 0 20 20" className="mt-1.5 h-4 w-4 shrink-0 text-gold-deep transition-transform duration-200 group-open:rotate-45" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M10 3v14M3 10h14" />
              </svg>
            </summary>
            <p className="pb-5 pr-8 leading-relaxed text-ink">{f.a}</p>
          </details>
        ))}
      </div>
      {schema && items.length > 0 && <JsonLd data={academyFaqLd(items)} />}
    </>
  );
}

/** The email and WhatsApp the academy has set. Both are empty until the owner sets them, and then nothing is shown, not a placeholder. */
export function ContactLines({ light, className = "" }: { light?: boolean; className?: string }) {
  const c = contact();
  if (!c.email && !c.whatsapp) return null;
  const link = light ? "text-gold underline underline-offset-4" : "text-primary underline underline-offset-4";
  return (
    <ul className={`space-y-1 ${className}`}>
      {c.email && <li>Email: <a className={link} href={`mailto:${c.email}`}>{c.email}</a></li>}
      {c.whatsapp && <li>WhatsApp: <a className={link} href={c.whatsapp.href} rel="noopener">message us</a></li>}
    </ul>
  );
}

/**
 * The "Enroll now" button, next to the gold trial button. The trial is the first choice for a family that is unsure, so this one is
 * quieter: an outline on the dark bands (tone "dark"), a solid teal button on the light ones (tone "light").
 */
export function EnrollLink({ tone = "dark", href = ENROLL_HREF, label = ENROLL_LABEL, className = "" }: { tone?: "dark" | "light"; href?: string; label?: string; className?: string }) {
  const look = tone === "dark"
    ? "border border-white/45 text-white hover:border-gold hover:text-gold"
    : "bg-primary-dark text-white shadow-sm hover:bg-ink";
  return (
    <Link href={href} className={`inline-flex items-center justify-center rounded-[10px] px-6 py-3 text-base font-semibold transition-colors ${look} ${className}`}>
      {label}
    </Link>
  );
}

/** The closing band of a page: one clear next step. */
export function TrialBand({ title = "Try a lesson before you decide anything", text = "Book one free 30-minute lesson. Tell us who is learning, their age and what time suits you, and we reply with a time to meet a teacher. No card needed.", href = TRIAL_HREF, enrollHref = ENROLL_HREF, className = "" }: { title?: string; text?: string; href?: string; enrollHref?: string; className?: string }) {
  return (
    <section className={`khatam text-white ${className}`} aria-labelledby="trial-band-title">
      <Wrap className="py-16 sm:py-20">
        <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 id="trial-band-title" className="text-4xl leading-tight sm:text-5xl">{title}</h2>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-white/75">{text}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-stretch">
            <Button href={href} variant="gold" size="lg">Book a free trial class</Button>
            <EnrollLink href={enrollHref} />
          </div>
          <p className="text-sm text-white/65 lg:col-start-2">Not ready yet? <Link href="/fees" className="font-semibold text-gold underline underline-offset-4">See the fees</Link>.</p>
        </div>
      </Wrap>
    </section>
  );
}

/** A heading with a short label above it, for sections on the light background. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{children}</p>;
}

/** The heading block of a home-page section: a pill label, a larger title, a short colour rule and an optional lead. */
export function SectionHead({ eyebrow, title, lead, align = "left", light = false, id, className = "" }: {
  eyebrow: string; title: ReactNode; lead?: ReactNode; align?: "left" | "center"; light?: boolean; id?: string; className?: string;
}) {
  const center = align === "center";
  return (
    <div className={`max-w-2xl ${center ? "mx-auto text-center" : ""} ${className}`}>
      <p className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] ${light ? "bg-white/10 text-gold ring-1 ring-white/20" : "bg-gold/15 text-gold-deep ring-1 ring-gold/35"}`}>
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-gold" />
        {eyebrow}
      </p>
      <h2 id={id} className={`mt-4 text-balance text-3xl leading-[1.08] sm:text-4xl lg:text-[2.7rem] ${light ? "text-white" : "text-primary-dark"}`}>{title}</h2>
      <span aria-hidden="true" className={`mt-5 block h-1 w-16 rounded-full bg-gradient-to-r from-gold to-vermilion ${center ? "mx-auto" : ""}`} />
      {lead && <p className={`mt-5 text-lg leading-relaxed ${light ? "text-white/75" : "text-muted"}`}>{lead}</p>}
    </div>
  );
}
