import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { dirOf, href, isLocale } from "@/lib/i18n/config";
import { downloadAction } from "@/modules/library/read-action";
import { getT } from "@/lib/i18n/t";
import { idSchema } from "@/modules/catalog/schemas";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { getSessionUser } from "@/lib/auth/session";
import { getProtectedFileUrl } from "@/modules/library/file-access";
import { linksReady } from "@/modules/library/external";
import { PdfReader } from "@/components/pdf-reader-lazy";
import { ExternalReader } from "@/components/external-reader";

// Per-user and short-lived: never cached, never indexed.
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/books/[id]/read">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getT(locale)("Read") : "Read", robots: { index: false, follow: false } };
}

export default async function ReadPage({ params }: PageProps<"/[locale]/books/[id]/read">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success) notFound();
  const t = getT(locale);
  const { supabase, user } = await getSessionUser();
  const back = href(locale, `/books/${id}`);

  // Migration 48 adds the flag that says the file is a web link; before it is run the column does not exist and must not be asked for.
  const withLinks = await linksReady(supabase);
  const { data: row } = await supabase.from("resources").select(`title, title_ur, title_ar, storage_path, access_tier${withLinks ? ", has_external_file" : ""}`).eq("id", id).eq("status", "published").maybeSingle();
  if (!row) notFound();
  const book = row as unknown as { title: string; title_ur: string | null; title_ar: string | null; storage_path: string | null; access_tier: string; has_external_file?: boolean };
  const title = (locale === "ur-pk" ? book.title_ur : locale === "ar" ? book.title_ar : null) || book.title;
  const isLink = !book.storage_path && book.has_external_file === true;

  // A stored file must be a PDF to open in the reader; a web link opens on its own site and is judged by the link rules instead.
  if (!isLink && !book.storage_path?.toLowerCase().endsWith(".pdf")) {
    return <Notice title={title} back={back} backLabel={t("Back to book details")}><p>{t("This resource cannot be read in the browser.")}</p></Notice>;
  }
  // No sign-in is asked up front: the database decides, and it lets a visitor view a free book. Only when it says no
  // to someone who is not signed in do we offer sign-in, because an account may be what the book needs.
  const file = await getProtectedFileUrl(supabase, id, "view");
  if (!file.ok && !user && file.reason === "denied") {
    return (
      <Notice title={title} back={back} backLabel={t("Back to book details")}>
        <p>{t("Sign in to read this book online. Some titles need a premium plan or an academy membership.")}</p>
        <p className="mt-4 flex gap-3">
          <Link className="btn btn-primary" href={loginUrl(locale, href(locale, `/books/${id}/read`))}>{t("Sign in")}</Link>
          <Link className="btn btn-ghost" href={signupUrl(locale, href(locale, `/books/${id}/read`))}>{t("Create account")}</Link>
        </p>
      </Notice>
    );
  }
  if (!file.ok) {
    return (
      <Notice title={title} back={back} backLabel={t("Back to book details")}>
        <p>{file.reason === "denied"
          ? t("You do not have access to read this book online. It may need a premium plan or an academy membership.")
          : t("The file is not available right now. Please try again later.")}</p>
      </Notice>
    );
  }

  // Offer a download from the reader exactly when the book page would (same rule): downloading is on for the book and, for
  // titles that are not free, this reader's access covers it. The download page still does the real check.
  const { data: info } = await supabase.rpc("public_resource_info", { p_resource: id });
  const allowDownload = (info as { allow_download: boolean }[] | null)?.[0]?.allow_download === true;
  let canDownload: boolean | null = null;
  if (allowDownload && book.access_tier !== "free" && user) {
    canDownload = (await supabase.rpc("can_access_resource", { p_resource: id, p_purpose: "download" })).data === true;
  }
  const download = downloadAction({ accessTier: book.access_tier, hasFile: true, allowDownload, canDownload }) === "download";

  if (file.kind === "link") {
    // Only offer Download when the site gives a direct way to save the file; the download page redirects there.
    return (
      <ExternalReader
        title={title} link={file.link} back={back} backLabel={t("Back to book details")} t={t}
        downloadHref={download && file.link.downloadUrl ? href(locale, `/books/${id}/download`) : undefined}
      />
    );
  }

  return (
    <main>
      <PdfReader
        url={file.url} title={title} backHref={back} backLabel={t("Back to book details")} rtl={dirOf(locale) === "rtl"}
        downloadHref={download ? href(locale, `/books/${id}/download`) : undefined}
        labels={{
          loading: t("Loading the book..."), expired: t("This reading link has expired. Reload the page to continue."), failed: t("The book could not be loaded. Please reload the page."),
          pages: t("{n} pages"), page: t("Page {n}"), pageOf: t("of {n}"), goToPage: t("Go to page"), prev: t("Previous page"), next: t("Next page"),
          zoomIn: t("Zoom in"), zoomOut: t("Zoom out"), fit: t("Fit to screen"), thumbnails: t("Page thumbnails"), display: t("Display options"),
          layout: t("Page layout"), scroll: t("Continuous scroll"), single: t("Single page"), theme: t("Reading theme"), light: t("Light"), sepia: t("Sepia"), night: t("Night"),
          fullscreen: t("Full screen"), exitFullscreen: t("Exit full screen"), download: t("Download"),
        }}
      />
    </main>
  );
}

function Notice({ title, back, backLabel, children }: { title: string; back: string; backLabel: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <p className="text-sm"><Link className="text-ink-soft underline" href={back}>{backLabel}</Link></p>
      <h1 className="mb-4 mt-2 font-display text-2xl font-semibold">{title}</h1>
      <div className="rounded-xl border border-line p-6 text-ink-soft">{children}</div>
    </main>
  );
}
