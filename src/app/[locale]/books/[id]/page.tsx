import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT, msg } from "@/lib/i18n/t";
import { alternatesFor } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { idSchema } from "@/modules/catalog/schemas";
import { createPublicClient } from "@/lib/supabase/public";
import { getBook, nameFor } from "@/modules/library/queries";
import { coverPublicUrl } from "@/modules/library/urls";
import { Breadcrumbs, type Crumb } from "@/components/breadcrumbs";
import { ReadAction } from "@/components/read-action";
import { JsonLd } from "@/components/json-ld";

export const revalidate = 300;

const LICENSE_LABEL: Record<string, string> = {
  original_work: msg("Original work"), explicit_permission: msg("Used with the copyright holder's permission"), public_domain: msg("Public domain"),
  open_license: msg("Open licence"), commercial_license: msg("Commercially licensed"), unknown: msg("Licence on file"),
};

const load = (id: string) => (idSchema.safeParse(id).success ? getBook(createPublicClient(), id) : Promise.resolve(null));
const titleOf = (b: { title: string; title_ur: string | null; title_ar: string | null }, locale: string) =>
  (locale === "ur-pk" ? b.title_ur : locale === "ar" ? b.title_ar : null) || b.title;

export async function generateMetadata({ params }: PageProps<"/[locale]/books/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale)) return {};
  const t = getT(locale);
  const book = await load(id);
  if (!book) return { title: t("Not found"), robots: { index: false } };
  const title = titleOf(book, locale);
  const description = (book.description ?? (book.author ? t("{title} by {author}. Details, edition and licence information.", { title, author: book.author }) : t("{title}. Details, edition and licence information.", { title }))).slice(0, 160);
  const cover = coverPublicUrl(book.cover_path, book.updated_at);
  const path = href(locale, `/books/${book.id}`);
  return {
    title: book.author ? t("{title} by {author}", { title, author: book.author }) : title,
    description,
    alternates: alternatesFor(locale, `/books/${book.id}`),
    openGraph: { type: "book", title, description, url: absoluteUrl(path), ...(cover ? { images: [{ url: cover }] } : {}) },
  };
}

export default async function BookPage({ params }: PageProps<"/[locale]/books/[id]">) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const stop = locale === "ur-pk" ? "\u06d4" : ".";
  const book = await load(id);
  if (!book) notFound();
  const title = titleOf(book, locale);
  const cover = coverPublicUrl(book.cover_path, book.updated_at);
  const crumbs: Crumb[] = [{ label: t("Home"), path: href(locale) }, { label: t("Library"), path: href(locale, "/library") }];
  if (book.board) {
    const bp = `/library/${book.board.slug}`;
    crumbs.push({ label: nameFor(book.board, locale), path: href(locale, bp) });
    if (book.level) {
      const lp = `${bp}/${book.level.slug}`;
      crumbs.push({ label: nameFor(book.level, locale), path: href(locale, lp) });
      if (book.subject) crumbs.push({ label: nameFor(book.subject, locale), path: href(locale, `${lp}/${book.subject.slug}`) });
    }
  }
  crumbs.push({ label: title, path: href(locale, `/books/${book.id}`) });

  const facts: [string, string | number | null][] = [
    [t("Author"), book.author], [t("Publisher"), book.publisher], [t("Edition"), book.edition],
    [t("Language"), book.language], [t("Year"), book.publication_year], [t("Type"), book.kind],
  ];

  return (
    <main className="mx-auto max-w-5xl px-5 py-12">
      <Breadcrumbs crumbs={crumbs} />
      <div className="mt-6 grid gap-8 md:grid-cols-[220px_1fr]">
        <div>
          {cover
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={cover} alt={t("Cover of {title}", { title })} width={220} height={300} className="w-full max-w-[220px] rounded-[14px] border border-line object-cover shadow-sm" />
            : <div aria-hidden="true" className="flex aspect-[3/4] w-full max-w-[220px] items-center justify-center rounded-[14px] border border-line bg-surface text-5xl font-bold text-primary">{title.slice(0, 1)}</div>}
        </div>
        <div>
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{title}</h1>
          {book.author && <p className="mt-2 text-lg text-muted">{book.author}</p>}
          {book.description && <p className="mt-6 whitespace-pre-line">{book.description}</p>}
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {facts.filter(([, v]) => v).map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>))}
            <dt className="text-muted">{t("Access")}</dt><dd>{book.access_tier === "free" ? t("Free") : book.access_tier === "premium" ? t("Premium") : book.access_tier === "academy" ? t("Academy members") : book.access_tier}</dd>
          </dl>
          {book.info && (
            <ReadAction resourceId={book.id} accessTier={book.access_tier} allowOnlineView={book.info.allow_online_view} readHref={href(locale, `/books/${book.id}/read`)} pricingHref={href(locale, "/pricing")}
              labels={{ read: t("Read online"), academy: t("Academy members"), premium: t("Premium"), plans: t("See plans") }} />
          )}
          {book.official_source_url && !(book.has_file && book.info?.allow_online_view) && (
            <p className="mt-6">
              <a className="btn btn-primary" href={book.official_source_url} target="_blank" rel="noopener noreferrer nofollow">{t("Read on official website")}</a>
              <span className="mt-2 block text-xs text-muted">{t("Opens the publisher's own site in a new tab.")}</span>
            </p>
          )}
          {book.info && (
            <section className="mt-8 rounded-[14px] border border-line bg-surface p-4 text-sm">
              <h2 className="font-semibold">{t("Licence")}</h2>
              <p className="mt-1 text-muted">{t(LICENSE_LABEL[book.info.license_type] ?? "Licence on file")}{stop}{book.info.attribution_text ? ` ${book.info.attribution_text}` : ""}</p>
              <p className="mt-1 text-muted">
                {book.info.allow_online_view ? t("Online reading is permitted.") : t("Online reading is not permitted.")}{" "}
                {book.info.allow_download ? t("Downloading is permitted.") : t("Downloading is not permitted.")}
              </p>
            </section>
          )}
        </div>
      </div>
      <JsonLd data={{
        "@context": "https://schema.org", "@type": "Book", name: title, url: absoluteUrl(href(locale, `/books/${book.id}`)),
        ...(book.author ? { author: { "@type": "Person", name: book.author } } : {}),
        ...(book.publisher ? { publisher: { "@type": "Organization", name: book.publisher } } : {}),
        ...(book.language ? { inLanguage: book.language } : {}),
        ...(book.publication_year ? { datePublished: String(book.publication_year) } : {}),
        ...(book.edition ? { bookEdition: book.edition } : {}),
        ...(book.description ? { description: book.description } : {}),
        ...(cover ? { image: cover } : {}),
        isAccessibleForFree: book.access_tier === "free",
      }} />
    </main>
  );
}
