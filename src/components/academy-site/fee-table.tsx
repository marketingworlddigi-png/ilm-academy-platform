"use client";
import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  CURRENCIES, CURRENCY_NAME, DAYS, GROUP_MAX, LESSON_MINUTES, TERMS, guessCurrency, money, price, termMonthly, termTotal,
  type Band, type Currency, type Term, type TermId,
} from "@/content/academy/fees";

// The fees as a table in one currency at a time. The currency starts as the one that matches the visitor's time zone (read in the browser,
// so the page itself stays cached for everyone) and the visitor can change it. Without scripts the table shows US dollars.

const noopSubscribe = () => () => {};
function useDetectedCurrency(): Currency {
  return useSyncExternalStore(noopSubscribe, () => guessCurrency(Intl.DateTimeFormat().resolvedOptions().timeZone), () => "USD");
}

/** A row of choices that is one tab stop; the arrow keys, Home and End move the choice and the focus with it. */
function Segments<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; name: string; sub?: string }[]; onChange: (v: T) => void;
}) {
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const at = options.findIndex((o) => o.value === value);
    const last = options.length - 1;
    const to = e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowRight" || e.key === "ArrowDown" ? (at === last ? 0 : at + 1) : at === 0 ? last : at - 1;
    onChange(options[to].value);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  }
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="grid w-full grid-cols-3 rounded-2xl bg-surface p-1 ring-1 ring-line sm:inline-flex sm:w-auto">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-xl px-2 py-1.5 text-center font-semibold leading-tight transition-colors sm:min-w-28 sm:px-4 ${value === o.value ? "bg-primary-dark text-gold shadow" : "text-primary-dark hover:bg-white"}`}
        >
          <span className="block text-[0.95rem]">{o.name}</span>
          {o.sub && <span className={`block text-xs font-medium ${value === o.value ? "text-white/80" : "text-muted"}`}>{o.sub}</span>}
        </button>
      ))}
    </div>
  );
}

function Table({ band, cur, caption, term }: { band: Band; cur: Currency; caption: string; term: Term | null }) {
  // "a month" sits under the price on a phone and beside it from the small breakpoint up, so the table never needs a sideways scroll.
  const perMonth = <span className="block font-sans text-xs font-medium text-muted sm:ms-1.5 sm:inline sm:text-sm">a month</span>;
  // On a six-month or yearly plan the big figure is what one month works out to and the small line is the one payment for the whole term.
  const cell = (monthly: number) => (
    <>
      {money(term ? termMonthly(monthly, term) : monthly, cur)}
      {perMonth}
      {term && <span className="mt-1.5 block font-sans text-xs font-medium leading-snug text-muted sm:text-sm">{money(termTotal(monthly, term), cur)} for {term.months} months</span>}
    </>
  );
  return (
    <div className="overflow-hidden rounded-2xl ring-1 ring-line">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[17.5rem] border-collapse text-left">
          <caption className="bg-white px-4 py-3.5 text-start font-display text-xl leading-snug text-primary-dark">{caption}</caption>
          <thead>
            <tr className="text-sm">
              <th scope="col" className="bg-primary-dark px-3 py-3 font-semibold text-white/80 sm:px-4">Lessons a week</th>
              <th scope="col" className="bg-primary px-3 py-3 font-semibold text-white sm:px-4">One-to-one</th>
              <th scope="col" className="bg-gold px-3 py-3 font-semibold text-ink sm:px-4">Small group <span className="font-normal">(per student)</span></th>
            </tr>
          </thead>
          <tbody>
            {DAYS.map((d) => (
              <tr key={d} className="group border-t border-line bg-white transition-colors hover:bg-surface">
                <th scope="row" className="px-3 py-3.5 font-semibold text-ink sm:px-4">{d} lessons</th>
                <td className="bg-primary/[0.07] px-3 py-3.5 font-display text-[1.65rem] leading-none text-primary-dark sm:px-4">{cell(price("one", band, d, cur))}</td>
                <td className="bg-gold/[0.14] px-3 py-3.5 font-display text-[1.65rem] leading-none text-primary-dark sm:px-4">{cell(price("group", band, d, cur))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** `core` only shows the first table, for the home page; the fees page shows both. */
export function FeeTable({ core = false }: { core?: boolean }) {
  const detected = useDetectedCurrency();
  const [picked, setPicked] = useState<Currency | null>(null);
  const cur = picked ?? detected;
  // Monthly unless the visitor picks a six-month or yearly plan (the plans for children). The home page's short table stays monthly.
  const [termId, setTermId] = useState<TermId | "month">("month");
  const term = core ? null : TERMS.find((t) => t.id === termId) ?? null;

  // A radio group is one tab stop; the arrow keys, Home and End move the choice and the focus with it.
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const at = CURRENCIES.indexOf(cur);
    const last = CURRENCIES.length - 1;
    const to = e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowRight" || e.key === "ArrowDown" ? (at === last ? 0 : at + 1) : at === 0 ? last : at - 1;
    setPicked(CURRENCIES[to]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus();
  }

  return (
    <div className="rounded-3xl bg-white p-4 shadow-[0_30px_60px_-34px_rgba(8,50,63,.55)] ring-1 ring-line sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div role="radiogroup" aria-label="Currency" onKeyDown={onKeyDown} className="grid w-full grid-cols-5 rounded-full bg-surface p-1 ring-1 ring-line sm:inline-flex sm:w-auto">
          {CURRENCIES.map((c) => (
            <button
              key={c} type="button" role="radio" aria-checked={cur === c} tabIndex={cur === c ? 0 : -1} onClick={() => setPicked(c)}
              className={`min-h-11 rounded-full px-1 text-[0.95rem] sm:min-w-16 sm:px-4 font-semibold transition-colors ${cur === c ? "bg-primary-dark text-gold shadow" : "text-primary-dark hover:bg-white"}`}
            >
              {c}
            </button>
          ))}
        </div>
        <p className="max-w-xs text-sm leading-snug text-muted">Showing {CURRENCY_NAME[cur]}. Every plan is {LESSON_MINUTES} minutes a lesson, with at most {GROUP_MAX} students in a group.</p>
      </div>

      {!core && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-line pt-5">
          <Segments
            label="How to pay" value={termId} onChange={setTermId}
            options={[
              { value: "month", name: "Monthly" },
              ...TERMS.map((t) => ({ value: t.id, name: `${t.months} months`, sub: `${t.percentOff}% off` })),
            ]}
          />
          <p className="max-w-sm text-sm leading-snug text-muted" aria-live="polite">
            {term
              ? `Each price is what one month works out to. You pay for all ${term.months} months at once, for a child. Nothing renews on its own.`
              : "Children can pay for six or twelve months at once and pay less each month."}
          </p>
        </div>
      )}

      <div className={`mt-5 grid gap-6 ${core ? "" : "lg:grid-cols-2 lg:gap-8"}`}>
        <Table band="core" cur={cur} term={term} caption={core ? "Monthly fee per student" : "Quran reading, Tajweed, Duas, Hadith, Seerah, prayer and the faith courses"} />
        {!core && <Table band="advanced" cur={cur} term={term} caption="Hifz, Tafsir and Arabic Language" />}
      </div>
    </div>
  );
}
