import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { idSchema } from "@/modules/catalog/schemas";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { getSessionUser } from "@/lib/auth/session";
import { getProtectedFileUrl } from "@/modules/library/file-access";
import { PdfReader } from "@/components/pdf-reader-lazy";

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

  const { data: book } = await supabase.from("resources").select("title, storage_path").eq("id", id).eq("status", "published").maybeSingle();
  if (!book) notFound();

  if (!user) {
    return (
      <Notice title={book.title} back={back} backLabel={t("Back to book details")}>
        <p>{t("Sign in to read this book online. A free account is enough for free books.")}</p>
        <p className="mt-4 flex gap-3">
          <Link className="btn btn-primary" href={loginUrl(locale, href(locale, `/books/${id}/read`))}>{t("Sign in")}</Link>
          <Link className="btn btn-ghost" href={signupUrl(locale, href(locale, `/books/${id}/read`))}>{t("Create account")}</Link>
        </p>
      </Notice>
    );
  }
  if (!book.storage_path?.toLowerCase().endsWith(".pdf")) {
    return <Notice title={book.title} back={back} backLabel={t("Back to book details")}><p>{t("This resource cannot be read in the browser.")}</p></Notice>;
  }
  const file = await getProtectedFileUrl(supabase, id, "view");
  if (!file.ok) {
    return (
      <Notice title={book.title} back={back} backLabel={t("Back to book details")}>
        <p>{file.reason === "denied"
          ? t("You do not have access to read this book online. It may need a premium plan, or online reading may not be permitted by the copyright holder.")
          : t("The file is not available right now. Please try again later.")}</p>
      </Notice>
    );
  }
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <p className="text-sm"><Link className="text-ink-soft underline" href={back}>{t("Back to book details")}</Link></p>
      <h1 className="mb-6 mt-2 font-display text-2xl font-semibold">{book.title}</h1>
      <PdfReader url={file.url} labels={{ loading: t("Loading the book..."), expired: t("This reading link has expired. Reload the page to continue."), failed: t("The book could not be loaded. Please reload the page."), pages: t("{n} pages"), page: t("Page {n}") }} />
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
