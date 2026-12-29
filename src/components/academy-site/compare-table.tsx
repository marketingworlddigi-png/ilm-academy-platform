import { COMPARE } from "@/content/academy/compare";

// The ways to learn, side by side. A real table from the medium breakpoint up. On a phone each row becomes a small block that names its
// column before every answer, so nothing needs a sideways scroll and nothing is read without knowing which option it belongs to.

const HEAD = [
  "bg-primary text-white",
  "bg-gold text-ink",
  "bg-primary-dark text-white",
  "bg-primary-dark text-white",
];
const CELL = ["bg-primary/[0.06]", "bg-gold/[0.12]", "", ""];

export function CompareTable() {
  return (
    <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-30px_rgba(8,50,63,.5)]">
      <table className="block w-full text-left md:table">
        <caption className="sr-only">{COMPARE.caption}</caption>
        <thead className="hidden md:table-header-group">
          <tr>
            <th scope="col" className="bg-primary-dark px-4 py-3.5 text-sm font-semibold text-white/80">
              <span className="sr-only">What it is like</span>
            </th>
            {COMPARE.options.map((o, i) => (
              <th key={o.name} scope="col" className={`px-4 py-3.5 align-bottom font-semibold leading-snug ${HEAD[i]}`}>
                {o.name}
                <span className="mt-0.5 block text-xs font-normal opacity-80">{o.note}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {COMPARE.rows.map((r) => (
            <tr key={r.label} className="block border-t border-line first:border-t-0 md:table-row">
              <th scope="row" className="block bg-surface px-4 py-3 font-display text-lg leading-snug text-primary-dark md:table-cell md:w-44 md:align-top md:text-base">
                {r.label}
              </th>
              {r.cells.map((cell, i) => (
                <td
                  key={COMPARE.options[i].name}
                  data-label={COMPARE.options[i].name}
                  className={`block px-4 py-2.5 text-[0.95rem] leading-relaxed text-ink before:mb-0.5 before:block before:text-xs before:font-semibold before:uppercase before:tracking-[0.14em] before:text-gold-deep before:content-[attr(data-label)] md:table-cell md:py-4 md:align-top md:before:hidden ${CELL[i]}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
