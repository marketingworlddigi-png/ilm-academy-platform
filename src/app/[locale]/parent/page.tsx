import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState } from "@/components/ui";
import { Flash, flashFrom } from "@/components/admin/ui";
import { getMyChildren } from "@/modules/academy-platform/parents";
import { RELATION_MSG } from "@/modules/academy-platform/parent-labels";
import { claimParentCode } from "../academy-parents-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/parent">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Follow your child"), robots: { index: false, follow: false } };
}

/** A parent's home: enter the code the academy gave, and see the children already linked. */
export default async function ParentHomePage({ params, searchParams }: PageProps<"/[locale]/parent">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  await requireUser(locale);
  const { error, notice } = flashFrom(await searchParams);
  const children = await getMyChildren();

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Parent view")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("Follow your child")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("See your child's attendance, fees and report cards. You can look, but you cannot change anything.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <Flash error={error} notice={notice} t={t} />

        {children === null ? (
          <EmptyState title={t("The parent view is not available yet")}>{t("It is still being set up. Please try again soon.")}</EmptyState>
        ) : (
          <>
            <section aria-labelledby="code-h">
              <h2 id="code-h" className="text-2xl font-bold">{t("Enter the code from the academy")}</h2>
              <Card className="mt-4 p-4 sm:p-5">
                <form action={claimParentCode} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="locale" value={locale} />
                  <div className="min-w-0 flex-1 basis-56">
                    <label className="label" htmlFor="parent-code">{t("Code")}</label>
                    <input className="field font-mono text-lg uppercase tracking-[0.18em]" id="parent-code" name="code" required minLength={8} maxLength={10}
                      autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text" dir="ltr" placeholder="ABCD-2345" />
                  </div>
                  <button className="btn btn-primary" type="submit">{t("Link my child")}</button>
                </form>
                <p className="mt-3 text-sm text-ink-soft">{t("The academy gives you a code of 8 letters and numbers. It works once.")}</p>
              </Card>
            </section>

            <section aria-labelledby="kids-h">
              <h2 id="kids-h" className="text-2xl font-bold">{t("Your children")}</h2>
              {children.length === 0 ? (
                <div className="mt-4">
                  <EmptyState title={t("No child linked yet")}>{t("When an academy gives you a code, enter it above and your child appears here.")}</EmptyState>
                </div>
              ) : (
                <Card className="mt-4 overflow-hidden">
                  <ul className="divide-y divide-line">
                    {children.map((c) => (
                      <li key={c.link_id}>
                        <Link href={href(locale, `/parent/${c.link_id}`)} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 hover:bg-paper-2 sm:p-5">
                          <span className="min-w-0 flex-1 basis-56">
                            <span className="block text-lg font-semibold"><bdi>{c.student_name}</bdi></span>
                            <span className="block text-sm text-ink-soft"><bdi>{c.academy_name}</bdi></span>
                            {!c.available && <span className="mt-1 block text-sm text-ink-soft">{t("Nothing to show right now. Please contact {academy}.", { academy: c.academy_name })}</span>}
                          </span>
                          <Badge tone="neutral">{t(RELATION_MSG[c.relation])}</Badge>
                          <span className="font-semibold text-primary">{t("Open")}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
