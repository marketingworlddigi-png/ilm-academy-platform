"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { ZONES } from "@/content/academy/trial";

/** The groups on offer: the website's own list of zones, without its "another time zone" line. */
const GROUPS = ZONES.filter((g) => g.group !== "Other");
const KNOWN = new Set(GROUPS.flatMap((g) => g.items.map((i) => i.v)));

/**
 * Picks the time zone that class times in notices and emails are written in. "Use this device's time zone" fills the choice from the
 * browser; the person still presses Save. A zone saved earlier that is not on the list stays selectable so it is never lost silently.
 */
export function TimeZoneForm({ action, locale, current, labels }: {
  action: (fd: FormData) => void | Promise<void>;
  locale: string;
  current: string | null;
  labels: { choose: string; save: string; device: string };
}) {
  const [zone, setZone] = useState(current ?? "");
  const extra = zone && !KNOWN.has(zone) ? zone : null;
  const useDevice = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) setZone(tz);
  };
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-3">
      <input type="hidden" name="locale" value={locale} />
      <label className="min-w-[14rem] flex-1 text-sm font-semibold" htmlFor="tz-select">
        <span className="sr-only">{labels.choose}</span>
        <select id="tz-select" name="time_zone" className="field" value={zone} onChange={(e) => setZone(e.target.value)}>
          <option value="">{labels.choose}</option>
          {extra ? <option value={extra}>{extra.replace(/_/g, " ")}</option> : null}
          {GROUPS.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.items.map((i) => <option key={i.v} value={i.v}>{i.label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <Button type="submit" size="sm">{labels.save}</Button>
      <Button type="button" variant="outline" size="sm" onClick={useDevice}>{labels.device}</Button>
    </form>
  );
}
