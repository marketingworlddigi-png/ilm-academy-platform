import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { fmtDate } from "@/lib/i18n/format";
import { requireUser } from "@/lib/auth/session";
import { Badge, Card, EmptyState } from "@/components/ui";
import { FilterTabs } from "@/components/dash/filter-tabs";
import { getMyLibrary, libraryUrls } from "@/modules/academy-platform/library";
import { KIND_MSG, LIBRARY_KINDS, fmtBytes, isKind, linkSite, typeMsg } from "@/modules/academy-platform/library-labels";
import { getMyAcademies } from "@/modules/academy-platform/student";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/learn/library">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("My library"), robots: { index: false, follow: false } };
}

const TZ = "Asia/Karachi";

export default async function MyLibraryPage({ params, searchParams }: PageProps<"/[locale]/learn/library">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { user } = await requireUser(locale);
  const sp = await searchParams;
  const asked = typeof sp.kind === "string" ? sp.kind : "";
  const day = (iso: string) => fmtDate(locale, iso, "short", TZ);

  const academies = await getMyAcademies(user.id);
  const loaded = await Promise.all(academies.map(async (a) => ({ a, rows: await getMyLibrary(a.id) })));
  // A null list means the database update has not been applied; such an academy is left out rather than shown a broken page.
  const ready = loaded.flatMap((x) => (x.rows === null ? [] : [{ a: x.a, rows: x.rows }]));
  const urls = await libraryUrls(ready.flatMap((x) => x.rows.map((r) => r.file_path)));  const several = ready.length > 1;
  const here = href(locale, "/learn/library");

  return (
    <main>
      <section className="khatam page-hero text-white">
        <div className="mx-auto max-w-4xl px-5 py-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-widest text-gold">{t("Learn")}</p>
          <h1 className="mt-1 text-3xl font-bold leading-tight sm:text-4xl">{t("My library")}</h1>
          <p className="mt-2 max-w-2xl text-white/75">{t("Books, notes and worksheets your teachers have shared with you.")}</p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-10 px-5 py-8 sm:py-10">
        <p className="text-sm"><Link className="text-ink-soft underline" href={href(locale, "/learn")}>{t("My learning")}</Link></p>

        {academies.length === 0 ? (
          <EmptyState title={t("You have not joined an academy yet")}>{t("Once you join an academy, the books and notes your teachers share will appear here.")}</EmptyState>
        ) : ready.length === 0 ? (
          <EmptyState title={t("The library is not ready yet")}>{t("The platform is being updated. Please check back soon.")}</EmptyState>
        ) : (
          ready.map(({ a, rows }) => {
            // Only the kinds this academy actually has become filters, so nobody clicks a tab that leads nowhere.
            const present = LIBRARY_KINDS.filter((k) => rows.some((r) => r.kind === k));
            const kind = isKind(asked) && present.includes(asked) ? asked : "";
            const shown = kind ? rows.filter((r) => r.kind === kind) : rows;
            const tabs = [
              { key: "", label: t("All"), count: rows.length, href: here },
              ...present.map((k) => ({ key: k, label: t(KIND_MSG[k]), count: rows.filter((r) => r.kind === k).length, href: `${here}?kind=${k}` })),
            ];
            return (
              <section key={a.id} aria-labelledby={`lib-${a.id}`} className="space-y-4">
                <h2 id={`lib-${a.id}`} className={several ? "text-2xl font-bold" : "sr-only"}><bdi>{a.name}</bdi></h2>

                {rows.length === 0 ? (
                  <EmptyState title={t("Nothing has been shared yet")}>{t("When your teachers add books, notes or worksheets, they will appear here.")}</EmptyState>
                ) : (
                  <>
                    {present.length > 1 && <FilterTabs tabs={tabs} active={kind} label={t("Show only")} />}
                    <Card className="overflow-hidden">
                      <ul className="divide-y divide-line">
                        {shown.map((r) => {
                          // A web link opens on its own site in a new tab. It is never framed here: the address was typed by the academy's
                          // staff, so this site does not put an unknown page inside its own.
                          const isLink = !!r.external_url;
                          const url = isLink ? r.external_url : r.file_path ? urls[r.file_path] : undefined;
                          return (
                            <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 p-4 sm:p-5">
                              <div className="min-w-0 flex-1 basis-64">
                                <p className="font-semibold"><bdi>{r.title}</bdi></p>
                                {r.description && <p className="mt-1 whitespace-pre-line text-sm"><bdi>{r.description}</bdi></p>}
                                <p className="mt-1 text-sm text-ink-soft">
                                  {isLink
                                    ? <bdi>{t("Link on {site}", { site: linkSite(r.external_url!) })}</bdi>
                                    : <>{t(typeMsg(r.mime_type ?? ""))} &middot; <span dir="ltr" className="tabular-nums">{fmtBytes(r.size_bytes)}</span></>}
                                  {" "}&middot;{" "}
                                  {r.course_title ? <bdi>{t("For students of {course}", { course: r.course_title })}</bdi> : t("For every student")} &middot; {t("Added {date}", { date: day(r.created_at) })}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <Badge tone={r.kind === "book" ? "green" : "neutral"}>{t(KIND_MSG[r.kind])}</Badge>
                                {url && (
                                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label={t("Open {title}", { title: r.title })}
                                    className="btn btn-ghost">{t("Open")}</a>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </Card>
                  </>
                )}
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
