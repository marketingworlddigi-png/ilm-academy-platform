import type { ReactNode } from "react";

/**
 * The frame shared by sign-in and registration: a dark teal panel that says what an account is for,
 * beside the form. On a phone the panel shrinks to a heading and the list is dropped so the form stays above the fold.
 */
export function AuthShell({ eyebrow, native, nativeLang = "ur", title, lead, points, note, children, follow = false }: {
  eyebrow: string; title: ReactNode; lead: string; points: string[]; note: string; children: ReactNode;
  /** The large line in another script above the heading. Leave it out and the heading stands alone (the academy site does). */
  native?: string;
  /** Language of that line: Urdu by default, "ar" for Arabic. */
  nativeLang?: "ur" | "ar";
  /** For a long form: on a wide screen the panel stays in view beside it instead of floating in the middle of a tall column. */
  follow?: boolean;
}) {
  return (
    <main className="grid min-h-[70vh] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="khatam relative text-white">
        <div className={`relative mx-auto flex max-w-xl flex-col px-5 py-12 lg:ms-auto lg:me-0 lg:px-14 ${follow ? "lg:sticky lg:top-[4.75rem] lg:h-fit lg:py-8" : "h-full justify-center lg:py-20"}`}>
          <p className="flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.3em] text-gold">
            <span aria-hidden="true" className="h-px w-12 bg-gold" />{eyebrow}
          </p>
          {native ? <p lang={nativeLang} dir="rtl" className="urdu mt-4 w-fit text-3xl font-bold text-gold sm:text-4xl">{native}</p> : null}
          <h1 className={`${native ? "mt-2" : "mt-4"} text-3xl leading-[1.05] sm:text-4xl`}>{title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-white/75">{lead}</p>
          <ul className={`hidden lg:block ${follow ? "mt-6 space-y-4 [@media(max-height:660px)]:lg:hidden" : "mt-9 space-y-5"}`}>
            {points.map((p, i) => (
              <li key={p} className={`flex gap-4 border-t border-white/15 ${follow ? "pt-4" : "pt-5"}`}>
                <span aria-hidden="true" className="gold-shimmer font-display text-2xl leading-none">{i + 1}</span>
                <span className="leading-relaxed text-white/85">{p}</span>
              </li>
            ))}
          </ul>
          <p className={`hidden border-s-2 border-gold ps-4 text-sm leading-relaxed text-white/65 lg:block ${follow ? "mt-6 [@media(max-height:760px)]:lg:hidden" : "mt-9"}`}>{note}</p>
        </div>
      </section>
      <section className="bg-paper">
        <div className="mx-auto w-full max-w-lg px-5 py-12 lg:px-14 lg:py-20">{children}</div>
      </section>
    </main>
  );
}
