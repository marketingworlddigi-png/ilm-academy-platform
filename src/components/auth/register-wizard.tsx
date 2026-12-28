"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { applyAnswers, cameBackWithError, collectAnswers, type Saved } from "./form-answers";

export type WizardStep = { title: string; caption: string; node: ReactNode };

const noop = () => () => {};

/**
 * The registration form as three steps. Every step is in the page the server sends, so without JavaScript it is one long form with
 * a single submit button. Once the page is live it shows one step at a time: "Continue" checks only that step's fields (with the
 * browser's own messages, plus "at least one" for groups of tick-boxes), "Back" keeps what was typed, and the last step submits.
 *
 * If the server sends the person back with an error, the answers they typed (never the passwords) are put back from this tab's
 * session storage, so one problem does not cost them the whole form.
 */
export function RegisterWizard({ action, hidden, steps, labels, storageKey, errorStep }: {
  action: (fd: FormData) => void | Promise<void>;
  hidden: ReactNode;
  steps: WizardStep[];
  labels: { next: string; back: string; submit: string; progress: string; stepOf: string };
  storageKey: string;
  /** Which step an error from the server belongs to, so that step is opened after the form is restored. */
  errorStep?: number;
}) {
  const live = useSyncExternalStore(noop, () => true, () => false);
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const sections = useRef<Array<HTMLElement | null>>([]);
  const progressRef = useRef<HTMLDivElement>(null);
  const handling = useRef(false);
  /** True while saved answers are being put back: the "input" events that does must not overwrite the saved copy with a half-filled form. */
  const restoring = useRef(false);
  const last = steps.length - 1;

  /** A browser cannot require "at least one of these tick-boxes", so the first box of a required group carries the message. */
  const syncGroups = useCallback(() => {
    formRef.current?.querySelectorAll<HTMLFieldSetElement>("fieldset[data-group-required]").forEach((fs) => {
      const boxes = fs.querySelectorAll<HTMLInputElement>("input[type=checkbox]");
      if (boxes.length) boxes[0].setCustomValidity([...boxes].some((b) => b.checked) ? "" : fs.dataset.groupRequired ?? "");
    });
  }, []);

  const save = useCallback(() => {
    const form = formRef.current;
    if (!form || restoring.current) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(collectAnswers(form)));
    } catch { /* private mode or storage full: the form still works, it just cannot be restored */ }
  }, [storageKey]);

  // When the page goes live: arm the group checks, and either restore the answers (we came back with an error) or forget old ones.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    syncGroups();
    let saved: Saved | null = null;
    try {
      if (cameBackWithError()) saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
      else sessionStorage.removeItem(storageKey);
    } catch { saved = null; }
    if (!Array.isArray(saved)) return;
    restoring.current = true;
    try { applyAnswers(form, saved); } finally { restoring.current = false; }
    syncGroups();
    queueMicrotask(() => setStep(errorStep ?? last));
  }, [storageKey, errorStep, last, syncGroups]);

  const checkStep = (i: number) => {
    syncGroups();
    const fields = sections.current[i]?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea") ?? [];
    for (const el of fields) if (!el.checkValidity()) { el.reportValidity(); return false; }
    return true;
  };

  const go = (to: number) => {
    setStep(to);
    requestAnimationFrame(() => {
      const heading = sections.current[to]?.querySelector<HTMLElement>("[data-step-heading]");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      progressRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      heading?.focus({ preventScroll: true });
    });
  };
  const next = () => { if (step < last && checkStep(step)) go(step + 1); };

  return (
    <form ref={formRef} action={action} className="mt-7"
      onInput={save} onChange={() => { syncGroups(); save(); }}
      onKeyDown={(e) => {
        // Enter in a text box must not send a half-finished form: it means "Continue".
        const el = e.target as HTMLElement;
        if (e.key === "Enter" && live && step < last && el.tagName === "INPUT") { e.preventDefault(); next(); }
      }}
      onInvalidCapture={(e) => {
        // The browser found a problem in a step that is hidden (for example the web address went stale): open that step first.
        const el = e.target as HTMLElement;
        const at = sections.current.findIndex((s) => s?.contains(el));
        if (!live || at < 0 || at === step || handling.current) return;
        handling.current = true;
        setStep(at);
        requestAnimationFrame(() => { (el as HTMLInputElement).reportValidity?.(); handling.current = false; });
      }}>
      {hidden}
      {live && (
        <div ref={progressRef} className="mb-8 scroll-mt-24" role="group" aria-label={labels.progress}>
          <p className="sr-only" aria-live="polite">{labels.stepOf.replace("{n}", String(step + 1)).replace("{total}", String(steps.length))}</p>
          <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
            {steps.map((s, i) => (
              <li key={s.title} aria-current={i === step ? "step" : undefined} className="min-w-0">
                <span aria-hidden="true" className={`block h-1.5 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-line"}`} />
                <span className={`mt-2 block text-[0.74rem] leading-tight [overflow-wrap:anywhere] sm:text-[0.8rem] ${i === step ? "font-semibold text-primary-dark" : "text-ink-soft"}`}>
                  <span aria-hidden="true" className="me-1.5 font-display">{i + 1}</span>{s.title}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="space-y-10">
        {steps.map((s, i) => (
          <section key={s.title} ref={(el) => { sections.current[i] = el; }} hidden={live && i !== step} aria-labelledby={`wizard-step-${i}`} className="space-y-5">
            <div>
              <h3 id={`wizard-step-${i}`} data-step-heading tabIndex={-1} className="flex items-center gap-2.5 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-gold-deep outline-none">
                <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-gold/25 text-[0.68rem] tracking-normal text-gold-deep">{i + 1}</span>{s.title}
              </h3>
              <p className="mt-2 text-sm text-ink-soft">{s.caption}</p>
            </div>
            {s.node}
          </section>
        ))}
      </div>
      <div className="mt-9 flex items-center gap-3">
        {live && step > 0 && <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>{labels.back}</button>}
        {live && step < last && <button type="button" className="btn btn-primary min-w-0 flex-1" onClick={next}>{labels.next}</button>}
        {(!live || step === last) && <button className="btn btn-primary min-w-0 flex-1" type="submit">{labels.submit}</button>}
      </div>
    </form>
  );
}
