import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { GuideClip } from "@/components/dash/guide-clip";
import { Page, PageHead, Panel } from "@/components/dash/ui";
import { requireAcademyAccess } from "@/modules/academy-platform/data";
import { GUIDE_GROUPS, GUIDE_TOPICS } from "@/modules/academy-platform/guide-content";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "How to use your dashboard", robots: { index: false, follow: false } };

export default async function GuidePage({ params }: PageProps<"/[locale]/academy/[slug]/guide">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  // Every signed-in member of the academy may read the guide; it holds no academy data.
  await requireAcademyAccess(locale, slug);
  const open = (path: string) => href(locale, `/academy/${slug}${path}`);

  return (
    <Page>
      <PageHead kicker="How to use" title="How to use your dashboard"
        intro="A short clip for each option, showing the buttons and fields in the order you use them. Press a step to read it, or Pause to take your time. The people, amounts and dates in the clips are made up, so nothing here is your academy's own information." />

      <Panel title="Jump to an option" className="mb-10">
        <nav aria-label="Jump to an option" className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDE_GROUPS.map((g) => (
            <div key={g}>
              <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">{g}</p>
              <ul className="mt-1.5 space-y-1">
                {GUIDE_TOPICS.filter((t) => t.group === g).map((t) => (
                  <li key={t.id}><a href={`#${t.id}`} className="text-[0.92rem] font-medium text-primary-dark underline-offset-4 hover:underline">{t.title}</a></li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </Panel>

      <div className="space-y-14">
        {GUIDE_GROUPS.map((g) => (
          <div key={g}>
            <h2 className="mb-6 border-b border-line pb-2 font-display text-[1.7rem] leading-tight text-primary-dark">{g}</h2>
            <div className="space-y-12">
              {GUIDE_TOPICS.filter((t) => t.group === g).map((t) => (
                <section key={t.id} id={t.id} className="scroll-mt-20">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
                    <div className="min-w-0 max-w-2xl">
                      <p className="text-[0.74rem] font-bold uppercase tracking-[0.16em] text-gold-deep">{t.where}</p>
                      <h3 className="font-display text-[1.4rem] leading-tight text-primary-dark">{t.title}</h3>
                      <p className="mt-1 text-[0.94rem] leading-relaxed text-ink-soft">{t.what}</p>
                    </div>
                    <Link href={open(t.path)} className="btn btn-ghost inline-flex items-center gap-2 !px-3 !py-1.5 text-[0.85rem]">Open this page</Link>
                  </div>
                  <GuideClip clip={t.clip} label={t.title} />
                </section>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Page>
  );
}
