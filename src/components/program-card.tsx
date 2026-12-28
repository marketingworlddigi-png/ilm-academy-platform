import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import type { Program } from "@/content/programs";
import { ProgramThumb } from "./program-thumb";

/**
 * A course-topic card: the poster on top, then the title, a short line, the duration and class length, and a pill button.
 * The whole card is one link (the title carries it), so a tap anywhere opens the topic.
 */
export function ProgramCard({ p, locale, eager = false }: { p: Program; locale: Locale; eager?: boolean }) {
  const t = getT(locale);
  const name = t(p.name);
  // The name in the other script, set beside the title: Urdu for English and Arabic readers, English for Urdu readers.
  const urdu = locale !== "ur-pk";
  const other = urdu ? getT("ur-pk")(p.name) : p.name;
  return (
    <article className="pcard group relative flex h-full flex-col overflow-hidden rounded-[14px] border border-line bg-sheet text-ink">
      <ProgramThumb p={p} name={name} tag={t("Course")} eager={eager} />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-display text-[1.5rem] leading-tight">
          <Link href={href(locale, `/programs/${p.slug}`)} className="outline-offset-4 after:absolute after:inset-0 after:content-['']">{name}</Link>
          {other !== name && (
            <span aria-hidden="true" lang={urdu ? "ur" : "en"} dir={urdu ? "rtl" : "ltr"}
              className={`ms-auto ${urdu ? "urdu text-[1.3rem] leading-[1.6] text-gold-deep" : "text-base text-muted"}`}>{other}</span>
          )}
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{t(p.blurb)}</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 border-t border-line pt-4 text-sm">
          <dt className="text-muted">{t("Duration")}</dt>
          <dd className="font-semibold text-ink">{t(p.duration)}</dd>
          <dt className="text-muted">{t("Class length")}</dt>
          <dd className="font-semibold text-ink">{t(p.session)}</dd>
        </dl>
        <span aria-hidden="true" className="pcard-btn mt-5 inline-flex w-fit items-center gap-2.5 rounded-full bg-primary-dark py-2 ps-5 pe-2 text-sm font-semibold text-white">
          {t("View course")}
          <span className="pcard-btn-dot grid h-7 w-7 place-items-center rounded-full bg-gold text-ink">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100"><path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" /></svg>
          </span>
        </span>
      </div>
    </article>
  );
}
