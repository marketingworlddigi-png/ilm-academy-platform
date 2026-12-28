// Keeping what someone typed when the server sends them back to a form with an error. Shared by the registration wizard and the
// student sign-up form. Passwords are never kept, and neither are the hidden fields the server filled in.

const NEVER_SAVED = new Set(["password", "confirm", "locale", "next"]);

/** React adds hidden "$ACTION_ID_..." fields to a form that uses a server action: they are not answers. */
export const isAnswer = (name: string) => !!name && !NEVER_SAVED.has(name) && !name.startsWith("$");

export type Saved = Array<[string, string]>;

/** Every answer in the form as [name, value] rows (a tick-box group gives one row per ticked box). */
export function collectAnswers(form: HTMLFormElement): Saved {
  const rows: Saved = [];
  for (const [k, v] of new FormData(form)) if (typeof v === "string" && isAnswer(k)) rows.push([k, v]);
  return rows;
}

/** Whether the page was opened after the server refused the form (it adds ?error=...). */
export const cameBackWithError = () => new URLSearchParams(location.search).has("error");

/**
 * Puts saved answers back. A tick-box or radio that is not in the saved list was unticked, even if it starts ticked. Text and selects
 * get an "input" event so anything counting characters catches up. Returns the elements that were given a non-empty value, so the
 * caller can open a collapsed section that holds one.
 */
export function applyAnswers(form: HTMLFormElement, saved: Saved): HTMLElement[] {
  const byName = new Map<string, string[]>();
  for (const [k, v] of saved) byName.set(k, [...(byName.get(k) ?? []), v]);
  const filled: HTMLElement[] = [];
  for (const el of Array.from(form.elements) as Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    if (!isAnswer(el.name) || el instanceof HTMLButtonElement) continue;
    const values = byName.get(el.name);
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = !!values?.includes(el.value);
      if (el.checked) filled.push(el);
    } else if (values) {
      el.value = values[0];
      el.dispatchEvent(new Event("input", { bubbles: true }));
      if (values[0]) filled.push(el);
    }
  }
  return filled;
}
