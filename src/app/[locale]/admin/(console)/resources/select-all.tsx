"use client";

/** Ticks or unticks every row's checkbox in the list form. The server still decides what each row may do. */
export function SelectAll({ formId, label }: { formId: string; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[0.86rem] font-semibold">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--primary)]"
        onChange={(e) => {
          const form = document.getElementById(formId);
          form?.querySelectorAll<HTMLInputElement>('input[name="ids"]').forEach((c) => { c.checked = e.target.checked; });
        }}
      />
      {label}
    </label>
  );
}
