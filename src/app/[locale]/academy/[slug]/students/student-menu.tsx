"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

// The three dots at the end of a student's row. The choices inside are ordinary server-rendered links and forms handed in as children, so
// this only opens and closes them, places the panel and handles the keyboard. The panel is placed with position: fixed from the button's
// position, because the list around it clips anything that sticks out. It stays in the page while closed (just hidden), so a form that was
// pressed is never removed in the middle of being sent.

export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (refocus) button.current?.focus();
  }, []);

  // Place the panel under the button, lined up with its right edge, or above it when there is no room below.
  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const b = button.current.getBoundingClientRect();
    const p = panel.current.getBoundingClientRect();
    const gap = 8;
    const left = Math.min(Math.max(gap, b.right - p.width), window.innerWidth - p.width - gap);
    let top = b.bottom + 4;
    if (top + p.height > window.innerHeight - gap) top = Math.max(gap, b.top - p.height - 4);
    setPos({ top, left });
  }, [open]);

  // Once it is in place, the first choice gets the focus, so the keyboard can carry on from there.
  useEffect(() => {
    if (open && pos) panel.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) close(false);
    };
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(true); }
    };
    const away = () => close(false);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", away, true);
      window.removeEventListener("resize", away);
    };
  }, [open, close]);

  const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    if (list.length === 0) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus(); };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
  };

  return (
    <span className="inline-flex"
      onBlur={(e) => {
        // Tabbing out of the menu closes it.
        const next = e.relatedTarget as Node | null;
        if (open && next && !panel.current?.contains(next) && next !== button.current) close(false);
      }}>
      <button ref={button} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={panelId}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}
        className="grid h-9 w-9 place-items-center rounded-lg border border-line text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink aria-expanded:border-primary aria-expanded:bg-paper-2 aria-expanded:text-primary">
        <svg viewBox="0 0 24 24" className="h-[1.15rem] w-[1.15rem]" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="12" cy="19" r="1.9" />
        </svg>
      </button>
      <div ref={panel} id={panelId} role="menu" aria-label={label} hidden={!open} onKeyDown={onPanelKey}
        onClick={(e) => {
          // Pressing a choice closes the menu. Later, so the press itself is carried out first.
          if ((e.target as HTMLElement).closest('[role="menuitem"]')) setTimeout(() => close(false), 0);
        }}
        style={{ position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
        className="z-50 w-52 rounded-xl border border-line bg-sheet p-1.5 shadow-[0_12px_32px_rgba(8,50,63,0.18)]">
        {children}
      </div>
    </span>
  );
}
