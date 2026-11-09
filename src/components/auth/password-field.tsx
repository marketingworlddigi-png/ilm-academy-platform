"use client";
import { useState } from "react";

/** A password input with a show/hide toggle. Labels arrive already translated from the server page. */
export function PasswordField({ id, name, label, autoComplete, minLength, showLabel, hideLabel }: {
  id: string; name: string; label: string; autoComplete: string; minLength?: number; showLabel: string; hideLabel: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input className="field pe-20" id={id} name={name} type={shown ? "text" : "password"} autoComplete={autoComplete} required minLength={minLength} maxLength={72} />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown}
          className="absolute inset-y-0 end-0 px-4 text-xs font-semibold uppercase tracking-wider text-primary hover:text-primary-dark">
          {shown ? hideLabel : showLabel}
        </button>
      </div>
    </div>
  );
}
