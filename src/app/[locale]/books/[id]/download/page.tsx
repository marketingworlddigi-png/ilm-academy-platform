import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { idSchema } from "@/modules/catalog/schemas";
import { loginUrl, signupUrl } from "@/lib/auth/return-path";
import { getSessionUser } from "@/lib/auth/session";
import { getProtectedFileUrl } from "@/modules/library/file-access";

// Per-user and short-lived: never cached, never indexed. A signed-in, permitted visitor is sent straight to a 60-second
// signed URL served as an attachment, so the browser saves the file and stays on the book page.
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/books/[id]/download">): Promise<Metadata> {
  const { locale } = await params;
  return { title: isLocale(locale) ? getT(locale)("Download") : "Download", robots: { index: false, follow: false } };
}

export default async function DownloadPage({ params }: PageProps<"/[locale]/books/[id]/download">) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !idSchema.safeParse(id).success) notFound();
  const t = getT(locale);
  const { supabase, user } = await getSessionUser();
  const back = href(locale, `/books/${id}`);

  const { data: book } = await supabase.from("resources").select("title, storage_path").eq("id", id).eq("status", "published").maybeSingle();
  if (!book) notFound();

  if (!user) {
    const here = href(locale, `/books/${id}/download`);
    return (
      <Notice title={book.title} back={back} backLabel={t("Back to book details")}>
        <p>{t("Sign in to download this book. A free account is enough for free books.")}</p>
        <p className="mt-4 flex gap-3">
          <Link className="btn btn-primary" href={loginUrl(locale, here)}>{t("Sign in")}</Link>
          <Link className="btn btn-ghost" href={signupUrl(locale, here)}>{t("Create account")}</Link>
        </p>
      </Notice>
    );
  }
  const file = await getProtectedFileUrl(supabase, id, "download");
  if (!file.ok) {
    return (
      <Notice title={book.title} back={back} backLabel={t("Back to book details")}>
        <p>{file.reason === "denied"
          ? t("This book cannot be downloaded with your current access. Some titles need a premium plan, and some are for reading online only.")
          : t("The file is not available right now. Please try again later.")}</p>
      </Notice>
    );
  }
  // A web link is not a file of ours: send the reader to the site's own save link when it has one, otherwise to the page itself.
  redirect(file.kind === "link" ? (file.link.downloadUrl ?? file.url) : file.url);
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
