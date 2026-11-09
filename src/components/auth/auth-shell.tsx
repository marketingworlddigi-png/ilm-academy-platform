import type { ReactNode } from "react";

/**
 * The frame shared by sign-in and registration: a dark teal panel that says what an account is for,
 * beside the form. On a phone the panel shrinks to a heading and the list is dropped so the form stays above the fold.
 */
export function AuthShell({ eyebrow, native, title, lead, points, note, children }: {
  eyebrow: string; native: string; title: ReactNode; lead: string; points: string[]; note: string; children: ReactNode;
}) {
  return (
    <main className="grid min-h-[70vh] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="khatam relative text-white">
        <div className="relative mx-auto flex h-full max-w-xl flex-col justify-center px-5 py-12 lg:ms-auto lg:me-0 lg:px-14 lg:py-20">
          <p className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
            <span aria-hidden="true" className="h-px w-12 bg-gold" />{eyebrow}
          </p>
          <p lang="ur" dir="rtl" className="urdu mt-4 w-fit text-3xl font-bold text-gold sm:text-4xl">{native}</p>
          <h1 className="mt-2 text-3xl leading-[1.05] sm:text-4xl">{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-white/75">{lead}</p>
          <ul className="mt-9 hidden space-y-5 lg:block">
            {points.map((p, i) => (
              <li key={p} className="flex gap-4 border-t border-white/15 pt-5">
                <span aria-hidden="true" className="gold-shimmer font-display text-2xl leading-none">{i + 1}</span>
                <span className="leading-relaxed text-white/85">{p}</span>
              </li>
            ))}
          </ul>
          <p className="mt-9 hidden border-s-2 border-gold ps-4 text-sm leading-relaxed text-white/65 lg:block">{note}</p>
        </div>
      </section>
      <section className="bg-paper">
        <div className="mx-auto w-full max-w-lg px-5 py-12 lg:px-14 lg:py-20">{children}</div>
      </section>
    </main>
  );
}
