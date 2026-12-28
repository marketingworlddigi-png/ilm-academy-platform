"use client";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type BoardTab = { id: string; label: string; panel: ReactNode };

/**
 * The board switcher in the "Start from your darja" section of the Library page (see DarjaStart): one pill per board, and the years (darajat) of the chosen
 * board below. Every board's list is rendered by the server and is already in the page; this only shows one at a time, so switching
 * needs no request and the other board's links are still there for search engines.
 *
 * Accessible tabs (WAI-ARIA): arrow keys, Home and End move between the pills (the arrows are mirrored in right-to-left); only the
 * chosen panel is visible. With one board there is nothing to choose, so its list is shown on its own, without pills.
 */
export function BoardTabs({ tabs, label, rtl = false }: { tabs: BoardTab[]; label: string; rtl?: boolean }) {
  const uid = useId();
  const [active, setActive] = useState(tabs[0]?.id);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  if (tabs.length === 0) return null;
  if (tabs.length === 1) return <>{tabs[0].panel}</>;

  const move = (e: KeyboardEvent, i: number) => {
    const fwd = rtl ? "ArrowLeft" : "ArrowRight", back = rtl ? "ArrowRight" : "ArrowLeft";
    const next = e.key === fwd ? (i + 1) % tabs.length : e.key === back ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={label} className="mt-8 flex flex-wrap gap-2">
        {tabs.map((t, i) => {
          const on = active === t.id;
          return (
            <button key={t.id} ref={(el) => { refs.current[t.id] = el; }} role="tab" type="button" id={`${uid}-tab-${t.id}`} aria-selected={on}
              aria-controls={`${uid}-panel-${t.id}`} tabIndex={on ? 0 : -1} onClick={() => setActive(t.id)} onKeyDown={(e) => move(e, i)}
              className={`rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-base ${on ? "border-primary bg-primary text-white" : "border-line bg-sheet text-ink hover:border-primary hover:text-primary"}`}>
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`${uid}-panel-${t.id}`} aria-labelledby={`${uid}-tab-${t.id}`} hidden={active !== t.id}>{t.panel}</div>
      ))}
    </div>
  );
}
