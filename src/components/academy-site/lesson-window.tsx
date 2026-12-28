import type { CSSProperties } from "react";

/**
 * A drawn picture of a live lesson: the page the teacher is sharing on one side, the two video tiles on the other, and the clock
 * and the note that follows along the bottom. It is made of HTML, not a screenshot. The owner asked for the written line under it to
 * go, so the caption that says it is drawn is now hidden text for screen readers.
 * Nobody in it is a real person: the tiles hold a plain silhouette. The Arabic is the opening of Surah al-Fatihah, the first thing most students read.
 */
const arabic = { fontFamily: "var(--font-amiri), serif" } as CSSProperties;

function Tile({ label, from, to }: { label: string; from: string; to: string }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-lg" style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}>
      <svg viewBox="0 0 80 60" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <circle cx="40" cy="24" r="10" fill="rgba(255,255,255,.28)" />
        <path d="M18 60c0-13 9-20 22-20s22 7 22 20z" fill="rgba(255,255,255,.22)" />
      </svg>
      <span className="absolute bottom-1.5 start-1.5 rounded bg-black/45 px-1.5 py-0.5 text-[0.62rem] font-semibold tracking-wide text-white">{label}</span>
    </div>
  );
}

export function LessonWindow() {
  return (
    <figure>
      <div aria-hidden="true" className="overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_60px_-30px_rgba(8,47,59,0.55)]">
        <div className="flex items-center justify-between border-b border-line bg-sheet px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-semibold text-primary-dark">
            <span className="h-2 w-2 rounded-full bg-vermilion" />Live lesson
          </span>
          <span className="font-semibold tabular-nums text-muted">12:40 of 30:00</span>
        </div>

        <div className="grid gap-3 p-3 sm:grid-cols-[1fr_9.5rem] sm:p-4">
          <div className="rounded-xl border border-gold/40 bg-[#fbf6e9] px-4 py-6 text-center">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gold-deep">The teacher is sharing this page</p>
            <p lang="ar" dir="rtl" className="mt-5 text-3xl leading-[2.1] text-ink sm:text-4xl" style={arabic}>
              <span className="rounded bg-gold/30 px-1.5">بِسْمِ ٱللَّهِ</span> ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
            </p>
            <p lang="ar" dir="rtl" className="mt-1 text-3xl leading-[2.1] text-ink/80 sm:text-4xl" style={arabic}>ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
            <Tile label="Teacher" from="#0c6a7a" to="#042a33" />
            <Tile label="Student" from="#7b2d83" to="#2a0f31" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-sheet px-4 py-3 text-xs">
          <span className="relative block h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-line"><span className="absolute inset-y-0 start-0 w-[42%] rounded-full bg-gold" /></span>
          <span className="rounded-full border border-primary-dark/25 px-3 py-1 font-semibold text-primary-dark">A written note follows</span>
        </div>
      </div>
      <figcaption className="sr-only">Drawn to show how a lesson is laid out. It is not a recording, and nobody in it is a real student or teacher.</figcaption>
    </figure>
  );
}
