"use client";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  DEFAULT_COUNTRY, PHONE_COUNTRIES, PINNED_ISO, checkNational, composePhone, countryByIso, countryMatches, countryRank, digitRange, digitsOf, dropsFirstZero, flagSrc,
  plain, splitInternational, type PhoneCountry,
} from "@/lib/phone-countries";
import { field, hint, label } from "./form-styles";

// The phone field of the public forms: a country picker (a flag and the dialling code, searchable by country name or code) beside a box that
// takes digits only. The form sends one value, the code and the number together as "+44 7700900123", so the academy can open WhatsApp from it
// and never has to guess the country. The picker starts on the visitor's own country, read from the browser's language.

const noopSubscribe = () => () => {};
function browserIso(): string {
  const lang = typeof navigator === "undefined" ? "" : navigator.languages?.[0] ?? navigator.language ?? "";
  const m = /[-_]([A-Za-z]{2})$/.exec(lang);
  const iso = m ? m[1].toUpperCase() : "";
  return countryByIso(iso) ? iso : DEFAULT_COUNTRY.iso;
}

/** No number in the world is longer than 15 digits, so typing stops there. The shorter limits are shown as a message, not enforced by cutting. */
const MAX_TYPED = 15;

function Flag({ iso }: { iso: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={flagSrc(iso)} alt="" width={24} height={16} loading="lazy" decoding="async" className="h-4 w-6 shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_rgba(0,0,0,0.14)]" />;
}

export function PhoneField() {
  const uid = useId();
  const numberId = `${uid}-number`;
  const listId = `${uid}-list`;
  const hintId = `${uid}-hint`;
  const optionId = (iso: string) => `${uid}-opt-${iso}`;

  const detected = useSyncExternalStore(noopSubscribe, browserIso, () => DEFAULT_COUNTRY.iso);
  const [picked, setPicked] = useState<string | null>(null);
  const country: PhoneCountry = countryByIso(picked ?? detected) ?? DEFAULT_COUNTRY;
  const [digits, setDigits] = useState("");
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);

  const q = plain(query.trim()).replace(/^\+/, "");
  const list = useMemo(() => {
    if (!q) return PHONE_COUNTRIES;
    const hit = PHONE_COUNTRIES.filter((x) => countryMatches(x, q));
    // An exact code or other name ("uk", "uae") comes first, then names that start with what was typed; the rest keep the list's own order.
    return hit.sort((a, b) => countryRank(a, q) - countryRank(b, q));
  }, [q]);
  const activeIdx = Math.min(active, list.length - 1);

  const problem = checkNational(country, digits);
  useEffect(() => { numberRef.current?.setCustomValidity(problem ?? ""); }, [problem]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const away = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    // Keep the highlighted country in view inside the list without moving the page.
    const ul = listRef.current;
    const el = ul?.children[activeIdx] as HTMLElement | undefined;
    if (!ul || !el) return;
    if (el.offsetTop < ul.scrollTop) ul.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > ul.scrollTop + ul.clientHeight) ul.scrollTop = el.offsetTop + el.offsetHeight - ul.clientHeight;
  }, [activeIdx, open, list]);

  function openPicker() {
    setQuery("");
    setActive(Math.max(0, PHONE_COUNTRIES.findIndex((x) => x.iso === country.iso)));
    setOpen(true);
  }
  function closePicker(focusButton: boolean) {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }
  function choose(c: PhoneCountry) {
    setPicked(c.iso);
    setOpen(false);
    numberRef.current?.focus();
  }

  function onNumber(raw: string) {
    // A number pasted with its country code (+44 7700 900123) switches the picker and keeps only the number itself.
    const s = /^\s*(\+|00)/.test(raw) ? splitInternational(raw, { loose: true, prefer: country.iso }) : null;
    if (s) { setPicked(s.country.iso); setDigits(s.national.slice(0, MAX_TYPED)); return; }
    setDigits(digitsOf(raw).slice(0, MAX_TYPED));
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(Math.min(activeIdx + 1, list.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(Math.max(activeIdx - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (list[activeIdx]) choose(list[activeIdx]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePicker(true); }
    else if (e.key === "Tab") setOpen(false);
  }

  // The how-to line shows only while the number box has the cursor. A mistake stays on screen after the visitor leaves the box, and the line keeps its place
  // in the page (hidden, not removed) so the box's aria-describedby still reads it out to a screen reader.
  const showProblem = Boolean(touched && problem);
  const shown = showProblem ? problem : `${digitRange(country)}, without the country code${dropsFirstZero(country) ? " or the first 0" : ""}.`;

  return (
    <div ref={rootRef}>
      <label htmlFor={numberId} className={label}>Phone or WhatsApp <span className="font-normal text-muted">(optional)</span></label>
      <div className="relative flex gap-2">
        <button
          ref={buttonRef} type="button" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId}
          aria-label={`Country code: ${country.name}, plus ${country.dial}. Press to change.`}
          onClick={() => (open ? closePicker(false) : openPicker())}
          onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); openPicker(); } }}
          className="mt-1.5 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-line bg-white px-3 text-base text-ink hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
        >
          <Flag iso={country.iso} />
          <span dir="ltr" className="font-semibold tabular-nums">+{country.dial}</span>
          <svg aria-hidden="true" viewBox="0 0 12 12" className={`h-3 w-3 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
        </button>
        <input
          ref={numberRef} id={numberId} className={`${field} min-w-0 flex-1`} type="text" inputMode="numeric" autoComplete="tel-national" dir="ltr"
          value={digits} placeholder="Phone number" aria-describedby={hintId} aria-invalid={touched && problem ? true : undefined}
          onChange={(e) => onNumber(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); setTouched(true); }}
        />
        <input type="hidden" name="phone" value={digits ? composePhone(country, digits) : ""} />

        {open && (
          <div className="absolute left-0 top-full z-30 mt-1.5 w-72 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-xl border border-line bg-white shadow-[0_12px_32px_rgba(15,40,45,0.18)]">
            <input
              ref={searchRef} type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={listId}
              aria-activedescendant={list[activeIdx] ? optionId(list[activeIdx].iso) : undefined} aria-label="Search for a country or a code"
              autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Search a country or a code"
              value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onSearchKey}
              className="block min-h-11 w-full border-b border-line px-3 py-2.5 text-base text-ink placeholder:text-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
            />
            <ul ref={listRef} id={listId} role="listbox" aria-label="Countries" className="relative max-h-64 overflow-y-auto overscroll-contain py-1">
              {list.length === 0 && <li role="presentation" className="px-3 py-3 text-sm text-muted">No country matches. Try another spelling or the code.</li>}
              {list.map((x, i) => (
                <li
                  key={x.iso} id={optionId(x.iso)} role="option" aria-selected={x.iso === country.iso}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => choose(x)} onPointerMove={() => { if (i !== activeIdx) setActive(i); }}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-[0.95rem] ${i === activeIdx ? "bg-[#e8f4f5]" : ""} ${x.iso === country.iso ? "font-semibold" : ""} ${!q && i === PINNED_ISO.length - 1 ? "border-b border-line" : ""}`}
                >
                  <Flag iso={x.iso} />
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                  <span dir="ltr" className="shrink-0 tabular-nums text-muted">+{x.dial}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p id={hintId} className={`${hint} ${showProblem ? "!text-danger" : ""} ${focused || showProblem ? "" : "hidden"}`} role={showProblem ? "alert" : undefined}>{shown}</p>
    </div>
  );
}
