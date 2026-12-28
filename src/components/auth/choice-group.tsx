import type { Option } from "@/modules/academy-platform/profile-options";

/**
 * A question answered by tapping chips: one choice (radio) or several (checkbox). Native inputs under a styled label, so it works
 * without JavaScript, with a keyboard and with a screen reader. The registration wizard also reads `data-group-required` to insist on
 * at least one tick before it moves on (a browser cannot require "one of these checkboxes" by itself).
 */
export function ChoiceGroup({ legend, name, type, options, t, required = false, optionalLabel, hint, groupMessage, selected = [] }: {
  legend: string; name: string; type: "radio" | "checkbox"; options: readonly Option[]; t: (en: string) => string;
  required?: boolean; optionalLabel?: string; hint?: string; groupMessage?: string; selected?: readonly string[];
}) {
  return (
    <fieldset className="min-w-0" data-group-required={required && type === "checkbox" ? groupMessage : undefined}>
      <legend className="label">
        {legend}
        {optionalLabel && <span className="ms-1.5 text-[0.78rem] font-normal text-muted">({optionalLabel})</span>}
      </legend>
      {hint && <p className="-mt-1 mb-2 text-xs text-ink-soft">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map(([value, label]) => (
          <label key={value} className="cursor-pointer">
            <input className="peer sr-only" type={type} name={name} value={value} required={required && type === "radio"} defaultChecked={selected.includes(value)} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-2 text-[0.92rem] font-medium leading-snug transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:border-primary peer-focus-visible:shadow-[0_0_0_3px_rgba(12,106,122,.22)] peer-checked:[&_svg]:block">
              <svg aria-hidden="true" viewBox="0 0 16 16" className="hidden h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
              {t(label)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The "(optional)" tag beside a label. */
export function Optional({ label }: { label: string }) {
  return <span className="ms-1.5 text-[0.78rem] font-normal text-muted">({label})</span>;
}

/** A dropdown for a question with one answer and too many (or too long) choices for chips. The first entry is a blank "Choose". */
export function SelectField({ id, name, label, options, t, optionalLabel, required = false, hint, defaultValue = "" }: {
  id: string; name: string; label: string; options: readonly Option[]; t: (en: string) => string; optionalLabel?: string; required?: boolean; hint?: string; defaultValue?: string | null;
}) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}{optionalLabel && !required && <Optional label={optionalLabel} />}</label>
      {hint && <p className="-mt-1 mb-2 text-xs text-ink-soft">{hint}</p>}
      <select className="field" id={id} name={name} required={required} defaultValue={defaultValue ?? ""}>
        <option value="">{t("Choose")}</option>
        {options.map(([value, text]) => <option key={value} value={value}>{t(text)}</option>)}
      </select>
    </div>
  );
}

/** A yes/no choice shown as a full-width row, for settings the person should read before ticking. */
export function CheckRow({ name, label, hint, defaultChecked = false, required = false }: { name: string; label: string; hint?: string; defaultChecked?: boolean; required?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-paper px-3.5 py-3 transition-colors hover:border-primary/60 has-[:checked]:border-primary/60 has-[:focus-visible]:shadow-[0_0_0_3px_rgba(12,106,122,.18)]">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} required={required} className="mt-[0.2rem] h-[1.05rem] w-[1.05rem] shrink-0 accent-primary" />
      <span className="min-w-0 text-[0.92rem] leading-snug">
        <span className="font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.82rem] text-ink-soft">{hint}</span>}
      </span>
    </label>
  );
}
