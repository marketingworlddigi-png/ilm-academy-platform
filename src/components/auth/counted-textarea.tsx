"use client";
import { useState } from "react";

/** A short text box that shows how many characters are left. Without JavaScript it is a plain textarea with the same limit. */
export function CountedTextarea({ id, name, label, optionalLabel, maxLength, rows = 3, placeholder, defaultValue = "", leftLabel }: {
  id: string; name: string; label: string; optionalLabel?: string; maxLength: number; rows?: number; placeholder?: string; defaultValue?: string;
  /** "{n} characters left", already translated. */
  leftLabel: string;
}) {
  const [len, setLen] = useState(defaultValue.length);
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
        {optionalLabel && <span className="ms-1.5 text-[0.78rem] font-normal text-muted">({optionalLabel})</span>}
      </label>
      <textarea className="field resize-y" id={id} name={name} rows={rows} maxLength={maxLength} placeholder={placeholder} defaultValue={defaultValue}
        onInput={(e) => setLen(e.currentTarget.value.length)} />
      <p className="mt-1 text-end text-xs text-muted" aria-live="off">{leftLabel.replace("{n}", String(maxLength - len))}</p>
    </div>
  );
}
