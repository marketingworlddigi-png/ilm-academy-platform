import Link from "next/link";

export type FilterTab = { key: string; label: string; count?: number; href: string };

/** A row of links that narrow a list: the one you are on is filled, and each can show how many rows it holds. */
export function FilterTabs({ tabs, active, label }: { tabs: FilterTab[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="mb-5">
      <ul className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key}>
              <Link href={t.href} aria-current={on ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[0.88rem] font-semibold transition-colors ${on ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink-soft hover:border-primary/50 hover:text-ink"}`}>
                {t.label}
                {t.count !== undefined && <span className={`rounded-full px-1.5 text-[0.74rem] leading-5 ${on ? "bg-white/20 text-white" : "bg-paper-2 text-ink-soft"}`}>{t.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
