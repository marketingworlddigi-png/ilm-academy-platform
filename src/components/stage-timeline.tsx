import Link from "next/link";
import { href, type Locale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { Arrow, rich } from "@/lib/i18n/rich";
import { STAGES } from "@/content/site-pages";

const EYEBROW = "text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep";

/**
 * The four stages of the eight years: a sticky introduction beside a vertical timeline with a node per stage, what it covers and what the
 * student can do by the end of it. A full-width band (its own borders and background), so place it between sections. It links to the
 * Darse Nizami page for the long version, so do not put it on that page.
 */
export function StageTimeline({ locale }: { locale: Locale }) {
  const t = getT(locale);
  return (
    <section className="border-y border-line bg-sheet/70">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[22rem_1fr]">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <p className={EYEBROW}>{t("The Darse Nizami")}</p>
          <h2 className="m-wipe mt-2 text-4xl sm:text-5xl">{rich(t("Four stages, *one journey.*"), "text-primary")}</h2>
          <p className="mt-4 leading-relaxed text-muted">{t("The Darse Nizami moves from the language to the tools of reasoning, then to the sources, then to the great texts. Each stage ends with something you can do.")}</p>
          <Link href={href(locale, "/darse-nizami")} className="mt-6 inline-block text-sm font-semibold text-primary hover:underline">{t("Read the Darse Nizami roadmap")} <Arrow /></Link>
        </div>
        <ol className="relative">
          <span aria-hidden="true" className="m-draw-y absolute inset-y-4 start-[1.65rem] w-px bg-gradient-to-b from-gold via-gold-deep/50 to-transparent" />
          {STAGES.map((s) => (
            <li key={s.n} className="relative flex gap-6 pb-12 last:pb-0">
              <span aria-hidden="true" className="m-node font-display relative z-10 grid h-[3.3rem] w-[3.3rem] shrink-0 place-items-center rounded-full border border-gold bg-primary-dark text-xl text-gold shadow-[0_0_0_6px_var(--surface)]">{s.n}</span>
              <div className="m-unveil min-w-0 pt-1">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <p className={EYEBROW}>{t(s.years)}</p>
                  {locale === "en-pk" && <span lang="ur" dir="rtl" className="urdu text-2xl font-bold text-primary-dark">{s.ur}</span>}
                </div>
                <h3 className="font-display mt-1 text-3xl">{t(s.title)}</h3>
                <p className="mt-2 max-w-xl leading-relaxed text-muted">{t(s.summary)}</p>
                <p className="mt-4 max-w-xl border-s-2 border-gold ps-4 text-sm leading-relaxed text-ink/85"><span className="block text-xs font-semibold uppercase tracking-[0.18em] text-gold-deep">{t("By the end of the stage")}</span>{t(s.milestone)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
