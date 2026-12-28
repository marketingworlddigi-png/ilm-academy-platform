import Link from "next/link";
import type { ExternalLink } from "@/modules/library/external-link";
import type { Tr } from "@/lib/i18n/t";

/**
 * A book whose file is kept on another site (Google Drive and the like). Server-rendered, no script of ours.
 *
 * What it shows depends on what that site allows: Google's own preview, an Internet Archive viewer, a direct PDF or an audio file can
 * sit inside the page; Dropbox and OneDrive cannot, so they get a clear card with one button. Whatever is shown, there is always a plain
 * button that opens the file on the other site, because a frame can fail for reasons we cannot see (the owner has not shared the file
 * with everyone, the site blocks frames, a large file asks for a confirmation first).
 */
export function ExternalReader({ title, link, back, backLabel, downloadHref, t }: {
  title: string; link: ExternalLink; back: string; backLabel: string; downloadHref?: string; t: Tr;
}) {
  const site = link.providerLabel;
  const framed = link.embed?.kind === "frame";
  // With a tall frame the buttons go above it, so the way out when the other site refuses to be framed is never below the fold.
  const actions = (
    <div className={framed ? "mb-4 flex flex-wrap items-center gap-3" : "mt-5 flex flex-wrap items-center gap-3"}>
      <a className="btn btn-primary" href={link.url} target="_blank" rel="noopener noreferrer">{t("Open on {site}", { site })}</a>
      {downloadHref && <Link className="btn btn-ghost" href={downloadHref}>{t("Download")}</Link>}
    </div>
  );
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <p className="text-sm"><Link className="text-ink-soft underline" href={back}>{backLabel}</Link></p>
      {/* The Arabic site sets every h1 at hero size in unlayered CSS, too large above a reader; the sizes here are important to win over it. */}
      <h1 className="mb-1 mt-2 font-display text-[1.5rem]! font-semibold leading-snug sm:text-[1.875rem]!">{title}</h1>
      <p className="mb-5 text-sm text-ink-soft">{t("Kept on {site}", { site })}</p>

      {framed && actions}
      {link.embed?.kind === "frame" && (
        <iframe
          src={link.embed.url} title={title} loading="lazy" referrerPolicy="no-referrer" allow="fullscreen"
          className="block h-[70vh] min-h-[22rem] w-full rounded-xl border border-line bg-paper sm:h-[78vh]"
        />
      )}
      {link.embed?.kind === "audio" && (
        <div className="rounded-xl border border-line bg-paper p-4 sm:p-6">
          <audio controls preload="none" src={link.embed.url} className="w-full">
            {t("Your browser cannot play this audio. Open it on {site}.", { site })}
          </audio>
        </div>
      )}
      {!link.embed && (
        <div className="rounded-xl border border-line bg-paper p-5 sm:p-8">
          <p className="max-w-prose text-ink-soft">{t("This book is kept on {site}. It opens on their site, in a new tab.", { site })}</p>
        </div>
      )}

      {!framed && actions}
      {link.embed && <p className="mt-4 max-w-prose text-sm text-ink-soft">{t("If the book does not appear above, open it on {site}.", { site })}</p>}
    </main>
  );
}
