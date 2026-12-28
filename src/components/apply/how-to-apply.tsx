import { parseVideoUrl } from "@/modules/courses/video";

/**
 * "How to apply": the four steps in words, and a video when one is set (REGISTER_GUIDE_VIDEO_URL). A plain disclosure, so it
 * needs no script, and the video is not loaded until the person opens it.
 */
export function HowToApply({ title, steps, videoTitle, videoUrl, open = false }: {
  title: string; steps: ReadonlyArray<{ title: string; text: string }>; videoTitle: string; videoUrl: string | null; open?: boolean;
}) {
  const video = parseVideoUrl(videoUrl);
  return (
    <details open={open} className="group rounded-[var(--radius-md)] border border-line bg-sheet">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-primary text-white">
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10-6.5a1 1 0 0 0 0-1.72l-10-6.5A1 1 0 0 0 8 5.5Z" /></svg>
          </span>
          {title}
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="grid gap-6 border-t border-line px-5 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ol className="space-y-4">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border border-primary/40 text-xs font-bold text-primary">{i + 1}</span>
              <span><span className="block font-semibold text-ink">{s.title}</span><span className="mt-0.5 block text-sm leading-relaxed text-muted">{s.text}</span></span>
            </li>
          ))}
        </ol>
        {video && (
          <div className="self-start overflow-hidden rounded-[var(--radius-sm)] border border-line bg-primary-dark">
            <iframe title={videoTitle} src={video.embedUrl} loading="lazy" className="aspect-video w-full" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
      </div>
    </details>
  );
}
