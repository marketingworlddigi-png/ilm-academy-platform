import Link from "next/link";

export type ContentsItem = { id: string; href: string; latin: string; note: string; native?: string | null; nativeLang?: "ur" | "ar" };

/** Darajat laid out like the fihrist of a printed kitab: numeral, name, dotted leader, Urdu name. */
export function DarjaContents({ items }: { items: ContentsItem[] }) {
  return (
    <ol className="m-seq-2 grid gap-x-16 md:grid-cols-2">
      {items.map((it, i) => (
        <li key={it.id} className="m-row border-b border-line/80">
          <Link href={it.href} className="group relative flex items-end gap-2 py-5 transition-[padding] sm:gap-3 duration-200 hover:ps-3 focus-visible:outline-2 focus-visible:outline-primary">
            <span aria-hidden="true" className="absolute inset-y-3 start-0 w-0.5 origin-center scale-y-0 bg-gold transition-transform duration-200 group-hover:scale-y-100" />
            <span aria-hidden="true" className="font-display w-8 shrink-0 text-4xl leading-none text-vermilion sm:w-10">{i + 1}</span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap text-lg font-semibold leading-tight text-ink">{it.latin}</span>
              <span className="block text-xs text-muted">{it.note}</span>
            </span>
            <span aria-hidden="true" className="leader m-leader" />
            {it.native && <span lang={it.nativeLang ?? "ur"} dir="rtl" className={`${it.nativeLang === "ar" ? "arabic-title" : "urdu"} shrink-0 whitespace-nowrap text-xl font-bold text-primary-dark sm:text-2xl`}>{it.native}</span>}
          </Link>
        </li>
      ))}
    </ol>
  );
}
