import type { ReactNode } from "react";

/**
 * A short, self-contained answer to the question the page exists to answer. It is the passage an answer engine or a
 * voice assistant is most likely to quote, so it names the subject in full and makes sense out of context. The
 * `quick-answer` class on the text is the selector the page's speakable schema points at.
 */
export function QuickAnswer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <aside aria-label={label} className="border-s-4 border-gold bg-sheet py-5 ps-6 pe-5 shadow-[0_1px_0_var(--line)]">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-deep">{label}</p>
      <p className="quick-answer mt-2 max-w-3xl text-lg leading-relaxed text-ink/90">{children}</p>
    </aside>
  );
}
