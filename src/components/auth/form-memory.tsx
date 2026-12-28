"use client";
import { useEffect, useRef } from "react";
import { applyAnswers, cameBackWithError, collectAnswers, type Saved } from "./form-answers";

/**
 * Put inside a form that has no wizard around it. It keeps the answers in this tab's session storage as they are typed, and when the
 * server sends the person back with an error (?error=...) it puts them back, opening any collapsed section that holds one. Without
 * JavaScript it does nothing and the form simply comes back empty, as it always did. It draws nothing.
 */
export function FormMemory({ storageKey }: { storageKey: string }) {
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    let saved: Saved | null = null;
    try {
      if (cameBackWithError()) saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      else sessionStorage.removeItem(storageKey);
    } catch { saved = null; }
    if (Array.isArray(saved)) {
      for (const el of applyAnswers(form, saved)) el.closest("details")?.setAttribute("open", "");
    }
    // Listen only after restoring: the events that puts back must not overwrite the saved copy with a half-filled form.
    const keep = () => {
      try { sessionStorage.setItem(storageKey, JSON.stringify(collectAnswers(form))); } catch { /* private mode: the form still works */ }
    };
    form.addEventListener("input", keep);
    form.addEventListener("change", keep);
    return () => { form.removeEventListener("input", keep); form.removeEventListener("change", keep); };
  }, [storageKey]);

  return <span ref={anchor} hidden />;
}
